import { isTouchDevice } from "./touchInput";

/**
 * 렌더링 스타일 (화질과 별개). 7가지 — 한눈에 구별되도록 조명 모형·색·선·하늘·후처리를 스타일마다 다르게 한다.
 * - sable: 애니 (PC 기본) — 큰 면 명암(σ 22 m 흐린 법선), 평면 두 색 조명, 색 덩어리 윤곽선·지층 붓선, 칼같은 잉크 테 구름
 * - lite: 표준 (휴대폰 기본) — 2단 셀 셰이딩 + 잉크
 * - real: 실사 (풍경 감상용) — Sentinel-2 위성 색, 부드러운 램버트 조명·구름 그림자, 표면 디테일, 볼류메트릭 구름, ACES.
 *   CLAUDE.md 의 Sable 규칙(PBR·법선맵 금지) 예외
 * - watercolor: 수채화 — 옅은 물감 번짐, 가장자리 짙어짐, 종이 결, 갈색 연필 밑선, 부드러운 구름
 * - sumuk: 수묵화(한국화) — 한지 위 먹의 농담, 짙은 안개 여백, 능선 붓선, 붉은 해
 * - minhwa: 민화 (v2.34, 예전 '여행 포스터' 자리) — 청록산수·일월오봉도 화법: 위가 짙은 석청 봉우리, 석록 초지·황토 얼룩, 호분 눈·구름,
 *   고른 굵기의 먹선, 대기 원근 거의 없음(먼 산도 제 색), 붉은 해·흰 달, 바랜 장지 바탕
 * - ghibli: 지브리풍 배경화 — 선 없는 부드러운 그러데이션, 짙푸른 하늘과 풍성한 뭉게구름, 선명한 초록, 붓 얼룩, 구름 그림자
 */
export type RenderStyle = "sable" | "lite" | "real" | "watercolor" | "sumuk" | "minhwa" | "ghibli";
export const STYLE_ORDER: RenderStyle[] = ["sable", "lite", "real", "watercolor", "sumuk", "minhwa", "ghibli"];
export const STYLE_LABEL: Record<RenderStyle, string> = {
  sable: "애니",
  lite: "표준",
  real: "실사",
  watercolor: "수채화",
  sumuk: "수묵화",
  minhwa: "민화",
  ghibli: "지브리풍",
};

/** 화면 후처리 종류 (StyleEffect.ts) */
export type StylePost = "watercolor" | "sumuk" | "minhwa" | null;

export interface StyleSpec {
  /** GLSL #define (재질·하늘 셰이더). SABLE_ANIME = 평면 색 덩어리 + 평면 두 색 조명 계열 */
  defines: string[];
  /** 지형 법선을 흐린 높이에서 (큰 면 명암) */
  smoothNormals: boolean;
  /** 깊이 외곽선 (null = 없음). 하급에서도 그림 */
  outline: { thickness: number; threshold: number; planar: boolean; color: string; strength: number; brush?: boolean } | null;
  /** 지형 셰이더 잉크 색 */
  ink: string;
  /** 대기 안개 배율 */
  fogMul: number;
  /** 캐릭터 잉크 외곽선 두께 (카메라 1 m 당, 0 = 없음) */
  charInk: number;
  post: StylePost;
  /** 위성 사진 알베도 사용 */
  satellite: boolean;
}

const INK = "#1E1B18";

export const STYLE_SPEC: Record<RenderStyle, StyleSpec> = {
  sable: {
    defines: ["SABLE_ANIME"],
    smoothNormals: true,
    outline: { thickness: 2.1, threshold: 0.02, planar: true, color: INK, strength: 1 },
    ink: INK,
    fogMul: 1.2,
    charInk: 0.0038, // v2.31: 0.003 → 0.0038 (선이 끊겨 보이지 않게 약 3 px)
    post: null,
    satellite: false,
  },
  lite: { defines: [], smoothNormals: false, outline: null, ink: INK, fogMul: 1, charInk: 0.0033, post: null, satellite: false },
  real: { defines: ["STYLE_REAL"], smoothNormals: false, outline: null, ink: INK, fogMul: 0.62, charInk: 0, post: null, satellite: true },
  watercolor: {
    defines: ["STYLE_SOFT", "STYLE_WATERCOLOR"],
    smoothNormals: true,
    // 연필 밑그림 같은 옅은 갈색 실루엣
    outline: { thickness: 1.4, threshold: 0.03, planar: true, color: "#6B5848", strength: 0.45 },
    ink: "#6B5848",
    fogMul: 1.15,
    charInk: 0.0018,
    post: "watercolor",
    satellite: false,
  },
  sumuk: {
    defines: ["SABLE_ANIME", "STYLE_SUMUK"],
    smoothNormals: true,
    // 능선 붓선: 굵게
    // 능선 붓선: 굵기가 변하는 붓 획 + 갈필 + 능선 아래 먹 번짐 (v2.26)
    outline: { thickness: 2.6, threshold: 0.02, planar: true, color: "#141210", strength: 1, brush: true },
    ink: "#141210",
    fogMul: 1.6, // v2.32: 1.9 → 1.6 (먼 산이 여백에 완전히 묻히지 않게, 층별 최소 먹과 함께)
    charInk: 0.0034,
    post: "sumuk",
    satellite: false,
  },
  minhwa: {
    defines: ["SABLE_ANIME", "STYLE_MINHWA"],
    smoothNormals: true,
    // 민화 먹선: 굵기가 고른 철선묘(붓 떨림·번짐 없음)
    outline: { thickness: 2.4, threshold: 0.02, planar: true, color: "#2A231E", strength: 1 },
    ink: "#2A231E",
    // 민화는 대기 원근이 거의 없음 — 먼 봉우리도 제 색(석청)으로 겹쳐 보이게
    fogMul: 0.55,
    charInk: 0.0032,
    post: "minhwa",
    satellite: false,
  },
  ghibli: { defines: ["STYLE_SOFT", "STYLE_GHIBLI"], smoothNormals: false, outline: null, ink: "#3A2E26", fogMul: 0.6, charInk: 0.0016, post: null, satellite: false },
};

const KEY = "trek-sim-style";

export function initialStyle(): RenderStyle {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "poster") return "minhwa"; // v2.34: '여행 포스터' 를 '민화' 로 바꿈 — 예전 선택 이어받기
    if (v && (STYLE_ORDER as string[]).includes(v)) return v as RenderStyle;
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
