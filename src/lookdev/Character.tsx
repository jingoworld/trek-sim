"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { GEAR_BY_ID, type Slot } from "../game/catalog";
import { makeFlatMaterial } from "./materials";

// 로우폴리 트레커 (키 약 1.75 m). 장비 색은 나중에 커스터마이징으로 바뀐다.
export interface CharacterHandle {
  root: THREE.Group;
  /** phase: 걸음 주기(라디안), amount: 0=서 있음 ~ 1=걷기, rest: 0~1 지쳐서 주저앉음 */
  pose: (phase: number, amount: number, rest?: number, climb?: number) => void;
}

const hex = (h: string) => {
  const c = new THREE.Color(h); // sRGB → three 내부 선형값으로 변환됨
  return c.convertLinearToSRGB();
};

const Character = forwardRef<CharacterHandle, { equipped: Record<Slot, string> }>(function Character({ equipped }, ref) {
  const root = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);

  // 장비에 따라 색·모양이 바뀜
  const look = useMemo(() => {
    const col = (slot: Slot, fallback: string) => hex(GEAR_BY_ID[equipped[slot]]?.color ?? fallback);
    const safety = GEAR_BY_ID[equipped.safety];
    return {
      jacket: col("jacket", "#d9473a"),
      pack: col("pack", "#335c80"),
      boot: col("shoes", "#e8e4dc"),
      pole: col("poles", "#9aa0a6"),
      poles: equipped.poles !== "poles_none",
      helmet: !!safety?.tags?.includes("helmet"),
      harness: !!safety?.tags?.includes("harness"),
      lamp: !!GEAR_BY_ID[equipped.lamp]?.tags?.includes("lamp"),
      packScale: equipped.pack === "pack30" ? 1.25 : equipped.pack === "pack25" ? 1.12 : 1,
      key: Object.values(equipped).join("|"),
    };
  }, [equipped]);
  const m = useMemo(
    () => ({
      jacket: makeFlatMaterial(look.jacket.r, look.jacket.g, look.jacket.b, "jacket-" + look.key, true),
      pants: makeFlatMaterial(0.24, 0.27, 0.32, "pants", true),
      skin: makeFlatMaterial(0.93, 0.76, 0.62, "skin", true),
      pack: makeFlatMaterial(look.pack.r, look.pack.g, look.pack.b, "pack-" + look.key, true),
      hat: makeFlatMaterial(0.93, 0.88, 0.74, "hat", true),
      helmet: makeFlatMaterial(0.95, 0.76, 0.19, "helmet", true),
      lampBody: makeFlatMaterial(0.2, 0.2, 0.22, "lampbody", true),
      harness: makeFlatMaterial(0.2, 0.2, 0.22, "harness", true),
      boot: makeFlatMaterial(look.boot.r, look.boot.g, look.boot.b, "boot-" + look.key, true),
      pole: makeFlatMaterial(look.pole.r, look.pole.g, look.pole.b, "pole-" + look.key, true),
    }),
    [look]
  );

  useImperativeHandle(ref, () => ({
    get root() {
      return root.current!;
    },
    pose(phase: number, amount: number, rest = 0, climb = 0) {
      const s = Math.sin(phase) * 0.6 * amount * (1 - rest);
      // 사다리·쇠줄 오르기: 팔을 번갈아 위로 뻗음
      const reach = Math.sin(phase) * 0.5 * amount;
      // 주저앉기: 엉덩이를 내리고 다리를 앞으로 뻗고 상체를 숙임
      if (legL.current) legL.current.rotation.x = s - 1.45 * rest;
      if (legR.current) legR.current.rotation.x = -s - 1.45 * rest;
      if (armL.current) armL.current.rotation.x = (-s * 0.8 - 0.5 * rest) * (1 - climb) + (-2.5 + reach) * climb;
      if (armR.current) armR.current.rotation.x = (s * 0.8 - 0.5 * rest) * (1 - climb) + (-2.5 - reach) * climb;
      if (body.current) {
        body.current.position.y = Math.abs(Math.cos(phase)) * 0.04 * amount * (1 - rest) - 0.72 * rest;
        body.current.rotation.x = 0.25 * rest + Math.sin(phase * 0.3) * 0.03 * rest;
      }
    },
  }));

  const cap = (r: number, len: number) => <capsuleGeometry args={[r, len, 4, 8]} />;

  // 모델은 +z 방향을 바라봄
  return (
    <group ref={root}>
      {/* 발밑 그림자 */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} renderOrder={1}>
        <circleGeometry args={[0.55, 20]} />
        <meshBasicMaterial color="#000" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <group ref={body}>
        {/* 다리 (엉덩이 관절 기준) */}
        {[
          [legL, -0.11],
          [legR, 0.11],
        ].map(([r, x], i) => (
          <group key={i} ref={r as React.RefObject<THREE.Group>} position={[x as number, 0.92, 0]}>
            <mesh position-y={-0.4} material={m.pants}>
              {cap(0.085, 0.62)}
            </mesh>
            <mesh position={[0, -0.86, 0.05]} material={m.boot}>
              <boxGeometry args={[0.14, 0.12, 0.28]} />
            </mesh>
          </group>
        ))}
        {/* 몸통 */}
        <mesh position-y={1.22} material={m.jacket}>
          {cap(0.2, 0.38)}
        </mesh>
        {/* 배낭 (용량이 클수록 크게) */}
        <group position={[0, 1.27, -0.24]} scale={look.packScale}>
          <mesh material={m.pack}>
            <boxGeometry args={[0.34, 0.5, 0.2]} />
          </mesh>
          <mesh position={[0, 0.29, 0.02]} material={m.pack}>
            <boxGeometry args={[0.28, 0.08, 0.16]} />
          </mesh>
        </group>
        {/* 하네스 (비아페라타 세트) */}
        {look.harness && (
          <mesh position-y={0.96} material={m.harness}>
            <torusGeometry args={[0.19, 0.025, 6, 16]} />
          </mesh>
        )}
        {/* 머리 + 모자 또는 헬멧 */}
        <mesh position-y={1.62} material={m.skin}>
          <sphereGeometry args={[0.13, 14, 10]} />
        </mesh>
        {/* 헤드랜턴 (이마) */}
        {look.lamp && (
          <mesh position={[0, look.helmet ? 1.7 : 1.66, 0.13]} material={m.lampBody}>
            <boxGeometry args={[0.09, 0.06, 0.05]} />
          </mesh>
        )}
        {look.lamp && (
          <mesh position={[0, look.helmet ? 1.7 : 1.66, 0.16]}>
            <circleGeometry args={[0.025, 10]} />
            <meshBasicMaterial color="#fff6c8" />
          </mesh>
        )}
        {look.helmet ? (
          <mesh position-y={1.66} material={m.helmet}>
            <sphereGeometry args={[0.155, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        ) : (
          <>
            <mesh position-y={1.72} material={m.hat}>
              <cylinderGeometry args={[0.12, 0.135, 0.09, 14]} />
            </mesh>
            <mesh position-y={1.68} material={m.hat}>
              <cylinderGeometry args={[0.22, 0.22, 0.015, 18]} />
            </mesh>
          </>
        )}
        {/* 팔 (어깨 관절 기준) + 스틱 */}
        {[
          [armL, -0.27],
          [armR, 0.27],
        ].map(([r, x], i) => (
          <group key={i} ref={r as React.RefObject<THREE.Group>} position={[x as number, 1.42, 0]}>
            <mesh position-y={-0.27} material={m.jacket}>
              {cap(0.06, 0.42)}
            </mesh>
            <mesh position={[0, -0.55, 0.02]} material={m.skin}>
              <sphereGeometry args={[0.055, 8, 6]} />
            </mesh>
            {look.poles && (
              <mesh position={[0, -0.95, 0.16]} rotation-x={0.35} material={m.pole}>
                <cylinderGeometry args={[0.012, 0.012, 0.95, 5]} />
              </mesh>
            )}
          </group>
        ))}
      </group>
    </group>
  );
});

export default Character;
