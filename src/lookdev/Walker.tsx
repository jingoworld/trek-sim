"use client";
/* eslint-disable react-hooks/immutability -- useFrame 루프에서 three.js 객체와 보행 상태를 직접 갱신하는 것은 의도된 패턴 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import Character, { type CharacterHandle } from "./Character";
import { GUIDE_NOTES } from "./guideNotes";
import { useLookDev } from "./store";
import { heightAt, type TerrainData } from "./terrainData";
import { buildRouteModel, formatClock, locate, nearestD, timeAt, toblerKmh, walkState } from "./walk";

const STRIDE = 1.5; // m, 한 걸음 주기
const MAX_ANIM_HZ = 2.4; // 배속이 커도 다리가 너무 빨리 돌지 않게
const MAX_SLOPE = 1.0;
const FOLLOW_PHI = THREE.MathUtils.degToRad(76); // 기본 카메라: 수평선 위 14° // 자유 보행 시 오를 수 있는 최대 경사 (45°)
const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

export default function Walker({ data }: { data: TerrainData }) {
  const mode = useLookDev((s) => s.mode);
  const restartToken = useLookDev((s) => s.restartToken);
  const resumeToken = useLookDev((s) => s.resumeToken);
  const model = useMemo(() => buildRouteModel(data.features.route), [data]);
  const checkpoints = data.features.route.checkpoints;
  const char = useRef<CharacterHandle>(null);
  const { camera, controls, gl } = useThree() as unknown as {
    camera: THREE.PerspectiveCamera;
    controls: OrbitControlsImpl | null;
    gl: THREE.WebGLRenderer;
  };
  const keys = useRef(new Set<string>());
  const manual = useRef(false);
  const phase = useRef(0);
  const amount = useRef(0);
  const hudTimer = useRef(0);
  const lastInteract = useRef(-1e9);
  const finished = useRef(false);
  const ground = (x: number, z: number) => heightAt(data.near.h, data.near.grid, x, z);

  const placeOnRoute = (d: number) => {
    const { i, t } = locate(model, d);
    const a = model.pts[i];
    const b = model.pts[Math.min(i + 1, model.pts.length - 1)];
    walkState.pos.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
    walkState.pos.y = ground(walkState.pos.x, walkState.pos.z);
    const ahead = locate(model, d + 10);
    const c = model.pts[Math.min(ahead.i + 1, model.pts.length - 1)];
    return Math.atan2(c.x - walkState.pos.x, c.z - walkState.pos.z);
  };

  const cameraBehind = () => {
    const p = walkState.pos;
    const h = walkState.heading;
    const target = new THREE.Vector3(p.x, p.y + 1.4, p.z);
    camera.position.set(p.x - Math.sin(h) * 20, p.y + 5, p.z - Math.cos(h) * 20);
    pushOutOfBuildings(camera.position, target);
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
  };

  const checkpointToast = (i: number) => {
    const c = checkpoints[i];
    const g = GUIDE_NOTES[c.name];
    useLookDev.getState().showToast({ title: g?.title ?? c.name, note: g?.note ?? "" });
  };

  // 처음 시작 / 처음부터
  useEffect(() => {
    if (mode !== "walk") return;
    walkState.d = 0;
    walkState.trekSeconds = 0;
    walkState.lastCheckpoint = 0;
    manual.current = false;
    finished.current = false;
    walkState.heading = placeOnRoute(0);
    cameraBehind();
    checkpointToast(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, restartToken]);

  // 코스로 복귀: 가장 가까운 코스 지점으로
  useEffect(() => {
    if (mode !== "walk" || resumeToken === 0) return;
    const { d } = nearestD(model, walkState.pos);
    const before = walkState.pos.clone();
    walkState.d = d;
    walkState.trekSeconds = Math.max(walkState.trekSeconds, timeAt(model, d));
    manual.current = false;
    walkState.heading = placeOnRoute(d);
    const delta = walkState.pos.clone().sub(before);
    camera.position.add(delta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeToken]);

  // 키보드
  useEffect(() => {
    if (mode !== "walk") return;
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        const s = useLookDev.getState();
        s.setPlaying(!s.playing);
        return;
      }
      if (MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        keys.current.add(e.code);
        manual.current = true;
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    const k = keys.current;
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      k.clear();
    };
  }, [mode]);

  // 사용자가 카메라를 돌리는 동안은 자동 추적을 멈춤
  useEffect(() => {
    if (!controls) return;
    const mark = () => (lastInteract.current = performance.now());
    controls.addEventListener("start", mark);
    gl.domElement.addEventListener("wheel", mark, { passive: true });
    return () => {
      controls.removeEventListener("start", mark);
      gl.domElement.removeEventListener("wheel", mark);
    };
  }, [controls, gl]);

  const sph = useMemo(() => new THREE.Spherical(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const buildings = data.features.buildings;
  /** 카메라가 건물 상자 안이면 캐릭터 쪽으로 당겨서 밖으로 뺀다 */
  const pushOutOfBuildings = (cam: THREE.Vector3, target: THREE.Vector3) => {
    const inside = (p: THREE.Vector3) => {
      for (const b of buildings) {
        const dx = p.x - b.x;
        const dz = p.z - b.z;
        if (dx * dx + dz * dz > (b.length + 4) ** 2) continue;
        const c = Math.cos(b.angle);
        const sn = Math.sin(b.angle);
        const u = dx * c + dz * sn;
        const v = -dx * sn + dz * c;
        if (Math.abs(u) < b.length / 2 + 1.5 && Math.abs(v) < b.width / 2 + 1.5 && p.y < b.y + b.height + b.width * 0.4 + 1.5)
          return true;
      }
      return false;
    };
    for (let i = 0; i < 24 && inside(cam); i++) cam.lerp(target, 0.12);
  };
  const fwd = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const mv = useMemo(() => new THREE.Vector3(), []);
  const prev = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dtRaw) => {
    if (mode !== "walk" || !char.current) return;
    const dt = Math.min(dtRaw, 0.1);
    const st = useLookDev.getState();
    const ws = walkState;
    prev.copy(ws.pos);
    let speed = 0; // 실제 보행 속도 m/s

    const k = keys.current;
    const ax = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const az = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);

    if (manual.current) {
      if (ax || az) {
        camera.getWorldDirection(fwd);
        fwd.y = 0;
        fwd.normalize();
        right.set(-fwd.z, 0, fwd.x);
        mv.set(0, 0, 0).addScaledVector(fwd, az).addScaledVector(right, ax).normalize();
        const h0 = ground(ws.pos.x, ws.pos.z);
        const h1 = ground(ws.pos.x + mv.x * 2, ws.pos.z + mv.z * 2);
        const slope = (h1 - h0) / 2;
        if (slope < MAX_SLOPE) {
          speed = (toblerKmh(slope) * 1000) / 3600;
          const step = speed * st.timeScale * dt;
          ws.pos.x += mv.x * step;
          ws.pos.z += mv.z * step;
          ws.pos.y = ground(ws.pos.x, ws.pos.z);
          ws.trekSeconds += dt * st.timeScale;
        }
        const target = Math.atan2(mv.x, mv.z);
        ws.heading += (((target - ws.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 10);
      }
    } else if (st.playing && ws.d < model.total) {
      const { i } = locate(model, ws.d);
      const j = Math.min(i + 1, model.pts.length - 1);
      const seg = model.cum[j] - model.cum[i];
      const segT = model.time[j] - model.time[i];
      speed = segT > 0 ? seg / segT : 1.2;
      ws.d = Math.min(model.total, ws.d + speed * st.timeScale * dt);
      const target = placeOnRoute(ws.d);
      ws.heading += (((target - ws.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 4);
      ws.trekSeconds = timeAt(model, ws.d);

      // 체크포인트 도착
      for (let c = ws.lastCheckpoint + 1; c < checkpoints.length; c++) {
        if (ws.d >= checkpoints[c].d) {
          ws.lastCheckpoint = c;
          checkpointToast(c);
        }
      }
      if (ws.d >= model.total - 0.5 && !finished.current) {
        finished.current = true;
        st.setPlaying(false);
        const r = data.features.route.stats;
        st.showToast({
          title: "완주! 아우론초 산장 도착",
          note: `${r.km.toFixed(1)} km · 누적 상승 ${r.ascent} m · 보행 시간 ${formatClock(ws.trekSeconds)} (휴식 제외). 수고하셨습니다!`,
        });
      }
    }
    ws.moving = speed > 0;
    ws.speedKmh = speed * 3.6;

    // 캐릭터
    const root = char.current.root;
    root.position.copy(ws.pos);
    root.rotation.y = ws.heading;
    const vis = speed * st.timeScale;
    phase.current += Math.min((vis / STRIDE) * Math.PI * 2, MAX_ANIM_HZ * Math.PI * 2) * dt;
    amount.current += ((ws.moving ? 1 : 0) - amount.current) * Math.min(1, dt * 6);
    char.current.pose(phase.current, amount.current);

    // 카메라 따라가기: 이동량만큼 함께 옮겨서 사용자가 돌려놓은 각도를 유지
    if (controls) {
      const delta = mv.copy(ws.pos).sub(prev);
      camera.position.add(delta);
      controls.target.set(ws.pos.x, ws.pos.y + 1.4, ws.pos.z);
      // 잠시 조작이 없으면 천천히 캐릭터 뒤, 기본 높이·거리로 돌아감
      if (ws.moving && performance.now() - lastInteract.current > 2500) {
        const off = sph.setFromVector3(camera.position.clone().sub(controls.target));
        const want = ws.heading + Math.PI;
        const diff = ((want - off.theta + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const k = Math.min(1, dt * 0.8);
        off.theta += diff * k;
        off.phi += (FOLLOW_PHI - off.phi) * k;
        off.radius += (THREE.MathUtils.clamp(off.radius, 10, 60) - off.radius) * k;
        camera.position.copy(controls.target).add(tmp.setFromSpherical(off));
      }
      // 지형·건물 안으로 들어가지 않게
      const gy = ground(camera.position.x, camera.position.z) + 1.5;
      if (camera.position.y < gy) camera.position.y = gy;
      pushOutOfBuildings(camera.position, controls.target);
      controls.update();
    }

    // HUD (5 Hz)
    hudTimer.current += dtRaw;
    if (hudTimer.current > 0.2) {
      hudTimer.current = 0;
      const off = manual.current ? nearestD(model, ws.pos).dist : 0;
      st.setHud({
        d: manual.current ? nearestD(model, ws.pos).d : ws.d,
        y: ws.pos.y,
        trekSeconds: ws.trekSeconds,
        speedKmh: ws.speedKmh,
        manual: manual.current,
        offRoute: off,
      });
    }
  });

  if (mode !== "walk") return null;
  return <Character ref={char} />;
}
