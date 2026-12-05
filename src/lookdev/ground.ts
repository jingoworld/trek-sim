import { terrainHeight, type TerrainData } from "./terrainData";
import { buildRouteModel, locate } from "./walk";
import { limitGrade, MAX_TRAIL_GRADE } from "./trailGrade";
import { getRegion } from "./region";

/**
 * 지면 높이의 단일 기준.
 * - 코스(쉬운 등산로)는 폭 3.2 m 의 '평평한 노면'으로 정비: 가로로는 수평, 세로로는 ±15 m 를 부드럽게 다듬은 높이
 * - 노면 바깥 1.6~6.5 m 는 원래 지형으로 서서히 이어짐 (깎은 곳은 둑, 쌓은 곳은 비탈)
 * - 그 밖은 지형 메시와 똑같은 삼각형 보간 높이
 * 캐릭터·카메라·흙길·정밀 지면 메시·안내판이 모두 이 함수를 쓰므로 서로 어긋나지 않는다.
 */
export const BED_HALF = 1.6; // m, 평평한 노면 반폭 (전체 3.2 m: 2~3명이 나란히)
export const BLEND_TO = 6.5; // m, 여기서 원래 지형과 완전히 같아짐
export const STEP = 2; // m, 코스 단면 간격

export function bedWeight(o: number, half = BED_HALF, to = BLEND_TO) {
  const a = Math.abs(o);
  if (a <= half) return 1;
  if (a >= to) return 0;
  const t = (a - half) / (to - half);
  return 1 - t * t * (3 - 2 * t);
}

// 비아페라타: 바위 턱(레지) 수준의 좁은 발 디딤 — 절벽을 크게 깎지 않도록
export const FERRATA_HALF = 0.6;
export const FERRATA_BLEND = 2.2;
// 터널: 중심 ±1 m 는 터널 바닥, 그 밖은 산 표면 그대로
export const TUNNEL_HALF = 1.0;
// 철계단 (v2.48): 디딤판 폭 1.5 m, 한 단 높이 0.2 m. 노면이 0.2 m 오를 때마다 한 단 (±0.6 단 여유를 두어 평지에서 단이 떨리지 않게)
export const STAIR_W = 1.5;
export const STAIR_RISE = 0.2;
const STAIR_HYS = 0.6;

/** 철계단 한 구간: 코스 거리 [a, b) 마다 디딤판 윗면 높이 top (아래 bot 까지 막힌 단) */
export interface StairRun {
  id: string;
  si: number;
  d0: number;
  d1: number;
  a: number[];
  b: number[];
  top: number[];
  bot: number[];
}

export class Ground {
  /** 코스별 단면 구간 [시작, 끝) — 노면 보간이 다른 코스로 넘어가지 않게 */
  readonly sections: { id: string; start: number; end: number }[] = [];
  readonly n: number;
  private sec: Int16Array;
  readonly cx: Float32Array;
  readonly cz: Float32Array;
  readonly tx: Float32Array; // 진행 방향
  readonly tz: Float32Array;
  readonly bed: Float32Array; // 노면 높이
  /** 0 일반, 1 비아페라타, 2 터널 */
  readonly kind: Uint8Array;
  private hash = new Map<number, number[]>();
  private data: TerrainData;
  /** 철계단 구간 (v2.48) */
  readonly stairs: StairRun[] = [];
  private stairOf = new Map<number, StairRun>();
  /** 지그재그 철계단 구간 (v2.48): 구간 si, 코스 거리 [d0, d1], 오르는 축 방향(수평 단위) */
  readonly zigs: { si: number; d0: number; d1: number; ax: number; az: number }[] = [];

  constructor(data: TerrainData) {
    this.data = data;
    const models = Object.entries(data.features.courses).map(([id, c]) => ({ id, m: buildRouteModel(c) }));
    const counts = models.map(({ m }) => Math.floor(m.total / STEP) + 1);
    this.n = counts.reduce((a, b) => a + b, 0);
    this.cx = new Float32Array(this.n);
    this.cz = new Float32Array(this.n);
    this.tx = new Float32Array(this.n);
    this.tz = new Float32Array(this.n);
    this.bed = new Float32Array(this.n);
    this.sec = new Int16Array(this.n);
    this.kind = new Uint8Array(this.n);
    const raw = new Float32Array(this.n);
    let o = 0;
    models.forEach(({ id, m }, si) => {
      const cnt = counts[si];
      this.sections.push({ id, start: o, end: o + cnt });
      for (let k = 0; k < cnt; k++) {
        const i = o + k;
        const { i: q, t } = locate(m, k * STEP);
        const a = m.pts[q];
        const b = m.pts[Math.min(q + 1, m.pts.length - 1)];
        this.cx[i] = a.x + (b.x - a.x) * t;
        this.cz[i] = a.z + (b.z - a.z) * t;
        raw[i] = this.terrain(this.cx[i], this.cz[i]);
        this.sec[i] = si;
      }
      for (let k = 0; k < cnt; k++) {
        const i = o + k;
        const i0 = o + Math.max(0, k - 3);
        const i1 = o + Math.min(cnt - 1, k + 3);
        let dx = this.cx[i1] - this.cx[i0];
        let dz = this.cz[i1] - this.cz[i0];
        const l = Math.hypot(dx, dz) || 1;
        dx /= l;
        dz /= l;
        this.tx[i] = dx;
        this.tz[i] = dz;
      }
      // 세로 방향 다듬기 (가우시안, σ ≈ 6 m): 작은 요철을 없애 걷기 편한 노면으로
      const R = 8;
      const sig = 3;
      for (let k = 0; k < cnt; k++) {
        let s = 0;
        let w = 0;
        for (let r = -R; r <= R; r++) {
          const j = o + Math.min(cnt - 1, Math.max(0, k + r));
          const ww = Math.exp(-(r * r) / (2 * sig * sig));
          s += raw[j] * ww;
          w += ww;
        }
        this.bed[o + k] = s / w;
      }
      // 비아페라타·터널 구간 표시
      const cd = data.features.courses[id];
      for (const [a, b] of cd.ferrata ?? []) for (let k = Math.ceil(a / STEP); k <= Math.floor(b / STEP) && k < cnt; k++) this.kind[o + k] = 1;
      // 경사 정비 (v2.35, trailGrade.ts): 격자 지형의 가짜 급경사를 걸을 수 있는 50 % 이하로. 비아페라타·터널(±10 m)은 그대로
      const fixed = new Uint8Array(cnt);
      for (const [a, b] of [...(cd.ferrata ?? []), ...(cd.tunnels ?? [])])
        for (let k = Math.max(0, Math.floor((a - 10) / STEP)); k <= Math.min(cnt - 1, Math.ceil((b + 10) / STEP)); k++) fixed[k] = 1;
      // 철계단 (v2.48, region.korea.stairs): 체크포인트 from + offset 부터 코스 끝까지 경사 상한을 maxGrade 로 (지형도 같은 경사로 다듬어져 있음)
      const sc = getRegion().korea?.stairs?.find((q) => q.course === id);
      const scp = sc && cd.checkpoints.find((cp) => cp.name === sc.from);
      const st0 = sc && scp ? scp.d + sc.offset : Infinity;
      const stG = sc?.maxGrade ?? MAX_TRAIL_GRADE;
      limitGrade(this.bed, o, o + cnt, STEP, (i) => fixed[i - o] === 1, (i) => ((i - o) * STEP >= st0 - 20 ? stG : MAX_TRAIL_GRADE));
      // 바다 지역 (v2.54, 진우님 '샌드플라이 포인트가 왜 물에 잠겨 있나'): 25 m 지형은 강가·바닷가 길을 강바닥·물가와 섞어
      // 해수면(0 m)보다 1~5 m 낮게 읽음 (밀포드 트랙 끝 아서강 둑길 약 100 m) → 길은 바다 밑으로 지나지 않으니 노면을 해수면 + 1.2 m 이상으로
      if (data.sea) {
        const minBed = data.sea.level + 1.2;
        for (let k = 0; k < cnt; k++) if (this.kind[o + k] !== 2 && this.bed[o + k] < minBed) this.bed[o + k] = minBed;
      }
      if (st0 < m.total - 10) this.buildStairs(id, si, o, cnt, st0, m.total);
      for (const [a, b] of cd.switchbacks ?? []) {
        const A = this.along(si, a);
        const B = this.along(si, b);
        const L = Math.hypot(B.x - A.x, B.z - A.z) || 1;
        this.zigs.push({ si, d0: a, d1: b, ax: (B.x - A.x) / L, az: (B.z - A.z) / L });
      }
      for (const [a, b] of cd.tunnels ?? []) {
        const k0 = Math.max(0, Math.floor(a / STEP));
        const k1 = Math.min(cnt - 1, Math.ceil(b / STEP));
        const y0 = this.bed[o + k0];
        const y1 = this.bed[o + k1];
        for (let k = k0; k <= k1; k++) {
          this.kind[o + k] = 2;
          // 터널 바닥: 두 입구를 잇는 경사, 산 표면보다 최소 3 m 아래
          const f = (k - k0) / Math.max(1, k1 - k0);
          this.bed[o + k] = Math.min(y0 + (y1 - y0) * f, raw[o + k] - 3);
        }
      }
      o += cnt;
    });
    // 공간 해시 (8 m 칸)
    for (let i = 0; i < this.n; i++) {
      const key = this.key(Math.floor(this.cx[i] / 8), Math.floor(this.cz[i] / 8));
      let arr = this.hash.get(key);
      if (!arr) this.hash.set(key, (arr = []));
      arr.push(i);
    }
  }

  /** 디딤판: 노면 높이가 한 단(0.2 m)씩 오를 때마다 새 단. 윗면은 그 단 구간 노면보다 항상 위 (노면이 디딤판을 뚫고 나오지 않게) */
  private buildStairs(id: string, si: number, o: number, cnt: number, d0: number, d1: number) {
    const bedAt = (d: number) => {
      const f = Math.min(cnt - 1.001, Math.max(0, d / STEP));
      const k = Math.floor(f);
      return this.bed[o + k] + (this.bed[o + k + 1] - this.bed[o + k]) * (f - k);
    };
    const R = STAIR_RISE;
    const base = bedAt(d0);
    const run: StairRun = { id, si, d0, d1, a: [], b: [], top: [], bot: [] };
    let k = 0;
    let a = d0;
    const push = (b: number) => {
      run.a.push(a);
      run.b.push(b);
      run.top.push(base + (k + STAIR_HYS) * R + 0.02);
      run.bot.push(base + (k - STAIR_HYS) * R - 0.12);
      a = b;
    };
    for (let d = d0; d <= d1; d += 0.02) {
      const v = (bedAt(d) - base) / R;
      if (v > k + STAIR_HYS || v < k - STAIR_HYS) {
        push(d);
        k += v > k ? 1 : -1;
      }
    }
    push(d1);
    this.stairs.push(run);
    this.stairOf.set(si, run);
  }

  /** 코스(구간 si) 거리 d 의 중심선 위치·진행 방향 */
  along(si: number, d: number) {
    const sec = this.sections[si];
    const f = Math.min(sec.end - sec.start - 1.001, Math.max(0, d / STEP));
    const i = sec.start + Math.floor(f);
    const t = f - Math.floor(f);
    return { x: this.cx[i] + (this.cx[i + 1] - this.cx[i]) * t, z: this.cz[i] + (this.cz[i + 1] - this.cz[i]) * t, tx: this.tx[i], tz: this.tz[i] };
  }

  /** 지그재그 철계단 위(앞뒤 20 m 포함)라면 오르는 축 방향 — 카메라가 벽 아래쪽에서 축을 따라 올려다봄 (계단 칸이 옆모습으로 보임) */
  zigAxis(x: number, z: number) {
    if (!this.zigs.length) return null;
    const c = this.nearest(x, z);
    if (!c || Math.abs(c.lateral) > 4) return null;
    const si = this.sec[c.i];
    const d = (c.i - this.sections[si].start) * STEP + c.along;
    for (const zg of this.zigs) if (zg.si === si && d > zg.d0 - 20 && d < zg.d1 + 20) return zg;
    return null;
  }

  /** 철계단 위라면 디딤판 윗면 높이 */
  private stairTop(i: number, along: number, lateral: number) {
    if (Math.abs(lateral) > STAIR_W / 2 + 0.1) return -Infinity;
    const si = this.sec[i];
    const run = this.stairOf.get(si);
    if (!run) return -Infinity;
    const d = (i - this.sections[si].start) * STEP + along;
    if (d < run.d0 || d >= run.d1) return -Infinity;
    let lo = 0;
    let hi = run.a.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (run.a[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    return run.top[lo];
  }

  private key(a: number, b: number) {
    return (a + 100000) * 200003 + (b + 100000);
  }

  /** 원래 지형 (지형 메시와 동일) */
  terrain(x: number, z: number) {
    return terrainHeight(this.data, x, z);
  }

  /** 가장 가까운 코스 단면: 인덱스, 가로 거리(부호), 세로 보간 */
  nearest(x: number, z: number) {
    const ca = Math.floor(x / 8);
    const cb = Math.floor(z / 8);
    let best = -1;
    let bd = Infinity;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const arr = this.hash.get(this.key(ca + a, cb + b));
        if (!arr) continue;
        for (const i of arr) {
          const d = (this.cx[i] - x) ** 2 + (this.cz[i] - z) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      }
    if (best < 0) return null;
    const dx = x - this.cx[best];
    const dz = z - this.cz[best];
    const along = dx * this.tx[best] + dz * this.tz[best];
    const lateral = -dx * this.tz[best] + dz * this.tx[best];
    // 앞뒤 단면 사이 노면 높이 보간
    const sec = this.sections[this.sec[best]];
    const j = Math.min(sec.end - 1, Math.max(sec.start, best + (along >= 0 ? 1 : -1)));
    const f = Math.min(1, Math.abs(along) / STEP);
    const bed = this.bed[best] + (this.bed[j] - this.bed[best]) * f;
    return { i: best, lateral, bed, along };
  }

  /** 실제 걷는 지면 높이 */
  /** 단면 i 에서 가로 o 의 노면 비중. surface=true 면 지표면(터널 위 산 표면은 그대로) */
  weight(i: number, o: number, surface = false) {
    const k = this.kind[i];
    if (k === 2) return surface ? 0 : Math.abs(o) <= TUNNEL_HALF ? 1 : 0;
    if (k === 1) return bedWeight(o, FERRATA_HALF, FERRATA_BLEND);
    return bedWeight(o);
  }

  height(x: number, z: number) {
    const t = this.terrain(x, z);
    const c = this.nearest(x, z);
    if (!c) return t;
    const w = this.weight(c.i, c.lateral);
    const h = w > 0 ? t + (c.bed - t) * w : t;
    // 철계단 위: 디딤판을 밟음 (한 단씩 오름)
    if (this.stairs.length) {
      const st = this.stairTop(c.i, c.along, c.lateral);
      if (st > -Infinity) return Math.max(h, st);
    }
    return this.kind[c.i] === 0 ? Math.max(h, this.overlapTop(x, z, t)) : h;
  }

  /**
   * 여러 코스 노면이 겹치는 곳(산장 앞 출발점 등, v2.40): 코스마다 다듬은 노면 높이가 조금씩 달라(최대 0.6 m 남짓)
   * 화면에는 가장 높은 노면이 보이는데 캐릭터는 가장 가까운 코스 노면을 밟아 땅에 묻혀 보였음 → 겹친 일반 노면 중 가장 높은 면
   */
  private overlapTop(x: number, z: number, t: number) {
    const ca = Math.floor(x / 8);
    const cb = Math.floor(z / 8);
    const bestI = new Map<number, number>();
    const bestD = new Map<number, number>();
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const arr = this.hash.get(this.key(ca + a, cb + b));
        if (!arr) continue;
        for (const i of arr) {
          const d = (this.cx[i] - x) ** 2 + (this.cz[i] - z) ** 2;
          const s = this.sec[i];
          if (d < (bestD.get(s) ?? Infinity)) {
            bestD.set(s, d);
            bestI.set(s, i);
          }
        }
      }
    let top = -Infinity;
    for (const [si, i] of bestI) {
      if (this.kind[i] !== 0) continue;
      const dx = x - this.cx[i];
      const dz = z - this.cz[i];
      const along = dx * this.tx[i] + dz * this.tz[i];
      const lateral = -dx * this.tz[i] + dz * this.tx[i];
      const sec = this.sections[si];
      const j = Math.min(sec.end - 1, Math.max(sec.start, i + (along >= 0 ? 1 : -1)));
      const f = Math.min(1, Math.abs(along) / STEP);
      const bed = this.bed[i] + (this.bed[j] - this.bed[i]) * f;
      const w = bedWeight(lateral);
      if (w > 0) top = Math.max(top, t + (bed - t) * w);
    }
    return top;
  }

  /** 지표면 높이 (터널 위에서는 산 표면) — 카메라용 */
  surface(x: number, z: number) {
    const t = this.terrain(x, z);
    const c = this.nearest(x, z);
    if (!c) return t;
    const w = this.weight(c.i, c.lateral, true);
    const h = w > 0 ? t + (c.bed - t) * w : t;
    return this.kind[c.i] === 0 ? Math.max(h, this.overlapTop(x, z, t)) : h;
  }

  /** 카메라용 지면: 터널 중심 ±3 m 안은 터널 바닥, 그 밖은 산 표면 */
  cameraGround(x: number, z: number) {
    const c = this.nearest(x, z);
    if (c && this.kind[c.i] === 2 && Math.abs(c.lateral) < 3) return c.bed;
    return this.surface(x, z);
  }

  /** 코스 노면의 진행 방향 경사 (절댓값, 앞뒤 단면 기준) — 서 있어도 알 수 있음 */
  slopeAt(x: number, z: number) {
    const c = this.nearest(x, z);
    if (!c || Math.abs(c.lateral) > 2.5) return 0;
    const sec = this.sections[this.sec[c.i]];
    const a = Math.max(sec.start, c.i - 1);
    const b = Math.min(sec.end - 1, c.i + 1);
    const h = Math.hypot(this.cx[b] - this.cx[a], this.cz[b] - this.cz[a]) || 1;
    return Math.abs(this.bed[b] - this.bed[a]) / h;
  }

  /** 비아페라타 위라면 그 지점의 쇠줄(코스) 진행 방향 (수평 단위 벡터) */
  ropeDir(x: number, z: number) {
    const c = this.nearest(x, z);
    if (!c || Math.abs(c.lateral) > 2.5 || this.kind[c.i] !== 1) return null;
    return { x: this.tx[c.i], z: this.tz[c.i] };
  }

  /** 이 위치의 코스 구간 종류: 0 일반·코스 밖, 1 비아페라타, 2 터널 */
  kindAt(x: number, z: number) {
    const c = this.nearest(x, z);
    if (!c || Math.abs(c.lateral) > 2.5) return 0;
    return this.kind[c.i];
  }

  /** 등산로 위인가 (코스 노면 또는 OSM 등산로) */
  onTrail(x: number, z: number) {
    const c = this.nearest(x, z);
    if (c && Math.abs(c.lateral) < BED_HALF + 1.2) return true;
    const r = this.data.features.trailsRaster;
    const col = Math.round((x - r.x0) / r.res);
    const row = Math.round((z - r.z0) / r.res);
    if (col < 0 || row < 0 || col >= r.width || row >= r.height) return false;
    return this.data.trailMask[row * r.width + col] > 70;
  }
}

const cache = new WeakMap<TerrainData, Ground>();
/** 같은 지형 데이터에는 같은 Ground 를 공유 */
export function getGround(data: TerrainData) {
  let g = cache.get(data);
  if (!g) cache.set(data, (g = new Ground(data)));
  return g;
}
