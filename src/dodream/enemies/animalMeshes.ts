import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { EnemyKind } from "../combat/combat";
import { buildSquirrel, part } from "./squirrelMesh";

/**
 * 액트 1 북한산 변이 동물 모델 (코드로 만든 낮은 폴리곤, 정점 색) — squirrelMesh.ts 와 같은 방식.
 * 모두 북한산국립공원에 실제로 사는 종의 생김새를 바탕으로 함:
 *  청설모(Sciurus vulgaris, 회갈색·귀 끝 술·큰 꼬리) · 장수말벌(Vespa mandarinia, 주황 머리·주황/검정 줄무늬 배)
 *  큰부리까마귀(Corvus macrorhynchos, 윤기 나는 검정·굵은 부리) · 너구리(Nyctereutes procyonoides, 회갈색·눈가 검은 무늬·검은 다리)
 *  들개(버려진 개 무리, 누런 갈색·선 귀) · 멧돼지(Sus scrofa, 흑갈색 뻣뻣한 털·등 갈기·주둥이·작은 엄니)
 *  살모사(Gloydius, 갈색 바탕에 둥근 짙은 얼룩·세모 머리)
 *
 * body: 원래 동물 (정화 후에도 남음) — 지형과 같은 2단 셀 재질
 * mutant: 변이 부위 (보라 수정·붉은 눈) — 스스로 빛나는 단색
 * 모델은 +z 를 바라보고 원점은 발밑. 크기 1 ≈ 몸길이 1.2 m (종별 크기는 데이터의 size 로 곱함).
 * 쿼터뷰·인스턴싱용이라 구는 낮은 분할(6~10)로 만들어 한 종 수백 삼각형.
 */
type Geo = { body: THREE.BufferGeometry; mutant: THREE.BufferGeometry };

const c = (h: string) => new THREE.Color(h);
const CRY = c("#9b5cff");
const CRY2 = c("#d2a8ff");
const EYE = c("#ff3355");
const sph = (w = 8, h = 5) => new THREE.SphereGeometry(1, w, h);
const cone = (n = 5) => new THREE.ConeGeometry(1, 1, n);
const box = () => new THREE.BoxGeometry(1, 1, 1);

/** 수정 하나 (y 는 뿌리 높이) */
function crystal(M: THREE.BufferGeometry[], x: number, y: number, z: number, s: number, tilt = -0.4, i = 0) {
  M.push(part(cone(), i % 2 ? CRY2 : CRY, [x, y + s * 0.35, z], [s * 0.28, s, s * 0.28], [tilt, 0, -x * 3]));
}
function eyes(M: THREE.BufferGeometry[], x: number, y: number, z: number, r: number) {
  for (const s of [-1, 1]) M.push(part(sph(6, 4), EYE, [s * x, y, z], [r, r * 1.1, r * 0.8]));
}
function finish(B: THREE.BufferGeometry[], M: THREE.BufferGeometry[]): Geo {
  const body = mergeGeometries(B)!;
  body.computeVertexNormals();
  const mutant = mergeGeometries(M)!;
  mutant.computeVertexNormals();
  return { body, mutant };
}

/** 청설모: 다람쥐보다 짙은 회갈색, 귀 끝 긴 술, 몸보다 큰 털북숭이 꼬리 */
function redSquirrel(): Geo {
  const fur = c("#5c4b42"), dark = c("#3a2f2a"), belly = c("#e6dccb"), nose = c("#1e1715");
  const B: THREE.BufferGeometry[] = [];
  B.push(part(sph(10, 7), fur, [0, 0.4, 0], [0.33, 0.3, 0.52]));
  B.push(part(sph(), belly, [0, 0.3, 0.08], [0.24, 0.2, 0.4]));
  B.push(part(sph(10, 7), fur, [0, 0.66, 0.5], [0.24, 0.23, 0.27]));
  B.push(part(sph(6, 4), belly, [0, 0.6, 0.7], [0.12, 0.1, 0.11]));
  B.push(part(sph(6, 4), nose, [0, 0.64, 0.8], [0.035, 0.03, 0.03]));
  for (const s of [-1, 1]) {
    B.push(part(cone(5), dark, [s * 0.13, 0.95, 0.44], [0.06, 0.22, 0.05], [0, 0, -s * 0.2])); // 귀 + 술
    B.push(part(sph(6, 4), nose, [s * 0.15, 0.71, 0.66], [0.04, 0.045, 0.03]));
    B.push(part(sph(6, 4), dark, [s * 0.15, 0.14, 0.33], [0.06, 0.15, 0.06]));
    B.push(part(sph(8, 5), fur, [s * 0.19, 0.25, -0.22], [0.15, 0.19, 0.22]));
  }
  // 큰 꼬리: 등 뒤로 S 자로 솟음
  const tail: [number, number, number][] = [
    [0.5, -0.56, 0.17],
    [0.78, -0.74, 0.22],
    [1.08, -0.72, 0.24],
    [1.32, -0.55, 0.2],
  ];
  tail.forEach(([y, z, r], i) => B.push(part(sph(8, 5), i === 3 ? dark : fur, [0, y, z], [r * 0.9, r, r])));
  const M: THREE.BufferGeometry[] = [];
  [0.18, 0, -0.2].forEach((z, i) => crystal(M, 0, 0.66, z, 0.26 - i * 0.03, -0.45, i));
  crystal(M, 0, 1.45, -0.5, 0.22, -0.9, 1);
  eyes(M, 0.152, 0.712, 0.665, 0.05);
  return finish(B, M);
}

/** 장수말벌: 주황 머리, 짙은 가슴, 주황·검정 줄무늬 배, 반투명 날개 두 쌍. 원점 = 나는 높이의 발밑 */
function hornet(): Geo {
  const orange = c("#e8902a"), yellow = c("#f2b836"), black = c("#1c1714"), brown = c("#4a3020"), wing = c("#d8e6ee");
  const B: THREE.BufferGeometry[] = [];
  B.push(part(sph(8, 6), orange, [0, 0.42, 0.42], [0.2, 0.19, 0.17])); // 머리
  B.push(part(sph(6, 4), black, [0, 0.36, 0.56], [0.09, 0.05, 0.05])); // 큰턱
  B.push(part(sph(8, 6), brown, [0, 0.45, 0.16], [0.2, 0.19, 0.22])); // 가슴
  // 배: 마디 4개, 주황/검정 번갈아
  const seg: [number, number, THREE.Color][] = [
    [-0.12, 0.24, yellow],
    [-0.3, 0.25, black],
    [-0.48, 0.21, orange],
    [-0.62, 0.14, black],
  ];
  for (const [z, r, col] of seg) B.push(part(sph(8, 5), col, [0, 0.4 + z * 0.15, z], [r, r * 0.92, r * 0.75]));
  for (const s of [-1, 1]) {
    B.push(part(sph(6, 3), wing, [s * 0.36, 0.62, 0.05], [0.36, 0.02, 0.13], [0, s * 0.35, s * 0.15]));
    B.push(part(sph(6, 3), wing, [s * 0.3, 0.6, -0.12], [0.26, 0.02, 0.09], [0, s * 0.6, s * 0.15]));
    B.push(part(cone(4), black, [s * 0.07, 0.6, 0.5], [0.02, 0.18, 0.02], [0.6, 0, -s * 0.4])); // 더듬이
    for (const z of [0.1, 0.22]) B.push(part(cone(4), black, [s * 0.14, 0.22, z], [0.025, 0.25, 0.025], [0, 0, s * 0.5])); // 다리
  }
  const M: THREE.BufferGeometry[] = [];
  M.push(part(cone(5), CRY, [0, 0.33, -0.8], [0.05, 0.22, 0.05], [-1.9, 0, 0])); // 수정 독침
  crystal(M, 0, 0.62, 0.16, 0.18, -0.3, 1);
  eyes(M, 0.13, 0.46, 0.5, 0.06);
  return finish(B, M);
}

/** 큰부리까마귀: 윤기 나는 청흑색 몸, 굵고 휜 부리, 펼친 날개, 부채꼴 꽁지 */
function crow(): Geo {
  const black = c("#1b1d26"), sheen = c("#2c3346"), beak = c("#26262a"), leg = c("#3a3a3e");
  const B: THREE.BufferGeometry[] = [];
  B.push(part(sph(10, 7), black, [0, 0.4, 0], [0.22, 0.22, 0.45]));
  B.push(part(sph(8, 6), black, [0, 0.52, 0.42], [0.17, 0.17, 0.18]));
  B.push(part(cone(6), beak, [0, 0.52, 0.66], [0.07, 0.24, 0.08], [Math.PI / 2 + 0.15, 0, 0])); // 굵은 부리
  B.push(part(box(), sheen, [0, 0.42, -0.58], [0.3, 0.03, 0.34], [0.15, 0, 0])); // 꽁지
  for (const s of [-1, 1]) {
    // 날개: 안쪽·바깥쪽 두 조각, 바깥 끝은 칼깃처럼 가늘게
    B.push(part(sph(8, 4), black, [s * 0.42, 0.5, 0.02], [0.32, 0.04, 0.2], [0, 0, s * 0.12]));
    B.push(part(sph(6, 3), sheen, [s * 0.85, 0.56, -0.06], [0.28, 0.03, 0.14], [0, s * 0.25, s * 0.18]));
    B.push(part(cone(4), leg, [s * 0.08, 0.13, 0.05], [0.025, 0.22, 0.025], [Math.PI, 0, 0]));
  }
  const M: THREE.BufferGeometry[] = [];
  crystal(M, 0, 0.58, 0.05, 0.24, -0.4, 0);
  crystal(M, -0.4, 0.52, 0, 0.16, -0.2, 1);
  crystal(M, 0.4, 0.52, 0, 0.16, -0.2, 1);
  eyes(M, 0.11, 0.58, 0.52, 0.045);
  return finish(B, M);
}

/** 너구리: 둥글고 털북숭이 회갈색, 눈가 검은 무늬, 검은 다리, 짧은 꼬리 */
function raccoon(): Geo {
  const fur = c("#7d6c58"), grizz = c("#ab9a80"), black = c("#24201c"), face = c("#d6c8b0");
  const B: THREE.BufferGeometry[] = [];
  B.push(part(sph(10, 7), fur, [0, 0.42, 0], [0.36, 0.33, 0.5]));
  B.push(part(sph(8, 5), grizz, [0, 0.6, -0.05], [0.26, 0.16, 0.38])); // 등 희끗한 털
  B.push(part(sph(10, 7), grizz, [0, 0.56, 0.5], [0.24, 0.22, 0.22]));
  B.push(part(sph(6, 4), face, [0, 0.5, 0.7], [0.1, 0.09, 0.12]));
  B.push(part(sph(6, 4), black, [0, 0.53, 0.82], [0.04, 0.035, 0.03]));
  for (const s of [-1, 1]) {
    B.push(part(sph(6, 4), black, [s * 0.11, 0.57, 0.66], [0.09, 0.06, 0.05], [0, 0, s * 0.3])); // 눈가 검은 무늬
    B.push(part(sph(6, 4), black, [s * 0.15, 0.75, 0.46], [0.07, 0.07, 0.04])); // 둥근 귀
    B.push(part(sph(6, 4), black, [s * 0.2, 0.14, 0.28], [0.07, 0.16, 0.07]));
    B.push(part(sph(6, 4), black, [s * 0.2, 0.14, -0.28], [0.08, 0.16, 0.08]));
  }
  B.push(part(sph(6, 4), fur, [0, 0.42, -0.55], [0.12, 0.12, 0.18]));
  B.push(part(sph(6, 4), black, [0, 0.4, -0.7], [0.08, 0.08, 0.08]));
  const M: THREE.BufferGeometry[] = [];
  [0.2, 0, -0.22].forEach((z, i) => crystal(M, (i - 1) * 0.08, 0.7, z, 0.24, -0.45, i));
  eyes(M, 0.11, 0.585, 0.7, 0.04);
  return finish(B, M);
}

/** 들개: 누런 갈색 몸, 밝은 가슴, 선 귀, 말려 올라간 꼬리, 가는 다리 */
function wildDog(): Geo {
  const tan = c("#b08a5a"), dark = c("#7a5a36"), light = c("#e2cfa6"), nose = c("#1e1a18");
  const B: THREE.BufferGeometry[] = [];
  B.push(part(sph(10, 6), tan, [0, 0.5, 0], [0.22, 0.22, 0.46]));
  B.push(part(sph(8, 5), light, [0, 0.46, 0.3], [0.17, 0.2, 0.16]));
  B.push(part(sph(8, 6), tan, [0, 0.74, 0.46], [0.15, 0.15, 0.17]));
  B.push(part(sph(6, 4), light, [0, 0.69, 0.64], [0.08, 0.07, 0.13]));
  B.push(part(sph(6, 4), nose, [0, 0.71, 0.76], [0.035, 0.03, 0.03]));
  for (const s of [-1, 1]) {
    B.push(part(cone(4), dark, [s * 0.08, 0.92, 0.43], [0.05, 0.14, 0.035], [0, 0, -s * 0.2]));
    for (const z of [0.3, -0.3]) B.push(part(sph(6, 4), z > 0 ? light : tan, [s * 0.12, 0.2, z], [0.05, 0.22, 0.06]));
  }
  B.push(part(sph(6, 4), tan, [0, 0.72, -0.48], [0.06, 0.2, 0.06], [-0.6, 0, 0]));
  B.push(part(sph(6, 4), light, [0, 0.86, -0.4], [0.055, 0.08, 0.055]));
  const M: THREE.BufferGeometry[] = [];
  [0.15, -0.05, -0.25].forEach((z, i) => crystal(M, 0, 0.68, z, 0.22, -0.5, i));
  eyes(M, 0.075, 0.79, 0.6, 0.035);
  return finish(B, M);
}

/** 멧돼지: 흑갈색 큰 몸, 등 갈기, 낮게 내민 머리와 주둥이, 흰 엄니, 짧은 다리 */
function boar(king: boolean): Geo {
  const fur = c("#4a3f36"), mane = c("#2c241f"), snout = c("#8a7062"), tusk = c("#efe6d2"), leg = c("#2a2420");
  const B: THREE.BufferGeometry[] = [];
  B.push(part(sph(10, 7), fur, [0, 0.42, -0.02], [0.3, 0.3, 0.5]));
  B.push(part(sph(8, 6), fur, [0, 0.46, 0.3], [0.28, 0.3, 0.26])); // 두툼한 어깨
  for (let i = 0; i < 5; i++) B.push(part(cone(4), mane, [0, 0.72 - i * 0.02, 0.32 - i * 0.16], [0.06, 0.14, 0.08], [-0.3, 0, 0]));
  B.push(part(cone(6), fur, [0, 0.38, 0.62], [0.18, 0.36, 0.18], [Math.PI / 2 + 0.2, 0, 0])); // 쐐기 머리
  B.push(part(new THREE.CylinderGeometry(1, 1, 1, 8), snout, [0, 0.32, 0.8], [0.075, 0.04, 0.075], [Math.PI / 2, 0, 0]));
  for (const s of [-1, 1]) {
    B.push(part(cone(4), tusk, [s * 0.08, 0.32, 0.74], king ? [0.035, 0.2, 0.035] : [0.02, 0.1, 0.02], [-0.4, 0, -s * 0.5]));
    B.push(part(cone(4), mane, [s * 0.1, 0.6, 0.5], [0.05, 0.1, 0.03], [-0.3, 0, -s * 0.4]));
    for (const z of [0.3, -0.3]) B.push(part(sph(6, 4), leg, [s * 0.15, 0.13, z], [0.065, 0.16, 0.07]));
  }
  B.push(part(cone(4), mane, [0, 0.45, -0.52], [0.03, 0.14, 0.03], [-2.2, 0, 0]));
  const M: THREE.BufferGeometry[] = [];
  const n = king ? 7 : 4;
  for (let i = 0; i < n; i++) crystal(M, (i % 2 ? -1 : 1) * (king ? 0.1 : 0.04), 0.66, 0.28 - i * (king ? 0.1 : 0.15), king ? 0.3 : 0.24, -0.5, i);
  eyes(M, 0.1, 0.5, 0.6, 0.035);
  return finish(B, M);
}

/** 살모사: 땅에 붙은 긴 몸(S 자), 갈색 바탕에 둥근 짙은 얼룩, 세모 머리 */
function viper(): Geo {
  const base = c("#8a6a4a"), blot = c("#4a3220"), belly = c("#c9b08a"), head = c("#6e5038");
  const B: THREE.BufferGeometry[] = [];
  const N = 11;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const z = 0.45 - u * 1.25;
    const x = Math.sin(u * Math.PI * 1.6) * 0.18;
    const r = 0.085 * (1 - u * 0.55);
    B.push(part(sph(6, 4), base, [x, r * 0.9, z], [r, r * 0.8, 0.09]));
    if (i % 2 === 0) B.push(part(sph(6, 3), blot, [x, r * 1.55, z], [r * 0.75, r * 0.25, 0.06]));
    B.push(part(sph(6, 3), belly, [x, r * 0.35, z], [r * 0.85, r * 0.3, 0.085]));
  }
  // 세모 머리: 납작한 4각뿔을 앞으로 눕힘
  B.push(part(cone(3), head, [0, 0.08, 0.58], [0.12, 0.22, 0.05], [Math.PI / 2, 0, Math.PI]));
  B.push(part(sph(6, 3), blot, [0, 0.12, 0.54], [0.06, 0.02, 0.06]));
  const M: THREE.BufferGeometry[] = [];
  for (let i = 1; i < 8; i += 2) {
    const u = i / (N - 1);
    crystal(M, Math.sin(u * Math.PI * 1.6) * 0.18, 0.12, 0.45 - u * 1.25, 0.14, -0.3, i);
  }
  eyes(M, 0.05, 0.11, 0.62, 0.025);
  return finish(B, M);
}

function grow(g: Geo, k: number): Geo {
  g.body.scale(k, k, k);
  g.mutant.scale(k, k, k);
  return g;
}

/** 종별 모델 (한 번만 만듦) */
export function buildAnimal(kind: EnemyKind): Geo {
  switch (kind) {
    case "squirrel": {
      // 기존 다람쥐는 1.35배로 키워져 있음 (몸길이 약 1.2 m) — 그대로
      return buildSquirrel();
    }
    case "redsquirrel":
      return redSquirrel();
    case "hornet":
      return grow(hornet(), 1.4); // 쿼터뷰에서 떼로 보이게 조금 크게
    case "crow":
      return crow();
    case "raccoon":
      return raccoon();
    case "wilddog":
      return wildDog();
    case "boar":
      return boar(false);
    case "boarking":
      return boar(true);
    case "viper":
      return grow(viper(), 1.45); // 가늘고 낮아 잘 안 보여서 키움
  }
}

/** 청설모가 던지는 잣송이 (원점 = 가운데) */
export function buildPinecone(): THREE.BufferGeometry {
  const brown = c("#7a5230"), dark = c("#4a3020");
  const B: THREE.BufferGeometry[] = [];
  B.push(part(sph(6, 5), brown, [0, 0, 0], [0.13, 0.17, 0.13]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    B.push(part(cone(4), dark, [Math.cos(a) * 0.1, (i % 2 ? 0.05 : -0.05), Math.sin(a) * 0.1], [0.04, 0.08, 0.04], [0, -a, Math.PI / 2]));
  }
  const g = mergeGeometries(B)!;
  g.computeVertexNormals();
  return g;
}

