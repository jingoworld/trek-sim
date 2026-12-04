"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 three.js 객체를 직접 갱신하는 것은 의도된 패턴 */

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import Peers from "./Peers";
import * as THREE from "three";
import { DEV_MODE } from "../game/profile";
import { walkState } from "./walk";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { atmo, isRealStyle, makeFlatMaterial, makeRockMaterial, makeTerrainDepthMaterial, makeTerrainMaterial, skyFragment, skyFragmentReal, skyVertex, styleDefines } from "./materials";
import { real } from "./realism";
import { StyleEffect, styleFx } from "./StyleEffect";
import { STYLE_SPEC, type RenderStyle } from "./style";
import { sable } from "../shaders/sableTerrain";
import TrailProps from "./TrailProps";
import LevelUpFx from "./LevelUpFx";
import Animals from "./Animals";
import Sea from "./Sea";
import Huts from "./Huts";
import Forest from "./Forest";
import Grass from "./Grass";
import RouteMarkers from "./RouteMarkers";
import Walker from "./Walker";
import { Caves, PhotoCamera, PhotoMarkers } from "./PhotoSpots3D";
import { regionSpots } from "./photoSpots";
import { OutlineEffect } from "./OutlineEffect";
import Waterfalls from "./Waterfalls";
import KoreaScene from "./korea/KoreaScene";
import type { QualitySpec } from "./quality";
import { AerialStream, aerialIndex, aerialUniforms } from "./aerial";
import { isTouchDevice } from "./touchInput";
import { getRegion } from "./region";
import { moonAt, newBlended, paletteAt, sunAt, worldHour } from "./worldClock";
import { useLookDev } from "./store";
import { buildChunk, buildGeometry, cameraFloor, heightAt, smoothTerrain, terrainHeight, vegTex, type TerrainData } from "./terrainData";

// ---------- 지형 ----------
// 근경 지형: 조각(청크)으로 나눠 화면 밖은 그리지 않고, 멀수록 거칠게 (LOD)
const CHUNK = 192; // 칸 (2.4 km: 넓은 시야에서도 그리기 호출을 80~120 안으로. 정밀 지형과 겹치는 부분은 셰이더가 구멍을 냄)
// 정밀 지형(hero, 2.5 m): 320칸(800 m) 조각, 가까울수록 촘촘하게 (2.5 / 5 / 12.5 m, 그 밖은 근경 LOD 와 같은 25·50 m)
const HERO_CHUNK = 320; // 800 m (드로콜 예산)
const HERO_STEPS = [1, 2, 5, 10, 20];
const HERO_DIST = [0, 800, 1800];

export function Terrain({ data, lod, smooth }: { data: TerrainData; lod: number[]; smooth: boolean }) {
  const { near, far, trails, features, hero } = data;
  const [chunks, farGeo, farMat] = useMemo(() => {
    // Sable 애니·수채화·수묵화·포스터: 법선을 σ 22 m 로 흐린 높이에서 → 빛·그림자가 큰 면으로 (잔 굴곡은 실루엣·잉크로만)
    const sm = smooth ? smoothTerrain(data) : null;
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
    // 큰 지도(v2.13, 25 m 격자 · 수십 km): 조각을 키워 그리기 호출을 예산 안으로, 아주 먼 조각은 한 단계 더 거칠게
    // v2.20: 조각 크기·LOD 간격은 m 기준. 칸 수 기준이면 모바일(격자 솎기 3배)에서 조각이 19 km 로 커져
    // 카메라 바로 앞까지 가장 거친 단계(600 m 격자)가 쓰이고, 골짜기 위를 거친 면이 뚜껑처럼 덮었음 (알라이·오트 루트 하급)
    const big = g.cell * Math.max(g.width, g.height) > 30000;
    const ck = Math.max(32, Math.min(256, Math.round((big ? 4800 : CHUNK * 12.5) / g.cell)));
    // 가장 거친 단계도 약 200 m 간격을 넘지 않게 (솎은 격자에서 단계를 줄임)
    const steps0 = big ? [1, 2, 4, 8] : [1, 2, 4];
    const steps = steps0.filter((st, k) => k === 0 || st * g.cell <= 200);
    const ldist = (big ? [...lod, Math.max(lod[2] * 2.2, 12000)] : lod).slice(0, steps.length);
    for (let r0 = 0; r0 < g.height - 1; r0 += ck)
      for (let c0 = 0; c0 < g.width - 1; c0 += ck) {
        const c1 = Math.min(g.width - 1, c0 + ck);
        const r1 = Math.min(g.height - 1, r0 + ck);
        if (covered(c0, r0, c1, r1)) continue;
        // LOD는 객체 위치와 카메라 거리로 단계를 고르므로, 조각 중심에 놓는다 (원점 기준이면 모든 조각이 같은 단계가 됨)
        const L = new THREE.LOD();
        const cx = g.x0 + ((c0 + c1) / 2) * g.cell;
        const cz = g.z0 + ((r0 + r1) / 2) * g.cell;
        const cy = near.h[Math.round((r0 + r1) / 2) * g.width + Math.round((c0 + c1) / 2)];
        L.position.set(cx, cy, cz);
        steps.forEach((step, k) => {
          const geo = buildChunk(near.h, g, c0, r0, c1, r1, step, sm?.near);
          geo.translate(-cx, -cy, -cz);
          const m = new THREE.Mesh(geo, mat);
          m.customDepthMaterial = depth;
          m.castShadow = true;
          m.receiveShadow = true;
          L.addLevel(m, ldist[k]);
        });
        lods.push(L);
      }
    return [lods, buildGeometry(far.h, far.grid, -4), makeTerrainMaterial(true, rect)] as const;
  }, [data, near, far, hero, trails, features, lod, smooth]);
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
export function Boulders({ data, count }: { data: TerrainData; count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const [geo, mat] = useMemo(() => {
    let g: THREE.BufferGeometry;
    if (isRealStyle()) {
      // 실사: 잘게 나눈 구를 노이즈로 울퉁불퉁하게, 절리면으로 깎고 아래는 평평하게 (땅에 박힌 바위). 80 삼각형
      const ico = new THREE.IcosahedronGeometry(1, 1);
      ico.deleteAttribute("normal");
      ico.deleteAttribute("uv");
      g = mergeVertices(ico);
      const p = g.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const n = Math.sin(v.x * 2.1 + v.y * 1.3) * 0.13 + Math.sin(v.y * 3.7 - v.z * 2.9) * 0.08 + Math.sin(v.z * 6.3 + v.x * 5.1) * 0.04;
        const cut = Math.max(0, v.x * 0.7 + v.y * 0.7 - 0.62) * 0.8 + Math.max(0, -v.z * 0.9 + v.y * 0.3 - 0.7) * 0.7;
        v.multiplyScalar(1 + n - cut);
        if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.3;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g = g.toNonIndexed();
      g.computeVertexNormals();
    } else {
      // 각진 바위 (면마다 법선 → 2단 셰이딩에서 면이 또렷하게 나뉨)
      g = new THREE.IcosahedronGeometry(1, 0);
      g.computeVertexNormals();
    }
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
export function Lakes({ data }: { data: TerrainData }) {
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
    // (실사: 깊은 청록 물빛 + 하늘 반사(프레넬)·잔물결)
    const m = makeFlatMaterial(0.42, 0.62, 0.66, "lake", false, { water: true, realAlbedo: "srgb(0.06, 0.16, 0.17)" });
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    return m;
  }, []);
  if (!geo) return null;
  return <mesh geometry={geo} material={mat} receiveShadow />;
}

// ---------- 하늘 ----------
export function Sky({ octaves, cloudSteps }: { octaves: number; cloudSteps: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader:
          `#define FBM_OCT ${octaves}\n#define CLOUD_STEPS ${cloudSteps}\n` + styleDefines() + (isRealStyle() ? skyFragmentReal : skyFragment),
        uniforms: isRealStyle() ? { ...atmo, ...sable, ...real } : { ...atmo, ...sable },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [octaves, cloudSteps]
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
const lumC = (c: THREE.Color) => c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
// 실사 빛 세기 배율 (램버트 + 중립 톤매핑 기준 노출)
// v2.29: 하늘빛(그늘을 채우는 빛)이 해의 절반 가까이라 비탈 명암이 평평했음 → 해 1.6·하늘 0.85 로 입체감 (밝은 석회암·너덜이 하얗게 날아가지 않게 전체 노출도 조금 낮춤)
const REAL_SUN = 1.6;
const REAL_SKY = 0.85;
// 그림자 범위(±4.6 km)의 중심: 지도가 넓어져 플레이어(또는 카메라가 보는 곳) 근처로 1 km 단위로 따라감
const SHADOW_CENTER = new THREE.Vector3(0, 2500, -700);
const shadowWant = new THREE.Vector3();

function sunDir(azDeg: number, elDeg: number, out = new THREE.Vector3()) {
  const az = THREE.MathUtils.degToRad(azDeg);
  const el = THREE.MathUtils.degToRad(elDeg);
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

export function Atmosphere({
  outline,
  shadowMap,
  fogMul = 1,
  style,
  focus: focusOverride,
}: {
  outline: OutlineEffect | null;
  shadowMap: number;
  fogMul?: number;
  style: RenderStyle;
  /** 그림자 범위를 따라갈 위치 (두드림 온라인 등 다른 게임 모드). 없으면 걷기 위치 / 카메라 목표 */
  focus?: THREE.Vector3;
}) {
  const spec = STYLE_SPEC[style];
  const anime = spec.defines.includes("SABLE_ANIME");
  const realistic = style === "real";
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
  // 하급 실사(후처리 없음)는 렌더러가 톤매핑 — 후처리와 같은 중립 톤매핑으로 (v2.29)
  useEffect(() => {
    if (realistic && gl.toneMapping === THREE.ACESFilmicToneMapping) gl.toneMapping = THREE.NeutralToneMapping;
  }, [gl, realistic]);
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
      // 수묵화(v2.25): 그늘을 옅게 — 땅 전체가 회색 덩어리가 되지 않고 먹은 윤곽·바위 결에만 (여백)
      animeSh.multiplyScalar((lumC(animeLit) * (style === "sumuk" ? 0.74 : 0.42)) / Math.max(lumC(animeSh), 1e-3));
      lerpC(sable.uAnimeLit.value, animeLit);
      lerpC(sable.uAnimeShadow.value, animeSh);
    }
    // 볼류메트릭 구름 덮임 정도 (팔레트의 셀 구름 문턱값 → 덮임 비율)
    if (realistic) real.uCloudCov.value = THREE.MathUtils.clamp((0.98 - atmo.uCloudCover.value) * 1.5, 0.15, 0.7);
    // 수묵화 기준 밝기: 지평선 색의 지각 밝기 → 하늘·안개는 한지(여백)
    if (style === "sumuk" || style === "sketch") styleFx.uRef.value = Math.pow(Math.max(lumC(atmo.uHorizon.value), 1e-4), 1 / 2.2) * 0.97;
    atmo.uFogDensity.value += (p.fogDensity * fogMul * spec.fogMul - atmo.uFogDensity.value) * k;
    atmo.uNight.value += (p.night - atmo.uNight.value) * k;
    atmo.uTime.value += dt;

    // 그림자 중심 갱신 (1 km 이상 벗어나면 옮기고 그림자 다시 그림)
    const focus = focusOverride ?? (useLookDev.getState().mode === "walk" ? walkState.pos : (controls as unknown as { target?: THREE.Vector3 })?.target);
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
      sun.current.intensity += (p.sunIntensity * (realistic ? REAL_SUN : 1) - sun.current.intensity) * k;
    }
    if (hemi.current) {
      lerpC(hemi.current.color, pc.hemiSky);
      lerpC(hemi.current.groundColor, pc.hemiGround);
      hemi.current.intensity += (p.hemiIntensity * (realistic ? REAL_SKY : 1) - hemi.current.intensity) * k;
    }
    if (outline) outline.ink = outlines ? p.ink : 0;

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
        shadow-radius={realistic ? 2.5 : 1}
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
    // 바다 위 시점은 수면 기준 (v2.24: 물속 지면 기준이면 카메라가 물에 잠김)
    const eye = (x: number, z: number, up = 1.7) => new THREE.Vector3(x, Math.max(ground(x, z), data.sea ? data.sea.level : -1e9) + up, z);
    return getRegion().views(L, eye);
  }, [data]);
}

/**
 * 자유 시점 화면 버튼 (v2.42, 구글 어스처럼): 누르고 있는 동안 값이 1/-1. LookDev 의 CamControls 가 씀, CameraRig 가 읽음
 * alt = 고도 높이기·낮추기, zoom = 확대·축소, rot = 왼쪽·오른쪽 돌기, north = 북쪽 보기(한 번)
 */
export const camInput = { alt: 0, zoom: 0, rot: 0, north: false };
/** 지금 카메라 고도 (화면 표시용): 해발, 지면 위 */
export const camInfo = { asl: 0, agl: 0, heading: 0 };

/** 화면 점(ndc)이 가리키는 지면 (광선을 따라 걸으며 지형 아래로 들어가는 곳을 찾고 반으로 나눠 좁힘) */
function groundHit(data: TerrainData, camera: THREE.Camera, ndc: THREE.Vector2) {
  const rc = new THREE.Raycaster();
  rc.setFromCamera(ndc, camera);
  const o = rc.ray.origin;
  const d = rc.ray.direction;
  let prev = 0;
  let t = 1;
  for (let i = 0; i < 600 && t < 40000; i++) {
    const x = o.x + d.x * t;
    const z = o.z + d.z * t;
    if (o.y + d.y * t <= terrainHeight(data, x, z)) {
      let a = prev;
      let b = t;
      for (let k = 0; k < 14; k++) {
        const m = (a + b) / 2;
        if (o.y + d.y * m <= terrainHeight(data, o.x + d.x * m, o.z + d.z * m)) b = m;
        else a = m;
      }
      return new THREE.Vector3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b);
    }
    prev = t;
    t += Math.max(2, t * 0.02);
  }
  return null;
}

const CAM_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "KeyQ", "KeyE", "Equal", "Minus", "NumpadAdd", "NumpadSubtract", "PageUp", "PageDown", "ShiftLeft", "ShiftRight",
]);

function CameraRig({ data }: { data: TerrainData }) {
  const view = useLookDev((s) => s.view);
  const viewToken = useLookDev((s) => s.viewToken);
  const mode = useLookDev((s) => s.mode);
  const views = useViewpoints(data);
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const anim = useRef<{ t: number; fromP: THREE.Vector3; fromT: THREE.Vector3 } | null>(null);
  const first = useRef(true);
  const { gl } = useThree();
  /** 휠 줌 목표 거리 (v2.29): OrbitControls 의 휠 줌은 한 칸 4% 라 수 km 를 가려면 수십 칸 → 한 칸 ×1.45, 부드럽게 감속 */
  const zoomGoal = useRef<number | null>(null);
  /** 키보드 시점 조작 (v2.35, 걷기가 아닐 때): 누르고 있는 키 */
  const keys = useRef(new Set<string>());
  /** 더블클릭으로 날아가기 */
  const northAnim = useRef<{ from: number; to: number; t: number } | null>(null);
  const fly = useRef<{ t: number; fromT: THREE.Vector3; toT: THREE.Vector3; off: THREE.Vector3 } | null>(null);
  /** 바라보는 점의 지면 위 높이 (고도 버튼으로 바뀜) — 끌어서 옮기면 바라보는 점이 지면을 따라감 */
  const altOff = useRef(0);

  useEffect(() => {
    if (mode === "walk") return;
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (CAM_KEYS.has(e.code)) {
        keys.current.add(e.code);
        if (e.code.startsWith("Arrow") || e.code.startsWith("Page")) e.preventDefault(); // 화면 스크롤 대신
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const clear = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      clear();
    };
  }, [mode]);

  useEffect(() => {
    const host = gl.domElement.parentElement;
    if (!host || mode === "walk") return;
    const onWheel = (e: WheelEvent) => {
      if (e.target !== gl.domElement || !controls.current) return;
      e.preventDefault();
      e.stopPropagation(); // OrbitControls 의 휠 줌 대신 (핀치는 그대로 OrbitControls)
      const cur = zoomGoal.current ?? camera.position.distanceTo(controls.current.target);
      const notch = e.deltaMode !== 0 || Math.abs(e.deltaY) >= 48;
      const mul = e.ctrlKey
        ? Math.exp(THREE.MathUtils.clamp(e.deltaY, -50, 50) * 0.015)
        : notch
          ? Math.pow(1.45, Math.sign(e.deltaY))
          : Math.exp(e.deltaY * 0.004);
      const goal = THREE.MathUtils.clamp(cur * mul, 30, 25000);
      // 구글 어스처럼 마우스가 가리키는 땅 쪽으로 확대 (축소는 반대로 멀어짐)
      const r = gl.domElement.getBoundingClientRect();
      const hit = groundHit(data, camera, new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1));
      if (hit) {
        const f = 1 - goal / cur;
        const shift = hit.sub(controls.current.target).multiplyScalar(f * 0.85);
        shift.y = 0;
        controls.current.target.add(shift);
        camera.position.add(shift);
      }
      zoomGoal.current = goal;
      anim.current = null;
      fly.current = null;
    };
    // 더블클릭: 그곳으로 날아감 (지금 거리·각도 그대로)
    const onDbl = (e: MouseEvent) => {
      if (e.target !== gl.domElement || !controls.current) return;
      const r = gl.domElement.getBoundingClientRect();
      const hit = groundHit(data, camera, new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1));
      if (!hit) return;
      const tg = controls.current.target;
      altOff.current = 0;
      fly.current = { t: 0, fromT: tg.clone(), toT: hit, off: camera.position.clone().sub(tg).multiplyScalar(0.6) };
      anim.current = null;
    };
    host.addEventListener("wheel", onWheel, { capture: true, passive: false });
    host.addEventListener("dblclick", onDbl);
    return () => {
      host.removeEventListener("wheel", onWheel, { capture: true });
      host.removeEventListener("dblclick", onDbl);
    };
  }, [gl, camera, mode, data]);

  useEffect(() => {
    const v = views[view] ?? Object.values(views)[0];
    if (first.current && controls.current) {
      first.current = false;
      camera.position.copy(v.pos);
      controls.current.target.copy(v.target);
      controls.current.update();
      altOff.current = Math.max(0, v.target.y - terrainHeight(data, v.target.x, v.target.z));
      return;
    }
    if (controls.current)
      anim.current = { t: 0, fromP: camera.position.clone(), fromT: controls.current.target.clone() };
  }, [view, viewToken, views, camera, data]);

  // 개발용(?dev): 자유 시점 조작 — __controls.target / __camFree
  useEffect(() => {
    if (typeof location !== "undefined" && location.search.includes("dev")) Object.assign(globalThis, { __controls: controls.current, __camFree: camera });
  }, [camera, mode]);

  useFrame((_, dt) => {
    // 휠 줌: 목표 거리로 약 0.25초에 감속하며 (바라보는 점 쪽으로)
    if (mode !== "walk" && zoomGoal.current !== null && controls.current) {
      const tg = controls.current.target;
      const cur = camera.position.distanceTo(tg);
      const next = cur + (zoomGoal.current - cur) * (1 - Math.exp(-12 * Math.min(dt, 0.1)));
      camera.position.sub(tg).multiplyScalar(next / Math.max(cur, 1e-3)).add(tg);
      if (Math.abs(next - zoomGoal.current) < zoomGoal.current * 0.002) zoomGoal.current = null;
    }
    // 키보드 시점 조작 (지구본 앱처럼): WASD·방향키 = 앞뒤·좌우 이동, Q/E = 회전, R/F = 기울기, +/−·PageUp/PageDown = 확대·축소, Shift = 3배 빠르게
    const k = keys.current;
    if (mode !== "walk" && k.size && controls.current) {
      const tg = controls.current.target;
      const off = camera.position.clone().sub(tg);
      const dist = off.length();
      const step = Math.min(dt, 0.1) * (k.has("ShiftLeft") || k.has("ShiftRight") ? 3 : 1);
      const on = (...c: string[]) => (c.some((x) => k.has(x)) ? 1 : 0);
      const fwdIn = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown");
      const sideIn = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft");
      if (fwdIn || sideIn) {
        const fwd = new THREE.Vector3(-off.x, 0, -off.z).normalize();
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        const mv = fwd.multiplyScalar(fwdIn).addScaledVector(right, sideIn).normalize().multiplyScalar(Math.max(40, dist * 0.7) * step);
        tg.add(mv);
        // 바라보는 점은 지면을 따라 (산을 넘어가면 같이 올라감)
        tg.y += (terrainHeight(data, tg.x, tg.z) - tg.y) * Math.min(1, step * 5);
      }
      const sph = new THREE.Spherical().setFromVector3(off);
      sph.theta += (on("KeyQ") - on("KeyE")) * 1.1 * step;
      // 기울기(R/F)는 뺌 (v2.42 진우님: 보는 각도 낮추기는 필요 없음 — 고도로 조절)
      const zIn = on("Equal", "NumpadAdd") - on("Minus", "NumpadSubtract");
      if (zIn) {
        sph.radius = THREE.MathUtils.clamp(sph.radius * Math.exp(-zIn * 1.6 * step), 30, 25000);
        zoomGoal.current = null;
      }
      camera.position.copy(tg).add(off.setFromSpherical(sph));
      controls.current.update();
      anim.current = null;
    }
    if (mode !== "walk" && controls.current) {
      const tg = controls.current.target;
      const step = Math.min(dt, 0.1);
      const off = camera.position.clone().sub(tg);
      const sph = new THREE.Spherical().setFromVector3(off);
      let changed = false;
      // 고도 높이기·낮추기: 카메라와 바라보는 점을 함께 위아래로 (보는 각도는 그대로)
      if (camInput.alt || k.has("PageUp") || k.has("PageDown")) {
        const dir = camInput.alt || (k.has("PageUp") ? 1 : -1);
        const dy = dir * Math.max(25, sph.radius * 0.6) * step;
        altOff.current = THREE.MathUtils.clamp(altOff.current + dy, 0, 9000);
        anim.current = null;
        fly.current = null;
        changed = true;
      }
      if (camInput.zoom) {
        sph.radius = THREE.MathUtils.clamp(sph.radius * Math.exp(-camInput.zoom * 1.4 * step), 30, 25000);
        zoomGoal.current = null;
        changed = true;
      }
      if (camInput.rot) {
        sph.theta += camInput.rot * 0.9 * step;
        changed = true;
      }
      if (camInput.north) {
        // 북쪽(-z)을 보게: 카메라가 바라보는 점의 남쪽(+z)으로 (가까운 쪽으로 돌아감)
        camInput.north = false;
        const t0 = sph.theta;
        const t1 = Math.round(t0 / (Math.PI * 2)) * Math.PI * 2;
        northAnim.current = { from: t0, to: t1, t: 0 };
      }
      const na = northAnim.current;
      if (na) {
        na.t = Math.min(1, na.t + step / 0.6);
        sph.theta = na.from + (na.to - na.from) * (na.t * na.t * (3 - 2 * na.t));
        if (na.t >= 1) northAnim.current = null;
        changed = true;
      }
      // 바라보는 점은 늘 지면(+고도) 위: 끌어서 산을 넘으면 같이 오르내림. 카메라도 같은 만큼 옮겨 각도 유지
      if (!anim.current && !fly.current) {
        const want = terrainHeight(data, tg.x, tg.z) + altOff.current;
        const dy = (want - tg.y) * Math.min(1, step * 6);
        if (Math.abs(dy) > 1e-3) {
          tg.y += dy;
          changed = true;
        }
      }
      if (changed) {
        camera.position.copy(tg).add(off.setFromSpherical(sph));
        controls.current.update();
      }
      const f = fly.current;
      if (f) {
        f.t = Math.min(1, f.t + step / 1.6);
        const e = f.t * f.t * (3 - 2 * f.t);
        tg.lerpVectors(f.fromT, f.toT, e);
        const cur = camera.position.clone().sub(tg);
        const o2 = cur.lerp(f.off, Math.min(1, step * 3));
        camera.position.copy(tg).add(o2);
        controls.current.update();
        if (f.t >= 1) fly.current = null;
      }
      camInfo.asl = camera.position.y;
      camInfo.agl = camera.position.y - terrainHeight(data, camera.position.x, camera.position.z);
      camInfo.heading = Math.atan2(tg.x - camera.position.x, -(tg.z - camera.position.z)); // 0 = 북쪽을 봄, + = 동쪽으로 돎
    }
    const a = anim.current;
    if (a && controls.current) {
      a.t = Math.min(1, a.t + dt / 2.5);
      const s = a.t * a.t * (3 - 2 * a.t);
      const v = views[view] ?? Object.values(views)[0];
      camera.position.lerpVectors(a.fromP, v.pos, s);
      // 시점 사이를 옮겨 갈 때 산을 뚫고 지나가지 않게: 직선 경로 위로 둥글게 띄움 (가운데서 최대, 두 점 거리의 12 %)
      camera.position.y += Math.sin(Math.PI * s) * a.fromP.distanceTo(v.pos) * 0.12;
      controls.current.target.lerpVectors(a.fromT, v.target, s);
      controls.current.update();
      if (a.t >= 1) {
        anim.current = null;
        altOff.current = Math.max(0, v.target.y - terrainHeight(data, v.target.x, v.target.z));
      }
    }
    // 자유 시점에서도 카메라가 땅속·물속으로 들어가지 않게 (v2.36: 모든 움직임 뒤 마지막에, 카메라 둘레 6 m 도 재서
    // 가파른 비탈이 화면 앞(근평면)을 파고들어 산 속이 보이지 않게)
    if (mode !== "walk") {
      const p = camera.position;
      let g = cameraFloor(data, p.x, p.z);
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        g = Math.max(g, cameraFloor(data, p.x + Math.cos(ang) * 6, p.z + Math.sin(ang) * 6));
      }
      if (p.y < g + 4) {
        p.y = g + 4;
        controls.current?.update();
      }
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={mode !== "walk"}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.5}
      zoomSpeed={1}
      // 구글 어스처럼 (v2.42): 왼쪽 드래그 = 땅을 잡아 옮기기, 오른쪽·Shift+드래그 = 돌기, 손가락 하나 = 옮기기, 두 손가락 = 확대·돌기
      mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
      touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      screenSpacePanning={false}
      // 보는 각도는 내려다보기 ~ 지평선 조금 위까지만 (땅 밑을 올려다보지 않게)
      minPolarAngle={0.12}
      maxPolarAngle={1.45}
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
export function Effects({ outline, style, light = false }: { outline: OutlineEffect | null; style: RenderStyle; light?: boolean }) {
  // light: 하급 화질 — 스타일의 뼈대(외곽선·종이 후처리)만 (MSAA 2, 비네트 없음)
  const post = STYLE_SPEC[style].post;
  const fx = useMemo(() => (post ? new StyleEffect(post) : null), [post]);
  return (
    <EffectComposer multisampling={light ? 2 : 4}>
      {outline ? <primitive object={outline} /> : <></>}
      {fx ? <primitive object={fx} /> : <></>}
      {light ? <></> : <Vignette offset={0.35} darkness={post === "sumuk" ? 0.15 : 0.35} />}
    </EffectComposer>
  );
}

/**
 * 실사 후처리: 앰비언트 오클루전(상급 이상) → 블룸(해·반사광 번짐) → 톤매핑 → SMAA
 * v2.29: ACES → Khronos 중립(NEUTRAL) 톤매핑. ACES 는 밝은 색을 누르며 채도를 빼고 색상을 틀어(초록 → 누런 회색)
 * 위성·항공사진 색이 희뿌연 단색처럼 보였음. 중립은 사진 색을 거의 그대로 두고 아주 밝은 곳만 부드럽게 누름.
 * AO 도 세기 2.2 → 1.3 (골마다 진흙처럼 어둡게 뭉개던 것)
 */
export function RealEffects({ ao }: { ao: boolean }) {
  return (
    <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>
      {ao ? <N8AO aoRadius={3.5} distanceFalloff={1.5} intensity={1.3} quality="medium" halfRes depthAwareUpsampling /> : <></>}
      <Bloom intensity={0.35} luminanceThreshold={1.0} luminanceSmoothing={0.3} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <Vignette offset={0.3} darkness={0.28} />
      <SMAA />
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

/** v2.28 실사: 카메라 둘레 항공사진 타일을 텍스처 배열에 올림 (aerial.ts) */
function AerialStreamer({ slots }: { slots: number }) {
  // 유니폼·GPU 텍스처를 건드리므로 useMemo 가 아니라 effect 에서 만들고 정리 (개발 모드 StrictMode 이중 호출 대비)
  const ref = useRef<AerialStream | null>(null);
  useEffect(() => {
    const idx = aerialIndex();
    const stream = idx ? new AerialStream(idx, slots) : null;
    ref.current = stream;
    // 확인용: __aerial(올라온 타일 수 등), __aerialOn(false) 로 Sentinel 만 보기 (전후 비교), __aerialOn(2) 칸 확인 색
    const g = globalThis as { __aerial?: AerialStream | null; __aerialOn?: (on: boolean | 2) => void };
    g.__aerial = stream;
    g.__aerialOn = (on) => (aerialUniforms.uAerGrid.value.w = on && stream ? (on === 2 ? 2 : 1) : 0);
    return () => {
      stream?.dispose();
      if (ref.current === stream) ref.current = null;
    };
  }, [slots]);
  useFrame(({ gl, camera }) => ref.current?.update(gl, camera.position));
  return null;
}

export default function Scene({ data, q, style }: { data: TerrainData; q: QualitySpec; style: RenderStyle }) {
  const spec = STYLE_SPEC[style];
  const anime = style === "sable";
  // 스타일 외곽선: 애니·수묵·민화는 굵은 실루엣, 수채화는 옅은 갈색 연필선, 스케치는 필압이 변하는 흑연 선, 표준은 얇게, 실사는 없음
  const ol = spec.outline;
  const outline = useMemo(
    () => (ol ? new OutlineEffect(ol.thickness, ol.threshold, ol.planar, ol.color, ol.strength, ol.brush) : style === "lite" ? new OutlineEffect(1.2, 0.035, false) : null),
    [ol, style]
  );
  // 애니 스타일은 중급에서도 풀 리본(14 m), 하급은 없음
  const grass = q.grass > 0 ? q.grass : anime && q.decimate <= 2 ? 14 : 0;
  // 실사 볼류메트릭 구름 걸음 수 (화질별)
  const cloudSteps = q.decimate === 1 ? (q.dprMin > 1 ? 32 : 24) : q.decimate === 2 ? 16 : 10;
  // 스타일 후처리(외곽선·종이)는 하급에서도, 경량은 상급 이상만(기존과 같음), 실사는 후처리 화질에서만 (하급은 렌더러 ACES)
  const styled = !!spec.outline || !!spec.post;
  return (
    <>
      <DevHook />
      <Sky octaves={q.fbmOctaves} cloudSteps={cloudSteps} />
      {/* 512 px 층 하나 ≈ 1.4 MB (밉맵 포함): 최상급 PC 40장(약 56 MB), 상급 24장, 휴대폰·중급 이하 12장 */}
      {style === "real" && <AerialStreamer slots={q.decimate === 1 && !isTouchDevice() ? (q.dprMin > 1 ? 40 : 24) : 12} />}
      <Atmosphere outline={outline} shadowMap={q.shadowMap} fogMul={q.fogMul} style={style} />
      <Terrain data={data} lod={q.lod} smooth={spec.smoothNormals} />
      <Boulders data={data} count={q.boulders} />
      {q.trees && data.veg && <Forest data={data} spec={q.trees} />}
      {grass > 0 && <Grass data={data} radius={grass} />}
      <TrailProps data={data} density={q.props} />
      <Animals data={data} density={q.decimate === 1 ? 1 : 0.6} />
      <Huts buildings={data.features.buildings} viewDist={q.buildingDist} data={data} lod={q.lod} />
      <Lakes data={data} />
      <Waterfalls data={data} />
      {getRegion().korea && <KoreaScene data={data} q={q} />}
      {data.sea && <Sea data={data} />}
      <RouteMarkers data={data} stride={q.corridorStride} />
      <Labels data={data} />
      <CameraRig data={data} />
      <LevelUpFx />
      <Walker data={data} />
      <Peers />
      <Caves data={data} />
      <PhotoMarkers data={data} />
      <PhotoCamera data={data} />
      {style === "real" ? (
        // 앰비언트 오클루전은 장면을 한 번 더 그리므로(그리기 호출 약 2배) 최상급에서만
        q.postFx && <RealEffects ao={q.dprMin > 1} />
      ) : (
        (q.postFx || styled) && <Effects outline={outline} style={style} light={!q.postFx} />
      )}
    </>
  );
}
