/**
 * 두드림 온라인 액트 데이터 (기획서 docs/dodream/plan.md 5절).
 * 지형·코스는 진고월드 본편의 실지형 데이터(public/terrain/<지역>)를 그대로 읽는다 — 게임 내용은 별개.
 */
import type { EnemyKind } from "./combat/combat";

export interface SpawnPack {
  /** 종 — "mix" 면 구간 생태(코스 위치)에 따라 무리마다 굴림 */
  kind: EnemyKind | "mix";
  /** 코스 시작에서 거리 (m) */
  d: number;
  count: number;
  /** 거점 수비대: 길 옆이 아니라 거점 바로 둘레에 */
  guard?: boolean;
  /** 길에서 멀리(12~26 m) 숲속을 떠도는 무리 */
  roam?: boolean;
  /** 보스 (실험 설정으로 끌 수 있음) */
  boss?: boolean;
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
 * 길 위 무리를 일정 간격으로 (빈 구간 없이 — 걷기만 하는 지루한 구간을 없앰) + 길에서 떨어진 숲속 무리.
 * 거점 바로 앞뒤 60 m 는 비우고 수비대만 둔다. 종·마릿수는 구간을 만들 때 생태 표(ECO)와 실험 설정으로 정함.
 */
function trailPacks(from: number, to: number, every: number, waypointDs: number[], seed: number): SpawnPack[] {
  const out: SpawnPack[] = [];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let d = from; d < to; d += every * (0.8 + rnd() * 0.4)) {
    if (waypointDs.some((w) => Math.abs(w - d) < 60)) continue;
    out.push({ kind: "mix", d: Math.round(d), count: 0 });
    // 숲속 무리 (두 무리에 하나꼴)
    if (rnd() < 0.5) out.push({ kind: "mix", d: Math.round(d + every * 0.5), count: 0, roam: true });
  }
  return out;
}

/**
 * 코스 위치(0 = 시작, 1 = 정상)별 생태: [종, 비중]. 낮은 계곡은 다람쥐·말벌·청설모, 중턱은 너구리·살모사·들개, 높은 능선은 멧돼지.
 */
export const ECO: { upTo: number; kinds: [EnemyKind, number][] }[] = [
  { upTo: 0.3, kinds: [["squirrel", 42], ["hornet", 14], ["redsquirrel", 24], ["crow", 20]] },
  { upTo: 0.65, kinds: [["squirrel", 14], ["redsquirrel", 14], ["hornet", 14], ["crow", 14], ["raccoon", 16], ["viper", 14], ["wilddog", 14]] },
  { upTo: 1.01, kinds: [["wilddog", 22], ["boar", 22], ["raccoon", 16], ["viper", 14], ["crow", 16], ["hornet", 10]] },
];

/** 종별 한 무리 마릿수 [최소, 최대] (밀도 1 기준) — 말벌은 떼, 들개는 무리, 멧돼지는 한두 마리 */
export const PACK_SIZE: Record<EnemyKind, [number, number]> = {
  squirrel: [2, 5],
  redsquirrel: [2, 3],
  hornet: [3, 5],
  crow: [2, 4],
  raccoon: [2, 3],
  wilddog: [3, 5],
  boar: [1, 2],
  viper: [1, 3],
  boarking: [1, 1],
};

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
        ...trailPacks(150, 3640, 120, UIDONG_WP.map((w) => w.d), 77),
        // 거점 수비대: 쓰러뜨려야 탈환 (웨이포인트 설치)
        ...UIDONG_WP.filter((w) => !w.town).map((w) => ({ kind: "mix" as const, d: w.d, count: 5, guard: true })),
        // 백운대 정상 보스: 변이 멧돼지 대장
        { kind: "boarking", d: 3660, count: 1, guard: true, boss: true },
      ],
    },
  ],
};
