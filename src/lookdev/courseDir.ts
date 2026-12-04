import { COURSES } from "../game/catalog";
import type { CourseData, Junction, TerrainData } from "./terrainData";

/**
 * 코스 방향 뒤집기. 지형·노면은 그대로이고 '걷는 순서'만 바뀐다.
 * 거리 d → (전체 - d), 체크포인트 순서·상승/하강·예상 시간·갈림길 방향·비아페라타/터널 구간을 함께 뒤집는다.
 */
export function totalOf(c: CourseData) {
  let t = 0;
  for (let i = 1; i < c.points.length; i++)
    t += Math.hypot(c.points[i][0] - c.points[i - 1][0], c.points[i][2] - c.points[i - 1][2]);
  return t;
}

/** 일주 코스인가 (출발점 = 도착점) */
export const isLoop = (c: CourseData) => {
  const a = c.points[0];
  const b = c.points[c.points.length - 1];
  return Math.hypot(a[0] - b[0], a[2] - b[2]) < 60;
};

export function reverseCourse(c: CourseData): CourseData {
  const T = totalOf(c);
  const loop = isLoop(c);
  const r = (d: number) => Math.max(0, Math.min(T, T - d));
  // 일주는 출발점(d=0)을 그대로 두고 나머지를 거꾸로, 편도·왕복은 전체를 거꾸로
  const cps = loop
    ? [{ ...c.checkpoints[0], d: 0 }, ...c.checkpoints.slice(1).map((p) => ({ ...p, d: r(p.d) })).reverse()]
    : c.checkpoints.map((p) => ({ ...p, d: r(p.d) })).reverse();
  const up = c.stats.descent;
  const down = c.stats.ascent;
  const th = c.stats.km / 4;
  const tv = up / 300 + down / 500;
  return {
    ...c,
    points: [...c.points].reverse(),
    profile: [...c.profile].reverse().map(([d, y]) => [r(d), y] as [number, number]),
    checkpoints: cps,
    stats: { ...c.stats, ascent: up, descent: down, hours: Math.max(th, tv) + Math.min(th, tv) / 2 },
    junctions: c.junctions
      .map((j): Junction => ({ ...j, d: r(j.d), route: [-j.route[0], -j.route[1]] }))
      .sort((a, b) => a.d - b.d),
    ferrata: (c.ferrata ?? []).map(([a, b]) => [r(b), r(a)] as [number, number]).reverse(),
    tunnels: (c.tunnels ?? []).map(([a, b]) => [r(b), r(a)] as [number, number]).reverse(),
    switchbacks: (c.switchbacks ?? []).map(([a, b]) => [r(b), r(a)] as [number, number]).reverse(),
  };
}

/** 같은 길로 갔다 오는 왕복 코스는 역방향이 정방향과 같음 */
export const NO_REVERSE = new Set(["cadini"]);

/** 화면에 보일 코스 이름 */
export function courseTitle(id: string, reverse: boolean) {
  const name = COURSES.find((c) => c.id === id)?.name ?? id;
  if (!reverse) return name;
  if (name.includes("→")) {
    const [a, b] = name.split("→").map((x) => x.trim());
    return `${b} → ${a}`;
  }
  return id === "trecime" ? `${name} (시계 방향)` : `${name} (역방향)`;
}

/** 출발점·도착점 좌표 (이어 걷기 판정용) */
export function endpoints(c: CourseData, reverse: boolean) {
  const first = c.points[0];
  const last = c.points[c.points.length - 1];
  const [s, e] = reverse ? [last, first] : [first, last];
  return { start: { x: s[0], z: s[2] }, end: { x: e[0], z: e[2] } };
}

/** 위치 p 에서 radius 안에 출발점이 있는 (코스, 방향) 목록 — 지금 걸을 수 있는 코스만 */
export function connectable(data: TerrainData, p: { x: number; z: number }, radius: number) {
  const out: { id: string; reverse: boolean; dist: number }[] = [];
  for (const [id, c] of Object.entries(data.features.courses)) {
    if (!COURSES.find((k) => k.id === id)?.playable) continue;
    for (const reverse of NO_REVERSE.has(id) ? [false] : [false, true]) {
      const { start } = endpoints(c, reverse);
      const dist = Math.hypot(start.x - p.x, start.z - p.z);
      // 일주 코스는 출발점=도착점이라 역방향 출발점도 같은 곳
      if (dist < radius) out.push({ id, reverse, dist });
    }
  }
  return out.sort((a, b) => a.dist - b.dist);
}
