import { isTouchDevice } from "./touchInput";

/**
 * 렌더링 스타일 (화질과 별개).
 * - lite: 경량 — 2단 셀 셰이딩 + 잉크 (휴대폰 기본)
 * - sable: Sable 애니메이션 — 그림자 띠 붓 해칭, 굵은 잉크, 일러스트 하늘(띠 그라데이션·잉크 테 구름), 바람 결 입자 (PC 기본)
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
