"use client";

import { useEffect, useState } from "react";
import { HERO, respawn } from "../combat/combat";
import { game } from "../game";
import { useDodream } from "../store";
import css from "../dodream.module.css";

/** 화면 표시: 구간 이름, 체력·경험치, 겨눈 적, 정화한 수, 쓰러짐·구간 정화 완료 */
export default function Hud({ section, town, touch }: { section: string; town: string; touch: boolean }) {
  const s = useDodream();
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(t);
  }, []);
  const hurt = now - s.hurtAt < 350;
  const toast = s.toast && now - s.toast.at < 3000 ? s.toast.text : null;
  const [help, setHelp] = useState(true);

  return (
    <>
      <div className={`${css.hurt} ${hurt ? css.hurtOn : ""}`} aria-hidden />
      <header className={css.title}>
        <b>두드림 온라인</b>
        <span>{section}</span>
      </header>

      <div className={css.count}>
        정화 <b>{s.purified}</b> / {s.total}
      </div>

      {s.target && (
        <div className={css.target}>
          <span>{s.target.purifying ? `${s.target.name} — 정화되는 중…` : s.target.name}</span>
          <div className={css.bar}>
            <i style={{ width: `${(s.target.hp / s.target.maxHp) * 100}%` }} />
          </div>
        </div>
      )}

      <div className={css.status}>
        <div className={css.lv}>Lv {s.level}</div>
        <div className={css.meters}>
          <div className={`${css.bar} ${css.hp}`} title="체력">
            <i style={{ width: `${(s.hp / s.maxHp) * 100}%` }} />
            <span>
              체력 {s.hp} / {s.maxHp}
            </span>
          </div>
          <div className={`${css.bar} ${css.xp}`} title="경험치">
            <i style={{ width: `${(s.xpInto / s.xpNeed) * 100}%` }} />
            <span>
              경험치 {s.xpInto} / {s.xpNeed}
            </span>
          </div>
        </div>
        <div className={css.skill} title={`${HERO.attack.name} (기본 공격)`}>
          <span className={css.skillIcon}>💼</span>
          <small>{touch ? "공격" : "클릭 · 1"}</small>
        </div>
      </div>

      {toast && <div className={css.toast}>{toast}</div>}

      {help && !s.dead && (
        <div className={css.help} onClick={() => setHelp(false)}>
          {touch ? (
            <p>
              왼쪽: 조이스틱 이동 · 오른쪽 아래: 공격 (가까운 적 자동 겨냥)
              <br />
              변이 동물을 누르면 다가가 공격 · ⟲ ⟳ 시점 돌리기
            </p>
          ) : (
            <p>
              땅 클릭: 이동 (누르고 있으면 계속) · 변이 동물 클릭: 공격
              <br />
              WASD 이동 · Space/1 공격 · Q/E 시점 돌리기 · 휠 확대
            </p>
          )}
          <small>변이 동물을 쓰러뜨리면 원래 모습으로 정화됩니다 · 눌러서 닫기</small>
        </div>
      )}

      {s.sectionClear && !s.dead && (
        <div className={css.clear}>
          <b>구간 정화 완료!</b>
          <p>우이분소 ~ 백운대탐방지원센터의 변이 다람쥐를 모두 정화했습니다.</p>
          <small>다음 단계(M1~M2): 거점 탈환 · 웨이포인트 설치 · 보스</small>
        </div>
      )}

      {s.dead && (
        <div className={css.dead}>
          <div>
            <b>쓰러졌습니다</b>
            <p>
              {town} 마을에서 다시 시작합니다.
              <br />
              잃은 경험치: {s.xpLost}
            </p>
            <button
              onClick={() => {
                if (game.world) respawn(game.world);
                s.set({ dead: false });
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
