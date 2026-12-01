import * as THREE from "three";
import { getRegion } from "./region";
import {
  SABLE_ATMO,
  SABLE_INK,
  SABLE_NOISE,
  SABLE_TERRAIN_ALBEDO,
  patchToonFragment,
  sable,
  setSableStyle,
  sablePalette,
} from "../shaders/sableTerrain";

/**
 * 재질 공장. 모든 화질이 같은 Sable / Ligne claire 스타일(2단 셀 셰이딩 + 잉크 + 높이 안개)을 쓴다.
 * 지형 색·조명·잉크·안개 GLSL 은 src/shaders/sableTerrain.ts, 여기서는 three 재질에 끼워 넣기만 한다.
 * (v1.3~v1.7 의 최상급 '사실적' PBR 경로(realism.ts)는 v2.0 에서 지움 — CLAUDE.md 1번: PBR·법선맵 금지. 깃 기록에 남아 있음)
 */
/** 셰이더 노이즈 겹 수 (화질별). 재질을 만들기 전에 정한다 */
let FBM_OCTAVES = 4;
export function setShaderOctaves(n: number) {
  FBM_OCTAVES = n;
}
/** 지역별 지형 고도대·암석 (region.ts) */
const regionDefine = () => {
  const r = getRegion().shader;
  return `#define TREE_LINE ${r.treeLine.toFixed(1)}\n#define SCRUB_LINE ${r.scrubLine.toFixed(1)}\n#define SCREE_H ${r.screeH.toFixed(1)}\n` + (r.granite ? "#define GRANITE\n" : "");
};
/** 렌더링 스타일 (style.ts): Sable 애니 = 해칭·일러스트 하늘. 재질을 만들기 전에 정한다 */
let ANIME = false;
export function setAnimeStyle(on: boolean) {
  ANIME = on;
  setSableStyle(on);
}
export const isAnimeStyle = () => ANIME;
const octDefine = () => `#define FBM_OCT ${FBM_OCTAVES}\n` + (ANIME ? "#define SABLE_ANIME\n" : "") + regionDefine();
const rkey = () => "-" + getRegion().id + (ANIME ? "-anime" : "");

/** 기본 재질: 2단 툰 (조명 함수는 injectAtmosphere 가 바꿈) */
function baseMaterial(extra: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial(extra);
}

/** 시야 가림 투명 처리(디더링): 카메라 → 캐릭터 시선 위의 물체를 점무늬로 비운다 */
export const seeThrough = {
  uSeeA: { value: new THREE.Vector3() }, // 카메라
  uSeeB: { value: new THREE.Vector3() }, // 캐릭터 (가슴 높이)
  uSeeOn: { value: 0 },
  /** 비우는 원뿔 반경 배율 (클라이밍 때 크게: 바위 틈의 캐릭터가 보이게) */
  uSeeR: { value: 1 },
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

/** 아무 MeshToonMaterial 에 2단 조명 + 높이 안개 (+ 지형 색·잉크·동굴·시야 가림) 을 주입 */
export function injectAtmosphere(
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
  }
) {
  Object.assign(shader.uniforms, atmo, seeThrough, sable);
  if (opts.terrain) Object.assign(shader.uniforms, sablePalette);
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
    SABLE_NOISE +
    SABLE_ATMO +
    (opts.terrain ? SABLE_TERRAIN_ALBEDO + SABLE_INK : "uniform vec3 uInkColor;\n") +
    "#ifdef SABLE_ANIME\nuniform vec3 uAnimeLit; uniform vec3 uAnimeShadow; uniform float uAnimeSat; uniform float uNight;\n#define uNightA uNight\n#endif\n" +
    "vec3 srgb(float r, float g, float b){ return pow(vec3(r,g,b), vec3(2.2)); }\n" +
    patchToonFragment(shader.fragmentShader);

  if (opts.terrain) {
    frag = frag.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      #ifndef SABLE_ANIME
      {
        // 절벽 결: 세로 홈·턱으로 빛 경계가 붓질처럼 끊기게 (2단 셰이딩이라 법선을 살짝만 흔듦)
        // (Sable 애니는 끔: 빛·그림자를 큰 면으로만 나누고 결은 잉크 붓선으로)
        vec3 wn = normalize(vWNor);
        float st = smoothstep(0.45, 0.7, 1.0 - wn.y);
        if (st > 0.0) {
          vec3 tg = normalize(cross(vec3(0.0, 1.0, 0.0), wn) + 1e-5);
          float fl = vnoise(vec3(vWPos.x * 0.06, vWPos.y * 0.008, vWPos.z * 0.06)) * 2.0 - 1.0;
          float ledge = smoothstep(0.8, 0.95, vnoise(vec3(vWPos.x * 0.004, vWPos.y * 0.05, vWPos.z * 0.004)));
          wn = normalize(wn + tg * fl * 0.35 * st + vec3(0.0, 1.0, 0.0) * ledge * 0.5 * st);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }
      }
      #endif`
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

  frag = frag.replace(
    "#include <fog_fragment>",
    `{
      #ifdef SABLE_ANIME
      {
        // Sable 식 평면 조명: 알베도 × (해를 받은 면 색 | 차가운 그림자 색면). 하늘빛 그라데이션·잔명암 없이 두 색만.
        // 밤에는 헤드랜턴 빛이 보이도록 원래 조명을 조금 더 남김
        vec3 flatC = diffuseColor.rgb * mix(uAnimeShadow, uAnimeLit, sableLit);
        gl_FragColor.rgb = mix(flatC, gl_FragColor.rgb, 0.1 + 0.4 * uNightA);
        float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        gl_FragColor.rgb = max(mix(vec3(lum), gl_FragColor.rgb, uAnimeSat), 0.0);
      }
      #endif
      ${opts.terrain ? "gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor, sableInk(vWPos, normalize(vWNor), terrainSlopeDeg));" : ""}
      vec3 V = vWPos - cameraPosition;
      float dist = length(V);
      vec3 rd = V / dist;
      float f = heightFog(dist, cameraPosition.y, rd);
      // 안개 속에서는 그림자 띠도 흐려져 산줄기가 평평한 실루엣 층으로
      gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(gl_FragColor.rgb, diffuseColor.rgb * 0.9, 0.35), f * uFogFlatten);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor(rd), f);
    }`
  );
  // 시야 가림 디더링: 시선(카메라→캐릭터) 둘레 원뿔 안의 조각을 점무늬로 버림 (그림자 계산에는 영향 없음)
  if (!opts.noSeeThrough) frag = frag.replace(
    "void main() {",
    `uniform vec3 uSeeA; uniform vec3 uSeeB; uniform float uSeeOn; uniform float uSeeR;
    void main() {
      if (uSeeOn > 0.5) {
        vec3 ab = uSeeB - uSeeA;
        float L2 = max(dot(ab, ab), 1e-4);
        float t = clamp(dot(vWPos - uSeeA, ab) / L2, 0.0, 1.0);
        float d = length(vWPos - (uSeeA + ab * t));
        float rad = mix(0.4, 1.3, t) * uSeeR;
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
  corridor = false,
  /** 이 사각형(x0, z0, x1, z1) 안은 그리지 않음 (정밀 지형이 덮는 곳) */
  hole?: THREE.Vector4
) {
  const m = baseMaterial();
  // 혹시 카메라가 지면 아래로 가도 투명하게 뚫려 보이지 않도록 양면으로 그림 (그림자는 앞면 기준)
  if (!far) {
    m.side = THREE.DoubleSide;
    m.shadowSide = THREE.FrontSide;
  }
  if (trails) m.defines = corridor ? { TERRAIN_TRAILS: "", CORRIDOR_MESH: "" } : { TERRAIN_TRAILS: "" };
  if (trails?.veg) m.defines = { ...m.defines, TERRAIN_VEG: "" };
  if (trails?.veg?.ice) m.defines = { ...m.defines, TERRAIN_ICE: "" };
  if (hole) m.defines = { ...m.defines, TERRAIN_HOLE: "" };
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
    if (hole) s.uniforms.uHoleRect = { value: hole };
    injectAtmosphere(s, { terrain: true, far, nearRect });
    if (hole)
      s.fragmentShader = s.fragmentShader.replace(
        "void main() {",
        "uniform vec4 uHoleRect;\nvoid main() {\n  if (vWPos.x > uHoleRect.x && vWPos.x < uHoleRect.z && vWPos.z > uHoleRect.y && vWPos.z < uHoleRect.w) discard;"
      );
  };
  m.customProgramCacheKey = () =>
    (far ? "terrain-far" : corridor ? "terrain-corridor" : hole ? "terrain-near-hole" : "terrain-near") + (trails?.veg ? "-veg" : "") + (trails?.veg?.ice ? "-ice" : "") + FBM_OCTAVES + rkey();
  return m;
}

/** 단색 툰 재질(건물·소품 등). color 는 sRGB 0~1. albedo 를 주면 그 GLSL 식을 색으로 */
export function makeFlatMaterial(r: number, g: number, b: number, key: string, noSeeThrough = false, opt?: { albedo?: string }) {
  const m = baseMaterial();
  const albedo = opt?.albedo ?? `srgb(${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)})`;
  m.onBeforeCompile = (s) => injectAtmosphere(s, { albedo, noSeeThrough });
  m.customProgramCacheKey = () => "flat-" + key + (noSeeThrough ? "-ns" : "") + FBM_OCTAVES + rkey();
  return m;
}

/** 코스 흙길 리본: 정점 색 r = 가로 위치(0 가장자리 ~ 1 중앙), g = 코스 진행 거리/100 */
export function makeTrailMaterial() {
  const m = baseMaterial({ vertexColors: true });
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
      // 가장자리: 밟혀 다져진 흙 → 중앙: 밝은 흙길, 군데군데 자갈 (평평한 두 톤)
      // Sable 애니: 자갈 네모·얼룩 없이 깨끗한 두 톤 흙길
      albedo: isAnimeStyle()
        ? `mix(srgb(0.58, 0.49, 0.35), srgb(0.84, 0.73, 0.55), aastep(0.4, across))`
        : `mix(
          mix(srgb(0.55, 0.47, 0.34), srgb(0.80, 0.70, 0.53), aastep(0.4, across))
            * mix(0.92, 1.0, aastep(0.5, vnoise(vWPos * 0.6))),
          srgb(0.66, 0.62, 0.56),
          aastep(0.86, hash3(floor(vWPos * 2.2))) * aastep(0.45, across))`,
    });
  m.customProgramCacheKey = () => "trail" + FBM_OCTAVES + rkey();
  return m;
}

/** 지역 팔레트 hex → GLSL 선형 색 */
export const glslColor = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;
};

/** 너덜 바위: 지역 바위색 두 톤 (바위마다 밝기 한 단계) */
export function makeRockMaterial() {
  const m = baseMaterial();
  const pal = getRegion().shader.palette;
  m.onBeforeCompile = (s) =>
    injectAtmosphere(s, {
      albedo: `mix(${glslColor(pal.rockA)}, ${glslColor(pal.rockB)}, aastep(0.6, hash3(floor(vWPos * 0.3))))`,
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
uniform float uCloudCover; uniform float uTime; uniform float uNight; uniform vec3 uInkColor;
${SABLE_NOISE}
${SABLE_ATMO}
float fbm2(vec2 p){ return fbm(vec3(p, 0.0)); }
#ifdef SABLE_ANIME
// Sable 구름: 겹을 3개까지만 (가장자리에 부스러기 섬 없이 큰 덩어리). 진폭은 원래 겹 수와 같게 맞춤
float fbmCloud(vec2 p){
  vec3 q = vec3(p, 0.0); float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { if (i >= FBM_OCT) break; s += a * vnoise(q); q = q * 2.03 + 17.1; a *= 0.5; }
  float n = float(FBM_OCT < 3 ? FBM_OCT : 3);
  return s * (1.0 - pow(0.5, float(FBM_OCT))) / (1.0 - pow(0.5, n));
}
#endif
void main(){
  vec3 rd = normalize(vDir);
  float y = rd.y;
  float gy = pow(clamp(y, 0.0, 1.0), 0.5);
  vec3 col = mix(uHorizon, uZenith, gy);
  float s = max(dot(rd, uSunDir), 0.0);
  col += uGlow * pow(s, 48.0) * 0.5;
  // 지평선은 지형 안개색과 같게
  col = mix(fogColor(rd), col, smoothstep(0.0, 0.22, y));

  // 셀 셰이딩 구름
  float cov_out = 0.0;
  float cloudInk = 0.0;
  if (y > 0.0) {
    vec2 uv = rd.xz / (y + 0.15) * 1.3 + vec2(uTime * 0.006, uTime * 0.002);
#ifdef SABLE_ANIME
    float c = fbmCloud(uv * 1.6);
#else
    float c = fbm2(uv * 1.6);
#endif
#ifdef SABLE_ANIME
    float cov = aastep(uCloudCover + 0.01, c); // 칼같은 구름 경계
#else
    float cov = smoothstep(uCloudCover, uCloudCover + 0.03, c);
#endif
    float c2 = fbm2(uv * 1.6 + normalize(uSunDir.xz + 1e-4) * 0.09);
    float lit = smoothstep(-0.015, 0.015, c - c2 + 0.01);
    vec3 cc = mix(uCloudShade, uCloudLit, lit);
    cc = mix(cc, uCloudLit * 1.08, pow(s, 6.0) * 0.6);
    cov *= smoothstep(0.02, 0.18, y);
    cc = mix(cc, skyHaze(rd), (1.0 - smoothstep(0.02, 0.35, y)) * 0.6);
#ifdef SABLE_ANIME
    // Sable 식 구름: 음영 없는 평면 색 + 가장자리 잉크 테 (멀리 지평선 쪽은 옅게)
    cc = mix(uCloudLit, skyHaze(rd), (1.0 - smoothstep(0.02, 0.35, y)) * 0.5);
    // 가장자리 잉크: 화면 약 1.5 px 굵기 (지평선 쪽은 옅게)
    float cedge = 1.0 - smoothstep(0.7, 1.6, abs(c - uCloudCover - 0.01) / max(fwidth(c), 1e-5));
    cloudInk = cedge * 0.75 * smoothstep(0.05, 0.3, y);
#endif
    col = mix(col, cc, cov);
    col = mix(col, uInkColor, cloudInk);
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
/**
 * 거친 지형의 그림자용 깊이 재질: 코스 정밀 지면 구역(trails B 채널)은 그림자도 만들지 않음.
 * (화면에서 지운 지형이 그림자만 남겨 흙길 위에 검은 띠를 만들던 문제 방지)
 */
export function makeTerrainDepthMaterial(trails: { tex: THREE.Texture; rect: THREE.Vector4 }, hole?: THREE.Vector4) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTrail = { value: trails.tex };
    s.uniforms.uTrailRect = { value: trails.rect };
    s.uniforms.uHoleRect = { value: hole ?? new THREE.Vector4(1, 1, -1, -1) };
    s.vertexShader =
      "varying vec3 vWPosD;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vWPosD = (modelMatrix * vec4(transformed, 1.0)).xyz;"
      );
    s.fragmentShader =
      "varying vec3 vWPosD;\nuniform sampler2D uTrail;\nuniform vec4 uTrailRect;\nuniform vec4 uHoleRect;\n" +
      s.fragmentShader.replace(
        "void main() {",
        `void main() {
          if (vWPosD.x > uHoleRect.x && vWPosD.x < uHoleRect.z && vWPosD.z > uHoleRect.y && vWPosD.z < uHoleRect.w) discard;
          vec2 tuvD = (vWPosD.xz - uTrailRect.xy) / uTrailRect.zw;
          if (tuvD.x > 0.0 && tuvD.x < 1.0 && tuvD.y > 0.0 && tuvD.y < 1.0 && texture2D(uTrail, tuvD).b > 0.5) discard;`
      );
  };
  m.customProgramCacheKey = () => "terrain-depth" + (hole ? "-hole" : "");
  return m;
}
