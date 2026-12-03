"use client";

import { useEffect } from "react";
import GlobeScreen from "./globe/GlobeScreen";
import LookDev from "./lookdev/LookDev";
import { useLookDev } from "./lookdev/store";
import { DEV_MODE, useProfile } from "./game/profile";
import AuthScreen from "./game/AuthScreen";
import CharacterCreate from "./game/CharacterCreate";
import { boot, startAutoSave, useAuth } from "./game/cloud";
import { toonChar } from "./shaders/toonCharacter";

// 개발용(?dev): 화면·시점 상태를 콘솔/자동 테스트에서 바꿀 수 있게
if (DEV_MODE) Object.assign(globalThis, { __store: useLookDev, __auth: useAuth, __profile: useProfile, __toon: toonChar });

/** 로그인 → (처음이면) 캐릭터 만들기 → 지구본 → 지역(트레킹 장면) */
export default function GameApp() {
  const phase = useAuth((s) => s.phase);
  const screen = useLookDev((s) => s.screen);
  const enterRegion = useLookDev((s) => s.enterRegion);
  const region = useLookDev((s) => s.region);
  useEffect(() => {
    void boot();
    startAutoSave();
  }, []);
  if (phase === "boot") return <div className="auth-stage"><p className="boot">진고월드 불러오는 중…</p></div>;
  if (phase === "signedOut") return <AuthScreen />;
  if (phase === "needCharacter") return <CharacterCreate />;
  if (screen === "globe") return <GlobeScreen onEnter={(id) => enterRegion(id)} />;
  // 지역이 바뀌면 지형·재질·숲을 처음부터 다시 (key)
  return <LookDev key={region} />;
}
