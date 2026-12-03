"use client";

import { useEffect, useRef, useState } from "react";
import { GLIDE_LEVEL, levelFromXp, useProfile } from "../game/profile";
import { canUseAuto, useLookDev } from "./store";
import { MOUNTS, mountOf } from "../animation/mount";
import { touchInput } from "./touchInput";

/**
 * 모바일 조작 (떠오르는 조이스틱 + 오른쪽 시점)
 * - 화면 왼쪽 절반: 짚은 자리에 떠오르는 가상 조이스틱 (살짝 = 걷기, 끝까지 = 보통 속도)
 * - 화면 오른쪽 절반: 드래그로 시점 회전
 * - 두 손가락: 확대·축소
 * - 오른쪽 아래 둥근 버튼: 걷기/빨리 걷기 전환(한 번 누르면 바뀜), 자동 걷기
 */
const RADIUS = 56; // px, 조이스틱 반경

export default function MobileControls() {
  const layer = useRef<HTMLDivElement>(null);
  const [stick, setStick] = useState<{ ox: number; oy: number; kx: number; ky: number } | null>(null);
  const playing = useLookDev((s) => s.playing);
  const setPlaying = useLookDev((s) => s.setPlaying);
  const level = useProfile((p) => levelFromXp(p.xp));
  const run = useLookDev((s) => s.run);
  const toggleRun = useLookDev((s) => s.toggleRun);
  const fpvActive = useLookDev((s) => s.fpvActive);
  const toggleFpv = useLookDev((s) => s.toggleFpv);
  const [portrait, setPortrait] = useState(false);

  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    let stickId: number | null = null;
    let origin = { x: 0, y: 0 };
    const look = new Map<number, { x: number; y: number }>();
    let pinch = 0;

    const pinchDist = () => {
      const p = [...look.values()];
      return p.length >= 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    };

    const start = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < window.innerWidth * 0.45 && stickId === null) {
          stickId = t.identifier;
          origin = { x: t.clientX, y: t.clientY };
          setStick({ ox: t.clientX, oy: t.clientY, kx: 0, ky: 0 });
          // 조이스틱을 쓰면 자동 걷기는 꺼짐
          if (useLookDev.getState().playing) useLookDev.getState().setPlaying(false);
        } else {
          look.set(t.identifier, { x: t.clientX, y: t.clientY });
          pinch = pinchDist();
        }
      }
    };
    const move = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) {
          let dx = t.clientX - origin.x;
          let dy = t.clientY - origin.y;
          const d = Math.hypot(dx, dy);
          if (d > RADIUS) {
            dx = (dx / d) * RADIUS;
            dy = (dy / d) * RADIUS;
          }
          touchInput.x = dx / RADIUS;
          touchInput.y = dy / RADIUS;
          setStick({ ox: origin.x, oy: origin.y, kx: dx, ky: dy });
        } else if (look.has(t.identifier)) {
          const prev = look.get(t.identifier)!;
          if (look.size === 1) {
            // v2.20 미세 조정: 손가락을 천천히 움직이면 회전이 작게(최소 30%), 빨리 밀면 그대로 → 조금씩 맞추기 쉬움
            const ddx = t.clientX - prev.x;
            const ddy = t.clientY - prev.y;
            const gain = 0.75 * Math.min(1, Math.max(0.3, Math.hypot(ddx, ddy) / 14));
            touchInput.camDx += ddx * gain;
            touchInput.camDy += ddy * gain;
          }
          look.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
      }
      if (look.size >= 2) {
        const d = pinchDist();
        // v2.29: 손가락 사이 거리 비율 그대로 (벌린 만큼 가까이) — 예전 픽셀×상수 방식은 느리고 화면 크기마다 달랐음
        if (pinch > 0 && d > 0) touchInput.zoomMul *= Math.pow(pinch / d, 1.25);
        pinch = d;
      }
    };
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) {
          stickId = null;
          touchInput.x = 0;
          touchInput.y = 0;
          setStick(null);
        }
        look.delete(t.identifier);
      }
      pinch = pinchDist();
    };
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    const orient = () => setPortrait(window.innerHeight > window.innerWidth);
    orient();
    window.addEventListener("resize", orient);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      window.removeEventListener("resize", orient);
      touchInput.x = touchInput.y = 0;
      touchInput.sprint = false;
    };
  }, []);

  const autoOk = canUseAuto(level);
  const mount = useLookDev((s) => s.mount);


  return (
    <>
      <div ref={layer} className="touch-layer" />
      {stick && (
        <div className="joy" style={{ left: stick.ox, top: stick.oy }}>
          <div className="knob" style={{ transform: `translate(${stick.kx}px, ${stick.ky}px)` }} />
        </div>
      )}
      <div className="touch-btns">
        <button className={run ? "tb on" : "tb"} onClick={toggleRun} aria-label="걷기/빨리 걷기 전환">
          {run ? "빨리" : "걷기"}
        </button>
        {level >= MOUNTS[0].level && (
          <button className={mount ? "tb small on" : "tb small"} onClick={() => (touchInput.mount = true)} aria-label="탈것 타기·바꾸기·내리기">
            {mount ? (mountOf(mount)?.name ?? "탈것") : "탈것"}
          </button>
        )}
        {mount === "eagle" && (
          <>
            <button className="tb small" onPointerDown={() => (touchInput.lift = 1)} onPointerUp={() => (touchInput.lift = 0)} onPointerLeave={() => (touchInput.lift = 0)} aria-label="올라가기">▲</button>
            <button className="tb small" onPointerDown={() => (touchInput.lift = -1)} onPointerUp={() => (touchInput.lift = 0)} onPointerLeave={() => (touchInput.lift = 0)} aria-label="내려가기">▼</button>
          </>
        )}
        {level >= GLIDE_LEVEL && (
          <button className="tb small" onClick={() => (touchInput.glide = true)} aria-label="패러글라이딩 이륙">
            활공
          </button>
        )}
        <button className={fpvActive ? "tb small on" : "tb small"} onClick={toggleFpv} aria-label="1인칭 시점">
          1인칭
        </button>
        <button
          className={playing ? "tb small on" : "tb small"}
          disabled={!autoOk}
          onClick={() => setPlaying(!playing)}
          aria-label="자동 걷기"
        >
          {autoOk ? "자동" : "🔒"}
        </button>
      </div>
      {portrait && <div className="rotate-hint">가로로 돌리면 더 넓게 볼 수 있어요</div>}
    </>
  );
}
