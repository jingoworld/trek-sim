"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { makeFlatMaterial } from "../../lookdev/materials";
import type { TerrainData } from "../../lookdev/terrainData";
import { alive, type Enemy } from "../combat/combat";
import { game, heightFn } from "../game";
import { buildSquirrel } from "./squirrelMesh";

/**
 * 변이 동물 그리기 (M0: 다람쥐). 종마다 InstancedMesh 2개 = 그리기 호출 2번 (+ 그림자 없음).
 * - 몸: 지형과 같은 2단 셀 재질. 변이 중에는 보랏빛, 정화되며 원래 털색으로
 * - 변이 부위(수정·붉은 눈): 정화되며 줄어 사라짐
 * - 크기: 변이 1.0 → 정화 후 0.3 (원래 다람쥐에 가깝게) 로 작아져 숲으로 달아남
 */
const MAX = 64;
const MUTANT_TINT = new THREE.Color(0.78, 0.62, 1.0);
const WHITE = new THREE.Color(1, 1, 1);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();
const col = new THREE.Color();

function pose(e: Enemy, t: number, y: number) {
  // 뜀: 움직이면 통통 튐, 서 있으면 숨쉬기. 공격 예고 때 웅크렸다가 덤벼듦
  const hop = e.speed > 0.2 ? Math.abs(Math.sin(t * 13 + e.id)) * 0.18 : 0;
  const breath = 1 + Math.sin(t * 3 + e.id) * 0.03;
  const crouch = e.state === "windup" ? e.pounce : 0;
  const lunge = e.state === "strike" ? Math.sin(e.pounce * Math.PI) : 0;
  const shake = e.state === "windup" ? Math.sin(t * 60) * 0.03 * crouch : 0;
  const dizzy = e.stun > 0 ? Math.sin(t * 9 + e.id) * 0.35 : 0; // 기절: 비틀비틀
  const size = 1 - 0.7 * e.purify; // 정화 후 약 0.36 m (원래 다람쥐에 가깝게)
  const flee = e.state === "purified" ? Math.max(0, 1 - Math.max(0, e.t - 1.6) / 1.0) : 1; // 달아나며 작아져 사라짐
  const s = size * flee * (1 + e.flash * 0.12);
  pos.set(e.x + Math.sin(e.heading) * (lunge * 0.55 + shake), y + hop + (e.state === "purifying" ? Math.sin(e.purify * Math.PI) * 0.5 : 0), e.z + Math.cos(e.heading) * (lunge * 0.55 + shake));
  e3.set(-hop * 0.8 + crouch * 0.25 - lunge * 0.35, e.heading + dizzy * 0.5, dizzy, "YXZ");
  q.setFromEuler(e3);
  scl.set(s * breath, s * (1 - crouch * 0.22) / breath, s * (1 + crouch * 0.1));
  m4.compose(pos, q, scl);
  return s;
}

export default function Enemies({ data }: { data: TerrainData }) {
  const height = useMemo(() => heightFn(data), [data]);
  const body = useRef<THREE.InstancedMesh>(null);
  const mutant = useRef<THREE.InstancedMesh>(null);
  const [geo, bodyMat, mutMat] = useMemo(() => {
    const g = buildSquirrel();
    // 본편 동물과 같은 재질 (2단 셀 + 대기 안개), 정점 색 × 인스턴스 색
    const bm = makeFlatMaterial(1, 1, 1, "animal", true, { albedo: "vec3(1.0)" });
    bm.vertexColors = true;
    const mm = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    return [g, bm, mm] as const;
  }, []);

  useFrame(({ clock }) => {
    const w = game.world;
    const B = body.current;
    const M = mutant.current;
    if (!w || !B || !M) return;
    const t = clock.elapsedTime;
    let n = 0;
    for (const e of w.enemies) {
      if (e.state === "gone" || n >= MAX) continue;
      const y = height(e.x, e.z);
      pose(e, t, y);
      B.setMatrixAt(n, m4);
      // 털색: 변이 보랏빛 → 원래 색, 맞으면 하얗게 번쩍
      col.copy(MUTANT_TINT).lerp(WHITE, e.purify);
      if (e.flash > 0) col.lerp(WHITE, e.flash).multiplyScalar(1 + e.flash * 0.8);
      B.setColorAt(n, col);
      // 변이 부위: 정화되며 빠르게 줄어듦
      const mk = alive(e) ? 1 : Math.max(0, 1 - e.purify * 1.6);
      if (mk > 0.001) {
        const glow = 1 + 0.25 * Math.sin(t * 6 + e.id) + (e.state === "windup" ? e.pounce * 0.8 : 0);
        m4.scale(scl.set(mk, mk, mk));
        M.setMatrixAt(n, m4);
        M.setColorAt(n, col.setScalar(glow));
      } else {
        M.setMatrixAt(n, m4.makeScale(0, 0, 0));
      }
      n++;
    }
    B.count = n;
    M.count = n;
    B.instanceMatrix.needsUpdate = true;
    M.instanceMatrix.needsUpdate = true;
    if (B.instanceColor) B.instanceColor.needsUpdate = true;
    if (M.instanceColor) M.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={body} args={[geo.body, bodyMat, MAX]} frustumCulled={false} onUpdate={(m) => m.setColorAt(0, WHITE)} />
      <instancedMesh ref={mutant} args={[geo.mutant, mutMat, MAX]} frustumCulled={false} onUpdate={(m) => m.setColorAt(0, WHITE)} />
      <EnemyFx data={data} />
      <Waypoints data={data} />
    </>
  );
}

/** 효과: 정화 빛 고리·빛기둥, 맞은 자리 반짝임, 이동 표시, 겨눈 적 발밑 붉은 고리 */
function EnemyFx({ data }: { data: TerrainData }) {
  const height = useMemo(() => heightFn(data), [data]);
  const POOL = 14;
  const rings = useRef<THREE.Mesh[]>([]);
  const pillars = useRef<THREE.Mesh[]>([]);
  const target = useRef<THREE.Mesh>(null);
  const res = useMemo(() => {
    const ring = new THREE.RingGeometry(0.78, 1, 40);
    ring.rotateX(-Math.PI / 2);
    const pillar = new THREE.CylinderGeometry(0.35, 0.6, 3.2, 16, 1, true);
    pillar.translate(0, 1.6, 0);
    const mk = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    return { ring, pillar, mk, targetMat: new THREE.MeshBasicMaterial({ color: "#ff4d4d", transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }) };
  }, []);

  useFrame(({ clock }) => {
    const w = game.world;
    if (!w) return;
    const now = w.time;
    let ri = 0;
    let pi = 0;
    for (const f of game.fx) {
      const age = now - f.at;
      const y = height(f.x, f.z) + 0.06;
      if (f.type === "purify" && age < 1.4) {
        const u = age / 1.4;
        const r = rings.current[ri++];
        if (r) {
          r.visible = true;
          r.position.set(f.x, y, f.z);
          r.scale.setScalar(0.5 + u * 3.5);
          (r.material as THREE.MeshBasicMaterial).color.set("#d9f6ff");
          (r.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.9;
        }
        const p = pillars.current[pi++];
        if (p) {
          p.visible = true;
          p.position.set(f.x, y, f.z);
          p.scale.set(1 - u * 0.5, 0.4 + u * 1.2, 1 - u * 0.5);
          (p.material as THREE.MeshBasicMaterial).opacity = Math.sin(Math.min(1, u * 1.4) * Math.PI) * 0.7;
        }
      } else if (f.type === "hit" && age < 0.25) {
        const r = rings.current[ri++];
        if (r) {
          const u = age / 0.25;
          r.visible = true;
          r.position.set(f.x, y + 0.4, f.z);
          r.scale.setScalar(0.3 + u * 0.7);
          (r.material as THREE.MeshBasicMaterial).color.set("#fff2c0");
          (r.material as THREE.MeshBasicMaterial).opacity = 1 - u;
        }
      } else if ((f.type === "leap" || f.type === "stamp" || f.type === "shout") && age < 0.55) {
        // 점프 착지(주황)·결재 도장(빨강)·회식 함성(금색, 크게) 충격파
        const u = age / 0.55;
        const r = rings.current[ri++];
        if (r) {
          const big = f.type === "shout" ? 8 : f.type === "leap" ? 3.2 : 2.4;
          r.visible = true;
          r.position.set(f.x, y + 0.05, f.z);
          r.scale.setScalar(0.4 + u * big);
          (r.material as THREE.MeshBasicMaterial).color.set(f.type === "shout" ? "#ffd36b" : f.type === "leap" ? "#ffb05c" : "#ff6a5c");
          (r.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.95;
        }
      } else if (f.type === "waypoint" && age < 2) {
        const u = age / 2;
        const p = pillars.current[pi++];
        if (p) {
          p.visible = true;
          p.position.set(f.x, y, f.z);
          p.scale.set(1.6, 1 + u * 4, 1.6);
          (p.material as THREE.MeshBasicMaterial).opacity = Math.sin(u * Math.PI) * 0.8;
        }
      } else if (f.type === "moveTo" && age < 0.6) {
        const r = rings.current[ri++];
        if (r) {
          const u = age / 0.6;
          r.visible = true;
          r.position.set(f.x, y, f.z);
          r.scale.setScalar(0.6 * (1 - u) + 0.15);
          (r.material as THREE.MeshBasicMaterial).color.set("#fff7d6");
          (r.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.8;
        }
      }
    }
    for (; ri < rings.current.length; ri++) if (rings.current[ri]) rings.current[ri].visible = false;
    for (; pi < pillars.current.length; pi++) if (pillars.current[pi]) pillars.current[pi].visible = false;

    // 겨눈 적(또는 마우스를 올린 적) 발밑 고리
    const T = target.current;
    if (T) {
      const id = game.hoverId ?? w.hero.targetId;
      const en = w.enemies.find((x) => x.id === id && alive(x));
      T.visible = !!en;
      if (en) {
        T.position.set(en.x, height(en.x, en.z) + 0.05, en.z);
        T.scale.setScalar(0.75 + Math.sin(clock.elapsedTime * 6) * 0.05);
      }
    }
  });

  return (
    <>
      {Array.from({ length: POOL }, (_, i) => (
        <mesh key={`r${i}`} ref={(m) => void (m && (rings.current[i] = m))} geometry={res.ring} material={res.mk("#ffffff")} visible={false} renderOrder={2} frustumCulled={false} />
      ))}
      {Array.from({ length: 4 }, (_, i) => (
        <mesh key={`p${i}`} ref={(m) => void (m && (pillars.current[i] = m))} geometry={res.pillar} material={res.mk("#e8fbff")} visible={false} renderOrder={2} frustumCulled={false} />
      ))}
      <mesh ref={target} geometry={res.ring} material={res.targetMat} visible={false} renderOrder={2} frustumCulled={false} />
    </>
  );
}

/**
 * 웨이포인트 표지 (거점마다): 돌 받침 + 나무 이정표 기둥 + 둥근 판.
 * 아직 탈환 전: 회색 판 · 탈환: 파랗게 빛나는 판과 빛 고리 (디아블로 웨이포인트처럼 멀리서도 보이게)
 */
function Waypoints({ data }: { data: TerrainData }) {
  const height = useMemo(() => heightFn(data), [data]);
  const groups = useRef<THREE.Group[]>([]);
  const res = useMemo(() => {
    const base = new THREE.CylinderGeometry(1.6, 1.9, 0.3, 8);
    const post = new THREE.BoxGeometry(0.18, 2.4, 0.18);
    const plate = new THREE.CylinderGeometry(0.55, 0.55, 0.08, 20).rotateX(Math.PI / 2);
    const ring = new THREE.RingGeometry(1.9, 2.3, 40).rotateX(-Math.PI / 2);
    const stone = makeFlatMaterial(0.55, 0.53, 0.5, "wp-stone", true);
    const wood = makeFlatMaterial(0.42, 0.3, 0.2, "wp-wood", true);
    const off = new THREE.MeshBasicMaterial({ color: "#8b857c", toneMapped: false });
    const on = new THREE.MeshBasicMaterial({ color: "#5fd0ff", toneMapped: false });
    const glow = new THREE.MeshBasicMaterial({ color: "#5fd0ff", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    return { base, post, plate, ring, stone, wood, off, on, glow };
  }, []);
  const wps = game.world?.waypoints ?? [];
  useFrame(({ clock }) => {
    const w = game.world;
    if (!w) return;
    w.waypoints.forEach((p, i) => {
      const g = groups.current[i];
      if (!g) return;
      g.position.set(p.x, height(p.x, p.z), p.z);
      const plate = g.children[2] as THREE.Mesh;
      const ring = g.children[3] as THREE.Mesh;
      plate.material = p.active ? res.on : res.off;
      ring.visible = p.active;
      ring.scale.setScalar(1 + Math.sin(clock.elapsedTime * 2 + i) * 0.04);
    });
  });
  return (
    <>
      {wps.map((p, i) => (
        <group key={p.id} ref={(g) => void (g && (groups.current[i] = g))}>
          <mesh geometry={res.base} material={res.stone} position-y={0.1} receiveShadow />
          <mesh geometry={res.post} material={res.wood} position-y={1.4} />
          <mesh geometry={res.plate} material={res.off} position-y={2.55} />
          <mesh geometry={res.ring} material={res.glow} position-y={0.3} renderOrder={2} />
        </group>
      ))}
    </>
  );
}
