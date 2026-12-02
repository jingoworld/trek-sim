import * as THREE from "three";
import type { SablePaletteSpec } from "../shaders/sableTerrain";

/**
 * 트레킹 지역 설정. 지형 데이터 폴더(public/terrain/<id>/), 화면 표기, 해 위치(위도·계절),
 * 지형 셰이더 고도대(수목한계·너덜·바위 종류), 숲 수종, 시점, 지명 한국어 이름을 지역마다 둔다.
 * 데이터 생성은 tools/regions.py (같은 id).
 */
export type RegionId = "dolomiti" | "fitzroy" | "fiordland" | "everest";

export interface ViewSpec {
  label: string;
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

type LandmarkMap = Record<string, { x: number; y: number; z: number }>;
type Eye = (x: number, z: number, up?: number) => THREE.Vector3;

export interface RegionConfig {
  id: RegionId;
  title: string; // 둘러보기 제목
  subtitle: string;
  /** 지형 출처 표기 */
  terrainCredit: string;
  /** 코스 고도 출처 (코스 패널) */
  elevCredit: string;
  /** 위성 장면 표기 (최상급) */
  satCredit: string;
  /** 위도(도)와 해·달 적위(도): 지역의 트레킹 성수기 */
  lat: number;
  sunDecl: number;
  moonDecl: number;
  seasonNote: string;
  defaultCourse: string;
  defaultView: string;
  timeJumps: { id: string; label: string; hour: number }[];
  views: (L: LandmarkMap, eye: Eye) => Record<string, ViewSpec>;
  /** 지형 셰이더 고도대 (m) */
  shader: {
    treeLine: number; // 숲 바닥 색이 끝나는 고도
    scrubLine: number; // 덤불 끝
    screeH: number; // 너덜이 늘어나는 기준 고도
    granite: boolean; // 화강암(회색·층리 없음) / 돌로마이트(밝은 회백색·수평 층리)
    ice: boolean; // 눈·빙하 래스터(ice.png) 사용
    fogBase: number; // 높이 안개 기준 고도 (골짜기 바닥 근처)
    /** Sable 지형 팔레트 (src/shaders/sableTerrain.ts): 평평한 색 덩어리, sRGB hex */
    palette: SablePaletteSpec;
    /** 이 고도 위 바위는 분필색(돌로마이트)·밝은 화강암 (m) */
    peakH: number;
    /** 숲이 가파른 비탈(약 60°까지)도 덮음 — 피오르드랜드·히말라야 중간 산지처럼 절벽에 붙은 숲 */
    forestOnSteep?: boolean;
  };
  /** alpine = 가문비·낙엽송·잣나무 침엽수림, lenga = 남방너도밤나무(Nothofagus) 활엽수림(파타고니아 렝가 · 뉴질랜드 너도밤나무) */
  forest: { kind: "alpine" | "lenga"; treeLine: number; density?: number };
  /** 바람 세기(m/s, 서풍): 옷·배낭 흔들림. 기본 3 */
  wind?: number;
  /** 길 표지 색 (기둥 띠 두 색). 기본 빨강·흰색(알프스) */
  trailMark?: [string, string];
  /** 지명 라벨(지도 위) 한국어 */
  labelsKo: Record<string, string>;
  /** 체크포인트 짧은 이름 (고도 단면·HUD) */
  shortKo: Record<string, string>;
}

const DOLOMITI: RegionConfig = {
  id: "dolomiti",
  title: "돌로미티",
  subtitle: "트레치메 · 카디니 · 미수리나 · 아우론초 · 란드로 · 파테르노",
  terrainCredit: "남티롤 LiDAR DTM 2.5 m (CC0 · Provincia autonoma di Bolzano) · Copernicus GLO-30 DEM (© ESA)",
  elevCredit: "남티롤 LiDAR · Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2023)",
  lat: 46.62,
  sunDecl: 21.5,
  moonDecl: -12,
  seasonNote: "7월 돌로미티 기준 해·달",
  defaultCourse: "trecime",
  defaultView: "locatelli",
  timeJumps: [
    { id: "morning", label: "아침", hour: 7 },
    { id: "noon", label: "한낮", hour: 12.5 },
    { id: "enrosadira", label: "엔로사디라", hour: 19.55 },
    { id: "night", label: "밤", hour: 23 },
  ],
  views: (L, eye) => {
    const loc = L["Rifugio Locatelli"];
    const fl = L["Forcella Lavaredo"];
    const au = L["Rifugio Auronzo"];
    const cv = L["Cadini Viewpoint"];
    const cc = L["Cima Cadin di Misurina"];
    return {
      locatelli: { label: "로카텔리 산장 (북벽 정면)", pos: eye(loc.x - 75, loc.z + 45, 6), target: new THREE.Vector3(60, 2600, 90) },
      forcella: { label: "포르첼라 라바레도", pos: eye(fl.x + 120, fl.z - 380, 8), target: new THREE.Vector3(-80, 2640, 20) },
      auronzo: { label: "아우론초 산장", pos: eye(au.x + 20, au.z + 210, 12), target: new THREE.Vector3(0, 2720, 90) },
      cadini: { label: "카디니 전망대", pos: eye(cv.x - 10, cv.z - 25, 4), target: new THREE.Vector3(cc.x, cc.y - 60, cc.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(3100, 3500, -3200), target: new THREE.Vector3(200, 2600, -100) },
    };
  },
  shader: {
    treeLine: 2150, scrubLine: 2300, screeH: 2300, granite: false, ice: false, fogBase: 1500, peakH: 2850,
    // 7월 돌로미티: 초록이 바랜 고산 초지 + 오커 마른 풀, 크림색 돌로마이트에 테라코타 지층 띠, 정상부 분필 흰색
    palette: {
      meadow: "#8e9a56", meadowDry: "#bda766", forest: "#3d5a3b", scrub: "#566b40", scree: "#d3cab6", dirt: "#c9a679",
      rockA: "#dccfb5", rockB: "#c9b89d", band: "#b48e6e", peak: "#f2ece0", wall: "#b4a48c", snow: "#f4f6f8",
    },
  },
  forest: { kind: "alpine", treeLine: 2150 },
  labelsKo: {
    "Rifugio Auronzo": "아우론초 산장 2,320m",
    "Maria Ausiliatrice": "마리아 아우실리아트리체 예배당",
    "Rifugio Lavaredo": "라바레도 산장 2,344m",
    "Forcella Lavaredo": "포르첼라 라바레도 2,454m",
    "Rifugio Locatelli": "로카텔리 산장 2,405m",
    "Malga Langalm": "말가 랑알름",
    "Forcella Col di Mezzo": "포르첼라 콜 디 메초 2,315m",
    "Monte Paterno": "몬테 파테르노 2,744m",
    "Lago dei Piani": "피아니 호수",
    "Cima Ovest": "치마 오베스트 2,973m",
    "Cima Grande": "치마 그란데 2,999m",
    "Cima Piccola": "치마 피콜라 2,857m",
    "Cadini Viewpoint": "카디니 전망대",
    "Rifugio Fonda Savio": "폰다 사비오 산장",
    "Cima Cadin di Misurina": "치마 카딘 디 미수리나 2,670m",
    "Lago di Misurina": "미수리나 호수 1,754m",
    "Auronzo di Cadore": "아우론초 디 카도레",
    Landro: "란드로 · 드라이 친넨 호텔",
    "Forcella del Camoscio": "포르첼라 델 카모시오",
  },
  shortKo: {
    "Rifugio Auronzo": "아우론초",
    "Rifugio Lavaredo": "라바레도",
    "Forcella Lavaredo": "포르첼라",
    "Rifugio Locatelli": "로카텔리",
    "Malga Langalm": "랑알름",
    "Forcella Col di Mezzo": "콜 디 메초",
    "Cadini Viewpoint": "전망대",
    "Lago di Misurina": "미수리나",
    "Lago d'Antorno": "안토르노",
    "Auronzo di Cadore": "아우론초 마을",
    "Val Marzon": "마르촌 입구",
    "Sentiero Val Marzon": "등산로 시작",
    Rienztal: "리엔츠 계곡",
    Landro: "란드로",
    "Galleria del Paterno": "갤러리",
    "Forcella del Camoscio": "카모시오",
    "Monte Paterno": "정상",
    "Forcella Passaporto": "파사포르토",
  },
};

const FITZROY: RegionConfig = {
  id: "fitzroy",
  title: "파타고니아 · 엘 찰텐",
  subtitle: "피츠로이(트레스 호수) · 세로토레(토레 호수) · 마에스트리 · 마드레 이 이하",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 화강암 첨봉 정상 고도 보정)",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2024-01-12)",
  // 엘 찰텐 49.33°S, 1월 중순(남반구 한여름) 해 적위 약 -21°: 해가 북쪽 하늘을 지나고 낮이 약 15시간 반
  lat: -49.3,
  sunDecl: -21,
  moonDecl: 12,
  seasonNote: "1월 엘 찰텐 기준 해·달 (해가 북쪽으로 돎)",
  defaultCourse: "fitzroy",
  defaultView: "capri",
  timeJumps: [
    // 일출 직후 동쪽 해가 화강암 첨봉을 붉게 물들이는 '아마네세르 로호'(붉은 피츠로이)
    { id: "sunrise", label: "붉은 피츠로이(일출)", hour: 4.5 },
    { id: "morning", label: "아침", hour: 7.5 },
    { id: "noon", label: "한낮", hour: 12.5 },
    { id: "night", label: "밤", hour: 23 },
  ],
  views: (L, eye) => {
    const tres = L["Laguna de los Tres"];
    const capri = L["Laguna Capri"];
    const torreM = L["Mirador Laguna Torre"];
    const maestri = L["Mirador Maestri"];
    const town = L["El Chaltén"];
    const fz = L["Monte Fitz Roy"];
    const ct = L["Cerro Torre"];
    return {
      capri: { label: "카프리 호수", pos: eye(capri.x + 60, capri.z + 40, 5), target: new THREE.Vector3(fz.x, fz.y - 500, fz.z) },
      tres: { label: "트레스 호수 (피츠로이 정면)", pos: eye(tres.x + 70, tres.z + 30, 30), target: new THREE.Vector3(fz.x, fz.y - 1500, fz.z) },
      torre: { label: "토레 호수 (세로토레)", pos: eye(torreM.x + 20, torreM.z + 20, 5), target: new THREE.Vector3(ct.x, ct.y - 500, ct.z) },
      maestri: { label: "마에스트리 전망대", pos: eye(maestri.x + 10, maestri.z + 10, 4), target: new THREE.Vector3(ct.x, ct.y - 400, ct.z) },
      chalten: { label: "엘 찰텐 마을", pos: eye(town.x + 900, town.z + 300, 60), target: new THREE.Vector3(fz.x, fz.y - 700, fz.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(9000, 4200, 6500), target: new THREE.Vector3(-1500, 1800, 2000) },
    };
  },
  // 렝가 숲 수목한계: OSM 숲 분포 고도 95~99 백분위 980~1,050 m (근처 토로 계곡 연구 950~1,100 m)
  shader: {
    treeLine: 1020, scrubLine: 1120, screeH: 1250, granite: true, ice: true, fogBase: 400, peakH: 2500,
    // 엘 찰텐: 동쪽 스텝의 누런 풀밭(오커) + 렝가 숲, 회색 화강암(층리 없음, 세로 균열), 첨봉 수직 벽은 짙은 회색, 눈·빙하는 푸른 흰색
    palette: {
      meadow: "#999a5c", meadowDry: "#c6ae6e", forest: "#3c583a", scrub: "#5b6a3f", scree: "#aaa59c", dirt: "#b99d74",
      rockA: "#9d9891", rockB: "#827d78", band: "#5f5b58", peak: "#d4cfc6", wall: "#55535a", snow: "#f1f5f9",
    },
  },
  forest: { kind: "lenga", treeLine: 1020 },
  wind: 9, // 파타고니아 편서풍
  trailMark: ["#e8c23a", "#e8c23a"],
  labelsKo: {
    "El Chaltén": "엘 찰텐 400m",
    "Centro de Visitantes": "국립공원 안내소",
    "Mirador Río de las Vueltas": "리오 데 라스 부엘타스 전망대",
    "Laguna Capri": "카프리 호수 750m",
    "Mirador Fitz Roy": "피츠로이 전망대",
    "Campamento Poincenot": "포인세노 야영장",
    "Laguna de los Tres": "트레스 호수 1,170m",
    "Laguna Sucia": "수시아 호수",
    "Laguna Madre": "마드레 호수",
    "Laguna Hija": "이하 호수",
    "Mirador Cascada Margarita": "마르가리타 폭포 전망대",
    "Mirador Cerro Torre": "세로토레 전망대",
    "Campamento De Agostini": "데 아고스티니 야영장",
    "Mirador Laguna Torre": "토레 호수 전망대 630m",
    "Mirador Maestri": "마에스트리 전망대",
    "Laguna Torre": "토레 호수",
    "Cerro Madsen": "세로 마드센",
    "Loma del Pliegue Tumbado": "로마 델 플리에게 툼바도",
    "Cerro Solo": "세로 솔로",
    "Monte Fitz Roy": "피츠로이 3,405m",
    "Aguja Poincenot": "포인세노 3,002m",
    "Aguja Val de Biois": "발 데 비오이스",
    "Aguja Mermoz": "메르모즈 2,732m",
    "Aguja Guillaumet": "기요메 2,574m",
    "Aguja Desmochada": "데스모차다",
    "Aguja Rafael Juárez": "라파엘 후아레스",
    "Aguja Saint-Exupéry": "생텍쥐페리 2,558m",
    "Cerro Torre": "세로토레 3,128m",
    "Torre Egger": "토레 에거",
    "Cerro Standhardt": "스탄다르트",
  },
  shortKo: {
    "Sendero al Fitz Roy": "피츠로이 입구",
    "Mirador Río de las Vueltas": "부엘타스 전망대",
    "Laguna Capri": "카프리 호수",
    "Campamento Poincenot": "포인세노",
    "Río Blanco": "리오 블랑코",
    "Laguna de los Tres": "트레스 호수",
    "Senda a Laguna Torre": "토레 입구",
    "Mirador Cascada Margarita": "마르가리타 폭포",
    "Mirador Cerro Torre": "세로토레 전망대",
    "Campamento De Agostini": "아고스티니",
    "Mirador Laguna Torre": "토레 호수",
    "Mirador Maestri": "마에스트리",
    "Laguna Madre": "마드레 호수",
    "Laguna Hija": "이하 호수",
  },
};


const FIORDLAND: RegionConfig = {
  id: "fiordland",
  title: "뉴질랜드 · 피오르드랜드",
  subtitle: "밀포드 트랙(매키넌 패스) · 루트번 트랙(해리스 새들) · 키 서밋",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA) · 25 m 큰 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2024-02-20)",
  // 매키넌 패스 44.8°S, 1월(남반구 한여름) 해 적위 약 -21°: 해가 북쪽 하늘, 낮이 약 15시간 반
  lat: -44.8,
  sunDecl: -21,
  moonDecl: 12,
  seasonNote: "1월 피오르드랜드 기준 해·달 (해가 북쪽으로 돎)",
  defaultCourse: "milford3",
  defaultView: "mckinnon",
  timeJumps: [
    { id: "morning", label: "아침", hour: 7 },
    { id: "noon", label: "한낮", hour: 12.5 },
    { id: "evening", label: "저녁 노을", hour: 19.3 },
    { id: "night", label: "밤", hour: 23 },
  ],
  views: (L, eye) => {
    const mk = L["McKinnon Pass"];
    const bal = L["Mount Balloon"];
    const hs = L["Harris Saddle"];
    const lm = L["Lake Mackenzie Hut"];
    const ks = L["Key Summit"];
    const ch = L["Mount Christina"];
    const cl = L["Clinton Hut"];
    const sp = L["Sandfly Point"];
    const mp = L["Mitre Peak"];
    return {
      mckinnon: { label: "매키넌 패스 (클린턴 계곡)", pos: eye(mk.x + 60, mk.z + 20, 6), target: new THREE.Vector3(bal.x + 2500, bal.y - 900, bal.z + 3500) },
      clinton: { label: "클린턴 계곡", pos: eye(cl.x - 600, cl.z - 1500, 90), target: new THREE.Vector3(mk.x, mk.y + 200, mk.z) },
      harris: { label: "해리스 새들 (홀리퍼드 계곡)", pos: eye(hs.x + 30, hs.z + 40, 6), target: new THREE.Vector3(ch.x, ch.y - 600, ch.z) },
      mackenzie: { label: "매켄지 호수", pos: eye(lm.x + 150, lm.z - 350, 25), target: new THREE.Vector3(lm.x - 200, lm.y + 300, lm.z + 1200) },
      keysummit: { label: "키 서밋", pos: eye(ks.x, ks.z, 5), target: new THREE.Vector3(ch.x, ch.y - 500, ch.z) },
      milford: { label: "샌드플라이 포인트 (밀포드 사운드)", pos: eye(sp.x + 200, sp.z + 300, 40), target: new THREE.Vector3(mp.x, mp.y - 500, mp.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(mk.x + 9000, 3800, mk.z + 9000), target: new THREE.Vector3(mk.x + 6000, 900, mk.z - 2000) },
    };
  },
  // 수목한계: 남섬 남부 약 1,000~1,100 m (서쪽 습한 곳은 은너도밤나무, 동쪽은 산너도밤나무가 한계)
  shader: {
    treeLine: 1050, scrubLine: 1200, screeH: 1300, granite: true, ice: true, fogBase: 200, peakH: 1750, forestOnSteep: true,
    // 피오르드랜드: 짙은 너도밤나무 숲, 황금빛 터석(tussock) 초지, 비에 젖은 짙은 회색 편마암·화강암, 고지대 설원
    palette: {
      meadow: "#9a9a58", meadowDry: "#c4a862", forest: "#2f4f33", scrub: "#5e6d3e", scree: "#9d9a93", dirt: "#a88f6c",
      rockA: "#8f8c88", rockB: "#74716e", band: "#55524f", peak: "#cfccc5", wall: "#4d4c52", snow: "#f2f5f8",
    },
  },
  forest: { kind: "lenga", treeLine: 1050, density: 0.45 }, // 지도의 절반이 숲 → 나무 간격을 넓혀 삼각형 예산 안으로
  wind: 5,
  // DOC 길 표지: 주황색 삼각형
  trailMark: ["#e8742a", "#e8742a"],
  labelsKo: {
    "Glade Wharf": "글레이드 워프",
    "Glade House": "글레이드 하우스 (가이드 롯지)",
    "Clinton Hut": "클린턴 산장",
    "Hirere Falls": "히레레 폭포",
    "Pompolona Lodge": "폼폴로나 롯지 (가이드)",
    "Mintaro Hut": "민타로 산장",
    "McKinnon Pass": "매키넌 패스 1,154m",
    "Quintin Lodge": "퀸틴 롯지 · 셸터",
    "Sutherland Falls": "서덜랜드 폭포 (580m 낙차)",
    "Dumpling Hut": "덤플링 산장",
    "Mackay Falls": "매케이 폭포",
    "Giant Gate Falls": "자이언트 게이트 폭포",
    "Sandfly Point": "샌드플라이 포인트 (종점)",
    "Milford Sound": "밀포드 사운드",
    "Routeburn Shelter": "루트번 셸터 (출발)",
    "Routeburn Flats Hut": "루트번 플랫 산장",
    "Routeburn Falls Hut": "루트번 폭포 산장",
    "Harris Saddle": "해리스 새들 1,255m",
    "Lake Harris": "해리스 호수",
    "Lake Mackenzie Hut": "매켄지 호수 산장",
    "Earland Falls": "얼랜드 폭포",
    "Lake Howden": "하우든 호수",
    "The Divide": "더 디바이드 (종점) 532m",
    "Mount Balloon": "벌룬 산 1,847m",
    "Mount Hart": "하트 산 1,679m",
    "Mount Elliot": "엘리엇 산 1,990m",
    "Mitre Peak": "마이터 피크 1,683m",
    "Pariroa / Castle Mount": "캐슬 마운트 2,122m",
    "Mount Christina": "크리스티나 산 2,474m",
    "Key Summit": "키 서밋 918m",
    "Conical Hill": "코니컬 힐 1,515m",
    "Mount Xenicus": "제니커스 산 1,912m",
    "Emily Peak": "에밀리 피크 1,815m",
    "Mount Bonpland": "본플랜드 산 2,343m",
  },
  shortKo: {
    "Glade Wharf": "글레이드 워프",
    "Glade House": "글레이드 하우스",
    "Clinton Hut": "클린턴 산장",
    "Hirere Falls": "히레레 폭포",
    "Pompolona Lodge": "폼폴로나",
    "Mintaro Hut": "민타로 산장",
    "McKinnon Pass": "매키넌 패스",
    "Quintin Lodge": "퀸틴",
    "Sutherland Falls": "서덜랜드 폭포",
    "Dumpling Hut": "덤플링 산장",
    "Mackay Falls": "매케이 폭포",
    "Giant Gate Falls": "자이언트 게이트",
    "Sandfly Point": "샌드플라이",
    "Routeburn Shelter": "루트번 셸터",
    "Routeburn Flats Hut": "루트번 플랫",
    "Routeburn Falls Hut": "루트번 폭포 산장",
    "Harris Saddle": "해리스 새들",
    "Lake Mackenzie Hut": "매켄지 호수",
    "Earland Falls": "얼랜드 폭포",
    "Lake Howden": "하우든 호수",
    "The Divide": "더 디바이드",
    "Key Summit": "키 서밋",
    "Conical Hill": "코니컬 힐",
  },
};

const EVEREST: RegionConfig = {
  id: "everest",
  title: "네팔 · 에베레스트 쿰부",
  subtitle: "루클라 · 남체 바자르 · 텡보체 · 에베레스트 베이스캠프 · 칼라파타르",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 에베레스트·로체·눕체·아마다블람 등 정상 고도 보정) · 25 m 큰 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2024-11-17)",
  // 남체 27.8°N, 10월 하순(트레킹 성수기) 해 적위 약 -12°: 한낮 해 고도 약 50°, 낮 약 11시간
  lat: 27.9,
  sunDecl: -12,
  moonDecl: 15,
  seasonNote: "10월 하순 쿰부 기준 해·달 (네팔 시간 ≈ 태양시)",
  defaultCourse: "ebc8",
  defaultView: "kalapatthar",
  timeJumps: [
    { id: "sunrise", label: "칼라파타르 일출", hour: 6.4 },
    { id: "morning", label: "아침", hour: 8 },
    { id: "noon", label: "한낮", hour: 12 },
    { id: "evening", label: "에베레스트 노을", hour: 17.45 },
    { id: "night", label: "밤", hour: 21 },
  ],
  views: (L, eye) => {
    const kp = L["Kala Patthar"];
    const ev = L["Mount Everest"];
    const nu = L["Nuptse"];
    const ebc = L["Everest Base Camp"];
    const tb = L["Tengboche"];
    const ad = L["Ama Dablam"];
    const hev = L["Hotel Everest View"];
    const nb = L["Namche Bazaar"];
    const th = L["Thamserku"];
    const db = L["Dingboche"];
    const lh = L["Lhotse"];
    return {
      kalapatthar: { label: "칼라파타르 (에베레스트 정면)", pos: eye(kp.x - 10, kp.z + 15, 14), target: new THREE.Vector3(ev.x, ev.y - 1800, ev.z) },
      ebc: { label: "에베레스트 베이스캠프 (쿰부 아이스폴)", pos: eye(ebc.x - 60, ebc.z + 40, 5), target: new THREE.Vector3(ebc.x + 2500, ebc.y + 600, ebc.z - 1200) },
      tengboche: { label: "텡보체 곰파 (아마다블람·에베레스트)", pos: eye(tb.x - 40, tb.z + 30, 6), target: new THREE.Vector3((ad.x + ev.x) / 2, 6200, (ad.z + ev.z) / 2) },
      everestview: { label: "에베레스트 뷰 호텔", pos: eye(hev.x + 30, hev.z - 60, 6), target: new THREE.Vector3(ev.x, ev.y - 2500, ev.z) },
      namche: { label: "남체 바자르 (탐세르쿠)", pos: eye(nb.x - 250, nb.z - 450, 40), target: new THREE.Vector3(th.x, th.y - 2200, th.z) },
      dingboche: { label: "딩보체 (로체 남벽·아마다블람)", pos: eye(db.x - 100, db.z - 150, 20), target: new THREE.Vector3(lh.x, lh.y - 3000, lh.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(nu.x - 16000, 9500, nu.z + 14000), target: new THREE.Vector3(nu.x, 5600, nu.z) },
    };
  },
  // 수목한계: 쿰부 약 3,900~4,000 m (블루파인·전나무·자작나무·만병초), 위로 향나무 관목 약 4,400 m, 4,600 m 위 너덜·빙퇴석
  shader: {
    treeLine: 3950, scrubLine: 4400, screeH: 4700, granite: true, ice: true, fogBase: 2800, peakH: 6000,
    // 쿰부 10~11월: 마른 갈색 고산 초지, 짙은 침엽수, 회갈색 빙퇴석·편마암, 흰 설산
    palette: {
      meadow: "#988a69", meadowDry: "#ae9a7a", forest: "#2c4634", scrub: "#6c6542", scree: "#9a8e7f", dirt: "#a5876a",
      rockA: "#8d8680", rockB: "#736d68", band: "#58524e", peak: "#d6d4d0", wall: "#4b484d", snow: "#f3f6fa",
    },
  },
  forest: { kind: "alpine", treeLine: 3950, density: 0.7 },
  wind: 6,
  // 길 표지: 돌탑(마니석) 위 기도 깃발 — 파랑·노랑
  trailMark: ["#2f6fc4", "#e8c23a"],
  labelsKo: {
    Lukla: "루클라 2,860m",
    Phakding: "팍딩 2,610m",
    Monjo: "몬조 (국립공원 입구)",
    Jorsale: "조르살레",
    "Hillary Bridge": "힐러리 다리",
    "Namche Bazaar": "남체 바자르 3,440m",
    Syangboche: "샹보체",
    "Hotel Everest View": "에베레스트 뷰 호텔 3,880m",
    Khumjung: "쿰중",
    Kyangjuma: "캉중마",
    "Phunki Thanga": "풍기텡가 3,250m",
    Tengboche: "텡보체 곰파 3,860m",
    Deboche: "데보체",
    Pangboche: "팡보체 3,985m",
    Shomare: "소마레",
    Pheriche: "페리체 4,371m",
    Dingboche: "딩보체 4,410m",
    Chhukung: "추쿵",
    Thukla: "투클라 4,620m",
    "Thukla Pass": "투클라 고개 (추모비) 4,830m",
    Lobuche: "로부체 4,940m",
    "Gorak Shep": "고락셉 5,164m",
    "Everest Base Camp": "에베레스트 베이스캠프 5,364m",
    "Kala Patthar": "칼라파타르 5,644m",
    Nangkartshang: "낭카르창 5,083m",
    Phortse: "포르체",
    "Mount Everest": "에베레스트 8,849m",
    Lhotse: "로체 8,516m",
    Nuptse: "눕체 7,861m",
    Pumori: "푸모리 7,161m",
    "Ama Dablam": "아마다블람 6,812m",
    Kangtega: "캉테가 6,782m",
    Thamserku: "탐세르쿠 6,623m",
    "Kusum Kangguru": "쿠숨 캉구루 6,367m",
    "Kongde Ri": "콩데 6,187m",
    Khumbila: "쿰빌라 5,761m",
    Taboche: "타보체 6,495m",
    Cholatse: "촐라체 6,440m",
    "Lobuche East": "로부체 동봉 6,119m",
    Pokalde: "포칼데 5,806m",
    "Island Peak": "임자체(아일랜드 피크) 6,165m",
    Changtse: "창체 7,543m",
    Makalu: "마칼루 8,485m",
    "Cho Oyu": "초오유 8,188m",
  },
  shortKo: {
    Lukla: "루클라",
    Phakding: "팍딩",
    Monjo: "몬조",
    Jorsale: "조르살레",
    "Hillary Bridge": "힐러리 다리",
    "Namche Bazaar": "남체",
    Syangboche: "샹보체",
    "Hotel Everest View": "뷰 호텔",
    Kyangjuma: "캉중마",
    "Phunki Thanga": "풍기텡가",
    Tengboche: "텡보체",
    Deboche: "데보체",
    Pangboche: "팡보체",
    Shomare: "소마레",
    Pheriche: "페리체",
    Dingboche: "딩보체",
    Nangkartshang: "낭카르창",
    Thukla: "투클라",
    "Thukla Pass": "투클라 고개",
    Lobuche: "로부체",
    "Gorak Shep": "고락셉",
    "Everest Base Camp": "EBC",
    "Kala Patthar": "칼라파타르",
  },
};

export const REGION_CONFIGS: Record<RegionId, RegionConfig> = { dolomiti: DOLOMITI, fitzroy: FITZROY, fiordland: FIORDLAND, everest: EVEREST };

let current: RegionConfig = DOLOMITI;
export const getRegion = () => current;
export function setRegionConfig(id: string) {
  current = REGION_CONFIGS[id as RegionId] ?? DOLOMITI;
}

/** 지형 데이터 경로: 정적 단일 페이지 빌드는 window.TERRAIN_BASE = "terrain/" (상대 경로) */
export function terrainBase() {
  const root = (globalThis as { TERRAIN_BASE?: string }).TERRAIN_BASE ?? "/terrain/";
  return `${root}${current.id}/`;
}

/** 모든 지역의 체크포인트 짧은 이름 */
export const shortName = (name: string) => current.shortKo[name] ?? Object.values(REGION_CONFIGS).find((r) => r.shortKo[name])?.shortKo[name] ?? name;
