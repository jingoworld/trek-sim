import type { ClassSkills, SkillDef } from "../types";

/** 학생 (어쌔신) — 기본: 태권도·체육 대회 통합 / 각성: 대학생 · 재수생 */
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
    { id: "tkd", name: "체육 시간", tiers: [1, 6, 12, 18, 24] },
    { id: "college", name: "대학생", awakening: "대학생", tiers: [15, 18, 21, 24, 30] },
    { id: "retake", name: "재수생", awakening: "재수생", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["frontkick", "roundkick", "flykick", "cheer", "breaking"],
  skills: [
    // ---- 기본: 체육 시간
    S({ id: "frontkick", tree: "tkd", row: 0, col: 1, kind: "active", name: "앞차기", icon: "🦵", desc: "앞으로 강하게 차서 밀어냄", motion: "kick", dur: 0.5, hitAt: 0.25, cost: 10, color: "#f4ecdf",
      effect: { t: "melee", range: 2.2, arc: 40, dmg: [18, 24], knock: 1.5 }, up: [{ knock: 2 }, { knock: 2.6, stun: 0.6 }] }),
    S({ id: "roundkick", tree: "tkd", row: 1, col: 0, pre: ["frontkick"], kind: "active", name: "돌려차기", icon: "🌪️", desc: "한 바퀴 돌며 둘레 모두를 참", motion: "spin", dur: 0.55, hitAt: 0.3, cost: 15, color: "#f2c230",
      effect: { t: "area", at: "self", radius: 2.6, dmg: [20, 26], knock: 1 }, up: [{ radius: 3.1 }, { radius: 3.6, stun: 0.5 }] }),
    S({ id: "poomsae", tree: "tkd", row: 1, col: 2, pre: ["frontkick"], kind: "passive", name: "품새 수련", icon: "🥋", desc: "주는 피해·방어 상승", color: "#f4ecdf",
      effect: { t: "passive", mods: { dmgPct: 8, armor: 6 } }, up: [{ mods: { dmgPct: 15, armor: 12 } }, { mods: { dmgPct: 24, armor: 18 } }] }),
    S({ id: "flykick", tree: "tkd", row: 2, col: 1, pre: ["roundkick", "poomsae"], kind: "active", name: "날아차기", icon: "🦶", desc: "커서 쪽으로 날아가며 길 위의 적을 참", motion: "dash", dur: 0.4, hitAt: 0.4, cost: 16, cd: 2, color: "#f4ecdf",
      effect: { t: "dash", max: 11, width: 2, dmg: [26, 34], knock: 1.5 }, up: [{ max: 14 }, { max: 17, stun: 0.8 }] }),
    S({ id: "cheer", tree: "tkd", row: 3, col: 0, pre: ["flykick"], kind: "active", name: "응원전", icon: "📣", desc: "15초 동안 피해·치명타 상승, 기합 가득", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 35, color: "#e86a2a",
      effect: { t: "buff", dur: 15, mods: { dmgPct: 35, critPct: 15 }, res: 100 }, up: [{ mods: { dmgPct: 50, critPct: 20 } }, { dur: 20, mods: { dmgPct: 70, critPct: 28 } }] }),
    S({ id: "relay", tree: "tkd", row: 3, col: 2, pre: ["flykick"], kind: "passive", name: "계주 선수", icon: "🏃", desc: "이동 속도·동작 속도 상승", color: "#5fd0ff",
      effect: { t: "passive", mods: { speedPct: 8, hastePct: 5 } }, up: [{ mods: { speedPct: 13, hastePct: 9 } }, { mods: { speedPct: 18, hastePct: 14 } }] }),
    S({ id: "breaking", tree: "tkd", row: 4, col: 1, pre: ["cheer", "relay"], kind: "active", name: "격파", icon: "🧱", desc: "기합을 모아 앞쪽을 산산이 부숨", motion: "punch", dur: 0.85, hitAt: 0.55, cost: 45, cd: 4, color: "#ff7a3a", syn: [{ from: "frontkick", pct: 6 }, { from: "roundkick", pct: 6 }],
      effect: { t: "melee", range: 3.4, arc: 70, dmg: [100, 130], stun: 1.5, knock: 3 }, up: [{ range: 4 }, { range: 4.8, arc: 100 }] }),
    // ---- 각성: college
    S({ id: "campfire", tree: "college", row: 0, col: 1, kind: "active", name: "MT 캠프파이어", icon: "🔥", desc: "커서 쪽에 불 장판", motion: "throw", dur: 0.5, hitAt: 0.28, cost: 22, cd: 2, color: "#ff7a3a",
      effect: { t: "zone", at: "target", range: 12, radius: 3, dur: 6, tick: 0.5, dmg: [10, 14] }, up: [{ radius: 3.8 }, { radius: 4.6, dur: 9 }] }),
    S({ id: "allnighter", tree: "college", row: 1, col: 0, pre: ["campfire"], kind: "passive", name: "밤샘 과제", icon: "💻", desc: "동작 속도·기합 회복 상승", color: "#6a4c93",
      effect: { t: "passive", mods: { hastePct: 10, resRegenPct: 20 } }, up: [{ mods: { hastePct: 16, resRegenPct: 35 } }, { mods: { hastePct: 24, resRegenPct: 50 } }] }),
    S({ id: "festival", tree: "college", row: 1, col: 2, pre: ["campfire"], kind: "active", name: "축제 불꽃놀이", icon: "🎆", desc: "잠깐 뒤 커서 쪽 넓게 터지는 불꽃", motion: "point", dur: 0.6, hitAt: 0.35, cost: 35, cd: 4, color: "#ff8ad8",
      effect: { t: "area", at: "target", range: 15, radius: 5, dmg: [70, 90], delay: 0.6, dot: 10, dotDur: 3 }, up: [{ radius: 6 }, { radius: 7.2, stun: 1 }] }),
    S({ id: "freshman", tree: "college", row: 3, col: 1, pre: ["allnighter", "festival"], kind: "passive", name: "새내기 패기", icon: "🌱", desc: "최대 체력·이동 속도 상승", color: "#7fd07f",
      effect: { t: "passive", mods: { hpPct: 10, speedPct: 5 } }, up: [{ mods: { hpPct: 18, speedPct: 8 } }, { mods: { hpPct: 28, speedPct: 12 } }] }),
    S({ id: "club", tree: "college", row: 4, col: 1, pre: ["freshman"], kind: "active", name: "동아리 총출동", icon: "🎸", desc: "동아리원 넷이 30초 동안 함께 싸움", motion: "raise", dur: 0.8, hitAt: 0.45, cost: 60, cd: 60, color: "#5fd0ff",
      effect: { t: "summon", count: 4, dur: 30, hp: 120, dmg: [16, 22], look: "friend" }, up: [{ count: 5 }, { count: 6, dur: 40 }] }),
    // ---- 각성: retake
    S({ id: "mocktest", tree: "retake", row: 0, col: 1, kind: "active", name: "모의고사", icon: "📝", desc: "커서 쪽 적들을 기절", motion: "point", dur: 0.5, hitAt: 0.3, cost: 20, cd: 4, color: "#f2c230",
      effect: { t: "area", at: "target", range: 13, radius: 4, dmg: [24, 30], stun: 1.6 }, up: [{ stun: 2.1 }, { stun: 2.6, radius: 5 }] }),
    S({ id: "studyroom", tree: "retake", row: 1, col: 0, pre: ["mocktest"], kind: "passive", name: "독서실 정진", icon: "📖", desc: "피해·치명타 상승", color: "#5f9fe8",
      effect: { t: "passive", mods: { dmgPct: 12, critPct: 5 } }, up: [{ mods: { dmgPct: 22, critPct: 9 } }, { mods: { dmgPct: 34, critPct: 14 } }] }),
    S({ id: "wrongnote", tree: "retake", row: 1, col: 2, pre: ["mocktest"], kind: "active", name: "오답 노트 함정", icon: "📓", desc: "커서 쪽에 함정 장판: 크게 느려지고 계속 피해", motion: "throw", dur: 0.45, hitAt: 0.25, cost: 18, cd: 2, color: "#c8433a",
      effect: { t: "zone", at: "target", range: 12, radius: 3.2, dur: 8, tick: 0.5, dmg: [10, 13], slow: 0.65, slowDur: 1 }, up: [{ radius: 4 }, { radius: 4.8, dur: 11 }] }),
    S({ id: "dday", tree: "retake", row: 3, col: 1, pre: ["studyroom", "wrongnote"], kind: "passive", name: "수능 D-100", icon: "⏳", desc: "치명타 확률·주는 피해 상승", color: "#e8c22a",
      effect: { t: "passive", mods: { critPct: 5, dmgPct: 8 } }, up: [{ mods: { critPct: 8, dmgPct: 15 } }, { mods: { critPct: 12, dmgPct: 24 } }] }),
    S({ id: "csat", tree: "retake", row: 4, col: 1, pre: ["dday"], kind: "active", name: "수능 대박", icon: "💯", desc: "모든 것을 꿰뚫는 거대한 기합탄", motion: "punch", dur: 0.8, hitAt: 0.45, cost: 55, cd: 6, color: "#ffe28a",
      effect: { t: "projectile", speed: 28, range: 22, radius: 1.6, dmg: [140, 180], pierce: 99, knock: 2, shape: "ball" }, up: [{ radius: 2 }, { radius: 2.6, stun: 1 }] }),
  ],
};
