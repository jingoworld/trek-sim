/**
 * 두드림 온라인 액트 데이터 (기획서 docs/dodream/plan.md 5절).
 * 지형·코스는 진고월드 본편의 실지형 데이터(public/terrain/<지역>)를 그대로 읽는다 — 게임 내용은 별개.
 */
import type { EnemyKind } from "./combat/combat";

export interface SpawnPack {
  kind: EnemyKind;
  /** 코스 시작에서 거리 (m) */
  d: number;
  count: number;
}

export interface Section {
  id: string;
  title: string;
  regionId: string;
  courseId: string; // 본편 코스 id (features.json courses)
  /** 이 구간에서 쓰는 코스 범위 (m) — M0 은 우이분소 ~ 백운대탐방지원센터 */
  range: [number, number];
  town: string; // 시작 마을 (사망 시 부활)
  packs: SpawnPack[];
}

export interface Act {
  n: number;
  title: string;
  sections: Section[];
}

/**
 * 액트 1 · 한국. 1-1 북한산 우이동 → 백운대 (코스 3.69 km, 우이분소 해발 약 86 m → 백운대 836 m).
 * M0 은 첫 1.8 km (우이분소 → 백운대탐방지원센터) 에 변이 다람쥐 무리 5곳.
 */
export const ACT1: Act = {
  n: 1,
  title: "액트 1 · 한국",
  sections: [
    {
      id: "1-1",
      title: "북한산 우이동 → 백운대",
      regionId: "bukhansan",
      courseId: "uidong",
      range: [0, 1800],
      town: "우이동",
      packs: [
        { kind: "squirrel", d: 230, count: 2 },
        { kind: "squirrel", d: 520, count: 2 },
        { kind: "squirrel", d: 860, count: 3 },
        { kind: "squirrel", d: 1220, count: 2 },
        { kind: "squirrel", d: 1580, count: 3 },
      ],
    },
  ],
};
