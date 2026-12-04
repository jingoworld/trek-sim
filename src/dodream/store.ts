import { create } from "zustand";

/** 화면(HUD) 표시용 상태 — 게임 루프가 초당 10번 정도 갱신 */
export interface DodreamHud {
  hp: number;
  maxHp: number;
  level: number;
  xpInto: number;
  xpNeed: number;
  /** 마우스를 올린 적 또는 겨눈 적 */
  target: { name: string; hp: number; maxHp: number; purifying: boolean } | null;
  purified: number;
  total: number;
  dead: boolean;
  xpLost: number;
  /** 맞은 순간 화면 가장자리 붉게 (시각, ms) */
  hurtAt: number;
  toast: { text: string; at: number } | null;
  sectionClear: boolean;
  set: (p: Partial<DodreamHud>) => void;
}

export const useDodream = create<DodreamHud>((set) => ({
  hp: 100,
  maxHp: 100,
  level: 1,
  xpInto: 0,
  xpNeed: 100,
  target: null,
  purified: 0,
  total: 0,
  dead: false,
  xpLost: 0,
  hurtAt: 0,
  toast: null,
  sectionClear: false,
  set: (p) => set(p),
}));
