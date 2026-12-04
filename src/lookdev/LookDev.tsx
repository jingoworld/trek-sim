"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { formatHour, sunAt, worldHour } from "./worldClock";
import { getRegion } from "./region";
import { CoursePicker, GainsFeed, GearPanel, LevelUpBanner, PlayerBadge, StampBanner, StampBook } from "../game/GameUI";
import CoursePanel from "./CoursePanel";
import { connectable, courseTitle, reverseCourse } from "./courseDir";
import { walkState } from "./walk";
import ContinuePanel from "./ContinuePanel";
import { InteractPanel, InteractPrompt } from "./Interact";
import { AlbumPanel, PhotoOverlay } from "./PhotoUI";
import Scene from "./Scene";
import WalkHud, { GuideToast } from "./WalkHud";
import MobileControls from "./MobileControls";
import MapHud from "./MapHud";
import CamControls from "./CamControls";
import FullscreenButton from "../game/FullscreenButton";
import { useMp } from "../game/multiplayer";
import { TIME_SCALES } from "./store";
import { isTouchDevice } from "./touchInput";
import { useLookDev } from "./store";
import { loadSatellite, loadTerrain, type TerrainData } from "./terrainData";
import { loadAerialIndex } from "./aerial";
import { atmo, setRenderStyle, setShaderOctaves } from "./materials";
import { initRealism } from "./realism";
import { initialStyle, saveStyle, STYLE_LABEL, STYLE_ORDER, STYLE_SPEC, type RenderStyle } from "./style";
import { toonChar } from "../shaders/toonCharacter";
import { setSablePalette } from "../shaders/sableTerrain";
import { initialQuality, QUALITY, QUALITY_ORDER, saveQuality, type Quality } from "./quality";

/** 월드 시계 표시 (실제 6시간 = 게임 하루) */
function WorldClockChip({ offset }: { offset: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const h = worldHour(offset, now);
  const day = sunAt(h).el > -3;
  return (
    <div className="worldclock" title={`월드 시계: 실제 6시간이 게임 속 하루입니다 (${getRegion().seasonNote})`}>
      <span aria-hidden>{day ? "☀" : "☾"}</span> {formatHour(h)}
    </div>
  );
}

export default function LookDev() {
  const s = useLookDev();
  const region = getRegion();
  // 시점 버튼 이름 (좌표는 지형을 읽은 뒤 Scene 이 계산)
  const viewLabels = useMemo(() => {
    const dummy = new Proxy({}, { get: () => ({ x: 0, y: 0, z: 0 }) }) as Record<string, { x: number; y: number; z: number }>;
    return Object.entries(region.views(dummy, () => new THREE.Vector3())).map(([id, v]) => [id, v.label] as const);
  }, [region]);
  const [raw, setData] = useState<TerrainData | null>(null);
  // 지금 걷는 코스를 route 로 고른 데이터 (코스를 바꾸면 화살표·안내판·체크포인트가 그 코스로)
  const data = useMemo<TerrainData | null>(() => {
    if (!raw) return null;
    const c0 = raw.features.courses[s.course] ?? raw.features.courses[getRegion().defaultCourse];
    const c = s.reverse ? reverseCourse(c0) : c0;
    return { ...raw, features: { ...raw.features, route: c, junctions: c.junctions } };
  }, [raw, s.course, s.reverse]);
  const [quality, setQuality] = useState<Quality>(initialQuality);
  const q = QUALITY[quality];
  const [dpr, setDpr] = useState(() => Math.min(q.dprMax, typeof window !== "undefined" ? window.devicePixelRatio : 1));
  const changeQuality = (nq: Quality) => {
    saveQuality(nq);
    setData(null);
    setDpr(Math.min(QUALITY[nq].dprMax, window.devicePixelRatio));
    setQuality(nq);
  };
  const [style, setStyle] = useState<RenderStyle>(initialStyle);
  const [aerialCredit, setAerialCredit] = useState<string | null>(null);
  const changeStyle = (ns: RenderStyle) => {
    saveStyle(ns);
    setData(null);
    setStyle(ns);
  };
  const styleSelect = (
    <label
      className="qsel"
      title="스타일: 애니(평면 색·윤곽 잉크) / 표준(휴대폰 기본) / 실사(위성 사진 색·사실적 구름) / 수채화 / 수묵화 / 민화(청록산수·오방색) / 스케치(연필)"
    >
      스타일
      <select value={style} onChange={(e) => changeStyle(e.target.value as RenderStyle)}>
        {STYLE_ORDER.map((k) => (
          <option key={k} value={k}>
            {STYLE_LABEL[k]}
          </option>
        ))}
      </select>
    </label>
  );
  const [touch] = useState(isTouchDevice);
  const qualitySelect = (
    <label className="qsel" title="화질: 숲(나무)은 상급 이상. 휴대폰은 처음에 하급으로 시작합니다">
      화질
      <select value={quality} onChange={(e) => changeQuality(e.target.value as Quality)}>
        {QUALITY_ORDER.map((k) => (
          <option key={k} value={k}>
            {QUALITY[k].label}
          </option>
        ))}
      </select>
    </label>
  );

  useEffect(() => {
    // 화질에 따라 지형 격자를 솎아서 불러옴 (바뀌면 다시 불러옴)
    let alive = true;
    const spec = QUALITY[quality];
    setShaderOctaves(spec.fbmOctaves);
    // 스타일: 재질을 만들기 전에 (GLSL #define·잉크 색·안개 등)
    setRenderStyle(style);
    const ss = STYLE_SPEC[style];
    toonChar.uInkWidth.value = ss.charInk;
    toonChar.uHullOn.value = ss.charInk > 0 ? 1 : 0;
    toonChar.uInkColorC.value.set(ss.ink);
    atmo.uFogBase.value = getRegion().shader.fogBase;
    setSablePalette(getRegion().shader.palette, getRegion().shader.peakH, getRegion().shader.rockSlope, getRegion().shader.snowLine, getRegion().shader.fogBase);
    // 실사: 위성 색·디테일·구름 텍스처를 재질보다 먼저 준비
    Promise.all([loadTerrain(spec.decimate, spec.heroTerrain), ss.satellite ? loadSatellite() : Promise.resolve(null), ss.satellite ? loadAerialIndex() : Promise.resolve(null)]).then(([d, sat, aer]) => {
      setAerialCredit(aer?.credit ?? null);
      if (!alive) return;
      if (ss.satellite) initRealism(sat);
      setData(d);
    });
    return () => {
      alive = false;
    };
  }, [quality, style]);

  // 패널을 열면 마우스 커서가 보이도록 포인터 잠금 해제
  // 휴대폰 걷기 화면 (v2.38): 계기판을 줄이고 나머지는 ☰ 메뉴로
  const [menu, setMenu] = useState(false);
  const mobileWalk = touch && s.mode === "walk";
  const openPanel = (p: "gear" | "courses" | "album" | "stamps") => {
    if (document.pointerLockElement) document.exitPointerLock();
    s.setPanel(p);
  };

  return (
    <div className={mobileWalk ? "stage mobile-walk" : "stage"}>
      {data ? (
        <Canvas
          key={`${quality}-${style}`}
          shadows="percentage"
          // 실사는 ACES 톤매핑 (후처리 화질에서는 후처리가, 하급은 렌더러가)
          flat={!(style === "real" && !q.postFx)}
          dpr={dpr}
          gl={{ antialias: q.antialias, powerPreference: "high-performance" }}
          camera={{ fov: 45, near: 2, far: 160000, position: [0, 3000, -3000] }}
        >
          {/* 프레임이 계속 떨어질 때만 렌더링 해상도를 한 단계(0.25) 낮춤. 올렸다 내렸다를 반복하면 화면 버퍼를
              다시 잡을 때마다 깜빡이므로, 두 번 오르내리면(flipflops) 낮은 쪽으로 고정하고, 다시 올리지는 않음 */}
          <PerformanceMonitor
            flipflops={2}
            onFallback={() => setDpr(q.dprMin)}
            onDecline={() => setDpr((d) => Math.max(q.dprMin, +(d - 0.25).toFixed(2)))}
          />
          <Scene data={data} q={q} style={style} />
        </Canvas>
      ) : (
        <div className="loading">지형 데이터 불러오는 중…</div>
      )}

      {data && s.mode === "walk" && s.photo && <PhotoOverlay key={s.photo} />}
      {/* 사진 찍기 중에는 화면을 비움 (보상 알림·앨범만 보임) */}
      {!s.photo && (
        <>
          <header className="hud-title">
            <button className="back" onClick={() => s.setScreen("globe")}>← 지구본</button>
            <h1>{s.mode === "walk" ? courseTitle(s.course, s.reverse) : region.title}</h1>
            <p>{region.subtitle}</p>
          </header>

          {data && <CoursePanel route={data.features.route} />}
          {data && s.mode === "walk" && touch && <MobileControls />}
          {data && s.mode === "walk" && <WalkHud route={data.features.route} />}
          {data && s.mode === "walk" && <MapHud data={data} />}
          {data && s.mode !== "walk" && <CamControls />}
          {data && s.mode === "walk" && <InteractPrompt />}
          {data && s.openInteract && <InteractPanel data={data} />}
          {raw && s.mode === "walk" && s.finished && <ContinuePanel data={raw} />}
          <WorldClockChip offset={s.timeOffset} />
          <RegionOnline region={region.id} />
          <GuideToast />
          <PlayerBadge onGear={() => openPanel("gear")} onCourses={() => openPanel("courses")} onStamps={() => openPanel("stamps")} />
          {mobileWalk && (
            <button className="m-menu-btn" onClick={() => setMenu(true)} aria-label="메뉴">
              ☰
            </button>
          )}
          {mobileWalk && menu && (
            <div className="m-menu-backdrop" onClick={() => setMenu(false)}>
              <div className="m-menu" role="dialog" aria-label="메뉴" onClick={(e) => e.stopPropagation()}>
                <header>
                  <b>{courseTitle(s.course, s.reverse)}</b>
                  <button className="x" onClick={() => setMenu(false)} aria-label="닫기">
                    ✕
                  </button>
                </header>
                <div className="m-grid">
                  <button onClick={() => (setMenu(false), openPanel("gear"))}>꾸미기</button>
                  <button onClick={() => (setMenu(false), openPanel("courses"))}>코스</button>
                  <button onClick={() => (setMenu(false), openPanel("stamps"))}>도장</button>
                  <button onClick={() => (setMenu(false), openPanel("album"))}>앨범</button>
                  <button onClick={() => (setMenu(false), s.restart())}>처음부터</button>
                  <button onClick={() => (setMenu(false), s.setMode("free"))}>걷기 끝내기</button>
                  <button onClick={() => (setMenu(false), s.setScreen("globe"))}>지구본</button>
                  <FullscreenButton className="m-fs" />
                </div>
                <p className="m-cap">게임 속도</p>
                <div className="m-row">
                  {TIME_SCALES.map((t) => (
                    <button key={t} className={s.timeScale === t ? "on" : ""} onClick={() => s.setTimeScale(t)}>
                      {t}×
                    </button>
                  ))}
                </div>
                <p className="m-cap">시간</p>
                <div className="m-row">
                  {region.timeJumps.map((t) => (
                    <button key={t.id} onClick={() => s.jumpTo(t.hour)}>
                      {t.label}
                    </button>
                  ))}
                </div>
                <p className="m-cap">표시</p>
                <div className="m-row">
                  <button className={s.labels ? "on" : ""} onClick={s.toggleLabels}>지명</button>
                  <button className={s.route ? "on" : ""} onClick={s.toggleRoute}>이정표</button>
                  <button className={s.xray ? "on" : ""} onClick={s.toggleXray}>투시</button>
                </div>
                <div className="m-row">
                  {qualitySelect}
                  {styleSelect}
                </div>
              </div>
            </div>
          )}
        </>
      )}
      <GainsFeed />
      {style === "sumuk" && (
        // 수묵화 낙관 (붉은 도장, v2.25)
        <div className="seal" aria-hidden>
          <span>진고</span>
          <span>월드</span>
        </div>
      )}
      <LevelUpBanner />
      <StampBanner />
      {s.panel === "gear" && <GearPanel onClose={() => s.setPanel(null)} />}
      {s.panel === "album" && <AlbumPanel onClose={() => s.setPanel(null)} />}
      {s.panel === "stamps" && <StampBook onClose={() => s.setPanel(null)} />}
      {s.panel === "courses" && (
        <CoursePicker
          onClose={() => s.setPanel(null)}
          nearby={raw && s.mode === "walk" ? connectable(raw, walkState.pos, 80) : []}
          onContinue={(id, rev) => {
            s.setPanel(null);
            s.continueCourse(id, rev);
          }}
          onStart={(id, rev) => {
            s.setCourse(id, rev);
            s.setPanel(null);
            if (s.mode === "walk") s.restart();
            else s.setMode("walk");
          }}
        />
      )}

      {!s.photo && (
        <>
          {s.mode === "walk" ? (
            // 걷기 모드: 한 줄로 접어서 캐릭터를 가리지 않게
            <nav className="hud-panel compact">
              <div className="row">
                <button className="on" onClick={() => s.setMode("free")}>걷기 끝내기</button>
                <span className="sep tp" />
                {region.timeJumps.map((t) => (
                  <button key={t.id} className="tp" onClick={() => s.jumpTo(t.hour)}>
                    {t.label}
                  </button>
                ))}
                <span className="sep" />
                <button className={s.labels ? "on" : ""} onClick={s.toggleLabels}>지명</button>
                <button className={s.route ? "on" : ""} onClick={s.toggleRoute}>이정표</button>
                <button className={s.xray ? "on" : ""} onClick={s.toggleXray} title="켜면: 카메라와 캐릭터 사이를 가리는 산·나무·건물을 잘라 내고 그 너머 풍경을 보여 줌 (카메라가 산에 막히지 않음). 끄면: 예전처럼 카메라가 산을 피해 올라감">투시</button>
                <button onClick={() => openPanel("album")}>앨범</button>
                <FullscreenButton className="" label={false} />
                {qualitySelect}
                {styleSelect}
              </div>
            </nav>
          ) : (
            <nav className="hud-panel">
              <div className="row">
                <span className="cap">모드</span>
                <button className="accent" onClick={() => openPanel("courses")}>코스 걷기 시작</button>
              </div>
              <div className="row">
                <span className="cap">시간</span>
                {region.timeJumps.map((t) => (
                  <button key={t.id} onClick={() => s.jumpTo(t.hour)}>
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="row views" title="마우스: 왼쪽 드래그 = 옮기기, 오른쪽·Shift+드래그 = 돌기, 휠 = 가리키는 곳으로 확대, 더블클릭 = 그곳으로 날아가기. 키보드: W A S D·방향키 = 이동, Q E = 회전, PageUp PageDown = 고도, + − = 확대·축소, Shift = 빠르게">
                <span className="cap">시점</span>
                {viewLabels.map(([id, label]) => (
                  <button key={id} className={s.view === id ? "on" : ""} onClick={() => s.setView(id)}>
                    {label}
                  </button>
                ))}
              </div>
              {!isTouchDevice() && (
                <div className="row">
                  <span className="cap">키보드</span>
                  <span style={{ fontSize: 12, opacity: 0.8 }}>드래그 옮기기 · 오른쪽 드래그 돌기 · 휠 확대 · 더블클릭 날아가기 · WASD 이동 · Q E 회전 · PageUp/Down 고도 · + − 확대</span>
                </div>
              )}
              <div className="row">
                <span className="cap">표시</span>
                <button className={s.labels ? "on" : ""} onClick={s.toggleLabels}>지명</button>
                <button className={s.route ? "on" : ""} onClick={s.toggleRoute}>이정표</button>
                {q.postFx && (
                  <button className={s.outlines ? "on" : ""} onClick={s.toggleOutlines}>외곽선</button>
                )}
                <button onClick={() => openPanel("album")}>앨범</button>
                {qualitySelect}
                {styleSelect}
              </div>
            </nav>
          )}

          <footer className="hud-credit">
            지형: {region.terrainCredit}{STYLE_SPEC[style].satellite ? " · 위성: Contains modified Copernicus Sentinel data 2023/2024" : ""}{STYLE_SPEC[style].satellite && aerialCredit ? ` · 항공사진: ${aerialCredit}` : ""} · 길·건물: © OpenStreetMap 기여자 (Overture Maps) · 캐릭터 동작: Quaternius UAL (CC0) · 드래그로 옮기기, 휠로 확대
          </footer>
        </>
      )}
    </div>
  );
}

/** 걷는 중: 이 지역에 지금 몇 명 있는지 (멀티 1단계, v2.38) */
function RegionOnline({ region }: { region: string }) {
  const on = useMp((m) => m.enabled);
  const n = useMp((m) => m.counts[region] ?? 0);
  const near = useMp((m) => m.peerCount);
  if (!on) return null;
  return (
    <div className="mp-chip" title="같은 지역에 들어온 사람은 이름표와 함께 보입니다 (가까운 12명)">
      ● 이 지역 {Math.max(1, n)}명{near ? ` · 근처 ${near}명` : ""}
    </div>
  );
}
