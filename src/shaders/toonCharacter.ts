import * as THREE from "three";
import { getRenderStyle, injectAtmosphere } from "../lookdev/materials";
import { INK_HEX, sable } from "./sableTerrain";

/**
 * 캐릭터·장비 툰 셰이더 (CLAUDE.md 1번, 7번).
 * - 본체: 정점 색(팔레트) × 2단 셀 셰이딩 (지형과 같은 그림자 경계·그림자 색조 uniform 을 공유 → 시간대가 바뀌면 함께 바뀜)
 *   PBR·법선맵·반사광 없음. 높이 안개도 지형과 같게
 * - 잉크 외곽선: Inverted Hull — 같은 기하를 뒷면만, 정점 셰이더에서 '외곽선 법선(inkNormal, 매끈하게 평균)' 방향으로 부풀림.
 *   두께는 카메라 거리에 비례(화면에서 거의 일정한 픽셀 두께), 색 #1E1B18. 후처리 없음 → 모바일 부담 없음
 * 둘 다 SkinnedMesh 용 (three 의 스키닝 청크가 위치·법선을 먼저 변형한 뒤에 부풀림).
 */
export const toonChar = {
  /** 외곽선 두께: 카메라 거리 1 m 당 (m) */
  uInkWidth: { value: 0.0026 },
  /** 두께 하한·상한 (m) */
  uInkMin: { value: 0.0035 },
  uInkMax: { value: 0.022 },
  uInkColorC: { value: new THREE.Color(INK_HEX) },
  /** 외곽선 켜기 (실사 = 0: 사진 같은 풍경에 만화 선이 뜨지 않게) */
  uHullOn: { value: 1 },
};

/** 본체 재질: 정점 색 + 2단 셀 셰이딩 + 안개 */
export function makeToonCharacterMaterial() {
  // 정점 색(팔레트)만 — 얼굴은 그리지 않고 두상 형태로 (v2.4)
  const m = new THREE.MeshToonMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => injectAtmosphere(s, { albedo: "vec3(1.0)", noSeeThrough: true });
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
            float wdt = clamp(-mv0.z * uInkWidth, uInkMin, uInkMax);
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
