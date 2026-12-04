import { create } from "zustand";

/** 화면(HUD) 표시용 상태 — 게임 루프가 초당 10번 정도 갱신 */
export interface DodreamHud {
  hp: number;
  maxHp: number;
  /** 직업 자원 */
  res: number;
  resMax: number;
  level: number;
  xpInto: number;
  xpNeed: number;
  run: boolean;
  /** 걸린 강화 (아이콘·남은 초) */
  buffs: { id: string; icon: string; t: number; color: string }[];
  /** 스킬별 남은 재사용 대기 / 전체 (s) */
  cd: Record<string, number>;
  cdFull: Record<string, number>;
  /** 단축 칸 [우클릭, 1, 2, 3, 4] */
  bar: (string | null)[];
  /** 남은 스킬 포인트 */
  points: number;
  allies: number;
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
  skillsOpen: boolean;
  invOpen: boolean;
  /** 스킬·장비를 바꿀 때마다 +1 (창 다시 그리기) */
  rev: number;
  set: (p: Partial<DodreamHud>) => void;
  toggleMap: () => void;
  say: (text: string, kind?: "info" | "warn" | "good") => void;
  bump: () => void;
}

export const useDodream = create<DodreamHud>((set) => ({
  hp: 100,
  maxHp: 100,
  res: 0,
  resMax: 100,
  level: 1,
  xpInto: 0,
  xpNeed: 100,
  run: true,
  buffs: [],
  cd: {},
  cdFull: {},
  bar: [null, null, null, null, null],
  points: 0,
  allies: 0,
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
  skillsOpen: false,
  invOpen: false,
  rev: 0,
  set: (p) => set(p),
  toggleMap: () => set((s) => ({ mapOpen: !s.mapOpen, skillsOpen: false, invOpen: false })),
  say: (text, kind = "info") => set({ toast: { text, at: performance.now(), kind } }),
  bump: () => set((s) => ({ rev: s.rev + 1 })),
}));
