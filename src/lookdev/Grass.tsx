"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { glslColor, makeFlatMaterial } from "./materials";
import { getRegion } from "./region";
import { BED_HALF, getGround } from "./ground";
import { vegRect, type TerrainData } from "./terrainData";

// 코스 둘레(±6.5 m)는 노면을 평평하게 다듬어 원래 지형과 높이가 달라서, 카메라 둘레 지표면 높이를 따로 구워 GPU 에 줌
const LOC_N = 128;
const LOC_RES = 1.125; // m → ±72 m
const LOC_SNAP = 16;

/**
 * 바람에 흔들리는 풀 리본 (Sable 풍, 상급·최상급). 카메라 둘레 반경 안에 GPU 가 직접 심는다 (CPU 비용 없음, 그리기 1번).
 * - 위치: 월드 격자에 고정 + 해시로 흩뿌림 → 카메라가 움직여도 풀이 미끄러지지 않음
 * - Sentinel-2 식생 지수(NDVI, veg.png B: 사진이 아니라 '풀이 있는 곳' 데이터)가 높은 초지에만,
 *   등산로·코스 노면·급경사·높은 곳은 제외, 숲 속은 성기게
 * - 색은 지역 팔레트의 초지 두 톤(넓은 띠로 나뉨) + 잎 끝 한 톤 밝게, 바람은 정점 셰이더(돌풍 + 잔떨림)
 */
const SPACING = 0.42;

function bladeClump() {
  // 잎 5장 (각 3마디 = 5삼각형), 높이 1 기준
  const pos: number[] = [];
  const t: number[] = []; // 잎 끝 쪽일수록 1 (바람·색)
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + 0.3 + (b % 2) * 0.4;
    const ox = Math.cos(a) * 0.07 * (0.5 + (b % 3) * 0.4);
    const oz = Math.sin(a) * 0.07 * (0.5 + (b % 3) * 0.4);
    const lean = 0.15 + (b % 3) * 0.09;
    const w = 0.075; // 넓적한 리본 잎
    const cs = Math.cos(a + 1.57);
    const sn = Math.sin(a + 1.57);
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 3; i++) {
      const h = i / 3;
      const ww = w * (1 - h * 0.85);
      const cx = ox + Math.cos(a) * lean * h * h;
      const cz = oz + Math.sin(a) * lean * h * h;
      pts.push([cx - cs * ww, h, cz - sn * ww], [cx + cs * ww, h, cz + sn * ww]);
    }
    for (let i = 0; i < 3; i++) {
      const [a0, a1, b0, b1] = [pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3]];
      const tri = (p: [number, number, number][]) => p.forEach((v) => (pos.push(...v), t.push(v[1])));
      tri([a0, a1, b1]);
      if (i < 2) tri([a0, b1, b0]);
      else tri([a0, b1, b0]);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("tip", new THREE.Float32BufferAttribute(t, 1));
  g.computeVertexNormals();
  return g;
}

export default function Grass({ data, radius }: { data: TerrainData; radius: number }) {
  const [geo, mat, uni] = useMemo(() => {
    const g = bladeClump();
    const n = Math.ceil((radius * 2) / SPACING);
    const offs: number[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i - n / 2) * SPACING;
        const z = (j - n / 2) * SPACING;
        if (x * x + z * z < radius * radius) offs.push(x, z);
      }
    g.setAttribute("offset", new THREE.InstancedBufferAttribute(new Float32Array(offs), 2));
    g.instanceCount = offs.length / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);

    // 지형 높이 (GPU 에서 직접 읽음)
    const G = data.near.grid;
    const ht = new THREE.DataTexture(data.near.h, G.width, G.height, THREE.RedFormat, THREE.FloatType);
    ht.needsUpdate = true;
    const tr = data.features.trailsRaster;
    const vegG = data.veg;
    const uni = {
      uCenter: { value: new THREE.Vector3() },
      uHeight: { value: ht },
      uGrid: { value: new THREE.Vector4(G.x0, G.z0, G.cell, 0) },
      uTrailV: { value: data.trails },
      uTrailRectV: { value: new THREE.Vector4(tr.x0, tr.z0, (tr.width - 1) * tr.res, (tr.height - 1) * tr.res) },
      uVegV: { value: vegG?.tex ?? null },
      uVegRectV: { value: vegRect(data) },
      uRadius: { value: radius },
      uLocal: { value: null as THREE.DataTexture | null },
      uLocalO: { value: new THREE.Vector2(1e9, 1e9) }, // 지역 높이 텍스처 원점(m)
    };
    const m = makeFlatMaterial(0.4, 0.5, 0.2, "grass", false, { albedo: "vGrassCol" });
    m.side = THREE.DoubleSide;
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r);
      Object.assign(s.uniforms, uni);
      s.vertexShader =
        `attribute vec2 offset; attribute float tip;
        uniform vec3 uCenter; uniform highp sampler2D uHeight; uniform vec4 uGrid;
        uniform sampler2D uTrailV; uniform vec4 uTrailRectV; uniform sampler2D uVegV; uniform vec4 uVegRectV;
        uniform float uTime; uniform float uRadius;
        varying vec3 vGrassCol;
        float gh(vec2 xz){
          vec2 f = (xz - uGrid.xy) / uGrid.z;
          ivec2 sz = textureSize(uHeight, 0);
          ivec2 i = ivec2(floor(f));
          vec2 t = fract(f);
          i = clamp(i, ivec2(0), sz - 2);
          float a = texelFetch(uHeight, i, 0).r, b = texelFetch(uHeight, i + ivec2(1, 0), 0).r;
          float c = texelFetch(uHeight, i + ivec2(0, 1), 0).r, d = texelFetch(uHeight, i + ivec2(1, 1), 0).r;
          return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
        }
        uniform highp sampler2D uLocal; uniform vec2 uLocalO;
        float onBed = 0.0;
        float surfH(vec2 xz){
          vec2 f = (xz - uLocalO) / ${LOC_RES.toFixed(3)};
          if (f.x < 1.0 || f.y < 1.0 || f.x > ${(LOC_N - 2).toFixed(1)} || f.y > ${(LOC_N - 2).toFixed(1)}) return gh(xz);
          ivec2 i = ivec2(floor(f));
          vec2 t = fract(f);
          vec2 a = texelFetch(uLocal, i, 0).rg, b = texelFetch(uLocal, i + ivec2(1, 0), 0).rg;
          vec2 c = texelFetch(uLocal, i + ivec2(0, 1), 0).rg, d = texelFetch(uLocal, i + ivec2(1, 1), 0).rg;
          vec2 v = mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
          onBed = v.y;
          return v.x;
        }
        float hsh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        ` + s.vertexShader;
      s.vertexShader = s.vertexShader.replace(
        "#include <begin_vertex>",
        `vec2 cell = floor(uCenter.xz / ${SPACING.toFixed(2)}) * ${SPACING.toFixed(2)} + offset;
        float r1 = hsh(cell), r2 = hsh(cell + 17.3), r3 = hsh(cell + 41.7);
        vec2 wxz = cell + (vec2(r1, r2) - 0.5) * ${SPACING.toFixed(2)};
        float dist = length(wxz - cameraPosition.xz);
        float y0 = surfH(wxz);
        float sl = length(vec2(gh(wxz + vec2(1.5, 0.0)) - gh(wxz - vec2(1.5, 0.0)), gh(wxz + vec2(0.0, 1.5)) - gh(wxz - vec2(0.0, 1.5)))) / 3.0;
        float green = 1.0; // 식생 지수(NDVI, veg.b)로 판단
        vec4 trs = texture2D(uTrailV, (wxz - uTrailRectV.xy) / uTrailRectV.zw);
        vec4 veg = texture2D(uVegV, ((wxz - uVegRectV.xy) / 10.0 + 0.5) / uVegRectV.zw);
        green = smoothstep(0.32, 0.5, veg.b);
        float keep = green * (1.0 - smoothstep(0.32, 0.5, trs.r)) * (1.0 - step(0.5, onBed))
          * (1.0 - smoothstep(0.55, 0.8, sl)) * (1.0 - smoothstep(${(getRegion().shader.treeLine + 300).toFixed(1)}, ${(getRegion().shader.treeLine + 500).toFixed(1)}, y0)) * mix(1.0, 0.35, veg.r);
        float fadeD = 1.0 - smoothstep(uRadius * 0.55, uRadius, dist);
        // 풀밭이 확실하면 빽빽하게, 경계는 성기게
        float hgt = (0.16 + r3 * 0.2) * step(r1, keep * 1.3) * fadeD * (1.0 - step(0.98, veg.g));
        float ang = r2 * 6.2832;
        // 야생화 (v2.47, region.flowers): 풀포기 약 40 % 는 잎 끝을 넓혀 꽃송이로
        float flw = ${getRegion().flowers ? "step(hsh(cell + 71.3), 0.42)" : "0.0"};
        vec3 pp = position;
        // 맨 윗마디(높이 2/3 위)를 납작하게 펴서 꽃머리로: 옆으로 넓히고 위아래로 눌러 접시꽃처럼
        float petal = flw * smoothstep(0.6, 0.7, tip);
        pp.xz *= 1.0 + petal * 1.6;
        pp.y = mix(pp.y, 0.66 + (pp.y - 0.66) * 0.2, petal);
        vec3 transformed = vec3(pp.x * cos(ang) - pp.z * sin(ang), pp.y, pp.x * sin(ang) + pp.z * cos(ang));
        transformed *= vec3(hgt * 1.4, hgt, hgt * 1.4);
        // 바람: 잎 끝이 흔들림 (큰 돌풍 + 잔떨림)
        float gust = sin(uTime * 1.3 + wxz.x * 0.08 + wxz.y * 0.05) * 0.5 + 0.5;
        vec2 wind = vec2(0.7, 0.3) * (gust * 0.12 + sin(uTime * 4.1 + r1 * 30.0) * 0.025) * tip * tip;
        transformed.xz += wind * hgt * 3.0;
        transformed += vec3(wxz.x, y0 - 0.06, wxz.y);
        // 지역 초지 두 톤 (지형 셰이더와 같은 띠 크기), 잎 끝은 한 톤 밝게
        float dryB = step(0.55, hsh(floor(wxz / 23.0)) * 0.6 + r3 * 0.4);
        vec3 gc = mix(${glslColor(getRegion().shader.palette.meadow)}, ${glslColor(getRegion().shader.palette.meadowDry)}, dryB);
        vGrassCol = gc * mix(0.86, 1.12, step(0.55, tip));
        // 꽃 색: 알프스 초여름 — 보라 캄파눌라 · 노랑 아르니카·미나리아재비 · 흰 데이지·에델바이스 · 분홍 알펜로제 · 파랑 용담
        {
          float pick = hsh(cell + 5.1);
          vec3 fc = pick < 0.24 ? vec3(0.58, 0.38, 0.86) : pick < 0.46 ? vec3(0.99, 0.84, 0.18) : pick < 0.66 ? vec3(0.97, 0.96, 0.92) : pick < 0.84 ? vec3(0.93, 0.36, 0.52) : vec3(0.22, 0.38, 0.92);
          vGrassCol = mix(vGrassCol, pow(fc, vec3(2.2)), petal);
        }`
      );
      // 풀잎은 위를 향한 법선으로 (지면과 같은 빛, 잎 뒷면이 검지 않게)
      s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(vec3(normal.x * 0.3, 1.0, normal.z * 0.3));");
      s.fragmentShader = "varying vec3 vGrassCol;\n" + s.fragmentShader;
      // 양면 그리기에서 뒷면 법선이 아래로 뒤집혀 검게 보이지 않도록 (풀잎은 앞뒤 모두 위쪽 법선)
      s.fragmentShader = s.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "")
      );
    };
    const k = m.customProgramCacheKey;
    m.customProgramCacheKey = () => k.call(m) + "-grass";
    return [g, m, uni] as const;
  }, [data, radius]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat]
  );
  // 지역 지표면 높이: 카메라가 16 m 이상 움직이면 뒤 버퍼에 몇 프레임에 나눠 계산한 뒤 바꿔 끼움
  const gnd = useMemo(() => getGround(data), [data]);
  const local = useMemo(() => {
    const mk = () => {
      // R = 지표면 높이, G = 코스 노면 위(풀 없음)
      const t = new THREE.DataTexture(new Float32Array(LOC_N * LOC_N * 2), LOC_N, LOC_N, THREE.RGFormat, THREE.FloatType);
      t.needsUpdate = true;
      return t;
    };
    return { tex: [mk(), mk()], front: 0, row: -1, ox: 0, oz: 0 };
  }, []);
  useEffect(() => () => local.tex.forEach((t) => t.dispose()), [local]);
  useFrame(({ camera }) => {
    uni.uCenter.value.copy(camera.position);
    const ox = Math.round(camera.position.x / LOC_SNAP) * LOC_SNAP - (LOC_N / 2) * LOC_RES;
    const oz = Math.round(camera.position.z / LOC_SNAP) * LOC_SNAP - (LOC_N / 2) * LOC_RES;
    if (local.row < 0) {
      if (ox === uni.uLocalO.value.x && oz === uni.uLocalO.value.y) return;
      local.row = 0;
      local.ox = ox;
      local.oz = oz;
    }
    const back = local.tex[1 - local.front];
    const arr = back.image.data as Float32Array;
    const rows = uni.uLocal.value ? 16 : LOC_N; // 처음엔 한 번에
    for (let k = 0; k < rows && local.row < LOC_N; k++, local.row++) {
      const z = local.oz + local.row * LOC_RES;
      for (let c = 0; c < LOC_N; c++) {
        const x = local.ox + c * LOC_RES;
        const i = (local.row * LOC_N + c) * 2;
        arr[i] = gnd.surface(x, z);
        const n = gnd.nearest(x, z);
        arr[i + 1] = n && Math.abs(n.lateral) < BED_HALF + 0.5 ? 1 : 0;
      }
    }
    if (local.row >= LOC_N) {
      back.needsUpdate = true;
      local.front = 1 - local.front;
      uni.uLocal.value = back;
      uni.uLocalO.value.set(local.ox, local.oz);
      local.row = -1;
    }
  });
  return <mesh geometry={geo} material={mat} frustumCulled={false} receiveShadow />;
}
