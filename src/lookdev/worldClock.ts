import * as THREE from "three";
import { PRESETS, type Preset } from "./presets";

/**
 * 월드 시계: 실제 6시간 = 게임 속 하루 (24h). 모든 플레이어가 같은 시각을 본다(실제 시각 기준).
 * 해·달 위치는 돌로미티(46.6°N) 7월 중순(적위 +21.5°) 기준의 태양시로 계산한다.
 */
export const REAL_HOURS_PER_DAY = 6;
const LAT = THREE.MathUtils.degToRad(46.62);
const SUN_DECL = THREE.MathUtils.degToRad(21.5);
const MOON_DECL = THREE.MathUtils.degToRad(-12);

/** 게임 시각 (0~24, 태양시). offset 은 '시간 맞추기'로 옮긴 양 */
export function worldHour(offsetHours = 0, now = Date.now()) {
  const gameHours = (now / 3_600_000) * (24 / REAL_HOURS_PER_DAY);
  return (((gameHours + offsetHours) % 24) + 24) % 24;
}

/** 시간각·적위 → 방위각(북=0°, 시계방향)·고도각 (도) */
function horizontal(hourAngleDeg: number, decl: number) {
  const H = THREE.MathUtils.degToRad(hourAngleDeg);
  const sinEl = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H);
  const el = Math.asin(sinEl);
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(decl) * Math.cos(LAT)) + Math.PI;
  return { az: THREE.MathUtils.radToDeg(az), el: THREE.MathUtils.radToDeg(el) };
}

export function sunAt(hour: number) {
  return horizontal((hour - 12) * 15, SUN_DECL);
}

/** 달: 해보다 약 10시간 늦게 뜨는 상현~보름 무렵으로 단순화 */
export function moonAt(hour: number) {
  return horizontal((hour - 12 - 10) * 15, MOON_DECL);
}

/** 시간 맞추기 버튼 (태양시) */
export const TIME_JUMPS: { id: string; label: string; hour: number }[] = [
  { id: "morning", label: "아침", hour: 7 },
  { id: "noon", label: "한낮", hour: 12.5 },
  { id: "enrosadira", label: "엔로사디라", hour: 19.55 },
  { id: "night", label: "밤", hour: 23 },
];

export type Palette = Omit<Preset, "label" | "sunAzimuth" | "sunElevation"> & { night: number };

const fromPreset = (p: Preset): Palette => ({ ...p, night: 0 });
const DAY = fromPreset(PRESETS.noon);
const GOLDEN = fromPreset(PRESETS.morning);
const EVENING_GLOW = fromPreset(PRESETS.enrosadira);
const DAWN_GLOW: Palette = {
  sunColor: "#ffad7a", sunIntensity: 2.6, hemiSky: "#8fa0cf", hemiGround: "#4d4550", hemiIntensity: 1.1,
  zenith: "#4a69a8", horizon: "#f3c2a8", glow: "#ffb98a", glowStrength: 0.95, sunDisk: "#ffe6c8",
  cloudLit: "#ffc7a0", cloudShade: "#7a7aa6", cloudCover: 0.6, fogDensity: 1.25e-4, outlineDarken: 0.52, night: 0,
};
const TWILIGHT: Palette = {
  sunColor: "#8487c0", sunIntensity: 0.6, hemiSky: "#4b5488", hemiGround: "#2a2433", hemiIntensity: 0.8,
  zenith: "#1c2550", horizon: "#9a7f9e", glow: "#e39a83", glowStrength: 0.7, sunDisk: "#ffd7b5",
  cloudLit: "#c98f93", cloudShade: "#4a4a78", cloudCover: 0.6, fogDensity: 1.2e-4, outlineDarken: 0.55, night: 0.45,
};
const NIGHT: Palette = {
  sunColor: "#8ea6d8", sunIntensity: 0.55, hemiSky: "#2a3558", hemiGround: "#141820", hemiIntensity: 0.55,
  zenith: "#070b1c", horizon: "#1c2742", glow: "#2c3a63", glowStrength: 0.4, sunDisk: "#eef2ff",
  cloudLit: "#4a5677", cloudShade: "#1a2138", cloudCover: 0.62, fogDensity: 1.0e-4, outlineDarken: 0.6, night: 1,
};

export interface BlendedPalette {
  colors: Record<"sunColor" | "hemiSky" | "hemiGround" | "zenith" | "horizon" | "glow" | "sunDisk" | "cloudLit" | "cloudShade", THREE.Color>;
  sunIntensity: number;
  hemiIntensity: number;
  glowStrength: number;
  cloudCover: number;
  fogDensity: number;
  outlineDarken: number;
  night: number;
}

const COLOR_KEYS = ["sunColor", "hemiSky", "hemiGround", "zenith", "horizon", "glow", "sunDisk", "cloudLit", "cloudShade"] as const;
const NUM_KEYS = ["sunIntensity", "hemiIntensity", "glowStrength", "cloudCover", "fogDensity", "outlineDarken", "night"] as const;

function blend(a: Palette, b: Palette, t: number, out: BlendedPalette) {
  for (const k of COLOR_KEYS) out.colors[k].set(a[k]).lerp(new THREE.Color(b[k]), t);
  for (const k of NUM_KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

export function newBlended(): BlendedPalette {
  const colors = Object.fromEntries(COLOR_KEYS.map((k) => [k, new THREE.Color()])) as BlendedPalette["colors"];
  return { colors, sunIntensity: 0, hemiIntensity: 0, glowStrength: 0, cloudCover: 0, fogDensity: 0, outlineDarken: 0, night: 0 };
}

const ss = (e0: number, e1: number, x: number) => THREE.MathUtils.smoothstep(x, e0, e1);

/** 해의 고도(도)와 오전/오후에 따른 하늘·빛 색 */
export function paletteAt(sunEl: number, morning: boolean, out: BlendedPalette) {
  const glow = morning ? DAWN_GLOW : EVENING_GLOW;
  if (sunEl >= 20) return blend(DAY, DAY, 0, out);
  if (sunEl >= 6) return blend(GOLDEN, DAY, ss(6, 20, sunEl), out);
  if (sunEl >= 0) return blend(glow, GOLDEN, ss(0, 6, sunEl), out);
  if (sunEl >= -6) return blend(TWILIGHT, glow, ss(-6, 0, sunEl), out);
  if (sunEl >= -12) return blend(NIGHT, TWILIGHT, ss(-12, -6, sunEl), out);
  return blend(NIGHT, NIGHT, 0, out);
}

export function formatHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
