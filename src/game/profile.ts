import { newStamps } from "./rewards";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { gearOf, LEGACY_GEAR, parseRef, STARTER, STARTER_OWNED, type Course, type Gear, type Slot, type Tag } from "./catalog";
import type { Appearance } from "./appearance";

// ---------- 레벨 (v2.37 재설계: 레벨 200 = 코스 3배 × 정·역방향 × 5회) ----------
/**
 * 근거 (README v2.37 표): 지금 걸을 수 있는 코스 82개의 정·역방향 1회 평균 보상 ≈ 2,200 XP
 * (거리 10 m 당 1 + 오른 고도 1 m 당 1 + 체크포인트 30 + 완주 300).
 * 코스가 3배(246개)로 늘었다고 보고 정·역방향 × 5회 = 2,460회 × 2,200 ≈ 541만 + 지역 도장 ≈ 3만 → 544만 XP 에서 레벨 200.
 * 곡선은 2차식(초반은 빨리, 뒤로 갈수록 한 레벨이 길게). 200 위로도 같은 식으로 계속 오르고, 능력치만 조금씩 오른다.
 */
export const STAT_CAP_LEVEL = 200;
export const XP_AT_CAP = 5_440_000;
/** 화면·계산 안전용 상한 (사실상 끝없음) */
export const MAX_LEVEL = 999;
/** 레벨 L 에 도달하는 데 필요한 누적 경험치 */
export const xpToReach = (L: number) => Math.round(XP_AT_CAP * Math.pow(Math.max(0, L - 1) / (STAT_CAP_LEVEL - 1), 2));
export function levelFromXp(xp: number) {
  let L = Math.max(1, Math.min(MAX_LEVEL, 1 + Math.floor((STAT_CAP_LEVEL - 1) * Math.sqrt(Math.max(0, xp) / XP_AT_CAP))));
  while (L < MAX_LEVEL && xpToReach(L + 1) <= xp) L++;
  while (L > 1 && xpToReach(L) > xp) L--;
  return L;
}

// ---------- v2.36 이전 저장본 이전 ----------
/** 예전 레벨 곡선 (최대 30) */
const legacyXpToReach = (L: number) => Math.round(150 * Math.pow(Math.max(0, L - 1), 1.5));
/** 예전 레벨 → 새 레벨: 예전 만렙 30 = 지금 코스를 정·역방향 한 번씩 다 걸은 정도(새 레벨 약 52). 코스·장비 필요 레벨도 같은 식으로 옮김 */
export const remapLegacyLevel = (L: number) => Math.round(1 + ((L - 1) * 51) / 29);
export const XP_VERSION = 2;
/** 예전 경험치를 새 곡선 위의 같은 자리로 (레벨·다음 레벨까지 진행 비율 유지 → 열려 있던 코스·장비가 잠기지 않음) */
export function migrateXp(oldXp: number) {
  let L = 1;
  while (L < 30 && legacyXpToReach(L + 1) <= oldXp) L++;
  const lo = legacyXpToReach(L);
  const extra = Math.max(0, oldXp - lo);
  if (L >= 30) return xpToReach(remapLegacyLevel(30)) + extra * 4; // 예전 만렙 넘게 쌓은 경험치도 버리지 않음
  const frac = extra / (legacyXpToReach(L + 1) - lo);
  const a = xpToReach(remapLegacyLevel(L));
  const b = xpToReach(remapLegacyLevel(L + 1));
  return Math.round(a + frac * (b - a));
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
  /** 고소 적응 (v2.21 레벨 능력): 해발 3,000 m 위 오르막에서 더 드는 체력을 줄이는 비율 0~1 */
  acclim: number;
  /** 등산로 밖에서 오를 수 있는 최대 경사 (rise/run, v2.30 레벨 능력). 신발 한계(slopeLimit)와 둘 중 작은 값 */
  offSlope: number;
  /** 패러글라이딩 가능 (v2.30, GLIDE_LEVEL 능력) */
  glide: boolean;
  tags: Set<Tag>;
}

/**
 * 등산로 밖 오르막 한계 각도 (v2.30 진우님 결정 '레벨별 오를 수 있는 각도 제한, 루트 외에서').
 * 길 위는 정비된 노면이라 신발 한계만, 길 밖(풀밭·너덜·바위)은 레벨이 오를수록 더 가파른 곳까지.
 * 참고: CAI 일반 등산로(E)는 대개 25° 안쪽, 숙련자 길(EE)의 너덜·풀 비탈은 30~35°, 40° 넘으면 손을 써야 하는 바위(등반)
 */
export const OFF_TRAIL_DEG: [number, number][] = [
  [1, 25],
  [8, 28],
  [17, 32],
  [26, 35],
  [34, 38],
  [43, 40],
];
export function offTrailDeg(level: number) {
  let d = OFF_TRAIL_DEG[0][1];
  for (const [lv, deg] of OFF_TRAIL_DEG) if (level >= lv) d = deg;
  return d;
}
export const GLIDE_LEVEL = 17;
/** 고소 적응 Ⅰ·Ⅱ 레벨 (v2.37: 예전 10·20 → 17·34) */
export const ACCLIM_LEVELS = [17, 34] as const;

/**
 * 레벨 능력치 증가분 (v2.37): 레벨 200 까지는 정상, 200 위로는 레벨당 10% 만.
 * 200 에서 속도 +20%, 최대 체력 +100. 이후 100 레벨마다 속도 +1%, 체력 +5 정도.
 */
export function levelGrowth(level: number) {
  const L = Math.max(1, level);
  const normal = Math.min(L, STAT_CAP_LEVEL) - 1;
  const over = Math.max(0, L - STAT_CAP_LEVEL);
  const n = normal + 0.1 * over; // 200 위는 10%
  return { speed: (0.2 / (STAT_CAP_LEVEL - 1)) * n, stamina: (100 / (STAT_CAP_LEVEL - 1)) * n };
}

export function computeStats(level: number, equipped: Record<Slot, string>, mastery: Record<string, number>): Stats {
  const s: Stats = {
    level,
    speed: 1 + levelGrowth(level).speed, // 레벨 200 에서 +20%, 그 위는 조금씩
    downhill: 1,
    uphillStamina: 1,
    slopeLimit: 1,
    staminaMax: 100 + Math.round(levelGrowth(level).stamina),
    regen: 1,
    light: 0,
    acclim: level >= ACCLIM_LEVELS[1] ? 0.75 : level >= ACCLIM_LEVELS[0] ? 0.5 : 0,
    offSlope: Math.tan((offTrailDeg(level) * Math.PI) / 180),
    glide: level >= GLIDE_LEVEL || DEV_MODE,
    tags: new Set(),
  };
  for (const ref of Object.values(equipped)) {
    const g = gearOf(ref);
    if (!g) continue;
    const m = 1 + 0.01 * masteryLevel(mastery[g.id] ?? 0);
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

/** 저장·동기화되는 진행 상태 (Supabase players.state 와 같은 모양) */
export interface SavedProfile {
  xp: number;
  points: number;
  totalM: number;
  totalAscent: number;
  owned: string[];
  equipped: Record<Slot, string>;
  mastery: Record<string, number>;
  completed: Record<string, { count: number; best: number }>;
  /** 다녀온 웨이포인트 (v2.39): 코스 id → 체크포인트 이름 목록. 지도에서 언제든 그곳으로 빠른 이동 */
  visited?: Record<string, string[]>;
  /** 경험치 곡선 버전 (없으면 v2.36 이전 → migrateXp) */
  xpVer?: number;
}

interface ProfileState {
  /** 캐릭터 외형 (만들기 전에는 null) */
  character: Appearance | null;
  setCharacter: (a: Appearance) => void;
  /** 클라우드에서 받은 진행 상태로 바꿈 (로그인) */
  load: (character: Appearance | null, saved: Partial<SavedProfile> | null) => void;
  xp: number;
  points: number;
  totalM: number;
  totalAscent: number;
  owned: string[]; // "상품id:색상id"
  equipped: Record<Slot, string>; // 칸 → "상품id:색상id"
  mastery: Record<string, number>; // 상품 id → 장착하고 걸은 거리 (m)
  completed: Record<string, { count: number; best: number }>; // 코스 id → 완주 횟수, 최고 보행 시간(s)
  /** 다녀온 웨이포인트 (v2.39, 코스 id → 체크포인트 이름) */
  visited: Record<string, string[]>;
  /** 웨이포인트 도착 기록 (이미 있으면 그대로) */
  visit: (course: string, name: string) => void;
  xpVer: number;
  // 일시 상태 (저장 안 함)
  gains: Gain[];
  levelUp: number | null;
  /** 방금 받은 지역 완주 도장 id (알림용, 저장 안 함) */
  stampEarned: string | null;
  clearStamp: () => void;
  /** mult: 탈것 배율 (v2.38, 땅 탈것 0.5 · 독수리 0) */
  addWalk: (meters: number, ascent: number, offTrailFrac?: number, mult?: number) => void;
  award: (xp: number, pt: number, label?: string) => void;
  /** assisted: 패러글라이딩을 쓴 완주 (v2.30) — 횟수만 세고 최고 기록에는 넣지 않음 */
  completeCourse: (id: string, seconds: number, assisted?: boolean) => void;
  buy: (ref: string) => string | null; // 실패 사유 또는 null
  equip: (ref: string) => void;
  clearGain: (id: number) => void;
  clearLevelUp: () => void;
  reset: () => void;
}

/** 이 상품·색을 사는 값: 처음 사는 상품은 정가, 이미 다른 색이 있으면 절반 */
export function priceOf(owned: string[], g: Gear, color: string) {
  if (owned.includes(`${g.id}:${color}`)) return 0;
  const hasAny = owned.some((r) => r.split(":")[0] === g.id);
  return hasAny || g.cost === 0 ? (g.cost > 0 ? Math.max(20, Math.round(g.cost * 0.5)) : 30) : g.cost;
}

/** 예전 저장본(단일 id)을 새 형식(상품:색상)으로 */
function migrateRefs(p: Partial<SavedProfile>): Partial<SavedProfile> {
  const conv = (id: string) => (id.includes(":") ? id : LEGACY_GEAR[id] ?? id);
  const mastery: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.mastery ?? {})) {
    const id = conv(k).split(":")[0];
    mastery[id] = (mastery[id] ?? 0) + v;
  }
  const equipped = { ...STARTER } as Record<Slot, string>;
  for (const [k, v] of Object.entries(p.equipped ?? {})) {
    const r = conv(v);
    const g = parseRef(r).gear;
    if (g && g.slot === k) equipped[k as Slot] = r;
  }
  // 경험치 곡선 이전 (v2.37): 진행 기록이 있는데 버전이 없으면 예전 곡선 기준
  const xpPatch = p.xp !== undefined && (p.xpVer ?? 1) < XP_VERSION ? { xp: migrateXp(p.xp), xpVer: XP_VERSION } : { xpVer: XP_VERSION };
  return {
    ...p,
    ...xpPatch,
    owned: [...new Set([...(p.owned ?? []).map(conv), ...STARTER_OWNED])].filter((r) => parseRef(r).gear),
    equipped,
    mastery,
  };
}

const fresh = () => ({
  xp: 0,
  points: 0,
  totalM: 0,
  totalAscent: 0,
  owned: [...STARTER_OWNED],
  equipped: { ...STARTER },
  mastery: {} as Record<string, number>,
  completed: {} as Record<string, { count: number; best: number }>,
  visited: {} as Record<string, string[]>,
  xpVer: XP_VERSION,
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
        character: null,
        gains: [],
        levelUp: null,
        stampEarned: null,
        setCharacter: (character) => set({ character }),
        load: (character, saved) => set({ ...fresh(), ...migrateRefs(saved ?? {}), character, gains: [], levelUp: null }),
        addWalk: (meters, ascent, offTrailFrac = 0, mult = 1) => {
          const s = get();
          const mastery = { ...s.mastery };
          for (const ref of Object.values(s.equipped)) {
            const g = gearOf(ref);
            if (g && g.cost > 0) mastery[g.id] = (mastery[g.id] ?? 0) + meters;
          }
          set({ totalM: s.totalM + meters, totalAscent: s.totalAscent + ascent, mastery });
          // 등산로 밖에서 걸은 몫은 보상 25%
          const f = (1 - offTrailFrac * (1 - REWARD.offTrailFactor)) * mult;
          addXp((meters * REWARD.xpPerMeter + ascent * REWARD.xpPerAscent) * f, (meters * REWARD.ptPerMeter + ascent * REWARD.ptPerAscent) * f);
        },
        award: (xp, pt, label) => {
          addXp(xp, pt);
          set((s) => ({ gains: [...s.gains.slice(-3), { id: gainSeq++, xp, pt, label }] }));
        },
        completeCourse: (id, seconds, assisted = false) => {
          const before = get().completed;
          const prev = before[id];
          // best 0 = 기록 없음 (비행을 쓴 완주만 있는 경우)
          const pb = prev?.best ?? 0;
          const best = assisted ? pb : pb > 0 ? Math.min(pb, seconds) : seconds;
          const completed = { ...before, [id]: { count: (prev?.count ?? 0) + 1, best } };
          set({ completed });
          // 지역 완주 도장 (v2.21): 새로 모은 도장마다 보너스 경험치·포인트 + 큰 알림
          for (const st of newStamps(before, completed)) {
            addXp(st.xp, st.pt);
            set((s) => ({ stampEarned: st.id, gains: [...s.gains.slice(-3), { id: gainSeq++, xp: st.xp, pt: st.pt, label: `완주 도장: ${st.name}` }] }));
          }
        },
        visit: (course, name) => {
          const v = get().visited ?? {};
          if (v[course]?.includes(name)) return;
          set({ visited: { ...v, [course]: [...(v[course] ?? []), name] } });
        },
        clearStamp: () => set({ stampEarned: null }),
        buy: (ref) => {
          const { gear: g, swatch } = parseRef(ref);
          const s = get();
          if (!g || !swatch) return "없는 상품";
          const r = `${g.id}:${swatch.id}`;
          if (s.owned.includes(r)) return null;
          if (levelFromXp(s.xp) < g.level) return `레벨 ${g.level}부터 살 수 있습니다`;
          const cost = priceOf(s.owned, g, swatch.id);
          if (s.points < cost) return `포인트가 ${Math.ceil(cost - s.points)} 부족합니다`;
          set({ points: s.points - cost, owned: [...s.owned, r] });
          get().equip(r);
          return null;
        },
        equip: (ref) => {
          const g = parseRef(ref).gear;
          if (!g || !get().owned.includes(ref)) return;
          set((s) => ({ equipped: { ...s.equipped, [g.slot]: ref } }));
        },
        clearGain: (id) => set((s) => ({ gains: s.gains.filter((g) => g.id !== id) })),
        clearLevelUp: () => set({ levelUp: null }),
        reset: () => set((s) => ({ ...fresh(), character: s.character, gains: [], levelUp: null })),
      };
    },
    {
      name: "trek-sim-profile-v1",
      // 예전 저장본(장비 id 하나)도 상품:색상 형식으로 바꾸고, 새 칸은 기본 지급품으로 채움
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ProfileState>;
        return { ...current, ...p, ...migrateRefs(p) };
      },
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        character: s.character,
        xp: s.xp,
        points: s.points,
        totalM: s.totalM,
        totalAscent: s.totalAscent,
        owned: s.owned,
        equipped: s.equipped,
        mastery: s.mastery,
        completed: s.completed,
        visited: s.visited,
        xpVer: s.xpVer,
      }),
    }
  )
);

/** 저장·동기화할 진행 상태만 */
export function savedOf(s: SavedProfile): SavedProfile {
  return {
    xp: s.xp,
    points: s.points,
    totalM: s.totalM,
    totalAscent: s.totalAscent,
    owned: s.owned,
    equipped: s.equipped,
    mastery: s.mastery,
    completed: s.completed,
    visited: s.visited ?? {},
    xpVer: XP_VERSION,
  };
}

/** 현재 레벨·능력치 (컴포넌트 밖에서도 사용) */
export function currentStats() {
  const s = useProfile.getState();
  return computeStats(levelFromXp(s.xp), s.equipped, s.mastery);
}
