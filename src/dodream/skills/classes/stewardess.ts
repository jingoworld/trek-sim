import type { ClassSkills, SkillDef } from "../types";

/** 스튜어디스 (아마존) — 공통: 기내 서비스 · 안전 수칙 / 각성: 국제선 · 국내선 */
const S = (o: Omit<SkillDef, "cls">): SkillDef => ({ ...o, cls: "stewardess" });

export const STEWARDESS: ClassSkills = {
  basic: {
    name: "땅콩 봉지 던지기",
    icon: "🥜",
    desc: "기내 간식을 휙 던짐",
    motion: "throw",
    dur: 0.45,
    hitAt: 0.22,
    effect: { t: "projectile", speed: 26, range: 15, radius: 0.5, dmg: [7, 10], shape: "box" },
    color: "#e8c890",
    weapon: "tray",
  },
  resource: { name: "서비스 정신", color: "#e07a9a", max: 100, start: 100, onHit: 1, onKill: 8, combat: 4, move: 6, idle: 6, hint: "늘 차오르고, 정화할 때마다 크게 참" },
  trees: [
    { id: "service", name: "기내 서비스", tiers: [1, 6, 12, 18, 24] },
    { id: "safety", name: "안전 수칙", tiers: [1, 6, 12, 18, 24] },
    { id: "intl", name: "국제선", awakening: "국제선", tiers: [15, 18, 21, 24, 30] },
    { id: "domestic", name: "국내선", awakening: "국내선", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["mealtray", "seatbelt", "cart", "oxygen", "coffee"],
  skills: [
    // ---- 기내 서비스
    S({ id: "mealtray", tree: "service", row: 0, col: 1, kind: "active", name: "기내식 트레이", icon: "🍱", desc: "식판 세 개를 부채꼴로 날림", motion: "throw", dur: 0.45, hitAt: 0.22, cost: 8, color: "#f4ecdf",
      effect: { t: "projectile", speed: 24, range: 15, radius: 0.6, dmg: [11, 15], count: 3, spread: 26, shape: "disc" }, up: [{ count: 5, spread: 40 }, { count: 7, spread: 55, pierce: 2 }] }),
    S({ id: "coffee", tree: "service", row: 1, col: 0, pre: ["mealtray"], kind: "active", name: "뜨거운 커피", icon: "☕", desc: "맞으면 데어서 계속 피해", motion: "throw", dur: 0.45, hitAt: 0.22, cost: 12, color: "#8a5a32",
      effect: { t: "projectile", speed: 22, range: 14, radius: 0.6, dmg: [12, 16], dot: 8, dotDur: 4, explode: 1.6, shape: "ball" }, up: [{ dot: 12, explode: 2.2 }, { dot: 18, explode: 2.8 }] }),
    S({ id: "cart", tree: "service", row: 1, col: 2, pre: ["mealtray"], kind: "active", name: "카트 돌진", icon: "🛒", desc: "서비스 카트를 밀고 돌진, 부딪힌 적을 날림", motion: "dash", dur: 0.45, hitAt: 0.45, cost: 15, cd: 3, color: "#c9ccd2",
      effect: { t: "dash", max: 11, width: 2.2, dmg: [22, 30], knock: 2.2 }, up: [{ max: 14 }, { max: 17, stun: 0.8 }] }),
    S({ id: "dutyfree", tree: "service", row: 2, col: 1, pre: ["coffee", "cart"], kind: "active", name: "면세품 폭탄", icon: "🛍️", desc: "커서 쪽에 쇼핑백 폭발", motion: "throw", dur: 0.55, hitAt: 0.3, cost: 22, cd: 1, color: "#e07a9a",
      effect: { t: "area", at: "target", range: 15, radius: 3.6, dmg: [40, 52], delay: 0.35, knock: 1 }, up: [{ radius: 4.4 }, { radius: 5.2, stun: 0.8 }] }),
    S({ id: "blanket", tree: "service", row: 4, col: 1, pre: ["dutyfree"], kind: "active", name: "담요 덮어 주기", icon: "🧣", desc: "커서 쪽 넓은 곳에 담요: 크게 느려지고 계속 피해", motion: "cast", dur: 0.6, hitAt: 0.35, cost: 35, cd: 6, color: "#5f9fe8",
      effect: { t: "zone", at: "target", range: 15, radius: 5, dur: 7, tick: 0.5, dmg: [16, 22], slow: 0.7, slowDur: 1 }, up: [{ radius: 6 }, { radius: 7.2, dur: 10 }] }),
    // ---- 안전 수칙
    S({ id: "seatbelt", tree: "safety", row: 0, col: 1, kind: "active", name: "안전벨트 착용", icon: "🪢", desc: "커서 쪽 적을 묶어 기절", motion: "point", dur: 0.5, hitAt: 0.28, cost: 14, cd: 3, color: "#c9ccd2",
      effect: { t: "area", at: "target", range: 13, radius: 2.8, dmg: [8, 12], stun: 1.8 }, up: [{ stun: 2.4, radius: 3.4 }, { stun: 3.0, radius: 4 }] }),
    S({ id: "oxygen", tree: "safety", row: 1, col: 0, pre: ["seatbelt"], kind: "active", name: "산소마스크", icon: "😷", desc: "체력 25% 회복, 8초 동안 받는 피해 감소", motion: "heal", dur: 0.6, hitAt: 0.35, cost: 25, cd: 15, color: "#7fe0a0",
      effect: { t: "buff", dur: 8, mods: { armor: 30 }, heal: 0.25 }, up: [{ heal: 0.35, mods: { armor: 45 } }, { heal: 0.45, dur: 12, mods: { armor: 60 } }] }),
    S({ id: "exit", tree: "safety", row: 1, col: 2, pre: ["seatbelt"], kind: "active", name: "비상구 안내", icon: "🚪", desc: "커서 쪽으로 순식간에 이동, 착지 둘레 피해", motion: "leap", dur: 0.4, hitAt: 0.4, cd: 5, color: "#7fe07f",
      effect: { t: "leap", max: 14, radius: 2.4, dmg: [12, 16], knock: 1.5 }, up: [{ max: 17, cd: 4 }, { max: 21, cd: 3 }] }),
    S({ id: "announce", tree: "safety", row: 3, col: 1, pre: ["exit", "oxygen"], kind: "active", name: "기내 방송", icon: "📢", desc: "'승객 여러분…' 둘레 적 기절", motion: "raise", dur: 0.55, hitAt: 0.3, cost: 24, cd: 6, color: "#f4ecdf",
      effect: { t: "area", at: "self", radius: 6, dmg: [22, 30], stun: 1.6 }, up: [{ radius: 7.5 }, { radius: 9, stun: 2.2 }] }),
    S({ id: "smile", tree: "safety", row: 4, col: 0, pre: ["announce"], kind: "passive", name: "프로의 미소", icon: "😊", desc: "서비스 정신 회복·소모 감소, 방어 상승", color: "#e07a9a",
      effect: { t: "passive", mods: { resRegenPct: 25, costPct: 10, armor: 10 } }, up: [{ mods: { resRegenPct: 40, costPct: 16, armor: 18 } }, { mods: { resRegenPct: 60, costPct: 24, armor: 28 } }] }),
    // ---- 각성: 국제선
    S({ id: "jetlag", tree: "intl", row: 0, col: 1, kind: "passive", name: "시차 적응", icon: "🌐", desc: "이동 속도·투사체 피해 상승", color: "#5f9fe8",
      effect: { t: "passive", mods: { speedPct: 8, dmgPct: 10 } }, up: [{ mods: { speedPct: 12, dmgPct: 18 } }, { mods: { speedPct: 18, dmgPct: 28 } }] }),
    S({ id: "longhaul", tree: "intl", row: 1, col: 2, pre: ["jetlag"], kind: "active", name: "장거리 비행", icon: "✈️", desc: "아주 멀리 날아가며 모두 꿰뚫는 종이비행기", motion: "throw", dur: 0.5, hitAt: 0.25, cost: 20, color: "#f4f4ee",
      effect: { t: "projectile", speed: 36, range: 30, radius: 0.8, dmg: [36, 46], pierce: 99, shape: "card" }, up: [{ count: 2, spread: 10 }, { count: 3, spread: 16 }] }),
    S({ id: "firstclass", tree: "intl", row: 2, col: 0, pre: ["jetlag"], kind: "active", name: "퍼스트 클래스", icon: "🥂", desc: "15초 동안 피해·치명타 상승, 서비스 정신 회복", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 35, color: "#f2c230",
      effect: { t: "buff", dur: 15, mods: { dmgPct: 35, critPct: 15 }, res: 60 }, up: [{ mods: { dmgPct: 50, critPct: 20 } }, { dur: 20, mods: { dmgPct: 70, critPct: 28 } }] }),
    S({ id: "turbulence", tree: "intl", row: 3, col: 1, pre: ["longhaul", "firstclass"], kind: "active", name: "난기류", icon: "🌬️", desc: "커서 쪽에 소용돌이 장판: 적을 흔들어 계속 피해", motion: "cast", dur: 0.6, hitAt: 0.35, cost: 30, cd: 4, color: "#bfe9ff",
      effect: { t: "zone", at: "target", range: 16, radius: 4.5, dur: 6, tick: 0.4, dmg: [16, 22], slow: 0.4, slowDur: 1, stun: 0.1 }, up: [{ radius: 5.5 }, { radius: 6.5, dur: 9 }] }),
    S({ id: "landing", tree: "intl", row: 4, col: 1, pre: ["turbulence"], kind: "active", name: "비상 착륙", icon: "🛬", desc: "잠깐 뒤 커서 쪽 매우 넓은 곳에 엄청난 충격", motion: "point", dur: 0.9, hitAt: 0.45, cost: 55, cd: 12, color: "#ff7a3a",
      effect: { t: "area", at: "target", range: 18, radius: 7, dmg: [170, 220], delay: 1.0, stun: 1.6, knock: 2 }, up: [{ radius: 8.5 }, { radius: 10 }] }),
    // ---- 각성: 국내선
    S({ id: "turnaround", tree: "domestic", row: 0, col: 1, kind: "passive", name: "빠른 회항", icon: "🔁", desc: "재사용 대기 감소, 동작 속도 상승", color: "#7fe07f",
      effect: { t: "passive", mods: { cdPct: 10, hastePct: 8 } }, up: [{ mods: { cdPct: 18, hastePct: 14 } }, { mods: { cdPct: 28, hastePct: 20 } }] }),
    S({ id: "shuttle", tree: "domestic", row: 1, col: 0, pre: ["turnaround"], kind: "active", name: "셔틀 왕복", icon: "↔️", desc: "커서 쪽으로 돌진했다가 되돌아오며 두 번 침", motion: "dash", dur: 0.7, hitAt: 0.35, cost: 18, cd: 3, color: "#5fd0ff",
      effect: { t: "dash", max: 10, width: 2.2, dmg: [24, 30], twice: true }, up: [{ max: 12 }, { max: 15, stun: 0.6 }] }),
    S({ id: "trolley", tree: "domestic", row: 2, col: 2, pre: ["turnaround"], kind: "active", name: "트롤리 회전", icon: "🛒", desc: "누르는 동안 카트를 돌리며 이동, 둘레를 계속 침", motion: "spin", cost: 12, color: "#c9ccd2",
      effect: { t: "channel", radius: 2.4, tick: 0.25, dmg: [6, 9], move: 0.6 }, up: [{ radius: 2.9 }, { radius: 3.4, move: 0.8 }] }),
    S({ id: "lastcall", tree: "domestic", row: 3, col: 1, pre: ["shuttle", "trolley"], kind: "active", name: "탑승 마감", icon: "⏱️", desc: "커서 쪽 적들 기절·크게 느려짐", motion: "point", dur: 0.5, hitAt: 0.28, cost: 22, cd: 5, color: "#e8c22a",
      effect: { t: "area", at: "target", range: 14, radius: 4.5, dmg: [30, 40], stun: 2, slow: 0.6, slowDur: 4 }, up: [{ radius: 5.5 }, { radius: 6.5, stun: 2.8 }] }),
    S({ id: "redeye", tree: "domestic", row: 4, col: 1, pre: ["lastcall"], kind: "active", name: "심야편", icon: "🌙", desc: "20초 동안 이동·동작 속도, 피해 크게 상승", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 45, color: "#6a4c93",
      effect: { t: "buff", dur: 20, mods: { speedPct: 30, hastePct: 30, dmgPct: 40 }, res: 100 }, up: [{ mods: { speedPct: 35, hastePct: 40, dmgPct: 60 } }, { dur: 26, mods: { speedPct: 40, hastePct: 50, dmgPct: 85 } }] }),
  ],
};
