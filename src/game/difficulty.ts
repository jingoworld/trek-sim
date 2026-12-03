/**
 * 진고월드 난이도 6단계 (v2.38) — 세계 여러 나라의 등급(이탈리아 CAI T·E·EE·EEA, 스위스 SAC T1~T6, 네팔 고도 등)을
 * 한국 등산객이 바로 감 잡을 수 있게 하나로 묶은 우리 기준. "등린이부터 산신령까지".
 *
 * 계산 (코스 데이터 실측값):
 *  ① 체력 점수 = 거리(km) + 오르막(m)/100 + 내리막(m)/150   — 스위스 '성과 km(Leistungskilometer)'와 같은 생각:
 *     오르막 100 m ≈ 평지 1 km, 내리막 150 m ≈ 1 km 만큼 힘듦
 *     10 미만 → 1, 18 미만 → 2, 26 미만 → 3, 34 미만 → 4, 그 이상 → 5
 *  ② 길의 기술: 숙련자 길(CAI EE: 너덜·좁은 능선·쇠줄 조금) +1, 비아페라타(EEA: 쇠줄·사다리 바위) → 6
 *  ③ 높이(고산 증세·추위): 최고 해발 3,000 m 이상 +1, 4,500 m 이상 +2
 *  최대 6.
 * 한국 산 예시는 대표 당일 코스 기준(왕복): 남산 둘레길 약 8점, 관악산 연주대 약 15점, 북한산 백운대 약 20점,
 * 설악산 대청봉(오색) 약 31점, 지리산 성삼재~천왕봉 하루 종주 40점 이상.
 */
import type { Course } from "./catalog";

export interface Tier {
  n: number;
  name: string;
  color: string;
  /** 한 줄 설명 */
  what: string;
  /** 한국 산으로 치면 */
  korea: string;
  /** 이런 분께 */
  who: string;
}

export const TIERS: Tier[] = [
  { n: 1, name: "등린이", color: "#5fa86b", what: "평탄한 산책길 · 2~3시간", korea: "남산 둘레길, 올레길 한 구간", who: "운동화만 있으면 누구나" },
  { n: 2, name: "뒷산러", color: "#8fb04a", what: "오르막 조금 · 3~5시간", korea: "관악산 연주대, 북한산 둘레길", who: "동네 뒷산을 가끔 오르는 분" },
  { n: 3, name: "주말 산꾼", color: "#d9a43a", what: "제법 오르내림 · 5~7시간", korea: "북한산 백운대, 도봉산 신선대", who: "주말마다 산에 가는 분" },
  { n: 4, name: "종주꾼", color: "#e07a2e", what: "하루를 꼬박 · 오르막 1,000 m 이상", korea: "설악산 대청봉(오색), 지리산 천왕봉(중산리) 당일", who: "등산화·스틱을 갖추고 긴 산행을 해 본 분" },
  { n: 5, name: "고산 원정대", color: "#c8463a", what: "아주 길거나 해발 3,000 m 이상 높이", korea: "지리산 하루 종주급 체력 + 한국에 없는 높이", who: "여러 날 산행·고소 적응을 해 본 분" },
  { n: 6, name: "산신령", color: "#6b3fa0", what: "쇠줄·사다리 바위길, 또는 험한 길·고산을 아주 긴 하루에", korea: "한국에는 비슷한 길이 거의 없음", who: "헬멧·하네스, 고산 경험이 있는 분" },
];

/** 체력 점수 (거리 + 오르막/100 + 내리막/150) */
export function effortOf(c: Pick<Course, "km" | "ascent" | "down">) {
  return c.km + c.ascent / 100 + (c.down ?? c.ascent) / 150;
}

export function tierOf(c: Pick<Course, "km" | "ascent" | "down" | "alt" | "cai">): Tier {
  if (c.cai === "EEA") return TIERS[5];
  const e = effortOf(c);
  let t = e < 10 ? 1 : e < 18 ? 2 : e < 26 ? 3 : e < 34 ? 4 : 5;
  if (c.cai === "EE") t++;
  if ((c.alt ?? 0) >= 4500) t += 2;
  else if ((c.alt ?? 0) >= 3000) t++;
  return TIERS[Math.min(6, t) - 1];
}
