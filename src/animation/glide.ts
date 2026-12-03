/**
 * 패러글라이딩 비행 (v2.30, 진우님 결정 6번 '활공 시 패널티 고려').
 * 렌더링과 분리된 결정적 계산만 (CLAUDE.md 7번). Walker.tsx 가 매 프레임 stepGlide 를 부르고 결과 위치로 캐릭터를 옮긴다.
 *
 * 실제 입문용 패러글라이더(EN-A) 기준 수치:
 *   트림 속도 약 36 km/h (10 m/s), 최소 침하율 약 1.1 m/s → 활공비 약 9:1. 브레이크를 당기면 느려지며 침하가 조금 늘고,
 *   좌우 브레이크로 선회(최대 약 0.6 rad/s). 실제 이륙은 경사 20° 이상 비탈에서 몇 걸음 달려 날개를 띄운다.
 *
 * 패널티(트레킹 게임이라 걷기를 대신하지 않게):
 *   ① 레벨 17 부터 (GLIDE_LEVEL, v2.37) ② 이륙에 체력 25, 비행 중 매초 2 (팔로 브레이크를 잡고 버팀) — 체력이 바닥나면 급하강
 *   ③ 비행한 거리는 경험치·포인트 0, 체크포인트도 땅에 내려 걸어 들어가야 인정
 *   ④ 비행을 쓴 코스는 완주 보상 절반, 최고 기록(보행 시간)에 넣지 않음 ⑤ 비아페라타·터널 안에서는 이륙 불가
 */
export const GLIDE = {
  trim: 10, // m/s 수평 (브레이크 없음)
  slow: 7, // m/s (양쪽 브레이크 끝까지)
  sinkTrim: 1.15, // m/s
  sinkSlow: 1.5, // m/s
  sinkTired: 3.2, // 체력이 바닥났을 때
  turn: 0.6, // rad/s
  launchCost: 25, // 체력
  drainPerSec: 2,
  /** 이륙 조건: 바라보는 방향 30 m 앞이 이만큼 낮아야 (≈ 22°) */
  launchDrop: 12,
  /** 땅에서 이 높이 아래로 내려오면 착륙 */
  landAt: 0.35,
};

export interface GlideState {
  on: boolean;
  x: number;
  y: number;
  z: number;
  heading: number; // x→z 평면 (Walker 와 같은 규약: sin = x, cos = z)
  /** 비행한 수평 거리 (m) */
  dist: number;
  /** 이번 코스에서 비행을 쓴 적 있는지 */
  used: boolean;
}

export const newGlide = (): GlideState => ({ on: false, x: 0, y: 0, z: 0, heading: 0, dist: 0, used: false });

/** 이륙할 수 있는지: 앞쪽이 충분히 내려가는 비탈인지 (ground: 지형 높이 함수) */
export function canLaunch(ground: (x: number, z: number) => number, x: number, z: number, heading: number) {
  const h0 = ground(x, z);
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  // 30 m 앞과 15 m 앞 모두 내려가야 (작은 턱·도랑에서 뜨지 않게)
  return h0 - ground(x + fx * 30, z + fz * 30) >= GLIDE.launchDrop && h0 - ground(x + fx * 15, z + fz * 15) >= GLIDE.launchDrop * 0.4;
}

export interface GlideInput {
  /** -1 (왼쪽 브레이크) ~ 1 (오른쪽) */
  turn: number;
  /** 0 (손 놓음) ~ 1 (양쪽 브레이크) — 뒤로(S) 당기면 느리게 */
  brake: number;
  tired: boolean;
  dt: number;
}

/** 한 단계 진행. 반환: 착륙했으면 true */
export function stepGlide(g: GlideState, inp: GlideInput, ground: (x: number, z: number) => number): boolean {
  const b = Math.min(1, Math.max(0, inp.brake));
  const v = GLIDE.trim + (GLIDE.slow - GLIDE.trim) * b;
  const sink = inp.tired ? GLIDE.sinkTired : GLIDE.sinkTrim + (GLIDE.sinkSlow - GLIDE.sinkTrim) * b;
  g.heading += Math.max(-1, Math.min(1, inp.turn)) * GLIDE.turn * inp.dt;
  const dx = Math.sin(g.heading) * v * inp.dt;
  const dz = Math.cos(g.heading) * v * inp.dt;
  g.x += dx;
  g.z += dz;
  g.y -= sink * inp.dt;
  g.dist += Math.hypot(dx, dz);
  const gy = ground(g.x, g.z);
  if (g.y - gy < GLIDE.landAt) {
    g.y = gy;
    g.on = false;
    return true;
  }
  return false;
}
