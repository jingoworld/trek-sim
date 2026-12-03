import * as THREE from "three";
import { getRenderStyle, injectAtmosphere } from "../lookdev/materials";
import { INK_HEX, sable } from "./sableTerrain";

/**
 * 캐릭터·장비 툰 셰이더 (CLAUDE.md 1번, 7번).
 * - 본체: 정점 색(팔레트) × 2단 셀 셰이딩 (지형과 같은 그림자 경계·그림자 색조 uniform 을 공유 → 시간대가 바뀌면 함께 바뀜)
 *   PBR·법선맵·반사광 없음. 높이 안개도 지형과 같게
 * - 잉크 외곽선: Inverted Hull — 같은 기하를 뒷면만, 정점 셰이더에서 '외곽선 법선(inkNormal, 매끈하게 평균)' 방향으로 부풀림.
 *   두께는 카메라 거리 × 화각 보정에 비례(화면에서 일정한 픽셀 두께 — 미리보기처럼 화각이 좁아도 굵어지지 않음), 색 #1E1B18. 후처리 없음 → 모바일 부담 없음
 *   v2.31 (진우님 "외곽선이 찢어지고 만들다 만 느낌"): 기본 시점(10.5 m)에서 상한 2.2 cm 에 걸려 선이 1~2 px 로 가늘어져
 *   낮은 폴리곤 실루엣에서 군데군데 끊기던 것 → 상한을 올리고 화각 보정. 외곽선 법선은 slots.ts 에서 조각 사이까지 평균
 * 둘 다 SkinnedMesh 용 (three 의 스키닝 청크가 위치·법선을 먼저 변형한 뒤에 부풀림).
 */
export const toonChar = {
  /** 외곽선 두께: 카메라 거리 1 m 당 (m) */
  uInkWidth: { value: 0.0026 },
  /** 두께 하한·상한 (m, 화각 52° 기준) */
  uInkMin: { value: 0.0035 },
  uInkMax: { value: 0.06 },
  uInkColorC: { value: new THREE.Color(INK_HEX) },
  /** 외곽선 켜기 (실사 = 0: 사진 같은 풍경에 만화 선이 뜨지 않게) */
  uHullOn: { value: 1 },
  /**
   * 한 단계 림 라이트 (v2.30, 진우님 결정 '권장대로'): 그림자 쪽 실루엣 가장자리에 밝은 테 한 줄.
   * 시선-법선 프레넬을 한 번에 잘라(step) 만든 띠라 그러데이션·반사광 없음, 화면 깊이 텍스처·추가 패스 없음.
   * Sable 애니 스타일에서만 (다른 스타일·실사는 꺼짐). uRimWidth: 테 두께(프레넬 문턱), uRimStrength: 밝기 0~1
   */
  uRimWidth: { value: 0.36 },
  uRimStrength: { value: 0.8 },
};

/** 본체 재질: 정점 색 + 2단 셀 셰이딩 + 안개 */
export function makeToonCharacterMaterial() {
  // 정점 색(팔레트)만 — 얼굴은 그리지 않고 두상 형태로 (v2.4)
  const m = new THREE.MeshToonMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    injectAtmosphere(s, { albedo: "vec3(1.0)", noSeeThrough: true });
    s.uniforms.uRimWidth = toonChar.uRimWidth;
    s.uniforms.uRimStrength = toonChar.uRimStrength;
    // 림: Sable 평면 조명이 끝난 뒤(안개 전)에 — 그림자 띠 안의 가장자리만 '해 받은 색'으로 한 번 더 칠함
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", "uniform float uRimWidth; uniform float uRimStrength;\nvoid main() {")
      .replace(
        "vec3 V = vWPos - cameraPosition;",
        `#ifdef SABLE_ANIME
      {
        vec3 rn = normalize(vWNor);
        float fres = 1.0 - max(dot(rn, normalize(cameraPosition - vWPos)), 0.0);
        float rim = step(1.0 - uRimWidth, fres) * (1.0 - sableLit) * uRimStrength * (1.0 - uNight);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, diffuseColor.rgb * uAnimeLit * 1.04 + 0.025, rim);
      }
      #endif
      vec3 V = vWPos - cameraPosition;`
      );
  };
  m.customProgramCacheKey = () => "toon-character-" + getRenderStyle();
  return m;
}

/** 잉크 외곽선 재질 (Inverted Hull) */
export function makeInkHullMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(INK_HEX), side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, toonChar, { uInkStrength: sable.uInkStrength });
    s.vertexShader =
      "attribute vec3 inkNormal;\nuniform float uInkWidth; uniform float uInkMin; uniform float uInkMax;\n" +
      s.vertexShader
        // 스키닝이 inkNormal 도 같이 돌리도록 objectNormal 을 외곽선 법선으로
        .replace("#include <beginnormal_vertex>", "objectNormal = inkNormal;")
        .replace("void main() {", "void main() {\n\tvec3 objectNormal = inkNormal;")
        .replace(
          "#include <project_vertex>",
          `{
            vec4 mv0 = modelViewMatrix * vec4(transformed, 1.0);
            // 화각 보정: 게임 카메라(52°, projectionMatrix[1][1] ≈ 2.05)에서 1, 화각이 좁으면(확대) 그만큼 얇게 → 화면 픽셀 두께 일정
            float fovK = 2.05 / projectionMatrix[1][1];
            float wdt = clamp(-mv0.z * uInkWidth, uInkMin, uInkMax) * fovK;
            transformed += normalize(objectNormal) * wdt;
          }
          #include <project_vertex>`
        );
    // 선 색은 스타일별 (수채화 갈색 연필, 포스터 남색 등)
    s.fragmentShader =
      "uniform float uInkStrength; uniform float uHullOn; uniform vec3 uInkColorC;\n" +
      s.fragmentShader.replace("#include <opaque_fragment>", "if (uInkStrength * uHullOn < 0.05) discard;\ndiffuseColor.rgb = uInkColorC;\noutgoingLight = uInkColorC;\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "ink-hull";
  return m;
}
