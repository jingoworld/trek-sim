import * as THREE from "three";
import { aerialUniforms } from "./aerial";

/**
 * '실사' 스타일(style.ts)의 공용 자원 — v1.3 의 최상급 사실적 렌더링(e6da16c)에서 되살림.
 * - 디테일 텍스처(2D, 512², 이음매 없음): 바위 결·균열·잔디 얼룩. 지형·바위를 가까이서 볼 때 표면 요철과 색 변화
 * - 구름 노이즈(3D, 64³, 이음매 없음): 볼류메트릭 구름 모양(펄린-워리)과 가장자리 침식(워리)
 * - 위성 알베도(Sentinel-2, 10 m): 지형 바닥 색
 * 모두 CPU 에서 한 번만 만들고 모든 재질이 같은 유니폼을 공유한다.
 */

// ---------- 주기(이음매 없는) 노이즈 ----------
function hash2(x: number, y: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function hash3i(x: number, y: number, z: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2246822519) ^ Math.imul(s | 0, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * (3 - 2 * t);
const mod = (a: number, p: number) => ((a % p) + p) % p;

/** 2D 값 노이즈, 주기 p (u,v 는 0~1) */
function vnoise2(u: number, v: number, p: number, seed: number) {
  const x = u * p;
  const y = v * p;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const a = hash2(mod(xi, p), mod(yi, p), seed);
  const b = hash2(mod(xi + 1, p), mod(yi, p), seed);
  const c = hash2(mod(xi, p), mod(yi + 1, p), seed);
  const d = hash2(mod(xi + 1, p), mod(yi + 1, p), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm2(u: number, v: number, p0: number, oct: number, seed: number) {
  let s = 0;
  let a = 0.5;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise2(u, v, p0 << i, seed + i * 17);
    n += a;
    a *= 0.5;
  }
  return s / n;
}
/** 2D 워리: F2 - F1 (균열 선에서 0) */
function worley2Edge(u: number, v: number, p: number, seed: number) {
  const x = u * p;
  const y = v * p;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i;
      const cy = yi + j;
      const px = cx + hash2(mod(cx, p), mod(cy, p), seed);
      const py = cy + hash2(mod(cx, p), mod(cy, p), seed + 1);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) f2 = d;
    }
  return f2 - f1;
}
function vnoise3(x: number, y: number, z: number, p: number, seed: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const fz = fade(z - zi);
  const h = (i: number, j: number, k: number) => hash3i(mod(xi + i, p), mod(yi + j, p), mod(zi + k, p), seed);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), fx), l(h(0, 1, 0), h(1, 1, 0), fx), fy),
    l(l(h(0, 0, 1), h(1, 0, 1), fx), l(h(0, 1, 1), h(1, 1, 1), fx), fy),
    fz
  );
}
/** 3D 워리 F1 (0~1, 점 근처 0) */
function worley3(x: number, y: number, z: number, p: number, seed: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let f1 = 9;
  for (let k = -1; k <= 1; k++)
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = xi + i;
        const cy = yi + j;
        const cz = zi + k;
        const mx = mod(cx, p);
        const my = mod(cy, p);
        const mz = mod(cz, p);
        const dx = cx + hash3i(mx, my, mz, seed) - x;
        const dy = cy + hash3i(mx, my, mz, seed + 1) - y;
        const dz = cz + hash3i(mx, my, mz, seed + 2) - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < f1) f1 = d;
      }
  return Math.min(1, Math.sqrt(f1));
}

// ---------- 디테일 텍스처 ----------
let detailTex: THREE.DataTexture | null = null;
/** RG = 접선 공간 법선 xy, B = 높이(틈 어둡게), A = 다른 얼룩 노이즈 */
export function getDetailTexture() {
  if (detailTex) return detailTex;
  const N = 512;
  const h = new Float32Array(N * N);
  const a2 = new Uint8Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const v = y / N;
      const base = fbm2(u, v, 8, 6, 3);
      const crack = 1 - Math.min(1, worley2Edge(u, v, 10, 9) / 0.07);
      const crack2 = 1 - Math.min(1, worley2Edge(u, v, 23, 11) / 0.05);
      // 능선형 노이즈(풍화된 석회암 결) + 약한 균열 (균열이 강하면 다각형 무늬가 드러남)
      const ridge = 1 - Math.abs(fbm2(u, v, 16, 4, 31) * 2 - 1);
      h[y * N + x] = base * 0.6 + ridge * ridge * 0.25 - crack * 0.1 - crack2 * 0.05 + fbm2(u, v, 64, 2, 21) * 0.14;
      a2[y * N + x] = Math.round(fbm2(u, v, 4, 5, 40) * 255);
    }
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of h) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const data = new Uint8Array(N * N * 4);
  const S = 5.5; // 법선 세기
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const at = (i: number, j: number) => h[mod(j, N) * N + mod(i, N)];
      const dx = (at(x + 1, y) - at(x - 1, y)) * S;
      const dy = (at(x, y + 1) - at(x, y - 1)) * S;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * N + x) * 4;
      data[i] = Math.round((-dx / l) * 127.5 + 127.5);
      data[i + 1] = Math.round((-dy / l) * 127.5 + 127.5);
      data[i + 2] = Math.round(((h[y * N + x] - lo) / (hi - lo)) * 255);
      data[i + 3] = a2[y * N + x];
    }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  detailTex = t;
  return t;
}

// ---------- 구름 3D 노이즈 ----------
let cloudTex: THREE.Data3DTexture | null = null;
/** R = 펄린-워리(뭉게구름 덩어리), G = 워리 fbm(가장자리 침식) */
export function getCloudTexture() {
  if (cloudTex) return cloudTex;
  const N = 64;
  const data = new Uint8Array(N * N * N * 2);
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const v = y / N;
        const w = z / N;
        let pn = 0;
        let amp = 0.5;
        let nn = 0;
        for (let o = 0; o < 4; o++) {
          const p = 4 << o;
          pn += amp * vnoise3(u * p, v * p, w * p, p, 5 + o);
          nn += amp;
          amp *= 0.5;
        }
        pn /= nn;
        const w1 = 1 - worley3(u * 4, v * 4, w * 4, 4, 70);
        const w2 = 1 - worley3(u * 8, v * 8, w * 8, 8, 80);
        const w3 = 1 - worley3(u * 16, v * 16, w * 16, 16, 90);
        const wf = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
        // 펄린을 워리로 다시 매핑 → 둥근 덩어리
        const pw = Math.max(0, Math.min(1, (pn - (1 - wf)) / (1 - (1 - wf)) * 0.5 + pn * 0.5));
        const det = 1 - worley3(u * 12, v * 12, w * 12, 12, 100) * 0.7 - worley3(u * 24, v * 24, w * 24, 24, 110) * 0.3;
        const i = (z * N * N + y * N + x) * 2;
        data[i] = Math.round(Math.max(0, Math.min(1, pw)) * 255);
        data[i + 1] = Math.round(Math.max(0, Math.min(1, det)) * 255);
      }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  cloudTex = t;
  return t;
}

/** 실사 공용 유니폼 (지형·바위·하늘·물이 공유). 위성 사진은 식생 래스터와 같은 격자(10 m/px) → 지형 셰이더의 vuv 로 읽음 */
export const real = {
  uDetail: { value: null as THREE.Texture | null },
  uCloudTex: { value: null as THREE.Data3DTexture | null },
  uSat: { value: null as THREE.Texture | null },
  uCloudCov: { value: 0.35 },
  // v2.28 항공사진 고해상도 타일 (코스 둘레, aerial.ts)
  ...aerialUniforms,
};

export function initRealism(sat: THREE.Texture | null) {
  real.uDetail.value = getDetailTexture();
  real.uCloudTex.value = getCloudTexture();
  real.uSat.value = sat;
}

// ---------- GLSL ----------
/** 구름 층 (m): 7월 오후 돌로미티 뭉게구름 밑면 약 3,600 m */
export const CLOUD_GLSL = /* glsl */ `
uniform highp sampler3D uCloudTex; uniform float uCloudCov;
#ifndef CLOUD_STEPS
#define CLOUD_STEPS 32
#endif
const float CLOUD_B = 3600.0;
const float CLOUD_T = 6000.0;
vec3 cloudWind(){ return vec3(uTime * 9.0, 0.0, uTime * 3.0); }
float cloudBase(vec3 p){
  float hf = clamp((p.y - CLOUD_B) / (CLOUD_T - CLOUD_B), 0.0, 1.0);
  vec2 n = texture(uCloudTex, (p + cloudWind()) / 14000.0).rg;
  // 큰 규모 날씨(어디에 구름이 몰리는지)
  float weather = texture(uCloudTex, vec3((p.xz + cloudWind().xz * 0.5) / 60000.0, 0.37).xzy).r;
  float cov = clamp(uCloudCov + (weather - 0.5) * 0.5, 0.0, 1.0);
  // 뭉게구름: 아래는 평평, 위로 갈수록 좁아짐
  float shape = smoothstep(0.0, 0.08, hf) * (1.0 - smoothstep(0.35 + cov * 0.6, 1.0, hf));
  float d = (n.r * shape - (1.0 - cov)) / max(cov, 0.05);
  return clamp(d, 0.0, 1.0);
}
float cloudDensity(vec3 p){
  float d = cloudBase(p);
  if (d <= 0.0) return 0.0;
  float det = texture(uCloudTex, (p + cloudWind() * 1.4) / 2600.0).g;
  float hf = clamp((p.y - CLOUD_B) / (CLOUD_T - CLOUD_B), 0.0, 1.0);
  d = clamp(d - (1.0 - det) * mix(0.35, 0.18, hf) * (1.0 - d), 0.0, 1.0);
  return d;
}
/** 땅에 지는 구름 그림자 (0 그늘 ~ 1 맑음) */
float cloudShadow(vec3 p){
  if (uSunDir.y < 0.02) return 1.0;
  float t = (4300.0 - p.y) / uSunDir.y;
  vec3 q = p + uSunDir * max(t, 0.0);
  float d = cloudBase(q);
  float d2 = cloudBase(q + uSunDir * 900.0);
  return mix(1.0, 0.32, smoothstep(0.0, 0.35, d + d2));
}
`;

/** 삼면 투영 디테일: 텍스처를 x·y·z 방향으로 투영해 경사 방향에 따라 섞음 (절벽도 늘어지지 않게) */
export const DETAIL_GLSL = /* glsl */ `
uniform sampler2D uDetail;
vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(4.0)); return w / (w.x + w.y + w.z); }
vec4 detailTri(vec3 p, vec3 n, float scale){
  vec3 w = triW(n);
  return texture2D(uDetail, p.zy / scale) * w.x + texture2D(uDetail, p.xz / scale) * w.y + texture2D(uDetail, p.xy / scale) * w.z;
}
vec3 detailNormal(vec3 p, vec3 n, float scale, float strength){
  vec3 w = triW(n);
  vec2 tx = texture2D(uDetail, p.zy / scale).rg * 2.0 - 1.0;
  vec2 ty = texture2D(uDetail, p.xz / scale).rg * 2.0 - 1.0;
  vec2 tz = texture2D(uDetail, p.xy / scale).rg * 2.0 - 1.0;
  vec3 pert = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
  return normalize(n + pert * strength);
}
`;
