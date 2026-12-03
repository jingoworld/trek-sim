/**
 * 전체 화면 (v2.38). 안드로이드·PC·아이패드는 Fullscreen API, 아이폰 사파리는 웹 페이지 전체 화면을 지원하지 않으므로
 * '홈 화면에 추가' 후 아이콘으로 열면(웹 앱 매니페스트 display: fullscreen) 주소창 없이 꽉 찬 화면이 된다.
 */
type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };

export const canFullscreen = () => {
  if (typeof document === "undefined") return false;
  const d = document as FsDoc;
  return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
};
export const isFullscreen = () => {
  if (typeof document === "undefined") return false;
  const d = document as FsDoc;
  return !!(d.fullscreenElement || d.webkitFullscreenElement);
};
/** 홈 화면 아이콘으로 연 웹 앱인가 (이미 주소창 없음) */
export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: fullscreen)").matches ||
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
export const isIOS = () => typeof navigator !== "undefined" && /iPhone|iPod/.test(navigator.userAgent);

/** 켜기·끄기. 지원하지 않으면 false (→ 홈 화면 추가 안내) */
export async function toggleFullscreen(): Promise<boolean> {
  const d = document as FsDoc;
  if (isFullscreen()) {
    if (d.exitFullscreen) await d.exitFullscreen().catch(() => {});
    else d.webkitExitFullscreen?.();
    return true;
  }
  if (!canFullscreen()) return false;
  const el = document.documentElement as FsEl;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else el.webkitRequestFullscreen?.();
    // 휴대폰은 가로로 고정 (지원하는 브라우저만)
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o?.lock?.("landscape").catch(() => {});
    return true;
  } catch {
    return false;
  }
}
