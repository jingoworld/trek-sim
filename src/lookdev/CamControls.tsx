"use client";

import { useEffect, useRef, useState } from "react";
import { camInfo, camInput } from "./Scene";

/**
 * 자유 시점 화면 버튼 (v2.42, 구글 어스 벤치마킹 — 진우님: '보는 각도 낮추기는 필요 없고 고도 낮추기·높이기가 필요'):
 * 나침반(누르면 북쪽 보기) · 고도 ▲▼ · 확대 ＋ 축소 － · 왼쪽·오른쪽 돌기, 지금 고도(해발·지면 위) 표시.
 * 버튼은 누르고 있는 동안 계속 움직임 (휴대폰 터치도 같음)
 */
function Hold({ label, title, on, children }: { label: string; title: string; on: (v: number) => void; children: React.ReactNode }) {
  const stop = () => on(0);
  return (
    <button
      aria-label={label}
      title={title}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        on(1);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

export default function CamControls() {
  const [info, setInfo] = useState({ asl: 0, agl: 0, heading: 0 });
  const needle = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const t = setInterval(() => setInfo({ ...camInfo }), 150);
    return () => {
      clearInterval(t);
      camInput.alt = camInput.zoom = camInput.rot = 0;
    };
  }, []);
  const fmt = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m)} m`);
  return (
    <div className="cam-ctl" role="group" aria-label="시점 조작">
      <button className="compass" onClick={() => (camInput.north = true)} title="북쪽 보기" aria-label="북쪽 보기">
        <span ref={needle} style={{ transform: `rotate(${(-info.heading * 180) / Math.PI}deg)` }}>
          <b>N</b>▲
        </span>
      </button>
      <div className="cc-group">
        <Hold label="고도 높이기" title="고도 높이기 (PageUp)" on={(v) => (camInput.alt = v)}>▲</Hold>
        <span className="cc-cap">고도</span>
        <Hold label="고도 낮추기" title="고도 낮추기 (PageDown)" on={(v) => (camInput.alt = -v)}>▼</Hold>
      </div>
      <div className="cc-group">
        <Hold label="확대" title="확대 (+ · 휠)" on={(v) => (camInput.zoom = v)}>＋</Hold>
        <Hold label="축소" title="축소 (− · 휠)" on={(v) => (camInput.zoom = -v)}>－</Hold>
      </div>
      <div className="cc-group row">
        <Hold label="왼쪽으로 돌기" title="왼쪽으로 돌기 (Q)" on={(v) => (camInput.rot = -v)}>⟲</Hold>
        <Hold label="오른쪽으로 돌기" title="오른쪽으로 돌기 (E)" on={(v) => (camInput.rot = v)}>⟳</Hold>
      </div>
      <div className="cc-alt">
        해발 {fmt(info.asl)}
        <br />
        지면 위 {fmt(Math.max(0, info.agl))}
      </div>
    </div>
  );
}
