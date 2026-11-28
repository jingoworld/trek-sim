import { create } from "zustand";
import type { PresetId, ViewId } from "./presets";

export type Mode = "free" | "walk";
export const TIME_SCALES = [10, 30, 60, 120] as const;

export interface WalkHud {
  d: number; // 코스 위 거리 (m)
  y: number; // 현재 고도 (m)
  trekSeconds: number; // 실제 시간 환산 경과 (s)
  speedKmh: number;
  manual: boolean; // WASD 자유 보행 중
  offRoute: number; // 코스에서 떨어진 거리 (m)
}

export interface Toast {
  id: number;
  title: string;
  note: string;
}

interface LookDevState {
  preset: PresetId;
  view: ViewId;
  labels: boolean;
  outlines: boolean;
  route: boolean;
  mode: Mode;
  playing: boolean;
  timeScale: number;
  hud: WalkHud;
  toast: Toast | null;
  restartToken: number;
  resumeToken: number;
  viewToken: number;
  setPreset: (p: PresetId) => void;
  setView: (v: ViewId) => void;
  toggleLabels: () => void;
  toggleOutlines: () => void;
  toggleRoute: () => void;
  setMode: (m: Mode) => void;
  setPlaying: (p: boolean) => void;
  setTimeScale: (s: number) => void;
  setHud: (h: WalkHud) => void;
  showToast: (t: Omit<Toast, "id">) => void;
  clearToast: (id: number) => void;
  restart: () => void;
  resume: () => void;
}

export const useLookDev = create<LookDevState>((set) => ({
  preset: "morning",
  view: "locatelli",
  labels: true,
  outlines: true,
  route: true,
  mode: "free",
  playing: true,
  timeScale: 30,
  hud: { d: 0, y: 0, trekSeconds: 0, speedKmh: 0, manual: false, offRoute: 0 },
  toast: null,
  restartToken: 0,
  resumeToken: 0,
  viewToken: 0,
  setPreset: (preset) => set({ preset }),
  setView: (view) => set((s) => ({ view, mode: "free", viewToken: s.viewToken + 1 })),
  toggleLabels: () => set((s) => ({ labels: !s.labels })),
  toggleOutlines: () => set((s) => ({ outlines: !s.outlines })),
  toggleRoute: () => set((s) => ({ route: !s.route })),
  setMode: (mode) => set({ mode, playing: true }),
  setPlaying: (playing) => set({ playing }),
  setTimeScale: (timeScale) => set({ timeScale }),
  setHud: (hud) => set({ hud }),
  showToast: (t) => set({ toast: { ...t, id: Date.now() } }),
  clearToast: (id) => set((s) => (s.toast?.id === id ? { toast: null } : {})),
  restart: () => set((s) => ({ restartToken: s.restartToken + 1, playing: true })),
  resume: () => set((s) => ({ resumeToken: s.resumeToken + 1, playing: true })),
}));
