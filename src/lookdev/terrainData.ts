import * as THREE from "three";
import { getRegion, terrainBase } from "./region";
import { cachedFetch } from "./regionDownload";

export interface Grid {
  width: number;
  height: number;
  x0: number;
  z0: number;
  cell: number;
}

export interface Landmark {
  name: string;
  kind: "hut" | "pass" | "peak" | "poi";
  x: number;
  y: number;
  z: number;
}

export interface Building {
  name: string | null;
  kind: string;
  x: number;
  y: number;
  z: number;
  length: number;
  width: number;
  angle: number;
  height: number;
}

export interface RouteData {
  name: string;
  stats: { km: number; ascent: number; descent: number; hours: number; min: number; max: number };
  checkpoints: { name: string; d: number; y: number }[];
  points: [number, number, number][]; // x, y, z
  profile: [number, number][]; // 거리(m), 고도(m)
}

export interface Junction {
  x: number;
  z: number;
  d: number; // 코스 위 거리
  route: [number, number]; // 코스 진행 방향
  branches: [number, number][]; // 갈라지는 길 방향
}

export interface CourseData extends RouteData {
  junctions: Junction[];
  ferrata?: [number, number][]; // 비아페라타 구간 (코스 거리)
  tunnels?: [number, number][]; // 터널 구간
  switchbacks?: [number, number][]; // 지그재그 철계단 구간 (v2.48, 울산바위)
}

export interface Features {
  trailsRaster: { x0: number; z0: number; width: number; height: number; res: number };
  /** 이 지역의 모든 코스 (평평한 노면·정밀 지면은 모든 코스에 깔림) */
  courses: Record<string, CourseData>;
  /** 지금 걷는 코스 (LookDev 가 courses 에서 골라 넣음) */
  route: RouteData;
  buildings: Building[];
  junctions: Junction[];
  lakes?: { name: string; y: number; ring: [number, number][] }[];
  corridorHalfWidth: number;
}

export interface TerrainData {
  near: { grid: Grid; h: Float32Array };
  /** 트레치메·파테르노 둘레 2.5 m 정밀 지형 (남티롤 LiDAR, 최상급·상급만). 가장자리는 near 와 정확히 같음 */
  hero: { grid: Grid; h: Float32Array } | null;
  far: { grid: Grid; h: Float32Array };
  landmarks: Landmark[];
  features: Features;
  trails: THREE.Texture;
  /** 길 마스크 (CPU 용): R 채널 = 모든 등산로 (0~255), 2.5 m/px */
  trailMask: Uint8Array;
  /** 식생 (근경 범위, 10 m/px): R = 숲, G = 눈잣나무 덤불, B = 식생 지수 NDVI(Sentinel-2). 없으면 null */
  veg: { tex: THREE.Texture; px: Uint8ClampedArray; width: number; height: number; res: number } | null;
  /** 눈·빙하 (근경 범위, 10 m/px, R = 0~1). 파타고니아처럼 빙하가 있는 지역만 */
  ice?: THREE.Texture | null;
  /** 바다 (v2.24, 피오르드랜드처럼 바다가 있는 지역만): 해안선까지 거리 텍스처 (근경·원경) */
  sea?: SeaData | null;
}

export interface SeaData {
  level: number;
  near: { tex: THREE.DataTexture; rect: THREE.Vector4; scale: number };
  far: { tex: THREE.DataTexture; rect: THREE.Vector4; scale: number };
}

/**
 * 바다 처리 (v2.24): 해수면(level + 1 m) 아래 칸을 바다로 보고
 * ① 해안선까지 거리(체임퍼 거리 변환)를 구해 텍스처로 (셰이더가 물빛 깊이·거품 줄에 씀, R = 거리 / scale)
 * ② 바다 칸의 지면을 거리만큼 깊게 내림 (DSM 의 해수면 0 m 잡음이 수면 위로 튀어나오지 않게, 절벽이 물속으로 이어지게)
 */
function seaProcess(h: Float32Array, g: Grid, level: number, scale: number) {
  const W = g.width;
  const H = g.height;
  const INF = 1e9;
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) dist[i] = h[i] < level + 1 && h[i] > -90 ? INF : 0;
  const c1 = g.cell;
  const c2 = g.cell * Math.SQRT2;
  for (let r = 0; r < H; r++)
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (c > 0) d = Math.min(d, dist[i - 1] + c1);
      if (r > 0) {
        d = Math.min(d, dist[i - W] + c1);
        if (c > 0) d = Math.min(d, dist[i - W - 1] + c2);
        if (c < W - 1) d = Math.min(d, dist[i - W + 1] + c2);
      }
      dist[i] = d;
    }
  for (let r = H - 1; r >= 0; r--)
    for (let c = W - 1; c >= 0; c--) {
      const i = r * W + c;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (c < W - 1) d = Math.min(d, dist[i + 1] + c1);
      if (r < H - 1) {
        d = Math.min(d, dist[i + W] + c1);
        if (c < W - 1) d = Math.min(d, dist[i + W + 1] + c2);
        if (c > 0) d = Math.min(d, dist[i + W - 1] + c2);
      }
      dist[i] = d;
    }
  const px = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (dist[i] === 0) continue;
    const d = Math.min(dist[i], 1e6);
    h[i] = level - 3 - Math.min(d * 0.08, 60);
    px[i] = Math.min(255, Math.round(d / scale));
  }
  const tex = new THREE.DataTexture(px, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  // 텍스처 화소 중심 = 격자점 → 사각형을 반 칸 넓혀 정확히 맞춤
  const rect = new THREE.Vector4(g.x0 - g.cell / 2, g.z0 - g.cell / 2, W * g.cell, H * g.cell);
  return { tex, rect, scale };
}

// 지역별 폴더 public/terrain/<지역>/ (정적 단일 페이지 빌드는 window.TERRAIN_BASE = "terrain/" 상대 경로)

/** 격자 솎기: f 칸마다 한 점 (모바일용, 삼각형 1/f²). 캐릭터·흙길도 같은 격자를 쓰므로 지면과 어긋나지 않음 */
function decimate(h: Float32Array, g: Grid, f: number): { h: Float32Array; grid: Grid } {
  if (f <= 1) return { h, grid: g };
  const w = Math.floor((g.width - 1) / f) + 1;
  const ht = Math.floor((g.height - 1) / f) + 1;
  const out = new Float32Array(w * ht);
  for (let r = 0; r < ht; r++) for (let c = 0; c < w; c++) out[r * w + c] = h[r * f * g.width + c * f];
  return { h: out, grid: { ...g, width: w, height: ht, cell: g.cell * f } };
}

export async function loadTerrain(decimateBy = 1, withHero = false): Promise<TerrainData> {
  const BASE = terrainBase();
  const meta = await cachedFetch(`${BASE}meta.json`).then((r) => r.json());
  // v2.20: 솎기 배율은 12.5 m 격자 기준 — 25 m 격자 큰 지도를 또 3배 솎으면(75 m) 좁은 골짜기에서
  // 그려진 지면이 실제 길보다 수십 m 높아져 카메라를 덮음(알라이·오트 루트 모바일). 솎은 간격이 약 40 m 를 넘지 않게
  const dec = Math.max(1, Math.floor((decimateBy * 12.5) / meta.near.cell + 1e-6));
  const useHero = withHero && dec === 1 && !!meta.hero;
  const [nearBuf, farBuf, features, trails, veg, heroBuf, ice] = await Promise.all([
    decodeHeightPng(`${BASE}near.png`),
    decodeHeightPng(`${BASE}far.png`),
    cachedFetch(`${BASE}features.json`).then((r) => r.json()),
    loadDataTexture(`${BASE}trails.png`),
    loadDataTexture(`${BASE}veg.png`).catch(() => null),
    useHero ? decodeHeightPng(`${BASE}hero.png`).catch(() => null) : Promise.resolve(null),
    getRegion().shader.ice ? loadDataTexture(`${BASE}ice.png`).catch(() => null) : Promise.resolve(null),
  ]);
  clearBuildingsOffCourses(features as Features, getRegion().sea?.level);
  const seaCfg = getRegion().sea;
  const sea: SeaData | null = seaCfg
    ? { level: seaCfg.level, near: seaProcess(nearBuf, meta.near, seaCfg.level, 2), far: seaProcess(farBuf, meta.far, seaCfg.level, 8) }
    : null;
  return {
    sea,
    features,
    trails: trails.tex,
    trailMask: trails.mask,
    // 식생·위성 래스터 해상도: 기본 10 m/px, 넓은 지역(v2.13 큰 지도)은 meta.veg.res (한 변 4096 px 이하)
    veg: veg && { tex: veg.tex, px: veg.px, width: veg.width, height: veg.height, res: meta.veg?.res ?? 10 },
    ice: ice?.tex ?? null,
    near: decimate(nearBuf, meta.near, dec),
    far: decimate(farBuf, meta.far, dec),
    hero: heroBuf ? { grid: meta.hero as Grid, h: heroBuf } : null,
    landmarks: meta.landmarks,
  };
}

/**
 * 코스가 관통하는 대피소·산장 비키기 (v2.54, 밀포드 트랙 끝 샌드플라이 포인트 셸터): OSM 건물 윤곽(17×16 m)이 코스 선을 덮어
 * 길이 셸터 안을 지나갔음. 대피소·산장(kind shelter·hut) 안으로 코스 중심선이 지나가면, 가장 가까운 코스 점에서 멀어지는 쪽으로
 * 1 m 씩 밀어 길에서 2 m 떨어지게 (최대 40 m). 성문·회랑 지붕·역사처럼 실제로 길이 지나가는 건물은 그대로 (kind 로 거름).
 * 바다 지역에서는 바닥을 해수면 + 1.2 m 아래로 두지 않음
 */
function clearBuildingsOffCourses(f: Features, seaLevel?: number) {
  const pts: [number, number][] = [];
  for (const c of Object.values(f.courses)) {
    const p = c.points;
    for (let i = 1; i < p.length; i++) {
      const n = Math.max(1, Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]) / 2));
      for (let k = 0; k < n; k++) pts.push([p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * k) / n, p[i - 1][2] + ((p[i][2] - p[i - 1][2]) * k) / n]);
    }
  }
  const PAD = 2;
  const hits = (b: Building) => {
    const c = Math.cos(b.angle);
    const sn = Math.sin(b.angle);
    const r2 = (Math.max(b.length, b.width) / 2 + PAD + 1) ** 2;
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const [x, z] of pts) {
      const dx = x - b.x;
      const dz = z - b.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      const u = dx * c + dz * sn;
      const v = -dx * sn + dz * c;
      if (Math.abs(u) < b.length / 2 + PAD && Math.abs(v) < b.width / 2 + PAD && d2 < bd) {
        bd = d2;
        best = [x, z];
      }
    }
    return best;
  };
  for (const b of f.buildings) {
    if (b.kind !== "shelter" && b.kind !== "hut") continue;
    // 길이 정말 건물 안을 지나는가 (중심선이 윤곽 안쪽 0.3 m 넘게)
    const c0 = Math.cos(b.angle);
    const s0 = Math.sin(b.angle);
    const through = pts.some(([x, z]) => {
      const dx = x - b.x;
      const dz = z - b.z;
      return Math.abs(dx * c0 + dz * s0) < b.length / 2 - 0.3 && Math.abs(-dx * s0 + dz * c0) < b.width / 2 - 0.3;
    });
    if (!through) continue;
    let h = hits(b);
    for (let k = 0; k < 40 && h; k++) {
      let ux = b.x - h[0];
      let uz = b.z - h[1];
      const L = Math.hypot(ux, uz) || 1;
      ux /= L;
      uz /= L;
      b.x += ux;
      b.z += uz;
      h = hits(b);
    }
    if (seaLevel !== undefined) b.y = Math.max(b.y, seaLevel + 1.2);
  }
}

/**
 * 데이터 그림 받기 (v2.33): 같은 이름의 무손실 WebP(scripts/terrain-webp.py, 화소 1 비트도 같음)를 먼저,
 * 없거나 못 읽으면 PNG. WebP 가 PNG 보다 25~40% 작아 첫 지역 로딩이 짧아짐
 */
async function fetchDataImage(pngUrl: string): Promise<ImageBitmap> {
  const opts: ImageBitmapOptions = { colorSpaceConversion: "none", premultiplyAlpha: "none" };
  if (pngUrl.endsWith(".png")) {
    try {
      const r = await cachedFetch(pngUrl.slice(0, -4) + ".webp");
      if (r.ok) return await createImageBitmap(await r.blob(), opts);
    } catch {
      /* PNG 로 */
    }
  }
  const res = await fetch(pngUrl);
  if (!res.ok) throw new Error(`${pngUrl} ${res.status}`);
  return createImageBitmap(await res.blob(), opts);
}

/** 데이터용 PNG → 텍스처 (색 변환 없음, 1행 = 북쪽 = v 0) */
async function loadDataTexture(
  url: string
): Promise<{ tex: THREE.Texture; mask: Uint8Array; px: Uint8ClampedArray; width: number; height: number }> {
  const bmp = await fetchDataImage(url);
  // CPU 쪽 길 판정용으로 R 채널만 따로 보관
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const mask = new Uint8Array(bmp.width * bmp.height);
  for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4];
  const tex = new THREE.Texture(bmp);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return { tex, mask, px, width: bmp.width, height: bmp.height };
}

/** 높이 PNG 디코딩: h = (B*65536 + R*256 + G) / 10 - 100 (m). B 는 6,453.5 m 넘는 고봉만 1 (기존 지역 B=0). 색 변환 없이 원본 바이트를 읽는다 */
async function decodeHeightPng(url: string): Promise<Float32Array> {
  const bmp = await fetchDataImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const out = new Float32Array(bmp.width * bmp.height);
  for (let i = 0; i < out.length; i++) out[i] = (px[i * 4 + 2] * 65536 + px[i * 4] * 256 + px[i * 4 + 1]) / 10 - 100;
  return out;
}

/** 지형 메시와 똑같은 삼각형 보간 높이 (캐릭터·흙길이 지면에 정확히 붙도록) */
export function heightTri(h: Float32Array, g: Grid, x: number, z: number): number {
  const c = THREE.MathUtils.clamp((x - g.x0) / g.cell, 0, g.width - 1.001);
  const r = THREE.MathUtils.clamp((z - g.z0) / g.cell, 0, g.height - 1.001);
  const c0 = Math.floor(c);
  const r0 = Math.floor(r);
  const fc = c - c0;
  const fr = r - r0;
  const a = h[r0 * g.width + c0];
  const b = h[r0 * g.width + c0 + 1];
  const d = h[(r0 + 1) * g.width + c0];
  const e = h[(r0 + 1) * g.width + c0 + 1];
  // buildGeometry 의 삼각형 분할 (a,d,b), (b,d,e) 과 동일
  if (fc + fr < 1) return a + (b - a) * fc + (d - a) * fr;
  return e + (d - e) * (1 - fc) + (b - e) * (1 - fr);
}

/** 정밀 지형(hero) 범위 안인가 */
export function inHero(d: TerrainData, x: number, z: number): boolean {
  const g = d.hero?.grid;
  if (!g) return false;
  return x >= g.x0 && z >= g.z0 && x <= g.x0 + (g.width - 1) * g.cell && z <= g.z0 + (g.height - 1) * g.cell;
}

/** 화면에 그려진 지형과 같은 높이 (정밀 지형이 있으면 그것, 아니면 근경 격자) */
export function terrainHeight(d: TerrainData, x: number, z: number): number {
  if (d.hero && inHero(d, x, z)) return heightTri(d.hero.h, d.hero.grid, x, z);
  return heightTri(d.near.h, d.near.grid, x, z);
}

/** bilinear height lookup in local metres */
export function heightAt(h: Float32Array, g: Grid, x: number, z: number): number {
  const c = THREE.MathUtils.clamp((x - g.x0) / g.cell, 0, g.width - 1.001);
  const r = THREE.MathUtils.clamp((z - g.z0) / g.cell, 0, g.height - 1.001);
  const c0 = Math.floor(c);
  const r0 = Math.floor(r);
  const fc = c - c0;
  const fr = r - r0;
  const i = r0 * g.width + c0;
  const a = h[i] * (1 - fc) + h[i + 1] * fc;
  const b = h[i + g.width] * (1 - fc) + h[i + g.width + 1] * fc;
  return a * (1 - fr) + b * fr;
}

/** heightmap -> indexed mesh, normals from central differences */
export function buildGeometry(h: Float32Array, g: Grid, yOffset = 0): THREE.BufferGeometry {
  const { width: w, height: ht, cell } = g;
  const pos = new Float32Array(w * ht * 3);
  const nor = new Float32Array(w * ht * 3);
  const at = (c: number, r: number) =>
    h[Math.min(ht - 1, Math.max(0, r)) * w + Math.min(w - 1, Math.max(0, c))];
  for (let r = 0; r < ht; r++) {
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      pos[i * 3] = g.x0 + c * cell;
      pos[i * 3 + 1] = h[i] + yOffset;
      pos[i * 3 + 2] = g.z0 + r * cell;
      const dx = (at(c + 1, r) - at(c - 1, r)) / (2 * cell);
      const dz = (at(c, r + 1) - at(c, r - 1)) / (2 * cell);
      const l = Math.hypot(dx, 1, dz);
      nor[i * 3] = -dx / l;
      nor[i * 3 + 1] = 1 / l;
      nor[i * 3 + 2] = -dz / l;
    }
  }
  const idx = new Uint32Array((w - 1) * (ht - 1) * 6);
  let k = 0;
  for (let r = 0; r < ht - 1; r++) {
    for (let c = 0; c < w - 1; c++) {
      const a = r * w + c;
      const b = a + 1;
      const d = a + w;
      const e = d + 1;
      idx[k++] = a; idx[k++] = d; idx[k++] = b;
      idx[k++] = b; idx[k++] = d; idx[k++] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 지형 조각(청크) 하나를 step 칸 간격으로 만든다. 가장자리에 아래로 내린 '치마'를 둘러
 * 서로 다른 해상도의 이웃 조각 사이 틈이 보이지 않게 한다.
 */
export function buildChunk(
  h: Float32Array,
  g: Grid,
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  step: number,
  /** 법선만 이 (흐린) 높이로 계산 — Sable 애니: 빛·그림자가 큰 면으로 나뉘게. 없으면 원래 높이 ±1칸 */
  hn?: Float32Array
): THREE.BufferGeometry {
  const { width: w, height: ht, cell } = g;
  const cols: number[] = [];
  for (let c = c0; c < c1; c += step) cols.push(c);
  cols.push(c1);
  const rows: number[] = [];
  for (let r = r0; r < r1; r += step) rows.push(r);
  rows.push(r1);
  const nc = cols.length + 2;
  const nr = rows.length + 2;
  const pos = new Float32Array(nc * nr * 3);
  const nor = new Float32Array(nc * nr * 3);
  const at = (c: number, r: number) => h[Math.min(ht - 1, Math.max(0, r)) * w + Math.min(w - 1, Math.max(0, c))];
  const hN = hn ?? h;
  const atN = (c: number, r: number) => hN[Math.min(ht - 1, Math.max(0, r)) * w + Math.min(w - 1, Math.max(0, c))];
  // 흐린 높이는 매끄러우므로 거친 단계(step)에서는 간격을 넓혀 잰다 (멀리서 법선이 지글거리지 않게)
  const dN = hn ? Math.max(1, step >> 1) : 1;
  const SKIRT = 30 + step * cell * 0.5;
  for (let j = 0; j < nr; j++) {
    const jj = Math.min(rows.length - 1, Math.max(0, j - 1));
    const r = rows[jj];
    for (let i = 0; i < nc; i++) {
      const ii = Math.min(cols.length - 1, Math.max(0, i - 1));
      const c = cols[ii];
      const k = (j * nc + i) * 3;
      const ring = i === 0 || j === 0 || i === nc - 1 || j === nr - 1;
      pos[k] = g.x0 + c * cell;
      pos[k + 1] = at(c, r) - (ring ? SKIRT : 0);
      pos[k + 2] = g.z0 + r * cell;
      const dx = (atN(c + dN, r) - atN(c - dN, r)) / (2 * dN * cell);
      const dz = (atN(c, r + dN) - atN(c, r - dN)) / (2 * dN * cell);
      const l = Math.hypot(dx, 1, dz);
      nor[k] = -dx / l;
      nor[k + 1] = 1 / l;
      nor[k + 2] = -dz / l;
    }
  }
  const idx = new Uint32Array((nc - 1) * (nr - 1) * 6);
  let q = 0;
  for (let j = 0; j < nr - 1; j++)
    for (let i = 0; i < nc - 1; i++) {
      const a = j * nc + i;
      const b = a + 1;
      const d = a + nc;
      const e = d + 1;
      idx[q++] = a; idx[q++] = d; idx[q++] = b;
      idx[q++] = b; idx[q++] = d; idx[q++] = e;
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** 셰이더용 식생 텍스처 정보 (원점은 근경 격자 원점, 10 m/px) */
/** 위성 알베도(sat.jpg, 10 m/px, sRGB, 식생 래스터와 같은 격자) — 실사 스타일에서만. 출처: Contains modified Copernicus Sentinel data */
export async function loadSatellite(): Promise<THREE.Texture | null> {
  try {
    const res = await cachedFetch(`${terrainBase()}sat.jpg`);
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none" });
    const tex = new THREE.Texture(bmp);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/**
 * 셰이더용 식생 사각형. 셰이더 식은 vuv = ((p - xy) / 10 + 0.5) / zw (10 m/px 기준) 그대로 두고,
 * 해상도 res 인 래스터는 원점·크기를 바꿔 같은 식으로 정확히 읽게 한다: xy = 원점 - (res/2 - 5), zw = 크기 * res / 10
 */
export function vegRect(d: TerrainData): THREE.Vector4 {
  const g = d.near.grid;
  const res = d.veg?.res ?? 10;
  const k = res / 2 - 5;
  return new THREE.Vector4(g.x0 - k, g.z0 - k, ((d.veg?.width ?? 1) * res) / 10, ((d.veg?.height ?? 1) * res) / 10);
}

export function vegTex(d: TerrainData): { tex: THREE.Texture; rect: THREE.Vector4; ice?: THREE.Texture } | undefined {
  if (!d.veg) return undefined;
  return { tex: d.veg.tex, rect: vegRect(d), ice: d.ice ?? undefined };
}


// ---------------------------------------------------------------- Sable 애니: 큰 면 법선
/**
 * 상자 흐림 두 번(≈ 가우스 σ): 높이를 흐려 '큰 면' 법선을 만든다 (Sable·셀 애니메이션 배경처럼 빛/그림자가 큰 덩어리로).
 * 위치(실루엣·능선)는 원래 높이 그대로이고 법선만 이 값으로 계산한다.
 */
export function blurHeights(h: Float32Array, g: Grid, r: number): Float32Array {
  const out = new Float32Array(h);
  if (r < 1) return out;
  const { width: w, height: ht } = g;
  const tmp = new Float32Array(h.length);
  const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < ht; y++) {
      const o = y * w;
      let s = 0;
      for (let k = -r; k <= r; k++) s += out[o + Math.min(w - 1, Math.max(0, k))];
      for (let x = 0; x < w; x++) {
        tmp[o + x] = s / n;
        s += out[o + Math.min(w - 1, x + r + 1)] - out[o + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[Math.min(ht - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < ht; y++) {
        out[y * w + x] = s / n;
        s += tmp[Math.min(ht - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }
  return out;
}

/** 흐림 반경(칸): 두 번 상자 흐림의 σ 가 sigma(m) 가 되도록 */
const blurRadius = (cell: number, sigma: number) => Math.max(0, Math.round((Math.sqrt(1 + 6 * (sigma / cell) ** 2) - 1) / 2));

/** 애니 법선용 흐린 높이 (근경·정밀). 지역 데이터마다 한 번 */
export interface SmoothTerrain {
  near: Float32Array;
  hero: Float32Array | null;
}
const SMOOTH = new WeakMap<TerrainData, SmoothTerrain>();
/** 큰 면 법선의 크기 (m): 이보다 작은 굴곡은 빛·그림자를 나누지 않고 잉크 선·실루엣으로만 보임 */
export const SMOOTH_SIGMA = 22;

export function smoothTerrain(d: TerrainData): SmoothTerrain {
  const hit = SMOOTH.get(d);
  if (hit) return hit;
  const near = blurHeights(d.near.h, d.near.grid, blurRadius(d.near.grid.cell, SMOOTH_SIGMA));
  let hero: Float32Array | null = null;
  if (d.hero) {
    const g = d.hero.grid;
    hero = blurHeights(d.hero.h, g, blurRadius(g.cell, SMOOTH_SIGMA));
    // 가장자리: 정밀 지형 밖은 흐림에 들어가지 않으므로(가장자리 반복) 근경 흐린 높이 쪽으로 이어 붙임 → 경계에서 명암이 끊기지 않게
    const m = Math.max(4, blurRadius(g.cell, SMOOTH_SIGMA) * 3);
    for (let r = 0; r < g.height; r++)
      for (let c = 0; c < g.width; c++) {
        const e = Math.min(c, r, g.width - 1 - c, g.height - 1 - r);
        if (e >= m) continue;
        const t = e / m;
        const x = g.x0 + c * g.cell;
        const z = g.z0 + r * g.cell;
        const i = r * g.width + c;
        const nb = heightAt(near, d.near.grid, x, z);
        hero[i] = nb + (hero[i] - nb) * t * t * (3 - 2 * t);
      }
  }
  const s = { near, hero };
  SMOOTH.set(d, s);
  return s;
}

/** 흐린 높이로 잰 큰 면 법선 (코스 정밀 지면이 둘레 지형과 같은 명암이 되게) */
export function smoothNormalAt(d: TerrainData, s: SmoothTerrain, x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const useHero = !!(d.hero && s.hero && inHero(d, x, z));
  const g = useHero ? d.hero!.grid : d.near.grid;
  const h = useHero ? s.hero! : s.near;
  const e = g.cell;
  const dx = (heightAt(h, g, x + e, z) - heightAt(h, g, x - e, z)) / (2 * e);
  const dz = (heightAt(h, g, x, z + e) - heightAt(h, g, x, z - e)) / (2 * e);
  return out.set(-dx, 1, -dz).normalize();
}

/**
 * LOD 조각(buildChunk)이 step 간격으로 그렸을 때의 지면 높이 (v2.29 건물 바닥용).
 * chunk: 조각 크기(칸). 조각 시작 칸에서 step 마다 정점, 마지막은 조각 끝 칸 — buildChunk 와 같은 삼각형 분할
 */
export function lodHeight(h: Float32Array, g: Grid, x: number, z: number, step: number, chunk: number): number {
  const c = THREE.MathUtils.clamp((x - g.x0) / g.cell, 0, g.width - 1.001);
  const r = THREE.MathUtils.clamp((z - g.z0) / g.cell, 0, g.height - 1.001);
  const span = (v: number, n: number) => {
    const s0 = Math.floor(v / chunk) * chunk;
    const s1 = Math.min(n - 1, s0 + chunk);
    const a = Math.min(s1, s0 + Math.floor((v - s0) / step) * step);
    const b = Math.min(s1, a + step);
    return [a, b, b > a ? (v - a) / (b - a) : 0] as const;
  };
  const [ca, cb, fc] = span(c, g.width);
  const [ra, rb, fr] = span(r, g.height);
  const at = (cc: number, rr: number) => h[rr * g.width + cc];
  const a = at(ca, ra), b = at(cb, ra), d = at(ca, rb), e = at(cb, rb);
  if (fc + fr < 1) return a + (b - a) * fc + (d - a) * fr;
  return e + (d - e) * (1 - fc) + (b - e) * (1 - fr);
}

/** Scene.tsx 지형 LOD 계획과 같은 값: 단계별 (격자 간격 step, 전환 거리), 조각 크기 */
export function terrainLodPlan(d: TerrainData, lod: number[], inHeroArea: boolean) {
  if (inHeroArea && d.hero) {
    const dists = [0, 800, 1800, Math.max(1900, lod[1]), lod[2]];
    return { h: d.hero.h, g: d.hero.grid, chunk: 320, levels: [1, 2, 5, 10, 20].map((step, k) => ({ step, dist: dists[k] })) };
  }
  const g = d.near.grid;
  const big = g.cell * Math.max(g.width, g.height) > 30000;
  const ck = Math.max(32, Math.min(256, Math.round((big ? 4800 : 192 * 12.5) / g.cell)));
  const steps = (big ? [1, 2, 4, 8] : [1, 2, 4]).filter((st, k) => k === 0 || st * g.cell <= 200);
  const ldist = (big ? [...lod, Math.max(lod[2] * 2.2, 12000)] : lod).slice(0, steps.length);
  return { h: d.near.h, g, chunk: ck, levels: steps.map((step, k) => ({ step, dist: ldist[k] })) };
}

// ---------------------------------------------------------------- 수면 (카메라가 물속으로 들어가지 않게, v2.36)
type LakeBox = { y: number; ring: [number, number][]; x0: number; z0: number; x1: number; z1: number };
const lakeBoxes = new WeakMap<TerrainData, LakeBox[]>();

/** (x, z) 의 수면 높이 (바다·호수). 물이 아니면 -Infinity */
export function waterLevel(d: TerrainData, x: number, z: number): number {
  let lv = -Infinity;
  if (d.sea) lv = d.sea.level;
  let boxes = lakeBoxes.get(d);
  if (!boxes) {
    boxes = (d.features.lakes ?? []).map((l) => {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [px, pz] of l.ring) {
        x0 = Math.min(x0, px); x1 = Math.max(x1, px);
        z0 = Math.min(z0, pz); z1 = Math.max(z1, pz);
      }
      return { y: l.y, ring: l.ring, x0, z0, x1, z1 };
    });
    lakeBoxes.set(d, boxes);
  }
  for (const b of boxes) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1 || b.y <= lv) continue;
    // 점이 다각형 안인가 (짝홀 규칙)
    let inside = false;
    const r = b.ring;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i];
      const [xj, zj] = r[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) lv = b.y + 0.4; // 호수면 메시 높이와 같게
  }
  return lv;
}

/** 카메라가 있을 수 있는 가장 낮은 높이의 바닥: 지면과 수면 중 높은 쪽 */
export function cameraFloor(d: TerrainData, x: number, z: number): number {
  return Math.max(terrainHeight(d, x, z), waterLevel(d, x, z));
}
