import { clamp, deg, smooth, v3, type V3 } from "./vec";

/**
 * 경사 적응 트레킹 보행 (CLAUDE.md 4번). 렌더링과 분리된 순수 함수 — 같은 입력이면 같은 자세.
 *
 * - 오르막: 상체를 경사에 비례해 10~20° 앞으로, 보폭 짧게, 무릎을 높이 든다
 * - 내리막: 상체를 살짝 뒤로, 발을 조금 넓게 벌려 제동 안정, 보폭을 줄이고 걸음을 잦게(박자 조정)
 * - 발 IK: 발마다 아래로 레이캐스트(groundAt)해 발 높이·기울기를 지면에 맞춤 → 돌·경사에서 발이 뜨거나 파묻히지 않음.
 *   발이 닿지 않으면 골반을 내림
 *
 * 좌표: 캐릭터 기준(모델 공간). +z 앞, +y 위, +x 오른쪽. 길이 m, 각도 rad.
 */

export interface GaitParams {
  /** 상체 앞기울기 (+ 앞) */
  lean: number;
  /** 보폭 배율 */
  strideScale: number;
  /** 흔들리는 발을 드는 높이 (m) */
  kneeLift: number;
  /** 발 간격 추가 (m, 한쪽) */
  stanceWidth: number;
  /** 한 걸음 길이 (m) — 걸음 주기는 두 걸음 */
  stepLen: number;
  /** 디딤 비율 (걷기 0.62 → 빠른 걸음 0.55) */
  duty: number;
  /** 빠른 걸음 정도 0~1 */
  fast: number;
}

const BASE_STEP = 0.72; // 평지 한 걸음 (m)

/**
 * slope = 진행 방향 경사 (오르면 +, tan 값), speed = 몸의 보행 속도 (m/s, 애니메이션 기준)
 * 빠른 걸음은 다리만 빨리 도는 게 아니라 보폭이 길어지고(속도^0.4), 디딤 시간이 짧아지며, 상체가 조금 더 숙고 팔을 크게 흔든다
 */
export function gaitParams(slope: number, speed = 1.2): GaitParams {
  const ang = Math.atan(slope);
  const up = smooth(deg(2), deg(6), ang); // 오르막 판정
  const down = smooth(deg(2), deg(6), -ang);
  const tUp = clamp(ang / deg(30), 0, 1); // 30° 에서 최대
  const tDown = clamp(-ang / deg(30), 0, 1);
  const lean = up * deg(10 + 10 * tUp) - down * deg(3 + 6 * tDown);
  const strideScale = 1 - 0.38 * tUp * up - 0.22 * tDown * down;
  const kneeLift = 0.07 + 0.13 * tUp * up + 0.02 * tDown * down;
  const stanceWidth = 0.035 * tDown * down;
  const fast = clamp((speed - 1.25) / 1.2, 0, 1);
  const byspeed = clamp(Math.pow(Math.max(speed, 0.2) / 1.25, 0.4), 0.62, 1.3);
  return {
    lean: lean + deg(5) * fast,
    strideScale,
    kneeLift: kneeLift + 0.04 * fast,
    stanceWidth,
    stepLen: BASE_STEP * strideScale * byspeed,
    duty: 0.62 - 0.07 * fast,
    fast,
  };
}

/** 걸음 주기 길이 (m, 두 걸음) — Walker 가 위상을 진행시킬 때 씀 (내리막은 짧아져 박자가 잦아짐, 빠르면 길어짐) */
export const cycleLength = (slope: number, speed = 1.2) => 2 * gaitParams(slope, speed).stepLen;

export interface FootTarget {
  /** 발목 목표 (모델 공간) */
  ankle: V3;
  /** 지면 법선 (모델 공간) */
  normal: V3;
  /** 0 = 디딤 ~ 1 = 공중 */
  swing: number;
  /** 발 앞뒤 기울기 (rad, + = 발끝 들림: 뒤꿈치 착지 / - = 뒤꿈치 들림: 발끝 밀기) */
  pitch: number;
}

export interface GaitPose {
  params: GaitParams;
  /** 골반 높이 변화 (m, 쉬는 자세 대비) */
  hipY: number;
  /** 골반 앞뒤 기울기, 좌우 기울기, 비틀림(rad) */
  hipPitch: number;
  hipRoll: number;
  hipYaw: number;
  /** 가슴 비틀림 (골반 반대 방향, 팔 흔들기와 함께) */
  chestYaw: number;
  /** 척추·가슴 앞기울기 (lean 을 나눠 줌) */
  spinePitch: number;
  chestPitch: number;
  feet: [FootTarget, FootTarget];
  /** 팔 흔들기 (윗팔 x 회전, rad): L, R */
  arm: [number, number];
  /** 팔꿈치 굽힘 (rad) */
  elbow: number;
  /** 스틱을 쓰면: 손(손잡이)·스틱 끝 목표 (모델 공간) L, R */
  poles?: [PoleTarget, PoleTarget];
}

export interface PoleTarget {
  hand: V3;
  tip: V3;
}

export interface GaitInput {
  phase: number; // 걸음 위상 (rad, 2π = 두 걸음)
  amount: number; // 0 서 있음 ~ 1 걷기
  slope: number; // 진행 방향 경사 (tan)
  /** 쉬는 자세의 골반 관절·다리 길이 */
  hipRestY: number;
  legX: number;
  legLen: number; // 허벅지 + 정강이
  ankleH: number; // 발목 높이 (발바닥 위)
  /** 모델 공간 (x, z) 의 지면 높이(모델 y)와 법선 — 아래로 쏜 레이캐스트 */
  groundAt: (x: number, z: number) => { y: number; normal: V3 };
  poles: boolean;
  /** 스틱 길이 (손잡이 중심 → 끝, m) */
  poleLen?: number;
  /** 몸의 보행 속도 (m/s, 애니메이션 기준) */
  speed?: number;
}

/**
 * 트레킹 스틱 (실제 폴 워킹 기준):
 * - 대각 리듬: 왼쪽 스틱은 오른발과 같이 나가 오른발이 디딜 때 함께 찍음 (오른쪽은 반대)
 * - 끝은 몸 앞 정중앙이 아니라 몸 옆(발보다 바깥 약 30 cm), 반대쪽 앞발 높이 근처에 찍고,
 *   몸이 지나가는 동안 그 자리에 박혀 있어 스틱이 점점 뒤로 기울어짐 → 미끄러지지 않음
 * - 손잡이는 팔꿈치 높이 언저리(아랫팔이 거의 수평): 손 높이 = 스틱 끝 + 스틱 길이로 정해짐(길이는 그대로)
 * - 흔들 때는 끝을 10 cm 남짓 들어 앞으로
 */
export function poleTargets(inp: Pick<GaitInput, "phase" | "groundAt" | "legX">, amp: number, poleLen: number): [PoleTarget, PoleTarget] {
  return [0, 1].map((i) => {
    const side = i === 0 ? -1 : 1;
    // 왼쪽 스틱 = 오른발 주기, 오른쪽 스틱 = 왼발 주기
    const c = footCycle(inp.phase + (i === 0 ? Math.PI : 0), amp, 0.1, 0.6);
    const tx = side * (inp.legX + 0.21);
    const tz = c.z + 0.04;
    const g = inp.groundAt(tx, tz);
    const tip = v3(tx, g.y + c.lift, tz);
    const hz = 0.17 + 0.5 * tz; // 손은 스틱 끝보다 덜 움직임 → 찍을 때 거의 수직, 끝날 때 뒤로 기욺
    const hx = side * (inp.legX + 0.1);
    const dz = hz - tz;
    const dx = hx - tx;
    const dy = Math.sqrt(Math.max(poleLen * poleLen - dz * dz - dx * dx, 0.25));
    return { hand: v3(hx, tip.y + dy, hz), tip };
  }) as [PoleTarget, PoleTarget];
}

/**
 * 한 발의 주기: 디딤(duty) 동안 발이 땅에 붙어 뒤로, 흔들기 동안 들어 앞으로.
 * 뒤꿈치 착지(발끝 들림) → 발바닥 → 뒤꿈치 들림(발끝으로 밀기) → 흔들기 순서로 발 기울기가 이어짐
 */
function footCycle(ph: number, amp: number, lift: number, duty = 0.62) {
  const t = (((ph / (Math.PI * 2)) % 1) + 1) % 1;
  if (t < duty) {
    const pitch = 0.22 * (1 - smooth(0, 0.14, t)) - 0.42 * smooth(duty - 0.2, duty, t);
    return { z: amp * (1 - (2 * t) / duty), lift: 0, swing: 0, pitch };
  }
  const s = (t - duty) / (1 - duty);
  const e = s * s * s * (s * (s * 6 - 15) + 10); // 더 부드러운 smootherstep
  const pitch = -0.42 + 0.64 * smooth(0.15, 0.95, s);
  return { z: -amp + 2 * amp * e, lift: lift * Math.pow(Math.sin(Math.PI * s), 0.8), swing: Math.sin(Math.PI * s), pitch };
}

export function gaitPose(inp: GaitInput): GaitPose {
  const p = gaitParams(inp.slope, inp.speed ?? 1.2);
  const a = clamp(inp.amount, 0, 1);
  // 디딤 동안 발이 미끄러지지 않으려면: 발이 뒤로 가는 거리(2·amp) = 디딤 시간 동안 몸이 간 거리(주기 × duty)
  const amp = p.duty * p.stepLen * a;
  const ampS = Math.max(amp, 1e-3);
  const cyc = [0, 1].map((i) => footCycle(inp.phase + (i === 0 ? 0 : Math.PI), amp, p.kneeLift * a, p.duty));
  const feet = cyc.map((c, i) => {
    const side = i === 0 ? -1 : 1;
    const x = side * (inp.legX + p.stanceWidth * a);
    const g = inp.groundAt(x, c.z);
    const pitch = c.pitch * a;
    // 뒤꿈치를 들면(발끝 축) 발목이 올라감
    const heel = pitch < 0 ? 0.12 * Math.sin(-pitch) : 0;
    return { ankle: v3(x, g.y + inp.ankleH + c.lift + heel, c.z), normal: c.swing > 0.3 ? v3(0, 1, 0) : g.normal, swing: c.swing, pitch } as FootTarget;
  }) as [FootTarget, FootTarget];
  // 골반: 한 발로 설 때(디딘 발이 몸 아래) 가장 높고, 두 발 디딤 때 낮음 → 한 주기에 두 번 오르내림
  const bob = (0.018 + 0.012 * p.fast) * a * Math.cos(2 * (inp.phase - p.duty * Math.PI));
  let hipY = bob - 0.01 * a - 0.02 * Math.abs(Math.sin(p.lean)) * 3;
  const reach = inp.legLen * 0.97;
  for (const f of feet) {
    // 골반 관절(z=0)에서 발목까지 닿으려면: (골반 높이 - 발목 높이)² + dz² ≤ reach²
    const maxHip = f.ankle.y + Math.sqrt(Math.max(0, reach * reach - f.ankle.z * f.ankle.z)) - inp.hipRestY;
    hipY = Math.min(hipY, maxHip);
  }
  hipY = Math.max(hipY, -0.45);
  // 골반: 흔드는 다리 쪽이 살짝 처지고(좌우), 앞으로 나간 다리 쪽으로 비틀림. 가슴은 반대로 비틀려 팔과 함께 감
  const zl = cyc[0].z / ampS;
  const zr = cyc[1].z / ampS;
  const hipRoll = 0.045 * a * (cyc[0].swing - cyc[1].swing);
  const hipYaw = (0.1 + 0.05 * p.fast) * a * (zl - zr) * 0.5;
  const lean = p.lean * a + p.lean * (1 - a) * 0.4;
  // 팔: 반대쪽 다리와 같은 박자 (왼발이 뒤로 갈 때 왼팔이 앞으로). + = 뒤
  const armAmp = ((inp.poles ? 0.4 : 0.3) + 0.32 * p.fast + 0.08 * Math.max(0, p.lean / deg(20))) * a;
  const armL = armAmp * zl - p.lean * 0.5 * a;
  const armR = armAmp * zr - p.lean * 0.5 * a;
  const poles = inp.poles && inp.poleLen ? poleTargets(inp, amp, inp.poleLen) : undefined;
  return {
    poles,
    params: p,
    hipY,
    hipPitch: lean * 0.35,
    hipRoll,
    hipYaw,
    chestYaw: -hipYaw * 1.15,
    spinePitch: lean * 0.35,
    chestPitch: lean * 0.3,
    feet,
    arm: [armL, armR],
    // 팔꿈치: 앞으로 흔들 때 더 굽힘, 빠른 걸음은 팔을 접어 흔듦
    elbow: 0.22 + 0.2 * a + 0.55 * p.fast * a + (inp.poles ? 0.35 * a : 0),
  };
}
