import { terrainBase } from "../region";

/**
 * 한국 산 코스 부가 자료 (v2.39): public/terrain/<지역>/korea.json — tools/build_korea.py 가 만듦.
 * 코스 거리(d, m) 기준 노면 종류·쇠난간·로프 난간 구간, 코스 둘레 시냇물, 비법정 탐방로.
 */
export type Surface = "paved" | "dirt" | "gravel" | "deck" | "slab" | "steel";

export interface KoreaCourse {
  surface: [number, number, Surface][];
  cable: [number, number][];
  fence: [number, number][];
}

export interface KoreaData {
  courses: Record<string, KoreaCourse>;
  streams: [number, number][][];
  unofficial: { name: string; pts: [number, number][]; gate: [number, number]; gateDist: number }[];
}

export const SURFACE_KO: Record<Surface, string> = {
  paved: "포장길",
  dirt: "흙길",
  gravel: "자갈·돌길",
  deck: "나무 데크 계단",
  slab: "화강암 슬랩",
  steel: "철계단",
};

let cache: { id: string; p: Promise<KoreaData | null> } | null = null;

export function loadKorea(regionId: string): Promise<KoreaData | null> {
  if (cache?.id === regionId) return cache.p;
  const p = fetch(`${terrainBase()}korea.json`)
    .then((r) => (r.ok ? (r.json() as Promise<KoreaData>) : null))
    .catch(() => null);
  cache = { id: regionId, p };
  return p;
}

/** 역방향 코스(id 끝 "-rev" 등)는 원래 코스 자료를 거리 뒤집어 씀 */
export function courseInfo(k: KoreaData, course: string, reverse: boolean, total: number): KoreaCourse | null {
  const c = k.courses[course];
  if (!c) return null;
  if (!reverse) return c;
  const flip = (a: number, b: number): [number, number] => [total - b, total - a];
  return {
    surface: c.surface.map(([a, b, s]) => [...flip(a, b), s] as [number, number, Surface]).reverse(),
    cable: c.cable.map(([a, b]) => flip(a, b)).reverse(),
    fence: c.fence.map(([a, b]) => flip(a, b)).reverse(),
  };
}

export function surfaceAt(c: KoreaCourse | null, d: number): Surface {
  if (!c) return "dirt";
  for (const [a, b, s] of c.surface) if (d >= a && d < b) return s;
  return "dirt";
}

export const inRanges = (r: [number, number][], d: number) => r.some(([a, b]) => d >= a && d <= b);

/** 점에서 폴리라인까지 거리 (m, x·z 평면) */
export function distToLine(pts: [number, number][], x: number, z: number) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const dx = bx - ax;
    const dz = bz - az;
    const L = dx * dx + dz * dz;
    const t = L > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/** 지금 상태 (HUD·소리가 읽음) */
export const koreaState = {
  data: null as KoreaData | null,
  course: null as KoreaCourse | null,
  surface: "dirt" as Surface,
  /** 가장 가까운 시냇물까지 거리 (m) */
  streamDist: Infinity,
  /** 숲 속인가 (0~1) */
  forest: 0,
  /** 비법정 탐방로 위 */
  unofficial: false,
};
