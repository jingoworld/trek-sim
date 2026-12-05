"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { makeFlatMaterial } from "../../lookdev/materials";
import type { TerrainData } from "../../lookdev/terrainData";
import { alive, ENEMIES, ENEMY_KINDS, type Enemy, type EnemyKind } from "../combat/combat";
import { game, heightFn } from "../game";
import { buildAnimal, buildPinecone } from "./animalMeshes";
import SkillFx from "./SkillFx";

/**
 * 변이 동물 그리기. 종마다 InstancedMesh 2개(몸·변이 부위) — 그 종이 화면에 없으면 숨겨 그리기 호출 0.
 * - 몸: 지형과 같은 2단 셀 재질. 변이 중에는 보랏빛, 정화되며 원래 털색으로. 정예는 수식어 색이 섞임
 * - 변이 부위(수정·붉은 눈): 정화되며 줄어 사라짐
 * - 움직임(종별): 통통 뜀 · 네 발 종종걸음(돌진 때 머리 숙여 달려듦) · 기어감 · 날기(날갯짓, 내리꽂기)
 * - 주인공에게서 110 m 넘게 떨어진 적은 그리지 않음 (안개에 가려 보이지 않음)
 * - 정예·보스 발밑 색 고리 (한 InstancedMesh), 청설모 잣송이 (한 InstancedMesh)
 */
const CAP = 384;
const FAR = 110;
const MUTANT_TINT = new THREE.Color(0.78, 0.62, 1.0);
const WHITE = new THREE.Color(1, 1, 1);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();
const col = new THREE.Color();
const tint = new THREE.Color();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

/** 종별 자세 → m4. 돌려주는 값 = 최종 크기 */
function pose(e: Enemy, t: number, y: number) {
  const def = ENEMIES[e.kind];
  const mv = def.move;
  const moving = e.speed > 0.2;
  const crouch = e.state === "windup" ? e.pounce : 0;
  const lunge = e.state === "strike" ? Math.sin(Math.max(0, Math.min(1, e.pounce)) * Math.PI) : 0;
  const shake = e.state === "windup" ? Math.sin(t * 60) * 0.03 * crouch : 0;
  const dizzy = e.stun > 0 ? Math.sin(t * 9 + e.id) * 0.35 : 0; // 기절: 비틀비틀
  const size = 1 - 0.7 * e.purify;
  const flee = e.state === "purified" ? Math.max(0, 1 - Math.max(0, e.t - 1.6) / 1.0) : 1;
  const s = e.size * size * flee * (1 + e.flash * 0.12);
  const lift = e.state === "purifying" ? Math.sin(e.purify * Math.PI) * 0.5 : 0;
  let dy = 0;
  let pitch = 0;
  let yaw = e.heading + dizzy * 0.5;
  let roll = dizzy;
  let fwd = 0;
  let sx = 1;
  let sy = 1;
  let sz = 1;
  const breath = 1 + Math.sin(t * 3 + e.id) * 0.03;
  if (mv === "hop") {
    const hop = moving ? Math.abs(Math.sin(t * 13 + e.id)) * 0.18 : 0;
    dy = hop;
    pitch = -hop * 0.8 + crouch * 0.25 - lunge * 0.35;
    fwd = lunge * 0.55 + shake;
    sx = breath;
    sy = (1 - crouch * 0.22) / breath;
    sz = 1 + crouch * 0.1;
  } else if (mv === "trot") {
    const f = e.kind === "boar" || e.kind === "boarking" ? 9 : 12;
    const bob = moving ? Math.abs(Math.sin(t * f + e.id)) * 0.07 : 0;
    dy = bob;
    pitch = moving ? Math.sin(t * f * 2 + e.id) * 0.04 : 0;
    if (e.rushDir) {
      // 돌진: 머리를 낮추고 몸을 앞으로 기울여 달려듦
      pitch = 0.22 + Math.sin(t * 22) * 0.05;
      yaw = Math.atan2(e.rushDir.x, e.rushDir.z);
      dy = Math.abs(Math.sin(t * 20)) * 0.1;
    } else if (def.attack === "charge" && e.state === "windup") {
      // 돌진 준비: 앞발로 땅을 긁으며 앞뒤로 흔들
      pitch = 0.12 + Math.sin(t * 16) * 0.08 * crouch;
      fwd = Math.sin(t * 16) * 0.06 * crouch;
    } else {
      pitch += crouch * 0.18 - lunge * 0.25;
      fwd = lunge * 0.5 + shake;
    }
    sx = breath;
    sy = (1 - crouch * 0.12) / breath;
  } else if (mv === "slither") {
    // 기어감: 좌우로 몸을 흔들고, 공격 예고 때 머리를 쳐들었다가 튀어 묾
    const sway = Math.sin(t * (moving ? 10 : 2) + e.id) * (moving ? 0.28 : 0.08);
    yaw += sway;
    roll += sway * 0.15;
    pitch = -crouch * 0.35 + lunge * 0.25;
    fwd = lunge * 0.7 + shake;
    dy = crouch * 0.12;
  } else {
    // 날기: 높이 = e.alt, 빠르게 위아래, 날갯짓 = 가로 크기 흔들기, 내리꽂을 때 머리 숙임
    const flap = Math.sin(t * (e.kind === "hornet" ? 60 : 16) + e.id);
    dy = e.alt + Math.sin(t * 4 + e.id) * 0.12;
    sx = 1 + flap * (e.kind === "hornet" ? 0.08 : 0.22);
    sy = 1 - flap * 0.05;
    pitch = e.state === "strike" ? 0.6 : e.state === "windup" ? -0.25 * crouch : moving ? 0.12 : 0;
    fwd = lunge * 0.4;
  }
  pos.set(e.x + Math.sin(yaw) * fwd, y + dy + lift, e.z + Math.cos(yaw) * fwd);
  e3.set(pitch, yaw, roll, "YXZ");
  q.setFromEuler(e3);
  scl.set(s * sx, s * sy, s * sz);
  m4.compose(pos, q, scl);
  return s;
}

/** 인스턴스 수 반영 — 0 이면 숨겨 그리기 호출을 아낌 */
function commit(m: THREE.InstancedMesh, n: number) {
  m.count = n;
  m.visible = n > 0;
  if (n > 0) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}

interface KindRes {
  kind: EnemyKind;
  body: THREE.InstancedMesh;
  mutant: THREE.InstancedMesh;
  /** counts 배열에서의 칸 */
  i: number;
}

export default function Enemies({ data }: { data: TerrainData }) {
  const height = useMemo(() => heightFn(data), [data]);
  const res = useMemo(() => {
    // 본편 동물과 같은 재질 (2단 셀 + 대기 안개), 정점 색 × 인스턴스 색
    const bm = makeFlatMaterial(1, 1, 1, "animal", true, { albedo: "vec3(1.0)" });
    bm.vertexColors = true;
    const mm = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const kinds: KindRes[] = ENEMY_KINDS.map((kind, i) => {
      const g = buildAnimal(kind);
      const body = new THREE.InstancedMesh(g.body, bm, CAP);
      const mutant = new THREE.InstancedMesh(g.mutant, mm, CAP);
      for (const m of [body, mutant]) {
        m.frustumCulled = false;
        m.setColorAt(0, WHITE);
        m.count = 0;
        m.visible = false;
      }
      return { kind, body, mutant, i };
    });
    const byKind = Object.fromEntries(kinds.map((k) => [k.kind, k])) as Record<EnemyKind, KindRes>;
    // 정예·보스 발밑 고리
    const ringGeo = new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const rings = new THREE.InstancedMesh(ringGeo, ringMat, 128);
    rings.frustumCulled = false;
    rings.renderOrder = 2;
    rings.setColorAt(0, WHITE);
    // 잣송이
    const coneMat = makeFlatMaterial(1, 1, 1, "pinecone", true, { albedo: "vec3(1.0)" });
    coneMat.vertexColors = true;
    const shots = new THREE.InstancedMesh(buildPinecone(), coneMat, 64);
    shots.frustumCulled = false;
    return { kinds, byKind, rings, shots };
  }, []);

  const counts = useRef(new Int32Array(ENEMY_KINDS.length));
  useEffect(
    () => () => {
      for (const k of res.kinds) {
        k.body.geometry.dispose();
        k.mutant.geometry.dispose();
        k.body.dispose();
        k.mutant.dispose();
      }
      res.rings.dispose();
      res.shots.dispose();
    },
    [res]
  );

  useFrame(({ clock }) => {
    const w = game.world;
    if (!w) return;
    const t = clock.elapsedTime;
    const hx = w.hero.x;
    const hz = w.hero.z;
    const C = counts.current;
    C.fill(0);
    let rn = 0;
    for (const e of w.enemies) {
      if (e.state === "gone") continue;
      if (Math.abs(e.x - hx) > FAR || Math.abs(e.z - hz) > FAR) continue;
      const K = res.byKind[e.kind];
      if (!K || C[K.i] >= CAP) continue;
      const n = C[K.i]++;
      const y = height(e.x, e.z);
      pose(e, t, y);
      K.body.setMatrixAt(n, m4);
      // 털색: 변이 보랏빛 → 원래 색 (정예는 수식어 색을 섞음), 맞으면 하얗게 번쩍
      col.copy(MUTANT_TINT);
      if (e.elite) col.lerp(tint.set(e.elite.color), 0.5);
      col.lerp(WHITE, e.purify);
      if (e.flash > 0) col.lerp(WHITE, e.flash).multiplyScalar(1 + e.flash * 0.8);
      K.body.setColorAt(n, col);
      // 변이 부위: 정화되며 빠르게 줄어듦
      const mk = alive(e) ? 1 : Math.max(0, 1 - e.purify * 1.6);
      if (mk > 0.001) {
        const glow = 1 + 0.25 * Math.sin(t * 6 + e.id) + (e.state === "windup" ? e.pounce * 0.8 : 0);
        m4.scale(scl.set(mk, mk, mk));
        K.mutant.setMatrixAt(n, m4);
        K.mutant.setColorAt(n, col.setScalar(glow));
      } else {
        K.mutant.setMatrixAt(n, HIDE);
      }
      // 정예·보스 발밑 고리
      const boss = ENEMIES[e.kind].boss;
      if ((e.elite || boss) && alive(e) && rn < 128) {
        const r = ENEMIES[e.kind].radius * (e.size / ENEMIES[e.kind].size) * (boss ? 1.8 + Math.sin(t * 3) * 0.15 : 1.35);
        m4.makeScale(r, 1, r).setPosition(e.x, y + 0.06, e.z);
        res.rings.setMatrixAt(rn, m4);
        res.rings.setColorAt(rn, tint.set(boss ? "#ff3a3a" : e.elite!.color));
        rn++;
      }
    }
    for (const k of res.kinds) {
      commit(k.body, C[k.i]);
      commit(k.mutant, C[k.i]);
    }
    commit(res.rings, rn);
    // 잣송이: 빙글빙글 돌며 날아감
    let sn = 0;
    for (const s of w.eshots ?? []) {
      if (sn >= 64) break;
      e3.set(t * 14 + s.id, t * 9, 0);
      q.setFromEuler(e3);
      pos.set(s.x, height(s.x, s.z) + 1.0, s.z);
      m4.compose(pos, q, scl.set(1.6, 1.6, 1.6));
      res.shots.setMatrixAt(sn++, m4);
    }
    commit(res.shots, sn);
  });

  return (
    <>
      {res.kinds.map((k) => (
        <group key={k.kind}>
          <primitive object={k.body} />
          <primitive object={k.mutant} />
        </group>
      ))}
      <primitive object={res.rings} />
      <primitive object={res.shots} />
      <EnemyFx data={data} />
      <SkillFx data={data} />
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
          r.scale.setScalar((0.3 + u * 0.7) * (f.crit ? 1.8 : 1));
          (r.material as THREE.MeshBasicMaterial).color.set(f.crit ? "#ffd040" : "#fff2c0");
          (r.material as THREE.MeshBasicMaterial).opacity = 1 - u;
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
