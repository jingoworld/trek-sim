"use client";

import { useEffect } from "react";
import { TIME_SCALES, useLookDev } from "./store";
import type { RouteData } from "./terrainData";
import { formatClock } from "./walk";

const SHORT: Record<string, string> = {
  "Rifugio Auronzo": "아우론초",
  "Rifugio Lavaredo": "라바레도",
  "Forcella Lavaredo": "포르첼라",
  "Rifugio Locatelli": "로카텔리",
  "Malga Langalm": "랑알름",
  "Forcella Col di Mezzo": "콜 디 메초",
};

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

export default function WalkHud({ route }: { route: RouteData }) {
  const s = useLookDev();
  const total = route.profile[route.profile.length - 1][0];
  const pct = Math.min(100, (s.hud.d / total) * 100);
  const next = route.checkpoints.find((c) => c.d > s.hud.d + 1);

  return (
    <div className="walkhud">
      <div className="row">
        <button className="play" onClick={() => s.setPlaying(!s.playing)} aria-label={s.playing ? "일시정지" : "재생"}>
          {s.playing ? "❚❚" : "▶"}
        </button>
        <div className="speeds" role="group" aria-label="배속">
          {TIME_SCALES.map((t) => (
            <button key={t} className={s.timeScale === t ? "on" : ""} onClick={() => s.setTimeScale(t)}>
              {t}×
            </button>
          ))}
        </div>
        <button onClick={s.restart}>처음부터</button>
        {s.hud.manual && <button className="accent" onClick={s.resume}>코스로 복귀</button>}
      </div>
      <dl className="wstats">
        <div><dt>보행 시간</dt><dd>{formatClock(s.hud.trekSeconds)}</dd></div>
        <div><dt>거리</dt><dd>{(s.hud.d / 1000).toFixed(1)} / {route.stats.km.toFixed(1)} km</dd></div>
        <div><dt>고도</dt><dd>{Math.round(s.hud.y).toLocaleString()} m</dd></div>
        <div><dt>속도</dt><dd>{s.hud.speedKmh.toFixed(1)} km/h</dd></div>
        <div><dt>다음</dt><dd>{s.hud.manual ? `코스에서 ${Math.round(s.hud.offRoute)} m` : next ? SHORT[next.name] : "도착"}</dd></div>
      </dl>
      <div className="progress" aria-hidden>
        <div className="fill" style={{ width: `${pct}%` }} />
        {route.checkpoints.map((c) => (
          <span key={c.name} className="tick" style={{ left: `${(c.d / total) * 100}%` }} title={SHORT[c.name]} />
        ))}
      </div>
      <p className="hint">WASD·방향키 자유 보행 · Space 일시정지 · 드래그로 시점 회전 · 시간은 실제 보행 시간 환산(휴식 제외)</p>
    </div>
  );
}
