/**
 * 두드림 온라인 입력 (DOM 이벤트가 쓰고, 캔버스 안 게임 루프가 매 프레임 읽음).
 * 본편 touchInput 과 섞지 않도록 따로 둔다.
 */
export const input = {
  keys: new Set<string>(),
  /** 마우스·손가락 (캔버스 위) — 화면 좌표 -1~1 */
  pointer: { x: 0, y: 0, down: false, pressed: false, inside: false },
  /** 모바일 조이스틱 (-1~1, 위 = 음수) */
  joy: { x: 0, y: 0 },
  /** 공격 버튼 (누르고 있는 동안) */
  attack: false,
  /** 카메라 돌리기 요청 (45° 단위 누적, 루프가 소비) */
  rotate: 0,
  /** 확대·축소 누적 (휠 deltaY 단위, 루프가 소비) */
  zoom: 0,
};

export function bindKeyboard() {
  const down = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    input.keys.add(k);
    if (k === "q") input.rotate -= 1;
    if (k === "e") input.rotate += 1;
    if (k === " ") e.preventDefault();
  };
  const up = (e: KeyboardEvent) => input.keys.delete(e.key.toLowerCase());
  const blur = () => input.keys.clear();
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
  };
}
