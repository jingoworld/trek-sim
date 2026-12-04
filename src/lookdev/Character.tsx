"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Slot } from "../game/catalog";
import { defaultAppearance, type Appearance } from "../game/appearance";
import { buildRig, bodySpec, resetPose, type Rig } from "../character/rig";
import { buildCharacterGeometry } from "../character/slots";
import { makeInkHullMaterial, makeToonCharacterMaterial } from "../shaders/toonCharacter";
import { DEV_MODE } from "../game/profile";
import { poleTargets } from "../animation/slopeGait";
import { applyClipGait, applyPoles } from "../character/poseRig";
import { clipCycle, locoPose, makeClipPose } from "../animation/clipLocomotion";
import { UAL_LOCO } from "../animation/ualLoco";

/**
 * 트레커 캐릭터 (Sable 풍, CLAUDE.md 1~2번).
 * 공유 뼈대(rig.ts, 27본) + 모듈러 슬롯 메시(slots.ts: slot_head/torso/legs/feet/pack + 손 부착물)를
 * 정점 색 한 덩어리 SkinnedMesh 로 합쳐 **그리기 2번**(본체 2단 툰 + Inverted Hull 잉크 외곽선).
 * 장비·외형이 바뀌면 기하만 다시 합친다(뼈대는 그대로).
 */
export interface CharacterFrame {
  /** 이번 프레임 자세를 직접 넣는 함수 (slopeGait / climbingIK 결과). 없으면 pose() 의 단순 걷기 */
  apply?: (rig: Rig) => void;
}

export interface CharacterHandle {
  root: THREE.Group;
  /** 뼈대 (보행·클라이밍 IK 가 직접 움직임) */
  rig: Rig;
  /** phase: 걸음 주기(라디안), amount: 0=서 있음 ~ 1=걷기, rest: 0~1 지쳐서 주저앉음, climb: 0~1 오르기 자세, roped: 랜야드 걸기, time: 서기 동작 시간(초) */
  pose: (phase: number, amount: number, rest?: number, climb?: number, roped?: boolean, time?: number) => void;
  /** 그린 삼각형 수 (성능 예산 확인용) */
  tris: number;
}

interface Props {
  equipped: Record<Slot, string>;
  look?: Appearance | null;
}

// 재질은 모든 캐릭터·미리보기가 공유 (프로그램 1개씩)
let MAT: { body: THREE.Material; ink: THREE.Material } | null = null;
const mats = () => (MAT ??= { body: makeToonCharacterMaterial(), ink: makeInkHullMaterial() });

/** 단순 걷기·쉬기·오르기 자세 (보행 모듈이 없을 때: 꾸미기 미리보기 등) */
export function simplePose(rig: Rig, phase: number, amount: number, rest = 0, climb = 0, roped = false) {
  resetPose(rig);
  const B = rig.bones;
  const s = Math.sin(phase) * 0.6 * amount * (1 - rest) * (1 - climb);
  const knee = Math.sin(phase) * 0.55 * amount;
  const reach = Math.sin(phase) * 0.5 * amount;
  B.thigh_L.rotation.x = -s - 1.45 * rest + (-0.55 - knee) * climb;
  B.thigh_R.rotation.x = s - 1.45 * rest + (-0.55 + knee) * climb;
  B.shin_L.rotation.x = Math.max(0, Math.sin(phase + 1.2)) * 0.7 * amount * (1 - rest) + 1.5 * rest + 0.9 * climb;
  B.shin_R.rotation.x = Math.max(0, Math.sin(phase + 1.2 + Math.PI)) * 0.7 * amount * (1 - rest) + 1.5 * rest + 0.9 * climb;
  B.upperarm_L.rotation.x = (s * 0.8 - 0.5 * rest) * (1 - climb) + (-2.5 + reach) * climb;
  B.upperarm_R.rotation.x = (-s * 0.8 - 0.5 * rest) * (1 - climb) + (-2.5 - reach) * climb;
  B.forearm_L.rotation.x = -0.25 * amount;
  B.forearm_R.rotation.x = -0.25 * amount;
  B.hips.position.y += Math.abs(Math.cos(phase)) * 0.035 * amount * (1 - rest) - 0.62 * rest;
  B.hips.rotation.x = 0.25 * rest + 0.3 * climb;
  racked(rig, roped, 0.5 + 0.5 * Math.sin(phase * 0.5));
}

/**
 * 땅에 앉아 쉬기 (v2.42, 진우님 피드백 '쉴 때 다리가 땅을 뚫음'): 엉덩이를 땅에 대고 무릎을 세워 앉음.
 * 예전엔 말·패러글라이더 자세(허벅지 수평 + 정강이 수직)를 그대로 써서 엉덩이가 0.35 m 떠 있고 발이 땅속으로 들어갔음.
 * 등산객이 길가에 앉는 모습: 엉덩이 = 땅 + 0.13 m, 발바닥은 앞 0.6 m 땅에 (다리마다 2관절 IK 로 경사 지면에 맞춤),
 * 무릎은 조금 벌리고 상체는 앞으로 숙여 팔뚝을 무릎에 얹음, 숨을 고르며 가슴이 오르내림.
 * groundY(x, z) = 모델 공간 지면 높이 (캐릭터 발밑 기준, x 오른쪽 · z 앞)
 */
export function sitPose(rig: Rig, groundY: (x: number, z: number) => number, t: number) {
  resetPose(rig);
  const B = rig.bones;
  const J = rig.spec.joint;
  const Lt = J.thigh_L.y - J.shin_L.y;
  const Ls = J.shin_L.y - J.foot_L.y;
  const seat = Math.max(groundY(0, -0.05), groundY(-0.12, 0), groundY(0.12, 0)) + 0.13; // 엉덩이(허벅지 관절) 높이
  B.hips.position.y += seat - J.thigh_L.y;
  for (const side of ["L", "R"] as const) {
    const x = J[`thigh_${side}`].x;
    const fz = 0.6;
    const ty = groundY(x * 1.4, fz) + J.foot_L.y - seat;
    const d = THREE.MathUtils.clamp(Math.hypot(fz, ty), 0.25, Lt + Ls - 0.02);
    const base = Math.atan2(ty, fz);
    const a = Math.acos(THREE.MathUtils.clamp((Lt * Lt + d * d - Ls * Ls) / (2 * Lt * d), -1, 1));
    const e = base + a; // 허벅지가 수평에서 올라간 각 (무릎이 위로)
    const kz = Lt * Math.cos(e);
    const ky = Lt * Math.sin(e);
    const sz = fz - kz;
    const sy = ty - ky;
    // 뼈 각도: 아래(-y)를 가리키는 뼈를 x 축으로 돌려 (z, y) 방향이 되게 → θ = atan2(-z, -y)
    const th = Math.atan2(-Math.cos(e), -Math.sin(e));
    const ph = Math.atan2(-sz, -sy);
    const sgn = side === "L" ? -1 : 1;
    B[`thigh_${side}`].rotation.set(th, 0, sgn * 0.12);
    B[`shin_${side}`].rotation.x = ph - th;
    B[`foot_${side}`].rotation.x = -ph; // 발바닥 평평하게
    // 팔: 팔뚝을 무릎에 얹음
    B[`upperarm_${side}`].rotation.set(-0.85, 0, sgn * 0.12);
    B[`forearm_${side}`].rotation.x = -0.75;
  }
  const breath = Math.sin(t * 1.9);
  B.spine.rotation.x = 0.28 + breath * 0.02;
  B.chest.rotation.x = 0.1 + breath * 0.03;
  B.head.rotation.x = -0.25;
}

/**
 * 세 번째 탈진 (v2.42): 배낭을 베고 드러누움. 몸은 지면 경사(머리 쪽 ↔ 발 쪽)를 따라 눕고, 한쪽 무릎을 세우고 팔은 옆으로 벌림.
 * 숨이 가빠 가슴이 크게 오르내림.
 */
export function liePose(rig: Rig, groundY: (x: number, z: number) => number, t: number) {
  resetPose(rig);
  const B = rig.bones;
  const J = rig.spec.joint;
  const gHead = groundY(0, -0.9);
  const gFeet = groundY(0, 0.9);
  const gMid = groundY(0, 0);
  const pitch = Math.atan2(gFeet - gHead, 1.8);
  // 엉덩이 관절을 땅 + 0.2 m (배낭이 등 밑에 깔려 상체가 조금 들림)
  B.hips.position.y += gMid + 0.2 - J.hips.y;
  B.hips.rotation.x = -Math.PI / 2 - pitch;
  const breath = Math.sin(t * 2.6);
  B.spine.rotation.x = 0.12;
  B.chest.rotation.x = 0.16 + breath * 0.05;
  B.head.rotation.x = 0.15;
  B.head.rotation.y = 0.35;
  // 왼다리는 쭉, 오른 무릎은 세움
  B.thigh_L.rotation.set(0.05, 0, -0.08);
  B.foot_L.rotation.x = 0.9;
  B.thigh_R.rotation.set(-0.75, 0, 0.1);
  B.shin_R.rotation.x = 1.35;
  B.foot_R.rotation.x = -0.6;
  // 팔은 옆으로 벌려 땅에
  B.upperarm_L.rotation.set(0.15, 0, -1.15);
  B.upperarm_R.rotation.set(0.15, 0, 1.15);
  B.forearm_L.rotation.x = -0.35;
  B.forearm_R.rotation.x = -0.35;
}

/** 랜야드 카라비너: 쇠줄에 걸었으면 몸 옆 쇠줄 쪽(swap 0~1 로 두 개가 앞뒤를 부드럽게 바꿔 감), 아니면 하네스 앞에 걸어 둠 */
export function racked(rig: Rig, roped: boolean, swap: number) {
  const J = rig.spec.joint;
  const B = rig.bones;
  if (roped) {
    const t = swap * swap * (3 - 2 * swap);
    // 옮기는 쪽은 쇠줄에서 살짝 떼어(바깥·위로) 넘김
    const lift = Math.sin(Math.PI * t) * 0.08;
    B.clip_A.position.set(-0.6 - lift * 0.5, 1.08 + lift, -0.05 + 0.35 * t);
    B.clip_B.position.set(-0.6, 1.08, 0.3 - 0.35 * t);
  } else {
    const y = J.hips.y + B.hips.position.y - rig.rest.hips.y;
    B.clip_A.position.set(-0.07, y - 0.03, rig.spec.torsoD + 0.03);
    B.clip_B.position.set(0.07, y - 0.03, rig.spec.torsoD + 0.03);
  }
}

const Character = forwardRef<CharacterHandle, Props>(function Character({ equipped, look }, ref) {
  const root = useRef<THREE.Group>(null);
  const a = look ?? defaultAppearance();
  // 성별·체형 고르기 없음(v2.6): 모두 같은 늘씬한 기본 체형 (저장된 gender·body 값은 무시)
  const gender = "male" as const;
  const body = "normal" as const;
  const rig = useMemo(() => buildRig(bodySpec(gender, body)), [gender, body]);
  const lookKey = `${a.skin}|${a.hair}|${a.hairColor}|${a.hairOverride ?? ""}`;
  const eqKey = JSON.stringify(equipped);
  const hasPoles = !!equipped.poles && !equipped.poles.startsWith("poles_none");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 외형·장비 문자열 키로만 다시 만듦
  const build = useMemo(() => buildCharacterGeometry(rig, a, equipped), [rig, lookKey, eqKey]);
  const meshes = useMemo(() => {
    const m = mats();
    const body = new THREE.SkinnedMesh(build.geometry, m.body);
    const ink = new THREE.SkinnedMesh(build.geometry, m.ink);
    for (const s of [body, ink]) {
      // 결합 행렬을 직접 주면 three 가 지금(걷는 중) 자세로 뼈 역행렬을 다시 계산하지 않음 → 쉬는 자세 역행렬 유지
      s.bind(rig.skeleton, new THREE.Matrix4());
      s.frustumCulled = false;
      s.castShadow = false; // 그림자 맵은 해가 움직일 때만 다시 그리므로, 캐릭터는 발밑 원형 그림자로
    }
    ink.renderOrder = 1;
    return { body, ink };
  }, [build, rig]);
  useEffect(() => () => build.geometry.dispose(), [build]);
  // 동작 클립 작업용 자세 (매 프레임 새로 만들지 않음)
  const clipBuf = useMemo(() => ({ a: makeClipPose(UAL_LOCO.bones.length), b: makeClipPose(UAL_LOCO.bones.length) }), []);
  useEffect(() => {
    if (DEV_MODE) Object.assign(globalThis, { __charTris: build.tris, __charSlots: build.slotTris, __charBones: rig.skeleton.bones.length });
  }, [build, rig]);

  useImperativeHandle(
    ref,
    () => ({
      get root() {
        return root.current!;
      },
      rig,
      tris: build.tris,
      pose(phase: number, amount: number, rest = 0, climb = 0, roped = false, time = 0) {
        if (rest < 0.5 && climb < 0.5) {
          // 서기·걷기: 동작 클립(UAL) — 평지, 보통 걸음
          const J = rig.spec.joint;
          const flat = () => ({ y: 0, normal: { x: 0, y: 1, z: 0 } });
          const cp = locoPose(UAL_LOCO, phase, time, amount, 1.2, clipBuf.a, clipBuf.b);
          const amp = 0.62 * (clipCycle(UAL_LOCO, 1.2) / 2) * amount;
          applyClipGait(rig, cp, UAL_LOCO.bones, {
            slopeLean: 0,
            strideScale: 1,
            kneeLift: 0,
            ankleH: J.foot_L.y,
            groundAt: flat,
            poles: hasPoles ? poleTargets({ phase, groundAt: flat, legX: Math.abs(J.thigh_L.x) }, amp, rig.spec.poleLen) : undefined,
          });
          racked(rig, roped, 0.5 + 0.5 * Math.sin(phase * 0.5));
          return;
        }
        simplePose(rig, phase, amount, rest, climb, roped);
        // 스틱을 들었으면 서 있을 때도 몸 옆에 짚고 손잡이를 팔꿈치 높이로
        if (hasPoles && rest < 0.5 && climb < 0.5)
          applyPoles(rig, poleTargets({ phase, legX: Math.abs(rig.spec.joint.thigh_L.x), groundAt: () => ({ y: 0, normal: { x: 0, y: 1, z: 0 } }) }, 0.6 * 0.72 * amount, rig.spec.poleLen));
      },
    }),
    [rig, build, hasPoles, clipBuf]
  );

  // 모델은 +z 방향을 바라봄
  return (
    <group ref={root}>
      {/* 발밑 원형 그림자 */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} renderOrder={1}>
        <circleGeometry args={[0.45, 16]} />
        <meshBasicMaterial color="#1E1B18" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <primitive object={rig.root} />
      <primitive object={meshes.body} />
      <primitive object={meshes.ink} />
    </group>
  );
});

export default Character;
