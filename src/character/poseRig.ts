import * as THREE from "three";
import type { ClimbPose } from "../animation/climbingIK";
import type { GaitPose, PoleTarget } from "../animation/slopeGait";
import type { ClipPose } from "../animation/clipLocomotion";
import type { V3 } from "../animation/vec";
import { BONE_NAMES, resetPose, type BoneName, type Rig } from "./rig";

/**
 * 보행·클라이밍 계산 결과(src/animation/*)를 뼈대에 옮기는 곳 (렌더링 쪽 어댑터).
 * - 다리·팔: 두 뼈 IK (코사인 법칙, 무릎/팔꿈치 방향 = pole)
 * - 발: 지면/홀드 법선에 맞춰 기울임
 * - 자세 섞기: 걷기 ↔ 오르기 ↔ 주저앉기 를 뼈 회전 slerp 로 부드럽게
 * 모든 좌표는 모델 공간(rig_root = 캐릭터 발밑, +z 앞).
 */

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const tv = (v: V3, out = new THREE.Vector3()) => out.set(v.x, v.y, v.z);

/** 뼈의 모델 공간 위치·회전 (rig_root 까지 부모를 따라 올라가며 합침) */
function modelOf(rig: Rig, name: BoneName) {
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const chain: THREE.Object3D[] = [];
  let o: THREE.Object3D | null = rig.bones[name];
  while (o && o !== rig.root) {
    chain.push(o);
    o = o.parent;
  }
  for (let i = chain.length - 1; i >= 0; i--) {
    const b = chain[i];
    pos.add(_a.copy(b.position).applyQuaternion(quat));
    quat.multiply(b.quaternion);
  }
  return { pos, quat };
}

/** 뼈의 +y 가 yAxis, +z 가 zHint 쪽을 향하는 회전 */
function basisQuat(yAxis: THREE.Vector3, zHint: THREE.Vector3, out = new THREE.Quaternion()) {
  const y = _a.copy(yAxis).normalize();
  const z = _b.copy(zHint).addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1).addScaledVector(y, -y.z);
  z.normalize();
  const x = _c.crossVectors(y, z).normalize();
  _m.makeBasis(x, y, z);
  return out.setFromRotationMatrix(_m);
}

/**
 * 두 뼈 IK: upper(허벅지/윗팔) → lower(정강이/아랫팔) → end(발/손) 끝을 target 으로.
 * pole: 무릎·팔꿈치가 굽는 쪽 (모델 공간)
 */
export function twoBoneIK(rig: Rig, upper: BoneName, lower: BoneName, end: BoneName, target: THREE.Vector3, pole: THREE.Vector3) {
  const B = rig.bones;
  const parent = modelOf(rig, upper);
  const parentQ = parent.quat.clone().multiply(B[upper].quaternion.clone().invert()); // 부모의 모델 회전
  const H = parent.pos; // 관절 위치 (upper 의 위치)
  const L1 = rig.rest[lower].length();
  const L2 = rig.rest[end].length();
  const toT = target.clone().sub(H);
  const D = THREE.MathUtils.clamp(toT.length(), 0.05, L1 + L2 - 0.002);
  const dir = toT.normalize();
  const cosA = THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const bend = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-8) bend.set(0, 0, 1);
  bend.normalize();
  const K = H.clone().addScaledVector(dir, cosA * L1).addScaledVector(bend, sinA * L1);
  const T = H.clone().addScaledVector(dir, D);
  const qU = basisQuat(H.clone().sub(K), bend);
  const qL = basisQuat(K.clone().sub(T), bend);
  B[upper].quaternion.copy(parentQ.clone().invert().multiply(qU));
  B[lower].quaternion.copy(qU.clone().invert().multiply(qL));
  return qL;
}

/** 끝 뼈(발·손)를 법선·앞 방향에 맞춤 (부모 = lower 의 모델 회전 qL) */
function alignEnd(rig: Rig, end: BoneName, qL: THREE.Quaternion, up: THREE.Vector3, fwd: THREE.Vector3) {
  const q = basisQuat(up, fwd);
  rig.bones[end].quaternion.copy(qL.clone().invert().multiply(q));
}

const SIDES = ["L", "R"] as const;

/** 걷기 자세 적용 */
export function applyGait(rig: Rig, g: GaitPose) {
  resetPose(rig);
  const B = rig.bones;
  B.hips.position.y += g.hipY;
  B.hips.rotation.set(g.hipPitch, g.hipYaw, g.hipRoll);
  B.spine.rotation.x = g.spinePitch;
  B.chest.rotation.set(g.chestPitch, g.chestYaw, -g.hipRoll * 0.6);
  // 시선은 수평 쪽으로 (기울인 만큼 고개를 듦)
  B.neck.rotation.x = -(g.hipPitch + g.spinePitch + g.chestPitch) * 0.45;
  B.head.rotation.set(-(g.hipPitch + g.spinePitch + g.chestPitch) * 0.35, -(g.hipYaw + g.chestYaw) * 0.8, 0); // 시선은 앞으로 고정
  const hipsQ = B.hips.quaternion;
  const fwd = new THREE.Vector3(0, 0, 1);
  const kneePole = new THREE.Vector3(0, -0.15, 1).applyQuaternion(hipsQ);
  SIDES.forEach((s, i) => {
    const f = g.feet[i];
    const qL = twoBoneIK(rig, `thigh_${s}`, `shin_${s}`, `foot_${s}`, tv(f.ankle), kneePole);
    // 발 기울기: 뒤꿈치 착지(발끝 들림) ~ 발끝 밀기(뒤꿈치 들림)
    const up = tv(f.normal);
    const cp = Math.cos(f.pitch);
    const sp = Math.sin(f.pitch);
    alignEnd(rig, `foot_${s}`, qL, up.clone().multiplyScalar(cp).addScaledVector(fwd, -sp), fwd.clone().multiplyScalar(cp).addScaledVector(up, sp));
    // 팔 흔들기 (+ = 뒤), 팔꿈치는 앞으로 흔들 때 더 굽힘
    B[`upperarm_${s}`].rotation.set(g.arm[i], 0, s === "L" ? -0.07 : 0.07);
    B[`forearm_${s}`].rotation.x = -(g.elbow + Math.max(0, -g.arm[i]) * 0.5);
  });
  if (g.poles) applyPoles(rig, g.poles);
}

// ---------------------------------------------------------------- 동작 클립 보행 (UAL)
export interface ClipGaitOpts {
  /** 경사 때문에 더하는 앞기울기 (rad, + = 앞). 클립 자체의 평지 기울기에 더함 */
  slopeLean: number;
  /** 경사 보폭 배율: 발 앞뒤 위치를 골반 기준으로 줄임 (위상도 같은 배율로 진행 → 미끄러지지 않음) */
  strideScale: number;
  /** 오르막에서 흔드는 발을 더 드는 높이 (m) */
  kneeLift: number;
  /** 쉬는 자세의 발목 높이 (발바닥 위, m) */
  ankleH: number;
  /** 모델 공간 (x, z) 의 지면 높이(모델 y)·법선 */
  groundAt: (x: number, z: number) => { y: number; normal: V3 };
  /** 스틱을 쥐면: 손잡이·스틱 끝 목표 (팔은 클립 대신 스틱 IK) */
  poles?: [PoleTarget, PoleTarget];
}
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _X = new THREE.Vector3(1, 0, 0);
const _UP = new THREE.Vector3(0, 1, 0);
const _kp = new THREE.Vector3();
const _n = new THREE.Vector3();
const _tg = [new THREE.Vector3(), new THREE.Vector3()];
const _fq = [new THREE.Quaternion(), new THREE.Quaternion()];
const _gn: V3[] = [{ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }];
const _st = [0, 0];
const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * 클립 자세(clipLocomotion.locoPose) 적용 + 우리 층:
 * 1) 클립 회전·골반 이동 → 2) 클립의 발목 위치(평지 기준)를 읽어 경사 보폭·지형 높이·오르막 무릎 들기를 반영한 목표로
 * → 3) 경사 앞기울기(골반·척추·가슴, 목·머리는 반대로) → 4) 닿을 만큼 골반 내림 → 5) 두 뼈 IK, 발은 클립 방향 그대로 + 디딘 발은 지면 기울기로
 * → 6) 스틱을 쥐면 팔은 스틱 IK
 */
export function applyClipGait(rig: Rig, pose: ClipPose, bones: readonly string[], o: ClipGaitOpts) {
  resetPose(rig);
  const B = rig.bones;
  for (let i = 0; i < bones.length; i++) B[bones[i] as BoneName].quaternion.fromArray(pose.rot, i * 4);
  const R = rig.rest.hips;
  B.hips.position.set(R.x + pose.hips[0], R.y + pose.hips[1], R.z + pose.hips[2]);
  // 2) 클립 발목(평지 기준) → 목표 (기울기를 넣기 전에 읽어야 골반을 숙여도 발이 뒤로 끌려가지 않음)
  const hz = B.hips.position.z;
  SIDES.forEach((s, i) => {
    const f = modelOf(rig, `foot_${s}`);
    _fq[i].copy(f.quat);
    const above = f.pos.y - o.ankleH; // 0 = 디딤 (클립의 평지)
    const st = 1 - smooth01(0.015, 0.06, above);
    _st[i] = st;
    const t = _tg[i].copy(f.pos);
    t.z = hz + (t.z - hz) * o.strideScale;
    const g = o.groundAt(t.x, t.z);
    t.y += g.y + o.kneeLift * (1 - st);
    _gn[i] = g.normal;
  });
  // 3) 경사 앞기울기
  if (o.slopeLean !== 0) {
    B.hips.quaternion.premultiply(_qa.setFromAxisAngle(_X, o.slopeLean * 0.35));
    B.spine.quaternion.premultiply(_qa.setFromAxisAngle(_X, o.slopeLean * 0.35));
    B.chest.quaternion.premultiply(_qa.setFromAxisAngle(_X, o.slopeLean * 0.3));
    B.neck.quaternion.premultiply(_qa.setFromAxisAngle(_X, -o.slopeLean * 0.45));
    B.head.quaternion.premultiply(_qa.setFromAxisAngle(_X, -o.slopeLean * 0.35));
  }
  // 4) 다리가 닿도록 골반 내림 (내리막·움푹한 곳)
  let drop = 0;
  SIDES.forEach((s, i) => {
    const th = modelOf(rig, `thigh_${s}`).pos;
    const reach = (rig.rest[`shin_${s}`].length() + rig.rest[`foot_${s}`].length()) * 0.995;
    const t = _tg[i];
    const h2 = (t.x - th.x) ** 2 + (t.z - th.z) ** 2;
    drop = Math.max(drop, th.y - t.y - Math.sqrt(Math.max(0, reach * reach - h2)));
  });
  if (drop > 0) B.hips.position.y -= Math.min(drop, 0.45);
  // 5) 다리 IK + 발 방향
  _kp.set(0, -0.15, 1).applyQuaternion(B.hips.quaternion);
  SIDES.forEach((s, i) => {
    const qL = twoBoneIK(rig, `thigh_${s}`, `shin_${s}`, `foot_${s}`, _tg[i], _kp);
    _n.set(_gn[i].x, _gn[i].y, _gn[i].z);
    _qb.setFromUnitVectors(_UP, _n);
    _qa.identity().slerp(_qb, _st[i]).multiply(_fq[i]); // 디딘 만큼 지면 기울기
    B[`foot_${s}`].quaternion.copy(qL.clone().invert().multiply(_qa));
  });
  // 6) 스틱
  if (o.poles) applyPoles(rig, o.poles);
}

/**
 * 스틱 잡기: 손을 손잡이 목표로 (두 뼈 IK, 팔꿈치는 뒤·바깥), 스틱 뼈는 끝이 땅의 찍은 자리를 향하게
 */
export function applyPoles(rig: Rig, poles: [PoleTarget, PoleTarget]) {
  SIDES.forEach((s, i) => {
    const sx = s === "L" ? -1 : 1;
    const p = poles[i];
    const elbowPole = new THREE.Vector3(sx * 0.18, -0.55, -1); // 팔꿈치는 뒤·아래 (옆으로 벌어지지 않게)
    // 손 관절 = 손잡이보다 4.5 cm 위
    const qL = twoBoneIK(rig, `upperarm_${s}`, `forearm_${s}`, `hand_${s}`, tv(p.hand).add(new THREE.Vector3(0, 0.045, -0.012)), elbowPole);
    // 손목은 아랫팔과 나란히 두되 손바닥이 안쪽을 보게 (주먹 쥔 손잡이)
    rig.bones[`hand_${s}`].quaternion.identity();
    void qL;
    aimPole(rig, s, tv(p.tip));
  });
}

/** 스틱 뼈의 -y(끝 방향)를 target 쪽으로 */
export function aimPole(rig: Rig, s: "L" | "R", target: THREE.Vector3) {
  const hand = modelOf(rig, `hand_${s}`);
  const bone = rig.bones[`pole_${s}`];
  const at = hand.pos.clone().add(bone.position.clone().applyQuaternion(hand.quat));
  const dir = target.clone().sub(at);
  if (dir.lengthSq() < 1e-6) return;
  const q = basisQuat(dir.negate(), new THREE.Vector3(0, 0, 1));
  bone.quaternion.copy(hand.quat.clone().invert().multiply(q));
}

/** 비아페라타: 스틱을 접어(0.55배) 배낭 옆에 꽂음 (끝이 위) */
export function stowPoles(rig: Rig) {
  const chest = modelOf(rig, "chest");
  SIDES.forEach((s) => {
    const sx = s === "L" ? -1 : 1;
    const hand = modelOf(rig, `hand_${s}`);
    const bone = rig.bones[`pole_${s}`];
    const target = chest.pos.clone().add(new THREE.Vector3(sx * 0.16, -0.28, -0.22).applyQuaternion(chest.quat));
    const up = new THREE.Vector3(sx * 0.12, 1, -0.1).applyQuaternion(chest.quat);
    const q = basisQuat(up.negate(), new THREE.Vector3(0, 0, -1).applyQuaternion(chest.quat));
    const inv = hand.quat.clone().invert();
    bone.position.copy(target.sub(hand.pos).applyQuaternion(inv));
    bone.quaternion.copy(inv.multiply(q));
    bone.scale.set(1, 0.55, 1);
  });
}

/** 오르기 자세 적용 */
export function applyClimb(rig: Rig, c: ClimbPose) {
  resetPose(rig);
  const B = rig.bones;
  B.hips.position.set(c.hip.x, c.hip.y, c.hip.z);
  B.hips.rotation.set(c.torsoPitch * 0.5, 0, c.torsoRoll);
  B.spine.rotation.x = c.torsoPitch * 0.25 - c.breath * 0.03;
  B.chest.rotation.x = c.torsoPitch * 0.25 - c.breath * 0.05;
  // 고개를 들어 위 홀드를 봄
  B.neck.rotation.x = -0.25 - c.torsoPitch * 0.4;
  B.head.rotation.x = -0.2 - c.breath * 0.04;
  const n = tv(c.normal);
  const wallUp = new THREE.Vector3(0, n.z * -1, n.y).normalize(); // 벽을 따라 위 (t)
  SIDES.forEach((s, i) => {
    const sx = s === "L" ? -1 : 1;
    // 팔꿈치는 바깥·아래, 무릎은 바깥·벽 쪽 (개구리 자세로 엉덩이를 벽에 붙임)
    const elbowPole = new THREE.Vector3(sx * 0.8, -1, 0).add(n.clone().multiplyScalar(0.6));
    const kneePole = new THREE.Vector3(sx * 0.7, 0, 0).add(n.clone().multiplyScalar(-0.9));
    twoBoneIK(rig, `upperarm_${s}`, `forearm_${s}`, `hand_${s}`, tv(c.targets[i]), elbowPole);
    const qL = twoBoneIK(rig, `thigh_${s}`, `shin_${s}`, `foot_${s}`, tv(c.targets[2 + i]).addScaledVector(n, 0.07), kneePole);
    // 발바닥은 홀드 위 (위쪽 + 벽 바깥 사이), 발끝은 벽 안쪽
    alignEnd(rig, `foot_${s}`, qL, new THREE.Vector3(0, 1, 0).lerp(n, 0.35).normalize(), wallUp.clone().negate().lerp(new THREE.Vector3(0, 0, 1), 0.7));
  });
  B.clip_A.position.set(c.clips[0].x, c.clips[0].y, c.clips[0].z);
  B.clip_B.position.set(c.clips[1].x, c.clips[1].y, c.clips[1].z);
}

/** 보조 물리 (스카프·배낭) 회전을 더함 */
export function applySecondary(rig: Rig, s: { scarf1: { x: number; z: number }; scarf2: { x: number; z: number }; pack: { x: number; z: number } }) {
  const B = rig.bones;
  B.scarf_1.rotation.set(s.scarf1.x, 0, s.scarf1.z);
  B.scarf_2.rotation.set(s.scarf2.x - s.scarf1.x * 0.3, 0, s.scarf2.z);
  B.pack.rotation.set(s.pack.x, 0, s.pack.z);
}

/** 자세 저장·섞기 (걷기 ↔ 오르기 ↔ 쉬기 전환) */
export interface PoseSnap {
  q: THREE.Quaternion[];
  p: THREE.Vector3[];
}
export function snapPose(rig: Rig, out?: PoseSnap): PoseSnap {
  const s = out ?? { q: BONE_NAMES.map(() => new THREE.Quaternion()), p: BONE_NAMES.map(() => new THREE.Vector3()) };
  BONE_NAMES.forEach((n, i) => {
    s.q[i].copy(rig.bones[n].quaternion);
    s.p[i].copy(rig.bones[n].position);
  });
  return s;
}
/** 지금 자세를 snap 쪽으로 (1 - w) 만큼 되돌림: 결과 = mix(snap, 지금, w) */
export function blendFrom(rig: Rig, snap: PoseSnap, w: number) {
  BONE_NAMES.forEach((n, i) => {
    const b = rig.bones[n];
    b.quaternion.copy(snap.q[i].clone().slerp(b.quaternion, w));
    b.position.copy(snap.p[i].clone().lerp(b.position, w));
  });
}
