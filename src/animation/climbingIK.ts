import { add, clamp, hash1, lerp, madd, scale, smooth, v3, type V3 } from "./vec";

/**
 * 암벽·비아페라타 급경사 클라이밍 (CLAUDE.md 4번). 렌더링과 분리된 결정적 상태 기계.
 *
 * - 4점 절차적 팔다리 IK: 손발 목표를 암벽 면(경사 θ 의 평면) 위의 홀드에 투영
 * - 한 번에 한 팔다리만 옮기고 나머지 셋은 고정 → 늘 3점 지지
 *   오를 때 순서: 오른손 → 왼발 → 왼손 → 오른발 (내려갈 때는 발 먼저: 오른발 → 왼손 → 왼발 → 오른손)
 * - 무게 중심: 엉덩이를 벽 가까이(법선 방향 0.22 m) 붙이고, 손을 뻗기 전에 반대쪽(디딘 발) 위로 엉덩이를 옮김
 * - 체력 25 % 미만: 팔다리 떨림 + 가슴이 빠르게 오르내리는 숨
 * - 맨틀링: 위쪽이 25° 미만 평지(난간 위)면 손을 위 바닥에 짚고 몸을 끌어올리는 자세로 넘어감
 * - 랜야드: 카라비너 두 개를 쇠줄에 번갈아 (손이 하나 옮길 때마다 아래쪽 카라비너를 위로) 건다
 *
 * 좌표: 캐릭터 모델 공간. 원점 = 발 기준점(벽 위), +z = 벽 안쪽(얼굴 방향), +y 위.
 * 벽 경사 θ: t = (0, sinθ, cosθ) 벽을 따라 위, n = (0, cosθ, -sinθ) 벽 바깥(몸 쪽).
 * 홀드 위치는 '벽을 따라 잰 진행 거리 s' 기준이라 몸이 올라가도 홀드는 제자리에 남는다.
 */

export type LimbId = 0 | 1 | 2 | 3; // 0 왼손, 1 오른손, 2 왼발, 3 오른발
const SIDE = [-1, 1, -1, 1];
const IS_HAND = [true, true, false, false];
const UP_ORDER: LimbId[] = [1, 2, 0, 3];
const DOWN_ORDER: LimbId[] = [3, 0, 2, 1];

/** 몸 치수 (벽 따라 m) */
const HIP_U = 0.92; // 발 기준점 → 엉덩이
const HAND_U = 0.82; // 엉덩이 → 손 이상 위치 (어깨 0.45 + 뻗기)
const FOOT_U = -0.82; // 엉덩이 → 발 이상 위치
const HOLD = 0.34; // 홀드 간격 (벽 따라)
const HAND_X = 0.26;
const FOOT_X = 0.16;
const WALL_GAP = 0.22; // 엉덩이를 벽에서 띄우는 거리 (법선)
const TRIGGER = 0.2; // 이만큼 뒤처지면 그 팔다리를 옮김

export interface LimbState {
  /** 지금 잡은 홀드 (벽 따라 진행 거리 U, 좌우 x) */
  u: number;
  x: number;
  /** 옮기는 중이면 출발 홀드 */
  fromU: number;
  fromX: number;
}

export interface ClimbState {
  limbs: LimbState[];
  /** 옮기는 팔다리 (-1 = 없음) */
  moving: number;
  /** 옮기기 진행 0~1 */
  t: number;
  turn: number;
  /** 엉덩이 좌우 이동 (스프링) */
  hipX: number;
  hipXv: number;
  /** 숨 위상 */
  breath: number;
  /** 랜야드: 위쪽에 걸린 카라비너 (0 = A, 1 = B) 와 두 카라비너의 U */
  clipTop: number;
  clipU: [number, number];
  time: number;
  /** 엉덩이 위치 스프링 (몸이 홀드를 따라 부드럽게 끌려 올라가게) */
  hipS: V3 | null;
}

function holdFor(limb: number, u: number) {
  // 팔다리마다 홀드 격자 (결정적 난수로 좌우가 조금씩 다름)
  const k = Math.round(u / HOLD);
  const U = k * HOLD + (IS_HAND[limb] ? 0 : HOLD * 0.5);
  const x = SIDE[limb] * (IS_HAND[limb] ? HAND_X : FOOT_X) + (hash1(k * 4 + limb) - 0.5) * 0.12;
  return { U, x };
}

const ideal = (limb: number, s: number) => s + HIP_U + (IS_HAND[limb] ? HAND_U : FOOT_U);

export function newClimbState(s: number): ClimbState {
  const limbs = [0, 1, 2, 3].map((l) => {
    const h = holdFor(l, ideal(l, s));
    return { u: h.U, x: h.x, fromU: h.U, fromX: h.x };
  });
  const hu = (limbs[0].u + limbs[1].u) / 2;
  return { limbs, moving: -1, t: 0, turn: 0, hipX: 0, hipXv: 0, breath: 0, clipTop: 0, clipU: [hu + 0.3, hu - 0.15], time: 0, hipS: null };
}

export interface ClimbInput {
  /** 벽을 따라 잰 몸의 진행 거리 (m, 발 기준점) */
  s: number;
  /** 진행 방향: +1 오름, -1 내려감, 0 멈춤 */
  dir: number;
  /** 몸의 벽 따라 속도 (m/s, 게임 시간) */
  speed: number;
  dt: number;
  /** 벽 경사 θ (rad, 수평 0 ~ 수직 π/2) */
  wallAngle: number;
  /** 체력 0~1 */
  stamina: number;
  /** 위쪽 평지(25° 미만)까지 남은 벽 거리 (m). 없으면 Infinity */
  toTop: number;
}

export interface ClimbPose {
  /** 엉덩이(골반 관절) 위치, 몸통 기울기 (모델 공간) */
  hip: V3;
  /** 몸통 앞기울기 (rad, + 앞) — 벽과 나란하게 */
  torsoPitch: number;
  torsoRoll: number;
  /** 손·발 목표 (모델 공간): 왼손, 오른손, 왼발, 오른발 */
  targets: [V3, V3, V3, V3];
  /** 지지 개수 (3 이상 유지) */
  contacts: number;
  /** 가슴 숨 (0~1 크기) */
  breath: number;
  /** 맨틀링 진행 0~1 */
  mantle: number;
  /** 카라비너 두 개 위치 (모델 공간) */
  clips: [V3, V3];
  /** 벽 바깥 법선 (모델 공간) */
  normal: V3;
}

/** 벽 위의 점 (모델 공간) */
export function wallPoint(theta: number, uRel: number, x: number, off = 0): V3 {
  const t = v3(0, Math.sin(theta), Math.cos(theta));
  const n = v3(0, Math.cos(theta), -Math.sin(theta));
  return madd(madd(v3(x, 0, 0), t, uRel), n, off);
}

/** 임의의 점을 벽 면에 투영 (법선 방향으로) — IK 목표가 벽을 뚫거나 뜨지 않게 */
export function projectToWall(p: V3, theta: number, off = 0): V3 {
  const n = v3(0, Math.cos(theta), -Math.sin(theta));
  const d = p.x * n.x + p.y * n.y + p.z * n.z - off;
  return madd(p, n, -d);
}

export function stepClimb(st: ClimbState, inp: ClimbInput): ClimbPose {
  const { s, dt } = inp;
  const th = clamp(inp.wallAngle, 0.35, Math.PI / 2);
  st.time += dt;
  const dir = inp.dir === 0 ? 0 : inp.dir > 0 ? 1 : -1;
  const order = dir < 0 ? DOWN_ORDER : UP_ORDER;

  // 옮길 팔다리 고르기: 순서대로, 이상 위치에서 TRIGGER 이상 벗어난 첫 팔다리
  if (st.moving < 0 && dir !== 0) {
    for (let k = 0; k < 4; k++) {
      const l = order[(st.turn + k) % 4];
      const err = ideal(l, s) - st.limbs[l].u;
      if (err * dir > TRIGGER) {
        const h = holdFor(l, ideal(l, s) + dir * HOLD * 0.6);
        const L = st.limbs[l];
        L.fromU = L.u;
        L.fromX = L.x;
        L.u = h.U;
        L.x = h.x;
        st.moving = l;
        st.t = 0;
        st.turn = (order.indexOf(l as LimbId) + 1) % 4;
        break;
      }
    }
  }
  // 옮기는 속도: 몸 속도를 따라잡도록 (한 주기 4번 옮김), 너무 빠르거나 느리지 않게
  if (st.moving >= 0) {
    const moveTime = clamp(0.1 / Math.max(inp.speed, 0.05), 0.18, 0.6);
    st.t += dt / moveTime;
    if (st.t >= 1) {
      // 손이 옮겨지면 아래쪽 카라비너를 위로 바꿔 검
      if (IS_HAND[st.moving]) {
        const hu = (st.limbs[0].u + st.limbs[1].u) / 2;
        const low = 1 - st.clipTop;
        st.clipU[low] = hu + 0.3 * (dir || 1);
        st.clipTop = low;
      }
      st.moving = -1;
      st.t = 0;
    }
  }

  // 무게 중심: 손을 뻗기 전 반대쪽 발 위로 엉덩이를 옮김 (스프링)
  let wantX = 0;
  if (st.moving >= 0) wantX = -SIDE[st.moving] * (IS_HAND[st.moving] ? 0.08 : 0.05);
  const k = 60;
  const c = 2 * Math.sqrt(k) * 0.9;
  st.hipXv += (k * (wantX - st.hipX) - c * st.hipXv) * dt;
  st.hipX += st.hipXv * dt;

  // 체력 25 % 미만: 떨림·빠른 숨
  const tired = clamp((0.25 - inp.stamina) / 0.25, 0, 1);
  st.breath += dt * (1.4 + 2.2 * tired) * Math.PI * 2;
  const tremor = (l: number) => tired * 0.012 * Math.sin(st.time * 53 + l * 1.7) * Math.sin(st.time * 7.3 + l);

  // 맨틀링: 위가 평지에 가까워지면 (손이 꼭대기를 넘을 때부터) 몸을 끌어올림
  const mantle = dir >= 0 ? smooth(1.4, 0.2, inp.toTop) : 0;

  const targets = [0, 1, 2, 3].map((l) => {
    const L = st.limbs[l];
    let u = L.u;
    let x = L.x;
    let off = 0;
    if (st.moving === l) {
      // 팔다리 옮기기: 천천히 떼고 → 빠르게 → 천천히 놓음 (smootherstep), 벽에서 살짝 떼어 호를 그리며
      const e = st.t * st.t * st.t * (st.t * (st.t * 6 - 15) + 10);
      u = L.fromU + (L.u - L.fromU) * e;
      x = L.fromX + (L.x - L.fromX) * e;
      off = Math.sin(Math.PI * st.t) * 0.1; // 벽에서 살짝 떼어 옮김
    }
    let p = wallPoint(th, u - s, x, off + 0.02);
    if (IS_HAND[l] && mantle > 0) {
      // 손을 꼭대기 위 평평한 바닥에 짚음 (꼭대기 = s + toTop)
      const top = wallPoint(th, inp.toTop, x * 0.9, 0);
      const ledge = add(top, v3(0, 0.02, 0.18));
      p = lerp(p, ledge, mantle);
    }
    p.x += tremor(l);
    p.y += tremor(l + 7);
    return p;
  }) as [V3, V3, V3, V3];

  // 엉덩이: 벽 따라 HIP_U, 법선 WALL_GAP 만큼 (맨틀링 때는 꼭대기 위로 올라오며 벽에서 멀어짐)
  let hip = wallPoint(th, HIP_U, st.hipX, WALL_GAP);
  if (mantle > 0) {
    const over = add(wallPoint(th, inp.toTop, 0, 0), v3(0, 0.55, 0.1));
    hip = lerp(hip, over, smooth(0.35, 1, mantle) * 0.85);
  }
  // 엉덩이는 목표로 바로 튀지 않고 스프링으로 따라감 (손발을 옮길 때마다 몸이 끌려 올라가는 느낌)
  if (!st.hipS) st.hipS = { ...hip };
  else {
    const kf = Math.min(1, dt * 9);
    st.hipS = { x: st.hipS.x + (hip.x - st.hipS.x) * kf, y: st.hipS.y + (hip.y - st.hipS.y) * kf, z: st.hipS.z + (hip.z - st.hipS.z) * kf };
  }
  hip = st.hipS;
  const contacts = 4 - (st.moving >= 0 ? 1 : 0);
  const clips = st.clipU.map((u) => wallPoint(th, u - s, -0.42, 0.05)) as [V3, V3];
  const breath = (0.4 + 0.6 * tired) * (0.5 + 0.5 * Math.sin(st.breath));
  return {
    hip,
    // 벽과 나란하게: 수직 벽이면 0, 완만하면 앞으로 숙임. 맨틀링 때는 더 숙였다가 일어섬
    torsoPitch: Math.PI / 2 - th + mantle * (1 - mantle) * 1.6,
    torsoRoll: -st.hipX * 1.2,
    targets,
    contacts,
    breath,
    mantle,
    clips,
    normal: scale(v3(0, Math.cos(th), -Math.sin(th)), 1),
  };
}
