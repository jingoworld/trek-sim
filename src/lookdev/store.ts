import { create } from "zustand";
import type { PresetId, ViewId } from "./presets";

interface LookDevState {
  preset: PresetId;
  view: ViewId;
  labels: boolean;
  outlines: boolean;
  setPreset: (p: PresetId) => void;
  setView: (v: ViewId) => void;
  toggleLabels: () => void;
  toggleOutlines: () => void;
}

export const useLookDev = create<LookDevState>((set) => ({
  preset: "morning",
  view: "locatelli",
  labels: true,
  outlines: true,
  setPreset: (preset) => set({ preset }),
  setView: (view) => set({ view }),
  toggleLabels: () => set((s) => ({ labels: !s.labels })),
  toggleOutlines: () => set((s) => ({ outlines: !s.outlines })),
}));
