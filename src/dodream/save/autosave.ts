/**
 * 게임 중 진행 저장: 웨이포인트 탈환·레벨 업·쓰러짐 때 바로, 그 밖엔 30초마다, 창을 닫거나 캐릭터 선택으로 돌아갈 때.
 * 저장 실패(오프라인 등)해도 게임은 계속 — 다음 저장 때 다시 보냄.
 */
import { game } from "../game";
import { saveChar, useAccount, type CharState } from "./account";

const PERIOD = 30;
let since = 0;
let sessionPurified = 0;
let basePurified = 0;
let basePlay = 0;
let playSec = 0;
let pending: Promise<unknown> | null = null;

/** 캐릭터로 들어갈 때 */
export function beginSession(st: CharState) {
  since = 0;
  sessionPurified = 0;
  basePurified = st.purified;
  basePlay = st.playSec;
  playSec = 0;
}

export function snapshot(): CharState | null {
  const c = useAccount.getState().playing;
  const w = game.world;
  if (!c || !w || !game.section) return null;
  return {
    ...c.state,
    xp: Math.max(0, Math.round(w.hero.xp)),
    waypoints: { ...c.state.waypoints, [game.section.id]: w.waypoints.filter((p) => p.active).map((p) => p.id) },
    section: game.section.id,
    purified: basePurified + sessionPurified,
    playSec: Math.round(basePlay + playSec),
    build: structuredClone(w.hero.build),
    items: structuredClone(w.hero.inv),
  };
}

export function saveNow() {
  const c = useAccount.getState().playing;
  const st = snapshot();
  if (!c || !st) return Promise.resolve(false);
  since = 0;
  pending = saveChar(c, st).finally(() => (pending = null));
  return pending;
}

/** 게임 루프에서 매 프레임 */
export function tickAutosave(dt: number, purifiedNow: number) {
  playSec += dt;
  sessionPurified += purifiedNow;
  since += dt;
  if (since > PERIOD && !pending) void saveNow();
}
