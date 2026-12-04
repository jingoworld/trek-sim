"use client";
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
  const anim = useRef({ phase: 0, amount: 0, time: 0, hurt: 0, lastHp: HERO.maxHp, down: 0 });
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
  useEffect(() => {
    const hand = ref.current?.rig.bones.hand_R;
    if (!hand) return;
    hand.add(bag);
    return () => {
      hand.remove(bag);
    };
  }, [bag]);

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
    if (h.attackT >= 0) {
      // 가방 휘두르기: 0~45% 머리 위로 들어 올림 → 45~70% 앞으로 내려침 → 나머지 거둠
      const u = h.attackT / HERO.attack.time;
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
