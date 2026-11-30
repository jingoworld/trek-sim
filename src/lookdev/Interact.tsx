"use client";

import { useMemo } from "react";
import { guideNote } from "./guideNotes";
import { isTouchDevice } from "./touchInput";
import { useLookDev } from "./store";
import type { TerrainData } from "./terrainData";
import { buildRouteModel, timeAt, walkState } from "./walk";

/** 산장 이름 (OSM 이름 → 한국어) */
export const HUT_KO: Record<string, string> = {
  "Rifugio Auronzo": "아우론초 산장",
  "Rifugio Lavaredo": "라바레도 산장",
  "Dreizinnenhütte - Rifugio Antonio Locatelli/Sepp Innerkofler": "로카텔리 산장",
  "Rifugio Locatelli - Bivouac": "로카텔리 산장 비박 산장",
  Langalm: "말가 랑알름",
  "Büllelejochhütte - Rifugio Pian di Cengia": "피안 디 첸자 산장",
  "Rifugio Fonda Savio": "폰다 사비오 산장",
  "Malga Rin Bianco": "말가 린 비앙코",
};

/** 들어갈 수 있는 산장인가 */
export const isHut = (name: string | null, kind: string) =>
  !!name && (kind === "hut" || kind === "cabin" || /rifugio|malga|hütte|hutte|langalm/i.test(name));

const fmtMin = (sec: number) => {
  const m = Math.max(1, Math.round(sec / 60 / 5) * 5);
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60 ? `${m % 60}분` : ""}` : `${m}분`;
};

/** 원신처럼 가까이 가면 오른쪽에 뜨는 상호작용 버튼 */
export function InteractPrompt() {
  const list = useLookDev((s) => s.interact);
  const open = useLookDev((s) => s.openInteract);
  const setOpen = useLookDev((s) => s.setOpenInteract);
  if (!list.length || open) return null;
  const touch = isTouchDevice();
  return (
    <div className="interact-list">
      {list.map((it, i) => (
        <button
          key={it.key}
          className={`interact-prompt${it.kind === "photo" ? " photo" : ""}`}
          onClick={() => (it.kind === "photo" ? useLookDev.getState().setPhoto(it.spot!) : setOpen(it))}
        >
          {!touch && i === 0 && <kbd>F</kbd>}
          {it.kind === "sign" ? "이정표 보기" : it.kind === "photo" ? `사진 찍기 · ${it.label}` : `${it.label} 들어가기`}
        </button>
      ))}
    </div>
  );
}

export function InteractPanel({ data }: { data: TerrainData }) {
  const it = useLookDev((s) => s.openInteract);
  const course = useLookDev((s) => s.course);
  const close = () => useLookDev.getState().setOpenInteract(null);
  const route = data.features.route;
  const model = useMemo(() => buildRouteModel(route), [route]);
  if (!it) return null;

  if (it.kind === "hut") {
    return (
      <div className="modal" role="dialog" aria-label={it.label} onClick={close}>
        <div className="sheet hut" onClick={(e) => e.stopPropagation()}>
          <header>
            <h2>{it.label}</h2>
            <button className="x" onClick={close} aria-label="닫기">✕</button>
          </header>
          <div className="hut-door" aria-hidden>🚪</div>
          <p className="soon-big">산장 내부는 준비 중입니다</p>
          <p className="hint">앞으로 산장 안에서 휴식·식사·숙박을 하고, 산장지기에게 길 정보를 들을 수 있게 됩니다.</p>
          <button className="go-wide" onClick={close}>밖으로 나가기</button>
        </div>
      </div>
    );
  }

  // 이정표: 현재 위치에서 코스를 따라 앞쪽 지점들까지 거리·예상 시간 (휴식 제외, 표준 보행 속도)
  const d = walkState.d;
  const t0 = timeAt(model, d);
  const ahead = route.checkpoints
    .map((c, i) => ({ ...c, i }))
    .filter((c) => c.d > d + 15)
    .slice(0, 3);
  const finish = { name: route.checkpoints[0].name, d: model.total };
  // 일주·왕복 코스만 출발점이 곧 도착점 (편도 코스는 마지막 체크포인트가 도착점)
  const returnsToStart = route.checkpoints[route.checkpoints.length - 1].d < model.total - 50;
  const rows = [...ahead, ...(ahead.length < 3 && returnsToStart ? [{ ...finish, i: -1 }] : [])];
  const behind = [...route.checkpoints].reverse().find((c) => c.d < d - 15);
  const j = it.junction !== undefined ? data.features.junctions[it.junction] : null;

  return (
    <div className="modal" role="dialog" aria-label="이정표" onClick={close}>
      <div className="sheet sign" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{j ? "갈림길 이정표" : "이정표"}</h2>
          <button className="x" onClick={close} aria-label="닫기">✕</button>
        </header>
        <p className="record">{it.label}</p>
        <div className="board route">
          <div className="tip">코스 ▶</div>
          <ul>
            {rows.map((c) => (
              <li key={c.name + c.d}>
                <span className="nm">
                  {c.i === -1 ? `${guideNote(course, c.name).title.split(" · ")[0]} (도착)` : guideNote(course, c.name).title}
                </span>
                <span className="dist">{((c.d - d) / 1000).toFixed(1)} km</span>
                <span className="time">{fmtMin(timeAt(model, c.d) - t0)}</span>
              </li>
            ))}
          </ul>
        </div>
        {behind && (
          <div className="board back">
            <div className="tip">◀ 왔던 길</div>
            <ul>
              <li>
                <span className="nm">{guideNote(course, behind.name).title}</span>
                <span className="dist">{((d - behind.d) / 1000).toFixed(1)} km</span>
                <span className="time">{fmtMin(t0 - timeAt(model, behind.d))}</span>
              </li>
            </ul>
          </div>
        )}
        {j && (
          <div className="board other">
            <div className="tip">다른 길</div>
            <p>
              {j.branches.length}갈래의 다른 등산로가 갈라집니다. 코스가 아니니 빨강·흰색 안내판과 초록 화살표를 따라가세요.
            </p>
          </div>
        )}
        <p className="hint">예상 시간은 표준 보행 속도 기준이며 휴식은 포함하지 않습니다.</p>
      </div>
    </div>
  );
}
