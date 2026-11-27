"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { PRESETS, VIEW_LABELS, type PresetId, type ViewId } from "./presets";
import CoursePanel from "./CoursePanel";
import Scene from "./Scene";
import { useLookDev } from "./store";
import { loadTerrain, type TerrainData } from "./terrainData";

export default function LookDev() {
  const [data, setData] = useState<TerrainData | null>(null);
  const s = useLookDev();

  useEffect(() => {
    loadTerrain().then(setData);
  }, []);

  return (
    <div className="stage">
      {data ? (
        <Canvas
          shadows="percentage"
          flat
          dpr={[1, 2]}
          gl={{ antialias: false, powerPreference: "high-performance" }}
          camera={{ fov: 45, near: 2, far: 160000, position: [0, 3000, -3000] }}
        >
          <Scene data={data} />
        </Canvas>
      ) : (
        <div className="loading">지형 데이터 불러오는 중…</div>
      )}

      <header className="hud-title">
        <h1>트레치메 디 라바레도</h1>
        <p>룩 개발 장면 · Tre Cime di Lavaredo</p>
      </header>

      {data && <CoursePanel route={data.features.route} />}

      <nav className="hud-panel">
        <div className="row">
          <span className="cap">시간대</span>
          {(Object.keys(PRESETS) as PresetId[]).map((id) => (
            <button key={id} className={s.preset === id ? "on" : ""} onClick={() => s.setPreset(id)}>
              {PRESETS[id].label}
            </button>
          ))}
        </div>
        <div className="row">
          <span className="cap">시점</span>
          {(Object.keys(VIEW_LABELS) as ViewId[]).map((id) => (
            <button key={id} className={s.view === id ? "on" : ""} onClick={() => s.setView(id)}>
              {VIEW_LABELS[id]}
            </button>
          ))}
        </div>
        <div className="row">
          <span className="cap">표시</span>
          <button className={s.labels ? "on" : ""} onClick={s.toggleLabels}>지명</button>
          <button className={s.route ? "on" : ""} onClick={s.toggleRoute}>코스</button>
          <button className={s.outlines ? "on" : ""} onClick={s.toggleOutlines}>외곽선</button>
        </div>
      </nav>

      <footer className="hud-credit">
        지형: Copernicus GLO-30 DEM (© ESA) · 길·건물: © OpenStreetMap 기여자 (Overture Maps) · 드래그로 회전, 휠로 확대
      </footer>
    </div>
  );
}
