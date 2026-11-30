import * as THREE from "three";

/**
 * 얼굴 아틀라스 (256×128, 코드로 그림): 왼쪽 128 = 남, 오른쪽 128 = 여.
 * 저비용 스타일 캐릭터에서 흔한 방식(얼굴을 기하로 깎지 않고 작은 텍스처에 선으로 그림 —
 * 팔레트 텍스처와 같은 재질·같은 그리기 1번)으로, 눈·눈썹·코·입을 Ligne claire 잉크 선 몇 개로.
 * 배경은 흰색이라 정점 색(피부색)이 그대로 곱해지고, 선만 짙게 남는다. 몸의 다른 부분은 흰 칸(0.01, 0.01)을 씀.
 */
export const WHITE_UV: [number, number] = [0.01, 0.01];

/** 머리 정면 좌표(fx, fy: 머리 반지름 단위) → 아틀라스 UV */
export const faceUV = (female: boolean, fx: number, fy: number): [number, number] => [(female ? 0.5 : 0) + 0.25 + 0.23 * fx, 0.5 + 0.46 * fy];

let tex: THREE.Texture | null = null;

export function faceAtlas(): THREE.Texture | null {
  if (tex) return tex;
  if (typeof document === "undefined") return null;
  const W = 256;
  const H = 128;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  c.lineCap = "round";
  c.lineJoin = "round";
  // 머리 단위 좌표 → 픽셀
  const P = (female: boolean, fx: number, fy: number): [number, number] => {
    const [u, v] = faceUV(female, fx, fy);
    return [u * W, (1 - v) * H];
  };
  const INK = "#2a221c";
  for (const female of [false, true]) {
    for (const sx of [-1, 1]) {
      // 눈썹: 남 = 굵고 곧게, 여 = 가늘고 둥글게
      const b0 = P(female, sx * 0.48, 0.15);
      const b1 = P(female, sx * 0.34, female ? 0.22 : 0.19);
      const b2 = P(female, sx * 0.18, 0.16);
      c.strokeStyle = INK;
      c.lineWidth = female ? 1.8 : 2.8;
      c.beginPath();
      c.moveTo(...b0);
      c.quadraticCurveTo(b1[0], b1[1], b2[0], b2[1]);
      c.stroke();
      // 눈: 윗눈꺼풀 선 + 짙은 눈동자 + 작은 반짝임 (아래 눈꺼풀 없음)
      const [ex, ey] = P(female, sx * 0.33, -0.02);
      c.lineWidth = female ? 2.0 : 2.2;
      c.beginPath();
      c.moveTo(ex - 6.5, ey + 0.5);
      c.quadraticCurveTo(ex, ey - 5.5, ex + 6.5, ey + 0.5);
      c.stroke();
      c.fillStyle = INK;
      c.beginPath();
      c.ellipse(ex + sx * -0.3, ey + 1.2, 2.9, 3.5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#ffffff";
      c.fillRect(ex + 0.6, ey - 0.6, 1.2, 1.2);
      if (female) {
        // 바깥 눈꼬리 속눈썹
        c.strokeStyle = INK;
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(ex + sx * 6.5, ey + 0.5);
        c.lineTo(ex + sx * 9, ey - 2);
        c.stroke();
        // 볼 홍조
        c.fillStyle = "rgba(255,160,150,0.28)";
        const [qx, qy] = P(true, sx * 0.42, -0.3);
        c.beginPath();
        c.ellipse(qx, qy, 6.5, 3.2, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    // 코: 콧볼 아래 짧은 곡선 하나
    const n0 = P(female, -0.02, -0.12);
    const n1 = P(female, -0.07, -0.26);
    const n2 = P(female, 0.06, -0.27);
    c.strokeStyle = "rgba(120,70,55,0.75)";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(...n0);
    c.quadraticCurveTo(n1[0], n1[1], n2[0], n2[1]);
    c.stroke();
    // 입: 살짝 웃는 짧은 선
    const m0 = P(female, -0.15, -0.46);
    const m1 = P(female, 0, -0.5);
    const m2 = P(female, 0.15, -0.46);
    c.strokeStyle = female ? "rgba(150,60,55,0.9)" : "rgba(110,55,45,0.85)";
    c.lineWidth = female ? 2.0 : 1.8;
    c.beginPath();
    c.moveTo(...m0);
    c.quadraticCurveTo(m1[0], m1[1], m2[0], m2[1]);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  tex = t;
  return t;
}
