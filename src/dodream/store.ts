import { create } from "zustand";
import type { SkillId } from "./combat/skills";

/** 화면(HUD) 표시용 상태 — 게임 루프가 초당 10번 정도 갱신 */
export interface DodreamHud {
  hp: number;
  maxHp: number;
  fury: number;
  level: number;
  xpInto: number;
  xpNeed: number;
  run: boolean;
  buff: number;
  /** 스킬별 남은 재사용 대기 (s) */
  cd: Partial<Record<SkillId, number>>;
  /** 마우스를 올린 적 또는 겨눈 적 */
  target: { name: string; hp: number; maxHp: number; purifying: boolean } | null;
  purified: number;
  total: number;
  /** 다음 거점 이름·남은 거리·수비대 */
  next: { name: string; dist: number; guards: number } | null;
  waypointsOpen: number;
  waypointsTotal: number;
  dead: boolean;
  xpLost: number;
  /** 맞은 순간 화면 가장자리 붉게 (시각, ms) */
  hurtAt: number;
  toast: { text: string; at: number; kind?: "info" | "warn" | "good" } | null;
  sectionClear: boolean;
  mapOpen: boolean;
  set: (p: Partial<DodreamHud>) => void;
  toggleMap: () => void;
  say: (text: string, kind?: "info" | "warn" | "good") => void;
}

export const useDodream = create<DodreamHud>((set) => ({
  hp: 100,
  maxHp: 100,
  fury: 0,
  level: 1,
  xpInto: 0,
  xpNeed: 100,
  run: true,
  buff: 0,
  cd: {},
  target: null,
  purified: 0,
  total: 0,
  next: null,
  waypointsOpen: 1,
  waypointsTotal: 1,
  dead: false,
  xpLost: 0,
  hurtAt: 0,
  toast: null,
  sectionClear: false,
  mapOpen: false,
  set: (p) => set(p),
  toggleMap: () => set((s) => ({ mapOpen: !s.mapOpen })),
  say: (text, kind = "info") => set({ toast: { text, at: performance.now(), kind } }),
}));
