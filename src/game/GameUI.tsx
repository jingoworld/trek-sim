"use client";

import { useEffect, useState } from "react";
import { getRegion } from "../lookdev/region";
import { CAI_INFO, COURSES, coursesIn, GEAR, GEAR_BY_ID, SLOT_LABEL, TAG_LABEL, type Gear, type Slot } from "./catalog";
import {
  computeStats,
  courseLock,
  DEV_MODE,
  levelFromXp,
  masteryLevel,
  MAX_LEVEL,
  useProfile,
  xpToReach,
} from "./profile";

const pct = (x: number) => `${x >= 1 ? "+" : ""}${Math.round((x - 1) * 100)}%`;
const fmtInt = (n: number) => Math.floor(n).toLocaleString();

function effectText(g: Gear) {
  const e = g.effect;
  const out: string[] = [];
  if (e.speed) out.push(`속도 ${pct(e.speed)}`);
  if (e.downhill) out.push(`내리막 ${pct(e.downhill)}`);
  if (e.uphillStamina) out.push(`오르막 체력 소모 ${pct(e.uphillStamina)}`);
  if (e.slopeLimit) out.push(`최대 경사 ${Math.round((Math.atan(e.slopeLimit) * 180) / Math.PI)}°`);
  if (e.staminaMax) out.push(`체력 +${e.staminaMax}`);
  if (e.regen) out.push(`회복 ${pct(e.regen)}`);
  if (e.light) out.push(e.light > 1 ? "밤·터널에서 속도 그대로, 멀리 비춤" : "밤·터널에서 속도 유지");
  g.tags?.forEach((t) => out.push(TAG_LABEL[t]));
  return out.join(" · ");
}

function useLevel() {
  const xp = useProfile((s) => s.xp);
  const level = levelFromXp(xp);
  const lo = xpToReach(level);
  const hi = xpToReach(Math.min(MAX_LEVEL, level + 1));
  return { xp, level, frac: level >= MAX_LEVEL ? 1 : (xp - lo) / (hi - lo), toNext: Math.max(0, hi - xp) };
}

// ---------- 왼쪽 위: 레벨·경험치·포인트 ----------
export function PlayerBadge({ onGear, onCourses }: { onGear: () => void; onCourses: () => void }) {
  const { level, frac, toNext } = useLevel();
  const points = useProfile((s) => s.points);
  return (
    <div className="badge">
      <div className="lv" aria-label={`레벨 ${level}`}>
        <small>Lv</small>
        {level}
      </div>
      <div className="meta">
        <div className="xpbar" title={`다음 레벨까지 ${fmtInt(toNext)} XP`}>
          <div style={{ width: `${frac * 100}%` }} />
        </div>
        <div className="row">
          <span>{fmtInt(points)} P</span>
          <button onClick={onGear}>장비</button>
          <button onClick={onCourses}>코스</button>
        </div>
      </div>
    </div>
  );
}

// ---------- 획득 알림 (+XP) ----------
export function GainsFeed() {
  const gains = useProfile((s) => s.gains);
  const clear = useProfile((s) => s.clearGain);
  useEffect(() => {
    const timers = gains.map((g) => setTimeout(() => clear(g.id), 3500));
    return () => timers.forEach(clearTimeout);
  }, [gains, clear]);
  return (
    <div className="gains" aria-live="polite">
      {gains.map((g) => (
        <div key={g.id} className="gain">
          {g.label && <b>{g.label}</b>} +{g.xp} XP · +{g.pt} P
        </div>
      ))}
    </div>
  );
}

// ---------- 레벨 업 ----------
export function LevelUpBanner() {
  const lv = useProfile((s) => s.levelUp);
  const clear = useProfile((s) => s.clearLevelUp);
  useEffect(() => {
    if (lv === null) return;
    const t = setTimeout(clear, 4500);
    return () => clearTimeout(t);
  }, [lv, clear]);
  if (lv === null) return null;
  const unlocks = [
    ...GEAR.filter((g) => g.level === lv && g.cost > 0).map((g) => `${g.name} 구매 가능`),
    ...COURSES.filter((c) => c.level === lv).map((c) => `${c.name} 레벨 조건 충족`),
    ...(lv === 5 ? ["자동 걷기 해금"] : []),
  ];
  return (
    <div className="levelup" role="status">
      <small>LEVEL UP</small>
      <strong>레벨 {lv}</strong>
      <p>보행 속도 +1%{unlocks.length ? ` · ${unlocks.join(" · ")}` : ""}</p>
    </div>
  );
}

// ---------- 장비 ----------
const SLOTS: Slot[] = ["shoes", "poles", "pack", "jacket", "safety", "lamp"];

export function GearPanel({ onClose }: { onClose: () => void }) {
  const p = useProfile();
  const level = levelFromXp(p.xp);
  const stats = computeStats(level, p.equipped, p.mastery);
  const [slot, setSlot] = useState<Slot>("shoes");
  const [msg, setMsg] = useState<string | null>(null);
  const completed = Object.values(p.completed).reduce((a, c) => a + c.count, 0);

  return (
    <div className="modal" role="dialog" aria-label="장비" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>장비</h2>
          <span className="pts">{fmtInt(p.points)} P</span>
          <button className="x" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <p className="record">
          레벨 {level} · 누적 {(p.totalM / 1000).toFixed(1)} km · 상승 {fmtInt(p.totalAscent)} m · 완주 {completed}회
        </p>
        <dl className="statgrid">
          <div><dt>보행 속도</dt><dd>{pct(stats.speed)}</dd></div>
          <div><dt>내리막</dt><dd>{pct(stats.downhill)}</dd></div>
          <div><dt>최대 경사</dt><dd>{Math.round((Math.atan(stats.slopeLimit) * 180) / Math.PI)}°</dd></div>
          <div><dt>체력</dt><dd>{Math.round(stats.staminaMax)}</dd></div>
          <div><dt>회복</dt><dd>{pct(stats.regen)}</dd></div>
          <div><dt>오르막 소모</dt><dd>{pct(stats.uphillStamina)}</dd></div>
        </dl>
        <div className="gearcols">
          <ul className="slots">
            {SLOTS.map((s) => (
              <li key={s}>
                <button className={slot === s ? "on" : ""} onClick={() => setSlot(s)}>
                  <small>{SLOT_LABEL[s]}</small>
                  <span>{GEAR_BY_ID[p.equipped[s]]?.name ?? "없음"}</span>
                </button>
              </li>
            ))}
          </ul>
          <ul className="items">
            {GEAR.filter((g) => g.slot === slot).map((g) => {
              const owned = p.owned.includes(g.id);
              const on = p.equipped[g.slot] === g.id;
              const lockedLv = level < g.level;
              const ml = masteryLevel(p.mastery[g.id] ?? 0);
              return (
                <li key={g.id} className={on ? "on" : ""}>
                  <div className="info">
                    <strong>
                      {g.name}
                      {owned && g.cost > 0 && <span className="mastery" title="숙련도: 장착하고 5 km 걸을 때마다 1단계, 단계당 효과 +1%">{"●".repeat(ml)}{"○".repeat(5 - ml)}</span>}
                    </strong>
                    {g.desc && <p>{g.desc}</p>}
                    {effectText(g) && <p className="fx">{effectText(g)}</p>}
                  </div>
                  <div className="act">
                    {on ? (
                      <span className="tag">장착 중</span>
                    ) : owned ? (
                      <button onClick={() => p.equip(g.id)}>장착</button>
                    ) : lockedLv ? (
                      <span className="tag lock">Lv.{g.level}</span>
                    ) : (
                      <button
                        className="buy"
                        disabled={p.points < g.cost}
                        onClick={() => setMsg(p.buy(g.id) ?? `${g.name} 구매·장착 완료`)}
                      >
                        {g.cost} P
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        {msg && <p className="msg">{msg}</p>}
        <p className="hint">포인트는 걸은 거리(20 m당 1)·오른 고도(4 m당 1)·체크포인트·완주로 모입니다. 진행 상황은 이 브라우저에 저장됩니다.</p>
        {DEV_MODE && (
          <div className="dev">
            개발용:
            <button onClick={() => p.award(1000, 0, "개발")}>+1000 XP</button>
            <button onClick={() => p.award(0, 1000, "개발")}>+1000 P</button>
            <button onClick={() => p.reset()}>초기화</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- 코스 선택 ----------
export function CoursePicker({
  onClose,
  onStart,
  nearby = [],
  onContinue,
}: {
  onClose: () => void;
  onStart: (id: string, reverse: boolean) => void;
  /** 지금 서 있는 곳에서 바로 이어 걸을 수 있는 코스·방향 */
  nearby?: { id: string; reverse: boolean }[];
  onContinue?: (id: string, reverse: boolean) => void;
}) {
  const p = useProfile();
  const level = levelFromXp(p.xp);
  const stats = computeStats(level, p.equipped, p.mastery);
  return (
    <div className="modal" role="dialog" aria-label="코스 선택" onClick={onClose}>
      <div className="sheet wide" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>코스 선택 · {getRegion().title}</h2>
          <button className="x" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <ul className="courses">
          {coursesIn(getRegion().id).map((c) => {
            const lock = courseLock(c, level, stats.tags);
            const done = p.completed[c.id];
            return (
              <li key={c.id} className={lock.ok && c.playable ? "" : "dim"}>
                <div className={`cai cai-${c.cai}`}>
                  <b>{c.cai}</b>
                  <small>{CAI_INFO[c.cai].stars}</small>
                </div>
                <div className="info">
                  <strong>{c.name}</strong>
                  <small>{c.nameLocal} · {CAI_INFO[c.cai].label}</small>
                  <p>{c.desc}</p>
                  <p className="fx">
                    {c.km} km · 상승 {c.ascent} m · {c.hours}
                    {done && ` · 완주 ${done.count}회`}
                  </p>
                  <p className="req">
                    <span className={lock.levelOk ? "ok" : "no"}>레벨 {c.level}</span>
                    {c.tags.map((t) => (
                      <span key={t} className={stats.tags.has(t) ? "ok" : "no"}>{TAG_LABEL[t]}</span>
                    ))}
                  </p>
                </div>
                <div className="act">
                  {!c.playable ? (
                    <span className="tag">준비 중</span>
                  ) : lock.ok ? (
                    <div className="dirs">
                      {nearby.filter((n) => n.id === c.id).map((n) => (
                        <button key={String(n.reverse)} className="go cont" onClick={() => onContinue?.(c.id, n.reverse)}>
                          여기서 이어 걷기{n.reverse ? " (역방향)" : ""}
                        </button>
                      ))}
                      <button className="go" onClick={() => onStart(c.id, false)}>출발</button>
                      {c.id !== "cadini" && (
                        <button className="go rev" onClick={() => onStart(c.id, true)} title="반대 방향으로 걷기">
                          역방향
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="tag lock">조건 부족</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="hint">난이도는 이탈리아 산악회(CAI) 등급입니다(다른 지역 코스도 같은 기준으로 환산). T 산책로 · E 일반 등산로 · EE 숙련자용 · EEA 비아페라타(헬멧·하네스 필수).</p>
      </div>
    </div>
  );
}
