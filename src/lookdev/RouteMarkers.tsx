"use client";
/* eslint-disable react-hooks/immutability -- useFrame 루프에서 인스턴스 행렬을 직접 갱신 */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial, makeTrailMaterial } from "./materials";
import { useLookDev } from "./store";
import { heightTri, type TerrainData } from "./terrainData";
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

// ---------- 코스 흙길 (지면에 붙은 리본) ----------
const COLS = [-1.9, -1.1, 0, 1.1, 1.9]; // 가로 위치 (m)
const ACROSS = [0, 0.55, 1, 0.55, 0];

function TrailRibbon({ data, model }: { data: TerrainData; model: RouteModel }) {
  const geo = useMemo(() => {
    const { h, grid } = data.near;
    const step = 2.5;
    const n = Math.floor(model.total / step) + 1;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    for (let s = 0; s < n; s++) {
      const { p, dir } = sampleRoute(model, s * step);
      const nx = -dir.z;
      const nz = dir.x;
      COLS.forEach((o, c) => {
        const x = p.x + nx * o;
        const z = p.z + nz * o;
        pos.push(x, heightTri(h, grid, x, z) + 0.06, z);
        col.push(ACROSS[c], (s * step) / 100, 0);
      });
      if (s > 0) {
        const b0 = (s - 1) * COLS.length;
        const b1 = s * COLS.length;
        for (let c = 0; c < COLS.length - 1; c++) {
          idx.push(b0 + c, b1 + c, b0 + c + 1, b0 + c + 1, b1 + c, b1 + c + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // 노멀이 아래를 향하면 뒤집기 (감기 방향 보정)
    const nrm = g.getAttribute("normal");
    if (nrm.getY(0) < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx);
      g.computeVertexNormals();
    }
    return g;
  }, [data, model]);
  const mat = useMemo(() => makeTrailMaterial(), []);
  return <mesh geometry={geo} material={mat} receiveShadow />;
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

function GuideArrows({ model }: { model: RouteModel }) {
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
      out.push({ p, yaw: Math.atan2(dir.x, dir.z), d });
    }
    return out;
  }, [model]);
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
function Signposts({ data, model }: { data: TerrainData; model: RouteModel }) {
  const meshes = useMemo(() => {
    const { h, grid } = data.near;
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
      const y = heightTri(h, grid, x, z);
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
    return [
      { geo: make(wood), mat: makeFlatMaterial(0.45, 0.33, 0.22, "signwood") },
      { geo: make(white), mat: makeFlatMaterial(0.95, 0.94, 0.9, "signwhite") },
      { geo: make(red), mat: makeFlatMaterial(0.82, 0.16, 0.14, "signred") },
    ];
  }, [data, model]);
  return (
    <>
      {meshes.map((m, i) => (
        <mesh key={i} geometry={m.geo} material={m.mat} castShadow />
      ))}
    </>
  );
}

export default function RouteMarkers({ data }: { data: TerrainData }) {
  const model = useMemo(() => buildRouteModel(data.features.route), [data]);
  return (
    <>
      <TrailRibbon data={data} model={model} />
      <Signposts data={data} model={model} />
      <GuideArrows model={model} />
    </>
  );
}
