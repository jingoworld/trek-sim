"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 three.js 객체를 직접 갱신하는 것은 의도된 패턴 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { caveCut, makeFlatMaterial, makeRockMaterial, seeThrough } from "./materials";
import { CAVE, caveFrame, PHOTO_SPOTS, regionSpots, spotById, spotView } from "./photoSpots";
import { useLookDev } from "./store";
import type { TerrainData } from "./terrainData";
import { walkState } from "./walk";
import { DEV_MODE } from "../game/profile";

// 개발용(?dev): 시점 점검용으로 명소 목록을 콘솔에서 바꿀 수 있게
if (DEV_MODE) Object.assign(globalThis, { __spots: PHOTO_SPOTS });

// ---------- 동굴 ----------
// 지역 좌표: x = 옆, y = 위, z = 바깥(입구 → 밖). 통로는 z = 0(입구) ~ -깊이

/** 결정적 값 잡음 (부드러운 1D·2D) */
function noise2(a: number, b: number, seed: number) {
  const s = Math.sin(a * 1.7 + seed * 12.9) * Math.cos(b * 2.3 - seed * 4.1);
  return s * 0.6 + Math.sin(a * 4.3 + b * 3.1 + seed) * 0.25 + Math.sin(a * 9.1 - b * 7.7 + seed * 2.0) * 0.15;
}

/** 아치 단면 (오른쪽 바닥 → 천장 → 왼쪽 바닥) */
function archProfile(hw: number, h: number, n: number): [number, number][] {
  const wall = 0.7;
  const out: [number, number][] = [[hw, 0], [hw, wall * 0.5]];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI;
    out.push([hw * Math.cos(t), wall + (h - wall) * Math.sin(t)]);
  }
  out.push([-hw, wall * 0.5], [-hw, 0]);
  return out;
}

function tube(rings: THREE.Vector3[][], closeBack: THREE.Vector3 | null, pos: number[], idx: number[]) {
  const base = pos.length / 3;
  const m = rings[0].length;
  for (const r of rings) for (const v of r) pos.push(v.x, v.y, v.z);
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = base + i * m + j;
      const b = a + 1;
      const c = a + m;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  if (closeBack) {
    const ci = pos.length / 3;
    pos.push(closeBack.x, closeBack.y, closeBack.z);
    const last = base + (rings.length - 1) * m;
    for (let j = 0; j < m - 1; j++) idx.push(last + j, ci, last + j + 1);
  }
}

/** 동굴 통로(안쪽 벽·천장, 안쪽 끝 막힘) + 입구 둘레 바위 덮개 + 바닥 */
function caveGeometry(seed: number) {
  const { depth: D, halfW: hw, height: H } = CAVE;
  const prof = archProfile(hw, H, 12);
  const NR = 12;
  const inner: THREE.Vector3[][] = [];
  for (let i = 0; i <= NR; i++) {
    const t = i / NR;
    const z = -D * t;
    // 입구는 조금 넓게, 안쪽 끝은 좁게
    const sc = (1 + 0.22 * Math.max(0, 1 - t * 5)) * (1 - 0.2 * t * t);
    inner.push(
      prof.map(([x, y], k) => {
        const n = noise2(k * 0.6, i * 0.9, seed);
        const r = 1 + n * 0.09;
        const yy = y < 0.01 ? 0 : y * sc * r;
        return new THREE.Vector3(x * sc * r, yy, z);
      })
    );
  }
  // 바깥 덮개: 입구 둘레 두께 T 의 바위 테. 산 속으로 들어가며 통로 바깥면에 붙어 사라짐 (통로 안으로는 절대 안 들어감)
  const T = 0.9;
  const hood: THREE.Vector3[][] = [0.25, -1.6, -3.2, -4.8].map((z, i) => {
    const k = [1, 1, 0.55, 0.08][i];
    return archProfile(hw + T * k, H + T * k, 12).map(([x, y], j) => {
      const n = noise2(j * 0.7 + 5, i * 1.3, seed + 3);
      const r = 1 + n * 0.1 * k;
      return new THREE.Vector3(x * r, y < 0.01 ? -0.6 : y * r, z + (i === 0 ? n * 0.25 : 0));
    });
  });
  const mk = (f: (pos: number[], idx: number[]) => void) => {
    const pos: number[] = [];
    const idx: number[] = [];
    f(pos, idx);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // 안쪽 벽(어둡게)과 바깥 바위 테(입구 테두리 포함)를 나눔
  const wall = mk((pos, idx) => tube(inner, new THREE.Vector3(0, H * 0.45, -D - 0.4), pos, idx));
  const rock = mk((pos, idx) => {
    tube(hood, null, pos, idx);
    tube([hood[0], inner[0]], null, pos, idx);
  });

  // 바닥: 입구 밖 1.2 m 부터 안쪽 끝까지, 자갈처럼 살짝 울퉁불퉁
  const fl = new THREE.PlaneGeometry(hw * 2.7, D + 1.6, 8, 16);
  fl.rotateX(-Math.PI / 2);
  fl.translate(0, 0.03, -D / 2 + 0.8);
  const p = fl.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + noise2(p.getX(i) * 2, p.getZ(i) * 2, seed + 9) * 0.05);
  fl.computeVertexNormals();
  return { rock, wall, floor: fl };
}

export function Caves({ data }: { data: TerrainData }) {
  const items = useMemo(() => {
    const rockMat = makeRockMaterial();
    rockMat.side = THREE.DoubleSide;
    const floorMat = makeFlatMaterial(0.5, 0.47, 0.42, "cave-floor", false, { roughness: 0.95 });
    // 굴 안 벽: 그을리고 젖은 듯 어두운 석회암
    const wallMat = makeFlatMaterial(0.36, 0.34, 0.31, "cave-wall", false, { roughness: 0.9, bump: 1.2, bumpScale: 0.9 });
    wallMat.side = THREE.DoubleSide;
    return regionSpots().filter((s) => s.cave).map((s, i) => {
      const f = caveFrame(data, s);
      const g = caveGeometry(i + 1);
      return { s, f, ...g, rockMat, floorMat, wallMat };
    });
  }, [data]);
  // 지형 셰이더에 동굴 구멍 위치 알림
  useEffect(() => {
    items.forEach(({ f }, i) => caveCut.uCave.value[i].set(f.x, f.y, f.z, f.yaw));
    caveCut.uCaveN.value = items.length;
    caveCut.uCaveDim.value.set(CAVE.depth, CAVE.halfW, CAVE.height, 0);
    return () => {
      caveCut.uCaveN.value = 0;
      items.forEach((it) => {
        it.rock.dispose();
        it.wall.dispose();
        it.floor.dispose();
      });
    };
  }, [items]);
  return (
    <>
      {items.map(({ s, f, rock, wall, floor, rockMat, floorMat, wallMat }) => (
        <group key={s.id} position={[f.x, f.y, f.z]} rotation={[0, f.yaw, 0]}>
          <mesh geometry={rock} material={rockMat} castShadow receiveShadow />
          <mesh geometry={wall} material={wallMat} castShadow receiveShadow />
          <mesh geometry={floor} material={floorMat} receiveShadow />
        </group>
      ))}
    </>
  );
}

// ---------- 카메라 표시 ----------
function cameraIconTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(20, 32, 44, 0.82)";
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#ffd65a";
  g.lineWidth = 6;
  g.stroke();
  // 카메라 몸체·렌즈·셔터
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(26, 44, 76, 50, 9);
  g.fill();
  g.fillRect(48, 35, 30, 12);
  g.fillStyle = "rgba(20, 32, 44, 1)";
  g.beginPath();
  g.arc(64, 69, 17, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ffd65a";
  g.beginPath();
  g.arc(64, 69, 10, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 걷기 중 사진 명소 위에 뜨는 카메라 표시 (600 m 안, 화면 크기 일정) */
export function PhotoMarkers({ data }: { data: TerrainData }) {
  const mode = useLookDev((s) => s.mode);
  const photo = useLookDev((s) => s.photo);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const [mat, spots] = useMemo(() => {
    const m = new THREE.SpriteMaterial({ map: cameraIconTexture(), depthTest: true, transparent: true, sizeAttenuation: false });
    const sp = regionSpots().map((s) => {
      const y = s.cave ? caveFrame(data, s).y : spotView(data, s).cam.y - (s.eye ?? 1.6);
      return { s, base: new THREE.Vector3(s.x, y + 3.2, s.z) };
    });
    return [m, sp] as const;
  }, [data]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    const p = walkState.pos;
    spots.forEach(({ base }, i) => {
      const o = refs.current[i];
      if (!o) return;
      const d = Math.hypot(base.x - p.x, base.z - p.z);
      o.visible = mode === "walk" && !photo && d < 600;
      o.position.set(base.x, base.y + Math.sin(clock.elapsedTime * 2 + i) * 0.25, base.z);
      // 가까울수록 조금 크게 (멀리서도 보이게 최소 크기 유지)
      const k = THREE.MathUtils.clamp(0.07 - d / 12000, 0.035, 0.07);
      o.scale.set(k, k, 1);
    });
  });
  return (
    <>
      {spots.map(({ s }, i) => (
        <sprite key={s.id} ref={(el) => void (refs.current[i] = el)} material={mat} renderOrder={10} />
      ))}
    </>
  );
}

// ---------- 사진 찍기 카메라 ----------
/** 사진 화면(DOM)과 3D 카메라 사이의 공유 상태 */
export const photoCtl = {
  yaw: 0, // 기본 방향에서 돌린 양 (라디안)
  pitch: 0,
  fov: 0, // 0 = 명소 기본값
  /** 지금 화면을 바로 그려 이미지로 (R3F 쪽에서 채움) */
  capture: null as null | (() => string),
};

export function PhotoCamera({ data }: { data: TerrainData }) {
  const photo = useLookDev((s) => s.photo);
  const { camera, gl, advance } = useThree() as unknown as {
    camera: THREE.PerspectiveCamera;
    gl: THREE.WebGLRenderer;
    advance: (t: number, runGlobalEffects?: boolean) => void;
  };
  const view = useMemo(() => {
    const s = spotById(photo);
    return s ? { s, ...spotView(data, s) } : null;
  }, [photo, data]);
  const base = useMemo(() => new THREE.PerspectiveCamera(), []); // 카메라처럼 -z 로 바라보는 lookAt

  useEffect(() => {
    if (!view) return;
    photoCtl.yaw = 0;
    photoCtl.pitch = 0;
    photoCtl.fov = view.s.fov;
    // 렌더 직후 버퍼를 읽음 (preserveDrawingBuffer 없이도 같은 작업 안에서는 유효)
    photoCtl.capture = () => {
      advance(performance.now());
      return gl.domElement.toDataURL("image/jpeg", 0.92);
    };
    const fov0 = camera.fov;
    const near0 = camera.near;
    return () => {
      photoCtl.capture = null;
      camera.fov = fov0;
      camera.near = near0;
      camera.updateProjectionMatrix();
    };
  }, [view, camera, gl, advance]);

  useFrame(() => {
    if (!view) return;
    base.position.copy(view.cam);
    base.lookAt(view.look);
    camera.position.copy(view.cam);
    camera.quaternion.copy(base.quaternion);
    // 사용자가 돌린 만큼 (좌우 = 세계 위 축, 위아래 = 카메라 옆 축)
    camera.rotateOnWorldAxis(THREE.Object3D.DEFAULT_UP, photoCtl.yaw);
    camera.rotateX(photoCtl.pitch);
    const fov = photoCtl.fov || view.s.fov;
    if (camera.fov !== fov || camera.near !== 0.25) {
      camera.fov = fov;
      camera.near = 0.25; // 동굴 벽이 가까워도 잘리지 않게
      camera.updateProjectionMatrix();
    }
    seeThrough.uSeeOn.value = 0;
  });
  return null;
}
