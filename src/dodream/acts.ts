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
  /** 거점 수비대: 길 옆이 아니라 거점 바로 둘레에 */
  guard?: boolean;
}

export interface WaypointDef {
  id: string;
  name: string;
  d: number; // 코스 거리 (본편 코스 데이터의 체크포인트)
  town?: boolean;
}

export interface Section {
  id: string;
  title: string;
  regionId: string;
  courseId: string; // 본편 코스 id (features.json courses)
  town: string; // 시작 마을 (사망 시 부활)
  waypoints: WaypointDef[];
  packs: SpawnPack[];
}

export interface Act {
  n: number;
  title: string;
  sections: Section[];
}

/**
 * 길 위 무리를 일정 간격으로 (빈 구간 없이 — 걷기만 하는 지루한 구간을 없앰).
 * 거점 바로 앞뒤 60 m 는 비우고 수비대만 둔다.
 */
function trailPacks(from: number, to: number, every: number, waypointDs: number[], seed: number): SpawnPack[] {
  const out: SpawnPack[] = [];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let d = from; d < to; d += every * (0.8 + rnd() * 0.4)) {
    if (waypointDs.some((w) => Math.abs(w - d) < 60)) continue;
    out.push({ kind: "squirrel", d: Math.round(d), count: 2 + Math.floor(rnd() * 3) });
  }
  return out;
}

/**
 * 액트 1 · 한국. 1-1 북한산 우이동 → 백운대 (본편 코스 uidong, 3.69 km, 해발 약 86 m → 830 m).
 * 거점 = 본편 코스 데이터의 실제 체크포인트 (공단 탐방로 안내 지점).
 */
const UIDONG_WP: WaypointDef[] = [
  { id: "ui", name: "우이분소 (우이동 마을)", d: 0, town: true },
  { id: "baegundae-center", name: "백운대탐방지원센터", d: 1781 },
  { id: "harujae", name: "하루재", d: 2427 },
  { id: "baegun-hut", name: "백운산장", d: 3221 },
  { id: "baegundae", name: "백운대 정상", d: 3686 },
];

export const ACT1: Act = {
  n: 1,
  title: "액트 1 · 한국",
  sections: [
    {
      id: "1-1",
      title: "북한산 우이동 → 백운대",
      regionId: "bukhansan",
      courseId: "uidong",
      town: "우이동",
      waypoints: UIDONG_WP,
      packs: [
        ...trailPacks(180, 3640, 190, UIDONG_WP.map((w) => w.d), 77),
        // 거점 수비대: 쓰러뜨려야 탈환 (웨이포인트 설치)
        ...UIDONG_WP.filter((w) => !w.town).map((w) => ({ kind: "squirrel" as const, d: w.d, count: 4, guard: true })),
      ],
    },
  ],
};
