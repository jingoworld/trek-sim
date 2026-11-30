"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial } from "./materials";
import type { Building } from "./terrainData";

// 산장·건물: OSM 건물 외곽선의 최소 회전 직사각형으로 만든 박공지붕 집 (로우폴리 툰 스타일)

const SINK = 4; // 경사지에 묻히도록 벽을 지면 아래로 연장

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

function place(g: THREE.BufferGeometry, b: Building, yOff: number) {
  const m = new THREE.Matrix4()
    .makeTranslation(b.x, b.y + yOff, b.z)
    .multiply(new THREE.Matrix4().makeRotationY(-b.angle));
  return g.applyMatrix4(m);
}

const TILE = 1500; // m, 건물을 이 크기 구역으로 묶어 멀면 통째로 숨김

function buildTile(buildings: Building[]) {
  const walls: THREE.BufferGeometry[] = [];
  const stone: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const wins: THREE.BufferGeometry[] = [];
  for (const b of buildings) {
    const h = b.height;
    const plinth = Math.min(2.2, h * 0.3);
    // 석조 기단 + 회반죽 벽
    stone.push(place(new THREE.BoxGeometry(b.length, plinth + SINK, b.width).toNonIndexed(), b, (plinth - SINK) / 2));
    walls.push(place(new THREE.BoxGeometry(b.length - 0.1, h - plinth, b.width - 0.1).toNonIndexed(), b, plinth + (h - plinth) / 2));
    const rise = b.kind === "chapel" ? b.width * 0.8 : Math.max(1.6, b.width * 0.36);
    roofs.push(place(gableRoof(b.length, b.width, rise), b, h));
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
          wins.push(place(w, b, 0));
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

export default function Huts({ buildings, viewDist = 3500 }: { buildings: Building[]; viewDist?: number }) {
  const mats = useMemo(
    () => [
      // 사실적 화질: 막돌 기단 · 거친 회반죽(얼룩) · 나무 너와 지붕(줄) · 유리창
      makeFlatMaterial(0.6, 0.57, 0.52, "stone", false, {
        bump: 1.4,
        bumpScale: 1.2,
        albedo: "srgb(0.5, 0.47, 0.42) * mix(0.55, 1.15, detailTri(vWPos, normalize(vWNor), 1.4).b)",
      }),
      makeFlatMaterial(0.93, 0.9, 0.84, "plaster", false, {
        bump: 0.35,
        bumpScale: 2.5,
        albedo: "srgb(0.78, 0.75, 0.68) * mix(0.82, 1.03, detailTri(vWPos, normalize(vWNor), 5.0).a) * mix(0.9, 1.0, detailTri(vWPos, normalize(vWNor), 0.6).b) * mix(0.8, 1.0, smoothstep(0.0, 1.2, fract(vWPos.y) + 0.5))",
      }),
      makeFlatMaterial(0.5, 0.42, 0.37, "roof", false, {
        roughness: 0.8,
        bump: 0.8,
        bumpScale: 0.9,
        albedo: "srgb(0.24, 0.19, 0.16) * mix(0.6, 1.05, smoothstep(0.0, 0.25, fract(vWPos.y * 3.2))) * mix(0.75, 1.1, hash3(floor(vWPos * vec3(2.5, 3.2, 2.5))))",
      }),
      makeFlatMaterial(0.28, 0.2, 0.15, "window", false, { roughness: 0.1, albedo: "srgb(0.06, 0.07, 0.08)" }),
    ],
    []
  );
  const tiles = useMemo(() => {
    const groups = new Map<string, Building[]>();
    for (const b of buildings) {
      const k = `${Math.floor(b.x / TILE)},${Math.floor(b.z / TILE)}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(b);
    }
    return [...groups.values()].map((bs) => ({
      geos: buildTile(bs),
      cx: bs.reduce((a, b) => a + b.x, 0) / bs.length,
      cz: bs.reduce((a, b) => a + b.z, 0) / bs.length,
    }));
  }, [buildings]);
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
          {t.geos.map((g, k) => (
            <mesh key={k} geometry={g} material={mats[k]} castShadow receiveShadow />
          ))}
        </group>
      ))}
    </>
  );
}
