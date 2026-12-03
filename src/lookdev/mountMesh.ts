import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MountId } from "../animation/mount";
import { makeInkHullMaterial, makeToonCharacterMaterial } from "../shaders/toonCharacter";

/**
 * 탈것 모양 (v2.38). 코드로 만든 저폴리 + 정점 색 + 툰 재질 + 잉크 외곽선(역 껍질). 타고 있을 때 하나만 보임.
 * 땅 탈것: 몸통 1 + 다리 4 (다리는 걸음에 맞춰 흔듦) → 그리기 10번, 삼각형 약 900.
 * 독수리: 몸통 1 + 날개 2 (날갯짓) → 그리기 6번.
 * 앞쪽 = +z (Walker 의 진행 방향 규약과 같음: rotation.y = heading)
 */
type Part = { g: THREE.BufferGeometry; c: string; at: [number, number, number]; s?: [number, number, number]; r?: [number, number, number] };

const sphere = () => new THREE.SphereGeometry(1, 10, 7);
const cyl = (r0: number, r1: number, h: number) => new THREE.CylinderGeometry(r0, r1, h, 7, 1);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 7);

/** 부품들을 하나로: 위치·색·외곽선 법선(부품 중심에서 바깥으로) */
function build(parts: Part[]) {
  const gs = parts.map((p) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p.at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.r ?? [0, 0, 0]))),
      new THREE.Vector3(...(p.s ?? [1, 1, 1]))
    );
    g.applyMatrix4(m);
    const pos = g.getAttribute("position");
    const col = new THREE.Color(p.c);
    const cols = new Float32Array(pos.count * 3);
    const ink = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      cols.set([col.r, col.g, col.b], i * 3);
      v.fromBufferAttribute(pos, i).sub(new THREE.Vector3(...p.at)).normalize();
      ink.set([v.x, v.y, v.z], i * 3);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    g.setAttribute("inkNormal", new THREE.Float32BufferAttribute(ink, 3));
    g.deleteAttribute("uv");
    return g;
  });
  return mergeGeometries(gs)!;
}

function meshPair(geo: THREE.BufferGeometry, mat: THREE.Material, hull: THREE.Material) {
  const g = new THREE.Group();
  const a = new THREE.Mesh(geo, mat);
  const b = new THREE.Mesh(geo, hull);
  a.castShadow = true;
  g.add(a, b);
  return g;
}

export interface MountRig {
  group: THREE.Group;
  legs: THREE.Group[]; // 앞왼·앞오·뒤왼·뒤오 (어깨·엉덩이에 매단 축)
  wings: THREE.Group[]; // 왼·오
  body: THREE.Group;
}

const LOOKS: Record<Exclude<MountId, "eagle">, { body: Part[]; leg: { c: string; len: number; r: number; hipY: number; fx: number; fz: number; bz: number } }> = {
  horse: {
    body: [
      { g: sphere(), c: "#8a5534", at: [0, 1.2, 0], s: [0.42, 0.45, 0.95] }, // 몸통
      { g: cyl(0.16, 0.24, 0.8), c: "#8a5534", at: [0, 1.55, 0.85], r: [0.7, 0, 0] }, // 목
      { g: box(0.22, 0.26, 0.55), c: "#8a5534", at: [0, 1.82, 1.22], r: [0.6, 0, 0] }, // 머리
      { g: box(0.06, 0.16, 0.7), c: "#3a2a20", at: [0, 1.68, 0.78], r: [0.7, 0, 0] }, // 갈기
      { g: cone(0.1, 0.7), c: "#3a2a20", at: [0, 1.05, -1.05], r: [-2.4, 0, 0] }, // 꼬리
      { g: box(0.5, 0.12, 0.55), c: "#5a2e22", at: [0, 1.66, 0.05] }, // 안장
      { g: box(0.52, 0.2, 0.06), c: "#c9a66b", at: [0, 1.5, 0.05] }, // 안장 띠
    ],
    leg: { c: "#6e4128", len: 1.0, r: 0.07, hipY: 1.05, fx: 0.22, fz: 0.62, bz: -0.62 },
  },
  ibex: {
    body: [
      { g: sphere(), c: "#a8875e", at: [0, 0.98, 0], s: [0.32, 0.38, 0.72] },
      { g: cyl(0.12, 0.17, 0.45), c: "#a8875e", at: [0, 1.25, 0.62], r: [0.5, 0, 0] },
      { g: box(0.2, 0.24, 0.38), c: "#a8875e", at: [0, 1.45, 0.82], r: [0.35, 0, 0] },
      { g: cone(0.06, 0.75), c: "#4a3a2a", at: [-0.08, 1.78, 0.6], r: [-0.9, 0, 0.12] }, // 휜 뿔(뒤로)
      { g: cone(0.06, 0.75), c: "#4a3a2a", at: [0.08, 1.78, 0.6], r: [-0.9, 0, -0.12] },
      { g: box(0.08, 0.16, 0.12), c: "#e8dcc4", at: [0, 1.25, 0.98] }, // 수염·주둥이
      { g: box(0.44, 0.1, 0.45), c: "#2f5a7a", at: [0, 1.38, 0.0] }, // 안장 천
    ],
    leg: { c: "#7a5f40", len: 0.8, r: 0.055, hipY: 0.85, fx: 0.17, fz: 0.45, bz: -0.45 },
  },
  haetae: {
    body: [
      { g: sphere(), c: "#5c9a8c", at: [0, 1.1, 0], s: [0.5, 0.52, 0.9] },
      { g: sphere(), c: "#5c9a8c", at: [0, 1.55, 0.95], s: [0.36, 0.34, 0.36] }, // 머리
      { g: sphere(), c: "#d8a83e", at: [0, 1.5, 0.78], s: [0.4, 0.4, 0.16] }, // 곱슬 갈기
      { g: cone(0.07, 0.4), c: "#e9d9a8", at: [0, 1.95, 1.0], r: [0.3, 0, 0] }, // 외뿔
      { g: box(0.36, 0.1, 0.16), c: "#c84a3a", at: [0, 1.42, 1.28] }, // 입
      { g: sphere(), c: "#d8a83e", at: [0, 1.25, -0.95], s: [0.18, 0.3, 0.18] }, // 꼬리 끝
      { g: box(0.6, 0.12, 0.6), c: "#b83a2e", at: [0, 1.62, -0.05] }, // 붉은 안장
      { g: box(0.62, 0.2, 0.06), c: "#e3c25a", at: [0, 1.48, -0.05] },
    ],
    leg: { c: "#4c8476", len: 0.85, r: 0.11, hipY: 0.95, fx: 0.3, fz: 0.55, bz: -0.55 },
  },
};

export function makeMount(id: MountId): MountRig {
  const mat = makeToonCharacterMaterial();
  const hull = makeInkHullMaterial();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const legs: THREE.Group[] = [];
  const wings: THREE.Group[] = [];
  if (id === "eagle") {
    body.add(
      meshPair(
        build([
          { g: sphere(), c: "#5a3c26", at: [0, 0.4, 0], s: [0.55, 0.42, 1.25] },
          { g: sphere(), c: "#f1ebdd", at: [0, 0.75, 1.25], s: [0.32, 0.3, 0.36] }, // 흰 머리
          { g: cone(0.12, 0.35), c: "#e2a52a", at: [0, 0.68, 1.65], r: [Math.PI / 2 + 0.3, 0, 0] }, // 부리
          { g: box(0.9, 0.08, 0.8), c: "#f1ebdd", at: [0, 0.35, -1.45], r: [0.15, 0, 0] }, // 흰 꽁지
          { g: box(0.5, 0.1, 0.55), c: "#7a2e24", at: [0, 0.82, 0.05] }, // 안장
        ]),
        mat,
        hull
      )
    );
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(0.4 * s, 0.55, 0.15);
      const geo = build([
        { g: box(2.6, 0.08, 1.0), c: "#5a3c26", at: [1.3 * s, 0, 0] },
        { g: box(1.2, 0.06, 0.7), c: "#3a271a", at: [2.9 * s, 0, -0.1], r: [0, 0.2 * s, 0] }, // 칼깃
      ]);
      pivot.add(meshPair(geo, mat, hull));
      body.add(pivot);
      wings.push(pivot);
    }
  } else {
    const L = LOOKS[id];
    body.add(meshPair(build(L.body), mat, hull));
    const legGeo = build([{ g: cyl(L.leg.r, L.leg.r * 0.8, L.leg.len), c: L.leg.c, at: [0, -L.leg.len / 2, 0] }]);
    for (const [x, z] of [
      [-L.leg.fx, L.leg.fz],
      [L.leg.fx, L.leg.fz],
      [-L.leg.fx, L.leg.bz],
      [L.leg.fx, L.leg.bz],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, L.leg.hipY, z);
      pivot.add(meshPair(legGeo, mat, hull));
      group.add(pivot);
      legs.push(pivot);
    }
  }
  group.visible = false;
  return { group, legs, wings, body };
}

/** 걸음·날갯짓: phase(라디안), amount 0(멈춤)~1, flying */
export function poseMount(m: MountRig, phase: number, amount: number, t: number) {
  if (m.wings.length) {
    const flap = Math.sin(t * 3.2) * 0.45 * (0.4 + 0.6 * amount) + 0.08;
    m.wings[0].rotation.z = flap;
    m.wings[1].rotation.z = -flap;
    m.body.position.y = Math.sin(t * 3.2 + 1.2) * 0.12;
    return;
  }
  // 속보: 대각선 다리가 함께 (앞왼·뒤오 / 앞오·뒤왼)
  const a = Math.sin(phase) * 0.55 * amount;
  m.legs[0].rotation.x = a;
  m.legs[3].rotation.x = a;
  m.legs[1].rotation.x = -a;
  m.legs[2].rotation.x = -a;
  m.body.position.y = Math.abs(Math.cos(phase)) * 0.06 * amount;
}

export function disposeMount(m: MountRig) {
  m.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE.Material | undefined)?.dispose?.();
  });
}
