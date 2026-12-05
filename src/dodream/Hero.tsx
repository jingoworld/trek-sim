"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 게임 상태·뼈대·three.js 객체를 직접 갱신 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { simplePose, type CharacterHandle } from "../lookdev/Character";
import { clipCycle } from "../animation/clipLocomotion";
import { UAL_LOCO } from "../animation/ualLoco";
import type { TerrainData } from "../lookdev/terrainData";
import { HERO } from "./combat/combat";
import { game, heightFn } from "./game";
import ClassFigure from "./ClassFigure";
import { useAccount } from "./save/account";
import { CLASS_SKILLS, skillOf, type BasicDef, type Motion } from "./skills";
import type { Rig } from "../character/rig";
import { CADENCE, classMotion, classStance, settleClavicles, snapArms } from "./animation/classMotion";

/**
 * 주인공: 고른 캐릭터의 직업 고정 외형(ClassFigure) + 직업 무기. 몸·뼈대·걷기 동작은 본편 코드를 재사용하고,
 * 기본 공격·스킬은 스킬 데이터의 '몸동작'(휘두르기·내려찍기·던지기 …)으로 덧씌운다.
 */

const ease = (t: number) => t * t * (3 - 2 * t);
const toon = (c: string) => new THREE.MeshToonMaterial({ color: c });

/** 직업 무기 (오른손) */
function buildWeapon(kind: BasicDef["weapon"]) {
  const g = new THREE.Group();
  if (kind === "bag") {
    // 노트북 가방 (진회색 서류 가방 + 손잡이)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.4), toon("#3a3d44"));
    body.position.set(0, -0.2, 0);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.16), toon("#1e1b18"));
    strap.position.set(0, -0.03, 0);
    g.add(body, strap);
  } else if (kind === "pointer") {
    // 지시봉 (나무 막대, 끝이 하얀 분필색)
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.62, 6), toon("#8a5a32"));
    stick.rotation.x = Math.PI / 2;
    stick.position.set(0, -0.05, 0.28);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), toon("#f4f2ec"));
    tip.position.set(0, -0.05, 0.6);
    g.add(stick, tip);
  } else if (kind === "medkit") {
    // 왕진 가방 (흰 상자 + 붉은 십자)
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.3), toon("#f2f0ea"));
    box.position.set(0, -0.16, 0);
    const red = toon("#c8372d");
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.12, 0.035), red);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.035, 0.12), red);
    c1.position.set(0, -0.16, 0);
    c2.position.set(0, -0.16, 0);
    g.add(box, c1, c2);
  } else if (kind === "shovel") {
    // 야전삽 (나무 자루 + 국방색 삽날)
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 6), toon("#7a5a3a"));
    handle.position.y = -0.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.012), toon("#4f5a3c"));
    blade.position.y = -0.55;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.025), toon("#2a2c30"));
    grip.position.y = 0.06;
    g.add(handle, blade, grip);
  } else if (kind === "pole") {
    // 트레킹 스틱 (손잡이 + 긴 대 + 바스켓)
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), toon("#2a2c30"));
    grip.position.y = -0.02;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.05, 6), toon("#9aa6b8"));
    shaft.position.y = -0.58;
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 8), toon("#2a2c30"));
    basket.position.y = -1.0;
    g.add(grip, shaft, basket);
  }
  return g;
}

/** 몸동작 덧씌우기 (u: 동작 진행 0~1, hit: 맞히는 순간 비율) */
function applyMotion(B: Rig["bones"], root: THREE.Object3D, motion: Motion, u: number, hit: number, n: number) {
  switch (motion) {
    case "swing": {
      // 머리 위로 들어 올림 → 앞으로 내려침 → 거둠
      const k1 = hit * 1.4;
      let arm: number;
      let twist: number;
      if (u < k1 * 0.75) {
        const k = ease(u / (k1 * 0.75));
        arm = -2.7 * k;
        twist = 0.45 * k;
      } else if (u < k1 * 1.15) {
        const k = ease((u - k1 * 0.75) / (k1 * 0.4));
        arm = -2.7 + 2.2 * k;
        twist = 0.45 - 0.9 * k;
      } else {
        const k = ease(Math.min(1, (u - k1 * 1.15) / Math.max(0.05, 1 - k1 * 1.15)));
        arm = -0.5 + 0.5 * k;
        twist = -0.45 * (1 - k);
      }
      B.upperarm_R.rotation.set(arm, 0, -0.15);
      B.forearm_R.rotation.set(-0.35, 0, 0);
      B.chest.rotation.y += twist;
      B.spine.rotation.x += Math.max(0, -arm - 1.5) * -0.08;
      break;
    }
    case "slam": {
      // 두 손으로 머리 위까지 들었다가 땅에 쾅, 몸을 숙임
      const up = u < hit ? ease(u / hit) : u < hit + 0.15 ? 1 - ease((u - hit) / 0.15) : 0;
      const bend = u < hit ? -0.15 * ease(u / hit) : u < 0.85 ? 0.45 : 0.45 * (1 - (u - 0.85) / 0.15);
      const arm = -3.0 * up - 0.9 * (1 - up) * (u > hit * 0.9 ? 1 : 0);
      B.upperarm_R.rotation.set(arm, 0, 0.25);
      B.upperarm_L.rotation.set(arm, 0, -0.25);
      B.forearm_R.rotation.set(-0.3, 0, 0);
      B.forearm_L.rotation.set(-0.3, 0, 0);
      B.spine.rotation.x += bend;
      break;
    }
    case "raise": {
      // 두 팔 번쩍, 가슴을 펴고 고개를 젖힘
      const k = Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5) * (u > 0.85 ? (1 - u) / 0.15 : 1);
      B.upperarm_R.rotation.set(-2.9 * k, 0, 0.4 * k);
      B.upperarm_L.rotation.set(-2.9 * k, 0, -0.4 * k);
      B.forearm_R.rotation.set(-0.6 * k, 0, 0);
      B.forearm_L.rotation.set(-0.6 * k, 0, 0);
      B.spine.rotation.x -= 0.25 * k;
      B.head.rotation.x -= 0.35 * k;
      break;
    }
    case "cast": {
      // 오른손을 가슴 앞에 모았다가 앞으로 쭉 뻗음, 왼손은 옆으로
      const gather = u < hit ? ease(u / hit) : 1;
      const push = u < hit ? 0 : Math.max(0, 1 - (u - hit) / (1 - hit));
      B.upperarm_R.rotation.set(-1.0 - 0.6 * gather, 0, 0.1);
      B.forearm_R.rotation.set(-1.2 * (1 - gather) - 0.1, 0, 0);
      B.upperarm_L.rotation.set(-0.8 * gather, 0, -0.7 * gather);
      B.chest.rotation.y += 0.25 * (1 - gather) - 0.15 * push;
      B.spine.rotation.x += 0.1 * push;
      break;
    }
    case "throw": {
      // 팔을 뒤로 젖혔다가 앞으로 던짐
      let arm: number;
      if (u < hit) arm = -2.6 * ease(u / hit);
      else arm = -2.6 + 1.8 * ease(Math.min(1, (u - hit) / 0.3));
      B.upperarm_R.rotation.set(arm, 0, -0.2);
      B.forearm_R.rotation.set(u < hit ? -1.2 * ease(u / hit) : -0.2, 0, 0);
      B.chest.rotation.y += u < hit ? 0.5 * ease(u / hit) : 0.5 - 0.9 * ease(Math.min(1, (u - hit) / 0.3));
      B.upperarm_L.rotation.set(-1.0, 0, -0.3);
      break;
    }
    case "point": {
      // 오른팔을 곧게 앞으로 (지시봉으로 가리키듯)
      const k = u < hit ? ease(u / hit) : u > 0.8 ? (1 - u) / 0.2 : 1;
      B.upperarm_R.rotation.set(-1.55 * k, 0, 0);
      B.forearm_R.rotation.set(0, 0, 0);
      B.chest.rotation.y -= 0.2 * k;
      break;
    }
    case "punch": {
      // 빠르게 번갈아 지르기 (연타 수만큼)
      const side = n % 2 === 0;
      const ph = (u * Math.max(1, n + 1) * 1.2) % 1;
      const k = Math.sin(ph * Math.PI);
      const A = side ? B.upperarm_R : B.upperarm_L;
      const F = side ? B.forearm_R : B.forearm_L;
      A.rotation.set(-1.5 * k - 0.3, 0, 0);
      F.rotation.set(-0.9 * (1 - k), 0, 0);
      B.chest.rotation.y += (side ? -0.3 : 0.3) * k;
      break;
    }
    case "kick": {
      // 앞차기: 무릎을 들었다가 쭉 뻗음
      const k = u < hit ? ease(u / hit) : Math.max(0, 1 - (u - hit) / (1 - hit));
      B.thigh_R.rotation.x = -1.5 * k;
      B.shin_R.rotation.x = u < hit ? 1.4 * k : 0.2 * k;
      B.spine.rotation.x -= 0.25 * k;
      B.upperarm_L.rotation.set(-0.8 * k, 0, -0.5 * k);
      break;
    }
    case "heal": {
      // 두 손을 가슴 앞에 모으고 고개를 숙임
      const k = Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5) * (u > 0.85 ? (1 - u) / 0.15 : 1);
      B.upperarm_R.rotation.set(-1.1 * k, 0, 0.35 * k);
      B.upperarm_L.rotation.set(-1.1 * k, 0, -0.35 * k);
      B.forearm_R.rotation.set(-1.1 * k, 0, 0);
      B.forearm_L.rotation.set(-1.1 * k, 0, 0);
      B.head.rotation.x += 0.25 * k;
      break;
    }
    case "dash": {
      // 앞으로 크게 숙이고 팔을 뒤로
      const k = Math.min(1, u * 4) * (u > 0.85 ? (1 - u) / 0.15 : 1);
      B.spine.rotation.x += 0.5 * k;
      B.upperarm_R.rotation.set(0.8 * k, 0, 0);
      B.upperarm_L.rotation.set(0.8 * k, 0, 0);
      break;
    }
    case "leap": {
      // 웅크려 뛰어올라 다리를 접고 팔을 머리 위로 → 착지
      const k = Math.sin(u * Math.PI);
      root.position.y += k * 3.2;
      B.thigh_L.rotation.x = -1.1 * k;
      B.thigh_R.rotation.x = -0.6 * k;
      B.shin_L.rotation.x = 1.4 * k;
      B.shin_R.rotation.x = 1.0 * k;
      B.upperarm_R.rotation.set(-2.6 * k, 0, -0.15);
      B.upperarm_L.rotation.set(-1.2 * k, 0, 0);
      B.spine.rotation.x += 0.25 * k;
      break;
    }
    case "spin":
      // 채널(회오리) 동작은 Hero 에서 몸통째 돌림
      B.upperarm_R.rotation.set(-0.2, 0, 1.45);
      B.upperarm_L.rotation.set(-0.2, 0, -1.45);
      break;
  }
}

export default function Hero({ data }: { data: TerrainData }) {
  const ref = useRef<CharacterHandle>(null);
  const height = useMemo(() => heightFn(data), [data]);
  const cls = useAccount((s) => s.playing?.cls ?? "office");
  const anim = useRef({ phase: 0, amount: 0, time: 0, hurt: 0, lastHp: HERO.maxHp, down: 0, spin: 0 });
  const cycle = useMemo(() => clipCycle(UAL_LOCO, 1.2), []);
  const weapon = useMemo(() => buildWeapon(CLASS_SKILLS[cls].basic.weapon), [cls]);

  // 채널 스킬 바람 고리 (발밑, 스킬 색)
  const whirlRing = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.3, 40, 1, 0, Math.PI * 1.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#e8f4ff", transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    m.position.y = 0.5;
    m.visible = false;
    return m;
  }, []);
  useEffect(() => {
    const hand = ref.current?.rig.bones.hand_R;
    const root = ref.current?.root;
    if (!hand || !root) return;
    hand.add(weapon);
    root.add(whirlRing);
    return () => {
      hand.remove(weapon);
      root.remove(whirlRing);
      weapon.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    };
  }, [weapon, whirlRing]);

  useFrame((_, rawDt) => {
    const c = ref.current;
    const w = game.world;
    if (!c || !w) return;
    const dt = Math.min(rawDt, 1 / 20);
    const h = w.hero;
    const a = anim.current;
    a.time += dt;
    c.root.position.set(h.x, height(h.x, h.z), h.z);
    c.root.rotation.y = h.heading;

    // 걷기: 속도에 맞춰 걸음 주기 (빠르면 보폭도 커 보이게 1.5배 길게)
    const moving = h.moving ? 1 : 0;
    a.amount += (moving - a.amount) * (1 - Math.exp(-dt * 10));
    if (h.moving) a.phase += (Math.PI * 2 * Math.min(h.speed, 9) * dt * CADENCE[h.cls]) / (cycle * 1.5);
    if (h.hp < a.lastHp - 0.5) a.hurt = 1;
    a.lastHp = h.hp;
    a.hurt = Math.max(0, a.hurt - dt * 4);
    a.down += ((h.dead ? 1 : 0) - a.down) * (1 - Math.exp(-dt * 5));

    if (a.down > 0.02) {
      // 쓰러짐: 주저앉기 자세
      simplePose(c.rig, 0, 0, a.down);
      return;
    }
    c.pose(a.phase, a.amount, 0, 0, false, a.time);

    const B = c.rig.bones;
    const act = h.action;
    whirlRing.visible = !!h.channel;
    // 직업별 서기·걷기 버릇 (군인 행군, 교수 뒷짐, 가이드 스틱 짚기 …)
    classStance(B, h.cls, a.phase, a.amount, a.time, !!act || !!h.channel);
    snapArms(B);
    if (act) {
      const u = Math.min(1, act.t / act.dur);
      const hit = act.hitAt / act.dur;
      if (!classMotion(B, c.root, h.cls, act.motion, u, hit, act.hitN)) applyMotion(B, c.root, act.motion, u, hit, act.hitN);
    } else if (h.channel) {
      // 채널: 두 팔을 옆으로 뻗고 빙글빙글 (몸통째 돌림)
      const s = skillOf(h.cls, h.channel);
      a.spin += dt * 16;
      c.root.rotation.y = h.heading + a.spin;
      applyMotion(B, c.root, "spin", 0, 0, 0);
      (whirlRing.material as THREE.MeshBasicMaterial).color.set(s?.color ?? "#e8f4ff");
      whirlRing.rotation.y = -a.spin * 0.3;
    }
    settleClavicles(B);
    if (a.hurt > 0) {
      // 맞으면 몸이 뒤로 움찔
      B.spine.rotation.x -= 0.25 * a.hurt;
      B.head.rotation.x -= 0.2 * a.hurt;
    }
  });

  return <ClassFigure ref={ref} cls={cls} />;
}
