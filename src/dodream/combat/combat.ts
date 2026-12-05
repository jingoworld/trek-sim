/**
 * 두드림 온라인 전투 계산 — 스킬 데이터(skills/)를 그대로 실행하는 범용 엔진.
 * 렌더링(Three.js)과 분리된 순수 계산 — 같은 입력·같은 시드면 같은 결과 (수치 조정·테스트 쉽게, CLAUDE.md 7절).
 *
 * 좌표: 수평면 (x, z), 방향 heading 은 dir = (sin h, cos h).
 * 높이·경사는 Env 로 주입 (지형 데이터는 렌더 쪽이 가짐).
 */
import { levelFromXp, xpLossOnDeath } from "./progress";
import type { ClassId } from "../save/classes";
import {
  addMods,
  atRank,
  CLASS_SKILLS,
  LEVEL_DMG,
  passiveMods,
  rankOf,
  skillDmgMul,
  skillOf,
  type Build,
  type Effect,
  type Mods,
  type Motion,
  type Status,
  type SummonLook,
} from "../skills";
import { gearStats, type Inventory } from "../items";

export interface Vec2 {
  x: number;
  z: number;
}

// ---------------------------------------------------------------- 적 정의
export interface EnemyDef {
  name: string;
  hp: number;
  dmg: [number, number];
  speed: number; // 추격 속도 m/s
  aggro: number; // 알아차리는 거리 m
  leash: number; // 집에서 이만큼 멀어지면 포기하고 돌아감 m
  reach: number; // 공격 거리 m (중심 간)
  windup: number; // 공격 예고 s (몸을 웅크림)
  strike: number; // 덤벼드는 시간 s
  recover: number; // 다음 공격까지 s
  radius: number; // 몸 반경 m (겹침 방지·맞기 판정)
  xp: number;
}

export const ENEMIES = {
  /** 변이 다람쥐 — 북한산 실제 서식종 다람쥐(Tamias sibiricus)가 변이. 액트 1 첫 몬스터 */
  squirrel: {
    name: "변이 다람쥐",
    hp: 30,
    dmg: [4, 6],
    speed: 4.2,
    aggro: 14,
    leash: 34,
    reach: 1.5,
    windup: 0.5,
    strike: 0.18,
    recover: 0.95,
    radius: 0.6,
    xp: 16,
  },
} satisfies Record<string, EnemyDef>;
export type EnemyKind = keyof typeof ENEMIES;

export type EnemyState = "idle" | "wander" | "chase" | "windup" | "strike" | "recover" | "return" | "purifying" | "purified" | "gone";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  heading: number;
  hp: number;
  maxHp: number;
  state: EnemyState;
  t: number; // 지금 상태에 머문 시간
  home: Vec2;
  wanderTo: Vec2 | null;
  /** 맞은 반짝임 (1 → 0) */
  flash: number;
  /** 정화 진행 0 (변이) → 1 (원래 다람쥐) */
  purify: number;
  /** 이번 프레임 이동 속도 (뛰는 모습용) */
  speed: number;
  /** 공격 예고·덤벼들기 연출 값: windup 0→1, strike 1→0 */
  pounce: number;
  struck: boolean; // 이번 공격에서 이미 때렸는지
  /** 기절 남은 시간 (s) */
  stun: number;
  /** 느려짐 비율·남은 시간 */
  slow: number;
  slowT: number;
  /** 지속 피해 (초당)·남은 시간 */
  dot: number;
  dotT: number;
  dotAcc: number;
}

// ---------------------------------------------------------------- 주인공
export const HERO = {
  maxHp: 100,
  hpPerLevel: 10,
  walk: 4.2, // m/s 걷기
  run: 7.5, // m/s 달리기 (디아블로 2 처럼 R 로 걷기·달리기 전환, 기본 달리기)
  regen: 3, // 싸움에서 벗어나면 초당 회복
  regenDelay: 4, // 마지막으로 맞은 뒤 이만큼 지나야 회복
  autoTarget: 8, // 공격 버튼·스킬 자동 겨냥 거리
  combatWindow: 3, // 마지막 전투 뒤 이만큼은 '싸우는 중' (자원 변화)
};

export interface HeroAction {
  /** "basic" 또는 스킬 id */
  id: string;
  motion: Motion;
  rank: number;
  color: string;
  t: number;
  /** 동작 속도 반영한 시간 */
  dur: number;
  hitAt: number;
  /** 몇 번 때렸는지 (연타) */
  hitN: number;
  done: boolean;
  aim: Vec2;
  from: Vec2;
  /** 돌진 중 맞힌 적 */
  hitIds?: number[];
  /** 돌진 되돌아오는 중 */
  back?: boolean;
}

export interface Buff {
  id: string;
  icon: string;
  t: number;
  dur: number;
  mods: Mods;
  color: string;
}

export interface Hero {
  cls: ClassId;
  build: Build;
  inv: Inventory;
  x: number;
  z: number;
  heading: number;
  hp: number;
  maxHp: number;
  moving: boolean;
  speed: number;
  run: boolean;
  /** 직업 자원 (열정·집중력 …) */
  res: number;
  resMax: number;
  /** 스킬별 남은 재사용 대기 */
  cd: Record<string, number>;
  /** 스킬별 재사용 대기 전체 (막대 표시용) */
  cdFull: Record<string, number>;
  action: HeroAction | null;
  /** 누르고 있는 동안 쓰는 스킬 (회오리 류) */
  channel: string | null;
  channelTick: number;
  buffs: Buff[];
  /** 지속 회복 (최대 체력 비율/초) */
  hot: { rate: number; t: number }[];
  /** 패시브 + 장비 능력치 (refreshHero 가 계산) */
  baseMods: Mods;
  weaponDmg: [number, number];
  targetId: number | null;
  moveTo: Vec2 | null;
  dead: boolean;
  sinceHurt: number;
  sinceCombat: number;
  xp: number;
  level: number;
}

/** 투사체 (주인공·동료가 던진 것) */
export interface Projectile {
  id: number;
  skill: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  left: number;
  radius: number;
  dmg: [number, number];
  mul: number;
  status: Status;
  pierce: number;
  explode: number;
  hit: number[];
  shape: "ball" | "card" | "box" | "disc";
  color: string;
  rank: number;
  ally: boolean;
}

/** 바닥 장판 */
export interface Zone {
  id: number;
  skill: string;
  x: number;
  z: number;
  radius: number;
  t: number;
  dur: number;
  tick: number;
  tickT: number;
  dmg: [number, number];
  mul: number;
  status: Status;
  heal: number;
  color: string;
  rank: number;
}

/** 시간차 범위 공격 (하늘에서 떨어지는 것 등) */
interface Pending {
  t: number;
  /** 연출용: 투사체가 터진 것이면 "explode" */
  kind?: FxKind;
  skill: string;
  x: number;
  z: number;
  radius: number;
  dmg: [number, number];
  mul: number;
  status: Status;
  color: string;
  rank: number;
}

/** 불러낸 동료 */
export interface Ally {
  id: number;
  skill: string;
  look: SummonLook;
  x: number;
  z: number;
  heading: number;
  t: number;
  dur: number;
  hp: number;
  maxHp: number;
  dmg: [number, number];
  mul: number;
  ranged: boolean;
  atk: number;
  /** 공격 동작 연출 (1 → 0) */
  swing: number;
  speed: number;
  targetId: number | null;
  color: string;
}

export interface Waypoint {
  id: string;
  name: string;
  x: number;
  z: number;
  d: number; // 코스 거리
  town: boolean; // 시작 마을 (처음부터 열림)
  active: boolean;
}

export interface Input {
  /** 조이스틱 이동 (월드 방향, 길이 0~1) */
  move: Vec2 | null;
  /** 땅을 눌렀을 때: 그곳으로 이동 (target 해제) */
  moveTo?: Vec2 | null;
  /** 적을 눌렀을 때 */
  target?: number | null;
  /** 기본 공격 버튼을 누르고 있음 */
  attack: boolean;
  /** Shift: 제자리에서 커서 쪽으로 공격 */
  standStill?: boolean;
  /** 커서(또는 끌어 겨눈) 지면 위치. 없으면 가까운 적 / 앞쪽 */
  aim?: Vec2 | null;
  /** 이번 프레임에 쓴 스킬 id */
  cast?: string | null;
  /** 누르고 있는 채널 스킬 id */
  channel?: string | null;
  /** 걷기·달리기 전환 */
  toggleRun?: boolean;
}

export type ImpactStyle = "ring" | "burst" | "slash" | "pillar" | "spark";
/** 연출 구분 (SkillFx 가 효과 종류별로 다르게 그림) */
export type FxKind = "melee" | "telegraph" | "area" | "explode" | "leap" | "buff" | "heal" | "summon" | "dash" | "proj";

export type CombatEvent =
  | { type: "hit"; id: number; dmg: number; x: number; z: number; crit: boolean }
  | { type: "purified"; id: number; kind: EnemyKind; xp: number; x: number; z: number }
  | { type: "heroHit"; dmg: number }
  | { type: "heroDown"; xpLost: number }
  | { type: "levelUp"; level: number }
  | { type: "cast"; skill: string; x: number; z: number; color: string; rank: number }
  | { type: "impact"; skill: string; style: ImpactStyle; x: number; z: number; radius: number; color: string; rank: number; heading?: number; arc?: number; kind?: FxKind }
  | { type: "chain"; pts: Vec2[]; color: string; rank: number }
  | { type: "heal"; amount: number }
  | { type: "denied"; reason: string }
  | { type: "waypoint"; id: string; name: string }
  | { type: "travel"; id: string };

export interface Env {
  /** (x0,z0) → (x1,z1) 로 걸어갈 수 있는지 (경사·지도 밖) */
  canStep(x0: number, z0: number, x1: number, z1: number): boolean;
  /** 오르막 비율 (속도 조절용), 없으면 평지 */
  grade?(x0: number, z0: number, x1: number, z1: number): number;
}

export interface World {
  hero: Hero;
  enemies: Enemy[];
  projectiles: Projectile[];
  zones: Zone[];
  pending: Pending[];
  allies: Ally[];
  waypoints: Waypoint[];
  start: Vec2;
  startHeading: number;
  time: number;
  seed: number;
  nextId: number;
  events: CombatEvent[];
}

// ---------------------------------------------------------------- 도구
function rand(w: World) {
  // 결정적 난수 (시드는 world 안에 저장)
  let t = (w.seed = (w.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const angTo = (from: Vec2, to: Vec2) => Math.atan2(to.x - from.x, to.z - from.z);
function turn(cur: number, want: number, rate: number) {
  const d = ((want - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return cur + Math.max(-rate, Math.min(rate, d));
}
export const alive = (e: Enemy) => e.state !== "purifying" && e.state !== "purified" && e.state !== "gone";

/** 걸어가기 (막히면 x·z 한쪽으로만 미끄러져 봄). 실제로 간 거리 */
function walk(env: Env, p: { x: number; z: number }, dx: number, dz: number): number {
  const x1 = p.x + dx;
  const z1 = p.z + dz;
  if (env.canStep(p.x, p.z, x1, z1)) {
    p.x = x1;
    p.z = z1;
    return Math.hypot(dx, dz);
  }
  if (Math.abs(dx) > 1e-4 && env.canStep(p.x, p.z, x1, p.z)) {
    p.x = x1;
    return Math.abs(dx);
  }
  if (Math.abs(dz) > 1e-4 && env.canStep(p.x, p.z, p.x, z1)) {
    p.z = z1;
    return Math.abs(dz);
  }
  return 0;
}

// ---------------------------------------------------------------- 능력치
/** 지금 능력치 (패시브 + 장비 + 걸린 강화) */
export function heroMods(h: Hero): Mods {
  let m = h.baseMods;
  for (const b of h.buffs) m = addMods(m, b.mods);
  return m;
}

export const baseMaxHp = (level: number) => HERO.maxHp + HERO.hpPerLevel * (level - 1);

/** 스킬을 배우거나 장비를 바꾼 뒤: 패시브·장비 능력치, 최대 체력 다시 계산 */
export function refreshHero(h: Hero) {
  const g = gearStats(h.inv);
  h.baseMods = addMods(passiveMods(h.cls, h.build), g.mods);
  h.weaponDmg = g.weaponDmg;
  const hpPct = heroMods(h).hpPct ?? 0;
  const max = Math.round(baseMaxHp(h.level) * (1 + hpPct / 100));
  const ratio = h.maxHp > 0 ? h.hp / h.maxHp : 1;
  h.maxHp = max;
  h.hp = Math.min(max, Math.max(h.dead ? 0 : 1, Math.round(max * ratio)));
  // 자원은 직업 최대치
  h.resMax = CLASS_SKILLS[h.cls].resource.max;
}

const haste = (m: Mods) => 1 + (m.hastePct ?? 0) / 100;
export const skillCost = (h: Hero, id: string) => {
  const s = skillOf(h.cls, id);
  if (!s) return 0;
  return Math.round(atRank(s, Math.max(1, rankOf(h.build, id))).cost * (1 - (heroMods(h).costPct ?? 0) / 100));
};

// ---------------------------------------------------------------- 만들기
export function createWorld(
  start: Vec2,
  startHeading: number,
  spawns: { kind: EnemyKind; x: number; z: number }[],
  waypoints: Omit<Waypoint, "active">[] = [],
  who: { cls: ClassId; build: Build; inv: Inventory; xp?: number },
  seed = 1
): World {
  const R = CLASS_SKILLS[who.cls].resource;
  const xp = who.xp ?? 0;
  const level = levelFromXp(xp);
  const hero: Hero = {
    cls: who.cls,
    build: who.build,
    inv: who.inv,
    x: start.x,
    z: start.z,
    heading: startHeading,
    hp: 1,
    maxHp: 1,
    moving: false,
    speed: 0,
    run: true,
    res: R.start,
    resMax: R.max,
    cd: {},
    cdFull: {},
    action: null,
    channel: null,
    channelTick: 0,
    buffs: [],
    hot: [],
    baseMods: {},
    weaponDmg: [0, 0],
    targetId: null,
    moveTo: null,
    dead: false,
    sinceHurt: 99,
    sinceCombat: 99,
    xp,
    level,
  };
  refreshHero(hero);
  hero.hp = hero.maxHp;
  const w: World = {
    hero,
    enemies: [],
    projectiles: [],
    zones: [],
    pending: [],
    allies: [],
    waypoints: waypoints.map((p) => ({ ...p, active: p.town })),
    start,
    startHeading,
    time: 0,
    seed,
    nextId: 1000,
    events: [],
  };
  spawns.forEach((s, i) => {
    const d = ENEMIES[s.kind];
    w.enemies.push({
      id: i + 1,
      kind: s.kind,
      x: s.x,
      z: s.z,
      heading: rand(w) * Math.PI * 2,
      hp: d.hp,
      maxHp: d.hp,
      state: "idle",
      t: rand(w) * 2,
      home: { x: s.x, z: s.z },
      wanderTo: null,
      flash: 0,
      purify: 0,
      speed: 0,
      pounce: 0,
      struck: false,
      stun: 0,
      slow: 0,
      slowT: 0,
      dot: 0,
      dotT: 0,
      dotAcc: 0,
    });
  });
  return w;
}

export const enemyById = (w: World, id: number | null) => (id == null ? undefined : w.enemies.find((e) => e.id === id));

function nearestEnemy(w: World, from: Vec2, max: number, skip?: number[]) {
  let best: Enemy | undefined;
  let bd = max;
  for (const e of w.enemies) {
    if (!alive(e) || skip?.includes(e.id)) continue;
    const d = dist(from, e);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

// ---------------------------------------------------------------- 한 걸음
export function step(w: World, inp: Input, env: Env, dt: number) {
  w.time += dt;
  stepHero(w, inp, env, dt);
  stepProjectiles(w, dt);
  stepZones(w, dt);
  stepAllies(w, env, dt);
  for (const e of w.enemies) stepEnemy(w, e, env, dt);
  separate(w, env);
  stepWaypoints(w);
}

function setEnemy(e: Enemy, s: EnemyState) {
  e.state = s;
  e.t = 0;
}

/** 피해 배율: 레벨 + 능력치 피해 + 스킬 단계·시너지 */
function heroMul(w: World, skillId: string | null) {
  const h = w.hero;
  const m = heroMods(h);
  let mul = (1 + LEVEL_DMG * (h.level - 1)) * (1 + (m.dmgPct ?? 0) / 100);
  if (skillId) {
    const s = skillOf(h.cls, skillId);
    if (s) mul *= skillDmgMul(h.cls, h.build, s);
  }
  return mul;
}

/** 적 한 마리에게 피해. 쓰러지면 정화 시작 */
function damage(w: World, e: Enemy, range: [number, number], mul: number, st: Status, knockFrom: Vec2 | null, byHero = true) {
  const h = w.hero;
  const m = heroMods(h);
  const crit = byHero && rand(w) * 100 < (m.critPct ?? 0);
  const dmg = Math.max(1, Math.round((range[0] + rand(w) * (range[1] - range[0])) * mul * (crit ? 2 : 1)));
  e.hp -= dmg;
  e.flash = 1;
  w.events.push({ type: "hit", id: e.id, dmg, x: e.x, z: e.z, crit });
  if (byHero && m.lifeSteal) h.hp = Math.min(h.maxHp, h.hp + (dmg * m.lifeSteal) / 100);
  if (knockFrom && st.knock) {
    const d = dist(knockFrom, e);
    if (d > 0.01) {
      e.x += ((e.x - knockFrom.x) / d) * st.knock;
      e.z += ((e.z - knockFrom.z) / d) * st.knock;
    }
  }
  if (st.stun) {
    e.stun = Math.max(e.stun, st.stun);
    e.pounce = 0;
    if (e.state === "windup" || e.state === "strike") setEnemy(e, "recover");
  }
  if (st.slow) {
    e.slow = Math.max(e.slow, st.slow);
    e.slowT = Math.max(e.slowT, st.slowDur ?? 2);
  }
  if (st.dot) {
    e.dot = Math.max(e.dot, st.dot * mul);
    e.dotT = Math.max(e.dotT, st.dotDur ?? 3);
  }
  h.sinceCombat = 0;
  if (e.hp <= 0) {
    e.hp = 0;
    e.stun = 0;
    e.dotT = 0;
    setEnemy(e, "purifying");
    e.pounce = 0;
  } else if (e.state === "idle" || e.state === "wander" || e.state === "return") setEnemy(e, "chase");
  return dmg;
}

/** 부채꼴(앞) 또는 원(arcDeg 없음) 안의 적 */
function enemiesIn(w: World, cx: number, cz: number, heading: number, range: number, arcDeg?: number) {
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  const cos = arcDeg != null ? Math.cos((arcDeg * Math.PI) / 180) : -2;
  return w.enemies.filter((e) => {
    if (!alive(e)) return false;
    const dx = e.x - cx;
    const dz = e.z - cz;
    const d = Math.hypot(dx, dz);
    if (d > range + ENEMIES[e.kind].radius) return false;
    return d < 0.3 || (dx * fx + dz * fz) / d >= cos;
  });
}

const statusOf = (e: Effect): Status => {
  const s = e as Status;
  return { stun: s.stun, slow: s.slow, slowDur: s.slowDur, dot: s.dot, dotDur: s.dotDur, knock: s.knock };
};

/** 지금 이 스킬(또는 기본 공격)의 효과·색·동작 */
function actionDef(h: Hero, id: string) {
  const cs = CLASS_SKILLS[h.cls];
  if (id === "basic") {
    const b = cs.basic;
    // 기본 공격 피해 = 직업 기본 + 무기 피해
    const e = { ...b.effect } as Effect & { dmg?: [number, number] };
    if ("dmg" in e && e.dmg) e.dmg = [e.dmg[0] + h.weaponDmg[0], e.dmg[1] + h.weaponDmg[1]];
    return { effect: e as Effect, motion: b.motion, dur: b.dur, hitAt: b.hitAt, color: b.color, cost: 0, cd: 0, rank: 1 };
  }
  const s = skillOf(h.cls, id)!;
  const rank = Math.max(1, rankOf(h.build, id));
  const r = atRank(s, rank);
  return { effect: r.effect, motion: s.motion ?? "cast", dur: s.dur ?? 0.6, hitAt: s.hitAt ?? 0.3, color: s.color, cost: r.cost, cd: r.cd, rank };
}

/** 기본 공격 사거리 (원거리 직업은 멀리서 던짐) */
function basicReach(h: Hero, e: Enemy) {
  const eff = CLASS_SKILLS[h.cls].basic.effect;
  if (eff.t === "projectile") return Math.min(eff.range * 0.75, 10);
  if (eff.t === "melee") return eff.range + ENEMIES[e.kind].radius * 0.6;
  return 2;
}

function startAction(w: World, id: string, aim: Vec2) {
  const h = w.hero;
  const d = actionDef(h, id);
  const m = heroMods(h);
  if (id !== "basic") {
    h.res -= Math.round(d.cost * (1 - (m.costPct ?? 0) / 100));
    if (d.cd) {
      const cd = d.cd * (1 - (m.cdPct ?? 0) / 100);
      h.cd[id] = cd;
      h.cdFull[id] = cd;
    }
  }
  const self = d.effect.t === "buff" || d.effect.t === "heal" || d.effect.t === "summon" || (d.effect.t === "area" && d.effect.at === "self") || (d.effect.t === "zone" && d.effect.at === "self");
  if (!self) h.heading = angTo(h, aim);
  // 점프·돌진·범위: 최대 거리로 자름
  let a = aim;
  const maxR = d.effect.t === "leap" || d.effect.t === "dash" ? d.effect.max : (d.effect.t === "area" || d.effect.t === "zone") && d.effect.at === "target" ? d.effect.range ?? 12 : 0;
  if (maxR) {
    const dd = dist(h, aim);
    if (dd > maxR) a = { x: h.x + ((aim.x - h.x) / dd) * maxR, z: h.z + ((aim.z - h.z) / dd) * maxR };
  }
  const k = haste(m);
  h.action = { id, motion: d.motion, rank: d.rank, color: d.color, t: 0, dur: d.dur / k, hitAt: d.hitAt / k, hitN: 0, done: false, aim: a, from: { x: h.x, z: h.z } };
  h.moveTo = null;
  if (id !== "basic") w.events.push({ type: "cast", skill: id, x: a.x, z: a.z, color: d.color, rank: d.rank });
}

function deny(w: World, reason: string) {
  w.events.push({ type: "denied", reason });
}

/** 스킬을 지금 쓸 수 있는지 (안 되면 이유를 알림) */
function ready(w: World, id: string) {
  const h = w.hero;
  const s = skillOf(h.cls, id);
  if (!s || s.kind !== "active") return false;
  const R = CLASS_SKILLS[h.cls].resource;
  if (rankOf(h.build, id) <= 0) return deny(w, `${s.name}: 아직 배우지 않은 스킬 (T 스킬창)`), false;
  if ((h.cd[id] ?? 0) > 0) return deny(w, `${s.name}: ${Math.ceil(h.cd[id])}초 뒤에 쓸 수 있습니다`), false;
  const cost = skillCost(h, id);
  if (s.effect.t !== "channel" && h.res < cost) return deny(w, `${R.name}이(가) 부족합니다 (${s.name}: ${cost})`), false;
  if (s.effect.t === "channel" && h.res <= 0) return deny(w, `${R.name}이(가) 부족합니다`), false;
  return true;
}

function stepHero(w: World, inp: Input, env: Env, dt: number) {
  const h = w.hero;
  const R = CLASS_SKILLS[h.cls].resource;
  h.sinceHurt += dt;
  h.sinceCombat += dt;
  h.moving = false;
  h.speed = 0;
  for (const k of Object.keys(h.cd)) h.cd[k] = Math.max(0, h.cd[k] - dt);
  // 강화·지속 회복
  let buffsChanged = false;
  for (const b of h.buffs) b.t -= dt;
  if (h.buffs.some((b) => b.t <= 0)) {
    h.buffs = h.buffs.filter((b) => b.t > 0);
    buffsChanged = true;
  }
  if (buffsChanged) refreshHero(h);
  const m = heroMods(h);
  if (!h.dead) {
    for (const o of h.hot) {
      o.t -= dt;
      h.hp = Math.min(h.maxHp, h.hp + o.rate * h.maxHp * dt);
    }
    h.hot = h.hot.filter((o) => o.t > 0);
    if (m.regen) h.hp = Math.min(h.maxHp, h.hp + m.regen * dt);
  }
  // 자원: 싸우는 중 / 싸움 밖 이동 / 쉬는 중 (교수 집중력은 걷고 쉬면 차고 싸우면 닳음)
  const fighting = h.sinceCombat < HERO.combatWindow;
  if (inp.toggleRun) h.run = !h.run;
  if (h.dead) {
    h.channel = null;
    return;
  }

  if (inp.target !== undefined) {
    h.targetId = inp.target;
    if (inp.target != null) h.moveTo = null;
  }
  if (inp.moveTo) {
    h.moveTo = inp.moveTo;
    h.targetId = null;
  }
  let target = enemyById(w, h.targetId);
  if (target && !alive(target)) {
    h.targetId = null;
    target = undefined;
  }
  const speed = (h.run ? HERO.run : HERO.walk) * (1 + (m.speedPct ?? 0) / 100);
  const fwd = { x: h.x + Math.sin(h.heading) * 4, z: h.z + Math.cos(h.heading) * 4 };
  /** 스킬 겨냥점: 커서 → 겨눈 적 → 가까운 적 → 앞쪽 */
  const aimPoint = (): Vec2 => inp.aim ?? (target ? { x: target.x, z: target.z } : undefined) ?? nearestEnemy(w, h, HERO.autoTarget * 1.6) ?? fwd;

  const regenRes = (moving: boolean) => {
    const rate = fighting ? R.combat : moving ? R.move : R.idle;
    const k = rate > 0 ? 1 + (m.resRegenPct ?? 0) / 100 : 1;
    h.res = Math.max(0, Math.min(h.resMax, h.res + rate * k * dt));
  };

  // ---- 진행 중인 동작
  if (h.action) {
    h.channel = null;
    stepAction(w, env, dt);
    regenRes(false);
    return;
  }

  // ---- 채널 스킬 (누르고 있는 동안)
  const chId = inp.channel && skillOf(h.cls, inp.channel)?.effect.t === "channel" ? inp.channel : null;
  if (chId && (h.channel === chId || ready(w, chId)) && h.res > 0) {
    const d = actionDef(h, chId);
    const e = d.effect as Extract<Effect, { t: "channel" }>;
    if (h.channel !== chId) w.events.push({ type: "cast", skill: chId, x: h.x, z: h.z, color: d.color, rank: d.rank });
    h.channel = chId;
    h.res = Math.max(0, h.res - d.cost * (1 - (m.costPct ?? 0) / 100) * dt);
    h.sinceCombat = 0;
    let dir: Vec2 | null = inp.move && Math.hypot(inp.move.x, inp.move.z) > 0.12 ? inp.move : null;
    if (!dir && inp.aim && dist(h, inp.aim) > 0.6) dir = { x: (inp.aim.x - h.x) / dist(h, inp.aim), z: (inp.aim.z - h.z) / dist(h, inp.aim) };
    if (dir) {
      const l = Math.hypot(dir.x, dir.z);
      const v = speed * e.move;
      const mv = walk(env, h, (dir.x / l) * v * dt, (dir.z / l) * v * dt);
      h.moving = mv > 1e-4;
      h.speed = mv / dt;
    }
    h.channelTick -= dt * haste(m);
    if (h.channelTick <= 0) {
      h.channelTick = e.tick;
      const mul = heroMul(w, chId);
      for (const en of enemiesIn(w, h.x, h.z, 0, e.radius)) damage(w, en, e.dmg, mul, statusOf(e), h);
    }
    return;
  }
  if (h.channel && inp.channel === h.channel && h.res <= 0) deny(w, `${R.name}이(가) 부족합니다`);
  h.channel = null;

  // ---- 스킬 쓰기
  if (inp.cast && ready(w, inp.cast)) {
    const s = skillOf(h.cls, inp.cast)!;
    if (s.effect.t !== "channel") {
      startAction(w, inp.cast, aimPoint());
      regenRes(false);
      return;
    }
  }

  // ---- 공격 버튼: 겨눈 적이 없으면 가까운 적을 자동으로 (Shift 제자리 공격은 커서 쪽)
  if (inp.attack && inp.standStill) {
    startAction(w, "basic", inp.aim ?? fwd);
    return;
  }
  if (inp.attack && !target) {
    const n = nearestEnemy(w, h, HERO.autoTarget);
    if (n) {
      h.targetId = n.id;
      target = n;
      h.moveTo = null;
    }
  }

  let dir: Vec2 | null = null;
  let mag = 1;
  if (inp.move && Math.hypot(inp.move.x, inp.move.z) > 0.12) {
    // 조이스틱이 우선 (클릭 이동 취소). 겨눈 적은 공격 버튼용으로 남김
    h.moveTo = null;
    mag = Math.min(1, Math.hypot(inp.move.x, inp.move.z));
    dir = { x: inp.move.x / mag, z: inp.move.z / mag };
    if (inp.attack) dir = null; // 공격 버튼을 누르고 있으면 제자리에서
  } else if (target) {
    const d = dist(h, target);
    if (d > basicReach(h, target)) dir = { x: (target.x - h.x) / d, z: (target.z - h.z) / d };
  } else if (h.moveTo) {
    const d = dist(h, h.moveTo);
    if (d < 0.3) h.moveTo = null;
    else dir = { x: (h.moveTo.x - h.x) / d, z: (h.moveTo.z - h.z) / d };
  }

  if (dir) {
    h.heading = turn(h.heading, Math.atan2(dir.x, dir.z), dt * 14);
    const grade = env.grade ? Math.max(0, env.grade(h.x, h.z, h.x + dir.x, h.z + dir.z)) : 0;
    const v = speed * mag * (1 - 0.4 * Math.min(1, grade));
    const moved = walk(env, h, dir.x * v * dt, dir.z * v * dt);
    h.moving = moved > 1e-4;
    h.speed = moved / dt;
    if (!h.moving && h.moveTo) h.moveTo = null; // 막힌 곳을 눌렀으면 멈춤
  }
  regenRes(h.moving);

  // 사정거리 안: 기본 공격 (적을 누르면 쓰러질 때까지 — 디아블로처럼)
  if (target && dist(h, target) <= basicReach(h, target)) startAction(w, "basic", target);
  else if (inp.attack && !target && !dir) startAction(w, "basic", fwd);

  // 회복 (싸움에서 벗어난 뒤)
  const engaged = w.enemies.some((e) => alive(e) && e.state !== "idle" && e.state !== "wander" && e.state !== "return");
  if (!engaged && h.sinceHurt > HERO.regenDelay) h.hp = Math.min(h.maxHp, h.hp + HERO.regen * dt);
}

/** 효과 실행 (맞히는 순간) */
function fire(w: World, a: HeroAction, eff: Effect) {
  const h = w.hero;
  const id = a.id;
  const mul = heroMul(w, id === "basic" ? null : id);
  const st = statusOf(eff);
  const R = CLASS_SKILLS[h.cls].resource;
  const s = id === "basic" ? null : skillOf(h.cls, id);
  switch (eff.t) {
    case "melee": {
      const hits = enemiesIn(w, h.x, h.z, h.heading, eff.range, eff.arc);
      for (const e of hits) damage(w, e, eff.dmg, mul, st, h);
      if (hits.length && id === "basic") h.res = Math.min(h.resMax, h.res + R.onHit + (hits.length - 1) * R.onHit * 0.4);
      w.events.push({ type: "impact", skill: id, style: "slash", x: h.x, z: h.z, radius: eff.range, color: a.color, rank: a.rank, heading: h.heading, arc: eff.arc, kind: "melee" });
      break;
    }
    case "projectile": {
      const n = eff.count ?? 1;
      const spread = ((eff.spread ?? 0) * Math.PI) / 180;
      const base = angTo(h, a.aim);
      for (let i = 0; i < n; i++) {
        const ang = n > 1 ? base - spread / 2 + (spread * i) / (n - 1) : base;
        w.projectiles.push({
          id: w.nextId++,
          skill: id,
          x: h.x + Math.sin(ang) * 0.6,
          z: h.z + Math.cos(ang) * 0.6,
          dx: Math.sin(ang),
          dz: Math.cos(ang),
          speed: eff.speed,
          left: eff.range,
          radius: eff.radius,
          dmg: eff.dmg,
          mul,
          status: st,
          pierce: eff.pierce ?? 0,
          explode: eff.explode ?? 0,
          hit: [],
          shape: eff.shape ?? "ball",
          color: a.color,
          rank: a.rank,
          ally: false,
        });
      }
      break;
    }
    case "area": {
      const at = eff.at === "self" ? { x: h.x, z: h.z } : a.aim;
      const p: Pending = { t: eff.delay ?? 0, skill: id, x: at.x, z: at.z, radius: eff.radius, dmg: eff.dmg, mul, status: st, color: a.color, rank: a.rank };
      if (p.t > 0) {
        w.pending.push(p);
        w.events.push({ type: "impact", skill: id, style: "spark", x: at.x, z: at.z, radius: eff.radius, color: a.color, rank: a.rank, kind: "telegraph" });
      } else explodeAt(w, p);
      break;
    }
    case "zone": {
      const at = eff.at === "self" ? { x: h.x, z: h.z } : a.aim;
      w.zones.push({ id: w.nextId++, skill: id, x: at.x, z: at.z, radius: eff.radius, t: 0, dur: eff.dur, tick: eff.tick, tickT: 0, dmg: eff.dmg, mul, status: st, heal: eff.heal ?? 0, color: a.color, rank: a.rank });
      break;
    }
    case "leap": {
      for (const e of enemiesIn(w, h.x, h.z, 0, eff.radius)) damage(w, e, eff.dmg, mul, st, h);
      w.events.push({ type: "impact", skill: id, style: "ring", x: h.x, z: h.z, radius: eff.radius, color: a.color, rank: a.rank, kind: "leap" });
      break;
    }
    case "chain": {
      let from: Vec2 = { x: h.x, z: h.z };
      const pts: Vec2[] = [{ x: h.x, z: h.z }];
      const done: number[] = [];
      let first = nearestEnemy(w, a.aim, 4) ?? nearestEnemy(w, h, eff.range);
      if (first && dist(h, first) > eff.range + 2) first = undefined;
      let cur = first;
      for (let i = 0; i <= eff.jumps && cur; i++) {
        damage(w, cur, eff.dmg, mul * Math.pow(0.92, i), st, from);
        done.push(cur.id);
        pts.push({ x: cur.x, z: cur.z });
        from = cur;
        cur = nearestEnemy(w, cur, eff.jumpRange, done);
      }
      if (pts.length === 1) pts.push({ x: a.aim.x, z: a.aim.z });
      w.events.push({ type: "chain", pts, color: a.color, rank: a.rank });
      break;
    }
    case "buff": {
      h.buffs = h.buffs.filter((b) => b.id !== id);
      h.buffs.push({ id, icon: s?.icon ?? "✨", t: eff.dur, dur: eff.dur, mods: eff.mods, color: a.color });
      if (eff.heal) heal(w, eff.heal * h.maxHp);
      if (eff.res) h.res = Math.min(h.resMax, h.res + eff.res);
      refreshHero(h);
      w.events.push({ type: "impact", skill: id, style: "pillar", x: h.x, z: h.z, radius: 2, color: a.color, rank: a.rank, kind: "buff" });
      break;
    }
    case "heal": {
      heal(w, eff.pct * h.maxHp);
      if (eff.hot) h.hot.push({ rate: eff.hot, t: eff.dur ?? 5 });
      if (eff.res) h.res = Math.min(h.resMax, h.res + eff.res);
      w.events.push({ type: "impact", skill: id, style: "pillar", x: h.x, z: h.z, radius: 1.6, color: a.color, rank: a.rank, kind: "heal" });
      break;
    }
    case "summon": {
      // 같은 스킬로 부른 동료는 새로 부르면 바뀜
      w.allies = w.allies.filter((x) => x.skill !== id);
      for (let i = 0; i < eff.count; i++) {
        const ang = h.heading + Math.PI + (i - (eff.count - 1) / 2) * 0.9;
        w.allies.push({
          id: w.nextId++,
          skill: id,
          look: eff.look,
          x: h.x + Math.sin(ang) * 1.8,
          z: h.z + Math.cos(ang) * 1.8,
          heading: h.heading,
          t: 0,
          dur: eff.dur,
          hp: eff.hp,
          maxHp: eff.hp,
          dmg: eff.dmg,
          mul,
          ranged: !!eff.ranged,
          atk: 0.3 * i,
          swing: 0,
          speed: 0,
          targetId: null,
          color: a.color,
        });
      }
      w.events.push({ type: "impact", skill: id, style: "burst", x: h.x, z: h.z, radius: 2.5, color: a.color, rank: a.rank, kind: "summon" });
      break;
    }
    case "dash":
    case "channel":
    case "passive":
      break;
  }
}

function heal(w: World, amount: number) {
  const h = w.hero;
  const before = h.hp;
  h.hp = Math.min(h.maxHp, h.hp + amount);
  if (h.hp - before >= 1) w.events.push({ type: "heal", amount: Math.round(h.hp - before) });
}

function explodeAt(w: World, p: Pending) {
  for (const e of enemiesIn(w, p.x, p.z, 0, p.radius)) damage(w, e, p.dmg, p.mul, p.status, p);
  w.events.push({ type: "impact", skill: p.skill, style: "ring", x: p.x, z: p.z, radius: p.radius, color: p.color, rank: p.rank, kind: p.kind ?? "area" });
}

function stepAction(w: World, env: Env, dt: number) {
  const h = w.hero;
  const a = h.action!;
  const eff = actionDef(h, a.id).effect;
  a.t += dt;
  if (eff.t === "leap") {
    // 포물선 점프: 수평 위치를 선형으로 (높이는 렌더 쪽). 막힌 곳(절벽·지도 밖)이면 갈 수 있는 데까지만
    const u = Math.min(1, a.t / a.dur);
    const tx = a.from.x + (a.aim.x - a.from.x) * u;
    const tz = a.from.z + (a.aim.z - a.from.z) * u;
    const dx = tx - h.x;
    const dz = tz - h.z;
    if (env.canStep(h.x, h.z, h.x + dx, h.z + dz) || (env.grade && env.grade(h.x, h.z, h.x + dx, h.z + dz) < 2.5)) {
      h.x = tx;
      h.z = tz;
    }
  } else if (eff.t === "dash") {
    // 돌진: 동작 시간 동안 겨냥점까지 (twice 면 갔다가 되돌아옴), 지나가며 닿은 적을 한 번씩 침
    const half = eff.twice ? a.dur / 2 : a.dur;
    let u = Math.min(1, a.t / half);
    if (eff.twice && a.t > half) {
      if (!a.back) {
        a.back = true;
        a.hitIds = [];
      }
      u = Math.max(0, 1 - (a.t - half) / half);
    }
    const tx = a.from.x + (a.aim.x - a.from.x) * u;
    const tz = a.from.z + (a.aim.z - a.from.z) * u;
    walk(env, h, tx - h.x, tz - h.z);
    h.moving = true;
    h.speed = 14;
    a.hitIds ??= [];
    const mul = heroMul(w, a.id);
    for (const e of enemiesIn(w, h.x, h.z, 0, eff.width / 2 + 0.4)) {
      if (a.hitIds.includes(e.id)) continue;
      a.hitIds.push(e.id);
      damage(w, e, eff.dmg, mul, statusOf(eff), h);
    }
  } else if (eff.t !== "buff" && eff.t !== "heal" && eff.t !== "summon" && !(eff.t === "area" && eff.at === "self")) {
    // 커서 쪽으로 몸을 돌림
    h.heading = turn(h.heading, angTo(h, a.aim), dt * 12);
  }
  if (eff.t === "melee" && (eff.hits ?? 1) > 1) {
    // 연타: 맞히는 순간부터 나머지 동작 동안 고르게
    const n = eff.hits!;
    const gap = ((a.dur - a.hitAt) * 0.8) / n;
    while (a.hitN < n && a.t >= a.hitAt + a.hitN * gap) {
      a.hitN++;
      fire(w, a, eff);
    }
    a.done = a.hitN >= n;
  } else if (!a.done && a.t >= a.hitAt) {
    a.done = true;
    if (eff.t === "dash") w.events.push({ type: "impact", skill: a.id, style: "burst", x: h.x, z: h.z, radius: eff.width, color: a.color, rank: a.rank, kind: "dash" });
    else fire(w, a, eff);
  }
  if (a.t >= a.dur) h.action = null;
}

// ---------------------------------------------------------------- 투사체·장판·동료
function stepProjectiles(w: World, dt: number) {
  for (const p of w.projectiles) {
    const s = p.speed * dt;
    p.x += p.dx * s;
    p.z += p.dz * s;
    p.left -= s;
    for (const e of w.enemies) {
      if (!alive(e) || p.hit.includes(e.id)) continue;
      if (Math.hypot(e.x - p.x, e.z - p.z) > p.radius + ENEMIES[e.kind].radius) continue;
      p.hit.push(e.id);
      damage(w, e, p.dmg, p.mul, p.status, p, !p.ally);
      if (!p.ally && p.skill === "basic") {
        const R = CLASS_SKILLS[w.hero.cls].resource;
        w.hero.res = Math.min(w.hero.resMax, w.hero.res + R.onHit);
      }
      if (p.explode) explodeAt(w, { t: 0, kind: "explode", skill: p.skill, x: p.x, z: p.z, radius: p.explode, dmg: [p.dmg[0] * 0.6, p.dmg[1] * 0.6], mul: p.mul, status: p.status, color: p.color, rank: p.rank });
      else w.events.push({ type: "impact", skill: p.skill, style: "spark", x: p.x, z: p.z, radius: 0.8, color: p.color, rank: p.rank, kind: "proj" });
      if (p.hit.length > p.pierce) {
        p.left = 0;
        break;
      }
    }
  }
  w.projectiles = w.projectiles.filter((p) => p.left > 0);
  for (const p of w.pending) {
    p.t -= dt;
    if (p.t <= 0) explodeAt(w, p);
  }
  w.pending = w.pending.filter((p) => p.t > 0);
}

function stepZones(w: World, dt: number) {
  const h = w.hero;
  for (const z of w.zones) {
    z.t += dt;
    z.tickT -= dt;
    if (z.tickT <= 0) {
      z.tickT = z.tick;
      for (const e of enemiesIn(w, z.x, z.z, 0, z.radius)) damage(w, e, z.dmg, z.mul, { ...z.status, knock: 0 }, null);
      if (z.heal && !h.dead && dist(h, z) <= z.radius) h.hp = Math.min(h.maxHp, h.hp + z.heal * h.maxHp);
    }
  }
  w.zones = w.zones.filter((z) => z.t < z.dur);
}

/** 동료: 주인공 둘레 12 m 안의 적을 찾아 싸우고, 없으면 따라다님 */
function stepAllies(w: World, env: Env, dt: number) {
  const h = w.hero;
  for (const a of w.allies) {
    a.t += dt;
    a.atk -= dt;
    a.swing = Math.max(0, a.swing - dt * 3);
    a.speed = 0;
    let tg = enemyById(w, a.targetId);
    if (!tg || !alive(tg) || dist(tg, h) > 16) {
      tg = nearestEnemy(w, a, 12);
      if (tg && dist(tg, h) > 14) tg = undefined;
      a.targetId = tg?.id ?? null;
    }
    const reach = a.ranged ? 8 : 1.4 + (tg ? ENEMIES[tg.kind].radius : 0);
    const goal = tg ?? (dist(a, h) > 3.5 ? h : null);
    if (goal) {
      const d = dist(a, goal);
      const want = tg ? reach : 2.5;
      a.heading = turn(a.heading, angTo(a, goal), dt * 10);
      if (d > want) {
        const v = Math.min(d - want, (dist(a, h) > 12 ? HERO.run * 1.3 : HERO.run * 0.85) * dt);
        a.speed = walk(env, a, ((goal.x - a.x) / d) * v, ((goal.z - a.z) / d) * v) / dt;
        if (a.speed < 0.01 && dist(a, h) > 20) {
          // 막혀서 멀어졌으면 주인공 곁으로
          a.x = h.x - Math.sin(h.heading) * 1.5;
          a.z = h.z - Math.cos(h.heading) * 1.5;
        }
      }
    }
    if (tg && dist(a, tg) <= reach + 0.2 && a.atk <= 0) {
      a.atk = a.ranged ? 1.1 : 0.9;
      a.swing = 1;
      if (a.ranged) {
        const ang = angTo(a, tg);
        w.projectiles.push({ id: w.nextId++, skill: a.skill, x: a.x, z: a.z, dx: Math.sin(ang), dz: Math.cos(ang), speed: 20, left: 12, radius: 0.5, dmg: a.dmg, mul: a.mul, status: {}, pierce: 0, explode: 0, hit: [], shape: "ball", color: a.color, rank: 1, ally: true });
      } else damage(w, tg, a.dmg, a.mul, { knock: 0.3 }, a, false);
    }
  }
  w.allies = w.allies.filter((a) => a.t < a.dur && a.hp > 0);
}

const PURIFY_TIME = 1.3;
const FLEE_TIME = 2.6;

function stepEnemy(w: World, e: Enemy, env: Env, dt: number) {
  const def = ENEMIES[e.kind];
  const h = w.hero;
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt * 6);
  e.speed = 0;
  if (alive(e)) {
    // 지속 피해 (1초마다 묶어서)
    if (e.dotT > 0) {
      e.dotT -= dt;
      e.dotAcc += e.dot * dt;
      if (e.dotAcc >= 1 || e.dotT <= 0) {
        const d = Math.round(e.dotAcc);
        e.dotAcc = 0;
        if (d > 0) {
          e.hp -= d;
          w.events.push({ type: "hit", id: e.id, dmg: d, x: e.x, z: e.z, crit: false });
          if (e.hp <= 0) {
            e.hp = 0;
            e.stun = 0;
            e.dotT = 0;
            setEnemy(e, "purifying");
            e.pounce = 0;
            return;
          }
        }
      }
    }
    if (e.slowT > 0) {
      e.slowT -= dt;
      if (e.slowT <= 0) e.slow = 0;
    }
  }
  if (e.stun > 0 && alive(e)) {
    e.stun = Math.max(0, e.stun - dt);
    return;
  }
  const sp = 1 - Math.min(0.85, e.slow);
  const dHero = dist(e, h);
  const dHome = dist(e, e.home);
  const move = (tx: number, tz: number, v: number) => {
    const d = Math.hypot(tx - e.x, tz - e.z);
    if (d < 1e-3) return 0;
    const s = Math.min(d, v * sp * dt);
    e.heading = turn(e.heading, Math.atan2(tx - e.x, tz - e.z), dt * 9);
    const m = walk(env, e, ((tx - e.x) / d) * s, ((tz - e.z) / d) * s);
    e.speed = m / dt;
    return m;
  };

  switch (e.state) {
    case "idle":
      if (!h.dead && dHero < def.aggro) setEnemy(e, "chase");
      else if (e.t > 2 + (e.id % 3)) {
        const a = rand(w) * Math.PI * 2;
        const r = 1.5 + rand(w) * 4;
        e.wanderTo = { x: e.home.x + Math.cos(a) * r, z: e.home.z + Math.sin(a) * r };
        setEnemy(e, "wander");
      }
      break;
    case "wander":
      if (!h.dead && dHero < def.aggro) setEnemy(e, "chase");
      else if (!e.wanderTo || move(e.wanderTo.x, e.wanderTo.z, def.speed * 0.45) < 1e-4 || e.t > 4) setEnemy(e, "idle");
      break;
    case "chase":
      if (h.dead || dHome > def.leash) setEnemy(e, "return");
      else if (dHero <= def.reach + 0.05) {
        setEnemy(e, "windup");
        e.struck = false;
      } else move(h.x, h.z, def.speed);
      break;
    case "windup":
      // 공격 예고: 웅크리며 주인공 쪽을 봄 (이때 피하면 안 맞음). 느려지면 예고도 길어짐
      e.heading = turn(e.heading, angTo(e, h), dt * 8);
      e.pounce = Math.min(1, e.t / (def.windup / sp));
      if (e.t >= def.windup / sp) setEnemy(e, "strike");
      break;
    case "strike":
      e.pounce = 1 - e.t / def.strike;
      if (!e.struck && e.t >= def.strike * 0.5) {
        e.struck = true;
        // 점프·돌진 중(공중·빠름)에는 맞지 않음
        const t = h.action ? actionDef(h, h.action.id).effect.t : null;
        const evade = t === "leap" || t === "dash";
        if (!h.dead && !evade && dHero <= def.reach * 1.35) {
          const armor = heroMods(h).armor ?? 0;
          const raw = def.dmg[0] + rand(w) * (def.dmg[1] - def.dmg[0]);
          const dmg = Math.max(1, Math.round(raw * (1 - armor / (armor + 50))));
          h.hp -= dmg;
          h.sinceHurt = 0;
          h.sinceCombat = 0;
          w.events.push({ type: "heroHit", dmg });
          if (h.hp <= 0) heroDown(w);
        }
      }
      if (e.t >= def.strike) setEnemy(e, "recover");
      break;
    case "recover":
      e.pounce = 0;
      if (e.t >= def.recover / sp) setEnemy(e, h.dead ? "return" : "chase");
      break;
    case "return":
      if (move(e.home.x, e.home.z, def.speed * 0.8) < 1e-4 || dHome < 0.5) {
        e.hp = e.maxHp;
        setEnemy(e, "idle");
      } else if (!h.dead && dHero < def.aggro * 0.6 && dHome < def.leash * 0.7) setEnemy(e, "chase");
      break;
    case "purifying":
      // 빛에 싸여 변이가 풀림 (그 자리에서)
      e.purify = Math.min(1, e.t / PURIFY_TIME);
      if (e.t >= PURIFY_TIME) {
        setEnemy(e, "purified");
        h.xp += def.xp;
        const R = CLASS_SKILLS[h.cls].resource;
        h.res = Math.min(h.resMax, h.res + R.onKill);
        w.events.push({ type: "purified", id: e.id, kind: e.kind, xp: def.xp, x: e.x, z: e.z });
        const L = levelFromXp(h.xp);
        if (L > h.level) {
          h.level = L;
          refreshHero(h);
          h.hp = h.maxHp;
          w.events.push({ type: "levelUp", level: L });
        }
      }
      break;
    case "purified": {
      // 원래 다람쥐로 돌아가 사람에게서 멀리 숲으로 달아남
      const a = Math.atan2(e.x - h.x, e.z - h.z);
      move(e.x + Math.sin(a) * 5, e.z + Math.cos(a) * 5, 5.5 / sp);
      if (e.t >= FLEE_TIME) setEnemy(e, "gone");
      break;
    }
    case "gone":
      break;
  }
}

/** 몸이 겹치지 않게 밀어냄 (적끼리, 적과 주인공) */
function separate(w: World, env: Env) {
  const h = w.hero;
  const live = w.enemies.filter((e) => e.state !== "gone" && e.state !== "purified");
  const airborne = h.action && actionDef(h, h.action.id).effect.t === "leap";
  for (let i = 0; i < live.length; i++) {
    const a = live[i];
    const ra = ENEMIES[a.kind].radius;
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j];
      const r = ra + ENEMIES[b.kind].radius;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d < r && d > 1e-4) {
        const push = (r - d) / 2;
        walk(env, a, (-dx / d) * push, (-dz / d) * push);
        walk(env, b, (dx / d) * push, (dz / d) * push);
      }
    }
    if (h.dead || airborne) continue;
    const r = ra + 0.35;
    const dx = a.x - h.x;
    const dz = a.z - h.z;
    const d = Math.hypot(dx, dz);
    if (d < r && d > 1e-4) walk(env, a, (dx / d) * (r - d), (dz / d) * (r - d));
  }
}

// ---------------------------------------------------------------- 거점·웨이포인트
/** 거점 탈환: 웨이포인트 7 m 안에 들어갔고 둘레 22 m 안에 변이 동물이 없으면 웨이포인트 설치 */
export const CAPTURE_R = 7;
export const GUARD_R = 22;
function stepWaypoints(w: World) {
  const h = w.hero;
  if (h.dead) return;
  for (const p of w.waypoints) {
    if (p.active || dist(h, p) > CAPTURE_R) continue;
    if (w.enemies.some((e) => alive(e) && dist(e, p) < GUARD_R)) continue;
    p.active = true;
    w.events.push({ type: "waypoint", id: p.id, name: p.name });
  }
}

/** 남은 거점 수비대 (탈환 전 표시용) */
export function guardsLeft(w: World, p: Waypoint) {
  return w.enemies.filter((e) => alive(e) && dist(e, p) < GUARD_R).length;
}

/** 웨이포인트 이동 (열린 곳만) — 동료도 함께 */
export function travel(w: World, id: string) {
  const p = w.waypoints.find((q) => q.id === id);
  const h = w.hero;
  if (!p || !p.active || h.dead) return false;
  h.x = p.x;
  h.z = p.z;
  h.moveTo = null;
  h.targetId = null;
  h.action = null;
  h.channel = null;
  for (const a of w.allies) {
    a.x = p.x + (rand(w) - 0.5) * 3;
    a.z = p.z + (rand(w) - 0.5) * 3;
  }
  w.events.push({ type: "travel", id });
  return true;
}

function heroDown(w: World) {
  const h = w.hero;
  h.hp = 0;
  h.dead = true;
  h.action = null;
  h.channel = null;
  h.targetId = null;
  h.moveTo = null;
  w.allies = [];
  w.zones = [];
  w.pending = [];
  w.events.push({ type: "heroDown", xpLost: xpLossOnDeath(h.xp) });
}

/**
 * 사망 후 부활: 액트 시작 마을(우이동)에서. 잃는 것은 경험치만 (현재 레벨에서 모은 것의 10%, 레벨은 내려가지 않음).
 * 탈환한 거점의 웨이포인트는 그대로 → 지도에서 바로 이동. 정화 안 된 적은 제자리로 돌아가 체력이 다 참.
 */
export function respawn(w: World) {
  const h = w.hero;
  h.xp -= xpLossOnDeath(h.xp);
  h.dead = false;
  h.buffs = [];
  h.hot = [];
  h.cd = {};
  refreshHero(h);
  h.hp = h.maxHp;
  h.res = CLASS_SKILLS[h.cls].resource.start;
  h.x = w.start.x;
  h.z = w.start.z;
  h.heading = w.startHeading;
  h.sinceHurt = 99;
  for (const e of w.enemies) {
    if (!alive(e)) continue;
    e.x = e.home.x;
    e.z = e.home.z;
    e.hp = e.maxHp;
    e.pounce = 0;
    e.stun = 0;
    e.slowT = e.dotT = 0;
    setEnemy(e, "idle");
  }
}
