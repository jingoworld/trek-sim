/**
 * 테스트 실험 설정 (TEST_MODE 중 🧪 실험 패널에서 바꿈, 브라우저에 저장).
 * 몬스터 밀도·리젠·정예 확률·종류 섞기를 바로 바꿔 보며 손맛을 맞춘다. 정식 공개 때는 기본값으로 고정.
 */
import type { EnemyKind } from "../combat/combat";

export type MixMode = "act" | "all" | EnemyKind;

export interface TestCfg {
  /** 몬스터 수 배율 (0.5 ~ 4) */
  density: number;
  /** 정화된 자리에 다시 나타나는 시간 (초, 0 = 리젠 끔) */
  regenSec: number;
  /** 주인공이 이 거리(m) 넘게 떨어져 있어야 리젠 (눈앞에서 튀어나오지 않게) */
  regenDist: number;
  /** 정예(이름 앞에 수식어, 색·크기·능력 강화) 확률 0~1 */
  eliteChance: number;
  /** 종류: act = 코스 구간별 생태 (낮은 곳 다람쥐·말벌 → 높은 곳 멧돼지), all = 모든 종 고루, 특정 종만 */
  mix: MixMode;
  /** 백운대 정상 보스 (변이 멧돼지 대장) */
  boss: boolean;
  /** 적 공격력 배율 */
  enemyDmg: number;
  /** 적 체력 배율 */
  enemyHp: number;
}

export const DEFAULT_CFG: TestCfg = { density: 1, regenSec: 45, regenDist: 32, eliteChance: 0.12, mix: "act", boss: true, enemyDmg: 1, enemyHp: 1 };

const KEY = "dd-test-cfg-v1";

function load(): TestCfg {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_CFG };
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return { ...DEFAULT_CFG, ...(raw && typeof raw === "object" ? raw : {}) };
  } catch {
    return { ...DEFAULT_CFG };
  }
}

export const TEST_CFG: TestCfg = load();

export function saveCfg(patch: Partial<TestCfg>) {
  Object.assign(TEST_CFG, patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(TEST_CFG));
  } catch {
    /* 저장 못 해도 이번 판에는 적용 */
  }
}

export function resetCfg() {
  saveCfg({ ...DEFAULT_CFG });
}
