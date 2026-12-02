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
  // ---- 오트 루트 (워커스 오트 루트, Cicerone 14단계 약 214 km). km·상승은 OSM 길 + DEM 실측, 시간은 Cicerone 안내 ----
  { id: "hr01", name: "오트 루트 1일차: 샤모니 → 아르장티에르", nameLocal: "Haute Route · Chamonix - Argentière", region: "오트 루트", regionId: "hauteroute", cai: "T",
    km: 9.4, ascent: 370, hours: "2.5~3시간", level: 1, tags: [], playable: true,
    desc: "샤모니에서 아르브강을 따라 레 프라·레 틴의 숲길로 골짜기를 거슬러 아르장티에르까지 몸 푸는 첫날. 오른쪽으로 에귀유 베르트와 아르장티에르 빙하가 보인다. Cicerone 9 km." },
  { id: "hr02", name: "오트 루트 2일차: 아르장티에르 → 콜 드 발므 → 트리앙", nameLocal: "Haute Route · Argentière - Col de Balme - Trient", region: "오트 루트", regionId: "hauteroute", cai: "E",
    km: 15.5, ascent: 1150, hours: "5.5~6시간", level: 3, tags: [], playable: true,
    desc: "르 투르에서 프랑스·스위스 국경 콜 드 발므(2,191 m)로 올라 몽블랑 산군을 마지막으로 돌아보고, 트리앙 빙하 쪽으로 내려가 분홍 교회의 트리앙 마을(1,279 m)까지. Cicerone 15 km · +1,000 m." },
  { id: "hr03", name: "오트 루트 3일차: 트리앙 → 페네트르 다르페트 → 샹페", nameLocal: "Haute Route · Trient - Fenêtre d'Arpette - Champex", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 15.0, ascent: 1400, hours: "7시간 (악천후엔 보빈 우회 약 6시간)", level: 6, tags: ["boots"], playable: true,
    desc: "트리앙 빙하 옆을 지나 페네트르 다르페트(2,665 m)의 거친 바위 너덜을 손으로 짚으며 넘고, 아르페트 골짜기로 내려가 호숫가 샹페(1,466 m)까지. 눈이 남았거나 날씨가 나쁘면 보빈 알프 길(TMB)로. Cicerone 16 km · +1,390 m." },
  { id: "hr04", name: "오트 루트 4일차: 샹페 → 상브랑셰 → 르 샤블", nameLocal: "Haute Route · Champex - Sembrancher - Le Châble", region: "오트 루트", regionId: "hauteroute", cai: "E",
    km: 15.5, ascent: 500, hours: "4~4.5시간", level: 2, tags: [], playable: true,
    desc: "샹페에서 숲길로 바뉴 골짜기 바닥 상브랑셰(717 m, 오트 루트 최저점)까지 내려가 드랑스강을 따라 르 샤블(821 m)로 가는 쉬어 가는 날. Cicerone 14.5 km · +200 m(실측은 오르내림을 더 잡음)." },
  { id: "hr05", name: "오트 루트 5일차: 르 샤블 → 몽포르 산장", nameLocal: "Haute Route · Le Châble - Cabane du Mont Fort", region: "오트 루트", regionId: "hauteroute", cai: "E",
    km: 12.0, ascent: 1640, hours: "5.5시간 (곤돌라로 베르비에까지 가면 약 3시간)", level: 5, tags: [], playable: true,
    desc: "르 샤블(821 m)에서 클랑뱅을 거쳐 베르비에 스키장 비탈을 지그재그로 1,600 m 넘게 올라 몽포르 산장(2,457 m)까지. 산장 테라스에서 그랑 콩뱅(4,314 m)과 몽블랑이 보인다. Cicerone 13 km · +1,660 m." },
  { id: "hr06", name: "오트 루트 6일차: 몽포르 산장 → 콜 드 루비 → 프라플뢰리 산장", nameLocal: "Haute Route · Mont Fort - Col de Louvie - Col de Prafleuri - Cabane de Prafleuri", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 14.4, ascent: 920, hours: "6~7시간", level: 6, tags: ["boots"], playable: true,
    desc: "샤무아 길로 콜 테르맹(2,648 m), 루비 호수를 내려다보며 콜 드 루비(2,921 m)를 넘고, 빙하가 물러난 바위 벌판 그랑 데제르를 돌탑을 따라 건너 콜 드 프라플뢰리(2,965 m, 오트 루트 최고점)를 넘어 프라플뢰리 산장(2,662 m)까지. 안개 때 길 찾기가 가장 어려운 날." },
  { id: "hr07", name: "오트 루트 7일차: 프라플뢰리 → 파 드 셰브르 → 아롤라", nameLocal: "Haute Route · Prafleuri - Col des Roux - Pas de Chèvres - Arolla", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 16.6, ascent: 630, hours: "6시간 (하산 약 1,300 m)", level: 6, tags: ["boots"], playable: true,
    desc: "콜 데 루(2,804 m)를 넘어 디스 호수 서쪽 호숫가를 따라 남쪽 끝까지 걷고, 파 드 셰브르(2,855 m)의 수직 철사다리를 올라 아롤라 골짜기로. 몽콜롱·피뉴 다롤라 빙하를 보며 아롤라(2,006 m)로 내려간다. 사다리가 싫으면 콜 드 리드마텐(2,919 m). Cicerone 18 km." },
  { id: "hr08", name: "오트 루트 8일차: 아롤라 → 라크 블뢰 → 라 사주", nameLocal: "Haute Route · Arolla - Lac Bleu - La Sage", region: "오트 루트", regionId: "hauteroute", cai: "E",
    km: 13.1, ascent: 760, hours: "4~5시간", level: 3, tags: [], playable: true,
    desc: "아롤라 잣나무 숲 비탈길로 파란 라크 블뢰(2,090 m)까지, 이어 낙엽송 목조 마을 레 오데르(1,452 m)로 내려갔다가 건너편 비탈의 라 사주(1,667 m)로 오르는 짧은 날. Cicerone 11.5 km · +520 m." },
  { id: "hr09", name: "오트 루트 9일차: 라 사주 → 콜 드 토랑 → 무아리 산장", nameLocal: "Haute Route · La Sage - Col de Torrent - Lac de Moiry - Cabane de Moiry", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 18.1, ascent: 1840, hours: "7~8시간", level: 7, tags: ["boots"], playable: true,
    desc: "빌라·베플랑을 지나 1,250 m 를 올라 콜 드 토랑(2,916 m)에서 당 블랑슈와 무아리 호수를 내려다보고, 호수로 내려가 호숫가를 따라 빙하 주차장까지, 다시 빙하 옆 가파른 길로 무아리 산장(2,825 m)에 오르는 가장 힘든 날. Cicerone 11.5 km · +1,680 m 보다 실측이 길다(호숫가 길 포함)." },
  { id: "hr10", name: "오트 루트 10일차: 무아리 산장 → 콜 드 소르부아 → 진알", nameLocal: "Haute Route · Cabane de Moiry - Col de Sorebois - Zinal", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 18.6, ascent: 680, hours: "7시간", level: 5, tags: ["boots"], playable: true,
    desc: "산장에서 빙하 앞으로 내려가 무아리 호수 댐(2,249 m)까지 호숫가를 걷고, 콜 드 소르부아(2,835 m)로 올라 바이스호른·치날로트호른·오버 가벨호른·당 블랑슈 '왕관'을 마주한 뒤 진알(1,675 m)로 1,100 m 내려간다. Cicerone 19.5 km · +650 m." },
  { id: "hr11", name: "오트 루트 11일차: 진알 → 포르클레타 → 그뤼벤", nameLocal: "Haute Route · Zinal - Forcletta - Gruben", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 16.9, ascent: 1210, hours: "6~6.5시간", level: 5, tags: ["boots"], playable: true,
    desc: "진알 위 오텔 바이스호른 쪽 발코니 길을 지나 포르클레타(2,874 m)에서 프랑스어권을 벗어나 독일어권 투르트만 골짜기의 그뤼벤(마이덴, 1,822 m)으로 내려간다. Cicerone 17 km · +1,250 m." },
  { id: "hr12", name: "오트 루트 12일차: 그뤼벤 → 아우크스트보르트 패스 → 장크트니클라우스", nameLocal: "Haute Route · Gruben - Augstbordpass - St. Niklaus", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 17.0, ascent: 1150, hours: "7시간 (하산 약 1,850 m)", level: 6, tags: ["boots"], playable: true,
    desc: "아우크스트보르트 패스(2,894 m)를 넘어 마터 골짜기 전망대에서 바이스호른·돔을 마주하고, 벼랑 위 마을 융엔(1,955 m)을 지나 장크트니클라우스(1,127 m)까지 긴 내리막. 융엔에서 케이블카로 내려갈 수 있다. Cicerone 18 km." },
  { id: "hr13", name: "오트 루트 13일차: 장크트니클라우스 → 가젠리트 → 유로파휘테", nameLocal: "Haute Route · St. Niklaus - Gasenried - Europaweg - Europahütte", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 19.5, ascent: 2080, hours: "8~9시간", level: 7, tags: ["boots"], playable: true,
    desc: "가젠리트(1,659 m)까지 올라 유로파벡에 들어서 골짜기 동쪽 높은 비탈을 남쪽으로. 그로세 그라벤의 옛 길은 낙석으로 막혀 갈렌베르크 쪽 우회로를 걷는다(실측 상승이 큼). 유로파휘테(약 2,220 m)는 2026년 개조로 닫힌다는 보도 — 예약 전 확인 필수." },
  { id: "hr14", name: "오트 루트 14일차: 유로파휘테 → 유로파벡 → 체르마트", nameLocal: "Haute Route · Europahütte - Europaweg - Zermatt", region: "오트 루트", regionId: "hauteroute", cai: "EE",
    km: 18.8, ascent: 940, hours: "7~8시간", level: 6, tags: ["boots"], playable: true,
    desc: "샤를 쿠오넨 출렁다리(494 m)로 그라벤구퍼 골짜기를 건너 테슈알프, 투프테렌을 지나며 점점 커지는 마터호른(4,478 m)을 보고 체르마트(1,608 m)로 내려가는 마지막 날. Cicerone 23 km(옛 길 기준) — 실측은 지금 길 기준 18.8 km." },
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
