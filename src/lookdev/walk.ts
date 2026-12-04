import * as THREE from "three";
import type { RouteData } from "./terrainData";

/**
 * 코스 보행 모델.
 * 걷는 속도는 Tobler 등산 함수 v = 6·exp(-3.5·|경사 + 0.05|) km/h 에
 * 단체 트레킹 보정(0.85)을 곱해 쓴다 → 평지 약 4.3 km/h, 오르막·급내리막에서 느려짐.
 */
export const PACE_FACTOR = 0.85;

export function toblerKmh(slope: number) {
  return 6 * Math.exp(-3.5 * Math.abs(slope + 0.05)) * PACE_FACTOR;
}

/**
 * 비아페라타 이동 속도 (수평 m/s). 쇠줄에 랜야드를 옮겨 걸며 오르므로 '수직 속도'가 기준:
 * 바위 턱 수평 2 km/h, 수직 약 500 m/h (가이드 동행 B급 루트 보통 등반자 기준; 300 m/h는 어려운 C~D급).
 * 수직에 가까워도 멈추지 않고 꾸준히 오른다. 파테르노 쇠줄 구간 약 1.8 km·+350 m → 약 1시간 35분 (안내 시간 1.5~2시간)
 */
export const FERRATA_H = 2000 / 3600; // m/s
export const FERRATA_V = 500 / 3600; // m/s
export function ferrataSpeed(slope: number) {
  return 1 / (1 / FERRATA_H + Math.abs(slope) / FERRATA_V);
}

export interface RouteModel {
  pts: THREE.Vector3[];
  cum: number[]; // 수평 누적 거리 (m)
  time: number[]; // 누적 보행 시간 (s, 실제 시간 환산)
  total: number;
  totalTime: number;
}

export function buildRouteModel(route: RouteData): RouteModel {
  const pts = route.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const cum = [0];
  const time = [0];
  // 고도 노이즈로 경사가 튀지 않게 ±30 m 창으로 평활한 고도로 경사를 계산
  const ys = pts.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let k = Math.max(0, i - 3); k <= Math.min(pts.length - 1, i + 3); k++) {
      s += pts[k].y;
      n++;
    }
    return s / n;
  });
  const fer = (route as { ferrata?: [number, number][] }).ferrata ?? [];
  for (let i = 1; i < pts.length; i++) {
    const dx = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    // 비아페라타는 평활하지 않은 실제 경사 (수직 구간을 살림)
    const onFer = fer.some(([a, b]) => cum[i - 1] >= a && cum[i - 1] <= b);
    const slope = dx > 0 ? ((onFer ? pts[i].y - pts[i - 1].y : ys[i] - ys[i - 1]) / dx) : 0;
    cum.push(cum[i - 1] + dx);
    const v = onFer ? ferrataSpeed(slope) : (toblerKmh(slope) * 1000) / 3600;
    time.push(time[i - 1] + dx / v);
  }
  return { pts, cum, time, total: cum[cum.length - 1], totalTime: time[time.length - 1] };
}

/** 거리 d 에서의 세그먼트 인덱스와 보간 비율 */
export function locate(m: RouteModel, d: number) {
  const dd = THREE.MathUtils.clamp(d, 0, m.total);
  let lo = 0;
  let hi = m.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (m.cum[mid] <= dd) lo = mid;
    else hi = mid;
  }
  const seg = m.cum[hi] - m.cum[lo];
  return { i: lo, t: seg > 0 ? (dd - m.cum[lo]) / seg : 0 };
}

export function timeAt(m: RouteModel, d: number) {
  const { i, t } = locate(m, d);
  return m.time[i] + (m.time[Math.min(i + 1, m.time.length - 1)] - m.time[i]) * t;
}

/** 가장 가까운 코스 위 거리 */
export function nearestD(m: RouteModel, p: THREE.Vector3) {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < m.pts.length; i++) {
    const q = m.pts[i];
    const dd = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    if (dd < bd) {
      bd = dd;
      best = i;
    }
  }
  return { d: m.cum[best], dist: Math.sqrt(bd) };
}

/** 프레임마다 바뀌는 보행 상태 (React 상태 밖에 둬서 리렌더 없이 갱신) */
export const walkState = {
  d: 0, // 코스 위 거리
  pos: new THREE.Vector3(),
  heading: 0, // 진행 방향 (라디안, x→z 평면)
  moving: false,
  speedKmh: 0,
  trekSeconds: 0, // 실제 시간 환산 경과
  lastCheckpoint: -1,
};

export function formatClock(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}

/** 빠른 이동 (v2.39): 코스 위 거리 d·체크포인트 i 로 옮김 (화면 반영은 store.resume()) */
export function fastTravelTo(d: number, checkpoint: number) {
  walkState.d = d;
  walkState.lastCheckpoint = checkpoint;
}

/**
 * 스타일·화질을 바꾸면 화면(Canvas)을 새로 만들면서 Walker 도 다시 시작됨 (v2.40):
 * 그때 걷던 자리·시간·체력을 잠깐 보관했다가 그대로 이어 감 (처음으로 돌아가지 않게)
 */
export interface WalkSnapshot {
  at: number;
  region: string;
  course: string;
  reverse: boolean;
  d: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  trekSeconds: number;
  lastCheckpoint: number;
  stamina: number;
  finished: boolean;
}
export const walkKeep: { snap: WalkSnapshot | null } = { snap: null };
