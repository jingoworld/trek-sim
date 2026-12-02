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
  // ---- 투르 드 몽블랑 (클래식 반시계 11단계, 산장 6월 중순~9월 중순). km·상승은 OSM 길 + DEM 실측, Cicerone·공식 안내와 대조 ----
  { id: "tmb1", name: "TMB 1일차: 레 우슈 → 보자 고개 → 레 콩타민", nameLocal: "TMB · Les Houches - Col de Voza - Les Contamines", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 16.2, ascent: 1070, hours: "5.5~6.5시간", level: 2, tags: [], playable: true,
    desc: "레 우슈에서 출발해 스키 슬로프 길로 보자 고개(1,653 m, 몽블랑 등산 철도 정거장)까지 오른 뒤 비오나세 마을로 내려가 골짜기를 따라 레 콩타민(1,164 m)까지 가는 낮은 길. 보자 고개까지 벨뷔 케이블카로 줄일 수 있고, 체력이 좋으면 트리코 고개(2,120 m) 고지 변형 코스도 있다." },
  { id: "tmb2", name: "TMB 2일차: 레 콩타민 → 본옴 고개 → 레 샤퓌", nameLocal: "TMB · Les Contamines - Col du Bonhomme - Les Chapieux", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 19.6, ascent: 1350, hours: "7~8시간", level: 4, tags: ["boots"], playable: true,
    desc: "노트르담 드 라 고르주 예배당에서 로마 길 돌포장로로 낭 보랑·라 발름 산장을 지나 본옴 고개(2,329 m)와 크루아 뒤 본옴 고개(2,479 m)를 넘어 레 샤퓌(1,549 m)로 900 m 넘게 내려가는 첫 고비. 7월 초까지 고개 아래 잔설이 남는다. 크루아 뒤 본옴 산장은 2029년 여름까지 공사로 닫혀 있다고 알려져 있어(refuges.info) 출발 전 확인이 필요하다." },
  { id: "tmb3", name: "TMB 3일차: 레 샤퓌 → 세뉴 고개 → 엘리자베타 산장", nameLocal: "TMB · Les Chapieux - Col de la Seigne - Rifugio Elisabetta", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 16.4, ascent: 1120, hours: "6~7시간", level: 3, tags: ["boots"], playable: true,
    desc: "글라시에 계곡 차도를 따라 빌 데 글라시에·모테 산장까지 오른 뒤 지그재그로 세뉴 고개(2,516 m, 프랑스·이탈리아 국경)에 오른다. 고개 너머로 베니 계곡과 몽블랑 남면, 에귀 누아르 드 푀트레가 한눈에 들어오는 TMB 최고의 전망. 엘리자베타 산장(2,195 m)은 빙하 앞 바위 언덕 위에 있다. 레 샤퓌~빌 데 글라시에 차도 구간은 여름 셔틀버스로 줄일 수 있다." },
  { id: "tmb4", name: "TMB 4일차: 엘리자베타 산장 → 쿠르마예", nameLocal: "TMB · Rifugio Elisabetta - Col Chécrouit - Courmayeur", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 16.6, ascent: 530, hours: "5~6시간 (하산 약 1,500 m)", level: 3, tags: [], playable: true,
    desc: "콩발 호수까지 내려간 뒤 몽 파브르 능선(약 2,435 m)으로 올라 미아주 빙하와 몽블랑 남면을 옆에 두고 걷는 발코니 길. 셰크루이 고개(메종 비에유 산장, 1,956 m)에서 쿠르마예(1,224 m)까지 가파르게 내려간다(케이블카로 줄일 수 있음)." },
  { id: "tmb5", name: "TMB 5일차: 쿠르마예 → 베르토네 → 보나티 산장", nameLocal: "TMB · Courmayeur - Rifugio Bertone - Rifugio Bonatti", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 11.6, ascent: 1020, hours: "5~5.5시간", level: 3, tags: [], playable: true,
    desc: "쿠르마예 빌레르에서 숲길을 지그재그로 올라 베르토네 산장(1,989 m)까지 약 800 m 오르막. 이어 페레 계곡 위 발코니 길로 그랑드 조라스·당 뒤 제앙을 마주 보며 보나티 산장(2,025 m)까지 걷는다." },
  { id: "tmb6", name: "TMB 6일차: 보나티 산장 → 그랑 콜 페레 → 라 풀리", nameLocal: "TMB · Rifugio Bonatti - Grand Col Ferret - La Fouly", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 17.3, ascent: 890, hours: "6.5~7.5시간", level: 4, tags: ["boots"], playable: true,
    desc: "아르누바로 내려가 엘레나 산장(2,062 m)을 지나 TMB 최고점 그랑 콜 페레(2,537 m, 이탈리아·스위스 국경)에 오른다. 몽 돌랑과 페레 계곡 빙하를 보며 라 풀 목장을 거쳐 스위스 라 풀리(1,593 m)로 내려간다." },
  { id: "tmb7", name: "TMB 7일차: 라 풀리 → 샹페 락", nameLocal: "TMB · La Fouly - Praz-de-Fort - Champex-Lac", region: "투르 드 몽블랑", regionId: "tmb", cai: "T",
    km: 15.7, ascent: 590, hours: "4.5~5.5시간", level: 2, tags: [], playable: true,
    desc: "스위스 페레 계곡의 숲과 목초지, 프라 드 포르 같은 돌집 마을을 지나는 가장 쉬운 날. 마지막에 숲길을 올라 호숫가 휴양 마을 샹페 락(1,466 m)에 닿는다." },
  { id: "tmb8", name: "TMB 8일차: 샹페 → 보빈 → 트리앙", nameLocal: "TMB · Champex - Alp Bovine - Col de la Forclaz - Trient", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 15.6, ascent: 830, hours: "5.5~6.5시간", level: 3, tags: [], playable: true,
    desc: "플랑 드 로를 지나 숲 속 바위 계단을 올라 보빈 목장(1,987 m, 여름 식당)에서 론 계곡과 마르티니를 내려다본다. 포르클라 고개(1,526 m)를 지나 분홍색 교회가 있는 트리앙(1,279 m)으로 내려간다. 날씨가 나쁠 때 페네트르 다르페트 대신 걷는 기본 코스." },
  { id: "tmb8a", name: "TMB 8일차 대안: 샹페 → 페네트르 다르페트 → 트리앙", nameLocal: "TMB · Champex - Fenêtre d'Arpette - Trient (alpine variant)", region: "투르 드 몽블랑", regionId: "tmb", cai: "EE",
    km: 15.1, ascent: 1220, hours: "7~8시간", level: 6, tags: ["boots"], playable: true,
    desc: "아르페트 계곡을 거슬러 큰 바위 너덜을 지나 페네트르 다르페트(2,665 m)에 오르는 고지 대안 코스. 고개에서 트리앙 빙하가 바로 앞에 펼쳐지고, 가파른 내리막 뒤 빙하 앞 샬레를 지나 트리앙으로. 맑은 날·잔설 없을 때만, 경험자에게 권한다." },
  { id: "tmb9", name: "TMB 9일차: 트리앙 → 발름 고개 → 트레르샹", nameLocal: "TMB · Trient - Col de Balme - Tré-le-Champ", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 14.7, ascent: 1270, hours: "5.5~6.5시간", level: 4, tags: [], playable: true,
    desc: "르 푀티에서 숲길을 올라 발름 고개(2,191 m, 스위스·프랑스 국경, 산장)로. 샤모니 계곡 끝까지 몽블랑 산군이 한 줄로 늘어선다. 포제트 고개와 에귀예트 데 포제트(2,201 m) 능선을 넘어 트레르샹(1,417 m)으로 내려간다." },
  { id: "tmb10", name: "TMB 10일차: 트레르샹 → 락 블랑 → 라 플레제르", nameLocal: "TMB · Tré-le-Champ - Lac Blanc - La Flégère", region: "투르 드 몽블랑", regionId: "tmb", cai: "EE",
    km: 9.4, ascent: 1010, hours: "4.5~5.5시간", level: 5, tags: ["boots"], playable: true,
    desc: "에귀예트 다르장티에르 아래 철 사다리와 손잡이 구간(고소 공포 주의)을 지나 에귀 루주 자연보호구역의 락 블랑(2,352 m)까지. 호수에 비친 몽블랑·에귀 베르트·그랑드 조라스는 TMB의 대표 풍경. 그랑 발콩 쉬드로 라 플레제르(1,877 m)까지 내려간다. 사다리를 피하려면 콜 데 몽테에서 오르는 길이 있다." },
  { id: "tmb11", name: "TMB 11일차: 라 플레제르 → 르 브레방 → 레 우슈", nameLocal: "TMB · La Flégère - Le Brévent - Les Houches", region: "투르 드 몽블랑", regionId: "tmb", cai: "E",
    km: 17.7, ascent: 780, hours: "6.5~7.5시간 (하산 약 1,650 m)", level: 4, tags: ["boots"], playable: true,
    desc: "그랑 발콩 쉬드를 따라 플랑프라를 지나 브레방 고개(2,368 m)와 르 브레방 정상(2,525 m)에 올라 몽블랑을 정면으로 마주한다. 벨라샤 고개·산장을 지나 1,500 m 넘게 내려가 레 우슈로 돌아오면 일주 완성. 무릎을 위해 스틱을 꼭 쓰자(브레방 케이블카로 줄일 수 있음)." },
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
