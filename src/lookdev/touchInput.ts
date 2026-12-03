// 모바일(터치) 입력: 오버레이가 쓰고 Walker 가 매 프레임 읽는다.
export const touchInput = {
  x: 0, // 조이스틱 -1(왼쪽) ~ 1(오른쪽)
  y: 0, // -1(앞) ~ 1(뒤)  (화면 좌표처럼 위가 음수)
  sprint: false,
  camDx: 0, // 누적 시점 회전 (px), Walker 가 소비 후 0 으로
  camDy: 0,
  zoom: 0, // 누적 줌 (휠 deltaY 와 같은 단위)
  zoomMul: 1, // 누적 핀치 배율 (손가락 사이 거리 비, v2.29), Walker 가 소비 후 1 로
  lift: 0, // 독수리 비행: 올라가기 1 · 내려가기 -1 (누르고 있는 동안)
  mount: false, // 탈것 버튼 (v2.38): 걷기 → 탈것 차례로, Walker 가 소비 후 false 로
  glide: false, // 패러글라이딩 이륙 버튼 (v2.30), Walker 가 소비 후 false 로
};

export const isTouchDevice = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window);
