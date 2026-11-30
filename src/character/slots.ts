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
  b.seg("neck", J.neck.clone().add(V(0, -0.03, 0)), J.head.clone().add(V(0, 0.04, 0)), 0.043, skin, 6);
  b.put(new THREE.SphereGeometry(R, 10, 8), skin, "head", hc, null, V(0.97, 1.06, 1));
  if (w.glasses.kind === "none")
    for (const sx of [-1, 1]) b.put(new THREE.BoxGeometry(0.036, 0.011, 0.012), INK_FACE, "head", hc.clone().add(V(sx * R * 0.36, 0.0, R * 0.93)), new THREE.Euler(0, sx * 0.3, 0));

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

// ------------------------------------------------------------------ slot_torso
function slotTorso(b: PartBuilder, look: Appearance, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const skin = skinHex(look.skin);
  const jacketOn = w.jacket.kind !== "none";
  const shirt = jacketOn ? w.jacket.c : w.top.c;
  const sleeveLower = jacketOn || w.top.kind === "long" ? shirt : skin;
  const harness = w.safety.tags.includes("harness");
  const puff = w.jacket.kind === "puff";
  const fat = puff ? 1.08 : 1;

  // 몸통: 배(spine) + 가슴(chest) 두 덩어리 (가슴이 넓은 역삼각형, 허리는 가늘게)
  const ab = new THREE.CapsuleGeometry(1, 0.6, 2, 8);
  b.put(ab, shirt, "spine", J.spine.clone().add(V(0, 0.02, 0)), null, V(S.waistW * fat, 0.1, S.torsoD * 0.92 * fat));
  const ch = new THREE.CapsuleGeometry(1, 0.55, 2, 8);
  b.put(ch, shirt, "chest", J.chest.clone().add(V(0, 0.07, 0)), null, V(S.torsoW * fat, 0.12, S.torsoD * fat));
  // 어깨 덩어리 (팔과 몸통 이음)
  for (const s of ["L", "R"] as const) {
    const u = J[`upperarm_${s}`];
    b.put(new THREE.IcosahedronGeometry(S.upperArmR * 1.25 * fat, 1), shirt, "chest", u.clone().add(V(0, 0.005, 0)));
  }
  // 겉옷 장식
  const { kind, c, c2 } = w.jacket;
  const front = S.torsoD * fat;
  if (kind === "shell" || kind === "wind" || kind === "soft")
    b.put(new THREE.BoxGeometry(0.013, 0.36, 0.012), kind === "shell" ? c2 : shade(c, 0.7), "chest", J.chest.clone().add(V(0, 0.0, front * 0.98)));
  if (kind === "shell") b.put(new THREE.TorusGeometry(0.085, 0.035, 4, 8, Math.PI), c, "chest", J.neck.clone().add(V(0, 0.0, -0.06)), new THREE.Euler(-0.4, 0, 0));
  if (kind === "soft" || kind === "wind") b.put(new THREE.CylinderGeometry(0.062, 0.075, 0.06, 8, 1, true), c, "chest", J.neck.clone().add(V(0, -0.01, 0)));
  if (puff)
    [-0.12, 0.0, 0.12].forEach((dy) =>
      b.put(new THREE.TorusGeometry(1, 0.13, 3, 12), shade(c, 0.82), "chest", J.chest.clone().add(V(0, dy, 0)), new THREE.Euler(Math.PI / 2, 0, 0), V(S.torsoW * fat, S.torsoD * fat, 0.14))
    );
  if (!jacketOn) b.put(new THREE.TorusGeometry(0.058, 0.012, 3, 10), shade(shirt, 0.85), "chest", J.neck.clone().add(V(0, -0.035, 0)), new THREE.Euler(Math.PI / 2, 0, 0));

  // 팔: 윗팔(소매) · 아랫팔(긴소매/맨살) · 손(하네스를 차면 장갑)
  for (const s of ["L", "R"] as const) {
    const u = J[`upperarm_${s}`];
    const f = J[`forearm_${s}`];
    const h = J[`hand_${s}`];
    b.seg(`upperarm_${s}`, u, f, S.upperArmR * fat, shirt, 6);
    b.seg(`forearm_${s}`, f, h, S.foreArmR * (jacketOn ? fat : 1), sleeveLower, 6);
    if (!jacketOn && w.top.kind !== "long") b.put(new THREE.CylinderGeometry(S.upperArmR * 1.12, S.upperArmR * 1.12, 0.05, 6, 1, true), shirt, `upperarm_${s}`, f.clone().lerp(u, 0.45));
    b.put(new THREE.IcosahedronGeometry(S.handR, 1), harness ? DARK : skin, `hand_${s}`, h.clone().add(V(0, -0.05, 0.005)), null, V(0.8, 1.15, 0.95));
    // 스틱 (손 부착물): 손잡이(보조색) + 대
    if (w.poles.kind !== "none") {
      const hp = h.clone().add(V(0, -0.05, 0.02));
      b.put(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 5), w.poles.c2, `hand_${s}`, hp);
      const tip = hp.clone().add(V(0, -1.05, 0.3));
      b.seg(`hand_${s}`, hp.clone().add(V(0, -0.05, 0.014)), tip, 0.008, w.poles.c, 4);
    }
  }

  // 버프·스카프: 목 둘레 + 뒤로 날리는 두 마디 (scarf_1·2 스프링 뼈)
  const scarf = shade(w.top.c, 0.75);
  b.put(new THREE.CylinderGeometry(0.058, 0.066, 0.06, 8, 1, true), scarf, "neck", J.neck.clone().add(V(0, -0.005, 0)));
  b.seg("scarf_1", J.scarf_1, J.scarf_2, 0.016, scarf, 4, 2.2, 0.6);
  b.seg("scarf_2", J.scarf_2, J.scarf_2.clone().add(V(0, -0.11, -0.04)), 0.014, scarf, 4, 2.0, 0.6);
}

// ------------------------------------------------------------------ slot_legs
function slotLegs(b: PartBuilder, look: Appearance, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const skin = skinHex(look.skin);
  const pants = w.pants.c;
  const shorts = w.pants.kind === "shorts";
  const harness = w.safety.tags.includes("harness");
  b.put(new THREE.SphereGeometry(1, 10, 6), pants, "hips", J.hips.clone().add(V(0, 0.0, 0)), null, V(S.hipW, 0.1, S.torsoD * 0.95));
  for (const s of ["L", "R"] as const) {
    const t = J[`thigh_${s}`];
    const k = J[`shin_${s}`];
    const f = J[`foot_${s}`];
    b.seg(`thigh_${s}`, t, k, S.thighR, pants, 7);
    if (shorts) b.put(new THREE.CylinderGeometry(S.thighR * 1.08, S.thighR * 1.12, 0.06, 7, 1, true), shade(pants, 0.85), `thigh_${s}`, k.clone().lerp(t, 0.55));
    b.seg(`shin_${s}`, k, f.clone().add(V(0, 0.03, 0)), S.shinR, shorts ? skin : pants, 6);
    if (harness) b.put(new THREE.TorusGeometry(S.thighR * 1.15, 0.013, 3, 10), w.safety.c2, `thigh_${s}`, t.clone().lerp(k, 0.18), new THREE.Euler(Math.PI / 2 + 0.25, 0, 0));
  }
  if (harness) {
    // 허리띠
    b.put(new THREE.TorusGeometry(1, 0.13, 3, 14), w.safety.c2, "hips", J.hips.clone().add(V(0, 0.07, 0)), new THREE.Euler(Math.PI / 2, 0, 0), V(S.hipW * 1.08, S.torsoD * 1.05, 0.2));
    // 랜야드 두 줄: 아래 끝은 하네스(hips), 위 끝은 카라비너(clip_A/B) — 길이가 늘어나는 끈
    const tie = J.hips.clone().add(V(0, 0.02, S.torsoD));
    for (const clip of ["clip_A", "clip_B"] as const) {
      const g = new THREE.BoxGeometry(0.022, 1, 0.012, 1, 1, 1);
      g.translate(0, 0.5, 0);
      // 쉬는 자세: 끈 방향 = 하네스 → 카라비너, 길이 = 두 점 사이
      const to = J[clip].clone().sub(tie);
      const len = to.length();
      _q.setFromUnitVectors(UP, to.clone().normalize());
      _m.compose(tie, _q, V(1, len, 1));
      b.add(g, "#f07020", "hips", _m.clone(), clip, (p) => p.y);
      b.put(new THREE.TorusGeometry(0.034, 0.008, 3, 8), "#bfc4cc", clip, J[clip], new THREE.Euler(0, Math.PI / 2, 0));
    }
  }
}

// ------------------------------------------------------------------ slot_feet
function slotFeet(b: PartBuilder, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const { kind, c, c2 } = w.shoes;
  const L = S.footLen;
  const low = kind === "sneaker" || kind === "runner";
  const sole = kind === "runner" ? 0.05 : 0.03;
  for (const s of ["L", "R"] as const) {
    const a = S.joint[`foot_${s}`];
    const base = a.clone().add(V(0, -a.y, 0)); // 발바닥 = 땅
    // 밑창
    b.put(new THREE.BoxGeometry(0.105, sole, L), low ? c2 : DARK, `foot_${s}`, base.clone().add(V(0, sole / 2, L * 0.3)));
    // 갑피 (뒤꿈치~발등) + 앞코(toe 뼈)
    const up = low ? 0.075 : 0.095;
    b.put(new THREE.BoxGeometry(0.098, up, L * 0.62), c, `foot_${s}`, base.clone().add(V(0, sole + up / 2, L * 0.16)));
    b.put(new THREE.BoxGeometry(0.096, up * 0.75, L * 0.36), c, `toe_${s}`, base.clone().add(V(0, sole + up * 0.37, L * 0.58)));
    if (kind === "hiker") b.put(new THREE.BoxGeometry(0.1, 0.05, 0.05), c2, `toe_${s}`, base.clone().add(V(0, sole + 0.02, L * 0.74)));
    if (kind === "approach") b.put(new THREE.BoxGeometry(0.102, 0.035, L * 1.0), c2, `foot_${s}`, base.clone().add(V(0, sole + 0.015, L * 0.3)));
    if (kind === "mid") b.put(new THREE.CylinderGeometry(0.06, 0.066, 0.13, 7), c, `foot_${s}`, base.clone().add(V(0, 0.15, -0.01)));
  }
}

// ------------------------------------------------------------------ slot_pack
function slotPack(b: PartBuilder, w: Record<Slot, Worn>) {
  const S = b.rig.spec;
  const J = S.joint;
  const k = 0.8 + w.pack.liters / 100; // 15 L → 0.95, 34 L → 1.14
  const { c, c2 } = w.pack;
  const back = J.pack.clone().add(V(0, 0, -(S.torsoD * 0.2 + 0.07 * k)));
  b.put(new THREE.BoxGeometry(0.28 * k, 0.42 * k, 0.17 * k), c, "pack", back);
  b.put(new THREE.BoxGeometry(0.25 * k, 0.06 * k, 0.16 * k), c2, "pack", back.clone().add(V(0, 0.235 * k, 0.005)));
  b.put(new THREE.BoxGeometry(0.17 * k, 0.12 * k, 0.03), c2, "pack", back.clone().add(V(0, -0.09 * k, 0.095 * k)));
  // 어깨끈: 어깨 위로 넘어와 가슴 앞으로
  for (const sx of [-1, 1]) {
    const top = J.chest.clone().add(V(sx * 0.085, 0.16, 0));
    b.put(new THREE.TorusGeometry(S.torsoD * 1.05, 0.013, 3, 8, Math.PI), shade(c, 0.7), "chest", top.clone().add(V(0, -0.1, 0)), new THREE.Euler(0, Math.PI / 2, 0), V(1, 1.3, 1));
  }
  if (w.pack.liters >= 30) b.put(new THREE.TorusGeometry(1, 0.12, 3, 12, Math.PI * 1.3), shade(c, 0.7), "hips", J.hips.clone().add(V(0, 0.1, 0)), new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.85), V(S.hipW * 1.15, S.torsoD * 1.1, 0.2));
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
