import { isTouchDevice } from "./touchInput";
import * as THREE from "three";

/**
 * 3인칭 추적 카메라 — PC 3인칭 액션 게임의 조작감
 *
 * - 마우스 이동 = 시점 회전 (포인터 잠금, 커서 숨김). Alt/Esc 로 커서 표시
 *   포인터 잠금이 막힌 환경(iframe 등)에서는 드래그로 회전
 * - 줌 (v2.29 다시 설계): 마우스 휠 한 칸 = 거리 단계 한 칸(ZOOM_STEPS 7단계, 2.2 ~ 40 m, 6칸이면 끝에서 끝),
 *   트랙패드 두 손가락·핀치와 휴대폰 핀치는 손가락만큼 연속(비율 그대로), 약 0.25초에 부드럽게 감속하며 도착
 * - 위아래 각도 제한: 아래에서 올려다보기 ~ 위에서 내려다보기. 올려다보면 카메라가 지면에 닿으며 다가옴
 * - 자동 추적은 '움직이는 중 + 잠시 마우스를 안 쓸 때' 좌우로만 완만하게 (상하 각도는 건드리지 않음)
 * - 지형 충돌 (v2.29): 카메라→캐릭터 시선을 지형이 가리면 투명하게 비우지 않고(풍경이 안 보이게 됨)
 *   ① 먼저 카메라를 위로 들어 올려(고도각 +최대 16°) 능선 너머로 내려다보고, ② 그래도 가리면 캐릭터 쪽으로 당김.
 *   가릴 때는 빨리(0.15초), 풀릴 때는 잠시 기다렸다 천천히(1~2초) 돌아가 떨리지 않음. 투명 처리는 바위·건물 같은 작은 가림만
 * - 카메라 상태(방위·고도각·거리)를 이 클래스가 직접 소유 → 다른 컨트롤과 다투지 않음
 * - (CLAUDE.md 5번) 탐험: 시야 52°, 캐릭터가 화면 높이의 약 15~20 %, 삼분할처럼 캐릭터를 화면 왼쪽 1/3 쪽으로 살짝 비켜 둠
 *   클라이밍: 부드럽게 가까이(4.2 m) 당기고, 벽 바깥 비스듬히 옆·약간 아래에서 올려다봐 손잡이·벽 윤곽·발아래 높이가 보이게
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
  thirds: number; // 캐릭터를 화면 가로 어디에 둘지 (NDC, -0.33 = 왼쪽 1/3 선). 0 = 가운데
  climbDist: number; // 클라이밍 때 거리 (m)
  climbPitch: number; // 클라이밍 때 고도각 (- = 아래에서 올려다봄)
  climbSide: number; // 클라이밍 때 벽 바깥에서 옆으로 돌린 각 (rad)
}

export const DEFAULT_TUNING: CamTuning = {
  fov: 52,
  minDist: 2.2,
  maxDist: 40,
  startDist: 10.5,
  minPitch: THREE.MathUtils.degToRad(-35),
  maxPitch: THREE.MathUtils.degToRad(70),
  startPitch: THREE.MathUtils.degToRad(10),
  lookHeight: 1.7,
  mouseSens: 0.0024,
  dragSens: 0.005,
  zoomSens: 0.0012,
  followRate: 0.9,
  // 휴대폰: 손을 뗀 뒤 2.5초 동안은 맞춘 시점을 유지 (0.8초면 걷는 중 바로 캐릭터 뒤로 돌아가 미세 조정이 안 됨, v2.20)
  idleDelay: isTouchDevice() ? 2.5 : 0.8,
  blendIn: 1.2,
  thirds: -0.2,
  climbDist: 4.2,
  climbPitch: THREE.MathUtils.degToRad(-12),
  climbSide: 0.5,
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

/** 휠 한 칸씩 오가는 거리 단계 (m). 몇 칸이면 가까이 ~ 멀리 */
export const ZOOM_STEPS = [2.2, 3.6, 6, 10.5, 16, 25, 40];
/** 가림 해소용 고도각 최대 증가 (rad) */
const MAX_LIFT = THREE.MathUtils.degToRad(16);

const wrap = (a: number) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class FollowCamera {
  t: CamTuning;
  /** 카메라가 있는 쪽의 방위 (캐릭터 기준). 0 = +z */
  yaw = 0;
  pitch: number;
  /** 바라보는 쪽 오르막 경사각 (부드럽게, rad) */
  private upSlope = 0;
  dist: number;
  private distNow: number;
  /** 지면 때문에 올린 높이 (부드럽게 감쇠) */
  private push = 0;
  /** 실제 카메라–바라보는 점 거리 (가림으로 줄어든 값) */
  camDist = 8;
  /** 투시 (v2.35): 지형 가림을 카메라 이동(올림·당김)으로 피하지 않음 — 가리는 것은 셰이더가 잘라 냄 */
  xray = false;
  /** 가림 해소: 들어 올린 고도각 (rad), 당긴 비율 (1 = 당기지 않음) — 둘 다 부드럽게 */
  private lift = 0;
  private pull = 1;
  private liftHold = 0;
  private pullHold = 0;
  private cTest = new THREE.Vector3();
  private head = new THREE.Vector3();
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

  /** 클라이밍 정도 0~1 (Walker 가 넣음), 벽을 향한 방위 */
  climb = 0;
  wallYaw = 0;
  private climbBlend = 0;
  private shift = new THREE.Vector3();

  /**
   * 지그재그 철계단 (v2.48, 진우님 '카메라도 옆에서'): 계단이 오르는 축 방향(수평 단위 벡터). 있으면 카메라가 벽 아래쪽에서
   * 축을 따라 올려다봄 → 좌우로 꺾이는 계단 칸마다 캐릭터가 옆모습으로 화면을 가로지르고, 위쪽 계단들이 지그재그로 보임
   */
  zig: { ax: number; az: number } | null = null;
  private zigBlend = 0;
  private zigYaw = 0;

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

  /** 연속 줌 (트랙패드 스크롤 등): deltaY 픽셀 */
  zoom(deltaY: number) {
    this.zoomBy(Math.exp(deltaY * this.t.zoomSens));
  }

  /** 거리 배율 (핀치: 손가락 사이 거리 비) */
  zoomBy(mul: number) {
    this.dist = THREE.MathUtils.clamp(this.dist * mul, this.t.minDist, this.t.maxDist);
    this.lastInput = performance.now();
  }

  /** 단계 줌: dir > 0 멀리, < 0 가까이 (마우스 휠 한 칸) */
  zoomStep(dir: number) {
    const cur = this.dist;
    let next = cur;
    if (dir > 0) next = ZOOM_STEPS.find((s) => s > cur * 1.08) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
    else next = [...ZOOM_STEPS].reverse().find((s) => s < cur / 1.08) ?? ZOOM_STEPS[0];
    this.dist = THREE.MathUtils.clamp(next, this.t.minDist, this.t.maxDist);
    this.lastInput = performance.now();
  }

  /** 휠 이벤트 해석: 마우스 휠(줄 단위·큰 값) = 단계, 트랙패드(작은 픽셀 값) = 연속, 트랙패드 핀치(ctrlKey) = 연속(빠르게) */
  wheel(e: { deltaY: number; deltaMode: number; ctrlKey: boolean }) {
    if (e.ctrlKey) return this.zoomBy(Math.exp(THREE.MathUtils.clamp(e.deltaY, -50, 50) * 0.012));
    const notch = e.deltaMode === 1 || e.deltaMode === 2 || Math.abs(e.deltaY) >= 48;
    if (notch) {
      // 빠르게 돌린 휠이 한 프레임에 여러 이벤트 → 각각 한 칸 (너무 잦은 중복은 40 ms 로 거름)
      const now = performance.now();
      if (now - this.lastStep < 40 && Math.sign(e.deltaY) === this.lastStepDir) return;
      this.lastStep = now;
      this.lastStepDir = Math.sign(e.deltaY);
      return this.zoomStep(e.deltaY);
    }
    this.zoom(e.deltaY * 2.6);
  }
  private lastStep = 0;
  private lastStepDir = 0;

  /** 캐릭터 바로 뒤로 즉시 배치 */
  snapBehind(camera: THREE.PerspectiveCamera, pos: THREE.Vector3, heading: number) {
    this.yaw = heading + Math.PI;
    this.pitch = this.t.startPitch;
    this.smoothPos.copy(pos);
    this.lift = 0;
    this.pull = 1;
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

  /**
   * 고도각 pitch, 거리 r 의 카메라에서 캐릭터 가슴(head)까지 시선이 지형에 가리는지.
   * 반환: 1 = 트임, < 1 = 캐릭터에서 그 비율 거리에서 처음 가림 (그 앞까지 당기면 됨)
   * 그려지는 지형은 LOD 로 높이 자료와 조금 다르므로 카메라 쪽으로 갈수록 여유를 크게
   */
  private occlusion(f: CamFrame, pitch: number, r: number) {
    const cp = Math.cos(pitch);
    const side = this.sideOff;
    // 가슴 → 카메라 벡터 (삼분할 옆 이동 포함)
    const ox = Math.sin(this.yaw) * cp * r + this.shift.x * side;
    let oy = Math.sin(pitch) * r + (this.t.lookHeight - 1.3);
    const oz = Math.cos(this.yaw) * cp * r + this.shift.z * side;
    // 카메라 자체는 지면 위로 올라가 있으므로(아래 push), 올린 위치 기준으로 검사 — 올려다보기(낮은 고도각)를 막지 않게
    const gy = this.groundUnder(f, this.head.x + ox, this.head.z + oz) + CLEARANCE;
    if (this.head.y + oy < gy) oy = gy - this.head.y;
    const L = Math.hypot(ox, oy, oz);
    const n = Math.max(6, Math.ceil(L / Math.max(0.6, L / 28)));
    const p = this.cTest;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const s = u * L;
      if (s < 1.4 || s > L - 1) continue;
      p.set(this.head.x + ox * u, this.head.y + oy * u, this.head.z + oz * u);
      const g = f.ground(p.x, p.z) + Math.min(0.5, 0.3 + s * 0.008);
      if (p.y < g) return Math.max(0, (i - 1) / n);
    }
    return 1;
  }
  private sideOff = 0;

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
      this.yaw += diff * damp(t.followRate * w, dt) * blend * (1 - this.zigBlend);
    }

    // 줌은 부드럽게 (터널 안에서는 2.6 m 로 바짝)
    this.tunnelBlend += ((this.tunnel ? 1 : 0) - this.tunnelBlend) * damp(this.tunnel ? 12 : 4, dt);
    this.climbBlend += (this.climb - this.climbBlend) * damp(2.5, dt);
    const cb = this.climbBlend * (1 - this.tunnelBlend);
    // 클라이밍: 벽 바깥(벽 방위 + π)에서 옆으로 비스듬히 — 마우스를 쓰지 않을 때만 천천히 돌림
    if (cb > 0.01 && !this.fpv && blend > 0) {
      const want = this.wallYaw + Math.PI + t.climbSide;
      this.yaw += wrap(want - this.yaw) * damp(2.2 * cb, dt) * blend;
    }
    // 지그재그 계단: 축 아래쪽(축 반대 방위)에서. 꺾일 때마다 카메라가 돌지 않게 걷는 방향 따라가기보다 우선
    this.zigBlend += ((this.zig && !this.fpv ? 1 : 0) - this.zigBlend) * damp(1.8, dt);
    const zb = this.zigBlend * (1 - this.tunnelBlend) * (1 - cb);
    if (this.zig) this.zigYaw = Math.atan2(-this.zig.ax, -this.zig.az);
    if (zb > 0.01 && blend > 0) this.yaw += wrap(this.zigYaw - this.yaw) * damp(3.5 * zb, dt) * blend;
    let wantDist = this.dist + (2.6 - this.dist) * this.tunnelBlend;
    wantDist += (Math.min(wantDist, t.climbDist) - wantDist) * cb;
    wantDist += (Math.max(wantDist, 11) - wantDist) * zb; // 계단 두세 칸이 함께 보이게 조금 멀리
    this.distNow += (wantDist - this.distNow) * damp(12, dt); // 약 0.25초에 도착 (감속)

    // 방향 벡터 (바라보는 점 → 카메라)
    // 오르막을 볼 때 (v2.44, 진우님 '진입 시 산이 앞을 가림'): 바라보는 쪽 지면 경사만큼 카메라를 낮춰 올려다봄 → 화면이 산비탈로 꽉 차지 않고 길과 그 너머가 보임
    {
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const px = this.smoothPos.x;
      const pz = this.smoothPos.z;
      const s = (f.ground(px + fx * 12, pz + fz * 12) - f.ground(px - fx * 4, pz - fz * 4)) / 16;
      const want = this.fpv || this.tunnel ? 0 : THREE.MathUtils.clamp(Math.atan(s), 0, 0.55);
      this.upSlope += (want - this.upSlope) * damp(2, dt);
    }
    let pitch = this.pitch - this.upSlope * 0.85;
    pitch = Math.max(t.minPitch, pitch);
    pitch += (0.12 - pitch) * this.tunnelBlend;
    pitch += (t.climbPitch - pitch) * cb; // 클라이밍: 약간 아래에서 올려다봄
    pitch += (THREE.MathUtils.degToRad(14) - pitch) * zb; // 지그재그 계단: 조금 위에서 (벽이 화면을 다 채우지 않게)
    const r0 = this.distNow;

    // 삼분할: 카메라와 바라보는 점을 같이 오른쪽으로 옮겨 캐릭터가 화면 왼쪽 1/3 쪽에 (클라이밍·터널·1인칭은 가운데)
    const aspect = camera.aspect || 16 / 9;
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * aspect;
    const thirdsK = -t.thirds * tanH * (1 - Math.max(cb, this.tunnelBlend, zb));
    this.shift.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.head.set(this.smoothPos.x, this.smoothPos.y + 1.3, this.smoothPos.z);
    this.sideOff = thirdsK * r0;

    // 지형 가림 해소 (v2.29) — 터널·1인칭에서는 하지 않음
    let wantLift = 0;
    let wantPull = 1;
    if (!this.xray && !this.tunnel && !this.fpv && this.tunnelBlend < 0.5) {
      const maxLift = Math.max(0, Math.min(MAX_LIFT, t.maxPitch - pitch));
      const hit0 = this.occlusion(f, pitch, r0);
      if (hit0 < 1) {
        // 고도각을 조금씩 올려 처음으로 트이는 각을 찾고(4단계), 그 사이를 이분 탐색해 연속 값으로
        let lo = 0;
        let hi = -1;
        for (let k = 1; k <= 4; k++) {
          const l = (maxLift * k) / 4;
          if (this.occlusion(f, pitch + l, r0) >= 1) {
            hi = l;
            break;
          }
          lo = l;
        }
        if (hi >= 0) {
          for (let k = 0; k < 4; k++) {
            const m = (lo + hi) / 2;
            if (this.occlusion(f, pitch + m, r0) >= 1) hi = m;
            else lo = m;
          }
          wantLift = Math.min(maxLift, hi + 0.03); // 능선을 스치지 않게 약 2° 여유
        } else {
          // 최대로 올려도 가림 → 그 각에서 가리는 곳 앞까지 당김
          wantLift = maxLift;
          wantPull = this.occlusion(f, pitch + maxLift, r0);
        }
      }
    }
    // 가릴 때는 빨리, 풀릴 때는 0.5초 기다렸다 천천히 (경계에서 들락날락 떨리지 않게)
    if (wantLift > this.lift) {
      this.lift += (wantLift - this.lift) * damp(9, dt);
      this.liftHold = 0.5;
    } else if ((this.liftHold -= dt) <= 0) this.lift += (wantLift - this.lift) * damp(1.6, dt);
    if (wantPull < this.pull) {
      this.pull += (wantPull - this.pull) * damp(14, dt);
      this.pullHold = 0.5;
    } else if ((this.pullHold -= dt) <= 0) this.pull += (wantPull - this.pull) * damp(2, dt);
    // 당김은 실제 가림보다 덜 당겨져 있으면 바로 맞춤 (지형 속이 보이지 않게)
    if (wantPull < this.pull - 0.25) this.pull = wantPull + 0.25;

    pitch = Math.min(t.maxPitch, pitch + this.lift);
    const cp = Math.cos(pitch);
    this.dir.set(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
    const r = Math.max(1.2, r0 * this.pull);
    this.camDist = r;
    this.target.addScaledVector(this.shift, thirdsK * r);
    camera.position.copy(this.head).addScaledVector(this.shift, thirdsK * r).addScaledVector(this.dir, r);
    camera.position.y += t.lookHeight - 1.3;
    // 카메라를 '점'이 아니라 반지름 CLEARANCE 의 구로 보고 지면 위에 둔다 (근평면이 땅을 파고들어 땅 너머가 보이지 않게)
    const gy = this.groundUnder(f, camera.position.x, camera.position.z) + CLEARANCE;
    // 지면 위로 올리는 양도 부드럽게 (울퉁불퉁한 땅에서 떨리지 않게)
    // v2.36: 투시에서도 카메라는 늘 지면·수면 위 (산 속·물속에 들어가면 지형 안쪽이 보여 환상이 깨짐). 가리는 산은 셰이더가 잘라 냄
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
