// 체크포인트 가이드 노트. 가이드가 직접 고쳐 쓰도록 분리해 둔 파일.
export const GUIDE_NOTES: Record<string, { title: string; note: string }> = {
  "Rifugio Auronzo": {
    title: "아우론초 산장 · 2,320m",
    note: "출발점. 미수리나에서 유료 도로로 올라오는 주차장 바로 옆 산장입니다.",
  },
  "Rifugio Lavaredo": {
    title: "라바레도 산장 · 2,344m",
    note: "치마 피콜라 남동쪽 아래의 작은 산장. 여기서부터 포르첼라 라바레도까지 짧은 오르막이 이어집니다.",
  },
  "Forcella Lavaredo": {
    title: "포르첼라 라바레도 · 2,454m",
    note: "코스 최고점. 고개를 넘는 순간 트레치메 북벽이 처음 모습을 드러냅니다. 사진 촬영 포인트.",
  },
  "Rifugio Locatelli": {
    title: "로카텔리 산장 · 2,405m",
    note: "트레치메 북벽을 정면으로 바라보는 전망 명소. 산장 뒤 사소 디 세스토에는 1차 세계대전 동굴 유적이 있고, 아래쪽에 피아니 호수가 있습니다.",
  },
  "Malga Langalm": {
    title: "말가 랑알름",
    note: "목장 산장. 코스에서 가장 낮은 구간을 지나온 뒤라 여기서부터 다시 완만한 오르막입니다.",
  },
  "Forcella Col di Mezzo": {
    title: "포르첼라 콜 디 메초 · 2,315m",
    note: "마지막 고개. 넘으면 치마 오베스트 남쪽 아래를 지나 아우론초 산장으로 돌아가는 길입니다.",
  },
  "Cadini Viewpoint": {
    title: "카디니 디 미수리나 전망대",
    note: "카디니 디 미수리나의 뾰족한 암봉들이 남쪽으로 펼쳐지는 능선 전망대입니다. 좁고 가파른 곳이 있으니 발밑을 조심하세요. 같은 길로 아우론초 산장에 돌아갑니다.",
  },
};

/** 코스별로 덧붙이는 안내 (같은 지점이라도 코스마다 다른 말) */
const COURSE_EXTRA: Record<string, string> = {
  "trecime:Rifugio Auronzo": " 반시계 방향으로 동쪽 넓은 길을 따라 출발합니다.",
  "cadini:Rifugio Auronzo": " 남쪽 117번 길(폰다 사비오 산장 방향)로 출발합니다.",
};

export function guideNote(course: string, name: string) {
  const g = GUIDE_NOTES[name] ?? { title: name, note: "" };
  return { title: g.title, note: g.note + (COURSE_EXTRA[`${course}:${name}`] ?? "") };
}
