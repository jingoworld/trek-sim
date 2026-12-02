import * as THREE from "three";
import type { SablePaletteSpec } from "../shaders/sableTerrain";

/**
 * 트레킹 지역 설정. 지형 데이터 폴더(public/terrain/<id>/), 화면 표기, 해 위치(위도·계절),
 * 지형 셰이더 고도대(수목한계·너덜·바위 종류), 숲 수종, 시점, 지명 한국어 이름을 지역마다 둔다.
 * 데이터 생성은 tools/regions.py (같은 id).
 */
export type RegionId = "dolomiti" | "fitzroy" | "fiordland" | "annapurna" | "alai" | "inca" | "hauteroute";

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
    /** 바위가 시작되는 경사(°). 기본 25 — 잉카 트레일처럼 풀이 가파른 비탈(약 40°)까지 덮는 곳은 높임 */
    rockSlope?: number;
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
    const tu = L["Tufteren"];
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
      matterhorn: { label: "유로파벡 · 투프테렌 (마터호른)", pos: eye(tu.x - 100, tu.z + 100, 25), target: new THREE.Vector3(mt.x, mt.y - 700, mt.z) },
      chevres: { label: "파 드 셰브르 (아롤라 골짜기)", pos: eye(pc.x + 150, pc.z + 40, 45), target: new THREE.Vector3(mc.x, mc.y - 900, mc.z) },
      torrent: { label: "콜 드 토랑 (당 블랑슈)", pos: eye(ct.x - 150, ct.z - 250, 60), target: new THREE.Vector3(db.x, db.y - 1200, db.z) },
      montfort: { label: "몽포르 산장 (그랑 콩뱅)", pos: eye(mf.x, mf.z - 40, 8), target: new THREE.Vector3(gc.x, gc.y - 900, gc.z) },
      forcletta: { label: "포르클레타 (바이스호른)", pos: eye(fo.x, fo.z, 6), target: new THREE.Vector3(wh.x, wh.y - 900, wh.z) },
      balme: { label: "콜 드 발므 (몽블랑 산군)", pos: eye(cb.x, cb.z, 6), target: new THREE.Vector3(mb.x + 4000, mb.y - 1500, mb.z - 6000) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(mt.x - 9000, 6200, mt.z - 17000), target: new THREE.Vector3(mt.x - 1000, 3000, mt.z - 3000) },
    };
  },
  // 수목한계: 건조한 발레 안쪽(아롤라·아니비에·마터탈) 약 2,200~2,300 m — 낙엽송·아롤라 잣나무(Pinus cembra)
  shader: {
    treeLine: 2200, scrubLine: 2450, screeH: 2550, granite: true, ice: true, fogBase: 1600, peakH: 3500, rockSlope: 33,
    // 발레: 건조한 남향 비탈의 황갈색 풀밭, 짙은 아롤라 잣나무 숲, 회청색 편마암·편암(층리 없음), 4,000 m 급 설원·빙하
    palette: {
      meadow: "#9c9a5e", meadowDry: "#bba274", forest: "#26402e", scrub: "#5a6a44", scree: "#a4a7a8", dirt: "#b8966a",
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

const ANNAPURNA: RegionConfig = {
  id: "annapurna",
  title: "네팔 · 안나푸르나",
  subtitle: "푼힐 · 안나푸르나 베이스캠프(ABC) · 마차푸차레",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 마차푸차레·안나푸르나 1봉 정상 고도 보정) · 15 m 큰 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2023-11-16)",
  // ABC 28.5°N, 10월 하순(가을 성수기) 해 적위 약 -12°: 한낮 해 고도 약 50°, 낮이 약 11시간
  lat: 28.5,
  sunDecl: -12,
  moonDecl: 12,
  seasonNote: "10월 하순 안나푸르나 기준 해·달 (가을 성수기)",
  defaultCourse: "abc8",
  defaultView: "abc",
  timeJumps: [
    // 일출(태양시 약 6시 25분, 네팔 시계 약 6시 15분) 무렵 다울라기리·안나푸르나 남봉부터 붉게. 푼힐은 5시 반쯤 고레파니에서 출발
    { id: "poonhill", label: "푼힐 일출", hour: 6.3 },
    { id: "abcsunrise", label: "ABC 일출 (마차푸차레 붉게)", hour: 6.5 },
    { id: "noon", label: "한낮", hour: 12 },
    { id: "evening", label: "저녁 노을", hour: 17.4 },
    { id: "night", label: "밤", hour: 22 },
  ],
  views: (L, eye) => {
    const abc = L["Annapurna Base Camp"];
    const mbc = L["Machapuchare Base Camp"];
    const ph = L["Poon Hill"];
    const ch = L["Chhomrong"];
    const td = L["Tadapani"];
    const a1 = L["Annapurna I"];
    const as = L["Annapurna South"];
    const mc = L["Machapuchare"];
    const hc = L["Hiunchuli"];
    return {
      abc: { label: "안나푸르나 베이스캠프 (안나푸르나 1봉 남벽)", pos: eye(abc.x + 40, abc.z + 60, 6), target: new THREE.Vector3(a1.x, a1.y - 2600, a1.z) },
      mbc: { label: "마차푸차레 베이스캠프", pos: eye(mbc.x - 40, mbc.z - 30, 6), target: new THREE.Vector3(mc.x, mc.y - 1000, mc.z) },
      poonhill: { label: "푼힐 전망대 (다울라기리·안나푸르나)", pos: eye(ph.x + 10, ph.z + 10, 8), target: new THREE.Vector3(as.x - 6000, as.y - 2800, as.z - 4000) },
      tadapani: { label: "타다파니 (마차푸차레)", pos: eye(td.x + 30, td.z + 20, 8), target: new THREE.Vector3(mc.x, mc.y - 2500, mc.z) },
      chhomrong: { label: "촘롱 (모디 콜라 골짜기)", pos: eye(ch.x + 60, ch.z + 80, 12), target: new THREE.Vector3(hc.x, hc.y - 2600, hc.z) },
      aerial: { label: "항공 뷰 (안나푸르나 성역)", pos: new THREE.Vector3(abc.x + 6000, 7600, abc.z + 16000), target: new THREE.Vector3(abc.x - 1500, 4500, abc.z - 3000) },
    };
  },
  // 수목한계: 성역 입구 데우랄리~MBC 사이 약 3,400~3,600 m (참나무·만병초·자작나무 → 위로 관목·초지)
  shader: {
    treeLine: 3500, scrubLine: 4000, screeH: 4300, granite: true, ice: true, fogBase: 1300, peakH: 5400, forestOnSteep: true,
    // 안나푸르나 가을: 누렇게 익은 계단식 논(황록), 짙은 활엽수(참나무·만병초) 숲, 붉은 흙길, 회색 편마암, 흰 설산
    palette: {
      meadow: "#98935d", meadowDry: "#b99c60", forest: "#284432", scrub: "#5f6b3c", scree: "#a5a29d", dirt: "#a87c55",
      rockA: "#8d8a88", rockB: "#706d6f", band: "#55504e", peak: "#e2e0dc", wall: "#4a4a52", snow: "#f5f8fc",
    },
  },
  forest: { kind: "lenga", treeLine: 3500, density: 0.45 }, // 활엽수 모양 재사용, 지도 절반 가까이 숲이라 간격 넓힘
  wind: 4,
  // ACAP 길 표지: 빨강·흰 띠
  trailMark: ["#d23a2e", "#f3f0e8"],
  labelsKo: {
    Nayapul: "나야풀 1,070m",
    Birethanti: "비레탄티 1,025m (ACAP 검문소)",
    Hile: "힐레 1,430m",
    Tikhedhunga: "티케둥가 1,540m",
    Ulleri: "울레리 2,020m",
    Banthanti: "반탄티 2,210m",
    Ghorepani: "고레파니 2,860m",
    "Poon Hill": "푼힐 3,210m",
    "Deurali Pass": "데우랄리 고개 3,090~3,170m",
    Tadapani: "타다파니 2,630m",
    Ghandruk: "간드룩 1,940m",
    "Kimrong Khola": "김롱 콜라 1,780m",
    Chhomrong: "촘롱 2,170m",
    "Jhinu Danda": "지누 단다 1,780m",
    "Jhinu Hot Spring": "지누 온천",
    "New Bridge": "뉴 브리지 1,340m",
    "Syauli Bazar": "시울리 바자르 1,170m",
    Sinuwa: "시누와 2,340m",
    Bamboo: "뱀부 2,310m",
    Dovan: "도반 2,500~2,600m",
    "Himalaya Hotel": "히말라야 2,920m",
    "Hinku Cave": "힌쿠 동굴 3,170m",
    "Deurali (ABC)": "데우랄리 3,230m",
    "Machapuchare Base Camp": "마차푸차레 베이스캠프(MBC) 3,700m",
    "Annapurna Base Camp": "안나푸르나 베이스캠프(ABC) 4,130m",
    "Annapurna I": "안나푸르나 1봉 8,091m",
    "Annapurna Middle": "안나푸르나 중앙봉 8,051m",
    "Annapurna East": "안나푸르나 동봉 8,026m",
    "Annapurna South": "안나푸르나 남봉 7,219m",
    "Baraha Shikhar": "바라하 시카르(팽) 7,647m",
    Hiunchuli: "히운출리 6,441m",
    Machapuchare: "마차푸차레 6,993m",
    "Singu Chuli": "싱구 출리 6,501m",
    "Tharpu Chuli": "타르푸 출리(텐트 피크) 5,695m",
    "Gandharwa Chuli": "간다르바 출리 6,248m",
    "Mardi Himal": "마르디 히말 5,553m",
    "Mohare Danda": "모하레 단다 3,313m",
    Muldai: "물다이 3,637m",
    Gangapurna: "강가푸르나 7,455m",
    "Annapurna III": "안나푸르나 3봉 7,555m",
    Dhaulagiri: "다울라기리 8,167m",
  },
  shortKo: {
    Nayapul: "나야풀",
    Birethanti: "비레탄티",
    Hile: "힐레",
    Tikhedhunga: "티케둥가",
    Ulleri: "울레리",
    Banthanti: "반탄티",
    Ghorepani: "고레파니",
    "Poon Hill": "푼힐",
    "Deurali Pass": "데우랄리 고개",
    Tadapani: "타다파니",
    "Kimrong Khola": "김롱 콜라",
    Chhomrong: "촘롱",
    "Chhomrong Khola": "촘롱 콜라 다리",
    "Jhinu Danda": "지누 단다",
    "Jhinu Hot Spring": "지누 온천",
    "New Bridge": "뉴 브리지",
    "Syauli Bazar": "시울리 바자르",
    Sinuwa: "시누와",
    Bamboo: "뱀부",
    Dovan: "도반",
    "Himalaya Hotel": "히말라야",
    "Deurali (ABC)": "데우랄리",
    "Machapuchare Base Camp": "MBC",
    "Annapurna Base Camp": "ABC",
  },
};

const ALAI: RegionConfig = {
  id: "alai",
  title: "알라이 · 레닌봉",
  subtitle: "사리모굴 · 툴파르콜 · 레닌봉 베이스캠프 · 트래블러스 패스 · 집틱 패스",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA) · 25 m 큰 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2024-07-26)",
  // 툴파르콜 39.5°N, 7월 하순(성수기 7~8월) 해 적위 약 +20°: 해가 남쪽 하늘, 레닌봉(남쪽)은 낮 동안 역광 쪽
  lat: 39.5,
  sunDecl: 20,
  moonDecl: -15,
  seasonNote: "7월 하순 알라이 기준 해·달",
  defaultCourse: "lenintrav",
  defaultView: "travellers",
  timeJumps: [
    { id: "morning", label: "아침", hour: 6.5 },
    { id: "noon", label: "한낮", hour: 12.5 },
    { id: "evening", label: "레닌봉 노을", hour: 19.0 },
    { id: "night", label: "밤", hour: 23 },
  ],
  views: (L, eye) => {
    const len = L["Lenin Peak"];
    const tv = L["Traveller's Pass Viewpoint"];
    const bc = L["Lenin Peak Base Camp"];
    const tk = L["Tulpar-Kol"];
    const jp = L["Jiptik Pass"];
    const smp = L["Sary-Mogol Pass"];
    const sm = L["Sary-Mogol"];
    const bk = L["Besh-Kol Lakes"];
    const toLenin = (dy: number) => new THREE.Vector3(len.x, len.y - dy, len.z);
    return {
      travellers: { label: "트래블러스 패스 (레닌봉 북벽)", pos: eye(tv.x - 20, tv.z + 60, 3), target: toLenin(2600) },
      basecamp: { label: "레닌봉 베이스캠프 (아치크타시)", pos: eye(bc.x + 120, bc.z - 200, 4), target: toLenin(2600) },
      tulpar: { label: "툴파르콜 호수", pos: eye(tk.x + 50, tk.z - 320, 12), target: toLenin(3000) },
      village: { label: "사리모굴 (알라이 계곡)", pos: eye(sm.x, sm.z, 40), target: toLenin(3600) },
      jiptik: { label: "집틱 패스 (알라이 계곡 너머 자알라이 산맥)", pos: eye(jp.x + 30, jp.z + 60, 5), target: toLenin(3800) },
      sarymogol: { label: "사리모굴 패스 · 베시콜 호수", pos: eye(smp.x + 40, smp.z + 50, 5), target: new THREE.Vector3(bk.x, bk.y - 150, bk.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(bc.x + 16000, 9500, bc.z - 14000), target: new THREE.Vector3(len.x, 4200, len.z - 7000) },
    };
  },
  // 나무 없는 고산 초원(알라이 계곡 바닥 약 2,900 m ~ 4,000 m), 붉은 사암·역암 언덕, 회색 빙퇴석, 4,300 m 위 빙하·만년설
  shader: {
    treeLine: 2700, scrubLine: 3900, screeH: 4100, granite: false, ice: true, fogBase: 3000, peakH: 5600,
    // 알라이: 밝은 유목 초원 초록·황록 스텝, 붉은 흙과 테라코타 사암, 회색 셰일·빙퇴석, 눈 흰색
    palette: {
      meadow: "#8db058", meadowDry: "#bfae62", forest: "#4f6b3a", scrub: "#7d8c4c", scree: "#a29a90", dirt: "#b4714f",
      rockA: "#a8624a", rockB: "#8c827a", band: "#6f4a3c", peak: "#d9d4cd", wall: "#5b4b48", snow: "#f4f7fb",
    },
  },
  forest: { kind: "alpine", treeLine: 2700, density: 0.1 }, // 수목한계 아래가 거의 없음 (골짜기 아래쪽 향나무 관목 정도)
  wind: 6, // 오후마다 부는 알라이 계곡 바람
  // 길 표지 거의 없음 → 돌탑(케른) 색
  trailMark: ["#8a8178", "#aaa196"],
  labelsKo: {
    "Sary-Mogol": "사리모굴 마을 2,980m",
    "Apish Yurt Camp": "아피시 유르트 캠프",
    "Besh-Kol Lakes": "베시콜 호수",
    "Besh-Kol Trail": "베시콜 갈림",
    "Sary-Mogol Pass": "사리모굴 패스 4,300m",
    "Visit Alay Yurt Camp": "북쪽 유르트 캠프 (아이굴)",
    "Jiptik Yurt Camp": "집틱 유르트 캠프 (CBT)",
    "Jiptik Pass": "집틱 패스 4,185m",
    "Darvaza-Tash Yurt Camp": "다르바자타시 유르트 캠프",
    "Tulpar-Kol Yurt Camps": "툴파르콜 유르트 캠프",
    "Tulpar-Kol": "툴파르콜 호수 3,500m",
    "Lenin Peak Base Camp": "레닌봉 베이스캠프 (아치크타시) 3,600m",
    "Traveller's Pass": "트래블러스 패스 4,130m",
    "Traveller's Pass Viewpoint": "레닌봉 전망 둔덕 4,200m",
    "Lenin Camp 1": "레닌봉 캠프 1 (원정대) 4,400m",
    "Lenin Glacier": "레닌 빙하",
    "Lenin Peak": "레닌봉 7,134m",
    "Razdelnaya": "라즈델나야봉 6,148m",
    "Dzerzhinsky Peak": "제르진스키봉 6,717m",
    "Oktyabrsky Peak": "옥탸브르스키봉 6,780m",
    "Pik Yedinstva": "예딘스트바봉 6,690m",
    "Petrovsky Peak": "페트롭스키봉 4,825m",
    "Pik Dzhipak": "지팍봉 4,472m",
    "Pik Spartak": "스파르타크봉 6,183m",
  },
  shortKo: {
    "Sary-Mogol": "사리모굴",
    "Apish Yurt Camp": "아피시 캠프",
    "Besh-Kol Trail": "베시콜",
    "Sary-Mogol Pass": "사리모굴 패스",
    "Visit Alay Yurt Camp": "북쪽 캠프",
    "Jiptik Yurt Camp": "집틱 캠프",
    "Jiptik Pass": "집틱 패스",
    "Darvaza-Tash Yurt Camp": "다르바자타시",
    "Tulpar-Kol Yurt Camps": "툴파르콜",
    "Lenin Peak Base Camp": "레닌 BC",
    "Traveller's Pass": "트래블러스 패스",
    "Lenin Camp 1": "캠프 1",
  },
};

const INCA: RegionConfig = {
  id: "inca",
  title: "페루 · 잉카 트레일",
  subtitle: "클래식 잉카 트레일 4일(와르미와뉴스카 4,215m) · 짧은 잉카 트레일(Km 104) · 마추픽추",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA) · 12.5 m 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2024-06-10 · 2024-08-14)",
  // 와르미와뉴스카 13.2°S, 7월(건기 성수기) 해 적위 약 +21°: 해가 북쪽 하늘로 돎, 한낮 고도 약 55°
  lat: -13.2,
  sunDecl: 21,
  moonDecl: -12,
  seasonNote: "7월(건기) 잉카 트레일 기준 해·달 (해가 북쪽으로 돎)",
  defaultCourse: "inca2",
  defaultView: "warmi",
  timeJumps: [
    { id: "sunrise", label: "마추픽추 일출 (태양의 문)", hour: 6.5 },
    { id: "noon", label: "한낮", hour: 12.2 },
    { id: "evening", label: "저녁 노을", hour: 17.6 },
    { id: "night", label: "밤", hour: 21 },
  ],
  views: (L, eye) => {
    const wm = L["Warmiwañusca"];
    const wy = L["Wayllabamba"];
    const ar = L["Abra Runkurakay"];
    const ph = L["Phuyupatamarca"];
    const sk = L["Salkantay"];
    const ww = L["Wiñay Wayna ruins"];
    const ip = L["Inti Punku"];
    const mp = L["Machu Picchu"];
    const hp = L["Huayna Picchu"];
    const k82 = L["Km 82 Piscacucho"];
    const vr = L["Verónica"];
    return {
      warmi: { label: "와르미와뉴스카 고개 (율루차야크 골짜기)", pos: eye(wm.x + 40, wm.z + 25, 6), target: new THREE.Vector3(wy.x, wy.y, wy.z) },
      runku: { label: "룬쿠라카이 고개", pos: eye(ar.x - 30, ar.z - 20, 6), target: new THREE.Vector3(wm.x, wm.y - 100, wm.z) },
      phuyu: { label: "푸유파타마르카 (살칸타이)", pos: eye(ph.x + 40, ph.z + 60, 10), target: new THREE.Vector3(sk.x, sk.y - 1500, sk.z) },
      winay: { label: "위냐이와이나 계단식 밭", pos: eye(ww.x + 280, ww.z - 220, 90), target: new THREE.Vector3(ww.x, ww.y, ww.z) },
      intipunku: { label: "인티푼쿠 (태양의 문 → 마추픽추)", pos: eye(ip.x + (mp.x - ip.x) * 0.12, ip.z + (mp.z - ip.z) * 0.12, 35), target: new THREE.Vector3(mp.x + (hp.x - mp.x) * 0.4, mp.y + 60, mp.z + (hp.z - mp.z) * 0.4) },
      km82: { label: "Km 82 피스카쿠초 (베로니카)", pos: eye(k82.x - 300, k82.z + 150, 25), target: new THREE.Vector3(vr.x, vr.y - 1200, vr.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(wm.x + 8000, 7500, wm.z + 9000), target: new THREE.Vector3(wm.x - 2500, 2800, wm.z - 3500) },
    };
  },
  // 열대 고산: 우루밤바 골짜기(약 2,000~2,700 m) 운무림 → 수목한계 약 3,500 m → 푸나(이추 풀) → 화강암 → 5,000 m 넘는 설산
  shader: {
    treeLine: 3500, scrubLine: 3850, screeH: 4500, granite: true, ice: true, fogBase: 2300, peakH: 4900, forestOnSteep: true, rockSlope: 38,
    // 잉카 트레일: 짙은 에메랄드빛 운무림, 황갈색 이추(ichu) 풀 푸나, 회갈색 화강암, 붉은 흙길
    palette: {
      meadow: "#9c9558", meadowDry: "#b89d64", forest: "#26583a", scrub: "#6f7a3c", scree: "#a2988a", dirt: "#9a6e4a",
      rockA: "#8e8378", rockB: "#766c63", band: "#5b524b", peak: "#d8d1c5", wall: "#4e4743", snow: "#f4f6f8",
    },
  },
  forest: { kind: "lenga", treeLine: 3500, density: 0.5 }, // 운무림 활엽수(지도의 약 1/4)
  wind: 4,
  // 잉카 돌길 느낌의 갈색 표지
  trailMark: ["#8a5a34", "#c9a074"],
  labelsKo: {
    "Km 82 Piscacucho": "Km 82 피스카쿠초 (출발 · 검문소) 2,700m",
    Patallacta: "파타약타 유적",
    Wayllabamba: "와이야밤바 야영지 3,000m",
    Ayapata: "아야파타 야영지 3,300m",
    Llulluchapampa: "율루차팜파 야영지 3,800m",
    "Warmiwañusca": "와르미와뉴스카 고개 4,215m",
    Pacaymayo: "파카이마요 야영지 3,600m",
    Runkurakay: "룬쿠라카이 유적",
    "Abra Runkurakay": "룬쿠라카이 고개 약 3,950m",
    Sayacmarca: "사야크마르카 유적",
    Chaquicocha: "차키코차 야영지",
    Phuyupatamarca: "푸유파타마르카 유적 3,650m",
    "Wiñay Wayna": "위냐이와이나 야영지",
    "Wiñay Wayna ruins": "위냐이와이나 유적 2,650m",
    "Inti Punku": "인티푼쿠 (태양의 문) 2,720m",
    "Machu Picchu": "마추픽추 2,430m",
    "Km 104": "Km 104 (짧은 잉카 트레일 출발)",
    Chachabamba: "차차밤바 유적",
    "Aguas Calientes": "아과스칼리엔테스 (마추픽추 마을)",
    "Huayna Picchu": "와이나픽추 2,693m",
    "Montaña Machu Picchu": "마추픽추 산 3,061m",
    Putukusi: "푸투쿠시 2,620m",
    "Cerro Padreyoc": "파드레요크 4,710m",
    "Nevado Bonanta": "보난타 설산 5,319m",
    "P'allqay": "팔카이 5,422m",
    "Nevado Huayanay": "우아야나이 설산 5,362m",
    Salkantay: "살칸타이 6,271m",
    "Verónica": "베로니카 (와카이윌카) 5,893m",
  },
  shortKo: {
    "Km 82 Piscacucho": "Km 82",
    Patallacta: "파타약타",
    Wayllabamba: "와이야밤바",
    Ayapata: "아야파타",
    Llulluchapampa: "율루차팜파",
    "Warmiwañusca": "와르미와뉴스카",
    Pacaymayo: "파카이마요",
    Runkurakay: "룬쿠라카이 유적",
    "Abra Runkurakay": "룬쿠라카이 고개",
    Sayacmarca: "사야크마르카",
    Chaquicocha: "차키코차",
    Phuyupatamarca: "푸유파타마르카",
    "Wiñay Wayna": "위냐이와이나 야영지",
    "Wiñay Wayna ruins": "위냐이와이나",
    "Inti Punku": "인티푼쿠",
    "Machu Picchu": "마추픽추",
    "Km 104": "Km 104",
    Chachabamba: "차차밤바",
  },
};

export const REGION_CONFIGS: Record<RegionId, RegionConfig> = { dolomiti: DOLOMITI, fitzroy: FITZROY, fiordland: FIORDLAND, annapurna: ANNAPURNA, alai: ALAI, inca: INCA, hauteroute: HAUTEROUTE };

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
