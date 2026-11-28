import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { GEAR_BY_ID, STARTER, type Course, type Slot, type Tag } from "./catalog";

// ---------- 레벨 ----------
export const MAX_LEVEL = 30;
/** 레벨 L 에 도달하는 데 필요한 누적 경험치 */
export const xpToReach = (L: number) => Math.round(150 * Math.pow(Math.max(0, L - 1), 1.5));
export function levelFromXp(xp: number) {
  let L = 1;
  while (L < MAX_LEVEL && xpToReach(L + 1) <= xp) L++;
  return L;
}

// ---------- 보상 규칙 (실제 거리·고도 기반) ----------
export const REWARD = {
  xpPerMeter: 0.1, // 10 m 당 1
  xpPerAscent: 1, // 오른 고도 1 m 당 1
  ptPerMeter: 0.05, // 20 m 당 1
  ptPerAscent: 0.25, // 4 m 당 1
  offTrailFactor: 0.25, // 등산로 밖은 경험치·포인트 25%
  checkpoint: { xp: 30, pt: 10 },
  finish: { xp: 300, pt: 100 },
};

/** 장비 숙련도: 장착하고 걸은 거리 5 km 마다 1 단계 (최대 5), 단계당 효과 +1% */
export const masteryLevel = (m: number) => Math.min(5, Math.floor(m / 5000));

// ---------- 능력치 ----------
export interface Stats {
  level: number;
  speed: number;
  downhill: number;
  uphillStamina: number;
  slopeLimit: number;
  staminaMax: number;
  regen: number;
  light: number; // 0 없음, 1 헤드랜턴, 2 강력
  tags: Set<Tag>;
}

export function computeStats(level: number, equipped: Record<Slot, string>, mastery: Record<string, number>): Stats {
  const s: Stats = {
    level,
    speed: 1 + Math.min(0.2, 0.01 * (level - 1)), // 레벨당 +1%, 최대 +20%
    downhill: 1,
    uphillStamina: 1,
    slopeLimit: 1,
    staminaMax: 100 + 2 * (level - 1),
    regen: 1,
    light: 0,
    tags: new Set(),
  };
  for (const id of Object.values(equipped)) {
    const g = GEAR_BY_ID[id];
    if (!g) continue;
    const m = 1 + 0.01 * masteryLevel(mastery[id] ?? 0);
    const e = g.effect;
    if (e.speed) s.speed *= 1 + (e.speed - 1) * m;
    if (e.downhill) s.downhill *= e.downhill * (e.downhill >= 1 ? m : 1);
    if (e.uphillStamina) s.uphillStamina *= e.uphillStamina / m;
    if (e.slopeLimit) s.slopeLimit = e.slopeLimit;
    if (e.staminaMax) s.staminaMax += e.staminaMax * m;
    if (e.regen) s.regen *= 1 + (e.regen - 1) * m;
    if (e.light) s.light = Math.max(s.light, e.light);
    g.tags?.forEach((t) => s.tags.add(t));
  }
  return s;
}

export function courseLock(course: Course, level: number, tags: Set<Tag>) {
  const missingTags = course.tags.filter((t) => !tags.has(t));
  return { levelOk: level >= course.level, missingTags, ok: level >= course.level && missingTags.length === 0 };
}

// ---------- 개발용: 주소에 ?dev 를 붙이면 자동 걷기 해금 + 경험치·포인트 버튼 ----------
export const DEV_MODE = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("dev");

// ---------- 저장 (브라우저 localStorage, 막혀 있으면 메모리만) ----------
const mem = new Map<string, string>();
const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return mem.get(k) ?? null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      mem.set(k, v);
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      mem.delete(k);
    }
  },
};

export interface Gain {
  id: number;
  xp: number;
  pt: number;
  label?: string;
}

interface ProfileState {
  xp: number;
  points: number;
  totalM: number;
  totalAscent: number;
  owned: string[];
  equipped: Record<Slot, string>;
  mastery: Record<string, number>; // 장비 id → 장착하고 걸은 거리 (m)
  completed: Record<string, { count: number; best: number }>; // 코스 id → 완주 횟수, 최고 보행 시간(s)
  // 일시 상태 (저장 안 함)
  gains: Gain[];
  levelUp: number | null;
  addWalk: (meters: number, ascent: number, offTrailFrac?: number) => void;
  award: (xp: number, pt: number, label?: string) => void;
  completeCourse: (id: string, seconds: number) => void;
  buy: (id: string) => string | null; // 실패 사유 또는 null
  equip: (id: string) => void;
  clearGain: (id: number) => void;
  clearLevelUp: () => void;
  reset: () => void;
}

const fresh = () => ({
  xp: 0,
  points: 0,
  totalM: 0,
  totalAscent: 0,
  owned: Object.values(STARTER),
  equipped: { ...STARTER },
  mastery: {} as Record<string, number>,
  completed: {} as Record<string, { count: number; best: number }>,
});

let gainSeq = 1;

export const useProfile = create<ProfileState>()(
  persist(
    (set, get) => {
      /** 경험치를 더하고, 레벨이 오르면 알림 */
      const addXp = (xp: number, pt: number) => {
        const before = levelFromXp(get().xp);
        const nx = get().xp + xp;
        const after = levelFromXp(nx);
        set((s) => ({ xp: nx, points: s.points + pt, levelUp: after > before ? after : s.levelUp }));
      };
      return {
        ...fresh(),
        gains: [],
        levelUp: null,
        addWalk: (meters, ascent, offTrailFrac = 0) => {
          const s = get();
          const mastery = { ...s.mastery };
          for (const id of Object.values(s.equipped)) mastery[id] = (mastery[id] ?? 0) + meters;
          set({ totalM: s.totalM + meters, totalAscent: s.totalAscent + ascent, mastery });
          // 등산로 밖에서 걸은 몫은 보상 25%
          const f = 1 - offTrailFrac * (1 - REWARD.offTrailFactor);
          addXp((meters * REWARD.xpPerMeter + ascent * REWARD.xpPerAscent) * f, (meters * REWARD.ptPerMeter + ascent * REWARD.ptPerAscent) * f);
        },
        award: (xp, pt, label) => {
          addXp(xp, pt);
          set((s) => ({ gains: [...s.gains.slice(-3), { id: gainSeq++, xp, pt, label }] }));
        },
        completeCourse: (id, seconds) => {
          set((s) => {
            const prev = s.completed[id];
            return {
              completed: {
                ...s.completed,
                [id]: { count: (prev?.count ?? 0) + 1, best: prev ? Math.min(prev.best, seconds) : seconds },
              },
            };
          });
        },
        buy: (id) => {
          const g = GEAR_BY_ID[id];
          const s = get();
          if (!g) return "없는 장비";
          if (s.owned.includes(id)) return null;
          if (levelFromXp(s.xp) < g.level) return `레벨 ${g.level}부터 살 수 있습니다`;
          if (s.points < g.cost) return `포인트가 ${Math.ceil(g.cost - s.points)} 부족합니다`;
          set({ points: s.points - g.cost, owned: [...s.owned, id] });
          get().equip(id);
          return null;
        },
        equip: (id) => {
          const g = GEAR_BY_ID[id];
          if (!g || !get().owned.includes(id)) return;
          set((s) => ({ equipped: { ...s.equipped, [g.slot]: id } }));
        },
        clearGain: (id) => set((s) => ({ gains: s.gains.filter((g) => g.id !== id) })),
        clearLevelUp: () => set({ levelUp: null }),
        reset: () => set({ ...fresh(), gains: [], levelUp: null }),
      };
    },
    {
      name: "trek-sim-profile-v1",
      // 예전 저장본에 새 장비 칸(조명)이 없으면 기본 장비로 채움
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ProfileState>;
        return {
          ...current,
          ...p,
          equipped: { ...STARTER, ...(p.equipped ?? {}) },
          owned: [...new Set([...(p.owned ?? []), ...Object.values(STARTER)])],
        };
      },
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        xp: s.xp,
        points: s.points,
        totalM: s.totalM,
        totalAscent: s.totalAscent,
        owned: s.owned,
        equipped: s.equipped,
        mastery: s.mastery,
        completed: s.completed,
      }),
    }
  )
);

/** 현재 레벨·능력치 (컴포넌트 밖에서도 사용) */
export function currentStats() {
  const s = useProfile.getState();
  return computeStats(levelFromXp(s.xp), s.equipped, s.mastery);
}
