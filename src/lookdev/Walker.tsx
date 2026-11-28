"use client";
/* eslint-disable react-hooks/immutability -- useFrame 루프와 이펙트에서 three.js 객체와 보행 상태를 직접 갱신하는 것은 의도된 패턴 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import Character, { type CharacterHandle } from "./Character";
import { FollowCamera } from "./followCamera";
import { GUIDE_NOTES } from "./guideNotes";
import { canUseAuto, useLookDev } from "./store";
import { heightTri, type TerrainData } from "./terrainData";
import { buildRouteModel, formatClock, locate, toblerKmh, walkState, type RouteModel } from "./walk";

const STRIDE = 1.5; // m, 한 걸음 주기
const MAX_ANIM_HZ = 3.0; // 배속이 커도 다리가 너무 빨리 돌지 않게
const MAX_SLOPE = 1.0; // 오를 수 있는 최대 경사 (45°)
const SPRINT = 2; // Shift
const MIN_KMH = 1.2;
const START_D = 30;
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
  const restartToken = useLookDev((s) => s.restartToken);
  const resumeToken = useLookDev((s) => s.resumeToken);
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
  const { camera, controls, gl } = useThree() as unknown as {
    camera: THREE.PerspectiveCamera;
    controls: OrbitControlsImpl | null;
    gl: THREE.WebGLRenderer;
  };
  const keys = useRef(new Set<string>());
  const phase = useRef(0);
  const amount = useRef(0);
  const hudTimer = useRef(0);
  const finished = useRef(false);
  const offRoute = useRef(0);
  const ground = (x: number, z: number) => heightTri(data.near.h, data.near.grid, x, z);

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

  const checkpointToast = (i: number, extra = "") => {
    const c = checkpoints[i];
    const g = GUIDE_NOTES[c.name];
    useLookDev.getState().showToast({ title: g?.title ?? c.name, note: (g?.note ?? "") + extra });
  };

  // 걷기 모드 시작 / 처음부터
  useEffect(() => {
    if (mode !== "walk") return;
    // 출발: 산장 건물을 벗어난 코스 30 m 지점, 진행 방향을 보고 선다
    const r = routeAt(START_D);
    walkState.pos.copy(r.p);
    walkState.heading = r.heading;
    walkState.d = START_D;
    walkState.trekSeconds = 0;
    walkState.lastCheckpoint = 0;
    finished.current = false;
    // 캐릭터에 가까이 다가가도 잘리지 않게 (자유 시점은 2 m)
    camera.near = 0.5;
    cameraBehind();
    checkpointToast(0, " — 조작: W A S D 걷기 · Shift 빠르게 · 화면을 클릭하면 마우스로 시점 회전, 휠로 줌 · Alt 커서 보이기 · C 카메라 뒤로 · 초록 화살표를 따라가세요.");
    return () => {
      camera.fov = 45;
      camera.near = 2;
      camera.updateProjectionMatrix();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, restartToken]);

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
      if (e.code === "Space") {
        e.preventDefault();
        const s = useLookDev.getState();
        if (canUseAuto(s.level)) s.setPlaying(!s.playing);
        return;
      }
      if (e.code === "KeyC") {
        follow.recenter(walkState.heading);
        return;
      }
      // 원신처럼 Alt 로 커서 보이기
      if (e.code === "AltLeft" || e.code === "AltRight") {
        e.preventDefault();
        if (document.pointerLockElement) document.exitPointerLock();
        return;
      }
      if (MOVE_KEYS.has(e.code) || e.code === "ShiftLeft" || e.code === "ShiftRight") {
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

  // 마우스 시점 조작 (원신 PC 방식): 클릭하면 포인터 잠금 → 마우스 이동으로 회전, 휠로 줌
  // 포인터 잠금이 막힌 환경에서는 드래그로 회전
  useEffect(() => {
    if (mode !== "walk") return;
    const el = gl.domElement;
    let dragging = false;
    const locked = () => document.pointerLockElement === el;
    const onDown = (e: PointerEvent) => {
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
      if (locked()) follow.rotate(e.movementX, e.movementY, true);
      else if (dragging) follow.rotate(e.movementX, e.movementY, false);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      follow.zoom(e.deltaY);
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

  const turnTo = (target: number, rate: number) => {
    walkState.heading += (((target - walkState.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * rate;
  };

  useFrame((_, dtRaw) => {
    if (mode !== "walk" || !char.current) return;
    const dt = Math.min(dtRaw, 0.1);
    const st = useLookDev.getState();
    const ws = walkState;
    let speed = 0; // 실제 보행 속도 m/s

    const k = keys.current;
    const ax = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const az = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const sprint = k.has("ShiftLeft") || k.has("ShiftRight") ? SPRINT : 1;
    const auto = st.playing && canUseAuto(st.level);

    if (auto && ws.d < model.total) {
      // 자동 걷기: 코스를 따라감 (멀리 벗어나 있었으면 먼저 코스로)
      if (offRoute.current > 15) {
        const r = routeAt(ws.d);
        ws.pos.copy(r.p);
      }
      const { i } = locate(model, ws.d);
      const j = Math.min(i + 1, model.pts.length - 1);
      const segT = model.time[j] - model.time[i];
      speed = segT > 0 ? (model.cum[j] - model.cum[i]) / segT : 1.2;
      ws.d = Math.min(model.total, ws.d + speed * st.timeScale * dt);
      const r = routeAt(ws.d);
      ws.pos.copy(r.p);
      turnTo(r.heading, Math.min(1, dt * 4));
    } else if (ax || az) {
      // 직접 조종: 카메라 기준 방향
      fwd.set(Math.sin(follow.viewYaw), 0, Math.cos(follow.viewYaw));
      right.set(-fwd.z, 0, fwd.x);
      mv.set(0, 0, 0).addScaledVector(fwd, az).addScaledVector(right, ax).normalize();
      const h0 = ground(ws.pos.x, ws.pos.z);
      const h1 = ground(ws.pos.x + mv.x * 2, ws.pos.z + mv.z * 2);
      const slope = (h1 - h0) / 2;
      if (slope < MAX_SLOPE) {
        // 급한 내리막에서 거의 멈춘 듯 느려지지 않게 최저 1.2 km/h
        speed = ((Math.max(toblerKmh(slope), MIN_KMH) * 1000) / 3600) * sprint;
        const step = speed * st.timeScale * dt;
        const nx = ws.pos.x + mv.x * step;
        const nz = ws.pos.z + mv.z * step;
        // 건물에 막히면 벽을 따라 미끄러지도록 축별로 시도
        const probe = (x: number, z: number) => insideBuilding(tmpP.set(x, 0, z), 0.6, false);
        if (!probe(nx, nz)) {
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

    // 코스 진행도 (직접 조종 시 근처 코스 지점으로)
    if (!auto && ws.moving) {
      const n = nearestWindowed(model, ws.pos, ws.d);
      ws.d = n.d;
      offRoute.current = n.dist;
    } else if (auto) {
      offRoute.current = 0;
    }

    // 체크포인트: 순서대로, 반경 안에 들어오면
    const next = ws.lastCheckpoint + 1;
    if (next < checkpoints.length) {
      const c = cpPos[next];
      if ((c.x - ws.pos.x) ** 2 + (c.z - ws.pos.z) ** 2 < CHECKPOINT_RADIUS ** 2) {
        ws.lastCheckpoint = next;
        checkpointToast(next);
      }
    } else if (!finished.current && ws.d > model.total - 40) {
      finished.current = true;
      st.setPlaying(false);
      const r = data.features.route.stats;
      st.showToast({
        title: "완주! 아우론초 산장 도착",
        note: `${r.km.toFixed(1)} km · 누적 상승 ${r.ascent} m · 보행 시간 ${formatClock(ws.trekSeconds)} (실제 시간 환산, 휴식 제외). 수고하셨습니다!`,
      });
    }

    // 캐릭터
    const root = char.current.root;
    root.position.copy(ws.pos);
    root.rotation.y = ws.heading;
    const vis = speed * st.timeScale;
    phase.current += Math.min((vis / STRIDE) * Math.PI * 2, MAX_ANIM_HZ * Math.PI * 2) * dt;
    amount.current += ((ws.moving ? 1 : 0) - amount.current) * Math.min(1, dt * 8);
    char.current.pose(phase.current, amount.current);

    // 카메라 (followCamera.ts: 원신식 마우스 시점 + 완만한 자동 좌우 추적)
    follow.update(camera, {
      dt,
      pos: ws.pos,
      moving: ws.moving,
      moveYaw: ws.moving ? (auto ? routeAt(ws.d + 25).heading : ws.heading) : null,
      ground,
      blocked: (p) => insideBuilding(p, 0.4, true),
    });
    // 카메라가 너무 가까우면 캐릭터를 숨김 (원신처럼 시야 확보)
    root.visible = follow.camDist > 1.1;

    // HUD (5 Hz)
    hudTimer.current += dtRaw;
    if (hudTimer.current > 0.2) {
      hudTimer.current = 0;
      st.setHud({
        d: ws.d,
        y: ws.pos.y,
        trekSeconds: ws.trekSeconds,
        speedKmh: ws.speedKmh,
        manual: !auto,
        offRoute: offRoute.current,
      });
    }
  });

  if (mode !== "walk") return null;
  return <Character ref={char} />;
}
