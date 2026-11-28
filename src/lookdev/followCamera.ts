import * as THREE from "three";

/**
 * 3인칭 추적 카메라 (다른 3인칭 어드벤처 게임의 관례를 따름)
 *
 * - 걷는 방향 뒤로 천천히 돌아감 (젤다 BotW/TotK). 옆으로 걸으면 완만하게 궤도를 돌고,
 *   카메라 쪽으로 걸어오면 돌지 않음 (원신)
 * - 마우스로 돌린 뒤 잠시 손을 떼면 자동 추적이 서서히 다시 켜짐 (원신)
 * - 바라보는 점을 진행 방향으로 조금 앞당겨 앞 풍경을 더 보여줌 (Journey)
 * - 오르막에선 올려다보고, 내리막에선 내려다봄 (언차티드)
 * - 달리기(Shift) 때 조금 뒤로 빠지고 시야각이 넓어짐 (Horizon)
 * - 지형이 시야를 가리면 앞으로 당겨짐. 빨리 당기고 천천히 복귀
 * - 위치·각도는 지수 감쇠(프레임 속도와 무관)로 부드럽게
 */

export interface CamTuning {
  fov: number;
  sprintFov: number;
  radius: number;
  sprintRadius: number;
  phi: number; // 기본 극각 (라디안, 0 = 바로 위)
  lookHeight: number; // 발 위 바라보는 높이
  lookAhead: number; // 최대 앞당김 (m)
  yawRate: number; // 뒤로 돌아가는 속도 (1/s)
  pitchRate: number;
  idleDelay: number; // 마우스 조작 후 자동 추적까지 (s)
  blendIn: number; // 자동 추적이 다시 켜지는 데 걸리는 시간 (s)
}

export const DEFAULT_TUNING: CamTuning = {
  fov: 55,
  sprintFov: 61,
  radius: 8,
  sprintRadius: 10,
  phi: THREE.MathUtils.degToRad(79), // 수평선 위 11°
  lookHeight: 1.9, // 캐릭터 가슴 조금 위 → 캐릭터가 화면 중앙 약간 아래
  lookAhead: 1.5,
  yawRate: 1.6,
  pitchRate: 1.2,
  idleDelay: 1.2,
  blendIn: 1.0,
};

export interface CamInput {
  dt: number;
  pos: THREE.Vector3; // 캐릭터 발 위치
  moving: boolean;
  moveDir: THREE.Vector3 | null; // 이동 방향 (수평 단위 벡터)
  followYaw: number | null; // 따라갈 진행 방위 (자동 걷기: 앞 코스 방향), null 이면 moveDir 사용
  sprint: boolean;
  slopeAhead: number; // 앞쪽 경사 (+ 오르막)
  sinceInput: number; // 마지막 마우스 조작 후 경과 (s)
  ground: (x: number, z: number) => number;
}

const wrap = (a: number) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class FollowCamera {
  t: CamTuning;
  private target = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private sph = new THREE.Spherical();
  private tmp = new THREE.Vector3();
  private baseRadius: number; // 사용자가 휠로 정한 거리
  private collide = Infinity; // 지형 가림으로 줄어든 거리
  private fovNow: number;

  constructor(t: CamTuning = DEFAULT_TUNING) {
    this.t = t;
    this.baseRadius = t.radius;
    this.fovNow = t.fov;
  }

  /** 캐릭터 바로 뒤로 즉시 배치 */
  snapBehind(camera: THREE.PerspectiveCamera, pos: THREE.Vector3, heading: number) {
    this.target.set(pos.x, pos.y + this.t.lookHeight, pos.z);
    this.ahead.set(0, 0, 0);
    this.baseRadius = this.t.radius;
    this.collide = Infinity;
    this.sph.set(this.t.radius, this.t.phi, heading + Math.PI);
    camera.position.copy(this.target).add(this.tmp.setFromSpherical(this.sph));
    this.fovNow = this.t.fov;
    camera.fov = this.fovNow;
    camera.updateProjectionMatrix();
  }

  get lookTarget() {
    return this.target;
  }

  /** 매 프레임: 카메라 위치와 바라보는 점을 갱신 (OrbitControls 의 마우스 회전 결과를 이어받음) */
  update(camera: THREE.PerspectiveCamera, prevTarget: THREE.Vector3, input: CamInput) {
    const dt = input.dt;
    const t = this.t;

    // 1) 현재 각도 = 마우스로 돌린 결과 포함
    this.sph.setFromVector3(this.tmp.copy(camera.position).sub(prevTarget));
    // 사용자가 휠로 바꾼 거리 기억 (지형 충돌로 줄어든 경우는 제외)
    if (input.sinceInput < 0.3 && this.sph.radius < this.collide - 0.5)
      this.baseRadius = THREE.MathUtils.clamp(this.sph.radius, 4, 60);

    // 2) 바라보는 점: 발 + 높이 + 진행 방향으로 앞당김
    // 앞당김은 카메라 시선 방향 성분만 (옆으로 걸을 때 캐릭터가 화면 구석으로 밀리지 않게)
    const wantAhead = this.tmp.set(0, 0, 0);
    if (input.moving && input.moveDir) {
      const camYaw0 = this.sph.theta + Math.PI;
      const fx = Math.sin(camYaw0);
      const fz = Math.cos(camYaw0);
      const along = Math.max(0, input.moveDir.x * fx + input.moveDir.z * fz);
      wantAhead.set(fx, 0, fz).multiplyScalar(along * t.lookAhead * (input.sprint ? 1.4 : 1));
    }
    this.ahead.lerp(wantAhead, damp(2.5, dt));
    this.target.set(input.pos.x + this.ahead.x, input.pos.y + t.lookHeight, input.pos.z + this.ahead.z);

    // 3) 자동 추적 (마우스 조작 후 잠시 쉬면 서서히 켜짐)
    const blend = THREE.MathUtils.clamp((input.sinceInput - t.idleDelay) / t.blendIn, 0, 1);
    if (input.moving && blend > 0) {
      const yaw =
        input.followYaw ?? (input.moveDir ? Math.atan2(input.moveDir.x, input.moveDir.z) : null);
      if (yaw !== null) {
        const want = yaw + Math.PI; // 진행 방향의 뒤
        const diff = wrap(want - this.sph.theta);
        // 이동 방향과 카메라 시선의 각도: 앞으로(0) 빨리, 옆으로(90°) 천천히, 카메라 쪽으로(180°) 안 돔
        const camYaw = this.sph.theta + Math.PI;
        const facing = Math.cos(wrap(yaw - camYaw)); // 1 앞, 0 옆, -1 뒤
        const w = THREE.MathUtils.clamp((facing + 0.35) / 1.35, 0, 1);
        this.sph.theta += diff * damp(t.yawRate * (0.25 + 0.75 * w) * w, dt) * blend;
      }
      // 경사에 따라 위·아래로
      const wantPhi = THREE.MathUtils.clamp(t.phi + THREE.MathUtils.clamp(input.slopeAhead, -0.6, 0.6) * 0.35, 1.05, 1.55);
      this.sph.phi += (wantPhi - this.sph.phi) * damp(t.pitchRate, dt) * blend;
    }
    // 거리: 휠로 정한 값 유지(지형 충돌 뒤에도 복귀), 달리기 때만 조금 뒤로
    const wantR = this.baseRadius + (input.sprint && input.moving ? t.sprintRadius - t.radius : 0);
    this.sph.radius += (wantR - this.sph.radius) * damp(2, dt);

    // 4) 지형 가림: 먼저 카메라를 위로 올려 보고(오르막 뒤에서 흔한 상황), 그래도 가리면 앞으로 당김
    const full = Math.max(this.sph.radius, 0.1);
    const blockedAt = (phi: number) => {
      const d = this.tmp.setFromSpherical(new THREE.Spherical(1, phi, this.sph.theta));
      for (let i = 2; i <= 20; i++) {
        const rr = (full * i) / 20;
        if (input.ground(this.target.x + d.x * rr, this.target.z + d.z * rr) + 0.8 > this.target.y + d.y * rr)
          return rr;
      }
      return Infinity;
    };
    let phi = this.sph.phi;
    let hit = blockedAt(phi);
    for (let k = 0; k < 8 && hit < full && phi > 0.75; k++) {
      phi -= 0.06;
      hit = blockedAt(phi);
    }
    // 올린 각도는 부드럽게 반영 (가리는 동안 유지, 풀리면 3)의 복귀 로직이 천천히 내림)
    if (phi < this.sph.phi) this.sph.phi += (phi - this.sph.phi) * damp(6, dt);
    const hitR = hit < full ? Math.max(4, hit - full / 20) : full;
    // 빨리 당기고 천천히 복귀
    this.collide = hitR < this.collide ? hitR : this.collide + (hitR - this.collide) * damp(1.5, dt);
    const r = Math.min(full, this.collide);
    const dir = this.tmp.setFromSpherical(new THREE.Spherical(1, this.sph.phi, this.sph.theta));

    camera.position.copy(this.target).addScaledVector(dir, r);
    const gy = input.ground(camera.position.x, camera.position.z) + 1.0;
    if (camera.position.y < gy) camera.position.y = gy;

    // 5) 달리기 시야각
    const wantFov = input.sprint && input.moving ? t.sprintFov : t.fov;
    this.fovNow += (wantFov - this.fovNow) * damp(3, dt);
    if (Math.abs(camera.fov - this.fovNow) > 0.01) {
      camera.fov = this.fovNow;
      camera.updateProjectionMatrix();
    }
  }
}
