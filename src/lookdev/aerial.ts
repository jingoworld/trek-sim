import * as THREE from "three";
import { terrainBase } from "./region";

/**
 * v2.28 항공사진(정사영상) 고해상도 타일 — 실사 스타일 전용.
 *
 * tools/build_aerial.py 가 코스 둘레(±400 m)만 1 m/px 타일(512 px = 512 m)로 잘라 public/terrain/<지역>/aerial/ 에 둔다.
 * 타일 JPEG 들은 8×8 칸씩 묶음 파일(p_<ci>_<cj>.jpg)에 이어 붙여 있고 index.json 이 위치(오프셋·길이)를 알려 준다.
 *
 * 카메라 둘레 몇 장만 텍스처 배열(SLOTS 층)에 올려 두고, 지형 셰이더는 칸 번호 텍스처(uAerIdx, 칸마다 층 번호+1)로
 * 어느 층을 읽을지 찾는다. 올라온 타일이 없는 곳·멀리는 기존 sat.jpg (Sentinel-2 10 m).
 * 색은 빌드 때 Sentinel 에 맞췄으므로 경계에서는 짧게 섞기만 한다(셰이더).
 */
export interface AerialIndex {
  res: number;
  tilePx: number;
  tile: number;
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  credit: string;
  sources: string[];
  /** [i, j, 묶음 파일, 오프셋, 길이] */
  tiles: [number, number, string, number, number][];
}

let index: AerialIndex | null = null;

export async function loadAerialIndex(): Promise<AerialIndex | null> {
  index = null;
  try {
    const res = await fetch(`${terrainBase()}aerial/index.json`);
    if (!res.ok) return null;
    const j = (await res.json()) as AerialIndex;
    if (!j.tiles?.length) return null;
    index = j;
    return j;
  } catch {
    return null;
  }
}

export function aerialIndex() {
  return index;
}

/** 셰이더 유니폼 (real 에 합쳐서 지형 재질이 공유) */
export const aerialUniforms = {
  uAer: { value: null as THREE.DataArrayTexture | null },
  uAerIdx: { value: null as THREE.DataTexture | null },
  /** x0, z0, 타일 한 변(m), 켜짐(0/1) */
  uAerGrid: { value: new THREE.Vector4(0, 0, 1024, 0) },
  /** 칸 수 nx, nz */
  uAerN: { value: new THREE.Vector2(1, 1) },
  /** 카메라에서 이 거리(m)까지 항공사진, 그 밖은 Sentinel (x 시작, y 끝) — 올라온 타일 범위 안에서 부드럽게 */
  uAerFade: { value: new THREE.Vector2(1000, 1400) },
};

/** 타일 로딩 거리(m): 카메라에서 이 안의 타일만 (가까운 순으로 SLOTS 장) */
const RADIUS = 1500;

export class AerialStream {
  private idx: AerialIndex;
  private slots: number;
  private arr: THREE.DataArrayTexture;
  private cells: THREE.DataTexture;
  private byCell = new Map<number, [string, number, number]>();
  /** 층 → 칸 번호(j*nx+i), -1 = 빈 층 */
  private slotCell: number[];
  private cellSlot = new Map<number, number>();
  private loading = new Set<number>();
  private packs = new Map<string, Promise<ArrayBuffer>>();
  private packOrder: string[] = [];
  private lastPlan = new THREE.Vector2(1e9, 1e9);
  private disposed = false;
  private inited = false;
  private radius = RADIUS;
  private pendingUploads: { cell: number; bmp: ImageBitmap }[] = [];

  constructor(idx: AerialIndex, slots: number) {
    this.idx = idx;
    this.slots = slots;
    for (const [i, j, pack, off, len] of idx.tiles) this.byCell.set(j * idx.nx + i, [pack, off, len]);
    const n = idx.tilePx;
    const arr = new THREE.DataArrayTexture(null, n, n, slots);
    arr.format = THREE.RGBAFormat;
    arr.type = THREE.UnsignedByteType;
    arr.colorSpace = THREE.SRGBColorSpace;
    arr.minFilter = THREE.LinearMipmapLinearFilter;
    arr.magFilter = THREE.LinearFilter;
    arr.wrapS = arr.wrapT = THREE.ClampToEdgeWrapping;
    arr.generateMipmaps = true;
    arr.anisotropy = 8;
    arr.flipY = false;
    // 메모리만 잡고(texStorage3D) 내용은 타일이 올 때마다 층별로 복사
    arr.source.dataReady = false;
    arr.needsUpdate = true;
    this.arr = arr;
    const cells = new THREE.DataTexture(new Uint8Array(idx.nx * idx.nz * 4), idx.nx, idx.nz, THREE.RGBAFormat, THREE.UnsignedByteType);
    cells.minFilter = cells.magFilter = THREE.NearestFilter;
    cells.generateMipmaps = false;
    cells.flipY = false;
    cells.needsUpdate = true;
    this.cells = cells;
    this.slotCell = new Array(slots).fill(-1);
    aerialUniforms.uAer.value = arr;
    aerialUniforms.uAerIdx.value = cells;
    aerialUniforms.uAerGrid.value.set(idx.x0, idx.z0, idx.tile, 1);
    aerialUniforms.uAerN.value.set(idx.nx, idx.nz);
    // 층 수가 적으면(휴대폰) 타일을 가까이만 올리므로 섞는 거리도 줄임
    this.radius = slots >= 32 ? RADIUS : slots >= 20 ? 1100 : 700;
    aerialUniforms.uAerFade.value.set(this.radius * 0.62, this.radius * 0.92);
  }

  dispose() {
    this.disposed = true;
    for (const u of this.pendingUploads) u.bmp.close();
    this.pendingUploads = [];
    this.arr.dispose();
    this.cells.dispose();
    aerialUniforms.uAerGrid.value.w = 0;
    aerialUniforms.uAer.value = null;
    aerialUniforms.uAerIdx.value = null;
  }

  private pack(name: string): Promise<ArrayBuffer> {
    let p = this.packs.get(name);
    if (!p) {
      p = fetch(`${terrainBase()}aerial/${name}`).then((r) => {
        if (!r.ok) throw new Error(`${name} ${r.status}`);
        return r.arrayBuffer();
      });
      this.packs.set(name, p);
      this.packOrder.push(name);
      // 묶음은 최근 6개만 기억 (한 개 0.5~3 MB)
      while (this.packOrder.length > 6) this.packs.delete(this.packOrder.shift()!);
      p.catch(() => this.packs.delete(name));
    }
    return p;
  }

  private async load(cell: number) {
    const e = this.byCell.get(cell);
    if (!e) return;
    this.loading.add(cell);
    try {
      const buf = await this.pack(e[0]);
      const bmp = await createImageBitmap(new Blob([buf.slice(e[1], e[1] + e[2])], { type: "image/jpeg" }), {
        colorSpaceConversion: "none",
        premultiplyAlpha: "none",
      });
      if (this.disposed) bmp.close();
      else this.pendingUploads.push({ cell, bmp });
    } catch (err) {
      // 실패한 타일은 Sentinel 로 남음 (다음 계획 때 다시 시도)
      console.warn("aerial tile", cell, err);
    } finally {
      this.loading.delete(cell);
    }
  }

  /** 매 프레임: 올라온 타일을 GPU 로 (한 프레임 한 장), 카메라가 150 m 넘게 움직이면 필요한 타일 다시 계산 */
  update(gl: THREE.WebGLRenderer, cam: THREE.Vector3) {
    if (this.disposed) return;
    const up = this.pendingUploads.shift();
    if (up) this.upload(gl, up.cell, up.bmp, cam);
    if (this.lastPlan.distanceTo(new THREE.Vector2(cam.x, cam.z)) < 150 && !up) return;
    this.lastPlan.set(cam.x, cam.z);
    const want = this.wanted(cam);
    for (const c of want) {
      if (this.cellSlot.has(c) || this.loading.has(c) || this.pendingUploads.some((u) => u.cell === c)) continue;
      if (this.loading.size >= 4) break;
      void this.load(c);
    }
  }

  private wanted(cam: THREE.Vector3): number[] {
    const { x0, z0, tile, nx, nz } = this.idx;
    const ci = Math.floor((cam.x - x0) / tile);
    const cj = Math.floor((cam.z - z0) / tile);
    const r = Math.ceil(this.radius / tile) + 1;
    const out: [number, number][] = [];
    for (let j = Math.max(0, cj - r); j <= Math.min(nz - 1, cj + r); j++)
      for (let i = Math.max(0, ci - r); i <= Math.min(nx - 1, ci + r); i++) {
        const c = j * nx + i;
        if (!this.byCell.has(c)) continue;
        // 타일 사각형까지의 거리
        const dx = Math.max(x0 + i * tile - cam.x, 0, cam.x - (x0 + (i + 1) * tile));
        const dz = Math.max(z0 + j * tile - cam.z, 0, cam.z - (z0 + (j + 1) * tile));
        const d = Math.hypot(dx, dz);
        if (d < this.radius) out.push([d, c]);
      }
    out.sort((a, b) => a[0] - b[0]);
    return out.slice(0, this.slots).map((o) => o[1]);
  }

  private upload(gl: THREE.WebGLRenderer, cell: number, bmp: ImageBitmap, cam: THREE.Vector3) {
    const want = new Set(this.wanted(cam));
    if (!want.has(cell) || this.cellSlot.has(cell)) {
      bmp.close();
      return;
    }
    // 빈 층, 없으면 지금 필요 없는 층 중 하나
    let slot = this.slotCell.indexOf(-1);
    if (slot < 0) slot = this.slotCell.findIndex((c) => !want.has(c));
    if (slot < 0) {
      bmp.close();
      return;
    }
    const old = this.slotCell[slot];
    const d = this.cells.image.data as Uint8Array;
    if (old >= 0) {
      this.cellSlot.delete(old);
      d[old * 4] = 0;
    }
    if (!this.inited) {
      gl.initTexture(this.arr);
      this.inited = true;
    }
    const src = new THREE.Texture(bmp);
    src.flipY = false;
    src.colorSpace = THREE.SRGBColorSpace;
    gl.copyTextureToTexture(src, this.arr, null, new THREE.Vector3(0, 0, slot));
    bmp.close();
    this.slotCell[slot] = cell;
    this.cellSlot.set(cell, slot);
    d[cell * 4] = slot + 1;
    this.cells.needsUpdate = true;
  }

  /** 확인용: 올라온 타일 수 */
  get resident() {
    return this.cellSlot.size;
  }
}

/** 셰이더: 항공사진 색(rgb)과 비중(a). TERRAIN_VEG·STYLE_REAL 지형 셰이더에 들어감 */
export const AERIAL_GLSL = /* glsl */ `
uniform highp sampler2DArray uAer; uniform highp sampler2D uAerIdx; uniform vec4 uAerGrid; uniform vec2 uAerN; uniform vec2 uAerFade;
float aerSlot(ivec2 c){
  if (c.x < 0 || c.y < 0 || c.x >= int(uAerN.x) || c.y >= int(uAerN.y)) return 0.0;
  return floor(texelFetch(uAerIdx, c, 0).r * 255.0 + 0.5);
}
vec4 aerialSample(vec3 p, out vec3 blur){
  blur = vec3(0.5);
  // 미분은 분기 전에 (타일 경계에서도 이어지는 좌표로 밉 단계 계산 → 경계선 없음)
  vec2 g = (p.xz - uAerGrid.xy) / uAerGrid.z;
  vec2 gdx = dFdx(g), gdy = dFdy(g);
  if (uAerGrid.w < 0.5) return vec4(0.0);
  ivec2 c = ivec2(floor(g));
  vec2 f = g - vec2(c);
  float s = aerSlot(c);
  if (s < 0.5) return vec4(0.0);
  vec3 col = textureGrad(uAer, vec3(f, s - 1.0), gdx, gdy).rgb;
  // v2.36: 약 23 m 로 흐린 판 (밉 4.5단계) — 계절·색은 Sentinel 에서, 항공사진은 이 판과의 비(잔 무늬)만 씀
  blur = textureGrad(uAer, vec3(f, s - 1.0), gdx * 24.0 + vec2(24.0 / uAerGrid.z, 0.0), gdy * 24.0 + vec2(0.0, 24.0 / uAerGrid.z)).rgb;
  // 이웃 칸에 사진이 없으면 그쪽 가장자리 40 m 에서 Sentinel 로 섞음
  float E = 40.0 / uAerGrid.z;
  float w = 1.0 - smoothstep(uAerFade.x, uAerFade.y, length(p.xz - cameraPosition.xz));
  if (aerSlot(c + ivec2(-1, 0)) < 0.5) w *= smoothstep(0.0, E, f.x);
  if (aerSlot(c + ivec2(1, 0)) < 0.5) w *= smoothstep(0.0, E, 1.0 - f.x);
  if (aerSlot(c + ivec2(0, -1)) < 0.5) w *= smoothstep(0.0, E, f.y);
  if (aerSlot(c + ivec2(0, 1)) < 0.5) w *= smoothstep(0.0, E, 1.0 - f.y);
  return vec4(col, w);
}
`;
