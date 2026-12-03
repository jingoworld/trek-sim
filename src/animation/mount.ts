/**
 * 탈것 (v2.38, 진우님 결정: 레벨 50·100·150·200 에 선물).
 * 렌더링과 분리된 결정적 계산만 (CLAUDE.md 7번). Walker.tsx 가 타고 있는 동안 속도·체력·보상 배율을 여기서 읽고,
 * 독수리는 stepFly 로 비행한다. 모양은 lookdev/mountMesh.ts.
 *
 * 속도는 사람 보행(평지 약 5 km/h, Tobler) 대비 배율:
 *   말 ×1.8 (평보~속보 약 9 km/h) · 아이벡스 ×2.0 + 가파른 바위 비탈(55°)까지 · 해태 ×2.4 + 지치지 않음 · 독수리 비행 14~24 m/s
 *
 * 균형 (트레킹 게임이라 걷기를 대신하지 않게, 패러글라이딩 규칙과 같은 결):
 *   ① 탄 채 이동한 거리·고도는 경험치·포인트 절반(땅 탈것) / 0(독수리)
 *   ② 탈것을 쓴 코스는 완주 보상 절반, 최고 기록(보행 시간)에 넣지 않음
 *   ③ 비아페라타·터널에는 못 들어감(자동으로 내림) ④ 독수리로 나는 동안 체크포인트는 내려서 걸어 들어가야 인정
 */
export type MountId = "horse" | "ibex" | "haetae" | "eagle";

export interface MountDef {
  id: MountId;
  name: string;
  level: number;
  /** 보행 속도 배율 (독수리는 비행 속도를 따로) */
  speed: number;
  /** 오르막 체력 소모 배율 (0 = 지치지 않음) */
  drain: number;
  /** 오를 수 있는 최대 경사 (rise/run). 0 이면 신발·레벨 한계 그대로 */
  slope: number;
  /** 이동 경험치·포인트 배율 */
  xp: number;
  fly: boolean;
  /** 안장 높이 (m): 캐릭터를 이만큼 올림 */
  seat: number;
  desc: string;
}

export const MOUNTS: MountDef[] = [
  { id: "horse", name: "말", level: 50, speed: 1.8, drain: 0.3, slope: 0, xp: 0.5, fly: false, seat: 1.22, desc: "등산로를 빠르게 (걷기의 1.8배)" },
  { id: "ibex", name: "아이벡스", level: 100, speed: 2.0, drain: 0.3, slope: Math.tan((55 * Math.PI) / 180), xp: 0.5, fly: false, seat: 0.98, desc: "걷기의 2배 · 등산로 밖 바위 비탈 55°까지" },
  { id: "haetae", name: "해태", level: 150, speed: 2.4, drain: 0, slope: Math.tan((45 * Math.PI) / 180), xp: 0.5, fly: false, seat: 1.16, desc: "걷기의 2.4배 · 지치지 않음 · 비탈 45°까지" },
  { id: "eagle", name: "독수리", level: 200, speed: 1, drain: 0, slope: 0, xp: 0, fly: true, seat: 0.72, desc: "하늘을 날아 이동 (시속 50~85 km)" },
];

export const mountOf = (id: string | null | undefined) => MOUNTS.find((m) => m.id === id) ?? null;
/** 이 레벨에서 탈 수 있는 탈것 */
export const mountsFor = (level: number) => MOUNTS.filter((m) => level >= m.level);
/** 걷기 → 탈 수 있는 탈것 차례로 → 걷기 */
export function nextMount(cur: MountId | null, level: number): MountId | null {
  const list = mountsFor(level);
  if (!list.length) return null;
  const i = list.findIndex((m) => m.id === cur);
  return i < 0 ? list[0].id : i + 1 < list.length ? list[i + 1].id : null;
}

// ---------- 독수리 비행 ----------
export const FLY = {
  cruise: 14, // m/s (약 50 km/h)
  fast: 24, // W
  slow: 7, // S
  turn: 0.9, // rad/s
  climb: 6, // m/s (Space)
  minAgl: 3, // 땅 위 최소 높이
  maxAgl: 400,
  takeoffAgl: 25, // 이륙하면 이 높이까지 오름
};

export interface FlyState {
  on: boolean;
  x: number;
  y: number;
  z: number;
  heading: number; // Walker 와 같은 규약: sin = x, cos = z
  speed: number;
  dist: number;
}
export const newFly = (): FlyState => ({ on: false, x: 0, y: 0, z: 0, heading: 0, speed: FLY.cruise, dist: 0 });

export interface FlyInput {
  turn: number; // -1 ~ 1 (A·D)
  throttle: number; // -1 (S) ~ 1 (W)
  lift: number; // -1 (내려가기) ~ 1 (올라가기)
  dt: number;
}

/** 한 단계 비행. 땅 위 minAgl ~ maxAgl 사이를 유지 (부딪히지 않게 지형을 따라 들림) */
export function stepFly(f: FlyState, inp: FlyInput, ground: (x: number, z: number) => number) {
  const t = Math.max(-1, Math.min(1, inp.throttle));
  const want = t >= 0 ? FLY.cruise + (FLY.fast - FLY.cruise) * t : FLY.cruise + (FLY.cruise - FLY.slow) * t;
  f.speed += (want - f.speed) * Math.min(1, inp.dt * 1.5);
  f.heading += Math.max(-1, Math.min(1, inp.turn)) * FLY.turn * inp.dt;
  const dx = Math.sin(f.heading) * f.speed * inp.dt;
  const dz = Math.cos(f.heading) * f.speed * inp.dt;
  f.x += dx;
  f.z += dz;
  f.dist += Math.hypot(dx, dz);
  f.y += Math.max(-1, Math.min(1, inp.lift)) * FLY.climb * inp.dt;
  // 앞쪽 지형까지 보고 미리 들어 올림 (능선에 부딪히지 않게)
  const g = Math.max(ground(f.x, f.z), ground(f.x + dx * 30, f.z + dz * 30));
  if (f.y < g + FLY.minAgl) f.y += (g + FLY.minAgl - f.y) * Math.min(1, inp.dt * 4);
  const g0 = ground(f.x, f.z);
  f.y = Math.min(Math.max(f.y, g0 + 1), g0 + FLY.maxAgl);
}
