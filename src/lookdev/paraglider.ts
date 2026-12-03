import * as THREE from "three";
import { makeToonCharacterMaterial } from "../shaders/toonCharacter";

/**
 * 패러글라이더 날개 + 줄 (v2.30). 그리기 2번(날개 1 + 줄 1), 삼각형 약 100개. 비행할 때만 보임.
 * 날개: 조종사 위 약 7 m 에서 좌우로 활처럼 휜 얇은 띠(폭 약 8.6 m, 시위 2 m), 칸마다 두 색 띠. 툰 재질(2단 셀)
 * 줄: 날개 앞전 아래 8곳 → 조종사 어깨(카라비너) 두 점
 */
export function makeParaglider(c = "#e86a2a", c2 = "#f2ead8") {
  const g = new THREE.Group();
  const R = 5.6; // 날개 휨 반지름
  const span = 1.75; // 라디안
  // 날개 칸(셀)마다 정점을 따로 둬서 색 띠가 칼같이 갈리게: 좌우로 활처럼 휜 띠, 앞전(z+) ~ 뒷전(z-)
  const seg = 14;
  const pos: number[] = [], col: number[] = [];
  const ca = new THREE.Color(c), cb = new THREE.Color(c2);
  const P = (a: number, z: number) => [Math.sin(a) * R, 7.2 - R + Math.cos(a) * R - 0.25 * Math.abs(z - 0.3), z];
  for (let i = 0; i < seg; i++) {
    const a0 = -span / 2 + (i / seg) * span, a1 = -span / 2 + ((i + 1) / seg) * span;
    const cc = i % 3 === 1 ? cb : ca;
    const q = [P(a0, 1.2), P(a1, 1.2), P(a1, -0.8), P(a0, -0.8)];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...q[k]);
      col.push(cc.r, cc.g, cc.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = makeToonCharacterMaterial();
  m.side = THREE.DoubleSide;
  const wing = new THREE.Mesh(geo, m);
  g.add(wing);
  const lp: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = -span / 2 + 0.08 + (i / 7) * (span - 0.16);
    const x = Math.sin(a) * R;
    const y = 7.2 - R + Math.cos(a) * R;
    const sx = x < 0 ? -0.2 : 0.2;
    lp.push(x, y, 0.9, sx, 1.45, 0.05);
    lp.push(x, y, -0.5, sx, 1.45, 0.0);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: "#2a2620", transparent: true, opacity: 0.7 })));
  g.visible = false;
  return g;
}

export function disposeParaglider(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose?.();
  });
}
