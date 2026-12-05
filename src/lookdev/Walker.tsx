"use client";
/* eslint-disable react-hooks/immutability -- useFrame 루프와 이펙트에서 three.js 객체와 보행 상태를 직접 갱신하는 것은 의도된 패턴 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import Character, { liePose, racked, simplePose, sitPose, type CharacterHandle } from "./Character";
import { cycleLength, gaitParams, gaitPose, poleTargets } from "../animation/slopeGait";
import { clipCycle, locoPose, makeClipPose } from "../animation/clipLocomotion";
import { UAL_LOCO } from "../animation/ualLoco";
import { newClimbState, stepClimb, type ClimbPose, type ClimbState } from "../animation/climbingIK";
import { newSecondary, stepSecondary } from "../animation/secondary";
import { canLaunch, GLIDE, newGlide, stepGlide } from "../animation/glide";
import { disposeParaglider, makeParaglider } from "./paraglider";
import { MOUNTS, mountOf, newFly, nextMount, stepFly, type MountId } from "../animation/mount";
import { disposeMount, makeMount, poseMount, type MountRig } from "./mountMesh";
import { applyClimb, applyClipGait, applyGait, applySecondary, blendFrom, snapPose, stowPoles, type PoseSnap } from "../character/poseRig";
import { getRegion } from "./region";
import { FollowCamera } from "./followCamera";
import { guideNote } from "./guideNotes";
import { HUT_KO, isHut } from "./Interact";
import type { Interactable } from "./store";
import { regionSpots, spotById, spotView } from "./photoSpots";
import { currentStats, DEV_MODE, GLIDE_LEVEL, REWARD, useProfile } from "../game/profile";
import { airTemp, bodyTemp, clothingWarmth, feelsLike, thermal, warmthHint, warmthNeeded, type ColdLevel } from "../game/climate";
import { worldHour } from "./worldClock";
import { canUseAuto, useLookDev } from "./store";
import { touchInput } from "./touchInput";
import { getGround } from "./ground";
import { atmo, seeThrough } from "./materials";
import { waterLevel, type TerrainData } from "./terrainData";
import { buildRouteModel, ferrataSpeed, formatClock, locate, nearestD, toblerKmh, walkKeep, walkState, type RouteModel } from "./walk";

// 걸음 주기 길이는 경사에 따라 (slopeGait.cycleLength: 평지 1.44 m, 오르막 짧게, 내리막 짧고 잦게)
const MAX_ANIM_HZ = 2.0; // 다리 주기 상한 (초당 두 걸음 주기 = 빠른 걸음)
/** 게임 배속(기본 6배)에서도 팔다리는 사람 박자로: 화면상 몸 속도는 배속만큼 빠르지만, 걸음 박자는 이 배율까지만 따라감 */
const ANIM_TIME_CAP = 1.5;
const SPRINT = 2; // Shift
/** 개발용(?dev): 자세 계산 시간 누적 (globalThis.__poseStats) · globalThis.__proceduralGait = true 면 예전 절차 보행 */
const POSE_STATS = { n: 0, ms: 0 };
const proceduralGaitOn = () => DEV_MODE && !!(globalThis as { __proceduralGait?: boolean }).__proceduralGait;
const MIN_KMH = 1.2;
const START_D = 30;
// 체력 (빨리 걷기·급경사에서 줄고 쉬면 회복). 실제 초 기준
// 체력 소모는 걸은 거리(m)당 (v2.42): 예전엔 실제 시간 초당이라 빨리 걷기 10초(1배속 약 24 m)면 바닥났고 배속마다 달랐음.
// 진우님 기준: 레벨 1 이 트레치메 아우론초 → 라바레도 산장(1.7 km)을 빠른 걸음으로 한 번에 → 평지 빨리 걷기 약 2.5 km 에 체력 100
const SPRINT_DRAIN = 0.04; // /m
const UPHILL_DRAIN = 0.35; // 경사 0.15 초과분 × 이 값 /m (경사 30 % 를 1 km 오르면 약 52)
const REGEN = 9; // /s (서 있으면 1.5배)
const OFFTRAIL_DRAIN = 0.05; // /m, 등산로 밖 이동
const COLD_DRAIN = 0.006; // /m 보온 1 °C 부족당 (v2.51)
const HOT_DRAIN = 0.004; // /m 너무 두꺼운 옷 1 °C 당
const RECOVER_TO = 0.7; // 탈진 후 이 비율까지 회복해야 다시 움직임
const CHECKPOINT_RADIUS = 35; // m
const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);


/** 현재 진행 거리 근처(-150 ~ +300 m)에서만 가장 가까운 코스 지점을 찾는다 (출발·도착이 겹치는 일주 코스 대비) */
function nearestWindowed(m: RouteModel, p: THREE.Vector3, d: number) {
  let best = d;
  let bd = Infinity;
  for (let i = 0; i < m.pts.length; i++) {
    if (m.cum[i] < d - 150 || m.cum[i] > d + 300) continue;
    const q = m.pts[i];
    const dd = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    if (dd < bd) {
      bd = dd;
      best = m.cum[i];
    }
  }
  return { d: best, dist: Math.sqrt(bd) };
}

export default function Walker({ data }: { data: TerrainData }) {
  const mode = useLookDev((s) => s.mode);
  const equipped = useProfile((s) => s.equipped);
  const look = useProfile((s) => s.character);
  const restartToken = useLookDev((s) => s.restartToken);
  const resumeToken = useLookDev((s) => s.resumeToken);
  const continueToken = useLookDev((s) => s.continueToken);
  const model = useMemo(() => buildRouteModel(data.features.route), [data]);
  const checkpoints = data.features.route.checkpoints;
  const cpPos = useMemo(
    () =>
      checkpoints.map((c) => {
        const { i, t } = locate(model, c.d);
        return new THREE.Vector3().lerpVectors(model.pts[i], model.pts[Math.min(i + 1, model.pts.length - 1)], t);
      }),
    [checkpoints, model]
  );
  const char = useRef<CharacterHandle>(null);
  // 안전장비(헬멧·하네스·랜야드)는 쇠줄(비아페라타) 구간에 들어설 때만 착용, 벗어나 2초 지나면 벗음
  const [onRope, setOnRope] = useState(false);
  const ropeOff = useRef(0);
  const wornEq = useMemo(() => (onRope ? equipped : { ...equipped, safety: "safety_none:gray" }), [equipped, onRope]);
  useEffect(() => {
    if (DEV_MODE) Object.assign(globalThis, { __wornSafety: wornEq.safety });
  }, [wornEq]);
  // 걷기를 끝내거나 코스를 바꾸면 안전장비를 벗고 시작
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 모드가 바뀔 때 한 번 초기화
    setOnRope(false);
  }, [mode, data]);
  const { camera, controls, gl, scene } = useThree() as unknown as {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControlsImpl | null;
    gl: THREE.WebGLRenderer;
  };
  const keys = useRef(new Set<string>());
  const phase = useRef(0);
  const amount = useRef(0);
  // 동작 클립: 서기 시간, 작업용 자세 두 벌 (매 프레임 새로 만들지 않음)
  const idleT = useRef(0);
  const clipPose = useMemo(() => ({ a: makeClipPose(UAL_LOCO.bones.length), b: makeClipPose(UAL_LOCO.bones.length) }), []);
  const gaitSpeed = useRef(1.2); // 보행 속도 (애니메이션 기준, 부드럽게 따라감)
  const hudTimer = useRef(0);
  const finished = useRef(false);
  const offRoute = useRef(0);
  const stamina = useRef(100);
  // 패러글라이딩 (v2.30, animation/glide.ts). glideReq: G 키·터치 버튼으로 이륙 요청
  const glide = useRef(newGlide());
  const glideReq = useRef(false);
  const glideWarn = useRef(0);
  // 날개: dispose 는 GPU 버퍼만 비우므로 StrictMode 이중 실행 뒤에도 다음 그리기 때 다시 올라감
  const wing = useMemo(() => makeParaglider(), []);
  useEffect(() => () => disposeParaglider(wing), [wing]);
  useEffect(() => {
    if (DEV_MODE) Object.assign(globalThis, { __glide: glide.current, __glideReq: () => (glideReq.current = true) });
  });
  // 탈것 (v2.38, animation/mount.ts): T 키·터치 버튼으로 걷기 → 탈 수 있는 탈것 차례로
  const mountReq = useRef(false);
  const fly = useRef(newFly());
  const mountUsed = useRef(false); // 이번 코스에서 탈것을 쓴 적 있는지 → 완주 보상 절반
  const mountT = useRef(0);
  const mounts = useMemo(() => Object.fromEntries(MOUNTS.map((m) => [m.id, makeMount(m.id)])) as Record<MountId, MountRig>, []);
  useEffect(() => () => Object.values(mounts).forEach(disposeMount), [mounts]);
  const restAmt = useRef(0);
  const climbAmt = useRef(0);
  // 클라이밍 IK·보조 물리 상태 (src/animation)
  const climb = useRef<{ st: ClimbState; s: number; prevD: number; up: number; pose: ClimbPose | null; on: boolean }>({ st: newClimbState(0), s: 0, prevD: 0, up: 1, pose: null, on: false });
  const second = useRef(newSecondary());
  const motion = useRef({ prev: new THREE.Vector3(), v: { x: 0, y: 0, z: 0 }, yaw: 0, init: false });
  const snaps = useRef<{ a: PoseSnap | undefined; b: PoseSnap | undefined }>({ a: undefined, b: undefined });
  const steepTimer = useRef(0);
  const lastWarn = useRef(0);
  const lastColdWarn = useRef(0);
  const thermRef = useRef<{ t: number; feel: number; level: ColdLevel; warmth: number; body: number }>({ t: 15, feel: 15, level: "ok", warmth: 0, body: 36.9 });
  const lastDarkWarn = useRef(-1e9);
  const lamp = useRef<THREE.SpotLight>(null);
  const lampTarget = useMemo(() => new THREE.Object3D(), []);
  const lastKind = useRef(0);
  const exhausted = useRef(false);
  /** 이번 걷기에서 탈진한 횟수 (v2.42: 세 번째부터 드러누움) */
  const exhaustCount = useRef(0);
  const walkAcc = useRef({ m: 0, up: 0, t: 0, off: 0 });
  const onTrail = useRef(true);
  // 지면: 코스는 평평하게 정비된 노면, 그 밖은 지형 (ground.ts)
  const gnd = useMemo(() => getGround(data), [data]);
  const ground = (x: number, z: number) => gnd.height(x, z);
  const junctions = data.features.junctions;
  const nextJunction = useRef(0);
  const spotsNoticed = useRef(new Set<string>()); // 이번에 안내한 사진 명소

  // 상호작용 대상: 체크포인트·갈림길 이정표, 산장 (위치는 RouteMarkers 의 배치와 같음)
  const interactables = useMemo(() => {
    const out: { it: Interactable; x: number; z: number; r: number }[] = [];
    const route = data.features.route;
    const m = buildRouteModel(route);
    route.checkpoints.forEach((c, i) => {
      const a = locate(m, c.d);
      const f = locate(m, c.d + 8);
      const k = locate(m, c.d - 8);
      const p = m.pts[a.i];
      const pf = m.pts[Math.min(f.i + 1, m.pts.length - 1)];
      const pk = m.pts[k.i];
      const dx = pf.x - pk.x;
      const dz = pf.z - pk.z;
      const l = Math.hypot(dx, dz) || 1;
      out.push({
        it: { key: `cp${i}`, kind: "sign", label: guideNote(useLookDev.getState().course, c.name).title, checkpoint: i },
        x: p.x + (-dz / l) * 3.2,
        z: p.z + (dx / l) * 3.2,
        r: 10,
      });
    });
    data.features.junctions.forEach((j, i) =>
      out.push({
        it: { key: `j${i}`, kind: "sign", label: "갈림길", junction: i },
        x: j.x - j.route[1] * 2.8,
        z: j.z + j.route[0] * 2.8,
        r: 10,
      })
    );
    for (const p of regionSpots())
      out.push({ it: { key: `p${p.id}`, kind: "photo", label: p.name, spot: p.id }, x: p.x, z: p.z, r: 7 });
    for (const b of data.features.buildings) {
      if (!isHut(b.name, b.kind)) continue;
      const label = HUT_KO[b.name!] ?? b.name!;
      out.push({ it: { key: `h${b.name}`, kind: "hut", label, name: b.name! }, x: b.x, z: b.z, r: Math.max(b.length, b.width) / 2 + 8 });
    }
    return out;
  }, [data]);

  const buildings = data.features.buildings;
  /** 점이 건물 상자(+여유 pad) 안인가 */
  const insideBuilding = (p: THREE.Vector3, pad: number, checkHeight: boolean) => {
    for (const b of buildings) {
      const dx = p.x - b.x;
      const dz = p.z - b.z;
      if (dx * dx + dz * dz > (b.length + 4) ** 2) continue;
      const c = Math.cos(b.angle);
      const sn = Math.sin(b.angle);
      const u = dx * c + dz * sn;
      const v = -dx * sn + dz * c;
      if (Math.abs(u) < b.length / 2 + pad && Math.abs(v) < b.width / 2 + pad && (!checkHeight || p.y < b.y + b.height + b.width * 0.4 + pad))
        return true;
    }
    return false;
  };


  const routeAt = (d: number) => {
    const { i, t } = locate(model, d);
    const a = model.pts[i];
    const b = model.pts[Math.min(i + 1, model.pts.length - 1)];
    const p = new THREE.Vector3(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
    p.y = ground(p.x, p.z);
    const ahead = locate(model, d + 40);
    const c = model.pts[Math.min(ahead.i + 1, model.pts.length - 1)];
    return { p, heading: Math.atan2(c.x - p.x, c.z - p.z) };
  };

  const follow = useMemo(() => new FollowCamera(), []);
  const cameraBehind = () => follow.snapBehind(camera, walkState.pos, walkState.heading);

  /** 도착 지점 이름: 일주·왕복은 출발점, 편도는 마지막 체크포인트 */
  const finishName = () => {
    const cps = data.features.route.checkpoints;
    const last = cps[cps.length - 1];
    const back = last.d < model.total - 50;
    return guideNote(useLookDev.getState().course, (back ? cps[0] : last).name).title.split(" · ")[0];
  };

  /** 체크포인트 i 의 역할: 출발 / 도착(편도의 마지막) / 중간 */
  const roleOf = (i: number): "start" | "end" | "mid" => {
    if (i === 0) return "start";
    const cps = data.features.route.checkpoints;
    if (i === cps.length - 1 && cps[i].d > model.total - 50) return "end";
    return "mid";
  };

  const checkpointToast = (i: number, extra = "") => {
    const c = checkpoints[i];
    const st = useLookDev.getState();
    const g = guideNote(st.course, c.name, roleOf(i), st.reverse);
    st.showToast({ title: g.title, note: g.note + extra });
  };

  // 이어 걷기: 위치·보행 시간·체력은 그대로, 새 코스의 출발점부터
  useEffect(() => {
    if (mode !== "walk" || continueToken === 0) return;
    const before = walkState.pos.clone();
    const r = routeAt(0);
    walkState.pos.copy(r.p);
    walkState.d = 0;
    walkState.lastCheckpoint = 0;
    nextJunction.current = 0;
    finished.current = false;
    glide.current = newGlide();
    mountUsed.current = !!useLookDev.getState().mount;
    camera.position.add(r.p.clone().sub(before));
    useProfile.getState().visit(useLookDev.getState().course, checkpoints[0].name);
    checkpointToast(0, " (이어 걷기)");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continueToken]);

  // 걷기 모드 시작 / 처음부터
  useEffect(() => {
    if (mode !== "walk") return;
    const st0 = useLookDev.getState();
    const keep = walkKeep.snap;
    walkKeep.snap = null;
    if (keep && Date.now() - keep.at < 60000 && keep.region === st0.region && keep.course === st0.course && keep.reverse === st0.reverse) {
      // 스타일·화질을 바꿔 화면만 새로 만든 경우: 걷던 자리에서 그대로 이어 감
      walkState.pos.set(keep.x, keep.y, keep.z);
      walkState.heading = keep.heading;
      walkState.d = keep.d;
      walkState.trekSeconds = keep.trekSeconds;
      walkState.lastCheckpoint = keep.lastCheckpoint;
      nextJunction.current = 0;
      finished.current = keep.finished;
      glide.current = newGlide();
      fly.current = newFly();
      stamina.current = keep.stamina;
      exhausted.current = false;
      camera.near = 0.3;
      cameraBehind();
    } else {
    // 출발: 산장 건물을 벗어난 코스 30 m 지점, 진행 방향을 보고 선다
    const r = routeAt(START_D);
    walkState.pos.copy(r.p);
    walkState.heading = r.heading;
    walkState.d = START_D;
    walkState.trekSeconds = 0;
    walkState.lastCheckpoint = 0;
    nextJunction.current = 0;
    finished.current = false;
    glide.current = newGlide();
    fly.current = newFly();
    mountUsed.current = false;
    useLookDev.getState().setMount(null);
    stamina.current = currentStats().staminaMax;
    exhausted.current = false;
    exhaustCount.current = 0;
    // 캐릭터에 가까이 다가가도 잘리지 않게 (자유 시점은 2 m)
    camera.near = 0.3;
    cameraBehind();
    useProfile.getState().visit(useLookDev.getState().course, checkpoints[0].name);
    checkpointToast(0, " — 조작: W A S D 걷기 · Shift 빠르게 · 화면을 클릭하면 마우스로 시점 회전, 휠로 줌 · Alt 커서 보이기 · C 카메라 뒤로 · 초록 화살표를 따라가세요.");
    }
    return () => {
      // 걷는 중에 화면만 새로 만드는 경우(스타일·화질 바꾸기 → Canvas 다시 만듦): 자리 보관
      const now = useLookDev.getState();
      if (now.mode === "walk" && now.restartToken === restartToken && now.screen === "region") {
        walkKeep.snap = {
          at: Date.now(), region: now.region, course: now.course, reverse: now.reverse,
          d: walkState.d, x: walkState.pos.x, y: walkState.pos.y, z: walkState.pos.z, heading: walkState.heading,
          trekSeconds: walkState.trekSeconds, lastCheckpoint: walkState.lastCheckpoint, stamina: stamina.current, finished: finished.current,
        };
      }
      // 아직 반영 안 된 걸음은 저장
      const acc = walkAcc.current;
      if (acc.m > 0) useProfile.getState().addWalk(acc.m, acc.up, acc.off / acc.m);
      walkAcc.current = { m: 0, up: 0, t: 0, off: 0 };
      seeThrough.uSeeOn.value = 0;
      seeThrough.uSeeTree.value = 0;
      follow.fpv = false;
      useLookDev.getState().setFpvActive(false);
      useLookDev.getState().setInteract([]);
      useLookDev.getState().setOpenInteract(null);
      camera.fov = 45;
      camera.near = 2;
      camera.updateProjectionMatrix();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, restartToken]);

  // 개발용(?dev): 코스 위 거리로 순간 이동 — __walkTo(d)
  useEffect(() => {
    if (!DEV_MODE || mode !== "walk") return;
    (globalThis as Record<string, unknown>).__walkTo = (d: number) => {
      walkState.d = d;
      useLookDev.getState().resume();
    };
    (globalThis as Record<string, unknown>).__junctions = data.features.junctions;
    // 탈진 자세 확인용: __exhaust(n) → n 번째 탈진
    (globalThis as Record<string, unknown>).__exhaust = (n: number) => {
      exhaustCount.current = n;
      stamina.current = 0;
      exhausted.current = true;
    };
    Object.assign(globalThis, { __gnd: gnd, __ws: walkState, __cam: camera, __follow: follow, __scene: scene, __THREE: THREE });
  }, [mode, data, gnd, camera, follow, scene]);

  // 코스로 복귀
  useEffect(() => {
    if (mode !== "walk" || resumeToken === 0) return;
    const before = walkState.pos.clone();
    const r = routeAt(walkState.d);
    walkState.pos.copy(r.p);
    walkState.heading = r.heading;
    camera.position.add(r.p.clone().sub(before));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeToken]);

  // 키보드
  useEffect(() => {
    if (mode !== "walk") return;
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (useLookDev.getState().photo) return; // 사진 찍기 화면은 PhotoOverlay 가 키를 받음
      // 독수리 비행 중: Space 올라가기 · Shift 내려가기 (누르고 있는 동안)
      if (fly.current.on && (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight")) {
        e.preventDefault();
        keys.current.add(e.code);
        return;
      }
      // 탈것 (T): 걷기 → 말 → 아이벡스 → 해태 → 독수리 → 걷기 (레벨로 열린 것만)
      if (e.code === "KeyT" && !e.repeat) {
        mountReq.current = true;
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        const s = useLookDev.getState();
        if (canUseAuto(currentStats().level)) s.setPlaying(!s.playing);
        return;
      }
      // 상호작용 (F): 가까운 이정표·산장·사진 명소
      if (e.code === "KeyF" || e.code === "KeyE") {
        const s = useLookDev.getState();
        if (s.openInteract) s.setOpenInteract(null);
        else if (s.interact.length) {
          if (document.pointerLockElement) document.exitPointerLock();
          const it = s.interact[0];
          if (it.kind === "photo") s.setPhoto(it.spot!);
          else s.setOpenInteract(it);
        }
        return;
      }
      if (e.code === "Escape" && useLookDev.getState().openInteract) {
        useLookDev.getState().setOpenInteract(null);
        return;
      }
      // 1인칭 전환 (V)
      if (e.code === "KeyV") {
        useLookDev.getState().toggleFpv();
        return;
      }
      if (e.code === "KeyC") {
        follow.recenter(walkState.heading);
        return;
      }
      // 패러글라이딩 이륙 (G, GLIDE_LEVEL 이상)
      if (e.code === "KeyG" && !e.repeat) {
        glideReq.current = true;
        return;
      }
      // Alt 로 커서 보이기
      if (e.code === "AltLeft" || e.code === "AltRight") {
        e.preventDefault();
        if (document.pointerLockElement) document.exitPointerLock();
        return;
      }
      // 빨리 걷기: Shift 를 한 번 누를 때마다 켜고 끔 (누르고 있을 필요 없음)
      if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && !e.repeat) {
        useLookDev.getState().toggleRun();
        return;
      }
      if (MOVE_KEYS.has(e.code)) {
        if (MOVE_KEYS.has(e.code)) e.preventDefault();
        keys.current.add(e.code);
        // 직접 조종하면 자동 걷기는 꺼짐
        if (MOVE_KEYS.has(e.code) && useLookDev.getState().playing) useLookDev.getState().setPlaying(false);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    const k = keys.current;
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      k.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cameraBehind 는 매 렌더 새로 만들어지지만 참조하는 값은 ref/stable
  }, [mode]);

  // 마우스 시점 조작 (PC 3인칭 게임 방식): 클릭하면 포인터 잠금 → 마우스 이동으로 회전, 휠로 줌
  // 포인터 잠금이 막힌 환경에서는 드래그로 회전
  useEffect(() => {
    if (mode !== "walk") return;
    const el = gl.domElement;
    let dragging = false;
    const locked = () => document.pointerLockElement === el;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return; // 터치는 MobileControls 가 처리
      // 휠 클릭 = 카메라를 캐릭터 뒤로 (C 키와 같음) (v2.29)
      if (e.button === 1) {
        e.preventDefault();
        follow.recenter(walkState.heading);
        return;
      }
      if (e.button !== 0 && e.button !== 2) return;
      dragging = true;
      if (!locked()) {
        try {
          const r = el.requestPointerLock() as unknown as Promise<void> | undefined;
          r?.catch?.(() => {});
        } catch {
          /* iframe 등에서 거부되면 드래그로 */
        }
      }
    };
    const onUp = () => (dragging = false);
    const onMove = (e: PointerEvent) => {
      // 포인터 잠금 직후 브라우저가 가끔 보내는 비정상적으로 큰 이동량은 버림
      if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
      if (e.pointerType === "touch") return;
      if (locked()) follow.rotate(e.movementX, e.movementY, true);
      else if (dragging) follow.rotate(e.movementX, e.movementY, false);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      follow.wheel(e); // v2.29: 마우스 휠 = 단계, 트랙패드 = 연속
    };
    const onLock = () => useLookDev.getState().setPointerLocked(locked());
    const noMenu = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointermove", onMove);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("contextmenu", noMenu);
    document.addEventListener("pointerlockchange", onLock);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointermove", onMove);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", noMenu);
      document.removeEventListener("pointerlockchange", onLock);
      if (locked()) document.exitPointerLock();
      useLookDev.getState().setPointerLocked(false);
      // 자유 시점으로 돌아갈 때 OrbitControls 가 지금 화면에서 이어받도록
      if (controls) {
        controls.target.copy(follow.lookTarget);
        controls.update();
      }
    };
  }, [mode, gl, follow, controls]);

  const fwd = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const mv = useMemo(() => new THREE.Vector3(), []);
  const tmpP = useMemo(() => new THREE.Vector3(), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);

  const turnTo = (target: number, rate: number) => {
    walkState.heading += (((target - walkState.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * rate;
  };

  useFrame((_, dtRaw) => {
    if (mode !== "walk" || !char.current) return;
    const dt = Math.min(dtRaw, 0.1);
    const st = useLookDev.getState();
    const ws = walkState;
    // 사진 찍기: 걷기·카메라를 멈추고, 캐릭터는 명소의 인물 자리에 (PhotoCamera 가 카메라를 잡음)
    const spot = spotById(st.photo);
    if (spot) {
      const v = spotView(data, spot);
      const root = char.current.root;
      root.position.copy(v.person);
      root.rotation.y = v.personYaw;
      root.visible = st.photoPerson;
      amount.current = 0;
      idleT.current += dtRaw;
      char.current.pose(phase.current, 0, 0, 0, false, idleT.current);
      ws.moving = false;
      return;
    }
    let speed = 0; // 실제 보행 속도 m/s

    const k = keys.current;
    // 키보드 + 터치 조이스틱
    let ax = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) + touchInput.x;
    let az = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - touchInput.y;
    const mag = Math.hypot(ax, az);
    if (mag > 1) {
      ax /= mag;
      az /= mag;
    }
    // 조이스틱을 살짝 밀면 천천히, 끝까지 밀면 보통 속도
    const touchMag = Math.hypot(touchInput.x, touchInput.y);
    const stickScale = touchMag > 0 ? 0.45 + 0.55 * THREE.MathUtils.smoothstep(touchMag, 0.25, 0.9) : 1;
    // 터치 시점 회전·줌
    if (touchInput.camDx || touchInput.camDy) {
      follow.rotate(touchInput.camDx * 1.1, touchInput.camDy * 1.1, false);
      touchInput.camDx = touchInput.camDy = 0;
    }
    if (touchInput.zoom) {
      follow.zoom(touchInput.zoom);
      touchInput.zoom = 0;
    }
    if (touchInput.zoomMul !== 1) {
      follow.zoomBy(touchInput.zoomMul);
      touchInput.zoomMul = 1;
    }
    const stats = currentStats();
    const sprint = st.run && !exhausted.current && !st.mount ? SPRINT : 1;
    // 어둠: 터널 안이나 밤에 헤드랜턴이 없으면 발밑이 안 보여 느려짐
    const kindNow = gnd.kindAt(ws.pos.x, ws.pos.z);
    const night = atmo.uNight.value > 0.6;
    const dark = kindNow === 2 || night;
    const darkSlow = dark && stats.light === 0 ? (kindNow === 2 ? 0.4 : 0.6) : stats.light === 1 && night ? 0.9 : 1;
    if (dark && stats.light === 0 && performance.now() - lastDarkWarn.current > 20000) {
      lastDarkWarn.current = performance.now();
      st.showToast({
        title: kindNow === 2 ? "터널 안이 캄캄합니다" : "해가 졌습니다",
        note: "헤드랜턴이 없어 더듬으며 천천히 걷습니다. 장비 창의 '조명' 칸에서 헤드랜턴을 구입하세요.",
      });
    }
    let gearSpeedM = 1; // 탈것 속도 배율 (v2.38)
    // 탈진: 주저앉아 쉬는 동안(체력 70% 회복까지)은 움직일 수 없음
    const resting = exhausted.current;
    const auto = st.playing && canUseAuto(stats.level) && touchMag === 0 && !resting;
    const yBefore = ws.pos.y;
    const xBefore = ws.pos.x;
    const zBefore = ws.pos.z;
    let slopeNow = 0;
    let railSgn = 0;
    // 기온·보온 (v2.51, game/climate.ts): 고도·시각·바람으로 체감 온도, 입은 옷의 보온값으로 '추움' 정도
    const regionNow = getRegion();
    const tAir = airTemp(regionNow.id, ws.pos.y, worldHour(st.timeOffset));
    const feelAt = (y: number) => feelsLike(airTemp(regionNow.id, y, worldHour(st.timeOffset)), regionNow.wind ?? 3, y, regionNow.shader.treeLine);
    const feel = feelAt(ws.pos.y);
    const warmth = clothingWarmth(useProfile.getState().equipped);
    const therm = thermal(feel, warmth, !ws.moving);
    // 예상 체온 (v2.53): 지금 체감·옷으로 그 상태가 계속되면 가는 체온. 화면에서 부드럽게 따라감 (몸은 서서히 식고 데워짐)
    const bodyNow = bodyTemp(feel, warmth, !ws.moving);
    const prevBody = thermRef.current.body;
    thermRef.current = { t: tAir, feel, level: therm.level, warmth, body: prevBody + (bodyNow - prevBody) * Math.min(1, dtRaw * 0.25) };
    // 저체온 위험(편한 하한보다 15 °C 넘게 추움): 더 높이 오르지 못함 — 내려가거나 옷을 더 입어야 함
    const coldBlocks = (yNext: number) => {
      if (yNext <= ws.pos.y + 0.05 || thermal(feelAt(yNext), warmth).level !== "danger") return false;
      if (performance.now() - lastColdWarn.current > 6000) {
        lastColdWarn.current = performance.now();
        st.showToast({
          title: `너무 춥습니다 — 체감 ${Math.round(feel)}°C`,
          note: `이 옷(보온 +${Math.round(warmth)}°C)으로는 저체온 위험이라 더 오를 수 없습니다. 장비 창에서 ${warmthHint(warmthNeeded(feel))}(을)를 입거나, 해가 올라 따뜻해질 때 오르세요. 내려가는 것은 됩니다.`,
        });
      }
      return true;
    };

    // --- 패러글라이딩: 이륙 요청 처리 → 비행 중이면 걷기 대신 glide.ts 로 진행
    const G = glide.current;
    if (glideReq.current || touchInput.glide) {
      glideReq.current = false;
      touchInput.glide = false;
      const why = G.on
        ? "공중에서는 날개를 접을 수 없습니다. 땅 가까이 내려가면 저절로 착륙합니다."
        : !stats.glide
          ? `레벨 ${GLIDE_LEVEL}부터 패러글라이딩을 할 수 있습니다.`
          : kindNow !== 0
            ? "비아페라타·터널에서는 이륙할 수 없습니다."
            : resting || stamina.current < GLIDE.launchCost
              ? `이륙하려면 체력이 ${GLIDE.launchCost} 이상 필요합니다.`
              : !canLaunch(ground, ws.pos.x, ws.pos.z, ws.heading)
                ? "앞쪽이 충분히 가파르게 내려가는 비탈(약 22° 이상, 30 m 앞이 12 m 낮게)을 바라보고 이륙하세요."
                : null;
      if (why) {
        if (performance.now() - glideWarn.current > 1500) st.showToast({ title: "패러글라이딩", note: why });
        glideWarn.current = performance.now();
      } else {
        Object.assign(G, { on: true, x: ws.pos.x, y: ws.pos.y + 0.6, z: ws.pos.z, heading: ws.heading, dist: 0, used: true });
        stamina.current -= GLIDE.launchCost;
        st.setPlaying(false);
        st.showToast({
          title: "이륙!",
          note: "A·D 선회 · S 브레이크(느리게) · 땅 가까이 내려오면 착륙. 비행 거리는 경험치·포인트가 없고, 체크포인트는 내려서 걸어 들어가야 인정됩니다. 이 코스는 완주 보상이 절반이 됩니다.",
        });
      }
    }
    // --- 탈것 (v2.38): 타기·바꾸기·내리기
    const F = fly.current;
    let mDef = mountOf(st.mount);
    const dismountFly = () => {
      F.on = false;
      ws.pos.y = ground(ws.pos.x, ws.pos.z);
      const n = nearestD(model, ws.pos);
      ws.d = n.d;
      offRoute.current = n.dist;
    };
    if (mountReq.current || touchInput.mount) {
      mountReq.current = false;
      touchInput.mount = false;
      const want = nextMount(st.mount, stats.level);
      const why = G.on
        ? "패러글라이딩 중에는 탈것을 부를 수 없습니다."
        : !MOUNTS.some((m) => stats.level >= m.level)
          ? `레벨 ${MOUNTS[0].level}부터 탈것(말)을 선물로 받습니다.`
          : want && kindNow !== 0 && !mountOf(want)!.fly
            ? "비아페라타·터널에서는 탈것을 탈 수 없습니다."
            : null;
      if (why) st.showToast({ title: "탈것", note: why });
      else {
        if (F.on && want !== "eagle") dismountFly();
        const w = mountOf(want);
        if (w?.fly) {
          Object.assign(F, { on: true, x: ws.pos.x, y: ws.pos.y + 2, z: ws.pos.z, heading: ws.heading, speed: 10, dist: 0 });
          st.setPlaying(false);
        }
        if (w) mountUsed.current = true;
        st.setMount(want);
        if (st.run) st.setRun(false);
        mDef = w;
        st.showToast(
          w
            ? {
                title: `${w.name} 타기`,
                note: w.fly
                  ? "W 빠르게 · S 느리게 · A·D 선회 · Space 올라가기 · Shift 내려가기 · T 내리기. 나는 거리는 경험치가 없고, 체크포인트는 내려서 걸어 들어가야 인정됩니다. 이 코스는 완주 보상이 절반이 됩니다."
                  : `${w.desc}. 탄 채 이동하면 경험치·포인트가 절반, 이 코스는 완주 보상이 절반이 됩니다. T 로 바꾸기·내리기.`,
              }
            : { title: "내렸습니다", note: "다시 두 발로 걷습니다." }
        );
      }
    }
    // 땅 탈것은 비아페라타·터널 앞에서 자동으로 내림
    if (mDef && !mDef.fly && kindNow !== 0) {
      st.setMount(null);
      mDef = null;
      st.showToast({ title: "탈것에서 내렸습니다", note: "비아페라타·터널은 걸어서 지나가야 합니다." });
    }
    if (mDef && !mDef.fly) gearSpeedM = mDef.speed;
    const gearSpeed = stats.speed * darkSlow * gearSpeedM;
    if (F.on) {
      stepFly(F, { turn: ax, throttle: az, lift: (k.has("Space") ? 1 : 0) - (k.has("ShiftLeft") || k.has("ShiftRight") ? 1 : 0) + touchInput.lift, dt: dt * Math.min(st.timeScale, 2) }, ground);
      ws.pos.set(F.x, F.y, F.z);
      ws.heading = F.heading;
      speed = F.speed;
    } else if (G.on) {
      const landed = stepGlide(G, { turn: ax, brake: Math.max(0, -az), tired: stamina.current <= 0.5, dt: dt * Math.min(st.timeScale, 2) }, ground);
      ws.pos.set(G.x, G.y, G.z);
      ws.heading = G.heading;
      if (landed) {
        const n = nearestD(model, ws.pos);
        ws.d = n.d;
        offRoute.current = n.dist;
        st.showToast({ title: "착륙", note: `${(G.dist / 1000).toFixed(1)} km 비행. 코스까지 약 ${Math.round(n.dist)} m — 초록 화살표를 따라 돌아가세요.` });
      }
    } else if (auto && ws.d < model.total) {
      // 자동 걷기: 코스를 따라감 (멀리 벗어나 있었으면 먼저 코스로)
      if (offRoute.current > 15) {
        const r = routeAt(ws.d);
        ws.pos.copy(r.p);
      }
      const { i } = locate(model, ws.d);
      const j = Math.min(i + 1, model.pts.length - 1);
      const segT = model.time[j] - model.time[i];
      speed = (segT > 0 ? (model.cum[j] - model.cum[i]) / segT : 1.2) * gearSpeed;
      if (coldBlocks(routeAt(ws.d + 3).p.y)) {
        speed = 0;
        st.setPlaying(false);
      }
      ws.d = Math.min(model.total, ws.d + speed * st.timeScale * dt);
      const r = routeAt(ws.d);
      ws.pos.copy(r.p);
      turnTo(r.heading, Math.min(1, dt * 4));
    } else if (!resting && Math.hypot(ax, az) > 0.05) {
      // 직접 조종: 카메라 기준 방향
      fwd.set(Math.sin(follow.viewYaw), 0, Math.cos(follow.viewYaw));
      right.set(-fwd.z, 0, fwd.x);
      mv.set(0, 0, 0).addScaledVector(fwd, az).addScaledVector(right, ax).normalize();
      // 비아페라타: 쇠줄에 묶여 있으므로 코스를 따라 앞(W)·뒤(S)로만 (카메라 방향과 무관).
      // 위치를 코스 거리로 직접 진행시켜, 정상 구간처럼 같은 쇠줄을 오르내리는 겹친 구간에서도 방향이 뒤집히지 않음
      railSgn = 0;
      if (gnd.kindAt(ws.pos.x, ws.pos.z) === 1 && stats.tags.has("harness") && Math.abs(az) > 0.2) {
        railSgn = az > 0 ? 1 : -1;
        const ahead = routeAt(ws.d + railSgn * 2);
        const dx = ahead.p.x - ws.pos.x;
        const dz = ahead.p.z - ws.pos.z;
        const l = Math.hypot(dx, dz);
        if (l > 0.01) mv.set(dx / l, 0, dz / l);
      }
      const h0 = ground(ws.pos.x, ws.pos.z);
      const h1 = ground(ws.pos.x + mv.x * 2, ws.pos.z + mv.z * 2);
      const slope = (h1 - h0) / 2;
      slopeNow = slope;
      // 비아페라타·터널: 하네스가 있어야 들어감, 있으면 경사 제한 없이 쇠줄·사다리로 오름
      const kAhead = gnd.kindAt(ws.pos.x + mv.x * 2, ws.pos.z + mv.z * 2);
      const roped = kAhead === 1 || kAhead === 2;
      const blockedFerrata = kAhead === 1 && !stats.tags.has("harness");
      if (blockedFerrata && performance.now() - lastWarn.current > 4000) {
        lastWarn.current = performance.now();
        st.showToast({ title: "비아페라타 구간", note: "헬멧과 하네스(비아페라타 세트)가 있어야 들어갈 수 있습니다. 장비 창에서 구입하세요." });
      }
      // 오를 수 있는 경사는 신발에 따라 다름 (운동화 0.8 ~ 어프로치화 1.1). 등산로 밖도 같음 (v2.51: 레벨별 각도 제한 삭제 —
      // 대신 등산로 밖 오르막은 경사가 클수록 체력이 훨씬 빨리 닳음, 아래 체력 계산)
      // 아이벡스·해태: 신발 한계보다 가파른 비탈도 (v2.38)
      const mSlope = mDef && !mDef.fly ? mDef.slope : 0;
      const limit = Math.max(stats.slopeLimit, mSlope);
      if (!roped && !blockedFerrata && slope >= limit && performance.now() - lastWarn.current > 4000) {
        lastWarn.current = performance.now();
        st.showToast({ title: "너무 가파릅니다", note: `지금 신발로는 ${Math.round((Math.atan(stats.slopeLimit) * 180) / Math.PI)}°까지 오를 수 있습니다. 중등산화·어프로치화는 더 가파른 비탈도 오릅니다 (40° 넘는 바위는 비아페라타 장비로).` });
      }
      const tooCold = !roped && slope > 0.02 && coldBlocks(ws.pos.y + slope * 2);
      if (!blockedFerrata && !tooCold && (slope < limit || roped)) {
        // 급한 내리막에서 거의 멈춘 듯 느려지지 않게 최저 1.2 km/h. 내리막은 신발·스틱 효과
        const down = slope < -0.05 ? stats.downhill : 1;
        speed = roped
          ? ferrataSpeed(slope) * gearSpeed * stickScale // 비아페라타: 수직 속도 기준, 빨리 걷기 없음
          : ((Math.max(toblerKmh(slope), MIN_KMH) * 1000) / 3600) * sprint * gearSpeed * down * stickScale;
        const step = speed * st.timeScale * dt;
        if (railSgn !== 0) {
          // 쇠줄 위: 코스 거리를 직접 진행 (겹친 구간에서 다른 쪽 길로 튀지 않게)
          ws.d = THREE.MathUtils.clamp(ws.d + railSgn * step, 0, model.total);
          const r = routeAt(ws.d);
          ws.pos.x = r.p.x;
          ws.pos.z = r.p.z;
        }
        const nx = ws.pos.x + mv.x * step;
        const nz = ws.pos.z + mv.z * step;
        // 건물에 막히면 벽을 따라 미끄러지도록 축별로 시도
        const probe = (x: number, z: number) => insideBuilding(tmpP.set(x, 0, z), 0.6, false);
        if (railSgn !== 0) {
          /* 이미 위에서 이동 */
        } else if (!probe(nx, nz)) {
          ws.pos.x = nx;
          ws.pos.z = nz;
        } else if (!probe(nx, ws.pos.z)) ws.pos.x = nx;
        else if (!probe(ws.pos.x, nz)) ws.pos.z = nz;
        else speed = 0;
        ws.pos.y = ground(ws.pos.x, ws.pos.z);
      }
      turnTo(Math.atan2(mv.x, mv.z), Math.min(1, dt * 10));
    }
    if (speed > 0) ws.trekSeconds += dt * st.timeScale;
    ws.moving = speed > 0;
    ws.speedKmh = speed * 3.6;

    // 체력: 빨리 걷기·급경사·등산로 밖에서 소모, 쉬거나 등산로를 편히 걸으면 회복
    if (auto) slopeNow = (ws.pos.y - yBefore) / Math.max(0.01, Math.hypot(ws.pos.x - xBefore, ws.pos.z - zBefore));
    const trail = gnd.onTrail(ws.pos.x, ws.pos.z);
    onTrail.current = trail;
    let drain = 0; // 초당 (비행 등)
    let drainM = 0; // 걸은 m 당
    const movedM = Math.hypot(ws.pos.x - xBefore, ws.pos.z - zBefore);
    if (ws.moving && sprint > 1) drainM += SPRINT_DRAIN;
    // 쇠줄 구간은 경사 대신 '오르는 속도'로: 수직 500 m/h ≈ 등산로 경사 0.4(약 22°)를 걷는 정도의 부담
    const drainSlope = railSgn !== 0 || kindNow === 1 ? Math.min(slopeNow, 0.4) : slopeNow;
    // 고도(v2.21): 해발 3,000 m 위 오르막은 숨이 차서 체력이 더 듦 (5,500 m 에서 최대 +60%) — 레벨 능력 '고소 적응'이 줄임
    const thin = 1 + THREE.MathUtils.clamp((ws.pos.y - 3000) / 2500, 0, 1) * 0.6 * (1 - stats.acclim);
    // 등산로 밖 오르막 (v2.51): 길 없는 비탈은 경사가 클수록 훨씬 힘듦 — 경사 0.35(약 19°) 넘는 만큼 가파르게 늘어
    //   같은 경사 등산로 대비 20° 1.6배 · 30° 2.5배 · 40° 3.6배. (레벨별 오를 수 있는 각도 제한은 v2.51 에서 없앰)
    const offK = trail || kindNow === 1 ? 1 : 1.6 * (1 + 2.5 * Math.max(0, drainSlope - 0.35));
    if (ws.moving && drainSlope > 0.15) drainM += (drainSlope - 0.15) * UPHILL_DRAIN * stats.uphillStamina * thin * offK;
    if (ws.moving && !trail) drainM += OFFTRAIL_DRAIN; // 길 없는 풀밭·너덜은 평지라도 힘듦
    // 추위·더위 (v2.51): 모자라는 보온 1 °C 마다 1 km 에 6 씩 더 (10 °C 모자라면 빨리 걷기만큼), 너무 두꺼우면 더워서 1 °C 마다 1 km 에 4
    if (ws.moving) drainM += Math.min(therm.deficit, 20) * COLD_DRAIN + Math.min(therm.over, 20) * HOT_DRAIN;
    if (G.on) drain += GLIDE.drainPerSec; // 브레이크 줄을 잡고 버팀
    // 걸은 거리 몫을 초당으로 (순간이동·코스 복귀 같은 큰 점프는 빼고)
    if (movedM < 50) drain += (drainM * movedM) / Math.max(dt, 1e-4);
    if (F.on) drain = 0; // 독수리가 남
    else if (mDef) drain *= mDef.drain; // 탈것이 짐을 짐 (해태는 0)
    // 회복 지연 없음 (v2.30 진우님 결정: 체력은 아직 자유롭게 — v2.29 의 1.2초 지연을 뺌)
    if (drain > 0) stamina.current -= drain * dt;
    // 추우면 쉬어도 회복이 느림 (보온 10 °C 모자라면 절반, 최소 25 %)
    else stamina.current += REGEN * stats.regen * (resting ? 1.6 : ws.moving ? 1 : 1.5) * Math.max(0.25, 1 - therm.deficit / 20) * dt;
    stamina.current = THREE.MathUtils.clamp(stamina.current, 0, stats.staminaMax);
    if (stamina.current <= 0 && !exhausted.current) {
      exhausted.current = true;
      exhaustCount.current++;
      st.setRun(false);
      st.setPlaying(false);
      if (exhaustCount.current >= 3)
        st.showToast({ title: `완전히 지쳐 드러누웠습니다 (오늘 ${exhaustCount.current}번째)`, note: "체력이 70%까지 회복될 때까지 누워 쉽니다. 빨리 걷기를 줄이고 오르막에서는 천천히 걸으세요." });
      else st.showToast({ title: `지쳐서 주저앉았습니다 (${exhaustCount.current}번째)`, note: "체력이 70%까지 회복될 때까지 쉬어야 합니다. 빨리 걷기와 등산로 밖 이동은 체력을 많이 씁니다. 세 번째로 지치면 드러눕습니다." });
    } else if (exhausted.current && stamina.current >= stats.staminaMax * RECOVER_TO) {
      exhausted.current = false;
    }

    // 걸은 거리·오른 고도 → 경험치·포인트 (1초마다 모아서 반영)
    if (ws.moving) {
      const mm = Math.hypot(ws.pos.x - xBefore, ws.pos.z - zBefore);
      walkAcc.current.m += mm;
      if (!trail) walkAcc.current.off += mm;
      walkAcc.current.up += Math.max(0, ws.pos.y - yBefore);
    }
    walkAcc.current.t += dtRaw;
    if (walkAcc.current.t > 1 && walkAcc.current.m > 0) {
      useProfile.getState().addWalk(walkAcc.current.m, walkAcc.current.up, walkAcc.current.off / walkAcc.current.m, F.on ? 0 : mDef ? mDef.xp : 1);
      walkAcc.current = { m: 0, up: 0, t: 0, off: 0 };
    }

    // 갈림길 안내 (가까워지면 한 번)
    while (nextJunction.current < junctions.length && junctions[nextJunction.current].d < ws.d - 30) nextJunction.current++;
    const jn = junctions[nextJunction.current];
    if (jn && (jn.x - ws.pos.x) ** 2 + (jn.z - ws.pos.z) ** 2 < 22 * 22) {
      nextJunction.current++;
      const cpNext = checkpoints[Math.min(ws.lastCheckpoint + 1, checkpoints.length - 1)];
      st.showToast({
        title: "갈림길",
        note: `코스는 빨강·흰색 안내판과 초록 화살표 방향입니다 (다음: ${guideNote(st.course, cpNext.name).title}).`,
      });
    }

    // 코스 진행도 (직접 조종 시 근처 코스 지점으로)
    if (railSgn !== 0) {
      offRoute.current = 0;
    } else if (!auto && ws.moving) {
      const n = nearestWindowed(model, ws.pos, ws.d);
      ws.d = n.d;
      offRoute.current = n.dist;
    } else if (auto) {
      offRoute.current = 0;
    }

    // 체크포인트: 순서대로, 반경 안에 들어오면
    const next = ws.lastCheckpoint + 1;
    if (G.on || F.on) {
      /* 비행 중에는 체크포인트·완주를 세지 않음 (내려서 걸어 들어가야 인정) */
    } else if (next < checkpoints.length) {
      const c = cpPos[next];
      if ((c.x - ws.pos.x) ** 2 + (c.z - ws.pos.z) ** 2 < CHECKPOINT_RADIUS ** 2) {
        ws.lastCheckpoint = next;
        checkpointToast(next);
        // 다녀온 웨이포인트 (v2.39): 지도에서 언제든 빠른 이동
        useProfile.getState().visit(st.course, checkpoints[next].name);
        useProfile.getState().award(REWARD.checkpoint.xp, REWARD.checkpoint.pt, "체크포인트");
      }
    } else if (!finished.current && ws.d > model.total - 40) {
      finished.current = true;
      st.setPlaying(false);
      st.setFinished(true);
      const pr = useProfile.getState();
      // 패러글라이딩을 쓴 코스: 완주 보상 절반, 최고 기록 제외 (v2.30)
      // 탈것을 쓴 코스도 같음 (v2.38)
      const assisted = G.used || mountUsed.current;
      const half = assisted ? 0.5 : 1;
      pr.award(Math.round(REWARD.finish.xp * half), Math.round(REWARD.finish.pt * half), G.used ? "완주 (비행 사용 · 보상 절반)" : mountUsed.current ? "완주 (탈것 사용 · 보상 절반)" : "완주");
      pr.completeCourse(st.course, ws.trekSeconds, assisted);
      const r = data.features.route.stats;
      st.showToast({
        title: `완주! ${finishName()} 도착`,
        note: `${r.km.toFixed(1)} km · 누적 상승 ${r.ascent} m · 오늘 누적 보행 시간 ${formatClock(ws.trekSeconds)} (실제 시간 환산, 휴식 제외). 수고하셨습니다!`,
      });
    }

    // 캐릭터
    const root = char.current.root;
    root.position.copy(ws.pos);
    // 비행 중·탈것 위에서는 앉은 자세 (쉬는 자세 재사용)
    const riding = !!mDef;
    restAmt.current += ((resting || G.on || riding ? 1 : 0) - restAmt.current) * Math.min(1, dt * 4);
    mountT.current += dtRaw;
    for (const m of MOUNTS) {
      const rig = mounts[m.id];
      rig.group.visible = mDef?.id === m.id;
      if (!rig.group.visible) continue;
      rig.group.position.copy(ws.pos);
      rig.group.rotation.y = ws.heading;
      poseMount(rig, phase.current * 0.8, ws.moving ? 1 : 0, mountT.current);
      root.position.y += m.seat + rig.body.position.y;
    }
    wing.visible = G.on;
    if (G.on) {
      wing.position.copy(ws.pos);
      wing.rotation.y = ws.heading;
    }
    const kindHere = gnd.kindAt(ws.pos.x, ws.pos.z);
    follow.tunnel = kindHere === 2;
    if (kindHere === 1) {
      ropeOff.current = 0;
      if (!onRope) setOnRope(true);
    } else if (onRope && (ropeOff.current += dtRaw) > 2) setOnRope(false);
    const ropeSlope = kindHere === 1 ? gnd.slopeAt(ws.pos.x, ws.pos.z) : 0;
    // 1인칭: 직접 켰거나, 비아페라타 급경사(약 45° 이상)를 오를 때 자동
    const steepRope = kindHere === 1 && ropeSlope > 1.0;
    if (steepRope) steepTimer.current = 1.2;
    else steepTimer.current = Math.max(0, steepTimer.current - dt);
    const wantFpv = st.fpv || (st.fpvAuto && steepTimer.current > 0);
    if (wantFpv && !follow.fpv) {
      if (kindHere === 1 && !st.fpv) {
        // 자동 1인칭: 벽만 보이지 않게, 쇠줄 진행 방향에서 바깥(내리막) 쪽으로 비스듬히 돌려 계곡이 보이게
        const T = (x: number, z: number) => gnd.terrain(x, z);
        const gx = (T(ws.pos.x + 3, ws.pos.z) - T(ws.pos.x - 3, ws.pos.z)) / 6;
        const gz = (T(ws.pos.x, ws.pos.z + 3) - T(ws.pos.x, ws.pos.z - 3)) / 6;
        const gl = Math.hypot(gx, gz) || 1;
        const hx = Math.sin(ws.heading) * 0.55 - (gx / gl) * 0.85;
        const hz = Math.cos(ws.heading) * 0.55 - (gz / gl) * 0.85;
        follow.yaw = Math.atan2(hx, hz) + Math.PI;
        follow.fpvPitch = -0.08;
      } else follow.fpvPitch = 0;
    }
    follow.fpv = wantFpv;
    st.setFpvActive(wantFpv);

    // --- 클라이밍 (비아페라타 쇠줄 위 경사 45° 이상, 하네스 필요): climbingIK.ts
    const C = climb.current;
    const wasOn = C.on;
    C.on = kindHere === 1 && stats.tags.has("harness") && ropeSlope > (wasOn ? 0.85 : 1.0);
    if (C.on && !wasOn) {
      C.s = 0;
      C.prevD = ws.d;
      C.st = newClimbState(0);
    }
    // 벽(오르막) 방향: 코스 앞뒤 높이로 판단 → 내려갈 때도 벽을 보고 뒤로 내려감
    const rHere = routeAt(ws.d);
    if (C.on) C.up = routeAt(ws.d + 1.5).p.y >= routeAt(ws.d - 1.5).p.y ? 1 : -1;
    const wallYaw = C.up > 0 ? rHere.heading : rHere.heading + Math.PI;
    climbAmt.current += ((C.on ? 1 : 0) - climbAmt.current) * Math.min(1, dt * 4);
    // 몸 방향: 오를 때는 벽을 향함
    const M = motion.current;
    const wantYaw = climbAmt.current > 0.5 ? wallYaw : ws.heading;
    if (!M.init) M.yaw = wantYaw;
    M.yaw += (((wantYaw - M.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * (climbAmt.current > 0.05 ? 6 : 30));
    root.rotation.y = M.yaw;
    if (C.on) {
      const theta = Math.atan(ropeSlope);
      const ds = C.up * (ws.d - C.prevD) * Math.sqrt(1 + ropeSlope * ropeSlope);
      C.prevD = ws.d;
      C.s += ds;
      // 위쪽 평지(25° 미만)까지 남은 거리 → 맨틀링
      let toTop = Infinity;
      for (let k = 1; k <= 6; k++) {
        const q = routeAt(ws.d + C.up * k * 0.5).p;
        if (gnd.slopeAt(q.x, q.z) < 0.466) {
          toTop = k * 0.5 * Math.sqrt(1 + ropeSlope * ropeSlope) - 0.3;
          break;
        }
      }
      C.pose = stepClimb(C.st, {
        s: C.s,
        dir: Math.abs(ds) > 1e-4 ? Math.sign(ds) : 0,
        speed: Math.abs(ds) / Math.max(dt, 1e-3),
        dt,
        wallAngle: theta,
        stamina: stamina.current / stats.staminaMax,
        toTop,
      });
    }

    // --- 걷기 (slopeGait.ts): 진행 방향 경사 → 상체 기울기·보폭·무릎, 발마다 아래로 레이캐스트해 발 IK
    const hx = Math.sin(M.yaw);
    const hz = Math.cos(M.yaw);
    const slopeAlong = G.on || mDef ? 0 : (ground(ws.pos.x + hx * 0.7, ws.pos.z + hz * 0.7) - ground(ws.pos.x - hx * 0.7, ws.pos.z - hz * 0.7)) / 1.4;
    // 걸음 박자: 실제 보행 속도(배속은 ANIM_TIME_CAP 까지만)로 → 6배속에서도 다리가 허둥대지 않고 사람 박자로 걸음
    // 빠른 걸음은 속도가 커져 보폭이 길어지고 팔을 크게 흔듦 (slopeGait)
    const animSpeed = speed * Math.min(st.timeScale, ANIM_TIME_CAP) * Math.sqrt(1 + slopeNow * slopeNow);
    if (ws.moving) gaitSpeed.current += (animSpeed - gaitSpeed.current) * Math.min(1, dt * 3);
    // 한 주기 거리: 동작 클립(걷기 1.22 m ↔ 빠르게 걷기 1.86 m, 경사 보폭 배율) — 발이 땅에서 미끄러지지 않는 박자
    const procedural = proceduralGaitOn();
    const cyc = procedural ? cycleLength(slopeAlong, gaitSpeed.current) : clipCycle(UAL_LOCO, gaitSpeed.current) * gaitParams(slopeAlong, gaitSpeed.current).strideScale;
    phase.current += Math.min((animSpeed / cyc) * Math.PI * 2, MAX_ANIM_HZ * Math.PI * 2) * dt;
    idleT.current += dtRaw; // 서 있을 때 숨쉬기·체중 옮기기 (실제 시간)
    // 출발·멈춤은 0.3초 남짓에 걸쳐 부드럽게 (발이 디딘 자세로 모이며 멈춤)
    amount.current += ((ws.moving ? 1 : 0) - amount.current) * Math.min(1, dt * (ws.moving ? 5 : 3.5));
    const rig = char.current.rig;
    const J = rig.spec.joint;
    const cs = Math.cos(M.yaw);
    const sn = Math.sin(M.yaw);
    const toW = (x: number, z: number) => [ws.pos.x + x * cs + z * sn, ws.pos.z - x * sn + z * cs];
    const groundAt = (x: number, z: number) => {
      if (G.on || riding) return { y: -0.02, normal: { x: 0, y: 1, z: 0 } }; // 공중: 다리는 하네스에 늘어뜨림 (발 IK 가 땅으로 뻗지 않게)
      const [wx, wz] = toW(x, z);
      const y = ground(wx, wz);
      const e = 0.25;
      const gx = (ground(wx + e, wz) - ground(wx - e, wz)) / (2 * e);
      const gz = (ground(wx, wz + e) - ground(wx, wz - e)) / (2 * e);
      // 월드 법선 (-gx, 1, -gz) → 모델 공간 (y축 회전의 역)
      const nx = -gx * cs + gz * sn;
      const nz = -gx * sn - gz * cs;
      const l = Math.hypot(nx, 1, nz);
      return { y: y - ws.pos.y, normal: { x: nx / l, y: 1 / l, z: nz / l } };
    };
    const tp0 = DEV_MODE ? performance.now() : 0;
    const hasPoles = equipped.poles ? !equipped.poles.startsWith("poles_none") : false;
    const walkAmt = amount.current * (1 - climbAmt.current);
    if (procedural) {
      const gait = gaitPose({
        phase: phase.current,
        amount: walkAmt,
        slope: slopeAlong,
        hipRestY: J.thigh_L.y,
        legX: Math.abs(J.thigh_L.x),
        legLen: J.thigh_L.y - J.foot_L.y,
        ankleH: J.foot_L.y,
        groundAt,
        poles: hasPoles,
        poleLen: rig.spec.poleLen,
        speed: gaitSpeed.current,
      });
      applyGait(rig, gait);
    } else {
      // 동작 클립(UAL) + 우리 층: 경사 기울기·보폭·무릎, 지형 발 IK, 스틱 (clipLocomotion · poseRig.applyClipGait)
      const p0 = gaitParams(0, gaitSpeed.current);
      const ps = gaitParams(slopeAlong, gaitSpeed.current);
      const cp = locoPose(UAL_LOCO, phase.current, idleT.current, walkAmt, gaitSpeed.current, clipPose.a, clipPose.b);
      // 스틱: 디딤 동안 발이 뒤로 가는 거리의 절반 = 디딤 비율 × 한 걸음
      const amp = ps.duty * ((clipCycle(UAL_LOCO, gaitSpeed.current) * ps.strideScale) / 2) * walkAmt;
      applyClipGait(rig, cp, UAL_LOCO.bones, {
        slopeLean: (ps.lean - p0.lean) * (walkAmt + (1 - walkAmt) * 0.4),
        strideScale: ps.strideScale,
        kneeLift: (ps.kneeLift - p0.kneeLift) * walkAmt,
        ankleH: J.foot_L.y,
        groundAt,
        poles: hasPoles ? poleTargets({ phase: phase.current, groundAt, legX: Math.abs(J.thigh_L.x) }, amp, rig.spec.poleLen) : undefined,
      });
    }
    racked(rig, kindHere === 1, 0.5 + 0.5 * Math.sin(phase.current * 0.5));
    const S = snaps.current;
    if (climbAmt.current > 0.01 && C.pose) {
      S.a = snapPose(rig, S.a);
      applyClimb(rig, C.pose);
      blendFrom(rig, S.a, climbAmt.current);
    }
    if (restAmt.current > 0.01) {
      S.b = snapPose(rig, S.b);
      // 탈진: 땅에 앉음 (세 번째부터는 드러누움). 말·비행은 예전처럼 걸터앉은 자세
      if (G.on || riding) simplePose(rig, phase.current, 0, 1, 0, false);
      else if (exhaustCount.current >= 3) liePose(rig, (x, z) => groundAt(x, z).y, idleT.current);
      else sitPose(rig, (x, z) => groundAt(x, z).y, idleT.current);
      blendFrom(rig, S.b, restAmt.current);
      if (!G.on && !riding) stowPoles(rig);
    }
    // 비아페라타(쇠줄)에서는 스틱을 접어 배낭 옆에 꽂고 두 손을 씀
    if (onRope || climbAmt.current > 0.3) stowPoles(rig);
    if (DEV_MODE) {
      POSE_STATS.n++;
      POSE_STATS.ms += performance.now() - tp0;
      (globalThis as { __poseStats?: typeof POSE_STATS }).__poseStats = POSE_STATS;
    }
    // 보조 물리: 스카프·배낭 (몸 가속도 + 바람, 모델 공간)
    {
      const inv = 1 / Math.max(dt, 1e-3);
      const vx = (ws.pos.x - M.prev.x) * inv;
      const vy = (ws.pos.y - M.prev.y) * inv;
      const vz = (ws.pos.z - M.prev.z) * inv;
      const ok = M.init && Math.hypot(vx, vz) < 60;
      M.prev.copy(ws.pos);
      M.init = true;
      const mvx = ok ? vx * cs - vz * sn : 0;
      const mvz = ok ? vx * sn + vz * cs : 0;
      const ax = THREE.MathUtils.clamp((mvx - M.v.x) * inv, -30, 30);
      const ay = THREE.MathUtils.clamp(((ok ? vy : 0) - M.v.y) * inv, -30, 30);
      const az = THREE.MathUtils.clamp((mvz - M.v.z) * inv, -30, 30);
      M.v = { x: mvx, y: ok ? vy : 0, z: mvz };
      // 바람: 서풍 (파타고니아는 편서풍이 강함)
      const wsp = getRegion().wind ?? 3;
      const wx = wsp * cs;
      const wz = wsp * sn;
      applySecondary(rig, stepSecondary(second.current, { x: ax, y: ay, z: az }, M.v, { x: wx, y: 0, z: wz }, dt));
    }
    follow.climb = climbAmt.current;
    follow.wallYaw = wallYaw;
    follow.zig = gnd.zigAxis(ws.pos.x, ws.pos.z);
    // 구간 안내 (들어설 때 한 번)
    if (kindHere !== lastKind.current) {
      if (kindHere === 1 && lastKind.current === 0)
        st.showToast({ title: "비아페라타 구간 시작", note: "쇠줄에 랜야드 두 개를 걸고 이동하세요. 급경사는 철제 사다리로 오릅니다. 낙석에 주의하세요." });
      if (kindHere === 2)
        st.showToast({ title: "터널(갤러리)", note: "1차 세계대전 때 산 속에 판 통로입니다. 안은 어둡고 미끄러우니 헤드랜턴을 켜세요." });
      lastKind.current = kindHere;
    }

    // 헤드랜턴: 이마에서 진행 방향 앞쪽 바닥을 비춤 (밤·터널에서만 켜짐)
    if (lamp.current) {
      const on = stats.light > 0 && (kindNow === 2 || atmo.uNight.value > 0.3);
      const want = on ? (stats.light > 1 ? 160 : 70) * (kindNow === 2 ? 0.6 : 1) : 0;
      lamp.current.intensity += (want - lamp.current.intensity) * Math.min(1, dt * 6);
      lamp.current.distance = stats.light > 1 ? 45 : 25;
      const hx = Math.sin(ws.heading);
      const hz = Math.cos(ws.heading);
      lamp.current.position.set(ws.pos.x + hx * 0.2, ws.pos.y + 1.65, ws.pos.z + hz * 0.2);
      lampTarget.position.set(ws.pos.x + hx * 8, ws.pos.y - 0.5, ws.pos.z + hz * 8);
      lampTarget.updateMatrixWorld();
    }

    // 카메라 (followCamera.ts: 마우스 시점 + 완만한 자동 좌우 추적)
    const xray = st.xray && kindHere !== 2;
    follow.xray = xray;
    follow.update(camera, {
      dt,
      pos: ws.pos,
      moving: ws.moving,
      moveYaw: ws.moving ? (auto ? routeAt(ws.d + 25).heading : ws.heading) : null,
      // 터널 안에서는 터널 바닥 기준, 밖에서는 산 표면 기준으로 카메라를 지면 위에 둠
      ground: kindHere === 2 ? (x, z) => gnd.cameraGround(x, z) : (x, z) => Math.max(gnd.surface(x, z), waterLevel(data, x, z) + 0.6),
    });
    // 시야를 가리는 산장·바위·나무 같은 작은 물체만 점무늬로 비워 보여줌.
    // 지형은 카메라를 올리거나 당겨서 피함(followCamera, v2.29) — 터널·클라이밍 때만 지형도 비움
    seeThrough.uSeeOn.value = 1;
    if (follow.fpv) {
      // 1인칭 (v2.38): 지형은 절대 자르지 않고(예전엔 시선이 뒤집혀 앞산이 점무늬로 뚫려 하늘이 보였음),
      // 눈앞 3 m 안의 산장 벽·바위·나무만 비워 좁은 마을 골목에서도 앞이 보이게
      seeThrough.uSeeTerrain.value = 0;
      seeThrough.uSeeMode.value = 0;
      seeThrough.uSeeR.value = 1.6;
      camera.getWorldDirection(tmpDir);
      seeThrough.uSeeA.value.copy(camera.position);
      seeThrough.uSeeB.value.copy(camera.position).addScaledVector(tmpDir, 3);
      seeThrough.uSeeAhead.value = 0;
    } else {
      seeThrough.uSeeTerrain.value = xray || kindHere === 2 || climbAmt.current > 0.3 ? 1 : 0;
      seeThrough.uSeeMode.value = xray ? 1 : 0;
      seeThrough.uSeeR.value = 1 + 2.2 * climbAmt.current;
      seeThrough.uSeeA.value.copy(camera.position);
      seeThrough.uSeeB.value.set(ws.pos.x, ws.pos.y + 1.1, ws.pos.z);
      // 가는 방향 8 m 앞 길 (v2.50): 그 시선을 가리는 나무도 흐리게 → 숲 속에서 길을 찾을 수 있게
      const ax = ws.pos.x + Math.sin(ws.heading) * 8;
      const az = ws.pos.z + Math.cos(ws.heading) * 8;
      seeThrough.uSeeC.value.set(ax, ground(ax, az) + 0.6, az);
      seeThrough.uSeeAhead.value = 1;
    }
    // 나무 (v2.39): 카메라~캐릭터 사이 수관은 넓게 비움 (1인칭은 눈앞만)
    seeThrough.uSeeTree.value = follow.fpv ? 0 : 3.4;
    // 카메라가 너무 가까우면 캐릭터를 숨김 (시야 확보)
    root.visible = follow.camDist > 1.8;

    // HUD (5 Hz)
    hudTimer.current += dtRaw;
    if (hudTimer.current > 0.2) {
      hudTimer.current = 0;
      // 가까운 상호작용 대상 (이정표 1 + 산장 1, 가까운 순)
      const near = interactables
        .map((o) => ({ o, dd: Math.hypot(o.x - ws.pos.x, o.z - ws.pos.z) }))
        .filter(({ o, dd }) => dd < o.r)
        .sort((a, b) => a.dd - b.dd);
      const pick: Interactable[] = [];
      for (const kind of ["sign", "hut", "photo"] as const) {
        const f = near.find(({ o }) => o.it.kind === kind);
        if (f) pick.push(f.o.it);
      }
      pick.sort((a, b) => near.findIndex(({ o }) => o.it === a) - near.findIndex(({ o }) => o.it === b));
      st.setInteract(pick);
      // 사진 명소에 가까워지면 한 번 안내 (동굴 셋은 한 번에)
      for (const p of regionSpots()) {
        const group = p.cave ? "caves" : p.id;
        if (spotsNoticed.current.has(group) || Math.hypot(p.x - ws.pos.x, p.z - ws.pos.z) > 140) continue;
        spotsNoticed.current.add(group);
        st.showToast({
          title: p.cave ? "사진 명소: 로카텔리 동굴" : `사진 명소: ${p.name}`,
          note: p.cave
            ? "산장 뒤 사소 디 세스토 기슭의 1차 대전 동굴 세 곳. 카메라 표시로 가서 [F]를 누르면 동굴 안에서 트레치메를 찍을 수 있습니다."
            : "카메라 표시로 가서 [F]를 누르면 사진을 찍어 앨범에 간직할 수 있습니다.",
        });
      }
      st.setHud({
        d: ws.d,
        y: ws.pos.y,
        trekSeconds: ws.trekSeconds,
        speedKmh: ws.speedKmh,
        manual: !auto,
        offRoute: offRoute.current,
        stamina: stamina.current / stats.staminaMax,
        exhausted: exhausted.current,
        onTrail: onTrail.current,
        temp: thermRef.current.t,
        feel: thermRef.current.feel,
        cold: thermRef.current.level,
        warmth: thermRef.current.warmth,
        body: thermRef.current.body,
        bodyTarget: bodyTemp(thermRef.current.feel, thermRef.current.warmth, !ws.moving),
      });
    }
  });

  if (mode !== "walk") return null;
  return (
    <>
      <Character ref={char} equipped={wornEq} look={look} />
      <primitive object={wing} />
      {MOUNTS.map((m) => (
        <primitive key={m.id} object={mounts[m.id].group} />
      ))}
      {/* 헤드랜턴 빛: 켜고 끌 때 셰이더가 다시 컴파일되지 않도록 늘 두고 세기만 바꿈 */}
      <primitive object={lampTarget} />
      <spotLight ref={lamp} target={lampTarget} intensity={0} angle={0.55} penumbra={0.5} decay={1.2} distance={25} color="#fff1d6" />
    </>
  );
}
