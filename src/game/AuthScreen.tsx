"use client";

import { useState } from "react";
import { koError, signInWithGoogle, startGuest, useAuth } from "./cloud";

export const GUEST_WARNING = "게스트 기록은 이 기기·브라우저에만 저장됩니다. 기기를 바꾸거나 브라우저 데이터를 지우면 기록이 사라질 수 있어요. Google로 로그인하면 안전하게 보관됩니다.";

/** 구글 'G' 로고 (공식 4색) */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-16.7z" />
      <path fill="#FBBC05" d="M10.6 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-8 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** Google 로그인 버튼. linkGuest = 게스트 진행을 계정으로 옮김 */
export function GoogleButton({ linkGuest = false, label }: { linkGuest?: boolean; label?: string }) {
  const reachable = useAuth((s) => s.reachable);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      await signInWithGoogle(linkGuest);
    } catch (e) {
      setErr(koError(e));
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="google" disabled={busy || reachable === false} onClick={() => void go()}>
        <GoogleMark />
        {busy ? "Google로 이동 중…" : label ?? "Google로 로그인"}
      </button>
      {err && <p className="msg err" role="alert">{err}</p>}
    </>
  );
}

/** 게스트에게 보이는 권장 안내 + 계정 연결 버튼 (프로필·설정·캐릭터 만들기 화면) */
export function GuestNotice({ compact = false }: { compact?: boolean }) {
  const offline = useAuth((s) => s.offline);
  if (!offline) return null;
  return (
    <div className={compact ? "guest-notice compact" : "guest-notice"} role="note">
      <p>{compact ? "게스트 · 기기를 바꾸면 기록이 사라질 수 있어요" : GUEST_WARNING}</p>
      <GoogleButton linkGuest label="Google 계정에 기록 저장" />
    </div>
  );
}

/** 지구본 전에: 게스트로 시작 · Google로 로그인 (회원가입 없음, v2.37) */
export default function AuthScreen() {
  const reachable = useAuth((s) => s.reachable);
  const [warn, setWarn] = useState(false);
  return (
    <div className="auth-stage">
      <div className="auth-art" aria-hidden />
      <div className="auth-card">
        <h1>
          진고월드 <span>Jin Go World</span>
        </h1>
        <p className="lead">두 발로 떠나는 세계 명산 트레킹</p>

        <GoogleButton />
        {reachable === false && <p className="note">이 페이지에서는 로그인 서버에 연결할 수 없습니다 (외부 접속이 막힌 미리보기 등). 게스트로 시작해 주세요.</p>}

        {!warn ? (
          <button type="button" className="secondary" onClick={() => setWarn(true)}>
            게스트로 시작
          </button>
        ) : (
          <div className="guest-confirm" role="alertdialog" aria-label="게스트 안내">
            <p className="note">{GUEST_WARNING}</p>
            <button type="button" className="secondary" onClick={startGuest}>
              알겠어요, 게스트로 시작
            </button>
          </div>
        )}
        <p className="fine">Google로 로그인하면 레벨·포인트·장비·캐릭터가 계정에 저장되어 다른 기기에서도 이어집니다. 게스트로 시작해도 나중에 언제든 Google 계정을 연결해 기록을 옮길 수 있습니다.</p>
      </div>
    </div>
  );
}
