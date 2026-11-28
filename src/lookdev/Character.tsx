"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { makeFlatMaterial } from "./materials";

// 로우폴리 트레커 (키 약 1.75 m). 장비 색은 나중에 커스터마이징으로 바뀐다.
export interface CharacterHandle {
  root: THREE.Group;
  /** phase: 걸음 주기(라디안), amount: 0=서 있음 ~ 1=걷기 */
  pose: (phase: number, amount: number) => void;
}

const Character = forwardRef<CharacterHandle>(function Character(_, ref) {
  const root = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);

  const m = useMemo(
    () => ({
      jacket: makeFlatMaterial(0.86, 0.27, 0.2, "jacket"),
      pants: makeFlatMaterial(0.24, 0.27, 0.32, "pants"),
      skin: makeFlatMaterial(0.93, 0.76, 0.62, "skin"),
      pack: makeFlatMaterial(0.2, 0.36, 0.5, "pack"),
      hat: makeFlatMaterial(0.93, 0.88, 0.74, "hat"),
      boot: makeFlatMaterial(0.32, 0.24, 0.18, "boot"),
      pole: makeFlatMaterial(0.5, 0.52, 0.55, "pole"),
    }),
    []
  );

  useImperativeHandle(ref, () => ({
    get root() {
      return root.current!;
    },
    pose(phase: number, amount: number) {
      const s = Math.sin(phase) * 0.6 * amount;
      if (legL.current) legL.current.rotation.x = s;
      if (legR.current) legR.current.rotation.x = -s;
      if (armL.current) armL.current.rotation.x = -s * 0.8;
      if (armR.current) armR.current.rotation.x = s * 0.8;
      if (body.current) body.current.position.y = Math.abs(Math.cos(phase)) * 0.04 * amount;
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
            <mesh position-y={-0.4} material={m.pants} castShadow>
              {cap(0.085, 0.62)}
            </mesh>
            <mesh position={[0, -0.86, 0.05]} material={m.boot} castShadow>
              <boxGeometry args={[0.14, 0.12, 0.28]} />
            </mesh>
          </group>
        ))}
        {/* 몸통 */}
        <mesh position-y={1.22} material={m.jacket} castShadow>
          {cap(0.2, 0.38)}
        </mesh>
        {/* 배낭 */}
        <mesh position={[0, 1.27, -0.24]} material={m.pack} castShadow>
          <boxGeometry args={[0.34, 0.5, 0.2]} />
        </mesh>
        <mesh position={[0, 1.56, -0.22]} material={m.pack} castShadow>
          <boxGeometry args={[0.28, 0.08, 0.16]} />
        </mesh>
        {/* 머리 + 모자 */}
        <mesh position-y={1.62} material={m.skin} castShadow>
          <sphereGeometry args={[0.13, 14, 10]} />
        </mesh>
        <mesh position-y={1.72} material={m.hat} castShadow>
          <cylinderGeometry args={[0.12, 0.135, 0.09, 14]} />
        </mesh>
        <mesh position-y={1.68} material={m.hat}>
          <cylinderGeometry args={[0.22, 0.22, 0.015, 18]} />
        </mesh>
        {/* 팔 (어깨 관절 기준) + 스틱 */}
        {[
          [armL, -0.27],
          [armR, 0.27],
        ].map(([r, x], i) => (
          <group key={i} ref={r as React.RefObject<THREE.Group>} position={[x as number, 1.42, 0]}>
            <mesh position-y={-0.27} material={m.jacket} castShadow>
              {cap(0.06, 0.42)}
            </mesh>
            <mesh position={[0, -0.55, 0.02]} material={m.skin}>
              <sphereGeometry args={[0.055, 8, 6]} />
            </mesh>
            <mesh position={[0, -0.95, 0.16]} rotation-x={0.35} material={m.pole}>
              <cylinderGeometry args={[0.012, 0.012, 0.95, 5]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
});

export default Character;
