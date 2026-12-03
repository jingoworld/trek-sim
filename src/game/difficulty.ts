/**
 * 진고월드 난이도 6단계 (v2.38, 진우님 기준: "길다고 산신령은 아니다 — 오르는 구간의 경사, 지면 상태, 위험도, 고도가 중요").
 * 세계 여러 등급(이탈리아 CAI T·E·EE·EEA, 스위스 SAC, 고산 높이)을 한국 산에 빗대 하나로. "등린이부터 산신령까지".
 *
 * 점수 = 경사 + 지면·위험 + 고도 + 체력(작게)
 *  ① 경사 (가장 가파른 500 m 구간의 평균 경사, 지형 단면 실측): 15% 미만 0 · 25% 미만 1 · 35% 미만 2 · 그 이상 3
 *  ② 지면·위험 (길 등급): 산책로(T) 0 · 일반 등산로(E) 1 · 숙련자 길(EE: 너덜·좁은 능선·추락 위험 구간) 3 · 비아페라타(EEA: 쇠줄·사다리 바위) 5
 *  ③ 고도 (최고 해발, 고산 증세·추위): 2,500 m 미만 0 · 3,500 m 미만 1 · 4,500 m 미만 2 · 5,500 m 미만 3 · 그 이상 4
 *  ④ 체력 (거리 + 오르막/100 이 25 이상, 아주 긴 날만): +1
 *  → 0~1 등린이 · 2~3 뒷산러 · 4~5 주말 산꾼 · 6~7 산악회 대장 · 8~9 원정대 · 10 이상 산신령
 *  비아페라타(EEA)는 5·6단계로만: 알프스 등급 A·B(B/C 포함) → 원정대, C 이상 → 산신령
 */
import type { Course } from "./catalog";

export interface Tier {
  n: number;
  name: string;
  color: string;
  /** 어떤 길인가 */
  what: string;
  /** 한국으로 치면 */
  korea: string;
  /** 이런 분께 */
  who: string;
}

export const TIERS: Tier[] = [
  { n: 1, name: "등린이", color: "#5fa86b", what: "완만한 흙길·산책로, 낮은 곳", korea: "남산 둘레길, 올레길", who: "운동화만 있으면 누구나" },
  { n: 2, name: "뒷산러", color: "#8fb04a", what: "잘 다듬어진 등산로, 가끔 가파른 오르막", korea: "관악산 연주대, 청계산 매봉", who: "동네 뒷산을 오르는 분" },
  { n: 3, name: "주말 산꾼", color: "#d9a43a", what: "가파른 돌계단·너덜 오르막이 길게, 또는 해발 2,500~3,500 m", korea: "북한산 백운대, 한라산 관음사 코스", who: "주말마다 산에 가는 분" },
  { n: 4, name: "산악회 대장", color: "#e07a2e", what: "험한 숙련자 길(좁은 능선·너덜·쇠줄 조금), 또는 해발 3,500 m 이상", korea: "설악산 공룡능선", who: "등산화·스틱, 험한 길 경험이 있는 분" },
  { n: 5, name: "원정대", color: "#c8463a", what: "쉬운·중간 비아페라타(A·B 등급: 쇠줄을 잡고 걷고 오르는 바위길), 또는 아주 가파른 험로를 높은 고도에서", korea: "설악산 용아장성처럼 장비가 필요한 바위 능선 (출입 통제)", who: "헬멧·하네스, 고산 경험이 있는 분" },
  { n: 6, name: "산신령", color: "#6b3fa0", what: "어려운 비아페라타(C 등급 이상: 수직 벽·긴 사다리·튀어나온 바위), 또는 해발 5,500 m 안팎 극한 험로", korea: "한국에는 없음 (백두산의 두 배 높이)", who: "암벽·고산 경험이 있는 분" },
];

const steepPt = (g: number) => (g < 15 ? 0 : g < 25 ? 1 : g < 35 ? 2 : 3);
const GROUND: Record<Course["cai"], number> = { T: 0, E: 1, EE: 3, EEA: 5 };
const altPt = (a: number) => (a < 2500 ? 0 : a < 3500 ? 1 : a < 4500 ? 2 : a < 5500 ? 3 : 4);

type Graded = Pick<Course, "km" | "ascent" | "alt" | "cai" | "steep" | "ferrata">;

export function scoreOf(c: Graded) {
  return steepPt(c.steep ?? 20) + GROUND[c.cai] + altPt(c.alt ?? 0) + (c.km + c.ascent / 100 >= 25 ? 1 : 0);
}

export function tierOf(c: Graded): Tier {
  const s = scoreOf(c);
  // 비아페라타는 5·6단계로만 (v2.38 진우님 결정): 등급 C 이상(또는 점수 10 이상)이면 산신령, A·B(B/C 포함)는 원정대. 등급을 모르면 산신령
  if (c.cai === "EEA") return TIERS[(c.ferrata ?? "C")[0] >= "C" || s >= 10 ? 5 : 4];
  return TIERS[s <= 1 ? 0 : s <= 3 ? 1 : s <= 5 ? 2 : s <= 7 ? 3 : s <= 9 ? 4 : 5];
}
