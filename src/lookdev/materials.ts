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
import { CLOUD_GLSL, DETAIL_GLSL, real } from "./realism";
import { STYLE_SPEC, type RenderStyle } from "./style";

/**
 * 재질 공장. 모든 화질이 같은 Sable / Ligne claire 스타일(2단 셀 셰이딩 + 잉크 + 높이 안개)을 쓴다.
 * 지형 색·조명·잉크·안개 GLSL 은 src/shaders/sableTerrain.ts, 여기서는 three 재질에 끼워 넣기만 한다.
 * 렌더링 스타일(style.ts) 7가지는 GLSL #define 으로 갈린다 (SABLE_ANIME · STYLE_REAL · STYLE_SOFT · STYLE_WATERCOLOR · STYLE_SUMUK · STYLE_MINHWA · STYLE_SKETCH).
 * 실사(STYLE_REAL)만 위성 색·디테일 법선·램버트 조명을 쓴다 (CLAUDE.md: Sable 규칙의 예외, 풍경 감상용).
 */
/** 셰이더 노이즈 겹 수 (화질별). 재질을 만들기 전에 정한다 */
let FBM_OCTAVES = 4;
export function setShaderOctaves(n: number) {
  FBM_OCTAVES = n;
}
/** 지역별 지형 고도대·암석 (region.ts) */
const regionDefine = () => {
  const r = getRegion().shader;
  return `#define TREE_LINE ${r.treeLine.toFixed(1)}\n#define SCRUB_LINE ${r.scrubLine.toFixed(1)}\n#define SCREE_H ${r.screeH.toFixed(1)}\n` + (r.granite ? "#define GRANITE\n" : "") + (r.forestOnSteep ? `#define FOREST_STEEP\n#define FOREST_STEEP_MAX ${(r.forestSteepMax ?? 60).toFixed(1)}\n` : "");
};
/** 렌더링 스타일 (style.ts). 재질을 만들기 전에 정한다 */
let STYLE: RenderStyle = "lite";
export function setRenderStyle(s: RenderStyle) {
  STYLE = s;
  setSableStyle(s);
}
export const getRenderStyle = () => STYLE;
export const styleSpec = () => STYLE_SPEC[STYLE];
/** 평면 색 덩어리 + 평면 두 색 조명 계열 (Sable 애니 · 수묵화 · 여행 포스터) */
export const isAnimeStyle = () => STYLE_SPEC[STYLE].defines.includes("SABLE_ANIME");
export const isRealStyle = () => STYLE === "real";
/** 스타일 #define 줄 (하늘 셰이더도 씀) */
export const styleDefines = () => STYLE_SPEC[STYLE].defines.map((d) => `#define ${d}\n`).join("");
const octDefine = () => `#define FBM_OCT ${FBM_OCTAVES}\n` + styleDefines() + regionDefine();
const rkey = () => "-" + getRegion().id + "-" + STYLE;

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
  /** 지형도 비울지 (v2.29: 평소 0 — 지형 가림은 카메라를 올리거나 당겨서 해결, 터널·클라이밍 때만 1) */
  uSeeTerrain: { value: 0 },
  /** 0: 시선 둘레 가는 관만 점무늬로 비움. 1: 투시(v2.35) — 캐릭터보다 카메라 쪽에 있으며 시선 높이로 솟은 것을 모두 잘라 냄 */
  uSeeMode: { value: 0 },
  /** 나무: 0 이면 가리는 나무 페이드 끔 (1인칭), 0.5 이상이면 켬 (v2.50: 나무 통째로 흐리게 — TREE_OCC_VERTEX) */
  uSeeTree: { value: 0 },
  /** 가는 방향 앞 길 (v2.50): 카메라 → 이 점 시선을 가리는 나무도 통째로 흐리게. uSeeAhead 0 이면 끔 */
  uSeeC: { value: new THREE.Vector3() },
  uSeeAhead: { value: 0 },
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

/** 구름 그림자 (cloudSh: 해 빛에 곱함, SABLE_TOON_PARS 가 씀) */
const STYLE_CLOUD_SHADOW = /* glsl */ `
float cloudSh = 1.0;
#if defined(STYLE_REAL)
float styleCloudShadow(vec3 p){ return cloudShadow(p); }
#endif
`;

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

/**
 * 가리는 나무 통째로 흐리게 (v2.50, 진우님 '사방이 나무일 때 길을 찾기 힘듦' — 원신 등 3인칭 RPG 의 가림 물체 페이드):
 * 예전에는 시선 둘레 관(최대 3.4 m)만 점무늬로 뚫어 캐릭터 둘레만 보였음 → 나무(인스턴스)마다 정점 셰이더에서
 * '카메라 → 캐릭터 시선 원뿔(카메라 쪽 0.8 m → 캐릭터 쪽 3.5 m) + 수관 반지름' 안에 줄기 축이 들어오고, 캐릭터보다 카메라 쪽이며,
 * 그 자리 시선 높이가 나무 꼭대기보다 낮으면(= 정말 가리면) 그 나무 전체를 vOcc = 1 로 → 조각 셰이더가 95 % 비움.
 * 나무 하나 단위로 판단하므로 구멍 대신 나무 전체가 옅어지고, 그 사이 길과 주변이 이어져 보임. 그림자는 그대로.
 * 카메라 → '가는 방향 8 m 앞 길'(uSeeC) 시선을 가리는 나무도 같이 → 숲 속에서도 앞길이 보임
 */
const TREE_OCC_VERTEX = `
      #ifdef USE_INSTANCING
      {
        vec3 tb = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float sy = length(instanceMatrix[1].xyz);
        float sx = max(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
        float o = 0.0;
        for (int k = 0; k < 2; k++) {
          // 시선 두 줄: 카메라 → 캐릭터 가슴, 카메라 → 가는 방향 8 m 앞 길 (길 찾기)
          vec3 tgt = k == 0 ? uSeeB : uSeeC;
          vec3 ab = tgt - uSeeA;
          float Lh = max(length(ab.xz), 0.3);
          float tu = dot(tb.xz - uSeeA.xz, ab.xz) / (Lh * Lh);
          float t = clamp(tu, 0.0, 1.0);
          vec3 P = uSeeA + ab * t;
          float dh = length(tb.xz - P.xz);
          // 수관 반지름 + 시선 원뿔 (카메라 쪽 0.8 m → 끝 쪽 3.5 m)
          float reach = 0.42 * sx + mix(0.8, 3.5, t);
          float lat = 1.0 - smoothstep(reach, reach + 1.5, dh);
          // 시선 끝보다 카메라 쪽 (끝 뒤 0.5 m 까지), 카메라 뒤는 아님
          float front = smoothstep(-0.05, 0.02, tu) * (1.0 - smoothstep(1.0 - 0.3 / Lh, 1.0 + 0.5 / Lh, tu));
          // 그 자리 시선이 나무 꼭대기보다 낮을 때만 (위에서 내려다보면 낮은 나무는 안 가림)
          float under = 1.0 - smoothstep(tb.y + sy * 0.95, tb.y + sy * 1.1 + 0.5, P.y);
          o = max(o, lat * front * under * (k == 0 ? 1.0 : uSeeAhead));
        }
        vOcc = o * step(0.5, uSeeOn) * step(0.5, uSeeTree);
      }
      #else
        vOcc = 0.0;
      #endif`;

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
    /** 실사: 디테일 법선 세기·주기(m) */
    bump?: number;
    bumpScale?: number;
    /** 실사: 물 (하늘 반사·프레넬) */
    water?: boolean;
    /** 나무: 시선 위 수관을 넓게 비움 (uSeeTree) */
    tree?: boolean;
  }
) {
  Object.assign(shader.uniforms, atmo, seeThrough, sable);
  const isReal = STYLE === "real";
  if (isReal) Object.assign(shader.uniforms, real);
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
      vWPos = wp4.xyz;${opts.tree && !opts.noSeeThrough ? TREE_OCC_VERTEX : ""}`
    );
  if (opts.tree && !opts.noSeeThrough)
    shader.vertexShader = "uniform vec3 uSeeA; uniform vec3 uSeeB; uniform vec3 uSeeC; uniform float uSeeAhead; uniform float uSeeOn; uniform float uSeeTree;\nvarying float vOcc;\n" + shader.vertexShader;

  let frag =
    octDefine() +
    "varying vec3 vWPos;\nvarying vec3 vWNor;\nuniform vec4 uNearRect;\n" +
    "uniform float uTime; uniform float uNight;\n" +
    SABLE_NOISE +
    SABLE_ATMO +
    (isReal ? DETAIL_GLSL + CLOUD_GLSL : "") +
    STYLE_CLOUD_SHADOW +
    (opts.terrain ? SABLE_TERRAIN_ALBEDO + SABLE_INK : "uniform vec3 uInkColor;\n") +
    "#ifdef SABLE_ANIME\nuniform vec3 uAnimeLit; uniform vec3 uAnimeShadow; uniform float uAnimeSat;\n#define uNightA uNight\n#endif\n" +
    "vec3 srgb(float r, float g, float b){ return pow(vec3(r,g,b), vec3(2.2)); }\n" +
    patchToonFragment(shader.fragmentShader);

  if (opts.terrain) {
    frag = frag.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      #if defined(STYLE_REAL)
      {
        // 실사 표면 요철: 9 m · 1.6 m 주기 디테일 법선. 바위일수록 강하게, 멀어지면 약하게(반짝임 방지)
        vec3 wn = normalize(vWNor);
        float rk = smoothstep(0.38, 0.55, 1.0 - wn.y);
        float dist = length(vWPos - cameraPosition);
        float near = 1.0 - smoothstep(150.0, 900.0, dist);
        wn = detailNormal(vWPos, wn, 9.0, mix(0.35, 0.9, rk) * (0.4 + 0.6 * near));
        wn = detailNormal(vWPos, wn, 1.6, mix(0.25, 0.7, rk) * near);
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      }
      #elif !defined(SABLE_ANIME) && !defined(STYLE_WATERCOLOR)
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
  if (opts.bump && isReal)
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
  if (opts.water && isReal)
    frag = frag.replace(
      "#include <fog_fragment>",
      `{
        // 실사 수면: 잔물결 법선으로 하늘을 비추는 프레넬 반사
        vec3 V0 = normalize(vWPos - cameraPosition);
        vec2 r1 = texture2D(uDetail, vWPos.xz / 7.0 + vec2(uTime * 0.013, uTime * 0.007)).rg * 2.0 - 1.0;
        vec2 r2 = texture2D(uDetail, vWPos.xz / 2.3 - vec2(uTime * 0.02, -uTime * 0.011)).rg * 2.0 - 1.0;
        vec3 wn = normalize(vec3(0.0, 1.0, 0.0) + vec3(r1.x + r2.x * 0.5, 0.0, r1.y + r2.y * 0.5) * 0.12);
        vec3 R = reflect(V0, wn);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(-V0, wn), 0.0), 5.0);
        vec3 skyC = mix(uHorizon, uZenithW, pow(clamp(R.y, 0.0, 1.0), 0.5));
        float spec = pow(max(dot(R, uSunDir), 0.0), 600.0) * 6.0 * cloudSh;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, skyC, fr) + uGlow * spec;
      }
      #include <fog_fragment>`
    ).replace("void main() {", "uniform vec3 uZenith;\n#define uZenithW uZenith\nvoid main() {");
  // 구름 그림자 (실사: 볼류메트릭 구름 층, 지브리: 흘러가는 뭉게구름 그림자)
  frag = frag.replace("void main() {", "void main() {\n  #if defined(STYLE_REAL)\n  cloudSh = styleCloudShadow(vWPos);\n  #endif");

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
      #ifdef STYLE_WATERCOLOR
      {
        // 수채화: 옅은 물감 — 채도를 조금 빼고, 수백 m 짜리 물감 농도 얼룩(붓으로 한 번 더 칠한 곳)
        vec3 c = gl_FragColor.rgb;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, 0.82);
        float wash = vnoise(vWPos * 0.004) * 0.6 + vnoise(vWPos * 0.017) * 0.4;
        gl_FragColor.rgb = c * mix(0.86, 1.1, wash);
      }
      #endif
      ${opts.terrain ? "gl_FragColor.rgb = max(gl_FragColor.rgb, diffuseColor.rgb * vec3(0.80, 0.86, 0.97) * terrainSnow * (1.0 - 0.6 * uNight)); // 그늘진 눈도 하늘빛을 받아 밝은 푸른 흰색 (v2.24)" : ""}
      ${opts.terrain ? "gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor, sableInk(vWPos, normalize(vWNor), terrainSlopeDeg));" : ""}
      vec3 V = vWPos - cameraPosition;
      float dist = length(V);
      vec3 rd = V / dist;
      float f = heightFog(dist, cameraPosition.y, rd);
      ${opts.terrain ? "f *= 1.0 - 0.75 * terrainSnow; // 눈 덮인 봉우리는 먼 곳에서도 하얗게 (안개에 덜 묻힘)" : ""}
      ${opts.water ? "f *= mix(0.3, 1.0, smoothstep(20000.0, 55000.0, dist)); f = max(f, smoothstep(45000.0, 90000.0, dist)); // 바다·물 (v2.47): 안개에 덜 묻혀 먼 바다도 푸르게 — v2.56: 20 km 넘으면 보통 안개로, 45~90 km 에서 완전히 안개 속 (수면 끝이 네모난 판 가장자리로 보이지 않게)" : ""}
      // 안개 속에서는 그림자 띠도 흐려져 산줄기가 평평한 실루엣 층으로
      gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(gl_FragColor.rgb, diffuseColor.rgb * 0.9, 0.35), f * uFogFlatten);
      #ifdef STYLE_SUMUK
      f *= 1.0 - 0.6 * smoothstep(0.25, 0.8, -rd.y); // 수묵화: 내려다볼 때 짙은 안개가 땅을 다 지우지 않게 (v2.36)
      #endif
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor(rd), f);
      #ifdef STYLE_SUMUK
      ${opts.terrain ? `{
        // 수묵화 먹 농담(v2.25): 바위 산 덩어리는 먹, 운해 위로 솟은 윗부분일수록 짙게 (산수화의 '위는 짙고 아래는 풀어지는' 묵법).
        // 눈은 여백으로 남김
        float upper = smoothstep(uMistTop, uMistTop + 900.0, vWPos.y);
        float tone = terrainRock * (0.55 + 0.45 * upper) * (1.0 - terrainSnow);
        gl_FragColor.rgb *= mix(1.0, 0.42 + 0.25 * sableLit, tone);
        // 원근 농담(v2.32): 안개가 먼 산을 한지색으로 지워 버리지 않게, 거리 층마다 '최소 먹'을 둔다.
        // 거리 ×uSumukDepth.y 마다 한 층 — 층 안은 평평한 농도, 층 경계에서만 짧게 옅어짐 → 겹친 능선이 계단식 회색으로 구별.
        // 감마 공간 기준(후처리가 지각 밝기로 먹을 읽음), 눈은 여백 유지
        float lt = log2(max(dist, 1.0) / uSumukDepth.x) / log2(uSumukDepth.y);
        float layer = max(floor(lt) + smoothstep(0.75, 1.0, fract(lt)), 0.0);
        float minInk = uSumukDepth.z * pow(uSumukDepth.w, layer) * smoothstep(0.0, 0.6, lt) * (1.0 - 0.7 * terrainSnow);
        vec3 lw = vec3(0.299, 0.587, 0.114);
        float capL = pow(max(dot(fogColor(rd), lw), 1e-4), 1.0 / 2.2) * (1.0 - minInk);
        float curL = pow(max(dot(gl_FragColor.rgb, lw), 1e-4), 1.0 / 2.2);
        gl_FragColor.rgb *= pow(min(1.0, capL / curL), 2.2);
      }` : ""}
      {
        // 수묵화 운해(v2.25): 골짜기를 채운 구름바다 — 산은 위쪽만 짙은 먹, 아래는 여백으로 풀어짐.
        // 가까운 곳(발밑 300 m)은 그대로, 경계는 천천히 흐르는 노이즈로 뭉게뭉게
        float mistN = vnoise(vec3(vWPos.x * 0.0012 + uTime * 0.002, vWPos.y * 0.004, vWPos.z * 0.0012)) - 0.5;
        // 운해 윗면: 지역 기준(골짜기~정상 사이) 또는 카메라보다 150 m 아래 중 높은 쪽 — 높은 곳에서 보면 발아래 골짜기가 구름바다
        // v2.36: 카메라를 따라 올라가는 양은 지역 기준 +450 m 까지만 (높은 곳에서 내려다보면 땅 전체가 운해에 묻혀 하얗게 되던 문제)
        float mTop = max(uMistTop, min(cameraPosition.y - 150.0, uMistTop + 450.0));
        float mist = 1.0 - smoothstep(mTop - 260.0, mTop + 120.0, vWPos.y + mistN * 300.0);
        mist *= smoothstep(300.0, 2200.0, dist);
        // 내려다볼수록(시선이 아래로 가파를수록) 운해·안개를 걷어 발아래 산이 보이게 — 산수화의 부감(내려다본) 구도
        float down = smoothstep(0.25, 0.8, -rd.y);
        mist *= 1.0 - 0.8 * down;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor(rd), mist * 0.92);
      }
      #endif
    }`
  );
  // 시야 가림 디더링: 시선(카메라→캐릭터) 둘레 원뿔 안의 조각을 점무늬로 버림 (그림자 계산에는 영향 없음)
  if (!opts.noSeeThrough) frag = frag.replace(
    "void main() {",
    `uniform vec3 uSeeA; uniform vec3 uSeeB; uniform float uSeeOn; uniform float uSeeR; uniform float uSeeTerrain; uniform float uSeeMode; uniform float uSeeTree;
    ${opts.tree ? "varying float vOcc;" : ""}
    void main() {
      if (uSeeOn > 0.5${opts.terrain ? " && uSeeTerrain > 0.5" : ""}) {
        vec3 ab = uSeeB - uSeeA;
        float L2 = max(dot(ab, ab), 1e-4);
        float t = clamp(dot(vWPos - uSeeA, ab) / L2, 0.0, 1.0);
        float d = length(vWPos - (uSeeA + ab * t));
        // 시선 원뿔 (v2.50): 카메라 쪽 0.5 m → 캐릭터 쪽 2 m (캐릭터 몸 전체와 발밑 길이 보이게)
        float rad = mix(0.5, 2.0, t) * uSeeR;
        // 카메라 바로 앞과 캐릭터 발밑 근처는 남김
        float fade = (1.0 - smoothstep(rad * 0.55, rad, d)) * smoothstep(0.02, 0.1, t) * (1.0 - smoothstep(0.82, 0.92, t));
        // 시선보다 아래에 있는 땅(캐릭터 앞 바닥)은 시야를 가리지 않으니 남기고, 시선 높이로 솟은 것만 비움
        float above = vWPos.y - (uSeeA.y + ab.y * t);
        fade *= smoothstep(-0.7, -0.1, above);
        if (uSeeMode > 0.5) {
          // 투시(v2.35): 시선 방향으로 캐릭터보다 앞(카메라 쪽)에 있고, 그 자리의 시선 높이보다 솟은 것은 옆으로 멀어도 모두 잘라 냄
          // → 가리던 능선·나무·산장 너머의 풍경이 보임. 캐릭터 둘레(시선의 마지막 10 %)와 시선 아래 땅은 남김
          float tu = dot(vWPos - uSeeA, ab) / L2;
          float aboveU = vWPos.y - (uSeeA.y + ab.y * clamp(tu, 0.0, 1.0));
          // tu < 0 = 카메라 뒤쪽(시선 반대편)은 자르지 않음 — 1인칭처럼 카메라·캐릭터가 거의 겹치면 시선이 뒤집혀 앞산이 뚫리던 오류 (v2.38)
          fade = smoothstep(0.0, 0.03, tu) * (1.0 - smoothstep(0.84, 0.93, tu)) * smoothstep(-0.8, 0.2, aboveU);
          // 시선에서 옆으로 먼 것(길 옆 산비탈 등)은 자르지 않음 (v2.40: 옆 산이 뚫려 보이던 문제) — 시선 둘레 관(카메라 쪽 2 m → 캐릭터 쪽 5 m)만
          float latR = mix(2.0, 5.0, clamp(tu, 0.0, 1.0));
          fade *= 1.0 - smoothstep(latR * 0.6, latR, d);
          // 카메라가 산 속에 있을 때 보이는 땅·물체의 뒷면(밑면)도 캐릭터 앞쪽이면 잘라 냄
          if (!gl_FrontFacing) fade = max(fade, smoothstep(0.0, 0.03, tu) * (1.0 - smoothstep(0.84, 0.93, tu)));
        }
${opts.terrain ? "" : `        // 카메라 7 m 안에서 시선 앞을 가리는 물체(건물 벽·바위·나무)는 점무늬로 반쯤 남기지 말고 완전히 비움 (v2.44)
        {
          float tc = dot(vWPos - uSeeA, ab) / L2;
          if (distance(vWPos, uSeeA) < 7.0 && tc > 0.0 && tc < 0.8) discard;
        }`}
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
${opts.tree ? "        fade = max(fade, vOcc * 0.95); // 가리는 나무는 통째로 95 % 비움 (옅은 점 윤곽만 남아 나무가 있다는 건 알 수 있게)" : ""}
        if (fade * mix(0.85, 1.02, uSeeMode) > ign) discard;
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

/** 단색 툰 재질(건물·소품 등). color 는 sRGB 0~1. albedo 를 주면 그 GLSL 식을 색으로. water/realAlbedo 는 실사에서만 */
export function makeFlatMaterial(
  r: number,
  g: number,
  b: number,
  key: string,
  noSeeThrough = false,
  opt?: { albedo?: string; water?: boolean; realAlbedo?: string; bump?: number; bumpScale?: number; tree?: boolean }
) {
  const m = baseMaterial();
  const albedo = (STYLE === "real" && opt?.realAlbedo) || opt?.albedo || `srgb(${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)})`;
  m.onBeforeCompile = (s) => injectAtmosphere(s, { albedo, noSeeThrough, water: opt?.water, bump: opt?.bump, bumpScale: opt?.bumpScale, tree: opt?.tree });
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
      // 수채화: 자갈 네모 없이 부드러운 두 톤 흙길
      albedo: isAnimeStyle()
        ? `mix(srgb(0.58, 0.49, 0.35), srgb(0.84, 0.73, 0.55), aastep(0.4, across))`
        : STYLE === "watercolor"
        ? `mix(srgb(0.6, 0.5, 0.36), srgb(0.86, 0.75, 0.56), smoothstep(0.2, 0.6, across)) * mix(0.94, 1.04, vnoise(vWPos * 0.35))`
        : STYLE === "real"
        ? // 실사: 다져진 흙·자갈길 (밝은 석회암 자갈)
          `mix(srgb(0.30, 0.27, 0.21), srgb(0.48, 0.45, 0.39), smoothstep(0.15, 0.55, across))
            * mix(0.72, 1.1, smoothstep(0.2, 0.85, detailTri(vWPos, normalize(vWNor), 0.55).b * 0.5 + detailTri(vWPos.zyx * 1.37 + 3.1, normalize(vWNor).zyx, 1.9).b * 0.5))
            * mix(0.85, 1.08, detailTri(vWPos, normalize(vWNor), 6.0).a)`
        : `mix(
          mix(srgb(0.55, 0.47, 0.34), srgb(0.80, 0.70, 0.53), aastep(0.4, across))
            * mix(0.92, 1.0, aastep(0.5, vnoise(vWPos * 0.6))),
          srgb(0.66, 0.62, 0.56),
          aastep(0.86, hash3(floor(vWPos * 2.2))) * aastep(0.45, across))`,
      bump: 0.9,
      bumpScale: 1.3,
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
      albedo:
        STYLE === "real"
          ? // 실사: 지역 바위색 + 지의류(노랑·검정 얼룩)·이끼, 틈은 어둡게
            `mix(${glslColor(pal.rockA)}, ${glslColor(pal.rockB)}, 0.5) * 0.8 * mix(vec3(1.0), vec3(0.95, 0.86, 0.55), smoothstep(0.72, 0.9, detailTri(vWPos * 1.7, normalize(vWNor), 2.0).a) * 0.6)
             * mix(1.0, 0.45, smoothstep(0.78, 0.92, detailTri(vWPos * 2.3 + 7.0, normalize(vWNor), 1.5).a)) * mix(0.75, 1.08, hash3(floor(vWPos * 0.3))) * mix(0.6, 1.1, detailTri(vWPos, normalize(vWNor), 1.3).b)
             * mix(vec3(1.0), vec3(0.78, 0.86, 0.66), smoothstep(0.6, 0.85, detailTri(vWPos, normalize(vWNor), 4.0).a) * smoothstep(0.3, 0.8, normalize(vWNor).y))`
          : `mix(${glslColor(pal.rockA)}, ${glslColor(pal.rockB)}, aastep(0.6, hash3(floor(vWPos * 0.3))))`,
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
#ifdef STYLE_MINHWA
  gy = floor(gy * 3.0 + 0.35) / 3.0; // 민화: 하늘은 바림 대신 평평한 띠 몇 단
#endif
  vec3 zen = uZenith;
#ifdef STYLE_WATERCOLOR
  // 옅지만 맑은 파란 물감 하늘
  zen = max(mix(vec3(dot(zen, vec3(0.299, 0.587, 0.114))), zen, 1.5), 0.0);
#endif
#ifdef STYLE_MINHWA
  // 민화: 위쪽만 맑은 쪽빛 (아래는 장지 바탕이 비치게 후처리에서 옅어짐)
  zen = max(mix(vec3(dot(zen, vec3(0.299, 0.587, 0.114))), zen, 1.35), 0.0) * vec3(0.85, 0.95, 1.05);
#endif
  vec3 col = mix(uHorizon, zen, gy);
  float s = max(dot(rd, uSunDir), 0.0);
#ifndef STYLE_MINHWA
  col += uGlow * pow(s, 48.0) * 0.5; // (민화: 해무리 없이 평평한 해만)
#endif
  // 지평선은 지형 안개색과 같게
  col = mix(fogColor(rd), col, smoothstep(0.0, 0.22, y));
#ifdef STYLE_SUMUK
  // 수묵화: 하늘은 비워 둔 한지 (지평선 색 = 후처리에서 종이색), 위쪽만 아주 옅은 바림
  col = mix(fogColor(rd), uHorizon * 0.9, smoothstep(0.25, 0.9, y) * 0.5);
#endif

  float cov_out = 0.0;
  float cloudInk = 0.0;
  if (y > 0.0) {
    vec2 uv = rd.xz / (y + 0.15) * 1.3 + vec2(uTime * 0.006, uTime * 0.002);
#if defined(SABLE_ANIME)
    // 셀 셰이딩 구름: 칼같은 경계 + 평면 색 + 잉크 테
    float c = fbmCloud(uv * 1.6);
    float cov = aastep(uCloudCover + 0.01, c);
    cov *= smoothstep(0.02, 0.18, y);
    vec3 cc = mix(uCloudLit, skyHaze(rd), (1.0 - smoothstep(0.02, 0.35, y)) * 0.5);
    float cedge = 1.0 - smoothstep(0.7, 1.6, abs(c - uCloudCover - 0.01) / max(fwidth(c), 1e-5));
    cloudInk = cedge * 0.75 * smoothstep(0.05, 0.3, y);
  #ifdef STYLE_MINHWA
    // 민화 구름(서운): 호분 흰 덩어리 + 고른 먹 테
    cc = vec3(dot(uCloudLit, vec3(0.299, 0.587, 0.114))) * vec3(1.02, 0.99, 0.92);
    cloudInk = min(1.0, cloudInk * 1.3);
  #endif
  #ifdef STYLE_SUMUK
    // 수묵: 구름은 종이 그대로 남기고 테만 옅은 먹
    cc = fogColor(rd) * 1.04;
    cloudInk *= 0.45;
  #endif
#elif defined(STYLE_WATERCOLOR)
    // 수채화 구름: 종이를 남긴 부드러운 경계, 아랫부분에 옅은 회청색 물감, 가장자리에 마른 물감 테
    float c = fbm2(uv * 1.4);
    float cov = smoothstep(uCloudCover - 0.05, uCloudCover + 0.1, c) * smoothstep(0.02, 0.2, y);
    float c2 = fbm2(uv * 1.4 + normalize(uSunDir.xz + 1e-4) * 0.12);
    float lit = smoothstep(-0.05, 0.05, c - c2 + 0.01);
    vec3 cc = mix(mix(uCloudShade, uHorizon, 0.45), uCloudLit * 1.04, lit);
    cc *= 1.0 - 0.12 * smoothstep(0.25, 0.5, cov) * (1.0 - smoothstep(0.5, 0.8, cov));
    cc = mix(cc, skyHaze(rd), (1.0 - smoothstep(0.02, 0.35, y)) * 0.5);
#else
    // 경량: 셀 셰이딩 구름
    float c = fbm2(uv * 1.6);
    float cov = smoothstep(uCloudCover, uCloudCover + 0.03, c);
    float c2 = fbm2(uv * 1.6 + normalize(uSunDir.xz + 1e-4) * 0.09);
    float lit = smoothstep(-0.015, 0.015, c - c2 + 0.01);
    vec3 cc = mix(uCloudShade, uCloudLit, lit);
    cc = mix(cc, uCloudLit * 1.08, pow(s, 6.0) * 0.6);
    cov *= smoothstep(0.02, 0.18, y);
    cc = mix(cc, skyHaze(rd), (1.0 - smoothstep(0.02, 0.35, y)) * 0.6);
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
#if defined(STYLE_SUMUK)
  // 수묵화: 낮에는 붉은 해 (후처리가 이 붉은색만 남김), 밤에는 한지색 달
  float disc = smoothstep(0.99925, 0.99935, s);
  col = mix(col, mix(vec3(0.72, 0.035, 0.02), uHorizon * 1.6, step(0.5, uNight)), disc);
#elif defined(STYLE_MINHWA)
  // 민화(일월오봉도): 크고 평평한 붉은 해, 밤에는 흰 달
  col = mix(col, mix(vec3(0.78, 0.07, 0.03), uHorizon * 1.7, step(0.5, uNight)), smoothstep(0.99860, 0.99870, s) * (1.0 - cov_out)); // 구름 뒤로
#else
  col = mix(col, uSunDisk * mix(1.6, 1.1, uNight), smoothstep(mix(0.99955, 0.99965, uNight), mix(0.99975, 0.99985, uNight), s));
#endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * 실사 하늘: 레일리풍 하늘 그라데이션 + 미 산란 해무리 + 볼류메트릭 뭉게구름(광선 진행, e6da16c 에서 되살림).
 * 구름: 3,600~6,000 m 층, CLOUD_STEPS 걸음(화질별) + 해 쪽 5 걸음 그림자, 이중 헤니-그린스타인 위상(은빛 가장자리), 파우더 효과.
 */
export const skyFragmentReal = /* glsl */ `
varying vec3 vDir;
uniform vec3 uZenith; uniform vec3 uSunDisk; uniform vec3 uCloudLit; uniform vec3 uCloudShade;
uniform float uCloudCover; uniform float uTime; uniform float uNight;
${SABLE_NOISE}
${SABLE_ATMO}
${CLOUD_GLSL}
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (4.0 * 3.14159 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main(){
  vec3 rd = normalize(vDir);
  float y = rd.y;
  float s = max(dot(rd, uSunDir), 0.0);
  vec3 col = mix(uHorizon * 1.05, uZenith * 0.92, pow(clamp(y, 0.0, 1.0), 0.42));
  col += uGlow * (pow(s, 8.0) * 0.22 + pow(s, 90.0) * 0.9);
  col = mix(skyHaze(rd), col, smoothstep(-0.02, 0.18, y));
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
      float dt = (t1 - t0) / float(CLOUD_STEPS);
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float ph = mix(hg(dot(rd, uSunDir), 0.6), hg(dot(rd, uSunDir), -0.25), 0.35);
      for (int i = 0; i < CLOUD_STEPS; i++) {
        vec3 p = ro + rd * (t0 + (float(i) + jit) * dt);
        float d = cloudDensity(p);
        if (d > 0.002) {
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
          float Tr = exp(-d * sigma * dt);
          cl += T * S * (1.0 - Tr);
          T *= Tr;
          if (T < 0.02) break;
        }
      }
      float fogK = 1.0 - exp(-t0 / 45000.0);
      cl = mix(cl, skyHaze(rd) * (1.0 - T), fogK);
      // 구름 층이 끝나는 지평선 근처는 옅게 (먼 구름 끝이 띠로 보이지 않게)
      if (ro.y < CLOUD_B) { float hz = smoothstep(0.0, 0.07, y); cl *= hz; T = mix(1.0, T, hz); }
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
