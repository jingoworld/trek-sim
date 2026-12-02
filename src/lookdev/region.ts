import * as THREE from "three";
import type { SablePaletteSpec } from "../shaders/sableTerrain";

/**
 * 트레킹 지역 설정. 지형 데이터 폴더(public/terrain/<id>/), 화면 표기, 해 위치(위도·계절),
 * 지형 셰이더 고도대(수목한계·너덜·바위 종류), 숲 수종, 시점, 지명 한국어 이름을 지역마다 둔다.
 * 데이터 생성은 tools/regions.py (같은 id).
 */
export type RegionId = "dolomiti" | "fitzroy" | "fiordland" | "hauteroute";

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

const HAUTEROUTE: RegionConfig = {
  id: "hauteroute",
  title: "오트 루트 (샤모니 → 체르마트)",
  subtitle: "트리앙 · 샹페 · 몽포르 · 프라플뢰리 · 아롤라 · 무아리 · 진알 · 그뤼벤 · 유로파벡 · 체르마트",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA) · 30 m 큰 지도 (약 80×48 km)",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2023-08-22·24)",
  // 발레 46.0°N, 7월 해 적위 약 +21°: 남중 고도 약 65°, 해넘이 태양시 약 19:34 (스위스 여름 시각으로 약 21시)
  lat: 46.0,
  sunDecl: 21,
  moonDecl: -10,
  seasonNote: "7월 발레(스위스) 기준 해·달 (태양시: 12시 = 남중, 여름 시각으로는 약 13시 반)",
  defaultCourse: "hr07",
  defaultView: "matterhorn",
  timeJumps: [
    { id: "morning", label: "아침", hour: 7 },
    { id: "noon", label: "한낮", hour: 12.5 },
    { id: "alpenglow", label: "마터호른 알펜글로", hour: 19.45 },
    { id: "night", label: "밤", hour: 23 },
  ],
  views: (L, eye) => {
    const mt = L["Matterhorn"];
    const ta = L["Täschalp"];
    const pc = L["Pas de Chèvres"];
    const mc = L["Mont Collon"];
    const ct = L["Col de Torrent"];
    const db = L["Dent Blanche"];
    const mf = L["Cabane du Mont Fort"];
    const gc = L["Grand Combin"];
    const cb = L["Col de Balme"];
    const mb = L["Mont Blanc"];
    const fo = L["Forcletta"];
    const wh = L["Weisshorn"];
    return {
      matterhorn: { label: "유로파벡 · 테슈알프 (마터호른)", pos: eye(ta.x - 150, ta.z - 200, 8), target: new THREE.Vector3(mt.x, mt.y - 700, mt.z) },
      chevres: { label: "파 드 셰브르 (아롤라 골짜기)", pos: eye(pc.x + 30, pc.z, 6), target: new THREE.Vector3(mc.x, mc.y - 700, mc.z) },
      torrent: { label: "콜 드 토랑 (당 블랑슈)", pos: eye(ct.x, ct.z, 6), target: new THREE.Vector3(db.x, db.y - 900, db.z) },
      montfort: { label: "몽포르 산장 (그랑 콩뱅)", pos: eye(mf.x, mf.z - 40, 8), target: new THREE.Vector3(gc.x, gc.y - 900, gc.z) },
      forcletta: { label: "포르클레타 (바이스호른)", pos: eye(fo.x, fo.z, 6), target: new THREE.Vector3(wh.x, wh.y - 900, wh.z) },
      balme: { label: "콜 드 발므 (몽블랑 산군)", pos: eye(cb.x, cb.z, 6), target: new THREE.Vector3(mb.x + 4000, mb.y - 1500, mb.z - 6000) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(mt.x - 9000, 6200, mt.z - 17000), target: new THREE.Vector3(mt.x - 1000, 3000, mt.z - 3000) },
    };
  },
  // 수목한계: 건조한 발레 안쪽(아롤라·아니비에·마터탈) 약 2,200~2,300 m — 낙엽송·아롤라 잣나무(Pinus cembra)
  shader: {
    treeLine: 2200, scrubLine: 2450, screeH: 2550, granite: true, ice: true, fogBase: 1600, peakH: 3500,
    // 발레: 건조한 남향 비탈의 황갈색 풀밭, 짙은 아롤라 잣나무 숲, 회청색 편마암·편암(층리 없음), 4,000 m 급 설원·빙하
    palette: {
      meadow: "#a29a5a", meadowDry: "#cfa766", forest: "#26402e", scrub: "#5a6a44", scree: "#a4a7a8", dirt: "#b8966a",
      rockA: "#8b939b", rockB: "#707983", band: "#57606b", peak: "#d5dade", wall: "#4a5361", snow: "#f3f6fa",
    },
  },
  forest: { kind: "alpine", treeLine: 2200, density: 0.6 },
  wind: 4,
  // 스위스 산길(Bergweg) 표지: 흰·빨강·흰
  trailMark: ["#f2efe8", "#cc2f28"],
  labelsKo: {
    Chamonix: "샤모니 1,035m",
    "Argentière": "아르장티에르 1,252m",
    "Le Tour": "르 투르 1,453m",
    "Col de Balme": "콜 드 발므 2,191m (프랑스·스위스 국경)",
    Trient: "트리앙 1,279m",
    "Fenêtre d'Arpette": "페네트르 다르페트 2,665m",
    "Relais d'Arpette": "를레 다르페트",
    "Champex-Lac": "샹페 락 1,466m",
    Sembrancher: "상브랑셰 717m",
    "Le Châble": "르 샤블 821m",
    Verbier: "베르비에",
    Clambin: "클랑뱅",
    "Cabane du Mont Fort": "몽포르 산장 2,457m",
    "Col Termin": "콜 테르맹 2,648m",
    "Col de Louvie": "콜 드 루비 2,921m",
    "Col de Prafleuri": "콜 드 프라플뢰리 2,965m",
    "Cabane de Prafleuri": "프라플뢰리 산장 2,662m",
    "Col des Roux": "콜 데 루 2,804m",
    "Lac des Dix": "디스 호수",
    "Cabane des Dix": "디스 산장 2,928m",
    "Pas de Chèvres": "파 드 셰브르 2,855m (사다리)",
    "Col de Riedmatten": "콜 드 리드마텐 2,919m",
    Arolla: "아롤라 2,006m",
    "Lac Bleu": "라크 블뢰 2,090m",
    "Les Haudères": "레 오데르 1,452m",
    "La Sage": "라 사주 1,667m",
    Villa: "빌라",
    "Béplan": "베플랑",
    "Moiry Glacier": "무아리 빙하 주차장",
    "Col de Torrent": "콜 드 토랑 2,916m",
    "Barrage de Moiry": "무아리 댐 2,249m",
    "Cabane de Moiry": "무아리 산장 2,825m",
    "Col de Sorebois": "콜 드 소르부아 2,835m",
    Zinal: "진알 1,675m",
    Forcletta: "포르클레타 2,874m",
    Gruben: "그뤼벤 (마이덴) 1,822m",
    Augstbordpass: "아우크스트보르트 패스 2,894m",
    Jungen: "융엔 1,955m",
    "St. Niklaus": "장크트니클라우스 1,127m",
    Gasenried: "가젠리트 1,659m",
    "Europahütte": "유로파휘테 2,220m",
    "Charles Kuonen Bridge": "샤를 쿠오넨 출렁다리",
    "Täschalp": "테슈알프 2,214m",
    Tufteren: "투프테렌 2,215m",
    Zermatt: "체르마트 1,608m",
    "Mont Blanc": "몽블랑 4,806m",
    "Aiguille Verte": "에귀유 베르트 4,122m",
    "Aiguille d'Argentière": "에귀유 다르장티에르 3,901m",
    "Grand Combin": "그랑 콩뱅 4,314m",
    "Mont Fort": "몽포르 3,329m",
    Rosablanche: "로자블랑슈 3,336m",
    "Mont Blanc de Cheilon": "몽블랑 드 셰이롱 3,870m",
    "Pigne d'Arolla": "피뉴 다롤라 3,790m",
    "Mont Collon": "몽콜롱 3,637m",
    "Dent Blanche": "당 블랑슈 4,357m",
    "Grand Cornier": "그랑 코르니에 3,962m",
    "Ober Gabelhorn": "오버 가벨호른 4,063m",
    Zinalrothorn: "치날로트호른 4,221m",
    Weisshorn: "바이스호른 4,506m",
    Bishorn: "비스호른 4,153m",
    Brunegghorn: "브루네크호른 3,833m",
    Matterhorn: "마터호른 4,478m",
    Dom: "돔 4,545m",
    "Täschhorn": "테슈호른 4,491m",
    Augstbordhorn: "아우크스트보르트호른 2,972m",
  },
  shortKo: {
    Chamonix: "샤모니",
    "Argentière": "아르장티에르",
    "Le Tour": "르 투르",
    "Col de Balme": "콜 드 발므",
    Trient: "트리앙",
    "Fenêtre d'Arpette": "페네트르 다르페트",
    "Relais d'Arpette": "를레 다르페트",
    "Champex-Lac": "샹페",
    Sembrancher: "상브랑셰",
    "Le Châble": "르 샤블",
    Clambin: "클랑뱅",
    "Cabane du Mont Fort": "몽포르 산장",
    "Col Termin": "콜 테르맹",
    "Col de Louvie": "콜 드 루비",
    "Col de Prafleuri": "프라플뢰리 고개",
    "Cabane de Prafleuri": "프라플뢰리 산장",
    "Col des Roux": "콜 데 루",
    "Lac des Dix": "디스 호수",
    "Pas de Chèvres": "파 드 셰브르",
    Arolla: "아롤라",
    "Lac Bleu": "라크 블뢰",
    "Les Haudères": "레 오데르",
    "La Sage": "라 사주",
    Villa: "빌라",
    "Béplan": "베플랑",
    "Moiry Glacier": "무아리 빙하",
    "Col de Torrent": "콜 드 토랑",
    "Barrage de Moiry": "무아리 댐",
    "Cabane de Moiry": "무아리 산장",
    "Col de Sorebois": "콜 드 소르부아",
    Zinal: "진알",
    Forcletta: "포르클레타",
    Gruben: "그뤼벤",
    Augstbordpass: "아우크스트보르트",
    Jungen: "융엔",
    "St. Niklaus": "장크트니클라우스",
    Gasenried: "가젠리트",
    "Europahütte": "유로파휘테",
    "Charles Kuonen Bridge": "쿠오넨 출렁다리",
    "Täschalp": "테슈알프",
    Tufteren: "투프테렌",
    Zermatt: "체르마트",
  },
};

export const REGION_CONFIGS: Record<RegionId, RegionConfig> = { dolomiti: DOLOMITI, fitzroy: FITZROY, fiordland: FIORDLAND, hauteroute: HAUTEROUTE };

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
