"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { setRegionConfig, getRegion } from "../lookdev/region";
import { loadTerrain, type TerrainData } from "../lookdev/terrainData";
import { atmo, setRenderStyle, setShaderOctaves } from "../lookdev/materials";
import { STYLE_SPEC, type RenderStyle } from "../lookdev/style";
import { QUALITY, type Quality } from "../lookdev/quality";
import { isTouchDevice } from "../lookdev/touchInput";
import { useLookDev } from "../lookdev/store";
import { toonChar } from "../shaders/toonCharacter";
import { setSablePalette } from "../shaders/sableTerrain";
import { ACT1 } from "./acts";
import { CLASS_SKILLS, TEST_MODE } from "./skills";
import { refreshHero } from "./combat/combat";
import { buildSection, game, repopulate, spawnNearHero } from "./game";
import { saveCfg, TEST_CFG } from "./test/testConfig";
import { QUARTER, camState } from "./camera/quarterCamera";
import { bindKeyboard, input } from "./input";
import { useDodream } from "./store";
import MapHud from "./ui/MapHud";
import DodreamScene from "./DodreamScene";
import Hud from "./ui/Hud";
import TouchControls from "./ui/TouchControls";
import SkillWindow from "./ui/SkillWindow";
import TestPanel from "./ui/TestPanel";
import InventoryWindow from "./ui/InventoryWindow";
import CharacterSelect from "./ui/CharacterSelect";
import { play, useAccount } from "./save/account";
import { beginSession, saveNow } from "./save/autosave";
import css from "./dodream.module.css";

/**
 * 두드림 온라인 (부제: 트레일 탈환)
 * 접속 → 캐릭터 선택(슬롯 3개, M1) → 액트 1 · 1-1 북한산 우이동 → 백운대 구간.
 * 진고월드 본편과 게임 내용(캐릭터·레벨·저장)은 완전히 분리, 지형 엔진과 로그인 계정만 공유.
 */
const SECTION = ACT1.sections[0];

// 개발용(?dev): 자동 테스트·콘솔에서 게임 상태와 입력을 만질 수 있게
if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("dev")) Object.assign(globalThis, { __dd: game, __ddInput: input, __ddSkills: CLASS_SKILLS, __ddRefresh: refreshHero, __ddTest: { spawnNearHero, repopulate, cfg: TEST_CFG, save: saveCfg } });

function devParam(k: string) {
  const p = new URLSearchParams(window.location.search);
  return p.has("dev") ? p.get(k) : null;
}

export default function DodreamApp() {
  const [touch] = useState(isTouchDevice);
  // 화질·스타일: 본편 설정을 읽지 않고 기기 기준 (휴대폰 하급·표준, PC 상급·애니)
  // (?dev&q=low&style=lite 로 바꿔 볼 수 있음 — 자동 테스트용)
  const [quality] = useState<Quality>(() => (devParam("q") as Quality) ?? (isTouchDevice() ? "low" : "high"));
  const [style] = useState<RenderStyle>(() => (devParam("style") as RenderStyle) ?? (isTouchDevice() ? "lite" : "sable"));
  const q = QUALITY[quality];
  const [data, setData] = useState<TerrainData | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const playing = useAccount((s) => s.playing);
  /** 지금 세계를 만든 캐릭터 (지형과 캐릭터가 다 준비돼야 게임 화면) */
  const [builtFor, setBuiltFor] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setRegionConfig(SECTION.regionId);
    setShaderOctaves(q.fbmOctaves);
    setRenderStyle(style);
    const ss = STYLE_SPEC[style];
    toonChar.uInkWidth.value = ss.charInk;
    toonChar.uHullOn.value = ss.charInk > 0 ? 1 : 0;
    toonChar.uInkColorC.value.set(ss.ink);
    const r = getRegion();
    atmo.uFogBase.value = r.shader.fogBase;
    setSablePalette(r.shader.palette, r.shader.peakH, r.shader.rockSlope, r.shader.snowLine, r.shader.fogBase);
    // M0: 늘 맑은 오전 (월드 시계는 본편과 같은 '실제 6시간 = 하루' — 밤 전투는 나중에)
    useLookDev.getState().jumpTo(10);
    loadTerrain(q.decimate, q.heroTerrain).then((raw) => {
      if (!alive) return;
      const course = raw.features.courses[SECTION.courseId];
      const d: TerrainData = { ...raw, features: { ...raw.features, route: course, junctions: course.junctions } };
      setData(d);
    });
    return () => {
      alive = false;
    };
  }, [q, style]);

  // 캐릭터로 들어가기: 그 캐릭터의 저장(경험치·웨이포인트)으로 구간을 만듦
  useEffect(() => {
    if (!data || !playing) return;
    buildSection(data, SECTION, playing.cls, playing.state);
    beginSession(playing.state);
    // 디아블로처럼 시점 고정: 코스 전체(시작 → 정상) 방향이 화면 위쪽이 되게
    const pts = game.route!.pts;
    const a = pts[0];
    const b = pts[pts.length - 1];
    camState.yaw = camState.yawWant = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI;
    camState.snapped = false;
    useDodream.getState().set({ dead: false, sectionClear: false, mapOpen: false, skillsOpen: false, invOpen: false, toast: null, target: null });
    // 세계를 다 만든 다음 프레임에 게임 화면으로 (렌더 중 상태 연쇄 변경 피함)
    const raf = requestAnimationFrame(() => setBuiltFor(playing.id));
    // 창을 닫거나 다른 앱으로 갈 때 저장
    const hide = () => {
      if (document.visibilityState === "hidden") void saveNow();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
      void saveNow();
      game.world = null;
    };
  }, [data, playing]);

  // 키보드: 게임 중에만 (캐릭터 선택 화면에서 누른 숫자키가 게임에 남지 않게)
  const inGame = !!playing;
  useEffect(() => {
    if (!inGame) return;
    input.cast = null;
    input.attack = false;
    input.keys.clear();
    const S = useDodream.getState;
    return bindKeyboard({
      map: () => !S().dead && S().toggleMap(),
      esc: () => S().set({ mapOpen: false, skillsOpen: false, invOpen: false }),
      skills: () => !S().dead && S().set({ skillsOpen: !S().skillsOpen, mapOpen: false }),
      inventory: () => !S().dead && S().set({ invOpen: !S().invOpen, mapOpen: false }),
    });
  }, [inGame]);

  // 캔버스 위 마우스·손가락 (조이스틱·버튼은 TouchControls 가 따로)
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const setPos = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      input.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      input.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    };
    const down = (e: PointerEvent) => {
      if (e.target !== el.querySelector("canvas")) return;
      setPos(e);
      if (e.button === 2) {
        // 우클릭: 단축 칸 0 의 스킬 (커서 쪽)
        input.pointer.rdown = true;
        input.pointer.rpressed = true;
        return;
      }
      input.pointer.down = true;
      input.pointer.pressed = true;
    };
    const move = (e: PointerEvent) => {
      setPos(e);
      input.pointer.inside = e.target === el.querySelector("canvas");
    };
    const up = (e: PointerEvent) => {
      if (e.button === 2) input.pointer.rdown = false;
      else input.pointer.down = false;
    };
    const wheel = (e: WheelEvent) => {
      input.zoom += e.deltaY;
      e.preventDefault();
    };
    const ctx = (e: MouseEvent) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", ctx);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", ctx);
    };
  }, [inGame]);

  const ready = !!data && !!playing && builtFor === playing.id;
  if (!playing) return <CharacterSelect />;

  return (
    <div className={css.stage} ref={stage}>
      {ready ? (
        <Canvas
          shadows="percentage"
          flat
          dpr={[1, q.dprMax]}
          gl={{ antialias: q.antialias, powerPreference: "high-performance" }}
          camera={{ fov: QUARTER.fov, near: 0.5, far: 60000, position: [0, 3000, 0] }}
        >
          <DodreamScene data={data} q={q} style={style} touch={touch} />
        </Canvas>
      ) : (
        <div className={css.loading}>
          <b>두드림 온라인</b>
          <span>트레일 탈환</span>
          <p>북한산 지형 불러오는 중…</p>
        </div>
      )}
      {ready && <Hud section={`${ACT1.title} · ${SECTION.id} ${SECTION.title}`} town={SECTION.town} touch={touch} />}
      {ready && <MapHud data={data} touch={touch} />}
      {ready && touch && <TouchControls />}
      {ready && <SkillWindow touch={touch} />}
      {ready && <InventoryWindow touch={touch} />}
      {ready && TEST_MODE && <TestPanel touch={touch} />}
      {ready && (
        <button
          className={css.menuBtn}
          onClick={async () => {
            await saveNow();
            play(null);
          }}
          title="저장하고 캐릭터 선택으로"
        >
          ⏏ 캐릭터 선택
        </button>
      )}
    </div>
  );
}
