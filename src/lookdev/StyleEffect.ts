import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";
import type { StylePost } from "./style";

/**
 * 스타일 화면 후처리 (한 번의 전체 화면 패스, 하급 화질에서도 그림).
 * 종이 결은 화면 좌표에 고정(실제 종이처럼) — 시간에 따라 움직이지 않아 깜빡임이 없다.
 * - watercolor: 물감 번짐(종이 결 따라 1~2 px 흔들림) · 가장자리 짙어짐(물감이 마르며 테) · 옅은 물감(종이 쪽으로) · 입자 고임
 * - sumuk: 밝기 → 먹의 농담 (지평선 밝기 = 한지색 기준, 시간대가 바뀌어도 하늘·안개는 여백) · 먹 번짐 · 한지 결 · 붉은 해만 색
 * - sketch: 연필 — 밝기 → 흑연 빗금 1~3겹(사선 / 반대 사선 / 가로, 종이에 고정·필압 흔들림) + 옅은 문지름, 종이 결에 선이 끊김, 색연필 기운 12 %
 * - minhwa: 민화 — 안료 색면(채도↑, 명도 4단계로 평평하게, 색상은 유지) · 안료 뭉침 얼룩 · 바랜 장지(누런 종이에 색이 스며 옅어짐)
 */
const fragment = /* glsl */ `
uniform float uRef;
uniform vec3 uFarInk;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn2(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 종이 결: 굵은 섬유 + 잔 입자 (화면 px 기준, 기기 픽셀 배율에 덜 민감하게 0.5 배)
float paperGrain(vec2 px){
  px *= 0.5;
  return vn2(px * 0.3) * 0.5 + vn2(px * 1.3) * 0.2 + vn2(px * vec2(0.06, 0.35)) * 0.3;
}
float lum3(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 toS(vec3 c){ return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
vec3 toL(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }

#ifdef POST_SUMUK
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
#else
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
#endif
  vec2 px = uv * resolution;
  float grain = paperGrain(px);
#if defined(POST_WATERCOLOR)
  // 물감 번짐: 종이 결 방향으로 이웃 색을 섞음
  vec2 w = vec2(vn2(px * 0.045), vn2(px * 0.045 + 17.3)) - 0.5;
  vec3 bled = texture2D(inputBuffer, uv + w * texelSize * 4.0).rgb;
  vec3 c = mix(inputColor.rgb, bled, 0.55);
  // 가장자리 짙어짐: 주변 평균과 밝기 차가 큰 곳(색 경계)에 물감이 고임
  vec2 o = texelSize * 3.0;
  vec3 m = (texture2D(inputBuffer, uv + vec2(o.x, 0.0)).rgb + texture2D(inputBuffer, uv - vec2(o.x, 0.0)).rgb
          + texture2D(inputBuffer, uv + vec2(0.0, o.y)).rgb + texture2D(inputBuffer, uv - vec2(0.0, o.y)).rgb) * 0.25;
  float edge = clamp(abs(lum3(toS(c)) - lum3(toS(m))) * 4.5 + length(toS(c) - toS(m)) * 2.0, 0.0, 1.0);
  vec3 cs = toS(c);
  cs = mix(cs, cs * cs * 0.92, edge * 0.7); // 테는 짙고 채도 높게
  // 옅은 물감: 종이 쪽으로 밝게, 채도는 살짝 올림 (물감 색이 맑게)
  cs = max(mix(vec3(lum3(cs)), cs, 1.15), 0.0);
  cs = 1.0 - (1.0 - cs) * 0.84;
  // 입자 고임: 물감이 짙은 곳일수록 종이 골에 알갱이
  float pig = 1.0 - lum3(cs);
  cs *= mix(1.0, 0.92 + 0.13 * grain, clamp(pig * 1.6, 0.0, 1.0));
  vec3 paper = vec3(0.985, 0.965, 0.92) * (0.975 + 0.03 * grain);
  cs *= paper;
  outputColor = vec4(toL(cs), inputColor.a);
#elif defined(POST_SUMUK)
  // 먹의 농담: 지평선(하늘·안개) 밝기를 한지 기준으로
  vec3 cs = toS(inputColor.rgb);
  float ref = max(uRef, 0.04);
  float ink = 1.0 - clamp(lum3(cs) / ref, 0.0, 1.0);
  // v2.25: 옅은 먹(중간 회색 면)은 한지 여백으로 날리고 짙은 먹만 — 산수화처럼 윤곽·바위 결·그늘 깊은 곳에 먹이 모임
  // v2.32 원근 농담: 먼 곳(지형)은 옅은 먹을 날리지 않고 거의 그대로(선형) 살림 — 지형 셰이더의 층별 '최소 먹'이 회색 층으로 보이게.
  // 가까운 곳은 그대로 여백(초지 등), 하늘(깊이 1)은 한지
  float far = smoothstep(uFarInk.x, uFarInk.y, -getViewZ(depth)) * (1.0 - step(0.9999, depth));
  float inkRaw = ink;
  ink = mix(smoothstep(0.2, 0.95, ink), clamp((inkRaw - 0.03) / 0.85, 0.0, 1.0), far * uFarInk.z);
  // 먹 번짐: 종이 결로 흔든 이웃 네 곳의 먹을 조금 끌어옴 (경계가 붓으로 번진 듯)
  vec2 w = (vec2(vn2(px * 0.05), vn2(px * 0.05 + 9.1)) - 0.5) * 3.0 + 1.5;
  float nb = 0.0;
  for (int k = 0; k < 4; k++) {
    float a = float(k) * 1.5708 + 0.6;
    vec2 d = vec2(cos(a), sin(a)) * w * texelSize;
    nb = max(nb, 1.0 - clamp(lum3(toS(texture2D(inputBuffer, uv + d).rgb)) / ref, 0.0, 1.0));
  }
  ink = max(ink, smoothstep(0.2, 0.95, nb) * 0.55);
  // 마른 붓(갈필, v2.25): 가로로 긴 붓 자국 결 — 중간 농도의 먹에서 종이가 긁힌 듯 비침
  float brush = vn2(px * vec2(0.012, 0.22)) * 0.6 + vn2(px * vec2(0.03, 0.5)) * 0.4;
  float mid = smoothstep(0.08, 0.35, ink) * (1.0 - smoothstep(0.7, 0.95, ink));
  ink *= mix(1.0, mix(0.78, 1.05, brush), mid);
  ink *= mix(0.82, 1.06, grain);
  ink = clamp(pow(ink, 0.78), 0.0, 1.0);
  vec3 paper = vec3(0.93, 0.905, 0.835) * (0.975 + 0.035 * grain);
  vec3 sumi = vec3(0.075, 0.07, 0.068);
  vec3 o = mix(paper, sumi, ink);
  // 붉은 해 (하늘 셰이더가 그린 진한 빨강만 색을 남김)
  vec3 lc = inputColor.rgb;
  float red = smoothstep(0.25, 0.4, lc.r) * (1.0 - smoothstep(0.03, 0.07, max(lc.g, lc.b))) * step(0.9999, depth); // 하늘(해)만 — 옷 등 붉은 물체는 먹으로
  o = mix(o, vec3(0.74, 0.16, 0.1) * (0.94 + 0.08 * grain), red);
  outputColor = vec4(toL(o), inputColor.a);
#elif defined(POST_SKETCH)
  vec3 cs = toS(inputColor.rgb);
  float l = lum3(cs);
  // 어둡기 (지평선 밝기 = 흰 종이 기준 — 시간대가 바뀌어도 하늘은 도화지)
  float tone = 1.0 - clamp(l / max(uRef, 0.05), 0.0, 1.0);
  // 연필 빗금: 화면(종이)에 고정된 선. 손 떨림처럼 선 간격·위치를 천천히 흔듦
  vec2 q = px * 0.5;
  float wob = (vn2(q * 0.035) - 0.5) * 2.4;
  float press = mix(0.55, 1.0, vn2(q * vec2(0.02, 0.09)));        // 필압 (선마다 진하기가 다름)
  float s1 = abs(fract((q.x + q.y + wob) / 5.0) - 0.5) * 2.0;     // 사선 /
  float s2 = abs(fract((q.x - q.y - wob) / 5.0) - 0.5) * 2.0;     // 반대 사선 (역방향)
  float s3 = abs(fract((q.y + wob * 0.5) / 3.6) - 0.5) * 2.0;     // 가로 (가장 어두운 곳)
  float h1 = 1.0 - smoothstep(0.18, 0.42, s1);
  float h2 = 1.0 - smoothstep(0.18, 0.42, s2);
  float h3 = 1.0 - smoothstep(0.2, 0.45, s3);
  float g = h1 * smoothstep(0.12, 0.32, tone);
  g = max(g, h2 * smoothstep(0.38, 0.58, tone));
  g = max(g, h3 * smoothstep(0.66, 0.88, tone) * 0.75);
  g *= press;
  // 흑연 문지름(옅은 바탕 톤) + 종이 결(골에는 흑연이 덜 묻음)
  g = max(g, tone * 0.26);
  g = min(g, 0.82); // 가장 어두운 곳도 흑연이 꽉 차지 않게 (종이가 비침)
  g *= mix(0.62, 1.08, smoothstep(0.25, 0.75, grain));
  vec3 paper = vec3(0.965, 0.955, 0.93) * (0.975 + 0.03 * grain);
  vec3 graphite = vec3(0.27, 0.27, 0.29);
  vec3 o = mix(paper, graphite, clamp(g, 0.0, 1.0));
  // 색연필 기운: 원래 색상을 아주 옅게 (흑백 그림에 살짝 칠한 정도)
  vec3 hue = cs / max(l, 0.05);
  o *= mix(vec3(1.0), clamp(hue, 0.6, 1.4), 0.12 * (1.0 - g * 0.5));
  outputColor = vec4(toL(o), inputColor.a);
#elif defined(POST_MINHWA)
  vec3 cs = toS(inputColor.rgb);
  float l = lum3(cs);
  // 광물 안료 색면: 채도를 올리고 명도만 4단계로 (색상은 그대로 — 석청·석록·황토·주홍이 평평한 면으로)
  vec3 col = max(mix(vec3(l), cs, 1.3), 0.0);
  float q = clamp((floor(l * 4.0) + 0.6) / 4.0, 0.1, 0.98);
  col *= clamp(q / max(l, 0.03), 0.55, 1.6);
  // 그늘은 쪽빛 쪽으로 (먹을 섞지 않은 맑은 그늘)
  col = mix(col, col * vec3(0.78, 0.86, 1.04), (1.0 - smoothstep(0.25, 0.55, q)) * 0.5);
  // 안료 뭉침: 붓으로 칠한 면 안의 짙고 옅은 얼룩 (화면=종이에 고정)
  float blot = vn2(px * 0.018) * 0.6 + vn2(px * 0.07) * 0.4;
  col *= mix(0.9, 1.07, blot);
  // 바랜 장지: 누런 종이에 곱해지고, 오래되어 색이 종이 쪽으로 옅어짐
  vec3 paper = vec3(0.94, 0.88, 0.74) * (0.965 + 0.05 * grain);
  col = clamp(col, 0.0, 1.0) * mix(vec3(1.0), paper, 0.9);
  col = mix(col, paper, 0.1);
  outputColor = vec4(toL(col), inputColor.a);
#else
  outputColor = inputColor;
#endif
}
`;

/** 수묵화 기준 밝기 (지평선 색 지각 밝기, Scene 의 Atmosphere 가 매 프레임 넣음) */
export const styleFx = {
  uRef: new THREE.Uniform(0.8),
  /** 수묵화 원근 농담 (v2.32): x~y m 사이에서 먼 지형의 옅은 먹을 살리는 정도 z (0 = 예전처럼 여백으로 날림) */
  uFarInk: new THREE.Uniform(new THREE.Vector3(700, 2600, 1)),
};

export class StyleEffect extends Effect {
  constructor(mode: Exclude<StylePost, null>) {
    super("StyleEffect", fragment, {
      attributes: mode === "sumuk" ? EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH : EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.NORMAL,
      defines: new Map([[`POST_${mode.toUpperCase()}`, "1"]]),
      uniforms: new Map<string, THREE.Uniform>([["uRef", styleFx.uRef], ["uFarInk", styleFx.uFarInk]]),
    });
  }
}
