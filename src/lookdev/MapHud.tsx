"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useProfile } from "../game/profile";
import { koreaAudio } from "./korea/koreaAudio";
import { koreaState, SURFACE_KO } from "./korea/koreaData";
import { getRegion, shortName } from "./region";
import { useLookDev } from "./store";
import type { TerrainData } from "./terrainData";
import { fastTravelTo, walkState } from "./walk";

/**
 * 미니맵 · 전체 지도 · 빠른 이동 (v2.39, 모든 지역)
 * - 오른쪽 아래 작은 지도: 캐릭터 둘레 약 700 m, 북쪽 위. 지형 음영 + 모든 등산로(옅게) + 지금 코스(주황) + 체크포인트 + 내 위치·방향
 * - 누르면(또는 M 키) 전체 지도: 코스 전체, 체크포인트(다녀온 곳 초록), 비법정 탐방로(빨간 점선), 시냇물
 * - 다녀온 웨이포인트(profile.visited, 클라우드 저장)는 지도에서 눌러 바로 그곳으로 빠른 이동
 * - 한국 지역: 노면 표시와 소리 켜기/끄기 (소리는 첫 터치·클릭 뒤 시작)
 */

const MINI_R = 700; // m

export function hillshade(data: TerrainData) {
  const { grid, h } = data.near;
  const W = 720;
  const H = Math.round((W * grid.height) / grid.width);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  const img = x.createImageData(W, H);
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < h.length; i += 7) {
    lo = Math.min(lo, h[i]);
    hi = Math.max(hi, h[i]);
  }
  const at = (u: number, v: number) => {
    const cc = Math.min(grid.width - 1, Math.max(0, Math.round(u)));
    const rr = Math.min(grid.height - 1, Math.max(0, Math.round(v)));
    return h[rr * grid.width + cc];
  };
  const sx = grid.width / W;
  const sy = grid.height / H;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const u = i * sx;
      const v = j * sy;
      const e = at(u, v);
      const dx = (at(u + sx, v) - at(u - sx, v)) / (2 * sx * grid.cell);
      const dz = (at(u, v + sy) - at(u, v - sy)) / (2 * sy * grid.cell);
      // 북서쪽에서 비친 음영
      const shade = Math.max(0, Math.min(1, 0.72 - (dx * 0.7 + dz * 0.7) * 0.9));
      const t = (e - lo) / Math.max(1, hi - lo);
      const r = 120 + t * 90;
      const g = 140 + t * 70;
      const b = 105 + t * 80;
      const o = (j * W + i) * 4;
      img.data[o] = r * shade;
      img.data[o + 1] = g * shade;
      img.data[o + 2] = b * shade;
      img.data[o + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  return c;
}

export default function MapHud({ data }: { data: TerrainData }) {
  const mini = useRef<HTMLCanvasElement>(null);
  const big = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  const [surf, setSurf] = useState("");
  const [sound, setSound] = useState(koreaAudio.enabled);
  const course = useLookDev((s) => s.course);
  const visited = useProfile((p) => p.visited?.[course]);
  const korea = !!getRegion().korea;
  const shade = useMemo(() => (typeof document === "undefined" ? null : hillshade(data)), [data]);
  const route = data.features.route;

  // 첫 사용자 입력 때 소리 시작 (휴대폰 자동 재생 정책)
  useEffect(() => {
    if (!korea) return;
    const go = () => koreaAudio.unlock();
    const off = koreaAudio.onChange(() => setSound(koreaAudio.enabled));
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    window.addEventListener("touchstart", go);
    return () => {
      off();
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
      window.removeEventListener("touchstart", go);
    };
  }, [korea]);

  // M 키: 전체 지도
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === "KeyM" && !(e.target instanceof HTMLInputElement)) setOpen((o) => !o);
      if (e.code === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  /** 그리기: (cx, cz) 중심, 반경 R m 를 캔버스에 */
  const draw = (cv: HTMLCanvasElement, cx: number, cz: number, R: number, full: boolean) => {
    const ctx = cv.getContext("2d");
    if (!ctx || !shade) return;
    const W = cv.width;
    const H = cv.height;
    const g = data.near.grid;
    const s = Math.min(W, H) / (2 * R); // px per m
    const X = (x: number) => W / 2 + (x - cx) * s;
    const Z = (z: number) => H / 2 + (z - cz) * s;
    ctx.fillStyle = "#2b3328";
    ctx.fillRect(0, 0, W, H);
    // 지형 음영
    const mw = (g.width - 1) * g.cell;
    const mh = (g.height - 1) * g.cell;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(shade, X(g.x0), Z(g.z0), mw * s, mh * s);
    ctx.globalAlpha = 1;
    const line = (pts: ArrayLike<number>[], stride: number, color: string, w: number, dash?: number[]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.setLineDash(dash ?? []);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += stride) {
        const p = pts[i];
        const x = X(p[0]);
        const z = Z(p.length > 2 ? p[2] : p[1]);
        if (i === 0) ctx.moveTo(x, z);
        else ctx.lineTo(x, z);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const k = koreaState.data;
    if (k && korea) {
      for (const st of k.streams) line(st, 1, "rgba(110,170,220,.9)", full ? 1.6 : 1.4);
      for (const u of k.unofficial) line(u.pts, 1, "rgba(220,60,50,.95)", 1.5, [4, 3]);
    }
    for (const c of Object.values(data.features.courses)) if (c.points !== route.points) line(c.points, 2, "rgba(255,240,210,.55)", 1.5);
    line(route.points, 1, "rgba(30,20,10,.6)", full ? 5 : 4.5);
    line(route.points, 1, "#ff9a3c", full ? 3 : 2.6);
    // 체크포인트
    const pts = route.points;
    const vis = new Set(useProfile.getState().visited?.[course] ?? []);
    route.checkpoints.forEach((c) => {
      // 거리 d 에 해당하는 점
      let acc = 0;
      let px = pts[0][0];
      let pz = pts[0][2];
      for (let i = 1; i < pts.length; i++) {
        const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
        if (acc + seg >= c.d) {
          const t = seg > 0 ? (c.d - acc) / seg : 0;
          px = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t;
          pz = pts[i - 1][2] + (pts[i][2] - pts[i - 1][2]) * t;
          break;
        }
        acc += seg;
        px = pts[i][0];
        pz = pts[i][2];
      }
      ctx.beginPath();
      ctx.arc(X(px), Z(pz), full ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = vis.has(c.name) ? "#4fc36a" : "#f3efe6";
      ctx.fill();
      ctx.strokeStyle = "#1e1b18";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (full) {
        ctx.font = "bold 13px sans-serif";
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "rgba(0,0,0,.7)";
        ctx.lineWidth = 3;
        const label = shortName(c.name);
        ctx.strokeText(label, X(px) + 9, Z(pz) + 4);
        ctx.fillText(label, X(px) + 9, Z(pz) + 4);
      }
    });
    // 내 위치
    const st = useLookDev.getState();
    if (st.mode === "walk") {
      const p = walkState.pos;
      const hx = Math.sin(walkState.heading);
      const hz = Math.cos(walkState.heading);
      const x = X(p.x);
      const z = Z(p.z);
      const r = full ? 10 : 8;
      ctx.beginPath();
      ctx.moveTo(x + hx * r, z + hz * r);
      ctx.lineTo(x - hz * r * 0.55 - hx * r * 0.5, z + hx * r * 0.55 - hz * r * 0.5);
      ctx.lineTo(x + hz * r * 0.55 - hx * r * 0.5, z - hx * r * 0.55 - hz * r * 0.5);
      ctx.closePath();
      ctx.fillStyle = "#3aa0ff";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (!full) {
      // 북쪽 표시
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("N", W / 2 - 4, 12);
    }
  };

  // 5 Hz 로 다시 그림
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 200) return;
      last = t;
      const p = walkState.pos;
      if (mini.current) draw(mini.current, p.x, p.z, MINI_R, false);
      if (open && big.current) {
        // 코스 전체가 들어가게
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const q of route.points) {
          x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]);
        }
        const R = Math.max(x1 - x0, z1 - z0) * 0.62 + 250;
        draw(big.current, (x0 + x1) / 2, (z0 + z1) / 2, R, true);
      }
      if (korea) setSurf(useLookDev.getState().hud.offRoute < 4 ? SURFACE_KO[koreaState.surface] : "");
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, data, course, shade]);

  const travel = (i: number) => {
    const c = route.checkpoints[i];
    fastTravelTo(c.d, i);
    const st = useLookDev.getState();
    st.setMount(null);
    st.resume();
    st.showToast({ title: `빠른 이동: ${shortName(c.name)}`, note: "다녀온 웨이포인트로 이동했습니다. 빠른 이동한 구간은 걸은 거리·보상에 들어가지 않습니다." });
    setOpen(false);
  };

  return (
    <>
      <div className="minimap" onClick={() => setOpen(true)} role="button" aria-label="전체 지도 열기 (M)" title="전체 지도 (M)">
        <canvas ref={mini} width={180} height={180} />
        {korea && surf && <span className="mm-surf">{surf}</span>}
      </div>
      {korea && (
        <button
          className={`sound-btn ${sound ? "on" : ""}`}
          onClick={() => koreaAudio.setEnabled(!koreaAudio.enabled)}
          aria-label={sound ? "소리 끄기" : "소리 켜기"}
          title="자연의 소리 (시냇물·새·나뭇잎·발소리)"
        >
          {sound ? "🔊" : "🔇"}
        </button>
      )}
      {open && (
        <div className="bigmap-backdrop" onClick={() => setOpen(false)}>
          <div className="bigmap" role="dialog" aria-label="전체 지도" onClick={(e) => e.stopPropagation()}>
            <header>
              <b>전체 지도</b>
              <span className="legend">
                <i className="lg-route" />코스 <i className="lg-cp" />다녀온 곳 {korea && (<><i className="lg-un" />비법정 탐방로(출입금지) <i className="lg-st" />시냇물</>)}
              </span>
              <button className="x" onClick={() => setOpen(false)} aria-label="닫기">✕</button>
            </header>
            <canvas ref={big} width={720} height={560} />
            <div className="wp-list">
              <p>웨이포인트 — 다녀온 곳은 눌러서 바로 이동할 수 있어요</p>
              {route.checkpoints.map((c, i) => {
                // 도착점(편도의 끝)은 완주 판정이 있어 빠른 이동 대신 걸어서
                const end = i === route.checkpoints.length - 1 && c.d > route.profile[route.profile.length - 1][0] - 50;
                const ok = !end && visited?.includes(c.name) && useLookDev.getState().mode === "walk";
                return (
                  <button key={`${c.name}-${i}`} disabled={!ok} className={ok ? "ok" : ""} onClick={() => travel(i)}>
                    {ok ? "➜ " : end ? "🏁 " : "🔒 "}
                    {shortName(c.name)} <small>{Math.round(c.y)} m · {(c.d / 1000).toFixed(2)} km</small>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
