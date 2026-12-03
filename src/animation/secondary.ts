import type { V3 } from "./vec";

/**
 * 보조 물리: 배낭 (스프링-댐퍼, CLAUDE.md 4번). 스카프 두 마디는 v2.30 에 뺌 (꼬리 없는 버프, 진우님 결정).
 * 몸의 가속도(관성)에 반응. 렌더링과 분리된 결정적 적분.
 * 각 뼈는 x(앞뒤 흔들림), z(좌우) 두 각도 스프링.
 */
interface Spring {
  ax: number;
  az: number;
  vx: number;
  vz: number;
}

export interface SecondaryState {
  pack: Spring;
  t: number;
}

const s0 = (): Spring => ({ ax: 0, az: 0, vx: 0, vz: 0 });
export const newSecondary = (): SecondaryState => ({ pack: s0(), t: 0 });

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
export function stepSecondary(st: SecondaryState, accel: V3, _vel: V3, _wind: V3, dt: number) {
  st.t += dt;
  const h = Math.min(dt, 1 / 30);
  // 배낭: 걸음 출렁임(수직 가속) + 앞뒤 관성, 작게
  step(st.pack, Math.max(-0.12, Math.min(0.12, accel.z * 0.012 - accel.y * 0.01)), Math.max(-0.08, Math.min(0.08, -accel.x * 0.01)), 90, 0.5, h);
  return {
    pack: { x: st.pack.ax, z: st.pack.az },
  };
}
