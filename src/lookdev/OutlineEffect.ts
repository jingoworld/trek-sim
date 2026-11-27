import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";

// 깊이 불연속(능선 실루엣)에만 선을 긋는 만화풍 외곽선. 선 색 = 아래 색을 어둡게.
const fragment = /* glsl */ `
uniform float uThickness;
uniform float uThreshold;
uniform float uDarken;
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
  outputColor = vec4(mix(inputColor.rgb, inputColor.rgb * uDarken, e), inputColor.a);
}
`;

export class OutlineEffect extends Effect {
  constructor() {
    super("OutlineEffect", fragment, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ["uThickness", new THREE.Uniform(1.2)],
        ["uThreshold", new THREE.Uniform(0.035)],
        ["uDarken", new THREE.Uniform(0.55)],
        ["uFadeStart", new THREE.Uniform(9000)],
        ["uFadeEnd", new THREE.Uniform(30000)],
      ]),
    });
  }
  set darken(v: number) {
    (this.uniforms.get("uDarken") as THREE.Uniform).value = v;
  }
}
