"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 three.js 객체를 직접 갱신하는 것은 의도된 패턴 */

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { DEV_MODE } from "../game/profile";
import { walkState } from "./walk";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { atmo, isAnimeStyle, makeFlatMaterial, makeRockMaterial, makeTerrainDepthMaterial, makeTerrainMaterial, skyFragment, skyVertex } from "./materials";
import { sable } from "../shaders/sableTerrain";
import TrailProps from "./TrailProps";
import Huts from "./Huts";
import Forest from "./Forest";
import Grass from "./Grass";
import RouteMarkers from "./RouteMarkers";
import Walker from "./Walker";
import { Caves, PhotoCamera, PhotoMarkers } from "./PhotoSpots3D";
import { regionSpots } from "./photoSpots";
import { OutlineEffect } from "./OutlineEffect";
import type { QualitySpec } from "./quality";
import { getRegion } from "./region";
import { moonAt, newBlended, paletteAt, sunAt, worldHour } from "./worldClock";
import { useLookDev } from "./store";
import { buildChunk, buildGeometry, heightAt, smoothTerrain, terrainHeight, vegTex, type TerrainData } from "./terrainData";

// ---------- 지형 ----------
// 근경 지형: 조각(청크)으로 나눠 화면 밖은 그리지 않고, 멀수록 거칠게 (LOD)
const CHUNK = 192; // 칸 (2.4 km: 넓은 시야에서도 그리기 호출을 80~120 안으로. 정밀 지형과 겹치는 부분은 셰이더가 구멍을 냄)
// 정밀 지형(hero, 2.5 m): 320칸(800 m) 조각, 가까울수록 촘촘하게 (2.5 / 5 / 12.5 m, 그 밖은 근경 LOD 와 같은 25·50 m)
const HERO_CHUNK = 320; // 800 m (드로콜 예산)
const HERO_STEPS = [1, 2, 5, 10, 20];
const HERO_DIST = [0, 800, 1800];

function Terrain({ data, lod, anime }: { data: TerrainData; lod: number[]; anime: boolean }) {
  const { near, far, trails, features, hero } = data;
  const [chunks, farGeo, farMat] = useMemo(() => {
    // Sable 애니: 법선을 σ 22 m 로 흐린 높이에서 → 빛·그림자가 큰 면으로 (잔 굴곡은 실루엣·잉크로만)
    const sm = anime ? smoothTerrain(data) : null;
    const tr = features.trailsRaster;
    const trailRect = new THREE.Vector4(tr.x0, tr.z0, (tr.width - 1) * tr.res, (tr.height - 1) * tr.res);
    const g = near.grid;
    const inset = g.cell * 2;
    const rect = new THREE.Vector4(
      g.x0 + inset,
      g.z0 + inset,
      g.x0 + (g.width - 1) * g.cell - inset,
      g.z0 + (g.height - 1) * g.cell - inset
    );
    const hg0 = hero?.grid;
    // 정밀 지형(hero)이 덮는 곳: 근경 조각이 걸쳐 있으면 그 부분만 버림 (조각이 커서 경계가 정밀 지형 경계와 안 맞음)
    const hole = hg0 ? new THREE.Vector4(hg0.x0 + 0.5, hg0.z0 + 0.5, hg0.x0 + (hg0.width - 1) * hg0.cell - 0.5, hg0.z0 + (hg0.height - 1) * hg0.cell - 0.5) : undefined;
    const mat = makeTerrainMaterial(false, rect, { tex: trails, rect: trailRect, veg: vegTex(data) }, false, hole);
    const heroMat = hero ? makeTerrainMaterial(false, rect, { tex: trails, rect: trailRect, veg: vegTex(data) }) : mat;
    const depth = makeTerrainDepthMaterial({ tex: trails, rect: trailRect }, hole);
    const heroDepth = hero ? makeTerrainDepthMaterial({ tex: trails, rect: trailRect }) : depth;
    const lods: THREE.LOD[] = [];
    // 정밀 지형이 덮는 근경 조각은 그리지 않음 (hero 범위는 근경 조각 경계에 맞춰 만들어짐)
    const hg = hero?.grid;
    const covered = (c0: number, r0: number, c1: number, r1: number) => {
      if (!hg) return false;
      const eps = 0.01;
      return (
        g.x0 + c0 * g.cell >= hg.x0 - eps &&
        g.z0 + r0 * g.cell >= hg.z0 - eps &&
        g.x0 + c1 * g.cell <= hg.x0 + (hg.width - 1) * hg.cell + eps &&
        g.z0 + r1 * g.cell <= hg.z0 + (hg.height - 1) * hg.cell + eps
      );
    };
    if (hero && hg) {
      const dists = [...HERO_DIST, Math.max(HERO_DIST[2] + 100, lod[1]), lod[2]];
      for (let r0 = 0; r0 < hg.height - 1; r0 += HERO_CHUNK)
        for (let c0 = 0; c0 < hg.width - 1; c0 += HERO_CHUNK) {
          const c1 = Math.min(hg.width - 1, c0 + HERO_CHUNK);
          const r1 = Math.min(hg.height - 1, r0 + HERO_CHUNK);
          const L = new THREE.LOD();
          const cx = hg.x0 + ((c0 + c1) / 2) * hg.cell;
          const cz = hg.z0 + ((r0 + r1) / 2) * hg.cell;
          const cy = hero.h[Math.round((r0 + r1) / 2) * hg.width + Math.round((c0 + c1) / 2)];
          L.position.set(cx, cy, cz);
          HERO_STEPS.forEach((step, k) => {
            const geo = buildChunk(hero.h, hg, c0, r0, c1, r1, step, sm?.hero ?? undefined);
            geo.translate(-cx, -cy, -cz);
            const m = new THREE.Mesh(geo, heroMat);
            m.customDepthMaterial = heroDepth;
            m.castShadow = true;
            m.receiveShadow = true;
            L.addLevel(m, dists[k]);
          });
          lods.push(L);
        }
    }
    for (let r0 = 0; r0 < g.height - 1; r0 += CHUNK)
      for (let c0 = 0; c0 < g.width - 1; c0 += CHUNK) {
        const c1 = Math.min(g.width - 1, c0 + CHUNK);
        const r1 = Math.min(g.height - 1, r0 + CHUNK);
        if (covered(c0, r0, c1, r1)) continue;
        // LOD는 객체 위치와 카메라 거리로 단계를 고르므로, 조각 중심에 놓는다 (원점 기준이면 모든 조각이 같은 단계가 됨)
        const L = new THREE.LOD();
        const cx = g.x0 + ((c0 + c1) / 2) * g.cell;
        const cz = g.z0 + ((r0 + r1) / 2) * g.cell;
        const cy = near.h[Math.round((r0 + r1) / 2) * g.width + Math.round((c0 + c1) / 2)];
        L.position.set(cx, cy, cz);
        [1, 2, 4].forEach((step, k) => {
          const geo = buildChunk(near.h, g, c0, r0, c1, r1, step, sm?.near);
          geo.translate(-cx, -cy, -cz);
          const m = new THREE.Mesh(geo, mat);
          m.customDepthMaterial = depth;
          m.castShadow = true;
          m.receiveShadow = true;
          L.addLevel(m, lod[k]);
        });
        lods.push(L);
      }
    return [lods, buildGeometry(far.h, far.grid, -4), makeTerrainMaterial(true, rect)] as const;
  }, [data, near, far, hero, trails, features, lod, anime]);
  useEffect(() => () => chunks.forEach((L) => L.levels.forEach((l) => (l.object as THREE.Mesh).geometry.dispose())), [chunks]);
  return (
    <>
      {chunks.map((L, i) => (
        <primitive key={i} object={L} />
      ))}
      <mesh geometry={farGeo} material={farMat} />
    </>
  );
}

// ---------- 너덜 바위 (스케일감) ----------
function Boulders({ data, count }: { data: TerrainData; count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const [geo, mat] = useMemo(() => {
    // 각진 바위 (면마다 법선 → 2단 셰이딩에서 면이 또렷하게 나뉨)
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.computeVertexNormals();
    return [g, makeRockMaterial()] as const;
  }, []);
  useEffect(() => {
    const { h, grid } = data.near;
    const centers = data.landmarks.filter((l) => l.kind === "hut" || l.kind === "pass");
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let rnd = 12345;
    const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    // 코스 위에는 바위를 두지 않음 (20 m 격자 버킷으로 근처 코스 점만 검사)
    const bucket = new Map<string, [number, number][]>();
    for (const [px, , pz] of data.features.route.points) {
      const k = `${Math.floor(px / 20)},${Math.floor(pz / 20)}`;
      if (!bucket.has(k)) bucket.set(k, []);
      bucket.get(k)!.push([px, pz]);
    }
    const spots = regionSpots();
    const nearRoute = (x: number, z: number) => {
      const cx = Math.floor(x / 20);
      const cz = Math.floor(z / 20);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const [px, pz] of bucket.get(`${cx + i},${cz + j}`) ?? [])
            if ((px - x) ** 2 + (pz - z) ** 2 < 64) return true;
      return false;
    };
    let placed = 0;
    for (let tries = 0; tries < count * 12 && placed < count; tries++) {
      const c = centers[Math.floor(rand() * centers.length)];
      const r = 40 + 1400 * Math.sqrt(rand());
      const a = rand() * Math.PI * 2;
      const x = c.x + Math.cos(a) * r;
      const z = c.z + Math.sin(a) * r;
      const y = terrainHeight(data, x, z);
      const dx = (heightAt(h, grid, x + 5, z) - heightAt(h, grid, x - 5, z)) / 10;
      const dz = (heightAt(h, grid, x, z + 5) - heightAt(h, grid, x, z - 5)) / 10;
      const slope = Math.hypot(dx, dz);
      if (y < getRegion().shader.treeLine + 50 || slope < 0.25 || slope > 1.0 || nearRoute(x, z)) continue;
      // 사진 명소(동굴 입구) 둘레는 비움
      if (spots.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 15 * 15)) continue;
      const s = 0.4 + Math.pow(rand(), 3) * 4.5;
      e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28);
      q.setFromEuler(e);
      m.compose(
        new THREE.Vector3(x, y + s * 0.25, z),
        q,
        new THREE.Vector3(s * (0.8 + rand() * 0.6), s * (0.5 + rand() * 0.4), s * (0.8 + rand() * 0.6))
      );
      ref.current!.setMatrixAt(placed++, m);
    }
    ref.current!.count = placed;
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [data, count]);
  return <instancedMesh ref={ref} args={[geo, mat, count]} castShadow receiveShadow frustumCulled={false} />;
}

// ---------- 호수 (평평한 수면) ----------
function Lakes({ data }: { data: TerrainData }) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const l of data.features.lakes ?? []) {
      // Shape 는 xy 평면 → x, -z 로 그린 뒤 눕힘
      const shape = new THREE.Shape(l.ring.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2);
      g.translate(0, l.y + 0.4, 0);
      parts.push(g.toNonIndexed());
    }
    return parts.length ? mergeGeometries(parts) : null;
  }, [data]);
  const mat = useMemo(() => {
    // 평평한 청록 물빛 + 물가 쪽 밝은 띠 없이 한 덩어리 (Sable 풍 단색 수면)
    const m = makeFlatMaterial(0.42, 0.62, 0.66, "lake");
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    return m;
  }, []);
  if (!geo) return null;
  return <mesh geometry={geo} material={mat} receiveShadow />;
}

// ---------- 하늘 ----------
function Sky({ octaves }: { octaves: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: `#define FBM_OCT ${octaves}\n` + (isAnimeStyle() ? "#define SABLE_ANIME\n" : "") + skyFragment,
        uniforms: { ...atmo, ...sable },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [octaves]
  );
  useFrame(({ camera }) => ref.current?.position.copy(camera.position));
  return (
    <mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[1000, 48, 24]} />
    </mesh>
  );
}

// ---------- 빛과 대기: 프리셋 사이를 부드럽게 보간 ----------
const animeLit = new THREE.Color();
const animeSh = new THREE.Color();
const animeTmp = new THREE.Color();
// 그림자 범위(±4.6 km)의 중심: 지도가 넓어져 플레이어(또는 카메라가 보는 곳) 근처로 1 km 단위로 따라감
const SHADOW_CENTER = new THREE.Vector3(0, 2500, -700);
const shadowWant = new THREE.Vector3();

function sunDir(azDeg: number, elDeg: number, out = new THREE.Vector3()) {
  const az = THREE.MathUtils.degToRad(azDeg);
  const el = THREE.MathUtils.degToRad(elDeg);
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

function Atmosphere({
  outline,
  shadowMap,
  fogMul = 1,
  anime = false,
}: {
  outline: OutlineEffect;
  shadowMap: number;
  fogMul?: number;
  anime?: boolean;
}) {
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls);
  const outlines = useLookDev((s) => s.outlines);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.copy(SHADOW_CENTER);
    return o;
  }, []);
  const cur = useRef<{ az: number; el: number; inited: boolean }>({ az: 0, el: 0, inited: false });
  // 그림자를 만드는 지형·산장·바위는 움직이지 않으므로 그림자는 해가 움직일 때만 다시 그린다
  const lastSun = useRef(new THREE.Vector3());
  const warmup = useRef(30); // 처음 몇 프레임은 (모든 물체가 올라올 때까지) 갱신
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  const pal = useRef(newBlended());

  useFrame((_, dt) => {
    // 월드 시계 → 해·달 위치와 하늘 색 (worldClock.ts). 시간 맞추기로 크게 바뀌면 부드럽게 전환
    const hour = worldHour(useLookDev.getState().timeOffset);
    const sunP = sunAt(hour);
    const moonP = moonAt(hour);
    paletteAt(sunP.el, hour < 12, pal.current);
    const p = pal.current;
    // 낮에는 해, 밤에는 달이 빛과 그림자를 만든다
    const useMoon = sunP.el < -3;
    const body = useMoon ? (moonP.el > 2 ? moonP : { az: 180, el: 60 }) : sunP;
    const k = cur.current.inited ? 1 - Math.exp(-dt * 1.8) : 1;
    cur.current.inited = true;
    const c = cur.current;
    const dAz = ((body.az - c.az + 540) % 360) - 180;
    c.az += dAz * k;
    c.el += (body.el - c.el) * k;
    sunDir(c.az, Math.max(c.el, 1.5), atmo.uSunDir.value);

    const lerpC = (col: THREE.Color, target: THREE.Color) => col.lerp(target, k);
    const pc = p.colors;
    lerpC(atmo.uZenith.value, pc.zenith);
    lerpC(atmo.uHorizon.value, pc.horizon);
    lerpC(atmo.uGlow.value, pc.glow);
    lerpC(atmo.uSunDisk.value, pc.sunDisk);
    lerpC(atmo.uCloudLit.value, pc.cloudLit);
    lerpC(atmo.uCloudShade.value, pc.cloudShade);
    atmo.uGlowStrength.value += (p.glowStrength - atmo.uGlowStrength.value) * k;
    atmo.uCloudCover.value += (p.cloudCover - atmo.uCloudCover.value) * k;
    // Sable 시간대: 그림자 색조·안개 색조·잉크 세기
    lerpC(sable.uShadowTint.value, pc.shadowTint);
    lerpC(sable.uFogTint.value, pc.fogTint);
    sable.uInkStrength.value += ((outlines ? p.ink : 0) - sable.uInkStrength.value) * k;
    if (anime) {
      // Sable 애니 평면 조명 색: 해를 받은 면 = 햇빛 색(세기 반영) + 하늘빛 조금, 그림자 = 하늘색과 그림자 색조를 섞은 차가운 중간톤
      animeLit.copy(pc.sunColor).multiplyScalar(p.sunIntensity * 0.34).add(animeTmp.copy(pc.hemiSky).multiplyScalar(p.hemiIntensity * 0.08));
      animeSh.copy(pc.hemiSky).lerp(pc.shadowTint, 0.4);
      const lum = (c: THREE.Color) => c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
      animeSh.multiplyScalar((lum(animeLit) * 0.42) / Math.max(lum(animeSh), 1e-3));
      lerpC(sable.uAnimeLit.value, animeLit);
      lerpC(sable.uAnimeShadow.value, animeSh);
    }
    atmo.uFogDensity.value += (p.fogDensity * fogMul * (anime ? 1.2 : 1) - atmo.uFogDensity.value) * k;
    atmo.uNight.value += (p.night - atmo.uNight.value) * k;
    atmo.uTime.value += dt;

    // 그림자 중심 갱신 (1 km 이상 벗어나면 옮기고 그림자 다시 그림)
    const focus = useLookDev.getState().mode === "walk" ? walkState.pos : (controls as unknown as { target?: THREE.Vector3 })?.target;
    if (focus) {
      shadowWant.set(Math.round(focus.x / 1000) * 1000, Math.round(focus.y / 500) * 500, Math.round(focus.z / 1000) * 1000);
      if (shadowWant.distanceToSquared(SHADOW_CENTER) > 1) {
        SHADOW_CENTER.copy(shadowWant);
        target.position.copy(SHADOW_CENTER);
        target.updateMatrixWorld();
        warmup.current = Math.max(warmup.current, 2);
      }
    }
    if (sun.current) {
      sun.current.position.copy(SHADOW_CENTER).addScaledVector(atmo.uSunDir.value, 20000);
      lerpC(sun.current.color, pc.sunColor);
      sun.current.intensity += (p.sunIntensity - sun.current.intensity) * k;
    }
    if (hemi.current) {
      lerpC(hemi.current.color, pc.hemiSky);
      lerpC(hemi.current.groundColor, pc.hemiGround);
      hemi.current.intensity += (p.hemiIntensity - hemi.current.intensity) * k;
    }
    outline.ink = outlines ? p.ink : 0;

    // 해는 월드 시계로 계속 움직이므로 약 0.3° 이상 움직였을 때만 그림자를 다시 그림
    // 그림자 경계가 한 번에 크게 튀지 않도록 해가 약 0.1° 움직일 때마다 조금씩 다시 그림
    if (warmup.current > 0 || lastSun.current.distanceToSquared(atmo.uSunDir.value) > 3e-6) {
      gl.shadowMap.needsUpdate = true;
      lastSun.current.copy(atmo.uSunDir.value);
      if (warmup.current > 0) warmup.current--;
    }
  });

  return (
    <>
      <primitive object={target} />
      <hemisphereLight ref={hemi} intensity={1.2} />
      <directionalLight
        ref={sun}
        target={target}
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={1.5}
        shadow-radius={1}
        shadow-camera-left={-4600}
        shadow-camera-right={4600}
        shadow-camera-top={4600}
        shadow-camera-bottom={-4600}
        shadow-camera-near={100}
        shadow-camera-far={40000}
      />
    </>
  );
}

// ---------- 카메라 시점 (지역별: region.ts) ----------
function useViewpoints(data: TerrainData) {
  return useMemo(() => {
    const L = Object.fromEntries(data.landmarks.map((l) => [l.name, l]));
    const ground = (x: number, z: number) => terrainHeight(data, x, z);
    const eye = (x: number, z: number, up = 1.7) => new THREE.Vector3(x, ground(x, z) + up, z);
    return getRegion().views(L, eye);
  }, [data]);
}

function CameraRig({ data }: { data: TerrainData }) {
  const view = useLookDev((s) => s.view);
  const viewToken = useLookDev((s) => s.viewToken);
  const mode = useLookDev((s) => s.mode);
  const views = useViewpoints(data);
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const anim = useRef<{ t: number; fromP: THREE.Vector3; fromT: THREE.Vector3 } | null>(null);
  const first = useRef(true);

  useEffect(() => {
    const v = views[view] ?? Object.values(views)[0];
    if (first.current && controls.current) {
      first.current = false;
      camera.position.copy(v.pos);
      controls.current.target.copy(v.target);
      controls.current.update();
      return;
    }
    if (controls.current)
      anim.current = { t: 0, fromP: camera.position.clone(), fromT: controls.current.target.clone() };
  }, [view, viewToken, views, camera]);

  useFrame((_, dt) => {
    // 자유 시점에서도 카메라가 땅속으로 들어가지 않게 (지면 + 3 m)
    if (mode !== "walk") {
      const g = terrainHeight(data, camera.position.x, camera.position.z) + 3;
      if (camera.position.y < g) camera.position.y = g;
    }
    const a = anim.current;
    if (!a || !controls.current) return;
    a.t = Math.min(1, a.t + dt / 2.5);
    const s = a.t * a.t * (3 - 2 * a.t);
    const v = views[view] ?? Object.values(views)[0];
    camera.position.lerpVectors(a.fromP, v.pos, s);
    controls.current.target.lerpVectors(a.fromT, v.target, s);
    controls.current.update();
    if (a.t >= 1) anim.current = null;
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={mode !== "walk"}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.5}
      zoomSpeed={0.8}
      minDistance={mode === "walk" ? 4 : 30}
      maxDistance={25000}
    />
  );
}

// ---------- 지명 라벨 (한국어 이름: region.ts) ----------
function Labels({ data }: { data: TerrainData }) {
  // 사진 찍기 중에는 지명표를 숨김 (뷰파인더를 가리지 않게)
  const on = useLookDev((s) => s.labels && !s.photo);
  const { gl, camera, size } = useThree();
  const els = useRef<HTMLDivElement[]>([]);
  const v = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!parent) return;
    const nodes = data.landmarks.map((l) => {
      const d = document.createElement("div");
      d.className = `lbl lbl-${l.kind}`;
      d.textContent = getRegion().labelsKo[l.name] ?? l.name;
      parent.appendChild(d);
      return d;
    });
    els.current = nodes;
    return () => nodes.forEach((n) => n.remove());
  }, [data, gl]);

  const hidden = useRef<boolean[]>([]);
  const frame = useRef(0);
  useFrame(() => {
    // 지형에 가려진 라벨 숨김 (카메라→라벨 선분을 높이맵으로 검사, 6프레임마다)
    if (frame.current++ % 6 === 0) {
      const { h, grid } = data.near;
      const c = camera.position;
      hidden.current = data.landmarks.map((l) => {
        const ty = l.y + (l.kind === "peak" ? 25 : 12);
        for (let k = 1; k < 48; k++) {
          const t = k / 48;
          const x = c.x + (l.x - c.x) * t;
          const z = c.z + (l.z - c.z) * t;
          const y = c.y + (ty - c.y) * t;
          if (heightAt(h, grid, x, z) > y + 4) return true;
        }
        return false;
      });
    }
    els.current.forEach((el, i) => {
      const l = data.landmarks[i];
      v.set(l.x, l.y + (l.kind === "peak" ? 25 : 12), l.z).project(camera);
      const vis = on && !hidden.current[i] && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      el.style.display = vis ? "block" : "none";
      if (vis) {
        const x = (v.x * 0.5 + 0.5) * size.width;
        const y = (-v.y * 0.5 + 0.5) * size.height;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    });
  });
  return null;
}

// ---------- 후처리 ----------
function Effects({ outline, light = false }: { outline: OutlineEffect; light?: boolean }) {
  // light: 하급 화질에서 Sable 애니를 고른 경우 — 외곽선 한 패스만 (MSAA 2, 비네트 없음)
  return light ? (
    <EffectComposer multisampling={2}>
      <primitive object={outline} />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={4}>
      <primitive object={outline} />
      <Vignette offset={0.35} darkness={0.35} />
    </EffectComposer>
  );
}

function DevHook() {
  const { gl, scene } = useThree();
  useEffect(() => {
    if (DEV_MODE) Object.assign(globalThis, { __gl: gl, __scene: scene });
  }, [gl, scene]);
  return null;
}

export default function Scene({ data, q, anime = false }: { data: TerrainData; q: QualitySpec; anime?: boolean }) {
  // 애니 스타일: 능선·윤곽 잉크를 굵고 많이 (깊이 차가 작은 윤곽까지). Sable 처럼 실루엣 선이 그림의 뼈대
  const outline = useMemo(() => new OutlineEffect(anime ? 2.1 : 1.2, anime ? 0.02 : 0.035, anime), [anime]);
  // 애니 스타일은 중급에서도 풀 리본(14 m), 하급은 없음
  const grass = q.grass > 0 ? q.grass : anime && q.decimate <= 2 ? 14 : 0;
  return (
    <>
      <DevHook />
      <Sky octaves={q.fbmOctaves} />
      <Atmosphere outline={outline} shadowMap={q.shadowMap} fogMul={q.fogMul} anime={anime} />
      <Terrain data={data} lod={q.lod} anime={anime} />
      <Boulders data={data} count={q.boulders} />
      {q.trees && data.veg && <Forest data={data} spec={q.trees} />}
      {grass > 0 && <Grass data={data} radius={grass} />}
      <TrailProps data={data} density={q.props} />
      <Huts buildings={data.features.buildings} viewDist={q.buildingDist} />
      <Lakes data={data} />
      <RouteMarkers data={data} stride={q.corridorStride} />
      <Labels data={data} />
      <CameraRig data={data} />
      <Walker data={data} />
      <Caves data={data} />
      <PhotoMarkers data={data} />
      <PhotoCamera data={data} />
      {/* 애니는 하급 화질에서도 외곽선(그림의 뼈대)을 그림 */}
      {(q.postFx || anime) && <Effects outline={outline} light={!q.postFx} />}
    </>
  );
}
