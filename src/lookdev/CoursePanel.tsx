"use client";

import { useMemo } from "react";
import { COURSES } from "../game/catalog";
import { useLookDev } from "./store";
import type { RouteData } from "./terrainData";

const SHORT: Record<string, string> = {
  "Rifugio Auronzo": "아우론초",
  "Rifugio Lavaredo": "라바레도",
  "Forcella Lavaredo": "포르첼라",
  "Rifugio Locatelli": "로카텔리",
  "Malga Langalm": "랑알름",
  "Forcella Col di Mezzo": "콜 디 메초",
  "Cadini Viewpoint": "전망대",
  "Lago di Misurina": "미수리나",
  "Lago d'Antorno": "안토르노",
  "Auronzo di Cadore": "아우론초 마을",
  "Val Marzon": "마르촌 입구",
  "Sentiero Val Marzon": "등산로 시작",
  Rienztal: "리엔츠 계곡",
  Landro: "란드로",
  "Galleria del Paterno": "갤러리",
  "Forcella del Camoscio": "카모시오",
  "Monte Paterno": "정상",
  "Forcella Passaporto": "파사포르토",
};

const W = 300;
const H = 108;
const PAD = { l: 34, r: 8, t: 8, b: 28 };

function fmtHours(h: number) {
  const hh = Math.floor(h);
  const mm = Math.round(((h - hh) * 60) / 5) * 5;
  return mm === 60 ? `${hh + 1}시간` : mm ? `${hh}시간 ${mm}분` : `${hh}시간`;
}

export default function CoursePanel({ route }: { route: RouteData }) {
  const { stats, profile, checkpoints } = route;
  const walking = useLookDev((s) => s.mode === "walk");
  const course = useLookDev((s) => s.course);
  const info = COURSES.find((c) => c.id === course);
  const hudD = useLookDev((s) => s.hud.d);
  const hudY = useLookDev((s) => s.hud.y);
  const geo = useMemo(() => {
    const total = profile[profile.length - 1][0];
    const lo = Math.floor((stats.min - 20) / 50) * 50;
    const hi = Math.ceil((stats.max + 20) / 50) * 50;
    const x = (d: number) => PAD.l + (d / total) * (W - PAD.l - PAD.r);
    const y = (e: number) => PAD.t + (1 - (e - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
    const line = profile.map(([d, e]) => `${x(d).toFixed(1)},${y(e).toFixed(1)}`).join(" ");
    const area = `${x(0)},${y(lo)} ${line} ${x(total)},${y(lo)}`;
    // 체크포인트 이름이 겹치면 두 번째 줄로 내림
    const rows: number[] = [];
    for (let i = 0; i < checkpoints.length; i++) {
      const close = i > 0 && x(checkpoints[i].d) - x(checkpoints[i - 1].d) < 46;
      rows.push(close && rows[i - 1] === 0 ? 1 : 0);
    }
    return { x, y, line, area, lo, hi, rows };
  }, [profile, stats, checkpoints]);

  return (
    <aside className={walking ? "course compact" : "course"}>
      <h2>{info?.name ?? "코스"}</h2>
      <p className="sub">{info ? `${info.nameLocal} · CAI 난이도 ${info.cai}` : ""}</p>
      <dl className="stats">
        <div><dt>거리</dt><dd>{stats.km.toFixed(1)} km</dd></div>
        <div><dt>누적 상승</dt><dd>{stats.ascent} m</dd></div>
        <div><dt>표준 시간</dt><dd>{fmtHours(stats.hours)}</dd></div>
        <div><dt>최고점</dt><dd>{stats.max.toLocaleString()} m</dd></div>
      </dl>
      <svg viewBox={`0 0 ${W} ${H}`} className="profile" role="img" aria-label="코스 고도 단면">
        {[geo.lo, (geo.lo + geo.hi) / 2, geo.hi].map((e) => (
          <g key={e}>
            <line x1={PAD.l} x2={W - PAD.r} y1={geo.y(e)} y2={geo.y(e)} className="grid" />
            <text x={PAD.l - 4} y={geo.y(e) + 3} className="ax" textAnchor="end">{Math.round(e)}</text>
          </g>
        ))}
        <polygon points={geo.area} className="area" />
        <polyline points={geo.line} className="line" />
        {checkpoints.map((c, i) => (
          <g key={c.name}>
            <circle cx={geo.x(c.d)} cy={geo.y(c.y)} r={2.6} className="cp" />
            <line x1={geo.x(c.d)} x2={geo.x(c.d)} y1={H - PAD.b} y2={H - PAD.b + 3 + geo.rows[i] * 10} className="grid" />
            <text x={geo.x(c.d)} y={H - 15 + geo.rows[i] * 11} className="cpl" textAnchor="middle">
              {SHORT[c.name] ?? c.name}
            </text>
          </g>
        ))}
        {walking && (
          <g>
            <line x1={geo.x(hudD)} x2={geo.x(hudD)} y1={PAD.t} y2={H - PAD.b} className="now" />
            <circle cx={geo.x(hudD)} cy={geo.y(hudY)} r={4} className="nowdot" />
          </g>
        )}
      </svg>
      <p className="note">길·산장: OpenStreetMap · 고도: 남티롤 LiDAR · Copernicus DEM · 시간: DIN 33466 기준(휴식 제외)</p>
    </aside>
  );
}
