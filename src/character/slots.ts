import * as THREE from "three";
import { FIXED_HAIR, hairHex, skinHex, type Appearance } from "../game/appearance";
import { parseRef, type Slot } from "../game/catalog";
import type { BoneName, Rig } from "./rig";
/** 정점 UV (지금은 텍스처 없음: 정점 색만). 팔레트 텍스처로 바꿀 때를 위해 남겨 둠 */
const WHITE_UV: [number, number] = [0.01, 0.01];

/**
 * 모듈러 장비 슬롯 메시 (CLAUDE.md 2번). 모두 코드로 절차적으로 만든다 (README: '.glb 대신 절차적 생성' 참고).
 *
 *  slot_head : 실제 비율 두상(눈코입 없이 형태만)·귀·머리카락·모자(사파리/부니/트러커/비니)·헬멧·선글라스·헤드랜턴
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
  /** 상품 id (배낭·신발 모양을 상품별로) */
  id: string;
  kind: string;
  c: string;
  c2: string;
  liters: number;
  tags: string[];
}

export function wornFrom(equipped: Record<Slot, string>): Record<Slot, Worn> {
  const get = (s: Slot): Worn => {
    const { gear, swatch } = parseRef(equipped[s]);
    return { id: gear?.id ?? "", kind: gear?.kind ?? "none", c: swatch?.c ?? "#888888", c2: swatch?.c2 ?? DARK, liters: gear?.liters ?? 15, tags: (gear?.tags ?? []) as string[] };
  };
  const w: Record<Slot, Worn> = {
    shoes: get("shoes"), poles: get("poles"), pack: get("pack"), jacket: get("jacket"), safety: get("safety"),
    lamp: get("lamp"), hat: get("hat"), top: get("top"), pants: get("pants"), glasses: get("glasses"), outfit: get("outfit"),
  };
  // 세트 의상 (v2.30): 모자·상의·겉옷·하의를 한 벌의 겉모습으로 덮음 (그림만 — 능력치는 profile.computeStats 가 원래 장비로 계산)
  const o = w.outfit;
  const as = (base: Worn, kind: string, c: string, c2: string): Worn => ({ ...base, id: o.id, kind, c, c2, tags: [] });
  if (o.kind === "alpine") {
    const shirt = "#" + new THREE.Color(o.c2).lerp(new THREE.Color("#ece2c8"), 0.82).getHexString(); // 크림색 리넨 셔츠 (보조색이 살짝)
    w.hat = as(w.hat, "alpine", o.c, o.c2);
    w.top = as(w.top, "long", shirt, o.c);
    w.jacket = as(w.jacket, "none", shirt, o.c);
    w.pants = as(w.pants, "knicker", o.c, o.c2);
  } else if (o.kind === "downsuit") {
    w.hat = as(w.hat, "hood", o.c, "#efe6d2");
    w.jacket = as(w.jacket, "puff", o.c, o.c2);
    w.pants = as(w.pants, "puffpants", o.c, o.c2);
  } else if (o.kind === "poncho") {
    w.hat = as(w.hat, "hood", o.c, o.c2);
    w.jacket = as(w.jacket, "poncho", o.c, o.c2);
  }
  return w;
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

  /** 지금까지 넣은 정점 수 (tintSince 표시용) */
  get mark() {
    return this.col.length / 3;
  }

  /**
   * start 이후 넣은 정점의 색에 배율을 곱함 (fn: 모델 공간 위치 → 밝기 배율, 1 = 그대로).
   * 삼각형을 늘리지 않고 정점 색만으로 헤어 하이라이트 띠·앞머리 그림자를 그림 (v2.29)
   */
  tintSince(start: number, fn: (p: THREE.Vector3) => number | [number, number, number, number?]) {
    for (let i = start; i < this.col.length / 3; i++) {
      _v.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      const f = fn(_v);
      const [r, g, bl, add = 0] = typeof f === "number" ? [f, f, f, 0] : f; // add: 어두운 머리색도 보이게 더하는 밝기
      this.col[i * 3] = Math.min(1, this.col[i * 3] * r + add);
      this.col[i * 3 + 1] = Math.min(1, this.col[i * 3 + 1] * g + add);
      this.col[i * 3 + 2] = Math.min(1, this.col[i * 3 + 2] * bl + add * 1.05);
    }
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

  /**
   * 외곽선 법선을 **조각 사이에서도** 한 번 더 맞춤 (v2.31): 같은 자리·같은 뼈 묶음의 정점은 어느 조각에서 왔든 같은 방향으로 부풀어
   * 잉크 테가 이음매에서 갈라지지 않게. 같은 자리라도 뼈 묶음이 다르면(예: 옷자락과 바지) 따로 움직이므로 섞지 않음
   */
  private smoothInk() {
    const key = (i: number) =>
      `${this.pos[i * 3].toFixed(4)},${this.pos[i * 3 + 1].toFixed(4)},${this.pos[i * 3 + 2].toFixed(4)}|${this.si.slice(i * 4, i * 4 + 4).join(",")}|${this.sw
        .slice(i * 4, i * 4 + 4)
        .map((v) => v.toFixed(2))
        .join(",")}`;
    const n = this.pos.length / 3;
    const acc = new Map<string, [number, number, number]>();
    const keys: string[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const k = (keys[i] = key(i));
      const a = acc.get(k);
      if (a) {
        a[0] += this.ink[i * 3];
        a[1] += this.ink[i * 3 + 1];
        a[2] += this.ink[i * 3 + 2];
      } else acc.set(k, [this.ink[i * 3], this.ink[i * 3 + 1], this.ink[i * 3 + 2]]);
    }
    for (let i = 0; i < n; i++) {
      const [x, y, z] = acc.get(keys[i])!;
      const l = Math.hypot(x, y, z) || 1;
      this.ink[i * 3] = x / l;
      this.ink[i * 3 + 1] = y / l;
      this.ink[i * 3 + 2] = z / l;
    }
  }

  /** 하나의 BufferGeometry 로 (스키닝 속성 포함) */
  build() {
    this.smoothInk();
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
/** smoothstep (e0 > e1 도 됨: 그때는 x 가 e0 → e1 로 '내려갈수록' 0 → 1). three 의 smoothstep 은 e0 < e1 만 맞음 */
const ss = (e0: number, e1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------ slot_head
/**
 * 두상 (v2.4 다시 만듦): 실제 성인 두상 치수(폭 15 · 높이 24.5 · 깊이 20 cm)의 타원체를 깎아
 * 이마·코 능선·턱선·뒤통수·턱 아래가 목으로 이어지는 형태만 표현한다 (눈코입 그림 없음 — 마네킹처럼 형태로 읽힘).
 * 머리카락·비니·트러커·헬멧은 **같은 두상을 조금 부풀려 잘라낸 껍질**이라 두피에 딱 맞고,
 * 고글·헤드랜턴 끈과 모자 테는 두상 타원을 따라 감긴다.
 */
interface HeadFrame {
  c: THREE.Vector3; // 두상 중심
  a: number; // 좌우 반지름
  b: number; // 위아래 반지름
  d: number; // 앞뒤 반지름
}

/** 단위 구 위의 점(x, y, z) → 깎은 두상의 단위 좌표 */
function sculpt(x: number, y: number, z: number): [number, number, number] {
  let X = x;
  let Y = y;
  let Z = z;
  const jaw = ss(-0.05, -0.95, y); // 아래로 갈수록 1
  X *= 1 - 0.3 * jaw; // 턱선이 좁아짐
  if (z < 0) Z *= 1 - 0.55 * jaw; // 턱 아래·목 쪽은 안으로
  if (z < 0 && y > -0.35) Z *= 1.06; // 뒤통수
  X *= 1 + 0.04 * ss(0.1, 0.6, y) - 0.04 * ss(0.7, 1, y); // 관자놀이~정수리 (둥글게)
  // 얼굴판: 앞을 평평하게
  if (Z > 0.55 && y > -0.8 && y < 0.6) Z = 0.55 + (Z - 0.55) * 0.55;
  const front = ss(0.35, 0.8, z);
  const g = (v: number, m: number, w: number) => Math.exp(-(((v - m) / w) ** 2));
  Z += 0.05 * g(y, 0.2, 0.09) * front * (1 - 0.5 * Math.abs(x)); // 이마 능선(눈썹뼈)
  Z -= 0.03 * g(y, 0.05, 0.07) * front * g(Math.abs(x), 0.35, 0.18); // 눈두덩
  Z += 0.13 * Math.exp(-((x / 0.11) ** 2)) * ss(0.12, -0.12, y) * (1 - ss(-0.32, -0.42, y)) * front; // 코 능선
  Z += 0.05 * Math.exp(-((x / 0.3) ** 2)) * g(y, -0.86, 0.1) * front; // 턱 끝
  if (Y > 0.55) Y = 0.55 + (Y - 0.55) * 0.8; // 정수리를 둥글고 낮게 (달걀 끝처럼 뾰족하지 않게)
  if (z < 0 && y > 0.1) Z *= 1 + 0.04 * ss(0.1, 0.6, y); // 뒤통수 윗부분
  return [X, Y, Z];
}

/**
 * 두상 껍질: 정점마다 mask(단위 구 좌표 → 0~1) 만큼 inflate(m) 부풀리고, mask 0 쪽은 피부 아래로 3 mm 가라앉힘.
 * 삼각형을 자르지 않고 정점을 가라앉혀 경계를 만들므로 머리카락 선·수염·모자 테가 톱니 없이 매끈하다.
 * 세 정점이 모두 가라앉은 삼각형은 버림 (삼각형 예산)
 */
function headShell(h: HeadFrame, inflate: number, mask?: (x: number, y: number, z: number) => number, seg = 19) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  const p = g.attributes.position;
  const m = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    m[i] = mask ? THREE.MathUtils.clamp(mask(x, y, z), 0, 1) : 1;
    const off = inflate * m[i] - (mask ? 0.003 * (1 - m[i]) : 0);
    const [X, Y, Z] = sculpt(x, y, z);
    p.setXYZ(i, X * (h.a + off), Y * (h.b + off), Z * (h.d + off));
  }
  g.computeVertexNormals();
  if (!mask) return g;
  const idx = g.index!;
  const out: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const v0 = idx.getX(t), v1 = idx.getX(t + 1), v2 = idx.getX(t + 2);
    if (m[v0] > 0.01 || m[v1] > 0.01 || m[v2] > 0.01) out.push(v0, v1, v2);
  }
  g.setIndex(out);
  return g;
}

/** 두상 타원을 따라 감는 띠 (끈·테): 높이 y(단위), 두께 hgt(m), 바깥으로 off(m) */
function headBand(h: HeadFrame, y: number, hgt: number, off: number, open = true, thetaStart = 0, thetaLen = Math.PI * 2) {
  const s = Math.sqrt(Math.max(0.05, 1 - y * y));
  const g = new THREE.CylinderGeometry(1, 1, hgt, 20, 1, open, thetaStart, thetaLen);
  g.scale(h.a * s * (1 - 0.3 * ss(-0.05, -0.95, y)) + off, 1, h.d * s + off);
  return g;
}

function slotHead(b: PartBuilder, look: Appearance, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const skin = skinHex(look.skin);
  const hair = look.hairOverride ?? hairHex(FIXED_HAIR.color); // 머리 모양·색 고르기 없음 (v2.30 진우님 결정) — 모두 같은 짧은 머리
  const h: HeadFrame = { c: J.head.clone().add(V(0, S.headH * 0.4, 0.014)), a: S.headW / 2, b: S.headH / 2, d: S.headD / 2 };
  const at = (ux: number, uy: number, uz: number) => V(h.c.x + ux * h.a, h.c.y + uy * h.b, h.c.z + uz * h.d);
  const helmet = w.safety.tags.includes("helmet");
  const hatOn = !helmet && w.hat.kind !== "none";
  const hood = hatOn && w.hat.kind === "hood";
  const covering = helmet ? "helmet" : hood ? "hood" : hatOn ? "hat" : "none";
  // 모자 테가 걸리는 선: 앞은 이마(단위 0.32), 뒤는 뒤통수 아래(0.02)
  const capLine = (z: number) => 0.02 + 0.3 * ss(-0.9, 0.9, z);
  // 머리카락 선: 앞 이마 0.42, 옆 귀 위 -0.05, 뒤 목덜미 -0.55
  const hairLine = (x: number, z: number) => (z > 0 ? -0.05 + 0.5 * ss(0.15, 0.85, z) * (1 - 0.4 * Math.abs(x)) : -0.05 - 0.5 * ss(0.1, 0.75, -z));

  // 목 · 두상 · 귀
  b.seg("neck", J.neck.clone().add(V(0, -0.04, -0.006)), J.head.clone().add(V(0, 0.06, -0.012)), 0.036 * S.shape.neck, skin, 8);
  const skinStart = b.mark;
  b.put(headShell(h, 0), skin, "head", h.c);
  // 앞머리·모자 챙 그림자 (v2.29): 이마의 머리카락 선(모자면 챙 선) 바로 아래 좁은 띠를 살짝 어둡게 —
  // '앞머리 그림자'를 조명 계산 없이 정점 색으로. 단색 평면 색 원칙(Sable)을 깨지 않게 한 단계만
  {
    const hasHair = true;
    b.tintSince(skinStart, (p) => {
      const ux = (p.x - h.c.x) / h.a, uy = (p.y - h.c.y) / h.b, uz = (p.z - h.c.z) / h.d;
      if (uz < 0.2) return 1;
      const line = covering !== "none" ? capLine(uz) : hasHair ? hairLine(ux, uz) : -9;
      const d = line - uy; // 선 아래로 얼마나
      const band = ss(-0.02, 0.03, d) * (1 - ss(0.1, 0.2, d)) * ss(0.2, 0.5, uz);
      return 1 - 0.16 * band;
    });
  }
  for (const sx of [-1, 1]) b.put(new THREE.SphereGeometry(1, 6, 5), skin, "head", at(sx * 0.97, -0.08, -0.08), new THREE.Euler(0, sx * 0.25, 0), V(0.012, 0.03, 0.02));

  // 머리카락: 두상을 부풀린 껍질을 머리카락 선 위만 (짧은 머리 한 가지, v2.30). 후드를 쓰면 안 보이므로 만들지 않음
  if (covering === "none") {
    const hs = b.mark;
    b.put(headShell(h, 0.01, (x, y, z) => ss(hairLine(x, z) - 0.04, hairLine(x, z) + 0.04, y)), hair, "head", h.c);
    // 헤어 디테일 (v2.29 — 정점 색만, 삼각형 그대로):
    //  ① 정수리 둘레 하이라이트 띠(밝게, 살짝 따뜻하게) ② 가닥 덩어리처럼 보이게 세로 줄 명암
    //  ③ 머리카락 선 가장자리는 조금 어둡게(숱이 얇아지는 끝)
    b.tintSince(hs, (p) => {
      const ux = (p.x - h.c.x) / h.a, uy = (p.y - h.c.y) / h.b, uz = (p.z - h.c.z) / h.d;
      const az = Math.atan2(ux, uz);
      const ringY = 0.62 - 0.12 * Math.max(0, -uz); // 뒤로 갈수록 조금 낮게
      const ring = Math.exp(-(((uy - ringY) / 0.07) ** 2)) * (0.55 + 0.45 * Math.abs(Math.sin(az * 3.5 + 0.6)));
      const clump = 0.9 + 0.1 * Math.cos(az * 9 + uy * 2.2); // 가닥 덩어리 사이 골
      const edge = 1 - 0.12 * (1 - ss(0.02, 0.14, uy - hairLine(ux, uz)));
      const lum = (1 + 0.42 * ring) * clump * edge;
      return [lum * (1 + 0.05 * ring), lum, lum * (1 - 0.04 * ring), 0.05 * ring];
    });
    // 앞머리: 이마 위로 살짝 내려오는 납작한 덩어리
    b.put(new THREE.SphereGeometry(1, 8, 5), hair, "head", at(0, 0.62, 0.7), new THREE.Euler(0.7, 0, 0), V(h.a * 0.7, 0.014, h.d * 0.32));
  } else if (covering !== "hood")
    b.put(headShell(h, 0.008, (x, y, z) => ss(hairLine(x, z) - 0.04, hairLine(x, z) + 0.04, y) * (1 - ss(capLine(z) - 0.06, capLine(z), y)) * (1 - ss(0.1, 0.3, z))), hair, "head", h.c); // 모자·헬멧 아래 뒷머리

  // 모자
  if (hatOn) {
    const { kind, c, c2 } = w.hat;
    const tilt = Math.atan2((capLine(1) - capLine(-1)) * h.b, 2 * h.d); // 모자 테 앞쪽이 높게
    const bandY = (capLine(1) + capLine(-1)) / 2;
    const bandC = at(0, bandY, 0);
    if (kind === "hood") {
      // 후드 (세트 의상 v2.30): 얼굴만 둥글게 뚫린 껍질이 정수리~뒤통수~목덜미까지. 다운 수트는 털 테, 판초는 가는 테
      const open = (x: number, y: number, z: number) => ss(0.12, 0.32, z) * ss(0.62, 0.45, y) * ss(-0.92, -0.75, y) * (1 - ss(0.72, 0.9, Math.abs(x)));
      b.put(headShell(h, 0.03, (x, y, z) => 1 - open(x, y, z), 18), c, "head", h.c);
      const fur = c2 === "#efe6d2";
      b.put(new THREE.TorusGeometry(1, fur ? 0.2 : 0.06, 4, 14), c2, "head", at(0, -0.12, 0.7), new THREE.Euler(-0.12, 0, 0), V(h.a * 0.8, h.b * 0.68, fur ? 0.2 : 0.12));
    } else if (kind === "alpine") {
      // 알파인 펠트 모자: 위가 좁아지는 크라운 + 앞뒤로 접힌 꼭대기 + 뒤가 들린 좁은 챙 + 끈 띠 + 깃털
      const rx = h.a + 0.014;
      const rz = h.d + 0.014;
      const rot = new THREE.Euler(-tilt, 0, 0);
      const wall = 0.52 * h.b;
      const side = new THREE.CylinderGeometry(0.84, 1, wall, 20, 2, true);
      const sp = side.attributes.position;
      for (let i = 0; i < sp.count; i++) if (sp.getY(i) > wall * 0.4) sp.setY(i, sp.getY(i) - 0.012 * (1 - Math.abs(sp.getX(i)))); // 꼭대기 앞뒤 골
      side.scale(rx, 1, rz);
      b.put(side, c, "head", bandC.clone().add(V(0, wall / 2 - 0.004, 0)), rot);
      const top = new THREE.SphereGeometry(1, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      top.scale(rx * 0.84, 0.26 * h.b, rz * 0.84); // 정수리를 덮는 둥근 지붕 (두상이 뚫고 나오지 않게)
      b.put(top, c, "head", bandC.clone().add(V(0, wall - 0.006, 0)), rot);
      const brim = new THREE.CylinderGeometry(1, 1 + 0.045 / rx, 0.006, 22);
      const bp = brim.attributes.position;
      for (let i = 0; i < bp.count; i++) if (bp.getZ(i) < 0) bp.setY(i, bp.getY(i) + 0.03 * ss(0.3, 1, -bp.getZ(i)) * Math.min(1, Math.max(0, Math.hypot(bp.getX(i), bp.getZ(i)) - 0.99) * 20)); // 뒤 챙을 위로
      brim.scale(rx, 1, rz);
      b.put(brim, c, "head", bandC.clone().add(V(0, -0.002, 0)), rot);
      b.put(headBand(h, 0, 0.012, 0.016, false), c2, "head", bandC.clone().add(V(0, 0.008, 0)), rot);
      b.put(new THREE.BoxGeometry(0.006, 0.075, 0.016), "#3a4a3a", "head", at(0.86, bandY + 0.25, -0.35), new THREE.Euler(-0.5, 0, -0.35)); // 깃털
    } else if (kind === "beanie") {
      b.put(headShell(h, 0.012, (x, y, z) => ss(capLine(z) - 0.14, capLine(z) - 0.1, y)), c, "head", h.c);
      b.put(headBand(h, bandY - 0.08, 0.045, 0.016, false), shade(c, 0.8), "head", at(0, bandY - 0.08, 0), new THREE.Euler(-tilt, 0, 0));
    } else if (kind === "trucker") {
      b.put(headShell(h, 0.011, (x, y, z) => ss(capLine(z) - 0.05, capLine(z) - 0.01, y)), c, "head", h.c);
      b.put(headShell(h, 0.013, (x, y, z) => ss(capLine(z) - 0.05, capLine(z) - 0.01, y) * ss(0.4, 0.5, z) * (1 - ss(0.5, 0.6, Math.abs(x))) * (1 - ss(0.75, 0.82, y))), c2, "head", h.c);
      b.put(new THREE.BoxGeometry(h.a * 1.5, 0.008, h.d * 0.85), c, "head", at(0, capLine(1) - 0.02, 1.25), new THREE.Euler(0.12, 0, 0));
    } else {
      // 사파리·부니: 두상 타원에 맞춘 크라운(아래는 곧고 위는 둥근 지붕) + 아래로 살짝 처진 챙
      const safari = kind === "safari";
      const wall = (safari ? 0.5 : 0.42) * h.b; // 크라운 옆면 높이
      const rx = h.a + 0.015;
      const rz = h.d + 0.015;
      const rot = new THREE.Euler(-tilt, 0, 0);
      const side = new THREE.CylinderGeometry(safari ? 0.93 : 0.9, 1, wall, 20, 1, true);
      side.scale(rx, 1, rz);
      b.put(side, c, "head", bandC.clone().add(V(0, wall / 2 - 0.004, 0)), rot);
      const dome = new THREE.SphereGeometry(1, 20, 5, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.scale(rx * (safari ? 0.93 : 0.9), (safari ? 0.24 : 0.3) * h.b, rz * (safari ? 0.93 : 0.9));
      b.put(dome, c, "head", bandC.clone().add(V(0, wall - 0.004, 0)), rot);
      if (safari) b.put(headBand(h, 0, 0.016, 0.018, false), shade(c, 0.72), "head", bandC.clone().add(V(0, 0.01, 0)), rot); // 띠
      // 챙: 안쪽은 크라운에 붙고 바깥으로 갈수록 아래로 (얇은 원뿔대, 닫힌 도형)
      const reach = safari ? 0.062 : 0.05;
      const droop = safari ? 0.012 : 0.03;
      const brim = new THREE.CylinderGeometry(1, (1 + reach / rx) * 1.0, droop + 0.006, 22);
      brim.scale(rx, 1, rz);
      b.put(brim, c, "head", bandC.clone().add(V(0, -droop / 2 - 0.002, 0)), rot);
    }
  }
  // 헬멧: 두상을 2.2 cm 부풀린 껍질(이마 위~뒤통수) + 테 + 통풍구
  if (helmet) {
    const line = (z: number) => -0.12 + 0.46 * ss(-0.9, 0.9, z);
    b.put(headShell(h, 0.022, (x, y, z) => ss(line(z) - 0.03, line(z) + 0.01, y), 16), w.safety.c, "head", h.c);
    const tilt = Math.atan2((line(1) - line(-1)) * h.b, 2 * h.d);
    const my = (line(1) + line(-1)) / 2;
    b.put(headBand(h, my + 0.04, 0.012, 0.024, false), shade(w.safety.c, 0.7), "head", at(0, my + 0.04, 0), new THREE.Euler(-tilt, 0, 0));
    for (const sx of [-1, 1]) b.put(new THREE.BoxGeometry(0.012, 0.006, h.d * 0.7), DARK, "head", at(sx * 0.3, 0.97, -0.05), new THREE.Euler(0, 0, sx * 0.3));
  }
  // 헤드랜턴: 이마 높이 끈(헬멧이면 헬멧 위) + 램프 + 밝은 렌즈
  if (w.lamp.kind === "lamp") {
    // 모자를 쓰면 램프 끈은 모자 테(크라운 아래쪽) 위로 감음, 헬멧이면 헬멧 위
    const hatBand = hatOn && (w.hat.kind === "safari" || w.hat.kind === "booney");
    const ly = helmet ? 0.42 : hatOn ? (capLine(1) + capLine(-1)) / 2 + (hatBand ? 0.12 : 0.02) : 0.36;
    const off = helmet ? 0.026 : hatBand ? 0.02 : hatOn ? 0.016 : 0.012;
    b.put(headBand(h, ly, 0.014, off), DARK, "head", at(0, ly, 0));
    const front = at(0, ly, 0).add(V(0, 0, h.d * Math.sqrt(1 - ly * ly) + off + 0.012));
    b.put(new THREE.BoxGeometry(0.034, 0.022, 0.018), w.lamp.c, "head", front);
    b.put(new THREE.BoxGeometry(0.022, 0.014, 0.006), "#fff6c8", "head", front.clone().add(V(0, 0, 0.013)));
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
  seg = 7,
  root?: BoneName
) {
  const l1 = A.distanceTo(M);
  const l2 = M.distanceTo(C);
  const tm = l1 / (l1 + l2);
  const at = (t: number) => (t <= tm ? A.clone().lerp(M, t / tm) : M.clone().lerp(C, (t - tm) / (1 - tm)));
  // root(골반)를 주면 위팔·허벅지 윗부분을 몸통 뼈와 섞음 → 다리를 크게 휘둘러도 허벅지 윗끝이 엉덩이·옷자락 밖으로 튀어나오지 않음
  const rings: Ring[] = prof.map(([t, r, col]) =>
    root && t < tm * 0.5
      ? { c: at(t), rx: r, rz: r * flat, col, b0: root, b1: bones[0], w: ss(-0.04, 0.3, t) }
      : { c: at(t), rx: r, rz: r * flat, col, b0: bones[0], b1: bones[1], w: ss(tm - 0.035, tm + 0.035, t) }
  );
  b.tube(rings, seg);
  // 관절 구: 무릎·팔꿈치 자리를 아래 뼈에 붙은 공으로 채움 → 굽혀도 살이 꺾이거나 가늘어지지 않음 (공은 관절 중심이라 돌아도 제자리)
  const near = prof.reduce((best, p) => (Math.abs(p[0] - tm) < Math.abs(best[0] - tm) ? p : best));
  b.put(new THREE.SphereGeometry(near[1] * 0.96, 6, 4), near[2], bones[1], M.clone()); // v2.31: 1.02 → 0.96 (공의 잉크 테가 무릎에서 가시처럼 삐져나오던 것)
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
  // 옷자락 (v2.31 다시 만듦 — 진우님 "상의가 골반·엉덩이에서 어색하게 이어지고 찢어진다"):
  // 예전엔 위아래가 뚫린 원통 한 장을 몸통 밖에 따로 붙이고 아래쪽을 허벅지에 75~90 % 묶어서
  //  ① 걸을 때 좌우 천이 반대로 끌려 가운데가 찢어지듯 벌어지고 ② 뚫린 아래 테에는 잉크 외곽선이 없어 '만들다 만' 조각처럼 보였다.
  // 이제는 몸통 안쪽(옷자락 3 cm 위)에서 시작해 → 옷자락 → 엉덩이를 덮으며 살짝 벌어지는 밑단 → 안쪽으로 접힌 단(두께) → 바닥까지 닫힌 한 덩어리.
  // 가중치는 골반(hips) 중심, 밑단만 허벅지에 최대 30 % (다리를 내디디면 천이 살짝 밀리기만 함). 뒤는 엉덩이를 덮게 조금 더 김
  {
    const zh = zone(hem / k);
    const hgt = jacketOn ? 0.1 : 0.05;
    const flare = jacketOn ? 1.1 : 1.05;
    const r0 = (jacketOn ? 0.162 : 0.152) * fat * (f ? 1.04 : 1) * zh.sx;
    const kz = (jacketOn ? 0.8 : 0.76) * zh.sz / zh.sx;
    const cz = 0.004 + zh.dz;
    const seg = 12;
    const R = b.rig.index;
    const sc = new THREE.Color(shade(shirt, 0.94));
    const lip = new THREE.Color(shade(shirt, 0.62));
    // [y(위 기준 아래로), 반지름 배율, 뒤쪽 처짐 배율, 색]
    const rows: [number, number, number, THREE.Color][] = [
      [hem + 0.03, 0.9, 0, sc],
      [hem, 1, 0, sc],
      [hem - hgt * 0.6, 1 + (flare - 1) * 0.7, 0.6, sc],
      [hem - hgt, flare, 1, sc],
      [hem - hgt + 0.012, flare * 0.9, 1, lip],
    ];
    const pos: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
    const vert = (x: number, y: number, z: number, cc: THREE.Color, down: number) => {
      pos.push(x, y, z);
      col.push(cc.r, cc.g, cc.b);
      // 겉옷만 밑단을 다리 쪽으로 조금 (티셔츠 옷자락은 고관절보다 위라 허리에만)
      const k2 = jacketOn ? 0.3 * down * (z < cz ? 1.2 : 1) : 0;
      const xs = x / r0;
      const wl = k2 * ss(0.35, -0.35, xs), wr = k2 * ss(-0.35, 0.35, xs);
      si.push(R.hips, R.thigh_L, R.thigh_R, 0);
      sw.push(1 - wl - wr, wl, wr, 0);
    };
    rows.forEach(([y, rk, sag, cc], ri) => {
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const x = Math.sin(a) * r0 * rk, zz = Math.cos(a) * r0 * rk * kz;
        const back = zz < 0 ? -zz / (r0 * kz) : 0;
        vert(x, y - 0.035 * back * sag, cz + zz, cc, ri / (rows.length - 2));
      }
    });
    for (let i = 0; i + 1 < rows.length; i++)
      for (let j = 0; j < seg; j++) {
        const a0 = i * seg + j, b0 = i * seg + ((j + 1) % seg), c0 = a0 + seg, d0 = b0 + seg;
        idx.push(a0, c0, b0, b0, c0, d0);
      }
    const ctr = pos.length / 3;
    vert(0, hem - hgt + 0.03, cz, lip, 1);
    const last = (rows.length - 1) * seg;
    for (let j = 0; j < seg; j++) idx.push(ctr, last + ((j + 1) % seg), last + j);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("skinIndex", new THREE.Float32BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.addSkinned(g);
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
    [-0.11, 0.07].forEach((dy) =>
      b.put(new THREE.TorusGeometry(1, 0.08, 3, 8), shade(c, 0.8), "chest", V(0, J.chest.y + dy, 0.004), new THREE.Euler(Math.PI / 2, 0, 0), V(0.16 * fat * B.chest, 0.115 * fat * B.chestD, 0.1))
    );

  // 알파인 클래식 세트: 멜빵 두 줄 (옷자락 위 → 어깨 너머)
  if (w.pants.kind === "knicker") {
    const sc = shade(w.pants.c, 0.62);
    for (const sx of [-1, 1]) {
      b.put(new THREE.BoxGeometry(0.022, 0.3 * k, 0.006), sc, "chest", V(sx * 0.072 * B.chest, J.spine.y + 0.1 * k, 0.112 * B.chestD + 0.004), new THREE.Euler(-0.08, 0, sx * 0.06));
      b.put(new THREE.TorusGeometry(0.115 * B.chestD + 0.004, 0.006, 3, 8, Math.PI), sc, "chest", J.chest.clone().add(V(sx * 0.075 * B.chest, 0.06, 0.004)), new THREE.Euler(0, Math.PI / 2, 0), V(1, 1.25, 1));
    }
  }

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
    b.put(new THREE.SphereGeometry(1, 6, 5), hc, `hand_${sd}`, Cw.clone().add(V(0, -0.045, 0.004)), null, V(0.022, 0.048, 0.036).multiplyScalar(S.handR / 0.047));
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

  // 버프(목 가리개): 목을 감싸 턱 아래까지 (꼬리 없음)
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
  // v2.29: 뒤로 날리던 스카프 꼬리 두 마디는 지움 (등 뒤 '뼈'처럼 보였음), v2.30: scarf_1·2 뼈도 뺌 (다시 쓰지 않음, 진우님 결정)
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
    // 다리 끝: 맨다리(반바지)는 발목이 신발 속까지 들어가고, 긴 바지는 밑단이 신발 목을 덮도록 발목 관절 높이까지
    const C = J[`foot_${sd}`].clone().add(V(0, shorts || w.pants.kind === "knicker" ? -0.01 : 0.012, 0));
    // 허벅지 → 무릎(가늘게) → 종아리(살짝 불룩) → 발목. 긴 바지는 아래가 조금 헐렁
    const loose = shorts ? 0 : 0.006;
    const prof: [number, number, string][] = [
      [-0.04, 0.07 * tr, pants], // 골반 안쪽에서 시작 (허리 밖으로 삐져나오지 않게)
      [0.05, 0.08 * tr, pants],
      [0.18, 0.081 * tr, pants],
      [0.36, 0.068 * tr, pants],
    ];
    const knicker = w.pants.kind === "knicker";
    const puffp = w.pants.kind === "puffpants";
    if (knicker) {
      // 니커보커: 무릎 아래에서 부풀게 접어 묶은 바지 + 긴 울 양말 (양말 윗단 접힘)
      prof.length = 0;
      prof.push([-0.04, 0.072 * tr, pants], [0.05, 0.084 * tr, pants], [0.2, 0.086 * tr, pants], [0.38, 0.078 * tr, pants], [0.5, 0.074 * tr, pants], [0.56, 0.066 * tr, shade(pants, 0.82)], [0.58, 0.06 * tr, shade(pants, 0.82)]);
      const sock = w.pants.c2;
      prof.push([0.58, 0.062 * tr, sock], [0.62, 0.064 * tr, shade(sock, 0.85)], [0.64, 0.06 * tr, sock], [0.74, 0.057 * tr, sock], [0.88, 0.045, sock], [1.0, 0.042, sock]);
    } else if (puffp) {
      // 다운 수트 바지: 통통하게 + 누빔 골 (같은 높이 두 고리로 칼같은 어두운 선)
      prof.length = 0;
      const R = (r: number) => r * tr + 0.022;
      const q = shade(pants, 0.78);
      prof.push([-0.04, R(0.07), pants], [0.06, R(0.082), pants], [0.2, R(0.084), pants], [0.34, R(0.076), pants], [0.36, R(0.07), q], [0.38, R(0.074), pants]); // v2.31: 허벅지 누빔 골 한 줄 뺌 (삼각형 예산)
      prof.push([0.52, R(0.064), pants], [0.62, R(0.066), pants], [0.64, R(0.06), q], [0.66, R(0.064), pants], [0.84, 0.072, pants], [0.97, 0.074, pants], [0.97, 0.074, shade(pants, 0.7)], [1.0, 0.074, shade(pants, 0.7)]);
    } else if (shorts) prof.push([0.4, 0.07 * tr, shade(pants, 0.86)], [0.4, 0.06 * tr, skin], [0.48, 0.054 * tr, skin], [0.53, 0.052 * tr, skin], [0.62, 0.059 * tr, skin], [0.72, 0.056 * tr, skin], [0.87, 0.042 * tr, skin], [1.0, 0.036 * tr, skin]);
    // 긴 바지: 등산 바지처럼 아래가 곧게 떨어지고 밑단(반지름 약 6 cm)이 신발·중등산화 목(4.4~5 cm)을 바깥에서 덮음
    else prof.push([0.48, 0.058 * tr + loose, pants], [0.53, 0.056 * tr + loose, pants], [0.62, 0.061 * tr + loose, pants], [0.74, Math.max(0.058 * tr + loose, 0.056), pants], [0.88, 0.058, pants], [0.97, 0.062, pants], [0.97, 0.062, shade(pants, 0.8)], [1.0, 0.063, shade(pants, 0.8)]);
    limbTube(b, A.clone().add(V(sd === "L" ? 0.02 : -0.02, 0, 0)), M, C, [`thigh_${sd}`, `shin_${sd}`], prof, 0.94, 8, "hips");
    if (harness) b.put(new THREE.TorusGeometry(S.thighR * 1.12, 0.012, 3, 8), w.safety.c2, `thigh_${sd}`, A.clone().lerp(M, 0.16), new THREE.Euler(Math.PI / 2 + 0.25, 0, 0));
  }
  if (harness) {
    // 허리띠
    b.put(new THREE.TorusGeometry(1, 0.13, 3, 10), w.safety.c2, "hips", J.hips.clone().add(V(0, 0.06, 0.004)), new THREE.Euler(Math.PI / 2, 0, 0), V(0.16 * S.shape.hip, 0.115 * S.shape.hip, 0.2));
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
/**
 * 신발 (v2.31 다시 만듦 — 진우님 "신발 모양이 어색하다, 실제 등산화 모양으로"):
 * 발바닥 윤곽(뒤꿈치 둥글게 · 아치에서 잘록 · 앞볼 넓게 · 엄지 쪽으로 살짝 휜 '바나나 라스트')을 높이별로 쌓은
 * **한 덩어리 로프트**(밑창 → 미드솔 → 갑피 → 발목 칼라)라 이음매·외곽선 끊김이 없다.
 *  - 밑창: 아래 테두리를 짝/홀 정점마다 높낮이를 줘 옆에서 러그(톱니)가 보임, 앞코는 위로 휨(토 스프링), 뒤꿈치는 비스듬히 깎음
 *  - 갑피: 앞코(토 박스)는 낮고 둥글게, 발등을 따라 올라가 발목에서 칼라로. 높이마다 앞 끝이 뒤로 물러나 발등 경사가 생김
 *  - 색은 정점 색으로만(삼각형 추가 없음): 앞코 고무 범퍼 · 어프로치 고무 테(러버 랜드) · 뒤꿈치 힐컵 · 칼라 패드 · 신발 입구 안쪽
 *  - 끈: 발등 위 가로줄 몇 개(중등산화는 칼라 쪽 금속 고리 한 쌍 더)
 * 종류별: sneaker(낮고 흰 평평한 밑창) · runner(두꺼운 로커 미드솔) · hiker(로우컷 러그 밑창 + 범퍼 + 힐컵) ·
 *        mid(발목을 감싸는 미드컷 칼라, 앞뒤가 높고 복사뼈 쪽이 낮은 곡선) · approach(로우컷 + 고무 테 + 앞코 클라이밍 존)
 */
function slotFeet(b: PartBuilder, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const { kind, c, c2, id } = w.shoes;
  const L = S.footLen / 0.27;
  const R = b.rig.index;
  type Spec = { out: number; sole: number; lug: number; collar: number; toeCap: boolean; rand: boolean; heelCup: boolean; spring: number; bevel: number };
  const SPEC: Record<string, Spec> = {
    sneaker: { out: 0.008, sole: 0.022, lug: 0, collar: 0.074, toeCap: false, rand: false, heelCup: false, spring: 0.008, bevel: 0.003 },
    runner: { out: 0.008, sole: 0.044, lug: 0.004, collar: 0.074, toeCap: false, rand: false, heelCup: false, spring: 0.02, bevel: 0.012 },
    hiker: { out: 0.014, sole: 0.03, lug: 0.006, collar: 0.08, toeCap: true, rand: false, heelCup: true, spring: 0.012, bevel: 0.006 },
    mid: { out: 0.016, sole: 0.034, lug: 0.007, collar: 0.14, toeCap: true, rand: id === "scarpa_zodiac", heelCup: true, spring: 0.012, bevel: 0.006 },
    approach: { out: 0.016, sole: 0.026, lug: 0.004, collar: 0.075, toeCap: false, rand: true, heelCup: false, spring: 0.01, bevel: 0.004 },
  };
  const sp = SPEC[kind] ?? SPEC.sneaker;
  const outsole = kind === "sneaker" ? shade(c2, 0.92) : DARK;
  // 미드솔: 러닝화·운동화는 보조색, 등산화는 짙은 아웃솔 위 밝은 회갈색 띠 (보조색이 짙어도 밑창 두 겹이 읽히게)
  const c2l = new THREE.Color(c2);
  const midsole = kind === "runner" || kind === "sneaker" ? c2 : c2l.r + c2l.g + c2l.b < 0.6 ? "#8a8276" : kind === "approach" ? shade(c2, 0.85) : shade(c2, 1.15);
  const bumper = kind === "approach" || sp.rand ? c2 : shade(c2, 1.1);
  const inner = shade(c, 0.4);
  const pad = shade(c, 0.72);
  const zH = -0.066 * L; // 뒤꿈치 끝
  const zT = 0.21 * L; // 앞코 끝
  // 발바닥 반폭 (t: 0 뒤꿈치 → 1 앞코)
  const halfW = (t: number) => 0.035 + 0.006 * ss(0, 0.22, t) - 0.004 * ss(0.22, 0.45, t) * (1 - ss(0.45, 0.68, t)) + 0.012 * ss(0.45, 0.7, t) - 0.009 * ss(0.82, 1, t);
  const N = 12;
  for (const sd of ["L", "R"] as const) {
    const x0 = S.joint[`foot_${sd}`].x;
    const med = sd === "L" ? 1 : -1; // 엄지(안쪽) 방향 +x 부호
    const fb: BoneName = `foot_${sd}`;
    const tb: BoneName = `toe_${sd}`;
    const sb: BoneName = `shin_${sd}`;
    const base = sp.sole;
    // 높이별 단면: [y, 앞 끝 z, 뒤 끝 z, 폭 배율, 색 함수 이름, 들뜸]
    type Slice = { y: number; zf: number; zb: number; wk: number; col: (z: number, a: number) => string; lugs?: boolean };
    const solid = (col: string) => () => col;
    const upperCol = (yRel: number) => (z: number, a: number) => {
      const heel = z < zH + 0.035 * L && Math.abs(Math.sin(a)) < 0.75;
      if (sp.rand && yRel < 0.03) return bumper; // 고무 테: 갑피 아래 둘레 전체
      if ((sp.toeCap || sp.rand) && yRel < 0.032 && z > 0.135 * L) return bumper; // 앞코 범퍼
      if (sp.heelCup && heel && yRel < 0.05) return shade(c2, 1.15); // 힐컵
      return c;
    };
    const top = base + sp.collar;
    const slices: Slice[] = [
      { y: 0, zf: zT - 0.006, zb: zH + 0.006, wk: 0.93, col: solid(outsole), lugs: sp.lug > 0 },
      { y: sp.out, zf: zT, zb: zH, wk: 1, col: solid(outsole) },
      { y: sp.out, zf: zT, zb: zH, wk: 1, col: solid(midsole) },
      { y: base, zf: zT - 0.002, zb: zH + 0.001, wk: 0.985, col: solid(midsole) },
      { y: base, zf: zT - 0.002, zb: zH + 0.001, wk: 0.985, col: upperCol(0) },
      // 토 박스: 앞코가 뭉툭하고 둥글게 (높이 4.5 cm 까지 거의 수직으로 올라가 위에서 둥글게 덮임)
      { y: base + 0.028, zf: zT - 0.012, zb: zH + 0.002, wk: 0.99, col: upperCol(0.028) },
      { y: base + 0.045, zf: 0.165 * L, zb: zH + 0.003, wk: 0.95, col: upperCol(0.045) },
      // 발등: 끈 자리를 따라 발목으로 올라감
      { y: base + 0.062, zf: 0.105 * L, zb: zH + 0.005, wk: 0.92, col: upperCol(0.062) },
    ];
    if (sp.collar > 0.1) {
      // 미드컷: 복사뼈를 덮고 발목을 감싸 올라감 (칼라 반폭 약 4.6 cm — 양말·정강이보다 굵고, 긴 바지 밑단 6 cm 안)
      slices.push(
        { y: base + 0.085, zf: 0.07 * L, zb: zH + 0.01, wk: 1.02, col: upperCol(0.085) },
        { y: top - 0.022, zf: 0.052 * L, zb: -0.054 * L, wk: 1.12, col: () => c },
        { y: top - 0.022, zf: 0.052 * L, zb: -0.054 * L, wk: 1.12, col: () => pad },
        { y: top, zf: 0.056 * L, zb: -0.058 * L, wk: 1.16, col: () => pad }
      );
    } else {
      slices.push(
        { y: top - 0.008, zf: 0.06 * L, zb: zH + 0.01, wk: 0.95, col: upperCol(0.07) },
        { y: top - 0.008, zf: 0.06 * L, zb: zH + 0.01, wk: 0.95, col: () => pad },
        { y: top, zf: 0.055 * L, zb: zH + 0.012, wk: 0.97, col: () => pad }
      );
    }
    const pos: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
    const cc = new THREE.Color();
    const push = (x: number, y: number, z: number, colHex: string) => {
      pos.push(x, y, z);
      cc.set(colHex);
      col.push(cc.r, cc.g, cc.b);
      // 앞볼(발가락 관절) 앞은 toe 뼈, 칼라 윗부분은 정강이와 반반 (발을 굽혀도 바지 밑단 밖으로 튀어나오지 않게)
      const wt = ss(0.09 * L, 0.15 * L, z);
      const ws = sp.collar > 0.1 ? 0.5 * ss(base + 0.07, top, y) : 0;
      si.push(R[fb], R[tb], R[sb], 0);
      sw.push(1 - wt - ws, wt, ws, 0);
    };
    for (const sl of slices) {
      for (let j = 0; j < N; j++) {
        const a = (j / N) * Math.PI * 2;
        const t = (1 - Math.cos(a)) / 2; // 0 뒤꿈치 → 1 앞코
        const z = sl.zb + (sl.zf - sl.zb) * t;
        const tf = (z - zH) / (zT - zH); // 발바닥 기준 위치 (폭 윤곽)
        const x = x0 + Math.sin(a) * halfW(THREE.MathUtils.clamp(tf, 0, 1)) * sl.wk + med * 0.007 * ss(0.4, 0.95, tf);
        let y = sl.y;
        // 칼라 곡선: 앞(혀)·뒤(아킬레스)가 높고 복사뼈 쪽이 낮음
        if (sl.y >= top - 0.023) y += (sp.collar > 0.1 ? 0.012 : 0.006) * Math.cos(a) ** 2 - 0.004;
        if (sl.y < top - 0.023 && sl.y > base + 0.06) y += 0.006 * Math.max(0, -Math.cos(a)); // 뒤꿈치 쪽이 조금 높게
        // 러그: 바닥 테두리 정점을 번갈아 들어 올림 (앞코 클라이밍 존은 매끈)
        if (sl.lugs && j % 2 === 1 && !(kind === "approach" && tf > 0.7)) y += sp.lug;
        // 토 스프링·뒤꿈치 깎음
        y += sp.spring * ss(0.62, 1, tf) ** 1.5 * (sl.y < base + 0.04 ? 1 : 0.6);
        if (sl.y <= sp.out) y += sp.bevel * ss(0.14, 0, tf);
        push(x, y, z, sl.col(z, a));
      }
    }
    for (let i = 0; i + 1 < slices.length; i++)
      for (let j = 0; j < N; j++) {
        const a0 = i * N + j, b0 = i * N + ((j + 1) % N), c0 = (i + 1) * N + j, d0 = (i + 1) * N + ((j + 1) % N);
        idx.push(a0, c0, b0, b0, c0, d0);
      }
    // 바닥 (가운데 점 부채꼴) · 신발 입구 (안쪽으로 오목, 어두운 안감)
    const bottom = pos.length / 3;
    push(x0 + med * 0.004, 0.002, (zH + zT) / 2, outsole);
    for (let j = 0; j < N; j++) idx.push(bottom, j, (j + 1) % N);
    const last = (slices.length - 1) * N;
    const lid = pos.length / 3;
    push(x0, top - 0.02, -0.004, inner);
    for (let j = 0; j < N; j++) idx.push(lid, last + ((j + 1) % N), last + j);
    // 입구 바로 안쪽 테를 안감색으로 (칼라 위가 비어 보이게) — 마지막 단면을 복제하지 않고 정점 색만
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("skinIndex", new THREE.Float32BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.addSkinned(g);
    // 끈: 발등 경사를 따라 가로줄 (어프로치는 앞코 가까이까지), 중등산화는 칼라 옆 금속 고리 한 쌍
    const instep = (zm: number) => {
      // 갑피 윗면 높이: 발등 단면들의 앞 끝(zf)과 높이를 이어 선형 보간
      const pts = slices.slice(5).map((s2) => [s2.zf, s2.y] as const).sort((p1, p2) => p1[0] - p2[0]);
      for (let i = 0; i + 1 < pts.length; i++)
        if (zm <= pts[i + 1][0]) {
          const t = THREE.MathUtils.clamp((zm - pts[i][0]) / Math.max(1e-6, pts[i + 1][0] - pts[i][0]), 0, 1);
          return { y: pts[i + 1][1] + (pts[i][1] - pts[i + 1][1]) * t, slope: Math.atan2(pts[i][1] - pts[i + 1][1], pts[i + 1][0] - pts[i][0]) };
        }
      return { y: pts[pts.length - 1][1], slope: 0 };
    };
    const laceZ = kind === "approach" ? [0.035, 0.07, 0.1, 0.13] : kind === "mid" ? [0.045, 0.075, 0.1] : [0.045, 0.075, 0.105];
    const lace = kind === "mid" || kind === "hiker" ? shade(c2, 1.6) : "#e8e4da";
    for (const z of laceZ) {
      const zm = z * L;
      const st = instep(zm);
      b.put(new THREE.BoxGeometry(0.03, 0.005, 0.009), lace, zm > 0.1 * L ? tb : fb, V(x0 + med * 0.004, st.y + 0.0005, zm), new THREE.Euler(-st.slope, 0, 0));
    }
    if (kind === "mid") {
      // 칼라 앞 금속 고리 + 끈 (칼라처럼 발 55 % · 정강이 45 %)
      _q.setFromEuler(new THREE.Euler(-0.5, 0, 0));
      _m.compose(V(x0, top - 0.024, 0.05 * L), _q, V(1, 1, 1));
      b.add(new THREE.BoxGeometry(0.05, 0.006, 0.008), "#9aa0a8", fb, _m.clone(), sb, () => 0.45);
    }
  }
}
// ------------------------------------------------------------------ slot_pack
/**
 * 배낭 (상품별 실제 모양):
 * - pack15 기본 데이팩: 작고 둥근 사각, 앞 지퍼 주머니, 손잡이 고리
 * - deuter Speed Lite 25: 좁고 길며 위가 둥글게 좁아짐, 앞면 X자 번지 줄, 옆 그물 주머니
 * - Osprey Talon 22: 둥근 패널 로딩, 앞면 큰 신축 '쇼빗' 주머니, 옆 신축 주머니, 날개형 허리 벨트
 * - Gregory Zulu 30: 등판이 몸에서 떨어진 그물(프리플로트) + 프레임, 위 덮개, 앞 신축 주머니
 * - Osprey Stratos 34: 크게 휜 프레임의 트램펄린 그물 등판(몸과 사이가 뜸), 떠 있는 위 덮개, 앞 신축 주머니, 바닥 레인커버 주머니
 */
/**
 * 레인 판초 (세트 의상 v2.30): 목에서 무릎까지 배낭째 덮는 망토 한 장. 배낭은 그리지 않고(안 보임) 등 뒤가 불룩한 단면으로 대신.
 * 위는 가슴·등 뼈, 아래 자락은 옷자락처럼 좌우 허벅지를 따라감(다리가 천을 뚫지 않게)
 */
function poncho(b: PartBuilder, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const R = b.rig.index;
  const k = S.height / 1.8;
  const B = S.shape;
  const hump = 0.05 + w.pack.liters / 300; // 배낭 크기만큼 등 뒤가 불룩
  const knee = J.shin_L.y + 0.07 * k;
  //   y,                    좌우 반지름,     앞 z,             뒤 z
  const rows: [number, number, number, number][] = [
    [J.neck.y - 0.03 * k, 0.075, 0.065, -0.07],
    [J.chest.y + 0.12 * k, 0.215 * B.shoulder, 0.135 * B.chestD, -0.16 - hump * 0.6],
    [J.chest.y, 0.25 * B.chest, 0.15 * B.chestD, -0.15 - hump * 1.3],
    [J.spine.y, 0.255 * B.chest, 0.16, -0.14 - hump * 1.25],
    [J.hips.y - 0.04 * k, 0.25 * B.hip, 0.17, -0.18 - hump * 0.5],
    [knee + 0.035, 0.26 * B.hip, 0.2, -0.22],
    [knee + 0.035, 0.26 * B.hip, 0.2, -0.22], // 같은 높이 두 줄: 아래 가장자리 띠 색이 칼같이 갈리게
    [knee, 0.262 * B.hip, 0.202, -0.222],
  ];
  const seg = 14;
  const pos: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [];
  const cMain = new THREE.Color(w.jacket.c), cEdge = new THREE.Color(w.jacket.c2);
  const vert = (r: number, a: number) => {
    const [y, rx, zf, zb] = rows[r];
    const cz = (zf + zb) / 2, rz = (zf - zb) / 2;
    const x = Math.sin(a) * rx, z = cz + Math.cos(a) * rz;
    pos.push(x, y, z);
    const cc = r >= rows.length - 2 ? cEdge : cMain;
    col.push(cc.r, cc.g, cc.b);
    // 뼈: 가슴 → 허리(spine) → 골반 → 허벅지(아래로 갈수록, 좌우로 나눠)
    if (y >= J.chest.y) { si.push(R.chest, 0, 0, 0); sw.push(1, 0, 0, 0); return; }
    if (y >= J.hips.y) {
      const t = ss(J.hips.y, J.chest.y, y);
      si.push(R.hips, R.spine, R.chest, 0);
      sw.push((1 - t) * 0.5, 0.5, t * 0.5, 0);
      return;
    }
    const down = ss(J.hips.y, knee, y);
    const xs = x / rx;
    const k2 = Math.min(0.85, 0.85 * down * (z < cz ? 0.75 : 1));
    const wl = k2 * ss(0.35, -0.35, xs), wr = k2 * ss(-0.35, 0.35, xs);
    si.push(R.hips, R.thigh_L, R.thigh_R, 0); sw.push(1 - wl - wr, wl, wr, 0);
  };
  const idx: number[] = [];
  for (let r = 0; r < rows.length; r++) for (let i = 0; i <= seg; i++) vert(r, (i / seg) * Math.PI * 2);
  for (let r = 0; r < rows.length - 1; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * (seg + 1) + i, c2 = a + seg + 1;
      idx.push(a, c2, a + 1, a + 1, c2, c2 + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("skinIndex", new THREE.Float32BufferAttribute(si, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.addSkinned(g);
}

function slotPack(b: PartBuilder, w: Record<Slot, Worn>) {
  if (w.jacket.kind === "poncho") return poncho(b, w);
  if (w.pack.kind === "none") return; // 배낭 없음 (두드림 온라인 직업 외형 "pack_none" — 본편은 늘 배낭을 멤)
  const S = b.rig.spec;
  const J = S.joint;
  const { c, c2, id, liters } = w.pack;
  const k = 0.82 + liters / 110;
  const mesh = shade(c, 0.62);
  const suspended = id === "gregory_zulu30" || id === "osprey_stratos34";
  const gap = suspended ? (id === "osprey_stratos34" ? 0.045 : 0.03) : 0;
  // 등 표면 z (slotTorso 의 가슴 고리 앞뒤 반지름 × 겉옷 부피 + 중심 0.004): 배낭이 등에 딱 붙게
  const fat = w.jacket.kind === "puff" ? 1.1 : w.jacket.kind !== "none" ? 1.04 : 1;
  const bodyBack = 0.004 - 0.12 * S.shape.chestD * fat;
  // 몸통 단면 [y, 좌우, 앞뒤] — 상품별
  type Prof = [number, number, number][];
  const prof: Prof =
    id === "deuter_speedlite"
      ? [[-0.22, 0.1, 0.058], [-0.16, 0.118, 0.072], [0.04, 0.115, 0.07], [0.15, 0.098, 0.06], [0.23, 0.07, 0.044], [0.265, 0.035, 0.024]]
      : id === "osprey_talon22"
        ? [[-0.2, 0.112, 0.06], [-0.15, 0.13, 0.078], [0.07, 0.126, 0.076], [0.16, 0.112, 0.068], [0.21, 0.082, 0.05], [0.235, 0.04, 0.026]]
        : id === "gregory_zulu30" || id === "osprey_stratos34"
          ? [[-0.23, 0.118, 0.066], [-0.17, 0.136, 0.084], [0.08, 0.132, 0.082], [0.17, 0.118, 0.072]]
          : [[-0.19, 0.11, 0.058], [-0.14, 0.126, 0.072], [0.08, 0.124, 0.07], [0.15, 0.106, 0.06], [0.185, 0.07, 0.04]];
  const rzMax = Math.max(...prof.map((p) => p[2])) * k;
  // 배낭 중심: 등 표면 - 배낭 반두께 - (그물 등판 틈) (+ 2 mm 눌림)
  const back = V(0, J.pack.y - 0.02, bodyBack - rzMax - gap + 0.002);
  const P = (x: number, y: number, z: number) => back.clone().add(V(x * k, y * k, z * k));
  // Stratos: 몸통이 위로 갈수록 뒤로 휨 (트램펄린 등판 프레임)
  const arch = (y: number) => (id === "osprey_stratos34" ? -0.03 * Math.cos((y / 0.23) * Math.PI * 0.5) : 0);
  b.tube(prof.map(([y, rx, rz]) => ({ c: P(0, y, arch(y)), rx: rx * k, rz: rz * k, col: c, b0: "pack" as BoneName })), 10);
  const top = prof[prof.length - 1][0];
  const rzAt = (y: number) => prof.reduce((best, p) => (Math.abs(p[0] - y) < Math.abs(best[0] - y) ? p : best))[2];
  const front = (y: number) => -rzAt(y) * k; // 앞면(몸에서 먼 쪽) z
  if (id === "gregory_zulu30" || id === "osprey_stratos34") {
    // 위 덮개 (떠 있는 뚜껑, 보조색 띠)
    const lid = new THREE.SphereGeometry(1, 10, 5);
    lid.scale(0.125 * k, 0.05 * k, 0.085 * k);
    b.put(lid, shade(c, 0.85), "pack", P(0, top + 0.03, -0.005 + arch(top)));
    b.put(new THREE.TorusGeometry(1, 0.08, 3, 8), c2, "pack", P(0, top + 0.02, arch(top)), new THREE.Euler(Math.PI / 2, 0, 0), V(0.126 * k, 0.086 * k, 0.12)); // 덮개 테
  }
  if (id === "deuter_speedlite") {
    // 앞면 X자 번지 줄 + 옆 그물 주머니
    for (const sgn of [-1, 1]) {
      const cord = new THREE.BoxGeometry(0.006, 0.3 * k, 0.006);
      b.put(cord, c2, "pack", P(0, 0.0, front(0) / k - 0.004), new THREE.Euler(0, 0, sgn * 0.55));
    }
  } else if (id === "pack15") {
    const pocket = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    pocket.scale(0.085 * k, 0.025, 0.09 * k);
    b.put(pocket, c2, "pack", P(0, -0.07, front(-0.07) / k + 0.004), new THREE.Euler(-Math.PI / 2, 0, 0));
    b.put(new THREE.TorusGeometry(0.02, 0.005, 3, 8, Math.PI), c2, "pack", P(0, top + 0.005, -0.01)); // 손잡이 고리
  } else {
    // 앞면 신축 '쇼빗' 주머니 (몸통보다 짙은 그물색, 아래 2/3)
    const sh = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    sh.scale(0.11 * k, 0.03, 0.15 * k);
    b.put(sh, mesh, "pack", P(0, -0.06, front(-0.06) / k + 0.006 + arch(-0.06)), new THREE.Euler(-Math.PI / 2, 0, 0));
  }
  // 옆 그물 주머니 (데이팩 제외)
  if (id !== "pack15")
    for (const sx of [-1, 1]) {
      const sp = new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2);
      sp.scale(0.06 * k, 0.025, 0.08 * k);
      b.put(sp, mesh, "pack", P(sx * (prof[1][1] - 0.005), -0.13, -0.01), new THREE.Euler(0, 0, -sx * Math.PI / 2));
    }
  // 몸에서 떨어진 그물 등판 + 양옆 프레임 (Zulu·Stratos)
  if (suspended) {
    const panel = new THREE.BoxGeometry(0.22 * k, 0.4 * k, 0.008);
    b.put(panel, shade(c2, 0.9), "pack", V(0, back.y + 0.0, bodyBack - 0.006));
    for (const sx of [-1, 1]) {
      // 프레임 막대: 얇은 상자 (v2.31: 캡슐 → 상자, 삼각형 예산)
      const fa = V(sx * 0.11 * k, back.y - 0.2 * k, bodyBack - 0.01), fbv = V(sx * 0.11 * k, back.y + 0.2 * k, bodyBack - 0.01 - gap * 0.7);
      _q.setFromUnitVectors(UP, fbv.clone().sub(fa).normalize());
      _m.compose(fa.clone().add(fbv).multiplyScalar(0.5), _q, V(1, fa.distanceTo(fbv), 1));
      b.add(new THREE.BoxGeometry(0.01, 1, 0.01), DARK, "pack", _m.clone());
    }
  }
  if (id === "osprey_stratos34") b.put(new THREE.BoxGeometry(0.12 * k, 0.03 * k, 0.05 * k), c2, "pack", P(0, prof[0][0] - 0.01, front(prof[0][0]) / k * 0.5)); // 레인커버 주머니
  // 어깨끈: 어깨 위로 넘어와 가슴 앞으로
  for (const sx of [-1, 1]) {
    // 몸 앞뒤 표면보다 1 cm 바깥 (옷에 묻히지 않게)
    const tp = J.chest.clone().add(V(sx * 0.082 * S.shape.chest, 0.05, 0.004));
    b.put(new THREE.TorusGeometry(0.12 * S.shape.chestD * fat + 0.01, 0.012, 3, 8, Math.PI), shade(c, 0.7), "chest", tp, new THREE.Euler(0, Math.PI / 2, 0), V(1, 1.3, 1));
  }
  // 허리 벨트: 22 L 이상 (Talon 은 날개형 패드, 큰 배낭은 두꺼운 패드)
  if (liters >= 22) {
    b.put(new THREE.TorusGeometry(1, 0.1, 3, 10, Math.PI * 1.3), shade(c, 0.7), "hips", J.hips.clone().add(V(0, 0.09, 0)), new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.85), V(0.16 * S.shape.hip, 0.12 * S.shape.hip, 0.2));
    if (liters >= 22 && id !== "deuter_speedlite")
      for (const sx of [-1, 1]) b.put(new THREE.BoxGeometry(0.012, 0.05, 0.08), id === "osprey_talon22" ? c2 : shade(c, 0.6), "hips", J.hips.clone().add(V(sx * 0.15 * S.shape.hip, 0.09, -0.02)));
  }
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
