"use client";

import { useEffect, useRef, useState } from "react";
import { input, type BarSlot } from "../input";
import { useDodream } from "../store";
import { useAccount } from "../save/account";
import { CLASS_SKILLS, skillOf } from "../skills";
import BarPicker from "./BarPicker";
import css from "../dodream.module.css";

/**
 * 모바일 조작 (디아블로 이모탈식)
 * - 왼쪽: 떠오르는 조이스틱
 * - 오른쪽 아래: 큰 공격 버튼 (직업 기본 공격, 누르고 있으면 가까운 적을 자동으로 겨눠 계속 공격)
 * - 그 둘레 스킬 버튼 5개 (우클릭 칸 + 1~4 칸): 톡 누르면 자동 겨냥, 누른 채 끌면 끈 방향(점프·범위는 끈 길이만큼 멀리)으로
 *   회오리 류는 누르고 있는 동안 돌고, 끌면 그쪽으로 움직임 · 길게 누르면 칸에 넣을 스킬 고르기
 * 화면의 나머지 부분을 누르면 캔버스로 → 적을 누르면 겨눔, 땅을 누르면 이동
 */
const RADIUS = 56;
const DRAG = 70; // px: 이만큼 끌면 최대
const LONG = 550; // ms: 길게 누르기

function SkillButton({ slot, onPick }: { slot: BarSlot; onPick: (s: number) => void }) {
  const cls = useAccount((a) => a.playing?.cls ?? "office");
  const id = useDodream((s) => s.bar[slot]);
  const res = useDodream((s) => s.res);
  const cd = useDodream((s) => (id ? (s.cd[id] ?? 0) : 0));
  const full = useDodream((s) => (id ? (s.cdFull[id] ?? 1) : 1));
  const S = skillOf(cls, id);
  const channel = S?.effect.t === "channel";
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const origin = useRef<{ x: number; y: number; id: number; at: number; long: boolean } | null>(null);
  const timer = useRef<number | null>(null);
  // 공격 버튼 둘레 사분원 (왼쪽 → 바로 위). 오른쪽 위 미니맵을 가리지 않게
  // 5개: 왼쪽(180°)부터 26°씩 → 76° (지름 56 px 버튼이 겹치지 않게 반지름 126 px)
  const ang = (Math.PI * (180 - slot * 26)) / 180;
  const style = { right: 64 - Math.cos(ang) * 126 - 28, bottom: 64 + Math.sin(ang) * 126 - 28 };

  const vec = (e: React.PointerEvent) => {
    const o = origin.current!;
    let x = (e.clientX - o.x) / DRAG;
    let y = (e.clientY - o.y) / DRAG;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  };
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      className={`${css.skillBtn} ${S && !channel && (S.cost ?? 0) > res ? css.slotNoFury : ""} ${!S ? css.slotEmpty : ""}`}
      style={style}
      aria-label={S?.name ?? "빈 칸"}
      data-slot={slot}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId, at: performance.now(), long: false };
        setDrag({ x: 0, y: 0 });
        if (channel) input.hold = { slot, drag: { x: 0, y: 0 } };
        clear();
        timer.current = window.setTimeout(() => {
          const o = origin.current;
          if (!o || channel) return;
          o.long = true;
          setDrag(null);
          onPick(slot);
        }, LONG);
        if (!S) {
          clear();
          onPick(slot);
          origin.current = null;
          setDrag(null);
        }
      }}
      onPointerMove={(e) => {
        if (!origin.current || origin.current.id !== e.pointerId || origin.current.long) return;
        const v = vec(e);
        if (Math.hypot(v.x, v.y) > 0.15) clear();
        setDrag(v);
        if (channel) input.hold = { slot, drag: v };
      }}
      onPointerUp={(e) => {
        clear();
        const o = origin.current;
        if (!o) return;
        const v = vec(e);
        origin.current = null;
        setDrag(null);
        if (channel) input.hold = null;
        else if (!o.long) input.cast = { slot, drag: Math.hypot(v.x, v.y) > 0.15 ? v : null };
      }}
      onPointerCancel={() => {
        clear();
        origin.current = null;
        setDrag(null);
        if (channel) input.hold = null;
      }}
    >
      <span>{S ? S.icon : "＋"}</span>
      {cd > 0 && <i className={css.cd} style={{ height: `${(cd / full) * 100}%` }} />}
      {cd > 0 && <b className={css.cdNum}>{Math.ceil(cd)}</b>}
      {drag && Math.hypot(drag.x, drag.y) > 0.15 && <em className={css.aimArrow} style={{ transform: `rotate(${Math.atan2(drag.y, drag.x)}rad)`, width: 30 + Math.hypot(drag.x, drag.y) * 50 }} />}
    </button>
  );
}

export default function TouchControls() {
  const zone = useRef<HTMLDivElement>(null);
  const cls = useAccount((a) => a.playing?.cls ?? "office");
  const [pick, setPick] = useState<number | null>(null);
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
      <div className={css.actionPad}>
        <button className={css.attackBtn} onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)} onPointerLeave={hold(false)} aria-label="공격">
          {CLASS_SKILLS[cls].basic.icon}
        </button>
        {([0, 1, 2, 3, 4] as BarSlot[]).map((k) => (
          <SkillButton key={k} slot={k} onPick={setPick} />
        ))}
      </div>
      {pick !== null && <BarPicker slot={pick} touch onClose={() => setPick(null)} />}
    </>
  );
}
