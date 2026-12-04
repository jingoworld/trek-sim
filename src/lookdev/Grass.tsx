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


/** 셰이더 공통 머리말: 지형 높이·지역 지표면(코스 노면 포함)·해시·값 노이즈 */
function vegPrelude() {
  return `attribute vec2 offset; attribute float tip;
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
        float vnz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y); }
        `;
}

/** 공통 배치: 카메라 둘레 월드 격자 칸 → 흩뿌린 위치 wxz, 지표면 y0, 풀이 자랄 곳 keep(식생 지수·길·급경사·고도), 거리 감쇠 fadeD */
function vegPlace(sp: number) {
  const S = sp.toFixed(2);
  return `vec2 cell = floor(uCenter.xz / ${S}) * ${S} + offset;
        float r1 = hsh(cell), r2 = hsh(cell + 17.3), r3 = hsh(cell + 41.7);
        vec2 wxz = cell + (vec2(r1, r2) - 0.5) * ${S};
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
        `;
}

/** 풀·꽃 공통 재질 (머리말 + 배치 + 종류별 몸통) */
function vegMaterial(uni: Record<string, THREE.IUniform>, sp: number, body: () => string, key: string) {
  const m = makeFlatMaterial(0.4, 0.5, 0.2, key, false, { albedo: "vGrassCol" });
  m.side = THREE.DoubleSide;
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    Object.assign(s.uniforms, uni);
    s.vertexShader = vegPrelude() + (key === "flower" ? "attribute vec3 pet; attribute float part;\n" : "") + s.vertexShader;
    s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", vegPlace(sp) + body());
    // 풀잎·꽃잎은 위를 향한 법선으로 (지면과 같은 빛, 잎 뒷면이 검지 않게)
    s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(vec3(normal.x * 0.3, 1.0, normal.z * 0.3));");
    s.fragmentShader = "varying vec3 vGrassCol;\n" + s.fragmentShader;
    // 양면 그리기에서 뒷면 법선이 아래로 뒤집혀 검게 보이지 않도록 (앞뒤 모두 위쪽 법선)
    s.fragmentShader = s.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "")
    );
  };
  const k = m.customProgramCacheKey;
  m.customProgramCacheKey = () => k.call(m) + "-" + key;
  return m;
}

const GRASS_BODY = () => `        float ang = r2 * 6.2832;
        vec3 pp = position;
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
        vGrassCol = gc * mix(0.86, 1.12, step(0.55, tip));`;

/**
 * 야생화 (v2.48, region.flowers — 돌로미티 초여름 성수기 6월 말~7월): 풀잎 끝에 색을 칠하던 v2.47 방식을 버리고
 * 꽃대 + 꽃잎 5장 + 꽃술(가운데)로 된 진짜 꽃송이. 한 포기에 꽃 2송이(높이 다름).
 * - 같은 꽃이 무리 지어 핌: 약 9 m 크기 '무리'마다 한 종(가끔 다른 종이 섞임), 무리 안에서도 값 노이즈로 빽빽한 곳·성긴 곳
 * - 종마다 모양이 다름: 데이지(흰 꽃잎·노란 꽃술, 납작) · 아르니카(노랑, 살짝 오목) · 캄파눌라(보라 종 모양, 아래로 처짐)
 *   · 용담(짙은 파랑 나팔, 위로 오므림, 키 작음) · 알펜로제(분홍 작은 꽃 무더기)
 * - 카메라 둘레 18 m 안에만, 그리기 1번. 풀 리본처럼 과장된 크기(꽃송이 2.2배)로 그려야 3인칭 카메라에서 꽃으로 읽힘
 */
const FLOWER_R = 18;
const FLOWER_SPACING = 0.5;

function flowerClump() {
  const pos: number[] = [];
  const tip: number[] = [];
  const pet: number[] = [];
  const part: number[] = [];
  const idx: number[] = [];
  const v = (x: number, y: number, z: number, t: number, px: number, pz: number, pr: number, pt: number) => {
    pos.push(x, y, z);
    tip.push(t);
    pet.push(px, pz, pr);
    part.push(pt);
    return pos.length / 3 - 1;
  };
  // 꽃 두 송이: 포기 안 위치(m), 꽃대 높이(종의 키 대비), 꽃대 휨
  const fls = [
    { ox: 0.03, oz: -0.02, h: 1.0, lean: 0.035, la: 0.6 },
    { ox: -0.06, oz: 0.05, h: 0.74, lean: 0.05, la: 2.9 },
  ];
  for (const f of fls) {
    const hx = f.ox + Math.cos(f.la) * f.lean;
    const hz = f.oz + Math.sin(f.la) * f.lean;
    // 꽃대: 가는 띠 (아래 폭 7 mm), y 는 키 비율
    const w = 0.0035;
    const s0 = v(f.ox - w, 0, f.oz, 0, 0, 0, 0, 0);
    const s1 = v(f.ox + w, 0, f.oz, 0, 0, 0, 0, 0);
    const s2 = v(hx - w * 0.6, f.h, hz, 1, 0, 0, 0, 0);
    const s3 = v(hx + w * 0.6, f.h, hz, 1, 0, 0, 0, 0);
    idx.push(s0, s1, s3, s0, s3, s2);
    // 밑동 잎 하나 (꽃대 아래 1/4, 비스듬히)
    const l0 = v(f.ox, 0.02, f.oz, 0.05, 0, 0, 0, 0);
    const l1 = v(f.ox + Math.cos(f.la + 2) * 0.05, 0.22 * f.h, f.oz + Math.sin(f.la + 2) * 0.05, 0.3, 0, 0, 0, 0);
    const l2 = v(f.ox + Math.cos(f.la + 2.4) * 0.03, 0.1 * f.h, f.oz + Math.sin(f.la + 2.4) * 0.03, 0.15, 0, 0, 0, 0);
    idx.push(l0, l1, l2);
    // 꽃술 (가운데 원반, part 2)
    const c0 = v(hx, f.h, hz, 1, 0, 0, 0, 2);
    const rim: number[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      rim.push(v(hx, f.h, hz, 1, Math.cos(a), Math.sin(a), 1, 2));
    }
    for (let i = 0; i < 5; i++) idx.push(c0, rim[(i + 1) % 5], rim[i]);
    // 꽃잎 5장 (part 1): 가운데 → 양옆(반지름 0.55, ±0.32 rad) → 끝(반지름 1)
    const pc = v(hx, f.h, hz, 1, 0, 0, 0, 1);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.31;
      const L = v(hx, f.h, hz, 1, Math.cos(a - 0.34), Math.sin(a - 0.34), 0.55, 1);
      const T = v(hx, f.h, hz, 1, Math.cos(a), Math.sin(a), 1, 1);
      const R = v(hx, f.h, hz, 1, Math.cos(a + 0.34), Math.sin(a + 0.34), 0.55, 1);
      idx.push(pc, T, L, pc, R, T);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("tip", new THREE.Float32BufferAttribute(tip, 1));
  g.setAttribute("pet", new THREE.Float32BufferAttribute(pet, 3));
  g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

/** 꽃 몸통 셰이더: 종 고르기(무리) · 밀도 · 모양(꽃잎 반지름·오목함·키) · 바람 · 색 */
const FLOWER_BODY = () => `
        // 무리: 9 m 칸마다 한 종, 18 % 는 이웃 무리의 종이 섞임
        vec2 dcell = floor((wxz + vec2(hsh(floor(wxz / 9.0)) * 4.0)) / 9.0);
        float sp = floor((hsh(cell + 5.1) < 0.18 ? hsh(cell + 9.3) : hsh(dcell + 3.7)) * 5.0);
        // 무리 안 밀도: 6 m 값 노이즈 (꽃밭이 군데군데 짙게)
        float dens = smoothstep(0.3, 0.72, vnz(wxz / 6.0 + 11.0)) * 0.95 + 0.12;
        float on = step(hsh(cell + 61.0), keep * 1.6 * dens) * fadeD * (1.0 - step(0.98, veg.g));
        // 종별: 꽃잎 반지름 R(m) · 오목함 cup(+ 위로 오므림, - 아래로 처진 종 모양) · 키 H(m) · 꽃잎/꽃술 색 (sRGB)
        float R = 0.045, cup = 0.15, H = 0.3;
        vec3 pc = vec3(0.97, 0.96, 0.92), cc = vec3(0.98, 0.76, 0.12);
        if (sp > 0.5 && sp < 1.5) { R = 0.04; cup = 0.35; H = 0.3; pc = vec3(1.0, 0.87, 0.16); cc = vec3(0.92, 0.55, 0.06); }
        else if (sp > 1.5 && sp < 2.5) { R = 0.03; cup = -1.4; H = 0.3; pc = vec3(0.55, 0.4, 0.88); cc = vec3(0.4, 0.28, 0.7); }
        else if (sp > 2.5 && sp < 3.5) { R = 0.03; cup = 1.7; H = 0.15; pc = vec3(0.1, 0.24, 0.86); cc = vec3(0.2, 0.42, 0.55); }
        else if (sp > 3.5) { R = 0.024; cup = 0.7; H = 0.36; pc = vec3(0.93, 0.32, 0.52); cc = vec3(0.75, 0.2, 0.38); }
        // 풀 리본이 화면에서 읽히도록 실제(지름 4~9 cm, 키 10~35 cm)보다 꽃송이 2.2배·키 1.4배 — 풀보다 위로 고개를 내밈
        R *= 2.2;
        float sh = H * 1.4 * (0.75 + 0.5 * r3) * on;
        float ang = r2 * 6.2832;
        vec3 lp;
        if (part < 0.5) {
          lp = vec3(position.x * on, position.y * sh, position.z * on);
        } else {
          float rr = pet.z * R * on * (part > 1.5 ? 0.36 : 1.0);
          float squeeze = 1.0 / (1.0 + 0.45 * abs(cup));
          lp = vec3(position.x * on + pet.x * rr * squeeze, position.y * sh + cup * R * on * pet.z * pet.z * 0.8 + (part > 1.5 ? 0.003 : 0.0), position.z * on + pet.y * rr * squeeze);
        }
        vec3 transformed = vec3(lp.x * cos(ang) - lp.z * sin(ang), lp.y, lp.x * sin(ang) + lp.z * cos(ang));
        float gust = sin(uTime * 1.3 + wxz.x * 0.08 + wxz.y * 0.05) * 0.5 + 0.5;
        vec2 wind = vec2(0.7, 0.3) * (gust * 0.05 + sin(uTime * 3.3 + r1 * 30.0) * 0.012) * tip * tip;
        transformed.xz += wind * sh * 2.0;
        transformed += vec3(wxz.x, y0 - 0.03, wxz.y);
        vec3 stem = ${glslColor(getRegion().shader.palette.meadow)} * 0.72;
        vec3 fcol = part > 1.5 ? pow(cc, vec3(2.2)) : pow(pc, vec3(2.2)) * mix(0.82, 1.06, pet.z);
        vGrassCol = part < 0.5 ? stem : fcol;`;

export default function Grass({ data, radius }: { data: TerrainData; radius: number }) {
  const [geo, mat, uni, fgeo, fmat] = useMemo(() => {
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
    const m = vegMaterial(uni, SPACING, GRASS_BODY, "grass");
    const fl = getRegion().flowers ? flowerClump() : null;
    let fm: THREE.Material | null = null;
    if (fl) {
      const nf = Math.ceil((FLOWER_R * 2) / FLOWER_SPACING);
      const fo: number[] = [];
      for (let j = 0; j < nf; j++)
        for (let i = 0; i < nf; i++) {
          const x = (i - nf / 2) * FLOWER_SPACING;
          const z = (j - nf / 2) * FLOWER_SPACING;
          if (x * x + z * z < FLOWER_R * FLOWER_R) fo.push(x, z);
        }
      fl.setAttribute("offset", new THREE.InstancedBufferAttribute(new Float32Array(fo), 2));
      fl.instanceCount = fo.length / 2;
      fl.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
      fm = vegMaterial(uni, FLOWER_SPACING, FLOWER_BODY, "flower");
    }
    return [g, m, uni, fl, fm] as const;
  }, [data, radius]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
      fgeo?.dispose();
      fmat?.dispose();
    },
    [geo, mat, fgeo, fmat]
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
  return (
    <>
      <mesh geometry={geo} material={mat} frustumCulled={false} receiveShadow />
      {fgeo && fmat && <mesh geometry={fgeo} material={fmat} frustumCulled={false} receiveShadow />}
    </>
  );
}
