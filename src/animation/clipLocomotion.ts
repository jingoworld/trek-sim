/**
 * 동작 클립 보행 (UAL → trek-sim 뼈대, tools/anim/retarget_ual.ts 로 변환한 데이터).
 * 렌더링과 분리된 순수 함수: 같은 입력이면 같은 자세. 매 프레임 새 배열을 만들지 않음 (미리 만든 ClipPose 에 씀).
 *
 * - 서기(Idle_Loop): 숨쉬기·체중 옮기기, 실제 시간으로 반복
 * - 걷기(Walk_Loop) ↔ 빠르게 걷기(보폭 늘린 Walk_Loop): 같은 위상, 속도로 섞음. 한 주기 거리(m)도 같이 섞어 발이 미끄러지지 않게
 * - 서기 ↔ 걷기: amount(0 서 있음 ~ 1 걷기)로 섞음
 * 위상: 절차 보행(slopeGait)과 같은 약속 — 0 = 왼발(foot_L) 뒤꿈치 착지 → 스틱 박자(poleTargets)와 맞음
 */

export interface LocoClipData {
  duration: number;
  n: number;
  rot: ArrayLike<number>;
  hips: ArrayLike<number>;
}

export interface LocoData {
  source: string;
  bones: string[];
  /** 걷기 클립에서 foot_L 뒤꿈치 착지 위치 (0~1) */
  phase0: number;
  /** 한 주기(두 걸음) 거리 (m): 걷기, 빠르게 걷기 */
  walkCycle: number;
  fastCycle: number;
  /** 빠르게 걷기 클립을 맞춘 속도 (m/s) */
  fastSpeed: number;
  idle: LocoClipData;
  walk: LocoClipData;
  fast: LocoClipData;
}

interface Clip {
  duration: number;
  n: number;
  rot: Float32Array;
  hips: Float32Array;
}

export interface LocoClips {
  bones: string[];
  phase0: number;
  walkCycle: number;
  fastCycle: number;
  fastSpeed: number;
  idle: Clip;
  walk: Clip;
  fast: Clip;
}

/** 자세: 뼈마다 부모 기준 회전 (x, y, z, w) + 골반 이동 (쉬는 자세 대비, m) */
export interface ClipPose {
  rot: Float32Array;
  hips: Float32Array;
}

const toClip = (c: LocoClipData): Clip => ({ duration: c.duration, n: c.n, rot: Float32Array.from(c.rot), hips: Float32Array.from(c.hips) });

/** JSON → 계산용 (Float32Array 로 바꿔 메모리 절반) */
export function loadLocoClips(d: LocoData): LocoClips {
  return {
    bones: d.bones,
    phase0: d.phase0,
    walkCycle: d.walkCycle,
    fastCycle: d.fastCycle,
    fastSpeed: d.fastSpeed,
    idle: toClip(d.idle),
    walk: toClip(d.walk),
    fast: toClip(d.fast),
  };
}

export function makeClipPose(bones: number): ClipPose {
  return { rot: new Float32Array(bones * 4), hips: new Float32Array(3) };
}

/** 클립을 u(0~1, 반복) 위치에서 샘플링 → out (프레임 사이 선형 보간 + 정규화) */
export function sampleClip(c: Clip, u: number, out: ClipPose) {
  const B = out.rot.length / 4;
  const x = (u - Math.floor(u)) * (c.n - 1);
  const f0 = Math.min(Math.floor(x), c.n - 2);
  const a = x - f0;
  const r = c.rot;
  for (let i = 0; i < B; i++) {
    const o0 = (f0 * B + i) * 4;
    const o1 = o0 + B * 4;
    const s = r[o0] * r[o1] + r[o0 + 1] * r[o1 + 1] + r[o0 + 2] * r[o1 + 2] + r[o0 + 3] * r[o1 + 3] < 0 ? -a : a;
    const qx = r[o0] * (1 - a) + r[o1] * s;
    const qy = r[o0 + 1] * (1 - a) + r[o1 + 1] * s;
    const qz = r[o0 + 2] * (1 - a) + r[o1 + 2] * s;
    const qw = r[o0 + 3] * (1 - a) + r[o1 + 3] * s;
    const l = 1 / Math.hypot(qx, qy, qz, qw);
    out.rot[i * 4] = qx * l;
    out.rot[i * 4 + 1] = qy * l;
    out.rot[i * 4 + 2] = qz * l;
    out.rot[i * 4 + 3] = qw * l;
  }
  const h = c.hips;
  for (let k = 0; k < 3; k++) out.hips[k] = h[f0 * 3 + k] * (1 - a) + h[(f0 + 1) * 3 + k] * a;
}

/** out = out ↔ b 를 w 만큼 섞음 (회전은 같은 반구로 맞춘 뒤 선형 + 정규화) */
export function blendPose(out: ClipPose, b: ClipPose, w: number) {
  if (w <= 0) return;
  const r = out.rot;
  const q = b.rot;
  for (let i = 0; i < r.length; i += 4) {
    const s = r[i] * q[i] + r[i + 1] * q[i + 1] + r[i + 2] * q[i + 2] + r[i + 3] * q[i + 3] < 0 ? -w : w;
    const x = r[i] * (1 - w) + q[i] * s;
    const y = r[i + 1] * (1 - w) + q[i + 1] * s;
    const z = r[i + 2] * (1 - w) + q[i + 2] * s;
    const ww = r[i + 3] * (1 - w) + q[i + 3] * s;
    const l = 1 / Math.hypot(x, y, z, ww);
    r[i] = x * l;
    r[i + 1] = y * l;
    r[i + 2] = z * l;
    r[i + 3] = ww * l;
  }
  for (let k = 0; k < 3; k++) out.hips[k] += (b.hips[k] - out.hips[k]) * w;
}

/** 속도(m/s) → 빠르게 걷기 섞는 비율 0~1 (보통 걸음 1.2 m/s 이하 0, fastSpeed 이상 1) */
export const fastWeight = (L: LocoClips, speed: number) => Math.min(1, Math.max(0, (speed - 1.2) / (L.fastSpeed - 1.2)));

/** 평지 한 주기(두 걸음) 거리 (m) — Walker 가 위상을 진행시킬 때 (경사 보폭 배율은 따로 곱함) */
export const clipCycle = (L: LocoClips, speed: number) => {
  const w = fastWeight(L, speed);
  return L.walkCycle + (L.fastCycle - L.walkCycle) * w;
};

/**
 * 이번 프레임 자세: 서기(idleT 초) ↔ 걷기/빠르게 걷기(phase) 를 amount·speed 로 섞어 out 에.
 * tmp 는 미리 만든 작업용 자세 (같은 뼈 수)
 */
export function locoPose(L: LocoClips, phase: number, idleT: number, amount: number, speed: number, out: ClipPose, tmp: ClipPose) {
  const u = phase / (Math.PI * 2) + L.phase0;
  const a = Math.min(1, Math.max(0, amount));
  if (a < 1) sampleClip(L.idle, idleT / L.idle.duration, out);
  if (a > 0) {
    const target = a < 1 ? tmp : out;
    sampleClip(L.walk, u, target);
    const w = fastWeight(L, speed);
    if (w > 0) {
      const t2 = target === out ? tmp : makeScratch(out);
      sampleClip(L.fast, u, t2);
      blendPose(target, t2, w);
    }
    if (a < 1) blendPose(out, tmp, a);
  }
  return out;
}

// 서기·걷기·빠르게 걷기를 셋 다 섞을 때만 쓰는 세 번째 작업용 자세 (뼈 수별로 하나)
const scratch = new Map<number, ClipPose>();
function makeScratch(like: ClipPose) {
  const B = like.rot.length / 4;
  let s = scratch.get(B);
  if (!s) scratch.set(B, (s = makeClipPose(B)));
  return s;
}
