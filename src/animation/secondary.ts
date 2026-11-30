import type { V3 } from "./vec";

/**
 * 보조 물리: 스카프 두 마디 + 배낭 (2~3본 스프링-댐퍼, CLAUDE.md 4번).
 * 몸의 가속도(관성)와 바람 방향(모델 공간)에 반응. 렌더링과 분리된 결정적 적분.
 * 각 뼈는 x(앞뒤 흔들림), z(좌우) 두 각도 스프링.
 */
interface Spring {
  ax: number;
  az: number;
  vx: number;
  vz: number;
}

export interface SecondaryState {
  scarf1: Spring;
  scarf2: Spring;
  pack: Spring;
  t: number;
}

const s0 = (): Spring => ({ ax: 0, az: 0, vx: 0, vz: 0 });
export const newSecondary = (): SecondaryState => ({ scarf1: s0(), scarf2: s0(), pack: s0(), t: 0 });

function step(sp: Spring, tx: number, tz: number, k: number, damping: number, dt: number) {
  const c = 2 * Math.sqrt(k) * damping;
  sp.vx += (k * (tx - sp.ax) - c * sp.vx) * dt;
  sp.vz += (k * (tz - sp.az) - c * sp.vz) * dt;
  sp.ax += sp.vx * dt;
  sp.az += sp.vz * dt;
}

/**
 * accel: 몸 가속도 (모델 공간, m/s²) · vel: 몸 속도 (모델 공간) · wind: 바람 (모델 공간, m/s)
 * 반환: 각 뼈의 로컬 회전 (x, z rad)
 */
export function stepSecondary(st: SecondaryState, accel: V3, vel: V3, wind: V3, dt: number) {
  st.t += dt;
  const h = Math.min(dt, 1 / 30);
  // 상대 바람 = 바람 - 몸 속도. 스카프는 상대 바람 쪽으로 날리고(뒤로 x+), 가속하면 관성으로 뒤로
  const rw = { x: wind.x - vel.x, z: wind.z - vel.z };
  const gust = 0.85 + 0.15 * Math.sin(st.t * 2.3) * Math.sin(st.t * 0.7);
  const flapX = Math.min(1.1, Math.max(-0.2, -rw.z * 0.22 * gust)) + accel.z * 0.03;
  const flapZ = Math.max(-0.8, Math.min(0.8, rw.x * 0.18 * gust - accel.x * 0.03));
  const flutter = Math.sin(st.t * 11) * 0.06 * Math.min(1, Math.hypot(rw.x, rw.z) / 4);
  step(st.scarf1, 0.15 + flapX, flapZ, 45, 0.35, h);
  step(st.scarf2, 0.1 + flapX * 0.6 + flutter, flapZ * 0.6, 30, 0.3, h);
  // 배낭: 걸음 출렁임(수직 가속) + 앞뒤 관성, 작게
  step(st.pack, Math.max(-0.12, Math.min(0.12, accel.z * 0.012 - accel.y * 0.01)), Math.max(-0.08, Math.min(0.08, -accel.x * 0.01)), 90, 0.5, h);
  return {
    scarf1: { x: st.scarf1.ax, z: st.scarf1.az },
    scarf2: { x: st.scarf2.ax, z: st.scarf2.az },
    pack: { x: st.pack.ax, z: st.pack.az },
  };
}
