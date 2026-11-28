// 시간대 프리셋 (여름 트레킹 시즌 기준). 색은 sRGB hex.
// 태양 방위각: 북=0°, 동=90° (시계 방향)

export type PresetId = "morning" | "noon" | "enrosadira";

export interface Preset {
  label: string;
  sunAzimuth: number; // deg
  sunElevation: number; // deg
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  zenith: string;
  horizon: string;
  glow: string; // 태양 쪽 대기 산란색
  glowStrength: number;
  sunDisk: string;
  cloudLit: string;
  cloudShade: string;
  cloudCover: number; // 0.3 = 많음, 0.7 = 적음
  fogDensity: number;
  outlineDarken: number;
}

export const PRESETS: Record<PresetId, Preset> = {
  morning: {
    label: "아침",
    sunAzimuth: 95,
    sunElevation: 13,
    sunColor: "#ffd2a1",
    sunIntensity: 2.6,
    hemiSky: "#9dbfe0",
    hemiGround: "#5d5a4a",
    hemiIntensity: 1.25,
    zenith: "#5f97cf",
    horizon: "#d4dde0",
    glow: "#ffd9a8",
    glowStrength: 0.85,
    sunDisk: "#fff3dc",
    cloudLit: "#fff1df",
    cloudShade: "#a9b5cc",
    cloudCover: 0.58,
    fogDensity: 1.1e-4,
    outlineDarken: 0.58,
  },
  noon: {
    label: "한낮",
    sunAzimuth: 175,
    sunElevation: 58,
    sunColor: "#fff5e4",
    sunIntensity: 2.7,
    hemiSky: "#a4c8ec",
    hemiGround: "#6e6853",
    hemiIntensity: 1.35,
    zenith: "#3a7fcf",
    horizon: "#c2dbeb",
    glow: "#f4f1e6",
    glowStrength: 0.35,
    sunDisk: "#ffffff",
    cloudLit: "#ffffff",
    cloudShade: "#b4c4da",
    cloudCover: 0.52,
    fogDensity: 0.9e-4,
    outlineDarken: 0.55,
  },
  enrosadira: {
    label: "엔로사디라",
    sunAzimuth: 298,
    sunElevation: 3.5,
    sunColor: "#ff8f66",
    sunIntensity: 3.0,
    hemiSky: "#7d7fb8",
    hemiGround: "#4d3f4a",
    hemiIntensity: 1.15,
    zenith: "#36457f",
    horizon: "#efab95",
    glow: "#ff9b6e",
    glowStrength: 1.0,
    sunDisk: "#ffe0b8",
    cloudLit: "#ffb08a",
    cloudShade: "#6d6596",
    cloudCover: 0.6,
    fogDensity: 1.3e-4,
    outlineDarken: 0.5,
  },
};

export type ViewId = "locatelli" | "forcella" | "auronzo" | "cadini" | "aerial";

export const VIEW_LABELS: Record<ViewId, string> = {
  locatelli: "로카텔리 산장 (북벽 정면)",
  forcella: "포르첼라 라바레도",
  auronzo: "아우론초 산장",
  cadini: "카디니 전망대",
  aerial: "항공 뷰",
};
