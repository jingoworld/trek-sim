"use client";

import { useEffect, useRef, useState } from "react";
import { SKILLS, type SkillId } from "../combat/skills";
import { input } from "../input";
import { useDodream } from "../store";
import css from "../dodream.module.css";

/**
 * 모바일 조작 (디아블로 이모탈식)
 * - 왼쪽: 떠오르는 조이스틱
 * - 오른쪽 아래: 큰 공격 버튼 (누르고 있으면 가까운 적을 자동으로 겨눠 계속 공격)
 * - 그 둘레 스킬 버튼 4개: 톡 누르면 자동 겨냥, 누른 채 끌면 끈 방향(점프는 끈 길이만큼 멀리)으로
 *   회오리는 누르고 있는 동안 돌고, 끌면 그쪽으로 움직임
 * 화면의 나머지 부분을 누르면 캔버스로 → 적을 누르면 겨눔, 땅을 누르면 이동
 */
const RADIUS = 56;
const DRAG = 70; // px: 이만큼 끌면 최대 (점프 13 m)
const RING: SkillId[] = ["stamp", "leap", "shout", "whirl"];

function SkillButton({ skill, idx }: { skill: SkillId; idx: number }) {
  const S = SKILLS[skill];
  const level = useDodream((s) => s.level);
  const fury = useDodream((s) => s.fury);
  const cd = useDodream((s) => s.cd[skill] ?? 0);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const locked = level < S.level;
  // 공격 버튼 둘레 사분원 (왼쪽 → 바로 위). 오른쪽 위 미니맵을 가리지 않게
  const ang = Math.PI * (1.0 - idx / 6);
  const style = { right: 64 - Math.cos(ang) * 104 - 32, bottom: 64 + Math.sin(ang) * 104 - 32 };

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
  return (
    <button
      className={`${css.skillBtn} ${locked ? css.slotLocked : ""} ${S.cost > fury && !locked ? css.slotNoFury : ""}`}
      style={style}
      aria-label={S.name}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        setDrag({ x: 0, y: 0 });
        if (skill === "whirl") input.channelDrag = { x: 0, y: 0 };
      }}
      onPointerMove={(e) => {
        if (!origin.current || origin.current.id !== e.pointerId) return;
        const v = vec(e);
        setDrag(v);
        if (skill === "whirl") input.channelDrag = v;
      }}
      onPointerUp={(e) => {
        if (!origin.current) return;
        const v = vec(e);
        origin.current = null;
        setDrag(null);
        if (skill === "whirl") input.channelDrag = null;
        else input.cast = { skill, drag: Math.hypot(v.x, v.y) > 0.15 ? v : null };
      }}
      onPointerCancel={() => {
        origin.current = null;
        setDrag(null);
        if (skill === "whirl") input.channelDrag = null;
      }}
    >
      <span>{locked ? "🔒" : S.icon}</span>
      {cd > 0 && <i className={css.cd} style={{ height: `${(cd / S.cd) * 100}%` }} />}
      {cd > 0 && <b className={css.cdNum}>{Math.ceil(cd)}</b>}
      {drag && Math.hypot(drag.x, drag.y) > 0.15 && <em className={css.aimArrow} style={{ transform: `rotate(${Math.atan2(drag.y, drag.x)}rad)`, width: 30 + Math.hypot(drag.x, drag.y) * 50 }} />}
    </button>
  );
}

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
      <div className={css.actionPad}>
        <button className={css.attackBtn} onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)} onPointerLeave={hold(false)} aria-label="공격">
          💼
        </button>
        {RING.map((k, i) => (
          <SkillButton key={k} skill={k} idx={i} />
        ))}
      </div>
    </>
  );
}
