"use client";

import GlobeScreen from "./globe/GlobeScreen";
import LookDev from "./lookdev/LookDev";
import { useLookDev } from "./lookdev/store";
import { DEV_MODE } from "./game/profile";

// 개발용(?dev): 화면·시점 상태를 콘솔/자동 테스트에서 바꿀 수 있게
if (DEV_MODE) Object.assign(globalThis, { __store: useLookDev });

/** 첫 화면(지구본) → 지역(트레킹 장면) 전환 */
export default function GameApp() {
  const screen = useLookDev((s) => s.screen);
  const enterRegion = useLookDev((s) => s.enterRegion);
  const region = useLookDev((s) => s.region);
  if (screen === "globe") return <GlobeScreen onEnter={(id) => enterRegion(id)} />;
  // 지역이 바뀌면 지형·재질·숲을 처음부터 다시 (key)
  return <LookDev key={region} />;
}
