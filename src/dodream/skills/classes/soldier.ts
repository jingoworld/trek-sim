import type { ClassSkills, SkillDef } from "../types";

/** 군인 (아마존 자리: 원거리·투척) — 훈련병으로 시작 · 기본: 각개전투·내무 생활 통합 / 각성: 특전사 · 행보관 */
const S = (o: Omit<SkillDef, "cls">): SkillDef => ({ ...o, cls: "soldier" });

export const SOLDIER: ClassSkills = {
  basic: {
    name: "건빵 던지기",
    icon: "🍪",
    desc: "주머니 속 건빵을 휙 던짐",
    motion: "throw",
    dur: 0.45,
    hitAt: 0.22,
    effect: { t: "projectile", speed: 26, range: 15, radius: 0.5, dmg: [7, 10], shape: "box" },
    color: "#d8b070",
    weapon: "shovel",
  },
  resource: { name: "군기", color: "#8fae5a", max: 100, start: 100, onHit: 1, onKill: 8, combat: 4, move: 6, idle: 6, hint: "늘 차오르고, 정화할 때마다 크게 참" },
  trees: [
    { id: "drill", name: "훈련소", tiers: [1, 6, 12, 18, 24] },
    { id: "sf", name: "특전사", awakening: "특전사", tiers: [15, 18, 21, 24, 30] },
    { id: "sgm", name: "행보관", awakening: "행보관", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["grenade", "crawl", "bayonet", "ration", "artillery"],
  skills: [
    // ---- 기본: 훈련소
    S({ id: "grenade", tree: "drill", row: 0, col: 1, kind: "active", name: "모의 수류탄", icon: "💣", desc: "훈련용 수류탄을 던져 맞은 곳에서 터뜨림", motion: "throw", dur: 0.5, hitAt: 0.25, cost: 10, color: "#8fae5a",
      effect: { t: "projectile", speed: 20, range: 14, radius: 0.6, dmg: [12, 16], explode: 2.2, shape: "ball" }, up: [{ explode: 2.8, count: 2, spread: 18 }, { explode: 3.4, count: 3, spread: 28 }] }),
    S({ id: "crawl", tree: "drill", row: 1, col: 0, pre: ["grenade"], kind: "active", name: "포복 돌진", icon: "🐛", desc: "낮게 엎드려 빠르게 돌진, 부딪힌 적을 날림", motion: "dash", dur: 0.45, hitAt: 0.45, cost: 15, cd: 3, color: "#6b7a4a",
      effect: { t: "dash", max: 11, width: 2.2, dmg: [22, 30], knock: 2.2 }, up: [{ max: 14 }, { max: 17, stun: 0.8 }] }),
    S({ id: "pt", tree: "drill", row: 1, col: 2, pre: ["grenade"], kind: "passive", name: "체력 단련", icon: "💪", desc: "군기 회복·소모 감소, 방어 상승", color: "#8fae5a",
      effect: { t: "passive", mods: { resRegenPct: 25, costPct: 10, armor: 10 } }, up: [{ mods: { resRegenPct: 40, costPct: 16, armor: 18 } }, { mods: { resRegenPct: 60, costPct: 24, armor: 28 } }] }),
    S({ id: "bayonet", tree: "drill", row: 2, col: 1, pre: ["crawl", "pt"], kind: "active", name: "총검술", icon: "🪖", desc: "'찌르고! 베고!' 앞쪽을 네 번 연달아 침", motion: "punch", dur: 0.7, hitAt: 0.18, cost: 18, color: "#c9ccd2",
      effect: { t: "melee", range: 2.4, arc: 40, dmg: [14, 18], hits: 4 }, up: [{ hits: 5 }, { hits: 6, arc: 60 }] }),
    S({ id: "ration", tree: "drill", row: 3, col: 0, pre: ["bayonet"], kind: "active", name: "전투 식량", icon: "🥫", desc: "체력 25% 회복, 8초 동안 받는 피해 감소", motion: "heal", dur: 0.6, hitAt: 0.35, cost: 25, cd: 15, color: "#7fe0a0",
      effect: { t: "buff", dur: 8, mods: { armor: 30 }, heal: 0.25 }, up: [{ heal: 0.35, mods: { armor: 45 } }, { heal: 0.45, dur: 12, mods: { armor: 60 } }] }),
    S({ id: "marksman", tree: "drill", row: 3, col: 2, pre: ["bayonet"], kind: "passive", name: "사격 훈련", icon: "🎯", desc: "치명타 확률·주는 피해 상승", color: "#c9ccd2",
      effect: { t: "passive", mods: { critPct: 5, dmgPct: 6 } }, up: [{ mods: { critPct: 8, dmgPct: 12 } }, { mods: { critPct: 12, dmgPct: 20 } }] }),
    S({ id: "artillery", tree: "drill", row: 4, col: 1, pre: ["ration", "marksman"], kind: "active", name: "포격 요청", icon: "📡", desc: "무전으로 지원 요청: 잠깐 뒤 커서 쪽 넓은 곳에 큰 피해", motion: "point", dur: 0.8, hitAt: 0.4, cost: 40, cd: 8, color: "#ff8a3a",
      effect: { t: "area", at: "target", range: 16, radius: 5.5, dmg: [90, 120], delay: 0.9, stun: 1, knock: 1.5 }, up: [{ radius: 6.5 }, { radius: 7.5, stun: 1.6 }] }),
    // ---- 각성: sf
    S({ id: "snipe", tree: "sf", row: 0, col: 1, kind: "active", name: "정밀 저격", icon: "🎯", desc: "아주 멀리 날아가며 모두 꿰뚫는 한 발", motion: "point", dur: 0.55, hitAt: 0.3, cost: 20, color: "#f4f4ee",
      effect: { t: "projectile", speed: 48, range: 30, radius: 0.6, dmg: [40, 50], pierce: 99, shape: "box" }, up: [{ count: 2, spread: 8 }, { count: 3, spread: 14 }] }),
    S({ id: "march", tree: "sf", row: 1, col: 0, pre: ["snipe"], kind: "passive", name: "천리 행군", icon: "🥾", desc: "이동 속도·피해 상승", color: "#6b7a4a",
      effect: { t: "passive", mods: { speedPct: 8, dmgPct: 10 } }, up: [{ mods: { speedPct: 12, dmgPct: 18 } }, { mods: { speedPct: 18, dmgPct: 28 } }] }),
    S({ id: "halo", tree: "sf", row: 1, col: 2, pre: ["snipe"], kind: "active", name: "고공 강하", icon: "🪂", desc: "하늘에서 내리꽂히듯 멀리 뛰어 착지 둘레에 큰 피해·기절", motion: "leap", dur: 0.7, hitAt: 0.7, cost: 30, cd: 6, color: "#bfe9ff",
      effect: { t: "leap", max: 22, radius: 4.5, dmg: [60, 78], stun: 1.4, knock: 2 }, up: [{ radius: 5.5 }, { radius: 6.5, max: 28 }] }),
    S({ id: "beret", tree: "sf", row: 3, col: 1, pre: ["march", "halo"], kind: "passive", name: "검은 베레", icon: "🎖️", desc: "주는 피해·치명타 상승", color: "#2a2c30",
      effect: { t: "passive", mods: { dmgPct: 10, critPct: 4 } }, up: [{ mods: { dmgPct: 18, critPct: 7 } }, { mods: { dmgPct: 28, critPct: 10 } }] }),
    S({ id: "specialop", tree: "sf", row: 4, col: 1, pre: ["beret"], kind: "active", name: "특수 작전", icon: "⚡", desc: "번개처럼 적에서 적으로 옮겨 다니며 침", motion: "dash", dur: 0.6, hitAt: 0.3, cost: 50, cd: 10, color: "#ffe28a",
      effect: { t: "chain", range: 16, jumps: 8, jumpRange: 8, dmg: [80, 100], stun: 0.6 }, up: [{ jumps: 11 }, { jumps: 15, jumpRange: 10 }] }),
    // ---- 각성: sgm
    S({ id: "inspection", tree: "sgm", row: 0, col: 1, kind: "active", name: "내무 검사", icon: "📋", desc: "'이게 뭐야!' 커서 쪽 적들 기절·크게 느려짐", motion: "point", dur: 0.5, hitAt: 0.28, cost: 22, cd: 5, color: "#e8c22a",
      effect: { t: "area", at: "target", range: 14, radius: 4.5, dmg: [30, 40], stun: 2, slow: 0.6, slowDur: 4 }, up: [{ radius: 5.5 }, { radius: 6.5, stun: 2.8 }] }),
    S({ id: "supply", tree: "sgm", row: 1, col: 0, pre: ["inspection"], kind: "passive", name: "보급 관리", icon: "📦", desc: "재사용 대기 감소, 동작 속도 상승", color: "#a0703c",
      effect: { t: "passive", mods: { cdPct: 10, hastePct: 8 } }, up: [{ mods: { cdPct: 18, hastePct: 14 } }, { mods: { cdPct: 28, hastePct: 20 } }] }),
    S({ id: "weeding", tree: "sgm", row: 1, col: 2, pre: ["inspection"], kind: "active", name: "제초 작업", icon: "🌾", desc: "누르는 동안 낫질하며 이동, 둘레를 계속 침", motion: "spin", cost: 12, color: "#8fae5a",
      effect: { t: "channel", radius: 2.4, tick: 0.25, dmg: [6, 9], move: 0.6 }, up: [{ radius: 2.9 }, { radius: 3.4, move: 0.8 }] }),
    S({ id: "jjambap", tree: "sgm", row: 3, col: 1, pre: ["supply", "weeding"], kind: "passive", name: "짬밥", icon: "🍚", desc: "최대 체력·방어 상승, 체력이 계속 참", color: "#e8e2cc",
      effect: { t: "passive", mods: { hpPct: 10, armor: 6, regen: 1 } }, up: [{ mods: { hpPct: 18, armor: 12, regen: 2 } }, { mods: { hpPct: 28, armor: 18, regen: 3 } }] }),
    S({ id: "allhands", tree: "sgm", row: 4, col: 1, pre: ["jjambap"], kind: "active", name: "전 병력 집합", icon: "📣", desc: "중대원 넷이 25초 동안 함께 싸움 (건빵을 던짐)", motion: "raise", dur: 0.7, hitAt: 0.4, cost: 45, cd: 30, color: "#6b7a4a",
      effect: { t: "summon", count: 4, dur: 25, hp: 110, dmg: [14, 19], look: "squad", ranged: true }, up: [{ count: 5 }, { count: 6, dur: 32 }] }),
  ],
};
