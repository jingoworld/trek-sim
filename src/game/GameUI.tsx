"use client";

import { useEffect, useState } from "react";
import { getRegion } from "../lookdev/region";
import { useLookDev } from "../lookdev/store";
import { CAI_INFO, coursesIn, GEAR, GEAR_SLOTS, parseRef, refOf, SLOT_LABEL, TAG_LABEL, WEAR_SLOTS, type Gear, type Slot } from "./catalog";
import { defaultAppearance } from "./appearance";
import CharacterPreview from "./CharacterPreview";
import { GuestNotice } from "./AuthScreen";
import { courseState, fmtHM, regionSummary, regionWeather, useCourseCtx } from "./courseStatus";
import { bodyTemp, clothingWarmth, warmthHint } from "./climate";
import WeatherCard from "./WeatherCard";
import { tierOf } from "./difficulty";
import { nextUnlock, stampProgress, STAMPS, titleOf, unlocksAt, type Stamp } from "./rewards";
import {
  computeStats,
  courseLock,
  DEV_MODE,
  levelFromXp,
  masteryLevel,
  MAX_LEVEL,
  xpForNext,
  priceOf,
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
  if (g.warmth) out.push(`보온 ${g.warmth > 0 ? "+" : ""}${g.warmth}°C`);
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
export function PlayerBadge({ onGear, onCourses, onStamps }: { onGear: () => void; onCourses: () => void; onStamps?: () => void }) {
  const { level, frac, toNext } = useLevel();
  const points = useProfile((s) => s.points);
  const next = nextUnlock(level);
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
          <button onClick={onGear}>꾸미기</button>
          <button onClick={onCourses}>코스</button>
          {onStamps && <button onClick={onStamps}>도장</button>}
        </div>
        <div className="title" title={next ? next.items.join(" · ") : ""}>
          {titleOf(level)}
          {next && <span> · Lv{next.level}: {next.items[0].split(":")[0]}</span>}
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

// ---------- 레벨 업 (v2.21: 크게 · 칭호 · 새로 열린 것 · 다음 보상 · 소리) ----------
/** 짧은 축하음 (Web Audio, 파일 없음). 브라우저가 소리를 막으면 조용히 넘어감 */
export function playChime(kind: "level" | "stamp" = "level") {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const notes = kind === "level" ? [523.25, 659.25, 783.99, 1046.5] : [392, 523.25, 659.25];
    notes.forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const t = ac.currentTime + i * 0.11;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
    setTimeout(() => ac.close(), 1500);
  } catch {
    /* 소리 없이 */
  }
}

const CONFETTI = Array.from({ length: 22 }, (_, i) => i);

export function LevelUpBanner() {
  const lv = useProfile((s) => s.levelUp);
  const clear = useProfile((s) => s.clearLevelUp);
  useEffect(() => {
    if (lv === null) return;
    playChime("level");
    const t = setTimeout(clear, 7000);
    return () => clearTimeout(t);
  }, [lv, clear]);
  if (lv === null) return null;
  const unlocks = unlocksAt(lv);
  const next = nextUnlock(lv);
  return (
    <div className="levelup big" role="status" onClick={clear}>
      <div className="confetti" aria-hidden>
        {CONFETTI.map((i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.12}s`, background: ["#f2c14e", "#e86a5a", "#7cc6a4", "#6aa5e8", "#fff"][i % 5] }} />
        ))}
      </div>
      <small>LEVEL UP</small>
      <strong>레벨 {lv}</strong>
      <em>{titleOf(lv)}</em>
      <ul>
        <li>보행 속도·최대 체력 조금 오름 · 다음 레벨까지 {fmtInt(xpForNext(lv))} XP</li>
        {unlocks.map((u) => (
          <li key={u} className="new">{u}</li>
        ))}
      </ul>
      {next && (
        <p className="next">
          다음 보상 · 레벨 {next.level}: {next.items[0]}
        </p>
      )}
    </div>
  );
}

// ---------- 지역 완주 도장 ----------
function StampMark({ st, earned, size = 92 }: { st: Stamp; earned: boolean; size?: number }) {
  return (
    <div className={`stamp ${earned ? "on" : "off"}`} style={{ width: size, height: size, borderColor: st.color, color: st.color }}>
      <small>{st.region}</small>
      <b>{st.name}</b>
      <small>{earned ? "완주" : "미완주"}</small>
    </div>
  );
}

export function StampBanner() {
  const id = useProfile((s) => s.stampEarned);
  const clear = useProfile((s) => s.clearStamp);
  useEffect(() => {
    if (!id) return;
    playChime("stamp");
    const t = setTimeout(clear, 6500);
    return () => clearTimeout(t);
  }, [id, clear]);
  const st = STAMPS.find((x) => x.id === id);
  if (!st) return null;
  return (
    <div className="stampbanner" role="status" onClick={clear}>
      <small>완주 도장 획득</small>
      <StampMark st={st} earned size={140} />
      <p>
        +{st.xp} XP · +{st.pt} P
      </p>
    </div>
  );
}

export function StampBook({ onClose }: { onClose: () => void }) {
  const completed = useProfile((s) => s.completed);
  const got = STAMPS.filter((st) => stampProgress(st, completed).earned).length;
  return (
    <div className="modal" role="dialog" aria-label="완주 도장" onClick={onClose}>
      <div className="sheet wide" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>완주 도장 · {got} / {STAMPS.length}</h2>
          <button className="x" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <div className="stampbook">
          {STAMPS.map((st) => {
            const pr = stampProgress(st, completed);
            return (
              <div key={st.id} className="stampcell">
                <StampMark st={st} earned={pr.earned} />
                <span>
                  {pr.done} / {pr.total} 코스 · +{st.xp} XP
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------- 꾸미기 · 장비 상점 ----------
const GROUPS: { label: string; slots: Slot[] }[] = [
  { label: "장비", slots: GEAR_SLOTS },
  { label: "의류", slots: WEAR_SLOTS },
];

function Stars({ n }: { n: number }) {
  return (
    <span className="mastery" title="숙련도: 장착하고 5 km 걸을 때마다 1단계, 단계당 효과 +1%">
      {"●".repeat(n)}
      {"○".repeat(5 - n)}
    </span>
  );
}

export function GearPanel({ onClose }: { onClose: () => void }) {
  const p = useProfile();
  const level = levelFromXp(p.xp);
  const stats = computeStats(level, p.equipped, p.mastery);
  const [slot, setSlot] = useState<Slot>("shoes");
  // 입어 보기: 상품 id → 고른 색 (사지 않아도 미리보기에 입혀 봄)
  const [pick, setPick] = useState<Record<string, string>>({});
  const [trying, setTrying] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const completed = Object.values(p.completed).reduce((a, c) => a + c.count, 0);
  const look = p.character ?? defaultAppearance();
  const tried = trying ? { ...p.equipped, [parseRef(trying).gear!.slot]: trying } : p.equipped;
  // 안전장비(헬멧·하네스)는 비아페라타 쇠줄 구간에서만 착용 → 미리보기도 '안전장비' 칸을 볼 때만 입혀 보여 줌
  const showSafety = slot === "safety" || (trying ? parseRef(trying).gear!.slot === "safety" : false);
  const previewEq = showSafety ? tried : { ...tried, safety: "safety_none:gray" };
  const wxRegion = useLookDev((s) => s.region);
  const wxCourse = useLookDev((s) => (s.screen === "region" ? s.course : undefined));
  const wx = regionWeather(wxRegion, wxCourse);

  return (
    <div className="modal" role="dialog" aria-label="꾸미기·장비" onClick={onClose}>
      <div className="sheet wide wardrobe" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>꾸미기 · 장비</h2>
          <span className="pts">{fmtInt(p.points)} P</span>
          <button className="x" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <div className="wd-body">
          <aside className="wd-left">
            <CharacterPreview equipped={previewEq} look={look} className="char-preview" />
            {trying && <p className="trying">입어 보는 중 · {parseRef(trying).gear!.name}</p>}
            {/* 현지 기온·예상 체온 (v2.53): 지금 들어가 있는(또는 마지막) 지역·코스 기준, 입어 보는 옷과 비교 */}
            <WeatherCard
              regionId={wxRegion}
              courseId={wxCourse}
              warmth={clothingWarmth(p.equipped)}
              tryWarmth={clothingWarmth(tried)}
              tryName={trying ? parseRef(trying).gear!.name : undefined}
              compact
            />
            <p className="record">
              {look.nickname || "트레커"} · 레벨 {level} · 누적 {(p.totalM / 1000).toFixed(1)} km · 상승 {fmtInt(p.totalAscent)} m · 완주 {completed}회
            </p>
            <GuestNotice compact />
            <dl className="statgrid">
              <div><dt>보행 속도</dt><dd>{pct(stats.speed)}</dd></div>
              <div><dt>내리막</dt><dd>{pct(stats.downhill)}</dd></div>
              <div><dt>최대 경사</dt><dd>{Math.round((Math.atan(stats.slopeLimit) * 180) / Math.PI)}°</dd></div>
              <div><dt>체력</dt><dd>{Math.round(stats.staminaMax)}</dd></div>
              <div><dt>회복</dt><dd>{pct(stats.regen)}</dd></div>
              <div><dt>오르막 소모</dt><dd>{pct(stats.uphillStamina)}</dd></div>
            </dl>

          </aside>
          <section className="wd-right">
            <nav className="wd-tabs" aria-label="칸">
              {GROUPS.map((g) => (
                <div key={g.label} className="grp">
                  <small>{g.label}</small>
                  {g.slots.map((s) => (
                    <button key={s} className={slot === s ? "on" : ""} onClick={() => (setSlot(s), setTrying(null), setMsg(null))}>
                      {SLOT_LABEL[s]}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
            {slot === "outfit" && <p className="fine">세트 의상은 겉모습만 바꿉니다. 입으면 모자·상의·겉옷·하의(판초는 배낭까지)가 한 벌로 바뀌고, 능력치는 원래 장비 그대로입니다.</p>}
            {(
              <ul className="items">
                {GEAR.filter((g) => g.slot === slot).map((g) => {
                  const eqRef = p.equipped[g.slot];
                  const ownedColors = g.colors.filter((c) => p.owned.includes(refOf(g.id, c.id)));
                  const col = pick[g.id] ?? (eqRef.startsWith(g.id + ":") ? eqRef.split(":")[1] : ownedColors[0]?.id ?? g.colors[0].id);
                  const ref = refOf(g.id, col);
                  const owned = p.owned.includes(ref);
                  const on = eqRef === ref;
                  const lockedLv = level < g.level;
                  const price = priceOf(p.owned, g, col);
                  const ml = masteryLevel(p.mastery[g.id] ?? 0);
                  return (
                    <li key={g.id} className={on ? "on" : ""}>
                      <div className="info">
                        {g.brand && <small className="brand">{g.brand}</small>}
                        <strong>
                          {g.name}
                          {ownedColors.length > 0 && g.cost > 0 && Object.keys(g.effect).length > 0 && <Stars n={ml} />}
                        </strong>
                        {g.desc && <p>{g.desc}</p>}
                        {effectText(g) && <p className="fx">{effectText(g)}</p>}
                        {g.warmth !== undefined && wx && (() => {
                          // 이 옷을 입으면 (다른 칸은 지금 그대로) 이 지역 최고 지점 새벽·마을 한낮 예상 체온 (v2.53)
                          const ww = clothingWarmth({ ...p.equipped, [g.slot]: ref });
                          const a = bodyTemp(wx.peak.dawn.feel, ww);
                          const b = bodyTemp(wx.town.noon.feel, ww);
                          const cls = (t: number) => (t < 35 ? "b-danger" : t < 36.5 ? "b-cold" : t <= 37.5 ? "b-ok" : "b-hot");
                          return (
                            <p className="bodyline">
                              입으면 예상 체온: {wx.peak.alt.toLocaleString()} m 새벽 <b className={cls(a)}>{a.toFixed(1)}°C</b> · 마을 한낮 <b className={cls(b)}>{b.toFixed(1)}°C</b>
                              <small> (적정 36.5~37.5)</small>
                            </p>
                          );
                        })()}
                        {g.kind !== "none" && (
                          <div className="swatches sm" role="radiogroup" aria-label="색상">
                            {g.colors.map((c) => {
                              const have = p.owned.includes(refOf(g.id, c.id));
                              return (
                                <button
                                  key={c.id}
                                  role="radio"
                                  aria-checked={col === c.id}
                                  className={`${col === c.id ? "on" : ""} ${have ? "have" : ""}`}
                                  style={{ background: c.c2 ? `linear-gradient(135deg, ${c.c} 62%, ${c.c2} 62%)` : c.c }}
                                  title={`${c.label}${have ? " · 보유" : ""}`}
                                  aria-label={c.label}
                                  onClick={() => {
                                    setPick((o) => ({ ...o, [g.id]: c.id }));
                                    setTrying(have ? null : refOf(g.id, c.id));
                                    setMsg(null);
                                  }}
                                />
                              );
                            })}
                            <span className="cname">
                              {g.colors.find((c) => c.id === col)?.label}
                              {ownedColors.length > 0 && ` · ${ownedColors.length}/${g.colors.length}벌`}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="act">
                        {on ? (
                          <span className="tag">착용 중</span>
                        ) : owned ? (
                          <button onClick={() => (p.equip(ref), setTrying(null))}>입기</button>
                        ) : lockedLv ? (
                          <span className="tag lock">Lv.{g.level}</span>
                        ) : (
                          <button
                            className="buy"
                            disabled={p.points < price}
                            onClick={() => {
                              const err = p.buy(ref);
                              setTrying(null);
                              setMsg(err ?? `${g.brand ? g.brand + " " : ""}${g.name} (${g.colors.find((c) => c.id === col)?.label}) 구매·착용`);
                            }}
                          >
                            {price} P{ownedColors.length > 0 && <small> 한 벌 더</small>}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
        {msg && <p className="msg">{msg}</p>}
        <p className="hint">
          색을 누르면 사기 전에 입어 볼 수 있습니다. 같은 상품의 다른 색은 반값에 한 벌 더 살 수 있습니다. 포인트는 걸은 거리(20 m당 1)·오른 고도(4 m당 1)·체크포인트·완주·사진 명소로 모입니다.
          상품명은 각 브랜드 대표 모델이며 능력치·가격은 게임용입니다.
        </p>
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
  const ctx = useCourseCtx();
  const sum = regionSummary(getRegion().id, ctx);
  return (
    <div className="modal" role="dialog" aria-label="코스 선택" onClick={onClose}>
      <div className="sheet wide" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>
            코스 선택 · {getRegion().title}
            <small className="sum">
              갈 수 있음 {sum.open}/{sum.total} · 다녀옴 {sum.done}/{sum.total}
            </small>
          </h2>
          <button className="x" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <ul className="courses">
          {coursesIn(getRegion().id).map((c) => {
            const lock = courseLock(c, level, stats.tags);
            const done = p.completed[c.id];
            const cs = courseState(c, ctx);
            return (
              <li key={c.id} className={`${lock.ok && c.playable ? "" : "dim"} ${done ? "done" : ""}`}>
                <div className={`cai cai-${c.cai}`}>
                  <b>{c.cai}</b>
                  <small>{CAI_INFO[c.cai].stars}</small>
                </div>
                <div className="info">
                  <strong>
                    <span className="tier-badge sm" style={{ background: tierOf(c).color }}>{tierOf(c).name}</span> {c.name}
                    {done && (
                      <span className="done-badge" title={`완주 ${done.count}회 · 최고 기록 ${fmtHM(done.best)}`}>
                        ✓ 다녀옴{done.count > 1 ? ` ${done.count}회` : ""}
                      </span>
                    )}
                  </strong>
                  <small>{c.nameLocal} · {CAI_INFO[c.cai].label} · 한국으로 치면 {tierOf(c).korea}</small>
                  <p>{c.desc}</p>
                  <p className="fx">
                    {c.km} km · 상승 {c.ascent} m · {c.hours}
                    {done && done.best > 0 && ` · 내 최고 기록 ${fmtHM(done.best)}`}
                  </p>
                  {cs.cold && c.playable && (
                    <p className={cs.warmOk ? "coldline ok" : "coldline no"}>
                      정상부 {c.alt?.toLocaleString()} m 체감 새벽 {Math.round(cs.cold.dawn)}°C · 한낮 {Math.round(cs.cold.noon)}°C
                      {` · 지금 옷 예상 체온 새벽 ${bodyTemp(cs.cold.dawn, ctx.warmth).toFixed(1)}°C (적정 36.5~37.5)`}
                      {cs.warmOk ? "" : ` · 보온 부족 — ${warmthHint(cs.cold.need)} 필요 (지금 +${Math.round(ctx.warmth)}°C, 새벽엔 +${Math.round(cs.cold.need)}°C)`}
                    </p>
                  )}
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
