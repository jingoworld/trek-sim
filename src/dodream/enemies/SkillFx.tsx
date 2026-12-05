"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { TerrainData } from "../../lookdev/terrainData";
import type { SummonLook } from "../skills";
import { game, heightFn } from "../game";
import SkillFxPlus from "../fx/SkillFxPlus";

/**
 * 스킬 연출 — 전투 계산(world)의 투사체·장판·동료와 게임 루프가 넣은 효과(game.fx)를 그림.
 * 그리기 호출을 아끼려고 투사체·파편·동료는 InstancedMesh (모양마다 1번), 고리·베기·빛기둥·번개는 작은 풀.
 * 강화 단계: 2단계 = 빛 고리가 한 겹 더 (조금 늦게 더 크게), 3단계 = 파편이 터져 흩어짐.
 * 효과 종류별 덧붙임(파티클·투사체 꼬리·두꺼운 번개·예고 원·잔상·상태 이상·피해 숫자)은 fx/SkillFxPlus.tsx.
 */
const MAXP = 64;
const MAXA = 16;
const MAXS = 160;
const RING_POOL = 20;
const SLASH_POOL = 6;
const PILLAR_POOL = 6;
const ZONE_POOL = 8;
const CHAIN_POOL = 4;

const LOOK: Record<SummonLook, { c: string; head: string; s: number; w: number }> = {
  coworker: { c: "#f4f2ec", head: "#e8bf9c", s: 1, w: 1 },
  assistant: { c: "#5f9fe8", head: "#f4d8c2", s: 0.95, w: 0.9 },
  intern: { c: "#f2f0ea", head: "#e8bf9c", s: 0.95, w: 0.95 },
  friend: { c: "#24345a", head: "#e8bf9c", s: 0.92, w: 0.95 },
  crew: { c: "#1e2a48", head: "#f4d8c2", s: 0.95, w: 0.9 },
  trekker: { c: "#d0683a", head: "#c99573", s: 1, w: 1 },
  squirrel: { c: "#9a6a3a", head: "#9a6a3a", s: 0.42, w: 1.1 },
  cairn: { c: "#9a958c", head: "#b5b0a6", s: 0.8, w: 1.6 },
  squad: { c: "#5a6448", head: "#4f5a3c", s: 1, w: 1 },
};

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const col = new THREE.Color();

const additive = (c = "#ffffff") =>
  new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });

/** 작은 결정적 난수 (파편 방향) */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export default function SkillFx({ data }: { data: TerrainData }) {
  const height = useMemo(() => heightFn(data), [data]);
  const res = useMemo(() => {
    const ring = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
    const disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    const pillar = new THREE.CylinderGeometry(0.6, 0.9, 3.4, 18, 1, true).translate(0, 1.7, 0);
    const shapes = {
      ball: new THREE.IcosahedronGeometry(0.28, 1),
      card: new THREE.BoxGeometry(0.42, 0.03, 0.3),
      box: new THREE.BoxGeometry(0.16, 0.16, 0.4),
      disc: new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16),
    };
    const spark = new THREE.TetrahedronGeometry(0.12);
    const body = new THREE.CapsuleGeometry(0.22, 0.75, 3, 8).translate(0, 0.62, 0);
    const head = new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.28, 0);
    const solid = () => new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    const mats = (n: number) => Array.from({ length: n }, () => additive());
    const lines = Array.from({ length: CHAIN_POOL }, () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#bfe9ff", transparent: true, toneMapped: false }));
      l.visible = false;
      l.frustumCulled = false;
      l.renderOrder = 3;
      return l;
    });
    return {
      ring,
      disc,
      pillar,
      shapes,
      spark,
      body,
      head,
      projMat: { ball: solid(), card: solid(), box: solid(), disc: solid() },
      sparkMat: solid(),
      bodyMat: new THREE.MeshToonMaterial({ color: "#ffffff" }),
      headMat: new THREE.MeshToonMaterial({ color: "#ffffff" }),
      ringMats: mats(RING_POOL),
      slashMats: mats(SLASH_POOL),
      pillarMats: mats(PILLAR_POOL),
      zoneRingMats: mats(ZONE_POOL),
      zoneDiscMats: mats(ZONE_POOL),
      auraMat: additive(),
      lines,
    };
  }, []);

  const proj = useRef<Record<string, THREE.InstancedMesh | null>>({});
  const sparks = useRef<THREE.InstancedMesh>(null);
  const allyBody = useRef<THREE.InstancedMesh>(null);
  const allyHead = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.Mesh[]>([]);
  const slashes = useRef<THREE.Mesh[]>([]);
  const pillars = useRef<THREE.Mesh[]>([]);
  const zoneRings = useRef<THREE.Mesh[]>([]);
  const zoneDiscs = useRef<THREE.Mesh[]>([]);
  const chains = useRef<THREE.Line[]>(res.lines);
  const aura = useRef<THREE.Mesh>(null);
  const slashGeo = useMemo(() => new Map<number, THREE.BufferGeometry>(), []);

  /** 부채꼴 베기 모양 (폭별로 한 번만 만듦) */
  const slashOf = (arc: number) => {
    const k = Math.round(arc / 5) * 5;
    let g = slashGeo.get(k);
    if (!g) {
      const a = (Math.min(170, k) * Math.PI) / 180;
      g = new THREE.RingGeometry(0.55, 1, 28, 1, Math.PI / 2 - a, a * 2).rotateX(-Math.PI / 2);
      // RingGeometry 각도 0 = +x → 앞(+z)을 가운데로
      g.rotateY(-Math.PI / 2);
      slashGeo.set(k, g);
    }
    return g;
  };

  useFrame(({ clock }) => {
    const w = game.world;
    if (!w) return;
    const now = w.time;
    const t = clock.elapsedTime;

    // ---- 투사체 (모양별 InstancedMesh)
    const count: Record<string, number> = { ball: 0, card: 0, box: 0, disc: 0 };
    for (const p of w.projectiles) {
      const im = proj.current[p.shape];
      if (!im || count[p.shape] >= MAXP) continue;
      const y = height(p.x, p.z) + 1.1;
      e3.set(p.shape === "card" ? 0 : t * 6, Math.atan2(p.dx, p.dz) + (p.shape === "card" || p.shape === "disc" ? t * 14 : 0), 0, "YXZ");
      q.setFromEuler(e3);
      const big = 1 + (p.rank - 1) * 0.25;
      m4.compose(p3.set(p.x, y, p.z), q, s3.setScalar(big));
      im.setMatrixAt(count[p.shape], m4);
      im.setColorAt(count[p.shape], col.set(p.color));
      count[p.shape]++;
    }
    for (const k of Object.keys(count)) {
      const im = proj.current[k];
      if (!im) continue;
      im.count = count[k];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }

    // ---- 장판
    w.zones.slice(0, ZONE_POOL).forEach((z, i) => {
      const r = zoneRings.current[i];
      const d = zoneDiscs.current[i];
      if (!r || !d) return;
      const y = height(z.x, z.z) + 0.08;
      const fade = Math.min(1, z.t * 4) * Math.min(1, (z.dur - z.t) * 2);
      r.visible = d.visible = true;
      r.position.set(z.x, y, z.z);
      d.position.set(z.x, y - 0.02, z.z);
      r.scale.setScalar(z.radius * (1 + Math.sin(t * 5 + i) * 0.03));
      d.scale.setScalar(z.radius);
      r.rotation.y = t * 0.6;
      (r.material as THREE.MeshBasicMaterial).color.set(z.color);
      (r.material as THREE.MeshBasicMaterial).opacity = 0.8 * fade;
      (d.material as THREE.MeshBasicMaterial).color.set(z.color);
      (d.material as THREE.MeshBasicMaterial).opacity = (0.16 + (z.rank - 1) * 0.06) * fade;
    });
    for (let i = Math.min(w.zones.length, ZONE_POOL); i < ZONE_POOL; i++) {
      if (zoneRings.current[i]) zoneRings.current[i].visible = false;
      if (zoneDiscs.current[i]) zoneDiscs.current[i].visible = false;
    }

    // ---- 효과 (고리·베기·빛기둥·번개·파편)
    let ri = 0;
    let si = 0;
    let pi = 0;
    let ci = 0;
    let sp = 0;
    const ring = (x: number, z: number, y: number, scale: number, c: string, op: number) => {
      const r = rings.current[ri++];
      if (!r) return;
      r.visible = true;
      r.position.set(x, y, z);
      r.scale.setScalar(scale);
      (r.material as THREE.MeshBasicMaterial).color.set(c);
      (r.material as THREE.MeshBasicMaterial).opacity = op;
    };
    const burst = (x: number, z: number, y: number, age: number, n: number, c: string, seed: number, power: number) => {
      const S = sparks.current;
      if (!S) return;
      for (let k = 0; k < n && sp < MAXS; k++) {
        const a = hash(seed + k) * Math.PI * 2;
        const v = (3 + hash(seed + k * 7) * 4) * power;
        const up = 3 + hash(seed + k * 13) * 4;
        const life = 0.7;
        if (age > life) return;
        const px = x + Math.sin(a) * v * age;
        const pz = z + Math.cos(a) * v * age;
        const py = y + 0.4 + up * age - 6 * age * age;
        e3.set(age * 9 + k, a, 0);
        q.setFromEuler(e3);
        m4.compose(p3.set(px, py, pz), q, s3.setScalar(1 - age / life));
        S.setMatrixAt(sp, m4);
        S.setColorAt(sp, col.set(c));
        sp++;
      }
    };
    for (const f of game.fx) {
      const age = now - f.at;
      if (f.type === "impact") {
        const y = height(f.x, f.z) + 0.08;
        const R = f.radius ?? 2;
        const rank = f.rank ?? 1;
        const c = f.color ?? "#ffffff";
        const seed = Math.round(f.at * 1000);
        if (f.style === "slash" && age < 0.3) {
          const m = slashes.current[si++];
          if (m) {
            const u = age / 0.3;
            m.visible = true;
            m.geometry = slashOf(f.arc ?? 60);
            m.position.set(f.x, y + 0.9, f.z);
            m.rotation.set(0, f.heading ?? 0, 0);
            m.scale.setScalar(R * (0.75 + u * 0.3));
            (m.material as THREE.MeshBasicMaterial).color.set(c);
            (m.material as THREE.MeshBasicMaterial).opacity = (1 - u) * (0.7 + rank * 0.1);
          }
          if (rank >= 3 && age < 0.7) burst(f.x + Math.sin(f.heading ?? 0) * R * 0.7, f.z + Math.cos(f.heading ?? 0) * R * 0.7, y, age, 6, c, seed, 0.6);
        } else if ((f.style === "ring" || f.style === "burst") && age < 0.9) {
          const u = Math.min(1, age / 0.5);
          if (age < 0.5) ring(f.x, f.z, y, 0.3 + u * R, c, (1 - u) * 0.95);
          if (rank >= 2 && age > 0.12 && age < 0.62) {
            const u2 = (age - 0.12) / 0.5;
            ring(f.x, f.z, y + 0.03, 0.3 + u2 * R * 1.3, "#ffffff", (1 - u2) * 0.7);
          }
          if (rank >= 3 || f.style === "burst") burst(f.x, f.z, y, age, rank >= 3 ? 14 : 8, c, seed, R / 3);
        } else if (f.style === "spark" && age < 0.35) {
          const u = age / 0.35;
          ring(f.x, f.z, y + 0.6, (0.3 + u * 0.6) * Math.max(1, R), c, (1 - u) * 0.9);
          if (R > 1.2) {
            // 떨어지기 전 예고: 바닥에 표시
            ring(f.x, f.z, y, R, c, 0.35 * (1 - u));
          }
        } else if (f.style === "pillar" && age < 0.9) {
          const m = pillars.current[pi++];
          if (m) {
            const u = age / 0.9;
            m.visible = true;
            m.position.set(f.x, y, f.z);
            m.scale.set(1 - u * 0.4, 0.5 + u * 1.1, 1 - u * 0.4);
            (m.material as THREE.MeshBasicMaterial).color.set(c);
            (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(Math.min(1, u * 1.3) * Math.PI) * 0.6;
          }
          if (rank >= 2 && age < 0.5) ring(f.x, f.z, y, 0.5 + (age / 0.5) * 3, c, (1 - age / 0.5) * 0.8);
          if (rank >= 3) burst(f.x, f.z, y, age, 10, c, seed, 0.5);
        }
      } else if (f.type === "chain" && age < 0.35 && f.pts) {
        const L = chains.current[ci++];
        if (L) {
          const pos = L.geometry.getAttribute("position") as THREE.BufferAttribute;
          const n = Math.min(f.pts.length, pos.count);
          for (let k = 0; k < pos.count; k++) {
            const p = f.pts[Math.min(k, n - 1)];
            // 번개처럼 꺾이게 살짝 흔듦
            const j = k > 0 && k < n - 1 ? (hash(k + Math.floor(t * 30)) - 0.5) * 0.5 : 0;
            pos.setXYZ(k, p.x + j, height(p.x, p.z) + 1.0 + j, p.z - j);
          }
          pos.needsUpdate = true;
          L.geometry.setDrawRange(0, n);
          L.visible = true;
          (L.material as THREE.LineBasicMaterial).color.set(f.color ?? "#bfe9ff");
          (L.material as THREE.LineBasicMaterial).opacity = 1 - age / 0.35;
          if ((f.rank ?? 1) >= 2) for (const p of f.pts.slice(1)) if (age < 0.25) ring(p.x, p.z, height(p.x, p.z) + 0.5, 0.6 + age * 3, f.color ?? "#bfe9ff", 0.8 - age * 3);
        }
      } else if (f.type === "cast" && age < 0.4 && (f.rank ?? 1) >= 2) {
        // 강화된 스킬: 쓸 때 발밑에 빛 고리
        const u = age / 0.4;
        const y = height(w.hero.x, w.hero.z) + 0.1;
        ring(w.hero.x, w.hero.z, y, 0.6 + u * 1.4, f.color ?? "#ffffff", (1 - u) * 0.8);
      }
    }
    for (; ri < RING_POOL; ri++) if (rings.current[ri]) rings.current[ri].visible = false;
    for (; si < SLASH_POOL; si++) if (slashes.current[si]) slashes.current[si].visible = false;
    for (; pi < PILLAR_POOL; pi++) if (pillars.current[pi]) pillars.current[pi].visible = false;
    for (; ci < CHAIN_POOL; ci++) if (chains.current[ci]) chains.current[ci].visible = false;
    if (sparks.current) {
      sparks.current.count = sp;
      sparks.current.instanceMatrix.needsUpdate = true;
      if (sparks.current.instanceColor) sparks.current.instanceColor.needsUpdate = true;
    }

    // ---- 동료
    const B = allyBody.current;
    const H = allyHead.current;
    if (B && H) {
      let n = 0;
      for (const a of w.allies) {
        if (n >= MAXA) break;
        const L = LOOK[a.look];
        const appear = Math.min(1, a.t * 3) * Math.min(1, (a.dur - a.t) * 2);
        const hop = a.speed > 0.3 ? Math.abs(Math.sin(t * 12 + a.id)) * 0.12 : 0;
        e3.set(a.swing * 0.5 + (a.speed > 0.3 ? 0.15 : 0), a.heading, 0, "YXZ");
        q.setFromEuler(e3);
        const s = L.s * appear;
        m4.compose(p3.set(a.x, height(a.x, a.z) + hop, a.z), q, s3.set(s * L.w, s, s * L.w));
        B.setMatrixAt(n, m4);
        H.setMatrixAt(n, m4);
        B.setColorAt(n, col.set(L.c));
        H.setColorAt(n, col.set(L.head));
        n++;
      }
      B.count = H.count = n;
      B.instanceMatrix.needsUpdate = H.instanceMatrix.needsUpdate = true;
      if (B.instanceColor) B.instanceColor.needsUpdate = true;
      if (H.instanceColor) H.instanceColor.needsUpdate = true;
    }

    // ---- 강화(버프) 발밑 오라
    const A = aura.current;
    if (A) {
      const b = w.hero.buffs[w.hero.buffs.length - 1];
      A.visible = !!b && !w.hero.dead;
      if (b) {
        A.position.set(w.hero.x, height(w.hero.x, w.hero.z) + 0.06, w.hero.z);
        A.scale.setScalar(1.3 + Math.sin(t * 4) * 0.08);
        A.rotation.y = t;
        (A.material as THREE.MeshBasicMaterial).color.set(b.color);
        (A.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.min(1, b.t);
      }
    }
  });

  const instanced = (shape: keyof typeof res.shapes) => (
    <instancedMesh
      key={shape}
      ref={(m) => void (proj.current[shape] = m)}
      args={[res.shapes[shape], res.projMat[shape], MAXP]}
      frustumCulled={false}
      onUpdate={(m) => {
        m.setColorAt(0, col.set("#ffffff"));
        m.count = 0;
      }}
    />
  );

  return (
    <>
      {(["ball", "card", "box", "disc"] as const).map(instanced)}
      <instancedMesh ref={sparks} args={[res.spark, res.sparkMat, MAXS]} frustumCulled={false} onUpdate={(m) => ((m.count = 0), m.setColorAt(0, col.set("#ffffff")))} />
      <instancedMesh ref={allyBody} args={[res.body, res.bodyMat, MAXA]} frustumCulled={false} onUpdate={(m) => ((m.count = 0), m.setColorAt(0, col.set("#ffffff")))} />
      <instancedMesh ref={allyHead} args={[res.head, res.headMat, MAXA]} frustumCulled={false} onUpdate={(m) => ((m.count = 0), m.setColorAt(0, col.set("#ffffff")))} />
      {Array.from({ length: RING_POOL }, (_, i) => (
        <mesh key={`r${i}`} ref={(m) => void (m && (rings.current[i] = m))} geometry={res.ring} material={res.ringMats[i]} visible={false} renderOrder={3} frustumCulled={false} />
      ))}
      {Array.from({ length: SLASH_POOL }, (_, i) => (
        <mesh key={`s${i}`} ref={(m) => void (m && (slashes.current[i] = m))} geometry={res.ring} material={res.slashMats[i]} visible={false} renderOrder={3} frustumCulled={false} />
      ))}
      {Array.from({ length: PILLAR_POOL }, (_, i) => (
        <mesh key={`p${i}`} ref={(m) => void (m && (pillars.current[i] = m))} geometry={res.pillar} material={res.pillarMats[i]} visible={false} renderOrder={3} frustumCulled={false} />
      ))}
      {Array.from({ length: ZONE_POOL }, (_, i) => (
        <group key={`z${i}`}>
          <mesh ref={(m) => void (m && (zoneRings.current[i] = m))} geometry={res.ring} material={res.zoneRingMats[i]} visible={false} renderOrder={2} frustumCulled={false} />
          <mesh ref={(m) => void (m && (zoneDiscs.current[i] = m))} geometry={res.disc} material={res.zoneDiscMats[i]} visible={false} renderOrder={2} frustumCulled={false} />
        </group>
      ))}
      {res.lines.map((l, i) => (
        <primitive key={`c${i}`} object={l} />
      ))}
      <mesh ref={aura} geometry={res.ring} material={res.auraMat} visible={false} renderOrder={2} frustumCulled={false} />
      {/* 효과 종류별 덧붙임 연출 (파티클·꼬리·번개·예고 원·피해 숫자 …) */}
      <SkillFxPlus height={height} />
    </>
  );
}
