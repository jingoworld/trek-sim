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
  const lookKey = `${a.skin}|${a.hair}|${a.hairColor}`;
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
