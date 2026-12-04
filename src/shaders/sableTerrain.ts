import * as THREE from "three";
import type { RenderStyle } from "../lookdev/style";
import { STYLE_SPEC } from "../lookdev/style";
import { AERIAL_GLSL } from "../lookdev/aerial";

/**
 * Sable / Ligne claire 풍 지형·풍경 셰이더 (CLAUDE.md 3·7번).
 *
 * - 사진 텍스처·스플랫맵 없음: 색은 조각 셰이더가 **경사 각도 · 고도 · 월드 좌표 노이즈 띠**로 정한다
 *   - 완만(0~25°): 초지(지역 팔레트의 초록/오커 두 톤, 노이즈 띠로 나뉜 평평한 색 덩어리)
 *   - 가파름(25~65°): 바위 두 톤 + 수평 지층 띠(돌로마이트) 또는 세로 균열(화강암)
 *   - 아주 가파름(>65°) 또는 정상 고도: 분필 흰색(돌로마이트) / 짙은 화강암 벽, 눈·빙하
 * - 2단 셀 셰이딩: 밝은 면 + 그림자 띠 하나 (경계값·부드러움·그림자 색조를 uniform 으로)
 *   해가 만든 그림자(그림자 맵)도 같은 그림자 띠로 합쳐 '빛 / 그림자' 두 톤만 남김
 * - 잉크 선(#1E1B18): 경사가 꺾이는 곳(법선 곡률)과 비스듬히 보이는 절벽 가장자리를 어둡게.
 *   평지에는 선이 생기지 않게 경사 25° 이상에서만, 멀어지면 옅어짐 (능선 실루엣은 깊이 외곽선 후처리가 보탬)
 * - 높이 띠 안개: 높이로 옅어지는 지수 안개(해석적 적분) + 시간대 안개 색조 → 먼 산줄기가 겹겹의 파스텔 실루엣으로
 *
 * uniform 은 모두 공유 객체(`sable`, `sablePalette`)라 시간대 보간(Scene Atmosphere)과 지역 전환이 한 곳에서 바뀐다.
 */

/** 잉크 색: 짙은 숯·세피아 (순수 검정 금지) */
export const INK_HEX = "#1E1B18";

/** 셀 셰이딩·잉크·안개 공용 uniform (시간대 프리셋이 매 프레임 보간) */
export const sable = {
  /** 그림자 경계 dot(N·L) 값: 이보다 어두우면 그림자 띠 */
  uShadowThreshold: { value: 0.06 },
  /** 경계 부드러움 (0 에 가까울수록 칼같이) */
  uShadowSoft: { value: 0.018 },
  /** 그림자 띠에 남는 햇빛의 색조 (시간대: 한낮 따뜻한 갈색, 황혼 보라, 밤 남색) */
  uShadowTint: { value: new THREE.Color(0.2, 0.16, 0.22) },
  uInkColor: { value: new THREE.Color(INK_HEX) },
  /** 잉크 세기 0~1 */
  uInkStrength: { value: 0.85 },
  /** 경사 꺾임 문턱 (법선 변화량 rad/m) */
  uInkCrease: { value: 0.045 },
  /** 비스듬한 절벽 가장자리 선 두께 (|N·V| 문턱) */
  uInkRim: { value: 0.09 },
  /** 잉크가 옅어지는 거리 (시작, 끝 m) */
  uInkFade: { value: new THREE.Vector2(1500, 4500) },
  /** 경사 색 정지점: x 완만 끝(°), y 바위 끝(°), z 지층 띠 간격(m), w 정상 고도(m, 위로는 분필색/눈) */
  uSlopeStops: { value: new THREE.Vector4(25, 65, 34, 2850) },
  /** 안개 색조 (하늘 지평선색과 섞음) */
  uFogTint: { value: new THREE.Color(0.85, 0.78, 0.66) },
  /** 안개 색조 비율 */
  uFogTintMix: { value: 0.35 },
  /** 먼 곳 명암 평탄화 (안개 속에서 그림자 띠가 사라져 실루엣만 남음) */
  uFogFlatten: { value: 0.65 },
  /** Sable 애니: 평면 조명 — 해를 받은 면 색, 그림자 색면(차가운 색), 채도 배율 (시간대가 매 프레임 넣음) */
  uAnimeLit: { value: new THREE.Color(1, 1, 1) },
  uAnimeShadow: { value: new THREE.Color(0.5, 0.5, 0.6) },
  uAnimeSat: { value: 1.12 },
  /** 성수기 설선(m): 위성 눈 래스터가 없는 곳(원경 지형 등)은 이 고도 위를 눈으로 (v2.24) */
  uSnowLine: { value: 1e5 },
  /** 수묵화 운해 윗면 고도(m): 골짜기 바닥(fogBase)과 정상 고도 사이 (v2.25) */
  uMistTop: { value: 0 },
  /**
   * 수묵화 원근 농담 (v2.32): 먼 산도 층마다 구별되는 회색 실루엣으로 남기는 '최소 먹' 곡선.
   * x 시작 거리(m) · y 층 간 거리 배율(한 층 = 거리 ×y) · z 첫 층 먹 농도(0~1, 한지 대비) · w 층마다 곱하는 감쇠
   */
  uSumukDepth: { value: new THREE.Vector4(900, 2.0, 0.5, 0.72) },
};


/** 지역 팔레트 (sRGB → 선형으로 바꿔 넣음). region.ts 의 shader.palette 에서 */
export interface SablePaletteSpec {
  meadow: string;
  meadowDry: string;
  forest: string;
  scrub: string;
  scree: string;
  rockA: string;
  rockB: string;
  band: string;
  peak: string;
  wall: string;
  snow: string;
  dirt: string;
}

const col = () => ({ value: new THREE.Color() });
export const sablePalette = {
  uColMeadow: col(),
  uColMeadowDry: col(),
  uColForest: col(),
  uColScrub: col(),
  uColScree: col(),
  uColRockA: col(),
  uColRockB: col(),
  uColBand: col(),
  uColPeak: col(),
  uColWall: col(),
  uColSnow: col(),
  uColDirt: col(),
};

/** 지역 팔레트를 uniform 에 넣음 (지역 입장 시) */
export function setSablePalette(p: SablePaletteSpec, peakAltitude: number, rockSlope = 25, snowLine = 1e5, fogBase = 1000) {
  sable.uSnowLine.value = snowLine;
  sable.uMistTop.value = fogBase + (peakAltitude - fogBase) * 0.42;
  const set = (u: { value: THREE.Color }, hex: string) => u.value.set(hex); // three 는 hex 를 sRGB 로 보고 선형으로 바꿈
  set(sablePalette.uColMeadow, p.meadow);
  set(sablePalette.uColMeadowDry, p.meadowDry);
  set(sablePalette.uColForest, p.forest);
  set(sablePalette.uColScrub, p.scrub);
  set(sablePalette.uColScree, p.scree);
  set(sablePalette.uColRockA, p.rockA);
  set(sablePalette.uColRockB, p.rockB);
  set(sablePalette.uColBand, p.band);
  set(sablePalette.uColPeak, p.peak);
  set(sablePalette.uColWall, p.wall);
  set(sablePalette.uColSnow, p.snow);
  set(sablePalette.uColDirt, p.dirt);
  sable.uSlopeStops.value.w = peakAltitude;
  sable.uSlopeStops.value.x = rockSlope; // 풀이 덮는 최대 경사 → 그 위는 바위 (기본 25°, 안데스 푸나는 가파른 풀 비탈)
}

// ---------------------------------------------------------------- GLSL

/** 값 노이즈 + fbm (FBM_OCT 겹: 화질별) */
export const SABLE_NOISE = /* glsl */ `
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
// 앨리어싱 없는 칼 경계: 화면 픽셀 폭만큼만 부드럽게
float aastep(float edge, float x){ float w = max(fwidth(x), 1e-4) * 0.75; return smoothstep(edge - w, edge + w, x); }
// fract(x) 가 edge~1 사이인 띠 (반복). aastep(edge, fract(x)) 는 fract 가 1→0 으로 넘어가는 자리에서 fwidth 가 튀어
// 띠마다 1 px 가는 가로선이 생기므로, 폭은 연속인 x 의 fwidth 로 잡는다 (v2.12)
float aaband(float edge, float x){
  float f = fract(x); float w = max(fwidth(x), 1e-4) * 0.75;
  return smoothstep(edge - w, edge + w, f) * (1.0 - smoothstep(1.0 - 2.0 * w, 1.0, f));
}
`;

/** 대기: 하늘 지평선 + 해 쪽 산란, 높이 지수 안개 */
export const SABLE_ATMO = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uHorizon; uniform vec3 uGlow; uniform float uGlowStrength;
uniform float uFogDensity; uniform float uFogFalloff; uniform float uFogBase;
uniform vec3 uFogTint; uniform float uFogTintMix; uniform float uFogFlatten; uniform float uMistTop; uniform vec4 uSumukDepth;
vec3 skyHaze(vec3 rd){
  float s = max(dot(rd, uSunDir), 0.0);
  return mix(uHorizon, uGlow, clamp(pow(s, 5.0) * uGlowStrength, 0.0, 1.0));
}
vec3 fogColor(vec3 rd){ return mix(skyHaze(rd), uFogTint, uFogTintMix * (1.0 - clamp(rd.y * 3.0, 0.0, 1.0))); }
// 높이에 따라 옅어지는 지수 안개 (카메라→점 경로 해석적 적분)
float heightFog(float dist, float camY, vec3 rd){
  float b = uFogFalloff;
  float k = rd.y * b;
  float t = abs(k * dist) < 1e-4 ? dist : (1.0 - exp(-k * dist)) / k;
  float amt = uFogDensity * exp(-(camY - uFogBase) * b) * t;
  return 1.0 - exp(-max(amt, 0.0));
}
`;

/**
 * 2단 툰 조명: three 의 MeshToonMaterial 조명 함수를 바꿈.
 * 그림자 맵 값도 같은 경계로 합쳐서 '빛 / 그림자 띠' 두 톤만 남긴다.
 */
export const SABLE_TOON_PARS = /* glsl */ `
uniform float uShadowThreshold; uniform float uShadowSoft; uniform vec3 uShadowTint;
float sableCast = 1.0;
float sableLit = 1.0; // 마지막(= 해·달 방향광) 빛을 받은 정도 → 그림자 띠 해칭에 씀
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
  float d = dot( normal, lightDirection );
#if defined(STYLE_REAL)
  // 실사: 램버트 + 부드러운 그림자 맵 + 구름 그림자 (셀 경계 없음)
  float litR = max(d, 0.0) * sableCast * cloudSh;
  sableLit = litR;
  return vec3(litR);
#elif defined(STYLE_WATERCOLOR)
  // 수채화: 넓게 번진 명암 (물감이 마르며 번진 경계)
  float lit = smoothstep( uShadowThreshold - 0.22, uShadowThreshold + 0.45, d ) * smoothstep( 0.2, 0.8, sableCast );
  sableLit = lit;
  return mix( uShadowTint, vec3( 1.0 ), lit );
#else
  float lit = smoothstep( uShadowThreshold - uShadowSoft, uShadowThreshold + uShadowSoft, d );
#ifdef SABLE_ANIME
  lit *= smoothstep( 0.46, 0.54, sableCast ); // 그림자 맵 경계도 칼같이 (흐린 그러데이션 없이)
#else
  lit *= smoothstep( 0.35, 0.65, sableCast );
#endif
  sableLit = lit;
  return mix( uShadowTint, vec3( 1.0 ), lit );
#endif
}
`;

/** MeshToonMaterial 조각 셰이더에 2단 조명을 넣음 */
export function patchToonFragment(frag: string) {
  const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
    "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow(",
    "sableCast = ( directLight.visible && receiveShadow ) ? getShadow("
  );
  return frag
    .replace("#include <gradientmap_pars_fragment>", SABLE_TOON_PARS)
    .replace("#include <lights_fragment_begin>", lights);
}

/** 지형 색 (경사·고도·노이즈 띠). defines: TERRAIN_TRAILS, CORRIDOR_MESH, TERRAIN_VEG, TERRAIN_ICE, GRANITE, TREE_LINE, SCRUB_LINE, SCREE_H */
export const SABLE_TERRAIN_ALBEDO = /* glsl */ `
#ifdef TERRAIN_TRAILS
uniform sampler2D uTrail; uniform vec4 uTrailRect;
#endif
#ifdef TERRAIN_VEG
uniform sampler2D uVeg; uniform vec4 uVegRect; // xy = 원점, zw = 텍스처 크기(px), 10 m/px
#endif
#ifdef TERRAIN_ICE
uniform sampler2D uIce; // 눈·빙하 (Sentinel-2 눈 분류 + OSM 빙하)
#endif
#if defined(STYLE_REAL) && defined(TERRAIN_VEG)
uniform sampler2D uSat; // 위성 알베도 (Sentinel-2, 식생 래스터와 같은 격자)
${AERIAL_GLSL}
#endif
float terrainAer = 0.0; // v2.28 항공사진 비중 (0~1)
uniform vec3 uColMeadow; uniform vec3 uColMeadowDry; uniform vec3 uColForest; uniform vec3 uColScrub;
uniform vec3 uColScree; uniform vec3 uColRockA; uniform vec3 uColRockB; uniform vec3 uColBand;
uniform vec3 uColPeak; uniform vec3 uColWall; uniform vec3 uColSnow; uniform vec3 uColDirt;
uniform vec4 uSlopeStops;
float terrainSlopeDeg = 0.0; // 잉크 계산에서 다시 씀
float terrainLines = 0.0; // Sable 애니: 색 덩어리 윤곽·지층 붓선 잉크 (0~1)
float terrainForest = 0.0; // 숲 덮임 (FOREST_STEEP: 바위 위에 다시 칠함)
float terrainSnow = 0.0; // 눈 덮임 (안개에 덜 묻히게, v2.24)
float terrainRock = 0.0; // 바위 덮임 (수묵화 먹 농담, v2.25)
uniform float uSnowLine;
// 값 x 가 e 를 지나는 자리에 화면 약 w px 굵기의 선. 먼 곳에서 경계가 화면에 촘촘해지면 저절로 옅어짐
float inkEdge(float x, float e, float w){
  float fw = max(fwidth(x), 1e-5);
  return 1.0 - smoothstep(0.5 * w, 0.5 * w + 0.9, abs(x - e) / fw);
}
// x 가 정수를 지날 때마다 선 (지층). 선 사이가 화면에서 1/fade.y px 보다 좁아지면 지움 (촘촘한 줄무늬·지글거림 방지)
float inkRepeat(float x, float w, vec2 fade){
  float fw = max(fwidth(x), 1e-5);
  float d = abs(fract(x + 0.5) - 0.5);
  return (1.0 - smoothstep(0.5 * w, 0.5 * w + 0.9, d / fw)) * (1.0 - smoothstep(fade.x, fade.y, fw));
}
vec3 terrainAlbedo(vec3 p, vec3 n){
  float slopeDeg = degrees(acos(clamp(n.y, 0.0, 1.0)));
  terrainSlopeDeg = slopeDeg;
  float h = p.y;
  float n1 = fbm(p * 0.0025);       // 큰 덩어리 (400 m)
  float n2 = fbm(p * 0.016);        // 중간 띠 (60 m)
  float n3 = vnoise(p * 0.11);      // 작은 얼룩 (9 m)
#ifdef SABLE_ANIME
  // Sable: 표면 잔무늬 없이 큰 색 덩어리만
  n3 = 0.5;
  n2 = mix(n2, 0.5, 0.45);
#endif

  // --- 완만 (0~25°): 초지 두 톤. 높을수록 마른 풀(오커)이 늘어남. 노이즈 띠로 나뉜 평평한 색 덩어리
  float dryBias = (h - SCRUB_LINE) / 500.0;
#ifdef SABLE_ANIME
  // Sable: 초지는 수백 m 짜리 큰 덩어리 두 톤만 (잔 얼룩 없음)
  vec3 col = mix(uColMeadow, uColMeadowDry, aastep(0.55, n1 + dryBias * 0.3 + (n2 - 0.5) * 0.2));
#else
  vec3 col = mix(uColMeadow, uColMeadowDry, aastep(0.55, n2 + dryBias * 0.35 + (n1 - 0.5) * 0.4));
  col *= mix(0.93, 1.0, aastep(0.5, vnoise(p * 0.035))); // 붓자국 같은 큰 얼룩 한 톤
#endif
#ifdef TERRAIN_VEG
  // 실제 숲·덤불 분포(OSM 10 m 래스터): 경계는 노이즈로 들쭉날쭉, 안쪽은 두 톤 덩어리
  vec2 vuv = ((p.xz - uVegRect.xy) / 10.0 + 0.5) / uVegRect.zw;
#ifdef SABLE_ANIME
  vec4 veg = texture2D(uVeg, vuv, 1.0); // 한 단계 흐린 밉: 작은 부스러기 덩어리 없이
#else
  vec4 veg = texture2D(uVeg, vuv);
#endif
  float edge = (n3 - 0.5) * 0.35 + (vnoise(p * 0.05) - 0.5) * 0.25;
  float vS = veg.g + edge;
  float vF = veg.r + edge;
  float scrubIn = 1.0 - aastep(SCRUB_LINE + 75.0, h + (n2 - 0.5) * 120.0);
  float forestIn = 1.0 - aastep(TREE_LINE + 75.0, h + (n2 - 0.5) * 120.0);
  float scrubAmt = aastep(0.5, vS) * scrubIn;
  float forestAmt = aastep(0.5, vF) * forestIn;
  terrainForest = forestAmt;
#ifdef SABLE_ANIME
  // 숲·덤불: 한 색 덩어리 + 윤곽선 (Moebius 식 식생 덩어리)
  col = mix(col, uColScrub, scrubAmt);
  col = mix(col, uColForest, forestAmt);
  terrainLines = max(terrainLines, max(inkEdge(vS, 0.5, 1.0) * 0.45 * scrubIn, inkEdge(vF, 0.5, 1.3) * 0.9 * forestIn));
#else
  col = mix(col, uColScrub * mix(0.9, 1.06, aastep(0.5, n3)), scrubAmt);
  col = mix(col, uColForest * mix(0.86, 1.0, aastep(0.52, n2)), forestAmt);
#endif
#else
  float treeLine = (TREE_LINE - 130.0) + n1 * 160.0;
  col = mix(uColForest, col, aastep(treeLine, h));
#ifdef SABLE_ANIME
  terrainLines = max(terrainLines, inkEdge(h, treeLine, 1.2) * 0.8);
#endif
#endif
  // --- 너덜 (20~30° 사이, 높은 곳에서 넓어짐)
  float screeAmt = aastep(uSlopeStops.x - 6.0, slopeDeg + (h - SCREE_H) / 40.0 + (n2 - 0.5) * 10.0);
  col = mix(col, uColScree * mix(0.92, 1.04, aastep(0.5, n3)), screeAmt);

  // --- 바위 (25~65°): 두 톤 + 지층
  float rockAmt = aastep(uSlopeStops.x, slopeDeg + (n3 - 0.5) * 5.0);
#ifdef SABLE_ANIME
  // Sable: 바위는 큰 덩어리 두 톤(400 m)만. 지층·균열은 색 띠 대신 가는 잉크 붓선(군데군데 끊김)
  vec3 rock = mix(uColRockA, uColRockB, aastep(0.55, n1 + (n2 - 0.5) * 0.25));
  // 지층은 실제 바위벽(약 46° 이상)에서만 — 너덜(30~40°)·풀 비탈·길옆 깎은 면에 가로 줄무늬가 생기지 않게 (v2.12)
  float wallish = smoothstep(46.0, 54.0, slopeDeg);
#ifdef CORRIDOR_MESH
  wallish = 0.0; // 코스 정밀 지면의 깎은 비탈에는 지층 붓선 없음 (길 옆에 빗금 띠가 생기지 않게)
#endif
  // 바위 덩어리 윤곽: 경사가 바위 문턱을 지나는 곳 (경사가 화면에서 너무 빨리 바뀌는 먼 곳은 생략)
#ifdef STYLE_SUMUK
  // 수묵화: 초지·바위 경계선은 빼고(여백), 바위 결 붓선·숲 테만 남김 (v2.25)
#else
  terrainLines = max(terrainLines, inkEdge(slopeDeg, uSlopeStops.x, 1.1) * (1.0 - smoothstep(2.5, 6.0, fwidth(slopeDeg))) * 0.7);
#endif
  // 붓선 끊김: 칼같은 끊김 대신 끝이 가늘어지며 사라지게 (찢어진 점선 느낌 없이)
  float dash = smoothstep(0.4, 0.58, vnoise(vec3(p.x * 0.03, h * 0.012, p.z * 0.03)));
#ifdef GRANITE
  float crk = vnoise(vec3(p.x * 0.05, p.y * 0.004, p.z * 0.05));
  terrainLines = max(terrainLines, inkEdge(crk, 0.74, 1.0) * wallish * dash * 0.85);
#else
  float sh = h / uSlopeStops.z + n2 * 1.4 + n1 * 2.0;
  // 큰 지층 (약 34 m): 선 사이가 화면 7 px 이상일 때만
  terrainLines = max(terrainLines, inkRepeat(sh, 1.3, vec2(0.06, 0.14)) * wallish * dash);
  // 가는 지층 (7 m): 더 가늘고 옅게, 가까이서만 (선 사이 20 px 이상)
  float fineDash = smoothstep(0.5, 0.66, vnoise(vec3(p.x * 0.07, h * 0.05, p.z * 0.07)));
  terrainLines = max(terrainLines, inkRepeat(h / 7.0 + n2 * 0.6, 0.8, vec2(0.025, 0.05)) * wallish * fineDash * 0.45);
#endif
#else
#ifdef GRANITE
  // 화강암: 층리 없음. 큰 얼룩 두 톤 + 세로 균열 줄
#if defined(STYLE_SOFT) || defined(STYLE_REAL)
  vec3 rock = mix(uColRockA, uColRockB, smoothstep(0.36, 0.7, n1 + (n2 - 0.5) * 0.15));
#else
  vec3 rock = mix(uColRockA, uColRockB, aastep(0.52, n1 + (n2 - 0.5) * 0.3));
#endif
  float crack = aastep(0.78, vnoise(vec3(p.x * 0.09, p.y * 0.008, p.z * 0.09)));
  rock = mix(rock, uColBand, crack * 0.8);
#else
  // 돌로마이트: 불규칙한 수평 지층 띠 (멀어지면 앨리어싱 방지로 흐려짐)
#if defined(STYLE_SOFT) || defined(STYLE_REAL)
  vec3 rock = mix(uColRockA, uColRockB, smoothstep(0.38, 0.72, n1 + (n2 - 0.5) * 0.15)); // 물감·실사: 얼룩 경계 없이 번짐
#else
  vec3 rock = mix(uColRockA, uColRockB, aastep(0.55, n1 + (n2 - 0.5) * 0.25));
#endif
  float sh = h / uSlopeStops.z + n2 * 1.4 + n1 * 2.0;
  float bandFade = 1.0 - smoothstep(0.08, 0.35, fwidth(sh));
  // 지층은 실제 바위벽(약 46° 이상)에서만 — 너덜(30~40°)·풀 비탈·길옆 깎은 면에 가로 줄무늬가 생기지 않게 (v2.12)
  float wallish = smoothstep(46.0, 54.0, slopeDeg + (n3 - 0.5) * 6.0);
#ifdef CORRIDOR_MESH
  wallish = 0.0;
#endif
#ifdef STYLE_REAL
  wallish = 0.0; // 실사(v2.27): 코드로 그린 지층 띠 없음 — 위성·항공 사진이 실제 결을 보여 줌 (가로 줄무늬 원인)
#endif
  float band = aaband(0.74, sh) * bandFade * wallish;
  rock = mix(rock, uColBand, band);
  // 가는 지층 (7 m)
  float fine = aaband(0.82, h / 7.0 + n3 * 0.6) * (1.0 - smoothstep(0.1, 0.4, fwidth(h / 7.0)));
  rock = mix(rock, mix(rock, uColBand, 0.45), fine * wallish);
#endif
  // 세로 물자국 (가파른 벽)
  float streak = aastep(0.7, vnoise(vec3(p.x * 0.045, p.y * 0.003, p.z * 0.045))) * aastep(45.0, slopeDeg);
#ifdef STYLE_REAL
  streak = 0.0;
#endif
  rock = mix(rock, rock * 0.72, streak);
#endif
  col = mix(col, rock, rockAmt);
  terrainRock = rockAmt;

  // --- 아주 가파름 (>65°) 또는 정상 고도: 분필 흰색 / 짙은 벽
  float extreme = aastep(uSlopeStops.y, slopeDeg + (n2 - 0.5) * 8.0);
  float peak = aastep(uSlopeStops.w, h + (n1 - 0.5) * 120.0) * rockAmt;
#ifdef SABLE_ANIME
  // Sable: 아주 가파른 벽도 같은 바위 덩어리 (얼룩처럼 끊기지 않게), 정상 고도만 분필색
  col = mix(col, uColPeak, peak);
#elif defined(STYLE_SOFT)
  col = mix(col, mix(uColWall, uColPeak, smoothstep(0.3, 0.7, n2)), extreme); // 번진 경계
  col = mix(col, uColPeak, peak * (1.0 - extreme * 0.5));
#else
  col = mix(col, mix(uColWall, uColPeak, aastep(0.5, n2)), extreme);
  col = mix(col, uColPeak, peak * (1.0 - extreme * 0.5));
#endif

#if defined(FOREST_STEEP) && defined(TERRAIN_VEG)
  // 절벽에 붙은 숲 (피오르드랜드 너도밤나무 등): 60° 까지는 바위 대신 숲 색
  {
    float fs = terrainForest * (1.0 - aastep(FOREST_STEEP_MAX, slopeDeg + (n2 - 0.5) * 8.0));
#ifdef SABLE_ANIME
    col = mix(col, uColForest, fs);
#else
    col = mix(col, uColForest * mix(0.86, 1.0, aastep(0.52, n2)), fs);
#endif
  }
#endif
#ifdef TERRAIN_ICE
  // 눈·빙하: 래스터 + 노이즈 경계, 아주 가파른 벽은 바위가 드러남
#ifdef SABLE_ANIME
  float iceV = texture2D(uIce, vuv, 1.5).r; // 흐린 밉: 눈밭이 큰 덩어리로
#else
  float iceV = texture2D(uIce, vuv).r + (n3 - 0.5) * 0.3;
#endif
  float iceAmt = aastep(0.5, iceV);
#ifdef SABLE_ANIME
  vec3 snowC = uColSnow; // 한 색 눈밭 + 윤곽선
  terrainLines = max(terrainLines, inkEdge(iceV, 0.5, 1.2) * 0.85 * (1.0 - extreme * 0.75));
#else
  vec3 snowC = mix(uColSnow, uColSnow * vec3(0.8, 0.9, 1.0), aastep(0.62, n2)); // 푸른 빙하 얼룩
#endif
  col = mix(col, snowC, iceAmt * (1.0 - extreme * 0.75));
  terrainSnow = iceAmt * (1.0 - extreme * 0.75);
#endif
  {
    // 성수기 설선 (v2.24): 위성 눈 래스터가 없는 원경 지형·지역은 고도로 (가파른 벽은 눈이 덜 붙음).
    // 위성 래스터가 있는 근경도 설선 위 완만한 곳은 눈 — 촬영일에 구름·그늘로 빠진 눈 보충
    float sl = uSnowLine + (n1 - 0.5) * 260.0 + max(slopeDeg - 38.0, 0.0) * 28.0;
    float snowE = aastep(sl, h) * (1.0 - aastep(62.0, slopeDeg));
    col = mix(col, uColSnow, snowE);
    terrainSnow = max(terrainSnow, snowE);
  }

#ifdef STYLE_REAL
  // 실사: 위성 색(Sentinel-2, DEM 으로 촬영 당시 그늘을 지운 알베도). 절벽은 위성에 거의 안 찍히므로 바위색·층리를 섞음
#ifdef TERRAIN_VEG
  {
    vec3 sat = texture2D(uSat, vuv).rgb;
    // v2.28: 코스 둘레는 항공사진(1 m/px, 색은 빌드 때 Sentinel 에 맞춤). 없는 곳은 Sentinel 그대로
    vec3 aerB;
    vec4 aer = aerialSample(p, aerB);
    // v2.36: 항공사진(LINZ)은 측량마다 촬영 시기가 달라(2005~2024) 측량 경계에서 눈·풀색이 '일자로' 바뀜.
    // 큰 색(계절·눈)은 한 시기 합성인 Sentinel(약 20 m)에서, 항공사진은 흐린 판과의 비(바위 결·나무·자갈 같은 잔 무늬)만 곱함
    // v2.47 (진우님: 바닥에 이상한 초록 구역·검은 얼룩, 지면 깨짐): 1 m 항공사진에 찍힌 나무 수관·나무 그림자가 땅에 그대로 칠해져
    // 3D 나무가 없는 길가에 짙은 초록 덩어리·검은 얼룩이 생겼고, 가파른 비탈에 늘어난 자갈 사진이 깨진 것처럼 보였음 →
    // 어두운 쪽(그림자·수관) 대비를 0.55 → 0.82 까지만, 가파른 비탈(40~58°)은 항공사진 잔무늬를 빼고 위성색 + 바위 결로
    vec3 aerDetail = clamp(aer.rgb / max(aerB, vec3(0.02)), vec3(0.82), vec3(1.45));
    float aerW = aer.a * (1.0 - smoothstep(40.0, 58.0, slopeDeg));
    sat = mix(sat, texture2D(uSat, vuv, 1.0).rgb * aerDetail, aerW);
    if (uAerGrid.w > 1.5) sat = mix(vec3(1.0, 0.0, 1.0), aer.rgb, aer.a); // 확인용(__aerialOn(2)): 항공사진 없는 곳은 자홍 // 확인용(__aerialOn(2)): 항공사진 없는 곳은 자홍
    terrainAer = aer.a;
    // v2.29: 잔대비 살리기 — 10 m 위성은 밉맵으로 더 흐려져 넓은 비탈이 한 가지 색으로 뭉개졌음.
    // 흐린 판(밉맵 +2.5 단계)과의 차이를 키워(언샤프 마스크) 바위·풀·자갈 얼룩을 또렷하게 (항공사진 쪽은 약하게)
    {
      vec3 satB = texture2D(uSat, vuv, 2.5).rgb;
      satB = mix(satB, aer.rgb, aer.a);
      sat = max(sat + (sat - satB) * mix(0.9, 0.35, aer.a), 0.0);
    }
    // 아주 어두운 곳(위성·항공사진에 찍힌 숲 그늘·수관)은 바닥이 보이는 밝기까지 올림 — 3D 나무가 그 위에 따로 서 있으므로 (v2.47)
    {
      float lumS = dot(sat, vec3(0.3, 0.59, 0.11));
      sat *= mix(1.0, 0.085 / max(lumS, 0.01), smoothstep(0.085, 0.035, lumS));
      // 사진 속 그늘은 하늘빛을 받아 푸르스름함 → 어두운 곳은 따뜻한 중성색 쪽으로 (자갈 강바닥이 푸른 얼룩처럼 깨져 보이던 것)
      float lum2 = dot(sat, vec3(0.3, 0.59, 0.11));
      sat = mix(sat, vec3(lum2) * vec3(1.06, 1.0, 0.9), smoothstep(0.3, 0.12, lum2) * clamp((sat.b - sat.r) * 6.0, 0.0, 1.0) * 0.8);
    }
    // 채도: 중립 톤매핑(v2.29)은 채도를 덜 빼므로 1.3 → 1.22
    sat = max(mix(vec3(dot(sat, vec3(0.3, 0.59, 0.11))), sat, 1.22), 0.0);
    // 밝은 너덜이 눈처럼 뜨지 않게 누르던 것(0.8배)이 석회암·자갈 전체를 회색으로 만들었음 → 아주 밝은 곳만 0.9배
    sat *= mix(1.0, 0.9, smoothstep(0.3, 0.6, dot(sat, vec3(0.3, 0.59, 0.11))));
    float sl = dot(sat, vec3(0.3, 0.59, 0.11));
    // 층리는 바위벽(46° 이상)에만, 불규칙한 두께로 (너덜·길옆 깎은 면 제외)
    float bed = (smoothstep(0.84, 0.95, fract(h / 11.0 + n2 * 0.9 + n1 * 1.5)) * mix(0.3, 1.0, n3) + 0.6 * smoothstep(0.88, 0.97, fract(h / 35.0 + n1 * 1.3))) * smoothstep(46.0, 56.0, slopeDeg);
#ifdef CORRIDOR_MESH
    bed = 0.0;
#endif
    vec3 rockR = rock * mix(0.75, 1.0, smoothstep(0.08, 0.3, sl)) * 0.6;
    bed = 0.0; // v2.27: 층리 띠 제거 (규칙적인 가로 줄무늬로 보였음)
    rockR *= mix(1.0, 0.84, bed * (1.0 - smoothstep(0.1, 0.6, fwidth(h / 11.0))));
    rockR *= mix(0.72, 1.12, detailTri(p, n, 47.0).b) * mix(vec3(1.0), vec3(1.05, 0.98, 0.86), smoothstep(0.5, 0.8, n1));
    bool inSat = vuv.x > 0.0 && vuv.x < 1.0 && vuv.y > 0.0 && vuv.y < 1.0;
    // v2.27: 위성 색을 주로 쓰고(구글 어스처럼 사진 그대로), 위성에 잘 안 찍히는 가파른 벽(55°+)만 바위색을 조금 섞음
    float wallMix = smoothstep(50.0, 70.0, slopeDeg) * 0.45 * (1.0 - 0.7 * terrainAer); // 항공사진은 벽도 잘 찍힘
    col = inSat ? mix(sat * 0.92, mix(sat * 0.92, rockR, 0.5), wallMix) : col * 0.6;
  }
#else
  col *= 0.6; // 원경 지형 (위성 범위 밖): 위성 색 평균 밝기에 맞춤
#endif
  {
    // 가까이서 보이는 표면 변화: 얼룩·자갈·풀포기 (디테일 텍스처, 3 m · 21 m · 140 m 주기)
    vec4 d1 = detailTri(p, n, 3.1);
    vec4 d2 = detailTri(p, n, 21.0);
    // v2.27: 디테일 무늬는 가까이서만(위성 사진을 덮어 흙탕물처럼 보이던 것) — 300 m 부터 옅어져 1.5 km 밖은 사진 그대로
    float dNear = 1.0 - smoothstep(300.0, 1500.0, length(cameraPosition - p));
    // v2.28: 항공사진이 있는 곳은 사진에 이미 잔무늬가 있으므로 아주 가까이(150 m)서만, 약하게
    dNear *= mix(1.0, 0.35 * (1.0 - smoothstep(30.0, 150.0, length(cameraPosition - p))), terrainAer);
    float cav = mix(0.72, 1.1, smoothstep(0.15, 0.75, d1.b));
    col *= mix(1.0, mix(1.0, cav, mix(0.6, 1.0, rockAmt)) * mix(0.86, 1.1, d2.a), dNear) * mix(1.0, mix(0.93, 1.05, detailTri(p, n, 140.0).b), 1.0 - terrainAer);
    col *= mix(1.0, mix(0.6, 1.05, smoothstep(0.2, 0.7, d1.b) * smoothstep(0.1, 0.6, d2.b)), screeAmt * (1.0 - rockAmt) * (1.0 - 0.8 * terrainAer));
    float grassy = (1.0 - rockAmt) * (1.0 - screeAmt) * smoothstep(0.03, 0.08, col.g - col.b);
    col = mix(col, col * vec3(1.18, 1.05, 0.7), grassy * smoothstep(0.55, 0.8, d1.a) * 0.6 * (1.0 - 0.8 * terrainAer));
  }
#endif

#ifdef STYLE_MINHWA
  {
    // 민화(청록산수, v2.34): 지역 색 대신 광물 안료 몇 가지 — 석록 초지 + 큰 황토 얼룩, 짙은 녹 숲,
    // 바위는 석청으로 봉우리 위쪽일수록 짙게(바림: 위는 짙고 아래로 풀어짐), 눈은 호분. 길(아래)은 그대로 흙색
    vec3 mMeadow = pow(vec3(0.60, 0.72, 0.40), vec3(2.2));
    vec3 mOchre = pow(vec3(0.80, 0.63, 0.36), vec3(2.2));
    vec3 mForest = pow(vec3(0.20, 0.40, 0.26), vec3(2.2));
    vec3 mRockLo = pow(vec3(0.44, 0.68, 0.60), vec3(2.2));
    vec3 mRockHi = pow(vec3(0.10, 0.32, 0.40), vec3(2.2));
    vec3 mSnow = pow(vec3(0.96, 0.93, 0.85), vec3(2.2));
    vec3 g = mix(mMeadow, mOchre, aastep(0.62, n2) * 0.85);
    g = mix(g, mForest, terrainForest);
    float up = smoothstep(uSlopeStops.w - 1500.0, uSlopeStops.w - 50.0, h + (n1 - 0.5) * 220.0);
    g = mix(g, mix(mRockLo, mRockHi, up), rockAmt);
    col = mix(g, mSnow, terrainSnow);
  }
#endif

#ifdef TERRAIN_TRAILS
  // 등산로 (trails.png R): 흙길 색. 멀리서는 밉맵으로 옅어짐
  vec2 tuv = (p.xz - uTrailRect.xy) / uTrailRect.zw;
  if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
    vec4 trs = texture2D(uTrail, tuv);
  #ifndef CORRIDOR_MESH
    // 코스 정밀 지면 구역(B): 거친 지형은 그리지 않고 정밀 메시(TrailBed)가 채운다
    if (trs.b > 0.5) discard;
  #endif
    float path = smoothstep(0.2, 0.55, trs.r);
#ifdef STYLE_REAL
    vec3 dirt = mix(vec3(0.106, 0.082, 0.052), vec3(0.218, 0.19, 0.141), smoothstep(0.3, 0.75, detailTri(p, n, 0.9).b)); // 다져진 흙·자갈 (선형 색)
#else
    vec3 dirt = mix(uColDirt, uColDirt * 1.1, aastep(0.5, n3));
#endif
#ifdef STYLE_REAL
    path *= mix(0.45, 0.18, terrainAer); // 실사: 위성 사진에 길이 이미 보이므로 옅게 (항공사진은 더 옅게)
#endif
    col = mix(col, dirt, path * (1.0 - rockAmt * 0.6));
  }
#endif
  return col;
}
`;

/**
 * 지형 잉크 선: 경사 꺾임(곡률) + 비스듬한 절벽 가장자리. 25° 이상, 거리로 옅어짐.
 * n = 월드 법선(정점 보간), p = 월드 위치
 */
export const SABLE_INK = /* glsl */ `
uniform vec3 uInkColor; uniform float uInkStrength; uniform float uInkCrease; uniform float uInkRim; uniform vec2 uInkFade;
float sableInk(vec3 p, vec3 n, float slopeDeg){
#if defined(STYLE_REAL)
  return 0.0; // 실사: 지형에 선 없음
#endif
  vec3 V = cameraPosition - p;
  float dist = length(V);
  V /= dist;
  float curv = length(fwidth(n)) / max(length(fwidth(p)), 1e-3);
  float crease = smoothstep(uInkCrease, uInkCrease * 1.8, curv);
  float rim = 1.0 - smoothstep(uInkRim * 0.5, uInkRim, abs(dot(n, V)));
  float steep = smoothstep(22.0, 32.0, slopeDeg);
  float fade = 1.0 - smoothstep(uInkFade.x, uInkFade.y, dist);
#ifdef SABLE_ANIME
  // Sable 애니: 선은 칼같은 것만 — 실루엣(깊이 외곽선 후처리) + 색 덩어리 윤곽·지층 붓선.
  // (곡률·스침각 잉크는 큰 면 법선에서 넓고 흐린 회색 얼룩이 되므로 쓰지 않음)
  float ink = terrainLines;
#else
  float ink = max(crease, rim * 0.85) * steep;
#endif
  return ink * fade * uInkStrength;
}
`;

/** 스타일별 공용 uniform (재질을 만들기 전에) */
export function setSableStyle(style: RenderStyle) {
  const spec = STYLE_SPEC[style];
  const anime = spec.defines.includes("SABLE_ANIME");
  sable.uInkColor.value.set(spec.ink);
  sable.uAnimeSat.value = style === "minhwa" ? 1.25 : 1.12;
  // 애니: 경사 꺾임 잉크를 더 많이(사구·바위 꺾임선까지), 먼 곳 명암을 더 평탄하게(대기 원근)
  sable.uInkCrease.value = anime ? 0.026 : 0.045;
  sable.uInkRim.value = anime ? 0.12 : 0.09;
  sable.uFogFlatten.value = anime ? 0.92 : style === "real" ? 0 : style === "watercolor" ? 0.8 : style === "sketch" ? 0.7 : 0.65;
  // 셰이더 잉크는 화면 미분(fwidth)으로 꺾임을 찾으므로 먼 곳에서는 카메라가 움직일 때 지글거림 → 가까운 곳에만
  sable.uInkFade.value.set(anime ? 1800 : 1500, anime ? 5000 : 4500);
}
