"use client";
/* eslint-disable react-hooks/immutability -- R3F useFrame 루프에서 게임 상태·뼈대·three.js 객체를 직접 갱신 */
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import type { TerrainData } from "../lookdev/terrainData";
import { seeThrough } from "../lookdev/materials";
import { alive, ENEMIES, enemyById, guardsLeft, step, type Input, type Vec2 } from "./combat/combat";
import { levelProgress } from "./combat/progress";
import { pointsLeft, skillOf } from "./skills";
import { camBasis, camState, QUARTER, updateQuarterCamera } from "./camera/quarterCamera";
import { game, heightFn, makeEnv, pushFx } from "./game";
import { input, slotHeld, type BarSlot } from "./input";
import { useDodream } from "./store";
import { saveNow, tickAutosave } from "./save/autosave";

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmp = new THREE.Vector3();
const heroPos = new THREE.Vector3();

/** 화면 좌표 → 지면 (지형 높이를 따라 광선을 걸어가며 찾음: 지형 메시가 LOD 조각이라 직접 교차보다 싸고 정확) */
function groundHit(cam: THREE.Camera, x: number, y: number, height: (x: number, z: number) => number): Vec2 | null {
  ndc.set(x, y);
  ray.setFromCamera(ndc, cam);
  const o = ray.ray.origin;
  const d = ray.ray.direction;
  let prev = 0;
  for (let t = 1; t < 400; t += 1) {
    tmp.copy(o).addScaledVector(d, t);
    if (tmp.y <= height(tmp.x, tmp.z)) {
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
    if (ray.ray.distanceSqToPoint(tmp) < R * R && t < bt) {
      bt = t;
      best = e.id;
    }
  }
  return best;
}

export default function GameLoop({ data, touch }: { data: TerrainData; touch: boolean }) {
  const env = useMemo(() => game.env ?? makeEnv(data), [data]);
  const height = useMemo(() => heightFn(data), [data]);
  const timers = useMemo(() => ({ hud: 0, explore: 0 }), []);

  useFrame(({ camera }, rawDt) => {
    const w = game.world;
    if (!w) return;
    const dt = Math.min(rawDt, 1 / 20);
    const h = w.hero;
    game.camera = camera;
    const hud = useDodream.getState();

    if (input.zoom) {
      camState.dist = THREE.MathUtils.clamp(camState.dist * Math.exp(input.zoom * 0.0012), QUARTER.minDist, QUARTER.maxDist);
      input.zoom = 0;
    }

    // ---- 입력 → 전투 입력 (지도를 열어 둔 동안은 멈춤 없이 이동만 막음)
    const { fx, fz, rx, rz } = camBasis(camState.yaw);
    /** 화면 방향(x 오른쪽, y 아래) → 월드 방향 */
    const screenToWorld = (sx: number, sy: number) => ({ x: sx * rx - sy * fx, z: sx * rz - sy * fz });
    const j = screenToWorld(input.joy.x, input.joy.y);
    const jl = Math.hypot(j.x, j.z);
    const P = input.pointer;
    const shift = input.keys.has("shift");
    const inp: Input = { move: jl > 0.01 ? j : null, attack: input.attack || (shift && P.down) };
    inp.standStill = shift && P.down;
    if (input.toggleRun) {
      inp.toggleRun = true;
      input.toggleRun = false;
    }

    // 커서 지면 위치 (스킬·제자리 공격·회오리 때만 계산)
    let cursor: Vec2 | null | undefined;
    const cursorAt = () => (cursor === undefined ? (cursor = touch ? null : groundHit(camera, P.x, P.y, height)) : cursor);

    if (P.inside && !touch) game.hoverId = enemyHit(camera, P.x, P.y, height, false);
    else if (!P.down) game.hoverId = null;

    // 우클릭 = 단축 칸 0 (커서 쪽)
    if (P.rpressed) {
      P.rpressed = false;
      input.cast = { slot: 0, drag: null };
    }
    const bar = h.build.bar;
    /** 모바일 끌어 겨누기: 끈 방향·길이 → 지면 겨냥점 (점프·돌진·범위는 길이만큼 멀리, 나머지는 방향만) */
    const dragAim = (id: string, drag: { x: number; y: number }) => {
      const eff = skillOf(h.cls, id)?.effect;
      const v = screenToWorld(drag.x, drag.y);
      const len = Math.min(1, Math.hypot(drag.x, drag.y));
      const far = !eff ? 6 : eff.t === "leap" || eff.t === "dash" ? eff.max : (eff.t === "area" || eff.t === "zone") && eff.at === "target" ? eff.range ?? 12 : 0;
      const reach = far ? Math.max(2, far * len) : 6;
      const vl = Math.hypot(v.x, v.z) || 1;
      return { x: h.x + (v.x / vl) * reach, z: h.z + (v.z / vl) * reach };
    };
    if (input.cast) {
      const c = input.cast;
      input.cast = null;
      const id = bar[c.slot];
      if (!id) hud.say(`빈 칸입니다 — T(스킬창)에서 스킬을 넣어 주세요`, "warn");
      else {
        const isChannel = skillOf(h.cls, id)?.effect.t === "channel";
        if (isChannel) inp.channel = id;
        else inp.cast = id;
        if (c.drag && Math.hypot(c.drag.x, c.drag.y) > 0.15) inp.aim = dragAim(id, c.drag);
        else if (!touch) inp.aim = cursorAt();
      }
    }
    // 채널 스킬 유지: PC 는 키를 누르고 있는 동안 커서 쪽으로, 모바일은 버튼을 누른 채 끄는 쪽으로
    for (let k = 0; k < 5; k++) {
      const id = bar[k];
      if (!id || skillOf(h.cls, id)?.effect.t !== "channel") continue;
      const held = slotHeld(k as BarSlot);
      const hold = input.hold?.slot === k ? input.hold : null;
      if (!held && !hold) continue;
      inp.channel = id;
      if (hold && Math.hypot(hold.drag.x, hold.drag.y) > 0.15) inp.move = screenToWorld(hold.drag.x, hold.drag.y);
      else if (!touch) inp.aim = cursorAt();
    }
    if (inp.standStill) inp.aim = cursorAt();

    // 마우스·손가락: 누른 순간 적이면 겨누기, 땅이면 이동 / 누르고 있으면 계속 그쪽으로
    if (P.pressed && !shift) {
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
    } else if (P.down && !touch && !shift && h.targetId == null) {
      const g = groundHit(camera, P.x, P.y, height);
      if (g) inp.moveTo = g;
    }
    P.pressed = false;

    step(w, inp, game.env ?? env, dt);

    // ---- 사건 → 효과·알림
    let purifiedNow = 0;
    let important = false;
    for (const ev of w.events) {
      if (ev.type === "levelUp" || ev.type === "waypoint") important = true;
      if (ev.type === "purified") {
        purifiedNow++;
        pushFx({ type: "purify", x: ev.x, z: ev.z, at: w.time });
      } else if (ev.type === "hit") pushFx({ type: "hit", x: ev.x, z: ev.z, at: w.time, crit: ev.crit, dmg: ev.dmg });
      else if (ev.type === "impact") pushFx({ type: "impact", x: ev.x, z: ev.z, at: w.time, style: ev.style, radius: ev.radius, color: ev.color, rank: ev.rank, heading: ev.heading, arc: ev.arc, kind: ev.kind });
      else if (ev.type === "chain") pushFx({ type: "chain", x: ev.pts[0].x, z: ev.pts[0].z, at: w.time, pts: ev.pts, color: ev.color, rank: ev.rank });
      else if (ev.type === "cast") pushFx({ type: "cast", x: h.x, z: h.z, at: w.time, color: ev.color, rank: ev.rank });
      else if (ev.type === "heroHit") hud.set({ hurtAt: performance.now() });
      else if (ev.type === "levelUp") hud.say(`레벨 ${ev.level}! 스킬 포인트 +1 — T 스킬창에서 배우기·강화`, "good");
      else if (ev.type === "heroDown") hud.set({ dead: true, xpLost: ev.xpLost, mapOpen: false, skillsOpen: false, invOpen: false });
      else if (ev.type === "denied") hud.say(ev.reason, "warn");
      else if (ev.type === "waypoint") {
        const p = w.waypoints.find((q) => q.id === ev.id)!;
        pushFx({ type: "waypoint", x: p.x, z: p.z, at: w.time });
        hud.say(`거점 탈환! ${ev.name}에 웨이포인트를 세웠습니다 — 지도(M)에서 언제든 이동`, "good");
      } else if (ev.type === "travel") {
        camState.snapped = false;
        hud.set({ mapOpen: false });
      }
    }
    w.events.length = 0;
    // ---- 저장 (중요한 순간엔 바로, 그 밖엔 30초마다)
    tickAutosave(dt, purifiedNow);
    if (important) void saveNow();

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

    // ---- 지나온 곳 기록 (지도 안개)
    const last = game.explored[game.explored.length - 1];
    if (!last || Math.hypot(last.x - h.x, last.z - h.z) > 10) game.explored.push({ x: h.x, z: h.z });

    // ---- 화면 표시 (초당 10번)
    timers.hud -= dt;
    if (timers.hud <= 0) {
      timers.hud = 0.1;
      const lp = levelProgress(h.xp);
      const te = enemyById(w, game.hoverId) ?? enemyById(w, h.targetId);
      const purified = w.enemies.filter((e) => e.state === "purified" || e.state === "gone").length;
      const nextWp = w.waypoints.find((p) => !p.active);
      hud.set({
        hp: Math.ceil(h.hp),
        maxHp: h.maxHp,
        res: Math.floor(h.res),
        resMax: h.resMax,
        level: lp.level,
        xpInto: lp.into,
        xpNeed: lp.need,
        run: h.run,
        buffs: h.buffs.map((b) => ({ id: b.id, icon: b.icon, t: b.t, color: b.color })),
        cd: { ...h.cd },
        cdFull: { ...h.cdFull },
        bar: [...h.build.bar],
        points: pointsLeft(h.build, h.level),
        allies: w.allies.length,
        target: te && alive(te) ? { name: ENEMIES[te.kind].name, hp: te.hp, maxHp: te.maxHp, purifying: false } : te?.state === "purifying" ? { name: ENEMIES[te.kind].name, hp: 0, maxHp: te.maxHp, purifying: true } : null,
        purified,
        total: w.enemies.length,
        next: nextWp ? { name: nextWp.name, dist: Math.round(Math.hypot(nextWp.x - h.x, nextWp.z - h.z)), guards: guardsLeft(w, nextWp) } : null,
        waypointsOpen: w.waypoints.filter((p) => p.active).length,
        waypointsTotal: w.waypoints.length,
        sectionClear: w.waypoints.length > 0 && w.waypoints.every((p) => p.active),
      });
    }
  });
  return null;
}
