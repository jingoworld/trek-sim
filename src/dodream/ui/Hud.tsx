"use client";

import { useEffect, useState } from "react";
import { respawn } from "../combat/combat";
import { SKILLS, SLOTS } from "../combat/skills";
import { game } from "../game";
import { input } from "../input";
import { useDodream } from "../store";
import { saveNow } from "../save/autosave";
import css from "../dodream.module.css";

/** 화면 표시: 구간·다음 거점, 체력·열정·경험치, 스킬 막대(디아블로식 좌·우클릭 + 1~4), 겨눈 적, 쓰러짐·구간 완료 */
export default function Hud({ section, town, touch }: { section: string; town: string; touch: boolean }) {
  const s = useDodream();
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(t);
  }, []);
  const hurt = now - s.hurtAt < 350;
  const toast = s.toast && now - s.toast.at < 3200 ? s.toast : null;
  const [help, setHelp] = useState(true);

  return (
    <>
      <div className={`${css.hurt} ${hurt ? css.hurtOn : ""}`} aria-hidden />
      <header className={css.title}>
        <b>두드림 온라인</b>
        <span>{section}</span>
        {s.next ? (
          <small>
            다음 거점: {s.next.name} · {s.next.dist} m{s.next.guards ? ` · 수비대 ${s.next.guards}` : ""}
          </small>
        ) : (
          <small>모든 거점 탈환</small>
        )}
      </header>

      <div className={`${css.count} ${touch ? css.countTouch : ""}`}>
        정화 <b>{s.purified}</b> / {s.total} · 거점 {s.waypointsOpen}/{s.waypointsTotal}
      </div>

      {s.target && (
        <div className={css.target}>
          <span>{s.target.purifying ? `${s.target.name} — 정화되는 중…` : s.target.name}</span>
          <div className={css.bar}>
            <i style={{ width: `${(s.target.hp / s.target.maxHp) * 100}%` }} />
          </div>
        </div>
      )}

      <div className={`${css.status} ${touch ? css.statusTouch : ""}`}>
        <div className={css.lv}>
          Lv {s.level}
          <button
            className={`${css.runBtn} ${s.run ? css.runOn : ""}`}
            onClick={() => (input.toggleRun = true)}
            title="달리기 / 걷기 (R)"
          >
            {s.run ? "달리기" : "걷기"}
            {!touch && <small>R</small>}
          </button>
        </div>
        <div className={css.meters}>
          <div className={`${css.bar} ${css.hp}`} title="체력">
            <i style={{ width: `${(s.hp / s.maxHp) * 100}%` }} />
            <span>
              체력 {s.hp} / {s.maxHp}
            </span>
          </div>
          <div className={`${css.bar} ${css.fury}`} title="열정: 기본 공격으로 모으고 강한 스킬에 씀">
            <i style={{ width: `${s.fury}%` }} />
            <span>열정 {s.fury}{s.buff > 0 ? ` · 🍻 ${Math.ceil(s.buff)}초` : ""}</span>
          </div>
          <div className={`${css.bar} ${css.xp}`} title={`경험치 ${s.xpInto} / ${s.xpNeed}`}>
            <i style={{ width: `${(s.xpInto / s.xpNeed) * 100}%` }} />
          </div>
        </div>
        {!touch && (
          <div className={css.skills}>
            {SLOTS.map(({ key, skill }) => {
              const S = skill ? SKILLS[skill] : null;
              const locked = !S || s.level < S.level;
              const cd = skill ? (s.cd[skill] ?? 0) : 0;
              const noFury = S && S.cost > s.fury && !locked;
              return (
                <div key={key} className={`${css.slot} ${locked ? css.slotLocked : ""} ${noFury ? css.slotNoFury : ""}`} title={S ? `${S.name} — ${S.desc}${locked ? ` (레벨 ${S.level})` : ""}` : "빈 칸 (스킬트리 M2)"}>
                  <span className={css.slotIcon}>{S ? (locked ? "🔒" : S.icon) : ""}</span>
                  {cd > 0 && S && <i className={css.cd} style={{ height: `${(cd / S.cd) * 100}%` }} />}
                  {cd > 0 && <b className={css.cdNum}>{Math.ceil(cd)}</b>}
                  <small>{key}</small>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {toast && <div className={`${css.toast} ${toast.kind === "warn" ? css.toastWarn : toast.kind === "good" ? css.toastGood : ""}`}>{toast.text}</div>}

      {help && !s.dead && (
        <div className={css.help} onClick={() => setHelp(false)}>
          {touch ? (
            <p>
              왼쪽: 조이스틱 이동 · 💼 공격 (가까운 적 자동 겨냥) · 스킬: 톡 누르면 자동, 끌면 그 방향
              <br />
              지도를 누르면 전체 지도 — 탈환한 웨이포인트로 순간 이동
            </p>
          ) : (
            <p>
              좌클릭: 이동·공격 (누르고 있으면 계속) · Shift+좌클릭: 제자리 공격 · 우클릭: ㊞ 결재 도장
              <br />
              1~3: 스킬 (커서 쪽) · R: 달리기/걷기 · M·Tab: 지도 (웨이포인트 이동) · 휠: 확대
            </p>
          )}
          <small>거점의 수비대를 정화하면 웨이포인트가 세워집니다 · 눌러서 닫기</small>
        </div>
      )}

      {s.sectionClear && !s.dead && (
        <div className={css.clear}>
          <b>1-1 구간 탈환 완료!</b>
          <p>우이동부터 백운대 정상까지 모든 거점에 웨이포인트를 세웠습니다.</p>
          <small>다음: 1-2 설악산 · 캐릭터 슬롯·저장 (M1)</small>
        </div>
      )}

      {s.dead && (
        <div className={css.dead}>
          <div>
            <b>쓰러졌습니다</b>
            <p>
              {town} 마을에서 다시 시작합니다. 탈환한 웨이포인트는 그대로 — 지도에서 바로 이동할 수 있습니다.
              <br />
              잃은 경험치: {s.xpLost}
            </p>
            <button
              onClick={() => {
                if (game.world) respawn(game.world);
                s.set({ dead: false });
                void saveNow(); // 잃은 경험치까지 저장
              }}
            >
              {town}에서 다시 시작
            </button>
          </div>
        </div>
      )}
    </>
  );
}
