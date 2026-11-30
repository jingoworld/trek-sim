import * as THREE from "three";
import { hairHex, skinHex, type Appearance } from "../game/appearance";
import { parseRef, type Slot } from "../game/catalog";
import type { BoneName, Rig } from "./rig";

/**
 * 모듈러 장비 슬롯 메시 (CLAUDE.md 2번). 모두 코드로 절차적으로 만든다 (README: '.glb 대신 절차적 생성' 참고).
 *
 *  slot_head : 머리·얼굴(최소한의 눈 슬릿)·머리카락·모자(사파리/부니/트러커/비니)·헬멧·선글라스·헤드랜턴
 *              헬멧을 쓰면 머리카락이 '헬멧용 바탕'(뒷머리 짧게 + 묶은 머리·긴 머리만 아래로)으로 바뀜
 *  slot_torso: 상의(반팔/긴팔) + 겉옷(바람막이/소프트쉘/하드쉘/패딩/없음), 소매·손(하네스면 장갑), 버프·스카프
 *  slot_legs : 골반·바지/반바지 + 하네스(허리띠·다리고리·랜야드 두 줄·카라비너)
 *  slot_feet : 신발 5종 (운동화·러닝화·하이킹화·미드컷·어프로치)
 *  slot_pack : 배낭 (용량 L 에 따라 크기, 30 L 이상 허리 벨트) + 어깨끈
 *  손 부착물  : 스틱 (hand_L/R 뼈에 붙음)
 *
 * 모든 조각은 하나의 공유 뼈대(rig.ts)에 묶이고, 색은 정점 색(팔레트 텍스처 대신)이라
 * 슬롯을 합친 한 덩어리 = 캐릭터 그리기 1번 (+ 잉크 외곽선 1번).
 */

export const SLOT_KEYS = ["slot_head", "slot_torso", "slot_legs", "slot_feet", "slot_pack"] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];

const DARK = "#2a2c30";
const INK_FACE = "#2b2622";

export interface Worn {
  kind: string;
  c: string;
  c2: string;
  liters: number;
  tags: string[];
}

export function wornFrom(equipped: Record<Slot, string>): Record<Slot, Worn> {
  const get = (s: Slot): Worn => {
    const { gear, swatch } = parseRef(equipped[s]);
    return { kind: gear?.kind ?? "none", c: swatch?.c ?? "#888888", c2: swatch?.c2 ?? DARK, liters: gear?.liters ?? 15, tags: (gear?.tags ?? []) as string[] };
  };
  return {
    shoes: get("shoes"), poles: get("poles"), pack: get("pack"), jacket: get("jacket"), safety: get("safety"),
    lamp: get("lamp"), hat: get("hat"), top: get("top"), pants: get("pants"), glasses: get("glasses"),
  };
}

const shade = (h: string, k: number) => "#" + new THREE.Color(h).multiplyScalar(k).getHexString();

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** 정점 배열을 모으는 도구: 위치·법선·외곽선 법선(매끈)·색·뼈 번호·가중치 */
export class PartBuilder {
  pos: number[] = [];
  nor: number[] = [];
  ink: number[] = [];
  col: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  constructor(public rig: Rig) {}

  get tris() {
    return this.pos.length / 9;
  }

  /**
   * 기하를 모델 공간으로 옮겨(m) 넣음. bone 에 고정(가중치 1).
   * bone2·w2 를 주면 정점마다 두 뼈 사이를 섞음 (랜야드처럼 늘어나는 끈)
   */
  add(geo: THREE.BufferGeometry, color: string, bone: BoneName, m: THREE.Matrix4 | null = null, bone2?: BoneName, w2?: (local: THREE.Vector3) => number) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const c = new THREE.Color(color);
    const nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
    // 외곽선용 매끈한 법선: 같은 자리의 정점 법선을 평균 (상자 모서리에서 외곽선이 갈라지지 않게)
    const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    const acc = new Map<string, THREE.Vector3>();
    for (let i = 0; i < p.count; i++) {
      const k = key(i);
      const a = acc.get(k) ?? new THREE.Vector3();
      a.x += n.getX(i);
      a.y += n.getY(i);
      a.z += n.getZ(i);
      acc.set(k, a);
    }
    const b1 = this.rig.index[bone];
    const b2 = bone2 ? this.rig.index[bone2] : 0;
    const local = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      local.set(p.getX(i), p.getY(i), p.getZ(i));
      _v.copy(local);
      if (m) _v.applyMatrix4(m);
      this.pos.push(_v.x, _v.y, _v.z);
      _n.set(n.getX(i), n.getY(i), n.getZ(i));
      if (nm) _n.applyMatrix3(nm);
      _n.normalize();
      this.nor.push(_n.x, _n.y, _n.z);
      _n.copy(acc.get(key(i))!);
      if (nm) _n.applyMatrix3(nm);
      _n.normalize();
      this.ink.push(_n.x, _n.y, _n.z);
      this.col.push(c.r, c.g, c.b);
      if (bone2 && w2) {
        const w = THREE.MathUtils.clamp(w2(local), 0, 1);
        this.si.push(b1, b2, 0, 0);
        this.sw.push(1 - w, w, 0, 0);
      } else {
        this.si.push(b1, 0, 0, 0);
        this.sw.push(1, 0, 0, 0);
      }
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }

  /** 두 점 사이 캡슐 (팔다리) */
  seg(bone: BoneName, a: THREE.Vector3, b: THREE.Vector3, r: number, color: string, radial = 6, sx = 1, sz = 1) {
    const d = _v.subVectors(b, a);
    const len = d.length();
    const g = new THREE.CapsuleGeometry(r, Math.max(len, 0.001), 2, radial);
    g.scale(sx, 1, sz);
    _q.setFromUnitVectors(UP, d.normalize());
    _m.compose(a.clone().add(b).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1));
    this.add(g, color, bone, _m.clone());
  }

  /** 위치·회전·크기로 놓기 */
  put(geo: THREE.BufferGeometry, color: string, bone: BoneName, pos: THREE.Vector3, rot: THREE.Euler | null = null, scale: THREE.Vector3 | null = null) {
    _q.setFromEuler(rot ?? new THREE.Euler());
    _m.compose(pos, _q, scale ?? new THREE.Vector3(1, 1, 1));
    this.add(geo, color, bone, _m.clone());
  }

  /**
   * 이음매 없는 튜브(몸통·팔다리·신발·배낭): 고리마다 중심·타원 반지름·색·두 뼈 가중치.
   * 관절 근처 고리는 두 뼈를 섞어(예: 무릎 = 허벅지 50 % + 정강이 50 %) 굽힐 때 살이 접히듯 부드럽게 이어짐.
   * 같은 자리에 색만 다른 고리를 두 번 넣으면 소매·바짓단처럼 칼같은 색 경계가 생김.
   */
  tube(rings: Ring[], seg = 8, capA = true, capB = true) {
    const R = this.rig.index;
    const pos: number[] = [];
    const col: number[] = [];
    const si: number[] = [];
    const sw: number[] = [];
    const idx: number[] = [];
    const t = new THREE.Vector3();
    const u = new THREE.Vector3();
    const w = new THREE.Vector3();
    const X = new THREE.Vector3(1, 0, 0);
    const frame = (i: number) => {
      const a = rings[Math.max(0, i - 1)].c;
      const b = rings[Math.min(rings.length - 1, i + 1)].c;
      t.subVectors(b, a).normalize();
      u.copy(X).addScaledVector(t, -X.dot(t));
      if (u.lengthSq() < 1e-6) u.set(0, 0, 1);
      u.normalize();
      w.crossVectors(t, u).normalize();
    };
    const vert = (p: THREE.Vector3, r: Ring) => {
      const c = new THREE.Color(r.col);
      pos.push(p.x, p.y, p.z);
      col.push(c.r, c.g, c.b);
      si.push(R[r.b0], R[r.b1 ?? r.b0], 0, 0);
      sw.push(1 - (r.w ?? 0), r.w ?? 0, 0, 0);
    };
    const ringVerts = (r: Ring, i: number, k = 1, shift = 0) => {
      frame(i);
      const base = pos.length / 3;
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const p = r.c.clone().addScaledVector(u, Math.cos(a) * r.rx * k).addScaledVector(w, Math.sin(a) * r.rz * k).addScaledVector(t, shift);
        vert(p, r);
      }
      return base;
    };
    const bases = rings.map((r, i) => ringVerts(r, i));
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j < seg; j++) {
        const a = bases[i] + j, b = bases[i] + ((j + 1) % seg), c = bases[i + 1] + j, d = bases[i + 1] + ((j + 1) % seg);
        idx.push(a, b, c, b, d, c); // 바깥을 향하는 감김
      }
    // 둥근 끝 (반지름 0.6 고리 + 꼭지점)
    const cap = (i: number, dir: number) => {
      const r = rings[i];
      const m = Math.min(r.rx, r.rz);
      const inner = ringVerts(r, i, 0.62, dir * m * 0.55);
      frame(i);
      const tip = pos.length / 3;
      vert(r.c.clone().addScaledVector(t, dir * m * 0.8), r);
      const outer = bases[i];
      for (let j = 0; j < seg; j++) {
        const a = outer + j, b = outer + ((j + 1) % seg), c = inner + j, d = inner + ((j + 1) % seg);
        if (dir > 0) idx.push(a, b, c, b, d, c, c, d, tip);
        else idx.push(c, d, a, d, b, a, tip, d, c);
      }
    };
    if (capA) cap(0, -1);
    if (capB) cap(rings.length - 1, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("skinIndex", new THREE.Float32BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.addSkinned(g);
  }

  /** 정점마다 색·뼈 가중치를 가진 기하를 그대로 넣음 */
  addSkinned(geo: THREE.BufferGeometry) {
    const g = geo.toNonIndexed();
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, a = g.attributes.skinIndex, b = g.attributes.skinWeight;
    const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    const acc = new Map<string, THREE.Vector3>();
    for (let i = 0; i < p.count; i++) {
      const k = key(i);
      const v = acc.get(k) ?? new THREE.Vector3();
      v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i);
      acc.set(k, v);
    }
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      const m = acc.get(key(i))!.clone().normalize();
      this.ink.push(m.x, m.y, m.z);
      this.col.push(c.getX(i), c.getY(i), c.getZ(i));
      this.si.push(a.getX(i), a.getY(i), a.getZ(i), a.getW(i));
      this.sw.push(b.getX(i), b.getY(i), b.getZ(i), b.getW(i));
    }
    g.dispose();
    geo.dispose();
  }

  /** 하나의 BufferGeometry 로 (스키닝 속성 포함) */
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("inkNormal", new THREE.Float32BufferAttribute(this.ink, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.sw, 4));
    g.computeBoundingSphere();
    return g;
  }
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Ring {
  c: THREE.Vector3;
  rx: number; // 좌우 반지름
  rz: number; // 앞뒤(또는 위아래) 반지름
  col: string;
  b0: BoneName;
  b1?: BoneName;
  w?: number; // b1 가중치
}
const ss = (e0: number, e1: number, x: number) => THREE.MathUtils.smoothstep(x, e0, e1);

// ------------------------------------------------------------------ slot_head
function slotHead(b: PartBuilder, look: Appearance, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const R = S.headR;
  const skin = skinHex(look.skin);
  const hair = hairHex(look.hairColor);
  const hc = J.head.clone().add(V(0, R * 0.98, 0.01)); // 머리 중심
  const helmet = w.safety.tags.includes("helmet");
  const hatOn = !helmet && w.hat.kind !== "none";
  const covering = helmet ? "helmet" : hatOn ? "hat" : "none";

  // 목·머리 (얼굴은 최소: 코·입 없음, 작은 눈 슬릿 두 개 — 선글라스를 쓰면 가려짐)
  b.seg("neck", J.neck.clone().add(V(0, -0.03, 0)), J.head.clone().add(V(0, 0.04, 0)), 0.036, skin, 6);
  b.put(new THREE.SphereGeometry(R, 12, 9), skin, "head", hc, null, V(0.92, 1.08, 1.0)); // 살짝 갸름한 달걀형
  // 얼굴: 작은 타원 눈 + 콧날 쐐기 (입·눈썹 없음 — 선 몇 개로 읽히는 Ligne claire 얼굴)
  if (w.glasses.kind === "none")
    for (const sx of [-1, 1]) b.put(new THREE.SphereGeometry(1, 6, 4), INK_FACE, "head", hc.clone().add(V(sx * R * 0.34, 0.006, R * 0.92)), new THREE.Euler(0, sx * 0.35, 0), V(0.0085, 0.012, 0.005));
  b.put(new THREE.ConeGeometry(0.011, 0.034, 4), shade(skin, 0.9), "head", hc.clone().add(V(0, -0.018, R * 0.97)), new THREE.Euler(Math.PI / 2 + 0.35, Math.PI / 4, 0), V(1, 1, 0.7));

  // 머리카락
  const st = look.hair;
  if (st !== "bald") {
    if (covering === "none") {
      const cap = new THREE.SphereGeometry(R * (st === "crew" ? 1.03 : 1.07), 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
      b.put(cap, hair, "head", hc.clone().add(V(0, 0.012, -0.012)), new THREE.Euler(-0.35, 0, 0));
      if (st === "curly")
        for (let i = 0; i < 7; i++) {
          const t = (i / 7) * Math.PI * 2;
          b.put(new THREE.IcosahedronGeometry(0.036, 0), hair, "head", hc.clone().add(V(Math.sin(t) * R * 0.7, R * 0.62 + (i % 2) * 0.02, Math.cos(t) * R * 0.7 - 0.02)));
        }
      if (st === "side") b.put(new THREE.BoxGeometry(0.13, 0.04, 0.1), hair, "head", hc.clone().add(V(0.035, R * 0.86, 0.045)), new THREE.Euler(0.5, 0, -0.4));
    } else {
      // 모자·헬멧용 바탕: 뒤통수 아래쪽만 짧게 (정수리는 덮임)
      const fringe = new THREE.CylinderGeometry(R * 1.0, R * 0.96, 0.07, 10, 1, true, Math.PI * 0.55, Math.PI * 0.9);
      b.put(fringe, hair, "head", hc.clone().add(V(0, -0.02, -0.005)));
    }
    if (st === "bob" || st === "long") {
      const len = st === "long" ? 0.3 : 0.15;
      const sk = new THREE.CylinderGeometry(R * 1.07, R * (st === "long" ? 1.0 : 1.1), len, 12, 1, true, Math.PI * 0.32, Math.PI * 1.36);
      b.put(sk, hair, "head", hc.clone().add(V(0, -len / 2 + 0.04, -0.01)));
    }
    if (st === "ponytail") {
      b.put(new THREE.IcosahedronGeometry(0.035, 0), hair, "head", hc.clone().add(V(0, 0.01, -R * 0.95)));
      b.seg("head", hc.clone().add(V(0, -0.01, -R * 1.0)), hc.clone().add(V(0, -0.2, -R * 1.2)), 0.034, hair, 5);
    }
    if (st === "bun" && covering !== "helmet") b.put(new THREE.IcosahedronGeometry(0.055, 1), hair, "head", hc.clone().add(V(0, R * 0.68, -R * 0.62)));
    if (st === "braid") for (let i = 0; i < 4; i++) b.put(new THREE.IcosahedronGeometry(0.036 - i * 0.003, 0), hair, "head", hc.clone().add(V(0, -0.03 - i * 0.065, -R * 0.98 - i * 0.012)));
  }
  if (look.gender === "male" && look.beard) {
    const beard = new THREE.SphereGeometry(R * 1.02, 10, 4, -Math.PI * 0.32, Math.PI * 0.64, 0, Math.PI * 0.36);
    b.put(beard, hair, "head", hc.clone().add(V(0, -0.02, 0.006)), new THREE.Euler(Math.PI, 0, 0));
  }

  // 모자
  if (hatOn) {
    const { kind, c, c2 } = w.hat;
    if (kind === "safari") {
      b.put(new THREE.CylinderGeometry(R * 0.84, R * 0.94, 0.09, 10), c, "head", hc.clone().add(V(0, R * 0.55 + 0.045, 0)));
      b.put(new THREE.CylinderGeometry(R * 1.55, R * 1.55, 0.014, 12), c, "head", hc.clone().add(V(0, R * 0.55, 0)));
    } else if (kind === "booney") {
      b.put(new THREE.CylinderGeometry(R * 0.86, R * 0.96, 0.1, 10), c, "head", hc.clone().add(V(0, R * 0.5 + 0.055, 0)));
      b.put(new THREE.CylinderGeometry(R * 1.0, R * 1.72, 0.055, 12, 1, true), c, "head", hc.clone().add(V(0, R * 0.5 - 0.01, 0)));
    } else if (kind === "trucker") {
      b.put(new THREE.SphereGeometry(R * 1.08, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.5), c, "head", hc.clone().add(V(0, 0.01, 0)));
      b.put(new THREE.BoxGeometry(R * 1.1, R * 0.5, 0.02), c2, "head", hc.clone().add(V(0, R * 0.45, R * 0.72)), new THREE.Euler(-0.35, 0, 0));
      b.put(new THREE.BoxGeometry(R * 1.4, 0.014, 0.12), c, "head", hc.clone().add(V(0, 0.03, R + 0.045)), new THREE.Euler(0.12, 0, 0));
    } else {
      b.put(new THREE.SphereGeometry(R * 1.1, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), c, "head", hc.clone().add(V(0, 0.015, 0)));
      b.put(new THREE.CylinderGeometry(R * 1.12, R * 1.12, 0.055, 10, 1, true), shade(c, 0.8), "head", hc.clone().add(V(0, 0.02, 0)));
    }
  }
  // 헬멧
  if (helmet) {
    b.put(new THREE.SphereGeometry(R * 1.17, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), w.safety.c, "head", hc.clone().add(V(0, 0.015, 0)));
    b.put(new THREE.TorusGeometry(R * 1.15, 0.012, 3, 12), shade(w.safety.c, 0.7), "head", hc.clone().add(V(0, 0.02, 0)), new THREE.Euler(Math.PI / 2, 0, 0));
  }
  // 선글라스 (고글처럼 감싸는 띠)
  if (w.glasses.kind !== "none") {
    const g0 = hc.clone().add(V(0, 0.006, R * 0.9));
    b.put(new THREE.BoxGeometry(R * 1.55, 0.042, 0.024), w.glasses.c2, "head", g0);
    b.put(new THREE.BoxGeometry(R * 1.6, 0.01, 0.028), w.glasses.c, "head", g0.clone().add(V(0, 0.025, 0)));
    if (w.glasses.kind === "glacier") for (const sx of [-1, 1]) b.put(new THREE.BoxGeometry(0.014, 0.042, 0.08), w.glasses.c, "head", g0.clone().add(V(sx * R * 0.82, 0, -0.05)));
  }
  // 헤드랜턴: 이마 띠 + 램프 + 밝은 렌즈
  if (w.lamp.kind === "lamp") {
    const r = R * (helmet ? 1.16 : 1.05);
    const y = hc.clone().add(V(0, helmet ? 0.07 : 0.05, 0));
    b.put(new THREE.TorusGeometry(r, 0.009, 3, 12), DARK, "head", y, new THREE.Euler(Math.PI / 2, 0, 0));
    b.put(new THREE.BoxGeometry(0.07, 0.045, 0.035), w.lamp.c, "head", y.clone().add(V(0, 0, r)));
    b.put(new THREE.BoxGeometry(0.035, 0.026, 0.01), "#fff6c8", "head", y.clone().add(V(0, 0, r + 0.02)));
  }
}

// 팔다리 튜브: A(위 관절) → M(가운데 관절) → C(끝). prof = [t, 반지름, 색] (t: 0 = A, 1 = C, 가운데 관절은 tm)
function limbTube(
  b: PartBuilder,
  A: THREE.Vector3,
  M: THREE.Vector3,
  C: THREE.Vector3,
  bones: [BoneName, BoneName],
  prof: [number, number, string][],
  flat = 0.93,
  seg = 7
) {
  const l1 = A.distanceTo(M);
  const l2 = M.distanceTo(C);
  const tm = l1 / (l1 + l2);
  const at = (t: number) => (t <= tm ? A.clone().lerp(M, t / tm) : M.clone().lerp(C, (t - tm) / (1 - tm)));
  const rings: Ring[] = prof.map(([t, r, col]) => ({ c: at(t), rx: r, rz: r * flat, col, b0: bones[0], b1: bones[1], w: ss(tm - 0.07, tm + 0.07, t) }));
  b.tube(rings, seg);
}

// ------------------------------------------------------------------ slot_torso
function slotTorso(b: PartBuilder, look: Appearance, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const k = S.height / 1.8;
  const f = S.gender === "female";
  const skin = skinHex(look.skin);
  const jacketOn = w.jacket.kind !== "none";
  const shirt = jacketOn ? w.jacket.c : w.top.c;
  const harness = w.safety.tags.includes("harness");
  const puff = w.jacket.kind === "puff";
  const fat = puff ? 1.1 : jacketOn ? 1.04 : 1;

  // 몸통: 골반 → 허리(가늘게) → 가슴 → 어깨 → 목까지 한 덩어리. 아래는 바지, 옷자락부터 위는 상의/겉옷
  const pants = w.pants.c;
  const hem = J.hips.y + (jacketOn ? -0.07 : 0.02) * k; // 옷자락 높이
  //            y      좌우     앞뒤
  const prof: [number, number, number][] = f
    ? [[0.87, 0.13, 0.1], [0.93, 0.158, 0.112], [0.99, 0.162, 0.11], [1.07, 0.12, 0.092], [1.14, 0.125, 0.098], [1.23, 0.143, 0.112], [1.3, 0.152, 0.114], [1.36, 0.155, 0.104], [1.405, 0.13, 0.085], [1.44, 0.07, 0.06], [1.47, 0.043, 0.042]]
    : [[0.87, 0.125, 0.1], [0.93, 0.148, 0.11], [0.99, 0.152, 0.108], [1.07, 0.132, 0.1], [1.14, 0.138, 0.106], [1.23, 0.158, 0.116], [1.31, 0.172, 0.12], [1.375, 0.176, 0.112], [1.415, 0.152, 0.092], [1.45, 0.08, 0.066], [1.475, 0.047, 0.045]];
  const tw = (y: number): Pick<Ring, "b0" | "b1" | "w"> =>
    y < J.spine.y ? { b0: "hips", b1: "spine", w: ss(J.spine.y - 0.08, J.spine.y + 0.01, y) } : { b0: "spine", b1: "chest", w: ss(J.chest.y - 0.08, J.chest.y + 0.02, y) };
  const rings: Ring[] = [];
  const ring = (y: number, rx: number, rz: number, col: string, top: boolean) => {
    const fz = top ? fat : 1;
    rings.push({ c: V(0, y, 0.004), rx: rx * fz, rz: rz * fz, col, ...tw(y) });
  };
  let crossed = false;
  for (const [y0, rx, rz] of prof) {
    const y = y0 * k;
    if (!crossed && y > hem) {
      // 옷자락 경계: 같은 높이에 색만 다른 고리 두 개 → 칼같은 경계
      const i = prof.findIndex((p) => p[0] * k > hem);
      const [ya, ra, za] = prof[i - 1];
      const [yb, rb, zb] = prof[i];
      const t = (hem - ya * k) / (yb * k - ya * k);
      ring(hem, ra + (rb - ra) * t, za + (zb - za) * t, pants, false);
      ring(hem, (ra + (rb - ra) * t) * 1.02, (za + (zb - za) * t) * 1.02, shirt, true);
      crossed = true;
    }
    ring(y, rx, rz, y > hem ? shirt : pants, y > hem);
  }
  b.tube(rings, 10);
  // 옷자락: 엉덩이 둘레로 살짝 벌어지는 천 (뒤가 조금 더 김) — 선이 긴 실루엣
  {
    const r0 = (jacketOn ? 0.158 : 0.15) * fat * (f ? 1.04 : 1);
    const g = new THREE.CylinderGeometry(r0, r0 * (jacketOn ? 1.12 : 1.06), jacketOn ? 0.09 : 0.05, 12, 1, true);
    const pz = g.attributes.position;
    for (let i = 0; i < pz.count; i++) if (pz.getY(i) < 0 && pz.getZ(i) < 0) pz.setY(i, pz.getY(i) - 0.035 * (-pz.getZ(i) / r0));
    g.computeVertexNormals();
    b.put(g, shade(shirt, 0.94), "hips", V(0, hem - (jacketOn ? 0.035 : 0.015), 0.004), null, V(1, 1, 0.74));
  }
  if (!jacketOn) b.put(new THREE.TorusGeometry(1, 0.1, 3, 14), shade(pants, 0.7), "hips", V(0, J.hips.y + 0.012, 0.004), new THREE.Euler(Math.PI / 2, 0, 0), V(0.148, 0.106, 0.12));

  // 겉옷 장식
  const { kind, c, c2 } = w.jacket;
  const front = 0.118 * fat;
  if (kind === "shell" || kind === "wind" || kind === "soft")
    b.put(new THREE.BoxGeometry(0.012, 0.34, 0.01), kind === "shell" ? c2 : shade(c, 0.7), "chest", V(0, J.chest.y - 0.02, front * 1.0));
  if (kind === "shell") b.put(new THREE.TorusGeometry(0.075, 0.03, 4, 8, Math.PI), c, "chest", J.neck.clone().add(V(0, -0.02, -0.05)), new THREE.Euler(-0.5, 0, 0));
  if (kind === "soft" || kind === "wind") b.put(new THREE.CylinderGeometry(0.055, 0.07, 0.06, 8, 1, true), c, "chest", J.neck.clone().add(V(0, -0.025, 0)));
  if (puff)
    [-0.13, 0.0, 0.12].forEach((dy) =>
      b.put(new THREE.TorusGeometry(1, 0.08, 3, 14), shade(c, 0.8), "chest", V(0, J.chest.y + dy, 0.004), new THREE.Euler(Math.PI / 2, 0, 0), V(0.16 * fat, 0.115 * fat, 0.1))
    );

  // 팔: 어깨 안쪽에서 시작해 손목까지 한 튜브 (팔꿈치에서 두 뼈를 섞어 부드럽게 굽음)
  const sleeveToWrist = jacketOn || w.top.kind === "long";
  const ua = S.upperArmR / 0.048;
  for (const sd of ["L", "R"] as const) {
    const A = J[`upperarm_${sd}`];
    const M = J[`forearm_${sd}`];
    const Cw = J[`hand_${sd}`];
    const fz = jacketOn ? fat : 1;
    const prof: [number, number, string][] = [
      [-0.14, 0.056 * ua * fz, shirt],
      [0, 0.05 * ua * fz, shirt],
      [0.2, 0.046 * ua * fz, shirt],
    ];
    if (!sleeveToWrist) prof.push([0.25, 0.049 * ua, shirt], [0.25, 0.042 * ua, skin], [0.45, 0.035 * ua, skin], [0.53, 0.033 * ua, skin], [0.63, 0.037 * ua, skin], [0.8, 0.031 * ua, skin], [0.98, 0.025 * ua, skin]);
    else prof.push([0.45, 0.039 * ua * fz, shirt], [0.53, 0.037 * ua * fz, shirt], [0.63, 0.04 * ua * fz, shirt], [0.85, 0.034 * ua * fz, shirt], [0.92, 0.037 * ua * fz, shade(shirt, 0.82)], [0.98, 0.034 * ua * fz, shade(shirt, 0.82)]);
    limbTube(b, A.clone().add(V(sd === "L" ? 0.02 : -0.02, 0.01, 0)), M, Cw, [`upperarm_${sd}`, `forearm_${sd}`], prof, 0.95, 7);
    // 손: 작은 벙어리장갑 모양 + 엄지 (하네스를 차면 장갑)
    const hc = harness ? DARK : skin;
    b.put(new THREE.SphereGeometry(1, 8, 6), hc, `hand_${sd}`, Cw.clone().add(V(0, -0.045, 0.004)), null, V(0.022, 0.048, 0.036).multiplyScalar(S.handR / 0.047));
    b.put(new THREE.SphereGeometry(1, 6, 4), hc, `hand_${sd}`, Cw.clone().add(V(sd === "L" ? 0.012 : -0.012, -0.03, 0.03)), new THREE.Euler(0.5, 0, 0), V(0.012, 0.022, 0.012));
    // 스틱 (손 부착물): 손잡이(보조색) + 대
    if (w.poles.kind !== "none") {
      const hp = Cw.clone().add(V(0, -0.045, 0.02));
      b.put(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 5), w.poles.c2, `hand_${sd}`, hp);
      const tip = hp.clone().add(V(0, -1.05, 0.3));
      b.seg(`hand_${sd}`, hp.clone().add(V(0, -0.05, 0.014)), tip, 0.007, w.poles.c, 4);
    }
  }

  // 버프(목 가리개): 목을 감싸 턱 아래까지 + 뒤로 날리는 스카프 두 마디 (scarf_1·2 스프링 뼈)
  const scarf = shade(w.top.c, 0.72);
  b.tube(
    [
      { c: J.neck.clone().add(V(0, -0.03, 0.002)), rx: 0.058, rz: 0.054, col: scarf, b0: "chest" },
      { c: J.neck.clone().add(V(0, 0.01, 0.004)), rx: 0.048, rz: 0.048, col: scarf, b0: "neck" },
      { c: J.head.clone().add(V(0, 0.02, 0.008)), rx: 0.046, rz: 0.05, col: scarf, b0: "neck", b1: "head", w: 0.5 },
    ],
    8,
    false,
    false
  );
  b.seg("scarf_1", J.scarf_1, J.scarf_2, 0.015, scarf, 4, 2.4, 0.5);
  b.seg("scarf_2", J.scarf_2, J.scarf_2.clone().add(V(0, -0.12, -0.04)), 0.013, scarf, 4, 2.1, 0.5);
}

// ------------------------------------------------------------------ slot_legs
function slotLegs(b: PartBuilder, look: Appearance, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const skin = skinHex(look.skin);
  const pants = w.pants.c;
  const shorts = w.pants.kind === "shorts";
  const harness = w.safety.tags.includes("harness");
  const tr = S.thighR / 0.078;
  for (const sd of ["L", "R"] as const) {
    const A = J[`thigh_${sd}`];
    const M = J[`shin_${sd}`];
    const C = J[`foot_${sd}`].clone().add(V(0, 0.035, 0));
    // 허벅지 → 무릎(가늘게) → 종아리(살짝 불룩) → 발목. 긴 바지는 아래가 조금 헐렁
    const loose = shorts ? 0 : 0.006;
    const prof: [number, number, string][] = [
      [-0.04, 0.07 * tr, pants], // 골반 안쪽에서 시작 (허리 밖으로 삐져나오지 않게)
      [0.05, 0.08 * tr, pants],
      [0.18, 0.081 * tr, pants],
      [0.36, 0.068 * tr, pants],
    ];
    if (shorts) prof.push([0.4, 0.07 * tr, shade(pants, 0.86)], [0.4, 0.06 * tr, skin], [0.48, 0.054 * tr, skin], [0.53, 0.052 * tr, skin], [0.62, 0.059 * tr, skin], [0.72, 0.056 * tr, skin], [0.87, 0.042 * tr, skin], [1.0, 0.036 * tr, skin]);
    else prof.push([0.48, 0.058 * tr + loose, pants], [0.53, 0.056 * tr + loose, pants], [0.62, 0.061 * tr + loose, pants], [0.74, 0.058 * tr + loose, pants], [0.9, 0.05 * tr + loose, pants], [1.0, 0.048 * tr + loose, pants]);
    limbTube(b, A.clone().add(V(sd === "L" ? 0.02 : -0.02, 0, 0)), M, C, [`thigh_${sd}`, `shin_${sd}`], prof, 0.94, 8);
    if (harness) b.put(new THREE.TorusGeometry(S.thighR * 1.12, 0.012, 3, 10), w.safety.c2, `thigh_${sd}`, A.clone().lerp(M, 0.16), new THREE.Euler(Math.PI / 2 + 0.25, 0, 0));
  }
  if (harness) {
    // 허리띠
    b.put(new THREE.TorusGeometry(1, 0.13, 3, 14), w.safety.c2, "hips", J.hips.clone().add(V(0, 0.06, 0.004)), new THREE.Euler(Math.PI / 2, 0, 0), V(0.16, 0.115, 0.2));
    // 랜야드 두 줄: 아래 끝은 하네스(hips), 위 끝은 카라비너(clip_A/B) — 길이가 늘어나는 끈
    const tie = J.hips.clone().add(V(0, 0.02, 0.11));
    for (const clip of ["clip_A", "clip_B"] as const) {
      const g = new THREE.BoxGeometry(0.02, 1, 0.01, 1, 1, 1);
      g.translate(0, 0.5, 0);
      const to = J[clip].clone().sub(tie);
      const len = to.length();
      _q.setFromUnitVectors(UP, to.clone().normalize());
      _m.compose(tie, _q, V(1, len, 1));
      b.add(g, "#f07020", "hips", _m.clone(), clip, (p) => p.y);
      b.put(new THREE.TorusGeometry(0.032, 0.008, 3, 8), "#bfc4cc", clip, J[clip], new THREE.Euler(0, Math.PI / 2, 0));
    }
  }
}

// ------------------------------------------------------------------ slot_feet
function slotFeet(b: PartBuilder, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const { kind, c, c2 } = w.shoes;
  const L = S.footLen / 0.27;
  const low = kind === "sneaker" || kind === "runner";
  const sole = kind === "runner" ? 0.045 : kind === "approach" ? 0.032 : 0.026;
  for (const sd of ["L", "R"] as const) {
    const a = S.joint[`foot_${sd}`];
    const x = a.x;
    const fb: BoneName = `foot_${sd}`;
    const tb: BoneName = `toe_${sd}`;
    // 신발 몸통: 뒤꿈치 → 발목 → 발등 → 둥근 앞코 (z 방향 튜브, 반지름 = 좌우·위아래)
    //            z       높이   좌우   위아래
    const prof: [number, number, number, number][] = [
      [-0.055, 0.05, 0.04, 0.04],
      [-0.035, 0.055, 0.046, 0.05],
      [0.02, 0.06, 0.05, low ? 0.05 : 0.058],
      [0.09, 0.05, 0.052, 0.042],
      [0.15, 0.04, 0.049, 0.032],
      [0.196, 0.033, 0.036, 0.024],
    ];
    const rings: Ring[] = [];
    prof.forEach(([z, y, rx, ry], i) => {
      const zz = z * L;
      const toeCap = kind === "hiker" && i >= 4;
      if (kind === "hiker" && i === 4) rings.push({ c: V(x, y + sole, zz), rx, rz: ry, col: c, b0: fb, b1: tb, w: ss(0.09, 0.15, zz) });
      rings.push({ c: V(x, y + sole, zz), rx, rz: ry, col: toeCap ? c2 : c, b0: fb, b1: tb, w: ss(0.09 * L, 0.15 * L, zz) });
    });
    b.tube(rings, 8);
    // 밑창 (러닝화 두껍게, 어프로치화는 고무 테가 높게 올라옴)
    const sg = new THREE.BoxGeometry(0.102, sole, 0.27 * L);
    b.put(sg, low ? c2 : DARK, fb, V(x, sole / 2, 0.07 * L));
    if (kind === "approach") b.put(new THREE.BoxGeometry(0.106, 0.03, 0.24 * L), c2, fb, V(x, sole + 0.012, 0.07 * L));
    // 미드컷·하이킹화: 발목을 감싸는 목
    if (kind === "mid" || kind === "hiker")
      b.tube(
        [
          { c: V(x, sole + 0.05, -0.01), rx: 0.05, rz: 0.054, col: c, b0: fb },
          { c: V(x, sole + (kind === "mid" ? 0.14 : 0.11), -0.012), rx: 0.046, rz: 0.05, col: kind === "mid" ? c : shade(c, 0.85), b0: fb },
        ],
        8,
        false,
        true
      );
  }
}

// ------------------------------------------------------------------ slot_pack
function slotPack(b: PartBuilder, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const k = 0.8 + w.pack.liters / 100; // 15 L → 0.95, 34 L → 1.14
  const { c, c2 } = w.pack;
  const back = J.pack.clone().add(V(0, -0.02, -(0.1 + 0.075 * k)));
  // 둥근 배낭: 아래가 넓고 위 덮개(보조색)
  //            y       좌우   앞뒤
  const prof: [number, number, number, string][] = [
    [-0.21, 0.12, 0.072, c],
    [-0.15, 0.138, 0.085, c],
    [0.06, 0.135, 0.084, c],
    [0.16, 0.122, 0.078, c],
    [0.16, 0.126, 0.082, c2],
    [0.23, 0.108, 0.068, c2],
  ];
  b.tube(prof.map(([y, rx, rz, col]) => ({ c: back.clone().add(V(0, y * k, 0)), rx: rx * k, rz: rz * k, col, b0: "pack" })), 10);
  // 앞주머니
  b.put(new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), c2, "pack", back.clone().add(V(0, -0.07 * k, -0.075 * k)), new THREE.Euler(-Math.PI / 2, 0, 0), V(0.085 * k, 0.03, 0.1 * k));
  // 어깨끈: 어깨 위로 넘어와 가슴 앞으로
  for (const sx of [-1, 1]) {
    const top = J.chest.clone().add(V(sx * 0.082, 0.15, 0));
    b.put(new THREE.TorusGeometry(0.118, 0.012, 3, 8, Math.PI), shade(c, 0.7), "chest", top.clone().add(V(0, -0.1, 0)), new THREE.Euler(0, Math.PI / 2, 0), V(1, 1.3, 1));
  }
  if (w.pack.liters >= 30) b.put(new THREE.TorusGeometry(1, 0.12, 3, 12, Math.PI * 1.3), shade(c, 0.7), "hips", J.hips.clone().add(V(0, 0.09, 0)), new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.85), V(0.17, 0.125, 0.2));
}

export interface CharacterBuild {
  geometry: THREE.BufferGeometry;
  tris: number;
  slotTris: Record<SlotKey, number>;
}

/** 외형 + 착용 장비 → 슬롯 메시를 모두 합친 스키닝 기하 하나 */
export function buildCharacterGeometry(rig: Rig, look: Appearance, equipped: Record<Slot, string>): CharacterBuild {
  const w = wornFrom(equipped);
  const b = new PartBuilder(rig);
  const slotTris = {} as Record<SlotKey, number>;
  const run = (k: SlotKey, f: () => void) => {
    const t0 = b.tris;
    f();
    slotTris[k] = b.tris - t0;
  };
  run("slot_head", () => slotHead(b, look, w));
  run("slot_torso", () => slotTorso(b, look, w));
  run("slot_legs", () => slotLegs(b, look, w));
  run("slot_feet", () => slotFeet(b, w));
  run("slot_pack", () => slotPack(b, w));
  return { geometry: b.build(), tris: b.tris, slotTris };
}
