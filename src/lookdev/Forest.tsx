"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial } from "./materials";
import type { TreeSpec } from "./quality";
import { getRegion } from "./region";
import { terrainHeight, type TerrainData } from "./terrainData";

/**
 * 숲 (상급 이상). 실제 숲·눈잣나무 분포(OSM, veg.png)를 따라 카메라 둘레 200 m 구역 단위로 나무를 심는다.
 *
 * 돌로미티 동부 수종을 고도로 나눔 (북부 석회암 알프스 일반적 분포):
 * - 가문비나무(Picea abies): 약 1,800 m 아래 주력. 짙은 청록, 좁고 뾰족한 원뿔, 25~35 m
 * - 유럽낙엽송(Larix decidua): 1,600 m 위로 섞이고 수목한계(약 2,100~2,200 m)까지. 7월엔 밝은 연두, 성긴 원뿔
 * - 눈잣나무(무고소나무, Pinus mugo): 덤불(scrub) 구역, 2,400 m 정도까지. 1~3 m 높이로 낮게 엉킨 덤불
 * 숲 바닥 색은 지형 셰이더가 같은 래스터로 칠하므로 멀리서도 숲 경계가 맞는다.
 *
 * 파타고니아 엘 찰텐(region.ts forest.kind = "lenga"): 렝가(Nothofagus pumilio) 단일 수종 낙엽활엽수림
 * - 골짜기(400~700 m): 둥글고 넓은 수관, 12~22 m
 * - 위로 갈수록 작아지고, 수목한계(약 1,000 m, OSM 숲 고도 95~99 백분위) 바로 아래는 1~3 m 로 땅에 붙은 관목형(krummholz)
 * - 수목한계가 뚜렷하게 끊김 (점점이 흩어진 나무가 거의 없음)
 * 같은 칸 번호(0, 1, 2)를 큰 렝가 / 작은 렝가 / 관목형 렝가로 쓴다.
 */

const TILE = 200; // m

/**
 * 낙엽이 떨어질 활엽수 (v2.39, 한국 단풍): 가까운 구역(near)의 큰·작은 활엽수 [x, 밑동 y, z, 높이] × n.
 * korea/KoreaScene 의 떨어지는 잎이 이 나무들 수관 아래에서만 떨어지게 읽는다. ver 는 다시 채울 때마다 증가
 */
export const leafTrees = { data: new Float32Array(0), n: 0, ver: 0 };
const SPRUCE = 0;
const LARCH = 1;
const MUGO = 2;

/** 세로로 쌓은 원뿔들 + 줄기 (높이 1 기준, 정점 색) */
function conifer(tiers: [number, number, number][], seg: number, foliage: THREE.Color, trunk: boolean, twist = 0) {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, c: THREE.Color, dark = 0) => {
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const pos = g.attributes.position;
    for (let i = 0; i < n; i++) {
      // 아래쪽 가지는 조금 어둡게 (셀 셰이딩 위에 한 톤 더)
      const k = 1 - dark * (1 - THREE.MathUtils.clamp(pos.getY(i), 0, 1));
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  };
  if (trunk) {
    const t = new THREE.CylinderGeometry(0.018, 0.03, 0.4, 5, 1, true).toNonIndexed();
    t.translate(0, 0.12, 0);
    parts.push(paint(t, new THREE.Color().setRGB(0.24, 0.17, 0.12, THREE.SRGBColorSpace)));
  }
  tiers.forEach(([r, y0, y1], i) => {
    const c = new THREE.ConeGeometry(r, y1 - y0, seg, 1, false).toNonIndexed();
    c.rotateY(i * twist);
    c.translate(0, (y0 + y1) / 2, 0);
    parts.push(paint(c, foliage, 0.35));
  });
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

/** 눈잣나무 덤불: 납작한 바위 같은 덩어리 2~3개 (폭 1 기준) */
function mugoGeo(detail: boolean) {
  const c = new THREE.Color().setRGB(0.19, 0.3, 0.16, THREE.SRGBColorSpace);
  const lumps: [number, number, number, number][] = detail
    ? [
        [0, 0.18, 0, 0.5],
        [0.32, 0.12, 0.18, 0.36],
        [-0.28, 0.1, -0.2, 0.34],
      ]
    : [[0, 0.15, 0, 0.55]];
  const parts = lumps.map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1, 0.55, 1);
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  });
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

/** 렝가: 줄기 + 둥글게 뭉친 수관 덩어리 (높이 1 기준, 정점 색) */
function broadleaf(foliage: THREE.Color, lumps: [number, number, number, number][], trunkTop: number) {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, c: THREE.Color, dark = 0) => {
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const pos = g.attributes.position;
    for (let i = 0; i < n; i++) {
      const k = 1 - dark * (1 - THREE.MathUtils.clamp((pos.getY(i) - 0.3) / 0.7, 0, 1));
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  };
  const t = new THREE.CylinderGeometry(0.02, 0.035, trunkTop, 5, 1, true).toNonIndexed();
  t.translate(0, trunkTop / 2, 0);
  parts.push(paint(t, new THREE.Color().setRGB(0.3, 0.24, 0.2, THREE.SRGBColorSpace)));
  for (const [x, y, z, r] of lumps) {
    const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed();
    g.scale(1, 0.8, 1);
    g.translate(x, y, z);
    parts.push(paint(g, foliage, 0.3));
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  // 수관을 하나의 둥근 덩어리처럼 비춤
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  for (let i = 30; i < pos.count; i++) {
    const v = new THREE.Vector3(pos.getX(i), (pos.getY(i) - 0.65) * 1.2, pos.getZ(i)).normalize();
    const f = new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)).lerp(v, 0.65).normalize();
    nor.setXYZ(i, f.x, f.y, f.z);
  }
  return g;
}

function lengaGeometries() {
  // 1월 렝가 잎: 짙지 않은 초록 (가문비보다 밝고 노란 기), 관목형은 조금 더 어둡게
  const leaf = new THREE.Color().setRGB(0.26, 0.4, 0.18, THREE.SRGBColorSpace);
  const leaf2 = new THREE.Color().setRGB(0.3, 0.42, 0.17, THREE.SRGBColorSpace);
  const krumm = new THREE.Color().setRGB(0.22, 0.33, 0.15, THREE.SRGBColorSpace);
  const tall: [number, number, number, number][] = [
    [0, 0.72, 0, 0.27], [0.17, 0.6, 0.06, 0.2], [-0.15, 0.62, -0.08, 0.21], [0.04, 0.55, -0.18, 0.18], [-0.05, 0.86, 0.06, 0.18],
  ];
  const small: [number, number, number, number][] = [[0, 0.62, 0, 0.32], [0.18, 0.5, 0.1, 0.22], [-0.16, 0.52, -0.1, 0.22]];
  const far = (c: THREE.Color) => broadleaf(c, [[0, 0.66, 0, 0.33]], 0.4);
  const k = mugoGeo(true);
  const kc = k.attributes.color;
  for (let i = 0; i < kc.count; i++) kc.setXYZ(i, krumm.r, krumm.g, krumm.b);
  const kf = mugoGeo(false);
  const kfc = kf.attributes.color;
  for (let i = 0; i < kfc.count; i++) kfc.setXYZ(i, krumm.r, krumm.g, krumm.b);
  return { near: [broadleaf(leaf, tall, 0.5), broadleaf(leaf2, small, 0.4), k], far: [far(leaf), far(leaf2), kf] };
}

/**
 * 한국 산 (v2.39, forest.kind = "korean"): 북한산 같은 중부 온대림
 * - 0: 큰 활엽수(신갈·굴참나무·당단풍·생강나무 등) 10~16 m — 잎은 흰색으로 두고 인스턴스 색으로 가을 단풍(빨강·주황·노랑·갈색)
 * - 1: 소나무(적송) 8~14 m — 위가 납작하고 성긴 수관, 능선·바위 둘레에 많음
 * - 2: 작은 활엽수·관목(철쭉·진달래·어린 참나무) 3~6 m
 */
function koreanGeometries() {
  const white = new THREE.Color(0.96, 0.96, 0.96);
  const pine = new THREE.Color().setRGB(0.2, 0.32, 0.17, THREE.SRGBColorSpace);
  const tall: [number, number, number, number][] = [
    [0, 0.7, 0, 0.26], [0.18, 0.6, 0.07, 0.19], [-0.16, 0.62, -0.08, 0.2], [0.05, 0.54, -0.18, 0.17], [-0.04, 0.84, 0.05, 0.17],
  ];
  const pineL: [number, number, number, number][] = [[0, 0.86, 0, 0.27], [0.22, 0.76, 0.06, 0.17], [-0.2, 0.78, -0.07, 0.18], [0.05, 0.7, 0.2, 0.14]];
  const small: [number, number, number, number][] = [[0, 0.55, 0, 0.34], [0.2, 0.45, 0.1, 0.24], [-0.18, 0.47, -0.1, 0.24]];
  const flatten = (g: THREE.BufferGeometry, y0: number) => {
    // 소나무 수관은 위아래로 납작하게
    const p = g.attributes.position;
    for (let i = 30; i < p.count; i++) p.setY(i, y0 + (p.getY(i) - y0) * 0.6);
    g.computeVertexNormals();
    return g;
  };
  return {
    near: [broadleaf(white, tall, 0.5), flatten(broadleaf(pine, pineL, 0.74), 0.8), broadleaf(white, small, 0.3)],
    far: [broadleaf(white, [[0, 0.64, 0, 0.34]], 0.4), flatten(broadleaf(pine, [[0, 0.82, 0, 0.3]], 0.7), 0.8), broadleaf(white, [[0, 0.52, 0, 0.38]], 0.25)],
  };
}

/** 가을 단풍 색 (sRGB, 인스턴스 색): 당단풍 빨강 · 신나무 주황 · 생강나무 노랑 · 참나무 갈색 · 아직 푸른 잎 */
const AUTUMN: [number, number, number, number][] = [
  // 비율, r, g, b
  [0.2, 0.78, 0.2, 0.12],
  [0.18, 0.9, 0.42, 0.12],
  [0.17, 0.92, 0.7, 0.2],
  [0.33, 0.62, 0.4, 0.2],
  [0.12, 0.5, 0.56, 0.24],
];
function autumnColor(r: number, out: THREE.Color) {
  let acc = 0;
  for (const [w, cr, cg, cb] of AUTUMN) {
    acc += w;
    if (r <= acc) return out.setRGB(cr, cg, cb, THREE.SRGBColorSpace);
  }
  return out.setRGB(0.62, 0.4, 0.2, THREE.SRGBColorSpace);
}

function treeGeometries() {
  if (getRegion().forest.kind === "lenga") return lengaGeometries();
  if (getRegion().forest.kind === "korean") return koreanGeometries();
  const spruceC = new THREE.Color().setRGB(0.12, 0.24, 0.17, THREE.SRGBColorSpace);
  const larchC = new THREE.Color().setRGB(0.36, 0.5, 0.24, THREE.SRGBColorSpace);
  const near = [
    conifer([[0.21, 0.1, 0.5], [0.17, 0.3, 0.72], [0.12, 0.52, 0.9], [0.07, 0.72, 1.0]], 7, spruceC, true, 0.4),
    conifer([[0.19, 0.16, 0.56], [0.14, 0.42, 0.82], [0.08, 0.66, 1.0]], 6, larchC, true, 0.5),
  ];
  return {
    near: [...near, mugoGeo(true)],
    far: [
      conifer([[0.2, 0.08, 1.0]], 6, spruceC, false),
      conifer([[0.18, 0.12, 1.0]], 5, larchC, false),
      mugoGeo(false),
    ],
  };
}

// 결정적 난수 (구역마다 같은 나무)
function hash(a: number, b: number, c: number) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 구역 하나의 나무 목록: [x, y, z, 크기, 회전, 수종, 색 변화] × n */
interface TileTrees {
  data: Float32Array;
  n: number;
}

export default function Forest({ data, spec }: { data: TerrainData; spec: TreeSpec }) {
  const veg = data.veg!;
  const geos = useMemo(() => treeGeometries(), []);
  const mat = useMemo(() => {
    // 2단 셀 셰이딩 + 정점 색 (수종별 평평한 색, 아래 가지는 한 톤 어둡게)
    const m = makeFlatMaterial(1, 1, 1, "tree", false, { albedo: "vec3(1.0)", tree: true });
    m.vertexColors = true;
    return m;
  }, []);
  useEffect(
    () => () => {
      [...geos.near, ...geos.far].forEach((g) => g.dispose());
      mat.dispose();
    },
    [geos, mat]
  );

  // 인스턴스 메시 묶음: (가까이/멀리) × 수종 × 방위 구역(6). 구역마다 경계구를 계산해 화면 밖은 통째로 안 그림
  const group = useRef<THREE.Group>(null);
  const pool = useRef(new Map<string, THREE.InstancedMesh>());
  useEffect(() => {
    const p = pool.current;
    return () => {
      p.forEach((m) => m.dispose());
      p.clear();
    };
  }, [geos, mat]);

  // ---- 심을 수 있는 자리 판정 ----
  const site = useMemo(() => {
    const g = data.near.grid;
    const tr = data.features.trailsRaster;
    const W = veg.width;
    const H = veg.height;
    const px = veg.px;
    /** 식생 래스터 쌍선형 보간 (채널 0 = 숲, 1 = 덤불, 2 = NDVI) 0~1 */
    const vegAt = (x: number, z: number, ch: number) => {
      const fx = (x - g.x0) / veg.res;
      const fz = (z - g.z0) / veg.res;
      const c = Math.floor(fx);
      const r = Math.floor(fz);
      if (c < 0 || r < 0 || c >= W - 1 || r >= H - 1) return 0;
      const tx = fx - c;
      const tz = fz - r;
      const i = (r * W + c) * 4 + ch;
      const a = px[i] + (px[i + 4] - px[i]) * tx;
      const b = px[i + W * 4] + (px[i + W * 4 + 4] - px[i + W * 4]) * tx;
      return (a + (b - a) * tz) / 255;
    };
    const trailAt = (x: number, z: number) => {
      const c = Math.round((x - tr.x0) / tr.res);
      const r = Math.round((z - tr.z0) / tr.res);
      if (c < 0 || r < 0 || c >= tr.width || r >= tr.height) return 0;
      return data.trailMask[r * tr.width + c];
    };
    // 길 옆 4 m 까지는 비움 (등산로가 나무에 묻히지 않게)
    const nearTrail = (x: number, z: number) =>
      trailAt(x, z) > 25 || trailAt(x + 4, z) > 25 || trailAt(x - 4, z) > 25 || trailAt(x, z + 4) > 25 || trailAt(x, z - 4) > 25;
    // 건물 둘레 비움 (50 m 버킷)
    const bucket = new Map<string, { x: number; z: number; r: number }[]>();
    for (const b of data.features.buildings) {
      const k = `${Math.floor(b.x / 50)},${Math.floor(b.z / 50)}`;
      if (!bucket.has(k)) bucket.set(k, []);
      bucket.get(k)!.push({ x: b.x, z: b.z, r: Math.hypot(b.length, b.width) / 2 + 5 });
    }
    const nearBuilding = (x: number, z: number) => {
      const cx = Math.floor(x / 50);
      const cz = Math.floor(z / 50);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const b of bucket.get(`${cx + i},${cz + j}`) ?? []) if ((b.x - x) ** 2 + (b.z - z) ** 2 < b.r * b.r) return true;
      return false;
    };
    const lakes = (data.features.lakes ?? []).map((l) => {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of l.ring) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      return { ring: l.ring, x0: x0 - 6, x1: x1 + 6, z0: z0 - 6, z1: z1 + 6 };
    });
    const inLake = (x: number, z: number) => {
      for (const l of lakes) {
        if (x < l.x0 || x > l.x1 || z < l.z0 || z > l.z1) continue;
        let inside = false;
        const R = l.ring;
        for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
          const [xi, zi] = R[i];
          const [xj, zj] = R[j];
          if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
        }
        if (inside) return true;
      }
      return false;
    };
    const hgt = (x: number, z: number) => terrainHeight(data, x, z);
    // 화강암 바위산 덩어리(울산바위, v2.47) 위·절벽에는 나무 없음
    const ms = getRegion().korea?.massif;
    const mA = ms && data.landmarks.find((l) => l.name === ms.a);
    const mB = ms && data.landmarks.find((l) => l.name === ms.b);
    const onMassif = (x: number, z: number) => {
      if (!ms || !mA || !mB) return false;
      const vx = mB.x - mA.x;
      const vz = mB.z - mA.z;
      const t = THREE.MathUtils.clamp(((x - mA.x) * vx + (z - mA.z) * vz) / (vx * vx + vz * vz), -0.08, 1.08);
      return Math.hypot(x - (mA.x + vx * t), z - (mA.z + vz * t)) < 120;
    };
    return { vegAt, nearTrail, nearBuilding, inLake, hgt, onMassif };
  }, [data, veg]);

  /** 구역 생성. sparse: 먼 구역은 나무를 성기게(대신 조금 크게) */
  const makeTile = useMemo(
    () => (tx: number, tz: number, sparse: boolean): TileTrees => {
      const out: number[] = [];
      const { kind, treeLine } = getRegion().forest;
      const lenga = kind === "lenga";
      const korean = kind === "korean";
      const step = (sparse ? 10.5 : 7) / Math.sqrt(spec.density * (getRegion().forest.density ?? 1)); // 숲이 넓은 지역은 지역 배율로 성기게 (삼각형 예산)
      const n = Math.floor(TILE / step);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const r1 = hash(tx * 97 + i, tz * 89 + j, 1);
          const r2 = hash(tx * 97 + i, tz * 89 + j, 2);
          const x = tx * TILE + (i + 0.15 + r1 * 0.7) * step;
          const z = tz * TILE + (j + 0.15 + r2 * 0.7) * step;
          const forest = site.vegAt(x, z, 0);
          const scrub = site.vegAt(x, z, 1);
          if (forest < 0.3 && scrub < 0.3) continue;
          const y = site.hgt(x, z);
          // 숲 속 빈터·밀도 차 (100 m 규모 얼룩)
          const patch = hash(Math.floor(x / 90), Math.floor(z / 90), 7) * 0.5 + hash(Math.floor(x / 37), Math.floor(z / 37), 8) * 0.5;
          const r3 = hash(tx * 97 + i, tz * 89 + j, 3);
          let species = -1;
          if (korean && forest >= 0.3) {
            // 한국 산: 높고 가파른 능선일수록 소나무, 그 밖엔 활엽수(큰 나무 70 % · 작은 나무 30 %).
            // v2.46: 지역 수목한계(설악 1,650 · 한라 1,750 · 지리 1,880 m) 위는 나무 없음, 그 아래 200 m 는 바람에 키 작은 관목·눈잣나무 같은 나무만
            const line = treeLine + (patch - 0.5) * 80;
            const altK = THREE.MathUtils.clamp((line - y) / 80, 0, 1);
            if (r3 < forest * altK * (0.72 + patch * 0.35)) {
              const r4 = hash(tx * 97 + i, tz * 89 + j, 4);
              const pineP = THREE.MathUtils.clamp(0.18 + (y - 250) / 1200, 0.18, 0.5);
              species = y > line - 200 ? (r4 < 0.3 ? LARCH : MUGO) : r4 < pineP ? LARCH : r4 < pineP + (1 - pineP) * 0.3 ? MUGO : SPRUCE;
            }
          } else if (lenga && forest >= 0.3) {
            // 렝가: 수목한계 바로 아래 90 m 는 관목형, 그 아래는 큰·작은 렝가. 한계는 뚜렷하게 끊김
            const line = treeLine + (patch - 0.5) * 120;
            const altK = THREE.MathUtils.clamp((line + 30 - y) / 60, 0, 1);
            if (r3 < forest * altK * (0.8 + patch * 0.3)) {
              if (y > line - 90) species = MUGO;
              else species = hash(tx * 97 + i, tz * 89 + j, 4) < THREE.MathUtils.clamp((y - (line - 450)) / 400, 0.15, 0.8) ? LARCH : SPRUCE;
            }
          } else if (forest >= 0.3) {
            // 수목한계: 2,050 m 부터 성기다가 2,250 m 에서 끝 (구역마다 조금씩 다르게)
            const line = treeLine + (patch - 0.5) * 160; // 돌로미티 2,150 m (다른 alpine 지역은 그 지역 수목한계 기준)
            const altK = THREE.MathUtils.clamp((line + 100 - y) / 200, 0, 1);
            if (r3 < forest * altK * (0.72 + patch * 0.35)) {
              // 고도가 높을수록 낙엽송 비율 증가
              const larchP = THREE.MathUtils.clamp((y - (treeLine - 600)) / 500, 0.12, 0.85);
              species = hash(tx * 97 + i, tz * 89 + j, 4) < larchP ? LARCH : SPRUCE;
            }
          }
          if (species < 0 && !korean && scrub >= 0.3 && y < (lenga ? treeLine + 150 : treeLine + 270) && r3 < scrub * 0.85) species = MUGO;
          if (species < 0) continue;
          // 절벽엔 나무가 없음
          const sl = Math.hypot(site.hgt(x + 3, z) - site.hgt(x - 3, z), site.hgt(x, z + 3) - site.hgt(x, z - 3)) / 6;
          if (sl > (korean ? 1.0 : species === MUGO ? 1.0 : 1.25)) continue;
          if (site.nearTrail(x, z) || site.nearBuilding(x, z) || site.inLake(x, z) || site.onMassif(x, z)) continue;
          const r5 = hash(tx * 97 + i, tz * 89 + j, 5);
          let size: number;
          if (korean) {
            // 수목한계 가까이(200 m 안)는 키가 줄어듦 (아고산 관목대)
            const sub = THREE.MathUtils.clamp((treeLine - y) / 200, 0.35, 1);
            size = (species === SPRUCE ? 10 + r5 * 6 : species === LARCH ? 8 + r5 * 6 : 3 + r5 * 3) * sub * (sparse ? 1.12 : 1);
          }
          else if (species === MUGO) size = 2.6 + r5 * 3.2; // 덤불 폭 m
          else if (lenga) {
            // 렝가: 골짜기 12~22 m, 수목한계로 갈수록 작아짐 (작은 렝가는 그 60%)
            const altShrink = THREE.MathUtils.clamp((treeLine - y) / 450, 0.3, 1);
            size = (12 + r5 * 10) * altShrink * (species === LARCH ? 0.6 : 1) * (sparse ? 1.12 : 1);
          } else {
            // 높은 곳일수록 작고 듬성듬성 (수목한계 근처 10~15 m)
            const altShrink = THREE.MathUtils.clamp((treeLine + 100 - y) / 500, 0.45, 1);
            size = (species === SPRUCE ? 20 + r5 * 14 : 17 + r5 * 13) * altShrink * (sparse ? 1.12 : 1);
          }
          out.push(x, y, z, size, hash(tx * 97 + i, tz * 89 + j, 6) * Math.PI * 2, species, 0.82 + r1 * 0.3);
        }
      return { data: new Float32Array(out), n: out.length / 7 };
    },
    [site, spec]
  );

  const cache = useRef(new Map<string, TileTrees>());
  useEffect(() => {
    const c = cache.current;
    return () => c.clear();
  }, [makeTile]);
  const last = useRef({ x: Infinity, z: Infinity });
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  const col = useMemo(() => new THREE.Color(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useFrame(({ camera, gl }) => {
    const grp = group.current;
    if (!grp) return;
    const cx = camera.position.x;
    const cz = camera.position.z;
    // 카메라가 구역 절반 이상 움직였을 때만 다시 채움
    if (Math.hypot(cx - last.current.x, cz - last.current.z) < TILE * 0.5) return;
    last.current = { x: cx, z: cz };
    const g = data.near.grid;
    const korean = getRegion().forest.kind === "korean";
    const autumn = !!getRegion().korea?.autumn;
    const xmax = g.x0 + (g.width - 1) * g.cell;
    const zmax = g.z0 + (g.height - 1) * g.cell;
    const t0x = Math.floor((cx - spec.far) / TILE);
    const t1x = Math.floor((cx + spec.far) / TILE);
    const t0z = Math.floor((cz - spec.far) / TILE);
    const t1z = Math.floor((cz + spec.far) / TILE);
    // 1) 보이는 구역 목록과 묶음별 개수
    const tiles: { t: TileTrees; near: boolean; sector: number }[] = [];
    const counts = new Map<string, number>();
    const keep = new Set<string>();
    for (let tx = t0x; tx <= t1x; tx++)
      for (let tz = t0z; tz <= t1z; tz++) {
        const mx = (tx + 0.5) * TILE;
        const mz = (tz + 0.5) * TILE;
        if (mx < g.x0 - TILE || mz < g.z0 - TILE || mx > xmax + TILE || mz > zmax + TILE) continue;
        const d = Math.hypot(mx - cx, mz - cz);
        if (d > spec.far + TILE * 0.7) continue;
        const sparse = d > Math.max(spec.near * 2.2, spec.far * 0.55);
        const key = `${tx},${tz},${sparse ? 1 : 0}`;
        keep.add(key);
        let t = cache.current.get(key);
        if (!t) {
          t = makeTile(tx, tz, sparse);
          cache.current.set(key, t);
        }
        if (t.n === 0) continue;
        const near = d < spec.near + TILE * 0.5;
        // 방위 5구역 + 가운데(300 m 안) — 구역이 적을수록 그리기 호출이 줄고(드로콜 예산), 화면 밖 구역은 통째로 안 그림
        const sector = d < 300 ? 5 : (Math.floor(((Math.atan2(mz - cz, mx - cx) + Math.PI) / (Math.PI * 2)) * 5) % 5);
        tiles.push({ t, near, sector });
        for (let k = 0; k < t.n; k++) {
          const id = `${near ? "n" : "f"}${t.data[k * 7 + 5]}-${sector}`;
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
      }
    // 멀어진 구역은 캐시에서 버림 (메모리)
    if (cache.current.size > keep.size * 2) for (const k of cache.current.keys()) if (!keep.has(k)) cache.current.delete(k);
    // 2) 묶음 메시 준비 (모자라면 1.3배로 새로 만듦)
    const used = new Map<string, number>();
    for (const [id, n] of counts) {
      let m = pool.current.get(id);
      if (!m || m.instanceMatrix.count < n) {
        if (m) {
          grp.remove(m);
          m.dispose();
        }
        const near = id[0] === "n";
        const sp = +id[1];
        m = new THREE.InstancedMesh((near ? geos.near : geos.far)[sp], mat, Math.ceil(n * 1.3) + 32);
        m.castShadow = near;
        m.receiveShadow = true;
        m.setColorAt(0, col.setRGB(1, 1, 1));
        pool.current.set(id, m);
        grp.add(m);
      }
      used.set(id, 0);
    }
    // 3) 채우기
    const leaf: number[] = [];
    for (const { t, near, sector } of tiles)
      for (let k = 0; k < t.n; k++) {
        const o = k * 7;
        const sp = t.data[o + 5];
        const id = `${near ? "n" : "f"}${sp}-${sector}`;
        const mesh = pool.current.get(id)!;
        const i = used.get(id)!;
        used.set(id, i + 1);
        const size = t.data[o + 3];
        if (korean && near && sp !== LARCH) leaf.push(t.data[o], t.data[o + 1], t.data[o + 2], size);
        const cv = t.data[o + 6];
        q.setFromAxisAngle(up, t.data[o + 4]);
        if (korean) s.set(size * (0.85 + (cv - 0.82) * 0.6), size, size * (0.85 + (cv - 0.82) * 0.6));
        else if (sp === MUGO) s.set(size, size * 0.55, size * (0.75 + (cv - 0.82) * 1.2));
        else s.set(size * (0.85 + (cv - 0.82) * 0.6), size, size * (0.85 + (cv - 0.82) * 0.6));
        // 줄기 밑동을 경사면 아래쪽까지 묻히게 조금 내림
        v.set(t.data[o], t.data[o + 1] - (sp === MUGO && !korean ? 0.3 : 0.6), t.data[o + 2]);
        m4.compose(v, q, s);
        mesh.setMatrixAt(i, m4);
        if (korean && sp !== LARCH && autumn) {
          // 가을 단풍: 나무마다 수종 색 (같은 자리는 늘 같은 색), 밝기는 cv 로 조금씩
          autumnColor(hash(Math.round(t.data[o]), Math.round(t.data[o + 2]), 11), col).multiplyScalar(0.9 + (cv - 0.82) * 0.5);
          mesh.setColorAt(i, col);
        } else if (korean && sp !== LARCH) mesh.setColorAt(i, col.setRGB(0.36 * cv, 0.5 * cv, 0.26 * cv, THREE.SRGBColorSpace));
        else mesh.setColorAt(i, col.setRGB(cv, cv * (0.97 + (cv - 0.82) * 0.2), cv * 0.95));
      }
    leafTrees.data = new Float32Array(leaf);
    leafTrees.n = leaf.length / 4;
    leafTrees.ver++;
    pool.current.forEach((m, id) => {
      m.count = used.get(id) ?? 0;
      m.visible = m.count > 0;
      if (!m.count) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere(); // 화면 밖 구역은 그리지 않도록
    });
    // 그림자는 정적 장면 기준으로 해가 움직일 때만 다시 그리므로, 나무를 바꿨으면 한 번 다시 그림
    gl.shadowMap.needsUpdate = true;
  });

  useEffect(
    () => () => {
      leafTrees.data = new Float32Array(0);
      leafTrees.n = 0;
      leafTrees.ver++;
    },
    []
  );

  return <group ref={group} />;
}
