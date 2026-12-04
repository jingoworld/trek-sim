import * as THREE from "three";

/**
 * 쿼터뷰 카메라 (진우님 결정 2026-12-04: 디아블로식 위에서 비스듬히 내려다보는 시점).
 * - 높이각 52°, 거리 22 m, 화각 40° → 키 1.75 m 캐릭터가 화면 높이의 약 9~10%
 * - Q/E (모바일: ⟲ ⟳ 버튼) 로 45°씩 돌림, 휠·핀치로 16~34 m
 * - 산비탈이 카메라를 가리면 지면 위 2.5 m 로 올림
 */
export const QUARTER = {
  pitch: THREE.MathUtils.degToRad(52),
  dist: 22,
  minDist: 16,
  maxDist: 34,
  fov: 40,
  lookUp: 0.9, // 캐릭터 허리 높이를 바라봄
  follow: 7, // 따라가는 빠르기 (클수록 딱 붙음)
  yawSpeed: 6,
  clearance: 2.5,
};

export const camState = { yaw: 0, yawWant: 0, dist: QUARTER.dist, snapped: false };

/** 카메라 앞(화면 위쪽) · 오른쪽 방향 (수평, 월드 x·z) */
export function camBasis(yaw: number) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  return { fx, fz, rx: -fz, rz: fx };
}

const want = new THREE.Vector3();
const look = new THREE.Vector3();

export function updateQuarterCamera(cam: THREE.Camera, target: THREE.Vector3, ground: (x: number, z: number) => number, dt: number) {
  const k = camState.snapped ? 1 - Math.exp(-dt * QUARTER.yawSpeed) : 1;
  const d = ((camState.yawWant - camState.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  camState.yaw += d * k;
  const c = Math.cos(QUARTER.pitch);
  const s = Math.sin(QUARTER.pitch);
  const D = camState.dist;
  look.set(target.x, target.y + QUARTER.lookUp, target.z);
  want.set(look.x + Math.sin(camState.yaw) * c * D, look.y + s * D, look.z + Math.cos(camState.yaw) * c * D);
  want.y = Math.max(want.y, ground(want.x, want.z) + QUARTER.clearance);
  if (!camState.snapped) {
    cam.position.copy(want);
    camState.snapped = true;
  } else cam.position.lerp(want, 1 - Math.exp(-dt * QUARTER.follow));
  cam.lookAt(look);
}
