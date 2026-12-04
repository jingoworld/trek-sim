/**
 * 기온·체감 온도·보온 (v2.51, 진우님 '고도에 따른 기온 저하 — 일정 고도 위에서는 두꺼운 원정대 복장이 필요').
 *
 * 기온 = 지역 기준 지점의 그 계절 하루 평균 기온 − 6.5 °C/1,000 m × (고도 − 기준 고도) + 일교차 (오후 3시 최고, 새벽 3시 최저)
 *   - 6.5 °C/km 는 표준 대기 기온감률. 계절은 각 지역 해·달 기준(region.seasonNote)과 같음
 *   - 기준값은 그 계절 기상 관측 평년값을 반올림한 근사 (아래 표 주석)
 * 체감 = 바람 체감 온도(캐나다·미국 기상청 Wind Chill 식, 기온 10 °C 이하·바람 4.8 km/h 이상).
 *   바람은 지역 바람 세기, 수목한계 위(바람막이 없는 능선·고개)는 1.5배까지
 * 보온: 입은 옷의 보온값(°C)을 더함. 걷는 동안 편한 체감 하한 = 12 °C − 보온 (쉬면 4 °C 더 춥게 느낌)
 *   - 모자라는 만큼(부족 °C) 체력이 더 닳고 회복이 느려짐. 15 °C 넘게 모자라면 '저체온 위험' — 더 높이 오를 수 없음
 *   - 너무 두꺼우면(편한 상한 = 하한 + 22 °C 넘음) 더워서 체력이 더 닳음 → 낮은 곳에서는 벗어야 함
 */
import { gearOf } from "./catalog";
import type { Slot } from "./gear";

export interface Climate {
  /** 기준 지점 고도 (m) */
  refAlt: number;
  /** 그 계절 하루 평균 기온 (°C) */
  mean: number;
  /** 일교차의 절반 (°C) — 최고 = 평균 + amp, 최저 = 평균 − amp */
  amp: number;
  /** 기준 지점 이름 (안내용) */
  ref: string;
}

/** 지역별 기후 (계절 = region.seasonNote) */
export const CLIMATE: Record<string, Climate> = {
  dolomiti: { refAlt: 1224, mean: 16, amp: 6, ref: "코르티나 담페초 7월" },
  tmb: { refAlt: 1035, mean: 17, amp: 7, ref: "샤모니 7월" },
  hauteroute: { refAlt: 1608, mean: 14, amp: 7, ref: "체르마트 7월" },
  fitzroy: { refAlt: 400, mean: 12, amp: 6, ref: "엘 찰텐 1월" },
  fiordland: { refAlt: 10, mean: 14.5, amp: 5, ref: "밀포드 사운드 1월" },
  annapurna: { refAlt: 827, mean: 21, amp: 6, ref: "포카라 10월 하순" },
  everest: { refAlt: 3440, mean: 5.5, amp: 7, ref: "남체 바자르 10월 하순" },
  alai: { refAlt: 3600, mean: 9, amp: 8, ref: "아치크타시 7월 하순" },
  inca: { refAlt: 3400, mean: 9.5, amp: 10, ref: "쿠스코 7월(건기)" },
  bukhansan: { refAlt: 86, mean: 12.5, amp: 6, ref: "서울 10월 하순" },
  seoraksan: { refAlt: 18, mean: 13.5, amp: 5, ref: "속초 10월 하순" },
  hallasan: { refAlt: 20, mean: 16.5, amp: 4, ref: "제주 10월 하순" },
  jirisan: { refAlt: 90, mean: 11.5, amp: 7, ref: "남원 10월 하순" },
};

export const LAPSE = 6.5; // °C / 1,000 m

/** 고도 alt(m), 시각 hour(0~24) 의 기온 */
export function airTemp(regionId: string, alt: number, hour: number) {
  const c = CLIMATE[regionId];
  if (!c) return 15;
  return c.mean - (LAPSE * (alt - c.refAlt)) / 1000 + c.amp * Math.cos(((hour - 15) / 24) * Math.PI * 2);
}

/** 바람 체감 온도 (Wind Chill Index, km/h) */
export function windChill(t: number, windKmh: number) {
  if (t > 10 || windKmh < 4.8) return t;
  const v = Math.pow(windKmh, 0.16);
  return Math.min(t, 13.12 + 0.6215 * t - 11.37 * v + 0.3965 * t * v);
}

/** 체감 온도: 지역 바람(m/s), 수목한계 위로 1,000 m 오르면 1.5배 */
export function feelsLike(t: number, windMs: number, alt: number, treeLine: number) {
  const k = 1 + 0.5 * Math.min(1, Math.max(0, (alt - treeLine) / 1000));
  return windChill(t, windMs * 3.6 * k);
}

/** 입은 옷의 보온값 합 (°C). 세트 의상은 다운 수트처럼 한 벌이 전부를 대신하면 그 값과 큰 쪽 */
export function clothingWarmth(equipped: Partial<Record<Slot, string>>) {
  let sum = 0;
  let outfit = 0;
  for (const [slot, ref] of Object.entries(equipped)) {
    const g = ref ? gearOf(ref) : undefined;
    if (!g?.warmth) continue;
    if (slot === "outfit") outfit = g.warmth;
    else sum += g.warmth;
  }
  // 다운 수트는 위아래 한 벌(안에 입은 옷 위에 덧입음): 수트 값 + 안쪽 옷의 절반. 판초·알파인 세트는 겹쳐 입는 정도
  return outfit >= 20 ? outfit + sum * 0.5 : sum + outfit;
}

export const COMFORT_BASE = 12; // °C, 티셔츠 한 장으로 걸을 때 편한 체감 하한
export const HOT_SPAN = 22; // °C, 편한 체감 범위의 폭
export const DANGER = 15; // °C, 이만큼 넘게 모자라면 저체온 위험

export type ColdLevel = "ok" | "chilly" | "cold" | "danger" | "hot";

/** 체감 feel, 보온 warmth → 상태 */
export function thermal(feel: number, warmth: number, resting = false) {
  const lo = COMFORT_BASE - warmth + (resting ? 4 : 0);
  const deficit = Math.max(0, lo - feel);
  const over = Math.max(0, feel - (lo + HOT_SPAN));
  const level: ColdLevel = deficit > DANGER ? "danger" : deficit > 7 ? "cold" : deficit > 0 ? "chilly" : over > 0 ? "hot" : "ok";
  return { lo, deficit, over, level };
}

/** 이 체감에서 '저체온 위험'을 피하려면 필요한 최소 보온값 */
export const warmthNeeded = (feel: number) => Math.max(0, COMFORT_BASE - DANGER - feel);

/** 보온값 → 어떤 옷이 필요한지 한 줄 */
export function warmthHint(need: number) {
  if (need <= 4) return "바람막이";
  if (need <= 9) return "플리스";
  if (need <= 17) return "보온 재킷";
  if (need <= 29) return "원정대 다운 파카";
  return "고산 다운 수트";
}

/** 코스 정상부(최고 고도) 새벽(5시)·한낮(14시) 체감 온도와 저체온 위험을 피하는 데 필요한 보온값 */
export function courseCold(regionId: string, alt: number, treeLine: number, windMs = 3) {
  const dawn = feelsLike(airTemp(regionId, alt, 5), windMs, alt, treeLine);
  const noon = feelsLike(airTemp(regionId, alt, 14), windMs, alt, treeLine);
  return { dawn, noon, need: warmthNeeded(dawn) };
}
