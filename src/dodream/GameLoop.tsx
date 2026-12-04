"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 게임 상태·카메라를 직접 갱신 */
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import type { TerrainData } from "../lookdev/terrainData";
import { seeThrough } from "../lookdev/materials";
import { alive, ENEMIES, enemyById, step, type Input } from "./combat/combat";
import { levelProgress } from "./combat/progress";
import { camBasis, camState, QUARTER, updateQuarterCamera } from "./camera/quarterCamera";
import { game, heightFn, makeEnv, pushFx } from "./game";
import { input } from "./input";
import { useDodream } from "./store";

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmp = new THREE.Vector3();
const heroPos = new THREE.Vector3();

/** 화면 좌표 → 지면 (지형 높이를 따라 광선을 걸어가며 찾음: 지형 메시가 LOD 조각이라 직접 교차보다 싸고 정확) */
function groundHit(cam: THREE.Camera, x: number, y: number, height: (x: number, z: number) => number) {
  ndc.set(x, y);
  ray.setFromCamera(ndc, cam);
  const o = ray.ray.origin;
  const d = ray.ray.direction;
  let prev = 0;
  for (let t = 1; t < 400; t += 1) {
    tmp.copy(o).addScaledVector(d, t);
    if (tmp.y <= height(tmp.x, tmp.z)) {
      // 이분법으로 다듬기
      let a = prev;
      let b = t;
      for (let k = 0; k < 8; k++) {
        const m = (a + b) / 2;
        tmp.copy(o).addScaledVector(d, m);
        if (tmp.y <= height(tmp.x, tmp.z)) b = m;
        else a = m;
      }
      tmp.copy(o).addScaledVector(d, b);
      return { x: tmp.x, z: tmp.z };
    }
    prev = t;
  }
  return null;
}

/** 화면 좌표에 있는 적 (몸통 중심 구에 광선이 가장 먼저 닿는 적) */
function enemyHit(cam: THREE.Camera, x: number, y: number, height: (x: number, z: number) => number, touch: boolean) {
  const w = game.world!;
  ndc.set(x, y);
  ray.setFromCamera(ndc, cam);
  const R = touch ? 1.5 : 1.0; // 손가락은 넉넉하게
  let best: number | null = null;
  let bt = Infinity;
  for (const e of w.enemies) {
    if (!alive(e)) continue;
    tmp.set(e.x, height(e.x, e.z) + 0.5, e.z);
    const t = tmp.clone().sub(ray.ray.origin).dot(ray.ray.direction);
    if (t < 0) continue;
    const dd = ray.ray.distanceSqToPoint(tmp);
    if (dd < R * R && t < bt) {
      bt = t;
      best = e.id;
    }
  }
  return best;
}

export default function GameLoop({ data, touch }: { data: TerrainData; touch: boolean }) {
  const env = useMemo(() => makeEnv(data), [data]);
  const height = useMemo(() => heightFn(data), [data]);
  const hudTimer = useMemo(() => ({ t: 0 }), []);

  useFrame(({ camera }, rawDt) => {
    const w = game.world;
    if (!w) return;
    const dt = Math.min(rawDt, 1 / 20);
    const h = w.hero;
    game.camera = camera;

    // ---- 카메라 돌리기·확대
    if (input.rotate) {
      camState.yawWant += (input.rotate * Math.PI) / 4;
      input.rotate = 0;
    }
    if (input.zoom) {
      camState.dist = THREE.MathUtils.clamp(camState.dist * Math.exp(input.zoom * 0.0012), QUARTER.minDist, QUARTER.maxDist);
      input.zoom = 0;
    }

    // ---- 입력 → 전투 입력
    const { fx, fz, rx, rz } = camBasis(camState.yaw);
    const K = input.keys;
    const ky = (K.has("w") || K.has("arrowup") ? 1 : 0) - (K.has("s") || K.has("arrowdown") ? 1 : 0);
    const kx = (K.has("d") || K.has("arrowright") ? 1 : 0) - (K.has("a") || K.has("arrowleft") ? 1 : 0);
    let mx = kx * rx + ky * fx + input.joy.x * rx - input.joy.y * fx;
    let mz = kx * rz + ky * fz + input.joy.x * rz - input.joy.y * fz;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) {
      mx /= ml;
      mz /= ml;
    }
    const inp: Input = { move: ml > 0.01 ? { x: mx, z: mz } : null, attack: input.attack || K.has(" ") || K.has("1") };

    // 마우스·손가락: 누른 순간 적이면 겨누기, 땅이면 이동 / 누르고 있으면 계속 그쪽으로
    const P = input.pointer;
    if (P.inside && !touch) game.hoverId = enemyHit(camera, P.x, P.y, height, false);
    else if (!P.down) game.hoverId = null;
    if (P.pressed) {
      P.pressed = false;
      const id = enemyHit(camera, P.x, P.y, height, touch);
      if (id != null) inp.target = id;
      else {
        const g = groundHit(camera, P.x, P.y, height);
        if (g) {
          inp.moveTo = g;
          pushFx({ type: "moveTo", x: g.x, z: g.z, at: w.time });
        }
      }
    } else if (P.down && !touch && h.targetId == null) {
      const g = groundHit(camera, P.x, P.y, height);
      if (g) inp.moveTo = g;
    }

    step(w, inp, env, dt);

    // ---- 사건 → 효과·알림
    const hud = useDodream.getState();
    for (const ev of w.events) {
      if (ev.type === "purified") pushFx({ type: "purify", x: ev.x, z: ev.z, at: w.time });
      else if (ev.type === "hit") pushFx({ type: "hit", x: ev.x, z: ev.z, at: w.time });
      else if (ev.type === "heroHit") hud.set({ hurtAt: performance.now() });
      else if (ev.type === "levelUp") hud.set({ toast: { text: `레벨 ${ev.level}! 체력이 모두 회복되었습니다`, at: performance.now() } });
      else if (ev.type === "heroDown") hud.set({ dead: true, xpLost: ev.xpLost });
    }
    w.events.length = 0;

    // ---- 카메라
    heroPos.set(h.x, height(h.x, h.z), h.z);
    updateQuarterCamera(camera, heroPos, height, dt);
    // 카메라와 캐릭터 사이를 가리는 나무·바위·산장은 점무늬로 비움 (본편 시야 가림 처리 재사용)
    seeThrough.uSeeOn.value = 1;
    seeThrough.uSeeTerrain.value = 0;
    seeThrough.uSeeMode.value = 0;
    seeThrough.uSeeR.value = 1.4;
    seeThrough.uSeeAhead.value = 0;
    seeThrough.uSeeTree.value = 3.4;
    seeThrough.uSeeA.value.copy(camera.position);
    seeThrough.uSeeB.value.set(heroPos.x, heroPos.y + 1.0, heroPos.z);

    // ---- 화면 표시 (초당 10번)
    hudTimer.t -= dt;
    if (hudTimer.t <= 0) {
      hudTimer.t = 0.1;
      const lp = levelProgress(h.xp);
      const te = enemyById(w, game.hoverId) ?? enemyById(w, h.targetId);
      const purified = w.enemies.filter((e) => e.state === "purified" || e.state === "gone").length;
      hud.set({
        hp: Math.ceil(h.hp),
        maxHp: h.maxHp,
        level: lp.level,
        xpInto: lp.into,
        xpNeed: lp.need,
        target: te && te.state !== "gone" && te.state !== "purified" ? { name: ENEMIES[te.kind].name, hp: te.hp, maxHp: te.maxHp, purifying: te.state === "purifying" } : null,
        purified,
        total: w.enemies.length,
        sectionClear: purified === w.enemies.length && w.enemies.length > 0,
      });
    }
  });
  return null;
}
