// 체크포인트 가이드 노트. 가이드가 직접 고쳐 쓰도록 분리해 둔 파일.
export const GUIDE_NOTES: Record<string, { title: string; note: string }> = {
  "Rifugio Auronzo": {
    title: "아우론초 산장 · 2,320m",
    note: "미수리나에서 유료 도로로 올라오는 주차장 바로 옆 산장입니다.",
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
  "Lago di Misurina": {
    title: "미수리나 호수 · 1,754m",
    note: "소라피스와 크리스탈로가 비치는 호숫가 마을입니다.",
  },
  "Lago d'Antorno": {
    title: "안토르노 호수 · 1,866m",
    note: "작고 조용한 숲속 호수. 여기서부터 숲길과 초원을 지나 아우론초 산장까지 꾸준한 오르막입니다.",
  },
  "Auronzo di Cadore": {
    title: "아우론초 디 카도레 · 약 870m",
    note: "산타 카테리나 호숫가 마을입니다.",
  },
  "Val Marzon": {
    title: "마르촌 계곡 입구",
    note: "안시에이 계곡을 벗어나 마르촌 계곡으로 들어섭니다. 여기서부터 본격적인 오르막입니다.",
  },
  "Sentiero Val Marzon": {
    title: "마르촌 계곡 등산로 · 약 1,400m",
    note: "임도가 끝나고 등산로가 시작됩니다. 산장까지 약 900 m를 더 오릅니다. 페이스를 조절하세요.",
  },
  Rienztal: {
    title: "리엔츠 계곡 · 약 1,700m",
    note: "리엔츠 강이 시작되는 계곡을 따라 내려가는 길입니다. 뒤를 돌아보면 트레치메 북벽이 계곡 끝에 서 있습니다.",
  },
  Landro: {
    title: "란드로 · 약 1,400m",
    note: "란드로 호수(뒤렌 호수)와 드라이 친넨 호텔이 있는 SS51 도로입니다. 버스로 도비아코·코르티나 방향으로 이동할 수 있습니다.",
  },
  "Galleria del Paterno": {
    title: "파테르노 갤러리",
    note: "1차 세계대전 때 이탈리아군이 판 터널을 지나 북릉으로 올라왔습니다. 여기서부터 쇠줄 구간이 이어집니다.",
  },
  "Forcella del Camoscio": {
    title: "포르첼라 델 카모시오 · 약 2,680m",
    note: "세 갈래 길이 만나는 안부. 정상까지는 짧고 가파른 쇠줄 구간입니다.",
  },
  "Monte Paterno": {
    title: "몬테 파테르노 정상 · 2,744m",
    note: "정상! 바로 앞에 트레치메 북벽이 펼쳐집니다. 같은 길로 카모시오 안부로 내려가 남쪽으로 하산합니다.",
  },
  "Forcella Passaporto": {
    title: "포르첼라 파사포르토 · 약 2,520m",
    note: "남쪽 하산길. 좁은 턱과 쇠줄을 지나 포르첼라 라바레도로 내려갑니다.",
  },
  "Cadini Viewpoint": {
    title: "카디니 디 미수리나 전망대",
    note: "카디니 디 미수리나의 뾰족한 암봉들이 남쪽으로 펼쳐지는 능선 전망대입니다. 좁고 가파른 곳이 있으니 발밑을 조심하세요. 같은 길로 아우론초 산장에 돌아갑니다.",
  },
};

/** 코스·방향별로 덧붙이는 안내 (키: "코스", "코스:rev" + ":지점") — 출발·도착 문구는 자동으로 붙음 */
const COURSE_EXTRA: Record<string, string> = {
  "trecime:Rifugio Auronzo": "반시계 방향으로 동쪽 넓은 길을 따라 출발합니다.",
  "trecime:rev:Rifugio Auronzo": "시계 방향으로 서쪽 포르첼라 콜 디 메초 쪽으로 출발합니다.",
  "cadini:Rifugio Auronzo": "남쪽 117번 길(폰다 사비오 산장 방향)로 출발합니다.",
  "misurina:Lago di Misurina": "호숫가 산책로를 따라 북쪽으로 출발합니다.",
  "misurina:rev:Lago di Misurina": "호숫가 마을에 도착했습니다. 버스로 코르티나·도비아코로 이동할 수 있습니다.",
  "misurina:Rifugio Auronzo": "여기서 트레치메 일주를 이어 걸을 수 있습니다.",
  "auronzo:Auronzo di Cadore": "안시에이 계곡을 따라 서쪽으로 올라갑니다. 긴 코스이니 물과 행동식을 충분히 챙기세요.",
  "auronzo:Rifugio Auronzo": "마을에서 약 1,450 m를 올라왔습니다. 여기서 트레치메 일주를 이어 걸을 수 있습니다.",
  "auronzo:rev:Rifugio Auronzo": "약 1,450 m를 내려가는 긴 하산입니다. 무릎을 위해 스틱을 쓰세요.",
  "landro:Rifugio Locatelli": "산장 서쪽 102번 길로 리엔츠 계곡을 따라 내려갑니다.",
  "landro:rev:Landro": "리엔츠 계곡을 따라 약 1,000 m를 오르는 긴 오르막입니다.",
  "landro:rev:Rifugio Locatelli": "트레치메 북벽이 정면입니다. 여기서 트레치메 일주나 파테르노 비아페라타를 이어 걸을 수 있습니다.",
  "paterno:Rifugio Locatelli": "헬멧·하네스·헤드랜턴을 착용하고 산장 뒤 파테르노 갤러리 입구로 향합니다.",
  "paterno:rev:Rifugio Locatelli": "역방향: 포르첼라 라바레도로 가서 남쪽 길로 비아페라타에 오릅니다. 헬멧·하네스·헤드랜턴을 착용하세요.",
  "paterno:Forcella Lavaredo": "비아페라타가 끝났습니다. 넓은 길로 로카텔리 산장에 돌아갑니다.",
};

/** role: start(출발) / end(도착) / mid */
export function guideNote(course: string, name: string, role: "start" | "end" | "mid" = "mid", reverse = false) {
  const g = GUIDE_NOTES[name] ?? { title: name, note: "" };
  const extra = COURSE_EXTRA[`${course}${reverse ? ":rev" : ""}:${name}`] ?? "";
  const lead = role === "start" ? "출발점입니다. " : role === "end" ? "도착! " : "";
  return { title: g.title, note: lead + g.note + (extra ? " " + extra : "") };
}
