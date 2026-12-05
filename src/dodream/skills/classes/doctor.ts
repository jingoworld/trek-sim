import type { ClassSkills, SkillDef } from "../types";

/** 의사 (팔라딘) — 기본: 진료·처방 통합 / 각성: 대학병원 · 개인병원 */
const S = (o: Omit<SkillDef, "cls">): SkillDef => ({ ...o, cls: "doctor" });

export const DOCTOR: ClassSkills = {
  basic: {
    name: "왕진 가방 치기",
    icon: "🩺",
    desc: "단단한 왕진 가방으로 앞을 침",
    motion: "swing",
    dur: 0.6,
    hitAt: 0.3,
    effect: { t: "melee", range: 1.7, arc: 60, dmg: [8, 12], knock: 0.4 },
    color: "#f2f0ea",
    weapon: "medkit",
  },
  resource: { name: "침착함", color: "#7fd0c0", max: 100, start: 100, onHit: 2, onKill: 2, combat: 4, move: 8, idle: 10, hint: "늘 천천히 차오르고, 싸움 밖에서 더 빨리" },
  trees: [
    { id: "care", name: "진료", tiers: [1, 6, 12, 18, 24] },
    { id: "univ", name: "대학병원", awakening: "대학병원", tiers: [15, 18, 21, 24, 30] },
    { id: "clinic", name: "개인병원", awakening: "개인병원", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["listen", "inject", "defib", "vitamin", "surgery"],
  skills: [
    // ---- 기본: 진료
    S({ id: "listen", tree: "care", row: 0, col: 1, kind: "active", name: "청진", icon: "🩺", desc: "약점을 짚어 강하게 치고 잠깐 기절", motion: "punch", dur: 0.6, hitAt: 0.3, cost: 10, color: "#bfe9ff",
      effect: { t: "melee", range: 2.0, arc: 45, dmg: [22, 28], stun: 0.6 }, up: [{ stun: 0.9 }, { stun: 1.2, arc: 70 }] }),
    S({ id: "inject", tree: "care", row: 1, col: 0, pre: ["listen"], kind: "active", name: "진정제 주사", icon: "💉", desc: "주사기를 던져 꿰뚫고 크게 느리게 함", motion: "throw", dur: 0.5, hitAt: 0.25, cost: 12, color: "#7fd0ff",
      effect: { t: "projectile", speed: 30, range: 16, radius: 0.5, dmg: [14, 18], pierce: 3, slow: 0.55, slowDur: 4, shape: "box" }, up: [{ pierce: 5 }, { pierce: 8, stun: 0.4 }] }),
    S({ id: "immune", tree: "care", row: 1, col: 2, pre: ["listen"], kind: "passive", name: "면역력", icon: "🛡️", desc: "방어·최대 체력 상승", color: "#7fd0c0",
      effect: { t: "passive", mods: { armor: 12, hpPct: 8 } }, up: [{ mods: { armor: 20, hpPct: 14 } }, { mods: { armor: 30, hpPct: 22 } }] }),
    S({ id: "defib", tree: "care", row: 2, col: 1, pre: ["inject", "immune"], kind: "active", name: "제세동기", icon: "⚡", desc: "'클리어!' 앞쪽에 전기 충격, 넓게 기절", motion: "slam", dur: 0.75, hitAt: 0.45, cost: 28, cd: 3, color: "#8fd0ff",
      effect: { t: "melee", range: 3.6, arc: 75, dmg: [36, 46], stun: 1.3, knock: 1.2 }, up: [{ range: 4.2 }, { range: 5, stun: 2 }] }),
    S({ id: "vitamin", tree: "care", row: 3, col: 0, pre: ["defib"], kind: "active", name: "비타민 처방", icon: "💊", desc: "15초 동안 체력 재생·동작 속도 상승", motion: "heal", dur: 0.5, hitAt: 0.3, cost: 15, cd: 15, color: "#f2c230",
      effect: { t: "buff", dur: 15, mods: { regen: 3, hastePct: 10 } }, up: [{ mods: { regen: 5, hastePct: 15 } }, { dur: 20, mods: { regen: 8, hastePct: 20 } }] }),
    S({ id: "medknow", tree: "care", row: 3, col: 2, pre: ["defib"], kind: "passive", name: "의학 지식", icon: "📖", desc: "주는 피해·치명타 상승", color: "#5f9fe8",
      effect: { t: "passive", mods: { dmgPct: 8, critPct: 3 } }, up: [{ mods: { dmgPct: 15, critPct: 5 } }, { mods: { dmgPct: 24, critPct: 8 } }] }),
    S({ id: "surgery", tree: "care", row: 4, col: 1, pre: ["vitamin", "medknow"], kind: "active", name: "응급 수술", icon: "🔪", desc: "빠르게 다섯 번 메스를 휘두름", motion: "punch", dur: 0.9, hitAt: 0.15, cost: 40, cd: 2, color: "#e8f4ff",
      effect: { t: "melee", range: 2.2, arc: 80, dmg: [24, 30], hits: 5 }, up: [{ hits: 6 }, { hits: 8, arc: 120 }] }),
    // ---- 각성: univ
    S({ id: "intern", tree: "univ", row: 0, col: 1, kind: "active", name: "인턴 호출", icon: "🧑‍⚕️", desc: "인턴 둘이 30초 동안 함께 싸움", motion: "raise", dur: 0.7, hitAt: 0.4, cost: 35, cd: 30, color: "#f2f0ea",
      effect: { t: "summon", count: 2, dur: 30, hp: 100, dmg: [10, 14], look: "intern" }, up: [{ count: 3 }, { count: 4, dur: 40 }] }),
    S({ id: "conference", tree: "univ", row: 1, col: 0, pre: ["intern"], kind: "passive", name: "학회 발표", icon: "🎤", desc: "피해·치명타 상승", color: "#5f9fe8",
      effect: { t: "passive", mods: { dmgPct: 12, critPct: 6 } }, up: [{ mods: { dmgPct: 22, critPct: 10 } }, { mods: { dmgPct: 35, critPct: 15 } }] }),
    S({ id: "xray", tree: "univ", row: 1, col: 2, pre: ["intern"], kind: "active", name: "엑스레이", icon: "🩻", desc: "모든 것을 꿰뚫는 빛줄기", motion: "point", dur: 0.55, hitAt: 0.3, cost: 26, color: "#bfe9ff",
      effect: { t: "projectile", speed: 45, range: 24, radius: 0.9, dmg: [45, 58], pierce: 99 }, up: [{ radius: 1.2 }, { radius: 1.6, slow: 0.4, slowDur: 3 }] }),
    S({ id: "emerg", tree: "univ", row: 3, col: 1, pre: ["conference", "xray"], kind: "passive", name: "응급의학", icon: "🚑", desc: "동작 속도 상승, 재사용 대기 감소", color: "#d84a3a",
      effect: { t: "passive", mods: { hastePct: 6, cdPct: 6 } }, up: [{ mods: { hastePct: 10, cdPct: 12 } }, { mods: { hastePct: 15, cdPct: 18 } }] }),
    S({ id: "codeblue", tree: "univ", row: 4, col: 1, pre: ["emerg"], kind: "active", name: "코드 블루", icon: "🚨", desc: "병원 전체 비상: 둘레 큰 피해·기절, 체력 50% 회복", motion: "raise", dur: 0.9, hitAt: 0.5, cost: 60, cd: 20, color: "#5f9fe8",
      effect: { t: "area", at: "self", radius: 7, dmg: [120, 160], stun: 2, knock: 2 }, up: [{ radius: 8.5 }, { radius: 10, stun: 3 }] }),
    // ---- 각성: clinic
    S({ id: "walkin", tree: "clinic", row: 0, col: 1, kind: "active", name: "당일 진료", icon: "🏥", desc: "빠르게 두 번 침", motion: "punch", dur: 0.45, hitAt: 0.15, cost: 8, color: "#7fd0c0",
      effect: { t: "melee", range: 2.0, arc: 55, dmg: [20, 26], hits: 2 }, up: [{ hits: 3 }, { hits: 4, arc: 80 }] }),
    S({ id: "pharmacy", tree: "clinic", row: 1, col: 0, pre: ["walkin"], kind: "passive", name: "원내 약국", icon: "💊", desc: "체력 재생·침착함 회복 상승", color: "#7fe0a0",
      effect: { t: "passive", mods: { regen: 1.5, resRegenPct: 20 } }, up: [{ mods: { regen: 2.5, resRegenPct: 35 } }, { mods: { regen: 4, resRegenPct: 50 } }] }),
    S({ id: "director", tree: "clinic", row: 1, col: 2, pre: ["walkin"], kind: "active", name: "원장님 돌진", icon: "🏃‍♂️", desc: "커서 쪽으로 돌진해 부딪힌 적을 날림", motion: "dash", dur: 0.4, hitAt: 0.4, cost: 18, cd: 3, color: "#f2c230",
      effect: { t: "dash", max: 10, width: 2, dmg: [36, 46], knock: 2.5 }, up: [{ max: 13 }, { max: 16, stun: 1 }] }),
    S({ id: "regular", tree: "clinic", row: 3, col: 1, pre: ["pharmacy", "director"], kind: "passive", name: "단골 환자", icon: "❤️", desc: "준 피해의 일부를 체력으로, 피해 상승", color: "#e07a9a",
      effect: { t: "passive", mods: { lifeSteal: 5, dmgPct: 10 } }, up: [{ mods: { lifeSteal: 8, dmgPct: 18 } }, { mods: { lifeSteal: 12, dmgPct: 28 } }] }),
    S({ id: "nightclinic", tree: "clinic", row: 4, col: 1, pre: ["regular"], kind: "active", name: "야간 응급실", icon: "🌙", desc: "밤샘 진료의 기세로 둘레 넓은 곳에 큰 피해, 적을 기절시키고 체력 회복", motion: "slam", dur: 0.9, hitAt: 0.5, cost: 55, cd: 10, color: "#6a4c93",
      effect: { t: "area", at: "self", radius: 6, dmg: [130, 170], stun: 1.2 }, up: [{ radius: 7 }, { radius: 8.5, stun: 1.8 }] }),
  ],
};
