/**
 * 코스 노면 경사 정비 (v2.35).
 *
 * 25 m 격자 지형(DEM)을 코스 선 아래에서 그대로 읽으면, 길이 골짜기 머리를 돌아가거나 절벽 가장자리를 지나는 곳에서
 * 격자가 골 바닥·절벽 위를 섞어 '수십 m 를 2~300 m 안에 오르내리는' 가짜 급경사가 생긴다 (실제로는 거의 평평한 길).
 * 노면 높이를 '한 칸(step) 당 오르내림 ≤ maxGrade·step' 으로 정비한다:
 * - L: 원래 높이 이상인 가장 낮은 경사 제한 곡선 (가짜 골을 메움)
 * - U: 원래 높이 이하인 가장 높은 경사 제한 곡선 (가짜 봉우리를 깎음)
 * - 위반 구간마다 흙 옮김(높이 차의 합)이 가장 적은 쪽을 고르고, 비슷하면 가운데(위는 깎고 아래는 메움 = 최대 높이 차 최소)
 * 비아페라타·터널 칸(anchor)은 원래 높이 그대로 고정.
 */
export const MAX_TRAIL_GRADE = 0.5; // 50 % ≈ 26.6° — 돌계단 급경사 길의 상한

/** maxGrade: 숫자 또는 칸(i, 전체 배열 기준)마다의 상한 (v2.48: 철계단 칸은 더 가파르게 허용) */
export function limitGrade(p: Float32Array, start: number, end: number, step: number, anchor: (i: number) => boolean, maxGrade: number | ((i: number) => number) = MAX_TRAIL_GRADE) {
  const n = end - start;
  if (n < 3) return;
  const gd = typeof maxGrade === "number" ? () => maxGrade * step : (i: number) => maxGrade(i) * step;
  const U = new Float32Array(n);
  const L = new Float32Array(n);
  for (let k = 0; k < n; k++) U[k] = L[k] = p[start + k];
  for (let it = 0; it < 2; it++) {
    for (let k = 1; k < n; k++) {
      if (anchor(start + k)) continue;
      const d = Math.max(gd(start + k), gd(start + k - 1));
      U[k] = Math.min(U[k], U[k - 1] + d);
      L[k] = Math.max(L[k], L[k - 1] - d);
    }
    for (let k = n - 2; k >= 0; k--) {
      if (anchor(start + k)) continue;
      const d = Math.max(gd(start + k), gd(start + k + 1));
      U[k] = Math.min(U[k], U[k + 1] + d);
      L[k] = Math.max(L[k], L[k + 1] - d);
    }
  }
  let k = 0;
  while (k < n) {
    const o = p[start + k];
    if (L[k] - o <= 0.05 && o - U[k] <= 0.05) {
      k++;
      continue;
    }
    let j = k;
    let aL = 0;
    let aU = 0;
    while (j < n && (L[j] - p[start + j] > 0.05 || p[start + j] - U[j] > 0.05)) {
      aL += L[j] - p[start + j];
      aU += p[start + j] - U[j];
      j++;
    }
    for (let q = k; q < j; q++)
      p[start + q] = aL < aU / 1.5 ? L[q] : aU < aL / 1.5 ? U[q] : (L[q] + U[q]) / 2;
    k = j;
  }
}
