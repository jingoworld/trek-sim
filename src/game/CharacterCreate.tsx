"use client";

import { useState } from "react";
import { BODY_TYPES, defaultAppearance, HAIR_COLORS, HAIR_STYLES, nicknameError, SKINS, type Appearance, type Gender } from "./appearance";
import { STARTER } from "./catalog";
import CharacterPreview from "./CharacterPreview";
import { createCharacter, koError, signOut, useAuth } from "./cloud";
import { levelFromXp, useProfile } from "./profile";

/** 회원가입 뒤 처음 한 번: 남성·여성, 피부, 머리 모양·색, 닉네임 */
export default function CharacterCreate() {
  const offline = useAuth((s) => s.offline);
  const user = useAuth((s) => s.user);
  const local = useProfile((s) => s.xp);
  const [a, setA] = useState<Appearance>(() => defaultAppearance("male"));
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<Appearance>) => setA((o) => ({ ...o, ...p }));
  const setGender = (g: Gender) => set({ gender: g, hair: HAIR_STYLES[g][0].id, beard: false });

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
          <p>{offline ? "체험 모드 · 이 브라우저에만 저장" : user?.email}</p>
        </header>
        <div className="create-body">
          {/* 머리 모양이 보이게 모자는 벗긴 채로 */}
          <CharacterPreview equipped={{ ...STARTER, hat: "hat_none:gray" }} look={a} className="char-preview big" />
          <div className="create-form">
            <fieldset>
              <legend>성별</legend>
              <div className="seg">
                {(["male", "female"] as Gender[]).map((g) => (
                  <button key={g} type="button" className={a.gender === g ? "on" : ""} onClick={() => setGender(g)}>
                    {g === "male" ? "남성" : "여성"}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>체형</legend>
              <div className="chips">
                {BODY_TYPES[a.gender].map((t) => (
                  <button key={t.id} type="button" className={(a.body ?? "normal") === t.id ? "on" : ""} onClick={() => set({ body: t.id })}>
                    {t.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>피부</legend>
              <div className="swatches">
                {SKINS.map((s) => (
                  <button key={s.id} type="button" className={a.skin === s.id ? "on" : ""} style={{ background: s.c }} aria-label={s.label} title={s.label} onClick={() => set({ skin: s.id })} />
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>머리 모양</legend>
              <div className="chips">
                {HAIR_STYLES[a.gender].map((h) => (
                  <button key={h.id} type="button" className={a.hair === h.id ? "on" : ""} onClick={() => set({ hair: h.id })}>
                    {h.label}
                  </button>
                ))}
                {a.gender === "male" && (
                  <button type="button" className={a.beard ? "on" : ""} onClick={() => set({ beard: !a.beard })}>
                    수염
                  </button>
                )}
              </div>
            </fieldset>
            <fieldset>
              <legend>머리 색</legend>
              <div className="swatches">
                {HAIR_COLORS.map((h) => (
                  <button key={h.id} type="button" className={a.hairColor === h.id ? "on" : ""} style={{ background: h.c }} aria-label={h.label} title={h.label} onClick={() => set({ hairColor: h.id })} />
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
            {err && <p className="msg err" role="alert">{err}</p>}
            <button type="button" className="primary" disabled={busy} onClick={go}>
              {busy ? "만드는 중…" : "이 모습으로 시작"}
            </button>
            <p className="fine">겉모습은 산행으로 모은 포인트로 산 장비·옷으로 바꿀 수 있습니다. 머리 모양·색은 나중에 “꾸미기”에서 무료로 바꿀 수 있습니다.</p>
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
