"use client";

import { useState } from "react";
import { defaultAppearance, nicknameError, SKINS, type Appearance } from "./appearance";
import { STARTER } from "./catalog";
import CharacterPreview from "./CharacterPreview";
import { createCharacter, koError, signOut, useAuth } from "./cloud";
import { GuestNotice } from "./AuthScreen";
import { levelFromXp, useProfile } from "./profile";

/** 회원가입 뒤 처음 한 번: 피부, 닉네임 (머리 모양·색은 고르지 않음 — v2.30) */
export default function CharacterCreate() {
  const offline = useAuth((s) => s.offline);
  const user = useAuth((s) => s.user);
  const local = useProfile((s) => s.xp);
  const [a, setA] = useState<Appearance>(() => defaultAppearance("male"));
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<Appearance>) => setA((o) => ({ ...o, ...p }));

  const go = async () => {
    const ne = nicknameError(a.nickname);
    if (ne) return setErr(ne);
    setBusy(true);
    setErr(null);
    try {
      await createCharacter({ ...a, nickname: a.nickname.trim() }, local > 0 && keep);
    } catch (e) {
      const m = koError(e);
      setErr(/duplicate|unique/i.test(m) ? "이미 캐릭터가 있습니다. 다시 로그인해 주세요" : m);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="create-stage">
      <section className="create-card">
        <header>
          <h1>캐릭터 만들기</h1>
          <p>{offline ? "게스트 · 이 브라우저에만 저장" : user?.email}</p>
        </header>
        <div className="create-body">
          {/* 얼굴·머리가 보이게 모자는 벗긴 채로 */}
          <CharacterPreview equipped={{ ...STARTER, hat: "hat_none:gray" }} look={a} className="char-preview big" />
          <div className="create-form">
            <fieldset>
              <legend>피부</legend>
              <div className="swatches">
                {SKINS.map((s) => (
                  <button key={s.id} type="button" className={a.skin === s.id ? "on" : ""} style={{ background: s.c }} aria-label={s.label} title={s.label} onClick={() => set({ skin: s.id })} />
                ))}
              </div>
            </fieldset>
            <label className="nick">
              닉네임
              <input value={a.nickname} maxLength={12} onChange={(e) => set({ nickname: e.target.value })} placeholder="2~12자" />
            </label>
            {local > 0 && (
              <label className="keep">
                <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                이 기기에 있던 진행(레벨 {levelFromXp(local)})을 이 캐릭터로 가져오기
              </label>
            )}
            <GuestNotice />
            {err && <p className="msg err" role="alert">{err}</p>}
            <button type="button" className="primary" disabled={busy} onClick={go}>
              {busy ? "만드는 중…" : "이 모습으로 시작"}
            </button>
            <p className="fine">겉모습은 산행으로 모은 포인트로 산 장비·옷으로 바꿀 수 있습니다. 모자와 세트 의상으로 더 다양하게 꾸밀 수 있습니다.</p>
            {!offline && (
              <button type="button" className="link" onClick={() => void signOut()}>
                다른 계정으로 로그인
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
