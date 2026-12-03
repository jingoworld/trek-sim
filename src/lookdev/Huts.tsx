"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial } from "./materials";
import { inHero, lodHeight, terrainLodPlan, type Building, type TerrainData } from "./terrainData";
import { getGround } from "./ground";

// 산장·건물: OSM 건물 외곽선의 최소 회전 직사각형으로 만든 박공지붕 집 (로우폴리 툰 스타일)

const SINK = 3; // 기단(석축)을 가장 낮은 지면보다 이만큼 더 아래로 (경사지 낮은 쪽을 기초로 채움)
const CHUNK_HALF = 600; // LOD 는 조각 중심 거리로 단계를 고르므로, 건물 거리와 최대 이만큼 다를 수 있음 (보수적으로 일찍 올림)

/**
 * 건물 바닥 높이 (v2.29, 진우님 피드백 '산장이 지형 속에 파묻힘'):
 * 예전엔 OSM 외곽선 중심 한 점의 높이(b.y)에 놓아 경사지 위쪽 벽이 땅에 묻혔음 →
 * 바닥 면적(+0.3 m 여유) 위 3 m 간격 여러 점의 실제 지면(코스 정밀 노면 포함) 중 가장 높은 점 - 0.2 m 에 바닥을 두고,
 * 낮은 쪽은 석축 기단으로 지면 아래까지 채움.
 * 멀리서는 지형이 거친 LOD(정밀 지형 5·12.5·25·50 m, 근경 2·4배 격자)로 그려져 그 면이 바닥보다 높아질 수 있으므로
 * 단계마다 '그 단계의 지면 최고점 - 바닥' 만큼 건물을 올리는 양(aLift)을 정점에 넣고, 셰이더가 카메라 거리로 고름
 */
interface Footing {
  floor: number;
  low: number;
  lift: number[]; // LOD 단계 1~4 에서 올릴 양 (m)
  dist: number[]; // 그 단계로 바뀌는 거리 (m)
}

function footing(b: Building, data: TerrainData | null, lod: number[]): Footing {
  if (!data) return { floor: b.y, low: b.y, lift: [0, 0, 0, 0], dist: [1e9, 1e9, 1e9, 1e9] };
  const gnd = getGround(data);
  const ca = Math.cos(b.angle), sa = Math.sin(b.angle);
  const L = b.length + 0.6, W = b.width + 0.6;
  const nx = Math.max(2, Math.ceil(L / 3)), nz = Math.max(2, Math.ceil(W / 3));
  const pts: [number, number][] = [];
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const lx = -L / 2 + (L * i) / nx, lz = -W / 2 + (W * j) / nz;
      // place(): makeRotationY(-angle) → (x cos a - z sin a, x sin a + z cos a)
      pts.push([b.x + lx * ca - lz * sa, b.z + lx * sa + lz * ca]);
    }
  let hi = -Infinity, lo = Infinity;
  for (const [x, z] of pts) {
    const y = gnd.surface(x, z);
    hi = Math.max(hi, y);
    lo = Math.min(lo, y);
  }
  // 비탈 위쪽 벽은 실제 산장처럼 0.2 m 정도 땅에 박힘(깎아 지은 모습) — 가장 높은 점 그대로면 아래쪽 석축이 지나치게 높아짐
  const floor = hi - 0.2;
  const plan = terrainLodPlan(data, lod, inHero(data, b.x, b.z));
  const lift: number[] = [];
  const dist: number[] = [];
  for (let k = 1; k <= 4; k++) {
    const lv = plan.levels[k];
    if (!lv) {
      lift.push(lift[k - 2] ?? 0);
      dist.push(1e9);
      continue;
    }
    let m = -Infinity;
    for (const [x, z] of pts) m = Math.max(m, lodHeight(plan.h, plan.g, x, z, lv.step, plan.chunk));
    // 앞 단계보다 줄지 않게 (멀어질수록 단조 증가), 최대 25 m
    lift.push(Math.min(25, Math.max(lift[k - 2] ?? 0, m + 0.1 - floor, 0)));
    dist.push(Math.max(0, lv.dist - CHUNK_HALF));
  }
  return { floor, low: Math.min(lo, ...pts.map(([x, z]) => gnd.terrain(x, z))), lift, dist };
}

function gableRoof(len: number, wid: number, rise: number): THREE.BufferGeometry {
  const l = len / 2 + 0.6;
  const w = wid / 2 + 0.8;
  // 삼각기둥: 용마루는 X축 방향
  const v = [
    // 양쪽 경사면
    -l, 0, -w, l, 0, -w, l, rise, 0, -l, 0, -w, l, rise, 0, -l, rise, 0,
    -l, 0, w, -l, rise, 0, l, rise, 0, -l, 0, w, l, rise, 0, l, 0, w,
    // 박공면
    -l, 0, -w, -l, rise, 0, -l, 0, w,
    l, 0, -w, l, 0, w, l, rise, 0,
    // 처마 밑면
    -l, 0, -w, -l, 0, w, l, 0, w, -l, 0, -w, l, 0, w, l, 0, -w,
  ];
  // 위 목록은 시계 방향으로 적었으므로 삼각형마다 순서를 뒤집어 바깥쪽 면이 앞면이 되게 한다
  for (let t = 0; t < v.length; t += 9) {
    for (let k = 0; k < 3; k++) [v[t + 3 + k], v[t + 6 + k]] = [v[t + 6 + k], v[t + 3 + k]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

function place(g: THREE.BufferGeometry, b: Building, yOff: number, ft: Footing, fixedBottom?: number) {
  const m = new THREE.Matrix4()
    .makeTranslation(b.x, ft.floor + yOff, b.z)
    .multiply(new THREE.Matrix4().makeRotationY(-b.angle));
  g.applyMatrix4(m);
  // LOD 올림 양: 기단 아래 끝(fixedBottom 높이의 정점)은 땅속에 고정, 나머지는 같이 올라감 → 올라가면 석축이 길어짐
  const p = g.attributes.position;
  const lift = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const w = fixedBottom !== undefined && p.getY(i) < fixedBottom + 0.01 ? 0 : 1;
    for (let k = 0; k < 4; k++) lift[i * 4 + k] = ft.lift[k] * w;
  }
  g.setAttribute("aLift", new THREE.BufferAttribute(lift, 4));
  const dist = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) dist.set(ft.dist, i * 4);
  g.setAttribute("aLiftD", new THREE.BufferAttribute(dist, 4));
  return g;
}

const TILE = 1500; // m, 건물을 이 크기 구역으로 묶어 멀면 통째로 숨김

function buildTile(buildings: Building[], data: TerrainData | null, lod: number[]) {
  const walls: THREE.BufferGeometry[] = [];
  const stone: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const wins: THREE.BufferGeometry[] = [];
  for (const b of buildings) {
    const ft = footing(b, data, lod);
    const h = b.height;
    const plinth = Math.min(2.2, h * 0.3);
    // 석조 기단(가장 낮은 지면 - SINK 까지) + 회반죽 벽
    const sink = ft.floor - ft.low + SINK;
    stone.push(place(new THREE.BoxGeometry(b.length, plinth + sink, b.width).toNonIndexed(), b, (plinth - sink) / 2, ft, ft.floor - sink));
    walls.push(place(new THREE.BoxGeometry(b.length - 0.1, h - plinth, b.width - 0.1).toNonIndexed(), b, plinth + (h - plinth) / 2, ft));
    const rise = b.kind === "chapel" ? b.width * 0.8 : Math.max(1.6, b.width * 0.36);
    roofs.push(place(gableRoof(b.length, b.width, rise), b, h, ft));
    // 창문 줄 (긴 벽 양쪽, 층마다) — 벽에 붙인 평면 한 장
    const floors = Math.max(1, Math.round((h - plinth) / 3));
    const n = Math.max(1, Math.floor(b.length / 4));
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < n; i++) {
        const x = -b.length / 2 + (i + 0.5) * (b.length / n);
        for (const side of [-1, 1]) {
          const w = new THREE.PlaneGeometry(1.0, 1.2).toNonIndexed();
          if (side < 0) w.rotateY(Math.PI);
          w.translate(x, plinth + 1.6 + f * 3, side * (b.width / 2 + 0.06));
          wins.push(place(w, b, 0, ft));
        }
      }
  }
  const make = (gs: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(gs);
    g.computeVertexNormals();
    return g;
  };
  return [make(stone), make(walls), make(roofs), make(wins)];
}

export default function Huts({ buildings, viewDist = 3500, data = null, lod = [0, 2600, 6000] }: { buildings: Building[]; viewDist?: number; data?: TerrainData | null; lod?: number[] }) {
  // Sable 풍 평평한 색: 막돌 기단 · 흰 회반죽 · 짙은 나무 너와 지붕 · 창 — 정점 색으로 한 재질 (구역마다 그리기 1번)
  const mat = useMemo(() => {
    const m = makeFlatMaterial(1, 1, 1, "hut", false, {
      // 지붕(짙은 갈색)에는 가로 줄, 막돌(회갈색)은 돌마다 한 톤
      albedo:
        "vec3(1.0) * mix(1.0, 0.78, aastep(0.7, fract(vWPos.y * 3.2)) * step(vColor.r, 0.2) * step(0.05, vColor.r)) * mix(1.0, 0.85, aastep(0.55, hash3(floor(vWPos * vec3(1.6, 2.4, 1.6)))) * step(0.25, vColor.r) * step(vColor.r, 0.4))",
    });
    m.vertexColors = true;
    // LOD 올림 (footing 참고): 카메라 거리가 단계 전환 거리를 넘으면 그 단계 양만큼 올림 (그림자 깊이 재질은 기본이라 그대로 — 멀리선 무시할 만함)
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      base.call(m, sh, r);
      sh.vertexShader = sh.vertexShader
        .replace("void main() {", "attribute vec4 aLift;\nattribute vec4 aLiftD;\nvoid main() {")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          {
            vec3 hw = (modelMatrix * vec4(transformed, 1.0)).xyz;
            float dc = distance(cameraPosition.xz, hw.xz);
            vec4 on = step(aLiftD, vec4(dc));
            transformed.y += max(max(aLift.x * on.x, aLift.y * on.y), max(aLift.z * on.z, aLift.w * on.w));
          }`
        );
    };
    const key = m.customProgramCacheKey;
    m.customProgramCacheKey = () => key.call(m) + "-lift";
    return m;
  }, []);
  const tiles = useMemo(() => {
    const groups = new Map<string, Building[]>();
    for (const b of buildings) {
      const k = `${Math.floor(b.x / TILE)},${Math.floor(b.z / TILE)}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(b);
    }
    // 재질별 기하(기단·벽·지붕·창)를 정점 색을 붙여 하나로 합침
    const COLS = ["#99918a", "#ede6d6", "#5c4535", "#1f1f21"].map((h) => new THREE.Color(h));
    return [...groups.values()].map((bs) => ({
      geo: mergeGeometries(
        buildTile(bs, data, lod).map((g, k) => {
          const gg = g.index ? g.toNonIndexed() : g;
          const n = gg.attributes.position.count;
          const c = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) c.set([COLS[k].r, COLS[k].g, COLS[k].b], i * 3);
          gg.setAttribute("color", new THREE.BufferAttribute(c, 3));
          if (gg.attributes.uv) gg.deleteAttribute("uv");
          return gg;
        })
      ),
      cx: bs.reduce((a, b) => a + b.x, 0) / bs.length,
      cz: bs.reduce((a, b) => a + b.z, 0) / bs.length,
    }));
  }, [buildings, data, lod]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  // 카메라에서 먼 구역은 숨김 (멀리는 안개에 묻혀 거의 안 보임)
  useFrame(({ camera }) => {
    tiles.forEach((t, i) => {
      const g = refs.current[i];
      if (g) g.visible = Math.hypot(t.cx - camera.position.x, t.cz - camera.position.z) < viewDist + TILE * 0.7;
    });
  });
  return (
    <>
      {tiles.map((t, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }}>
          <mesh geometry={t.geo} material={mat} castShadow receiveShadow />
        </group>
      ))}
    </>
  );
}
