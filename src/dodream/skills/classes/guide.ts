import type { ClassSkills, SkillDef } from "../types";

/** 가이드 (드루이드, 히든) — 공통: 산길 · 자연 / 각성: 프리랜서 · 인솔자 */
const S = (o: Omit<SkillDef, "cls">): SkillDef => ({ ...o, cls: "guide" });

export const GUIDE: ClassSkills = {
  basic: {
    name: "스틱 찌르기",
    icon: "🥢",
    desc: "트레킹 스틱으로 멀리 찌름",
    motion: "punch",
    dur: 0.55,
    hitAt: 0.25,
    effect: { t: "melee", range: 2.4, arc: 30, dmg: [9, 13], knock: 0.5 },
    color: "#c9ccd2",
    weapon: "pole",
  },
  resource: { name: "산의 기운", color: "#7fd07f", max: 100, start: 60, onHit: 2, onKill: 5, combat: 2, move: 9, idle: 3, hint: "걸을수록 차오르고, 싸움 중엔 조금씩" },
  trees: [
    { id: "trail", name: "산길", tiers: [1, 6, 12, 18, 24] },
    { id: "nature", name: "자연", tiers: [1, 6, 12, 18, 24] },
    { id: "freelance", name: "프리랜서", awakening: "프리랜서", tiers: [15, 18, 21, 24, 30] },
    { id: "leader", name: "인솔자", awakening: "인솔자", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["polejab", "wind", "shortcut", "forecast", "rockfall"],
  skills: [
    // ---- 산길
    S({ id: "polejab", tree: "trail", row: 0, col: 1, kind: "active", name: "스틱 연타", icon: "🥢", desc: "두 스틱으로 빠르게 세 번 찌름", motion: "punch", dur: 0.6, hitAt: 0.15, cost: 8, color: "#c9ccd2",
      effect: { t: "melee", range: 2.5, arc: 35, dmg: [10, 13], hits: 3 }, up: [{ hits: 4 }, { hits: 5, arc: 50 }] }),
    S({ id: "rockfall", tree: "trail", row: 1, col: 0, pre: ["polejab"], kind: "active", name: "낙석 주의", icon: "🪨", desc: "커서 쪽에 바위가 떨어짐", motion: "point", dur: 0.55, hitAt: 0.3, cost: 18, cd: 1, color: "#9a8a78",
      effect: { t: "area", at: "target", range: 14, radius: 3, dmg: [32, 42], delay: 0.5, stun: 0.8 }, up: [{ radius: 3.8 }, { radius: 4.6, stun: 1.3 }] }),
    S({ id: "shortcut", tree: "trail", row: 1, col: 2, pre: ["polejab"], kind: "active", name: "지름길", icon: "🧭", desc: "커서 쪽으로 멀리 뛰어 착지 충격", motion: "leap", dur: 0.6, hitAt: 0.6, cd: 5, color: "#f0d9a8",
      effect: { t: "leap", max: 16, radius: 3, dmg: [16, 22], stun: 0.8 }, up: [{ max: 20, cd: 4 }, { max: 24, cd: 3 }] }),
    S({ id: "mapread", tree: "trail", row: 2, col: 1, pre: ["rockfall", "shortcut"], kind: "passive", name: "지도 읽기", icon: "🗺️", desc: "이동 속도·치명타 상승", color: "#a0703c",
      effect: { t: "passive", mods: { speedPct: 8, critPct: 6 } }, up: [{ mods: { speedPct: 14, critPct: 10 } }, { mods: { speedPct: 20, critPct: 15 } }] }),
    S({ id: "cairn", tree: "trail", row: 4, col: 1, pre: ["mapread"], kind: "active", name: "돌탑 쌓기", icon: "🗿", desc: "돌탑 둘이 30초 동안 둘레 적에게 돌을 던짐", motion: "slam", dur: 0.8, hitAt: 0.5, cost: 35, cd: 25, color: "#9a8a78",
      effect: { t: "summon", count: 2, dur: 30, hp: 200, dmg: [16, 22], look: "cairn", ranged: true }, up: [{ count: 3 }, { count: 4, dur: 40 }] }),
    // ---- 자연
    S({ id: "wind", tree: "nature", row: 0, col: 1, kind: "active", name: "산바람", icon: "🍃", desc: "바람이 적을 꿰뚫고 밀어냄", motion: "cast", dur: 0.5, hitAt: 0.25, cost: 10, color: "#bfe9d0",
      effect: { t: "projectile", speed: 26, range: 16, radius: 1.0, dmg: [14, 18], pierce: 99, knock: 1.6 }, up: [{ radius: 1.3 }, { radius: 1.7, count: 3, spread: 30 }] }),
    S({ id: "fog", tree: "nature", row: 1, col: 0, pre: ["wind"], kind: "active", name: "산안개", icon: "🌫️", desc: "커서 쪽 넓은 안개: 크게 느려지고 조금씩 피해", motion: "cast", dur: 0.55, hitAt: 0.3, cost: 18, cd: 4, color: "#d8dce4",
      effect: { t: "zone", at: "target", range: 14, radius: 5, dur: 8, tick: 0.5, dmg: [4, 6], slow: 0.6, slowDur: 1 }, up: [{ radius: 6 }, { radius: 7.5, dur: 11 }] }),
    S({ id: "squirrelpal", tree: "nature", row: 1, col: 2, pre: ["wind"], kind: "active", name: "다람쥐 친구", icon: "🐿️", desc: "정화된 다람쥐 셋이 30초 동안 도와줌", motion: "raise", dur: 0.6, hitAt: 0.35, cost: 25, cd: 25, color: "#c48a4a",
      effect: { t: "summon", count: 3, dur: 30, hp: 50, dmg: [8, 11], look: "squirrel" }, up: [{ count: 4 }, { count: 6, dur: 40 }] }),
    S({ id: "forecast", tree: "nature", row: 2, col: 1, pre: ["fog", "squirrelpal"], kind: "active", name: "날씨 예보", icon: "⛅", desc: "15초 동안 피해·방어·체력 재생 상승", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 30, color: "#f2c230",
      effect: { t: "buff", dur: 15, mods: { dmgPct: 25, armor: 20, regen: 2 } }, up: [{ mods: { dmgPct: 35, armor: 30, regen: 3 } }, { dur: 20, mods: { dmgPct: 50, armor: 40, regen: 5 } }] }),
    S({ id: "storm", tree: "nature", row: 4, col: 1, pre: ["forecast"], kind: "active", name: "뇌우", icon: "⛈️", desc: "번개가 적 사이를 넘나듦", motion: "raise", dur: 0.7, hitAt: 0.35, cost: 40, cd: 2, color: "#bfe9ff",
      effect: { t: "chain", range: 16, jumps: 8, jumpRange: 8, dmg: [60, 80], stun: 0.5 }, up: [{ jumps: 11 }, { jumps: 15, stun: 0.9 }] }),
    // ---- 각성: 프리랜서
    S({ id: "solo", tree: "freelance", row: 0, col: 1, kind: "passive", name: "단독 산행", icon: "🎒", desc: "피해·최대 체력 상승", color: "#a0703c",
      effect: { t: "passive", mods: { dmgPct: 12, hpPct: 10 } }, up: [{ mods: { dmgPct: 22, hpPct: 18 } }, { mods: { dmgPct: 34, hpPct: 28 } }] }),
    S({ id: "bearspirit", tree: "freelance", row: 1, col: 0, pre: ["solo"], kind: "active", name: "반달곰 기세", icon: "🐻", desc: "20초 동안 피해·방어 크게 상승, 체력 회복", motion: "raise", dur: 0.7, hitAt: 0.35, cd: 40, color: "#3a2a20",
      effect: { t: "buff", dur: 20, mods: { dmgPct: 45, armor: 40, hpPct: 20 }, heal: 0.3 }, up: [{ mods: { dmgPct: 65, armor: 55, hpPct: 30 } }, { dur: 26, mods: { dmgPct: 90, armor: 75, hpPct: 40 } }] }),
    S({ id: "summit", tree: "freelance", row: 2, col: 2, pre: ["solo"], kind: "active", name: "정상 정복", icon: "⛰️", desc: "높이 뛰어올라 내리꽂아 넓게 기절", motion: "leap", dur: 0.75, hitAt: 0.75, cost: 25, cd: 6, color: "#f0d9a8",
      effect: { t: "leap", max: 16, radius: 5, dmg: [60, 80], stun: 1.6, knock: 2 }, up: [{ radius: 6 }, { radius: 7, stun: 2.2 }] }),
    S({ id: "bivouac", tree: "freelance", row: 3, col: 1, pre: ["bearspirit", "summit"], kind: "active", name: "비박", icon: "⛺", desc: "체력 40% 회복하고 10초 동안 계속 회복", motion: "heal", dur: 0.8, hitAt: 0.45, cost: 30, cd: 30, color: "#7fe0a0",
      effect: { t: "heal", pct: 0.4, hot: 0.04, dur: 10 }, up: [{ pct: 0.5, hot: 0.05 }, { pct: 0.65, hot: 0.07 }] }),
    S({ id: "avalanche", tree: "freelance", row: 4, col: 1, pre: ["bivouac"], kind: "active", name: "눈사태", icon: "🏔️", desc: "앞쪽으로 쏟아지는 눈: 모두 휩쓸어 날림", motion: "slam", dur: 1.0, hitAt: 0.55, cost: 55, cd: 10, color: "#f4f8ff",
      effect: { t: "projectile", speed: 18, range: 18, radius: 3.2, dmg: [150, 200], pierce: 99, knock: 3, slow: 0.5, slowDur: 4, shape: "ball" }, up: [{ radius: 4 }, { radius: 5, stun: 1.2 }] }),
    // ---- 각성: 인솔자
    S({ id: "flag", tree: "leader", row: 0, col: 1, kind: "active", name: "인솔 깃발", icon: "🚩", desc: "20초 동안 나와 동료의 피해·이동 속도 상승", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 30, color: "#d84a3a",
      effect: { t: "buff", dur: 20, mods: { dmgPct: 25, speedPct: 15 } }, up: [{ mods: { dmgPct: 35, speedPct: 20 } }, { dur: 26, mods: { dmgPct: 50, speedPct: 25 } }] }),
    S({ id: "headcount", tree: "leader", row: 1, col: 2, pre: ["flag"], kind: "active", name: "인원 점검", icon: "🧑‍🤝‍🧑", desc: "일행 셋이 30초 동안 함께 싸움", motion: "raise", dur: 0.7, hitAt: 0.4, cost: 35, cd: 30, color: "#5fa0d0",
      effect: { t: "summon", count: 3, dur: 30, hp: 110, dmg: [12, 16], look: "trekker" }, up: [{ count: 4 }, { count: 5, dur: 40 }] }),
    S({ id: "whistle", tree: "leader", row: 2, col: 0, pre: ["flag"], kind: "active", name: "호루라기", icon: "📯", desc: "삑! 둘레 적 기절", motion: "raise", dur: 0.45, hitAt: 0.22, cost: 20, cd: 5, color: "#f2c230",
      effect: { t: "area", at: "self", radius: 6, dmg: [16, 22], stun: 1.5 }, up: [{ radius: 7.5 }, { radius: 9, stun: 2.2 }] }),
    S({ id: "restbreak", tree: "leader", row: 3, col: 1, pre: ["headcount", "whistle"], kind: "active", name: "쉬어 가기", icon: "🍙", desc: "체력 35% 회복, 12초 동안 체력 재생", motion: "heal", dur: 0.7, hitAt: 0.4, cost: 25, cd: 20, color: "#7fe0a0",
      effect: { t: "heal", pct: 0.35, hot: 0.03, dur: 12 }, up: [{ pct: 0.45, hot: 0.04 }, { pct: 0.6, hot: 0.06 }] }),
    S({ id: "basecamp", tree: "leader", row: 4, col: 1, pre: ["restbreak"], kind: "active", name: "베이스캠프", icon: "🏕️", desc: "내 발밑에 넓은 베이스캠프: 적은 계속 피해, 나는 회복", motion: "slam", dur: 0.9, hitAt: 0.5, cost: 50, cd: 25, color: "#e8892a",
      effect: { t: "zone", at: "self", radius: 7, dur: 12, tick: 0.5, dmg: [20, 26], heal: 0.015, slow: 0.3, slowDur: 1 }, up: [{ radius: 8.5 }, { radius: 10, dur: 16 }] }),
  ],
};
