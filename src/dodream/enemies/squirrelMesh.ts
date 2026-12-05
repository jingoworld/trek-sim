import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 변이 다람쥐 모델 (코드로 만든 낮은 폴리곤, 정점 색).
 * 다람쥐(Tamias sibiricus): 주황빛 갈색 몸, 등에 검은 줄 5개(사이사이 밝은 줄), 흰 배, 꼬리.
 * 변이체는 약 1.2 m (원래 몸길이 약 15 cm 의 여러 배) — 정화되면 작아지며 변이 부위(보라 수정·붉은 눈)가 사라진다.
 *
 * body: 원래 다람쥐 (정화 후에도 남는 부분) — 지형과 같은 2단 셀 재질
 * mutant: 변이 부위 — 스스로 빛나는 단색 (그림자 없음)
 * 모델은 +z 를 바라보고, 원점은 발밑.
 */
const C = {
  fur: new THREE.Color("#b8743c"),
  furDark: new THREE.Color("#8a5428"),
  stripe: new THREE.Color("#33241a"),
  light: new THREE.Color("#e9cf9e"),
  belly: new THREE.Color("#f2e3c6"),
  nose: new THREE.Color("#2a1c16"),
  eye: new THREE.Color("#141010"),
  crystal: new THREE.Color("#9b5cff"),
  crystal2: new THREE.Color("#d2a8ff"),
  glowEye: new THREE.Color("#ff3355"),
};

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();

export function part(g: THREE.BufferGeometry, color: THREE.Color, pos: [number, number, number], scale: [number, number, number], rot: [number, number, number] = [0, 0, 0]) {
  let geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute("uv");
  tmpE.set(...rot);
  tmpQ.setFromEuler(tmpE);
  tmpM.compose(new THREE.Vector3(...pos), tmpQ, new THREE.Vector3(...scale));
  geo = geo.applyMatrix4(tmpM);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(col, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

export const MUTANT_SCALE = 1.35;
const sphere = (w = 10, h = 7) => new THREE.SphereGeometry(1, w, h);

export function buildSquirrel(): { body: THREE.BufferGeometry; mutant: THREE.BufferGeometry } {
  const B: THREE.BufferGeometry[] = [];
  // 몸통·배
  B.push(part(sphere(12, 8), C.fur, [0, 0.3, 0], [0.26, 0.24, 0.42]));
  B.push(part(sphere(), C.belly, [0, 0.23, 0.04], [0.2, 0.16, 0.34]));
  // 등줄무늬: 검은 줄 3 + 밝은 줄 2 (얇은 타원체를 등에 얹음)
  B.push(part(sphere(8, 5), C.stripe, [0, 0.515, -0.03], [0.04, 0.035, 0.36]));
  for (const s of [-1, 1]) {
    B.push(part(sphere(8, 5), C.light, [s * 0.075, 0.5, -0.03], [0.035, 0.03, 0.33], [0, 0, s * 0.3]));
    B.push(part(sphere(8, 5), C.stripe, [s * 0.14, 0.465, -0.03], [0.035, 0.03, 0.31], [0, 0, s * 0.6]));
  }
  // 머리·주둥이·코·귀·눈
  B.push(part(sphere(12, 8), C.fur, [0, 0.47, 0.38], [0.19, 0.18, 0.21]));
  B.push(part(sphere(), C.belly, [0, 0.43, 0.54], [0.1, 0.085, 0.1]));
  B.push(part(sphere(6, 4), C.nose, [0, 0.46, 0.635], [0.03, 0.025, 0.025]));
  B.push(part(sphere(8, 5), C.stripe, [0, 0.62, 0.36], [0.035, 0.02, 0.12]));
  for (const s of [-1, 1]) {
    B.push(part(new THREE.ConeGeometry(1, 1, 6), C.furDark, [s * 0.1, 0.66, 0.33], [0.055, 0.11, 0.04], [0, 0, -s * 0.25]));
    B.push(part(sphere(6, 4), C.eye, [s * 0.11, 0.51, 0.5], [0.03, 0.035, 0.025]));
    // 눈 옆 줄무늬 (다람쥐 얼굴 특징)
    B.push(part(sphere(6, 4), C.light, [s * 0.12, 0.47, 0.49], [0.02, 0.015, 0.06]));
  }
  // 다리: 앞다리 가늘게, 뒷다리 허벅지 크게
  for (const s of [-1, 1]) {
    B.push(part(sphere(8, 5), C.furDark, [s * 0.12, 0.11, 0.26], [0.05, 0.12, 0.05]));
    B.push(part(sphere(8, 6), C.fur, [s * 0.15, 0.2, -0.18], [0.12, 0.15, 0.17]));
    B.push(part(sphere(6, 4), C.furDark, [s * 0.14, 0.035, -0.07], [0.055, 0.035, 0.1]));
  }
  // 꼬리: 등 뒤로 둥글게 말아 올림
  const tail: [number, number, number, number][] = [
    [0.36, -0.42, 0.11, 0],
    [0.55, -0.56, 0.135, 0],
    [0.77, -0.55, 0.15, 0],
    [0.95, -0.43, 0.135, 1],
  ];
  for (const [y, z, r, tip] of tail) B.push(part(sphere(8, 6), tip ? C.furDark : C.fur, [0, y, z], [r * 0.85, r, r]));

  const M: THREE.BufferGeometry[] = [];
  // 변이: 등뼈를 따라 솟은 보라 수정, 꼬리 끝 수정, 붉게 빛나는 눈
  const spikes: [number, number, number, number, number][] = [
    // y, z, 크기, 좌우, 기울기
    [0.6, 0.18, 0.2, 0, -0.35],
    [0.6, 0.0, 0.26, 0, -0.45],
    [0.57, -0.18, 0.22, 0, -0.55],
    [0.54, 0.08, 0.15, -0.12, -0.4],
    [0.54, 0.08, 0.15, 0.12, -0.4],
    [0.5, -0.12, 0.14, -0.15, -0.5],
    [0.5, -0.12, 0.14, 0.15, -0.5],
    [1.05, -0.38, 0.2, 0, -0.9],
    [0.86, -0.62, 0.16, 0, -1.6],
  ];
  spikes.forEach(([y, z, s, x, tilt], i) =>
    M.push(part(new THREE.ConeGeometry(1, 1, 5), i % 2 ? C.crystal2 : C.crystal, [x, y + s * 0.35, z], [s * 0.28, s, s * 0.28], [tilt, 0, -x * 3]))
  );
  for (const s of [-1, 1]) M.push(part(sphere(6, 4), C.glowEye, [s * 0.112, 0.512, 0.505], [0.04, 0.045, 0.03]));

  // 쿼터뷰에서 잘 보이도록 변이체 크기 1.35배 (몸길이 약 1.2 m)
  const body = mergeGeometries(B)!.scale(MUTANT_SCALE, MUTANT_SCALE, MUTANT_SCALE);
  body.computeVertexNormals();
  const mutant = mergeGeometries(M)!.scale(MUTANT_SCALE, MUTANT_SCALE, MUTANT_SCALE);
  mutant.computeVertexNormals();
  return { body, mutant };
}
