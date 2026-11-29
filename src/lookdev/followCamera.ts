import * as THREE from "three";

/**
 * 3인칭 추적 카메라 — 원신(PC) 조작감을 모티브로
 *
 * - 마우스 이동 = 시점 회전 (포인터 잠금, 커서 숨김). Alt/Esc 로 커서 표시
 *   포인터 잠금이 막힌 환경(iframe 등)에서는 드래그로 회전
 * - 휠 = 줌 (2.5 ~ 16 m, 부드럽게)
 * - 위아래 각도 제한: 아래에서 올려다보기 ~ 위에서 내려다보기. 올려다보면 카메라가 지면에 닿으며 다가옴
 * - 자동 추적은 '움직이는 중 + 잠시 마우스를 안 쓸 때' 좌우로만 완만하게 (상하 각도는 건드리지 않음)
 * - 지형·건물이 가리면 빨리 당기고 천천히 복귀
 * - 카메라 상태(방위·고도각·거리)를 이 클래스가 직접 소유 → 다른 컨트롤과 다투지 않음
 */

export interface CamTuning {
  fov: number;
  minDist: number;
  maxDist: number;
  startDist: number;
  minPitch: number; // 라디안, 수평 기준 (- = 아래에서 올려다봄)
  maxPitch: number; // + = 위에서 내려다봄
  startPitch: number;
  lookHeight: number; // 발 위 바라보는 높이
  mouseSens: number; // rad/px (포인터 잠금)
  dragSens: number; // rad/px (드래그)
  zoomSens: number;
  followRate: number; // 자동 좌우 추적 속도 (1/s)
  idleDelay: number; // 마우스 조작 후 자동 추적까지 (s)
  blendIn: number; // 자동 추적이 다시 켜지는 데 걸리는 시간 (s)
}

export const DEFAULT_TUNING: CamTuning = {
  fov: 55,
  minDist: 2.5,
  maxDist: 40,
  startDist: 12,
  minPitch: THREE.MathUtils.degToRad(-35),
  maxPitch: THREE.MathUtils.degToRad(70),
  startPitch: THREE.MathUtils.degToRad(10),
  lookHeight: 1.7,
  mouseSens: 0.0024,
  dragSens: 0.005,
  zoomSens: 0.0012,
  followRate: 0.9,
  idleDelay: 0.8,
  blendIn: 1.2,
};

export interface CamFrame {
  dt: number;
  pos: THREE.Vector3; // 캐릭터 발 위치
  moving: boolean;
  moveYaw: number | null; // 진행 방위 (자동 걷기는 앞 코스 방향)
  ground: (x: number, z: number) => number;
  blocked?: (p: THREE.Vector3) => boolean; // 건물 등 (선택)
}

/** 카메라 구의 반지름 (m). 근평면(0.3 m, 시야 55°)의 반대각선 약 0.3 m 보다 넉넉하게 */
const CLEARANCE = 0.6;

const wrap = (a: number) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class FollowCamera {
  t: CamTuning;
  /** 카메라가 있는 쪽의 방위 (캐릭터 기준). 0 = +z */
  yaw = 0;
  pitch: number;
  dist: number;
  private distNow: number;
  /** 지면 때문에 올린 높이 (부드럽게 감쇠) */
  private push = 0;
  /** 실제 카메라–바라보는 점 거리 (가림으로 줄어든 값) */
  camDist = 8;
  private collide = Infinity;
  private target = new THREE.Vector3();
  private smoothPos = new THREE.Vector3();
  private lastInput = -1e9;
  private dir = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(t: CamTuning = DEFAULT_TUNING) {
    this.t = t;
    this.pitch = t.startPitch;
    this.dist = t.startDist;
    this.distNow = t.startDist;
  }

  get lookTarget() {
    return this.target;
  }

  /** 카메라가 보는 수평 방위 (캐릭터 이동 기준) */
  get viewYaw() {
    return this.yaw + Math.PI;
  }

  /** 터널 안: 캐릭터 바로 뒤 낮게 (산 밖에서 보면 안 보이므로) */
  tunnel = false;
  private tunnelBlend = 0;

  /** 1인칭: 캐릭터 눈높이에서 보기 (비아페라타 급경사 등) */
  fpv = false;
  /** 1인칭 시선 위아래 (라디안, + 위) */
  fpvPitch = 0;
  private fpvBlend = 0;
  private eye = new THREE.Vector3();
  private look = new THREE.Vector3();
  private tpPos = new THREE.Vector3();

  /** 마우스 이동량 적용 */
  rotate(dx: number, dy: number, locked: boolean) {
    const s = locked ? this.t.mouseSens : this.t.dragSens;
    this.yaw -= dx * s;
    if (this.fpv) this.fpvPitch = THREE.MathUtils.clamp(this.fpvPitch - dy * s, -1.35, 1.35);
    else this.pitch = THREE.MathUtils.clamp(this.pitch + dy * s, this.t.minPitch, this.t.maxPitch);
    this.lastInput = performance.now();
  }

  zoom(deltaY: number) {
    this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(deltaY * this.t.zoomSens), this.t.minDist, this.t.maxDist);
    this.lastInput = performance.now();
  }

  /** 캐릭터 바로 뒤로 즉시 배치 */
  snapBehind(camera: THREE.PerspectiveCamera, pos: THREE.Vector3, heading: number) {
    this.yaw = heading + Math.PI;
    this.pitch = this.t.startPitch;
    this.smoothPos.copy(pos);
    this.collide = Infinity;
    this.distNow = this.dist;
    camera.fov = this.t.fov;
    camera.updateProjectionMatrix();
  }

  /** 캐릭터 뒤로 돌리기 (C 키) */
  recenter(heading: number) {
    this.yaw += wrap(heading + Math.PI - this.yaw);
    this.pitch = this.t.startPitch;
  }

  /** 점 주변(반지름 0.8 m)에서 가장 높은 지면 — 경사지에서 구가 옆 땅을 파고들지 않게 */
  private groundUnder(f: CamFrame, x: number, z: number) {
    const r = 0.8;
    return Math.max(f.ground(x, z), f.ground(x + r, z), f.ground(x - r, z), f.ground(x, z + r), f.ground(x, z - r));
  }

  update(camera: THREE.PerspectiveCamera, f: CamFrame) {
    const dt = f.dt;
    const t = this.t;

    // 캐릭터 위치를 살짝 감쇠해 따라감 (발걸음 흔들림 흡수)
    this.smoothPos.lerp(f.pos, damp(18, dt));
    this.target.set(this.smoothPos.x, this.smoothPos.y + t.lookHeight, this.smoothPos.z);

    // 자동 좌우 추적: 움직이는 중이고 잠시 마우스를 쓰지 않을 때만
    const since = (performance.now() - this.lastInput) / 1000;
    const blend = THREE.MathUtils.clamp((since - t.idleDelay) / t.blendIn, 0, 1);
    if (!this.fpv && f.moving && f.moveYaw !== null && blend > 0) {
      const want = f.moveYaw + Math.PI;
      const diff = wrap(want - this.yaw);
      // 카메라 쪽으로 걸어올 때는 돌지 않음, 옆걸음은 천천히
      const facing = Math.cos(wrap(f.moveYaw - this.viewYaw)); // 1 앞, 0 옆, -1 뒤
      const w = THREE.MathUtils.clamp((facing + 0.7) / 1.7, 0, 1);
      this.yaw += diff * damp(t.followRate * w, dt) * blend;
    }

    // 줌은 부드럽게 (터널 안에서는 2.6 m 로 바짝)
    this.tunnelBlend += ((this.tunnel ? 1 : 0) - this.tunnelBlend) * damp(this.tunnel ? 12 : 4, dt);
    const wantDist = this.dist + (2.6 - this.dist) * this.tunnelBlend;
    this.distNow += (wantDist - this.distNow) * damp(10, dt);

    // 방향 벡터 (바라보는 점 → 카메라)
    // 시야를 가리는 지형·물체는 당기지 않고 점무늬로 비워 보여준다(materials.ts seeThrough).
    // 예전처럼 가릴 때마다 카메라를 당겼다 놓으면 먼 거리에서 덜덜 떨림 → 거리는 사용자가 정한 대로 유지
    const pitch = this.pitch + (0.12 - this.pitch) * this.tunnelBlend;
    const cp = Math.cos(pitch);
    this.dir.set(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
    const r = this.distNow;
    this.camDist = r;

    camera.position.copy(this.target).addScaledVector(this.dir, r);
    // 카메라를 '점'이 아니라 반지름 CLEARANCE 의 구로 보고 지면 위에 둔다 (근평면이 땅을 파고들어 땅 너머가 보이지 않게)
    const gy = this.groundUnder(f, camera.position.x, camera.position.z) + CLEARANCE;
    // 지면 위로 올리는 양도 부드럽게 (울퉁불퉁한 땅에서 떨리지 않게)
    const push = Math.max(0, gy - camera.position.y);
    // 터널 안에서는 바로 내려옴 (산 표면에 걸려 있지 않게)
    this.push = push > this.push || this.tunnel ? push : this.push + (push - this.push) * damp(4, dt);
    camera.position.y += this.push;
    if (camera.position.y < gy) camera.position.y = gy;

    // 1인칭 섞기: 눈높이(1.62 m)에서 시선 방향으로. 전환은 0.3초 정도에 부드럽게
    this.fpvBlend += ((this.fpv ? 1 : 0) - this.fpvBlend) * damp(9, dt);
    if (this.fpvBlend > 0.001) {
      const vy = this.viewYaw;
      const cp2 = Math.cos(this.fpvPitch);
      this.eye.set(this.smoothPos.x, this.smoothPos.y + 1.62, this.smoothPos.z);
      // 눈이 바위 속으로 들어가지 않게 (가파른 벽에서는 주변 지면이 눈보다 높을 수 있음)
      const ge = this.groundUnder(f, this.eye.x, this.eye.z) + 0.35;
      if (this.eye.y < ge) this.eye.y = ge;
      this.look.set(Math.sin(vy) * cp2, Math.sin(this.fpvPitch), Math.cos(vy) * cp2).add(this.eye);
      this.tpPos.copy(camera.position);
      camera.position.lerpVectors(this.tpPos, this.eye, this.fpvBlend);
      this.look.lerp(this.target, 1 - this.fpvBlend);
      camera.lookAt(this.look);
      this.camDist = r * (1 - this.fpvBlend);
    } else {
      camera.lookAt(this.target);
    }
  }
}
