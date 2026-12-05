/**
 * 직업별 몸짓 (순수 계산 — 뼈대 회전만 바꿈, 메시·그리기 호출 없음)
 *
 * - classStance: 걷기 클립(UAL) 자세 위에 직업마다 서 있는 자세·걸음 버릇을 덧씌움
 *   (군인 = 가슴 펴고 크게 팔 흔드는 행군, 회사원 = 구부정하게 가방 든 걸음, 교수 = 뒷짐 지고 느릿느릿,
 *    의사 = 꼿꼿하고 빠른 걸음 + 차트 든 왼손, 학생 = 통통 튀는 가벼운 걸음, 산악 가이드 = 앞으로 숙이고 스틱 짚는 걸음)
 * - classMotion: 스킬 '몸동작'(Motion)을 직업 버전으로 바꿔 그림. 직업 버전이 없으면 false → Hero 의 공통 동작
 *
 * 회전 방향 (이 뼈대 기준): 위팔 x 음수 = 앞·위로 들기, 아래팔 x 음수 = 팔꿈치 굽힘,
 * 오른 위팔 z 양수 = 바깥(옆)으로 벌림 (왼쪽은 음수), spine x 양수 = 앞으로 숙임, head x 양수 = 고개 숙임.
 */
import type * as THREE from "three";
import type { Rig } from "../../character/rig";
import type { ClassId } from "../save/classes";
import type { Motion } from "../skills/types";

type Bones = Rig["bones"];

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
/** a→b 구간에서 0→1 (부드럽게) */
const seg = (u: number, a: number, b: number) => ease(clamp01((u - a) / Math.max(1e-4, b - a)));
/** 동작 끝에서 자연스럽게 풀림 (마지막 tail 비율 동안 1→0) */
const release = (u: number, tail = 0.18) => (u > 1 - tail ? (1 - u) / tail : 1);

/** 걸음 빠르기 배율 (걷기 주기에 곱함) — 군인·의사는 빠르게, 교수는 느릿느릿 */
export const CADENCE: Record<ClassId, number> = {
  office: 1.0,
  professor: 0.85,
  doctor: 1.12,
  student: 1.08,
  soldier: 1.15,
  guide: 0.95,
};

/** 주기적으로 한 번씩 나오는 버릇 (period 초마다 len 초 동안 0→1→0) */
function habit(time: number, period: number, len: number, offset = 0) {
  const t = (time + offset) % period;
  if (t > len) return 0;
  return Math.sin((t / len) * Math.PI);
}

// 동작이 팔을 직접 잡으면 쇄골(걷기 클립이 세로축으로 크게 돌려 둠)을 바로 세움 — 안 그러면 '앞으로 들기'가 옆으로 감
const armSnap = new Float64Array(6);
/** 동작 전 위팔 회전을 적어 둠 */
export function snapArms(B: Bones) {
  armSnap[0] = B.upperarm_L.rotation.x;
  armSnap[1] = B.upperarm_L.rotation.y;
  armSnap[2] = B.upperarm_L.rotation.z;
  armSnap[3] = B.upperarm_R.rotation.x;
  armSnap[4] = B.upperarm_R.rotation.y;
  armSnap[5] = B.upperarm_R.rotation.z;
}
/** 동작이 위팔을 새로 정했으면 그쪽 쇄골을 기본 자세로 */
export function settleClavicles(B: Bones) {
  const L = B.upperarm_L.rotation;
  const R = B.upperarm_R.rotation;
  if (L.x !== armSnap[0] || L.y !== armSnap[1] || L.z !== armSnap[2]) B.clavicle_L.rotation.set(0, 0, 0);
  if (R.x !== armSnap[3] || R.y !== armSnap[4] || R.z !== armSnap[5]) B.clavicle_R.rotation.set(0, 0, 0);
}

/**
 * 직업별 서기·걷기 자세 (c.pose 다음에 부름). amount = 걷기 섞임 0~1, phase = 걸음 위상, time = 누적 시간.
 * 동작(스킬) 중에는 busy=true — 그때는 몸통 버릇만 남기고 팔 버릇은 동작이 덮어씀.
 */
export function classStance(B: Bones, cls: ClassId, phase: number, amount: number, time: number, busy: boolean) {
  const idle = 1 - amount;
  switch (cls) {
    case "soldier": {
      // 가슴을 펴고 턱을 당긴 바른 자세, 걸을 땐 팔을 크게 앞뒤로 (행군)
      B.spine.rotation.x -= 0.05;
      B.chest.rotation.x -= 0.06;
      B.head.rotation.x -= 0.04;
      if (busy) break;
      B.upperarm_L.rotation.x *= 1 + 0.9 * amount;
      B.upperarm_R.rotation.x *= 1 + 0.9 * amount;
      B.forearm_L.rotation.x = -0.15 - 0.35 * amount;
      B.forearm_R.rotation.x = -0.15 - 0.35 * amount;
      // 서 있을 땐 차렷: 팔을 몸에 붙임
      B.upperarm_L.rotation.z += 0.08 * idle;
      B.upperarm_R.rotation.z -= 0.08 * idle;
      B.hips.position.y += Math.abs(Math.sin(phase)) * 0.02 * amount;
      break;
    }
    case "office": {
      // 살짝 구부정 + 고개 숙임, 가방 든 오른팔은 덜 흔듦. 서 있으면 가끔 손목시계를 봄
      B.spine.rotation.x += 0.1;
      B.chest.rotation.x += 0.05;
      B.head.rotation.x += 0.1;
      if (busy) break;
      B.upperarm_R.rotation.x *= 0.3;
      B.forearm_R.rotation.x = -0.2;
      const watch = habit(time, 7, 1.6, 2) * idle;
      B.upperarm_L.rotation.x += -1.0 * watch;
      B.upperarm_L.rotation.z += 0.35 * watch;
      B.forearm_L.rotation.x += -1.5 * watch;
      B.head.rotation.x += 0.25 * watch;
      B.head.rotation.y += 0.25 * watch;
      break;
    }
    case "professor": {
      // 뒷짐 진 왼팔, 고개를 살짝 들고 느릿느릿. 서 있으면 가끔 지시봉을 들어 강의하듯
      B.spine.rotation.x += 0.06;
      B.head.rotation.x -= 0.06;
      B.clavicle_L.rotation.set(0, 0, 0);
      B.upperarm_L.rotation.set(0.5, 0, 0.18);
      B.forearm_L.rotation.set(-1.75, 0, 0);
      if (busy) break;
      B.upperarm_R.rotation.x *= 0.45;
      B.forearm_R.rotation.x = -0.3;
      const lec = habit(time, 6, 1.8, 1) * idle;
      B.upperarm_R.rotation.x += -1.1 * lec;
      B.forearm_R.rotation.x += -0.4 * lec + Math.sin(time * 9) * 0.12 * lec;
      B.chest.rotation.y -= 0.15 * lec;
      break;
    }
    case "doctor": {
      // 꼿꼿하게, 왼손은 가슴 앞에 차트를 든 듯. 걸음이 빠름
      B.spine.rotation.x -= 0.03;
      B.head.rotation.x -= 0.02;
      if (busy) break;
      B.clavicle_L.rotation.set(0, 0, 0);
      B.upperarm_L.rotation.set(-0.35, 0, 0.12);
      B.forearm_L.rotation.set(-1.45, 0, 0);
      B.upperarm_R.rotation.x *= 0.8;
      B.forearm_R.rotation.x = -0.25;
      // 가끔 차트를 내려다봄
      B.head.rotation.x += 0.3 * habit(time, 8, 1.4, 3) * idle;
      break;
    }
    case "student": {
      // 통통 튀는 걸음, 서 있으면 몸을 좌우로 흔들며 가볍게 들썩
      B.hips.position.y += Math.abs(Math.sin(phase)) * 0.045 * amount + Math.max(0, Math.sin(time * 4.2)) * 0.012 * idle;
      B.hips.rotation.z += Math.sin(time * 1.6) * 0.05 * idle;
      B.head.rotation.z += Math.sin(time * 1.6 + 0.8) * 0.08 * idle + Math.sin(phase * 2) * 0.04 * amount;
      B.head.rotation.x -= 0.03;
      if (busy) break;
      B.upperarm_L.rotation.x *= 1 + 0.4 * amount;
      B.upperarm_R.rotation.x *= 1 + 0.4 * amount;
      // 서 있을 땐 왼손 주머니
      B.upperarm_L.rotation.x += 0.15 * idle;
      B.upperarm_L.rotation.z += 0.12 * idle;
      B.forearm_L.rotation.x += -0.55 * idle;
      B.forearm_R.rotation.x = -0.25;
      break;
    }
    case "guide": {
      // 앞으로 숙인 산행 자세 (스틱 짚기는 본편 걷기가 그대로 함). 서 있으면 먼 능선을 천천히 둘러봄
      B.spine.rotation.x += 0.05 + 0.1 * amount;
      B.head.rotation.x -= 0.04 + 0.04 * idle;
      if (busy) break;
      B.head.rotation.y += Math.sin(time * 0.45) * 0.35 * idle;
      break;
    }
  }
}

/** 직업 버전 몸동작. 그렸으면 true (u: 진행 0~1, hit: 맞히는 순간 비율, n: 연타 순번) */
export function classMotion(B: Bones, root: THREE.Object3D, cls: ClassId, motion: Motion, u: number, hit: number, n: number): boolean {
  const key = `${cls}:${motion}`;
  switch (key) {
    // ── 군인 ─────────────────────────────
    case "soldier:throw": {
      // 수류탄 투척: 왼손으로 겨누고 오른팔을 뒤로 높이 젖혔다가 머리 위로 크게 던짐, 왼발 내딛기
      const wind = seg(u, 0, hit);
      const fling = seg(u, hit, Math.min(1, hit + 0.25));
      const r = release(u);
      B.upperarm_L.rotation.set(-1.45 * r, 0, -0.1);
      B.forearm_L.rotation.set(-0.1, 0, 0);
      B.upperarm_R.rotation.set((-2.9 * wind + 1.9 * fling) * r, 0, 0.35 * wind * (1 - fling));
      B.forearm_R.rotation.set((-1.5 * wind * (1 - fling) - 0.1) * r, 0, 0);
      B.chest.rotation.y += (0.6 * wind - 1.0 * fling) * r;
      B.spine.rotation.x += (-0.15 * wind + 0.35 * fling) * r;
      B.thigh_L.rotation.x += -0.45 * fling * r;
      B.shin_L.rotation.x += 0.3 * fling * r;
      return true;
    }
    case "soldier:punch":
    case "soldier:swing": {
      // 총검술: 두 손을 모아 허리 높이로 겨눴다가 앞으로 찌르며 내딛음 (연타면 찌르기 반복)
      const reps = motion === "punch" ? Math.max(1, n + 1) : 1;
      const ph = motion === "punch" ? (u * reps * 1.1) % 1 : u;
      const h = motion === "punch" ? 0.45 : hit;
      const thrust = ph < h ? ease(ph / h) : Math.max(0, 1 - (ph - h) / (1 - h));
      const r = release(u, 0.12);
      B.upperarm_R.rotation.set((-0.6 - 0.95 * thrust) * r, 0, -0.25);
      B.forearm_R.rotation.set((-1.3 + 1.2 * thrust) * r, 0, 0);
      B.upperarm_L.rotation.set((-0.9 - 0.6 * thrust) * r, 0, 0.45);
      B.forearm_L.rotation.set((-1.4 + 0.8 * thrust) * r, 0, 0);
      B.chest.rotation.y += (0.35 - 0.55 * thrust) * r;
      B.spine.rotation.x += 0.3 * thrust * r;
      B.thigh_L.rotation.x += -0.55 * thrust * r;
      B.shin_L.rotation.x += 0.35 * thrust * r;
      B.thigh_R.rotation.x += 0.3 * thrust * r;
      return true;
    }
    case "soldier:raise": {
      // 거수경례 → 주먹 불끈 (구호)
      const sal = seg(u, 0, 0.25) * (1 - seg(u, 0.5, 0.62));
      const fist = seg(u, 0.55, 0.7) * release(u);
      B.upperarm_R.rotation.set(-1.25 * sal - 2.8 * fist, 0, 1.05 * sal + 0.15 * fist);
      B.forearm_R.rotation.set(-2.25 * sal - 0.5 * fist, 0, 0);
      B.spine.rotation.x -= 0.1 * (sal + fist);
      B.head.rotation.x -= 0.08 * sal + 0.25 * fist;
      return true;
    }
    case "soldier:point":
    case "soldier:cast": {
      // 무전: 왼손을 귀에 대고 오른손으로 목표를 가리킴
      const k = seg(u, 0, Math.max(0.1, hit)) * release(u);
      B.upperarm_L.rotation.set(-0.9 * k, 0, -0.9 * k);
      B.forearm_L.rotation.set(-2.3 * k, 0, 0);
      B.head.rotation.z += 0.18 * k;
      B.upperarm_R.rotation.set(-1.55 * k, 0, 0);
      B.forearm_R.rotation.set(-0.05, 0, 0);
      B.chest.rotation.y -= 0.2 * k;
      return true;
    }

    // ── 회사원 ───────────────────────────
    case "office:swing": {
      // 서류 가방 옆으로 크게 휘두르기: 몸을 뒤로 감았다가 수평으로 쓸어 침
      const wind = seg(u, 0, hit * 0.8);
      const sweep = seg(u, hit * 0.8, Math.min(1, hit * 1.25));
      const r = release(u, 0.25);
      B.upperarm_R.rotation.set(-1.35 * Math.max(wind, sweep * 0.9) * r, 0, 0.5 * wind * (1 - sweep));
      B.forearm_R.rotation.set(-0.2, 0, 0);
      B.chest.rotation.y += (0.95 * wind - 1.8 * sweep) * r;
      B.spine.rotation.y += (0.25 * wind - 0.45 * sweep) * r;
      B.upperarm_L.rotation.set(-0.5 * sweep * r, 0, -0.5 * sweep * r);
      return true;
    }
    case "office:throw": {
      // 명함 날리기: 팔을 가슴 앞으로 접었다가 손목을 튕기듯 옆으로 펼침
      const fold = seg(u, 0, hit);
      const flick = seg(u, hit, Math.min(1, hit + 0.18));
      const r = release(u);
      B.upperarm_R.rotation.set(-1.25 * r, 0, (-0.75 * fold * (1 - flick) + 0.65 * flick) * r);
      B.forearm_R.rotation.set(-1.6 * fold * (1 - flick) * r, 0, 0);
      B.chest.rotation.y += (0.35 * fold - 0.45 * flick) * r;
      return true;
    }
    case "office:raise": {
      // 넥타이 고쳐 매고 기지개 (강화)
      const tie = seg(u, 0, 0.3) * (1 - seg(u, 0.45, 0.55));
      const up = seg(u, 0.5, 0.7) * release(u);
      B.upperarm_R.rotation.set(-0.7 * tie - 2.9 * up, 0, -0.2 * tie + 0.3 * up);
      B.upperarm_L.rotation.set(-0.7 * tie - 2.9 * up, 0, 0.2 * tie - 0.3 * up);
      B.forearm_R.rotation.set(-1.8 * tie - 0.3 * up, 0, 0);
      B.forearm_L.rotation.set(-1.8 * tie - 0.3 * up, 0, 0);
      B.head.rotation.x += 0.2 * tie - 0.3 * up;
      B.spine.rotation.x -= 0.15 * up;
      return true;
    }

    // ── 교수 ─────────────────────────────
    case "professor:throw": {
      // 분필 던지기: 어깨 높이에서 손목만 짧게 튕김 (왼손은 뒷짐 그대로)
      const cock = seg(u, 0, hit);
      const snap = seg(u, hit, Math.min(1, hit + 0.15));
      const r = release(u);
      B.upperarm_R.rotation.set((-1.5 - 0.6 * cock + 0.7 * snap) * r, 0, 0.1);
      B.forearm_R.rotation.set((-1.7 * cock * (1 - snap) - 0.05) * r, 0, 0);
      B.chest.rotation.y += (0.2 * cock - 0.3 * snap) * r;
      return true;
    }
    case "professor:cast": {
      // 지시봉 휘감기: 앞에서 원을 두 번 그리고 앞으로 콕 찌름
      const draw = seg(u, 0, hit);
      const jab = seg(u, hit, Math.min(1, hit + 0.12));
      const r = release(u);
      const a = draw * Math.PI * 4;
      B.upperarm_R.rotation.set((-1.3 + 0.3 * Math.sin(a) * (1 - jab) - 0.25 * jab) * r, 0, (0.3 * Math.cos(a) * (1 - jab)) * r);
      B.forearm_R.rotation.set((-0.6 * (1 - jab)) * r, 0, 0);
      B.chest.rotation.y -= 0.2 * jab * r;
      B.spine.rotation.x += 0.08 * jab * r;
      return true;
    }
    case "professor:point": {
      // 칠판을 두 번 탁탁 (지시봉), 고개를 끄덕
      const k = seg(u, 0, hit * 0.6) * release(u);
      const tap = Math.max(0, Math.sin(clamp01(u / Math.max(0.2, hit * 1.3)) * Math.PI * 2));
      B.upperarm_R.rotation.set((-1.4 - 0.15 * tap) * k, 0, 0);
      B.forearm_R.rotation.set((-0.2 + 0.2 * tap) * k, 0, 0);
      B.chest.rotation.y -= 0.2 * k;
      B.head.rotation.x += 0.12 * tap * k;
      return true;
    }
    case "professor:raise": {
      // 유레카: 지시봉을 하늘로 번쩍, 고개를 듦
      const k = seg(u, 0, 0.3) * release(u);
      B.upperarm_R.rotation.set(-2.75 * k, 0, 0.15 * k);
      B.forearm_R.rotation.set(-0.15 * k, 0, 0);
      B.head.rotation.x -= 0.3 * k;
      B.spine.rotation.x -= 0.12 * k;
      return true;
    }

    // ── 의사 ─────────────────────────────
    case "doctor:heal": {
      // 두 손을 포개 앞으로 꾹꾹 누름 (심폐소생 압박) 세 번
      const k = seg(u, 0, 0.2) * release(u);
      const press = Math.max(0, Math.sin(clamp01((u - 0.15) / 0.7) * Math.PI * 3)) * k;
      B.upperarm_R.rotation.set((-0.95 + 0.15 * press) * k, 0, -0.35 * k);
      B.upperarm_L.rotation.set((-0.95 + 0.15 * press) * k, 0, 0.35 * k);
      B.forearm_R.rotation.set(-0.25 * k, 0, 0);
      B.forearm_L.rotation.set(-0.25 * k, 0, 0);
      B.spine.rotation.x += 0.3 * k + 0.12 * press;
      B.head.rotation.x += 0.15 * k;
      return true;
    }
    case "doctor:throw": {
      // 밑으로 던지기 (언더핸드)
      const back = seg(u, 0, hit);
      const toss = seg(u, hit, Math.min(1, hit + 0.25));
      const r = release(u);
      B.upperarm_R.rotation.set((0.9 * back - 2.2 * toss) * r, 0, 0.1);
      B.forearm_R.rotation.set(-0.2 - 0.4 * toss * r, 0, 0);
      B.spine.rotation.x += (0.2 * back - 0.1 * toss) * r;
      B.thigh_L.rotation.x += -0.35 * toss * r;
      return true;
    }
    case "doctor:raise": {
      // 청진기를 대듯 왼손을 가슴에, 오른손 왕진 가방을 들어 보임
      const k = seg(u, 0, 0.3) * release(u);
      B.upperarm_L.rotation.set(-0.6 * k, 0, 0.3 * k);
      B.forearm_L.rotation.set(-2.0 * k, 0, 0);
      B.upperarm_R.rotation.set(-1.9 * k, 0, 0.25 * k);
      B.forearm_R.rotation.set(-0.6 * k, 0, 0);
      B.head.rotation.x -= 0.1 * k;
      return true;
    }

    // ── 학생 ─────────────────────────────
    case "student:throw": {
      // 옆으로 던지기 (사이드암) + 살짝 폴짝
      const wind = seg(u, 0, hit);
      const sling = seg(u, hit, Math.min(1, hit + 0.2));
      const r = release(u);
      B.upperarm_R.rotation.set(-0.4 * r, 0, (1.3 * wind + 0.1 * sling) * r);
      B.forearm_R.rotation.set(-0.9 * wind * (1 - sling) * r, 0, 0);
      B.chest.rotation.y += (0.8 * wind - 1.1 * sling) * r;
      root.position.y += Math.sin(clamp01((u - hit) / 0.3) * Math.PI) * 0.18;
      return true;
    }
    case "student:punch": {
      // 가볍게 통통 뛰며 원투 (연타)
      const side = n % 2 === 0;
      const ph = (u * Math.max(1, n + 1) * 1.25) % 1;
      const k = Math.sin(ph * Math.PI);
      const A = side ? B.upperarm_R : B.upperarm_L;
      const F = side ? B.forearm_R : B.forearm_L;
      const A2 = side ? B.upperarm_L : B.upperarm_R;
      const F2 = side ? B.forearm_L : B.forearm_R;
      A.rotation.set(-1.55 * k - 0.35, 0, side ? -0.15 : 0.15);
      F.rotation.set(-1.1 * (1 - k), 0, 0);
      A2.rotation.set(-0.7, 0, side ? 0.25 : -0.25);
      F2.rotation.set(-1.9, 0, 0);
      B.chest.rotation.y += (side ? -0.35 : 0.35) * k;
      root.position.y += Math.abs(Math.sin(u * Math.PI * 4)) * 0.06;
      return true;
    }
    case "student:raise": {
      // 폴짝 뛰며 두 팔 번쩍 (V)
      const k = Math.sin(clamp01(u * 1.3) * Math.PI);
      B.upperarm_R.rotation.set(-2.7 * k, 0, 0.45 * k);
      B.upperarm_L.rotation.set(-2.7 * k, 0, -0.45 * k);
      B.forearm_R.rotation.set(-0.2 * k, 0, 0);
      B.forearm_L.rotation.set(-0.2 * k, 0, 0);
      B.thigh_L.rotation.x += -0.5 * k;
      B.shin_L.rotation.x += 0.9 * k;
      B.shin_R.rotation.x += 0.6 * k;
      root.position.y += 0.35 * k;
      B.head.rotation.x -= 0.25 * k;
      return true;
    }

    // ── 산악 가이드 ───────────────────────
    case "guide:punch": {
      // 스틱 찌르기: 스틱 끝을 앞으로 겨눴다가 쿡쿡 찌름 (연타)
      const ph = (u * Math.max(1, n + 1) * 1.15) % 1;
      const k = Math.sin(ph * Math.PI);
      const r = release(u, 0.12);
      B.upperarm_R.rotation.set((-0.9 - 0.6 * k) * r, 0, 0.05);
      B.forearm_R.rotation.set((-1.3 + 0.9 * k) * r, 0, 0);
      B.chest.rotation.y += (0.25 - 0.4 * k) * r;
      B.spine.rotation.x += 0.15 * k * r;
      B.thigh_L.rotation.x += -0.3 * k * r;
      B.upperarm_L.rotation.set(-0.6 * r, 0, -0.2);
      return true;
    }
    case "guide:slam": {
      // 스틱을 높이 들었다가 땅에 콱 꽂음 (몸을 숙여 체중을 실음)
      const up = seg(u, 0, hit);
      const down = seg(u, hit, Math.min(1, hit + 0.12));
      const r = release(u);
      B.upperarm_R.rotation.set((-2.6 * up + 2.0 * down) * r, 0, 0.1);
      B.forearm_R.rotation.set((-0.3 - 0.4 * down) * r, 0, 0);
      B.upperarm_L.rotation.set((-1.2 * up + 0.4 * down) * r, 0, -0.3);
      B.spine.rotation.x += (-0.15 * up + 0.5 * down) * r;
      B.thigh_L.rotation.x += -0.4 * down * r;
      B.shin_L.rotation.x += 0.5 * down * r;
      B.shin_R.rotation.x += 0.4 * down * r;
      return true;
    }
    case "guide:point":
    case "guide:raise": {
      // 스틱으로 정상을 가리키고 왼손으로 햇빛을 가림
      const k = seg(u, 0, 0.3) * release(u);
      B.upperarm_R.rotation.set(-2.0 * k, 0, 0.1 * k);
      B.forearm_R.rotation.set(-0.1 * k, 0, 0);
      B.upperarm_L.rotation.set(-1.9 * k, 0, 0.45 * k);
      B.forearm_L.rotation.set(-2.2 * k, 0, 0);
      B.head.rotation.x -= 0.3 * k;
      B.spine.rotation.x -= 0.08 * k;
      return true;
    }
  }
  return false;
}
