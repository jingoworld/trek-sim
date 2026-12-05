"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { makeFlatMaterial } from "./materials";
import type { TerrainData } from "./terrainData";

/**
 * 바다·피오르 수면 (v2.24, 피오르드랜드). 만화풍 바다(젤다 '바람의 지휘봉'·Sable 식 평면 물빛)를 모티브로:
 * - 물빛은 해안선까지 거리로 세 단계: 물가 밝은 청록 → 짙은 청록 → 피오르 한가운데 검푸른 물
 *   (밀포드 사운드는 숲에서 흘러든 탄닌 민물층 때문에 실제로 어둡다)
 * - 물가 흰 거품 띠 + 해안 쪽으로 천천히 밀려오는 거품 줄 (끝이 노이즈로 끊겨 손으로 그린 듯)
 * - 큰 물결 얼룩이 아주 천천히 흐름. 반짝이(글린트)는 넣지 않음 (깜빡임·지글거림 없게)
 * 한 장의 평면(그리기 호출 1), 거리 텍스처 2장(근경 50 cm·원경 8 m 단위)
 */
const SEA_GLSL = /* glsl */ `
uniform sampler2D uShoreN; uniform vec4 uShoreNRect; uniform float uShoreNScale;
uniform sampler2D uShoreF; uniform vec4 uShoreFRect; uniform float uShoreFScale;
uniform vec3 uSeaDeep; uniform vec3 uSeaMid; uniform vec3 uSeaShallow; uniform vec3 uSeaFoam; uniform vec3 uSeaSky;
float shoreDist(vec3 p){
  vec2 un = (p.xz - uShoreNRect.xy) / uShoreNRect.zw;
  if (un.x > 0.002 && un.y > 0.002 && un.x < 0.998 && un.y < 0.998) return texture2D(uShoreN, un).r * 255.0 * uShoreNScale;
  vec2 uf = clamp((p.xz - uShoreFRect.xy) / uShoreFRect.zw, 0.0, 1.0);
  return texture2D(uShoreF, uf).r * 255.0 * uShoreFScale;
}
vec3 seaAlbedo(vec3 p){
  float d = shoreDist(p);
  vec3 c = mix(uSeaShallow, uSeaMid, aastep(0.5, smoothstep(6.0, 70.0, d) + (vnoise(p * 0.02) - 0.5) * 0.3));
  c = mix(c, uSeaDeep, aastep(0.5, smoothstep(90.0, 420.0, d) + (vnoise(p * 0.006) - 0.5) * 0.4));
  // 큰 물결 얼룩 (평면 두 톤, 아주 천천히)
  float sw = vnoise(vec3(p.x * 0.0035 + uTime * 0.004, 0.0, p.z * 0.0035 - uTime * 0.003));
  c *= mix(0.93, 1.05, aastep(0.56, sw));
  // 거품: 물가 띠 + 해안으로 밀려오는 줄 두세 개 (거리 18 m 간격, 1 분에 약 1 줄)
  float br = vnoise(vec3(p.x * 0.045, uTime * 0.03, p.z * 0.045));
  float edge = 1.0 - aastep(2.5 + br * 5.0, d);
  float line = aaband(0.88, d / 18.0 + uTime * 0.018) * (1.0 - smoothstep(12.0, 55.0, d)) * aastep(0.38, br);
  c = mix(c, uSeaFoam, max(edge, line * 0.85));
  // 비스듬히 보이는 먼 수면엔 하늘빛이 비침 (평면 두 톤 띠, 프레넬 근사)
  vec3 V = normalize(p - cameraPosition);
  float fr = pow(1.0 - abs(V.y), 6.0);
  return mix(c, uSeaSky, aastep(0.5, fr + (vnoise(p * 0.003) - 0.5) * 0.25) * 0.45 + fr * 0.15);
}
`;

export default function Sea({ data }: { data: TerrainData }) {
  const sea = data.sea!;
  const [geo, mat] = useMemo(() => {
    const f = data.far.grid;
    const w = (f.width - 1) * f.cell;
    const h = (f.height - 1) * f.cell;
    const g = new THREE.PlaneGeometry(w, h, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(f.x0 + w / 2, sea.level, f.z0 + h / 2);
    const m = makeFlatMaterial(0.2, 0.35, 0.4, "sea", true, { albedo: "seaAlbedo(vWPos)", water: true, realAlbedo: "srgb(0.04, 0.11, 0.13)" });
    const col = (hex: string) => new THREE.Color(hex);
    const uni = {
      uShoreN: { value: sea.near.tex },
      uShoreNRect: { value: sea.near.rect },
      uShoreNScale: { value: sea.near.scale },
      uShoreF: { value: sea.far.tex },
      uShoreFRect: { value: sea.far.rect },
      uShoreFScale: { value: sea.far.scale },
      uSeaDeep: { value: col("#245a6c") }, // v2.55: 예전 #132f3a 는 화면에서 거의 검게 보였음 → 밝힘
      uSeaMid: { value: col("#2b6a7d") },
      uSeaShallow: { value: col("#3f8e92") },
      uSeaFoam: { value: col("#e8f0ec") },
      uSeaSky: { value: col("#8fb0bf") },
    };
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r);
      Object.assign(s.uniforms, uni);
      s.fragmentShader = s.fragmentShader.replace("void main() {", SEA_GLSL + "\nvoid main() {");
    };
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    return [g, m] as const;
  }, [data, sea]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={mat} receiveShadow renderOrder={-1} />;
}
