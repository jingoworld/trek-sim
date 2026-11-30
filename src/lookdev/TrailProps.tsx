"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial } from "./materials";
import { getGround } from "./ground";
import { getRegion } from "./region";
import type { TerrainData } from "./terrainData";

/**
 * 코스 옆 소품 (Sable 풍 미니멀 소품, 모두 InstancedMesh → 종류마다 그리기 1번):
 * - 돌탑(cairn): 수목한계 위 너덜·초지 구간 길가에 납작한 돌을 쌓은 탑. 체크포인트·갈림길 옆에는 꼭 하나
 * - 나무 이정표 말뚝: 수목한계 아래·마을 쪽 길가의 나무 기둥 + 빨강·흰·빨강 길 표시(돌로미티 CAI 표식)
 *   파타고니아 국립공원 길은 노란 띠 말뚝 (엘 찰텐 국립공원 길 표시)
 * 배치는 코스 점 + 결정적 난수라 매번 같은 자리. density 는 화질별(quality.props)
 */

function paint(g: THREE.BufferGeometry, c: THREE.Color) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  return g;
}

/** 돌탑: 납작한 돌 5개 (높이 약 1 m 기준) */
function cairnGeo(rockA: string, rockB: string) {
  const a = new THREE.Color(rockA);
  const b = new THREE.Color(rockB);
  const stones: [number, number, number, number, number][] = [
    // y, 반지름, 납작함, x 흔들림, 회전
    [0.1, 0.42, 0.42, 0.0, 0.2],
    [0.33, 0.33, 0.45, 0.04, 1.1],
    [0.53, 0.26, 0.5, -0.03, 2.0],
    [0.7, 0.19, 0.55, 0.02, 0.6],
    [0.84, 0.12, 0.7, 0.0, 1.7],
  ];
  const parts = stones.map(([y, r, f, dx, rot], i) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1, f, 0.85);
    g.rotateY(rot);
    g.translate(dx, y, 0);
    return paint(g, i % 2 ? b : a);
  });
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

/** 나무 말뚝 (높이 1.3 m) + 표식 띠 + 위쪽 작은 화살표 판 */
function postGeo(mark: [string, string]) {
  const wood = new THREE.Color("#7a5a3c");
  const woodDark = new THREE.Color("#5e432c");
  const m0 = new THREE.Color(mark[0]);
  const m1 = new THREE.Color(mark[1]);
  const box = (w: number, h: number, d: number, y: number, c: THREE.Color, x = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, 0);
    return paint(g.toNonIndexed(), c);
  };
  const parts = [
    box(0.12, 1.0, 0.12, 0.5, wood),
    box(0.125, 0.07, 0.125, 1.04, m0),
    box(0.125, 0.07, 0.125, 1.11, m1),
    box(0.125, 0.07, 0.125, 1.18, m0),
    box(0.12, 0.08, 0.12, 1.26, woodDark),
    box(0.42, 0.13, 0.03, 0.86, woodDark, 0.18), // 방향 판
  ];
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export default function TrailProps({ data, density }: { data: TerrainData; density: number }) {
  const cairns = useRef<THREE.InstancedMesh>(null);
  const posts = useRef<THREE.InstancedMesh>(null);
  const region = getRegion();
  const [cGeo, pGeo, mat] = useMemo(() => {
    const p = region.shader.palette;
    const mark: [string, string] = region.id === "fitzroy" ? ["#e8c23a", "#e8c23a"] : ["#c8372d", "#f0ece4"];
    const m = makeFlatMaterial(1, 1, 1, "prop", false, { albedo: "vec3(1.0)" });
    m.vertexColors = true;
    return [cairnGeo(p.rockA, p.rockB), postGeo(mark), m];
  }, [region]);
  useEffect(
    () => () => {
      cGeo.dispose();
      pGeo.dispose();
      mat.dispose();
    },
    [cGeo, pGeo, mat]
  );

  const MAX = 400;
  useEffect(() => {
    const gnd = getGround(data);
    const pts = data.features.route.points;
    const rand = rng(9173 + pts.length);
    const treeLine = region.shader.treeLine;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let nc = 0;
    let np = 0;
    const cairnEvery = 260 / Math.max(density, 0.1);
    const postEvery = 380 / Math.max(density, 0.1);
    let acc = 0;
    let nextC = cairnEvery * 0.5;
    let nextP = postEvery * 0.3;
    const place = (mesh: THREE.InstancedMesh | null, idx: number, x: number, z: number, tx: number, tz: number, side: number, scale: number) => {
      if (!mesh) return false;
      const ox = x - tz * side;
      const oz = z + tx * side;
      if (gnd.kindAt(ox, oz) !== 0) return false; // 비아페라타·터널 위에는 두지 않음
      const y = gnd.surface(ox, oz);
      q.setFromAxisAngle(up, Math.atan2(tx, tz) + (rand() - 0.5) * 0.6);
      m4.compose(new THREE.Vector3(ox, y - 0.05, oz), q, new THREE.Vector3(scale, scale * (0.85 + rand() * 0.3), scale));
      mesh.setMatrixAt(idx, m4);
      return true;
    };
    for (let i = 1; i < pts.length && (nc < MAX || np < MAX); i++) {
      const [x0, , z0] = pts[i - 1];
      const [x, y, z] = pts[i];
      const seg = Math.hypot(x - x0, z - z0);
      if (seg < 1e-3) continue;
      acc += seg;
      const tx = (x - x0) / seg;
      const tz = (z - z0) / seg;
      const side = (rand() < 0.5 ? -1 : 1) * (2.4 + rand() * 1.2);
      if (acc >= nextC) {
        nextC += cairnEvery * (0.6 + rand() * 0.8);
        if (y > treeLine - 50 && nc < MAX && place(cairns.current, nc, x, z, tx, tz, side, 0.7 + rand() * 0.7)) nc++;
      }
      if (acc >= nextP) {
        nextP += postEvery * (0.6 + rand() * 0.8);
        if (y < treeLine + 250 && np < MAX && place(posts.current, np, x, z, tx, tz, side, 1)) np++;
      }
    }
    // 체크포인트·갈림길 옆 돌탑
    for (const j of data.features.junctions ?? []) {
      if (nc >= MAX) break;
      if (place(cairns.current, nc, j.x, j.z, 1, 0, 3.2, 1.1)) nc++;
    }
    for (const [mesh, n] of [[cairns.current, nc], [posts.current, np]] as const) {
      if (!mesh) continue;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [data, density, region]);

  return (
    <>
      <instancedMesh ref={cairns} args={[cGeo, mat, MAX + 64]} castShadow receiveShadow />
      <instancedMesh ref={posts} args={[pGeo, mat, MAX]} castShadow receiveShadow />
    </>
  );
}
