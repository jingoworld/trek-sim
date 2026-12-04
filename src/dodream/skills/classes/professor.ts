import type { ClassSkills, SkillDef } from "../types";

/** 교수 (소서리스) — 공통: 강의실 · 학문 / 각성: 연구 · 강의 */
const S = (o: Omit<SkillDef, "cls">): SkillDef => ({ ...o, cls: "professor" });

export const PROFESSOR: ClassSkills = {
  basic: {
    name: "분필 던지기",
    icon: "✏️",
    desc: "분필 한 토막을 던짐 (집중력을 쓰지 않음)",
    motion: "throw",
    dur: 0.5,
    hitAt: 0.25,
    effect: { t: "projectile", speed: 24, range: 14, radius: 0.5, dmg: [7, 10], shape: "box" },
    color: "#f4f4ee",
    weapon: "pointer",
  },
  resource: { name: "집중력", color: "#5f9fe8", max: 100, start: 100, onHit: 0, onKill: 3, combat: -3, move: 14, idle: 10, hint: "걷거나 쉬면 차오르고, 싸우는 동안 계속 닳음" },
  trees: [
    { id: "class", name: "강의실", tiers: [1, 6, 12, 18, 24] },
    { id: "academia", name: "학문", tiers: [1, 6, 12, 18, 24] },
    { id: "research", name: "연구", awakening: "연구", tiers: [15, 18, 21, 24, 30] },
    { id: "lecture", name: "강의", awakening: "강의", tiers: [15, 18, 21, 24, 30] },
  ],
  defaultBar: ["redpen", "quiz", "attend", "hypo", "chalkstorm"],
  skills: [
    // ---- 강의실
    S({ id: "chalkstorm", tree: "class", row: 0, col: 1, kind: "active", name: "분필 난사", icon: "🖍️", desc: "분필 세 개를 부채꼴로 던짐", motion: "throw", dur: 0.45, hitAt: 0.22, cost: 8, color: "#f4f4ee",
      effect: { t: "projectile", speed: 26, range: 15, radius: 0.5, dmg: [10, 14], count: 3, spread: 24, shape: "box" }, up: [{ count: 5, spread: 36 }, { count: 7, spread: 48 }] }),
    S({ id: "redpen", tree: "class", row: 1, col: 0, pre: ["chalkstorm"], kind: "active", name: "빨간 펜 첨삭", icon: "🖊️", desc: "적을 꿰뚫는 붉은 선. 맞은 적은 느려짐", motion: "point", dur: 0.5, hitAt: 0.25, cost: 12, color: "#d8433a",
      effect: { t: "projectile", speed: 34, range: 20, radius: 0.55, dmg: [18, 24], pierce: 4, slow: 0.35, slowDur: 3 }, up: [{ pierce: 6 }, { pierce: 10, slow: 0.5 }] }),
    S({ id: "quiz", tree: "class", row: 1, col: 2, pre: ["chalkstorm"], kind: "active", name: "깜짝 퀴즈", icon: "❓", desc: "커서 쪽 적들을 당황하게 해 기절", motion: "point", dur: 0.55, hitAt: 0.3, cost: 18, cd: 3, color: "#f2c230",
      effect: { t: "area", at: "target", range: 14, radius: 3.5, dmg: [10, 14], stun: 1.5, delay: 0.15 }, up: [{ stun: 2.0, radius: 4.2 }, { stun: 2.6, radius: 5 }] }),
    S({ id: "attend", tree: "class", row: 2, col: 1, pre: ["redpen", "quiz"], kind: "active", name: "출석 체크", icon: "📋", desc: "이름을 부르면 번개처럼 차례로 맞음", motion: "cast", dur: 0.5, hitAt: 0.28, cost: 20, color: "#8fd0ff",
      effect: { t: "chain", range: 14, jumps: 4, jumpRange: 7, dmg: [24, 32] }, up: [{ jumps: 6 }, { jumps: 9, stun: 0.4 }] }),
    S({ id: "finals", tree: "class", row: 4, col: 1, pre: ["attend"], kind: "active", name: "기말고사", icon: "📝", desc: "잠깐 뒤 커서 쪽 넓은 곳에 큰 피해", motion: "cast", dur: 0.8, hitAt: 0.45, cost: 40, cd: 5, color: "#5f9fe8", syn: [{ from: "chalkstorm", pct: 8 }, { from: "attend", pct: 8 }],
      effect: { t: "area", at: "target", range: 16, radius: 5, dmg: [80, 110], delay: 0.8, stun: 0.6 }, up: [{ radius: 6 }, { radius: 7.5, stun: 1.2 }] }),
    // ---- 학문
    S({ id: "theory", tree: "academia", row: 0, col: 1, kind: "passive", name: "이론 정리", icon: "📚", desc: "모든 스킬 피해 상승", color: "#5f9fe8",
      effect: { t: "passive", mods: { dmgPct: 8 } }, up: [{ mods: { dmgPct: 15 } }, { mods: { dmgPct: 24 } }] }),
    S({ id: "immerse", tree: "academia", row: 1, col: 0, pre: ["theory"], kind: "passive", name: "연구 몰입", icon: "🧠", desc: "집중력 회복이 빨라지고 소모가 줄어듦", color: "#8fd0ff",
      effect: { t: "passive", mods: { resRegenPct: 20, costPct: 8 } }, up: [{ mods: { resRegenPct: 35, costPct: 14 } }, { mods: { resRegenPct: 55, costPct: 20 } }] }),
    S({ id: "hypo", tree: "academia", row: 1, col: 2, pre: ["theory"], kind: "active", name: "가설 검증", icon: "⚗️", desc: "커서 쪽에 부글부글 장판, 안에 있는 적이 계속 피해", motion: "cast", dur: 0.55, hitAt: 0.3, cost: 22, cd: 2, color: "#7fd07f",
      effect: { t: "zone", at: "target", range: 14, radius: 3, dur: 5, tick: 0.5, dmg: [6, 9], slow: 0.3, slowDur: 1 }, up: [{ radius: 3.6, dur: 6 }, { radius: 4.4, dur: 8 }] }),
    S({ id: "paradigm", tree: "academia", row: 3, col: 1, pre: ["hypo", "immerse"], kind: "active", name: "패러다임 전환", icon: "💫", desc: "내 둘레로 퍼지는 충격파, 적을 밀어냄", motion: "raise", dur: 0.6, hitAt: 0.35, cost: 30, cd: 4, color: "#b48fff",
      effect: { t: "area", at: "self", radius: 5, dmg: [40, 55], knock: 2.5, slow: 0.4, slowDur: 3 }, up: [{ radius: 6 }, { radius: 7, stun: 0.8 }] }),
    S({ id: "tenure", tree: "academia", row: 4, col: 0, pre: ["paradigm"], kind: "passive", name: "정년 보장", icon: "🎓", desc: "최대 체력·방어 크게 상승", color: "#c9a44a",
      effect: { t: "passive", mods: { hpPct: 15, armor: 15 } }, up: [{ mods: { hpPct: 25, armor: 24 } }, { mods: { hpPct: 40, armor: 35 } }] }),
    // ---- 각성: 연구
    S({ id: "labboom", tree: "research", row: 0, col: 1, kind: "active", name: "실험실 폭발", icon: "💥", desc: "커서 쪽에서 실험이 폭발, 불타는 피해", motion: "cast", dur: 0.6, hitAt: 0.35, cost: 28, color: "#ff7a3a",
      effect: { t: "area", at: "target", range: 15, radius: 3.8, dmg: [50, 65], dot: 8, dotDur: 3, delay: 0.1 }, up: [{ radius: 4.6 }, { radius: 5.6, dot: 14 }] }),
    S({ id: "grant", tree: "research", row: 1, col: 0, pre: ["labboom"], kind: "active", name: "연구비 수주", icon: "🏦", desc: "15초 동안 집중력 소모 절반, 피해 상승", motion: "raise", dur: 0.6, hitAt: 0.3, cd: 35, color: "#f2c230",
      effect: { t: "buff", dur: 15, mods: { costPct: 50, dmgPct: 20 }, res: 40 }, up: [{ mods: { costPct: 60, dmgPct: 30 } }, { dur: 20, mods: { costPct: 70, dmgPct: 45 } }] }),
    S({ id: "thesis", tree: "research", row: 2, col: 2, pre: ["labboom"], kind: "active", name: "논문 폭격", icon: "📑", desc: "논문 여섯 편을 퍼붓고 맞은 자리에서 터짐", motion: "throw", dur: 0.6, hitAt: 0.3, cost: 30, color: "#f4ecdf",
      effect: { t: "projectile", speed: 24, range: 16, radius: 0.6, dmg: [20, 26], count: 6, spread: 60, explode: 1.6, shape: "card" }, up: [{ count: 8 }, { count: 10, explode: 2.2 }] }),
    S({ id: "peer", tree: "research", row: 3, col: 1, pre: ["thesis", "grant"], kind: "active", name: "동료 평가", icon: "⚡", desc: "가차 없는 평가가 적 사이를 번개처럼", motion: "cast", dur: 0.55, hitAt: 0.3, cost: 32, color: "#bfe9ff",
      effect: { t: "chain", range: 16, jumps: 7, jumpRange: 8, dmg: [40, 52], stun: 0.3 }, up: [{ jumps: 10 }, { jumps: 14, stun: 0.6 }] }),
    S({ id: "nobel", tree: "research", row: 4, col: 1, pre: ["peer"], kind: "active", name: "노벨상", icon: "🏅", desc: "하늘에서 쏟아지는 빛: 커서 쪽 매우 넓은 곳에 엄청난 피해", motion: "raise", dur: 1.0, hitAt: 0.5, cost: 60, cd: 12, color: "#ffe28a",
      effect: { t: "area", at: "target", range: 18, radius: 7, dmg: [180, 240], delay: 1.0, stun: 1.5 }, up: [{ radius: 8.5 }, { radius: 10 }] }),
    // ---- 각성: 강의
    S({ id: "drowsy", tree: "lecture", row: 0, col: 1, kind: "active", name: "졸음 강의", icon: "😴", desc: "커서 쪽 넓은 곳의 적을 길게 재움(기절)·느리게", motion: "point", dur: 0.6, hitAt: 0.35, cost: 22, cd: 6, color: "#b48fff",
      effect: { t: "area", at: "target", range: 14, radius: 5, dmg: [6, 8], stun: 2.5, slow: 0.5, slowDur: 5 }, up: [{ stun: 3.2 }, { stun: 4.0, radius: 6.5 }] }),
    S({ id: "ta", tree: "lecture", row: 1, col: 2, pre: ["drowsy"], kind: "active", name: "조교 호출", icon: "🧑‍🏫", desc: "조교 둘이 25초 동안 분필을 던지며 싸움", motion: "raise", dur: 0.7, hitAt: 0.4, cost: 35, cd: 30, color: "#5f9fe8",
      effect: { t: "summon", count: 2, dur: 25, hp: 60, dmg: [8, 11], look: "assistant", ranged: true }, up: [{ count: 3 }, { count: 4, dur: 32 }] }),
    S({ id: "howl", tree: "lecture", row: 2, col: 0, pre: ["drowsy"], kind: "active", name: "마이크 하울링", icon: "🔊", desc: "삐— 소리로 둘레 적 기절·밀어냄", motion: "raise", dur: 0.5, hitAt: 0.25, cost: 24, cd: 5, color: "#e8e2cc",
      effect: { t: "area", at: "self", radius: 5.5, dmg: [22, 30], stun: 1.2, knock: 1.5 }, up: [{ radius: 6.5 }, { radius: 7.5, stun: 1.8 }] }),
    S({ id: "homework", tree: "lecture", row: 3, col: 1, pre: ["ta", "howl"], kind: "active", name: "과제 폭탄", icon: "📚", desc: "커서 쪽에 과제가 쌓인 장판: 계속 피해, 크게 느려짐", motion: "cast", dur: 0.55, hitAt: 0.3, cost: 30, cd: 3, color: "#c8433a",
      effect: { t: "zone", at: "target", range: 15, radius: 4.2, dur: 7, tick: 0.5, dmg: [12, 16], slow: 0.6, slowDur: 1 }, up: [{ radius: 5, dur: 8 }, { radius: 6, dur: 10 }] }),
    S({ id: "sabbatical", tree: "lecture", row: 4, col: 1, pre: ["homework"], kind: "active", name: "안식년", icon: "🏖️", desc: "20초 동안 체력이 계속 차고 피해·속도 상승", motion: "heal", dur: 0.8, hitAt: 0.4, cd: 50, color: "#7fd0c0",
      effect: { t: "buff", dur: 20, mods: { regen: 6, dmgPct: 30, speedPct: 15 }, heal: 0.25, res: 100 }, up: [{ mods: { regen: 9, dmgPct: 45, speedPct: 20 } }, { dur: 26, mods: { regen: 13, dmgPct: 65, speedPct: 25 } }] }),
  ],
};
