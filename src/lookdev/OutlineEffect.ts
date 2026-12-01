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
  e *= 1.0 - smoothstep(uFadeStart, uFadeEnd, zmin);
  outputColor = vec4(mix(inputColor.rgb, uInkColor, e * uInk), inputColor.a);
}
`;

export class OutlineEffect extends Effect {
  constructor(thickness = 1.2, threshold = 0.035) {
    super("OutlineEffect", fragment, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ["uThickness", new THREE.Uniform(thickness)],
        ["uThreshold", new THREE.Uniform(threshold)],
        ["uInk", new THREE.Uniform(0.85)],
        ["uInkColor", new THREE.Uniform(new THREE.Color(INK_HEX))],
        ["uFadeStart", new THREE.Uniform(6000)],
        ["uFadeEnd", new THREE.Uniform(16000)],
      ]),
    });
  }
  /** 잉크 세기 0~1 (시간대 프리셋) */
  set ink(v: number) {
    (this.uniforms.get("uInk") as THREE.Uniform).value = v;
  }
}
