"use client";

import { useEffect, useState } from "react";
import { canFullscreen, isFullscreen, isIOS, isStandalone, toggleFullscreen } from "./fullscreen";

/** 전체 화면 버튼 (v2.38). 아이폰처럼 지원하지 않으면 '홈 화면에 추가' 안내를 띄움. 이미 홈 화면 앱이면 숨김 */
export default function FullscreenButton({ className = "fs-btn", label = true }: { className?: string; label?: boolean }) {
  const [on, setOn] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const f = () => setOn(isFullscreen());
    document.addEventListener("fullscreenchange", f);
    document.addEventListener("webkitfullscreenchange", f);
    return () => {
      document.removeEventListener("fullscreenchange", f);
      document.removeEventListener("webkitfullscreenchange", f);
    };
  }, []);
  if (isStandalone()) return null;
  return (
    <>
      <button
        className={className}
        onClick={async () => {
          if (!(await toggleFullscreen())) setHelp(true);
        }}
        aria-label={on ? "전체 화면 끝내기" : "전체 화면"}
        title={on ? "전체 화면 끝내기" : "전체 화면"}
      >
        {on ? "⤡" : "⤢"}
        {label && <span>{on ? " 창 모드" : " 전체 화면"}</span>}
      </button>
      {help && (
        <div className="guide-backdrop" onClick={() => setHelp(false)}>
          <div className="guide fs-help" role="dialog" aria-label="전체 화면으로 보기" onClick={(e) => e.stopPropagation()}>
            <div className="guide-body">
              <h3>전체 화면으로 보기</h3>
              {isIOS() || !canFullscreen() ? (
                <ol>
                  <li>
                    사파리 아래(또는 위) <b>공유 버튼 ⬆︎</b>을 누릅니다. 크롬은 주소창 오른쪽 <b>⋯ → 공유</b>
                  </li>
                  <li>
                    <b>홈 화면에 추가</b>를 누르고 <b>추가</b>
                  </li>
                  <li>
                    홈 화면의 <b>진고월드</b> 아이콘으로 열면 주소창 없이 꽉 찬 화면이 됩니다
                  </li>
                </ol>
              ) : (
                <p>이 브라우저에서는 전체 화면을 켤 수 없습니다. 브라우저 메뉴의 &lsquo;홈 화면에 추가&rsquo;로 앱처럼 열어 보세요.</p>
              )}
              <p className="fine">아이폰은 웹 페이지의 전체 화면 기능을 막아 두어, 홈 화면 아이콘으로 여는 방법만 됩니다. 홈 화면 앱은 사파리와 저장 공간이 따로라 게스트 기록은 넘어가지 않으니, 먼저 Google로 로그인해 두면 그대로 이어집니다.</p>
            </div>
            <footer>
              <button className="go" onClick={() => setHelp(false)}>
                알겠어요
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
