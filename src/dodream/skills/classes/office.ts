import type { ClassSkills, SkillDef } from "../types";

/** 회사원 (바바리안) — 공통: 업무 · 사회생활 / 각성: 야근 · 회식 */
const S = (o: Omit<SkillDef, "cls">): SkillDef => ({ ...o, cls: "office" });

export const OFFICE: ClassSkills = {
  basic: {
    name: "가방 휘두르기",
    icon: "💼",
    desc: "노트북 가방으로 앞을 후려침. 맞히면 열정이 참",
    motion: "swing",
    dur: 0.62,
    hitAt: 0.3,
    effect: { t: "melee", range: 1.75, arc: 65, dmg: [9, 13], knock: 0.45 },
    color: "#e8e2cc",
    weapon: "bag",
  },
  resource: { name: "열정", color: "#e8892a", max: 100, start: 0, onHit: 8, onKill: 4, combat: 0, move: -4, idle: -4, hint: "때릴수록 차오르고, 싸움이 끝나면 식음" },
  trees: [
    { id: "work", name: "업무", tiers: [1, 6, 12, 18, 24] },
    { id: "social", name: "사회생활", tiers: [1, 6, 12, 18, 24] },
    { id: "overtime", name: "야근", awakening: "야근", tiers: [15, 18, 21, 24, 30] },
    { id: "dinner", name: "회식", awakening: "회식", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["stamp", "leap", "shout", "whirl", "report"],
  skills: [
    // ---- 업무
    S({ id: "stamp", tree: "work", row: 0, col: 1, kind: "active", name: "결재 도장 쾅", icon: "㊞", desc: "커다란 도장을 내려찍어 앞쪽 적에게 큰 피해와 기절", motion: "slam", dur: 0.78, hitAt: 0.45, cost: 30, color: "#c8433a",
      effect: { t: "melee", range: 3.2, arc: 55, dmg: [30, 42], stun: 0.7, knock: 0.9 }, up: [{ stun: 1.0 }, { stun: 1.3, range: 3.8, arc: 70 }] }),
    S({ id: "leap", tree: "work", row: 1, col: 0, pre: ["stamp"], kind: "active", name: "출근길 점프", icon: "🏃", desc: "커서 쪽으로 뛰어올라 착지 둘레에 피해와 기절. 먼 길을 빨리", motion: "leap", dur: 0.62, hitAt: 0.62, cd: 6, color: "#f0d9a8",
      effect: { t: "leap", max: 13, radius: 3, dmg: [14, 20], stun: 1.0, knock: 1.2 }, up: [{ max: 16, cd: 5 }, { max: 20, radius: 4, cd: 4 }] }),
    S({ id: "stapler", tree: "work", row: 1, col: 2, pre: ["stamp"], kind: "active", name: "스테이플러 연타", icon: "📎", desc: "앞쪽 좁은 곳을 세 번 연달아 찍음", motion: "punch", dur: 0.7, hitAt: 0.2, cost: 12, color: "#9aa6b8",
      effect: { t: "melee", range: 2.0, arc: 35, dmg: [8, 11], hits: 3 }, up: [{ hits: 4 }, { hits: 5, arc: 50 }] }),
    S({ id: "report", tree: "work", row: 2, col: 1, pre: ["stapler", "stamp"], kind: "active", name: "보고서 투척", icon: "📄", desc: "두꺼운 보고서 세 부를 부채꼴로 던짐", motion: "throw", dur: 0.55, hitAt: 0.3, cost: 18, color: "#f4ecdf",
      effect: { t: "projectile", speed: 22, range: 16, radius: 0.6, dmg: [16, 22], count: 3, spread: 30, shape: "card" }, up: [{ count: 5, spread: 45 }, { count: 7, spread: 60, pierce: 2 }] }),
    S({ id: "quake", tree: "work", row: 4, col: 1, pre: ["report", "leap"], kind: "active", name: "책상 엎기", icon: "🪑", desc: "책상을 엎어 둘레 모든 적을 날려 보냄", motion: "slam", dur: 0.9, hitAt: 0.55, cost: 50, cd: 4, color: "#a0703c",
      effect: { t: "area", at: "self", radius: 4.5, dmg: [55, 75], knock: 2.5, stun: 1.2 }, up: [{ radius: 5.5 }, { radius: 6.5, stun: 1.8 }] }),
    // ---- 사회생활
    S({ id: "shout", tree: "social", row: 0, col: 1, kind: "active", name: "회식 함성 '건배!'", icon: "🍻", desc: "8초 동안 주는 피해 +40%, 체력 15% 회복, 열정 +25", motion: "raise", dur: 0.7, hitAt: 0.3, cd: 18, color: "#f2c230",
      effect: { t: "buff", dur: 8, mods: { dmgPct: 40 }, heal: 0.15, res: 25 }, up: [{ dur: 10, mods: { dmgPct: 55 } }, { dur: 12, mods: { dmgPct: 70, hastePct: 15 } }] }),
    S({ id: "coffee", tree: "social", row: 1, col: 0, pre: ["shout"], kind: "passive", name: "아메리카노 수혈", icon: "☕", desc: "이동 속도와 동작 속도가 빨라짐", color: "#6b4a32",
      effect: { t: "passive", mods: { speedPct: 6, hastePct: 6 } }, up: [{ mods: { speedPct: 10, hastePct: 10 } }, { mods: { speedPct: 15, hastePct: 15 } }] }),
    S({ id: "network", tree: "social", row: 2, col: 2, pre: ["shout"], kind: "passive", name: "인맥 관리", icon: "🤝", desc: "최대 체력과 방어가 오름", color: "#5fa0d0",
      effect: { t: "passive", mods: { hpPct: 10, armor: 8 } }, up: [{ mods: { hpPct: 18, armor: 14 } }, { mods: { hpPct: 28, armor: 22 } }] }),
    S({ id: "scold", tree: "social", row: 3, col: 1, pre: ["network", "coffee"], kind: "active", name: "부장님 호통", icon: "📢", desc: "둘레 적을 얼어붙게(기절) 하고 느리게 함", motion: "raise", dur: 0.6, hitAt: 0.35, cost: 25, cd: 8, color: "#d84a3a",
      effect: { t: "area", at: "self", radius: 6, dmg: [6, 10], stun: 1.5, slow: 0.4, slowDur: 4 }, up: [{ stun: 2.0 }, { stun: 2.5, radius: 8 }] }),
    S({ id: "bonus", tree: "social", row: 4, col: 1, pre: ["scold"], kind: "active", name: "성과급", icon: "💰", desc: "15초 동안 피해·치명타·동작 속도 크게 상승", motion: "raise", dur: 0.7, hitAt: 0.35, cd: 45, color: "#f2c230",
      effect: { t: "buff", dur: 15, mods: { dmgPct: 40, critPct: 15, hastePct: 20 }, res: 50 }, up: [{ dur: 18, mods: { dmgPct: 60, critPct: 20, hastePct: 25 } }, { dur: 22, mods: { dmgPct: 80, critPct: 30, hastePct: 30 } }] }),
    // ---- 각성: 야근
    S({ id: "whirl", tree: "overtime", row: 0, col: 1, kind: "active", name: "야근 회오리", icon: "🌀", desc: "누르는 동안 열정을 쓰며 빙글빙글 돌며 이동, 둘레를 계속 때림", motion: "spin", cost: 14, color: "#e8f4ff",
      effect: { t: "channel", radius: 2.3, tick: 0.25, dmg: [5, 8], move: 0.55, knock: 0.15 }, up: [{ radius: 2.8 }, { radius: 3.3, move: 0.75 }] }),
    S({ id: "caffeine", tree: "overtime", row: 1, col: 0, pre: ["whirl"], kind: "passive", name: "카페인 과다", icon: "🥤", desc: "동작 속도·치명타 상승", color: "#6b4a32",
      effect: { t: "passive", mods: { hastePct: 8, critPct: 5 } }, up: [{ mods: { hastePct: 14, critPct: 8 } }, { mods: { hastePct: 20, critPct: 12 } }] }),
    S({ id: "allnight", tree: "overtime", row: 2, col: 2, pre: ["whirl"], kind: "active", name: "밤샘", icon: "🌙", desc: "12초 동안 준 피해의 일부를 체력으로, 체력 재생", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 25, color: "#6a4c93",
      effect: { t: "buff", dur: 12, mods: { lifeSteal: 8, regen: 3 } }, up: [{ mods: { lifeSteal: 12, regen: 5 } }, { dur: 16, mods: { lifeSteal: 16, regen: 8 } }] }),
    S({ id: "extend", tree: "overtime", row: 3, col: 1, pre: ["allnight", "caffeine"], kind: "passive", name: "연장 근무", icon: "⏰", desc: "열정 소모 감소, 주는 피해 상승", color: "#e8892a",
      effect: { t: "passive", mods: { costPct: 15, dmgPct: 10 } }, up: [{ mods: { costPct: 25, dmgPct: 18 } }, { mods: { costPct: 35, dmgPct: 28 } }] }),
    S({ id: "burnout", tree: "overtime", row: 4, col: 1, pre: ["extend"], kind: "active", name: "번아웃 폭발", icon: "🔥", desc: "쌓인 피로를 한꺼번에 터뜨려 둘레를 불태움", motion: "slam", dur: 1.0, hitAt: 0.6, cost: 70, cd: 10, color: "#ff6a2a",
      effect: { t: "area", at: "self", radius: 6, dmg: [110, 150], knock: 3, dot: 12, dotDur: 4 }, up: [{ radius: 7 }, { radius: 8.5, dot: 20 }] }),
    // ---- 각성: 회식
    S({ id: "oneshot", tree: "dinner", row: 0, col: 1, kind: "active", name: "잔 돌리기", icon: "🥃", desc: "술잔이 적에서 적으로 돌며 맞힘", motion: "throw", dur: 0.5, hitAt: 0.28, cost: 20, color: "#f2c230",
      effect: { t: "chain", range: 12, jumps: 3, jumpRange: 6, dmg: [22, 30] }, up: [{ jumps: 5 }, { jumps: 7, stun: 0.5 }] }),
    S({ id: "karaoke", tree: "dinner", row: 1, col: 2, pre: ["oneshot"], kind: "active", name: "노래방 마이크", icon: "🎤", desc: "커서 쪽에 고음을 질러 범위 피해와 기절", motion: "point", dur: 0.6, hitAt: 0.35, cost: 25, color: "#e07a9a",
      effect: { t: "area", at: "target", range: 12, radius: 3.5, dmg: [30, 40], stun: 1.0, delay: 0.2 }, up: [{ radius: 4.5 }, { radius: 5.5, stun: 1.6 }] }),
    S({ id: "round2", tree: "dinner", row: 2, col: 0, pre: ["oneshot"], kind: "active", name: "2차 가자!", icon: "🧑‍💼", desc: "동료 둘을 불러 20초 동안 함께 싸움", motion: "raise", dur: 0.7, hitAt: 0.4, cost: 40, cd: 30, color: "#5fa0d0",
      effect: { t: "summon", count: 2, dur: 20, hp: 80, dmg: [8, 12], look: "coworker" }, up: [{ count: 3 }, { count: 4, dur: 25 }] }),
    S({ id: "hangover", tree: "dinner", row: 3, col: 1, pre: ["karaoke", "round2"], kind: "passive", name: "숙취 내성", icon: "🍜", desc: "방어·체력 재생 상승", color: "#c8433a",
      effect: { t: "passive", mods: { armor: 10, regen: 1 } }, up: [{ mods: { armor: 18, regen: 2 } }, { mods: { armor: 28, regen: 3.5 } }] }),
    S({ id: "corpcard", tree: "dinner", row: 4, col: 1, pre: ["hangover"], kind: "active", name: "부장님 법인카드", icon: "💳", desc: "20초 동안 피해 크게 상승, 열정 가득, 동료 회복", motion: "raise", dur: 0.8, hitAt: 0.4, cd: 60, color: "#f2c230",
      effect: { t: "buff", dur: 20, mods: { dmgPct: 70, speedPct: 15 }, heal: 0.3, res: 100 }, up: [{ mods: { dmgPct: 90, speedPct: 20 } }, { dur: 26, mods: { dmgPct: 120, speedPct: 25 } }] }),
  ],
};
