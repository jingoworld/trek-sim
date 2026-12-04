"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { hillshade } from "../../lookdev/MapHud";
import type { TerrainData } from "../../lookdev/terrainData";
import { alive, guardsLeft, travel, type Waypoint } from "../combat/combat";
import { camState } from "../camera/quarterCamera";
import { game } from "../game";
import { useDodream } from "../store";
import css from "../dodream.module.css";

/**
 * 지도 (디아블로식)
 * - 미니맵: PC 오른쪽 아래 (휴대폰은 공격 버튼 자리라 오른쪽 위), 주인공 둘레 약 170 m
 * - 전체 지도: M · Tab (휴대폰: 미니맵 누르기). 구간 전체, 탈환한 웨이포인트를 눌러 바로 이동
 * - 화면과 같은 방향으로 돌린 지도 (시점이 고정이라 지도 위쪽 = 화면 위쪽), 북쪽 표시
 * - 안개: 지나온 곳 둘레만 밝게 (아직 안 간 곳은 어둡고, 코스는 점선으로만)
 */
const MINI_R = 170; // m
const REVEAL_R = 70; // m
const FOG = "rgba(18, 16, 14, 0.82)";

interface MapImages {
  shade: HTMLCanvasElement;
  fog: HTMLCanvasElement;
  x0: number;
  z0: number;
  wm: number; // 그림 폭 (m)
  hm: number;
  ppm: number; // 그림 픽셀 / m
  done: number; // 안개를 걷어낸 기록 개수
}

/** 화면 위쪽이 카메라 앞쪽이 되도록 지도를 돌리는 각도 */
const mapRot = () => -Math.PI / 2 - Math.atan2(-Math.cos(camState.yaw), -Math.sin(camState.yaw));

function useMapImages(data: TerrainData): MapImages | null {
  return useMemo(() => {
    if (typeof document === "undefined") return null;
    const g = data.near.grid;
    const shade = hillshade(data);
    const wm = (g.width - 1) * g.cell;
    const hm = (g.height - 1) * g.cell;
    const fog = document.createElement("canvas");
    fog.width = shade.width;
    fog.height = shade.height;
    const fx = fog.getContext("2d")!;
    fx.fillStyle = FOG;
    fx.fillRect(0, 0, fog.width, fog.height);
    return { shade, fog, x0: g.x0, z0: g.z0, wm, hm, ppm: shade.width / wm, done: 0 };
  }, [data]);
}

/** 지나온 곳의 안개를 걷어냄 (새 기록만) */
function reveal(img: MapImages) {
  const pts = game.explored;
  if (img.done >= pts.length) return;
  const c = img.fog.getContext("2d")!;
  c.save();
  c.globalCompositeOperation = "destination-out";
  for (; img.done < pts.length; img.done++) {
    const p = pts[img.done];
    const x = (p.x - img.x0) * img.ppm;
    const y = (p.z - img.z0) * img.ppm;
    const r = REVEAL_R * img.ppm;
    const grd = c.createRadialGradient(x, y, r * 0.55, x, y, r);
    grd.addColorStop(0, "rgba(0,0,0,1)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = grd;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

interface View {
  cx: number;
  cz: number;
  radius: number; // 화면 짧은 변 절반에 들어갈 m
  w: number;
  h: number;
  /** 위쪽 제목 자리 (px): 이만큼 비우고 그 아래에 지도를 맞춤 */
  top?: number;
}

/** 월드 → 지도 화면 좌표 (CSS px) */
function project(v: View, x: number, z: number) {
  const s = Math.min(v.w, v.h - (v.top ?? 0)) / 2 / v.radius;
  const r = mapRot();
  const dx = (x - v.cx) * s;
  const dz = (z - v.cz) * s;
  return { x: v.w / 2 + dx * Math.cos(r) - dz * Math.sin(r), y: (v.h + (v.top ?? 0)) / 2 + dx * Math.sin(r) + dz * Math.cos(r) };
}

function drawMap(ctx: CanvasRenderingContext2D, img: MapImages, v: View, full: boolean) {
  const w = game.world;
  const route = game.route;
  if (!w || !route) return;
  const s = Math.min(v.w, v.h - (v.top ?? 0)) / 2 / v.radius;
  ctx.clearRect(0, 0, v.w, v.h);
  ctx.save();
  ctx.translate(v.w / 2, (v.h + (v.top ?? 0)) / 2);
  ctx.rotate(mapRot());
  ctx.scale(s, s);
  ctx.translate(-v.cx, -v.cz);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img.shade, img.x0, img.z0, img.wm, img.hm);
  // 코스 (밝게) → 안개 → 코스 점선 (안 간 곳도 길은 보이게)
  const path = () => {
    ctx.beginPath();
    route.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
  };
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  path();
  ctx.strokeStyle = "#f2a33a";
  ctx.lineWidth = (full ? 3.5 : 4) / s;
  ctx.stroke();
  ctx.drawImage(img.fog, img.x0, img.z0, img.wm, img.hm);
  path();
  ctx.setLineDash([6 / s, 6 / s]);
  ctx.strokeStyle = "rgba(242, 163, 58, 0.55)";
  ctx.lineWidth = 2 / s;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 적 (가까운 것만, 디아블로 미니맵처럼 붉은 점)
  const h = w.hero;
  for (const e of w.enemies) {
    if (!alive(e) || Math.hypot(e.x - h.x, e.z - h.z) > 60) continue;
    const p = project(v, e.x, e.z);
    ctx.fillStyle = "#ff4d4d";
    ctx.beginPath();
    ctx.arc(p.x, p.y, full ? 3 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // 웨이포인트 (미니맵: 아이콘만, 전체 지도는 버튼이 따로 위에 놓임)
  if (!full)
    for (const p of w.waypoints) {
      const q = project(v, p.x, p.z);
      wpIcon(ctx, q.x, q.y, p.active, 6);
    }
  // 주인공: 방향 화살표
  const hp = project(v, h.x, h.z);
  const r = mapRot();
  const hx = Math.sin(h.heading);
  const hz = Math.cos(h.heading);
  const ang = Math.atan2(hx * Math.sin(r) + hz * Math.cos(r), hx * Math.cos(r) - hz * Math.sin(r));
  ctx.save();
  ctx.translate(hp.x, hp.y);
  ctx.rotate(ang);
  const k = full ? 9 : 7;
  ctx.beginPath();
  ctx.moveTo(k, 0);
  ctx.lineTo(-k * 0.7, k * 0.65);
  ctx.lineTo(-k * 0.35, 0);
  ctx.lineTo(-k * 0.7, -k * 0.65);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#1e1b18";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // 북쪽 (월드 -z 가 북쪽)
  const n = project(v, v.cx, v.cz - v.radius * 0.88);
  ctx.font = `bold ${full ? 16 : 11}px system-ui`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f4ecdf";
  ctx.strokeStyle = "#1e1b18";
  ctx.lineWidth = 3;
  ctx.strokeText("N", n.x, n.y);
  ctx.fillText("N", n.x, n.y);
}

function wpIcon(ctx: CanvasRenderingContext2D, x: number, y: number, active: boolean, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = active ? "#5fd0ff" : "#77706a";
  ctx.strokeStyle = "#1e1b18";
  ctx.lineWidth = 2;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.strokeRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

function fitCanvas(c: HTMLCanvasElement) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export default function MapHud({ data, touch }: { data: TerrainData; touch: boolean }) {
  const img = useMapImages(data);
  const mini = useRef<HTMLCanvasElement>(null);
  const big = useRef<HTMLCanvasElement>(null);
  const open = useDodream((s) => s.mapOpen);
  const toggle = useDodream((s) => s.toggleMap);
  const [, force] = useState(0);
  const [wpPos, setWpPos] = useState<{ p: Waypoint; x: number; y: number; guards: number }[]>([]);

  // 구간 전체가 들어가는 전체 지도 범위
  const fullView = useMemo(() => {
    const pts = game.route?.pts ?? [];
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const p of pts) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, radius: (Math.hypot(x1 - x0, z1 - z0) / 2) * 1.15 + 90 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 구간을 만든 뒤 지형 데이터가 들어옴
  }, [data]);

  useEffect(() => {
    if (!img) return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < (open ? 50 : 100)) return;
      last = t;
      const w = game.world;
      if (!w) return;
      reveal(img);
      if (mini.current && !open) {
        const { ctx, w: cw, h: ch } = fitCanvas(mini.current);
        drawMap(ctx, img, { cx: w.hero.x, cz: w.hero.z, radius: MINI_R, w: cw, h: ch }, false);
      }
      if (big.current && open) {
        const { ctx, w: cw, h: ch } = fitCanvas(big.current);
        const v = { ...fullView, w: cw, h: ch, top: 64 };
        drawMap(ctx, img, v, true);
        setWpPos(w.waypoints.map((p) => ({ p, ...project(v, p.x, p.z), guards: guardsLeft(w, p) })));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [img, open, fullView]);

  return (
    <>
      <button className={`${css.minimap} ${touch ? css.minimapTouch : ""}`} onClick={toggle} aria-label="전체 지도 열기 (M)" title="지도 (M · Tab)">
        <canvas ref={mini} />
        <span>지도 {touch ? "" : "M"}</span>
      </button>
      {open && (
        <div className={css.mapFull} onClick={toggle}>
          <canvas ref={big} />
          {wpPos.map(({ p, x, y, guards }, i) => (
            <button
              key={p.id}
              // 이름을 오른쪽·왼쪽 번갈아 (가까운 거점끼리 글자가 겹치지 않게)
              className={`${css.wp} ${p.active ? css.wpOn : ""} ${i % 2 ? css.wpLeft : ""}`}
              style={{ left: x, top: y }}
              onClick={(e) => {
                e.stopPropagation();
                if (game.world && travel(game.world, p.id)) force((n) => n + 1);
              }}
              disabled={!p.active}
              title={p.active ? `${p.name}(으)로 이동` : `아직 탈환하지 못한 거점 — 수비대 ${guards}마리`}
            >
              <i />
              <span>
                <b>{p.name}</b>
                <small>{p.active ? "눌러서 이동" : guards ? `수비대 ${guards}` : "가까이 가면 탈환"}</small>
              </span>
            </button>
          ))}
          <div className={css.mapTitle}>
            <b>북한산 우이동 → 백운대</b>
            <span>◆ 파랑: 탈환한 웨이포인트 (눌러서 이동) · ◆ 회색: 아직 · 빨간 점: 변이 동물 · {touch ? "빈 곳을 눌러 닫기" : "M · Tab · Esc 닫기"}</span>
          </div>
        </div>
      )}
    </>
  );
}
