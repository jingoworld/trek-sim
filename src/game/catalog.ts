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
  // ---- 네팔 에베레스트 쿰부 (사가르마타 국립공원, 성수기 10~11월). 한국 단체 일반 일정. km·상승은 OSM 길 + DEM 실측 ----
  { id: "ebc1", name: "EBC 1일차: 루클라 → 팍딩", nameLocal: "Lukla - Phakding", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 7.3, ascent: 190, hours: "3~4시간 (하산 약 410 m)", level: 1, tags: [], playable: true,
    desc: "카트만두에서 경비행기로 루클라(2,860 m, 텐징·힐러리 공항)에 내려 두드코시강 골짜기로 내려가는 첫날. 마니석·초르텐을 왼쪽에 두고 지나며 첫 출렁다리를 건너 팍딩(약 2,610 m) 롯지까지. 고도를 낮춰 자는 적응일." },
  { id: "ebc2", name: "EBC 2일차: 팍딩 → 몬조 → 힐러리 다리 → 남체 바자르", nameLocal: "Phakding - Monjo - Hillary Bridge - Namche Bazaar", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 10.5, ascent: 1000, hours: "6~7시간", level: 3, tags: [], playable: true,
    desc: "강을 몇 번 건너 몬조(약 2,835 m)의 사가르마타 국립공원 입구에서 입장 허가를 확인받고 조르살레로 내려선 뒤, 두드코시와 보테코시가 만나는 곳 높이 걸린 힐러리 출렁다리를 건넌다. 이어 약 600 m 가파른 오르막(중간에 에베레스트가 처음 보이는 곳)으로 쿰부의 중심 남체 바자르(약 3,440 m)까지." },
  { id: "ebc3", name: "EBC 3일차 고소 적응: 남체 → 에베레스트 뷰 호텔 왕복", nameLocal: "Namche - Syangboche - Hotel Everest View", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 6.3, ascent: 470, hours: "왕복 3~4시간", level: 2, tags: [], playable: true,
    desc: "'높이 올라갔다 낮게 잔다'는 고소 적응일. 남체 뒤 가파른 길로 샹보체 비행장을 지나 에베레스트 뷰 호텔(약 3,880 m) 테라스에서 에베레스트·로체·아마다블람을 처음 정면으로 본다. 같은 길로 남체에 돌아와 쉰다(쿰중 마을을 돌아오기도 함)." },
  { id: "ebc4", name: "EBC 4일차: 남체 → 풍기텡가 → 텡보체", nameLocal: "Namche Bazaar - Phunki Thanga - Tengboche", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 9.6, ascent: 820, hours: "5~6시간 (하산 약 370 m)", level: 3, tags: [], playable: true,
    desc: "아마다블람을 정면에 두고 산허리를 도는 평탄한 길(캉중마)로 시작해 두드코시강의 풍기텡가(약 3,250 m)까지 내려간 뒤, 숲길을 약 600 m 올라 쿰부 최대 사원 텡보체 곰파(약 3,860 m)에 닿는다. 오후 법회와 곰파 뒤 에베레스트 전망." },
  { id: "ebc5", name: "EBC 5일차: 텡보체 → 팡보체 → 딩보체", nameLocal: "Tengboche - Pangboche - Dingboche", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 10.7, ascent: 710, hours: "5~6시간", level: 4, tags: [], playable: true,
    desc: "랄리구라스(만병초) 숲의 데보체로 내려가 임자콜라 출렁다리를 건너, 오래된 곰파가 있는 팡보체(약 3,985 m)와 소마레를 지나 수목한계를 넘는다. 돌담 밭이 이어지는 딩보체(약 4,410 m, 운영사 안내 4,350~4,360 m)까지. 숨이 차기 시작하니 천천히." },
  { id: "ebc6", name: "EBC 6일차 고소 적응: 딩보체 → 낭카르창 왕복", nameLocal: "Dingboche - Nangkartshang", region: "에베레스트 쿰부", regionId: "everest", cai: "EE",
    km: 3.7, ascent: 720, hours: "왕복 3~4시간", level: 5, tags: ["boots"], playable: true,
    desc: "딩보체 뒤 능선을 따라 낭카르창 언덕의 기도 깃발 지점(약 5,080 m, OSM 5,073 m)까지 오르는 고소 적응. 마칼루·아마다블람·로체 남벽과 임자 계곡이 보인다. 정상(약 5,616 m)까지 가지 않고 이곳에서 돌아온다." },
  { id: "ebc7", name: "EBC 7일차: 딩보체 → 투클라 → 투클라 고개 → 로부체", nameLocal: "Dingboche - Thukla - Thukla Pass - Lobuche", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 7.8, ascent: 610, hours: "5~6시간", level: 5, tags: ["boots"], playable: true,
    desc: "페리체 골짜기 위 언덕길로 투클라(두글라, 약 4,620 m) 롯지에 내려선 뒤, 쿰부 빙하 끝 빙퇴석 비탈을 지그재그로 올라 투클라 고개(약 4,830 m)의 추모 돌탑(스콧 피셔·바부 치리 셰르파 등 에베레스트에서 숨진 산악인)을 지난다. 빙하 옆 골짜기를 따라 로부체(약 4,910~4,940 m)까지." },
  { id: "ebc8", name: "EBC 8일차: 로부체 → 고락셉 → 에베레스트 베이스캠프 → 고락셉", nameLocal: "Lobuche - Gorak Shep - Everest Base Camp", region: "에베레스트 쿰부", regionId: "everest", cai: "EE",
    km: 11.2, ascent: 420, hours: "7~8시간", level: 6, tags: ["boots"], playable: true,
    desc: "쿰부 빙하 옆 빙퇴석 둔덕을 오르내려 고락셉(5,164 m)에 짐을 두고, 빙하 위 돌길을 따라 에베레스트 베이스캠프(5,364 m 표지석·기도 깃발, 쿰부 아이스폴 아래)까지 다녀온다. 원정대 텐트는 봄 시즌(4~5월)에만. 고락셉으로 돌아와 잔다." },
  { id: "ebc9", name: "EBC 9일차: 칼라파타르 일출 왕복", nameLocal: "Gorak Shep - Kala Patthar", region: "에베레스트 쿰부", regionId: "everest", cai: "EE",
    km: 3.6, ascent: 460, hours: "왕복 2.5~3시간 (새벽 4~5시 출발)", level: 6, tags: ["boots", "lamp"], playable: true,
    desc: "새벽 헤드램프를 켜고 고락셉 뒤 검은 바위 언덕 칼라파타르(5,644 m)에 올라 에베레스트 정상 위로 떠오르는 해와 눕체·로체·푸모리, 쿰부 빙하를 내려다본다. 이번 일정 최고점. 영하 10~15℃ 바람 — 다운 재킷 필수." },
  { id: "ebcdown1", name: "EBC 하산 1: 고락셉 → 로부체 → 페리체", nameLocal: "Gorak Shep - Lobuche - Thukla - Pheriche", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 11.5, ascent: 30, hours: "4~5시간 (하산 약 930 m)", level: 4, tags: ["boots"], playable: true,
    desc: "칼라파타르에서 내려와 아침을 먹고 왔던 길로 로부체·투클라까지 내려간 뒤, 딩보체 대신 바람 부는 넓은 골짜기의 페리체(4,371 m, 히말라야 구조 협회 진료소)로 내려간다." },
  { id: "ebcdown2", name: "EBC 하산 2: 페리체 → 팡보체 → 텡보체 → 남체 바자르", nameLocal: "Pheriche - Pangboche - Tengboche - Namche Bazaar", region: "에베레스트 쿰부", regionId: "everest", cai: "E",
    km: 19.4, ascent: 860, hours: "7~8시간 (하산 약 1,700 m)", level: 5, tags: [], playable: true,
    desc: "고도를 크게 낮추는 긴 날. 팡보체·텡보체를 지나 풍기텡가로 내려갔다가 캉중마까지 다시 올라 남체로 돌아온다. 남은 남체 → 루클라는 2일차·1일차 코스를 역방향으로 걸으면 된다(공항이 오르막 끝)." },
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
