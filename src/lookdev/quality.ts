import { isTouchDevice } from "./touchInput";

/**
 * 화질 단계. 휴대폰·태블릿은 자동으로 'low'(가볍게), PC는 'high'(보통).
 * 메뉴에서 바꿀 수 있고 브라우저에 기억된다.
 */
export type Quality = "high" | "low";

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
}

export const QUALITY: Record<Quality, QualitySpec> = {
  high: { label: "보통", dprMax: 2, dprMin: 1, decimate: 1, shadowMap: 4096, postFx: true, antialias: false, boulders: 7000, fbmOctaves: 4, corridorStride: 2, lod: [0, 2600, 6000], buildingDist: 3500, fogMul: 1 },
  // 지도가 넓어져(약 17×13 km) 휴대폰은 지형 격자 37.5 m, 코스 정밀 지면 6 m 간격
  low: { label: "가볍게", dprMax: 1, dprMin: 0.7, decimate: 3, shadowMap: 2048, postFx: false, antialias: true, boulders: 1500, fbmOctaves: 2, corridorStride: 3, lod: [0, 2300, 5000], buildingDist: 2200, fogMul: 1.5 },
};

const KEY = "trek-sim-quality";

export function initialQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "high" || v === "low") return v;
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
