import * as THREE from "three";
import type { BodyType, Gender } from "../game/appearance";

/**
 * 공유 스켈레톤 (CLAUDE.md 2번): 모든 슬롯 메시(slot_head/torso/legs/feet/pack)가 이 뼈대 하나에 묶인다.
 * 29본 (상한 38~42 안). 캐릭터는 +z 를 바라보고, 단위는 m.
 *
 * 체형: 약 6.9등신 (남 1.80 m / 머리 높이 0.26 m, 여 1.70 m / 0.245 m). 사용자 피드백("머리가 큼")으로 CLAUDE.md 의 5.5~6등신보다 작게.
 * Sable·Moebius 풍: 작은 머리, 긴 목, 좁은 허리, 길고 가는 팔다리 → 실루엣이 길고 우아하게, 손발 위치가 또렷하게 읽힘.
 */
export const BONE_NAMES = [
  "rig_root",
  "hips",
  "spine",
  "chest",
  "neck",
  "head",
  "clavicle_L",
  "upperarm_L",
  "forearm_L",
  "hand_L",
  "clavicle_R",
  "upperarm_R",
  "forearm_R",
  "hand_R",
  "thigh_L",
  "shin_L",
  "foot_L",
  "toe_L",
  "thigh_R",
  "shin_R",
  "foot_R",
  "toe_R",
  // 보조 물리 (스프링-댐퍼): 배낭. 스카프 꼬리 두 마디(scarf_1·2)는 v2.29 에 꼬리를 지웠고 v2.30 에 뼈도 뺌
  // (진우님 결정: 포니테일 등으로 다시 쓰지 않음)
  "pack",
  // 비아페라타 랜야드 카라비너 (쇠줄에 걸리는 끝)
  "clip_A",
  "clip_B",
  // 트레킹 스틱 (손잡이 = 손, 끝을 땅에 찍도록 매 프레임 겨눔 / 비아페라타에서는 접어 배낭에)
  "pole_L",
  "pole_R",
] as const;
export type BoneName = (typeof BONE_NAMES)[number];

const PARENT: Record<BoneName, BoneName | null> = {
  rig_root: null,
  hips: "rig_root",
  spine: "hips",
  chest: "spine",
  neck: "chest",
  head: "neck",
  clavicle_L: "chest",
  upperarm_L: "clavicle_L",
  forearm_L: "upperarm_L",
  hand_L: "forearm_L",
  clavicle_R: "chest",
  upperarm_R: "clavicle_R",
  forearm_R: "upperarm_R",
  hand_R: "forearm_R",
  thigh_L: "hips",
  shin_L: "thigh_L",
  foot_L: "shin_L",
  toe_L: "foot_L",
  thigh_R: "hips",
  shin_R: "thigh_R",
  foot_R: "shin_R",
  toe_R: "foot_R",
  pack: "chest",
  clip_A: "rig_root",
  clip_B: "rig_root",
  pole_L: "hand_L",
  pole_R: "hand_R",
};

/** 체형 치수 (m). 관절 위치는 모두 rig_root 기준 '서 있는 자세(팔 내림)' */
/**
 * 체형 배율 (보통 = 1). 키·어깨·가슴·허리·배·골반·팔다리 굵기·목·얼굴 폭·머리 크기
 * - 건장: 어깨·가슴·팔다리가 두껍고 허리는 보통 (역삼각형)
 * - 뚱뚱: 배가 앞으로 나오고 허리·골반·팔다리·목이 굵음, 얼굴이 둥글게
 * - 마름: 키가 약간 크고 전체가 가늚
 * - 왜소: 키가 10 % 작고 어깨가 좁음 (머리는 덜 줄어 상대적으로 큼)
 */
export interface BodyShape {
  height: number;
  shoulder: number;
  chest: number;
  chestD: number;
  waist: number;
  belly: number; // 0 ~ 1: 배가 앞으로 나온 정도
  hip: number;
  arm: number;
  leg: number;
  neck: number;
  headW: number;
  head: number;
}
export const BODY_SHAPES: Record<BodyType, BodyShape> = {
  // 기본(v2.6, 체형 고르기 없음): 늘씬한 트레커 — 어깨·가슴·허리를 줄이고 팔다리를 가늘게
  // 등신 기준 (v2.30 진우님 결정 — 그림·캐릭터 디자인 표준대로 '두개골 기준': 정수리 두개골 ~ 턱, 머리카락·모자 제외):
  // 두상 실제 높이 = 0.955 × headH (깎은 정수리). 키 약 1.78 m ÷ 두상 0.253 m = 7.0 등신 (규칙 6.5~7 의 위쪽).
  // 전에는 headH 0.245 m → 두상 0.234 m 로 7.5 등신 (머리카락 포함해도 7.4)이라 규칙보다 머리가 작았음
  // (2026-11-30 피드백 '5.5~6등신은 머리가 커 보인다' 이후 너무 줄였던 것을 규칙 안으로)
  normal: { height: 1, shoulder: 0.95, chest: 0.88, chestD: 0.86, waist: 0.86, belly: 0, hip: 0.9, arm: 0.8, leg: 0.82, neck: 0.9, headW: 0.98, head: 1.08 },
  athletic: { height: 1.02, shoulder: 1.2, chest: 1.24, chestD: 1.2, waist: 1.02, belly: 0, hip: 1.02, arm: 1.4, leg: 1.22, neck: 1.35, headW: 1.04, head: 1 },
  heavy: { height: 0.99, shoulder: 1.12, chest: 1.28, chestD: 1.35, waist: 1.42, belly: 1.6, hip: 1.32, arm: 1.45, leg: 1.42, neck: 1.45, headW: 1.13, head: 1.03 },
  slim: { height: 1.03, shoulder: 0.9, chest: 0.82, chestD: 0.8, waist: 0.8, belly: 0, hip: 0.86, arm: 0.72, leg: 0.76, neck: 0.85, headW: 0.94, head: 0.99 },
  small: { height: 0.88, shoulder: 0.88, chest: 0.9, chestD: 0.92, waist: 0.92, belly: 0, hip: 0.93, arm: 0.86, leg: 0.88, neck: 0.9, headW: 0.98, head: 0.95 },
};

export interface BodySpec {
  gender: Gender;
  body: BodyType;
  shape: BodyShape;
  height: number;
  headR: number; // 머리 세로 반지름 (= headH / 2)
  /** 두상 치수 (m): 폭(귀~귀) · 높이(턱~정수리) · 깊이(이마~뒤통수) — 실제 성인 약 15 · 24 · 20 cm */
  headW: number;
  headH: number;
  headD: number;
  /** 관절 위치 (모델 공간, 쉬는 자세) */
  joint: Record<BoneName, THREE.Vector3>;
  thighR: number;
  shinR: number;
  upperArmR: number;
  foreArmR: number;
  handR: number;
  torsoW: number; // 가슴 반폭
  torsoD: number; // 가슴 반두께
  hipW: number; // 골반 반폭
  waistW: number;
  footLen: number;
  /** 스틱: 손잡이 중심 → 끝 (m) */
  poleLen: number;
}

export function bodySpec(gender: Gender, body: BodyType = "normal"): BodySpec {
  const f = gender === "female";
  const B = BODY_SHAPES[body] ?? BODY_SHAPES.normal;
  const H = (f ? 1.7 : 1.8) * B.height;
  const k = H / 1.8;
  const headH = (f ? 0.232 : 0.245) * B.head;
  const headW = (f ? 0.144 : 0.152) * B.head * B.headW;
  const headD = (f ? 0.188 : 0.198) * B.head;
  const headR = headH / 2;
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x * Math.sqrt(k), y * k, z);
  const sh = (f ? 0.165 : 0.19) * B.shoulder * (1 + (B.arm - 1) * 0.25); // 어깨 반폭 (팔이 굵으면 관절도 바깥)
  const legX = (f ? 0.088 : 0.095) * (B.hip * 0.6 + B.leg * 0.4);
  const neckY = 1.495;
  const joint: Record<BoneName, THREE.Vector3> = {
    rig_root: v(0, 0),
    hips: v(0, 0.97),
    spine: v(0, 1.1),
    chest: v(0, 1.27),
    neck: v(0, neckY),
    head: v(0, 1.555),
    clavicle_L: v(-0.04, 1.44),
    upperarm_L: v(-sh, 1.435),
    forearm_L: v(-sh - 0.01, 1.11),
    hand_L: v(-sh - 0.015, 0.84),
    clavicle_R: v(0.04, 1.44),
    upperarm_R: v(sh, 1.435),
    forearm_R: v(sh + 0.01, 1.11),
    hand_R: v(sh + 0.015, 0.84),
    thigh_L: v(-legX, 0.95),
    shin_L: v(-legX, 0.52),
    foot_L: v(-legX, 0.09),
    toe_L: v(-legX, 0.03, 0.13),
    thigh_R: v(legX, 0.95),
    shin_R: v(legX, 0.52),
    foot_R: v(legX, 0.09),
    toe_R: v(legX, 0.03, 0.13),
    pack: v(0, 1.3, -0.14),
    clip_A: v(-0.5, 1.05, 0.25),
    clip_B: v(-0.5, 1.05, -0.05),
    pole_L: v(-sh - 0.015, 0.795, 0.012),
    pole_R: v(sh + 0.015, 0.795, 0.012),
  };
  return {
    gender,
    body,
    shape: B,
    height: H,
    headR,
    headW,
    headH,
    headD,
    joint,
    thighR: (f ? 0.074 : 0.078) * B.leg,
    shinR: (f ? 0.056 : 0.06) * (1 + (B.leg - 1) * 0.8),
    upperArmR: (f ? 0.042 : 0.048) * B.arm,
    foreArmR: (f ? 0.036 : 0.041) * (1 + (B.arm - 1) * 0.8),
    handR: (f ? 0.042 : 0.047) * Math.sqrt(B.arm) * Math.sqrt(k),
    torsoW: (f ? 0.15 : 0.17) * B.chest,
    torsoD: (f ? 0.105 : 0.115) * B.chestD,
    hipW: (f ? 0.16 : 0.15) * B.hip,
    waistW: (f ? 0.12 : 0.135) * B.waist,
    footLen: (f ? 0.24 : 0.27) * k,
    poleLen: 1.1 * k,
  };
}

export interface Rig {
  spec: BodySpec;
  root: THREE.Bone;
  bones: Record<BoneName, THREE.Bone>;
  skeleton: THREE.Skeleton;
  /** 쉬는 자세의 로컬 위치 (자세를 되돌릴 때) */
  rest: Record<BoneName, THREE.Vector3>;
  index: Record<BoneName, number>;
}

/** 뼈대 만들기 (쉬는 자세에서 역행렬 계산) */
export function buildRig(spec: BodySpec): Rig {
  const bones = {} as Record<BoneName, THREE.Bone>;
  const rest = {} as Record<BoneName, THREE.Vector3>;
  const index = {} as Record<BoneName, number>;
  BONE_NAMES.forEach((n, i) => {
    const b = new THREE.Bone();
    b.name = n;
    bones[n] = b;
    index[n] = i;
  });
  for (const n of BONE_NAMES) {
    const p = PARENT[n];
    const local = spec.joint[n].clone();
    if (p) {
      local.sub(spec.joint[p]);
      bones[p].add(bones[n]);
    }
    bones[n].position.copy(local);
    rest[n] = local.clone();
  }
  const root = bones.rig_root;
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(BONE_NAMES.map((n) => bones[n]));
  return { spec, root, bones, skeleton, rest, index };
}

/** 모든 뼈를 쉬는 자세로 (회전 0, 위치 원래대로) */
export function resetPose(rig: Rig) {
  for (const n of BONE_NAMES) {
    rig.bones[n].position.copy(rig.rest[n]);
    rig.bones[n].quaternion.identity();
    rig.bones[n].scale.set(1, 1, 1);
  }
}
