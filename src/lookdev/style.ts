import { isTouchDevice } from "./touchInput";

/**
 * 렌더링 스타일 (화질과 별개).
 * - lite: 경량 — 2단 셀 셰이딩 + 잉크 (휴대폰 기본)
 * - sable: Sable 애니메이션 (PC 기본) — 경량과 한눈에 다르게:
 *   · 큰 면 명암: 지형 법선을 σ 22 m 로 흐린 높이에서 재서 빛/그림자가 큰 덩어리로 (잔 굴곡은 실루엣·선으로만)
 *   · 평면 두 색 조명(차가운 그림자 색면), 그림자 경계도 칼같이
 *   · 잔무늬 없는 큰 색 덩어리 + 덩어리 윤곽선(바위·숲·덤불·눈밭), 지층·균열은 색 띠 대신 끊어지는 잉크 붓선
 *   · 굵은 실루엣 외곽선(2.1 px, 평면 오인 방지) — 하급 화질에서도 그림
 *   · 칼같은 평면 구름 + 잉크 테, 자갈 없는 두 톤 흙길, 짙은 대기 원근
 * (실사 스타일은 나중에 풍경 감상용으로 따로)
 */
export type RenderStyle = "lite" | "sable";
export const STYLE_ORDER: RenderStyle[] = ["sable", "lite"];
export const STYLE_LABEL: Record<RenderStyle, string> = { sable: "Sable 애니", lite: "경량" };

const KEY = "trek-sim-style";

export function initialStyle(): RenderStyle {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "lite" || v === "sable") return v;
  } catch {
    /* 저장소가 막혀 있으면 기기 기준 */
  }
  return isTouchDevice() ? "lite" : "sable";
}

export function saveStyle(s: RenderStyle) {
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* 무시 */
  }
}
