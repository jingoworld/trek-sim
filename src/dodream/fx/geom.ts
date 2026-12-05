import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** 스킬 연출용 모양 (한 번만 만들어 돌려 씀). 모두 평평한 단색 — 툰·라인 아트 느낌 */

/** 바닥 마법진: 바깥 고리 + 안쪽 고리 + 눈금 8개 + 마름모 4개 (반지름 1, 바닥에 눕힘) */
export function glyphGeometry() {
  const parts: THREE.BufferGeometry[] = [new THREE.RingGeometry(0.9, 1, 48), new THREE.RingGeometry(0.56, 0.62, 40)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tick = new THREE.PlaneGeometry(0.05, 0.26);
    tick.translate(0, 0.76, 0);
    tick.rotateZ(a);
    parts.push(tick);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const d = new THREE.CircleGeometry(0.11, 4);
    d.scale(0.6, 1, 1);
    d.translate(0, 0.76, 0);
    d.rotateZ(a);
    parts.push(d);
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  g.rotateX(-Math.PI / 2);
  return g;
}

/** 소용돌이 장판: 굽은 팔 3개 (반지름 1) */
export function swirlGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let arm = 0; arm < 3; arm++) {
    const pts: number[] = [];
    const N = 18;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const a = arm * ((Math.PI * 2) / 3) + u * 2.6;
      const r = 0.15 + u * 0.82;
      const w = 0.07 * Math.sin(u * Math.PI) + 0.01;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      pts.push(nx * (r - w), nz * (r - w), nx * (r + w), nz * (r + w));
    }
    const pos = new Float32Array(N * 6 * 3);
    let k = 0;
    for (let i = 0; i < N; i++) {
      const a0 = [pts[i * 4], pts[i * 4 + 1]];
      const a1 = [pts[i * 4 + 2], pts[i * 4 + 3]];
      const b0 = [pts[i * 4 + 4], pts[i * 4 + 5]];
      const b1 = [pts[i * 4 + 6], pts[i * 4 + 7]];
      for (const v of [a0, a1, b1, a0, b1, b0]) {
        pos[k++] = v[0];
        pos[k++] = 0;
        pos[k++] = v[1];
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

/** 회복 + 모양 (세운 판, 두께 조금) */
export function plusGeometry() {
  const a = new THREE.BoxGeometry(1, 0.32, 0.12);
  const b = new THREE.BoxGeometry(0.32, 1, 0.12);
  return mergeGeometries([a, b])!;
}

/** 기절 별: 끝이 다섯 개인 납작한 별 */
export function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.42 : 1;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false }).center();
}

/** 투사체 꼬리: 뒤로 갈수록 가늘어지는 원뿔 (+z 가 앞, 길이 1) */
export function streakGeometry() {
  const g = new THREE.ConeGeometry(0.5, 1, 8, 1, true);
  g.rotateX(-Math.PI / 2); // 뾰족한 끝이 -z(뒤)
  g.translate(0, 0, -0.5);
  return g;
}

// ---------------------------------------------------------------- 떠오르는 피해 숫자
/** 0~9 와 "!" 를 그린 글자판 (흰 글자 + 진한 잉크 테두리) */
export function digitAtlas() {
  const W = 64;
  const H = 80;
  const cv = document.createElement("canvas");
  cv.width = W * 11;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.font = "900 64px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (let i = 0; i < 11; i++) {
    const ch = i < 10 ? String(i) : "!";
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#000";
    ctx.strokeText(ch, W * i + W / 2, H / 2 + 3);
    ctx.fillStyle = "#fff";
    ctx.fillText(ch, W * i + W / 2, H / 2 + 3);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/** 숫자 판: 화면을 향하는 사각형 (인스턴스마다 글자 aDigit, 가운데에서 몇 칸 aOff, 색 aCol) */
export function digitMaterial(tex: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      attribute float aDigit;
      attribute float aOff;
      attribute vec4 aCol;
      varying vec2 vUv;
      varying vec4 vCol;
      void main() {
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(instanceMatrix[0].xyz);
        c.xy += (position.xy + vec2(aOff * 0.62, 0.0)) * s;
        gl_Position = projectionMatrix * c;
        vUv = vec2((uv.x + aDigit) / 11.0, uv.y);
        vCol = aCol;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      varying vec2 vUv;
      varying vec4 vCol;
      void main() {
        vec4 t = texture2D(uTex, vUv);
        // 흰 글자 = 색, 검은 테두리 = 잉크색 (#1E1B18)
        vec3 c = mix(vec3(0.118, 0.106, 0.094), vCol.rgb, t.r);
        float a = t.a * vCol.a;
        if (a < 0.02) discard;
        gl_FragColor = vec4(c, a);
      }`,
  });
}
