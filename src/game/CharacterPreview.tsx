"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 three.js 객체를 직접 갱신 */

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import * as THREE from "three";
import Character, { type CharacterHandle } from "../lookdev/Character";
import type { Appearance } from "./appearance";
import type { Slot } from "./catalog";
import { DEV_MODE } from "./profile";

/** 드래그로 돌려 보는 캐릭터 (캐릭터 만들기·꾸미기 화면) */
function Turntable({ equipped, look, spin, walk }: { equipped: Record<Slot, string>; look: Appearance; spin: { a: number; v: number }; walk: boolean }) {
  const ch = useRef<CharacterHandle>(null);
  const t = useRef(0);
  useFrame(({ camera }, dt) => {
    t.current += dt;
    // 개발용(?dev): globalThis.__pz = 머리 확대 (얼굴 확인용)
    const pz = DEV_MODE ? (globalThis as { __pz?: number }).__pz : undefined;
    if (pz && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 26 / pz;
      camera.updateProjectionMatrix();
      camera.lookAt(0, (globalThis as { __pzY?: number }).__pzY ?? 1.66, 0);
    }
    // 드래그로 돌린 만큼 관성으로 조금 더 돌고 멈춤 (처음엔 앞 3/4 방향)
    spin.a += spin.v * dt;
    spin.v *= Math.max(0, 1 - dt * 3);
    // 개발용(?dev): globalThis.__spinA = 돌린 각도 고정 (뒤·옆 모습 확인)
    const sa = DEV_MODE ? (globalThis as { __spinA?: number }).__spinA : undefined;
    if (sa !== undefined) spin.a = sa;
    if (!ch.current) return;
    ch.current.root.rotation.y = spin.a;
    ch.current.pose(t.current * (walk ? 6 : 1.2), walk ? 0.8 : 0.04);
  });
  return <Character ref={ch} equipped={equipped} look={look} />;
}

export default function CharacterPreview({
  equipped,
  look,
  walk = false,
  className,
}: {
  equipped: Record<Slot, string>;
  look: Appearance;
  walk?: boolean;
  className?: string;
}) {
  const [spin] = useState(() => ({ a: 0.45, v: 0 }));
  const drag = useRef<number | null>(null);
  return (
    <div
      className={className ?? "char-preview"}
      onPointerDown={(e) => {
        drag.current = e.clientX;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current === null) return;
        const dx = e.clientX - drag.current;
        drag.current = e.clientX;
        spin.a += dx * 0.012;
        spin.v = dx * 0.6;
      }}
      onPointerUp={() => (drag.current = null)}
      role="img"
      aria-label="캐릭터 미리보기 (드래그로 돌리기)"
    >
      <Canvas camera={{ fov: 26, position: [0, 1.15, 4.7], near: 0.1, far: 50 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }} flat
        onCreated={({ camera }) => camera.lookAt(0, 0.98, 0)}>
        <hemisphereLight args={["#ffffff", "#7a7464", 1.6]} />
        <directionalLight position={[2.5, 4, 3]} intensity={2.4} />
        <directionalLight position={[-3, 2, -2]} intensity={0.6} color={new THREE.Color("#bcd2ff")} />
        <Turntable equipped={equipped} look={look} spin={spin} walk={walk} />
        <mesh rotation-x={-Math.PI / 2} position-y={0.001}>
          <circleGeometry args={[0.9, 40]} />
          <meshBasicMaterial color="#000" transparent opacity={0.12} />
        </mesh>
      </Canvas>
    </div>
  );
}
