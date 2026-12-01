import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";
import { INK_HEX } from "../shaders/sableTerrain";

// 깊이 불연속(능선 실루엣)에만 선을 긋는 Ligne claire 잉크 외곽선 (#1E1B18, 한 번의 전체 화면 패스).
// 지형 셰이더의 경사 꺾임 잉크(sableTerrain.ts)를 보태 먼 능선 실루엣을 또렷하게 한다.
const fragment = /* glsl */ `
uniform float uThickness;
uniform float uThreshold;
uniform float uInk;
uniform vec3 uInkColor;
uniform float uFadeStart;
uniform float uFadeEnd;
uniform float uPlanar;

float vz(vec2 uv){ return -getViewZ(readDepth(uv)); }

// 한 방향 표본: 이웃이 이 픽셀보다 (상대적으로) 가까우면 이 픽셀은 실루엣 바로 뒤 → 선
float edgeAt(float z0, vec2 uv, vec2 d, out float zn){
  zn = vz(uv + d);
  float rel = (z0 - zn) / max(zn, 1.0);
  return smoothstep(uThreshold, uThreshold * 2.5, rel);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
  float z0 = -getViewZ(depth);
  vec2 o = texelSize * uThickness;
  // v2.12: 6방향 최솟값(점 표본 → 계단·끊김) 대신 두 겹 고리(바깥 8 + 안쪽 4)의 평균 = 선 덮임 비율.
  // 선 가장자리가 픽셀 단위로 매끈하게 줄고(안티에일리어싱), 굵기가 방향과 무관하게 고르다
  float acc = 0.0;
  float zmin = z0;
  float zn;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982;
    acc += edgeAt(z0, uv, vec2(cos(a), sin(a)) * o, zn);
    zmin = min(zmin, zn);
  }
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5707963 + 0.7853982;
    acc += edgeAt(z0, uv, vec2(cos(a), sin(a)) * o * 0.5, zn) * 1.5;
    zmin = min(zmin, zn);
  }
  float e = clamp(acc / 14.0 * 4.0, 0.0, 1.0);
  if (uPlanar > 0.5) {
    // 평면 검사: 평면은 화면에서 깊이의 역수(1/z)가 직선으로 변하므로 2차 차분이 0.
    // 비스듬히 보이는 넓은 평면(호수·초지)을 윤곽으로 오인하지 않게. 단 깊이가 크게 끊긴 진짜 실루엣은 검사 없이 통과
    // (전에는 능선 위에서도 이 검사가 선을 군데군데 지워 찢어진 느낌이었음)
    float w0 = 1.0 / max(z0, 1e-3);
    float lap = abs(1.0 / max(vz(uv + vec2(o.x, 0.0)), 1e-3) + 1.0 / max(vz(uv - vec2(o.x, 0.0)), 1e-3) - 2.0 * w0);
    lap = max(lap, abs(1.0 / max(vz(uv + vec2(0.0, o.y)), 1e-3) + 1.0 / max(vz(uv - vec2(0.0, o.y)), 1e-3) - 2.0 * w0));
    float relMax = (z0 - zmin) / max(zmin, 1.0);
    e *= max(smoothstep(0.03, 0.12, lap / w0), smoothstep(uThreshold * 5.0, uThreshold * 12.0, relMax));
  }
  // 먼 선은 옅게 (멀리서 1~2 px 로 지글거리지 않게)
  e *= 1.0 - smoothstep(uFadeStart, uFadeEnd, zmin);
  outputColor = vec4(mix(inputColor.rgb, uInkColor, e * uInk), inputColor.a);
}
`;

export class OutlineEffect extends Effect {
  private strength: number;
  /** planar: 비스듬한 평면 오인 방지(2차 차분 검사). color·strength: 스타일별 선 색·세기 */
  constructor(thickness = 1.2, threshold = 0.035, planar = false, color = INK_HEX, strength = 1) {
    super("OutlineEffect", fragment, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ["uThickness", new THREE.Uniform(thickness)],
        ["uThreshold", new THREE.Uniform(threshold)],
        ["uInk", new THREE.Uniform(0.85)],
        ["uInkColor", new THREE.Uniform(new THREE.Color(color))],
        ["uFadeStart", new THREE.Uniform(2500)],
        ["uFadeEnd", new THREE.Uniform(14000)],
        ["uPlanar", new THREE.Uniform(planar ? 1 : 0)],
      ]),
    });
    this.strength = strength;
  }
  /** 잉크 세기 0~1 (시간대 프리셋) */
  set ink(v: number) {
    (this.uniforms.get("uInk") as THREE.Uniform).value = v * this.strength;
  }
}
