// 장비·코스 카탈로그. 기획 조정은 이 파일의 숫자만 바꾸면 된다.

// 장비·의류는 gear.ts (브랜드 상품·색상)
import type { Tag } from "./gear";
export * from "./gear";

// ---------- 코스 ----------
export type Cai = "T" | "E" | "EE" | "EEA";
export const CAI_INFO: Record<Cai, { stars: string; label: string }> = {
  T: { stars: "★", label: "산책로" },
  E: { stars: "★★", label: "일반 등산로" },
  EE: { stars: "★★★", label: "숙련자용" },
  EEA: { stars: "★★★★", label: "비아페라타" },
};

export interface Course {
  id: string;
  name: string;
  nameLocal: string;
  region: string;
  regionId: string; // 지역 id (src/lookdev/region.ts · public/terrain/<id>/)
  cai: Cai;
  km: number;
  ascent: number;
  hours: string;
  level: number; // 필요 레벨
  tags: Tag[]; // 필요 장비
  playable: boolean; // 지금 플레이 가능한가 (지형 데이터가 준비된 코스)
  desc: string;
}

// km·상승·시간은 대략적인 안내 값 (플레이 가능한 코스는 게임 안 실측값을 따로 표시)
export const COURSES: Course[] = [
  { id: "braies", name: "브라이에스 호수 일주", nameLocal: "Lago di Braies", region: "돌로미티", regionId: "dolomiti", cai: "T",
    km: 3.6, ascent: 50, hours: "1시간", level: 1, tags: [], playable: false,
    desc: "에메랄드빛 호수를 한 바퀴 도는 평탄한 산책로." },
  { id: "misurina", name: "미수리나 호수 → 아우론초 산장", nameLocal: "Lago di Misurina - Rifugio Auronzo", region: "돌로미티", regionId: "dolomiti", cai: "E",
    km: 6.3, ascent: 650, hours: "2.5~3시간", level: 1, tags: [], playable: true,
    desc: "미수리나 호숫가에서 안토르노 호수를 지나 숲과 초원을 올라 트레치메 아래 아우론초 산장까지 걷는 편도 코스." },
  { id: "auronzo", name: "아우론초 마을 → 아우론초 산장", nameLocal: "Auronzo di Cadore - Rifugio Auronzo", region: "돌로미티", regionId: "dolomiti", cai: "E",
    km: 16.7, ascent: 1630, hours: "6~8시간", level: 5, tags: [], playable: true,
    desc: "산타 카테리나 호숫가 마을(약 870 m)에서 안시에이 계곡을 거슬러 마르촌 계곡으로 산장(2,320 m)까지 오르는 긴 편도 코스." },
  { id: "trecime", name: "트레치메 일주", nameLocal: "Giro delle Tre Cime", region: "돌로미티", regionId: "dolomiti", cai: "E",
    km: 9.4, ascent: 394, hours: "3.5~4시간", level: 1, tags: [], playable: true,
    desc: "세 봉우리를 반시계 방향으로 한 바퀴. 돌로미티를 대표하는 코스." },
  { id: "cadini", name: "카디니 디 미수리나 전망대", nameLocal: "Cadini di Misurina", region: "돌로미티", regionId: "dolomiti", cai: "EE",
    km: 3.0, ascent: 185, hours: "1~1.5시간", level: 8, tags: ["boots"], playable: true,
    desc: "아우론초 산장에서 117번 길을 따라 능선 전망대까지 갔다 오는 왕복 코스. 뾰족한 암봉 군락이 눈앞에 펼쳐진다." },
  { id: "landro", name: "로카텔리 산장 → 란드로", nameLocal: "Rifugio Locatelli - Landro (Rienztal, 102)", region: "돌로미티", regionId: "dolomiti", cai: "E",
    km: 8.3, ascent: 0, hours: "2.5~3시간 (하산)", level: 3, tags: [], playable: true,
    desc: "로카텔리 산장에서 102번 길로 리엔츠 계곡을 따라 내려가 란드로(드라이 친넨 호텔, SS51 도로)까지 가는 편도 하산 코스. 약 1,000 m를 내려간다." },
  { id: "paterno", name: "몬테 파테르노 비아페라타", nameLocal: "Via ferrata De Luca-Innerkofler", region: "돌로미티", regionId: "dolomiti", cai: "EEA",
    km: 4.1, ascent: 446, hours: "3.5~4시간", level: 15, tags: ["helmet", "harness"], playable: true,
    desc: "로카텔리 산장에서 1차 대전 터널(갤러리)과 쇠줄을 따라 정상(2,744 m)에 오르고, 포르첼라 파사포르토를 거쳐 포르첼라 라바레도로 내려오는 일주." },
  // ---- 파타고니아 엘 찰텐 (로스 글라시아레스 국립공원 북부). km·상승·시간은 OSM 길 + DEM 실측(편도), 공원·안내서와 대조 ----
  { id: "fitzroy", name: "엘 찰텐 → 트레스 호수 (피츠로이)", nameLocal: "Sendero al Fitz Roy · Laguna de los Tres", region: "파타고니아", regionId: "fitzroy", cai: "EE",
    km: 10.9, ascent: 900, hours: "편도 4~5시간 (왕복 8~10시간)", level: 6, tags: [], playable: true,
    desc: "마을 북쪽 끝에서 리오 데 라스 부엘타스 전망대·카프리 호수를 지나 렝가 숲의 포인세노 야영장까지는 완만하다. 리오 블랑코 다리를 건넌 뒤 마지막 약 1~1.5 km 는 돌투성이 급경사(상승 약 400 m, 1시간 남짓)로 빙퇴석 마루에 올라 피츠로이 바로 아래 트레스 호수를 본다." },
  { id: "torre", name: "엘 찰텐 → 토레 호수 (세로토레)", nameLocal: "Senda a Laguna Torre", region: "파타고니아", regionId: "fitzroy", cai: "E",
    km: 8.8, ascent: 390, hours: "편도 3~3.5시간 (왕복 6~7시간)", level: 2, tags: [],
    playable: true,
    desc: "마을 서쪽에서 마르가리타 폭포 전망대, 처음 세로토레가 보이는 전망대를 지나 피츠로이 강 골짜기를 따라 데 아고스티니 야영장, 빙퇴석 위 토레 호수 전망대(빙하·빙산과 세로토레)까지. 처음 3 km 에 오르막이 몰려 있다." },
  { id: "maestri", name: "토레 호수 → 마에스트리 전망대", nameLocal: "Mirador Maestri", region: "파타고니아", regionId: "fitzroy", cai: "E",
    km: 2.2, ascent: 170, hours: "편도 40분~1시간", level: 3, tags: [], playable: true,
    desc: "토레 호수 북쪽 빙퇴석 능선을 따라 토레 빙하가 내려다보이는 마에스트리 전망대까지 가는 연장 코스. 바람이 세고 능선 가장자리가 무너지기 쉬우니 안쪽으로 걷는다." },
  { id: "madrehija", name: "트레스 호수 → 마드레 이 이하 → 토레 호수", nameLocal: "Laguna de los Tres · Sendero Madre e Hija · Laguna Torre", region: "파타고니아", regionId: "fitzroy", cai: "E",
    km: 13.2, ascent: 290, hours: "4.5~5시간 (하산 약 800 m)", level: 6, tags: [], playable: true,
    desc: "트레스 호수에서 포인세노로 내려와 마드레·이하 호수 사이 숲길(공원 안내: 피츠로이 길과 토레 길을 잇는 연결로)로 토레 길에 합류해 토레 호수까지. 피츠로이와 세로토레를 하루에 잇는 종주." },
  // ---- 뉴질랜드 피오르드랜드 (DOC Great Walks, 성수기 11월~4월 산장 예약제). km·상승은 OSM 길 + DEM 실측, DOC 안내와 대조 ----
  { id: "milford1", name: "밀포드 트랙 1일차: 글레이드 워프 → 클린턴 산장", nameLocal: "Milford Track · Glade Wharf - Clinton Hut", region: "피오르드랜드", regionId: "fiordland", cai: "T",
    km: 4.9, ascent: 70, hours: "1~1.5시간", level: 1, tags: [], playable: true,
    desc: "테아나우 호수 북쪽 끝 글레이드 워프에 배로 내려 클린턴강을 따라 너도밤나무 숲길을 걷는 짧은 첫날. 글레이드 하우스(가이드 투어 롯지)를 지나 출렁다리를 건너 클린턴 산장까지. DOC 안내 5 km." },
  { id: "milford2", name: "밀포드 트랙 2일차: 클린턴 산장 → 민타로 산장", nameLocal: "Milford Track · Clinton Hut - Mintaro Hut", region: "피오르드랜드", regionId: "fiordland", cai: "E",
    km: 18.7, ascent: 470, hours: "6시간", level: 2, tags: [], playable: true,
    desc: "빙하가 깎은 클린턴 계곡을 거슬러 오르는 날. 양쪽으로 1,000 m 넘는 절벽과 폭포, 폼폴로나 롯지(가이드)를 지나 마지막에 조금 가팔라져 민타로 호숫가 산장(약 600 m)까지. DOC 안내 17.5 km." },
  { id: "milford3", name: "밀포드 트랙 3일차: 민타로 → 매키넌 패스 → 덤플링 산장", nameLocal: "Milford Track · Mintaro Hut - McKinnon Pass - Dumpling Hut", region: "피오르드랜드", regionId: "fiordland", cai: "EE",
    km: 12.3, ascent: 555, hours: "6~7시간 (서덜랜드 폭포 왕복 +1.5시간)", level: 5, tags: ["boots"], playable: true,
    desc: "지그재그로 500 m 넘게 올라 매키넌 패스(1,154 m, 매키넌 기념비·패스 셸터)에서 클린턴·아서 두 계곡을 내려다본다. 이어 약 1,000 m 를 내려가 퀸틴 셸터(서덜랜드 폭포 갈림길)를 지나 덤플링 산장까지. 트랙에서 가장 힘든 날, 고개는 날씨가 나쁘면 비상로를 쓴다." },
  { id: "milford4", name: "밀포드 트랙 4일차: 덤플링 산장 → 샌드플라이 포인트", nameLocal: "Milford Track · Dumpling Hut - Sandfly Point", region: "피오르드랜드", regionId: "fiordland", cai: "E",
    km: 18.4, ascent: 210, hours: "5.5~6시간", level: 3, tags: [], playable: true,
    desc: "아서 계곡을 따라 완만히 내려가는 마지막 날. 매케이 폭포·벨 록, 에이다 호숫가, 자이언트 게이트 폭포를 지나 밀포드 사운드 건너편 샌드플라이 포인트(배 시간 14:00·15:15 예약)까지. DOC 안내 18 km." },
  { id: "sutherland", name: "서덜랜드 폭포 왕복", nameLocal: "Sutherland Falls side trip", region: "피오르드랜드", regionId: "fiordland", cai: "E",
    km: 4.5, ascent: 180, hours: "왕복 1.5시간", level: 2, tags: [], playable: true,
    desc: "퀸틴 셸터에 배낭을 두고 다녀오는 곁길. 퀼 호수에서 세 단으로 580 m 를 떨어지는 뉴질랜드 최고 낙차 폭포 아래까지." },
  { id: "routeburn1", name: "루트번 트랙 1일차: 루트번 셸터 → 루트번 폭포 산장", nameLocal: "Routeburn Track · Routeburn Shelter - Routeburn Falls Hut", region: "피오르드랜드", regionId: "fiordland", cai: "E",
    km: 10.1, ascent: 600, hours: "3~4시간", level: 2, tags: [], playable: true,
    desc: "글레노키 쪽 루트번 셸터(약 480 m)에서 루트번강 협곡의 너도밤나무 숲을 지나 루트번 플랫 산장(7.5 km), 이어 수목한계 바로 아래 루트번 폭포 산장(약 970 m)까지 오른다." },
  { id: "routeburn2", name: "루트번 트랙 2일차: 루트번 폭포 산장 → 해리스 새들 → 매켄지 호수 산장", nameLocal: "Routeburn Track · Routeburn Falls Hut - Harris Saddle - Lake Mackenzie Hut", region: "피오르드랜드", regionId: "fiordland", cai: "EE",
    km: 11.0, ascent: 470, hours: "4.5~6시간 (코니컬 힐 왕복 +1~1.5시간)", level: 5, tags: ["boots"], playable: true,
    desc: "수목한계 위 고산 구간. 해리스 호수를 지나 해리스 새들(1,255 m, 셸터)에 오르고, 홀리퍼드 페이스를 따라 다런 산맥을 마주 보며 걷다가 매켄지 호숫가 산장(약 890 m)으로 내려간다. 바람·눈에 가장 노출된 날." },
  { id: "routeburn3", name: "루트번 트랙 3일차: 매켄지 호수 산장 → 더 디바이드", nameLocal: "Routeburn Track · Lake Mackenzie Hut - The Divide", region: "피오르드랜드", regionId: "fiordland", cai: "E",
    km: 12.2, ascent: 310, hours: "4~5.5시간 (키 서밋 왕복 +1시간)", level: 3, tags: [], playable: true,
    desc: "숲 가장자리를 따라 얼랜드 폭포(174 m)를 지나 하우든 호수(옛 하우든 산장 자리, 2020년 산사태로 철거), 키 서밋 갈림길을 거쳐 밀포드 도로의 더 디바이드(532 m)로 내려간다." },
  { id: "keysummit", name: "더 디바이드 → 키 서밋 왕복", nameLocal: "Key Summit", region: "피오르드랜드", regionId: "fiordland", cai: "E",
    km: 7.0, ascent: 400, hours: "왕복 3시간", level: 2, tags: [], playable: true,
    desc: "더 디바이드에서 루트번 트랙을 따라 오르다 갈림길에서 키 서밋(918 m) 고산 습지 산책로로. 홀리퍼드 계곡과 크리스티나 산(2,474 m), 다런 산맥 전망." },
  { id: "conical", name: "해리스 새들 → 코니컬 힐 왕복", nameLocal: "Conical Hill", region: "피오르드랜드", regionId: "fiordland", cai: "EE",
    km: 2.7, ascent: 300, hours: "왕복 1~1.5시간", level: 6, tags: ["boots"], playable: true,
    desc: "해리스 새들 셸터에 배낭을 두고 바위 능선을 올라 코니컬 힐(1,515 m)로. 맑은 날엔 홀리퍼드 계곡 끝 태즈먼해까지 보인다." },
  // ---- 페루 잉카 트레일 (문화부 허가·등록 여행사 동반 필수, 하루 500명 포터 포함, 매년 2월 폐쇄). km·상승은 OSM 길 + DEM 실측, 운영사 안내와 대조 ----
  { id: "inca1", name: "잉카 트레일 1일차: Km 82 피스카쿠초 → 와이야밤바", nameLocal: "Camino Inka · Km 82 Piscacucho - Wayllabamba", region: "잉카 트레일", regionId: "inca", cai: "E",
    km: 12.0, ascent: 640, hours: "5~6시간", level: 2, tags: [], playable: true,
    desc: "쿠스코–마추픽추 철도 Km 82(피스카쿠초, 약 2,700 m) 검문소에서 여권·허가를 확인하고 출렁다리로 우루밤바강을 건너 시작. 강 남쪽 기슭을 따라 걷다 파타약타(야크타파타) 유적을 내려다보고, 쿠시차카 골짜기를 거슬러 와이야밤바 마을 야영지(약 3,000 m)까지. 비교적 완만한 적응의 날. 운영사 안내 약 12 km." },
  { id: "inca2", name: "잉카 트레일 2일차: 와이야밤바 → 와르미와뉴스카 고개 → 파카이마요", nameLocal: "Camino Inka · Wayllabamba - Warmiwañusca - Pacaymayo", region: "잉카 트레일", regionId: "inca", cai: "E",
    km: 6.8, ascent: 1090, hours: "6~7시간", level: 5, tags: ["boots"], playable: true,
    desc: "가장 힘든 날. 운무림 속 돌계단을 올라 아야파타(약 3,300 m), 율루차팜파 초원(약 3,800 m)을 지나 트레일 최고점 와르미와뉴스카 고개('죽은 여인의 고개', 4,215 m)까지 하루에 약 1,200 m를 오른다. 고개에서 가파른 돌계단으로 약 600 m 내려가 파카이마요 야영지(약 3,600 m). 고산병·추위에 주의. 운영사 안내 약 11 km (OSM 길 실측은 더 짧음)." },
  { id: "inca3", name: "잉카 트레일 3일차: 파카이마요 → 룬쿠라카이 → 푸유파타마르카 → 위냐이와이나", nameLocal: "Camino Inka · Pacaymayo - Runkurakay - Phuyupatamarca - Wiñay Wayna", region: "잉카 트레일", regionId: "inca", cai: "E",
    km: 11.1, ascent: 610, hours: "8~10시간 (유적 관람 포함)", level: 4, tags: ["boots"], playable: true,
    desc: "유적이 가장 많은 날. 둥근 룬쿠라카이 유적을 지나 두 번째 고개(룬쿠라카이 고개, 약 3,950~4,000 m)를 넘고, 절벽 위 요새 사야크마르카, 차키코차를 거쳐 잉카 돌길·터널을 따라 '구름 위 마을' 푸유파타마르카(약 3,650 m)에. 이어 수천 개의 돌계단으로 약 1,000 m 내려가 계단식 밭 유적 위냐이와이나(약 2,650 m) 옆 야영지까지. 무릎 부담이 큰 날. 운영사 안내 약 16 km (OSM 길 실측은 더 짧음)." },
  { id: "inca4", name: "잉카 트레일 4일차: 위냐이와이나 → 인티푼쿠 → 마추픽추", nameLocal: "Camino Inka · Wiñay Wayna - Inti Punku - Machu Picchu", region: "잉카 트레일", regionId: "inca", cai: "E",
    km: 5.8, ascent: 380, hours: "2~3시간 (새벽 출발)", level: 2, tags: ["lamp"], playable: true,
    desc: "새벽 4시쯤 일어나 검문소가 열리는 5시 30분에 출발. 산허리 길을 따라 걷다 '원숭이 계단'(가파른 돌계단 50여 개)을 올라 태양의 문 인티푼쿠(약 2,720 m)에서 해 뜨는 마추픽추와 와이나픽추를 처음 내려다본다. 이어 내려가 마추픽추 유적(약 2,430 m) 관람 후 버스로 아과스칼리엔테스. 운영사 안내 약 6 km." },
  { id: "incashort", name: "짧은 잉카 트레일: Km 104 차차밤바 → 위냐이와이나 → 마추픽추", nameLocal: "Camino Inka corto · Km 104 Chachabamba - Wiñay Wayna - Inti Punku - Machu Picchu", region: "잉카 트레일", regionId: "inca", cai: "E",
    km: 9.8, ascent: 890, hours: "6~7시간", level: 3, tags: [], playable: true,
    desc: "철도 Km 104(약 2,150 m)에서 내려 다리를 건너 차차밤바 유적에서 시작하는 하루 코스(1박 2일 상품의 첫날). 우루밤바 골짜기 위로 산허리를 거슬러 올라 위냐이와이나 유적에서 클래식 트레일과 만나고, 인티푼쿠를 거쳐 오후에 마추픽추에 닿는다. 운영사 안내 약 11~13 km." },
];

/** 이 지역에서 걸을 수 있는 코스 목록 */
export const coursesIn = (regionId: string) => COURSES.filter((c) => c.regionId === regionId);

export const TAG_LABEL: Record<Tag, string> = {
  boots: "중등산화 이상",
  approach: "어프로치화",
  helmet: "헬멧",
  harness: "하네스",
  vf_set: "비아페라타 세트",
  lamp: "헤드랜턴",
};
