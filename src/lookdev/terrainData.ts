import * as THREE from "three";
import { getRegion, terrainBase } from "./region";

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
  veg: { tex: THREE.Texture; px: Uint8ClampedArray; width: number; height: number } | null;
  /** 눈·빙하 (근경 범위, 10 m/px, R = 0~1). 파타고니아처럼 빙하가 있는 지역만 */
  ice?: THREE.Texture | null;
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
  const meta = await fetch(`${BASE}meta.json`).then((r) => r.json());
  const useHero = withHero && decimateBy === 1 && !!meta.hero;
  const [nearBuf, farBuf, features, trails, veg, heroBuf, ice] = await Promise.all([
    decodeHeightPng(`${BASE}near.png`),
    decodeHeightPng(`${BASE}far.png`),
    fetch(`${BASE}features.json`).then((r) => r.json()),
    loadDataTexture(`${BASE}trails.png`),
    loadDataTexture(`${BASE}veg.png`).catch(() => null),
    useHero ? decodeHeightPng(`${BASE}hero.png`).catch(() => null) : Promise.resolve(null),
    getRegion().shader.ice ? loadDataTexture(`${BASE}ice.png`).catch(() => null) : Promise.resolve(null),
  ]);
  return {
    features,
    trails: trails.tex,
    trailMask: trails.mask,
    veg: veg && { tex: veg.tex, px: veg.px, width: veg.width, height: veg.height },
    ice: ice?.tex ?? null,
    near: decimate(nearBuf, meta.near, decimateBy),
    far: decimate(farBuf, meta.far, decimateBy),
    hero: heroBuf ? { grid: meta.hero as Grid, h: heroBuf } : null,
    landmarks: meta.landmarks,
  };
}

/** 데이터용 PNG → 텍스처 (색 변환 없음, 1행 = 북쪽 = v 0) */
async function loadDataTexture(
  url: string
): Promise<{ tex: THREE.Texture; mask: Uint8Array; px: Uint8ClampedArray; width: number; height: number }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  const blob = await res.blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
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

/** 높이 PNG 디코딩: h = (R*256 + G) / 10 - 100 (m). 색 변환 없이 원본 바이트를 읽는다 */
async function decodeHeightPng(url: string): Promise<Float32Array> {
  const blob = await fetch(url).then((r) => r.blob());
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const out = new Float32Array(bmp.width * bmp.height);
  for (let i = 0; i < out.length; i++) out[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 10 - 100;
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
export function buildChunk(h: Float32Array, g: Grid, c0: number, r0: number, c1: number, r1: number, step: number): THREE.BufferGeometry {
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
      const dx = (at(c + 1, r) - at(c - 1, r)) / (2 * cell);
      const dz = (at(c, r + 1) - at(c, r - 1)) / (2 * cell);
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
export function vegTex(d: TerrainData): { tex: THREE.Texture; rect: THREE.Vector4; ice?: THREE.Texture } | undefined {
  if (!d.veg) return undefined;
  const g = d.near.grid;
  return { tex: d.veg.tex, rect: new THREE.Vector4(g.x0, g.z0, d.veg.width, d.veg.height), ice: d.ice ?? undefined };
}

/** 위성 알베도(sat.jpg, 10 m/px, sRGB) — 최상급 사실적 화질에서만. rect: xy 원점, zw 크기(m) */
export async function loadSatellite(d: TerrainData): Promise<{ tex: THREE.Texture; rect: THREE.Vector4 } | null> {
  try {
    const res = await fetch(`${terrainBase()}sat.jpg`);
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none" });
    const tex = new THREE.Texture(bmp);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    const g = d.near.grid;
    return { tex, rect: new THREE.Vector4(g.x0 - 5, g.z0 - 5, bmp.width * 10, bmp.height * 10) };
  } catch {
    return null;
  }
}
