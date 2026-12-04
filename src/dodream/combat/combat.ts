/**
 * 두드림 온라인 전투 계산 (M0).
 * 렌더링(Three.js)과 분리된 순수 계산 — 같은 입력·같은 시드면 같은 결과 (수치 조정·테스트 쉽게, CLAUDE.md 7절).
 *
 * 좌표: 수평면 (x, z), 방향 heading 은 dir = (sin h, cos h).
 * 높이·경사는 Env 로 주입 (지형 데이터는 렌더 쪽이 가짐).
 */
import { levelFromXp, xpLossOnDeath } from "./progress";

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
    speed: 3.4,
    aggro: 13,
    leash: 32,
    reach: 1.5,
    windup: 0.5,
    strike: 0.18,
    recover: 0.95,
    radius: 0.6,
    xp: 14,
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
}

// ---------------------------------------------------------------- 주인공 (M0: 회사원 기본 공격)
export const HERO = {
  maxHp: 100,
  hpPerLevel: 10,
  speed: 4.2, // m/s (쿼터뷰 액션 기준 — 본편 보행 속도 규칙과 별개)
  attack: {
    name: "노트북 가방 휘두르기",
    time: 0.62,
    hitAt: 0.3,
    range: 1.75, // 몸 앞 거리 (+ 적 반경)
    arcCos: Math.cos((65 * Math.PI) / 180), // 앞쪽 ±65°
    dmg: [9, 13] as [number, number],
    knock: 0.45,
  },
  regen: 3, // 싸움에서 벗어나면 초당 회복
  regenDelay: 4, // 마지막으로 맞은 뒤 이만큼 지나야 회복
  autoTarget: 7, // 공격 버튼: 이 거리 안의 가장 가까운 적을 자동 겨냥
};

export interface Hero {
  x: number;
  z: number;
  heading: number;
  hp: number;
  maxHp: number;
  moving: boolean;
  speed: number;
  /** 공격 동작 진행 s (-1 = 공격 중 아님) */
  attackT: number;
  targetId: number | null;
  moveTo: Vec2 | null;
  dead: boolean;
  sinceHurt: number;
  xp: number;
  level: number;
}

export interface Input {
  /** 카메라 기준을 월드로 바꾼 이동 방향 (길이 0~1). 있으면 클릭 이동·추격보다 우선 */
  move: Vec2 | null;
  /** 땅을 눌렀을 때: 그곳으로 이동 (target 해제) */
  moveTo?: Vec2 | null;
  /** 적을 눌렀을 때 */
  target?: number | null;
  /** 공격 버튼을 누르고 있음 */
  attack: boolean;
}

export type CombatEvent =
  | { type: "hit"; id: number; dmg: number; x: number; z: number }
  | { type: "purified"; id: number; kind: EnemyKind; xp: number; x: number; z: number }
  | { type: "heroHit"; dmg: number }
  | { type: "heroDown"; xpLost: number }
  | { type: "levelUp"; level: number }
  | { type: "swing" };

export interface Env {
  /** (x0,z0) → (x1,z1) 로 걸어갈 수 있는지 (경사·지도 밖) */
  canStep(x0: number, z0: number, x1: number, z1: number): boolean;
  /** 오르막 비율 (속도 조절용), 없으면 평지 */
  grade?(x0: number, z0: number, x1: number, z1: number): number;
}

export interface World {
  hero: Hero;
  enemies: Enemy[];
  start: Vec2;
  startHeading: number;
  time: number;
  seed: number;
  events: CombatEvent[];
}

// ---------------------------------------------------------------- 도구
function mulberry(w: World) {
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

// ---------------------------------------------------------------- 만들기
export function createWorld(start: Vec2, startHeading: number, spawns: { kind: EnemyKind; x: number; z: number }[], seed = 1): World {
  const hero: Hero = {
    x: start.x,
    z: start.z,
    heading: startHeading,
    hp: HERO.maxHp,
    maxHp: HERO.maxHp,
    moving: false,
    speed: 0,
    attackT: -1,
    targetId: null,
    moveTo: null,
    dead: false,
    sinceHurt: 99,
    xp: 0,
    level: 1,
  };
  const w: World = { hero, enemies: [], start, startHeading, time: 0, seed, events: [] };
  spawns.forEach((s, i) => {
    const d = ENEMIES[s.kind];
    w.enemies.push({
      id: i + 1,
      kind: s.kind,
      x: s.x,
      z: s.z,
      heading: mulberry(w) * Math.PI * 2,
      hp: d.hp,
      maxHp: d.hp,
      state: "idle",
      t: mulberry(w) * 2,
      home: { x: s.x, z: s.z },
      wanderTo: null,
      flash: 0,
      purify: 0,
      speed: 0,
      pounce: 0,
      struck: false,
    });
  });
  return w;
}

export const enemyById = (w: World, id: number | null) => (id == null ? undefined : w.enemies.find((e) => e.id === id));

// ---------------------------------------------------------------- 한 걸음
export function step(w: World, inp: Input, env: Env, dt: number) {
  w.time += dt;
  stepHero(w, inp, env, dt);
  for (const e of w.enemies) stepEnemy(w, e, env, dt);
  separate(w, env);
}

function setEnemy(e: Enemy, s: EnemyState) {
  e.state = s;
  e.t = 0;
}

function stepHero(w: World, inp: Input, env: Env, dt: number) {
  const h = w.hero;
  h.sinceHurt += dt;
  h.moving = false;
  h.speed = 0;
  if (h.dead) return;

  if (inp.target !== undefined) {
    h.targetId = inp.target;
    if (inp.target != null) h.moveTo = null;
  }
  if (inp.moveTo !== undefined && inp.moveTo) {
    h.moveTo = inp.moveTo;
    h.targetId = null;
  }
  let target = enemyById(w, h.targetId);
  if (target && !alive(target)) {
    h.targetId = null;
    target = undefined;
  }

  // 공격 버튼: 겨눈 적이 없으면 가까운 적을 자동으로
  if (inp.attack && !target) {
    let best: Enemy | undefined;
    let bd = HERO.autoTarget;
    for (const e of w.enemies) {
      if (!alive(e)) continue;
      const d = dist(h, e);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (best) {
      h.targetId = best.id;
      target = best;
      h.moveTo = null;
    }
  }

  const A = HERO.attack;
  // 공격 동작 중에는 움직이지 않음 (한 번 휘두르면 끝까지 — 묵직한 손맛)
  if (h.attackT >= 0) {
    const prev = h.attackT;
    h.attackT += dt;
    if (target) h.heading = turn(h.heading, angTo(h, target), dt * 10);
    if (prev < A.hitAt && h.attackT >= A.hitAt) swingHit(w);
    if (h.attackT >= A.time) h.attackT = -1;
  }
  if (h.attackT < 0) {
    const reachOf = (e: Enemy) => A.range + ENEMIES[e.kind].radius * 0.6;
    let dir: Vec2 | null = null;
    let mag = 1;
    if (inp.move && Math.hypot(inp.move.x, inp.move.z) > 0.12) {
      // 직접 조작이 우선 (클릭 이동 취소). 겨눈 적은 공격 버튼용으로 남김
      h.moveTo = null;
      mag = Math.min(1, Math.hypot(inp.move.x, inp.move.z));
      dir = { x: inp.move.x / mag, z: inp.move.z / mag };
      if (inp.attack) dir = null; // 공격 버튼을 누르고 있으면 제자리에서
    } else if (target) {
      const d = dist(h, target);
      if (d > reachOf(target)) dir = { x: (target.x - h.x) / d, z: (target.z - h.z) / d };
    } else if (h.moveTo) {
      const d = dist(h, h.moveTo);
      if (d < 0.25) h.moveTo = null;
      else dir = { x: (h.moveTo.x - h.x) / d, z: (h.moveTo.z - h.z) / d };
    }

    if (dir) {
      const want = Math.atan2(dir.x, dir.z);
      h.heading = turn(h.heading, want, dt * 14);
      const grade = env.grade ? Math.max(0, env.grade(h.x, h.z, h.x + dir.x, h.z + dir.z)) : 0;
      const v = HERO.speed * mag * (1 - 0.45 * Math.min(1, grade));
      const moved = walk(env, h, dir.x * v * dt, dir.z * v * dt);
      h.moving = moved > 1e-4;
      h.speed = moved / dt;
      if (!h.moving && h.moveTo) h.moveTo = null; // 막힌 곳을 눌렀으면 멈춤
    }

    // 사정거리 안: 공격 시작 (겨눈 적이 있으면 계속 휘두름 — 디아블로처럼 적을 누르면 쓰러질 때까지)
    const inReach = target && dist(h, target) <= reachOf(target);
    if (inReach || (inp.attack && !target && !dir)) {
      h.attackT = 0;
      if (target) h.heading = angTo(h, target);
      w.events.push({ type: "swing" });
    }
  }

  // 회복 (싸움에서 벗어난 뒤)
  const engaged = w.enemies.some((e) => alive(e) && e.state !== "idle" && e.state !== "wander" && e.state !== "return");
  if (!engaged && h.sinceHurt > HERO.regenDelay) h.hp = Math.min(h.maxHp, h.hp + HERO.regen * dt);
}

function swingHit(w: World) {
  const h = w.hero;
  const A = HERO.attack;
  const fx = Math.sin(h.heading);
  const fz = Math.cos(h.heading);
  for (const e of w.enemies) {
    if (!alive(e)) continue;
    const dx = e.x - h.x;
    const dz = e.z - h.z;
    const d = Math.hypot(dx, dz);
    const def = ENEMIES[e.kind];
    if (d > A.range + def.radius) continue;
    if (d > 0.3 && (dx * fx + dz * fz) / d < A.arcCos) continue;
    const dmg = Math.round(A.dmg[0] + mulberry(w) * (A.dmg[1] - A.dmg[0]));
    e.hp -= dmg;
    e.flash = 1;
    w.events.push({ type: "hit", id: e.id, dmg, x: e.x, z: e.z });
    // 살짝 밀려남 (막힌 곳으로는 밀리지 않게 렌더 쪽 Env 없이 여기서는 거리만 — separate 가 정리)
    if (d > 0.01) {
      e.x += (dx / d) * A.knock;
      e.z += (dz / d) * A.knock;
    }
    if (e.hp <= 0) {
      e.hp = 0;
      setEnemy(e, "purifying");
      e.pounce = 0;
    } else if (e.state === "idle" || e.state === "wander" || e.state === "return") {
      setEnemy(e, "chase");
    }
  }
}

const PURIFY_TIME = 1.3;
const FLEE_TIME = 2.6;

function stepEnemy(w: World, e: Enemy, env: Env, dt: number) {
  const def = ENEMIES[e.kind];
  const h = w.hero;
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt * 6);
  e.speed = 0;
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
        const a = mulberry(w) * Math.PI * 2;
        const r = 1.5 + mulberry(w) * 4;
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
        if (!h.dead && dHero <= def.reach * 1.35) {
          const dmg = Math.round(def.dmg[0] + mulberry(w) * (def.dmg[1] - def.dmg[0]));
          h.hp -= dmg;
          h.sinceHurt = 0;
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
          h.level = L;
          h.maxHp = HERO.maxHp + HERO.hpPerLevel * (L - 1);
          h.hp = h.maxHp;
          w.events.push({ type: "levelUp", level: L });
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
    if (h.dead) continue;
    const r = ra + 0.35;
    const dx = a.x - h.x;
    const dz = a.z - h.z;
    const d = Math.hypot(dx, dz);
    if (d < r && d > 1e-4) walk(env, a, (dx / d) * (r - d), (dz / d) * (r - d));
  }
}

function heroDown(w: World) {
  const h = w.hero;
  h.hp = 0;
  h.dead = true;
  h.attackT = -1;
  h.targetId = null;
  h.moveTo = null;
  const lost = xpLossOnDeath(h.xp);
  w.events.push({ type: "heroDown", xpLost: lost });
}

/**
 * 사망 후 부활: 액트 시작 마을(우이동)에서. 잃는 것은 경험치만 (현재 레벨에서 모은 것의 10%, 레벨은 내려가지 않음).
 * 아직 정화하지 않은 적은 제자리로 돌아가 체력이 다 참.
 */
export function respawn(w: World) {
  const h = w.hero;
  h.xp -= xpLossOnDeath(h.xp);
  h.dead = false;
  h.hp = h.maxHp;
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
    setEnemy(e, "idle");
  }
}
