/**
 * 두드림 온라인 입력 (DOM 이벤트가 쓰고, 캔버스 안 게임 루프가 매 프레임 읽음). 본편 touchInput 과 따로.
 *
 * 디아블로식 조작
 *  PC   좌클릭: 이동·직업 기본 공격 (누르고 있으면 계속) · Shift+좌클릭: 제자리 공격
 *       우클릭·1~4: 단축 칸에 넣은 스킬 (커서 쪽, 회오리 류는 누르고 있는 동안)
 *       T: 스킬창 · I: 인벤토리 · R: 달리기/걷기 · M·Tab: 지도 · 휠: 확대
 *  휴대폰 (디아블로 이모탈식) 왼쪽 조이스틱 · 오른쪽 큰 공격 버튼 + 스킬 버튼 5개 (톡: 자동 겨냥, 끌기: 그 방향으로)
 */

/** 단축 칸 번호: 0 = 우클릭, 1~4 = 숫자 키 */
export type BarSlot = 0 | 1 | 2 | 3 | 4;

export const input = {
  keys: new Set<string>(),
  /** 마우스·손가락 (캔버스 위) — 화면 좌표 -1~1 */
  pointer: { x: 0, y: 0, down: false, pressed: false, rdown: false, rpressed: false, inside: false },
  /** 모바일 조이스틱 (-1~1, 위 = 음수) */
  joy: { x: 0, y: 0 },
  /** 모바일 공격 버튼 (누르고 있는 동안) */
  attack: false,
  /** 이번 프레임에 쓴 단축 칸 (키·버튼), 끌어 겨눈 방향은 화면 기준 (x 오른쪽, y 아래, 길이 0~1) */
  cast: null as { slot: BarSlot; drag: { x: number; y: number } | null } | null,
  /** 모바일: 누르고 있는 단축 칸과 끄는 방향 (채널 스킬) */
  hold: null as { slot: BarSlot; drag: { x: number; y: number } } | null,
  toggleRun: false,
  /** 확대·축소 누적 (휠 deltaY 단위, 루프가 소비) */
  zoom: 0,
};

/** 키보드: 1~4 스킬, R 달리기, M·Tab 지도, T 스킬창, I 인벤토리, Esc 닫기 */
export function bindKeyboard(h: { map: () => void; esc: () => void; skills: () => void; inventory: () => void }) {
  const down = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    if (k === "tab") e.preventDefault();
    if (e.repeat) return;
    input.keys.add(k);
    if (k >= "1" && k <= "4") input.cast = { slot: Number(k) as BarSlot, drag: null };
    if (k === "r") input.toggleRun = true;
    if (k === "m" || k === "tab") h.map();
    if (k === "t") h.skills();
    if (k === "i") h.inventory();
    if (k === "escape") h.esc();
  };
  const up = (e: KeyboardEvent) => input.keys.delete(e.key.toLowerCase());
  const blur = () => {
    input.keys.clear();
    input.pointer.down = input.pointer.rdown = false;
  };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
  };
}

/** 이 단축 칸을 누르고 있는지 (채널 스킬 유지용) */
export function slotHeld(slot: BarSlot) {
  if (slot === 0) return input.pointer.rdown;
  return input.keys.has(String(slot));
}
