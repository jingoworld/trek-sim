import { isTouchDevice } from "./touchInput";

/**
 * 화질 단계: 최상급 · 상급 · 중급 · 하급.
 * 휴대폰·태블릿은 자동으로 '하급', PC는 '상급'. 메뉴에서 바꿀 수 있고 브라우저에 기억된다.
 * 모든 단계가 같은 Sable / Ligne claire 스타일(2단 셀 셰이딩 + 잉크 + 높이 안개)이고,
 * 위 단계일수록 더 멀리·더 촘촘히(지형 LOD 거리·숲·풀·소품·그림자 해상도) 그린다. 숲(나무)은 상급 이상.
 */
export type Quality = "ultra" | "high" | "medium" | "low";
export const QUALITY_ORDER: Quality[] = ["ultra", "high", "medium", "low"];

/** 숲 설정: near 안은 그림자까지, far 까지 나무를 그림 (m). density 1 = 숲에서 약 7 m 간격 */
export interface TreeSpec {
  near: number;
  far: number;
  density: number;
}

export interface QualitySpec {
  label: string;
  dprMax: number; // 렌더링 해상도 상한 (기기 픽셀 배율)
  dprMin: number; // 프레임이 떨어질 때 내려갈 수 있는 하한
  decimate: number; // 지형 격자 솎기 (2 = 20 m 간격, 삼각형 1/4)
  shadowMap: number;
  postFx: boolean; // 외곽선·비네트·MSAA 후처리
  antialias: boolean; // 후처리를 안 쓸 때 기본 안티앨리어싱
  boulders: number;
  fbmOctaves: number; // 지형·하늘 셰이더 노이즈 겹 수
  corridorStride: number; // 코스 정밀 지면 단면 간격 (×2 m)
  lod: number[]; // 지형 조각 해상도 전환 거리 (원본, 1/2, 1/4)
  buildingDist: number; // 건물을 그리는 최대 거리 (m)
  fogMul: number; // 대기 안개 배율 (멀리 흐리게 → 조각 전환이 덜 보임)
  trees: TreeSpec | null; // 숲 (상급 이상)
  grass: number; // 카메라 둘레 바람에 흔들리는 풀 리본을 심는 반경 (m), 0 = 없음
  props: number; // 코스 소품(돌탑·나무 이정표 말뚝) 밀도 0~1
  /** 트레치메 둘레 2.5 m 정밀 지형(hero.png, 남티롤 LiDAR) 사용 */
  heroTerrain: boolean;
}

export const QUALITY: Record<Quality, QualitySpec> = {
  // 최상급: 같은 Sable 스타일로 원본 격자를 멀리까지(4.2 km), 숲 3.5 km·그림자 800 m, 풀 40 m, 소품 가장 촘촘히, 지형 노이즈 5겹, 안개 옅게
  ultra: { label: "최상급", dprMax: 2, dprMin: 1.25, decimate: 1, shadowMap: 4096, postFx: true, antialias: false, boulders: 9000, fbmOctaves: 5, corridorStride: 1, lod: [0, 4200, 9000], buildingDist: 7000, fogMul: 0.85, trees: { near: 800, far: 3500, density: 1.25 }, grass: 40, props: 1, heroTerrain: true },
  high: { label: "상급", dprMax: 2, dprMin: 1, decimate: 1, shadowMap: 4096, postFx: true, antialias: false, boulders: 7000, fbmOctaves: 4, corridorStride: 2, lod: [0, 2600, 6000], buildingDist: 3500, fogMul: 1, trees: { near: 350, far: 1800, density: 1 }, grass: 22, props: 0.7, heroTerrain: true },
  // 중급: 지형 25 m 격자, 숲 없음 (바닥 색으로만 숲 표시)
  medium: { label: "중급", dprMax: 1.5, dprMin: 0.85, decimate: 2, shadowMap: 2048, postFx: true, antialias: false, boulders: 3500, fbmOctaves: 3, corridorStride: 2, lod: [0, 2400, 5200], buildingDist: 2800, fogMul: 1.2, trees: null, grass: 0, props: 0.5, heroTerrain: false },
  // 하급(휴대폰): 지형 격자 37.5 m, 코스 정밀 지면 6 m 간격, 후처리 없음
  low: { label: "하급", dprMax: 1, dprMin: 0.7, decimate: 3, shadowMap: 2048, postFx: false, antialias: true, boulders: 1500, fbmOctaves: 2, corridorStride: 3, lod: [0, 2300, 5000], buildingDist: 2200, fogMul: 1.5, trees: null, grass: 0, props: 0.3, heroTerrain: false },
};

const KEY = "trek-sim-quality";

export function initialQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY);
    if (v && (QUALITY_ORDER as string[]).includes(v)) return v as Quality;
  } catch {
    /* 저장소가 막혀 있으면 기기 기준 */
  }
  return isTouchDevice() ? "low" : "high";
}

export function saveQuality(q: Quality) {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    /* 무시 */
  }
}
