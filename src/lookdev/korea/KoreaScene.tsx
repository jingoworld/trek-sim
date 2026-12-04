"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getGround, STAIR_W, type StairRun } from "../ground";
import { atmo, getRenderStyle, makeFlatMaterial, makeRockMaterial } from "../materials";
import type { QualitySpec } from "../quality";
import { getRegion } from "../region";
import { useLookDev } from "../store";
import { terrainHeight, type TerrainData } from "../terrainData";
import { buildRouteModel, walkState, type RouteModel } from "../walk";
import { leafTrees } from "../Forest";
import { koreaAudio } from "./koreaAudio";
import { courseInfo, distToLine, koreaState, loadKorea, surfaceAt, type KoreaData } from "./koreaData";

/**
 * 한국 산 장면 요소 (v2.39, region.korea 가 있는 지역만). 모두 InstancedMesh·병합 메시라 종류마다 그리기 1번:
 * 시냇물(1) · 화강암 바위(1) · 자갈(1) · 나무 기둥·쇠기둥(1) · 로프·쇠줄(1) · 데크 계단 디딤판(1) · 출입금지 표지(1)
 * · 떨어지는 단풍잎(1, 셰이더 애니메이션) · 아침 빛줄기(1, 상급 이상) · 화강암 봉우리(1) · 철계단 디딤판(1)·난간(1) → 최대 12번.
 */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function white(g: THREE.BufferGeometry) {
  const n = g.attributes.position.count;
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return g;
}

/** 코스 위 거리 d 의 점·진행 방향 */
function sampler(m: RouteModel) {
  return (d: number) => {
    const dd = THREE.MathUtils.clamp(d, 0, m.total);
    let lo = 0;
    let hi = m.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (m.cum[mid] <= dd) lo = mid;
      else hi = mid;
    }
    const a = m.pts[lo];
    const b = m.pts[hi];
    const seg = m.cum[hi] - m.cum[lo];
    const t = seg > 0 ? (dd - m.cum[lo]) / seg : 0;
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L };
  };
}

/** 둥근 화강암 바위: 매끈한 구를 눌러 납작하게, 절리(갈라진 금) 한두 줄을 안으로 파냄 */
function graniteGeo() {
  const ico = new THREE.IcosahedronGeometry(1, 2);
  ico.deleteAttribute("normal");
  ico.deleteAttribute("uv");
  const g = mergeVertices(ico);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // 양파 껍질처럼 벗겨진 둥근 덩어리 + 수직·수평 절리
    const joint = Math.exp(-((v.x * 0.8 + v.z * 0.6 - 0.15) ** 2) * 60) * 0.12 + Math.exp(-((v.y - 0.25) ** 2) * 80) * 0.07;
    const lump = Math.sin(v.x * 2.3 + v.z * 1.1) * 0.05;
    v.multiplyScalar(1 + lump - joint);
    if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.25;
    p.setXYZ(i, v.x, v.y * 0.72, v.z);
  }
  const out = g.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/**
 * 울산바위 같은 화강암 돔 봉우리 (v2.47): 위가 둥글고 옆이 가파르게 떨어지는 덩어리, 세로 절리(갈라진 틈) 여러 줄과
 * 양파 껍질처럼 벗겨진 가로 띠. 높이 1 기준(위쪽 끝 y = 0.72), 바닥은 땅속으로
 */
function knobGeo() {
  const ico = new THREE.IcosahedronGeometry(1, 3);
  ico.deleteAttribute("normal");
  ico.deleteAttribute("uv");
  const g = mergeVertices(ico);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ang = Math.atan2(v.z, v.x);
    // 세로 절리: 둘레를 따라 7 줄 홈 (위로 갈수록 얕게)
    const joint = Math.pow(Math.abs(Math.sin(ang * 3.5 + 0.7)), 18) * 0.13 * (1 - Math.max(0, v.y) * 0.6);
    // 벗겨진 가로 띠
    const sheet = Math.max(0, Math.sin(v.y * 9.0)) * 0.025;
    const lump = Math.sin(v.x * 3.1 + v.z * 1.7) * 0.04;
    const r = 1 + lump - joint - sheet;
    // 옆면은 가파르게(초타원), 위는 둥글게
    const k = Math.sign(v.y) * Math.pow(Math.abs(v.y), 0.8);
    p.setXYZ(i, v.x * r * 1.05, (v.y < -0.4 ? -0.4 + (v.y + 0.4) * 0.3 : k) * 0.72 * r, v.z * r * 1.05);
  }
  const out = g.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

const SIGN_W = 1.1;
function signTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 160;
  const x = c.getContext("2d")!;
  x.fillStyle = "#f4efe2";
  x.fillRect(0, 0, 256, 160);
  x.fillStyle = "#c8281e";
  x.fillRect(0, 0, 256, 54);
  x.fillStyle = "#fff";
  x.font = "bold 40px sans-serif";
  x.textAlign = "center";
  x.fillText("출입금지", 128, 42);
  x.fillStyle = "#2b2420";
  x.font = "bold 26px sans-serif";
  x.fillText("비법정 탐방로", 128, 92);
  x.font = "20px sans-serif";
  x.fillText("자연공원법 · 국립공원", 128, 130);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const MAX_POST = 2600;
const MAX_ROPE = 4600;
const MAX_STEP = 1600;
const MAX_PEBBLE = 2600;
const MAX_ROCK = 420;
const MAX_SIGN = 24;
const MAX_KNOB = 16;
const MAX_TREAD = 3200;
const MAX_RAIL = 2600;

/** 철계단 디딤판 한 단: 윗면 y=0, 아래로 높이 1 (단 높이만큼 늘림), 앞뒤 z ±0.5. 윗면은 밝은 쇠, 옆·앞은 어두운 쇠(그림자 쪽) */
function treadGeo() {
  const g = new THREE.BoxGeometry(STAIR_W, 1, 1).translate(0, -0.5, 0);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    // BoxGeometry 면 순서 +x,-x,+y,-y,+z,-z (면마다 정점 4개)
    const face = Math.floor(i / 4);
    const v = face === 2 ? 1.0 : face === 3 ? 0.4 : 0.62;
    c.set([v, v, v], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

/** 철계단 구간 d 의 디딤판 윗면 높이 */
function treadTop(run: StairRun, d: number) {
  let lo = 0;
  let hi = run.a.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (run.a[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  return run.top[lo];
}

export default function KoreaScene({ data, q }: { data: TerrainData; q: QualitySpec }) {
  const [k, setK] = useState<KoreaData | null>(null);
  useEffect(() => {
    let live = true;
    void loadKorea(getRegion().id).then((d) => live && setK(d));
    return () => {
      live = false;
    };
  }, []);

  const mats = useMemo(() => {
    const prop = makeFlatMaterial(1, 1, 1, "kprop", false, { albedo: "vec3(1.0)" });
    prop.vertexColors = true;
    const water = makeFlatMaterial(0.25, 0.42, 0.45, "kstream", false, {
      // 흐르는 물: 물빛 + 물살 반짝임(시간에 따라 흘러감)
      albedo: "mix(srgb(0.23,0.40,0.43), srgb(0.86,0.93,0.93), smoothstep(0.78, 0.97, sin(vWPos.x * 1.3 + vWPos.z * 0.9 - uTime * 4.0) * 0.5 + 0.5) * 0.8)",
      water: true,
    });
    const rock = makeRockMaterial();
    // 큰 화강암 돔 (울산바위): 회백색 바탕 + 빗물이 흘러내린 검은 세로 줄(물자국) + 아래쪽 이끼 낀 어두운 띠. 실사는 바위 결 법선
    const knob = makeFlatMaterial(0.8, 0.79, 0.76, "kknob", false, {
      albedo: `mix(mix(srgb(0.84,0.83,0.80), srgb(0.70,0.69,0.66), smoothstep(0.35, 0.75, fract(sin(floor(vWPos.x * 0.07 + vWPos.z * 0.05) * 12.9898) * 43758.5))),
        srgb(0.36,0.35,0.34), smoothstep(0.82, 0.97, sin(vWPos.x * 0.55 + sin(vWPos.z * 0.21) * 2.0 + vWPos.z * 0.31) * 0.5 + 0.5) * smoothstep(0.3, 0.9, sin(vWPos.y * 0.04 + vWPos.x * 0.013) * 0.5 + 0.5) * 0.85)`,
      bump: 1.0,
    });
    const sign = new THREE.MeshBasicMaterial({ map: signTexture(), side: THREE.DoubleSide });
    return { prop, water, rock, sign, knob };
  }, []);
  const geos = useMemo(() => {
    const post = white(new THREE.CylinderGeometry(0.06, 0.07, 1, 6).translate(0, 0.5, 0));
    const rope = white(new THREE.BoxGeometry(0.035, 0.035, 1).translate(0, 0, 0.5));
    const step = white(new THREE.BoxGeometry(1.7, 0.09, 0.34));
    const pebble = new THREE.IcosahedronGeometry(1, 0);
    const sign = new THREE.PlaneGeometry(SIGN_W, SIGN_W * 0.625);
    const rail = white(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5));
    return { post, rope, step, pebble, granite: graniteGeo(), sign, knob: knobGeo(), tread: treadGeo(), rail };
  }, []);
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose());
      mats.sign.map?.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geos, mats]
  );

  const posts = useRef<THREE.InstancedMesh>(null);
  const ropes = useRef<THREE.InstancedMesh>(null);
  const steps = useRef<THREE.InstancedMesh>(null);
  const pebbles = useRef<THREE.InstancedMesh>(null);
  const rocks = useRef<THREE.InstancedMesh>(null);
  const signs = useRef<THREE.InstancedMesh>(null);
  const knobs = useRef<THREE.InstancedMesh>(null);
  const treads = useRef<THREE.InstancedMesh>(null);
  const rails = useRef<THREE.InstancedMesh>(null);
  const course = useLookDev((s) => s.course);
  const reverse = useLookDev((s) => s.reverse);

  // ---- 코스 소품 배치 ----
  useEffect(() => {
    if (!k || !posts.current || !ropes.current || !steps.current || !pebbles.current || !rocks.current || !signs.current) return;
    const gnd = getGround(data);
    const model = buildRouteModel(data.features.route);
    const at = sampler(model);
    const info = courseInfo(k, course, reverse, model.total);
    koreaState.data = k;
    koreaState.course = info;
    const rand = rng(4242 + Math.round(model.total));
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const WOOD = new THREE.Color().setRGB(0.42, 0.3, 0.19, THREE.SRGBColorSpace);
    const ROPE = new THREE.Color().setRGB(0.78, 0.68, 0.5, THREE.SRGBColorSpace);
    const STEEL = new THREE.Color().setRGB(0.55, 0.57, 0.6, THREE.SRGBColorSpace);
    const DECK = new THREE.Color().setRGB(0.55, 0.4, 0.26, THREE.SRGBColorSpace);
    let np = 0;
    let nr = 0;
    const post = (x: number, z: number, h: number, c: THREE.Color) => {
      if (np >= MAX_POST) return null;
      const y = gnd.surface(x, z);
      m4.compose(v.set(x, y - 0.1, z), qt.identity(), sc.set(1, h + 0.1, 1));
      posts.current!.setMatrixAt(np, m4);
      posts.current!.setColorAt(np++, c);
      return new THREE.Vector3(x, y, z);
    };
    const rope = (a: THREE.Vector3, b: THREE.Vector3, h: number, c: THREE.Color) => {
      if (nr >= MAX_ROPE) return;
      const A = v.set(a.x, a.y + h, a.z).clone();
      const B = new THREE.Vector3(b.x, b.y + h, b.z);
      const L = A.distanceTo(B);
      if (L < 0.2 || L > 8) return;
      m4.lookAt(A, B, up);
      qt.setFromRotationMatrix(m4);
      // lookAt 은 -z 를 향하게 하므로 B→A 로 만들고 시작점을 B 로
      m4.compose(B, qt, sc.set(1, 1, L));
      ropes.current!.setMatrixAt(nr, m4);
      ropes.current!.setColorAt(nr++, c);
    };
    // 1) 로프 난간 (양옆 1.9 m, 3 m 간격, 로프 두 줄)
    for (const [a, b] of info?.fence ?? []) {
      for (const side of [-1, 1]) {
        let prev: THREE.Vector3 | null = null;
        for (let d = a; d <= b; d += 3) {
          const s = at(d);
          if (gnd.kindAt(s.x, s.z) !== 0) {
            prev = null;
            continue;
          }
          const p = post(s.x - s.tz * side * 1.9, s.z + s.tx * side * 1.9, 0.95, WOOD);
          if (!p) break;
          if (prev) {
            rope(prev, p, 0.85, ROPE);
            rope(prev, p, 0.5, ROPE);
          }
          prev = p;
        }
      }
    }
    // 2) 쇠난간(쇠줄): 왼쪽 0.9 m, 2.5 m 간격 쇠기둥 + 쇠줄 한 줄
    for (const [a, b] of info?.cable ?? []) {
      let prev: THREE.Vector3 | null = null;
      for (let d = a; d <= b; d += 2.5) {
        const s = at(d);
        const p = post(s.x + s.tz * 0.9, s.z - s.tx * 0.9, 0.9, STEEL);
        if (!p) break;
        if (prev) rope(prev, p, 0.88, STEEL);
        prev = p;
      }
    }
    // 3) 데크 계단 디딤판 (0.5 m 간격) · 4) 자갈길 자갈
    let ns = 0;
    let nb = 0;
    for (const [a, b, kind] of info?.surface ?? []) {
      if (kind === "deck") {
        for (let d = a + 0.25; d < b && ns < MAX_STEP; d += 0.5) {
          const s = at(d);
          const y = gnd.surface(s.x, s.z);
          qt.setFromAxisAngle(up, Math.atan2(s.tx, s.tz));
          m4.compose(v.set(s.x, y + 0.03, s.z), qt, sc.set(1, 1, 1));
          steps.current.setMatrixAt(ns, m4);
          steps.current.setColorAt(ns++, col.copy(DECK).multiplyScalar(0.88 + rand() * 0.2));
        }
      } else if (kind === "gravel") {
        for (let d = a; d < b && nb < MAX_PEBBLE; d += 0.45) {
          const s = at(d);
          const o = (rand() - 0.5) * 2.6;
          const x = s.x - s.tz * o;
          const z = s.z + s.tx * o;
          const r = 0.06 + rand() * rand() * 0.2;
          qt.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
          m4.compose(v.set(x, gnd.surface(x, z) + r * 0.2, z), qt, sc.set(r, r * 0.6, r * 1.2));
          pebbles.current.setMatrixAt(nb++, m4);
        }
      }
    }
    // 5) 화강암 바위: 코스 250 m 안 가파른 비탈·높은 곳, 슬랩 구간 둘레
    let nk = 0;
    const g = data.near.grid;
    for (let tries = 0; tries < 9000 && nk < MAX_ROCK; tries++) {
      const s = at(rand() * model.total);
      const ang = rand() * Math.PI * 2;
      const dist = 6 + rand() * rand() * 250;
      const x = s.x + Math.cos(ang) * dist;
      const z = s.z + Math.sin(ang) * dist;
      if (x < g.x0 || z < g.z0) continue;
      const y = terrainHeight(data, x, z);
      const sl = Math.hypot(terrainHeight(data, x + 4, z) - terrainHeight(data, x - 4, z), terrainHeight(data, x, z + 4) - terrainHeight(data, x, z - 4)) / 8;
      if (sl < 0.45 && y < 560) continue;
      if (gnd.onTrail(x, z)) continue;
      const r = 0.8 + rand() * rand() * 4.5;
      qt.setFromAxisAngle(up, rand() * 6.3);
      m4.compose(v.set(x, y - r * 0.15, z), qt, sc.set(r * (0.9 + rand() * 0.5), r, r * (0.8 + rand() * 0.4)));
      rocks.current.setMatrixAt(nk++, m4);
    }
    // 6) 비법정 탐방로 입구: 로프 두 줄로 막고 출입금지 표지
    let ng = 0;
    for (const u of k.unofficial) {
      if (u.gateDist > 40 || ng >= MAX_SIGN) continue;
      const [gx, gz] = u.gate;
      const near = u.pts[0][0] === gx && u.pts[0][1] === gz ? u.pts[Math.min(2, u.pts.length - 1)] : u.pts[Math.max(0, u.pts.length - 3)];
      const dx = near[0] - gx;
      const dz = near[1] - gz;
      const L = Math.hypot(dx, dz) || 1;
      const nx = -dz / L;
      const nz = dx / L;
      const a = post(gx + nx * 1.6, gz + nz * 1.6, 1.0, WOOD);
      const b = post(gx - nx * 1.6, gz - nz * 1.6, 1.0, WOOD);
      if (a && b) {
        rope(a, b, 0.9, col.setRGB(0.85, 0.75, 0.2));
        rope(a, b, 0.55, col.setRGB(0.85, 0.75, 0.2));
        const y = (a.y + b.y) / 2;
        qt.setFromAxisAngle(up, Math.atan2(-dx, -dz));
        m4.compose(v.set(gx, y + 1.2, gz), qt, sc.set(1, 1, 1));
        signs.current.setMatrixAt(ng++, m4);
      }
    }
    for (const [mesh, n] of [
      [posts.current, np],
      [ropes.current, nr],
      [steps.current, ns],
      [pebbles.current, nb],
      [rocks.current, nk],
      [signs.current, ng],
    ] as const) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [k, data, course, reverse]);

  // ---- 철계단 (v2.48, 울산바위): 디딤판(쇠 발판 단) + 양쪽 쇠난간 (기둥 1.5 m 간격, 손잡이·중간대 두 줄) ----
  // 디딤판 높이는 ground.ts 가 걷는 높이로 쓰는 값과 같음 → 캐릭터가 한 단씩 밟고 오름. 코스 선택과 상관없이 늘 있음
  useEffect(() => {
    const T = treads.current;
    const Rm = rails.current;
    if (!T || !Rm) return;
    const gnd = getGround(data);
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    // 국립공원 철계단: 짙은 회갈색 도장 쇠, 손잡이는 조금 밝은 은회색
    const TREAD = new THREE.Color().setRGB(0.36, 0.35, 0.34, THREE.SRGBColorSpace);
    const RAIL = new THREE.Color().setRGB(0.6, 0.61, 0.62, THREE.SRGBColorSpace);
    let nt = 0;
    let nr = 0;
    const seg = (A: THREE.Vector3, B: THREE.Vector3, w: number) => {
      if (nr >= MAX_RAIL) return;
      const L = A.distanceTo(B);
      if (L < 0.05) return;
      m4.lookAt(A, B, up);
      qt.setFromRotationMatrix(m4);
      m4.compose(B, qt, sc.set(w, w, L));
      Rm.setMatrixAt(nr, m4);
      Rm.setColorAt(nr++, RAIL);
    };
    for (const run of gnd.stairs) {
      // 디딤판 (긴 층계참은 1 m 조각으로 나눠 굽은 길을 따라감)
      for (let k = 0; k < run.a.length && nt < MAX_TREAD; k++) {
        const len = run.b[k] - run.a[k];
        const parts = Math.max(1, Math.ceil(len / 1.0));
        for (let q = 0; q < parts && nt < MAX_TREAD; q++) {
          const a = run.a[k] + (len * q) / parts;
          const dd = len / parts;
          const p = gnd.along(run.si, a + dd / 2);
          qt.setFromAxisAngle(up, Math.atan2(p.tx, p.tz));
          // 앞뒤로 2 cm 겹쳐 틈이 보이지 않게
          m4.compose(v.set(p.x, run.top[k], p.z), qt, sc.set(1, run.top[k] - run.bot[k], dd + 0.04));
          T.setMatrixAt(nt, m4);
          T.setColorAt(nt++, col.copy(TREAD).multiplyScalar(0.94 + ((k * 7919) % 13) / 100));
        }
      }
      // 쇠난간: 양쪽, 기둥 1.5 m 간격
      for (const side of [-1, 1]) {
        const o = side * (STAIR_W / 2 + 0.02);
        let prevTop: THREE.Vector3 | null = null;
        let prevMid: THREE.Vector3 | null = null;
        for (let d = run.d0 + 0.3; d < run.d1 - 0.3; d += 1.5) {
          const p = gnd.along(run.si, d);
          const x = p.x - p.tz * o;
          const z = p.z + p.tx * o;
          const y = treadTop(run, d);
          const top = new THREE.Vector3(x, y + 1.0, z);
          const mid = new THREE.Vector3(x, y + 0.52, z);
          seg(new THREE.Vector3(x, y - 0.1, z), top, 0.05);
          if (prevTop && prevMid) {
            seg(prevTop, top, 0.045);
            seg(prevMid, mid, 0.03);
          }
          prevTop = top;
          prevMid = mid;
        }
      }
    }
    for (const [mesh, n] of [
      [T, nt],
      [Rm, nr],
    ] as const) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [data]);

  // ---- 화강암 바위산 봉우리 (울산바위) ----
  useEffect(() => {
    const K = knobs.current;
    const ms = getRegion().korea?.massif;
    if (!K) return;
    const A = ms && data.landmarks.find((l) => l.name === ms.a);
    const B = ms && data.landmarks.find((l) => l.name === ms.b);
    if (!ms || !A || !B) {
      K.count = 0;
      return;
    }
    const rand = rng(8128);
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const dirYaw = Math.atan2(B.x - A.x, B.z - A.z);
    let n = 0;
    for (let i = 0; i < ms.n && n < MAX_KNOB; i++) {
      // 동쪽 끝 정상 전망대(코스 끝) 40 m 안은 비움 — 사람이 서는 곳
      const t = 0.1 + (i / Math.max(1, ms.n - 1)) * 0.92;
      const side = (rand() - 0.5) * ms.size * 1.1;
      const x = A.x + (B.x - A.x) * t + Math.cos(dirYaw) * side;
      const z = A.z + (B.z - A.z) * t - Math.sin(dirYaw) * side;
      const sx = ms.size * (0.7 + rand() * 0.5);
      const sy = ms.size * (1.0 + rand() * 0.7);
      // 둥근 봉우리가 바위 덩어리 위로 20~40 m 솟음 (꼭대기 = top - 0~30 m)
      const top = ms.top - rand() * 30;
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), dirYaw + (rand() - 0.5) * 0.6);
      m4.compose(new THREE.Vector3(x, top - sy * 0.72, z), qt, new THREE.Vector3(sx, sy, sx * (0.7 + rand() * 0.4)));
      K.setMatrixAt(n++, m4);
    }
    K.count = n;
    K.instanceMatrix.needsUpdate = true;
    K.computeBoundingSphere();
  }, [data]);

  // ---- 시냇물 리본 (병합 메시 하나) ----
  const stream = useMemo(() => {
    if (!k) return null;
    const pos: number[] = [];
    const idx: number[] = [];
    for (const line of k.streams) {
      const base = pos.length / 3;
      for (let i = 0; i < line.length; i++) {
        const [x, z] = line[i];
        const [px, pz] = line[Math.max(0, i - 1)];
        const [qx, qz] = line[Math.min(line.length - 1, i + 1)];
        const tx = qx - px;
        const tz = qz - pz;
        const L = Math.hypot(tx, tz) || 1;
        // 물길 폭 1.2~2.4 m (아래로 갈수록 넓게), 가로 양쪽 지형 중 낮은 쪽에 맞춤
        const w = 0.6 + (i / line.length) * 0.6;
        const nx = (-tz / L) * w;
        const nz = (tx / L) * w;
        const y = Math.min(terrainHeight(data, x, z), terrainHeight(data, x + nx * 2, z + nz * 2), terrainHeight(data, x - nx * 2, z - nz * 2)) + 0.25;
        pos.push(x + nx, y, z + nz, x - nx, y, z - nz);
        if (i > 0) {
          const o = base + i * 2;
          idx.push(o - 2, o - 1, o, o - 1, o + 1, o);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [k, data]);
  useEffect(() => () => stream?.dispose(), [stream]);

  return (
    <>
      <instancedMesh ref={posts} args={[geos.post, mats.prop, MAX_POST]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={ropes} args={[geos.rope, mats.prop, MAX_ROPE]} frustumCulled={false} />
      <instancedMesh ref={steps} args={[geos.step, mats.prop, MAX_STEP]} receiveShadow castShadow frustumCulled={false} />
      <instancedMesh ref={pebbles} args={[geos.pebble, mats.rock, MAX_PEBBLE]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={rocks} args={[geos.granite, mats.rock, MAX_ROCK]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={signs} args={[geos.sign, mats.sign, MAX_SIGN]} frustumCulled={false} />
      <instancedMesh ref={knobs} args={[geos.knob, mats.knob, MAX_KNOB]} castShadow receiveShadow />
      <instancedMesh ref={treads} args={[geos.tread, mats.prop, MAX_TREAD]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={rails} args={[geos.rail, mats.prop, MAX_RAIL]} castShadow frustumCulled={false} />
      {stream && <mesh geometry={stream} material={mats.water} receiveShadow />}
      {getRegion().korea?.autumn && q.trees && <FallingLeaves count={420} />}
      {q.trees && q.decimate === 1 && <LightShafts data={data} />}
      <KoreaTick data={data} />
    </>
  );
}

// ---------------------------------------------------------------- 떨어지는 단풍잎 (셰이더 애니메이션, 그리기 1번)
// 실제로 심긴 활엽수(Forest.leafTrees) 가운데 캐릭터에 가까운 나무들의 수관에서만 떨어져 그 나무 밑동 둘레에 내려앉음.
// 나무가 없는 곳(화강암 슬랩·정상·빈터)에는 잎이 없음. 숲을 그리지 않는 중급·하급도 잎 없음
const LEAF_TREES = 48; // 잎을 떨어뜨리는 가까운 나무 수
const LEAF_RANGE = 45; // m
const LEAF_U = { uLight: { value: 1 } };
const SHAFT_U = { uStrength: { value: 0 } };
function FallingLeaves({ count }: { count: number }) {
  const [geo, mat] = useMemo(() => {
    const base = new THREE.PlaneGeometry(0.13, 0.1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.attributes.position);
    g.setAttribute("uv", base.attributes.uv);
    const seed = new Float32Array(count * 4);
    const color = new Float32Array(count * 3);
    const r = rng(77);
    const pal = [
      [0.78, 0.2, 0.12],
      [0.9, 0.45, 0.12],
      [0.92, 0.72, 0.22],
      [0.62, 0.4, 0.2],
    ];
    // 수묵화·스케치는 먹·연필 톤에 맞게 색을 거의 빼고, 민화는 그대로(원색)
    const mono = ["sumuk", "sketch"].includes(getRenderStyle());
    for (let i = 0; i < count; i++) {
      seed.set([r(), r(), r(), 0.5 + r() * 0.7], i * 4);
      const c = new THREE.Color().setRGB(...(pal[Math.floor(r() * pal.length)] as [number, number, number]), THREE.SRGBColorSpace);
      if (mono) {
        const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
        c.lerp(new THREE.Color(l, l, l), 0.8);
      }
      color.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
    g.setAttribute("aCol", new THREE.InstancedBufferAttribute(color, 3));
    // 잎마다 맡은 나무 (x, 밑동 y, z, 높이 — 높이 0 이면 숨김)
    g.setAttribute("aTree", new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    g.instanceCount = count;
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: atmo.uTime, uLight: LEAF_U.uLight },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute vec3 aCol; attribute vec4 aTree;
        uniform float uTime;
        varying vec3 vCol; varying float vShade;
        void main() {
          if (aTree.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float t = uTime;
          float hgt = aTree.w;
          // 수관(나무 높이의 55~90 %)에서 떨어져 밑동 높이까지
          float y0 = hgt * (0.55 + 0.35 * aSeed.y);
          float f = fract(aSeed.z + t * aSeed.w / y0);
          // 수관 반경 안 출발점 + 떨어지며 바람에 밀림
          float R = hgt * 0.27;
          float ang = aSeed.x * 6.2832;
          float rad = sqrt(fract(aSeed.x * 7.13 + aSeed.y * 3.1)) * R;
          vec3 p = vec3(cos(ang) * rad, y0 * (1.0 - f) + 0.05, sin(ang) * rad);
          p.x += f * 1.6;
          float ph = t * (1.5 + aSeed.x) + aSeed.y * 6.28;
          p.x += sin(ph) * 0.45 * (1.0 - f * 0.5); p.z += cos(ph * 0.8) * 0.35;
          // 잎 돌기, 바닥에 닿기 직전엔 작아져 사라짐
          float a = t * (2.0 + aSeed.z * 3.0) + aSeed.x * 6.28;
          float b = t * (1.3 + aSeed.y * 2.0);
          vec3 q = position * (1.0 - smoothstep(0.93, 1.0, f));
          q = vec3(q.x, q.y * cos(a), q.y * sin(a));
          q = vec3(q.x * cos(b) - q.z * sin(b), q.y, q.x * sin(b) + q.z * cos(b));
          vec3 wp = aTree.xyz + p + q;
          vShade = 0.65 + 0.35 * abs(sin(a));
          vCol = aCol;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vShade; uniform float uLight;
        void main() {
          gl_FragColor = vec4(vCol * vShade * uLight, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    return [g, m] as const;
  }, [count]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  const last = useRef({ x: Infinity, z: Infinity, ver: -1 });
  useFrame(({ camera }) => {
    LEAF_U.uLight.value = THREE.MathUtils.clamp(0.25 + atmo.uSunDir.value.y * 3, 0.25, 1);
    const st = useLookDev.getState();
    const c = st.mode === "walk" ? walkState.pos : camera.position;
    const L = last.current;
    if (L.ver === leafTrees.ver && Math.hypot(c.x - L.x, c.z - L.z) < 6) return;
    last.current = { x: c.x, z: c.z, ver: leafTrees.ver };
    // 가까운 활엽수 고르기
    const T = leafTrees.data;
    const near: { i: number; d: number }[] = [];
    for (let i = 0; i < leafTrees.n; i++) {
      const d = Math.hypot(T[i * 4] - c.x, T[i * 4 + 2] - c.z);
      if (d < LEAF_RANGE) near.push({ i, d });
    }
    near.sort((a, b) => a.d - b.d);
    const k = Math.min(LEAF_TREES, near.length);
    const attr = geo.getAttribute("aTree") as THREE.InstancedBufferAttribute;
    for (let j = 0; j < count; j++) {
      if (!k) {
        attr.setXYZW(j, 0, 0, 0, 0);
        continue;
      }
      const o = near[j % k].i * 4;
      attr.setXYZW(j, T[o], T[o + 1], T[o + 2], T[o + 3]);
    }
    attr.needsUpdate = true;
  });
  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
}

// ---------------------------------------------------------------- 아침 햇살 빛줄기 (상급 이상, 가산 혼합, 그리기 1번)
const SHAFTS = 26;
function LightShafts({ data }: { data: TerrainData }) {
  const [geo, mat] = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0); // 위(0) → 아래(-1)
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.attributes.position);
    g.setAttribute("uv", base.attributes.uv);
    g.setAttribute("aPos", new THREE.InstancedBufferAttribute(new Float32Array(SHAFTS * 4), 4));
    g.instanceCount = SHAFTS;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uSunDir: atmo.uSunDir, uStrength: SHAFT_U.uStrength, uTime: atmo.uTime },
      vertexShader: /* glsl */ `
        attribute vec4 aPos; // xyz = 수관 높이 시작점, w = 폭
        uniform vec3 uSunDir;
        varying vec2 vUv; varying float vSeed; varying float vCam;
        void main() {
          vec3 axis = -normalize(uSunDir);           // 빛이 내려가는 방향
          vec3 toCam = normalize(cameraPosition - aPos.xyz);
          vec3 side = normalize(cross(axis, toCam));
          float len = 26.0;
          vec3 wp = aPos.xyz + side * position.x * aPos.w + axis * (-position.y) * len;
          vUv = uv; vSeed = aPos.x * 0.13 + aPos.z * 0.07; vCam = distance(wp, cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStrength; uniform float uTime;
        varying vec2 vUv; varying float vSeed; varying float vCam;
        void main() {
          float across = sin(vUv.x * 3.14159);
          across *= across;
          float along = smoothstep(1.0, 0.75, vUv.y) * smoothstep(0.0, 0.5, vUv.y); // 위·아래 끝은 흐리게
          float flick = 0.75 + 0.25 * sin(uTime * 0.6 + vSeed * 17.0);
          // 카메라 바로 앞을 지나는 빛줄기는 지우기 (화면 전체가 뿌옇게 되지 않게)
          float a = across * along * flick * uStrength * smoothstep(8.0, 22.0, vCam);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a, 1.0);
        }`,
    });
    return [g, m] as const;
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  const last = useRef({ x: Infinity, z: Infinity });
  useFrame(({ camera }) => {
    // 해가 낮은 아침(해 높이 3~35°, 오전에 더 진하게)·숲 속에서만
    const el = Math.asin(THREE.MathUtils.clamp(atmo.uSunDir.value.y, -1, 1)) * THREE.MathUtils.RAD2DEG;
    const morning = atmo.uSunDir.value.x > 0 ? 1 : 0.55; // 해가 동쪽(+x)이면 오전
    const want = el < 3 || el > 38 ? 0 : Math.min(1, (el - 3) / 5) * (1 - Math.max(0, (el - 22) / 16)) * morning * 0.16 * koreaState.forest;
    SHAFT_U.uStrength.value += (want - SHAFT_U.uStrength.value) * 0.05;
    const st = useLookDev.getState();
    const c = st.mode === "walk" ? walkState.pos : camera.position;
    if (Math.hypot(c.x - last.current.x, c.z - last.current.z) < 8) return;
    last.current = { x: c.x, z: c.z };
    // 캐릭터 둘레 15 m 격자 칸마다 결정적으로 (걸어도 빛줄기가 따라오지 않고 제자리)
    const a = geo.getAttribute("aPos") as THREE.InstancedBufferAttribute;
    const veg = data.veg;
    let n = 0;
    const cx = Math.floor(c.x / 15);
    const cz = Math.floor(c.z / 15);
    for (let i = -4; i <= 4 && n < SHAFTS; i++)
      for (let j = -4; j <= 4 && n < SHAFTS; j++) {
        const r = rng((cx + i) * 7919 + (cz + j) * 104729)();
        if (r > 0.42) continue;
        const x = (cx + i + r * 2) * 15;
        const z = (cz + j + ((r * 7) % 1)) * 15;
        if (veg) {
          const g = data.near.grid;
          const vx = Math.floor((x - g.x0) / veg.res);
          const vz = Math.floor((z - g.z0) / veg.res);
          if (vx < 0 || vz < 0 || vx >= veg.width || vz >= veg.height || veg.px[(vz * veg.width + vx) * 4] < 80) continue;
        }
        a.setXYZW(n++, x, terrainHeight(data, x, z) + 17, z, 1.5 + r * 6);
      }
    for (; n < SHAFTS; n++) a.setXYZW(n, 0, -9999, 0, 0);
    a.needsUpdate = true;
  });
  // 실사·수묵화·스케치에서는 빛줄기를 약하게 (스타일 구별 · 실사는 볼류메트릭 구름 조명)
  const style = getRenderStyle();
  if (style === "sumuk" || style === "sketch") return null;
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
}

// ---------------------------------------------------------------- 소리·노면·비법정 탐방로 판정 (5 Hz)
function KoreaTick({ data }: { data: TerrainData }) {
  const acc = useRef(0);
  const warned = useRef(-1e9);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const st = useLookDev.getState();
    const p = walkState.pos;
    acc.current += dt;
    if (acc.current > 0.2) {
      acc.current = 0;
      const k = koreaState.data;
      if (k) {
        let sd = Infinity;
        for (const s of k.streams) {
          const [x0, z0] = s[0];
          if (Math.abs(x0 - p.x) > 3000 || Math.abs(z0 - p.z) > 3000) continue;
          sd = Math.min(sd, distToLine(s, p.x, p.z));
        }
        koreaState.streamDist = sd;
        koreaState.surface = st.mode === "walk" && st.hud.offRoute < 4 ? surfaceAt(koreaState.course, walkState.d) : "dirt";
        // 비법정 탐방로: 샛길 4 m 안 + 코스에서 8 m 넘게 벗어남
        let on = false;
        if (st.mode === "walk" && st.hud.offRoute > 8) for (const u of k.unofficial) if (distToLine(u.pts, p.x, p.z) < 4) on = true;
        if (on && !koreaState.unofficial && performance.now() - warned.current > 45000) {
          warned.current = performance.now();
          st.showToast({
            title: "⚠ 비법정 탐방로 — 출입금지 구역",
            note: "국립공원이 정하지 않은 샛길입니다. 낙석·추락 사고와 식생 훼손 때문에 막아 둔 길로, 들어가면 자연공원법에 따라 과태료(최대 50만 원) 대상입니다. 초록 화살표를 따라 정규 탐방로로 돌아가세요.",
          });
        }
        koreaState.unofficial = on;
      }
      const veg = data.veg;
      if (veg) {
        const g = data.near.grid;
        const vx = Math.floor((p.x - g.x0) / veg.res);
        const vz = Math.floor((p.z - g.z0) / veg.res);
        koreaState.forest = vx >= 0 && vz >= 0 && vx < veg.width && vz < veg.height ? veg.px[(vz * veg.width + vx) * 4] / 255 : 0;
      }
    }
    koreaAudio.update(dt, {
      streamDist: koreaState.streamDist,
      forest: koreaState.forest,
      day: atmo.uSunDir.value.y > 0.05,
      moving: st.mode === "walk" && walkState.moving,
      speedKmh: walkState.speedKmh,
      surface: koreaState.surface,
      wind: getRegion().wind ?? 3,
    });
  });
  return null;
}

