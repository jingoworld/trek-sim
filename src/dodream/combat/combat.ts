/**
 * 두드림 온라인 전투 계산.
 * 렌더링(Three.js)과 분리된 순수 계산 — 같은 입력·같은 시드면 같은 결과 (수치 조정·테스트 쉽게, CLAUDE.md 7절).
 *
 * 좌표: 수평면 (x, z), 방향 heading 은 dir = (sin h, cos h).
 * 높이·경사는 Env 로 주입 (지형 데이터는 렌더 쪽이 가짐).
 */
import { levelFromXp, xpLossOnDeath } from "./progress";
import { FURY_DECAY, FURY_MAX, LEAP_MAX, SHOUT_BUFF, SHOUT_MUL, SKILLS, WHIRL_SPEED, WHIRL_TICK, type SkillId } from "./skills";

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
}

// ---------------------------------------------------------------- 주인공 (회사원)
export const HERO = {
  maxHp: 100,
  hpPerLevel: 10,
  walk: 4.2, // m/s 걷기
  run: 7.5, // m/s 달리기 (디아블로 2 처럼 R 로 걷기·달리기 전환, 기본 달리기)
  regen: 3, // 싸움에서 벗어나면 초당 회복
  regenDelay: 4, // 마지막으로 맞은 뒤 이만큼 지나야 회복
  autoTarget: 8, // 공격 버튼·스킬 자동 겨냥 거리
};

export interface HeroAction {
  skill: SkillId;
  t: number;
  done: boolean; // 맞히기 끝
  aim: Vec2;
  from: Vec2;
}

export interface Hero {
  x: number;
  z: number;
  heading: number;
  hp: number;
  maxHp: number;
  moving: boolean;
  speed: number;
  run: boolean;
  fury: number;
  /** 스킬별 남은 재사용 대기 */
  cd: Partial<Record<SkillId, number>>;
  /** 지금 하는 동작 (기본 공격·스킬) */
  action: HeroAction | null;
  /** 회오리 중 */
  whirling: boolean;
  whirlTick: number;
  /** 회식 함성 남은 시간 */
  buff: number;
  targetId: number | null;
  moveTo: Vec2 | null;
  dead: boolean;
  sinceHurt: number;
  sinceCombat: number;
  xp: number;
  level: number;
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
  /** 이번 프레임에 쓴 스킬 */
  cast?: SkillId | null;
  /** 회오리 누르고 있음 */
  channel?: boolean;
  /** 걷기·달리기 전환 */
  toggleRun?: boolean;
}

export type CombatEvent =
  | { type: "hit"; id: number; dmg: number; x: number; z: number }
  | { type: "purified"; id: number; kind: EnemyKind; xp: number; x: number; z: number }
  | { type: "heroHit"; dmg: number }
  | { type: "heroDown"; xpLost: number }
  | { type: "levelUp"; level: number; unlocked: SkillId[] }
  | { type: "skill"; skill: SkillId; x: number; z: number }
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
  waypoints: Waypoint[];
  start: Vec2;
  startHeading: number;
  time: number;
  seed: number;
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
export const unlocked = (h: Hero, s: SkillId) => h.level >= SKILLS[s].level;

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

// ---------------------------------------------------------------- 만들기
export function createWorld(
  start: Vec2,
  startHeading: number,
  spawns: { kind: EnemyKind; x: number; z: number }[],
  waypoints: Omit<Waypoint, "active">[] = [],
  seed = 1
): World {
  const hero: Hero = {
    x: start.x,
    z: start.z,
    heading: startHeading,
    hp: HERO.maxHp,
    maxHp: HERO.maxHp,
    moving: false,
    speed: 0,
    run: true,
    fury: 0,
    cd: {},
    action: null,
    whirling: false,
    whirlTick: 0,
    buff: 0,
    targetId: null,
    moveTo: null,
    dead: false,
    sinceHurt: 99,
    sinceCombat: 99,
    xp: 0,
    level: 1,
  };
  const w: World = { hero, enemies: [], waypoints: waypoints.map((p) => ({ ...p, active: p.town })), start, startHeading, time: 0, seed, events: [] };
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
    });
  });
  return w;
}

export const enemyById = (w: World, id: number | null) => (id == null ? undefined : w.enemies.find((e) => e.id === id));

function nearestEnemy(w: World, from: Vec2, max: number) {
  let best: Enemy | undefined;
  let bd = max;
  for (const e of w.enemies) {
    if (!alive(e)) continue;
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
  for (const e of w.enemies) stepEnemy(w, e, env, dt);
  separate(w, env);
  stepWaypoints(w);
}

function setEnemy(e: Enemy, s: EnemyState) {
  e.state = s;
  e.t = 0;
}

/** 적 한 마리에게 피해 (회식 함성 배율 포함). 쓰러지면 정화 시작 */
function damage(w: World, e: Enemy, range: [number, number], knockFrom: Vec2 | null, knock: number, stun = 0) {
  const h = w.hero;
  const dmg = Math.round((range[0] + rand(w) * (range[1] - range[0])) * (h.buff > 0 ? SHOUT_MUL : 1));
  e.hp -= dmg;
  e.flash = 1;
  w.events.push({ type: "hit", id: e.id, dmg, x: e.x, z: e.z });
  if (knockFrom) {
    const d = dist(knockFrom, e);
    if (d > 0.01) {
      e.x += ((e.x - knockFrom.x) / d) * knock;
      e.z += ((e.z - knockFrom.z) / d) * knock;
    }
  }
  if (stun > 0) {
    e.stun = Math.max(e.stun, stun);
    e.pounce = 0;
    if (e.state === "windup" || e.state === "strike") setEnemy(e, "recover");
  }
  h.sinceCombat = 0;
  if (e.hp <= 0) {
    e.hp = 0;
    e.stun = 0;
    setEnemy(e, "purifying");
    e.pounce = 0;
  } else if (e.state === "idle" || e.state === "wander" || e.state === "return") setEnemy(e, "chase");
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

function startAction(w: World, skill: SkillId, aim: Vec2) {
  const h = w.hero;
  const S = SKILLS[skill];
  h.fury -= S.cost;
  if (S.cd) h.cd[skill] = S.cd;
  if (skill !== "shout") h.heading = angTo(h, aim);
  // 점프: 최대 거리로 자름
  let a = aim;
  if (skill === "leap") {
    const d = dist(h, aim);
    if (d > LEAP_MAX) a = { x: h.x + ((aim.x - h.x) / d) * LEAP_MAX, z: h.z + ((aim.z - h.z) / d) * LEAP_MAX };
  }
  h.action = { skill, t: 0, done: false, aim: a, from: { x: h.x, z: h.z } };
  h.moveTo = null;
  if (skill !== "bash") w.events.push({ type: "skill", skill, x: a.x, z: a.z });
}

function stepHero(w: World, inp: Input, env: Env, dt: number) {
  const h = w.hero;
  h.sinceHurt += dt;
  h.sinceCombat += dt;
  h.moving = false;
  h.speed = 0;
  h.buff = Math.max(0, h.buff - dt);
  for (const k of Object.keys(h.cd) as SkillId[]) h.cd[k] = Math.max(0, (h.cd[k] ?? 0) - dt);
  if (h.sinceCombat > 3) h.fury = Math.max(0, h.fury - FURY_DECAY * dt);
  if (inp.toggleRun) h.run = !h.run;
  if (h.dead) {
    h.whirling = false;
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
  const speed = h.run ? HERO.run : HERO.walk;
  const fwd = { x: h.x + Math.sin(h.heading) * 4, z: h.z + Math.cos(h.heading) * 4 };
  /** 스킬 겨냥점: 커서 → 겨눈 적 → 가까운 적 → 앞쪽 */
  const aimPoint = (): Vec2 => inp.aim ?? (target ? { x: target.x, z: target.z } : undefined) ?? nearestEnemy(w, h, HERO.autoTarget) ?? fwd;

  // ---- 진행 중인 동작
  if (h.action) {
    h.whirling = false;
    stepAction(w, env, dt);
    return;
  }

  // ---- 회오리 (누르고 있는 동안)
  if (inp.channel && unlocked(h, "whirl") && h.fury > 0) {
    const S = SKILLS.whirl;
    if (!h.whirling) w.events.push({ type: "skill", skill: "whirl", x: h.x, z: h.z });
    h.whirling = true;
    h.fury = Math.max(0, h.fury - S.cost * dt);
    h.sinceCombat = 0;
    let dir: Vec2 | null = inp.move && Math.hypot(inp.move.x, inp.move.z) > 0.12 ? inp.move : null;
    if (!dir && inp.aim && dist(h, inp.aim) > 0.6) dir = { x: (inp.aim.x - h.x) / dist(h, inp.aim), z: (inp.aim.z - h.z) / dist(h, inp.aim) };
    if (dir) {
      const l = Math.hypot(dir.x, dir.z);
      const v = speed * WHIRL_SPEED;
      const m = walk(env, h, (dir.x / l) * v * dt, (dir.z / l) * v * dt);
      h.moving = m > 1e-4;
      h.speed = m / dt;
    }
    h.whirlTick -= dt;
    if (h.whirlTick <= 0) {
      h.whirlTick = WHIRL_TICK;
      for (const e of enemiesIn(w, h.x, h.z, 0, S.range!)) damage(w, e, S.dmg!, h, 0.15);
    }
    return;
  }
  if (h.whirling && inp.channel && h.fury <= 0) w.events.push({ type: "denied", reason: "열정이 부족합니다" });
  h.whirling = false;

  // ---- 스킬 쓰기
  if (inp.cast) {
    const S = SKILLS[inp.cast];
    if (!unlocked(h, inp.cast)) w.events.push({ type: "denied", reason: `${S.name}: 레벨 ${S.level}에 열립니다` });
    else if ((h.cd[inp.cast] ?? 0) > 0) w.events.push({ type: "denied", reason: `${S.name}: ${Math.ceil(h.cd[inp.cast] ?? 0)}초 뒤에 쓸 수 있습니다` });
    else if (h.fury < S.cost) w.events.push({ type: "denied", reason: `열정이 부족합니다 (${S.name}: ${S.cost})` });
    else if (inp.cast !== "whirl") {
      startAction(w, inp.cast, aimPoint());
      return;
    }
  }

  // ---- 공격 버튼: 겨눈 적이 없으면 가까운 적을 자동으로 (Shift 제자리 공격은 커서 쪽)
  if (inp.attack && inp.standStill) {
    startAction(w, "bash", inp.aim ?? fwd);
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

  const B = SKILLS.bash;
  const reachOf = (e: Enemy) => B.range! + ENEMIES[e.kind].radius * 0.6;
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
    if (d > reachOf(target)) dir = { x: (target.x - h.x) / d, z: (target.z - h.z) / d };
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

  // 사정거리 안: 휘두름 (적을 누르면 쓰러질 때까지 — 디아블로처럼)
  if (target && dist(h, target) <= reachOf(target)) startAction(w, "bash", target);
  else if (inp.attack && !target && !dir) startAction(w, "bash", fwd);

  // 회복 (싸움에서 벗어난 뒤)
  const engaged = w.enemies.some((e) => alive(e) && e.state !== "idle" && e.state !== "wander" && e.state !== "return");
  if (!engaged && h.sinceHurt > HERO.regenDelay) h.hp = Math.min(h.maxHp, h.hp + HERO.regen * dt);
}

function stepAction(w: World, env: Env, dt: number) {
  const h = w.hero;
  const a = h.action!;
  const S = SKILLS[a.skill];
  a.t += dt;
  if (a.skill === "leap") {
    // 포물선 점프: 수평 위치를 선형으로 (높이는 렌더 쪽). 막힌 곳(절벽·지도 밖)이면 갈 수 있는 데까지만
    const u = Math.min(1, a.t / S.dur);
    const tx = a.from.x + (a.aim.x - a.from.x) * u;
    const tz = a.from.z + (a.aim.z - a.from.z) * u;
    const dx = tx - h.x;
    const dz = tz - h.z;
    // 점프 중에는 경사를 넘을 수 있지만 지도 밖·아주 높은 절벽은 못 넘음
    if (env.canStep(h.x, h.z, h.x + dx, h.z + dz) || (env.grade && env.grade(h.x, h.z, h.x + dx, h.z + dz) < 2.5)) {
      h.x = tx;
      h.z = tz;
    }
  } else if (a.skill !== "shout") {
    // 커서 쪽으로 몸을 돌림
    h.heading = turn(h.heading, angTo(h, a.aim), dt * 12);
  }
  if (!a.done && a.t >= (S.hitAt ?? 0)) {
    a.done = true;
    if (a.skill === "bash") {
      const hits = enemiesIn(w, h.x, h.z, h.heading, S.range!, S.arcDeg);
      hits.forEach((e) => damage(w, e, S.dmg!, h, 0.45));
      if (hits.length) h.fury = Math.min(FURY_MAX, h.fury + S.gain! + (hits.length - 1) * 3);
    } else if (a.skill === "stamp") {
      for (const e of enemiesIn(w, h.x, h.z, h.heading, S.range!, S.arcDeg)) damage(w, e, S.dmg!, h, 0.9, S.stun);
      w.events.push({ type: "skill", skill: "stamp", x: h.x + Math.sin(h.heading) * 1.8, z: h.z + Math.cos(h.heading) * 1.8 });
    } else if (a.skill === "leap") {
      for (const e of enemiesIn(w, h.x, h.z, 0, S.range!)) damage(w, e, S.dmg!, h, 1.2, S.stun);
      w.events.push({ type: "skill", skill: "leap", x: h.x, z: h.z });
    } else if (a.skill === "shout") {
      h.buff = SHOUT_BUFF;
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.15);
      h.fury = Math.min(FURY_MAX, h.fury + 25);
    }
  }
  if (a.t >= S.dur) h.action = null;
}

const PURIFY_TIME = 1.3;
const FLEE_TIME = 2.6;

function stepEnemy(w: World, e: Enemy, env: Env, dt: number) {
  const def = ENEMIES[e.kind];
  const h = w.hero;
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt * 6);
  e.speed = 0;
  if (e.stun > 0 && alive(e)) {
    e.stun = Math.max(0, e.stun - dt);
    return;
  }
  const dHero = dist(e, h);
  const dHome = dist(e, e.home);
  const move = (tx: number, tz: number, v: number) => {
    const d = Math.hypot(tx - e.x, tz - e.z);
    if (d < 1e-3) return 0;
    const s = Math.min(d, v * dt);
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
      // 공격 예고: 웅크리며 주인공 쪽을 봄 (이때 피하면 안 맞음)
      e.heading = turn(e.heading, angTo(e, h), dt * 8);
      e.pounce = Math.min(1, e.t / def.windup);
      if (e.t >= def.windup) setEnemy(e, "strike");
      break;
    case "strike":
      e.pounce = 1 - e.t / def.strike;
      if (!e.struck && e.t >= def.strike * 0.5) {
        e.struck = true;
        // 점프 중(공중)에는 맞지 않음
        const airborne = h.action?.skill === "leap";
        if (!h.dead && !airborne && dHero <= def.reach * 1.35) {
          const dmg = Math.round(def.dmg[0] + rand(w) * (def.dmg[1] - def.dmg[0]));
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
      if (e.t >= def.recover) setEnemy(e, h.dead ? "return" : "chase");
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
        w.events.push({ type: "purified", id: e.id, kind: e.kind, xp: def.xp, x: e.x, z: e.z });
        const L = levelFromXp(h.xp);
        if (L > h.level) {
          const opened = (Object.keys(SKILLS) as SkillId[]).filter((s) => SKILLS[s].level > h.level && SKILLS[s].level <= L);
          h.level = L;
          h.maxHp = HERO.maxHp + HERO.hpPerLevel * (L - 1);
          h.hp = h.maxHp;
          w.events.push({ type: "levelUp", level: L, unlocked: opened });
        }
      }
      break;
    case "purified": {
      // 원래 다람쥐로 돌아가 사람에게서 멀리 숲으로 달아남
      const a = Math.atan2(e.x - h.x, e.z - h.z);
      move(e.x + Math.sin(a) * 5, e.z + Math.cos(a) * 5, 5.5);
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
    if (h.dead || h.action?.skill === "leap") continue;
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

/** 웨이포인트 이동 (열린 곳만) */
export function travel(w: World, id: string) {
  const p = w.waypoints.find((q) => q.id === id);
  const h = w.hero;
  if (!p || !p.active || h.dead) return false;
  h.x = p.x;
  h.z = p.z;
  h.moveTo = null;
  h.targetId = null;
  h.action = null;
  h.whirling = false;
  w.events.push({ type: "travel", id });
  return true;
}

function heroDown(w: World) {
  const h = w.hero;
  h.hp = 0;
  h.dead = true;
  h.action = null;
  h.whirling = false;
  h.targetId = null;
  h.moveTo = null;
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
  h.hp = h.maxHp;
  h.fury = 0;
  h.buff = 0;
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
    setEnemy(e, "idle");
  }
}
