"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ENEMIES, alive } from "../combat/combat";
import { game, type Fx } from "../game";
import { CLASS_SKILLS, skillOf, type Effect } from "../skills";
import { digitAtlas, digitMaterial, glyphGeometry, plusGeometry, starGeometry, streakGeometry, swirlGeometry } from "./geom";
import { ParticlePool } from "./particles";

/**
 * 스킬 연출 2 — SkillFx(고리·베기·빛기둥·투사체 몸통·동료)에 덧붙이는 효과.
 *
 * | 효과 종류 | 더한 것 |
 * |---|---|
 * | 시전 | 발밑 마법진(돌아감) + 손끝 번쩍 |
 * | 근접 | 베기 끝을 따라 튀는 불꽃, 맞은 적마다 파편 |
 * | 투사체 | 꼬리 빛줄기 + 둘레 광채, 맞으면 파편 / 폭발 = 섬광 원판 + 충격파 + 잔해 |
 * | 범위 | 예고 원(점점 차오름) → 섬광 원판 + 잔해·먼지 / 기절 = 머리 위 도는 별, 느려짐 = 발밑 서리 고리, 지속 피해 = 불씨 |
 * | 장판 | 돌아가는 소용돌이 무늬 + 보글보글 기포 |
 * | 점프 | 날아가는 동안 흙먼지 꼬리, 착지 = 패인 자국 + 먼지 고리 |
 * | 돌진 | 잔상(색 실루엣) + 흙먼지 |
 * | 번개 사슬 | 두꺼운 지그재그 번개(색 + 흰 심지), 맞은 자리 불꽃 |
 * | 강화 | 발밑 두 번째 마법진 + 둘레로 떠오르는 빛 알갱이 / 회복 = 떠오르는 초록 + |
 * | 채널(회오리) | 몸 둘레를 도는 소용돌이 |
 * | 동료 부르기 | 나타날 때 연기 |
 * | 피해 숫자 | 떠오르는 숫자, 치명타는 크고 노랗게 + "!" |
 *
 * 그리기 호출: 파티클 4 + 꼬리 2 + 번개 1 + 잔상 1 + 별 1 + 서리 1 + 숫자 1 = 인스턴스 11번, 나머지는 보일 때만 그리는 작은 풀.
 */
const MAXP = 64;
const MAX_BOLT = 240;
const MAX_GHOST = 14;
const MAX_STAR = 72;
const MAX_FROST = 32;
const MAX_NUM = 40;
const MAX_GLYPH_CH = 6;
const TELE_POOL = 8;
const FLASH_POOL = 6;
const CRATER_POOL = 4;
const CAST_POOL = 4;
const SWIRL_POOL = 8;

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const zAxis = new THREE.Vector3(0, 0, 1);
const col = new THREE.Color();
const col2 = new THREE.Color();
const WHITE = new THREE.Color("#ffffff");
const DUST = new THREE.Color("#d8c8a8");
const SMOKE = new THREE.Color("#ecebe6");
const FROST = new THREE.Color("#9fd8ff");
const EMBER = new THREE.Color("#ff8a3a");
const HEAL = new THREE.Color("#7fe8a0");
const CRIT = new THREE.Color("#ffd040");

const additive = (c = "#ffffff") =>
  new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
const additiveInst = () => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });

/** 효과 종류 (기본 공격 / 스킬) */
function effectOf(cls: keyof typeof CLASS_SKILLS, id: string): Effect | undefined {
  return id === "basic" ? CLASS_SKILLS[cls].basic.effect : skillOf(cls, id)?.effect;
}

/** 떠오르는 숫자 하나 */
interface Num {
  x: number;
  y: number;
  z: number;
  at: number;
  val: number;
  crit: boolean;
  on: boolean;
}
/** 돌진 잔상 */
interface Ghost {
  x: number;
  y: number;
  z: number;
  heading: number;
  at: number;
  r: number;
  g: number;
  b: number;
}

export default function SkillFxPlus({ height }: { height: (x: number, z: number) => number }) {
  const res = useMemo(() => {
    const tex = digitAtlas();
    const glyph = glyphGeometry();
    const numGeo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(0.62, 0.78);
    numGeo.index = plane.index;
    numGeo.setAttribute("position", plane.getAttribute("position"));
    numGeo.setAttribute("uv", plane.getAttribute("uv"));
    const aDigit = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NUM * MAX_GLYPH_CH), 1);
    const aOff = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NUM * MAX_GLYPH_CH), 1);
    const aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NUM * MAX_GLYPH_CH * 4), 4);
    numGeo.setAttribute("aDigit", aDigit);
    numGeo.setAttribute("aOff", aOff);
    numGeo.setAttribute("aCol", aCol);
    return {
      tex,
      glyph,
      ring: new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2),
      thinRing: new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2),
      disc: new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
      swirl: swirlGeometry(),
      // 파티클 모양
      puff: new THREE.IcosahedronGeometry(0.34, 0),
      chunk: new THREE.DodecahedronGeometry(0.13, 0),
      mote: new THREE.OctahedronGeometry(0.09, 0),
      plus: plusGeometry().scale(0.22, 0.22, 0.22),
      star: starGeometry().scale(0.12, 0.12, 0.12),
      streak: streakGeometry(),
      glow: new THREE.IcosahedronGeometry(0.5, 1),
      bolt: new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
      ghost: new THREE.CapsuleGeometry(0.26, 0.8, 3, 8).translate(0, 0.75, 0),
      handFlash: new THREE.IcosahedronGeometry(0.22, 1),
      numGeo,
      aDigit,
      aOff,
      aCol,
      numMat: digitMaterial(tex),
      puffMat: new THREE.MeshToonMaterial({ color: "#ffffff" }),
      chunkMat: new THREE.MeshToonMaterial({ color: "#ffffff" }),
      starMat: new THREE.MeshBasicMaterial({ color: "#ffe066", toneMapped: false }),
      instAdd: () => additiveInst(),
      teleRing: Array.from({ length: TELE_POOL }, () => additive()),
      teleFill: Array.from({ length: TELE_POOL }, () => additive()),
      flash: Array.from({ length: FLASH_POOL }, () => additive()),
      crater: Array.from({ length: CRATER_POOL }, () => new THREE.MeshBasicMaterial({ color: "#3a2e24", transparent: true, depthWrite: false, toneMapped: false })),
      castGlyph: Array.from({ length: CAST_POOL }, () => additive()),
      castHand: Array.from({ length: CAST_POOL }, () => additive()),
      swirlMat: Array.from({ length: SWIRL_POOL }, () => additive()),
      buffGlyphMat: additive(),
      chanMat: additive(),
    };
  }, []);
  const mats = useMemo(
    () => ({ mote: res.instAdd(), plus: res.instAdd(), streak: res.instAdd(), glow: res.instAdd(), bolt: res.instAdd(), ghost: res.instAdd(), frost: res.instAdd() }),
    [res],
  );
  useEffect(
    () => () => {
      res.tex.dispose();
    },
    [res],
  );

  const pools = useMemo(() => ({ puff: new ParticlePool(180), chunk: new ParticlePool(140), mote: new ParticlePool(260), plus: new ParticlePool(80) }), []);
  const state = useMemo(
    () => ({
      seen: new WeakSet<Fx>(),
      allySeen: new Set<number>(),
      teleTotal: new WeakMap<object, number>(),
      nums: Array.from({ length: MAX_NUM }, (): Num => ({ x: 0, y: 0, z: 0, at: -9, val: 0, crit: false, on: false })),
      numHead: 0,
      ghosts: Array.from({ length: MAX_GHOST }, (): Ghost => ({ x: 0, y: 0, z: 0, heading: 0, at: -9, r: 0, g: 0, b: 0 })),
      ghostHead: 0,
      lastTrail: 0,
      lastT: -1,
      acc: { buff: 0, hot: 0, zone: 0, dot: 0, chan: 0 },
    }),
    [],
  );

  const im = useRef<Record<string, THREE.InstancedMesh | null>>({});
  const tele = useRef<{ ring: THREE.Mesh; fill: THREE.Mesh }[]>([]);
  const flashes = useRef<THREE.Mesh[]>([]);
  const craters = useRef<THREE.Mesh[]>([]);
  const casts = useRef<{ glyph: THREE.Mesh; hand: THREE.Mesh }[]>([]);
  const swirls = useRef<THREE.Mesh[]>([]);
  const buffGlyph = useRef<THREE.Mesh>(null);
  const chanSwirl = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const w = game.world;
    if (!w) return;
    const now = w.time;
    const dt = state.lastT < 0 ? 0 : Math.min(0.05, Math.max(0, now - state.lastT));
    state.lastT = now;
    const h = w.hero;
    const hy = height(h.x, h.z);
    const rnd = Math.random;
    const P = pools;

    // ---------------------------------------------------------------- 새로 생긴 효과 → 파티클 한 번 뿌리기
    for (const f of game.fx) {
      if (state.seen.has(f)) continue;
      state.seen.add(f);
      const y = height(f.x, f.z);
      const c = col.set(f.color ?? "#ffffff");
      const rank = f.rank ?? 1;
      if (f.type === "hit") {
        // 맞은 자리 파편 + 피해 숫자
        const n = f.crit ? 9 : 5;
        for (let k = 0; k < n; k++) {
          const a = rnd() * Math.PI * 2;
          const v = 2.5 + rnd() * 3;
          P.mote.emit(f.x, y + 0.7, f.z, Math.sin(a) * v, 1.5 + rnd() * 3, Math.cos(a) * v, 0.3 + rnd() * 0.2, f.crit ? 1.6 : 1.1, f.crit ? CRIT : WHITE, 9, 2, 0);
        }
        if (f.dmg && f.dmg >= 1) {
          const N = state.nums[state.numHead];
          state.numHead = (state.numHead + 1) % MAX_NUM;
          N.x = f.x + (rnd() - 0.5) * 0.5;
          N.y = y + 1.2;
          N.z = f.z + (rnd() - 0.5) * 0.5;
          N.at = now;
          N.val = Math.round(f.dmg);
          N.crit = !!f.crit;
          N.on = true;
        }
      } else if (f.type === "impact") {
        const R = f.radius ?? 2;
        switch (f.kind) {
          case "melee": {
            // 베기 끝을 따라 튀는 불꽃
            const hd = f.heading ?? 0;
            const arc = ((f.arc ?? 60) * Math.PI) / 180;
            const n = 6 + rank * 3;
            for (let k = 0; k < n; k++) {
              const a = hd + (k / (n - 1) - 0.5) * 2 * Math.min(arc, 2.9);
              const px = f.x + Math.sin(a) * R * 0.9;
              const pz = f.z + Math.cos(a) * R * 0.9;
              P.mote.emit(px, y + 0.9, pz, Math.sin(a) * 4, 1 + rnd() * 2, Math.cos(a) * 4, 0.35, 1.3, k % 3 ? c : WHITE, 4, 3, 0);
            }
            break;
          }
          case "area":
          case "explode":
          case "leap": {
            // 섬광 원판 + 잔해 + 먼지 고리 (+ 착지는 패인 자국)
            const nChunk = Math.round((f.kind === "explode" ? 6 : 8) + rank * 4 + Math.min(10, R * 1.5));
            for (let k = 0; k < nChunk; k++) {
              const a = rnd() * Math.PI * 2;
              const v = (2 + rnd() * 4) * Math.min(2, 0.5 + R * 0.25);
              col2.copy(k % 2 ? c : DUST).multiplyScalar(k % 2 ? 0.85 : 0.75);
              P.chunk.emit(f.x + Math.sin(a) * R * 0.3, y + 0.3, f.z + Math.cos(a) * R * 0.3, Math.sin(a) * v, 4 + rnd() * 5, Math.cos(a) * v, 1.1 + rnd() * 0.4, 0.8 + rnd() * 0.8, col2, 14, 0.5, 0);
            }
            const nPuff = Math.round((f.kind === "explode" ? 3 : 5) + R * 2);
            for (let k = 0; k < nPuff; k++) {
              const a = (k / nPuff) * Math.PI * 2 + rnd() * 0.3;
              const v = 2 + R * 0.9;
              P.puff.emit(f.x + Math.sin(a) * R * 0.4, y + 0.25, f.z + Math.cos(a) * R * 0.4, Math.sin(a) * v, 0.6 + rnd() * 0.6, Math.cos(a) * v, 0.8 + rnd() * 0.4, (f.kind === "explode" ? 0.5 : 0.7) + R * 0.12, f.kind === "leap" ? DUST : SMOKE, 0, 2.6, 1);
            }
            for (let k = 0; k < 6 + rank * 4; k++) {
              const a = rnd() * Math.PI * 2;
              const r = rnd() * R * 0.8;
              P.mote.emit(f.x + Math.sin(a) * r, y + 0.2, f.z + Math.cos(a) * r, 0, 3 + rnd() * 4, 0, 0.6 + rnd() * 0.4, 1.4, c, -1, 1.5, 0);
            }
            break;
          }
          case "dash": {
            for (let k = 0; k < 10; k++) {
              const a = rnd() * Math.PI * 2;
              P.puff.emit(f.x, y + 0.2, f.z, Math.sin(a) * 3, 0.5, Math.cos(a) * 3, 0.6, 0.8, DUST, 0, 3, 1);
            }
            break;
          }
          case "buff": {
            for (let k = 0; k < 18 + rank * 6; k++) {
              const a = rnd() * Math.PI * 2;
              const r = 0.4 + rnd() * 1.1;
              P.mote.emit(f.x + Math.sin(a) * r, y + 0.1, f.z + Math.cos(a) * r, Math.sin(a) * 0.6, 2.5 + rnd() * 3, Math.cos(a) * 0.6, 0.9 + rnd() * 0.5, 1.6, k % 4 ? c : WHITE, -0.5, 1.2, 0);
            }
            break;
          }
          case "heal": {
            for (let k = 0; k < 10 + rank * 4; k++) {
              const a = rnd() * Math.PI * 2;
              const r = 0.3 + rnd() * 0.9;
              P.plus.emit(f.x + Math.sin(a) * r, y + 0.3 + rnd() * 0.8, f.z + Math.cos(a) * r, 0, 1.6 + rnd() * 1.2, 0, 1.0 + rnd() * 0.4, 1 + rnd() * 0.6, HEAL, 0, 1, 2);
            }
            break;
          }
          case "summon": {
            for (let k = 0; k < 10; k++) {
              const a = rnd() * Math.PI * 2;
              P.mote.emit(f.x, y + 0.6, f.z, Math.sin(a) * 3, 2 + rnd() * 2, Math.cos(a) * 3, 0.5, 1.3, c, 3, 2, 0);
            }
            break;
          }
          case "proj": {
            for (let k = 0; k < 6 + rank * 2; k++) {
              const a = rnd() * Math.PI * 2;
              P.mote.emit(f.x, y + 1.1, f.z, Math.sin(a) * 3.5, (rnd() - 0.3) * 4, Math.cos(a) * 3.5, 0.3, 1.2, k % 2 ? c : WHITE, 6, 3, 0);
            }
            break;
          }
        }
      } else if (f.type === "chain" && f.pts) {
        for (const p of f.pts.slice(1)) {
          const py = height(p.x, p.z);
          for (let k = 0; k < 6; k++) {
            const a = rnd() * Math.PI * 2;
            P.mote.emit(p.x, py + 0.9, p.z, Math.sin(a) * 3, rnd() * 3, Math.cos(a) * 3, 0.3, 1.2, k % 2 ? c : WHITE, 4, 3, 0);
          }
        }
      }
    }

    // ---------------------------------------------------------------- 동료가 나타날 때 연기
    for (const a of w.allies) {
      if (state.allySeen.has(a.id)) continue;
      state.allySeen.add(a.id);
      const ay = height(a.x, a.z);
      for (let k = 0; k < 9; k++) {
        const ang = rnd() * Math.PI * 2;
        P.puff.emit(a.x + Math.sin(ang) * 0.3, ay + 0.3 + rnd() * 0.8, a.z + Math.cos(ang) * 0.3, Math.sin(ang) * 1.6, 0.8 + rnd(), Math.cos(ang) * 1.6, 0.7 + rnd() * 0.3, 0.9, SMOKE, 0, 2.5, 1);
      }
    }
    if (state.allySeen.size > 200) state.allySeen.clear();

    // ---------------------------------------------------------------- 동작 중: 점프 먼지 꼬리 · 돌진 잔상
    const act = h.action;
    const eff = act ? effectOf(h.cls, act.id) : undefined;
    if (act && eff && (eff.t === "leap" || eff.t === "dash") && now - state.lastTrail > (eff.t === "dash" ? 0.035 : 0.045)) {
      state.lastTrail = now;
      if (eff.t === "dash") {
        const G = state.ghosts[state.ghostHead];
        state.ghostHead = (state.ghostHead + 1) % MAX_GHOST;
        col.set(act.color);
        G.x = h.x;
        G.y = hy;
        G.z = h.z;
        G.heading = h.heading;
        G.at = now;
        G.r = col.r;
        G.g = col.g;
        G.b = col.b;
      }
      P.puff.emit(h.x + (rnd() - 0.5) * 0.4, hy + 0.15, h.z + (rnd() - 0.5) * 0.4, (rnd() - 0.5), 0.5 + rnd() * 0.5, (rnd() - 0.5), 0.55, 0.6 + rnd() * 0.3, DUST, 0, 2, 1);
    }

    // ---------------------------------------------------------------- 계속 뿌리는 것 (강화·지속 회복·장판·불씨·채널)
    const acc = state.acc;
    if (h.buffs.length && !h.dead) {
      acc.buff += dt * 14;
      const b = h.buffs[h.buffs.length - 1];
      col.set(b.color);
      while (acc.buff >= 1) {
        acc.buff--;
        const a = rnd() * Math.PI * 2;
        P.mote.emit(h.x + Math.sin(a) * 0.9, hy + 0.1, h.z + Math.cos(a) * 0.9, 0, 1.6 + rnd() * 1.4, 0, 0.9, 1.1, col, -0.3, 0.5, 0);
      }
    } else acc.buff = 0;
    if (h.hot.length && !h.dead) {
      acc.hot += dt * 5;
      while (acc.hot >= 1) {
        acc.hot--;
        const a = rnd() * Math.PI * 2;
        P.plus.emit(h.x + Math.sin(a) * 0.6, hy + 0.6 + rnd() * 0.8, h.z + Math.cos(a) * 0.6, 0, 1.2, 0, 1.0, 0.9, HEAL, 0, 1, 2);
      }
    } else acc.hot = 0;
    for (const z of w.zones) {
      acc.zone += dt * (2 + z.radius * 2.5);
      col.set(z.color);
      const zy = height(z.x, z.z);
      while (acc.zone >= 1) {
        acc.zone--;
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * z.radius * 0.9;
        P.mote.emit(z.x + Math.sin(a) * r, zy + 0.1, z.z + Math.cos(a) * r, 0, 1 + rnd() * 1.5, 0, 0.7 + rnd() * 0.5, 1.4 + rnd(), col, -0.2, 0.8, 1);
      }
    }
    if (h.channel && !h.dead) {
      const cd = effectOf(h.cls, h.channel);
      const rad = cd && cd.t === "channel" ? cd.radius : 3;
      const sd = skillOf(h.cls, h.channel);
      col.set(sd?.color ?? "#ffffff");
      acc.chan += dt * 30;
      while (acc.chan >= 1) {
        acc.chan--;
        const a = rnd() * Math.PI * 2;
        const tan = a + Math.PI / 2;
        P.mote.emit(h.x + Math.sin(a) * rad * 0.85, hy + 0.4 + rnd() * 0.8, h.z + Math.cos(a) * rad * 0.85, Math.sin(tan) * 7, 0.5, Math.cos(tan) * 7, 0.3, 1.3, col, 0, 2, 0);
      }
    } else acc.chan = 0;

    // ---------------------------------------------------------------- 상태 이상 (별·서리·불씨)
    const SI = im.current.star;
    const FI = im.current.frost;
    let ns = 0;
    let nf = 0;
    acc.dot += dt * 8;
    const dotEmit = Math.floor(acc.dot);
    acc.dot -= dotEmit;
    for (const e of w.enemies) {
      if (!alive(e)) continue;
      const er = ENEMIES[e.kind].radius;
      const ey = height(e.x, e.z);
      if (e.stun > 0 && SI) {
        for (let k = 0; k < 3 && ns < MAX_STAR; k++) {
          const a = now * 4 + (k / 3) * Math.PI * 2 + e.id;
          e3.set(0.3, now * 3 + k, 0);
          q.setFromEuler(e3);
          m4.compose(p3.set(e.x + Math.sin(a) * er * 0.9, ey + er * 2 + 0.55 + Math.sin(now * 6 + k) * 0.05, e.z + Math.cos(a) * er * 0.9), q, s3.setScalar(1));
          SI.setMatrixAt(ns++, m4);
        }
      }
      if (e.slowT > 0 && e.slow > 0 && FI && nf < MAX_FROST) {
        e3.set(0, now * 0.8 + e.id, 0);
        q.setFromEuler(e3);
        m4.compose(p3.set(e.x, ey + 0.05, e.z), q, s3.setScalar(er * 1.8 + 0.25));
        FI.setMatrixAt(nf, m4);
        FI.setColorAt(nf, col.copy(FROST).multiplyScalar(0.55 + 0.25 * Math.sin(now * 5 + e.id)));
        nf++;
      }
      if (e.dotT > 0 && e.dot > 0) {
        for (let k = 0; k < dotEmit; k++) {
          P.mote.emit(e.x + (rnd() - 0.5) * er * 1.6, ey + 0.2 + rnd() * er * 2, e.z + (rnd() - 0.5) * er * 1.6, 0, 1.2 + rnd(), 0, 0.5, 1, EMBER, -0.5, 1, 0);
        }
      }
    }
    if (SI) {
      SI.count = ns;
      SI.instanceMatrix.needsUpdate = true;
    }
    if (FI) {
      FI.count = nf;
      FI.instanceMatrix.needsUpdate = true;
      if (FI.instanceColor) FI.instanceColor.needsUpdate = true;
    }

    // ---------------------------------------------------------------- 파티클 갱신
    P.puff.update(dt, im.current.puff, false, 1.5);
    P.chunk.update(dt, im.current.chunk, false, 9, height);
    P.mote.update(dt, im.current.mote, true, 6);
    P.plus.update(dt, im.current.plus, true, 0);

    // ---------------------------------------------------------------- 투사체 꼬리·광채
    const ST = im.current.streak;
    const GL = im.current.glow;
    if (ST && GL) {
      let n = 0;
      for (const p of w.projectiles) {
        if (n >= MAXP) break;
        const py = height(p.x, p.z) + 1.1;
        const len = Math.min(2.6, 0.9 + p.speed * 0.06) * (1 + (p.rank - 1) * 0.2);
        const wid = (p.shape === "ball" ? 0.36 : 0.26) * (1 + (p.rank - 1) * 0.2) * (p.ally ? 0.7 : 1);
        q.setFromUnitVectors(zAxis, v3.set(p.dx, 0, p.dz).normalize());
        m4.compose(p3.set(p.x, py, p.z), q, s3.set(wid, wid, len));
        ST.setMatrixAt(n, m4);
        ST.setColorAt(n, col.set(p.color).multiplyScalar(p.ally ? 0.35 : 0.6));
        m4.compose(p3, q, s3.setScalar(0.75 + (p.rank - 1) * 0.2 + Math.sin(now * 20 + p.id) * 0.06));
        GL.setMatrixAt(n, m4);
        GL.setColorAt(n, col.set(p.color).multiplyScalar(p.ally ? 0.15 : 0.3));
        n++;
      }
      ST.count = GL.count = n;
      ST.instanceMatrix.needsUpdate = GL.instanceMatrix.needsUpdate = true;
      if (ST.instanceColor) ST.instanceColor.needsUpdate = true;
      if (GL.instanceColor) GL.instanceColor.needsUpdate = true;
    }

    // ---------------------------------------------------------------- 번개 사슬 (두꺼운 지그재그, 색 + 흰 심지)
    const BO = im.current.bolt;
    if (BO) {
      let n = 0;
      const flick = Math.floor(now * 24);
      for (const f of game.fx) {
        if (f.type !== "chain" || !f.pts) continue;
        const age = now - f.at;
        if (age > 0.4) continue;
        const fade = 1 - age / 0.4;
        const rank = f.rank ?? 1;
        const base = col2.set(f.color ?? "#bfe9ff");
        for (let s = 0; s + 1 < f.pts.length; s++) {
          const A = f.pts[s];
          const Bp = f.pts[s + 1];
          const ay = height(A.x, A.z) + 1.0;
          const by = height(Bp.x, Bp.z) + 1.0;
          const SUB = 5;
          let px = A.x;
          let py = ay;
          let pz = A.z;
          for (let k = 1; k <= SUB; k++) {
            const u = k / SUB;
            const jit = k < SUB ? 0.55 : 0;
            const hs = s * 31 + k * 7 + flick * 13;
            const nx = A.x + (Bp.x - A.x) * u + (Math.sin(hs * 12.9898) * 0.5) * jit;
            const ny = ay + (by - ay) * u + Math.sin(u * Math.PI) * 0.4 + Math.sin(hs * 78.233) * 0.35 * jit;
            const nz = A.z + (Bp.z - A.z) * u + (Math.cos(hs * 39.425) * 0.5) * jit;
            v3.set(nx - px, ny - py, nz - pz);
            const L = v3.length();
            if (L > 0.001) {
              q.setFromUnitVectors(zAxis, v3.divideScalar(L));
              for (let layer = 0; layer < 2 && n < MAX_BOLT; layer++) {
                const wd = layer === 0 ? 0.18 + rank * 0.05 : 0.07;
                m4.compose(p3.set(px, py, pz), q, s3.set(wd, wd, L));
                BO.setMatrixAt(n, m4);
                BO.setColorAt(n, layer === 0 ? col.copy(base).multiplyScalar(fade * 0.9) : col.copy(WHITE).multiplyScalar(fade));
                n++;
              }
            }
            px = nx;
            py = ny;
            pz = nz;
          }
        }
      }
      BO.count = n;
      BO.instanceMatrix.needsUpdate = true;
      if (BO.instanceColor) BO.instanceColor.needsUpdate = true;
    }

    // ---------------------------------------------------------------- 돌진 잔상
    const GH = im.current.ghost;
    if (GH) {
      let n = 0;
      for (const G of state.ghosts) {
        const age = now - G.at;
        if (age > 0.32) continue;
        const f = (1 - age / 0.32) * 0.55;
        e3.set(0.25, G.heading, 0, "YXZ");
        q.setFromEuler(e3);
        m4.compose(p3.set(G.x, G.y, G.z), q, s3.set(1, 1 - age * 0.6, 1));
        GH.setMatrixAt(n, m4);
        GH.setColorAt(n, col.setRGB(G.r * f, G.g * f, G.b * f));
        n++;
      }
      GH.count = n;
      GH.instanceMatrix.needsUpdate = true;
      if (GH.instanceColor) GH.instanceColor.needsUpdate = true;
    }

    // ---------------------------------------------------------------- 범위 예고 원 (점점 차오름)
    let ti = 0;
    for (const p of w.pending) {
      if (ti >= TELE_POOL) break;
      let total = state.teleTotal.get(p);
      if (total === undefined) {
        total = Math.max(0.05, p.t);
        state.teleTotal.set(p, total);
      }
      const u = 1 - Math.max(0, p.t) / total;
      const T = tele.current[ti++];
      if (!T) continue;
      const py = height(p.x, p.z) + 0.07;
      T.ring.visible = T.fill.visible = true;
      T.ring.position.set(p.x, py, p.z);
      T.fill.position.set(p.x, py - 0.01, p.z);
      T.ring.scale.setScalar(p.radius);
      T.fill.scale.setScalar(Math.max(0.01, p.radius * u));
      const blink = 0.6 + 0.4 * Math.sin(now * (10 + u * 20));
      (T.ring.material as THREE.MeshBasicMaterial).color.set(p.color).multiplyScalar(blink);
      (T.fill.material as THREE.MeshBasicMaterial).color.set(p.color).multiplyScalar(0.28 + u * 0.2);
    }
    for (; ti < TELE_POOL; ti++) {
      const T = tele.current[ti];
      if (T) T.ring.visible = T.fill.visible = false;
    }

    // ---------------------------------------------------------------- 섬광 원판 · 착지 자국 · 시전 마법진
    let fi = 0;
    let cri = 0;
    let ci = 0;
    for (const f of game.fx) {
      const age = now - f.at;
      if (f.type === "impact" && (f.kind === "area" || f.kind === "explode" || f.kind === "leap")) {
        const R = f.radius ?? 2;
        const fy = height(f.x, f.z);
        if (age < 0.28 && fi < FLASH_POOL) {
          const m = flashes.current[fi++];
          if (m) {
            const u = age / 0.28;
            m.visible = true;
            m.position.set(f.x, fy + 0.1, f.z);
            m.scale.setScalar(R * (0.7 + u * 0.4));
            (m.material as THREE.MeshBasicMaterial).color.set(f.color ?? "#ffffff").lerp(WHITE, 0.5).multiplyScalar((1 - u) * 0.9);
          }
        }
        if (f.kind !== "explode" && age < 2.2 && cri < CRATER_POOL) {
          const m = craters.current[cri++];
          if (m) {
            m.visible = true;
            m.position.set(f.x, fy + 0.04, f.z);
            m.scale.setScalar(Math.min(R, 4) * 0.45 * Math.min(1, age * 8));
            (m.material as THREE.MeshBasicMaterial).opacity = 0.3 * Math.min(1, (2.2 - age) * 1.5);
          }
        }
      } else if (f.type === "cast" && age < 0.5 && ci < CAST_POOL) {
        const C = casts.current[ci++];
        if (C) {
          const u = age / 0.5;
          const rank = f.rank ?? 1;
          C.glyph.visible = C.hand.visible = true;
          C.glyph.position.set(h.x, hy + 0.08, h.z);
          C.glyph.scale.setScalar((0.9 + rank * 0.25) * (0.6 + Math.min(1, u * 3) * 0.6));
          C.glyph.rotation.y = now * 2.5;
          (C.glyph.material as THREE.MeshBasicMaterial).color.set(f.color ?? "#ffffff").multiplyScalar(Math.sin(Math.min(1, u * 1.2) * Math.PI) * 0.9);
          C.hand.position.set(h.x + Math.sin(h.heading) * 0.55 + Math.sin(h.heading + 1.4) * 0.25, hy + 1.25, h.z + Math.cos(h.heading) * 0.55 + Math.cos(h.heading + 1.4) * 0.25);
          C.hand.scale.setScalar(0.6 + u * 1.6);
          (C.hand.material as THREE.MeshBasicMaterial).color.set(f.color ?? "#ffffff").lerp(WHITE, 0.4).multiplyScalar(1 - u);
        }
      }
    }
    for (; fi < FLASH_POOL; fi++) if (flashes.current[fi]) flashes.current[fi].visible = false;
    for (; cri < CRATER_POOL; cri++) if (craters.current[cri]) craters.current[cri].visible = false;
    for (; ci < CAST_POOL; ci++) {
      const C = casts.current[ci];
      if (C) C.glyph.visible = C.hand.visible = false;
    }

    // ---------------------------------------------------------------- 장판 소용돌이
    let zi = 0;
    for (const z of w.zones) {
      if (zi >= SWIRL_POOL) break;
      const m = swirls.current[zi++];
      if (!m) continue;
      const fade = Math.min(1, z.t * 4) * Math.min(1, (z.dur - z.t) * 2);
      m.visible = true;
      m.position.set(z.x, height(z.x, z.z) + 0.1, z.z);
      m.scale.setScalar(z.radius * 0.95);
      m.rotation.y = -now * (1.2 + z.rank * 0.3);
      (m.material as THREE.MeshBasicMaterial).color.set(z.color).multiplyScalar(0.55 * fade);
    }
    for (; zi < SWIRL_POOL; zi++) if (swirls.current[zi]) swirls.current[zi].visible = false;

    // ---------------------------------------------------------------- 강화 마법진 · 채널 소용돌이
    const BG = buffGlyph.current;
    if (BG) {
      const b = h.buffs[h.buffs.length - 1];
      BG.visible = !!b && !h.dead;
      if (b) {
        BG.position.set(h.x, hy + 0.07, h.z);
        BG.scale.setScalar(1.05);
        BG.rotation.y = -now * 1.4;
        (BG.material as THREE.MeshBasicMaterial).color.set(b.color).multiplyScalar(0.5 * Math.min(1, b.t) + 0.1 * Math.sin(now * 6));
      }
    }
    const CS = chanSwirl.current;
    if (CS) {
      CS.visible = !!h.channel && !h.dead;
      if (h.channel) {
        const cd = effectOf(h.cls, h.channel);
        const rad = cd && cd.t === "channel" ? cd.radius : 3;
        CS.position.set(h.x, hy + 0.5, h.z);
        CS.scale.set(rad, 1, rad);
        CS.rotation.y = now * 9;
        (CS.material as THREE.MeshBasicMaterial).color.set(skillOf(h.cls, h.channel)?.color ?? "#ffffff").multiplyScalar(0.75);
      }
    }

    // ---------------------------------------------------------------- 떠오르는 피해 숫자
    const NI = im.current.num;
    if (NI) {
      let k = 0;
      const aD = res.aDigit.array as Float32Array;
      const aO = res.aOff.array as Float32Array;
      const aC = res.aCol.array as Float32Array;
      for (const N of state.nums) {
        if (!N.on) continue;
        const age = now - N.at;
        const life = N.crit ? 1.1 : 0.85;
        if (age > life || age < 0) {
          N.on = false;
          continue;
        }
        const u = age / life;
        const pop = N.crit ? 1 + Math.max(0, 1 - age * 6) * 0.8 : 1 + Math.max(0, 1 - age * 8) * 0.35;
        const size = (N.crit ? 0.62 : 0.42) * pop;
        const alpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
        const digits = String(N.val);
        const chars = Math.min(MAX_GLYPH_CH, digits.length + (N.crit ? 1 : 0));
        p3.set(N.x, N.y + age * 1.6 - age * age * 0.6, N.z);
        m4.compose(p3, q.identity(), s3.setScalar(size));
        const c = N.crit ? CRIT : WHITE;
        for (let i = 0; i < chars; i++) {
          if (k >= MAX_NUM * MAX_GLYPH_CH) break;
          const ch = i < digits.length ? Number(digits[i]) : 10;
          NI.setMatrixAt(k, m4);
          aD[k] = ch;
          aO[k] = i - (chars - 1) / 2;
          aC[k * 4] = c.r;
          aC[k * 4 + 1] = c.g;
          aC[k * 4 + 2] = c.b;
          aC[k * 4 + 3] = alpha;
          k++;
        }
      }
      NI.count = k;
      NI.instanceMatrix.needsUpdate = true;
      res.aDigit.needsUpdate = res.aOff.needsUpdate = res.aCol.needsUpdate = true;
    }
  });

  const inst = (key: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number, order = 3) => (
    <instancedMesh
      key={key}
      ref={(m) => void (im.current[key] = m)}
      args={[geo, mat, n]}
      frustumCulled={false}
      renderOrder={order}
      onUpdate={(m) => {
        m.setColorAt(0, col.set("#ffffff"));
        m.count = 0;
      }}
    />
  );

  return (
    <>
      {inst("puff", res.puff, res.puffMat, pools.puff.n, 1)}
      {inst("chunk", res.chunk, res.chunkMat, pools.chunk.n, 1)}
      {inst("mote", res.mote, mats.mote, pools.mote.n)}
      {inst("plus", res.plus, mats.plus, pools.plus.n)}
      {inst("streak", res.streak, mats.streak, MAXP)}
      {inst("glow", res.glow, mats.glow, MAXP)}
      {inst("bolt", res.bolt, mats.bolt, MAX_BOLT, 4)}
      {inst("ghost", res.ghost, mats.ghost, MAX_GHOST)}
      {inst("star", res.star, res.starMat, MAX_STAR)}
      {inst("frost", res.ring, mats.frost, MAX_FROST, 2)}
      <instancedMesh
        ref={(m) => void (im.current.num = m)}
        args={[res.numGeo, res.numMat, MAX_NUM * MAX_GLYPH_CH]}
        frustumCulled={false}
        renderOrder={10}
        onUpdate={(m) => void (m.count = 0)}
      />
      {Array.from({ length: TELE_POOL }, (_, i) => (
        <group key={`t${i}`}>
          <mesh
            ref={(m) => {
              if (!m) return;
              tele.current[i] = { ...(tele.current[i] ?? {}), ring: m } as { ring: THREE.Mesh; fill: THREE.Mesh };
            }}
            geometry={res.ring}
            material={res.teleRing[i]}
            visible={false}
            renderOrder={2}
            frustumCulled={false}
          />
          <mesh
            ref={(m) => {
              if (!m) return;
              tele.current[i] = { ...(tele.current[i] ?? {}), fill: m } as { ring: THREE.Mesh; fill: THREE.Mesh };
            }}
            geometry={res.disc}
            material={res.teleFill[i]}
            visible={false}
            renderOrder={2}
            frustumCulled={false}
          />
        </group>
      ))}
      {Array.from({ length: FLASH_POOL }, (_, i) => (
        <mesh key={`f${i}`} ref={(m) => void (m && (flashes.current[i] = m))} geometry={res.disc} material={res.flash[i]} visible={false} renderOrder={3} frustumCulled={false} />
      ))}
      {Array.from({ length: CRATER_POOL }, (_, i) => (
        <mesh key={`k${i}`} ref={(m) => void (m && (craters.current[i] = m))} geometry={res.disc} material={res.crater[i]} visible={false} renderOrder={1} frustumCulled={false} />
      ))}
      {Array.from({ length: CAST_POOL }, (_, i) => (
        <group key={`c${i}`}>
          <mesh
            ref={(m) => {
              if (!m) return;
              casts.current[i] = { ...(casts.current[i] ?? {}), glyph: m } as { glyph: THREE.Mesh; hand: THREE.Mesh };
            }}
            geometry={res.glyph}
            material={res.castGlyph[i]}
            visible={false}
            renderOrder={2}
            frustumCulled={false}
          />
          <mesh
            ref={(m) => {
              if (!m) return;
              casts.current[i] = { ...(casts.current[i] ?? {}), hand: m } as { glyph: THREE.Mesh; hand: THREE.Mesh };
            }}
            geometry={res.handFlash}
            material={res.castHand[i]}
            visible={false}
            renderOrder={3}
            frustumCulled={false}
          />
        </group>
      ))}
      {Array.from({ length: SWIRL_POOL }, (_, i) => (
        <mesh key={`w${i}`} ref={(m) => void (m && (swirls.current[i] = m))} geometry={res.swirl} material={res.swirlMat[i]} visible={false} renderOrder={2} frustumCulled={false} />
      ))}
      <mesh ref={buffGlyph} geometry={res.glyph} material={res.buffGlyphMat} visible={false} renderOrder={2} frustumCulled={false} />
      <mesh ref={chanSwirl} geometry={res.swirl} material={res.chanMat} visible={false} renderOrder={3} frustumCulled={false} />
    </>
  );
}
