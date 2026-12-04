/**
 * 두드림 온라인 레벨·경험치 (본편 진고월드와 완전히 별개).
 * 다음 레벨까지 필요한 경험치 = 100 + 50 × (레벨 − 1)  — 임시 곡선, 액트 길이에 맞춰 조정 예정. 최고 레벨 30.
 */
import { MAX_LEVEL } from "../skills";

export const xpForNext = (L: number) => 100 + 50 * (Math.max(1, L) - 1);

/** 레벨 L 에 처음 도달하는 누적 경험치 */
export function xpToReach(L: number) {
  let s = 0;
  for (let i = 1; i < L; i++) s += xpForNext(i);
  return s;
}

export function levelFromXp(xp: number) {
  let L = 1;
  let need = xpForNext(1);
  let acc = 0;
  while (L < MAX_LEVEL && xp >= acc + need) {
    acc += need;
    L++;
    need = xpForNext(L);
  }
  return L;
}

/** 지금 레벨 안에서 모은 경험치 / 필요한 경험치 (최고 레벨이면 가득 찬 막대) */
export function levelProgress(xp: number) {
  const L = levelFromXp(xp);
  if (L >= MAX_LEVEL) return { level: L, into: 1, need: 1 };
  const base = xpToReach(L);
  return { level: L, into: xp - base, need: xpForNext(L) };
}

/** 사망 시 잃는 경험치: 지금 레벨에서 모은 것의 10% (레벨은 내려가지 않음, 최고 레벨이면 없음) — 진우님 결정 2026-12-04 */
export const DEATH_XP_LOSS = 0.1;
export function xpLossOnDeath(xp: number) {
  if (levelFromXp(xp) >= MAX_LEVEL) return 0;
  return Math.floor(levelProgress(xp).into * DEATH_XP_LOSS);
}
