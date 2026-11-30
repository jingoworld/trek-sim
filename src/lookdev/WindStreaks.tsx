"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { atmo } from "./materials";
import { getRegion } from "./region";

/**
 * Sable 애니 스타일의 바람 결: 카메라 둘레에 가는 흰 바람 줄기가 바람 방향으로 흘렀다 사라짐.
 * 모든 움직임은 정점 셰이더(인스턴스마다 씨앗 값) → CPU 비용 없음, 그리기 1번.
 */
const SEG = 10;

export default function WindStreaks({ count }: { count: number }) {
  const [geo, mat] = useMemo(() => {
    // 줄기 하나: x = 0~1 (길이 방향), y = -1/1 (폭 방향)
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= SEG; i++) pos.push(i / SEG, -1, 0, i / SEG, 1, 0);
    for (let i = 0; i < SEG; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const h = (n: number) => {
        const s = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };
      seeds.set([h(1), h(2), h(3), h(4)], i * 4);
    }
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const strong = getRegion().id === "fitzroy";
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: atmo.uTime,
        uCloudLit: atmo.uCloudLit,
        uNight: atmo.uNight,
        uWind: { value: new THREE.Vector3(1, 0, 0.3).normalize() },
        uSpeed: { value: strong ? 9 : 4 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform float uTime; uniform vec3 uWind; uniform float uSpeed;
        varying float vA; varying float vX;
        void main() {
          float life = 5.0 + seed.w * 4.0;
          float t = fract(uTime / life + seed.x);
          float cyc = floor(uTime / life + seed.x);
          // 순환마다 다른 자리 (카메라 둘레 ±55 m, 높이 -3~+14 m), 바람 따라 흐름
          vec3 rnd = fract(vec3(seed.y, seed.z, seed.w) * 7.31 + cyc * vec3(0.137, 0.271, 0.413));
          vec3 base = vec3(cameraPosition.x + (rnd.x - 0.5) * 110.0, cameraPosition.y - 3.0 + rnd.y * 17.0, cameraPosition.z + (rnd.z - 0.5) * 110.0);
          float len = 5.0 + seed.y * 7.0;
          vec3 side = normalize(cross(uWind, vec3(0.0, 1.0, 0.0)));
          float x = position.x;
          vec3 p = base + uWind * (t * uSpeed * life * 0.35 + x * len)
                 + side * sin(x * 3.1 + seed.z * 6.28 + uTime * 1.3) * 0.6
                 + vec3(0.0, 1.0, 0.0) * sin(x * 2.3 + seed.y * 6.28) * 0.35;
          // 화면을 향한 폭 (가운데 굵고 끝은 가늘게)
          vec3 toCam = normalize(cameraPosition - p);
          vec3 across = normalize(cross(uWind, toCam));
          float w = 0.09 * sin(3.14159 * x);
          p += across * position.y * w;
          vX = x;
          float d = length(cameraPosition - p);
          vA = sin(3.14159 * t) * (1.0 - smoothstep(35.0, 60.0, d)) * smoothstep(3.0, 8.0, d);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCloudLit; uniform float uNight;
        varying float vA; varying float vX;
        void main() {
          float a = vA * smoothstep(0.0, 0.25, vX) * (1.0 - smoothstep(0.7, 1.0, vX)) * mix(0.75, 0.25, uNight);
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(1.0), uCloudLit, 0.3), a);
          #include <colorspace_fragment>
        }`,
    });
    return [g, m] as const;
  }, [count]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={2} />;
}
