"use client";

import { useEffect, useState } from "react";
import { respawn } from "../combat/combat";
import { game } from "../game";
import { useAccount } from "../save/account";
import { BAR_KEYS, CLASS_SKILLS, skillOf } from "../skills";
import BarPicker from "./BarPicker";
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
  const cls = useAccount((a) => a.playing?.cls ?? "office");
  const CS = CLASS_SKILLS[cls];
  const R = CS.resource;
  const [pick, setPick] = useState<number | null>(null);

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
          <div className={`${css.bar} ${css.res}`} style={{ ["--res" as string]: R.color }} title={`${R.name}: ${R.hint}`}>
            <i style={{ width: `${(s.res / s.resMax) * 100}%` }} />
            <span>
              {R.name} {s.res}
              {s.buffs.map((b) => ` · ${b.icon} ${Math.ceil(b.t)}초`).join("")}
              {s.allies ? ` · 동료 ${s.allies}` : ""}
            </span>
          </div>
          <div className={`${css.bar} ${css.xp}`} title={`경험치 ${s.xpInto} / ${s.xpNeed}`}>
            <i style={{ width: `${(s.xpInto / s.xpNeed) * 100}%` }} />
          </div>
        </div>
        {!touch && (
          <div className={css.skills}>
            <div className={css.slot} title={`${CS.basic.name} — ${CS.basic.desc} (좌클릭, 직업 기본 공격)`}>
              <span className={css.slotIcon}>{CS.basic.icon}</span>
              <small>좌클릭</small>
            </div>
            {s.bar.map((id, i) => {
              const S = skillOf(cls, id);
              const cd = id ? (s.cd[id] ?? 0) : 0;
              const full = id ? (s.cdFull[id] ?? 1) : 1;
              const cost = S?.cost ?? 0;
              const noRes = S && S.effect.t !== "channel" && cost > s.res;
              return (
                <button
                  key={i}
                  className={`${css.slot} ${noRes ? css.slotNoFury : ""} ${pick === i ? css.slotPick : ""}`}
                  title={S ? `${S.name} — ${S.desc} (눌러서 바꾸기)` : "빈 칸 — 눌러서 스킬 넣기"}
                  onClick={() => setPick(pick === i ? null : i)}
                >
                  <span className={css.slotIcon}>{S ? S.icon : "＋"}</span>
                  {cd > 0 && <i className={css.cd} style={{ height: `${(cd / full) * 100}%` }} />}
                  {cd > 0 && <b className={css.cdNum}>{Math.ceil(cd)}</b>}
                  <small>{BAR_KEYS[i]}</small>
                </button>
              );
            })}
          </div>
        )}
        <div className={css.winBtns}>
          <button className={css.winBtn} onClick={() => s.set({ skillsOpen: !s.skillsOpen, mapOpen: false })} title="스킬창 (T)">
            📜 스킬{!touch && <small>T</small>}
            {s.points > 0 && <em className={css.badge}>{s.points}</em>}
          </button>
          <button className={css.winBtn} onClick={() => s.set({ invOpen: !s.invOpen, mapOpen: false })} title="인벤토리 (I)">
            🎒 가방{!touch && <small>I</small>}
          </button>
        </div>
      </div>
      {pick !== null && !touch && <BarPicker slot={pick} onClose={() => setPick(null)} />}

      {toast && <div className={`${css.toast} ${toast.kind === "warn" ? css.toastWarn : toast.kind === "good" ? css.toastGood : ""}`}>{toast.text}</div>}

      {help && !s.dead && (
        <div className={css.help} onClick={() => setHelp(false)}>
          {touch ? (
            <p>
              왼쪽: 조이스틱 이동 · {CS.basic.icon} 공격 (가까운 적 자동 겨냥) · 스킬: 톡 누르면 자동, 끌면 그 방향 · 길게 누르면 바꾸기
              <br />
              지도를 누르면 전체 지도 — 탈환한 웨이포인트로 순간 이동
            </p>
          ) : (
            <p>
              좌클릭: 이동·{CS.basic.name} (누르고 있으면 계속) · Shift+좌클릭: 제자리 공격 · 우클릭·1~4: 스킬 (커서 쪽)
              <br />
              T: 스킬창 (배우기·강화·단축 칸) · I: 가방 · R: 달리기/걷기 · M·Tab: 지도 · 휠: 확대
            </p>
          )}
          <small>거점의 수비대를 정화하면 웨이포인트가 세워집니다 · 눌러서 닫기</small>
        </div>
      )}

      {s.sectionClear && !s.dead && (
        <div className={css.clear}>
          <b>1-1 구간 탈환 완료!</b>
          <p>우이동부터 백운대 정상까지 모든 거점에 웨이포인트를 세웠습니다.</p>
          <small>다음: 1-2 설악산</small>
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
