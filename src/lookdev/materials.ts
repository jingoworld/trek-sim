import * as THREE from "three";

/**
 * 공유 대기(atmosphere) 유니폼. 지형·바위·하늘이 같은 값을 써서 지평선이 이어진다.
 * 값은 Atmosphere 컴포넌트가 매 프레임 프리셋 쪽으로 보간한다.
 */
/** 셰이더 노이즈 겹 수 (화질 'low' 에서 2). 재질을 만들기 전에 정한다 */
let FBM_OCTAVES = 4;
export function setShaderOctaves(n: number) {
  FBM_OCTAVES = n;
}
const octDefine = () => `#define FBM_OCT ${FBM_OCTAVES}\n`;

/** 시야 가림 투명 처리(디더링): 카메라 → 캐릭터 시선 위의 물체를 점무늬로 비운다 */
export const seeThrough = {
  uSeeA: { value: new THREE.Vector3() }, // 카메라
  uSeeB: { value: new THREE.Vector3() }, // 캐릭터 (가슴 높이)
  uSeeOn: { value: 0 },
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
#ifdef TERRAIN_VEG
uniform sampler2D uVeg; uniform vec4 uVegRect; // xy = 원점, zw = 텍스처 크기(px)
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
  vec3 rock   = srgb(0.83, 0.79, 0.71);

  // 돌로미아 석회암 지층: 불규칙한 수평 띠. 멀어지면(픽셀당 띠가 촘촘하면) 흐려져 줄무늬 앨리어싱 방지
  float sh = h / 34.0 + n2 * 1.4 + n1 * 2.0;
  float band = fract(sh);
  float bandFade = 1.0 - smoothstep(0.08, 0.35, fwidth(sh));
  rock *= mix(1.0, mix(0.86, 1.03, smoothstep(0.18, 0.26, band)), bandFade);
  float fine = fract(h / 7.0 + n3);
  rock *= mix(1.0, mix(0.95, 1.0, step(0.3, fine)), (1.0 - smoothstep(0.1, 0.4, fwidth(h / 7.0))));
  rock = mix(rock, rock * srgb(0.93, 0.87, 0.78), smoothstep(0.4, 0.75, n1));
  // 검은 물자국 (수직 줄무늬)
  float streak = vnoise(vec3(p.x * 0.045, p.y * 0.003, p.z * 0.045));
  rock = mix(rock, rock * 0.58, smoothstep(0.62, 0.8, streak) * smoothstep(0.55, 0.9, slope));

  float treeLine = 2020.0 + n1 * 160.0;
  vec3 col = meadow;
#ifdef TERRAIN_VEG
  // 실제 숲·눈잣나무 분포(OSM). 10 m 격자 경계는 노이즈로 들쭉날쭉하게
  vec2 vuv = ((p.xz - uVegRect.xy) / 10.0 + 0.5) / uVegRect.zw;
  vec4 veg = texture2D(uVeg, vuv);
  float edge = (n3 - 0.5) * 0.35 + (vnoise(p * 0.05) - 0.5) * 0.25;
  float mugoAmt = smoothstep(0.4, 0.6, veg.g + edge) * (1.0 - smoothstep(2300.0, 2450.0, h));
  col = mix(col, mugo * mix(0.85, 1.08, n3), mugoAmt);
  float forestAmt = smoothstep(0.4, 0.6, veg.r + edge) * (1.0 - smoothstep(2150.0, 2300.0, h));
  col = mix(col, forest * mix(0.85, 1.1, n2), forestAmt);
#else
  // 눈잣나무(무고소나무) 군락
  float mugoAmt = smoothstep(0.52, 0.6, n2 + 0.25 * (1.0 - smoothstep(2050.0, 2350.0, h)) - 0.12);
  col = mix(col, mugo, mugoAmt * (1.0 - smoothstep(2250.0, 2380.0, h)));
  col = mix(forest, col, smoothstep(treeLine - 25.0, treeLine + 25.0, h));
#endif
  // 너덜: 경사 + 고도
  float screeAmt = smoothstep(0.16, 0.26, slope + (h - 2300.0) / 800.0 + (n2 - 0.5) * 0.3);
  col = mix(col, scree, screeAmt);
  // 암벽
  float rockAmt = smoothstep(0.44, 0.52, slope + (n3 - 0.5) * 0.1);
  col = mix(col, rock, rockAmt);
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
    vec3 dirt = mix(srgb(0.70, 0.62, 0.50), srgb(0.80, 0.74, 0.63), n3);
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
  }
) {
  Object.assign(shader.uniforms, atmo, seeThrough);
  if (opts.nearRect) shader.uniforms.uNearRect = { value: opts.nearRect };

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
    TERRAIN_ALBEDO +
    shader.fragmentShader;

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
}

export function makeTerrainMaterial(
  far: boolean,
  nearRect: THREE.Vector4,
  trails?: { tex: THREE.Texture; rect: THREE.Vector4; veg?: VegTex },
  corridor = false
) {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradientMap() });
  // 혹시 카메라가 지면 아래로 가도 투명하게 뚫려 보이지 않도록 양면으로 그림 (그림자는 앞면 기준)
  if (!far) {
    m.side = THREE.DoubleSide;
    m.shadowSide = THREE.FrontSide;
  }
  if (trails) m.defines = corridor ? { TERRAIN_TRAILS: "", CORRIDOR_MESH: "" } : { TERRAIN_TRAILS: "" };
  if (trails?.veg) m.defines = { ...m.defines, TERRAIN_VEG: "" };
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
      }
    }
    injectAtmosphere(s, { terrain: true, far, nearRect });
  };
  m.customProgramCacheKey = () =>
    (far ? "terrain-far" : corridor ? "terrain-corridor" : "terrain-near") + (trails?.veg ? "-veg" : "") + FBM_OCTAVES;
  return m;
}

/** 단색 툰 재질(건물 등). color 는 sRGB 0~1 */
export function makeFlatMaterial(r: number, g: number, b: number, key: string, noSeeThrough = false) {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradientMap() });
  m.onBeforeCompile = (s) =>
    injectAtmosphere(s, { albedo: `srgb(${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)})`, noSeeThrough });
  m.customProgramCacheKey = () => "flat-" + key + (noSeeThrough ? "-ns" : "") + FBM_OCTAVES;
  return m;
}

/** 코스 흙길 리본: 정점 색 r = 가로 위치(0 가장자리 ~ 1 중앙), g = 코스 진행 거리/100 */
export function makeTrailMaterial() {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradientMap(), vertexColors: true });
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
      albedo: `mix(
          mix(srgb(0.50, 0.45, 0.34), srgb(0.78, 0.70, 0.56), smoothstep(0.15, 0.55, across))
            * mix(0.88, 1.06, vnoise(vWPos * 0.6)),
          srgb(0.62, 0.60, 0.56),
          smoothstep(0.82, 0.9, hash3(floor(vWPos * 2.2))) * smoothstep(0.3, 0.6, across))`,
    });
  m.customProgramCacheKey = () => "trail" + FBM_OCTAVES;
  return m;
}

export function makeRockMaterial() {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradientMap() });
  m.onBeforeCompile = (s) =>
    injectAtmosphere(s, {
      albedo: "srgb(0.78,0.75,0.68) * mix(0.8, 1.05, hash3(floor(vWPos * 0.3)))",
    });
  m.customProgramCacheKey = () => "rock" + FBM_OCTAVES;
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
