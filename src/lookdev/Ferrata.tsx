"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Ground } from "./ground";
import { makeFlatMaterial } from "./materials";

/**
 * 비아페라타 시설물: 쇠줄(와이어)과 고정 말뚝, 1차대전 터널(갤러리)과 입구, 작은 나무다리.
 * 자료(via-ferrata.de, ferrate365, bergsteigen.com): 파테르노 등반로에는 사다리가 없고(사다리는 동쪽 포르첼레 길),
 * 카모시오 → 파사포르토 하산길에 바위 턱과 작은 나무다리가 있다.
 * 위치는 모두 Ground 의 코스 단면(2 m 간격)에서 만든다.
 */
const POST_EVERY = 3; // 단면 3개(6 m)마다 말뚝
const CABLE_SIDE = 0.85; // 진행 방향 오른쪽으로 (m)
const CABLE_H = 1.05; // 발 높이 위 (m)
// 사다리를 둘 코스 구간 (코스 id → 거리 범위). 파테르노 루트에는 없음 — 다른 비아페라타를 추가할 때 사용
const LADDERS: Record<string, [number, number][]> = {};
// 작은 나무다리 (코스 id → 거리, 길이 m). 카모시오–파사포르토 사이 골짜기 (위치는 근사)
const BRIDGES: Record<string, [number, number][]> = { paterno: [[1480, 7]] };

function runs(ground: Ground, kind: number) {
  const out: number[][] = [];
  for (const s of ground.sections) {
    let cur: number[] = [];
    for (let i = s.start; i < s.end; i++) {
      if (ground.kind[i] === kind) cur.push(i);
      else if (cur.length) {
        out.push(cur);
        cur = [];
      }
    }
    if (cur.length) out.push(cur);
  }
  return out;
}

export default function Ferrata({ ground }: { ground: Ground }) {
  const meshes = useMemo(() => {
    const steel: THREE.BufferGeometry[] = [];
    const iron: THREE.BufferGeometry[] = [];
    const rock: THREE.BufferGeometry[] = [];
    const wood: THREE.BufferGeometry[] = [];
    const side = (i: number, o: number) => {
      const x = ground.cx[i] - ground.tz[i] * o;
      const z = ground.cz[i] + ground.tx[i] * o;
      return new THREE.Vector3(x, ground.height(x, z), z);
    };

    // ---- 쇠줄 + 말뚝 (비아페라타 구간. 터널 안은 쇠줄 없음) ----
    for (const run of runs(ground, 1)) {
      const inTunnel = false;
      const tops: THREE.Vector3[] = [];
      run.forEach((i, k) => {
        if (k % POST_EVERY !== 0 && k !== run.length - 1) return;
        const foot = side(i, CABLE_SIDE);
        if (inTunnel) foot.y = ground.bed[i];
        const top = foot.clone().setY(foot.y + CABLE_H);
        tops.push(top);
        const post = new THREE.CylinderGeometry(0.025, 0.025, CABLE_H + 0.2, 5).toNonIndexed();
        post.translate(foot.x, foot.y + (CABLE_H + 0.2) / 2 - 0.2, foot.z);
        iron.push(post);
      });
      if (tops.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(tops, false, "catmullrom", 0.1);
        steel.push(new THREE.TubeGeometry(curve, tops.length * 3, 0.018, 4, false).toNonIndexed());
      }
    }

    // ---- 사다리 (자료로 확인된 구간만) ----
    for (const sec of ground.sections) {
      for (const [d0, d1] of LADDERS[sec.id] ?? []) {
        for (let i = sec.start + Math.round(d0 / 2); i < Math.min(sec.end - 1, sec.start + Math.round(d1 / 2)); i++) {
          const j = i + 1;
          const a = new THREE.Vector3(ground.cx[i], ground.bed[i], ground.cz[i]);
          const b = new THREE.Vector3(ground.cx[j], ground.bed[j], ground.cz[j]);
          const dir = b.clone().sub(a);
          const len = dir.length();
          dir.normalize();
          const right = new THREE.Vector3(-ground.tz[i], 0, ground.tx[i]);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          for (const o of [-0.28, 0.28]) {
            const rail = new THREE.BoxGeometry(0.05, len, 0.05).toNonIndexed();
            rail.applyQuaternion(q);
            const c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(right, o);
            rail.translate(c.x, c.y, c.z);
            iron.push(rail);
          }
          for (let t = 0.15; t < len; t += 0.3) {
            const rung = new THREE.CylinderGeometry(0.018, 0.018, 0.56, 5).toNonIndexed();
            rung.rotateZ(Math.PI / 2);
            rung.rotateY(-Math.atan2(right.z, right.x));
            const c = a.clone().addScaledVector(dir, t);
            rung.translate(c.x, c.y, c.z);
            iron.push(rung);
          }
        }
      }
      // ---- 작은 나무다리 ----
      for (const [d, len] of BRIDGES[sec.id] ?? []) {
        const i = Math.min(sec.end - 1, sec.start + Math.round(d / 2));
        const yaw = Math.atan2(ground.tx[i], ground.tz[i]);
        const y = ground.bed[i];
        const deck = new THREE.BoxGeometry(0.9, 0.08, len).toNonIndexed();
        deck.rotateY(yaw);
        deck.translate(ground.cx[i], y + 0.05, ground.cz[i]);
        wood.push(deck);
        for (const o of [-0.45, 0.45]) {
          const rail = new THREE.BoxGeometry(0.05, 0.05, len).toNonIndexed();
          rail.translate(o, 0.9, 0);
          rail.rotateY(yaw);
          rail.translate(ground.cx[i], y, ground.cz[i]);
          wood.push(rail);
          for (const zz of [-len / 2 + 0.2, 0, len / 2 - 0.2]) {
            const post = new THREE.BoxGeometry(0.06, 0.9, 0.06).toNonIndexed();
            post.translate(o, 0.45, zz);
            post.rotateY(yaw);
            post.translate(ground.cx[i], y, ground.cz[i]);
            wood.push(post);
          }
        }
      }
    }

    // ---- 터널: 어두운 바위 관 + 입구 나무틀 ----
    for (const run of runs(ground, 2)) {
      const pts = run.map((i) => new THREE.Vector3(ground.cx[i], ground.bed[i] + 1.2, ground.cz[i]));
      if (pts.length < 2) continue;
      const curve = new THREE.CatmullRomCurve3(pts);
      rock.push(new THREE.TubeGeometry(curve, pts.length * 2, 1.7, 8, false).toNonIndexed());
      for (const end of [0, run.length - 1]) {
        const i = run[end];
        const frame = new THREE.TorusGeometry(1.6, 0.14, 5, 10, Math.PI).toNonIndexed();
        const yaw = Math.atan2(ground.tx[i], ground.tz[i]);
        frame.rotateY(yaw + Math.PI / 2);
        frame.translate(ground.cx[i], ground.bed[i] + 0.4, ground.cz[i]);
        wood.push(frame);
      }
    }

    const make = (gs: THREE.BufferGeometry[]) => {
      if (!gs.length) return null;
      const g = mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)));
      g.computeVertexNormals();
      return g;
    };
    const rockMat = makeFlatMaterial(0.2, 0.19, 0.18, "tunnel");
    rockMat.side = THREE.DoubleSide;
    return [
      { geo: make(steel), mat: makeFlatMaterial(0.62, 0.64, 0.66, "steel") },
      { geo: make(iron), mat: makeFlatMaterial(0.3, 0.3, 0.32, "iron") },
      { geo: make(rock), mat: rockMat },
      { geo: make(wood), mat: makeFlatMaterial(0.42, 0.3, 0.2, "tunnelwood") },
    ].filter((m) => m.geo);
  }, [ground]);

  return (
    <>
      {meshes.map((m, i) => (
        <mesh key={i} geometry={m.geo!} material={m.mat} castShadow />
      ))}
    </>
  );
}
