import * as THREE from "three";
import { CLOUD_GLSL, DETAIL_GLSL, real } from "./realism";
import { getRegion } from "./region";

/**
 * 공유 대기(atmosphere) 유니폼. 지형·바위·하늘이 같은 값을 써서 지평선이 이어진다.
 * 값은 Atmosphere 컴포넌트가 매 프레임 프리셋 쪽으로 보간한다.
 */
/** 셰이더 노이즈 겹 수 (화질 'low' 에서 2). 재질을 만들기 전에 정한다 */
let FBM_OCTAVES = 4;
export function setShaderOctaves(n: number) {
  FBM_OCTAVES = n;
}
/** 지역별 지형 고도대·암석 (region.ts) */
const regionDefine = () => {
  const r = getRegion().shader;
  return `#define TREE_LINE ${r.treeLine.toFixed(1)}\n#define SCRUB_LINE ${r.scrubLine.toFixed(1)}\n#define SCREE_H ${r.screeH.toFixed(1)}\n` + (r.granite ? "#define GRANITE\n" : "");
};
const octDefine = () => `#define FBM_OCT ${FBM_OCTAVES}\n` + (REALISTIC ? "#define REALISTIC\n" : "") + regionDefine();

/** 최상급 '사실적' 화질: 툰 대신 물리 기반 재질 + 위성 색 + 디테일 + 볼류메트릭 구름. 재질을 만들기 전에 정한다 */
let REALISTIC = false;
export function setRealistic(on: boolean) {
  REALISTIC = on;
}
export const isRealistic = () => REALISTIC;
const rkey = () => (REALISTIC ? "-R" : "") + "-" + getRegion().id;

/** 기본 재질: 툰(셀 셰이딩) 또는 사실적(PBR) */
function baseMaterial(roughness = 0.92, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial | THREE.MeshToonMaterial {
  if (REALISTIC) return new THREE.MeshStandardMaterial({ roughness, metalness: 0, ...extra });
  return new THREE.MeshToonMaterial({ gradientMap: gradientMap(), ...(extra as THREE.MeshToonMaterialParameters) });
}

/** 시야 가림 투명 처리(디더링): 카메라 → 캐릭터 시선 위의 물체를 점무늬로 비운다 */
export const seeThrough = {
  uSeeA: { value: new THREE.Vector3() }, // 카메라
  uSeeB: { value: new THREE.Vector3() }, // 캐릭터 (가슴 높이)
  uSeeOn: { value: 0 },
};

/**
 * 동굴: 지형(근경) 셰이더가 동굴 통로 안쪽 조각을 버려 산에 구멍을 낸다 (높이 지도로는 굴을 팔 수 없으므로).
 * uCave[i] = (입구 x, 바닥 y, 입구 z, 바깥 방위 yaw), uCaveDim = (깊이, 반폭, 높이)
 */
export const caveCut = {
  uCave: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
  uCaveN: { value: 0 },
  uCaveDim: { value: new THREE.Vector4(8, 1.6, 2.6, 0) },
};

export const atmo = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uGlowStrength: { value: 0.5 },
  uSunDisk: { value: new THREE.Color() },
  uCloudLit: { value: new THREE.Color() },
  uCloudShade: { value: new THREE.Color() },
  uCloudCover: { value: 0.55 },
  uFogDensity: { value: 1e-4 },
  uFogFalloff: { value: 1 / 1300 },
  uFogBase: { value: 1500 },
  uTime: { value: 0 },
  uNight: { value: 0 },
};

const NOISE = /* glsl */ `
float hash3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash3(i+vec3(0,0,0)),hash3(i+vec3(1,0,0)),f.x),
                 mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),
                 mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
}
#ifndef FBM_OCT
#define FBM_OCT 4
#endif
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<FBM_OCT;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=0.5; } return s; }
`;

const ATMO = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uHorizon; uniform vec3 uGlow; uniform float uGlowStrength;
uniform float uFogDensity; uniform float uFogFalloff; uniform float uFogBase;
vec3 skyHaze(vec3 rd){
  float s = max(dot(rd, uSunDir), 0.0);
  return mix(uHorizon, uGlow, clamp(pow(s, 5.0) * uGlowStrength, 0.0, 1.0));
}
// 높이에 따라 옅어지는 지수 안개 (해석적 적분)
float heightFog(float dist, float camY, vec3 rd){
  float b = uFogFalloff;
  float k = rd.y * b;
  float t = abs(k * dist) < 1e-4 ? dist : (1.0 - exp(-k * dist)) / k;
  float amt = uFogDensity * exp(-(camY - uFogBase) * b) * t;
  return 1.0 - exp(-max(amt, 0.0));
}
`;

const TERRAIN_ALBEDO = /* glsl */ `
#ifdef TERRAIN_TRAILS
uniform sampler2D uTrail; uniform vec4 uTrailRect;
#endif
#ifdef REALISTIC
uniform sampler2D uSat; uniform vec4 uSatRect;
#endif
#ifdef TERRAIN_VEG
uniform sampler2D uVeg; uniform vec4 uVegRect; // xy = 원점, zw = 텍스처 크기(px)
#endif
#ifdef TERRAIN_ICE
uniform sampler2D uIce; // 눈·빙하 (Sentinel-2 눈 분류 + OSM 빙하), 식생과 같은 10 m 격자
#endif
vec3 srgb(float r, float g, float b){ return pow(vec3(r,g,b), vec3(2.2)); }
vec3 terrainAlbedo(vec3 p, vec3 n){
  float slope = 1.0 - n.y;
  float h = p.y;
  float n1 = fbm(p * 0.0025);
  float n2 = fbm(p * 0.018);
  float n3 = vnoise(p * 0.12);

  vec3 forest = srgb(0.16, 0.26, 0.17);
  vec3 meadow = mix(srgb(0.47, 0.60, 0.30), srgb(0.64, 0.66, 0.36), smoothstep(0.35, 0.7, n2));
  // 붓터치 같은 2톤 얼룩 (중간 스케일 + 잔 스케일)
  meadow *= mix(0.9, 1.06, smoothstep(0.48, 0.52, vnoise(p * 0.035)));
  meadow *= mix(0.94, 1.03, smoothstep(0.45, 0.55, vnoise(p * 0.21)));
  vec3 mugo   = srgb(0.22, 0.34, 0.19);
  vec3 scree  = mix(srgb(0.70, 0.68, 0.62), srgb(0.80, 0.78, 0.72), n3);
#ifdef GRANITE
  // 파타고니아: 마른 초원(스텝)이 섞인 누런 풀밭, 회색 화강암 (층리 없음, 굵은 결정 얼룩)
  meadow = mix(meadow, srgb(0.60, 0.56, 0.37), 0.45);
  scree = mix(srgb(0.55, 0.53, 0.50), srgb(0.66, 0.64, 0.60), n3);
  vec3 rock = srgb(0.60, 0.58, 0.56) * mix(0.88, 1.06, vnoise(p * 0.3));
  rock = mix(rock, rock * srgb(0.95, 0.86, 0.74), smoothstep(0.45, 0.8, n1)); // 붉은 기 도는 화강암 얼룩
#else
  vec3 rock   = srgb(0.83, 0.79, 0.71);

  // 돌로미아 석회암 지층: 불규칙한 수평 띠. 멀어지면(픽셀당 띠가 촘촘하면) 흐려져 줄무늬 앨리어싱 방지
  float sh = h / 34.0 + n2 * 1.4 + n1 * 2.0;
  float band = fract(sh);
  float bandFade = 1.0 - smoothstep(0.08, 0.35, fwidth(sh));
  rock *= mix(1.0, mix(0.86, 1.03, smoothstep(0.18, 0.26, band)), bandFade);
  float fine = fract(h / 7.0 + n3);
  rock *= mix(1.0, mix(0.95, 1.0, step(0.3, fine)), (1.0 - smoothstep(0.1, 0.4, fwidth(h / 7.0))));
  rock = mix(rock, rock * srgb(0.93, 0.87, 0.78), smoothstep(0.4, 0.75, n1));
#endif
  // 검은 물자국 (수직 줄무늬)
  float streak = vnoise(vec3(p.x * 0.045, p.y * 0.003, p.z * 0.045));
  rock = mix(rock, rock * 0.58, smoothstep(0.62, 0.8, streak) * smoothstep(0.55, 0.9, slope));

  float treeLine = (TREE_LINE - 130.0) + n1 * 160.0;
  vec3 col = meadow;
#ifdef TERRAIN_VEG
  // 실제 숲·눈잣나무 분포(OSM). 10 m 격자 경계는 노이즈로 들쭉날쭉하게
  vec2 vuv = ((p.xz - uVegRect.xy) / 10.0 + 0.5) / uVegRect.zw;
  vec4 veg = texture2D(uVeg, vuv);
  float edge = (n3 - 0.5) * 0.35 + (vnoise(p * 0.05) - 0.5) * 0.25;
  float mugoAmt = smoothstep(0.4, 0.6, veg.g + edge) * (1.0 - smoothstep(SCRUB_LINE, SCRUB_LINE + 150.0, h));
  col = mix(col, mugo * mix(0.85, 1.08, n3), mugoAmt);
  float forestAmt = smoothstep(0.4, 0.6, veg.r + edge) * (1.0 - smoothstep(TREE_LINE, TREE_LINE + 150.0, h));
  col = mix(col, forest * mix(0.85, 1.1, n2), forestAmt);
#else
  // 눈잣나무(무고소나무) 군락
  float mugoAmt = smoothstep(0.52, 0.6, n2 + 0.25 * (1.0 - smoothstep(TREE_LINE - 100.0, TREE_LINE + 200.0, h)) - 0.12);
  col = mix(col, mugo, mugoAmt * (1.0 - smoothstep(TREE_LINE + 100.0, TREE_LINE + 230.0, h)));
  col = mix(forest, col, smoothstep(treeLine - 25.0, treeLine + 25.0, h));
#endif
  // 너덜: 경사 + 고도
  float screeAmt = smoothstep(0.16, 0.26, slope + (h - SCREE_H) / 800.0 + (n2 - 0.5) * 0.3);
  col = mix(col, scree, screeAmt);
  // 암벽
  float rockAmt = smoothstep(0.44, 0.52, slope + (n3 - 0.5) * 0.1);
  col = mix(col, rock, rockAmt);
  float iceAmt = 0.0;
#ifdef TERRAIN_ICE
  // 눈·빙하: 가장자리를 노이즈로 들쭉날쭉하게, 아주 가파른 벽은 바위가 드러남
  iceAmt = smoothstep(0.38, 0.62, texture2D(uIce, ((p.xz - uVegRect.xy) / 10.0 + 0.5) / uVegRect.zw).r + (n3 - 0.5) * 0.3);
  vec3 snowC = mix(srgb(0.95, 0.97, 1.0), srgb(0.74, 0.84, 0.93), smoothstep(0.55, 0.85, n2) * 0.7); // 푸른 빙하 얼음 얼룩
  col = mix(col, snowC, iceAmt * (1.0 - smoothstep(0.55, 0.75, slope) * 0.7));
#endif
#ifdef REALISTIC
  // 위성 색(Sentinel-2, 그늘 제거한 알베도). 절벽은 위성에 거의 안 찍히므로 석회암 색을 섞음
  vec2 suv = (p.xz - uSatRect.xy) / uSatRect.zw;
  if (suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) {
    vec3 sat = texture2D(uSat, vec2(suv.x, suv.y)).rgb;
    sat = max(mix(vec3(dot(sat, vec3(0.3, 0.59, 0.11))), sat, 1.18), 0.0); // 톤매핑이 빼는 채도 보정
    sat *= mix(1.0, 0.8, smoothstep(0.15, 0.45, dot(sat, vec3(0.3, 0.59, 0.11)))); // 밝은 너덜이 눈처럼 뜨지 않게
    float sl = dot(sat, vec3(0.3, 0.59, 0.11));
#ifdef GRANITE
    // 화강암 절벽: 층리 대신 굵은 결정 얼룩과 세로 균열
    vec3 rockR = rock * mix(0.75, 1.0, smoothstep(0.08, 0.3, sl)) * 0.65;
    rockR *= mix(0.72, 1.12, detailTri(p, n, 47.0).b) * mix(0.8, 1.05, smoothstep(0.3, 0.7, vnoise(vec3(p.x * 0.08, p.y * 0.01, p.z * 0.08))));
    col = mix(sat * 0.92, rockR, rockAmt * 0.85 * (1.0 - iceAmt * 0.6));
#else
    // 돌로마이트 절벽: 수평 층리(약 11 m·35 m 띠)와 턱, 큰 얼룩, 세로 물자국
    float bed = smoothstep(0.82, 0.95, fract(h / 11.0 + n2 * 0.6 + n1)) + 0.6 * smoothstep(0.88, 0.97, fract(h / 35.0 + n1 * 1.3));
    vec3 rockR = rock * mix(0.75, 1.0, smoothstep(0.08, 0.3, sl)) * 0.6;
    rockR *= mix(1.0, 0.62, bed * (1.0 - smoothstep(0.1, 0.6, fwidth(h / 11.0))));
    rockR *= mix(0.72, 1.12, detailTri(p, n, 47.0).b) * mix(vec3(1.0), vec3(1.05, 0.98, 0.86), smoothstep(0.5, 0.8, n1));
    col = mix(sat * 0.92, rockR, rockAmt * 0.85);
#endif
  } else {
    col *= 0.55;
  }
  // 가까이서 보이는 표면 변화: 얼룩·자갈·풀포기 (디테일 텍스처, 3 m · 21 m 주기)
  vec4 d1 = detailTri(p, n, 3.1);
  vec4 d2 = detailTri(p, n, 21.0);
  float cav = mix(0.62, 1.12, smoothstep(0.15, 0.75, d1.b));
  vec4 d3 = detailTri(p, n, 140.0);
  col *= mix(1.0, cav, mix(0.6, 1.0, rockAmt)) * mix(0.74, 1.18, d2.a) * mix(0.72, 1.15, d3.b) * mix(0.85, 1.1, detailTri(p, n, 520.0).a);
  // 너덜: 큰 돌 사이 그늘 (밝은 석회암 자갈밭이 눈처럼 하얗게 뜨지 않게)
  col *= mix(1.0, mix(0.6, 1.05, smoothstep(0.2, 0.7, d1.b) * smoothstep(0.1, 0.6, d2.b)), screeAmt * (1.0 - rockAmt));
  // 초지: 풀포기 사이 흙·마른 풀
  float grassy = (1.0 - rockAmt) * (1.0 - screeAmt) * smoothstep(0.03, 0.08, col.g - col.b);
  col = mix(col, col * vec3(1.18, 1.05, 0.7), grassy * smoothstep(0.55, 0.8, d1.a) * 0.6);
#endif
#ifdef TERRAIN_TRAILS
  // 등산로: 흙길 색. 멀리서는 밉맵으로 자연스럽게 옅어짐
  vec2 tuv = (p.xz - uTrailRect.xy) / uTrailRect.zw;
  if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
    vec4 trs = texture2D(uTrail, tuv);
  #ifndef CORRIDOR_MESH
    // 코스 정밀 지면 구역: 거친(10 m) 지형은 그리지 않고 정밀 메시가 채운다
    if (trs.b > 0.5) discard;
  #endif
    float tr = trs.r;
    float path = smoothstep(0.2, 0.55, tr);
#ifdef REALISTIC
    // 다져진 흙·자갈길 (밝은 석회암 자갈 섞임)
    vec4 gd = detailTri(p, n, 0.7);
    float gmix = gd.b * 0.5 + detailTri(p.zyx * 1.37 + 3.1, n.zyx, 2.3).b * 0.5;
    vec3 dirt = mix(srgb(0.36, 0.32, 0.26), srgb(0.5, 0.47, 0.41), smoothstep(0.3, 0.75, gmix)) * mix(0.8, 1.08, d2.a);
#else
    vec3 dirt = mix(srgb(0.70, 0.62, 0.50), srgb(0.80, 0.74, 0.63), n3);
#endif
    col = mix(col, dirt, path * (1.0 - rockAmt * 0.6));
  }
#endif
  return col;
}
`;

/** 아무 Mesh*Material 에 커스텀 대기 안개를 주입 */
function injectAtmosphere(
  shader: THREE.WebGLProgramParametersWithUniforms,
  opts: {
    terrain?: boolean;
    far?: boolean;
    nearRect?: THREE.Vector4;
    albedo?: string;
    /** albedo 앞에 넣을 GLSL 문장 (discard 등) */
    albedoPre?: string;
    /** 정점 색을 albedo 계산에만 쓰고 곱하지 않음 */
    noColorMul?: boolean;
    /** 시야 가림 투명 처리를 하지 않음 (캐릭터) */
    noSeeThrough?: boolean;
    /** 사실적 화질: 디테일 법선 세기·주기(m) */
    bump?: number;
    bumpScale?: number;
    /** 사실적 화질: 물 (하늘 반사·프레넬) */
    water?: boolean;
  }
) {
  Object.assign(shader.uniforms, atmo, seeThrough);
  if (REALISTIC) Object.assign(shader.uniforms, real);
  if (opts.nearRect) shader.uniforms.uNearRect = { value: opts.nearRect };
  const caves = opts.terrain && !opts.far;
  if (caves) Object.assign(shader.uniforms, caveCut);

  shader.vertexShader =
    "varying vec3 vWPos;\nvarying vec3 vWNor;\n" +
    shader.vertexShader.replace(
      "#include <fog_vertex>",
      `#include <fog_vertex>
      #ifdef USE_INSTANCING
        vec4 wp4 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vWNor = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
      #else
        vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
        vWNor = normalize(mat3(modelMatrix) * objectNormal);
      #endif
      vWPos = wp4.xyz;`
    );

  let frag =
    octDefine() +
    "varying vec3 vWPos;\nvarying vec3 vWNor;\nuniform vec4 uNearRect;\n" +
    NOISE +
    ATMO +
    (REALISTIC ? "uniform float uTime;\n" + DETAIL_GLSL + CLOUD_GLSL : "") +
    TERRAIN_ALBEDO +
    shader.fragmentShader;
  if (REALISTIC) {
    // 구름 그림자: 해(첫 방향광)의 빛에만 곱함
    frag = frag.replace(
      "#include <lights_fragment_begin>",
      THREE.ShaderChunk.lights_fragment_begin.replace(
        "getDirectionalLightInfo( directionalLight, directLight );",
        "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= cloudSh;"
      )
    );
    frag = frag.replace("#include <lights_fragment_begin>", "");
    frag = frag.replace("void main() {", "void main() {\n  float cloudSh = cloudShadow(vWPos);");
  }

  if (opts.terrain && REALISTIC) {
    frag = frag.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      {
        // 표면 요철: 1.6 m · 9 m 주기 디테일 법선. 바위일수록 강하게, 멀어지면 약하게(반짝임 방지)
        vec3 wn = normalize(vWNor);
        float rk = smoothstep(0.38, 0.55, 1.0 - wn.y);
        float dist = length(vWPos - cameraPosition);
        float near = 1.0 - smoothstep(150.0, 900.0, dist);
        wn = detailNormal(vWPos, wn, 9.0, mix(0.35, 0.9, rk) * (0.4 + 0.6 * near));
        wn = detailNormal(vWPos, wn, 1.6, mix(0.25, 0.7, rk) * near);
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      }`
    );
  }
  if (opts.bump && REALISTIC) {
    frag = frag.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      {
        vec3 wn = normalize(vWNor);
        wn = detailNormal(vWPos, wn, ${(opts.bumpScale ?? 2.0).toFixed(2)}, ${opts.bump.toFixed(2)});
        wn = detailNormal(vWPos, wn, ${((opts.bumpScale ?? 2.0) * 0.27).toFixed(2)}, ${(opts.bump * 0.6).toFixed(2)});
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      }`
    );
  }
  if (opts.terrain) {
    frag = frag.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      {
        vec3 wn = normalize(vWNor);
        float st = smoothstep(0.45, 0.7, 1.0 - wn.y);
        if (st > 0.0) {
          vec3 tg = normalize(cross(vec3(0.0, 1.0, 0.0), wn) + 1e-5);
          float fl = vnoise(vec3(vWPos.x * 0.06, vWPos.y * 0.008, vWPos.z * 0.06)) * 2.0 - 1.0;
          fl += 0.35 * (vnoise(vec3(vWPos.x * 0.13, vWPos.y * 0.03, vWPos.z * 0.13)) * 2.0 - 1.0);
          float ledge = smoothstep(0.8, 0.95, vnoise(vec3(vWPos.x * 0.004, vWPos.y * 0.05, vWPos.z * 0.004)));
          wn = normalize(wn + tg * fl * 0.6 * st + vec3(0.0, 1.0, 0.0) * ledge * 0.6 * st);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }
      }`
    );
    frag = frag.replace(
      "vec4 diffuseColor = vec4( diffuse, opacity );",
      `${opts.far ? "if (vWPos.x > uNearRect.x && vWPos.x < uNearRect.z && vWPos.z > uNearRect.y && vWPos.z < uNearRect.w) discard;" : ""}
       vec4 diffuseColor = vec4( terrainAlbedo(vWPos, normalize(vWNor)), opacity );`
    );
  } else if (opts.albedo) {
    frag = frag.replace(
      "vec4 diffuseColor = vec4( diffuse, opacity );",
      `${opts.albedoPre ?? ""}
       vec4 diffuseColor = vec4( ${opts.albedo}, opacity );`
    );
    if (opts.noColorMul) frag = frag.replace("#include <color_fragment>", "");
  }

  if (opts.water && REALISTIC) {
    frag = "uniform vec3 uZenith;\n" + frag;
    frag = frag.replace(
      "#include <fog_fragment>",
      `{
        // 수면: 잔물결 법선으로 하늘을 비추는 프레넬 반사 (산 그림자는 반영 안 함)
        vec3 V0 = normalize(vWPos - cameraPosition);
        vec3 wn = vec3(0.0, 1.0, 0.0);
        vec2 r1 = texture2D(uDetail, vWPos.xz / 7.0 + vec2(uTime * 0.013, uTime * 0.007)).rg * 2.0 - 1.0;
        vec2 r2 = texture2D(uDetail, vWPos.xz / 2.3 - vec2(uTime * 0.02, -uTime * 0.011)).rg * 2.0 - 1.0;
        wn = normalize(wn + vec3(r1.x + r2.x * 0.5, 0.0, r1.y + r2.y * 0.5) * 0.12);
        vec3 R = reflect(V0, wn);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(-V0, wn), 0.0), 5.0);
        vec3 skyC = mix(uHorizon, uZenith, pow(clamp(R.y, 0.0, 1.0), 0.5));
        float spec = pow(max(dot(R, uSunDir), 0.0), 600.0) * 6.0 * cloudSh;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, skyC, fr) + uGlow * spec;
      }
      #include <fog_fragment>`
    );
  }
  frag = frag.replace(
    "#include <fog_fragment>",
    `{
      vec3 V = vWPos - cameraPosition;
      float dist = length(V);
      vec3 rd = V / dist;
      float f = heightFog(dist, cameraPosition.y, rd);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, skyHaze(rd), f);
    }`
  );
  // 시야 가림 디더링: 시선(카메라→캐릭터) 둘레 원뿔 안의 조각을 점무늬로 버림 (그림자 계산에는 영향 없음)
  if (!opts.noSeeThrough) frag = frag.replace(
    "void main() {",
    `uniform vec3 uSeeA; uniform vec3 uSeeB; uniform float uSeeOn;
    void main() {
      if (uSeeOn > 0.5) {
        vec3 ab = uSeeB - uSeeA;
        float L2 = max(dot(ab, ab), 1e-4);
        float t = clamp(dot(vWPos - uSeeA, ab) / L2, 0.0, 1.0);
        float d = length(vWPos - (uSeeA + ab * t));
        float rad = mix(0.4, 1.3, t);
        // 카메라 바로 앞과 캐릭터 발밑 근처는 남김
        float fade = (1.0 - smoothstep(rad * 0.55, rad, d)) * smoothstep(0.02, 0.1, t) * (1.0 - smoothstep(0.82, 0.92, t));
        // 시선보다 아래에 있는 땅(캐릭터 앞 바닥)은 시야를 가리지 않으니 남기고, 시선 높이로 솟은 것만 비움
        float above = vWPos.y - (uSeeA.y + ab.y * t);
        fade *= smoothstep(-0.7, -0.1, above);
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (fade * 0.85 > ign) discard;
      }`
  );
  if (caves)
    frag = frag.replace(
      "void main() {",
      `uniform vec4 uCave[4]; uniform float uCaveN; uniform vec4 uCaveDim;
      void main() {
        for (int i = 0; i < 4; i++) {
          if (float(i) >= uCaveN) break;
          vec3 cd = vWPos - uCave[i].xyz;
          float cs = sin(uCave[i].w), cc = cos(uCave[i].w);
          float inward = -(cd.x * cs + cd.z * cc);
          float lat = cd.x * cc - cd.z * cs;
          if (inward > -0.6 && inward < uCaveDim.x + 0.4 && abs(lat) < uCaveDim.y * 1.25 + 0.2 && cd.y > -0.25 && cd.y < uCaveDim.z + 0.25) discard;
        }`
    );
  shader.fragmentShader = frag;
}

/** 셀 셰이딩 계단: 부드러운 경계의 3단 명암 */
export function makeGradientMap(): THREE.DataTexture {
  const n = 256;
  const data = new Uint8Array(n * 4);
  // x = dot(N,L)*0.5+0.5 -> 그림자 / 중간 / 밝음 / 하이라이트
  const levels: [number, number][] = [
    [0.49, 0.5], // 본그림자 경계 (dot ≈ -0.02)
    [0.62, 0.82],
    [0.83, 1.0],
  ];
  const soft = 0.012;
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    let v = 0;
    for (const [at, val] of levels) v += (val - v) * THREE.MathUtils.smoothstep(x, at - soft, at + soft);
    const b = Math.round(v * 255);
    data.set([b, b, b, 255], i * 4);
  }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

let gradient: THREE.DataTexture | null = null;
const gradientMap = () => (gradient ??= makeGradientMap());

/** 식생 래스터 (10 m/px). rect: xy = 원점(m), zw = 텍스처 크기(px) */
export interface VegTex {
  tex: THREE.Texture;
  rect: THREE.Vector4;
  /** 눈·빙하 (식생과 같은 격자). 없는 지역은 undefined */
  ice?: THREE.Texture;
}

export function makeTerrainMaterial(
  far: boolean,
  nearRect: THREE.Vector4,
  trails?: { tex: THREE.Texture; rect: THREE.Vector4; veg?: VegTex },
  corridor = false
) {
  const m = baseMaterial(0.96);
  // 혹시 카메라가 지면 아래로 가도 투명하게 뚫려 보이지 않도록 양면으로 그림 (그림자는 앞면 기준)
  if (!far) {
    m.side = THREE.DoubleSide;
    m.shadowSide = THREE.FrontSide;
  }
  if (trails) m.defines = corridor ? { TERRAIN_TRAILS: "", CORRIDOR_MESH: "" } : { TERRAIN_TRAILS: "" };
  if (trails?.veg) m.defines = { ...m.defines, TERRAIN_VEG: "" };
  if (trails?.veg?.ice) m.defines = { ...m.defines, TERRAIN_ICE: "" };
  if (corridor) {
    // 정밀 지면이 경계에서 거친 지형과 겹쳐도 앞에 보이도록
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -2;
  }
  m.onBeforeCompile = (s) => {
    if (trails) {
      s.uniforms.uTrail = { value: trails.tex };
      s.uniforms.uTrailRect = { value: trails.rect };
      if (trails.veg) {
        s.uniforms.uVeg = { value: trails.veg.tex };
        s.uniforms.uVegRect = { value: trails.veg.rect };
        if (trails.veg.ice) s.uniforms.uIce = { value: trails.veg.ice };
      }
    }
    injectAtmosphere(s, { terrain: true, far, nearRect });
  };
  m.customProgramCacheKey = () =>
    (far ? "terrain-far" : corridor ? "terrain-corridor" : "terrain-near") + (trails?.veg ? "-veg" : "") + (trails?.veg?.ice ? "-ice" : "") + FBM_OCTAVES + rkey();
  return m;
}

/** 단색 툰 재질(건물 등). color 는 sRGB 0~1 */
export function makeFlatMaterial(
  r: number,
  g: number,
  b: number,
  key: string,
  noSeeThrough = false,
  real?: { roughness?: number; bump?: number; bumpScale?: number; water?: boolean; albedo?: string }
) {
  const m = baseMaterial(real?.roughness ?? 0.9);
  const albedo = REALISTIC && real?.albedo ? real.albedo : `srgb(${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)})`;
  m.onBeforeCompile = (s) =>
    injectAtmosphere(s, { albedo, noSeeThrough, bump: real?.bump, bumpScale: real?.bumpScale, water: real?.water });
  m.customProgramCacheKey = () => "flat-" + key + (noSeeThrough ? "-ns" : "") + FBM_OCTAVES + rkey();
  return m;
}

/** 코스 흙길 리본: 정점 색 r = 가로 위치(0 가장자리 ~ 1 중앙), g = 코스 진행 거리/100 */
export function makeTrailMaterial() {
  const m = baseMaterial(0.95, { vertexColors: true });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -4;
  m.onBeforeCompile = (s) =>
    injectAtmosphere(s, {
      noColorMul: true,
      // 가장자리는 풀이 침범한 듯 들쭉날쭉하게 잘라냄
      albedoPre: `
        float across = vColor.r;
        float ragged = vnoise(vWPos * 0.9) * 0.55 + vnoise(vWPos * 3.1) * 0.25;
        if (across < ragged * 0.55) discard;`,
      // 가장자리: 밟혀 다져진 흙 → 중앙: 밝은 흙길, 군데군데 자갈
      albedo: REALISTIC
        ? `mix(srgb(0.30, 0.27, 0.21), srgb(0.48, 0.45, 0.39), smoothstep(0.15, 0.55, across))
            * mix(0.72, 1.1, smoothstep(0.2, 0.85, detailTri(vWPos, normalize(vWNor), 0.55).b * 0.5 + detailTri(vWPos.zyx * 1.37 + 3.1, normalize(vWNor).zyx, 1.9).b * 0.5))
            * mix(0.85, 1.08, detailTri(vWPos, normalize(vWNor), 6.0).a)`
        : `mix(
          mix(srgb(0.50, 0.45, 0.34), srgb(0.78, 0.70, 0.56), smoothstep(0.15, 0.55, across))
            * mix(0.88, 1.06, vnoise(vWPos * 0.6)),
          srgb(0.62, 0.60, 0.56),
          smoothstep(0.82, 0.9, hash3(floor(vWPos * 2.2))) * smoothstep(0.3, 0.6, across))`,
      bump: 0.9,
      bumpScale: 1.3,
    });
  m.customProgramCacheKey = () => "trail" + FBM_OCTAVES + rkey();
  return m;
}

export function makeRockMaterial() {
  const m = baseMaterial(0.88);
  m.onBeforeCompile = (s) =>
    injectAtmosphere(s, {
      albedo: REALISTIC
        ? // 돌로마이트 석회암: 회백색, 지의류(노랑·검정 얼룩)·이끼, 틈은 어둡게
          `srgb(0.6,0.58,0.53) * mix(vec3(1.0), vec3(0.95, 0.86, 0.55), smoothstep(0.72, 0.9, detailTri(vWPos * 1.7, normalize(vWNor), 2.0).a) * 0.6)
           * mix(1.0, 0.45, smoothstep(0.78, 0.92, detailTri(vWPos * 2.3 + 7.0, normalize(vWNor), 1.5).a)) * mix(0.75, 1.08, hash3(floor(vWPos * 0.3))) * mix(0.6, 1.1, detailTri(vWPos, normalize(vWNor), 1.3).b)
           * mix(vec3(1.0), vec3(0.78, 0.86, 0.66), smoothstep(0.6, 0.85, detailTri(vWPos, normalize(vWNor), 4.0).a) * smoothstep(0.3, 0.8, normalize(vWNor).y))`
        : "srgb(0.78,0.75,0.68) * mix(0.8, 1.05, hash3(floor(vWPos * 0.3)))",
      bump: 1.1,
      bumpScale: 1.6,
    });
  m.customProgramCacheKey = () => "rock" + FBM_OCTAVES + rkey();
  return m;
}

export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // 항상 가장 먼 깊이
}`;

export const skyFragment = /* glsl */ `
varying vec3 vDir;
uniform vec3 uZenith; uniform vec3 uSunDisk; uniform vec3 uCloudLit; uniform vec3 uCloudShade;
uniform float uCloudCover; uniform float uTime; uniform float uNight;
${NOISE}
${ATMO}
float fbm2(vec2 p){ return fbm(vec3(p, 0.0)); }
void main(){
  vec3 rd = normalize(vDir);
  float y = rd.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.5));
  float s = max(dot(rd, uSunDir), 0.0);
  col += uGlow * pow(s, 48.0) * 0.5;
  // 지평선은 지형 안개색과 같게
  col = mix(skyHaze(rd), col, smoothstep(0.0, 0.22, y));

  // 셀 셰이딩 구름
  float cov_out = 0.0;
  if (y > 0.0) {
    vec2 uv = rd.xz / (y + 0.15) * 1.3 + vec2(uTime * 0.006, uTime * 0.002);
    float c = fbm2(uv * 1.6);
    float cov = smoothstep(uCloudCover, uCloudCover + 0.03, c);
    float c2 = fbm2(uv * 1.6 + normalize(uSunDir.xz + 1e-4) * 0.09);
    float lit = smoothstep(-0.015, 0.015, c - c2 + 0.01);
    vec3 cc = mix(uCloudShade, uCloudLit, lit);
    cc = mix(cc, uCloudLit * 1.08, pow(s, 6.0) * 0.6);
    cov *= smoothstep(0.02, 0.18, y);
    cc = mix(cc, skyHaze(rd), (1.0 - smoothstep(0.02, 0.35, y)) * 0.6);
    col = mix(col, cc, cov);
    cov_out = cov;
  }
  // 별 (밤)
  if (uNight > 0.01 && y > 0.0) {
    vec3 cell = floor(rd * 320.0);
    float hs = hash3(cell);
    float star = step(0.9972, hs) * smoothstep(0.02, 0.2, y) * (1.0 - smoothstep(0.55, 0.62, cov_out));
    col += vec3(0.85, 0.9, 1.0) * star * uNight * (0.65 + 0.35 * sin(uTime * 2.0 + hs * 60.0));
  }
  // 해 또는 달 원반 (밤에는 uSunDir 이 달 방향)
  col = mix(col, uSunDisk * mix(1.6, 1.1, uNight), smoothstep(mix(0.99955, 0.99965, uNight), mix(0.99975, 0.99985, uNight), s));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * 사실적 하늘 (최상급): 레일리풍 하늘 그라데이션 + 미 산란 해무리 + 볼류메트릭 뭉게구름(광선 진행).
 * 구름: 3,600~6,000 m 층, 32 걸음 + 해 쪽 5 걸음 그림자, 이중 헤니-그린스타인 위상(은빛 가장자리), 파우더 효과.
 * 색은 시간대 팔레트(uCloudLit = 햇빛 받은 구름, uCloudShade = 그늘)를 따름.
 */
export const skyFragmentReal = /* glsl */ `
varying vec3 vDir;
uniform vec3 uZenith; uniform vec3 uSunDisk; uniform vec3 uCloudLit; uniform vec3 uCloudShade;
uniform float uCloudCover; uniform float uTime; uniform float uNight;
${NOISE}
${ATMO}
${CLOUD_GLSL}
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (4.0 * 3.14159 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main(){
  vec3 rd = normalize(vDir);
  float y = rd.y;
  float s = max(dot(rd, uSunDir), 0.0);
  // 하늘: 천정은 짙고 지평선은 희뿌옇게 (공기층이 두꺼울수록 밝고 흰빛)
  vec3 col = mix(uHorizon * 1.05, uZenith * 0.92, pow(clamp(y, 0.0, 1.0), 0.42));
  col += uGlow * (pow(s, 8.0) * 0.22 + pow(s, 90.0) * 0.9);
  col = mix(skyHaze(rd), col, smoothstep(-0.02, 0.18, y));

  // 볼류메트릭 구름
  vec3 ro = cameraPosition;
  float T = 1.0;
  vec3 cl = vec3(0.0);
  if (y > 0.005 || ro.y > CLOUD_B) {
    float ta = (CLOUD_B - ro.y) / y;
    float tb = (CLOUD_T - ro.y) / y;
    float t0 = max(min(ta, tb), 0.0);
    float t1 = max(ta, tb);
    if (ro.y > CLOUD_B && ro.y < CLOUD_T) { t0 = 0.0; t1 = y > 0.0 ? tb : ta; }
    t1 = min(t1, 80000.0);
    if (t1 > t0) {
      const int N = 32;
      float dt = (t1 - t0) / float(N);
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uTime * 0.618);
      float ph = mix(hg(dot(rd, uSunDir), 0.6), hg(dot(rd, uSunDir), -0.25), 0.35);
      for (int i = 0; i < N; i++) {
        vec3 p = ro + rd * (t0 + (float(i) + jit) * dt);
        float d = cloudDensity(p);
        if (d > 0.002) {
          // 해 쪽으로 빛이 얼마나 가려지는지
          float od = 0.0;
          float ls = 140.0;
          vec3 q = p;
          for (int j = 0; j < 5; j++) {
            q += uSunDir * ls;
            od += cloudBase(q) * ls;
            ls *= 1.7;
          }
          float sigma = 0.045;
          float Ls = exp(-od * sigma * 0.5);
          float powder = 1.0 - exp(-d * dt * sigma * 2.0);
          float hf = clamp((p.y - CLOUD_B) / (CLOUD_T - CLOUD_B), 0.0, 1.0);
          vec3 amb = mix(uCloudShade * 0.7, uCloudLit * 0.55, hf);
          vec3 S = uCloudLit * Ls * ph * 9.0 * mix(0.6, 1.0, powder) + amb;
          float ext = d * sigma;
          float Tr = exp(-ext * dt);
          cl += T * S * (1.0 - Tr);
          T *= Tr;
          if (T < 0.02) break;
        }
      }
      // 먼 구름은 대기 속으로 흐려짐
      float fogK = 1.0 - exp(-t0 / 45000.0);
      cl = mix(cl, skyHaze(rd) * (1.0 - T), fogK);
    }
  }
  col = col * T + cl;
  float cov_out = 1.0 - T;
  if (uNight > 0.01 && y > 0.0) {
    vec3 cell = floor(rd * 320.0);
    float hs = hash3(cell);
    float star = step(0.9972, hs) * smoothstep(0.02, 0.2, y) * (1.0 - smoothstep(0.3, 0.6, cov_out));
    col += vec3(0.85, 0.9, 1.0) * star * uNight * (0.65 + 0.35 * sin(uTime * 2.0 + hs * 60.0));
  }
  // 해 원반 (밝게 → 블룸)
  col += uSunDisk * smoothstep(mix(0.99955, 0.99965, uNight), mix(0.99975, 0.99985, uNight), s) * mix(8.0, 1.2, uNight) * T;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * 거친 지형의 그림자용 깊이 재질: 코스 정밀 지면 구역(trails B 채널)은 그림자도 만들지 않음.
 * (화면에서 지운 지형이 그림자만 남겨 흙길 위에 검은 띠를 만들던 문제 방지)
 */
export function makeTerrainDepthMaterial(trails: { tex: THREE.Texture; rect: THREE.Vector4 }) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTrail = { value: trails.tex };
    s.uniforms.uTrailRect = { value: trails.rect };
    s.vertexShader =
      "varying vec3 vWPosD;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vWPosD = (modelMatrix * vec4(transformed, 1.0)).xyz;"
      );
    s.fragmentShader =
      "varying vec3 vWPosD;\nuniform sampler2D uTrail;\nuniform vec4 uTrailRect;\n" +
      s.fragmentShader.replace(
        "void main() {",
        `void main() {
          vec2 tuvD = (vWPosD.xz - uTrailRect.xy) / uTrailRect.zw;
          if (tuvD.x > 0.0 && tuvD.x < 1.0 && tuvD.y > 0.0 && tuvD.y < 1.0 && texture2D(uTrail, tuvD).b > 0.5) discard;`
      );
  };
  m.customProgramCacheKey = () => "terrain-depth";
  return m;
}
