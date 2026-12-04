/**
 * 두드림 온라인 게임 상태 (렌더 쪽): 지형 → 전투 계산(Env) 연결, 구간 만들기.
 * 지형·노면 높이는 본편 엔진(ground.ts)을 그대로 쓴다.
 */
import * as THREE from "three";
import { getGround } from "../lookdev/ground";
import type { TerrainData } from "../lookdev/terrainData";
import { buildRouteModel, locate, type RouteModel } from "../lookdev/walk";
import { createWorld, type Env, type World } from "./combat/combat";
import type { Section } from "./acts";

/** 화면 효과 (정화 빛 고리·맞은 자리·이동 표시) — 게임 루프가 넣고 효과 컴포넌트가 읽음 */
export interface Fx {
  type: "purify" | "hit" | "moveTo";
  x: number;
  z: number;
  at: number; // 게임 시간 (s)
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
} = {
  world: null,
  data: null,
  section: null,
  route: null,
  fx: [],
  hoverId: null,
  camera: null,
};

export function pushFx(f: Fx) {
  game.fx.push(f);
  if (game.fx.length > 24) game.fx.shift();
}

/** 오를 수 있는 가장 가파른 오르막 (높이/거리): 1.0 ≈ 45°. 그보다 가파른 바위·절벽은 막힘 */
const MAX_UP = 1.0;
const MAX_DOWN = 1.7;

export function heightFn(data: TerrainData) {
  const g = getGround(data);
  return (x: number, z: number) => g.height(x, z);
}

export function makeEnv(data: TerrainData): Env {
  const height = heightFn(data);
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
      return r <= MAX_UP && r >= -MAX_DOWN;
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
export function buildSection(data: TerrainData, section: Section): World {
  const course = data.features.courses[section.courseId];
  const m = buildRouteModel(course);
  const env = makeEnv(data);
  const startD = 12;
  const s = pointAt(m, startD);
  const startHeading = Math.atan2(s.dir.x, s.dir.y);

  let seed = 20261204;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spawns: { kind: "squirrel"; x: number; z: number }[] = [];
  for (const pack of section.packs) {
    const c = pointAt(m, pack.d);
    // 무리 중심: 길 옆 4~9 m (길을 막고 서 있지 않고 숲 가장자리에서 튀어나오게)
    const side = rnd() < 0.5 ? -1 : 1;
    const nx = -c.dir.y * side;
    const nz = c.dir.x * side;
    const off = 4 + rnd() * 5;
    const cx = c.p.x + nx * off;
    const cz = c.p.z + nz * off;
    for (let k = 0; k < pack.count; k++) {
      for (let tries = 0; tries < 20; tries++) {
        const a = rnd() * Math.PI * 2;
        const r = 1 + rnd() * 3;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        // 서 있을 수 있는 곳 (사방으로 조금씩 걸어 볼 수 있어야 함)
        if (env.canStep(x, z, x + 0.6, z) && env.canStep(x, z, x - 0.6, z) && env.canStep(x, z, x, z + 0.6) && env.canStep(x, z, x, z - 0.6)) {
          spawns.push({ kind: pack.kind, x, z });
          break;
        }
      }
    }
  }
  const w = createWorld({ x: s.p.x, z: s.p.z }, startHeading, spawns);
  game.world = w;
  game.data = data;
  game.section = section;
  game.route = m;
  return w;
}
