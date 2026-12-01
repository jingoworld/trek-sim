/**
 * UAL(Quaternius Universal Animation Library, glTF) 동작 → trek-sim 29본 뼈대 (오프라인 변환 · 비교용).
 *
 * 사용:
 *   npx esbuild tools/anim/retarget_ual.ts --bundle --platform=node --format=esm --outfile=/tmp/retarget_ual.mjs
 *   node /tmp/retarget_ual.mjs <ual.glb> <out.json> [클립,이름,...] [빠른걸음 m/s] [게임용 출력 json]
 *   게임용: node /tmp/retarget_ual.mjs ual.glb /tmp/all.json Idle_Loop,Walk_Loop 2.38 src/animation/data/ualLoco.json
 *
 * - 좌우는 이름이 아니라 위치로 대응 (우리 _L 은 -X, UAL _r 이 -X)
 * - 뼈마다 '쉬는 자세 맞춤'(우리 팔 내림 ↔ UAL T 자세) 후, UAL 뼈의 쉬는 자세 대비 세계 회전을 그대로 옮김 → 뼈 방향 오차 0
 * - 골반 이동은 키 비율, 발목·발끝이 땅 아래로 내려가지 않게 골반 높이 보정, 클립의 걷는 속도(디딤발이 뒤로 미끄러지는 속도) 측정
 * - Walk_Loop 가 있으면 빠르게 걷기용 'Walk_Fast' 를 만듦: 보폭 늘리기(stride warping) — 발 위치를 골반 기준 앞뒤로 늘리고
 *   우리 두 뼈 IK(poseRig.twoBoneIK)로 다리를 다시 풂, 골반은 최대 7 cm 까지만 내림, 박자는 지금 절차 보행과 같게
 *
 * 주의: UAL 라이선스(원문)를 확인하기 전에는 결과 JSON 을 저장소·배포 파일에 넣지 않는다.
 */
import * as THREE from "three";
import { BONE_NAMES, bodySpec, buildRig, resetPose, type BoneName } from "../../src/character/rig";
import { twoBoneIK } from "../../src/character/poseRig";
import { cycleLength } from "../../src/animation/slopeGait";
import * as fs from "fs";

const GLB = process.argv[2];
const OUT = process.argv[3];
const CLIPS = (process.argv[4] ?? "Idle_Loop,Walk_Loop").split(",");
const FAST = +(process.argv[5] ?? 2.38);
const RUNTIME = process.argv[6];
const FPS = 30;

// ---------- GLB 읽기
const buf = fs.readFileSync(GLB);
const jsonLen = buf.readUInt32LE(12);
const J = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
const binStart = 20 + jsonLen + 8;
const COMP: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function accessor(i: number): Float32Array {
  const a = J.accessors[i];
  const bv = J.bufferViews[a.bufferView];
  const n = a.count * COMP[a.type];
  if (a.componentType !== 5126) throw new Error("float 아님: " + a.componentType);
  const off = binStart + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = new Float32Array(n);
  const stride = bv.byteStride ?? COMP[a.type] * 4;
  for (let k = 0; k < a.count; k++) for (let c = 0; c < COMP[a.type]; c++) out[k * COMP[a.type] + c] = buf.readFloatLE(off + k * stride + c * 4);
  return out;
}
const nodes = J.nodes as { name: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[];
const parent = new Map<number, number>();
nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)));
const idx = (name: string) => {
  const i = nodes.findIndex((n) => n.name === name);
  if (i < 0) throw new Error("뼈 없음 " + name);
  return i;
};

type TRS = { t: THREE.Vector3; r: THREE.Quaternion; s: THREE.Vector3 };
const restTRS: TRS[] = nodes.map((n) => ({
  t: new THREE.Vector3(...((n.translation ?? [0, 0, 0]) as [number, number, number])),
  r: new THREE.Quaternion(...((n.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])),
  s: new THREE.Vector3(...((n.scale ?? [1, 1, 1]) as [number, number, number])),
}));

function worldOf(trs: TRS[]): THREE.Matrix4[] {
  const local = trs.map((x) => new THREE.Matrix4().compose(x.t, x.r, x.s));
  const world: THREE.Matrix4[] = new Array(nodes.length);
  const get = (i: number): THREE.Matrix4 => {
    if (world[i]) return world[i];
    const p = parent.get(i);
    world[i] = p === undefined ? local[i].clone() : get(p).clone().multiply(local[i]);
    return world[i];
  };
  nodes.forEach((_, i) => get(i));
  return world;
}

// 클립 샘플링 (LINEAR / STEP)
interface Track { node: number; path: string; times: Float32Array; values: Float32Array; interp: string }
function tracksOf(name: string): { tracks: Track[]; duration: number } {
  const a = J.animations.find((x: { name: string }) => x.name === name);
  if (!a) throw new Error("클립 없음 " + name);
  let duration = 0;
  const tracks: Track[] = a.channels.map((ch: { sampler: number; target: { node: number; path: string } }) => {
    const s = a.samplers[ch.sampler];
    const times = accessor(s.input);
    duration = Math.max(duration, times[times.length - 1]);
    return { node: ch.target.node, path: ch.target.path, times, values: accessor(s.output), interp: s.interpolation ?? "LINEAR" };
  });
  return { tracks, duration };
}
function sample(tr: Track, t: number, out: number[]) {
  const n = tr.path === "rotation" ? 4 : 3;
  const T = tr.times;
  let k = 0;
  while (k < T.length - 2 && T[k + 1] <= t) k++;
  const t0 = T[k], t1 = T[Math.min(k + 1, T.length - 1)];
  let f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
  f = Math.min(1, Math.max(0, f));
  if (tr.interp === "STEP") f = 0;
  const a = k * n, b = Math.min(k + 1, T.length - 1) * n;
  if (n === 4) {
    const qa = new THREE.Quaternion().fromArray(tr.values as unknown as number[], a);
    const qb = new THREE.Quaternion().fromArray(tr.values as unknown as number[], b);
    qa.slerp(qb, f);
    out.splice(0, 4, qa.x, qa.y, qa.z, qa.w);
  } else for (let c = 0; c < 3; c++) out[c] = tr.values[a + c] + (tr.values[b + c] - tr.values[a + c]) * f;
}
function poseAt(tracks: Track[], t: number): TRS[] {
  const trs = restTRS.map((x) => ({ t: x.t.clone(), r: x.r.clone(), s: x.s.clone() }));
  const v: number[] = [0, 0, 0, 0];
  for (const tr of tracks) {
    sample(tr, t, v);
    const x = trs[tr.node];
    if (tr.path === "rotation") x.r.set(v[0], v[1], v[2], v[3]);
    else if (tr.path === "translation") x.t.set(v[0], v[1], v[2]);
    else if (tr.path === "scale") x.s.set(v[0], v[1], v[2]);
  }
  return trs;
}

// ---------- 대응표: 우리 뼈 ← UAL 뼈 (좌우는 이름이 아니라 위치로: 우리 _L 은 -X, UAL _r 이 -X)
const MAP: Partial<Record<BoneName, string>> = {
  hips: "pelvis", spine: "spine_01", chest: "spine_03", neck: "neck_01", head: "Head",
  clavicle_L: "clavicle_r", upperarm_L: "upperarm_r", forearm_L: "lowerarm_r", hand_L: "hand_r",
  clavicle_R: "clavicle_l", upperarm_R: "upperarm_l", forearm_R: "lowerarm_l", hand_R: "hand_l",
  thigh_L: "thigh_r", shin_L: "calf_r", foot_L: "foot_r", toe_L: "ball_r",
  thigh_R: "thigh_l", shin_R: "calf_l", foot_R: "foot_l", toe_R: "ball_l",
};
// 뼈 방향을 재는 '다음 관절' (우리 / UAL). 끝 뼈는 고정 방향
const OUR_NEXT: Partial<Record<BoneName, BoneName | [number, number, number]>> = {
  hips: "spine", spine: "chest", chest: "neck", neck: "head", head: [0, 1, 0],
  clavicle_L: "upperarm_L", upperarm_L: "forearm_L", forearm_L: "hand_L", hand_L: [0, -1, 0],
  clavicle_R: "upperarm_R", upperarm_R: "forearm_R", forearm_R: "hand_R", hand_R: [0, -1, 0],
  thigh_L: "shin_L", shin_L: "foot_L", foot_L: "toe_L", toe_L: [0, 0, 1],
  thigh_R: "shin_R", shin_R: "foot_R", foot_R: "toe_R", toe_R: [0, 0, 1],
};
const SRC_NEXT: Record<string, string | [number, number, number]> = {
  pelvis: "spine_01", spine_01: "spine_02", spine_03: "neck_01", neck_01: "Head", Head: [0, 1, 0],
  clavicle_r: "upperarm_r", upperarm_r: "lowerarm_r", lowerarm_r: "hand_r", hand_r: "middle_01_r",
  clavicle_l: "upperarm_l", upperarm_l: "lowerarm_l", lowerarm_l: "hand_l", hand_l: "middle_01_l",
  thigh_r: "calf_r", calf_r: "foot_r", foot_r: "ball_r", ball_r: "ball_leaf_r",
  thigh_l: "calf_l", calf_l: "foot_l", foot_l: "ball_l", ball_l: "ball_leaf_l",
};

// ---------- 우리 뼈대 (쉬는 자세: 회전 없음, 팔 내림)
const spec = bodySpec("male", "normal");
const rig = buildRig(spec);
const JP = spec.joint;
const pos = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m);
const rot = (m: THREE.Matrix4) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return q; };

const restW = worldOf(restTRS);
const srcRestPos = (n: string) => pos(restW[idx(n)]);
const dirOur = (b: BoneName) => { const nx = OUR_NEXT[b]!; return Array.isArray(nx) ? new THREE.Vector3(...nx) : JP[nx].clone().sub(JP[b]).normalize(); };
const dirSrc = (s: string) => { const nx = SRC_NEXT[s]; return Array.isArray(nx) ? new THREE.Vector3(...nx) : srcRestPos(nx).sub(srcRestPos(s)).normalize(); };
// 쉬는 자세 맞춤: 우리 뼈 방향 → UAL 쉬는 자세 뼈 방향
const Ct = new Map<BoneName, THREE.Quaternion>();
for (const b of Object.keys(MAP) as BoneName[]) Ct.set(b, new THREE.Quaternion().setFromUnitVectors(dirOur(b), dirSrc(MAP[b]!)));
const RsInv = new Map<string, THREE.Quaternion>();
for (const s of Object.values(MAP)) RsInv.set(s!, rot(restW[idx(s!)]).invert());
const pelvisRest = srcRestPos("pelvis");
const ratio = JP.hips.y / pelvisRest.y;

const ORDER = BONE_NAMES.filter((b) => MAP[b]);
const out: { fps: number; bones: string[]; ratio: number; clips: Record<string, unknown> } = { fps: FPS, bones: ORDER, ratio, clips: {} };

for (const name of CLIPS) {
  const { tracks, duration } = tracksOf(name);
  const n = Math.max(2, Math.round(duration * FPS) + 1);
  const rots: number[] = [];
  const hips: number[] = [];
  const footY: number[][] = [];
  const footZ: number[][] = [];
  let maxErr = 0;
  for (let f = 0; f < n; f++) {
    const t = (f / (n - 1)) * duration;
    const W = worldOf(poseAt(tracks, t));
    const At = new Map<BoneName, THREE.Quaternion>();
    for (const b of BONE_NAMES) {
      const s = MAP[b];
      if (!s) continue;
      const D = rot(W[idx(s)]).multiply(RsInv.get(s)!); // UAL 뼈의 '쉬는 자세 대비' 세계 회전
      At.set(b, D.multiply(Ct.get(b)!));
    }
    // 세계 회전 → 부모 기준(로컬) 회전
    const globalOf = (b: BoneName): THREE.Quaternion => {
      const g = At.get(b);
      if (g) return g;
      const p = rig.bones[b].parent as THREE.Bone | null;
      return p && (BONE_NAMES as readonly string[]).includes(p.name) ? globalOf(p.name as BoneName) : new THREE.Quaternion();
    };
    for (const b of ORDER) {
      const p = rig.bones[b].parent as THREE.Bone;
      const pg = (BONE_NAMES as readonly string[]).includes(p.name) ? globalOf(p.name as BoneName) : new THREE.Quaternion();
      const L = pg.clone().invert().multiply(At.get(b)!);
      rots.push(+L.x.toFixed(5), +L.y.toFixed(5), +L.z.toFixed(5), +L.w.toFixed(5));
      rig.bones[b].quaternion.copy(L);
    }
    // 골반 이동 (키 비율)
    const dp = pos(W[idx("pelvis")]).sub(pelvisRest).multiplyScalar(ratio);
    rig.bones.hips.position.copy(rig.rest.hips).add(dp);
    hips.push(dp.x, dp.y, dp.z);
    rig.root.updateMatrixWorld(true);
    // 검증: 뼈 방향이 UAL 과 같은가
    for (const b of ORDER) {
      const nx = OUR_NEXT[b]!;
      if (Array.isArray(nx)) continue;
      const our = pos(rig.bones[nx].matrixWorld).sub(pos(rig.bones[b].matrixWorld)).normalize();
      const sn = SRC_NEXT[MAP[b]!] as string;
      const src = pos(W[idx(sn)]).sub(pos(W[idx(MAP[b]!)])).normalize();
      maxErr = Math.max(maxErr, our.angleTo(src));
    }
    footY.push(["foot_L", "foot_R", "toe_L", "toe_R"].map((b) => pos(rig.bones[b as BoneName].matrixWorld).y));
    footZ.push(["foot_L", "foot_R"].map((b) => pos(rig.bones[b as BoneName].matrixWorld).z));
  }
  // 발이 땅에 묻히지 않게 골반 높이 보정 (발목·발끝이 쉬는 자세 높이 아래로 내려가지 않게)
  const restY = [JP.foot_L.y, JP.foot_R.y, JP.toe_L.y, JP.toe_R.y];
  let lift = -Infinity;
  for (let j = 0; j < 4; j++) lift = Math.max(lift, restY[j] - Math.min(...footY.map((r) => r[j])));
  for (let f = 0; f < n; f++) hips[f * 3 + 1] += lift;
  // 걷는 속도: 디딤발(가장 낮을 때)이 몸 아래로 뒤로 미끄러지는 속도
  let vSum = 0, vN = 0;
  for (let j = 0; j < 2; j++) {
    const ys = footY.map((r) => r[j]);
    const minY = Math.min(...ys);
    for (let f = 1; f < n; f++) if (ys[f] < minY + 0.012 && ys[f - 1] < minY + 0.012) { vSum += -(footZ[f][j] - footZ[f - 1][j]) * FPS * ((n - 1) / (duration * FPS)); vN++; }
  }
  const speed = vN ? vSum / vN : 0;
  // 우리 foot_L 뒤꿈치 착지(가장 앞에 있을 때) 프레임 → 절차 보행 위상 0 과 맞춤 (스틱 박자)
  let strike = 0;
  for (let f = 1; f < n; f++) if (footZ[f][0] > footZ[strike][0]) strike = f;
  out.clips[name] = { duration: +duration.toFixed(4), n, rot: rots, hips: hips.map((v) => +v.toFixed(4)), speed: +speed.toFixed(3), lift: +lift.toFixed(4), phase0: +(strike / (n - 1)).toFixed(4) };
  console.log(`${name}: ${duration.toFixed(2)}s, ${n} 프레임, 걷는 속도(원래 재생) ${speed.toFixed(2)} m/s, 골반 보정 ${(lift * 100).toFixed(1)} cm, 뼈 방향 최대 오차 ${THREE.MathUtils.radToDeg(maxErr).toFixed(2)}°`);
}


// ---------- 빠르게 걷기: 보폭 늘리기 (Walk_Loop 가 있을 때)
interface WarpClip { duration: number; n: number; rot: number[]; hips: number[]; speed: number; lift: number; phase0?: number; warp?: number; rate?: number }
if (out.clips.Walk_Loop) {
  const SPEED = FAST;
  const data = out as unknown as { bones: BoneName[]; clips: Record<string, WarpClip> };
  const base = data.clips.Walk_Loop;
  const B = data.bones.length;
  const posB = (b: BoneName) => new THREE.Vector3().setFromMatrixPosition(rig.bones[b].matrixWorld);
  const wq = (b: BoneName) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); rig.bones[b].matrixWorld.decompose(p, q, s); return q; };
  const setFrame = (c: { rot: number[]; hips: number[] }, f: number) => {
    resetPose(rig);
    data.bones.forEach((b, i) => rig.bones[b].quaternion.fromArray(c.rot, (f * B + i) * 4));
    rig.bones.hips.position.copy(rig.rest.hips).add(new THREE.Vector3().fromArray(c.hips, f * 3));
    rig.root.updateMatrixWorld(true);
  };

  // 목표 박자: 지금 절차 보행이 SPEED 에서 쓰는 주기 (같은 박자로 비교)
  const cycleDur = cycleLength(0, SPEED) / SPEED; // 초
  const baseStride = base.speed * base.duration; // 원래 한 주기 거리 (m)
  const k = (SPEED * cycleDur) / baseStride;
  const L = rig.rest.shin_L.length() + rig.rest.foot_L.length() - 0.012;
  console.log(`목표 ${SPEED} m/s, 주기 ${cycleDur.toFixed(3)} s, 원래 주기 거리 ${baseStride.toFixed(3)} m → 보폭 배율 ${k.toFixed(2)}`);

  const n = base.n;
  const frames: { target: Record<string, THREE.Vector3>; footQ: Record<string, THREE.Quaternion>; drop: number }[] = [];
  for (let f = 0; f < n; f++) {
    setFrame(base, f);
    const hz = rig.bones.hips.position.z;
    const fr = { target: {} as Record<string, THREE.Vector3>, footQ: {} as Record<string, THREE.Quaternion>, drop: 0 };
    for (const s of ["L", "R"] as const) {
      const a = posB(`foot_${s}`);
      a.z = hz + (a.z - hz) * k;
      fr.target[s] = a;
      fr.footQ[s] = wq(`foot_${s}`);
      // 닿으려면 골반을 얼마나 내려야 하나
      const t = posB(`thigh_${s}`);
      const h2 = (a.x - t.x) ** 2 + (a.z - t.z) ** 2;
      const need = h2 < L * L ? t.y - a.y - Math.sqrt(L * L - h2) : 0.15;
      fr.drop = Math.max(fr.drop, need);
    }
    frames.push(fr);
  }
  // 골반 내림: 프레임마다 필요한 만큼 + 앞뒤 2프레임 부드럽게 (주기 반복)
  // 골반은 최대 7 cm 까지만 내리고(과한 출렁임 방지), 그래도 안 닿으면 발 목표를 몸 쪽으로 당김
  const DROP_CAP = 0.07;
  const drops = frames.map((_, f) => {
    let s = 0, w = 0;
    for (let d = -2; d <= 2; d++) { const g = frames[(f + d + n - 1) % (n - 1)].drop; s += Math.max(g, 0) * (3 - Math.abs(d)); w += 3 - Math.abs(d); }
    return Math.min(DROP_CAP, Math.max(s / w, frames[f].drop, 0));
  });
  const rot: number[] = [];
  const hips: number[] = [];
  for (let f = 0; f < n; f++) {
    setFrame(base, f);
    rig.bones.hips.position.y -= drops[f];
    rig.root.updateMatrixWorld(true);
    for (const s of ["L", "R"] as const) {
      const tg = frames[f].target[s];
      const t = posB(`thigh_${s}`);
      const dy = t.y - tg.y, dx = tg.x - t.x;
      const maxH = Math.sqrt(Math.max(0, L * L - dy * dy - dx * dx));
      const hz = rig.bones.hips.position.z;
      if (Math.abs(tg.z - t.z) > maxH) tg.z = t.z + Math.sign(tg.z - t.z) * maxH;
      void hz;
      const qL = twoBoneIK(rig, `thigh_${s}`, `shin_${s}`, `foot_${s}`, frames[f].target[s], new THREE.Vector3(0, 0, 1));
      // 발 방향은 원래 동작 그대로 (뒤꿈치 착지·발끝 밀기)
      rig.bones[`foot_${s}`].quaternion.copy(qL.clone().invert().multiply(frames[f].footQ[s]));
      rig.root.updateMatrixWorld(true);
    }
    data.bones.forEach((b) => { const q = rig.bones[b].quaternion; rot.push(+q.x.toFixed(5), +q.y.toFixed(5), +q.z.toFixed(5), +q.w.toFixed(5)); });
    const dp = rig.bones.hips.position.clone().sub(rig.rest.hips);
    hips.push(+dp.x.toFixed(4), +dp.y.toFixed(4), +dp.z.toFixed(4));
  }
  data.clips.Walk_Fast = { duration: base.duration, n, rot, hips, speed: +(base.speed * k).toFixed(3), lift: base.lift, warp: +k.toFixed(3), rate: +(base.duration / cycleDur).toFixed(3) };
  console.log(`골반 내림 평균 ${(drops.reduce((a, b) => a + b, 0) / n * 100).toFixed(1)} cm, 최대 ${(Math.max(...drops) * 100).toFixed(1)} cm, 재생 배속 ${(base.duration / cycleDur).toFixed(2)}`);
}
fs.writeFileSync(OUT, JSON.stringify(out));
console.log("저장", OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + " KB", "키 비율", ratio.toFixed(3));

// ---------- 게임용 (src/animation/clipLocomotion.ts 가 읽음): 서기·걷기·빠르게 걷기, 소수 4자리
if (RUNTIME) {
  const C = out.clips as Record<string, WarpClip>;
  const pick = (c: WarpClip) => ({ duration: c.duration, n: c.n, rot: c.rot.map((v) => +v.toFixed(4)), hips: c.hips.map((v) => +v.toFixed(4)) });
  const rt = {
    source: "Quaternius Universal Animation Library vol.1 (CC0 1.0) Idle_Loop · Walk_Loop → trek-sim 29본 뼈대 (tools/anim/retarget_ual.ts). 빠르게 걷기는 Walk_Loop 보폭 늘리기",
    bones: out.bones,
    phase0: C.Walk_Loop.phase0,
    walkCycle: +(C.Walk_Loop.speed * C.Walk_Loop.duration).toFixed(4),
    fastCycle: +(C.Walk_Fast.speed * C.Walk_Fast.duration).toFixed(4),
    fastSpeed: FAST,
    idle: pick(C.Idle_Loop),
    walk: pick(C.Walk_Loop),
    fast: pick(C.Walk_Fast),
  };
  fs.writeFileSync(RUNTIME, JSON.stringify(rt));
  console.log("게임용 저장", RUNTIME, (fs.statSync(RUNTIME).size / 1024).toFixed(0) + " KB", "위상 0 =", rt.phase0, "주기", rt.walkCycle, "/", rt.fastCycle, "m");
}
