// 시간대 색 프리셋 (Sable 풍, CLAUDE.md 3번). 색은 sRGB hex.
// worldClock.ts 의 paletteAt 이 해 고도에 따라 이 프리셋들 사이를 부드럽게 보간하고,
// Scene 의 Atmosphere 가 빛 색·그림자 색조·하늘 그라데이션·안개·잉크 세기에 매 프레임 반영한다.

export type PresetId = "midday" | "golden" | "sunset" | "dusk" | "night";

export interface Preset {
  label: string;
  /** 햇빛(밤에는 달빛) 색과 세기 */
  sunColor: string;
  sunIntensity: number;
  /** 하늘·땅 반사광 (그림자 띠의 바탕 밝기) */
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /** 하늘 돔 그라데이션: 천정 → 지평선, 해 쪽 산란색 */
  zenith: string;
  horizon: string;
  glow: string;
  glowStrength: number;
  sunDisk: string;
  cloudLit: string;
  cloudShade: string;
  cloudCover: number; // 0.3 = 많음, 0.7 = 적음
  /** 그림자 띠에 남는 빛의 색조 (그림자가 검지 않고 색을 띠게) */
  shadowTint: string;
  /** 높이 안개 */
  fogDensity: number;
  fogTint: string;
  /** 잉크 선 세기 0~1 */
  ink: number;
  /** 0 낮 ~ 1 밤 (별·달) */
  night: number;
}

export const PRESETS: Record<PresetId, Preset> = {
  // 한낮 오커: 높은 해, 따뜻한 모래빛 안개, 갈색 기운의 그림자
  midday: {
    label: "한낮 오커",
    sunColor: "#fff0d4", sunIntensity: 2.6,
    hemiSky: "#b6c6d4", hemiGround: "#8c7656", hemiIntensity: 1.15,
    zenith: "#4f8fc8", horizon: "#e7dcc2", glow: "#fbefd2", glowStrength: 0.3, sunDisk: "#ffffff",
    cloudLit: "#fffaf0", cloudShade: "#c9c3cf", cloudCover: 0.55,
    shadowTint: "#7a5c5c", fogDensity: 1.0e-4, fogTint: "#e2c99a", ink: 0.85, night: 0,
  },
  // 골든아워 테라코타: 낮은 해(약 3~10°), 붉은 흙빛 안개, 자줏빛 그림자 — 돌로미티 엔로사디라 직전
  golden: {
    label: "골든아워 테라코타",
    sunColor: "#ffb47a", sunIntensity: 2.8,
    hemiSky: "#a9a8c6", hemiGround: "#7c5444", hemiIntensity: 1.05,
    zenith: "#4c6ea8", horizon: "#f1c493", glow: "#ffa468", glowStrength: 0.9, sunDisk: "#ffe4be",
    cloudLit: "#ffc896", cloudShade: "#957ea0", cloudCover: 0.58,
    shadowTint: "#7c5370", fogDensity: 1.15e-4, fogTint: "#e7a77c", ink: 0.8, night: 0,
  },
  // 해 질 녘(0°): 가장 붉은 테라코타 (엔로사디라: 돌로마이트 벽이 분홍·주황으로)
  sunset: {
    label: "엔로사디라",
    sunColor: "#ff8a5c", sunIntensity: 3.0,
    hemiSky: "#8e86b8", hemiGround: "#5a3c46", hemiIntensity: 1.0,
    zenith: "#3c4c8c", horizon: "#f2a88e", glow: "#ff8f66", glowStrength: 1.0, sunDisk: "#ffd9b4",
    cloudLit: "#ffa88a", cloudShade: "#7a6498", cloudCover: 0.6,
    shadowTint: "#74468a", fogDensity: 1.25e-4, fogTint: "#e48f86", ink: 0.78, night: 0,
  },
  // 황혼 보라/마젠타: 해가 진 뒤(약 -4°), 분홍·보라 하늘과 안개
  dusk: {
    label: "황혼 보라",
    sunColor: "#c27ab4", sunIntensity: 0.95,
    hemiSky: "#6c5c9c", hemiGround: "#3b2a44", hemiIntensity: 0.9,
    zenith: "#2c2f6c", horizon: "#d790b2", glow: "#ef8fa4", glowStrength: 0.8, sunDisk: "#ffd0c0",
    cloudLit: "#e59cba", cloudShade: "#5a4a86", cloudCover: 0.6,
    shadowTint: "#5c418e", fogDensity: 1.25e-4, fogTint: "#b887c4", ink: 0.75, night: 0.35,
  },
  // 밤 인디고: 달빛, 남색 하늘·안개
  night: {
    label: "밤 인디고",
    sunColor: "#8fa2e0", sunIntensity: 0.6,
    hemiSky: "#2c3672", hemiGround: "#161a32", hemiIntensity: 0.6,
    zenith: "#0a0f2e", horizon: "#26306a", glow: "#3a4890", glowStrength: 0.4, sunDisk: "#eef2ff",
    cloudLit: "#4d5a8c", cloudShade: "#1c2246", cloudCover: 0.62,
    shadowTint: "#3a4290", fogDensity: 1.0e-4, fogTint: "#3a4588", ink: 0.7, night: 1,
  },
};

/** 카메라 시점 id (지역마다 다름: region.ts 의 views) */
export type ViewId = string;
