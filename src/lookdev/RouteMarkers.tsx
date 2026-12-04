"use client";
/* eslint-disable react-hooks/immutability -- useFrame 루프에서 인스턴스 행렬을 직접 갱신 */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial, makeTerrainMaterial, makeTrailMaterial, styleSpec } from "./materials";
import { useLookDev } from "./store";
import Ferrata from "./Ferrata";
import { getGround, STEP, type Ground } from "./ground";
import { smoothNormalAt, smoothTerrain, vegTex, type TerrainData } from "./terrainData";
import { buildRouteModel, locate, walkState, type RouteModel } from "./walk";

/** 코스 위 거리 d 의 위치·진행 방향 */
function sampleRoute(m: RouteModel, d: number) {
  const { i, t } = locate(m, d);
  const a = m.pts[i];
  const b = m.pts[Math.min(i + 1, m.pts.length - 1)];
  const p = new THREE.Vector3().lerpVectors(a, b, t);
  // 방향은 앞뒤 8 m 를 보고 매끄럽게
  const f = locate(m, d + 8);
  const k = locate(m, d - 8);
  const pf = m.pts[Math.min(f.i + 1, m.pts.length - 1)];
  const pk = m.pts[k.i];
  const dir = new THREE.Vector3(pf.x - pk.x, 0, pf.z - pk.z).normalize();
  return { p, dir };
}

// ---------- 코스: 정밀 지면(±8 m) + 평평한 흙길 노면 ----------
// 정밀 지면 단면 (m). ±6.5 m 밖은 원래 지형과 같고, 거친 지형은 ±6.5 m 안을 그리지 않는다
// 바깥 6.5~11 m 는 원래 지형과 같은 높이 — 굽은 길 안쪽·래스터 경계에서도 거친 지형의 빈 구멍을 넉넉히 덮음
const CORR = [-11, -8, -6.5, -4.5, -3.2, -2.4, -1.6, 0, 1.6, 2.4, 3.2, 4.5, 6.5, 8, 11];
/**
 * 큰 지도(v2.20): 길 래스터가 거칠면(10~20 m/px) 거친 지형의 구멍 경계가 ±res/2 어긋남 → 구멍을 ±(11 + res/2) 로 넓히고
 * (build_features.py) 정밀 지면도 바깥에 원래 지형과 같은 높이의 띠를 덧대 ±(11 + 1.6·res) 까지 덮는다.
 * 전에는 길옆 깎은 비탈 위로 거친 지형이 선반처럼 튀어나와 화면을 가렸음 (오트 루트·알라이 모바일)
 */
function corrFor(res: number) {
  if (res <= 6) return CORR;
  const a = Math.round(11 + res);
  const b = Math.round(11 + 1.6 * res);
  return [-b, -a, ...CORR, a, b];
}
// 흙길: 노면(±1.6 m) + 가장자리 풀이 침범하는 구간(±2.4 m). 정밀 지면 단면과 같은 위치라 정확히 겹침
const RIB = [-2.4, -1.6, 0, 1.6, 2.4];
const RIB_ACROSS = [0, 0.6, 1, 0.6, 0];

/** stride: 단면을 몇 개마다 쓸지 (2 = 4 m 간격). 노면은 σ 6 m 로 다듬어져 있어 4~6 m 간격이면 충분 */
function stripGeometry(ground: Ground, cols: number[], color?: number[], lift = 0, stride = 2, surface = false, smoothN?: SmoothN) {
  const parts = ground.sections.map((s) => stripSection(ground, s.start, s.end, cols, color, lift, stride, surface, smoothN));
  const g = mergeGeometries(parts);
  return g;
}

/** 둘레 지형의 큰 면 법선 (Sable 애니) */
type SmoothN = (x: number, z: number, out: THREE.Vector3) => THREE.Vector3;

function stripSection(
  ground: Ground,
  start: number,
  end: number,
  cols: number[],
  color: number[] | undefined,
  lift: number,
  stride: number,
  surface: boolean,
  smoothN?: SmoothN
) {
  const pos: number[] = [];
  const bedW: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const nc = cols.length;
  const rows: number[] = [];
  // 비아페라타·터널 구간은 단면을 모두 사용 (좁고 가팔라서)
  for (let i = start; i < end; ) {
    rows.push(i);
    i += ground.kind[i] ? 1 : stride;
  }
  if (rows[rows.length - 1] !== end - 1) rows.push(end - 1);
  rows.forEach((i, r) => {
    const nx = -ground.tz[i];
    const nz = ground.tx[i];
    // 비아페라타·터널 구간은 좁게 (원래 지형 위에 바위 턱만 얹음)
    const narrow = ground.kind[i] ? Math.min(1, 2.2 / Math.max(...cols.map(Math.abs))) : 1;
    cols.forEach((o0, c) => {
      const o = o0 * narrow;
      const x = ground.cx[i] + nx * o;
      const z = ground.cz[i] + nz * o;
      const t = ground.terrain(x, z);
      const w = ground.weight(i, o, surface);
      pos.push(x, t + (ground.bed[i] - t) * w + lift, z);
      bedW.push(w);
      if (color) col.push(color[c], ((i - start) * STEP) / 100, 0);
    });
    if (r > 0) {
      const b0 = (r - 1) * nc;
      const b1 = r * nc;
      for (let c = 0; c < nc - 1; c++) idx.push(b0 + c, b1 + c, b0 + c + 1, b0 + c + 1, b1 + c, b1 + c + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (color) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 노멀이 아래를 향하면 감기 방향 뒤집기
  if (g.getAttribute("normal").getY(Math.floor(nc / 2)) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  if (smoothN) {
    // Sable 애니: 바깥(원래 지형과 같은 높이)은 둘레 지형과 같은 큰 면 법선, 노면 쪽으로 갈수록 이 메시의 법선
    const nA = g.getAttribute("normal") as THREE.BufferAttribute;
    const pA = g.getAttribute("position") as THREE.BufferAttribute;
    const sn = new THREE.Vector3();
    const gn = new THREE.Vector3();
    for (let v = 0; v < nA.count; v++) {
      smoothN(pA.getX(v), pA.getZ(v), sn);
      gn.fromBufferAttribute(nA, v);
      const w = bedW[v] ?? 0;
      sn.lerp(gn, w).normalize();
      nA.setXYZ(v, sn.x, sn.y, sn.z);
    }
    nA.needsUpdate = true;
  }
  return g;
}

function TrailBed({ data, ground, stride }: { data: TerrainData; ground: Ground; stride: number }) {
  const [corrGeo, corrMat, ribGeo, ribMat] = useMemo(() => {
    const anime = styleSpec().smoothNormals; // 큰 면 명암 스타일: 코스 정밀 지면도 흐린 법선
    const sm = anime ? smoothTerrain(data) : null;
    const g = data.near.grid;
    const tr = data.features.trailsRaster;
    const rect = new THREE.Vector4(g.x0, g.z0, g.x0 + (g.width - 1) * g.cell, g.z0 + (g.height - 1) * g.cell);
    const trailRect = new THREE.Vector4(tr.x0, tr.z0, (tr.width - 1) * tr.res, (tr.height - 1) * tr.res);
    return [
      stripGeometry(ground, corrFor(tr.res), undefined, 0, stride, true, anime ? (x, z, out) => smoothNormalAt(data, sm!, x, z, out) : undefined),
      makeTerrainMaterial(false, rect, { tex: data.trails, rect: trailRect, veg: vegTex(data) }, true),
      stripGeometry(ground, RIB, RIB_ACROSS, 0.03, stride),
      makeTrailMaterial(),
    ] as const;
  }, [data, ground, stride]);
  return (
    <>
      <mesh geometry={corrGeo} material={corrMat} receiveShadow castShadow />
      <mesh geometry={ribGeo} material={ribMat} receiveShadow />
    </>
  );
}

// ---------- 초록 화살표 이정표 (머리 위, 앞쪽 300 m 만) ----------
const ARROW_GAP = 30; // m
const ARROW_AHEAD = 300; // m
const ARROW_HEIGHT = 3.0; // 지면 위 (사람 키 1.75 m 보다 높게)
const MAX_ARROWS = Math.ceil(ARROW_AHEAD / ARROW_GAP) + 1;

function arrowGeometry() {
  // 두 겹 쉐브론(») 모양, +z 방향을 가리킴
  const chevron = (z0: number) => {
    const s = new THREE.Shape();
    s.moveTo(-0.55, z0 - 0.35);
    s.lineTo(0, z0 + 0.2);
    s.lineTo(0.55, z0 - 0.35);
    s.lineTo(0.55, z0 - 0.05);
    s.lineTo(0, z0 + 0.5);
    s.lineTo(-0.55, z0 - 0.05);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false });
    // Shape 는 xy 평면 → 바닥에 눕히기 (y 를 z 로)
    g.rotateX(Math.PI / 2);
    return g;
  };
  const g = mergeGeometries([chevron(0), chevron(-0.55)]);
  // 뒤에서 보이도록 앞쪽을 들어 기울임
  g.rotateX(-0.75);
  return g;
}

function GuideArrows({ model, ground }: { model: RouteModel; ground: Ground }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const on = useLookDev((s) => s.mode === "walk" && s.route);
  const [geo, mat] = useMemo(() => {
    const m = makeFlatMaterial(0.42, 0.78, 0.45, "arrow");
    // 그늘에서도 읽히도록 약한 자체 발광
    m.emissive = new THREE.Color("#2f6b34");
    return [arrowGeometry(), m] as const;
  }, []);
  const arrows = useMemo(() => {
    const out: { p: THREE.Vector3; yaw: number; d: number }[] = [];
    for (let d = ARROW_GAP; d < model.total - 10; d += ARROW_GAP) {
      const { p, dir } = sampleRoute(model, d);
      p.y = ground.height(p.x, p.z);
      out.push({ p, yaw: Math.atan2(dir.x, dir.z), d });
    }
    return out;
  }, [model, ground]);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const pv = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const im = ref.current;
    if (!im) return;
    const d0 = walkState.d + 6;
    let n = 0;
    for (const a of arrows) {
      if (a.d < d0 || a.d > d0 + ARROW_AHEAD || n >= MAX_ARROWS) continue;
      const ahead = (a.d - d0) / ARROW_AHEAD;
      // 가까이 다가오면 커지고, 멀면 작아지며 사라짐
      const s = THREE.MathUtils.smoothstep(a.d - d0, 0, 12) * (1 - THREE.MathUtils.smoothstep(ahead, 0.7, 1)) * 1.1;
      q.setFromAxisAngle(up, a.yaw);
      pv.copy(a.p);
      pv.y += ARROW_HEIGHT + Math.sin(clock.elapsedTime * 2 + a.d * 0.1) * 0.15;
      m4.compose(pv, q, sc.set(s, s, s));
      im.setMatrixAt(n++, m4);
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  });

  if (!on) return null;
  return <instancedMesh ref={ref} args={[geo, mat, MAX_ARROWS]} frustumCulled={false} />;
}

// ---------- 체크포인트 이정표 (나무 기둥 + 빨강·흰색 안내판) ----------
function Signposts({ data, model, ground }: { data: TerrainData; model: RouteModel; ground: Ground }) {
  const meshes = useMemo(() => {
    const wood: THREE.BufferGeometry[] = [];
    const white: THREE.BufferGeometry[] = [];
    const red: THREE.BufferGeometry[] = [];
    const cps = data.features.route.checkpoints;
    cps.forEach((c, i) => {
      const { p, dir } = sampleRoute(model, c.d);
      const nx = -dir.z;
      const nz = dir.x;
      const x = p.x + nx * 3.2;
      const z = p.z + nz * 3.2;
      const y = ground.height(x, z);
      const pole = new THREE.CylinderGeometry(0.07, 0.08, 2.6, 6).toNonIndexed();
      pole.translate(x, y + 1.3, z);
      wood.push(pole);
      // 안내판 2장: 다음 지점 방향, 이전 지점 방향
      const targets = [cps[(i + 1) % cps.length], cps[(i - 1 + cps.length) % cps.length]];
      targets.forEach((t, k) => {
        const tp = sampleRoute(model, t.d).p;
        const yaw = Math.atan2(tp.x - x, tp.z - z);
        const board = new THREE.BoxGeometry(0.12, 0.2, 0.95).toNonIndexed();
        board.translate(0, 0, 0.5);
        const tip = new THREE.BoxGeometry(0.13, 0.21, 0.16).toNonIndexed();
        tip.translate(0, 0, 0.9);
        const m = new THREE.Matrix4().makeTranslation(x, y + 2.2 - k * 0.28, z).multiply(new THREE.Matrix4().makeRotationY(yaw));
        white.push(board.applyMatrix4(m));
        red.push(tip.applyMatrix4(m));
      });
    });
    const make = (gs: THREE.BufferGeometry[]) => {
      const g = mergeGeometries(gs);
      g.computeVertexNormals();
      return g;
    };
    // 갈림길·이정표가 하나도 없는 코스(설악산 오색 등, v2.45): 빈 묶음은 합치지 않음 (mergeGeometries 가 빈 목록에서 멈춤)
    if (!wood.length) return [];
    return [
      { geo: make(wood), mat: makeFlatMaterial(0.45, 0.33, 0.22, "signwood") },
      { geo: make(white), mat: makeFlatMaterial(0.95, 0.94, 0.9, "signwhite") },
      { geo: make(red), mat: makeFlatMaterial(0.82, 0.16, 0.14, "signred") },
    ];
  }, [data, model, ground]);
  return (
    <>
      {meshes.map((m, i) => (
        <mesh key={i} geometry={m.geo} material={m.mat} castShadow />
      ))}
    </>
  );
}

// ---------- 갈림길 이정표: 나무 기둥 + 코스 방향(빨강·흰) / 다른 길(흰) 안내판 + 멀리서 보이는 표식 ----------
function JunctionSigns({ data, ground }: { data: TerrainData; ground: Ground }) {
  const junctions = data.features.junctions;
  const meshes = useMemo(() => {
    const wood: THREE.BufferGeometry[] = [];
    const white: THREE.BufferGeometry[] = [];
    const red: THREE.BufferGeometry[] = [];
    for (const j of junctions) {
      // 길에서 2.8 m 옆 (코스 진행 방향의 오른쪽)
      const x = j.x - j.route[1] * 2.8;
      const z = j.z + j.route[0] * 2.8;
      const y = ground.height(x, z);
      const pole = new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6).toNonIndexed();
      pole.translate(x, y + 1.2, z);
      wood.push(pole);
      const board = (dir: [number, number], k: number, isRoute: boolean) => {
        const yaw = Math.atan2(dir[0], dir[1]);
        const b = new THREE.BoxGeometry(0.1, 0.18, 0.85).toNonIndexed();
        b.translate(0, 0, 0.45);
        const m = new THREE.Matrix4().makeTranslation(x, y + 2.15 - k * 0.24, z).multiply(new THREE.Matrix4().makeRotationY(yaw));
        white.push(b.applyMatrix4(m));
        if (isRoute) {
          const tip = new THREE.BoxGeometry(0.11, 0.19, 0.15).toNonIndexed();
          tip.translate(0, 0, 0.82);
          red.push(tip.applyMatrix4(m));
        }
      };
      board(j.route, 0, true);
      j.branches.slice(0, 2).forEach((b, k) => board(b, k + 1, false));
    }
    const make = (gs: THREE.BufferGeometry[]) => {
      const g = mergeGeometries(gs);
      g.computeVertexNormals();
      return g;
    };
    // 갈림길·이정표가 하나도 없는 코스(설악산 오색 등, v2.45): 빈 묶음은 합치지 않음 (mergeGeometries 가 빈 목록에서 멈춤)
    if (!wood.length) return [];
    return [
      { geo: make(wood), mat: makeFlatMaterial(0.45, 0.33, 0.22, "signwood") },
      { geo: make(white), mat: makeFlatMaterial(0.95, 0.94, 0.9, "signwhite") },
      ...(red.length ? [{ geo: make(red), mat: makeFlatMaterial(0.82, 0.16, 0.14, "signred") }] : []),
    ];
  }, [junctions, ground]);

  // 멀리서 보이는 표식: 앞쪽 갈림길 3곳 위에 흰·빨강 마름모 (거리에 따라 커져 화면에서 비슷한 크기)
  const ref = useRef<THREE.InstancedMesh>(null);
  const on = useLookDev((s) => s.mode === "walk" && s.route);
  const [mGeo, mMat] = useMemo(() => {
    const g = new THREE.OctahedronGeometry(0.5, 0);
    g.scale(1, 1.4, 0.25);
    const m = makeFlatMaterial(0.96, 0.95, 0.92, "jmark");
    m.emissive = new THREE.Color("#7a1f18");
    return [g, m] as const;
  }, []);
  const pos = useMemo(
    () => junctions.map((j) => new THREE.Vector3(j.x - j.route[1] * 2.8, ground.height(j.x - j.route[1] * 2.8, j.z + j.route[0] * 2.8) + 4.2, j.z + j.route[0] * 2.8)),
    [junctions, ground]
  );
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  useFrame(({ camera, clock }) => {
    const im = ref.current;
    if (!im) return;
    let n = 0;
    for (let i = 0; i < junctions.length && n < 3; i++) {
      if (junctions[i].d < walkState.d - 15) continue;
      const p = pos[i];
      const dist = camera.position.distanceTo(p);
      if (dist > 900) continue;
      const s = THREE.MathUtils.clamp(dist / 45, 0.8, 14) * (1 - THREE.MathUtils.smoothstep(dist, 700, 900));
      q.setFromAxisAngle(up, clock.elapsedTime * 1.2 + i);
      m4.compose(sc.copy(p).setY(p.y + Math.sin(clock.elapsedTime * 2 + i) * 0.15 + (s - 1) * 0.3), q, new THREE.Vector3(s, s, s));
      im.setMatrixAt(n++, m4);
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {meshes.map((m, i) => (
        <mesh key={i} geometry={m.geo} material={m.mat} castShadow />
      ))}
      {on && <instancedMesh ref={ref} args={[mGeo, mMat, 3]} frustumCulled={false} />}
    </>
  );
}

export default function RouteMarkers({ data, stride = 2 }: { data: TerrainData; stride?: number }) {
  const ground = useMemo(() => getGround(data), [data]);
  const model = useMemo(() => buildRouteModel(data.features.route), [data]);
  return (
    <>
      <TrailBed data={data} ground={ground} stride={stride} />
      <Ferrata ground={ground} />
      <Signposts data={data} model={model} ground={ground} />
      <JunctionSigns data={data} ground={ground} />
      <GuideArrows model={model} ground={ground} />
    </>
  );
}
