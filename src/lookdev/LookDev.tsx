"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { PRESETS, VIEW_LABELS, type PresetId, type ViewId } from "./presets";
import { CoursePicker, GainsFeed, GearPanel, LevelUpBanner, PlayerBadge } from "../game/GameUI";
import CoursePanel from "./CoursePanel";
import Scene from "./Scene";
import WalkHud, { GuideToast } from "./WalkHud";
import MobileControls from "./MobileControls";
import { isTouchDevice } from "./touchInput";
import { useLookDev } from "./store";
import { loadTerrain, type TerrainData } from "./terrainData";

export default function LookDev() {
  const [data, setData] = useState<TerrainData | null>(null);
  const [touch] = useState(isTouchDevice);
  const s = useLookDev();

  useEffect(() => {
    loadTerrain().then(setData);
  }, []);

  // 패널을 열면 마우스 커서가 보이도록 포인터 잠금 해제
  const openPanel = (p: "gear" | "courses") => {
    if (document.pointerLockElement) document.exitPointerLock();
    s.setPanel(p);
  };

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
        <button className="back" onClick={() => s.setScreen("globe")}>← 지구본</button>
        <h1>트레치메 디 라바레도</h1>
        <p>돌로미티 · Tre Cime di Lavaredo</p>
      </header>

      {data && <CoursePanel route={data.features.route} />}
      {data && s.mode === "walk" && touch && <MobileControls />}
      {data && s.mode === "walk" && <WalkHud route={data.features.route} />}
      <GuideToast />
      <PlayerBadge onGear={() => openPanel("gear")} onCourses={() => openPanel("courses")} />
      <GainsFeed />
      <LevelUpBanner />
      {s.panel === "gear" && <GearPanel onClose={() => s.setPanel(null)} />}
      {s.panel === "courses" && (
        <CoursePicker
          onClose={() => s.setPanel(null)}
          onStart={() => {
            s.setPanel(null);
            if (s.mode === "walk") s.restart();
            else s.setMode("walk");
          }}
        />
      )}

      {s.mode === "walk" ? (
        // 걷기 모드: 한 줄로 접어서 캐릭터를 가리지 않게
        <nav className="hud-panel compact">
          <div className="row">
            <button className="on" onClick={() => s.setMode("free")}>걷기 끝내기</button>
            <span className="sep tp" />
            {(Object.keys(PRESETS) as PresetId[]).map((id) => (
              <button key={id} className={s.preset === id ? "on tp" : "tp"} onClick={() => s.setPreset(id)}>
                {PRESETS[id].label}
              </button>
            ))}
            <span className="sep" />
            <button className={s.labels ? "on" : ""} onClick={s.toggleLabels}>지명</button>
            <button className={s.route ? "on" : ""} onClick={s.toggleRoute}>이정표</button>
          </div>
        </nav>
      ) : (
        <nav className="hud-panel">
          <div className="row">
            <span className="cap">모드</span>
            <button className="accent" onClick={() => openPanel("courses")}>코스 걷기 시작</button>
          </div>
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
            <button className={s.route ? "on" : ""} onClick={s.toggleRoute}>이정표</button>
            <button className={s.outlines ? "on" : ""} onClick={s.toggleOutlines}>외곽선</button>
          </div>
        </nav>
      )}

      <footer className="hud-credit">
        지형: Copernicus GLO-30 DEM (© ESA) · 길·건물: © OpenStreetMap 기여자 (Overture Maps) · 드래그로 회전, 휠로 확대
      </footer>
    </div>
  );
}
