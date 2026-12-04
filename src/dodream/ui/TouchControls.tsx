"use client";

import { useEffect, useRef, useState } from "react";
import { input } from "../input";
import css from "../dodream.module.css";

/**
 * 모바일 조작: 왼쪽 떠오르는 조이스틱 (본편과 같은 방식, 코드는 따로), 오른쪽 아래 공격 버튼, 시점 돌리기 버튼.
 * 화면의 나머지 부분을 누르면 캔버스로 전달 → 적을 누르면 겨눔, 땅을 누르면 이동.
 */
const RADIUS = 56;

export default function TouchControls() {
  const zone = useRef<HTMLDivElement>(null);
  const [stick, setStick] = useState<{ ox: number; oy: number; kx: number; ky: number } | null>(null);

  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    let id: number | null = null;
    let o = { x: 0, y: 0 };
    const start = (e: TouchEvent) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      if (id !== null) return;
      id = t.identifier;
      o = { x: t.clientX, y: t.clientY };
      setStick({ ox: o.x, oy: o.y, kx: 0, ky: 0 });
    };
    const move = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== id) continue;
        let dx = t.clientX - o.x;
        let dy = t.clientY - o.y;
        const d = Math.hypot(dx, dy);
        if (d > RADIUS) {
          dx = (dx / d) * RADIUS;
          dy = (dy / d) * RADIUS;
        }
        input.joy.x = dx / RADIUS;
        input.joy.y = dy / RADIUS;
        setStick({ ox: o.x, oy: o.y, kx: dx, ky: dy });
      }
    };
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== id) continue;
        id = null;
        input.joy.x = input.joy.y = 0;
        setStick(null);
      }
    };
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, []);

  const hold = (on: boolean) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    input.attack = on;
  };

  return (
    <>
      <div ref={zone} className={css.joyZone} />
      {stick && (
        <div className={css.joy} style={{ left: stick.ox, top: stick.oy }}>
          <i style={{ transform: `translate(${stick.kx}px, ${stick.ky}px)` }} />
        </div>
      )}
      <button className={css.attackBtn} onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)} onPointerLeave={hold(false)} aria-label="공격">
        💼
      </button>
      <div className={css.rotBtns}>
        <button onClick={() => (input.rotate -= 1)} aria-label="시점 왼쪽으로">
          ⟲
        </button>
        <button onClick={() => (input.rotate += 1)} aria-label="시점 오른쪽으로">
          ⟳
        </button>
      </div>
    </>
  );
}
