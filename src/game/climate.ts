/**
 * 기온·체감 온도·보온 (v2.51, 진우님 '고도에 따른 기온 저하 — 일정 고도 위에서는 두꺼운 원정대 복장이 필요').
 *
 * 기온 = 지역 기준 지점의 그 계절 하루 평균 기온 − 6.5 °C/1,000 m × (고도 − 기준 고도) + 일교차 (오후 3시 최고, 새벽 3시 최저)
 *   - 6.5 °C/km 는 표준 대기 기온감률. 계절은 각 지역 해·달 기준(region.seasonNote)과 같음
 *   - 기준값은 WMO 기후 평년값 1991–2020 관측소 자료 (v2.52, 아래 표 주석. 공식 자료가 없는 두 곳은 근사)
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

/**
 * 지역별 기후 (계절 = region.seasonNote). v2.52: 세계기상기구(WMO) 기후 평년값 1991–2020 (각국 기상청이 낸 관측소 자료,
 * 미국 NOAA NCEI 보관 'WMO Climate Normals 1991-2020')으로 확인·교체. 하순은 이번 달·다음 달 평균 사이를 날짜로 보간,
 * amp = (일 최고 평균 − 일 최저 평균) / 2. 코스 근처에 WMO 관측소가 없으면 가장 가까운 관측소 + 기온감률 6.5 °C/km 로 옮겨 씀.
 */
export const CLIMATE: Record<string, Climate> = {
  // 도비아코(코르티나 북쪽 22 km, 1,222 m) 7월: 평균 16.6 · 최고 22.6 · 최저 10.9
  dolomiti: { refAlt: 1222, mean: 16.6, amp: 5.8, ref: "도비아코 7월 (WMO 1991–2020)" },
  // 샤모니: 메테오프랑스 관측소 기후표를 받지 못함(서버 연결 안 됨) — 기존 근사값 유지.
  //   가장 가까운 WMO 관측소 부르생모리스(865 m, 7월 19.8 °C)는 따뜻한 타랑테즈 골짜기라 그대로 쓰면 샤모니가 1.7 °C 더 따뜻해짐
  tmb: { refAlt: 1035, mean: 17, amp: 7, ref: "샤모니 7월 (근사, 공식 자료 미확인)" },
  // 체르마트 관측소(1,638 m) 7월: 평균 13.7 · 최고 20.0 · 최저 8.3
  hauteroute: { refAlt: 1638, mean: 13.7, amp: 5.8, ref: "체르마트 7월 (WMO 1991–2020)" },
  // 엘 찰텐에는 WMO 관측소가 없음 → 엘 칼라파테 공항(204 m) 1월: 평균 13.9 · 최고 19.1 · 최저 7.2 (엘 찰텐 400 m 로 옮기면 12.6)
  fitzroy: { refAlt: 204, mean: 13.9, amp: 5.9, ref: "엘 칼라파테 1월 (WMO 1991–2020)" },
  // 밀포드 사운드는 WMO 평년값 목록에 없음 — 기존 근사값 유지
  fiordland: { refAlt: 10, mean: 14.5, amp: 5, ref: "밀포드 사운드 1월 (근사, 공식 자료 미확인)" },
  // 포카라(827 m) 10월 하순: 10월 22.6 → 11월 18.7 보간, 최고 27.9 · 최저 17.2 (10월)
  annapurna: { refAlt: 827, mean: 21.3, amp: 5.6, ref: "포카라 10월 하순 (WMO 1991–2020)" },
  // 쿰부에는 WMO 관측소가 없음 → 가장 가까운 오칼둥가(1,731 m) 10월 하순 (남체 3,440 m 로 옮기면 6.6 °C).
  //   고산은 공기가 건조해 일교차가 이보다 큼 — 공식 자료가 없어 관측소 값(±5.1)을 그대로 씀
  everest: { refAlt: 1731, mean: 17.7, amp: 5.1, ref: "오칼둥가 10월 하순 (WMO 1991–2020)" },
  // 사리타시(3,150 m, 레닌봉 베이스캠프 북쪽 약 40 km) 7월 하순 평균 10.2. 최고·최저 평년값이 없어 일교차는 근사(±8)
  alai: { refAlt: 3150, mean: 10.2, amp: 8, ref: "사리타시 7월 하순 (WMO 1991–2020, 일교차 근사)" },
  // 그란하 카이라(쿠스코 동쪽 10 km, 3,214 m) 7월: 최고 20.8 · 최저 −1.3
  inca: { refAlt: 3214, mean: 9.8, amp: 11, ref: "그란하 카이라 7월 (WMO 1991–2020)" },
  // 한국 기상청 관측소 10월 하순 (10월 → 11월 보간)
  bukhansan: { refAlt: 85, mean: 12.7, amp: 4.6, ref: "서울 10월 하순 (WMO 1991–2020)" },
  seoraksan: { refAlt: 17, mean: 13.1, amp: 4.3, ref: "속초 10월 하순 (WMO 1991–2020)" },
  hallasan: { refAlt: 20, mean: 16.9, amp: 3.0, ref: "제주 10월 하순 (WMO 1991–2020)" },
  jirisan: { refAlt: 133, mean: 11.5, amp: 7.0, ref: "남원 10월 하순 (WMO 1991–2020)" },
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
  // 겉옷 하나로 되면 그것만, 아니면 겉옷 + 긴팔 베이스레이어(+3) + 비니(+2) 겹쳐 입기, 그래도 모자라면 다운 수트
  const J: [number, string][] = [[4, "바람막이"], [9, "플리스"], [12, "보온 재킷"], [28, "원정대 다운 파카"]];
  for (const [w, n] of J) if (need <= w) return n;
  if (need <= 28 + 5) return "원정대 다운 파카 + 긴팔 베이스레이어 + 비니";
  return "고산 다운 수트";
}

/** 코스 정상부(최고 고도) 새벽(5시)·한낮(14시) 체감 온도와 저체온 위험을 피하는 데 필요한 보온값 */
export function courseCold(regionId: string, alt: number, treeLine: number, windMs = 3) {
  const dawn = feelsLike(airTemp(regionId, alt, 5), windMs, alt, treeLine);
  const noon = feelsLike(airTemp(regionId, alt, 14), windMs, alt, treeLine);
  return { dawn, noon, need: warmthNeeded(dawn) };
}

// ---------- 체온 (v2.53, 진우님 '내 체온과 옷 입을 경우 예상 체온, 현지 기온에 맞는 적정 체온을 알려야 복장을 맞춘다') ----------
/**
 * 예상 체온(심부 체온, °C): 지금 체감 온도와 입은 옷으로 '이 상태가 계속되면' 몸이 가는 체온 (게임용 근사).
 * - 보온이 맞으면 36.9 °C. 모자라는 보온 1 °C 마다 0.125 °C 내려감 → 15 °C 모자라면 35.0 °C (의학적 저체온증 기준 35 °C 미만 = 게임의 '저체온 위험')
 * - 너무 두꺼우면 넘치는 1 °C 마다 0.08 °C 올라감 → 20 °C 넘치면 38.5 °C (열탈진 위험)
 * 적정 체온 = 정상 체온 36.5~37.5 °C. 이 범위가 되려면 보온이 '필요 보온' 이상이어야 함 (bodyOkWarmth)
 */
export const BODY_NORMAL = 36.9;
export const BODY_OK: [number, number] = [36.5, 37.5];
export function bodyTemp(feel: number, warmth: number, resting = false) {
  const th = thermal(feel, warmth, resting);
  return BODY_NORMAL - 0.125 * Math.min(th.deficit, 24) + 0.08 * Math.min(th.over, 25);
}
/** 체온 상태 한마디 */
export function bodyLabel(t: number) {
  if (t < 35) return "저체온증";
  if (t < 36) return "추워서 떨림";
  if (t < BODY_OK[0]) return "약간 추움";
  if (t <= BODY_OK[1]) return "적정";
  if (t < 38.3) return "더움 · 땀";
  return "열탈진 위험";
}
/** 이 체감에서 적정 체온(36.5 °C 이상)을 지키려면 필요한 보온값 — 쉬는 동안까지 생각하면 resting=true */
export function bodyOkWarmth(feel: number, resting = false) {
  // 36.9 − 0.125·(12 − w + (쉬면 4) − feel) ≥ 36.5  →  w ≥ 12 + (쉬면 4) − feel − 3.2
  return Math.max(0, COMFORT_BASE + (resting ? 4 : 0) - feel - (BODY_NORMAL - BODY_OK[0]) / 0.125);
}
/** 이 체감에서 체온이 37.5 °C 를 넘지 않는 최대 보온값 */
export function bodyMaxWarmth(feel: number) {
  // 36.9 + 0.08·(feel − (12 − w + 22)) ≤ 37.5  →  w ≤ 34 − feel + 7.5
  return COMFORT_BASE + HOT_SPAN - feel + (BODY_OK[1] - BODY_NORMAL) / 0.08;
}
