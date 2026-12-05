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
  office: 0.9,
  professor: 0.78,
  doctor: 1.12,
  student: 1.08,
  soldier: 1.2,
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
      B.spine.rotation.x -= 0.08;
      B.chest.rotation.x -= 0.12;
      B.head.rotation.x -= 0.06;
      if (busy) break;
      {
        // 행군: 팔을 곧게 편 채 앞뒤로 크게 (앞으로는 거의 어깨 높이), 무릎을 높이
        const sw = Math.sin(phase) * amount;
        B.clavicle_L.rotation.set(0, 0, 0);
        B.clavicle_R.rotation.set(0, 0, 0);
        B.upperarm_L.rotation.set(-1.1 * sw, 0, -0.08 - 0.04 * idle);
        B.upperarm_R.rotation.set(1.1 * sw, 0, 0.08 + 0.04 * idle);
        B.thigh_L.rotation.x -= 0.25 * Math.max(0, sw);
        B.thigh_R.rotation.x -= 0.25 * Math.max(0, -sw);
      }
      B.forearm_L.rotation.x = -0.05 - 0.15 * amount;
      B.forearm_R.rotation.x = -0.05 - 0.15 * amount;
      B.hips.position.y += Math.abs(Math.sin(phase)) * 0.02 * amount;
      break;
    }
    case "office": {
      // 살짝 구부정 + 고개 숙임, 가방 든 오른팔은 덜 흔듦. 서 있으면 가끔 손목시계를 봄
      B.spine.rotation.x += 0.2;
      B.chest.rotation.x += 0.12;
      B.head.rotation.x += 0.22;
      B.chest.rotation.z += Math.sin(phase) * 0.06 * amount; // 터벅터벅 어깨가 흔들림
      B.hips.position.y -= 0.03;
      if (busy) break;
      B.upperarm_R.rotation.x *= 0.2;
      B.upperarm_R.rotation.z = 0.05;
      B.forearm_R.rotation.x = -0.1;
      B.upperarm_L.rotation.x *= 0.6;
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
      B.spine.rotation.x -= 0.06;
      B.chest.rotation.x -= 0.06;
      B.head.rotation.x -= 0.14;
      B.chest.rotation.y += Math.sin(phase) * 0.16 * amount;
      B.hips.rotation.z += Math.sin(phase) * 0.06 * amount;
      B.clavicle_L.rotation.set(0, 0, 0);
      B.upperarm_L.rotation.set(0.5, 0, 0.18);
      B.forearm_L.rotation.set(-1.75, 0, 0);
      if (busy) break;
      // 걸을 땐 오른손도 뒷짐 (서 있으면 지시봉을 든 채)
      B.clavicle_R.rotation.set(0, 0, 0);
      B.upperarm_R.rotation.set(0.5 * amount + B.upperarm_R.rotation.x * 0.3 * idle, 0, -0.18 * amount);
      B.forearm_R.rotation.x = -1.75 * amount - 0.3 * idle;
      const lec = habit(time, 6, 1.8, 1) * idle;
      B.upperarm_R.rotation.x += -1.1 * lec;
      B.forearm_R.rotation.x += -0.4 * lec + Math.sin(time * 9) * 0.12 * lec;
      B.chest.rotation.y -= 0.15 * lec;
      break;
    }
    case "doctor": {
      // 꼿꼿하게, 왼손은 가슴 앞에 차트를 든 듯. 걸음이 빠름
      B.spine.rotation.x -= 0.06;
      B.chest.rotation.x -= 0.05;
      B.head.rotation.x -= 0.03;
      B.thigh_L.rotation.x *= 0.75; // 짧고 빠른 보폭
      B.thigh_R.rotation.x *= 0.75;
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
      B.hips.position.y += Math.abs(Math.sin(phase)) * 0.09 * amount + Math.max(0, Math.sin(time * 4.2)) * 0.03 * idle;
      B.spine.rotation.x += Math.sin(phase * 2) * 0.08 * amount;
      B.hips.rotation.z += Math.sin(time * 1.6) * 0.05 * idle;
      B.head.rotation.z += Math.sin(time * 1.6 + 0.8) * 0.08 * idle + Math.sin(phase * 2) * 0.04 * amount;
      B.head.rotation.x -= 0.03;
      if (busy) break;
      B.upperarm_L.rotation.x *= 1 + 0.8 * amount;
      B.upperarm_R.rotation.x *= 1 + 0.8 * amount;
      B.upperarm_L.rotation.z -= 0.15 * amount; // 팔을 옆으로 벌려 신나게
      B.upperarm_R.rotation.z += 0.15 * amount;
      // 서 있을 땐 왼손 주머니
      B.upperarm_L.rotation.x += 0.15 * idle;
      B.upperarm_L.rotation.z += 0.12 * idle;
      B.forearm_L.rotation.x += -0.55 * idle;
      B.forearm_R.rotation.x = -0.25;
      break;
    }
    case "guide": {
      // 앞으로 숙인 산행 자세 (스틱 짚기는 본편 걷기가 그대로 함). 서 있으면 먼 능선을 천천히 둘러봄
      B.spine.rotation.x += 0.08 + 0.22 * amount;
      B.head.rotation.x -= 0.08 + 0.1 * amount;
      B.thigh_L.rotation.x -= 0.12;
      B.thigh_R.rotation.x -= 0.12;
      B.shin_L.rotation.x += 0.22;
      B.shin_R.rotation.x += 0.22;
      B.hips.position.y -= 0.035;
      B.thigh_L.rotation.z -= 0.06; // 넓은 자세
      B.thigh_R.rotation.z += 0.06;
      if (busy) break;
      B.head.rotation.y += Math.sin(time * 0.45) * 0.35 * idle;
      break;
    }
  }
}

/** 직업 버전 몸동작. 그렸으면 true (u: 진행 0~1, hit: 맞히는 순간 비율, n: 연타 순번) */
export function classMotion(B: Bones, root: THREE.Object3D, cls: ClassId, motion: Motion, u: number, hit: number, n: number): boolean {
  const key = `${cls}:${motion}`;
  if (classClip(B, root, key, u, hit, n)) return true;
  if (motion === "spin") {
    // 한 바퀴 도는 동작 (돌려차기 등): 직업별 회전 자세 + 몸통째 한 바퀴
    const k = seg(u, 0, Math.max(0.15, hit));
    root.rotation.y += k * Math.PI * 2;
    classSpin(B, cls, u * Math.PI * 2);
    return true;
  }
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

// ════════════════════════════════════════════════════════════════════════════
// 키포즈 클립: 남은 동작을 직업마다 다른 포즈로 (키포즈 사이를 부드럽게 이음)
// 팔(위팔·아래팔·손)은 절대값, 나머지 뼈는 걷기 자세에 더하는 값. hy = 골반 높이 더하기, y = 몸 전체 높이(점프), ry = 몸통째 돌기
// ════════════════════════════════════════════════════════════════════════════
type V3 = [number, number, number];
type BK =
  | "hips" | "spine" | "chest" | "neck" | "head"
  | "upperarm_L" | "forearm_L" | "hand_L" | "upperarm_R" | "forearm_R" | "hand_R"
  | "thigh_L" | "shin_L" | "foot_L" | "thigh_R" | "shin_R" | "foot_R";
type Pose = { [K in BK]?: V3 } & { hy?: number; y?: number; ry?: number };
type Key = [number, Pose];
const ABS: ReadonlySet<string> = new Set(["upperarm_L", "forearm_L", "hand_L", "upperarm_R", "forearm_R", "hand_R"]);
const SCALAR: ReadonlySet<string> = new Set(["hy", "y", "ry"]);
const ZERO: V3 = [0, 0, 0];

/** 키포즈 재생. 클립 안에 한 번이라도 나온 뼈는 모든 구간에서 다룸 (빠진 키는 0) */
function play(B: Bones, root: THREE.Object3D, keys: Key[], u: number) {
  const names = new Set<string>();
  for (const [, p] of keys) for (const n of Object.keys(p)) names.add(n);
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const [t0, p0] = keys[i];
  const [t1, p1] = keys[i + 1];
  const k = ease(clamp01((u - t0) / Math.max(1e-4, t1 - t0)));
  for (const n of names) {
    if (SCALAR.has(n)) {
      const a = (p0[n as "hy"] as number | undefined) ?? 0;
      const b = (p1[n as "hy"] as number | undefined) ?? 0;
      const v = a + (b - a) * k;
      if (n === "hy") B.hips.position.y += v;
      else if (n === "y") root.position.y += v;
      else root.rotation.y += v;
      continue;
    }
    const a = (p0[n as BK] as V3 | undefined) ?? ZERO;
    const b = (p1[n as BK] as V3 | undefined) ?? ZERO;
    const x = a[0] + (b[0] - a[0]) * k;
    const y = a[1] + (b[1] - a[1]) * k;
    const z = a[2] + (b[2] - a[2]) * k;
    const bone = B[n as BK];
    if (ABS.has(n)) bone.rotation.set(x, y, z);
    else {
      bone.rotation.x += x;
      bone.rotation.y += y;
      bone.rotation.z += z;
    }
  }
}
/** 연타 동작: 한 주기 클립을 n+1 번 되풀이 */
const rep = (u: number, n: number, speed = 1.15) => (u * Math.max(1, n + 1) * speed) % 1;
/** 점프 높이 (포물선) */
const arc = (u: number, a: number, b: number, h: number) => (u <= a || u >= b ? 0 : Math.sin(((u - a) / (b - a)) * Math.PI) * h);

type Clip = (h: number, n: number, u: number) => { keys: Key[]; u?: number; y?: number };

const CLIPS: Record<string, Clip> = {
  // ── 군인: 각지고 절도 있게 (빠르게 들어가 멈춘 듯 버팀) ─────────────────
  "soldier:slam": (h) => ({
    // 개머리판 내려찍기: 두 손을 오른 어깨 위로 → 왼발 깊게 내디디며 아래로 내리꽂음
    keys: [
      [0, {}],
      [h * 0.7, { upperarm_R: [-2.7, 0, 0.2], forearm_R: [-1.6, 0, 0], upperarm_L: [-2.5, 0, 0.6], forearm_L: [-1.8, 0, 0], chest: [-0.2, 0.5, 0], spine: [-0.15, 0, 0] }],
      [h, { upperarm_R: [-0.5, 0, -0.1], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.7, 0, 0.4], forearm_L: [-0.5, 0, 0], chest: [0.2, -0.4, 0], spine: [0.7, 0, 0], thigh_L: [-0.9, 0, 0], shin_L: [0.9, 0, 0], thigh_R: [0.35, 0, 0], shin_R: [0.4, 0, 0], hy: -0.14 }],
      [Math.min(0.92, h + 0.3), { upperarm_R: [-0.5, 0, -0.1], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.7, 0, 0.4], forearm_L: [-0.5, 0, 0], chest: [0.2, -0.4, 0], spine: [0.7, 0, 0], thigh_L: [-0.9, 0, 0], shin_L: [0.9, 0, 0], thigh_R: [0.35, 0, 0], shin_R: [0.4, 0, 0], hy: -0.14 }],
      [1, {}],
    ],
  }),
  "soldier:kick": (h) => ({
    // 군홧발 내려 밟기: 무릎을 가슴까지 높이 → 발바닥으로 앞을 쾅 밟음, 두 주먹은 가슴 앞 경계 자세
    keys: [
      [0, { upperarm_R: [-0.7, 0, -0.3], forearm_R: [-2.0, 0, 0], upperarm_L: [-0.7, 0, 0.3], forearm_L: [-2.0, 0, 0] }],
      [h * 0.75, { upperarm_R: [-0.7, 0, -0.3], forearm_R: [-2.0, 0, 0], upperarm_L: [-0.7, 0, 0.3], forearm_L: [-2.0, 0, 0], thigh_R: [-1.9, 0, 0], shin_R: [2.0, 0, 0], spine: [-0.2, 0, 0] }],
      [h, { upperarm_R: [-0.5, 0, -0.2], forearm_R: [-2.1, 0, 0], upperarm_L: [-0.5, 0, 0.2], forearm_L: [-2.1, 0, 0], thigh_R: [-1.2, 0, 0], shin_R: [0.1, 0, 0], spine: [-0.35, 0, 0], thigh_L: [0.1, 0, 0], shin_L: [0.3, 0, 0] }],
      [1, { upperarm_R: [-0.2, 0, 0], forearm_R: [-0.3, 0, 0], upperarm_L: [-0.2, 0, 0], forearm_L: [-0.3, 0, 0] }],
    ],
  }),
  "soldier:dash": () => ({
    // 포복 돌진: 땅에 바짝 엎드려 팔꿈치로 기어감 (팔 번갈아)
    keys: [
      [0, {}],
      [0.15, { hips: [1.25, 0, 0], hy: -0.62, spine: [0.15, 0, 0], head: [-1.0, 0, 0], upperarm_R: [-2.6, 0, 0.25], forearm_R: [-1.2, 0, 0], upperarm_L: [-1.6, 0, -0.25], forearm_L: [-1.6, 0, 0], thigh_R: [0.1, 0, 0.0], shin_R: [0.9, 0, 0], thigh_L: [-0.5, 0, 0], shin_L: [1.2, 0, 0] }],
      [0.5, { hips: [1.25, 0, 0], hy: -0.62, spine: [0.15, 0, 0], head: [-1.0, 0, 0], upperarm_R: [-1.6, 0, 0.25], forearm_R: [-1.6, 0, 0], upperarm_L: [-2.6, 0, -0.25], forearm_L: [-1.2, 0, 0], thigh_R: [-0.5, 0, 0], shin_R: [1.2, 0, 0], thigh_L: [0.1, 0, 0], shin_L: [0.9, 0, 0] }],
      [0.85, { hips: [1.25, 0, 0], hy: -0.62, spine: [0.15, 0, 0], head: [-1.0, 0, 0], upperarm_R: [-2.6, 0, 0.25], forearm_R: [-1.2, 0, 0], upperarm_L: [-1.6, 0, -0.25], forearm_L: [-1.6, 0, 0], thigh_R: [0.1, 0, 0], shin_R: [0.9, 0, 0], thigh_L: [-0.5, 0, 0], shin_L: [1.2, 0, 0] }],
      [1, {}],
    ],
  }),
  "soldier:leap": (h, _n, u) => ({
    // 고공 강하: 낙하산 펼치듯 두 팔을 옆으로 쫙, 다리는 모아 곧게 → 착지 때 무릎 굽혀 받음
    keys: [
      [0, { thigh_L: [-0.6, 0, 0], shin_L: [1.2, 0, 0], thigh_R: [-0.6, 0, 0], shin_R: [1.2, 0, 0], hy: -0.2, upperarm_R: [0.5, 0, 0.2], upperarm_L: [0.5, 0, -0.2] }],
      [0.2, { upperarm_R: [-0.2, 0, 1.55], forearm_R: [-0.3, 0, 0], upperarm_L: [-0.2, 0, -1.55], forearm_L: [-0.3, 0, 0], spine: [-0.1, 0, 0], head: [-0.2, 0, 0] }],
      [0.8, { upperarm_R: [-0.4, 0, 1.4], forearm_R: [-0.3, 0, 0], upperarm_L: [-0.4, 0, -1.4], forearm_L: [-0.3, 0, 0], thigh_L: [-0.3, 0, 0], thigh_R: [-0.3, 0, 0] }],
      [Math.max(0.9, h), { thigh_L: [-0.9, 0, 0], shin_L: [1.6, 0, 0], thigh_R: [-0.9, 0, 0], shin_R: [1.6, 0, 0], hy: -0.28, spine: [0.45, 0, 0], upperarm_R: [-1.0, 0, 0.5], upperarm_L: [-1.0, 0, -0.5] }],
      [1, {}],
    ],
    y: arc(u, 0.08, Math.max(0.9, h), 3.4),
  }),
  "soldier:heal": () => ({
    // 전투 식량: 쭈그려 앉아 왼손에 든 통조림을 숟가락으로 퍼 먹음 (세 번)
    keys: [
      [0, {}],
      [0.15, { thigh_L: [-1.3, 0, 0], shin_L: [2.2, 0, 0], thigh_R: [-1.3, 0, 0], shin_R: [2.2, 0, 0], hy: -0.45, spine: [0.35, 0, 0], upperarm_L: [-0.7, 0, 0.2], forearm_L: [-1.6, 0, 0], upperarm_R: [-0.5, 0, -0.3], forearm_R: [-1.5, 0, 0] }],
      [0.3, { thigh_L: [-1.3, 0, 0], shin_L: [2.2, 0, 0], thigh_R: [-1.3, 0, 0], shin_R: [2.2, 0, 0], hy: -0.45, spine: [0.3, 0, 0], head: [-0.1, 0, 0], upperarm_L: [-0.7, 0, 0.2], forearm_L: [-1.6, 0, 0], upperarm_R: [-0.9, 0, -0.35], forearm_R: [-2.5, 0, 0] }],
      [0.45, { thigh_L: [-1.3, 0, 0], shin_L: [2.2, 0, 0], thigh_R: [-1.3, 0, 0], shin_R: [2.2, 0, 0], hy: -0.45, spine: [0.35, 0, 0], upperarm_L: [-0.7, 0, 0.2], forearm_L: [-1.6, 0, 0], upperarm_R: [-0.5, 0, -0.3], forearm_R: [-1.5, 0, 0] }],
      [0.6, { thigh_L: [-1.3, 0, 0], shin_L: [2.2, 0, 0], thigh_R: [-1.3, 0, 0], shin_R: [2.2, 0, 0], hy: -0.45, spine: [0.3, 0, 0], head: [-0.1, 0, 0], upperarm_L: [-0.7, 0, 0.2], forearm_L: [-1.6, 0, 0], upperarm_R: [-0.9, 0, -0.35], forearm_R: [-2.5, 0, 0] }],
      [0.85, { thigh_L: [-1.3, 0, 0], shin_L: [2.2, 0, 0], thigh_R: [-1.3, 0, 0], shin_R: [2.2, 0, 0], hy: -0.45, spine: [0.35, 0, 0], upperarm_L: [-0.7, 0, 0.2], forearm_L: [-1.6, 0, 0], upperarm_R: [-0.5, 0, -0.3], forearm_R: [-1.5, 0, 0] }],
      [1, {}],
    ],
  }),

  // ── 회사원: 지치고 구부정, 서류 가방이 중심 ─────────────────────────
  "office:slam": (h) => ({
    // 책상 엎기: 허리 굽혀 책상 모서리를 잡고 → 온몸으로 번쩍 들어 앞으로 넘김
    keys: [
      [0, {}],
      [h * 0.6, { spine: [0.95, 0, 0], thigh_L: [-0.8, 0, 0], shin_L: [1.2, 0, 0], thigh_R: [-0.8, 0, 0], shin_R: [1.2, 0, 0], hy: -0.25, upperarm_R: [-0.6, 0, -0.15], forearm_R: [-0.3, 0, 0], upperarm_L: [-0.6, 0, 0.15], forearm_L: [-0.3, 0, 0] }],
      [h, { spine: [-0.4, 0, 0], head: [-0.35, 0, 0], upperarm_R: [-3.0, 0, 0.3], forearm_R: [-0.5, 0, 0], upperarm_L: [-3.0, 0, -0.3], forearm_L: [-0.5, 0, 0], y: 0.12 }],
      [Math.min(0.9, h + 0.15), { spine: [0.5, 0, 0], upperarm_R: [-1.3, 0, 0.3], forearm_R: [-0.1, 0, 0], upperarm_L: [-1.3, 0, -0.3], forearm_L: [-0.1, 0, 0], thigh_L: [-0.5, 0, 0], shin_L: [0.6, 0, 0] }],
      [1, {}],
    ],
  }),
  "office:cast": (h) => ({
    // 결재 서류 내밀기: 두 손으로 서류를 받쳐 들고 꾸벅 숙이며 앞으로 쑥
    keys: [
      [0, { upperarm_R: [-0.6, 0, -0.3], forearm_R: [-1.8, 0, 0], upperarm_L: [-0.6, 0, 0.3], forearm_L: [-1.8, 0, 0] }],
      [h, { upperarm_R: [-1.45, 0, -0.2], forearm_R: [-0.2, 0, 0], upperarm_L: [-1.45, 0, 0.2], forearm_L: [-0.2, 0, 0], spine: [0.55, 0, 0], head: [0.35, 0, 0], thigh_L: [-0.3, 0, 0] }],
      [0.85, { upperarm_R: [-1.45, 0, -0.2], forearm_R: [-0.2, 0, 0], upperarm_L: [-1.45, 0, 0.2], forearm_L: [-0.2, 0, 0], spine: [0.55, 0, 0], head: [0.35, 0, 0], thigh_L: [-0.3, 0, 0] }],
      [1, {}],
    ],
  }),
  "office:point": (h) => ({
    // 노래방 마이크: 오른손 마이크를 입에, 고개 젖혀 열창, 왼팔은 옆으로 쭉 뻗어 흔듦
    keys: [
      [0, {}],
      [h * 0.7, { upperarm_R: [-1.0, 0, -0.5], forearm_R: [-2.4, 0, 0], upperarm_L: [-1.2, 0, -1.0], forearm_L: [-0.2, 0, 0], head: [-0.45, 0, 0], spine: [-0.3, 0, 0], chest: [0, -0.2, 0] }],
      [h, { upperarm_R: [-1.0, 0, -0.5], forearm_R: [-2.4, 0, 0], upperarm_L: [-2.2, 0, -0.7], forearm_L: [-0.2, 0, 0], head: [-0.55, 0, 0.15], spine: [-0.4, 0, 0], chest: [0, 0.15, 0] }],
      [0.85, { upperarm_R: [-1.0, 0, -0.5], forearm_R: [-2.4, 0, 0], upperarm_L: [-1.2, 0, -1.0], forearm_L: [-0.2, 0, 0], head: [-0.45, 0, -0.15], spine: [-0.3, 0, 0] }],
      [1, {}],
    ],
  }),
  "office:punch": (_h, n, u) => ({
    // 스테이플러 연타: 웅크려 두 손을 포개 허리 앞에서 쾅쾅 내리누름
    u: rep(u, n, 1.3),
    keys: [
      [0, { spine: [0.6, 0, 0], head: [0.2, 0, 0], upperarm_R: [-1.35, 0, -0.2], forearm_R: [-1.5, 0, 0], upperarm_L: [-1.35, 0, 0.2], forearm_L: [-1.5, 0, 0] }],
      [0.45, { spine: [0.75, 0, 0], head: [0.25, 0, 0], upperarm_R: [-0.7, 0, -0.2], forearm_R: [-0.6, 0, 0], upperarm_L: [-0.7, 0, 0.2], forearm_L: [-0.6, 0, 0], hy: -0.06 }],
      [1, { spine: [0.6, 0, 0], head: [0.2, 0, 0], upperarm_R: [-1.35, 0, -0.2], forearm_R: [-1.5, 0, 0], upperarm_L: [-1.35, 0, 0.2], forearm_L: [-1.5, 0, 0] }],
    ],
  }),
  "office:kick": (h) => ({
    // 짜증 섞인 정강이 차기: 두 손은 허리에 (뒷짐 아님), 발끝으로 낮게 툭
    keys: [
      [0, { upperarm_R: [0.1, 0, 0.6], forearm_R: [-1.9, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0] }],
      [h * 0.7, { upperarm_R: [0.1, 0, 0.6], forearm_R: [-1.9, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], thigh_R: [0.5, 0, 0], shin_R: [1.0, 0, 0], spine: [0.15, 0, 0] }],
      [h, { upperarm_R: [0.1, 0, 0.6], forearm_R: [-1.9, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], thigh_R: [-0.75, 0, 0], shin_R: [0.15, 0, 0], spine: [-0.15, 0, 0], head: [0.2, 0, 0] }],
      [1, {}],
    ],
  }),
  "office:dash": () => ({
    // 지각 질주: 가방을 가슴에 꼭 끌어안고, 왼손은 앞으로 뻗어 "잠깐만요!"
    keys: [
      [0, {}],
      [0.15, { spine: [0.6, 0, 0], head: [-0.4, 0, 0], upperarm_R: [-0.7, 0, -0.5], forearm_R: [-2.3, 0, 0], upperarm_L: [-1.8, 0, -0.1], forearm_L: [-0.2, 0, 0], thigh_L: [-0.9, 0, 0], shin_L: [0.8, 0, 0], thigh_R: [0.6, 0, 0], shin_R: [1.1, 0, 0] }],
      [0.85, { spine: [0.6, 0, 0], head: [-0.4, 0, 0], upperarm_R: [-0.7, 0, -0.5], forearm_R: [-2.3, 0, 0], upperarm_L: [-1.8, 0, -0.1], forearm_L: [-0.2, 0, 0], thigh_L: [-0.9, 0, 0], shin_L: [0.8, 0, 0], thigh_R: [0.6, 0, 0], shin_R: [1.1, 0, 0] }],
      [1, {}],
    ],
  }),
  "office:leap": (h, _n, u) => ({
    // 출근길 점프(개찰구 넘기): 가방을 머리 위로 치켜들고 두 다리를 옆으로 접어 넘음
    keys: [
      [0, { thigh_L: [-0.5, 0, 0], shin_L: [1.0, 0, 0], thigh_R: [-0.5, 0, 0], shin_R: [1.0, 0, 0], hy: -0.15 }],
      [0.25, { upperarm_R: [-2.9, 0, 0.1], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.6, 0, -0.9], forearm_L: [-0.3, 0, 0], thigh_L: [-1.5, 0, 0], shin_L: [2.0, 0, 0], thigh_R: [-1.2, 0, 0], shin_R: [2.1, 0, 0], spine: [0.2, 0, 0.25] }],
      [0.75, { upperarm_R: [-2.9, 0, 0.1], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.6, 0, -0.9], forearm_L: [-0.3, 0, 0], thigh_L: [-1.5, 0, 0], shin_L: [2.0, 0, 0], thigh_R: [-1.2, 0, 0], shin_R: [2.1, 0, 0], spine: [0.2, 0, -0.25] }],
      [Math.max(0.9, h), { thigh_L: [-0.7, 0, 0], shin_L: [1.3, 0, 0], thigh_R: [-0.7, 0, 0], shin_R: [1.3, 0, 0], hy: -0.2, spine: [0.5, 0, 0], upperarm_R: [-0.8, 0, 0.3] }],
      [1, {}],
    ],
    y: arc(u, 0.08, Math.max(0.9, h), 2.6),
  }),
  "office:heal": () => ({
    // 아메리카노 한 모금: 왼손은 허리에, 오른손 컵을 입에 → 고개 젖혀 꿀꺽 → "후—" 하고 어깨 축 처짐
    keys: [
      [0, {}],
      [0.25, { upperarm_R: [-0.6, 0, -0.45], forearm_R: [-2.5, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], head: [-0.15, 0, 0] }],
      [0.6, { upperarm_R: [-1.1, 0, -0.45], forearm_R: [-2.6, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], head: [-0.55, 0, 0], spine: [-0.2, 0, 0] }],
      [0.85, { upperarm_R: [-0.4, 0, 0], forearm_R: [-1.2, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], head: [0.3, 0, 0], spine: [0.3, 0, 0], hy: -0.05 }],
      [1, {}],
    ],
  }),

  // ── 교수: 느릿하고 연극적, 왼손 뒷짐이 기본 ──────────────────────────
  "professor:swing": (h) => ({
    // 지시봉 펜싱 베기: 왼손 뒷짐, 지시봉을 머리 높이에서 오른쪽→왼쪽으로 크게 가름
    keys: [
      [0, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0] }],
      [h * 0.75, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0], upperarm_R: [-1.7, 0, 1.2], forearm_R: [-0.3, 0, 0], chest: [0, 0.7, 0], head: [-0.15, 0, 0] }],
      [h, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0], upperarm_R: [-1.6, 0, -0.6], forearm_R: [-0.1, 0, 0], chest: [0, -0.8, 0], thigh_L: [-0.5, 0, 0], shin_L: [0.4, 0, 0] }],
      [Math.min(0.9, h + 0.25), { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0], upperarm_R: [-1.6, 0, -0.6], forearm_R: [-0.1, 0, 0], chest: [0, -0.8, 0], thigh_L: [-0.5, 0, 0], shin_L: [0.4, 0, 0] }],
      [1, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0] }],
    ],
  }),
  "professor:slam": (h) => ({
    // 두꺼운 전공 서적 내려찍기: 두 손으로 책을 머리 위로 → 교탁 치듯 쾅
    keys: [
      [0, {}],
      [h * 0.8, { upperarm_R: [-2.9, 0, -0.35], forearm_R: [-1.0, 0, 0], upperarm_L: [-2.9, 0, 0.35], forearm_L: [-1.0, 0, 0], spine: [-0.3, 0, 0], head: [-0.3, 0, 0] }],
      [h, { upperarm_R: [-1.0, 0, -0.3], forearm_R: [-0.6, 0, 0], upperarm_L: [-1.0, 0, 0.3], forearm_L: [-0.6, 0, 0], spine: [0.6, 0, 0], head: [0.2, 0, 0] }],
      [Math.min(0.9, h + 0.25), { upperarm_R: [-1.0, 0, -0.3], forearm_R: [-0.6, 0, 0], upperarm_L: [-1.0, 0, 0.3], forearm_L: [-0.6, 0, 0], spine: [0.6, 0, 0], head: [0.2, 0, 0] }],
      [1, {}],
    ],
  }),
  "professor:punch": (_h, n, u) => ({
    // 지시봉 펜싱 찌르기: 왼팔은 뒤로 높이 (앙 가르드), 깊게 런지하며 오른팔을 쭉
    u: rep(u, n, 1.0),
    keys: [
      [0, { upperarm_L: [-2.0, 0, -0.7], forearm_L: [-1.6, 0, 0], upperarm_R: [-1.0, 0, 0.1], forearm_R: [-1.0, 0, 0], chest: [0, 0.4, 0] }],
      [0.4, { upperarm_L: [-2.0, 0, -0.7], forearm_L: [-1.6, 0, 0], upperarm_R: [-1.55, 0, 0], forearm_R: [0, 0, 0], chest: [0, -0.2, 0], spine: [0.3, 0, 0], thigh_L: [-1.0, 0, 0], shin_L: [1.0, 0, 0], thigh_R: [0.5, 0, 0], hy: -0.15 }],
      [1, { upperarm_L: [-2.0, 0, -0.7], forearm_L: [-1.6, 0, 0], upperarm_R: [-1.0, 0, 0.1], forearm_R: [-1.0, 0, 0], chest: [0, 0.4, 0] }],
    ],
  }),
  "professor:kick": (h) => ({
    // 깜짝 놀라 발끝 툭: 두 손을 들고 몸을 뒤로 젖히며 조심스레 작게 참
    keys: [
      [0, {}],
      [h, { upperarm_R: [-1.6, 0, 0.6], forearm_R: [-1.8, 0, 0], upperarm_L: [-1.6, 0, -0.6], forearm_L: [-1.8, 0, 0], spine: [-0.45, 0, 0], head: [-0.2, 0, 0], thigh_R: [-0.9, 0, 0], shin_R: [0.3, 0, 0] }],
      [0.85, { upperarm_R: [-1.6, 0, 0.6], forearm_R: [-1.8, 0, 0], upperarm_L: [-1.6, 0, -0.6], forearm_L: [-1.8, 0, 0], spine: [-0.3, 0, 0] }],
      [1, {}],
    ],
  }),
  "professor:dash": () => ({
    // 종종걸음 서두르기: 왼손은 안경을 붙잡고 오른손 지시봉은 뒤로, 상체만 앞으로
    keys: [
      [0, {}],
      [0.15, { upperarm_L: [-1.2, 0, 0.2], forearm_L: [-2.5, 0, 0], upperarm_R: [0.7, 0, 0.2], forearm_R: [-0.2, 0, 0], spine: [0.7, 0, 0], head: [-0.5, 0, 0], thigh_L: [-0.6, 0, 0], shin_L: [0.9, 0, 0], thigh_R: [0.3, 0, 0], shin_R: [0.9, 0, 0] }],
      [0.85, { upperarm_L: [-1.2, 0, 0.2], forearm_L: [-2.5, 0, 0], upperarm_R: [0.7, 0, 0.2], forearm_R: [-0.2, 0, 0], spine: [0.7, 0, 0], head: [-0.5, 0, 0], thigh_L: [0.3, 0, 0], shin_L: [0.9, 0, 0], thigh_R: [-0.6, 0, 0], shin_R: [0.9, 0, 0] }],
      [1, {}],
    ],
  }),
  "professor:leap": (h, _n, u) => ({
    // 무거운 몸 점프: 두 팔을 허우적 (풍차), 다리는 어설프게 벌어짐
    keys: [
      [0, { thigh_L: [-0.4, 0, 0], shin_L: [0.8, 0, 0], thigh_R: [-0.4, 0, 0], shin_R: [0.8, 0, 0], hy: -0.12 }],
      [0.3, { upperarm_R: [-2.8, 0, 0.9], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.3, 0, -1.3], forearm_L: [-0.2, 0, 0], thigh_L: [-0.8, 0, 0], shin_L: [0.4, 0, 0], thigh_R: [0.3, 0, 0], shin_R: [0.7, 0, 0], spine: [-0.2, 0, 0], head: [-0.3, 0, 0] }],
      [0.6, { upperarm_R: [-0.3, 0, 1.3], forearm_R: [-0.2, 0, 0], upperarm_L: [-2.8, 0, -0.9], forearm_L: [-0.2, 0, 0], thigh_L: [0.3, 0, 0], shin_L: [0.7, 0, 0], thigh_R: [-0.8, 0, 0], shin_R: [0.4, 0, 0], spine: [-0.2, 0, 0] }],
      [Math.max(0.9, h), { thigh_L: [-0.6, 0, 0], shin_L: [1.1, 0, 0], thigh_R: [-0.6, 0, 0], shin_R: [1.1, 0, 0], hy: -0.18, spine: [0.4, 0, 0], upperarm_R: [-0.9, 0, 0.6], upperarm_L: [-0.9, 0, -0.6] }],
      [1, {}],
    ],
    y: arc(u, 0.08, Math.max(0.9, h), 2.2),
  }),
  "professor:heal": () => ({
    // 생각에 잠김: 오른손으로 턱을 괴고 고개를 갸웃, 왼손 뒷짐 — 천천히 끄덕
    keys: [
      [0, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0] }],
      [0.3, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0], upperarm_R: [-0.55, 0, -0.55], forearm_R: [-2.55, 0, 0], head: [0.15, 0, 0.25], spine: [0.1, 0, 0] }],
      [0.6, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0], upperarm_R: [-0.55, 0, -0.55], forearm_R: [-2.55, 0, 0], head: [0.35, 0, 0.1], spine: [0.15, 0, 0] }],
      [0.85, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0], upperarm_R: [-0.55, 0, -0.55], forearm_R: [-2.55, 0, 0], head: [-0.2, 0, 0], spine: [-0.1, 0, 0] }],
      [1, { upperarm_L: [0.5, 0, 0.18], forearm_L: [-1.75, 0, 0] }],
    ],
  }),

  // ── 의사: 정확하고 군더더기 없이 ──────────────────────────────────
  "doctor:swing": (h) => ({
    // 왕진 가방 백핸드: 가방을 왼 어깨 쪽으로 접었다가 바깥으로 짧고 날카롭게 휙
    keys: [
      [0, {}],
      [h * 0.8, { upperarm_R: [-1.3, 0, -1.0], forearm_R: [-1.3, 0, 0], chest: [0, -0.55, 0], upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0] }],
      [h, { upperarm_R: [-1.3, 0, 1.3], forearm_R: [-0.1, 0, 0], chest: [0, 0.5, 0], upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0] }],
      [Math.min(0.9, h + 0.2), { upperarm_R: [-1.2, 0, 1.3], forearm_R: [-0.1, 0, 0], chest: [0, 0.45, 0], upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0] }],
      [1, {}],
    ],
  }),
  "doctor:slam": (h) => ({
    // 제세동기 "클리어!": 패들 둘을 가슴 옆에 들었다가 두 손 모아 앞 아래로 꾹
    keys: [
      [0, {}],
      [h * 0.75, { upperarm_R: [-1.0, 0, 0.75], forearm_R: [-1.8, 0, 0], upperarm_L: [-1.0, 0, -0.75], forearm_L: [-1.8, 0, 0], spine: [-0.2, 0, 0], head: [-0.15, 0, 0] }],
      [h, { upperarm_R: [-1.0, 0, -0.15], forearm_R: [-0.3, 0, 0], upperarm_L: [-1.0, 0, 0.15], forearm_L: [-0.3, 0, 0], spine: [0.8, 0, 0], thigh_L: [-0.6, 0, 0], shin_L: [0.8, 0, 0], hy: -0.1 }],
      [Math.min(0.9, h + 0.2), { upperarm_R: [-1.0, 0, -0.15], forearm_R: [-0.3, 0, 0], upperarm_L: [-1.0, 0, 0.15], forearm_L: [-0.3, 0, 0], spine: [0.8, 0, 0], thigh_L: [-0.6, 0, 0], shin_L: [0.8, 0, 0], hy: -0.1 }],
      [1, {}],
    ],
  }),
  "doctor:cast": (h) => ({
    // 엑스레이 필름을 불빛에 비춰 봄: 두 손을 머리 위 앞으로 들고 올려다봄
    keys: [
      [0, {}],
      [h, { upperarm_R: [-2.3, 0, 0.35], forearm_R: [-0.7, 0, 0], upperarm_L: [-2.3, 0, -0.35], forearm_L: [-0.7, 0, 0], head: [-0.45, 0, 0], spine: [-0.15, 0, 0] }],
      [0.85, { upperarm_R: [-2.3, 0, 0.35], forearm_R: [-0.7, 0, 0], upperarm_L: [-2.3, 0, -0.35], forearm_L: [-0.7, 0, 0], head: [-0.45, 0, 0.12], spine: [-0.15, 0, 0] }],
      [1, {}],
    ],
  }),
  "doctor:point": (h) => ({
    // 진단: 왼손 차트를 보며 오른손 펜으로 아래쪽 환부를 콕 짚음
    keys: [
      [0, { upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0] }],
      [h, { upperarm_L: [-0.5, 0, 0.12], forearm_L: [-1.6, 0, 0], upperarm_R: [-1.0, 0, -0.1], forearm_R: [-0.1, 0, 0], spine: [0.45, 0, 0], head: [0.45, 0, 0] }],
      [0.85, { upperarm_L: [-0.5, 0, 0.12], forearm_L: [-1.6, 0, 0], upperarm_R: [-1.0, 0, -0.1], forearm_R: [-0.1, 0, 0], spine: [0.45, 0, 0], head: [0.45, 0, 0] }],
      [1, { upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0] }],
    ],
  }),
  "doctor:punch": (_h, n, u) => ({
    // 메스 연타: 왼손은 장갑 낀 듯 위로 세우고, 오른손만 가슴 높이에서 짧고 빠르게 콕콕
    u: rep(u, n, 1.6),
    keys: [
      [0, { upperarm_L: [-0.5, 0, -0.35], forearm_L: [-2.2, 0, 0], upperarm_R: [-0.9, 0, -0.1], forearm_R: [-1.6, 0, 0], spine: [0.2, 0, 0] }],
      [0.35, { upperarm_L: [-0.5, 0, -0.35], forearm_L: [-2.2, 0, 0], upperarm_R: [-1.45, 0, -0.1], forearm_R: [-0.3, 0, 0], spine: [0.3, 0, 0] }],
      [1, { upperarm_L: [-0.5, 0, -0.35], forearm_L: [-2.2, 0, 0], upperarm_R: [-0.9, 0, -0.1], forearm_R: [-1.6, 0, 0], spine: [0.2, 0, 0] }],
    ],
  }),
  "doctor:kick": (h) => ({
    // 무릎 반사: 무릎을 높이 든 채 정강이만 탁 튕김, 두 손은 차트를 든 채 꼿꼿
    keys: [
      [0, { upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0], upperarm_R: [-0.35, 0, -0.12], forearm_R: [-1.45, 0, 0] }],
      [h * 0.7, { upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0], upperarm_R: [-0.35, 0, -0.12], forearm_R: [-1.45, 0, 0], thigh_R: [-1.5, 0, 0], shin_R: [1.6, 0, 0] }],
      [h, { upperarm_L: [-0.35, 0, 0.12], forearm_L: [-1.45, 0, 0], upperarm_R: [-0.35, 0, -0.12], forearm_R: [-1.45, 0, 0], thigh_R: [-1.5, 0, 0], shin_R: [0.0, 0, 0], spine: [-0.1, 0, 0] }],
      [1, {}],
    ],
  }),
  "doctor:dash": () => ({
    // 회진 경보: 꼿꼿한 상체, 팔꿈치 90°로 힘차게 흔드는 빠른 걸음 (뛰지 않음)
    keys: [
      [0, {}],
      [0.15, { spine: [0.15, 0, 0], upperarm_R: [-1.0, 0, 0], forearm_R: [-1.6, 0, 0], upperarm_L: [0.7, 0, 0], forearm_L: [-1.6, 0, 0], thigh_L: [-0.7, 0, 0], thigh_R: [0.4, 0, 0] }],
      [0.5, { spine: [0.15, 0, 0], upperarm_R: [0.7, 0, 0], forearm_R: [-1.6, 0, 0], upperarm_L: [-1.0, 0, 0], forearm_L: [-1.6, 0, 0], thigh_L: [0.4, 0, 0], thigh_R: [-0.7, 0, 0] }],
      [0.85, { spine: [0.15, 0, 0], upperarm_R: [-1.0, 0, 0], forearm_R: [-1.6, 0, 0], upperarm_L: [0.7, 0, 0], forearm_L: [-1.6, 0, 0], thigh_L: [-0.7, 0, 0], thigh_R: [0.4, 0, 0] }],
      [1, {}],
    ],
  }),
  "doctor:leap": (h, _n, u) => ({
    // 깔끔한 수직 점프: 팔은 몸에 붙이고 다리는 곧게 모음 → 정확한 착지
    keys: [
      [0, { thigh_L: [-0.5, 0, 0], shin_L: [1.0, 0, 0], thigh_R: [-0.5, 0, 0], shin_R: [1.0, 0, 0], hy: -0.15, upperarm_R: [0.4, 0, 0.1], upperarm_L: [0.4, 0, -0.1] }],
      [0.2, { upperarm_R: [0.15, 0, 0.12], upperarm_L: [0.15, 0, -0.12], foot_L: [0.6, 0, 0], foot_R: [0.6, 0, 0], head: [-0.1, 0, 0] }],
      [0.8, { upperarm_R: [0.15, 0, 0.12], upperarm_L: [0.15, 0, -0.12], foot_L: [0.6, 0, 0], foot_R: [0.6, 0, 0] }],
      [Math.max(0.9, h), { thigh_L: [-0.6, 0, 0], shin_L: [1.1, 0, 0], thigh_R: [-0.6, 0, 0], shin_R: [1.1, 0, 0], hy: -0.16, spine: [0.25, 0, 0] }],
      [1, {}],
    ],
    y: arc(u, 0.08, Math.max(0.9, h), 3.0),
  }),

  // ── 학생: 통통 튀는 태권도 ─────────────────────────────────────
  "student:swing": (h, _n, u) => ({
    // 훅 크게 휘두르기: 폴짝 뛰며 몸통을 확 돌림
    keys: [
      [0, { upperarm_L: [-0.7, 0, 0.25], forearm_L: [-1.9, 0, 0] }],
      [h * 0.75, { upperarm_L: [-0.7, 0, 0.25], forearm_L: [-1.9, 0, 0], upperarm_R: [-1.4, 0, 1.3], forearm_R: [-1.2, 0, 0], chest: [0, 0.8, 0], spine: [0, 0.2, 0] }],
      [h, { upperarm_L: [-0.7, 0, 0.25], forearm_L: [-1.9, 0, 0], upperarm_R: [-1.5, 0, -0.5], forearm_R: [-1.2, 0, 0], chest: [0, -1.0, 0], spine: [0, -0.3, 0] }],
      [1, {}],
    ],
    y: arc(u, h * 0.6, Math.min(1, h + 0.25), 0.25),
  }),
  "student:slam": (h, _n, u) => ({
    // 점프 해머: 뛰어오르며 두 주먹을 머리 위로 모았다가 착지하며 내리침
    keys: [
      [0, { thigh_L: [-0.6, 0, 0], shin_L: [1.2, 0, 0], thigh_R: [-0.6, 0, 0], shin_R: [1.2, 0, 0], hy: -0.18 }],
      [h * 0.75, { upperarm_R: [-3.0, 0, -0.25], forearm_R: [-1.2, 0, 0], upperarm_L: [-3.0, 0, 0.25], forearm_L: [-1.2, 0, 0], spine: [-0.35, 0, 0], thigh_L: [-1.0, 0, 0], shin_L: [1.8, 0, 0], thigh_R: [-0.4, 0, 0], shin_R: [1.6, 0, 0] }],
      [h, { upperarm_R: [-0.8, 0, -0.2], forearm_R: [-0.3, 0, 0], upperarm_L: [-0.8, 0, 0.2], forearm_L: [-0.3, 0, 0], spine: [0.75, 0, 0], thigh_L: [-1.1, 0, 0], shin_L: [1.6, 0, 0], thigh_R: [-1.1, 0, 0], shin_R: [1.6, 0, 0], hy: -0.32 }],
      [Math.min(0.9, h + 0.2), { upperarm_R: [-0.8, 0, -0.2], forearm_R: [-0.3, 0, 0], upperarm_L: [-0.8, 0, 0.2], forearm_L: [-0.3, 0, 0], spine: [0.7, 0, 0], thigh_L: [-1.1, 0, 0], shin_L: [1.6, 0, 0], thigh_R: [-1.1, 0, 0], shin_R: [1.6, 0, 0], hy: -0.32 }],
      [1, {}],
    ],
    y: arc(u, 0.05, h, 0.8),
  }),
  "student:cast": (h) => ({
    // 기합!: 기마 자세로 주먹을 허리에 당겼다가 두 손바닥을 앞으로 쭉
    keys: [
      [0, {}],
      [h * 0.7, { thigh_L: [-0.7, 0, -0.35], shin_L: [1.1, 0, 0], thigh_R: [-0.7, 0, 0.35], shin_R: [1.1, 0, 0], hy: -0.22, upperarm_R: [0.5, 0, 0.15], forearm_R: [-2.2, 0, 0], upperarm_L: [0.5, 0, -0.15], forearm_L: [-2.2, 0, 0], spine: [-0.1, 0, 0] }],
      [h, { thigh_L: [-0.7, 0, -0.35], shin_L: [1.1, 0, 0], thigh_R: [-0.7, 0, 0.35], shin_R: [1.1, 0, 0], hy: -0.22, upperarm_R: [-1.55, 0, -0.1], forearm_R: [0, 0, 0], upperarm_L: [-1.55, 0, 0.1], forearm_L: [0, 0, 0], head: [-0.15, 0, 0] }],
      [0.85, { thigh_L: [-0.7, 0, -0.35], shin_L: [1.1, 0, 0], thigh_R: [-0.7, 0, 0.35], shin_R: [1.1, 0, 0], hy: -0.22, upperarm_R: [-1.55, 0, -0.1], forearm_R: [0, 0, 0], upperarm_L: [-1.55, 0, 0.1], forearm_L: [0, 0, 0] }],
      [1, {}],
    ],
  }),
  "student:point": (h, _n, u) => ({
    // 하늘 찌르기: 폴짝 뛰며 오른 검지를 하늘로, 왼손은 허리
    keys: [
      [0, {}],
      [h, { upperarm_R: [-2.95, 0, 0.1], forearm_R: [0, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], head: [-0.4, 0, 0], spine: [-0.15, 0, -0.15], thigh_L: [-0.4, 0, 0], shin_L: [1.2, 0, 0] }],
      [0.85, { upperarm_R: [-2.95, 0, 0.1], forearm_R: [0, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], head: [-0.4, 0, 0], spine: [-0.15, 0, -0.15] }],
      [1, {}],
    ],
    y: arc(u, h * 0.5, Math.min(1, h + 0.3), 0.3),
  }),
  "student:kick": (h, _n, u) => ({
    // 높은 앞차기: 발이 머리 높이까지, 몸은 뒤로 젖히고 두 주먹 가드, 차고 나서 폴짝
    keys: [
      [0, { upperarm_R: [-0.7, 0, -0.25], forearm_R: [-1.9, 0, 0], upperarm_L: [-0.7, 0, 0.25], forearm_L: [-1.9, 0, 0] }],
      [h * 0.6, { upperarm_R: [-0.7, 0, -0.25], forearm_R: [-1.9, 0, 0], upperarm_L: [-0.7, 0, 0.25], forearm_L: [-1.9, 0, 0], thigh_R: [-1.6, 0, 0], shin_R: [2.0, 0, 0] }],
      [h, { upperarm_R: [0.3, 0, 0.3], forearm_R: [-1.6, 0, 0], upperarm_L: [-0.9, 0, 0.3], forearm_L: [-1.9, 0, 0], thigh_R: [-2.4, 0, 0], shin_R: [0.05, 0, 0], spine: [-0.5, 0, 0], head: [0.2, 0, 0] }],
      [Math.min(0.9, h + 0.15), { upperarm_R: [-0.7, 0, -0.25], forearm_R: [-1.9, 0, 0], upperarm_L: [-0.7, 0, 0.25], forearm_L: [-1.9, 0, 0], thigh_R: [-1.4, 0, 0], shin_R: [1.8, 0, 0], spine: [-0.1, 0, 0] }],
      [1, {}],
    ],
    y: arc(u, Math.min(0.95, h + 0.1), 1, 0.15),
  }),
  "student:dash": () => ({
    // 날아차기: 공중에서 오른 다리를 앞으로 쭉, 왼 다리는 접고 몸은 뒤로 눕힘
    keys: [
      [0, {}],
      [0.2, { thigh_R: [-1.6, 0, 0], shin_R: [0.05, 0, 0], thigh_L: [-1.0, 0, 0], shin_L: [2.2, 0, 0], spine: [-0.55, 0, 0], head: [0.35, 0, 0], upperarm_R: [-0.6, 0, -0.3], forearm_R: [-2.0, 0, 0], upperarm_L: [-0.6, 0, 0.3], forearm_L: [-2.0, 0, 0], y: 0.75 }],
      [0.85, { thigh_R: [-1.6, 0, 0], shin_R: [0.05, 0, 0], thigh_L: [-1.0, 0, 0], shin_L: [2.2, 0, 0], spine: [-0.55, 0, 0], head: [0.35, 0, 0], upperarm_R: [-0.6, 0, -0.3], forearm_R: [-2.0, 0, 0], upperarm_L: [-0.6, 0, 0.3], forearm_L: [-2.0, 0, 0], y: 0.6 }],
      [1, {}],
    ],
  }),
  "student:leap": (h, _n, u) => ({
    // 멀리뛰기: 두 팔을 뒤로 젖혔다 앞위로 크게 휘두르며 도약, 공중에서 다리를 앞으로 모음
    keys: [
      [0, { upperarm_R: [0.9, 0, 0], upperarm_L: [0.9, 0, 0], thigh_L: [-0.7, 0, 0], shin_L: [1.3, 0, 0], thigh_R: [-0.7, 0, 0], shin_R: [1.3, 0, 0], hy: -0.25, spine: [0.5, 0, 0] }],
      [0.3, { upperarm_R: [-2.8, 0, 0.2], upperarm_L: [-2.8, 0, -0.2], spine: [-0.3, 0, 0], thigh_L: [0.3, 0, 0], shin_L: [1.6, 0, 0], thigh_R: [0.3, 0, 0], shin_R: [1.6, 0, 0] }],
      [0.75, { upperarm_R: [-1.8, 0, 0.2], upperarm_L: [-1.8, 0, -0.2], spine: [0.4, 0, 0], thigh_L: [-1.7, 0, 0], shin_L: [0.4, 0, 0], thigh_R: [-1.7, 0, 0], shin_R: [0.4, 0, 0] }],
      [Math.max(0.9, h), { thigh_L: [-1.2, 0, 0], shin_L: [1.9, 0, 0], thigh_R: [-1.2, 0, 0], shin_R: [1.9, 0, 0], hy: -0.35, spine: [0.6, 0, 0], upperarm_R: [-1.4, 0, 0.3], upperarm_L: [-1.4, 0, -0.3] }],
      [1, {}],
    ],
    y: arc(u, 0.1, Math.max(0.9, h), 2.8),
  }),
  "student:heal": (_h, _n, u) => ({
    // 숨 고르기: 두 손을 무릎에 짚고 허리 숙여 헉헉 (어깨 들썩)
    keys: [
      [0, {}],
      [0.2, { spine: [0.85, 0, 0], head: [-0.5, 0, 0], thigh_L: [-0.5, 0, 0], shin_L: [0.8, 0, 0], thigh_R: [-0.5, 0, 0], shin_R: [0.8, 0, 0], hy: -0.14, upperarm_R: [-0.95, 0, -0.15], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.95, 0, 0.15], forearm_L: [-0.2, 0, 0], chest: [0.08 * Math.sin(u * 40), 0, 0] }],
      [0.8, { spine: [0.85, 0, 0], head: [-0.5, 0, 0], thigh_L: [-0.5, 0, 0], shin_L: [0.8, 0, 0], thigh_R: [-0.5, 0, 0], shin_R: [0.8, 0, 0], hy: -0.14, upperarm_R: [-0.95, 0, -0.15], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.95, 0, 0.15], forearm_L: [-0.2, 0, 0], chest: [0.08 * Math.sin(u * 40), 0, 0] }],
      [1, {}],
    ],
  }),

  // ── 산악 가이드: 낮고 단단한 자세, 스틱을 짚음 ──────────────────────
  "guide:swing": (h) => ({
    // 스틱 낫질: 무릎을 굽혀 낮게, 두 손을 모아 스틱으로 발 앞을 수평으로 쓸어 침
    keys: [
      [0, {}],
      [h * 0.75, { upperarm_R: [-0.8, 0, 0.9], forearm_R: [-0.3, 0, 0], upperarm_L: [-0.9, 0, 0.6], forearm_L: [-1.0, 0, 0], chest: [0, 0.7, 0], spine: [0.45, 0, 0], thigh_L: [-0.5, 0, 0], shin_L: [0.8, 0, 0], thigh_R: [-0.3, 0, 0], shin_R: [0.8, 0, 0], hy: -0.15 }],
      [h, { upperarm_R: [-0.9, 0, -0.7], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.9, 0, 0.9], forearm_L: [-0.6, 0, 0], chest: [0, -0.8, 0], spine: [0.5, 0, 0], thigh_L: [-0.5, 0, 0], shin_L: [0.8, 0, 0], thigh_R: [-0.3, 0, 0], shin_R: [0.8, 0, 0], hy: -0.15 }],
      [Math.min(0.9, h + 0.2), { upperarm_R: [-0.9, 0, -0.7], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.9, 0, 0.9], forearm_L: [-0.6, 0, 0], chest: [0, -0.8, 0], spine: [0.5, 0, 0], hy: -0.12 }],
      [1, {}],
    ],
  }),
  "guide:cast": (h) => ({
    // 산바람 부르기: 다리를 넓게 벌려 버티고 두 팔을 하늘 옆으로 활짝, 고개를 들어 바람을 맞음
    keys: [
      [0, {}],
      [h, { thigh_L: [-0.3, 0, -0.3], shin_L: [0.4, 0, 0], thigh_R: [-0.3, 0, 0.3], shin_R: [0.4, 0, 0], hy: -0.1, upperarm_R: [-2.1, 0, 1.0], forearm_R: [-0.2, 0, 0], upperarm_L: [-2.1, 0, -1.0], forearm_L: [-0.2, 0, 0], head: [-0.5, 0, 0], spine: [-0.25, 0, 0] }],
      [0.85, { thigh_L: [-0.3, 0, -0.3], shin_L: [0.4, 0, 0], thigh_R: [-0.3, 0, 0.3], shin_R: [0.4, 0, 0], hy: -0.1, upperarm_R: [-2.3, 0, 0.8], forearm_R: [-0.2, 0, 0], upperarm_L: [-2.3, 0, -0.8], forearm_L: [-0.2, 0, 0], head: [-0.5, 0, 0], spine: [-0.25, 0, 0] }],
      [1, {}],
    ],
  }),
  "guide:throw": (h) => ({
    // 로프 사리 던지기: 오른팔로 머리 위에서 두 바퀴 돌리다가 앞으로 놓음, 넓은 자세
    keys: [
      [0, { thigh_L: [-0.3, 0, -0.2], thigh_R: [0.2, 0, 0.2], hy: -0.06 }],
      [h * 0.3, { upperarm_R: [-2.8, 0, 0.6], forearm_R: [-0.4, 0, 0], upperarm_L: [-0.5, 0, -0.5], thigh_L: [-0.3, 0, -0.2], thigh_R: [0.2, 0, 0.2], hy: -0.06, chest: [0, 0.4, 0] }],
      [h * 0.6, { upperarm_R: [-2.6, 0, -0.5], forearm_R: [-0.4, 0, 0], upperarm_L: [-0.5, 0, -0.5], thigh_L: [-0.3, 0, -0.2], thigh_R: [0.2, 0, 0.2], hy: -0.06, chest: [0, -0.1, 0] }],
      [h * 0.85, { upperarm_R: [-2.8, 0, 0.6], forearm_R: [-0.4, 0, 0], upperarm_L: [-0.5, 0, -0.5], thigh_L: [-0.3, 0, -0.2], thigh_R: [0.2, 0, 0.2], hy: -0.06, chest: [0, 0.4, 0] }],
      [Math.min(0.9, h + 0.15), { upperarm_R: [-1.3, 0, 0], forearm_R: [0, 0, 0], upperarm_L: [-0.3, 0, -0.4], thigh_L: [-0.7, 0, 0], shin_L: [0.5, 0, 0], spine: [0.35, 0, 0], chest: [0, -0.5, 0] }],
      [1, {}],
    ],
  }),
  "guide:kick": (h) => ({
    // 등산화 밀어차기: 두 스틱을 뒤로 짚고 버티며 발바닥으로 묵직하게 밀어 참
    keys: [
      [0, {}],
      [h * 0.7, { upperarm_R: [0.75, 0, 0.45], forearm_R: [-0.1, 0, 0], upperarm_L: [0.75, 0, -0.45], forearm_L: [-0.1, 0, 0], thigh_R: [-1.4, 0, 0], shin_R: [1.8, 0, 0], spine: [-0.15, 0, 0], thigh_L: [-0.2, 0, 0], shin_L: [0.4, 0, 0], hy: -0.08 }],
      [h, { upperarm_R: [0.75, 0, 0.45], forearm_R: [-0.1, 0, 0], upperarm_L: [0.75, 0, -0.45], forearm_L: [-0.1, 0, 0], thigh_R: [-1.35, 0, 0], shin_R: [0.1, 0, 0], spine: [-0.35, 0, 0], thigh_L: [-0.2, 0, 0], shin_L: [0.4, 0, 0], hy: -0.08 }],
      [1, {}],
    ],
  }),
  "guide:dash": () => ({
    // 지름길 활강: 스키 타듯 무릎을 깊게 굽혀 웅크리고 두 스틱은 뒤로 겨드랑이에
    keys: [
      [0, {}],
      [0.15, { thigh_L: [-1.0, 0, 0], shin_L: [1.6, 0, 0], thigh_R: [-0.7, 0, 0], shin_R: [1.4, 0, 0], hy: -0.3, spine: [0.7, 0, 0], head: [-0.6, 0, 0], upperarm_R: [0.9, 0, 0.25], forearm_R: [-0.3, 0, 0], upperarm_L: [0.9, 0, -0.25], forearm_L: [-0.3, 0, 0] }],
      [0.85, { thigh_L: [-1.0, 0, 0], shin_L: [1.6, 0, 0], thigh_R: [-0.7, 0, 0], shin_R: [1.4, 0, 0], hy: -0.3, spine: [0.7, 0, 0], head: [-0.6, 0, 0], upperarm_R: [0.9, 0, 0.25], forearm_R: [-0.3, 0, 0], upperarm_L: [0.9, 0, -0.25], forearm_L: [-0.3, 0, 0] }],
      [1, {}],
    ],
  }),
  "guide:leap": (h, _n, u) => ({
    // 정상 정복: 두 손 스틱을 피켈처럼 머리 위로 → 착지하며 땅에 내리꽂음
    keys: [
      [0, { thigh_L: [-0.6, 0, 0], shin_L: [1.2, 0, 0], thigh_R: [-0.6, 0, 0], shin_R: [1.2, 0, 0], hy: -0.22 }],
      [0.35, { upperarm_R: [-3.0, 0, 0.3], forearm_R: [-0.6, 0, 0], upperarm_L: [-3.0, 0, -0.3], forearm_L: [-0.6, 0, 0], spine: [-0.35, 0, 0], thigh_L: [-1.0, 0, 0], shin_L: [1.6, 0, 0], thigh_R: [-0.4, 0, 0], shin_R: [1.2, 0, 0] }],
      [0.8, { upperarm_R: [-3.0, 0, 0.3], forearm_R: [-0.6, 0, 0], upperarm_L: [-3.0, 0, -0.3], forearm_L: [-0.6, 0, 0], spine: [-0.2, 0, 0], thigh_L: [-0.8, 0, 0], shin_L: [1.2, 0, 0] }],
      [Math.max(0.9, h), { upperarm_R: [-0.7, 0, 0.3], forearm_R: [-0.2, 0, 0], upperarm_L: [-0.7, 0, -0.3], forearm_L: [-0.2, 0, 0], spine: [0.75, 0, 0], thigh_L: [-1.2, 0, 0], shin_L: [1.8, 0, 0], thigh_R: [-0.6, 0, 0], shin_R: [1.9, 0, 0], hy: -0.4 }],
      [1, {}],
    ],
    y: arc(u, 0.08, Math.max(0.9, h), 3.6),
  }),
  "guide:heal": () => ({
    // 땀 닦고 숨 크게: 오른 팔뚝으로 이마를 쓱, 왼손은 허리, 가슴을 펴 크게 들이쉼
    keys: [
      [0, {}],
      [0.3, { upperarm_R: [-1.9, 0, 0.35], forearm_R: [-2.1, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], head: [0.15, 0, 0] }],
      [0.55, { upperarm_R: [-1.8, 0, -0.2], forearm_R: [-2.1, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], head: [0.1, 0, 0] }],
      [0.8, { upperarm_R: [-0.2, 0, 0.3], forearm_R: [-0.3, 0, 0], upperarm_L: [0.1, 0, -0.6], forearm_L: [-1.9, 0, 0], spine: [-0.3, 0, 0], chest: [-0.15, 0, 0], head: [-0.35, 0, 0] }],
      [1, {}],
    ],
  }),
};

/** 채널(회오리) 중 직업별 팔 자세 — 몸통째 도는 것은 Hero 가 함 (ph: 회전 위상 라디안) */
export function classSpin(B: Bones, cls: ClassId, ph: number) {
  const s = Math.sin(ph * 2);
  switch (cls) {
    case "soldier":
      // 제초 작업: 허리를 숙이고 낫을 든 오른팔로 발 앞을 좌우로 쓸어냄
      B.spine.rotation.x += 0.75;
      B.head.rotation.x -= 0.4;
      B.thigh_L.rotation.x -= 0.4;
      B.shin_L.rotation.x += 0.6;
      B.thigh_R.rotation.x -= 0.4;
      B.shin_R.rotation.x += 0.6;
      B.hips.position.y -= 0.12;
      B.upperarm_R.rotation.set(-0.9, 0, 0.6 * s);
      B.forearm_R.rotation.set(-0.2, 0, 0);
      B.upperarm_L.rotation.set(-0.2, 0, -0.3);
      B.forearm_L.rotation.set(-1.5, 0, 0);
      return;
    case "office":
      // 야근 회오리: 가방 든 팔을 축 늘어뜨려 원심력에 맡기고 고개는 뒤로 넘어감 (어지러움)
      B.upperarm_R.rotation.set(-0.3, 0, 1.25 + 0.1 * s);
      B.forearm_R.rotation.set(-0.1, 0, 0);
      B.upperarm_L.rotation.set(-0.5, 0, -0.9);
      B.forearm_L.rotation.set(-0.6, 0, 0);
      B.head.rotation.x -= 0.5;
      B.head.rotation.z += 0.25 * s;
      B.spine.rotation.x -= 0.15;
      return;
    case "professor":
      // 강의하듯 지시봉을 머리 위로, 왼손 뒷짐
      B.upperarm_R.rotation.set(-2.8, 0, 0.3);
      B.forearm_R.rotation.set(-0.2, 0, 0);
      B.upperarm_L.rotation.set(0.5, 0, 0.18);
      B.forearm_L.rotation.set(-1.75, 0, 0);
      B.head.rotation.x -= 0.25;
      return;
    case "doctor":
      // 팔짱 끼고 꼿꼿하게 돌기
      B.upperarm_R.rotation.set(-0.7, 0, -0.35);
      B.forearm_R.rotation.set(-2.2, 0, 0);
      B.upperarm_L.rotation.set(-0.7, 0, 0.35);
      B.forearm_L.rotation.set(-2.2, 0, 0);
      B.spine.rotation.x -= 0.08;
      return;
    case "student":
      // 돌려차기 회오리: 오른 다리를 옆으로 높이 뻗은 채, 두 주먹 가드
      B.thigh_R.rotation.x -= 1.5;
      B.shin_R.rotation.x = 0.05;
      B.spine.rotation.x -= 0.35;
      B.upperarm_R.rotation.set(-0.7, 0, -0.25);
      B.forearm_R.rotation.set(-1.9, 0, 0);
      B.upperarm_L.rotation.set(-0.7, 0, 0.25);
      B.forearm_L.rotation.set(-1.9, 0, 0);
      return;
    case "guide":
      // 두 스틱을 낮게 옆으로 펼쳐 돌림, 무릎을 굽혀 낮게
      B.upperarm_R.rotation.set(-0.6, 0, 1.0);
      B.upperarm_L.rotation.set(-0.6, 0, -1.0);
      B.forearm_R.rotation.set(-0.2, 0, 0);
      B.forearm_L.rotation.set(-0.2, 0, 0);
      B.spine.rotation.x += 0.3;
      B.thigh_L.rotation.x -= 0.4;
      B.shin_L.rotation.x += 0.6;
      B.thigh_R.rotation.x -= 0.4;
      B.shin_R.rotation.x += 0.6;
      B.hips.position.y -= 0.1;
      return;
  }
}

/** 키포즈 클립으로 그림 (있으면 true) */
function classClip(B: Bones, root: THREE.Object3D, key: string, u: number, hit: number, n: number) {
  const c = CLIPS[key];
  if (!c) return false;
  const r = c(hit, n, u);
  play(B, root, r.keys, r.u ?? u);
  if (r.y) root.position.y += r.y;
  return true;
}
