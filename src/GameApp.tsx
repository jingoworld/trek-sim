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
import { setMpRegion, startMultiplayer, useMp } from "./game/multiplayer";
import { parseRef } from "./game/catalog";

// 개발용(?dev): 화면·시점 상태를 콘솔/자동 테스트에서 바꿀 수 있게
if (DEV_MODE) Object.assign(globalThis, { __store: useLookDev, __auth: useAuth, __profile: useProfile, __toon: toonChar, __mp: useMp });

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
  // 멀티 1단계 (v2.37): 들어오면 로비 접속, 지금 있는 지역을 알림 (지구본 = null)
  const nick = useProfile((s) => s.character?.nickname);
  const jacket = useProfile((s) => s.equipped.top ?? s.equipped.jacket);
  useEffect(() => {
    if (phase !== "ready") return;
    startMultiplayer(nick ?? "트레커", parseRef(jacket).swatch?.c ?? "#e0562a");
  }, [phase, nick, jacket]);
  useEffect(() => {
    setMpRegion(phase === "ready" && screen === "region" ? region : null);
  }, [phase, screen, region]);
  if (phase === "boot") return <div className="auth-stage"><p className="boot">진고월드 불러오는 중…</p></div>;
  if (phase === "signedOut") return <AuthScreen />;
  if (phase === "needCharacter") return <CharacterCreate />;
  if (screen === "globe") return <GlobeScreen onEnter={(id) => enterRegion(id)} />;
  // 지역이 바뀌면 지형·재질·숲을 처음부터 다시 (key)
  return <LookDev key={region} />;
}
