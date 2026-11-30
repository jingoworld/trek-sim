import * as THREE from "three";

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
  uInkFade: { value: new THREE.Vector2(2500, 9000) },
  /** 경사 색 정지점: x 완만 끝(°), y 바위 끝(°), z 지층 띠 간격(m), w 정상 고도(m, 위로는 분필색/눈) */
  uSlopeStops: { value: new THREE.Vector4(25, 65, 34, 2850) },
  /** 안개 색조 (하늘 지평선색과 섞음) */
  uFogTint: { value: new THREE.Color(0.85, 0.78, 0.66) },
  /** 안개 색조 비율 */
  uFogTintMix: { value: 0.35 },
  /** 먼 곳 명암 평탄화 (안개 속에서 그림자 띠가 사라져 실루엣만 남음) */
  uFogFlatten: { value: 0.65 },
  /** Sable 애니 스타일: 그림자 띠 붓 해칭 세기 (0 = 끔) */
  uHatch: { value: 0 },
};

/**
 * Sable 애니메이션 스타일의 붓 해칭 (Moebius 식 사선 결): 그림자 띠 안에만, 월드 좌표에 고정된 가는 사선.
 * 면 방향에 따라 투영 평면을 골라(땅 = xz, 벽 = xy/zy) 결이 늘어나지 않게, 멀어지거나 선이 화면에서 너무 촘촘해지면 사라짐.
 * scale = 선 간격 (m): 지형 1.1, 소품 0.35, 캐릭터 0.045
 */
export const SABLE_HATCH = /* glsl */ `
uniform float uHatch;
float sableHatch(vec3 p, vec3 n, float scale){
  vec3 an = abs(n);
  vec2 q = an.y > 0.65 ? p.xz : (an.x > an.z ? p.zy : p.xy);
  float shade = 1.0 - sableLit;
  // 한 방향 사선 결 (선 폭 = 간격의 22 %), 아주 어두운 곳은 교차 결
  float c1 = (q.x + q.y * 0.6) / scale;
  float w1 = fwidth(c1);
  float l1 = 1.0 - smoothstep(0.11, 0.11 + w1 * 1.2, abs(fract(c1) - 0.5));
  float c2 = (q.x * 0.5 - q.y) / (scale * 1.3);
  float w2 = fwidth(c2);
  float l2 = 1.0 - smoothstep(0.09, 0.09 + w2 * 1.2, abs(fract(c2) - 0.5));
  // 선이 화면에서 너무 촘촘해지거나(비스듬한 면·먼 곳) 멀면 사라짐 → 지글거리는 무늬 방지
  float fade = (1.0 - smoothstep(0.22, 0.45, w1)) * (1.0 - smoothstep(scale * 90.0, scale * 220.0, length(cameraPosition - p)));
  return clamp(l1 * shade + l2 * shade * smoothstep(0.7, 1.0, shade) * 0.7, 0.0, 1.0) * fade * uHatch;
}
`;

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
export function setSablePalette(p: SablePaletteSpec, peakAltitude: number) {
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
`;

/** 대기: 하늘 지평선 + 해 쪽 산란, 높이 지수 안개 */
export const SABLE_ATMO = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uHorizon; uniform vec3 uGlow; uniform float uGlowStrength;
uniform float uFogDensity; uniform float uFogFalloff; uniform float uFogBase;
uniform vec3 uFogTint; uniform float uFogTintMix; uniform float uFogFlatten;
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
  float lit = smoothstep( uShadowThreshold - uShadowSoft, uShadowThreshold + uShadowSoft, d );
  lit *= smoothstep( 0.35, 0.65, sableCast );
  sableLit = lit;
  return mix( uShadowTint, vec3( 1.0 ), lit );
}
`;

/** MeshToonMaterial 조각 셰이더에 2단 조명을 넣음 */
export function patchToonFragment(frag: string) {
  const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
    "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow(",
    "sableCast = ( directLight.visible && receiveShadow ) ? getShadow("
  );
  return frag
    .replace("#include <gradientmap_pars_fragment>", SABLE_TOON_PARS + SABLE_HATCH)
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
uniform vec3 uColMeadow; uniform vec3 uColMeadowDry; uniform vec3 uColForest; uniform vec3 uColScrub;
uniform vec3 uColScree; uniform vec3 uColRockA; uniform vec3 uColRockB; uniform vec3 uColBand;
uniform vec3 uColPeak; uniform vec3 uColWall; uniform vec3 uColSnow; uniform vec3 uColDirt;
uniform vec4 uSlopeStops;
float terrainSlopeDeg = 0.0; // 잉크 계산에서 다시 씀
vec3 terrainAlbedo(vec3 p, vec3 n){
  float slopeDeg = degrees(acos(clamp(n.y, 0.0, 1.0)));
  terrainSlopeDeg = slopeDeg;
  float h = p.y;
  float n1 = fbm(p * 0.0025);       // 큰 덩어리 (400 m)
  float n2 = fbm(p * 0.016);        // 중간 띠 (60 m)
  float n3 = vnoise(p * 0.11);      // 작은 얼룩 (9 m)

  // --- 완만 (0~25°): 초지 두 톤. 높을수록 마른 풀(오커)이 늘어남. 노이즈 띠로 나뉜 평평한 색 덩어리
  float dryBias = (h - SCRUB_LINE) / 500.0;
  vec3 col = mix(uColMeadow, uColMeadowDry, aastep(0.55, n2 + dryBias * 0.35 + (n1 - 0.5) * 0.4));
  col *= mix(0.93, 1.0, aastep(0.5, vnoise(p * 0.035))); // 붓자국 같은 큰 얼룩 한 톤
#ifdef TERRAIN_VEG
  // 실제 숲·덤불 분포(OSM 10 m 래스터): 경계는 노이즈로 들쭉날쭉, 안쪽은 두 톤 덩어리
  vec2 vuv = ((p.xz - uVegRect.xy) / 10.0 + 0.5) / uVegRect.zw;
  vec4 veg = texture2D(uVeg, vuv);
  float edge = (n3 - 0.5) * 0.35 + (vnoise(p * 0.05) - 0.5) * 0.25;
  float scrubAmt = aastep(0.5, veg.g + edge) * (1.0 - aastep(SCRUB_LINE + 75.0, h + (n2 - 0.5) * 120.0));
  col = mix(col, uColScrub * mix(0.9, 1.06, aastep(0.5, n3)), scrubAmt);
  float forestAmt = aastep(0.5, veg.r + edge) * (1.0 - aastep(TREE_LINE + 75.0, h + (n2 - 0.5) * 120.0));
  col = mix(col, uColForest * mix(0.86, 1.0, aastep(0.52, n2)), forestAmt);
#else
  float treeLine = (TREE_LINE - 130.0) + n1 * 160.0;
  col = mix(uColForest, col, aastep(treeLine, h));
#endif
  // --- 너덜 (20~30° 사이, 높은 곳에서 넓어짐)
  float screeAmt = aastep(uSlopeStops.x - 6.0, slopeDeg + (h - SCREE_H) / 40.0 + (n2 - 0.5) * 10.0);
  col = mix(col, uColScree * mix(0.92, 1.04, aastep(0.5, n3)), screeAmt);

  // --- 바위 (25~65°): 두 톤 + 지층
  float rockAmt = aastep(uSlopeStops.x, slopeDeg + (n3 - 0.5) * 5.0);
#ifdef GRANITE
  // 화강암: 층리 없음. 큰 얼룩 두 톤 + 세로 균열 줄
  vec3 rock = mix(uColRockA, uColRockB, aastep(0.52, n1 + (n2 - 0.5) * 0.3));
  float crack = aastep(0.78, vnoise(vec3(p.x * 0.09, p.y * 0.008, p.z * 0.09)));
  rock = mix(rock, uColBand, crack * 0.8);
#else
  // 돌로마이트: 불규칙한 수평 지층 띠 (멀어지면 앨리어싱 방지로 흐려짐)
  vec3 rock = mix(uColRockA, uColRockB, aastep(0.55, n1 + (n2 - 0.5) * 0.25));
  float sh = h / uSlopeStops.z + n2 * 1.4 + n1 * 2.0;
  float bandFade = 1.0 - smoothstep(0.08, 0.35, fwidth(sh));
  // 지층은 벽(약 36° 이상)에서만 — 너덜·풀 비탈에 줄무늬가 생기지 않게
  float wallish = aastep(36.0, slopeDeg + (n3 - 0.5) * 6.0);
  float band = aastep(0.74, fract(sh)) * bandFade * wallish;
  rock = mix(rock, uColBand, band);
  // 가는 지층 (7 m)
  float fine = aastep(0.82, fract(h / 7.0 + n3 * 0.6)) * (1.0 - smoothstep(0.1, 0.4, fwidth(h / 7.0)));
  rock = mix(rock, mix(rock, uColBand, 0.45), fine * wallish);
#endif
  // 세로 물자국 (가파른 벽)
  float streak = aastep(0.7, vnoise(vec3(p.x * 0.045, p.y * 0.003, p.z * 0.045))) * aastep(45.0, slopeDeg);
  rock = mix(rock, rock * 0.72, streak);
  col = mix(col, rock, rockAmt);

  // --- 아주 가파름 (>65°) 또는 정상 고도: 분필 흰색 / 짙은 벽
  float extreme = aastep(uSlopeStops.y, slopeDeg + (n2 - 0.5) * 8.0);
  float peak = aastep(uSlopeStops.w, h + (n1 - 0.5) * 120.0) * rockAmt;
  col = mix(col, mix(uColWall, uColPeak, aastep(0.5, n2)), extreme);
  col = mix(col, uColPeak, peak * (1.0 - extreme * 0.5));

#ifdef TERRAIN_ICE
  // 눈·빙하: 래스터 + 노이즈 경계, 아주 가파른 벽은 바위가 드러남
  float iceAmt = aastep(0.5, texture2D(uIce, vuv).r + (n3 - 0.5) * 0.3);
  vec3 snowC = mix(uColSnow, uColSnow * vec3(0.8, 0.9, 1.0), aastep(0.62, n2)); // 푸른 빙하 얼룩
  col = mix(col, snowC, iceAmt * (1.0 - extreme * 0.75));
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
    vec3 dirt = mix(uColDirt, uColDirt * 1.1, aastep(0.5, n3));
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
  vec3 V = cameraPosition - p;
  float dist = length(V);
  V /= dist;
  float curv = length(fwidth(n)) / max(length(fwidth(p)), 1e-3);
  float crease = smoothstep(uInkCrease, uInkCrease * 1.8, curv);
  float rim = 1.0 - smoothstep(uInkRim * 0.5, uInkRim, abs(dot(n, V)));
  float steep = smoothstep(22.0, 32.0, slopeDeg);
  float fade = 1.0 - smoothstep(uInkFade.x, uInkFade.y, dist);
  return max(crease, rim * 0.85) * steep * fade * uInkStrength;
}
`;

/** 스타일별 공용 uniform (재질을 만들기 전에): 애니 = 해칭 켜고 잉크를 굵게 */
export function setSableStyle(anime: boolean) {
  sable.uHatch.value = anime ? 0.85 : 0;
  sable.uInkCrease.value = anime ? 0.034 : 0.045;
  sable.uInkRim.value = anime ? 0.12 : 0.09;
  sable.uInkFade.value.set(anime ? 3500 : 2500, anime ? 11000 : 9000);
}
