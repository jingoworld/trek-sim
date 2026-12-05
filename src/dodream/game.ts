/**
 * 두드림 온라인 게임 상태 (렌더 쪽): 지형 → 전투 계산(Env) 연결, 구간 만들기.
 * 지형·노면 높이는 본편 엔진(ground.ts)을 그대로 쓴다.
 */
import * as THREE from "three";
import { getGround } from "../lookdev/ground";
import type { TerrainData } from "../lookdev/terrainData";
import { buildRouteModel, locate, type RouteModel } from "../lookdev/walk";
import { createWorld, ENEMIES, ENEMY_KINDS, spawnEnemies, type EnemyKind, type Env, type World } from "./combat/combat";
import { ECO, PACK_SIZE, type Section } from "./acts";
import { TEST_CFG } from "./test/testConfig";
import { xpToReach } from "./combat/progress";
import type { CharState } from "./save/account";
import type { ClassId } from "./save/classes";
import { MAX_LEVEL, sanitizeBuild, TEST_MODE } from "./skills";
import { sanitizeInventory } from "./items";

/** 화면 효과 (정화 빛 고리·맞은 자리·이동 표시) — 게임 루프가 넣고 효과 컴포넌트가 읽음 */
export interface Fx {
  type: "purify" | "hit" | "moveTo" | "waypoint" | "impact" | "chain" | "cast";
  x: number;
  z: number;
  at: number; // 게임 시간 (s)
  /** 스킬 효과: 모양·반경·색·단계(2단계 = 빛 고리 하나 더, 3단계 = 파편 터짐) */
  style?: import("./combat/combat").ImpactStyle;
  radius?: number;
  color?: string;
  rank?: number;
  heading?: number;
  arc?: number;
  pts?: { x: number; z: number }[];
  crit?: boolean;
  /** 스킬 연출 종류 (combat FxKind) */
  kind?: import("./combat/combat").FxKind;
  /** 맞은 피해 (떠오르는 숫자) */
  dmg?: number;
}

export const game: {
  world: World | null;
  data: TerrainData | null;
  section: Section | null;
  route: RouteModel | null;
  fx: Fx[];
  /** 마우스를 올린 적 id */
  hoverId: number | null;
  /** 지금 카메라 (자동 테스트에서 화면 좌표 계산용) */
  camera: THREE.Camera | null;
  /** 지나온 곳 (지도의 안개를 걷어냄, 약 10 m 간격) */
  explored: { x: number; z: number }[];
  /** 지면 높이 (지도·효과용) */
  height: ((x: number, z: number) => number) | null;
  /** 걸을 수 있는지 (자동 테스트용) */
  env: Env | null;
} = {
  world: null,
  data: null,
  section: null,
  route: null,
  fx: [],
  hoverId: null,
  camera: null,
  explored: [],
  height: null,
  env: null,
};

export function pushFx(f: Fx) {
  game.fx.push(f);
  if (game.fx.length > 96) game.fx.shift();
}

/** 오를 수 있는 가장 가파른 오르막 (높이/거리): 1.0 ≈ 45°. 그보다 가파른 바위·절벽은 막힘 */
const MAX_UP = 1.0;
const MAX_DOWN = 1.7;

export function heightFn(data: TerrainData) {
  const g = getGround(data);
  return (x: number, z: number) => g.height(x, z);
}

/** 등산로 위(중심선에서 TRAIL_W m 안)는 계단·바윗길이라 훨씬 가팔라도 오를 수 있음 */
const TRAIL_W = 3.5;
const TRAIL_UP = 3.0;

export function makeEnv(data: TerrainData, trail: { x: number; z: number }[] = []): Env {
  const height = heightFn(data);
  // 등산로 점을 2 m 간격으로 깔아 8 m 칸에 나눠 담음 (가까운지 빠르게 확인)
  const CELL = 8;
  const cells = new Map<string, number[]>();
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1];
    const b = trail[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2));
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n;
      const z = a.z + ((b.z - a.z) * k) / n;
      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      const arr = cells.get(key) ?? [];
      arr.push(x, z);
      cells.set(key, arr);
    }
  }
  const onTrail = (x: number, z: number) => {
    if (!cells.size) return false;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const arr = cells.get(`${cx + i},${cz + j}`);
        if (!arr) continue;
        for (let k = 0; k < arr.length; k += 2) if ((arr[k] - x) ** 2 + (arr[k + 1] - z) ** 2 < TRAIL_W * TRAIL_W) return true;
      }
    return false;
  };
  const grid = data.near.grid;
  const pad = 60;
  const x0 = grid.x0 + pad;
  const z0 = grid.z0 + pad;
  const x1 = grid.x0 + (grid.width - 1) * grid.cell - pad;
  const z1 = grid.z0 + (grid.height - 1) * grid.cell - pad;
  const rise = (ax: number, az: number, bx: number, bz: number) => {
    const run = Math.hypot(bx - ax, bz - az);
    if (run < 1e-5) return 0;
    // 아주 짧은 걸음은 0.5 m 앞까지 내다보고 경사를 잰다 (한 프레임 걸음은 몇 cm 라 잡음이 큼)
    const k = Math.max(1, 0.5 / run);
    const ex = ax + (bx - ax) * k;
    const ez = az + (bz - az) * k;
    return (height(ex, ez) - height(ax, az)) / (run * k);
  };
  return {
    canStep(ax, az, bx, bz) {
      if (bx < x0 || bx > x1 || bz < z0 || bz > z1) return false;
      const r = rise(ax, az, bx, bz);
      if (r <= MAX_UP && r >= -MAX_DOWN) return true;
      return Math.abs(r) <= TRAIL_UP && onTrail(bx, bz);
    },
    grade: rise,
  };
}

function pointAt(m: RouteModel, d: number) {
  const { i, t } = locate(m, d);
  const a = m.pts[i];
  const b = m.pts[Math.min(m.pts.length - 1, i + 1)];
  const p = a.clone().lerp(b, t);
  const dir = new THREE.Vector2(b.x - a.x, b.z - a.z).normalize();
  return { p, dir };
}

/** 구간 만들기: 코스를 따라 적 무리를 배치하고, 코스 시작(시작 마을)에 주인공을 세움 */
export function buildSection(data: TerrainData, section: Section, cls: ClassId, saved?: CharState): World {
  const course = data.features.courses[section.courseId];
  const m = buildRouteModel(course);
  const env = makeEnv(data, m.pts);
  const startD = 12;
  const s = pointAt(m, startD);
  const startHeading = Math.atan2(s.dir.x, s.dir.y);

  const spawns = populate(section, m, env, 20261204);
  const waypoints = section.waypoints.map((wp) => {
    const p = pointAt(m, wp.town ? startD : Math.min(wp.d, m.total - 2)).p;
    return { id: wp.id, name: wp.name, d: wp.d, town: !!wp.town, x: p.x, z: p.z };
  });
  // 저장된 캐릭터 진행: 경험치(→ 레벨·체력)·스킬 구성·장비, 탈환한 웨이포인트. 테스트 중에는 최고 레벨로
  const xp = Math.max(saved?.xp ?? 0, TEST_MODE ? xpToReach(MAX_LEVEL) : 0);
  const w = createWorld({ x: s.p.x, z: s.p.z }, startHeading, spawns, waypoints, {
    cls,
    xp,
    build: sanitizeBuild(cls, saved?.build),
    inv: sanitizeInventory(cls, saved?.items),
  });
  if (saved) {
    const open = new Set(saved.waypoints[section.id] ?? []);
    for (const p of w.waypoints) if (open.has(p.id)) p.active = true;
  }
  game.world = w;
  game.data = data;
  game.section = section;
  game.route = m;
  game.explored = [{ x: s.p.x, z: s.p.z }];
  game.height = heightFn(data);
  game.env = env;
  game.fx = [];
  return w;
}

/** 무리 종 고르기: 실험 설정 '종류 섞기' (구간 생태 / 모든 종 / 한 종만) */
function pickKind(t: number, rnd: () => number): EnemyKind {
  const mix = TEST_CFG.mix;
  if (mix !== "act" && mix !== "all") return mix;
  if (mix === "all") {
    const pool = ENEMY_KINDS.filter((k) => !ENEMIES[k].boss);
    return pool[Math.floor(rnd() * pool.length)];
  }
  const band = ECO.find((b) => t <= b.upTo) ?? ECO[ECO.length - 1];
  const total = band.kinds.reduce((a, [, w]) => a + w, 0);
  let r = rnd() * total;
  for (const [k, w] of band.kinds) if ((r -= w) <= 0) return k;
  return band.kinds[0][0];
}

/**
 * 코스를 따라 적을 놓을 자리 계산 (구간 만들 때·🧪 실험 패널에서 다시 채울 때).
 * 밀도(TEST_CFG.density)만큼 마릿수를 곱하고, 종은 무리마다 생태 표로 굴림.
 */
export function populate(section: Section, m: RouteModel, env: Env, seed0: number) {
  let seed = seed0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spawns: { kind: EnemyKind; x: number; z: number }[] = [];
  const dens = Math.max(0.25, Math.min(6, TEST_CFG.density));
  for (const pack of section.packs) {
    if (pack.boss && !TEST_CFG.boss) continue;
    const c = pointAt(m, Math.min(pack.d, m.total - 2));
    const kind: EnemyKind = pack.kind === "mix" ? pickKind(pack.d / m.total, rnd) : pack.kind;
    const [lo, hi] = PACK_SIZE[kind];
    const base = pack.count > 0 && pack.kind !== "mix" ? pack.count : pack.guard ? Math.max(lo, Math.round((lo + hi) / 2) + 1) : lo + Math.floor(rnd() * (hi - lo + 1));
    const count = ENEMIES[kind].boss ? 1 : Math.max(1, Math.round(base * dens));
    // 무리 중심: 거점 수비대는 거점 바로 옆(2~5 m), 길 위 무리는 길 옆 4~9 m 숲 가장자리, 숲속 무리는 12~26 m
    const side = rnd() < 0.5 ? -1 : 1;
    const nx = -c.dir.y * side;
    const nz = c.dir.x * side;
    const off = pack.guard ? 2 + rnd() * 3 : pack.roam ? 12 + rnd() * 14 : 4 + rnd() * 5;
    const cx = c.p.x + nx * off;
    const cz = c.p.z + nz * off;
    const spread = (pack.guard ? 5 : 3) * Math.sqrt(Math.max(1, count / 4));
    for (let k = 0; k < count; k++) {
      for (let tries = 0; tries < 20; tries++) {
        const a = rnd() * Math.PI * 2;
        const r = 1 + rnd() * spread;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        // 서 있을 수 있는 곳 (사방으로 조금씩 걸어 볼 수 있어야 함)
        if (env.canStep(x, z, x + 0.6, z) && env.canStep(x, z, x - 0.6, z) && env.canStep(x, z, x, z + 0.6) && env.canStep(x, z, x, z - 0.6)) {
          spawns.push({ kind, x, z });
          break;
        }
      }
    }
  }
  return spawns;
}

let repopCount = 0;
/** 🧪 실험: 지금 설정(밀도·종류·정예·보스)으로 적을 모두 새로 채움. 주인공 둘레 25 m 는 비움 */
export function repopulate() {
  const w = game.world;
  if (!w || !game.section || !game.route || !game.env) return 0;
  const h = w.hero;
  const spawns = populate(game.section, game.route, game.env, 20261204 + ++repopCount * 7919).filter((s) => Math.hypot(s.x - h.x, s.z - h.z) > 25);
  w.enemies = [];
  w.eshots = [];
  h.targetId = null;
  spawnEnemies(w, spawns);
  return w.enemies.length;
}

/** 🧪 실험: 주인공 앞 8 m 에 한 무리 불러내기 */
export function spawnNearHero(kind: EnemyKind, count: number, elite = false) {
  const w = game.world;
  if (!w || !game.env) return;
  const h = w.hero;
  const cx = h.x + Math.sin(h.heading) * 8;
  const cz = h.z + Math.cos(h.heading) * 8;
  const spawns: { kind: EnemyKind; x: number; z: number; elite?: boolean }[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = count > 1 ? 1.5 + (i % 3) : 0;
    spawns.push({ kind, x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, elite });
  }
  spawnEnemies(w, spawns);
}
