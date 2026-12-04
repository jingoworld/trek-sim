"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 게임 상태·뼈대·three.js 객체를 직접 갱신 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import Character, { simplePose, type CharacterHandle } from "../lookdev/Character";
import { defaultAppearance } from "../game/appearance";
import type { Slot } from "../game/catalog";
import { clipCycle } from "../animation/clipLocomotion";
import { UAL_LOCO } from "../animation/ualLoco";
import type { TerrainData } from "../lookdev/terrainData";
import { HERO } from "./combat/combat";
import { SKILLS } from "./combat/skills";
import { game, heightFn } from "./game";

/**
 * 주인공 (M0: 회사원). 캐릭터 몸·뼈대·걷기 동작은 본편 코드를 재사용하고,
 * 공격(노트북 가방 휘두르기)·맞음·쓰러짐 자세만 여기서 덧씌운다.
 * 직업별 고정 외형 5종은 M1 (기획서 4절) — 지금은 회사원 임시 차림.
 */
const OFFICE_WORKER: Record<Slot, string> = {
  shoes: "sneakers:white",
  poles: "poles_none:gray",
  pack: "pack15:black",
  jacket: "jacket_none:gray",
  safety: "safety_none:gray",
  lamp: "lamp_none:gray",
  hat: "hat_none:gray",
  top: "top_tee:white",
  pants: "pants_basic:black",
  glasses: "glasses_none:gray",
  outfit: "outfit_none:gray",
};

const ease = (t: number) => t * t * (3 - 2 * t);

export default function Hero({ data }: { data: TerrainData }) {
  const ref = useRef<CharacterHandle>(null);
  const height = useMemo(() => heightFn(data), [data]);
  const look = useMemo(() => defaultAppearance("male", "회사원"), []);
  const anim = useRef({ phase: 0, amount: 0, time: 0, hurt: 0, lastHp: HERO.maxHp, down: 0, spin: 0 });
  const cycle = useMemo(() => clipCycle(UAL_LOCO, 1.2), []);

  // 노트북 가방: 오른손에 쥐고 휘두름 (진회색 서류 가방 + 손잡이)
  const bag = useMemo(() => {
    const g = new THREE.Group();
    const mat = new THREE.MeshToonMaterial({ color: "#3a3d44" });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.4), mat);
    body.position.set(0, -0.2, 0);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.16), new THREE.MeshToonMaterial({ color: "#1e1b18" }));
    strap.position.set(0, -0.03, 0);
    g.add(body, strap);
    return g;
  }, []);
  // 결재 도장 (붉은 인주 도장: 손잡이 + 둥근 도장면) — 결재 도장 쾅 때만 보임
  const seal = useMemo(() => {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.35, 10), new THREE.MeshToonMaterial({ color: "#6b4a2e" }));
    handle.position.y = -0.1;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 20), new THREE.MeshToonMaterial({ color: "#c8433a" }));
    head.position.y = -0.36;
    g.add(handle, head);
    g.visible = false;
    return g;
  }, []);
  // 회오리 바람 고리 (발밑)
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
    hand.add(bag, seal);
    root.add(whirlRing);
    return () => {
      hand.remove(bag, seal);
      root.remove(whirlRing);
    };
  }, [bag, seal, whirlRing]);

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
    if (h.moving) a.phase += (Math.PI * 2 * h.speed * dt) / (cycle * 1.5);
    if (h.hp < a.lastHp) a.hurt = 1;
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
    const S = act ? SKILLS[act.skill] : null;
    const u = act && S ? Math.min(1, act.t / S.dur) : 0;
    seal.visible = act?.skill === "stamp";
    bag.visible = !seal.visible;
    whirlRing.visible = h.whirling;
    if (act?.skill === "bash") {
      // 가방 휘두르기: 0~45% 머리 위로 들어 올림 → 45~70% 앞으로 내려침 → 나머지 거둠
      let arm: number;
      let twist: number;
      if (u < 0.45) {
        const k = ease(u / 0.45);
        arm = -2.7 * k;
        twist = 0.45 * k;
      } else if (u < 0.7) {
        const k = ease((u - 0.45) / 0.25);
        arm = -2.7 + 2.2 * k;
        twist = 0.45 - 0.9 * k;
      } else {
        const k = ease((u - 0.7) / 0.3);
        arm = -0.5 + 0.5 * k;
        twist = -0.45 * (1 - k);
      }
      B.upperarm_R.rotation.set(arm, 0, -0.15);
      B.forearm_R.rotation.set(-0.35, 0, 0);
      B.chest.rotation.y += twist;
      B.spine.rotation.x += Math.max(0, -arm - 1.5) * -0.08 + (u > 0.45 && u < 0.8 ? 0.18 : 0);
    } else if (act?.skill === "stamp") {
      // 결재 도장: 두 손으로 머리 위까지 들었다가(0~55%) 땅에 쾅 (55~70%), 몸을 숙임
      const up = u < 0.55 ? ease(u / 0.55) : u < 0.7 ? 1 - ease((u - 0.55) / 0.15) : 0;
      const bend = u < 0.55 ? -0.15 * ease(u / 0.55) : u < 0.85 ? 0.45 : 0.45 * (1 - (u - 0.85) / 0.15);
      const arm = -3.0 * up - 0.9 * (1 - up) * (u > 0.5 ? 1 : 0);
      B.upperarm_R.rotation.set(arm, 0, 0.25);
      B.upperarm_L.rotation.set(arm, 0, -0.25);
      B.forearm_R.rotation.set(-0.3, 0, 0);
      B.forearm_L.rotation.set(-0.3, 0, 0);
      B.spine.rotation.x += bend;
    } else if (act?.skill === "shout") {
      // 회식 함성: 두 팔 번쩍, 가슴을 펴고 고개를 젖힘
      const k = Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5) * (u > 0.85 ? (1 - u) / 0.15 : 1);
      B.upperarm_R.rotation.set(-2.9 * k, 0, 0.4 * k);
      B.upperarm_L.rotation.set(-2.9 * k, 0, -0.4 * k);
      B.forearm_R.rotation.set(-0.6 * k, 0, 0);
      B.forearm_L.rotation.set(-0.6 * k, 0, 0);
      B.spine.rotation.x -= 0.25 * k;
      B.head.rotation.x -= 0.35 * k;
    } else if (act?.skill === "leap") {
      // 출근길 점프: 웅크려 뛰어올라 다리를 접고, 가방을 머리 위로 → 착지
      const k = Math.sin(u * Math.PI);
      c.root.position.y += k * 3.2;
      B.thigh_L.rotation.x = -1.1 * k;
      B.thigh_R.rotation.x = -0.6 * k;
      B.shin_L.rotation.x = 1.4 * k;
      B.shin_R.rotation.x = 1.0 * k;
      B.upperarm_R.rotation.set(-2.6 * k, 0, -0.15);
      B.upperarm_L.rotation.set(-1.2 * k, 0, 0);
      B.spine.rotation.x += 0.25 * k;
    } else if (h.whirling) {
      // 야근 회오리: 두 팔을 옆으로 뻗고 빙글빙글 (몸통째 돌림)
      a.spin += dt * 16;
      c.root.rotation.y = h.heading + a.spin;
      B.upperarm_R.rotation.set(-0.2, 0, 1.45);
      B.upperarm_L.rotation.set(-0.2, 0, -1.45);
      B.forearm_R.rotation.set(0, 0, 0);
      B.forearm_L.rotation.set(0, 0, 0);
    } else {
      // 들고 다닐 때: 팔을 살짝 굽혀 가방을 몸 옆에
      B.forearm_R.rotation.x -= 0.25;
    }
    if (a.hurt > 0) {
      // 맞으면 몸이 뒤로 움찔
      B.spine.rotation.x -= 0.25 * a.hurt;
      B.head.rotation.x -= 0.2 * a.hurt;
    }
  });

  return <Character ref={ref} equipped={OFFICE_WORKER} look={look} />;
}
