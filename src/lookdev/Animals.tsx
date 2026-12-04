"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 인스턴스 행렬을 직접 갱신 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial } from "./materials";
import { getRegion } from "./region";
import { terrainHeight, type TerrainData } from "./terrainData";
import { getGround } from "./ground";
import { walkState } from "./walk";
import { DEV_MODE } from "../game/profile";
import { useLookDev } from "./store";

/**
 * 동물 NPC (v2.22). 무료 동물 에셋(Quaternius CC0 등)은 이 환경에서 내려받을 수 없고(FBX 변환도 필요),
 * 야크·아이벡스·마멋은 CC0 가 없어 캐릭터처럼 코드로 만든 낮은 폴리곤 툰 모델로 만든다.
 * - 종마다 몸·머리·다리 InstancedMesh 3개 (그리기 호출 3, 그림자 패스 포함 6), 한 마리 약 150~400 삼각형
 * - 지역·고도대에 실제로 사는 동물만 (region.ts id 기준 표 SPAWN)
 * - 행동: 풀 뜯기 ↔ 고개 들기(가끔 몇 걸음 이동), 사람이 다가오면 쳐다보기, 가까우면 물러나기/도망
 *   (마멋은 굴로 숨었다가 나중에 다시 나옴, 케아는 호기심에 다가옴)
 */

type SpeciesId = "marmot" | "ibex" | "horse" | "goat" | "yak" | "llama" | "kea" | "chipmunk" | "cow";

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
  // 소 (v2.47, 돌로미티 여름 목초지 말가의 브라운 스위스 · 핀츠가우어): 회갈색, 크고 느림
  cow: { name: "소", L: 1.75, H: 0.78, W: 0.62, leg: 0.66, neck: 0.3, neckUp: 0.3, head: 0.44, fur: "#8a735c", belly: "#d8cdbb", dark: "#2f2620", horns: "goat", ears: 0.12, speed: 0.7, alert: 20, flee: 5 },
  // 다람쥐 (한국 산 숲, v2.39): 등에 검은 줄, 작고 재빠름
  chipmunk: { name: "다람쥐", L: 0.17, H: 0.09, W: 0.09, leg: 0.03, neck: 0.03, neckUp: 0.6, head: 0.06, fur: "#a8743e", belly: "#e2c9a0", dark: "#2e2218", ears: 0.015, speed: 2.4, alert: 18, flee: 6, hide: true },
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
  bukhansan: [{ sp: "chipmunk", y: [50, 800], herds: 16, size: [1, 2], off: [3, 25] }],
  seoraksan: [{ sp: "chipmunk", y: [200, 1500], herds: 14, size: [1, 2], off: [3, 25] }],
  jirisan: [{ sp: "chipmunk", y: [400, 1700], herds: 14, size: [1, 2], off: [3, 25] }],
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
function cone(r: number, h: number, x: number, y: number, z: number, hex: string, rx = 0, rz = 0, seg = 5) {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.rotateX(rx);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return paint(g, hex);
}
/** 타원체 (낮은 분할 구를 늘림) — 둥근 몸통·머리 */
function blob(rx: number, ry: number, rz: number, x: number, y: number, z: number, hex: string, rotX = 0, seg = 9) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(5, seg - 3));
  g.scale(rx, ry, rz);
  g.rotateX(rotX);
  g.translate(x, y, z);
  return paint(g, hex);
}
/** 위아래 굵기가 다른 원기둥 (목·다리) */
function limb(rTop: number, rBot: number, h: number, x: number, y: number, z: number, hex: string, rotX = 0, seg = 6) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  g.rotateX(rotX);
  g.translate(x, y, z);
  return paint(g, hex);
}
const merge = (gs: THREE.BufferGeometry[]) => {
  const m = mergeGeometries(gs)!;
  m.computeVertexNormals();
  return m;
};

/** 몸(땅 기준 좌표), 머리(목 뿌리 기준), 다리(엉덩이 기준, 아래로) — v2.23: 상자 대신 타원체·원기둥으로 둥글게 */
function buildSpecies(s: Species) {
  const by = s.leg + s.H / 2;
  const body: THREE.BufferGeometry[] = [];
  if (s.bird) {
    body.push(blob(s.W / 2, s.H / 2, s.L / 2, 0, by, 0, s.fur, -0.25));
    body.push(blob(s.W * 0.52, s.H * 0.28, s.L * 0.38, 0, by - s.H * 0.12, -0.02, s.belly, -0.25, 7)); // 날개 밑 주황
    body.push(blob(s.W * 0.18, s.H * 0.08, s.L * 0.32, 0, by + s.H * 0.05, -s.L * 0.62, s.fur, 0.35, 6)); // 꼬리깃
  } else {
    body.push(blob(s.W / 2, s.H / 2, s.L / 2, 0, by, 0, s.fur));
    body.push(blob(s.W * 0.44, s.H * 0.26, s.L * 0.4, 0, by - s.H * 0.24, 0, s.belly, 0, 7));
    body.push(blob(s.W * 0.5, s.H * 0.46, s.L * 0.2, 0, by + s.H * 0.06, s.L * 0.3, s.fur, 0, 7)); // 어깨
    if (s.skirt) body.push(blob(s.W * 0.56, s.H * 0.34, s.L * 0.5, 0, by - s.H * 0.38, 0, s.belly, 0, 8)); // 야크 배 털
    body.push(limb(s.W * 0.07, s.W * 0.02, s.L * 0.3, 0, by + s.H * 0.05, -s.L * 0.56, s.dark, -1.9, 5)); // 꼬리
  }
  // 머리: 목 뿌리(몸 앞 위)에서 목 방향으로
  const head: THREE.BufferGeometry[] = [];
  const dir = new THREE.Vector3(0, Math.sin(s.neckUp), Math.cos(s.neckUp));
  const nm = dir.clone().multiplyScalar(s.neck / 2);
  if (s.neck > 0.06) head.push(limb(s.W * 0.15, s.W * 0.2, s.neck, nm.x, nm.y, nm.z, s.fur, Math.PI / 2 - s.neckUp));
  const hp = dir.clone().multiplyScalar(s.neck);
  const h = s.head;
  head.push(blob(h * 0.38, h * 0.4, h * 0.5, hp.x, hp.y + h * 0.15, hp.z + h * 0.3, s.fur, 0.15, 8));
  head.push(blob(h * 0.24, h * 0.22, h * 0.32, hp.x, hp.y - h * 0.02, hp.z + h * 0.85, s.bird ? s.dark : s.belly, 0.2, 7)); // 주둥이·부리
  if (s.bird) head.push(cone(h * 0.12, h * 0.45, hp.x, hp.y - h * 0.3, hp.z + h * 1.05, s.dark, Math.PI, 0, 4)); // 굽은 부리 끝
  if (s.ears) {
    for (const sx of [-1, 1]) head.push(cone(s.ears * 0.35, s.ears, hp.x + sx * h * 0.28, hp.y + h * 0.55, hp.z + h * 0.05, s.fur, -0.3, -sx * 0.45, 4));
  }
  if (s.horns === "ibex") {
    // 뒤로 휘는 긴 뿔: 세 마디
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++)
        head.push(limb(h * (0.07 - k * 0.018), h * (0.09 - k * 0.018), h * 0.5, hp.x + sx * h * 0.16, hp.y + h * (0.6 + k * 0.38), hp.z - h * (0.05 + k * 0.3), s.dark, -0.5 - k * 0.45, 5));
  } else if (s.horns === "goat") {
    for (const sx of [-1, 1]) head.push(cone(h * 0.08, h * 0.55, hp.x + sx * h * 0.15, hp.y + h * 0.65, hp.z - h * 0.1, s.dark, -0.6, 0, 4));
  } else if (s.horns === "yak") {
    for (const sx of [-1, 1]) head.push(cone(h * 0.09, h * 0.75, hp.x + sx * h * 0.52, hp.y + h * 0.48, hp.z + h * 0.1, s.dark, 0, -sx * 1.05, 5));
    head.push(blob(h * 0.34, h * 0.2, h * 0.16, hp.x, hp.y + h * 0.34, hp.z + h * 0.55, s.dark, 0, 7)); // 흰 이마 털
  }
  // 다리 (엉덩이에서 아래로 가늘어짐, 끝에 발굽). 야크는 짧고 굵게
  const legT = s.bird ? 0.012 : Math.max(0.025, s.W * (s.skirt ? 0.13 : 0.1));
  const leg = merge([
    limb(legT, legT * 0.7, s.leg, 0, -s.leg / 2, 0, s.bird ? s.dark : s.fur, 0, 5),
    limb(legT * 0.8, legT * 0.85, s.leg * 0.14, 0, -s.leg * 0.93, 0, s.dark, 0, 5),
  ]);
  return { body: merge(body), head: merge(head), leg, neckRoot: new THREE.Vector3(0, by + s.H * 0.3, s.L * 0.42), legs: s.bird ? 2 : 4 };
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
      {region.id === "everest" && <YakTrain data={data} />}
      {region.id === "dolomiti" && <DolomitiEvents data={data} />}
    </>
  );
}

/** 안내용: 이 지역 동물 이름 */
export const regionAnimals = (id: string) => (SPAWN[id] ?? []).map((r) => SPECIES[r.sp].name);

// ---------------------------------------------------------------- 쿰부 야크 행렬 (v2.23)
const TRAIN_N = 5;
const TRAIN_GAP = 4.5; // m
const TRAIN_SPEED = 0.9; // m/s

/**
 * 짐을 실은 야크 행렬이 걷는 코스 위를 마주 오며 지나간다 (걷기 모드, 쿰부만).
 * 플레이어 앞 약 600 m 에서 나타나 플레이어 쪽으로 오고, 지나간 뒤 멀어지면 다시 앞쪽에 나타남(약 6분 간격).
 * 가까워지면 실제 쿰부 안전 수칙 안내: 산 쪽(오르막 쪽)으로 비켜서기
 */
export function YakTrain({ data }: { data: TerrainData }) {
  const mode = useLookDev((s) => s.mode);
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const legRef = useRef<THREE.InstancedMesh>(null);
  const st = useRef({ d: -1, warned: false, wait: 0, side: 0 });
  useEffect(() => {
    if (DEV_MODE) Object.assign(globalThis, { __yakTrain: st.current });
  }, []);
  const [geo, mat] = useMemo(() => {
    const s = SPECIES.yak;
    const g = buildSpecies(s);
    const by = s.leg + s.H;
    // 짐: 양옆 자루 + 등 위 담요 (등짐 색)
    const load = [
      blob(s.W * 0.22, s.H * 0.3, s.L * 0.22, -s.W * 0.55, by - s.H * 0.15, 0.05, "#b5462f", 0, 7),
      blob(s.W * 0.22, s.H * 0.3, s.L * 0.22, s.W * 0.55, by - s.H * 0.15, 0.05, "#2f5b8a", 0, 7),
      blob(s.W * 0.5, s.H * 0.08, s.L * 0.3, 0, by + 0.02, 0.05, "#d9a13a", 0, 7),
    ];
    const body = merge([g.body, ...load]);
    const m = makeFlatMaterial(1, 1, 1, "animal", true, { albedo: "vec3(1.0)" });
    m.vertexColors = true;
    return [{ ...g, body }, m] as const;
  }, []);
  useEffect(() => () => [geo.body, geo.head, geo.leg].forEach((g) => g.dispose()), [geo]);
  // 코스 선 (누적 거리)
  const path = useMemo(() => {
    const p = data.features.route.points;
    const cum = [0];
    for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
    return { p, cum, len: cum[cum.length - 1] };
  }, [data]);
  const at = (d: number, out: THREE.Vector3, dirOut: THREE.Vector3) => {
    const { p, cum } = path;
    let lo = 0;
    let hi = cum.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] < d) lo = m;
      else hi = m;
    }
    const t = (d - cum[lo]) / Math.max(1e-3, cum[hi] - cum[lo]);
    out.set(p[lo][0] + (p[hi][0] - p[lo][0]) * t, p[lo][1] + (p[hi][1] - p[lo][1]) * t, p[lo][2] + (p[hi][2] - p[lo][2]) * t);
    dirOut.set(p[hi][0] - p[lo][0], 0, p[hi][2] - p[lo][2]).normalize();
  };
  const P = useMemo(() => new THREE.Vector3(), []);
  const D = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dtRaw) => {
    const B = bodyRef.current;
    const Hd = headRef.current;
    const Lg = legRef.current;
    if (!B || !Hd || !Lg) return;
    const dt = Math.min(dtRaw, 0.1);
    const S = st.current;
    const ls = useLookDev.getState();
    const pd = ls.hud.d;
    const visible = mode === "walk" && path.len > 1500;
    if (visible) {
      if (S.d < 0 || S.d < pd - 120) {
        // 지나간 뒤: 잠시 쉬었다가 앞쪽에 다시 나타남
        S.wait -= dt;
        if (S.d >= 0 && S.wait > 0) S.d = -1e9;
        if (S.wait <= 0) {
          S.d = Math.min(path.len - 5, pd + 600);
          S.warned = false;
          S.wait = 360;
          if (S.d < pd + 200) S.d = -1e9; // 코스 끝 가까이면 이번엔 생략
        }
      } else S.d -= TRAIN_SPEED * dt;
      // 가까워지면 안내 (한 번)
      if (!S.warned && S.d > pd && S.d - pd < 45) {
        S.warned = true;
        ls.showToast({
          title: "야크 행렬이 옵니다",
          note: "짐을 실은 야크·좁교가 지나갑니다. 반드시 산 쪽(오르막 쪽)으로 비켜서서 멈춰 기다리세요. 골짜기 쪽에 서면 짐에 밀려 떨어질 수 있습니다.",
        });
      }
    }
    const s = SPECIES.yak;
    const legX = [-s.W * 0.33, s.W * 0.33, -s.W * 0.33, s.W * 0.33];
    const legZ = [s.L * 0.36, s.L * 0.36, -s.L * 0.36, -s.L * 0.36];
    const ph = performance.now() / 1000;
    for (let i = 0; i < TRAIN_N; i++) {
      const d = S.d + i * TRAIN_GAP;
      if (!visible || d < 0 || d > path.len) {
        B.setMatrixAt(i, zero);
        Hd.setMatrixAt(i, zero);
        for (let k = 0; k < 4; k++) Lg.setMatrixAt(i * 4 + k, zero);
        continue;
      }
      at(d, P, D);
      // 플레이어가 길 위에 있으면 반대쪽으로 1.6 m 비켜 지나감
      const rx = -D.z;
      const rz = D.x;
      const lat = (walkState.pos.x - P.x) * rx + (walkState.pos.z - P.z) * rz;
      const near = Math.hypot(walkState.pos.x - P.x, walkState.pos.z - P.z) < 8;
      const off = near ? (lat > 0 ? -1.6 : 1.6) : 0;
      const x = P.x + rx * off;
      const z = P.z + rz * off;
      const y = Math.max(P.y, terrainHeight(data, x, z) - 0.05);
      const yaw = Math.atan2(-D.x, -D.z); // 코스 반대 방향(플레이어 쪽)으로 걸음
      const phase = ph * 2.6 + i * 1.7;
      bodyM.compose(v.set(x, y + Math.abs(Math.sin(phase * 2)) * 0.02, z), q.setFromEuler(e.set(0, yaw, 0)), one);
      B.setMatrixAt(i, bodyM);
      partM.compose(geo.neckRoot, q.setFromEuler(e.set(0.25 + 0.08 * Math.sin(phase), 0, 0, "YXZ")), one);
      Hd.setMatrixAt(i, tmpM.multiplyMatrices(bodyM, partM));
      for (let k = 0; k < 4; k++) {
        const sw = Math.sin(phase + (k === 0 || k === 3 ? 0 : Math.PI)) * 0.4;
        partM.compose(v.set(legX[k], s.leg, legZ[k]), q.setFromEuler(e.set(sw, 0, 0)), one);
        Lg.setMatrixAt(i * 4 + k, tmpM.multiplyMatrices(bodyM, partM));
      }
    }
    B.instanceMatrix.needsUpdate = true;
    Hd.instanceMatrix.needsUpdate = true;
    Lg.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={bodyRef} args={[geo.body, mat, TRAIN_N]} castShadow frustumCulled={false} />
      <instancedMesh ref={headRef} args={[geo.head, mat, TRAIN_N]} castShadow frustumCulled={false} />
      <instancedMesh ref={legRef} args={[geo.leg, mat, TRAIN_N * 4]} castShadow frustumCulled={false} />
    </>
  );
}

// ---------------------------------------------------------------- 돌로미티 동물 이벤트 (v2.47, 진우님 요청)
// ① 길을 막고 선 소떼 (말가 목초지, 1,600~2,350 m) — 가까이 가면 천천히 비켜섬
// ② 산 위에서 바위 비탈을 따라 달려 내려오는 아이벡스 무리 (2,150 m 위)
// ③ 길옆 땅에서 갑자기 튀어나와 휘파람을 부는 마멋 (1,900 m 위)
// 걷기 모드에서만, 앞 코스·둘레 지형을 보고 몇 분마다 한 번씩. 종류마다 InstancedMesh 3개(몸·머리·다리)
interface EvAnimal {
  x: number;
  z: number;
  yaw: number;
  phase: number;
  moving: number; // 0~1 (다리 흔들기)
  pitch: number; // 머리 숙임 (+ 아래)
  rise: number; // 0 = 땅속, 1 = 땅 위 (마멋)
  vx: number;
  vz: number;
  off: number; // 소: 길에서 옆으로 비켜선 거리
}
const EV_MAX = { cow: 8, ibex: 5, marmot: 1 } as const;
type EvKind = keyof typeof EV_MAX;

function useEvMeshes(sp: SpeciesId, n: number) {
  const [geo, mat] = useMemo(() => {
    const m = makeFlatMaterial(1, 1, 1, "animal", true, { albedo: "vec3(1.0)" });
    m.vertexColors = true;
    return [buildSpecies(SPECIES[sp]), m] as const;
  }, [sp]);
  useEffect(() => () => [geo.body, geo.head, geo.leg].forEach((g) => g.dispose()), [geo]);
  const body = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const leg = useRef<THREE.InstancedMesh>(null);
  const el = (
    <>
      <instancedMesh ref={body} args={[geo.body, mat, n]} castShadow frustumCulled={false} />
      <instancedMesh ref={head} args={[geo.head, mat, n]} frustumCulled={false} />
      <instancedMesh ref={leg} args={[geo.leg, mat, n * 4]} frustumCulled={false} />
    </>
  );
  /** 동물 하나 그리기 (i 번째). a 가 null 이면 숨김 */
  const draw = (i: number, a: EvAnimal | null, y: number) => {
    const B = body.current;
    const H = head.current;
    const L = leg.current;
    if (!B || !H || !L) return;
    const s = SPECIES[sp];
    if (!a) {
      B.setMatrixAt(i, zero);
      H.setMatrixAt(i, zero);
      for (let k = 0; k < 4; k++) L.setMatrixAt(i * 4 + k, zero);
      return;
    }
    const sink = (1 - a.rise) * (s.leg + s.H + 0.1);
    bodyM.compose(v.set(a.x, y - sink + Math.abs(Math.sin(a.phase * 2)) * 0.03 * a.moving, a.z), q.setFromEuler(e.set(sp === "marmot" ? -0.9 * a.rise * (1 - a.moving) : 0, a.yaw, 0, "YXZ")), one);
    B.setMatrixAt(i, bodyM);
    partM.compose(geo.neckRoot, q.setFromEuler(e.set(a.pitch, 0, 0, "YXZ")), one);
    H.setMatrixAt(i, tmpM.multiplyMatrices(bodyM, partM));
    const legX = [-s.W * 0.33, s.W * 0.33, -s.W * 0.33, s.W * 0.33];
    const legZ = [s.L * 0.36, s.L * 0.36, -s.L * 0.36, -s.L * 0.36];
    for (let k = 0; k < 4; k++) {
      const sw = Math.sin(a.phase + (k === 0 || k === 3 ? 0 : Math.PI)) * 0.55 * a.moving;
      partM.compose(v.set(legX[k], s.leg, legZ[k]), q.setFromEuler(e.set(sw, 0, 0)), one);
      L.setMatrixAt(i * 4 + k, tmpM.multiplyMatrices(bodyM, partM));
    }
  };
  const flush = () => {
    for (const r of [body, head, leg]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  };
  return { el, draw, flush };
}

export function DolomitiEvents({ data }: { data: TerrainData }) {
  const mode = useLookDev((s) => s.mode);
  const cows = useEvMeshes("cow", EV_MAX.cow);
  const ibex = useEvMeshes("ibex", EV_MAX.ibex);
  const marmot = useEvMeshes("marmot", EV_MAX.marmot);
  const S = useRef({
    cow: { list: [] as EvAnimal[], d: -1, next: 20, warned: false },
    ibex: { list: [] as EvAnimal[], t: 0, next: 60, warned: false },
    marmot: { list: [] as EvAnimal[], t: 0, next: 30 },
  });
  useEffect(() => {
    if (DEV_MODE)
      Object.assign(globalThis, {
        __dolEvents: S.current,
        __dolEvent: (k: EvKind) => {
          if (k === "cow") S.current.cow.next = 0;
          if (k === "ibex") S.current.ibex.next = 0;
          if (k === "marmot") S.current.marmot.next = 0;
        },
      });
  }, []);
  const path = useMemo(() => {
    const p = data.features.route.points;
    const cum = [0];
    for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
    return { p, cum, len: cum[cum.length - 1] };
  }, [data]);
  const at = (d: number) => {
    const { p, cum } = path;
    let lo = 0;
    let hi = cum.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] < d) lo = m;
      else hi = m;
    }
    const t = (d - cum[lo]) / Math.max(1e-3, cum[hi] - cum[lo]);
    const dx = p[hi][0] - p[lo][0];
    const dz = p[hi][2] - p[lo][2];
    const l = Math.hypot(dx, dz) || 1;
    return { x: p[lo][0] + dx * t, y: p[lo][1] + (p[hi][1] - p[lo][1]) * t, z: p[lo][2] + dz * t, tx: dx / l, tz: dz / l };
  };
  const H = (x: number, z: number) => terrainHeight(data, x, z);
  const gnd = useMemo(() => getGround(data), [data]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const st = useLookDev.getState();
    const walk = mode === "walk";
    const P = walkState.pos;
    const pd = st.hud.d;
    const R = S.current;
    const now = performance.now() / 1000;

    // ① 소떼: 앞 코스 80~200 m 의 목초지(1,600~2,350 m, 완만) 길 위에 6~8마리
    const C = R.cow;
    if (walk) {
      C.next -= dt;
      if (C.list.length && (C.d < pd - 80 || C.d > pd + 400)) C.list = []; // 지나갔거나 순간 이동
      if (!C.list.length && C.next <= 0 && path.len > 400) {
        C.next = 300 + Math.random() * 200;
        for (let dd = pd + 80; dd < Math.min(path.len - 30, pd + 260); dd += 20) {
          const a = at(dd);
          const sl = Math.hypot(H(a.x + 6, a.z) - H(a.x - 6, a.z), H(a.x, a.z + 6) - H(a.x, a.z - 6)) / 12;
          if (a.y < 1600 || a.y > 2350 || sl > 0.3) continue;
          C.d = dd;
          C.warned = false;
          const n = 6 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) {
            const b = at(dd + (i - n / 2) * 3.2 + Math.random() * 1.5);
            const lat = (Math.random() - 0.5) * 3.5;
            C.list.push({ x: b.x - b.tz * lat, z: b.z + b.tx * lat, yaw: Math.random() * 6.3, phase: Math.random() * 6, moving: 0, pitch: 0.9, rise: 1, vx: -b.tz, vz: b.tx, off: lat });
          }
          break;
        }
      }
      for (const a of C.list) {
        const dx = a.x - P.x;
        const dz = a.z - P.z;
        const dist = Math.hypot(dx, dz);
        // 사람이 12 m 안에 오면 길 옆으로 천천히 비켜섬 (최대 6 m), 아니면 풀 뜯기
        const want = dist < 12 && Math.abs(a.off) < 6;
        if (want) {
          const sgn = a.off >= 0 ? 1 : -1;
          a.off += sgn * 0.6 * dt;
          a.x += a.vx * sgn * 0.6 * dt;
          a.z += a.vz * sgn * 0.6 * dt;
          a.yaw += (Math.atan2(a.vx * sgn, a.vz * sgn) - a.yaw) * Math.min(1, dt * 2);
          a.phase += dt * 3;
        }
        a.moving += ((want ? 1 : 0) - a.moving) * Math.min(1, dt * 3);
        a.pitch += ((want ? 0.2 : 0.9 + 0.1 * Math.sin(now * 0.7 + a.phase)) - a.pitch) * Math.min(1, dt * 2);
      }
      if (C.list.length && !C.warned && C.d - pd < 60) {
        C.warned = true;
        st.showToast({ title: "소떼가 길을 막고 있습니다", note: "말가(여름 목장)의 소들이 길 위에서 풀을 뜯고 있어요. 천천히 다가가면 비켜섭니다. 소 뒤쪽(뒷발)으로 바짝 지나가지 말고, 송아지와 어미 사이로 가지 마세요." });
      }
    } else C.list = [];

    // ② 아이벡스: 2,150 m 위에서, 캐릭터 위쪽 120~260 m 의 가파른 비탈에 나타나 내려옴
    const I = R.ibex;
    if (walk) {
      I.next -= dt;
      if (!I.list.length && I.next <= 0 && P.y > 2150) {
        I.next = 420 + Math.random() * 240;
        let best: { x: number; z: number; y: number } | null = null;
        // 캐릭터 위쪽 비탈: 100~450 m 안에서 30 m 이상 높은 곳 중 가장 높은 곳 (너무 높은 암벽 꼭대기는 피함: +250 m 까지)
        for (let k = 0; k < 120; k++) {
          const ang = Math.random() * 6.3;
          const r = 100 + Math.random() * 350;
          const x = P.x + Math.cos(ang) * r;
          const z = P.z + Math.sin(ang) * r;
          const y = H(x, z);
          if (y > P.y + 30 && y < P.y + 250 && (!best || y > best.y)) best = { x, z, y };
        }
        if (best) {
          I.t = 0;
          I.warned = false;
          const n = 3 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) I.list.push({ x: best.x + (Math.random() - 0.5) * 12, z: best.z + (Math.random() - 0.5) * 12, yaw: 0, phase: Math.random() * 6, moving: 1, pitch: -0.1, rise: 1, vx: 0, vz: 0, off: 0 });
        }
      }
      if (I.list.length) {
        I.t += dt;
        for (const a of I.list) {
          // 비탈 아래(경사 반대)로, 사람 쪽은 피해서 달려 내려옴 (약 4 m/s), 60 m 쯤 내려오면 멈춰 풀 뜯기
          const gx = (H(a.x + 3, a.z) - H(a.x - 3, a.z)) / 6;
          const gz = (H(a.x, a.z + 3) - H(a.x, a.z - 3)) / 6;
          const run = I.t < 16 ? 1 : 0;
          const l = Math.hypot(gx, gz) || 1;
          a.vx += (-gx / l * 4 - a.vx) * Math.min(1, dt * 2);
          a.vz += (-gz / l * 4 - a.vz) * Math.min(1, dt * 2);
          a.x += a.vx * dt * run;
          a.z += a.vz * dt * run;
          if (run) a.yaw = Math.atan2(a.vx, a.vz);
          a.moving += (run - a.moving) * Math.min(1, dt * 2);
          a.phase += dt * 9 * a.moving;
          a.pitch += ((run ? -0.1 : 0.8) - a.pitch) * Math.min(1, dt * 2);
        }
        const a0 = I.list[0];
        if (!I.warned && Math.hypot(a0.x - P.x, a0.z - P.z) < 480) {
          I.warned = true;
          st.showToast({ title: "아이벡스가 바위 비탈을 달려 내려옵니다!", note: "알프스 아이벡스(스테인복) 무리예요. 가파른 바위도 뛰어다닙니다. 사진은 멀리서 — 가까이 가거나 먹이를 주지 마세요. 위에서 돌이 굴러올 수 있으니 비탈 바로 아래에 서 있지 마세요." });
        }
        if (I.t > 90 || Math.hypot(a0.x - P.x, a0.z - P.z) > 900) I.list = [];
      }
    } else I.list = [];

    // ③ 마멋: 1,900 m 위, 길옆 6~12 m 앞에서 쏙 나와 일어서서 휘파람, 4초 뒤 다시 굴로
    const M = R.marmot;
    if (walk) {
      M.next -= dt;
      if (!M.list.length && M.next <= 0 && P.y > 1900 && walkState.moving) {
        M.next = 120 + Math.random() * 120;
        const a = at(Math.min(path.len, pd + 14));
        const side = Math.random() < 0.5 ? -1 : 1;
        const lat = side * (3 + Math.random() * 2); // 풀이 없는 길가 (풀숲에 가려 안 보이지 않게)
        M.t = 0;
        M.list.push({ x: a.x - a.tz * lat, z: a.z + a.tx * lat, yaw: Math.atan2(P.x - a.x, P.z - a.z), phase: 0, moving: 0, pitch: -0.3, rise: 0, vx: 0, vz: 0, off: 0 });
      }
      if (M.list.length) {
        M.t += dt;
        const a = M.list[0];
        a.rise = M.t < 0.35 ? M.t / 0.35 : M.t < 4.5 ? 1 : Math.max(0, 1 - (M.t - 4.5) / 0.3);
        a.yaw = Math.atan2(P.x - a.x, P.z - a.z);
        if (M.t > 0.4 && M.t - dt <= 0.4) st.showToast({ title: "삐익! 마멋이 튀어나왔습니다", note: "알프스 마멋이 굴에서 나와 일어서서 경고 휘파람을 붑니다. 동료들에게 '사람이 왔다'고 알리는 소리예요. 먹이는 주지 마세요." });
        if (M.t > 5) M.list = [];
      }
    } else M.list = [];

    // 그리기
    const put = (mesh: ReturnType<typeof useEvMeshes>, list: EvAnimal[], n: number) => {
      for (let i = 0; i < n; i++) {
        const a = list[i] ?? null;
        mesh.draw(i, a, a ? gnd.surface(a.x, a.z) - 0.04 : 0);
      }
      mesh.flush();
    };
    put(cows, C.list, EV_MAX.cow);
    put(ibex, I.list, EV_MAX.ibex);
    put(marmot, M.list, EV_MAX.marmot);
  });
  return (
    <>
      {cows.el}
      {ibex.el}
      {marmot.el}
    </>
  );
}
