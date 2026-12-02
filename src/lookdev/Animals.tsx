"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 인스턴스 행렬을 직접 갱신 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial } from "./materials";
import { getRegion } from "./region";
import { terrainHeight, type TerrainData } from "./terrainData";
import { walkState } from "./walk";
import { DEV_MODE } from "../game/profile";

/**
 * 동물 NPC (v2.22). 무료 동물 에셋(Quaternius CC0 등)은 이 환경에서 내려받을 수 없고(FBX 변환도 필요),
 * 야크·아이벡스·마멋은 CC0 가 없어 캐릭터처럼 코드로 만든 낮은 폴리곤 툰 모델로 만든다.
 * - 종마다 몸·머리·다리 InstancedMesh 3개 (그리기 호출 3, 그림자 패스 포함 6), 한 마리 약 150~400 삼각형
 * - 지역·고도대에 실제로 사는 동물만 (region.ts id 기준 표 SPAWN)
 * - 행동: 풀 뜯기 ↔ 고개 들기(가끔 몇 걸음 이동), 사람이 다가오면 쳐다보기, 가까우면 물러나기/도망
 *   (마멋은 굴로 숨었다가 나중에 다시 나옴, 케아는 호기심에 다가옴)
 */

type SpeciesId = "marmot" | "ibex" | "horse" | "goat" | "yak" | "llama" | "kea";

interface Species {
  name: string;
  L: number; // 몸 길이
  H: number; // 몸 높이
  W: number; // 몸 너비
  leg: number; // 다리 길이 (= 엉덩이 높이)
  neck: number; // 목 길이
  neckUp: number; // 목 기울기 (rad, 0 = 앞, π/2 = 위)
  head: number; // 머리 크기
  fur: string;
  belly: string;
  dark: string; // 다리 끝·뿔·주둥이
  horns?: "ibex" | "goat" | "yak";
  ears?: number;
  skirt?: boolean; // 야크 배 털
  bird?: boolean;
  speed: number; // 걸음 속도 m/s
  alert: number; // 쳐다보기 시작 거리
  flee: number; // 물러나기 거리
  hide?: boolean; // 도망쳐 굴로 숨음
  curious?: boolean; // 다가옴
}

const SPECIES: Record<SpeciesId, Species> = {
  marmot: { name: "마멋", L: 0.42, H: 0.22, W: 0.24, leg: 0.07, neck: 0.05, neckUp: 0.5, head: 0.13, fur: "#8a6a48", belly: "#b99d75", dark: "#3c2e22", ears: 0.03, speed: 1.6, alert: 45, flee: 22, hide: true },
  ibex: { name: "아이벡스", L: 1.15, H: 0.52, W: 0.36, leg: 0.6, neck: 0.32, neckUp: 0.9, head: 0.24, fur: "#8a7759", belly: "#d9cdb4", dark: "#3a3026", horns: "ibex", ears: 0.08, speed: 1.3, alert: 70, flee: 28 },
  horse: { name: "말", L: 1.6, H: 0.68, W: 0.44, leg: 0.85, neck: 0.62, neckUp: 0.95, head: 0.46, fur: "#6b4a32", belly: "#7c5a40", dark: "#2a2018", ears: 0.1, speed: 1.4, alert: 35, flee: 7 },
  goat: { name: "염소", L: 0.85, H: 0.42, W: 0.3, leg: 0.48, neck: 0.25, neckUp: 0.85, head: 0.22, fur: "#e6ded0", belly: "#6e5a48", dark: "#3a3026", horns: "goat", ears: 0.08, speed: 1.2, alert: 30, flee: 9 },
  yak: { name: "야크", L: 1.75, H: 0.9, W: 0.72, leg: 0.58, neck: 0.18, neckUp: 0.25, head: 0.42, fur: "#2b2521", belly: "#1f1a17", dark: "#d8d2c6", horns: "yak", ears: 0.1, skirt: true, speed: 1.0, alert: 30, flee: 6 },
  llama: { name: "라마", L: 1.05, H: 0.5, W: 0.38, leg: 0.8, neck: 0.78, neckUp: 1.35, head: 0.28, fur: "#efe6d6", belly: "#8a6a4a", dark: "#4a3a2c", ears: 0.16, speed: 1.2, alert: 30, flee: 6 },
  kea: { name: "케아", L: 0.3, H: 0.17, W: 0.16, leg: 0.07, neck: 0.04, neckUp: 0.8, head: 0.11, fur: "#6d7a38", belly: "#d8682a", dark: "#3a3026", bird: true, speed: 0.9, alert: 25, flee: 2.5, curious: true },
};

/** 지역별 동물 (고도대 m, 무리 수, 무리 크기, 길에서 떨어진 거리 m) — 실제 서식지 기준 */
const SPAWN: Record<string, { sp: SpeciesId; y: [number, number]; herds: number; size: [number, number]; off: [number, number] }[]> = {
  dolomiti: [{ sp: "marmot", y: [1900, 2700], herds: 12, size: [1, 3], off: [12, 70] }],
  fitzroy: [{ sp: "horse", y: [300, 800], herds: 4, size: [2, 4], off: [40, 200] }],
  fiordland: [{ sp: "kea", y: [800, 1500], herds: 7, size: [1, 3], off: [4, 25] }],
  annapurna: [{ sp: "goat", y: [1000, 3000], herds: 7, size: [3, 7], off: [20, 120] }],
  everest: [{ sp: "yak", y: [2800, 4950], herds: 12, size: [2, 6], off: [20, 140] }],
  alai: [
    { sp: "yak", y: [3000, 4100], herds: 9, size: [3, 7], off: [40, 260] },
    { sp: "horse", y: [2900, 3800], herds: 6, size: [2, 5], off: [40, 220] },
  ],
  inca: [{ sp: "llama", y: [2500, 3900], herds: 6, size: [2, 5], off: [15, 120] }],
  tmb: [
    { sp: "ibex", y: [2100, 3000], herds: 6, size: [2, 6], off: [50, 250] },
    { sp: "marmot", y: [1900, 2700], herds: 10, size: [1, 3], off: [12, 70] },
  ],
  hauteroute: [
    { sp: "ibex", y: [2200, 3100], herds: 8, size: [2, 6], off: [50, 250] },
    { sp: "marmot", y: [2000, 2800], herds: 12, size: [1, 3], off: [12, 70] },
  ],
};

// ---------------------------------------------------------------- 모양 (코드로 만든 툰 메시)
const col = new THREE.Color();
function paint(g: THREE.BufferGeometry, hex: string) {
  col.set(hex);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.deleteAttribute("uv");
  return g.toNonIndexed();
}
function box(w: number, h: number, d: number, x: number, y: number, z: number, hex: string, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rx);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return paint(g, hex);
}
function cone(r: number, h: number, x: number, y: number, z: number, hex: string, rx = 0, rz = 0, seg = 5) {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.rotateX(rx);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return paint(g, hex);
}
const merge = (gs: THREE.BufferGeometry[]) => {
  const m = mergeGeometries(gs)!;
  m.computeVertexNormals();
  return m;
};

/** 몸(엉덩이 높이 기준 좌표), 머리(목 뿌리 기준), 다리(엉덩이 기준, 아래로) */
function buildSpecies(s: Species) {
  const by = s.leg + s.H / 2;
  const body: THREE.BufferGeometry[] = [];
  if (s.bird) {
    body.push(box(s.W, s.H, s.L, 0, by, 0, s.fur));
    body.push(box(s.W * 1.05, s.H * 0.5, s.L * 0.8, 0, by - s.H * 0.15, -0.02, s.belly)); // 날개 밑 주황
    body.push(box(s.W * 0.5, s.H * 0.15, s.L * 0.5, 0, by + s.H * 0.1, -s.L * 0.6, s.fur, 0.3)); // 꼬리깃
  } else {
    body.push(box(s.W, s.H, s.L, 0, by, 0, s.fur));
    body.push(box(s.W * 0.92, s.H * 0.3, s.L * 0.86, 0, by - s.H * 0.4, 0, s.belly));
    body.push(box(s.W * 1.02, s.H * 0.85, s.L * 0.3, 0, by + s.H * 0.05, s.L * 0.36, s.fur)); // 어깨
    if (s.skirt) body.push(box(s.W * 1.08, s.H * 0.45, s.L * 0.95, 0, by - s.H * 0.55, 0, s.belly));
    body.push(cone(s.W * 0.12, s.L * 0.3, 0, by + s.H * 0.15, -s.L * 0.55, s.dark, -1.9)); // 꼬리
  }
  // 머리: 목 뿌리(몸 앞 위)에서 목 방향으로
  const head: THREE.BufferGeometry[] = [];
  const dir = new THREE.Vector3(0, Math.sin(s.neckUp), Math.cos(s.neckUp));
  const nm = dir.clone().multiplyScalar(s.neck / 2);
  if (s.neck > 0.06) head.push(box(s.W * 0.34, s.neck, s.W * 0.34, nm.x, nm.y, nm.z, s.fur, Math.PI / 2 - s.neckUp));
  const hp = dir.clone().multiplyScalar(s.neck);
  const h = s.head;
  head.push(box(h * 0.75, h * 0.8, h, hp.x, hp.y + h * 0.15, hp.z + h * 0.3, s.fur));
  head.push(box(h * 0.5, h * 0.45, h * 0.6, hp.x, hp.y - h * 0.05, hp.z + h * 0.9, s.bird ? s.dark : s.belly)); // 주둥이·부리
  if (s.bird) head.push(cone(h * 0.15, h * 0.5, hp.x, hp.y - h * 0.35, hp.z + h * 1.1, s.dark, Math.PI, 0, 4)); // 굽은 부리 끝
  if (s.ears) {
    for (const sx of [-1, 1]) head.push(cone(s.ears * 0.4, s.ears, hp.x + sx * h * 0.3, hp.y + h * 0.6, hp.z + h * 0.05, s.fur, -0.3, -sx * 0.4, 4));
  }
  if (s.horns === "ibex") {
    // 뒤로 휘는 긴 뿔: 세 마디
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++)
        head.push(cone(h * (0.13 - k * 0.03), h * 0.75, hp.x + sx * h * 0.18, hp.y + h * (0.65 + k * 0.45), hp.z - h * (0.05 + k * 0.32), s.dark, -0.5 - k * 0.45, 0, 4));
  } else if (s.horns === "goat") {
    for (const sx of [-1, 1]) head.push(cone(h * 0.09, h * 0.6, hp.x + sx * h * 0.16, hp.y + h * 0.7, hp.z - h * 0.1, s.dark, -0.6, 0, 4));
  } else if (s.horns === "yak") {
    for (const sx of [-1, 1]) head.push(cone(h * 0.1, h * 0.8, hp.x + sx * h * 0.6, hp.y + h * 0.5, hp.z + h * 0.1, s.dark, 0, -sx * 1.1, 4));
    head.push(box(h * 0.8, h * 0.4, h * 0.3, hp.x, hp.y + h * 0.35, hp.z + h * 0.55, s.dark)); // 흰 이마 털
  }
  // 다리 (엉덩이에서 아래로, 끝에 발굽)
  const legW = s.bird ? 0.015 : Math.max(0.03, s.W * 0.18);
  const leg = merge([box(legW, s.leg, legW, 0, -s.leg / 2, 0, s.bird ? s.dark : s.fur), box(legW * 1.15, s.leg * 0.15, legW * 1.15, 0, -s.leg * 0.93, 0, s.dark)]);
  return { body: merge(body), head: merge(head), leg, neckRoot: new THREE.Vector3(0, by + s.H * 0.3, s.L * 0.45), legs: s.bird ? 2 : 4 };
}

// ---------------------------------------------------------------- 배치·행동
interface Animal {
  x: number;
  z: number;
  yaw: number;
  mode: 0 | 1 | 2 | 3 | 4; // 0 풀 뜯기, 1 쳐다보기, 2 걷기, 3 도망, 4 숨음
  t: number; // 상태 남은 시간
  tx: number;
  tz: number;
  phase: number;
  pitch: number; // 머리 숙임 (0 들기 ~ 1 숙임)
  look: number; // 머리 좌우 (rad)
  hx: number; // 처음 자리 (숨었다 다시 나오는 곳)
  hz: number;
}

/** 결정적 난수 (지역마다 같은 배치) */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function place(data: TerrainData, rule: (typeof SPAWN)[string][number], seed: number): Animal[] {
  const r = rng(seed);
  const courses = Object.values(data.features.courses);
  const pts: [number, number, number][] = [];
  for (const c of courses) for (let i = 0; i < c.points.length; i += 8) pts.push(c.points[i]);
  const out: Animal[] = [];
  const hAt = (x: number, z: number) => terrainHeight(data, x, z);
  for (let tries = 0; out.length < rule.herds * rule.size[1] && tries < rule.herds * 40; tries++) {
    if (!pts.length) break;
    const p = pts[Math.floor(r() * pts.length)];
    const ang = r() * Math.PI * 2;
    const d = rule.off[0] + r() * (rule.off[1] - rule.off[0]);
    const cx = p[0] + Math.cos(ang) * d;
    const cz = p[2] + Math.sin(ang) * d;
    const cy = hAt(cx, cz);
    if (cy < rule.y[0] || cy > rule.y[1]) continue;
    const slope = Math.hypot(hAt(cx + 4, cz) - hAt(cx - 4, cz), hAt(cx, cz + 4) - hAt(cx, cz - 4)) / 8;
    if (slope > 0.6) continue; // 약 31° 넘는 비탈엔 무리 안 둠
    const n = rule.size[0] + Math.floor(r() * (rule.size[1] - rule.size[0] + 1));
    for (let k = 0; k < n; k++) {
      const x = cx + (r() - 0.5) * 14;
      const z = cz + (r() - 0.5) * 14;
      out.push({ x, z, yaw: r() * Math.PI * 2, mode: 0, t: 2 + r() * 6, tx: x, tz: z, phase: r() * 10, pitch: 1, look: 0, hx: x, hz: z });
    }
    if (out.length >= rule.herds * rule.size[1]) break;
  }
  return out;
}

const tmpM = new THREE.Matrix4();
const bodyM = new THREE.Matrix4();
const partM = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const zero = new THREE.Matrix4().makeScale(0, 0, 0);

function Herd({ data, sp, animals }: { data: TerrainData; sp: SpeciesId; animals: Animal[] }) {
  const s = SPECIES[sp];
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const legRef = useRef<THREE.InstancedMesh>(null);
  const [geo, mat] = useMemo(() => {
    const m = makeFlatMaterial(1, 1, 1, "animal", true, { albedo: "vec3(1.0)" });
    m.vertexColors = true;
    return [buildSpecies(s), m] as const;
  }, [s]);
  useEffect(() => () => [geo.body, geo.head, geo.leg].forEach((g) => g.dispose()), [geo]);
  const n = animals.length;
  const legX = s.bird ? [-s.W * 0.2, s.W * 0.2] : [-s.W * 0.33, s.W * 0.33, -s.W * 0.33, s.W * 0.33];
  const legZ = s.bird ? [0, 0] : [s.L * 0.36, s.L * 0.36, -s.L * 0.36, -s.L * 0.36];

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const B = bodyRef.current;
    const Hd = headRef.current;
    const Lg = legRef.current;
    if (!B || !Hd || !Lg) return;
    const px = walkState.pos.x;
    const pz = walkState.pos.z;
    const now = performance.now() / 1000;
    for (let i = 0; i < n; i++) {
      const a = animals[i];
      const dx = a.x - px;
      const dz = a.z - pz;
      const dist = Math.hypot(dx, dz);
      // 멀면(1.5 km 넘게) 행동 계산 생략
      if (dist < 1500) {
        a.t -= dt;
        if (a.mode === 4) {
          if (a.t < 0 && dist > 80) {
            a.mode = 0;
            a.t = 4;
            a.x = a.hx;
            a.z = a.hz;
          }
        } else if (dist < s.flee && !s.curious && a.mode !== 3) {
          a.mode = 3;
          a.t = s.hide ? 2.2 : 3 + Math.random() * 2;
          const k = (s.hide ? 8 : 18) / Math.max(dist, 0.1);
          a.tx = a.x + dx * k;
          a.tz = a.z + dz * k;
        } else if (s.curious && dist < s.alert && dist > s.flee + 1 && a.mode !== 2) {
          a.mode = 2; // 케아: 사람 쪽으로 깡충
          a.t = 1.5;
          a.tx = px + (dx / dist) * s.flee;
          a.tz = pz + (dz / dist) * s.flee;
        } else if (a.mode !== 3 && a.mode !== 2 && dist < s.alert) {
          a.mode = 1;
          a.t = Math.max(a.t, 1.5);
        } else if (a.t < 0) {
          if (a.mode === 3 && s.hide) {
            a.mode = 4; // 굴로 숨음
            a.t = 18 + Math.random() * 15;
          } else if (Math.random() < 0.35) {
            a.mode = 2; // 몇 걸음 이동
            a.t = 2 + Math.random() * 3;
            const ang = Math.random() * Math.PI * 2;
            a.tx = a.hx + Math.cos(ang) * 6;
            a.tz = a.hz + Math.sin(ang) * 6;
          } else {
            a.mode = 0;
            a.t = 3 + Math.random() * 7;
          }
        }
        // 이동
        let speed = 0;
        if (a.mode === 2 || a.mode === 3) {
          const mx = a.tx - a.x;
          const mz = a.tz - a.z;
          const md = Math.hypot(mx, mz);
          if (md > 0.2) {
            speed = s.speed * (a.mode === 3 ? 2.6 : 1);
            const st = Math.min(md, speed * dt);
            a.x += (mx / md) * st;
            a.z += (mz / md) * st;
            const want = Math.atan2(mx, mz);
            a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * 6);
          } else if (a.mode === 2) {
            a.mode = s.curious && dist < s.alert ? 1 : 0;
            a.t = 3 + Math.random() * 4;
          }
        }
        a.phase += dt * (speed > 0 ? speed * (s.bird ? 9 : 4.5) / Math.max(0.3, s.leg) : 0);
        // 머리: 풀 뜯기는 숙임, 쳐다보기는 들고 사람 쪽으로
        const wantPitch = a.mode === 0 ? 0.8 + 0.2 * Math.sin(now * 1.3 + i) : 0;
        a.pitch += (wantPitch - a.pitch) * Math.min(1, dt * 3);
        let wantLook = 0;
        if (a.mode === 1) {
          const toP = Math.atan2(-dx, -dz);
          wantLook = THREE.MathUtils.clamp(Math.atan2(Math.sin(toP - a.yaw), Math.cos(toP - a.yaw)), -1.1, 1.1);
        }
        a.look += (wantLook - a.look) * Math.min(1, dt * 4);
      }
      // 행렬
      if (a.mode === 4 || dist > 2500) {
        B.setMatrixAt(i, zero);
        Hd.setMatrixAt(i, zero);
        for (let k = 0; k < legX.length; k++) Lg.setMatrixAt(i * legX.length + k, zero);
        continue;
      }
      const y = terrainHeight(data, a.x, a.z);
      const bob = s.bird && (a.mode === 2) ? Math.abs(Math.sin(a.phase)) * 0.05 : Math.abs(Math.sin(a.phase * 2)) * 0.015;
      bodyM.compose(v.set(a.x, y + bob, a.z), q.setFromEuler(e.set(0, a.yaw, 0)), one);
      B.setMatrixAt(i, bodyM);
      // 머리: 목 뿌리 기준 숙임(아래로) + 좌우
      partM.compose(geo.neckRoot, q.setFromEuler(e.set(a.pitch * (s.bird ? 0.6 : 1.1), a.look, 0, "YXZ")), one);
      Hd.setMatrixAt(i, tmpM.multiplyMatrices(bodyM, partM));
      for (let k = 0; k < legX.length; k++) {
        const sw = Math.sin(a.phase + (k === 0 || k === 3 ? 0 : Math.PI)) * (s.bird ? 0.5 : 0.45);
        partM.compose(v.set(legX[k], s.leg, legZ[k]), q.setFromEuler(e.set(sw, 0, 0)), one);
        Lg.setMatrixAt(i * legX.length + k, tmpM.multiplyMatrices(bodyM, partM));
      }
    }
    B.instanceMatrix.needsUpdate = true;
    Hd.instanceMatrix.needsUpdate = true;
    Lg.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={bodyRef} args={[geo.body, mat, n]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={headRef} args={[geo.head, mat, n]} castShadow frustumCulled={false} />
      <instancedMesh ref={legRef} args={[geo.leg, mat, n * geo.legs]} castShadow frustumCulled={false} />
    </>
  );
}

export default function Animals({ data, density = 1 }: { data: TerrainData; density?: number }) {
  const region = getRegion();
  const herds = useMemo(() => {
    const rules = SPAWN[region.id] ?? [];
    return rules
      .map((rule, i) => {
        const r2 = { ...rule, herds: Math.max(1, Math.round(rule.herds * density)) };
        return { sp: rule.sp, animals: place(data, r2, 1234 + i * 977 + region.id.length * 31) };
      })
      .filter((h) => h.animals.length > 0);
  }, [data, region, density]);
  useEffect(() => {
    if (DEV_MODE) Object.assign(globalThis, { __animals: herds, __tdata: data });
  }, [herds, data]);
  return (
    <>
      {herds.map((h) => (
        <Herd key={h.sp} data={data} sp={h.sp} animals={h.animals} />
      ))}
    </>
  );
}

/** 안내용: 이 지역 동물 이름 */
export const regionAnimals = (id: string) => (SPAWN[id] ?? []).map((r) => SPECIES[r.sp].name);
