"use client";

import { useState } from "react";
import { DEV_MODE } from "./profile";
import { koError, resetPassword, signIn, signUp, startOffline, updatePassword, useAuth } from "./cloud";

/** 지구본 전에: 로그인 · 회원가입 (서버에 닿지 않으면 체험 모드) */
export default function AuthScreen() {
  const reachable = useAuth((s) => s.reachable);
  const recovery = useAuth((s) => s.recovery);
  const [tab, setTab] = useState<"in" | "up" | "reset">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
    } catch (e) {
      setMsg({ ok: false, text: koError(e) });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (recovery) {
      if (pw.length < 6) return setMsg({ ok: false, text: "비밀번호는 6자 이상으로 정해 주세요" });
      if (pw !== pw2) return setMsg({ ok: false, text: "두 비밀번호가 다릅니다" });
      return void run(() => updatePassword(pw));
    }
    if (tab === "reset")
      return void run(async () => {
        await resetPassword(email);
        setMsg({ ok: true, text: "비밀번호 재설정 메일을 보냈습니다. 메일의 링크를 누르면 이 화면에서 새 비밀번호를 정할 수 있습니다." });
      });
    if (tab === "up") {
      if (pw.length < 6) return setMsg({ ok: false, text: "비밀번호는 6자 이상으로 정해 주세요" });
      if (pw !== pw2) return setMsg({ ok: false, text: "두 비밀번호가 다릅니다" });
      return void run(async () => {
        const needMail = await signUp(email, pw);
        if (needMail) {
          setTab("in");
          setMsg({ ok: true, text: `${email.trim()} 로 인증 메일을 보냈습니다. 메일의 링크를 누른 뒤 여기서 로그인하세요.` });
        }
      });
    }
    return void run(() => signIn(email, pw));
  };

  const offlineOnly = reachable === false;
  return (
    <div className="auth-stage">
      <div className="auth-art" aria-hidden />
      <form className="auth-card" onSubmit={submit}>
        <h1>
          진고월드 <span>Jin Go World</span>
        </h1>
        <p className="lead">두 발로 떠나는 세계 명산 트레킹</p>

        {offlineOnly ? (
          <>
            <p className="note">
              이 페이지에서는 로그인 서버에 연결할 수 없습니다 (외부 접속이 막힌 미리보기 등). 체험 모드로 시작하면 진행은 이 브라우저에만 저장됩니다.
            </p>
            <button type="button" className="primary" onClick={startOffline}>체험 모드로 시작</button>
          </>
        ) : (
          <>
            {!recovery && (
              <div className="tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "in"} className={tab === "in" ? "on" : ""} onClick={() => (setTab("in"), setMsg(null))}>
                  로그인
                </button>
                <button type="button" role="tab" aria-selected={tab === "up"} className={tab === "up" ? "on" : ""} onClick={() => (setTab("up"), setMsg(null))}>
                  회원가입
                </button>
              </div>
            )}
            {recovery && <p className="note">새 비밀번호를 정해 주세요.</p>}
            {!recovery && (
              <label>
                이메일
                <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
              </label>
            )}
            {tab !== "reset" && (
              <label>
                {recovery ? "새 비밀번호" : "비밀번호"}
                <input
                  type="password"
                  autoComplete={tab === "up" || recovery ? "new-password" : "current-password"}
                  required
                  minLength={6}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                />
              </label>
            )}
            {(tab === "up" || recovery) && (
              <label>
                비밀번호 확인
                <input type="password" autoComplete="new-password" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} />
              </label>
            )}
            {msg && <p className={msg.ok ? "msg ok" : "msg err"} role="status">{msg.text}</p>}
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "잠시만요…" : recovery ? "비밀번호 저장" : tab === "in" ? "로그인" : tab === "up" ? "가입하기" : "재설정 메일 받기"}
            </button>
            {!recovery && (
              <div className="links">
                {tab === "reset" ? (
                  <button type="button" onClick={() => (setTab("in"), setMsg(null))}>로그인으로 돌아가기</button>
                ) : (
                  <button type="button" onClick={() => (setTab("reset"), setMsg(null))}>비밀번호를 잊으셨나요?</button>
                )}
                {DEV_MODE && <button type="button" onClick={startOffline}>개발용: 로그인 없이</button>}
              </div>
            )}
            <p className="fine">가입하면 레벨·포인트·장비·캐릭터가 계정에 저장되어 다른 기기에서도 이어집니다.</p>
          </>
        )}
      </form>
    </div>
  );
}
