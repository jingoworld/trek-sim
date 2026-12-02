"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 three.js 객체를 직접 갱신 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useProfile } from "../game/profile";
import { walkState } from "./walk";

/**
 * 레벨 업·완주 도장 순간의 3D 연출 (v2.21): 캐릭터 둘레로 빛 기둥이 솟고 금빛 반짝이가 나선으로 올라감 (약 3초).
 * 그리기 호출 2개(기둥·반짝이)만, 연출이 없을 때는 보이지 않음 → 평소 성능 영향 없음
 */
const N = 48;
const DUR = 3.2;

export default function LevelUpFx() {
  const lv = useProfile((s) => s.levelUp);
  const stamp = useProfile((s) => s.stampEarned);
  const group = useRef<THREE.Group>(null);
  const t0 = useRef(-1);
  const [pillarMat, pillarGeo, sparkGeo, sparkMat, seeds] = useMemo(() => {
    const pm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color("#f2c14e") } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uT; uniform vec3 uCol; varying vec2 vUv;
        void main(){
          float rise = smoothstep(0.0, 0.25, uT) * (1.0 - smoothstep(0.65, 1.0, uT));
          float a = (1.0 - vUv.y) * rise * (0.55 + 0.45 * sin(vUv.x * 37.7 + uT * 20.0));
          a *= smoothstep(1.0, 0.75, vUv.y / max(smoothstep(0.0, 0.3, uT), 0.01));
          gl_FragColor = vec4(uCol * 1.4, a * 0.5);
        }`,
    });
    const pg = new THREE.CylinderGeometry(0.9, 0.6, 7, 24, 1, true);
    pg.translate(0, 3.5, 0);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const sm = new THREE.PointsMaterial({ color: "#fff2c0", size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sd = Array.from({ length: N }, (_, i) => ({ a: (i / N) * Math.PI * 6, r: 0.5 + ((i * 7919) % 100) / 160, v: 1.6 + ((i * 104729) % 100) / 60 }));
    return [pm, pg, sg, sm, sd] as const;
  }, []);
  useEffect(() => () => [pillarMat, pillarGeo, sparkGeo, sparkMat].forEach((d) => d.dispose()), [pillarMat, pillarGeo, sparkGeo, sparkMat]);
  useEffect(() => {
    if (lv !== null || stamp !== null) t0.current = performance.now() / 1000;
    pillarMat.uniforms.uCol.value.set(stamp !== null && lv === null ? "#7cc6a4" : "#f2c14e");
  }, [lv, stamp, pillarMat]);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const t = t0.current < 0 ? 1 : (performance.now() / 1000 - t0.current) / DUR;
    g.visible = t < 1;
    if (!g.visible) return;
    g.position.copy(walkState.pos);
    pillarMat.uniforms.uT.value = t;
    const pos = sparkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      const s = seeds[i];
      const k = t * DUR * s.v;
      const ang = s.a + k * 2.2;
      const r = s.r * (1 + 0.3 * Math.sin(k * 3));
      pos.setXYZ(i, Math.cos(ang) * r, 0.2 + k * 1.4, Math.sin(ang) * r);
    }
    pos.needsUpdate = true;
    sparkMat.opacity = 1 - THREE.MathUtils.smoothstep(t, 0.6, 1);
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={pillarGeo} material={pillarMat} renderOrder={5} frustumCulled={false} />
      <points geometry={sparkGeo} material={sparkMat} renderOrder={6} frustumCulled={false} />
    </group>
  );
}
