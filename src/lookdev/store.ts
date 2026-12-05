import type { MountId } from "../animation/mount";
import { create } from "zustand";
import { DEV_MODE } from "../game/profile";
import { getRegion, setRegionConfig } from "./region";
import { worldHour } from "./worldClock";
import type { PresetId, ViewId } from "./presets";

export type Mode = "free" | "walk";
export const TIME_SCALES = [1, 3, 6, 12, 30, 60] as const;

/** 자동 걷기: 레벨 1부터 (v2.47 진우님 결정, 예전 레벨 8) (주소에 ?dev 를 붙이면 개발용으로 항상 해금) */
export const AUTO_UNLOCK_LEVEL = 1;
export const canUseAuto = (level: number) => DEV_MODE || level >= AUTO_UNLOCK_LEVEL;

export interface WalkHud {
  d: number; // 코스 위 거리 (m)
  y: number; // 현재 고도 (m)
  trekSeconds: number; // 실제 시간 환산 경과 (s)
  speedKmh: number;
  manual: boolean; // 직접 조종 중 (자동 걷기 꺼짐)
  offRoute: number; // 코스에서 떨어진 거리 (m)
  stamina: number; // 0~1
  exhausted: boolean;
  onTrail: boolean;
  /** 기온·체감 온도 (°C), 추위 상태, 입은 옷 보온값 (v2.51 climate.ts) */
  temp?: number;
  feel?: number;
  cold?: "ok" | "chilly" | "cold" | "danger" | "hot";
  warmth?: number;
  /** 체온 (v2.53): 지금 체온(서서히 따라감)과 이 상태가 계속될 때 가는 체온 */
  body?: number;
  bodyTarget?: number;
}

/** 상호작용 대상: 이정표(체크포인트·갈림길) 또는 산장 */
export interface Interactable {
  key: string;
  kind: "sign" | "hut" | "photo";
  label: string; // 버튼에 보일 이름
  name?: string; // 산장 이름
  junction?: number; // 갈림길 인덱스
  checkpoint?: number; // 체크포인트 인덱스
  spot?: string; // 사진 명소 id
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
  /** 투시 (v2.35): 카메라와 캐릭터 사이를 가리는 산·나무·건물을 잘라 내고, 카메라는 산에 막히지 않고 원하는 각도 그대로 */
  xray: boolean;
  outlines: boolean;
  route: boolean;
  mode: Mode;
  playing: boolean; // 자동 걷기 켜짐
  /** 지금 타고 있는 탈것 (v2.38, animation/mount.ts) — 걸으면 null */
  mount: MountId | null;
  setMount: (m: MountId | null) => void;
  run: boolean; // 빨리 걷기 (토글)
  fpv: boolean; // 1인칭 (직접 켬)
  fpvAuto: boolean; // 비아페라타 급경사에서 자동 1인칭
  fpvActive: boolean; // 지금 1인칭인가 (표시용)
  timeOffset: number; // 월드 시계를 옮긴 양 (시간)
  course: string; // 지금 걷는 코스 id
  reverse: boolean; // 역방향으로 걷는가
  continueToken: number; // 이어 걷기 (위치·시간·체력 유지)
  finished: boolean; // 지금 코스를 완주함
  interact: Interactable[]; // 가까이 있는 상호작용 대상 (가까운 순)
  openInteract: Interactable | null; // 열려 있는 상호작용 창
  timeScale: number;
  hud: WalkHud;
  toast: Toast | null;
  restartToken: number;
  pointerLocked: boolean;
  screen: "globe" | "region";
  region: string; // 지금 들어온 지역 (region.ts 의 id)
  enterRegion: (id: string) => void;
  panel: null | "gear" | "courses" | "album" | "stamps";
  /** 사진 찍기 중인 명소 id (null = 아님) */
  photo: string | null;
  /** 사진에 내 캐릭터를 넣을까 */
  photoPerson: boolean;
  resumeToken: number;
  viewToken: number;
  setPreset: (p: PresetId) => void;
  setView: (v: ViewId) => void;
  toggleLabels: () => void;
  toggleXray: () => void;
  toggleOutlines: () => void;
  toggleRoute: () => void;
  setMode: (m: Mode) => void;
  setPlaying: (p: boolean) => void;
  setRun: (v: boolean) => void;
  toggleRun: () => void;
  toggleFpv: () => void;
  toggleFpvAuto: () => void;
  setFpvActive: (v: boolean) => void;
  jumpTo: (hour: number) => void;
  setCourse: (id: string, reverse?: boolean) => void;
  continueCourse: (id: string, reverse: boolean) => void;
  setFinished: (v: boolean) => void;
  setInteract: (i: Interactable[]) => void;
  setOpenInteract: (i: Interactable | null) => void;
  setTimeScale: (s: number) => void;
  setHud: (h: WalkHud) => void;
  showToast: (t: Omit<Toast, "id">) => void;
  clearToast: (id: number) => void;
  restart: () => void;
  setPointerLocked: (v: boolean) => void;
  setScreen: (s: "globe" | "region") => void;
  setPanel: (p: null | "gear" | "courses" | "album" | "stamps") => void;
  setPhoto: (id: string | null) => void;
  togglePhotoPerson: () => void;
  resume: () => void;
}

export const useLookDev = create<LookDevState>((set) => ({
  preset: "midday",
  view: "locatelli",
  labels: true,
  xray: true,
  outlines: true,
  route: true,
  mode: "free",
  mount: null,
  setMount: (mount) => set({ mount }),
  playing: false,
  run: false,
  fpv: false,
  fpvAuto: true,
  fpvActive: false,
  timeOffset: 0,
  course: "trecime",
  reverse: false,
  continueToken: 0,
  finished: false,
  interact: [],
  openInteract: null,
  timeScale: 6,
  hud: { d: 0, y: 0, trekSeconds: 0, speedKmh: 0, manual: false, offRoute: 0, stamina: 1, exhausted: false, onTrail: true },
  toast: null,
  restartToken: 0,
  pointerLocked: false,
  screen: "globe",
  region: "dolomiti",
  // 지역 입장: 지역 설정을 바꾸고 그 지역의 기본 코스·시점으로
  enterRegion: (id) => {
    setRegionConfig(id);
    const r = getRegion();
    set({ region: r.id, course: r.defaultCourse, reverse: false, view: r.defaultView, screen: "region", mode: "free", mount: null, panel: null, playing: false, finished: false, photo: null });
  },
  panel: null,
  photo: null,
  photoPerson: true,
  resumeToken: 0,
  viewToken: 0,
  setPreset: (preset) => set({ preset }),
  setView: (view) => set((s) => ({ view, mode: "free", viewToken: s.viewToken + 1 })),
  toggleLabels: () => set((s) => ({ labels: !s.labels })),
  toggleXray: () => set((s) => ({ xray: !s.xray })),
  toggleOutlines: () => set((s) => ({ outlines: !s.outlines })),
  toggleRoute: () => set((s) => ({ route: !s.route })),
  setMode: (mode) => set({ mode, playing: false, photo: null }),
  setPlaying: (playing) => set({ playing }),
  setRun: (run) => set({ run }),
  toggleRun: () => set((s) => ({ run: !s.run })),
  toggleFpv: () => set((s) => ({ fpv: !s.fpvActive, fpvAuto: s.fpvActive ? false : s.fpvAuto })),
  toggleFpvAuto: () => set((s) => ({ fpvAuto: !s.fpvAuto })),
  setFpvActive: (fpvActive) => set((s) => (s.fpvActive === fpvActive ? {} : { fpvActive })),
  setCourse: (course, reverse = false) => set({ course, reverse, finished: false }),
  continueCourse: (course, reverse) =>
    set((s) => ({ course, reverse, finished: false, playing: false, continueToken: s.continueToken + 1 })),
  setFinished: (finished) => set({ finished }),
  setInteract: (interact) =>
    set((s) => (s.interact.map((i) => i.key).join() === interact.map((i) => i.key).join() ? {} : { interact })),
  setOpenInteract: (openInteract) => set({ openInteract }),
  // 월드 시계를 지정한 시각으로 (실제 시간과의 차이를 offset 으로 기억)
  jumpTo: (hour) => set({ timeOffset: (((hour - worldHour(0)) % 24) + 24) % 24 }),
  setTimeScale: (timeScale) => set({ timeScale }),
  setHud: (hud) => set({ hud }),
  showToast: (t) => set({ toast: { ...t, id: Date.now() } }),
  clearToast: (id) => set((s) => (s.toast?.id === id ? { toast: null } : {})),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setScreen: (screen) => set({ screen, mode: "free", panel: null, playing: false, photo: null }),
  setPanel: (panel) => set({ panel }),
  setPhoto: (photo) => set({ photo, playing: false, openInteract: null }),
  togglePhotoPerson: () => set((s) => ({ photoPerson: !s.photoPerson })),
  restart: () => set((s) => ({ restartToken: s.restartToken + 1, playing: false, finished: false })),
  resume: () => set((s) => ({ resumeToken: s.resumeToken + 1 })),
}));
