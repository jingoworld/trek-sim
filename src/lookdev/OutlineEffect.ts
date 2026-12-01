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

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
  float z0 = -getViewZ(depth);
  vec2 o = texelSize * uThickness;
  float zmin = z0;
  zmin = min(zmin, vz(uv + vec2( o.x, 0.0)));
  zmin = min(zmin, vz(uv + vec2(-o.x, 0.0)));
  zmin = min(zmin, vz(uv + vec2(0.0,  o.y)));
  zmin = min(zmin, vz(uv + vec2(0.0, -o.y)));
  zmin = min(zmin, vz(uv + o * 0.7));
  zmin = min(zmin, vz(uv - o * 0.7));
  float rel = (z0 - zmin) / max(zmin, 1.0);
  float e = smoothstep(uThreshold, uThreshold * 2.5, rel);
  if (uPlanar > 0.5) {
    // 평면 검사: 평면은 화면에서 깊이의 역수(1/z)가 직선으로 변하므로 2차 차분이 0.
    // 비스듬히 보이는 넓은 평면(호수·초지)의 깊이 차를 윤곽으로 오인해 먹물 띠가 생기지 않게, 꺾이거나 끊긴 곳에만 선
    float w0 = 1.0 / max(z0, 1e-3);
    float lap = abs(1.0 / max(vz(uv + vec2(o.x, 0.0)), 1e-3) + 1.0 / max(vz(uv - vec2(o.x, 0.0)), 1e-3) - 2.0 * w0);
    lap = max(lap, abs(1.0 / max(vz(uv + vec2(0.0, o.y)), 1e-3) + 1.0 / max(vz(uv - vec2(0.0, o.y)), 1e-3) - 2.0 * w0));
    e *= smoothstep(0.06, 0.15, lap / w0);
  }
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
        ["uFadeStart", new THREE.Uniform(6000)],
        ["uFadeEnd", new THREE.Uniform(16000)],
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
