import * as THREE from "three";
import { PRESETS, type Preset } from "./presets";
import { getRegion } from "./region";

/**
 * 월드 시계: 실제 6시간 = 게임 속 하루 (24h). 모든 플레이어가 같은 시각을 본다(실제 시각 기준).
 * 해·달 위치는 지역의 위도·트레킹 성수기 적위(region.ts)로 태양시 기준 계산한다.
 *  - 돌로미티 46.6°N, 7월 중순(적위 +21.5°)
 *  - 엘 찰텐 49.3°S, 1월 중순(적위 -21°): 해가 북쪽 하늘을 지나고, 해 뜨는 시각 약 4:15·지는 시각 약 19:45(태양시)
 */
export const REAL_HOURS_PER_DAY = 6;
const rad = THREE.MathUtils.degToRad;

/** 게임 시각 (0~24, 태양시). offset 은 '시간 맞추기'로 옮긴 양 */
export function worldHour(offsetHours = 0, now = Date.now()) {
  const gameHours = (now / 3_600_000) * (24 / REAL_HOURS_PER_DAY);
  return (((gameHours + offsetHours) % 24) + 24) % 24;
}

/** 시간각·적위 → 방위각(북=0°, 시계방향)·고도각 (도) */
function horizontal(hourAngleDeg: number, decl: number) {
  const LAT = rad(getRegion().lat);
  const H = THREE.MathUtils.degToRad(hourAngleDeg);
  const sinEl = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H);
  const el = Math.asin(sinEl);
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(decl) * Math.cos(LAT)) + Math.PI;
  return { az: THREE.MathUtils.radToDeg(az), el: THREE.MathUtils.radToDeg(el) };
}

export function sunAt(hour: number) {
  return horizontal((hour - 12) * 15, rad(getRegion().sunDecl));
}

/** 달: 해보다 약 10시간 늦게 뜨는 상현~보름 무렵으로 단순화 */
export function moonAt(hour: number) {
  return horizontal((hour - 12 - 10) * 15, rad(getRegion().moonDecl));
}

/** 시간 맞추기 버튼 (태양시): 지역별 region.ts 의 timeJumps */

export type Palette = Omit<Preset, "label">;

const fromPreset = (p: Preset): Palette => {
  const { label, ...rest } = p;
  void label;
  return rest;
};
const MIDDAY = fromPreset(PRESETS.midday);
const GOLDEN = fromPreset(PRESETS.golden);
const SUNSET = fromPreset(PRESETS.sunset);
const DUSK = fromPreset(PRESETS.dusk);
const NIGHT = fromPreset(PRESETS.night);

const COLOR_KEYS = ["sunColor", "hemiSky", "hemiGround", "zenith", "horizon", "glow", "sunDisk", "cloudLit", "cloudShade", "shadowTint", "fogTint"] as const;
const NUM_KEYS = ["sunIntensity", "hemiIntensity", "glowStrength", "cloudCover", "fogDensity", "ink", "night"] as const;

export interface BlendedPalette {
  colors: Record<(typeof COLOR_KEYS)[number], THREE.Color>;
  sunIntensity: number;
  hemiIntensity: number;
  glowStrength: number;
  cloudCover: number;
  fogDensity: number;
  ink: number;
  night: number;
}

const tmp = new THREE.Color();
function blend(a: Palette, b: Palette, t: number, out: BlendedPalette) {
  for (const k of COLOR_KEYS) out.colors[k].set(a[k]).lerp(tmp.set(b[k]), t);
  for (const k of NUM_KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

export function newBlended(): BlendedPalette {
  const colors = Object.fromEntries(COLOR_KEYS.map((k) => [k, new THREE.Color()])) as BlendedPalette["colors"];
  return { colors, sunIntensity: 0, hemiIntensity: 0, glowStrength: 0, cloudCover: 0, fogDensity: 0, ink: 0, night: 0 };
}

const ss = (e0: number, e1: number, x: number) => THREE.MathUtils.smoothstep(x, e0, e1);

/**
 * 해의 고도(도) → 시간대 팔레트 (Sable 프리셋 보간)
 *  20° 위 한낮 오커 · 8~20° 골든아워 테라코타→한낮 · 0~8° 엔로사디라→골든아워 · -6~0° 황혼 보라→엔로사디라 · -12~-6° 밤 인디고→황혼 · 그 아래 밤
 * 아침도 같은 순서를 거꾸로 지난다 (박명 보라 → 붉은 일출 → 황금빛 → 한낮)
 */
export function paletteAt(sunEl: number, _morning: boolean, out: BlendedPalette) {
  if (sunEl >= 20) return blend(MIDDAY, MIDDAY, 0, out);
  if (sunEl >= 8) return blend(GOLDEN, MIDDAY, ss(8, 20, sunEl), out);
  if (sunEl >= 0) return blend(SUNSET, GOLDEN, ss(0, 8, sunEl), out);
  if (sunEl >= -6) return blend(DUSK, SUNSET, ss(-6, 0, sunEl), out);
  if (sunEl >= -12) return blend(NIGHT, DUSK, ss(-12, -6, sunEl), out);
  return blend(NIGHT, NIGHT, 0, out);
}

export function formatHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
