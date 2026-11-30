import * as THREE from "three";
import { hairHex, skinHex, type Appearance } from "../game/appearance";
import { parseRef, type Slot } from "../game/catalog";
import type { BoneName, Rig } from "./rig";
import { faceUV, WHITE_UV } from "./faceAtlas";

/**
 * 모듈러 장비 슬롯 메시 (CLAUDE.md 2번). 모두 코드로 절차적으로 만든다 (README: '.glb 대신 절차적 생성' 참고).
 *
 *  slot_head : 다듬은 달걀형 머리·귀·얼굴 아틀라스(눈·눈썹·코·입 선)·머리카락·모자(사파리/부니/트러커/비니)·헬멧·선글라스·헤드랜턴
 *              헬멧을 쓰면 머리카락이 '헬멧용 바탕'(뒷머리 짧게 + 묶은 머리·긴 머리만 아래로)으로 바뀜
 *  slot_torso: 상의(반팔/긴팔) + 겉옷(바람막이/소프트쉘/하드쉘/패딩/없음), 소매·손(하네스면 장갑), 버프·스카프
 *  slot_legs : 골반·바지/반바지 + 하네스(허리띠·다리고리·랜야드 두 줄·카라비너)
 *  slot_feet : 신발 5종 (운동화·러닝화·하이킹화·미드컷·어프로치)
 *  slot_pack : 배낭 (용량 L 에 따라 크기, 30 L 이상 허리 벨트) + 어깨끈
 *  스틱      : pole_L/R 뼈 (손잡이 = 손, 끝을 땅에 찍도록 겨눔, 비아페라타에서는 접어 배낭에)
 *
 * 모든 조각은 하나의 공유 뼈대(rig.ts)에 묶이고, 색은 정점 색(팔레트 텍스처 대신)이라
 * 슬롯을 합친 한 덩어리 = 캐릭터 그리기 1번 (+ 잉크 외곽선 1번).
 */

export const SLOT_KEYS = ["slot_head", "slot_torso", "slot_legs", "slot_feet", "slot_pack"] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];

const DARK = "#2a2c30";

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
  uv: number[] = [];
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
    const uvA = geo.userData.keepUV && g.attributes.uv ? g.attributes.uv : null;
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
      if (uvA) this.uv.push(uvA.getX(i), uvA.getY(i));
      else this.uv.push(WHITE_UV[0], WHITE_UV[1]);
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
      this.uv.push(WHITE_UV[0], WHITE_UV[1]);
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
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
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
/**
 * 다듬은 머리: 구를 깎아 턱은 좁고 앞으로, 뒤통수는 둥글게, 세로로 조금 긴 달걀형.
 * 얼굴(눈·눈썹·코·입)은 기하가 아니라 얼굴 아틀라스(faceAtlas.ts)에 그린 선 — 앞면 정점에 정면 투영 UV
 */
function headGeo(R: number, female: boolean, headW = 1) {
  const g = new THREE.SphereGeometry(R, 16, 12);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x0 = p.getX(i) / R;
    const y0 = p.getY(i) / R;
    const z0 = p.getZ(i) / R;
    // 얼굴 UV: 앞쪽은 정면 투영, 뒤쪽은 테두리(흰 칸)로 밀어 눈이 뒤통수에 비치지 않게
    let fx = x0;
    let fy = y0;
    if (z0 <= 0.05) {
      const l = Math.hypot(x0, y0) || 1;
      fx = x0 / l;
      fy = y0 / l;
    }
    const [u, v] = faceUV(female, fx, fy);
    uv.setXY(i, u, v);
    const jaw = ss(0.05, -1, y0); // 아래로 갈수록 1
    let x = x0 * (female ? 0.88 : 0.9) * headW * (1 - (female ? 0.3 : 0.24) * jaw * (2 - headW));
    let z = z0 * (z0 < 0 ? 1.05 : 0.97) * (1 - 0.1 * jaw) + jaw * 0.1 * Math.max(z0, 0);
    const y = y0 * 1.1;
    // 정수리 뒤쪽을 살짝 크게 (뒤통수)
    if (z0 < 0 && y0 > -0.2) {
      x *= 1.02;
      z *= 1.03;
    }
    p.setXYZ(i, x * R, y * R, z * R);
  }
  g.computeVertexNormals();
  // 얼굴 법선 다듬기 (스타일 캐릭터 기법): 앞면 법선을 앞·약간 위로 기울여 턱·볼에 지저분한 그림자 띠가 생기지 않게
  const n = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.set(n.getX(i), n.getY(i), n.getZ(i));
    const front = THREE.MathUtils.clamp(v.z * 1.5 + 0.2, 0, 1);
    v.lerp(new THREE.Vector3(v.x * 0.35, 0.35, 0.87), front * 0.75).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  g.userData.keepUV = true;
  return g;
}

function slotHead(b: PartBuilder, look: Appearance, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const R = S.headR;
  const female = look.gender === "female";
  const skin = skinHex(look.skin);
  const hair = hairHex(look.hairColor);
  const hc = J.head.clone().add(V(0, R * 1.02, 0.008)); // 머리 중심
  const helmet = w.safety.tags.includes("helmet");
  const hatOn = !helmet && w.hat.kind !== "none";
  const covering = helmet ? "helmet" : hatOn ? "hat" : "none";
  const brow = hc.y + R * 0.3; // 이마(모자·헬멧 테가 걸리는 높이)
  const at = (x: number, y: number, z: number) => V(hc.x + x, y, hc.z + z);

  // 목 (가늘고 조금 길게) · 머리 · 귀
  b.seg("neck", J.neck.clone().add(V(0, -0.04, -0.004)), J.head.clone().add(V(0, 0.05, -0.006)), 0.034 * S.shape.neck, skin, 7);
  b.put(headGeo(R, female, S.shape.headW), skin, "head", hc);
  for (const sx of [-1, 1]) b.put(new THREE.SphereGeometry(1, 6, 5), skin, "head", at(sx * R * 0.84, hc.y - R * 0.08, -R * 0.06), new THREE.Euler(0, sx * 0.3, 0), V(R * 0.1, R * 0.2, R * 0.14));

  // 머리카락: 두피를 따라 덮는 덮개(앞은 이마선, 뒤는 목덜미까지) + 모양별 덩어리
  const st = look.hair;
  const capG = (k: number, theta: number) => {
    const g = new THREE.SphereGeometry(R, 16, 8, 0, Math.PI * 2, 0, Math.PI * theta);
    g.scale(0.92 * k, 1.1 * k, 1.01 * k);
    return g;
  };
  if (st !== "bald") {
    if (covering === "none") {
      b.put(capG(st === "crew" ? 1.035 : 1.07, 0.6), hair, "head", hc.clone().add(V(0, 0.004, -0.006)), new THREE.Euler(-0.42, 0, 0));
      if (st === "curly")
        for (let i = 0; i < 9; i++) {
          const t = (i / 9) * Math.PI * 2;
          b.put(new THREE.IcosahedronGeometry(R * 0.26, 0), hair, "head", hc.clone().add(V(Math.sin(t) * R * 0.66, R * (0.7 + (i % 2) * 0.12), Math.cos(t) * R * 0.62 - R * 0.12)));
        }
      if (st === "side") b.put(new THREE.SphereGeometry(1, 8, 5), hair, "head", hc.clone().add(V(R * 0.3, R * 0.82, R * 0.42)), new THREE.Euler(0.3, 0, -0.5), V(R * 0.55, R * 0.16, R * 0.4));
      if (st === "short" || st === "side") b.put(new THREE.SphereGeometry(1, 8, 5), hair, "head", hc.clone().add(V(0, R * 0.62, R * 0.62)), new THREE.Euler(0.6, 0, 0), V(R * 0.62, R * 0.14, R * 0.3));
    } else {
      // 모자·헬멧 아래: 귀 뒤·목덜미 머리만 (정수리는 덮임)
      b.put(new THREE.CylinderGeometry(R * 0.96, R * 0.9, R * 0.5, 12, 1, true, Math.PI * 0.6, Math.PI * 0.8), hair, "head", at(0, hc.y - R * 0.05, -R * 0.03), null, V(0.94, 1, 1.02));
    }
    if (st === "bob" || st === "long") {
      const len = st === "long" ? R * 2.4 : R * 1.15;
      b.put(new THREE.CylinderGeometry(R * 1.0, R * (st === "long" ? 0.95 : 1.06), len, 14, 1, true, Math.PI * 0.3, Math.PI * 1.4), hair, "head", at(0, hc.y + R * 0.25 - len / 2, -R * 0.04), null, V(0.96, 1, 1.0));
    }
    if (st === "ponytail") {
      b.put(new THREE.IcosahedronGeometry(R * 0.22, 1), hair, "head", at(0, hc.y + R * 0.15, -R * 0.98));
      b.seg("head", at(0, hc.y + R * 0.05, -R * 1.06), at(0, hc.y - R * 1.45, -R * 1.3), R * 0.2, hair, 6);
    }
    if (st === "bun" && covering !== "helmet") b.put(new THREE.IcosahedronGeometry(R * 0.36, 1), hair, "head", at(0, hc.y + R * 0.78, -R * 0.66));
    if (st === "braid") for (let i = 0; i < 5; i++) b.put(new THREE.IcosahedronGeometry(R * (0.24 - i * 0.02), 1), hair, "head", at(0, hc.y - R * (0.1 + i * 0.42), -R * (1.0 + i * 0.05)));
  }
  if (look.gender === "male" && look.beard) {
    // 수염: 같은 모양의 머리를 3 % 키워 턱·턱선 부분 삼각형만 남김 (머리 윤곽을 그대로 따라감, 입은 보이게)
    const g = headGeo(R * 1.035, false, S.shape.headW).toNonIndexed();
    const p = g.attributes.position;
    const keep: number[] = [];
    for (let i = 0; i < p.count; i += 3) {
      const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / R;
      const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 / R;
      if (cy < -0.6 && cz > -0.35) for (let k = 0; k < 3; k++) keep.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.Float32BufferAttribute(keep, 3));
    bg.computeVertexNormals();
    b.put(bg, hair, "head", hc);
    g.dispose();
  }

  // 모자: 이마 높이(brow)에 테가 걸리도록, 머리 폭에 맞춘 크라운 (모두 닫힌 도형)
  if (hatOn) {
    const { kind, c, c2 } = w.hat;
    const crownS = V(0.93, 1, 1.0);
    if (kind === "safari" || kind === "booney") {
      const h = R * (kind === "safari" ? 0.95 : 0.8);
      b.put(new THREE.CylinderGeometry(R * (kind === "safari" ? 0.9 : 0.95), R * 1.08, h, 16), c, "head", at(0, brow + h / 2 - R * 0.05, -R * 0.02), null, crownS);
      if (kind === "safari") {
        b.put(new THREE.CylinderGeometry(R * 1.1, R * 1.1, R * 0.16, 16), shade(c, 0.75), "head", at(0, brow + R * 0.06, -R * 0.02), null, crownS); // 띠
        b.put(new THREE.CylinderGeometry(R * 1.62, R * 1.7, R * 0.08, 18), c, "head", at(0, brow - R * 0.04, -R * 0.02), null, V(1, 1, 1.05));
      } else b.put(new THREE.CylinderGeometry(R * 1.08, R * 1.66, R * 0.26, 18), c, "head", at(0, brow - R * 0.08, -R * 0.02), null, V(1, 1, 1.04)); // 처진 챙 (눈썹 위)
    } else if (kind === "trucker") {
      b.put(capG(1.1, 0.5), c, "head", at(0, brow - R * 0.02, -R * 0.03));
      b.put(new THREE.SphereGeometry(R * 1.115, 10, 5, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.12, Math.PI * 0.36), c2, "head", at(0, brow - R * 0.02, -R * 0.03), null, V(0.92, 1.1, 1.01));
      b.put(new THREE.BoxGeometry(R * 1.3, R * 0.07, R * 0.9), c, "head", at(0, brow + R * 0.0, R * 1.2), new THREE.Euler(0.15, 0, 0));
    } else {
      // 비니: 귀 위까지 덮는 둥근 덮개 + 접은 단
      b.put(capG(1.1, 0.6), c, "head", at(0, brow + R * 0.3, -R * 0.02), new THREE.Euler(-0.08, 0, 0)); // 아래 테가 이마선(눈썹 위)에
      b.put(new THREE.CylinderGeometry(R * 1.06, R * 1.08, R * 0.32, 16), shade(c, 0.8), "head", at(0, brow + R * 0.04, -R * 0.02), null, V(0.95, 1, 1.03));
    }
  }
  // 헬멧: 이마까지 내려오는 둥근 껍데기 + 테 + 통풍구
  if (helmet) {
    b.put(capG(1.2, 0.56), w.safety.c, "head", at(0, brow + R * 0.18, -R * 0.02), new THREE.Euler(-0.06, 0, 0));
    b.put(new THREE.CylinderGeometry(R * 1.12, R * 1.14, R * 0.12, 16), shade(w.safety.c, 0.7), "head", at(0, brow + R * 0.02, -R * 0.02), null, V(0.94, 1, 1.03));
    for (const sx of [-1, 1]) b.put(new THREE.BoxGeometry(R * 0.12, R * 0.05, R * 0.5), DARK, "head", at(sx * R * 0.38, hc.y + R * 1.42, R * 0.0), new THREE.Euler(0, 0, sx * 0.4));
  }
  // 선글라스: 눈 높이에서 얼굴을 감싸는 렌즈 띠 + 테
  if (w.glasses.kind !== "none") {
    const y = hc.y - R * 0.02;
    const lens = new THREE.CylinderGeometry(R * 0.99, R * 0.99, R * 0.3, 14, 1, true, -Math.PI * 0.32, Math.PI * 0.64);
    b.put(lens, w.glasses.c2, "head", at(0, y, -R * 0.02), null, V(0.93, 1, 1.0));
    b.put(new THREE.CylinderGeometry(R * 1.0, R * 1.0, R * 0.06, 14, 1, true, -Math.PI * 0.33, Math.PI * 0.66), w.glasses.c, "head", at(0, y + R * 0.15, -R * 0.02), null, V(0.94, 1, 1.01));
    if (w.glasses.kind === "glacier") for (const sx of [-1, 1]) b.put(new THREE.BoxGeometry(R * 0.06, R * 0.3, R * 0.5), w.glasses.c, "head", at(sx * R * 0.86, y, R * 0.42), new THREE.Euler(0, sx * 0.45, 0));
  }
  // 헤드랜턴: 이마 띠 + 램프 + 밝은 렌즈
  if (w.lamp.kind === "lamp") {
    const r = R * (helmet ? 1.15 : 1.04);
    const y = helmet ? brow + R * 0.06 : hatOn ? brow - R * 0.02 : brow + R * 0.02;
    b.put(new THREE.TorusGeometry(r, 0.008, 3, 14), DARK, "head", at(0, y, -R * 0.02), new THREE.Euler(Math.PI / 2, 0, 0), V(0.94, 1.03, 1));
    b.put(new THREE.BoxGeometry(R * 0.38, R * 0.24, R * 0.2), w.lamp.c, "head", at(0, y, r * 0.98));
    b.put(new THREE.BoxGeometry(R * 0.2, R * 0.13, R * 0.05), "#fff6c8", "head", at(0, y, r * 0.98 + R * 0.11));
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
    ? [[0.87, 0.13, 0.1], [0.93, 0.158, 0.112], [0.99, 0.162, 0.11], [1.07, 0.12, 0.092], [1.14, 0.125, 0.098], [1.23, 0.143, 0.112], [1.3, 0.152, 0.114], [1.37, 0.152, 0.104], [1.415, 0.138, 0.088], [1.45, 0.095, 0.072], [1.475, 0.058, 0.052], [1.5, 0.042, 0.04]]
    : [[0.87, 0.125, 0.1], [0.93, 0.148, 0.11], [0.99, 0.152, 0.108], [1.07, 0.132, 0.1], [1.14, 0.138, 0.106], [1.23, 0.158, 0.116], [1.31, 0.172, 0.12], [1.38, 0.172, 0.11], [1.425, 0.16, 0.094], [1.46, 0.105, 0.075], [1.485, 0.062, 0.055], [1.51, 0.045, 0.043]];
  const tw = (y: number): Pick<Ring, "b0" | "b1" | "w"> =>
    y < J.spine.y ? { b0: "hips", b1: "spine", w: ss(J.spine.y - 0.08, J.spine.y + 0.01, y) } : { b0: "spine", b1: "chest", w: ss(J.chest.y - 0.08, J.chest.y + 0.02, y) };
  const rings: Ring[] = [];
  // 체형 배율: 높이(1.8 m 기준 y0)에 따라 골반 → 허리·배 → 가슴 → 어깨 → 목 구간을 부드럽게 섞음
  const B = S.shape;
  const zone = (y0: number) => {
    const hipW = 1 - ss(1.0, 1.06, y0);
    const chestW = ss(1.15, 1.24, y0) * (1 - ss(1.4, 1.45, y0));
    const shW = ss(1.4, 1.45, y0) * (1 - ss(1.47, 1.5, y0));
    const neckW = ss(1.47, 1.5, y0);
    const waistW = Math.max(0, 1 - hipW - chestW - shW - neckW);
    const sx = hipW * B.hip + waistW * B.waist + chestW * B.chest + shW * B.shoulder + neckW * B.neck;
    const sz = hipW * B.hip + waistW * (B.waist * 0.85 + 0.15) + chestW * B.chestD + shW * B.chestD + neckW * B.neck;
    // 배: 허리~명치 앞으로 불룩 (중심을 앞으로 + 앞뒤 반지름 키움)
    const bump = B.belly * ss(0.95, 1.06, y0) * (1 - ss(1.17, 1.28, y0));
    // 여성: 가슴 앞쪽을 살짝 (선 몇 개로 읽히는 정도), 허리는 더 잘록
    const bust = f ? ss(1.17, 1.25, y0) * (1 - ss(1.3, 1.37, y0)) : 0;
    const nip = f ? (1 - ss(0.98, 1.05, y0)) * 0 + ss(1.02, 1.07, y0) * (1 - ss(1.12, 1.18, y0)) : 0;
    return { sx: sx * (1 - 0.06 * nip), sz: sz * (1 + 0.3 * bump + 0.16 * bust), dz: 0.04 * bump + 0.014 * bust };
  };
  const ring = (y: number, rx: number, rz: number, col: string, top: boolean) => {
    const fz = top ? fat : 1;
    const z = zone(y / k);
    rings.push({ c: V(0, y, 0.004 + z.dz), rx: rx * fz * z.sx, rz: rz * fz * z.sz, col, ...tw(y) });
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
    const zh = zone(hem / k);
    const r0 = (jacketOn ? 0.158 : 0.15) * fat * (f ? 1.04 : 1) * zh.sx;
    const g = new THREE.CylinderGeometry(r0, r0 * (jacketOn ? 1.12 : 1.06), jacketOn ? 0.09 : 0.05, 12, 1, true);
    const pz = g.attributes.position;
    for (let i = 0; i < pz.count; i++) if (pz.getY(i) < 0 && pz.getZ(i) < 0) pz.setY(i, pz.getY(i) - 0.035 * (-pz.getZ(i) / r0));
    g.computeVertexNormals();
    b.put(g, shade(shirt, 0.94), "hips", V(0, hem - (jacketOn ? 0.035 : 0.015), 0.004 + zh.dz), null, V(1, 1, 0.74 * zh.sz / zh.sx));
  }
  if (!jacketOn) b.put(new THREE.TorusGeometry(1, 0.1, 3, 14), shade(pants, 0.7), "hips", V(0, J.hips.y + 0.012, 0.004), new THREE.Euler(Math.PI / 2, 0, 0), V(0.148 * B.hip, 0.106 * B.hip, 0.12));

  // 겉옷 장식
  const { kind, c, c2 } = w.jacket;
  const front = 0.118 * fat * B.chestD;
  if (kind === "shell" || kind === "wind" || kind === "soft")
    b.put(new THREE.BoxGeometry(0.012, 0.34, 0.01), kind === "shell" ? c2 : shade(c, 0.7), "chest", V(0, J.chest.y - 0.02, front * 1.0));
  if (kind === "shell") b.put(new THREE.TorusGeometry(0.075, 0.03, 4, 8, Math.PI), c, "chest", J.neck.clone().add(V(0, -0.02, -0.05)), new THREE.Euler(-0.5, 0, 0));
  if (kind === "soft" || kind === "wind") b.put(new THREE.CylinderGeometry(0.055, 0.07, 0.06, 8, 1, true), c, "chest", J.neck.clone().add(V(0, -0.025, 0)));
  if (puff)
    [-0.13, 0.0, 0.12].forEach((dy) =>
      b.put(new THREE.TorusGeometry(1, 0.08, 3, 14), shade(c, 0.8), "chest", V(0, J.chest.y + dy, 0.004), new THREE.Euler(Math.PI / 2, 0, 0), V(0.16 * fat * B.chest, 0.115 * fat * B.chestD, 0.1))
    );

  // 팔: 어깨 안쪽에서 시작해 손목까지 한 튜브 (팔꿈치에서 두 뼈를 섞어 부드럽게 굽음)
  const sleeveToWrist = jacketOn || w.top.kind === "long";
  const ua = S.upperArmR / 0.048;
  for (const sd of ["L", "R"] as const) {
    const A = J[`upperarm_${sd}`];
    const M = J[`forearm_${sd}`];
    const Cw = J[`hand_${sd}`];
    const fz = jacketOn ? fat : 1;
    // 어깨: 튜브를 관절 위로 솟게 하지 않고 몸통 어깨선 안쪽에서 바로 시작 (어깨가 솟아 보이지 않게)
    const prof: [number, number, string][] = [
      [-0.03, 0.048 * ua * fz, shirt],
      [0.04, 0.05 * ua * fz, shirt],
      [0.2, 0.046 * ua * fz, shirt],
    ];
    if (!sleeveToWrist) prof.push([0.25, 0.049 * ua, shirt], [0.25, 0.042 * ua, skin], [0.45, 0.035 * ua, skin], [0.53, 0.033 * ua, skin], [0.63, 0.037 * ua, skin], [0.8, 0.031 * ua, skin], [0.98, 0.025 * ua, skin]);
    else prof.push([0.45, 0.039 * ua * fz, shirt], [0.53, 0.037 * ua * fz, shirt], [0.63, 0.04 * ua * fz, shirt], [0.85, 0.034 * ua * fz, shirt], [0.92, 0.037 * ua * fz, shade(shirt, 0.82)], [0.98, 0.034 * ua * fz, shade(shirt, 0.82)]);
    limbTube(b, A.clone().add(V(sd === "L" ? 0.025 : -0.025, -0.035, 0)), M, Cw, [`upperarm_${sd}`, `forearm_${sd}`], prof, 0.95, 7);
    // 손: 작은 벙어리장갑 모양 + 엄지 (하네스를 차면 장갑)
    const hc = harness ? DARK : skin;
    b.put(new THREE.SphereGeometry(1, 8, 6), hc, `hand_${sd}`, Cw.clone().add(V(0, -0.045, 0.004)), null, V(0.022, 0.048, 0.036).multiplyScalar(S.handR / 0.047));
    b.put(new THREE.SphereGeometry(1, 6, 4), hc, `hand_${sd}`, Cw.clone().add(V(sd === "L" ? 0.012 : -0.012, -0.03, 0.03)), new THREE.Euler(0.5, 0, 0), V(0.012, 0.022, 0.012));
    // 스틱 (pole 뼈): 손잡이(보조색, 손 안) → 대 → 바스켓 → 끝. 매 프레임 끝이 땅을 향하게 겨눔(poseRig.aimPole)
    if (w.poles.kind !== "none") {
      const pb: BoneName = `pole_${sd}`;
      const g0 = J[pb];
      const L = S.poleLen;
      b.put(new THREE.CylinderGeometry(0.016, 0.015, 0.12, 6), w.poles.c2, pb, g0.clone().add(V(0, 0.01, 0)));
      b.put(new THREE.CylinderGeometry(0.0085, 0.0065, L - 0.06, 5), w.poles.c, pb, g0.clone().add(V(0, -(L - 0.06) / 2 - 0.05, 0)));
      b.put(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 8), DARK, pb, g0.clone().add(V(0, -L + 0.09, 0)));
      b.put(new THREE.ConeGeometry(0.007, 0.04, 5), DARK, pb, g0.clone().add(V(0, -L + 0.02, 0)), new THREE.Euler(Math.PI, 0, 0));
    }
  }

  // 버프(목 가리개): 목을 감싸 턱 아래까지 + 뒤로 날리는 스카프 두 마디 (scarf_1·2 스프링 뼈)
  const scarf = shade(w.top.c, 0.72);
  b.tube(
    [
      { c: J.neck.clone().add(V(0, -0.03, 0.002)), rx: 0.058, rz: 0.054, col: scarf, b0: "chest" },
      { c: J.neck.clone().add(V(0, 0.01, 0.004)), rx: 0.048, rz: 0.048, col: scarf, b0: "neck" },
      { c: J.neck.clone().add(V(0, 0.035, 0.004)), rx: 0.044, rz: 0.046, col: scarf, b0: "neck" },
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
    b.put(new THREE.TorusGeometry(1, 0.13, 3, 14), w.safety.c2, "hips", J.hips.clone().add(V(0, 0.06, 0.004)), new THREE.Euler(Math.PI / 2, 0, 0), V(0.16 * S.shape.hip, 0.115 * S.shape.hip, 0.2));
    // 랜야드 두 줄: 아래 끝은 하네스(hips), 위 끝은 카라비너(clip_A/B) — 길이가 늘어나는 끈
    const tie = J.hips.clone().add(V(0, 0.02, 0.11 * S.shape.hip));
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
  const back = J.pack.clone().add(V(0, -0.02, -(0.1 * S.shape.chestD + 0.075 * k)));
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
    const top = J.chest.clone().add(V(sx * 0.082 * S.shape.chest, 0.15, 0));
    b.put(new THREE.TorusGeometry(0.118 * S.shape.chestD, 0.012, 3, 8, Math.PI), shade(c, 0.7), "chest", top.clone().add(V(0, -0.1, 0)), new THREE.Euler(0, Math.PI / 2, 0), V(1, 1.3, 1));
  }
  if (w.pack.liters >= 30) b.put(new THREE.TorusGeometry(1, 0.12, 3, 12, Math.PI * 1.3), shade(c, 0.7), "hips", J.hips.clone().add(V(0, 0.09, 0)), new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.85), V(0.17 * S.shape.hip, 0.125 * S.shape.hip * (1 + 0.3 * S.shape.belly), 0.2));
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
