/**
 * 두드림 온라인 스킬 체계 (디아블로 2 스킬트리 구조를 본뜸, 이름·연출은 자체 제작)
 *
 * - 직업(기본 클래스)마다 기본 트리 1개(액티브 4 · 버프 1 · 패시브 2) + 각성 클래스 2개 중 하나의 각성 트리 1개(액티브 3 · 패시브 2) = 탭 2개
 * - 버프(일정 시간 강화) 스킬은 직업당 1개 정도로 아끼고, 나머지는 늘 켜진 패시브로
 * - 트리 안 스킬은 단(줄)마다 요구 레벨이 있고, 위 단 스킬(하위 스킬)을 1단계 이상 배워야 아래 단(상위 스킬)을 배움
 * - 레벨업마다 스킬 포인트 → 배우기(1단계)·강화(2·3단계). 강화하면 수치 상향 + 동작 이펙트가 더해짐
 * - 좌클릭은 직업 기본 공격(고정), 우클릭·1~4 에는 배운 액티브 스킬을 마음대로 넣음
 *
 * 스킬 효과는 몇 가지 '효과 조각'의 조합이라 데이터만 바꿔 새 스킬을 만든다 (combat.ts 가 실행).
 */
import type { ClassId } from "../save/classes";

/** 몸동작 (Hero.tsx 가 그림) */
export type Motion = "swing" | "slam" | "raise" | "cast" | "throw" | "spin" | "leap" | "dash" | "kick" | "heal" | "point" | "punch";

/** 상태 이상 (적에게) */
export interface Status {
  stun?: number; // 기절 s
  slow?: number; // 느려짐 비율 (0.4 = 40% 느려짐)
  slowDur?: number;
  dot?: number; // 초당 지속 피해
  dotDur?: number;
  knock?: number; // 밀어냄 m (음수 = 끌어당김)
}

export type Effect =
  /** 앞쪽 부채꼴(arc 반각°) 근접 — hits 번 나눠 때림 */
  | ({ t: "melee"; range: number; arc: number; dmg: [number, number]; hits?: number } & Status)
  /** 날아가는 투사체 count 개 (spread° 로 벌림), pierce 마리까지 뚫음, explode 반경에서 터짐 */
  | ({ t: "projectile"; speed: number; range: number; radius: number; dmg: [number, number]; count?: number; spread?: number; pierce?: number; explode?: number; shape?: "ball" | "card" | "box" | "disc" } & Status)
  /** 범위 공격: 커서 위치(at:"target", 사거리 range) 또는 내 둘레(at:"self") */
  | ({ t: "area"; at: "target" | "self"; range?: number; radius: number; dmg: [number, number]; delay?: number } & Status)
  /** 바닥에 남는 장판 (dur 동안 tick 마다 피해·회복) */
  | ({ t: "zone"; at: "target" | "self"; range?: number; radius: number; dur: number; tick: number; dmg: [number, number]; heal?: number } & Status)
  /** 뛰어올라 착지 충격 */
  | ({ t: "leap"; max: number; radius: number; dmg: [number, number] } & Status)
  /** 빠르게 돌진하며 길 위의 적을 침 */
  | ({ t: "dash"; max: number; width: number; dmg: [number, number]; twice?: boolean } & Status)
  /** 적을 타고 번지는 공격 */
  | ({ t: "chain"; range: number; jumps: number; jumpRange: number; dmg: [number, number] } & Status)
  /** 나에게 거는 강화 (dur 초) */
  | { t: "buff"; dur: number; mods: Mods; heal?: number; res?: number }
  /** 회복: 즉시 pct + 지속 hot(초당 비율, dur) */
  | { t: "heal"; pct: number; hot?: number; dur?: number; res?: number }
  /** 누르고 있는 동안 (회오리 류): 둘레 radius 에 tick 마다, 이동 배율 move, 초당 비용은 스킬 cost */
  | ({ t: "channel"; radius: number; tick: number; dmg: [number, number]; move: number } & Status)
  /** 동료 부르기: count 명, dur 초, 근접 공격 */
  | { t: "summon"; count: number; dur: number; hp: number; dmg: [number, number]; look: SummonLook; ranged?: boolean }
  /** 지속 능력치 (패시브) */
  | { t: "passive"; mods: Mods };

export type SummonLook = "coworker" | "assistant" | "intern" | "friend" | "crew" | "trekker" | "squirrel" | "cairn" | "squad";

/** 능력치 보정 (패시브·강화·장비 합산) */
export interface Mods {
  dmgPct?: number; // 주는 피해 +%
  hpPct?: number; // 최대 체력 +%
  armor?: number; // 받는 피해 감소 (방어 점수, 50 이면 절반)
  speedPct?: number; // 이동 속도 +%
  hastePct?: number; // 동작 속도 +% (스킬 동작 시간 감소)
  critPct?: number; // 치명타 확률 % (2배 피해)
  costPct?: number; // 자원 소모 -%
  cdPct?: number; // 재사용 대기 -%
  resRegenPct?: number; // 자원 회복 +%
  lifeSteal?: number; // 피해의 %를 체력으로
  regen?: number; // 초당 체력 회복 (싸움 중에도)
}

export interface SkillDef {
  id: string;
  cls: ClassId;
  /** 트리 id (공통 트리 또는 각성 트리) */
  tree: string;
  name: string;
  icon: string;
  desc: string;
  /** 단 (0 = 맨 위). 요구 레벨은 트리의 tiers[row] */
  row: number;
  /** 칸 (0~2, 트리 그림 배치) */
  col: number;
  /** 하위 스킬 (이 중 하나 이상 1단계 이상 배워야 함 — D2 처럼 화살표) */
  pre?: string[];
  kind: "active" | "passive";
  motion?: Motion;
  /** 동작 시간·맞히는 순간 (s) */
  dur?: number;
  hitAt?: number;
  cost?: number;
  cd?: number;
  effect: Effect;
  /** 2·3단계 강화 시 덮어쓸 값 (피해는 RANK_MUL 로 자동 상향) */
  up?: [Partial<Effect> & { cost?: number; cd?: number }, Partial<Effect> & { cost?: number; cd?: number }];
  /** 이펙트 색 */
  color: string;
  /** 시너지: 다른 스킬 단계당 이 스킬 피해 +% */
  syn?: { from: string; pct: number }[];
}

export interface TreeDef {
  id: string;
  name: string;
  /** 각성 트리면 각성 클래스 이름 */
  awakening?: string;
  /** 단별 요구 레벨 */
  tiers: number[];
}

/** 직업 기본 공격 (좌클릭, 배우지 않아도 있음) */
export interface BasicDef {
  name: string;
  icon: string;
  desc: string;
  motion: Motion;
  dur: number;
  hitAt: number;
  effect: Effect;
  color: string;
  /** 무기 모양 (손에 듦) */
  weapon: "bag" | "pointer" | "medkit" | "none" | "shovel" | "pole";
}

/** 직업 자원 (바바리안 분노·소서리스 마나 같은 것) */
export interface ResourceDef {
  name: string;
  color: string;
  max: number;
  start: number;
  /** 기본 공격 적중 시 */
  onHit: number;
  /** 정화 시 */
  onKill: number;
  /** 초당 변화: 싸움 중 / 싸움 밖 이동 중 / 싸움 밖 쉬는 중 */
  combat: number;
  move: number;
  idle: number;
  hint: string;
}

export interface ClassSkills {
  basic: BasicDef;
  resource: ResourceDef;
  trees: TreeDef[]; // [기본, 각성A, 각성B]
  skills: SkillDef[];
  /** 처음 만들었을 때 우클릭·1~4 (배운 스킬 중) */
  defaultBar?: string[];
}
