"use client";

import { BODY_OK, bodyLabel } from "../game/climate";
import { useEffect } from "react";
import { levelFromXp, useProfile } from "../game/profile";
import { isTouchDevice } from "./touchInput";
import { shortName } from "./region";
import { AUTO_UNLOCK_LEVEL, canUseAuto, TIME_SCALES, useLookDev } from "./store";
import type { RouteData } from "./terrainData";
import { formatClock } from "./walk";


export function GuideToast() {
  const toast = useLookDev((s) => s.toast);
  const clear = useLookDev((s) => s.clearToast);
  useEffect(() => {
    if (!toast) return;
    const id = toast.id;
    const t = setTimeout(() => clear(id), 8000);
    return () => clearTimeout(t);
  }, [toast, clear]);
  if (!toast) return null;
  return (
    <div className="toast" key={toast.id} role="status">
      <strong>{toast.title}</strong>
      {toast.note && <p>{toast.note}</p>}
    </div>
  );
}


/** 추위 상태 한마디 (v2.51 climate.ts) */
const COLD_LABEL: Record<string, string> = {
  ok: "",
  chilly: " · 쌀쌀함",
  cold: " · 추움: 체력 더 닳음",
  danger: " · 저체온 위험: 더 못 오름",
  hot: " · 더움: 옷을 가볍게",
};

export default function WalkHud({ route }: { route: RouteData }) {
  const s = useLookDev();
  const total = route.profile[route.profile.length - 1][0];
  const pct = Math.min(100, (s.hud.d / total) * 100);
  const next = route.checkpoints.find((c) => c.d > s.hud.d + 1);
  const level = useProfile((p) => levelFromXp(p.xp));
  const autoOk = canUseAuto(level);
  const lost = s.hud.manual && s.hud.offRoute > 40;

  return (
    <>
    {(s.hud.stamina < 0.995 || s.hud.exhausted) && (
      <div className={s.hud.exhausted ? "stamina low" : "stamina"} aria-label="체력">
        <div style={{ width: `${s.hud.stamina * 100}%` }} />
        <span>{s.hud.exhausted ? "지쳐서 쉬는 중 · 70%까지 회복" : "체력"}</span>
      </div>
    )}
    <div className="camhint">
      {isTouchDevice()
        ? "왼쪽: 이동 · 오른쪽 드래그: 시점 · 두 손가락: 확대"
        : s.pointerLocked
          ? "마우스로 시점 회전 · 휠 줌 · Alt 커서 보이기"
          : "화면을 클릭하면 마우스로 시점 회전 (드래그도 가능) · 휠 줌"}
    </div>
    <div className="walkhud">
      <div className="row">
        <button
          className={s.playing ? "on" : ""}
          disabled={!autoOk}
          onClick={() => s.setPlaying(!s.playing)}
          title={autoOk ? "자동 걷기 (Space)" : `레벨 ${AUTO_UNLOCK_LEVEL}부터 사용 가능`}
        >
          {autoOk ? (s.playing ? "자동 ❚❚" : "자동 ▶") : `자동 🔒 Lv.${AUTO_UNLOCK_LEVEL}`}
        </button>
        <div className="speeds" role="group" aria-label="게임 속도">
          {TIME_SCALES.map((t) => (
            <button key={t} className={s.timeScale === t ? "on" : ""} onClick={() => s.setTimeScale(t)}>
              {t}×
            </button>
          ))}
        </div>
        <button
          className={s.run ? "on run" : "run"}
          onClick={s.toggleRun}
          disabled={s.hud.exhausted}
          title="Shift 키로도 전환"
        >
          {s.run ? "빨리 걷기" : "걷기"}
        </button>
        <button className={s.fpvActive ? "on" : ""} onClick={s.toggleFpv} title="1인칭 시점 (V). 비아페라타 급경사에서는 자동">
          1인칭
        </button>
        <button onClick={s.restart}>처음부터</button>
        {lost && <button className="accent" onClick={s.resume}>코스로 복귀</button>}
        {!s.hud.onTrail && <span className="offtrail">등산로 밖 · 경험치 25% · 체력 소모</span>}
        {s.hud.temp !== undefined && (
          <span
            className={`temp t-${s.hud.cold ?? "ok"}`}
            title={`기온 ${Math.round(s.hud.temp)}°C (고도·시각 기준) · 바람 체감 ${Math.round(s.hud.feel ?? s.hud.temp)}°C · 입은 옷 보온 +${Math.round(s.hud.warmth ?? 0)}°C`}
          >
            {Math.round(s.hud.temp)}°C · 체감 {Math.round(s.hud.feel ?? s.hud.temp)}°C{COLD_LABEL[s.hud.cold ?? "ok"]}
          </span>
        )}
        {s.hud.body !== undefined && (
          <span
            className={`bodyt ${s.hud.body < 35 ? "b-danger" : s.hud.body < BODY_OK[0] ? "b-cold" : s.hud.body <= BODY_OK[1] ? "b-ok" : "b-hot"}`}
            title={`적정 체온 ${BODY_OK[0]}~${BODY_OK[1]}°C. 이 옷·이 날씨가 계속되면 ${(s.hud.bodyTarget ?? s.hud.body).toFixed(1)}°C 까지 갑니다 (${bodyLabel(s.hud.bodyTarget ?? s.hud.body)}). 옷은 장비 창에서.`}
          >
            체온 {s.hud.body.toFixed(1)}°C
            {s.hud.bodyTarget !== undefined && Math.abs(s.hud.bodyTarget - s.hud.body) > 0.15 && (s.hud.bodyTarget < s.hud.body ? " ↓" : " ↑")}
            <small> 적정 {BODY_OK[0]}~{BODY_OK[1]}</small>
          </span>
        )}
        <dl className="wstats">
          <div><dt>보행 시간</dt><dd>{formatClock(s.hud.trekSeconds)}</dd></div>
          <div><dt>거리</dt><dd>{(s.hud.d / 1000).toFixed(1)}/{route.stats.km.toFixed(1)}km</dd></div>
          <div><dt>고도</dt><dd>{Math.round(s.hud.y).toLocaleString()}m</dd></div>
          <div className={lost ? "warn" : ""}>
            <dt>{lost ? "코스 이탈" : "다음"}</dt>
            <dd>{lost ? `${Math.round(s.hud.offRoute)}m` : next ? shortName(next.name) : "도착"}</dd>
          </div>
        </dl>
      </div>
      <div className="progress" aria-hidden>
        <div className="fill" style={{ width: `${pct}%` }} />
        {route.checkpoints.map((c, i) => (
          <span key={`${c.name}-${i}`} className="tick" style={{ left: `${(c.d / total) * 100}%` }} title={shortName(c.name)} />
        ))}
      </div>
    </div>
    </>
  );
}
