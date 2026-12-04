import type { ClassSkills, SkillDef } from "../types";

/** 학생 (어쌔신) — 공통: 태권도 · 체육 대회 / 각성: 대학생 · 재수생 */
const S = (o: Omit<SkillDef, "cls">): SkillDef => ({ ...o, cls: "student" });

export const STUDENT: ClassSkills = {
  basic: {
    name: "정권 지르기",
    icon: "👊",
    desc: "빠른 주먹 두 번. 맞히면 기합이 참",
    motion: "punch",
    dur: 0.45,
    hitAt: 0.15,
    effect: { t: "melee", range: 1.6, arc: 50, dmg: [5, 7], hits: 2 },
    color: "#f4ecdf",
    weapon: "none",
  },
  resource: { name: "기합", color: "#e8c22a", max: 100, start: 0, onHit: 6, onKill: 6, combat: 0, move: -10, idle: -10, hint: "때릴수록 빨리 차고, 싸움이 끝나면 금방 빠짐" },
  trees: [
    { id: "tkd", name: "태권도", tiers: [1, 6, 12, 18, 24] },
    { id: "sportsday", name: "체육 대회", tiers: [1, 6, 12, 18, 24] },
    { id: "college", name: "대학생", awakening: "대학생", tiers: [15, 18, 21, 24, 30] },
    { id: "retake", name: "재수생", awakening: "재수생", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["roundkick", "flykick", "dodgeball", "relay", "frontkick"],
  skills: [
    // ---- 태권도
    S({ id: "frontkick", tree: "tkd", row: 0, col: 1, kind: "active", name: "앞차기", icon: "🦵", desc: "앞으로 강하게 차서 밀어냄", motion: "kick", dur: 0.5, hitAt: 0.25, cost: 10, color: "#f4ecdf",
      effect: { t: "melee", range: 2.2, arc: 40, dmg: [18, 24], knock: 1.5 }, up: [{ knock: 2 }, { knock: 2.6, stun: 0.6 }] }),
    S({ id: "roundkick", tree: "tkd", row: 1, col: 0, pre: ["frontkick"], kind: "active", name: "돌려차기", icon: "🌪️", desc: "한 바퀴 돌며 둘레 모두를 참", motion: "spin", dur: 0.55, hitAt: 0.3, cost: 15, color: "#f2c230",
      effect: { t: "area", at: "self", radius: 2.6, dmg: [20, 26], knock: 1 }, up: [{ radius: 3.1 }, { radius: 3.6, stun: 0.5 }] }),
    S({ id: "axekick", tree: "tkd", row: 1, col: 2, pre: ["frontkick"], kind: "active", name: "내려찍기", icon: "⬇️", desc: "다리를 높이 들어 내려찍어 기절", motion: "kick", dur: 0.65, hitAt: 0.4, cost: 18, color: "#c8433a",
      effect: { t: "melee", range: 2.4, arc: 35, dmg: [30, 38], stun: 1.2 }, up: [{ stun: 1.6 }, { stun: 2.0, arc: 55 }] }),
    S({ id: "flykick", tree: "tkd", row: 2, col: 1, pre: ["roundkick", "axekick"], kind: "active", name: "날아차기", icon: "🦶", desc: "커서 쪽으로 날아가며 길 위의 적을 참", motion: "dash", dur: 0.4, hitAt: 0.4, cost: 16, cd: 2, color: "#f4ecdf",
      effect: { t: "dash", max: 11, width: 2, dmg: [26, 34], knock: 1.5 }, up: [{ max: 14 }, { max: 17, stun: 0.8 }] }),
    S({ id: "breaking", tree: "tkd", row: 4, col: 1, pre: ["flykick"], kind: "active", name: "격파", icon: "🧱", desc: "기합을 모아 앞쪽을 산산이 부숨", motion: "punch", dur: 0.85, hitAt: 0.55, cost: 45, cd: 4, color: "#ff7a3a", syn: [{ from: "frontkick", pct: 6 }, { from: "axekick", pct: 6 }],
      effect: { t: "melee", range: 3.4, arc: 70, dmg: [100, 130], stun: 1.5, knock: 3 }, up: [{ range: 4 }, { range: 4.8, arc: 100 }] }),
    // ---- 체육 대회
    S({ id: "dodgeball", tree: "sportsday", row: 0, col: 1, kind: "active", name: "피구공", icon: "🏐", desc: "맞힌 공이 다른 적에게 튕김", motion: "throw", dur: 0.45, hitAt: 0.22, cost: 10, color: "#e86a2a",
      effect: { t: "chain", range: 14, jumps: 2, jumpRange: 6, dmg: [16, 22] }, up: [{ jumps: 3 }, { jumps: 5, stun: 0.4 }] }),
    S({ id: "relay", tree: "sportsday", row: 1, col: 0, pre: ["dodgeball"], kind: "active", name: "계주 바통", icon: "🏃", desc: "10초 동안 이동 속도 크게 상승", motion: "raise", dur: 0.4, hitAt: 0.2, cost: 10, cd: 14, color: "#5fd0ff",
      effect: { t: "buff", dur: 10, mods: { speedPct: 35, hastePct: 10 } }, up: [{ mods: { speedPct: 45, hastePct: 15 } }, { dur: 14, mods: { speedPct: 60, hastePct: 20 } }] }),
    S({ id: "longjump", tree: "sportsday", row: 1, col: 2, pre: ["dodgeball"], kind: "active", name: "멀리뛰기", icon: "🤸", desc: "멀리 뛰어 착지 둘레 피해", motion: "leap", dur: 0.55, hitAt: 0.55, cd: 5, color: "#f0d9a8",
      effect: { t: "leap", max: 15, radius: 2.6, dmg: [16, 22], stun: 0.6 }, up: [{ max: 18, cd: 4 }, { max: 22, cd: 3 }] }),
    S({ id: "tugofwar", tree: "sportsday", row: 3, col: 1, pre: ["longjump", "relay"], kind: "active", name: "줄다리기", icon: "🪢", desc: "둘레 적을 내 쪽으로 끌어당기고 느리게", motion: "raise", dur: 0.6, hitAt: 0.35, cost: 20, cd: 6, color: "#a0703c",
      effect: { t: "area", at: "self", radius: 8, dmg: [12, 16], knock: -4, slow: 0.5, slowDur: 3 }, up: [{ radius: 10 }, { radius: 12, stun: 0.8 }] }),
    S({ id: "cheer", tree: "sportsday", row: 4, col: 1, pre: ["tugofwar"], kind: "active", name: "응원전", icon: "📣", desc: "15초 동안 피해·치명타 상승, 기합 가득", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 35, color: "#e86a2a",
      effect: { t: "buff", dur: 15, mods: { dmgPct: 35, critPct: 15 }, res: 100 }, up: [{ mods: { dmgPct: 50, critPct: 20 } }, { dur: 20, mods: { dmgPct: 70, critPct: 28 } }] }),
    // ---- 각성: 대학생
    S({ id: "bestie", tree: "college", row: 0, col: 1, kind: "active", name: "단짝 친구", icon: "🧑‍🤝‍🧑", desc: "든든한 친구가 30초 동안 함께 싸움", motion: "raise", dur: 0.6, hitAt: 0.35, cost: 30, cd: 25, color: "#5fd0ff",
      effect: { t: "summon", count: 1, dur: 30, hp: 160, dmg: [18, 24], look: "friend" }, up: [{ count: 2 }, { count: 2, dur: 45, hp: 240 }] }),
    S({ id: "campfire", tree: "college", row: 1, col: 0, pre: ["bestie"], kind: "active", name: "MT 캠프파이어", icon: "🔥", desc: "커서 쪽에 불 장판", motion: "throw", dur: 0.5, hitAt: 0.28, cost: 22, cd: 2, color: "#ff7a3a",
      effect: { t: "zone", at: "target", range: 12, radius: 3, dur: 6, tick: 0.5, dmg: [10, 14] }, up: [{ radius: 3.8 }, { radius: 4.6, dur: 9 }] }),
    S({ id: "allnighter", tree: "college", row: 2, col: 2, pre: ["bestie"], kind: "passive", name: "밤샘 과제", icon: "💻", desc: "동작 속도·기합 회복 상승", color: "#6a4c93",
      effect: { t: "passive", mods: { hastePct: 10, resRegenPct: 20 } }, up: [{ mods: { hastePct: 16, resRegenPct: 35 } }, { mods: { hastePct: 24, resRegenPct: 50 } }] }),
    S({ id: "festival", tree: "college", row: 3, col: 1, pre: ["campfire", "allnighter"], kind: "active", name: "축제 불꽃놀이", icon: "🎆", desc: "잠깐 뒤 커서 쪽 넓게 터지는 불꽃", motion: "point", dur: 0.6, hitAt: 0.35, cost: 35, cd: 4, color: "#ff8ad8",
      effect: { t: "area", at: "target", range: 15, radius: 5, dmg: [70, 90], delay: 0.6, dot: 10, dotDur: 3 }, up: [{ radius: 6 }, { radius: 7.2, stun: 1 }] }),
    S({ id: "club", tree: "college", row: 4, col: 1, pre: ["festival"], kind: "active", name: "동아리 총출동", icon: "🎸", desc: "동아리원 넷이 30초 동안 함께 싸움", motion: "raise", dur: 0.8, hitAt: 0.45, cost: 60, cd: 60, color: "#5fd0ff",
      effect: { t: "summon", count: 4, dur: 30, hp: 120, dmg: [16, 22], look: "friend" }, up: [{ count: 5 }, { count: 6, dur: 40 }] }),
    // ---- 각성: 재수생
    S({ id: "studyroom", tree: "retake", row: 0, col: 1, kind: "passive", name: "독서실 정진", icon: "📖", desc: "피해·치명타 상승", color: "#5f9fe8",
      effect: { t: "passive", mods: { dmgPct: 12, critPct: 5 } }, up: [{ mods: { dmgPct: 22, critPct: 9 } }, { mods: { dmgPct: 34, critPct: 14 } }] }),
    S({ id: "mocktest", tree: "retake", row: 1, col: 2, pre: ["studyroom"], kind: "active", name: "모의고사", icon: "📝", desc: "커서 쪽 적들을 기절", motion: "point", dur: 0.5, hitAt: 0.3, cost: 20, cd: 4, color: "#f2c230",
      effect: { t: "area", at: "target", range: 13, radius: 4, dmg: [24, 30], stun: 1.6 }, up: [{ stun: 2.1 }, { stun: 2.6, radius: 5 }] }),
    S({ id: "wrongnote", tree: "retake", row: 2, col: 0, pre: ["studyroom"], kind: "active", name: "오답 노트 함정", icon: "📓", desc: "커서 쪽에 함정 장판: 크게 느려지고 계속 피해", motion: "throw", dur: 0.45, hitAt: 0.25, cost: 18, cd: 2, color: "#c8433a",
      effect: { t: "zone", at: "target", range: 12, radius: 3.2, dur: 8, tick: 0.5, dmg: [10, 13], slow: 0.65, slowDur: 1 }, up: [{ radius: 4 }, { radius: 4.8, dur: 11 }] }),
    S({ id: "dday", tree: "retake", row: 3, col: 1, pre: ["mocktest", "wrongnote"], kind: "active", name: "수능 D-100", icon: "⏳", desc: "15초 동안 치명타·피해 크게 상승", motion: "raise", dur: 0.5, hitAt: 0.25, cd: 40, color: "#e8c22a",
      effect: { t: "buff", dur: 15, mods: { critPct: 30, dmgPct: 30 } }, up: [{ mods: { critPct: 40, dmgPct: 45 } }, { dur: 20, mods: { critPct: 50, dmgPct: 65 } }] }),
    S({ id: "csat", tree: "retake", row: 4, col: 1, pre: ["dday"], kind: "active", name: "수능 대박", icon: "💯", desc: "모든 것을 꿰뚫는 거대한 기합탄", motion: "punch", dur: 0.8, hitAt: 0.45, cost: 55, cd: 6, color: "#ffe28a",
      effect: { t: "projectile", speed: 28, range: 22, radius: 1.6, dmg: [140, 180], pierce: 99, knock: 2, shape: "ball" }, up: [{ radius: 2 }, { radius: 2.6, stun: 1 }] }),
  ],
};
