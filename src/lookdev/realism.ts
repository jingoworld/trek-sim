import * as THREE from "three";

/**
 * 최상급 '사실적' 화질의 공용 자원.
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

/** 사실적 화질 공용 유니폼 (지형·바위·하늘·물이 공유) */
export const real = {
  uDetail: { value: null as THREE.Texture | null },
  uCloudTex: { value: null as THREE.Data3DTexture | null },
  uSat: { value: null as THREE.Texture | null },
  uSatRect: { value: new THREE.Vector4(0, 0, 1, 1) }, // xy 원점, zw 크기(m)
  uCloudCov: { value: 0.35 },
};

export function initRealism(sat: THREE.Texture | null, satRect: THREE.Vector4 | null) {
  real.uDetail.value = getDetailTexture();
  real.uCloudTex.value = getCloudTexture();
  real.uSat.value = sat;
  if (satRect) real.uSatRect.value.copy(satRect);
}

// ---------- GLSL ----------
/** 구름 층 (m): 7월 오후 돌로미티 뭉게구름 밑면 약 3,600 m */
export const CLOUD_GLSL = /* glsl */ `
uniform highp sampler3D uCloudTex; uniform float uCloudCov;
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

// ---------- 나무 카드 텍스처 (사실적 화질의 가까운 나무) ----------
let treeAtlas: THREE.Texture | null = null;
/**
 * 왼쪽 절반 = 가문비나무(짙은 청록, 처진 가지 층), 오른쪽 절반 = 유럽낙엽송(연두, 성긴 가지).
 * 캔버스에 가지·바늘잎 붓질을 수천 번 그려 만든다 (결정적 난수). 알파 = 잎 모양.
 */
export function getTreeAtlas() {
  if (treeAtlas) return treeAtlas;
  const W = 512;
  const H = 1024;
  const cv = document.createElement("canvas");
  cv.width = W * 2;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const paint = (ox: number, larch: boolean) => {
    const cx = ox + W / 2;
    const top = 20;
    const base = H - 90; // 가장 아래 가지
    const maxW = larch ? W * 0.36 : W * 0.38; // 바늘잎 길이까지 칸 안에 들어오게
    const widthAt = (f: number) => maxW * Math.pow(f, larch ? 0.8 : 0.92) + 6;
    // 수관 안쪽 그늘 (가지 사이로 보이는 어두운 속)
    for (let i = 0; i < 260; i++) {
      const f = 0.08 + rnd() * 0.92;
      const y = top + f * (base - top);
      const w = widthAt(f) * (0.2 + rnd() * 0.55);
      const x = cx + (rnd() * 2 - 1) * w;
      ctx.fillStyle = larch ? `rgba(78,100,45,${0.1 + rnd() * 0.12})` : `rgba(12,28,20,${0.25 + rnd() * 0.25})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 8 + rnd() * 18, 5 + rnd() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 줄기
    ctx.strokeStyle = larch ? "#5a4636" : "#4a3a2e";
    ctx.lineCap = "round";
    for (let y = top; y < H; y += 8) {
      ctx.lineWidth = 3 + ((y - top) / (H - top)) * 13;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + 9);
      ctx.stroke();
    }
    const tiers = larch ? 72 : 78;
    for (let t = 0; t < tiers; t++) {
      const f = Math.min(1, (t + rnd() * 0.8) / (tiers - 1));
      const y = top + f * (base - top);
      for (const side of [-1, 1]) {
        if (rnd() < (larch ? 0.12 : 0.08)) continue; // 빠진 가지 (불규칙)
        const w = widthAt(f) * (0.6 + rnd() * 0.42);
        const droop = larch ? -w * 0.08 + rnd() * w * 0.14 : w * (0.12 + f * 0.3) * (0.7 + rnd() * 0.6);
        const ex = cx + side * w;
        const ey = y + droop;
        ctx.strokeStyle = larch ? "#4d4030" : "#30281f";
        ctx.lineWidth = 1 + f * 2.5;
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.quadraticCurveTo(cx + side * w * 0.5, y + droop * 0.15, ex, ey);
        ctx.stroke();
        // 잔가지마다 바늘잎 다발: 위쪽은 햇빛 받아 밝게, 끝은 새순처럼 밝게
        const n = Math.round(w / (larch ? 3.2 : 3));
        for (let k = 0; k < n; k++) {
          const sPos = 0.12 + (k / n) * 0.92;
          const px = cx + side * w * sPos;
          const py = y + droop * sPos * sPos + (rnd() - 0.5) * (larch ? 8 : 6);
          const lit = Math.min(1, rnd() * 0.8 + sPos * 0.35);
          const g = larch
            ? `rgb(${Math.round(78 + lit * 50)},${Math.round(108 + lit * 45)},${Math.round(48 + lit * 22)})`
            : `rgb(${Math.round(22 + lit * 30)},${Math.round(48 + lit * 44)},${Math.round(36 + lit * 26)})`;
          ctx.strokeStyle = g;
          ctx.lineWidth = larch ? 1.1 : 1.5;
          const len = (larch ? 7 : 8) + rnd() * (larch ? 8 : 7);
          const strokes = larch ? 11 : 5;
          for (let q = 0; q < strokes; q++) {
            // 낙엽송: 짧은 가지에 바늘잎이 둥글게 모여 남 / 가문비: 아래로 처짐
            const a = larch ? rnd() * Math.PI * 2 : (side > 0 ? 0.2 : Math.PI - 0.2) + (rnd() - 0.3) * 1.4 * side;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len * (larch ? 0.8 : 0.6) + (larch ? 0 : len * 0.35));
            ctx.stroke();
          }
        }
      }
    }
  };
  paint(0, false);
  paint(W, true);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  treeAtlas = t;
  return t;
}

/** 십자 카드 3장 (60° 간격). atlasX: 0 = 가문비, 0.5 = 낙엽송. 법선은 줄기에서 바깥·위로 (둥근 수관처럼 비춤) */
export function treeCardGeometry(atlasX: number, width: number) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const dx = Math.cos(a) * width;
    const dz = Math.sin(a) * width;
    const quad: [number, number, number, number, number][] = [
      [-dx, 0, -dz, atlasX, 1],
      [dx, 0, dz, atlasX + 0.5, 1],
      [dx, 1, dz, atlasX + 0.5, 0],
      [-dx, 1, -dz, atlasX, 0],
    ];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z, u, v] = quad[i];
      pos.push(x, y, z);
      uv.push(u, v);
      const l = Math.hypot(x, z);
      const n = new THREE.Vector3(l > 1e-4 ? x / l : 0, 0.65, l > 1e-4 ? z / l : 0).normalize();
      nor.push(n.x, n.y, n.z);
    }
  }
  // 속 원뿔: 위에서 내려다볼 때도 수관이 꽉 차 보이게 (아틀라스의 빽빽한 잎 부분을 입힘)
  const seg = 8;
  const r0 = width * 0.62;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const tri: [number, number, number][] = [
      [Math.cos(a0) * r0, 0.14, Math.sin(a0) * r0],
      [0, 0.97, 0],
      [Math.cos(a1) * r0, 0.14, Math.sin(a1) * r0],
    ];
    tri.forEach(([x, y, z], j) => {
      pos.push(x, y, z);
      const l = Math.hypot(x, z);
      const n = new THREE.Vector3(l > 1e-4 ? x / l : Math.cos((a0 + a1) / 2), 0.6, l > 1e-4 ? z / l : Math.sin((a0 + a1) / 2)).normalize();
      nor.push(n.x, n.y, n.z);
      // 줄기 옆 가지가 빽빽한 띠 (가로 0.3~0.42, 세로 높이에 맞춤)
      uv.push(atlasX + 0.5 * (j === 1 ? 0.37 : j === 0 ? 0.3 : 0.42), 1 - y * 0.92);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
