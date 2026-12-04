import * as THREE from "three";
import type { SablePaletteSpec } from "../shaders/sableTerrain";

/**
 * 트레킹 지역 설정. 지형 데이터 폴더(public/terrain/<id>/), 화면 표기, 해 위치(위도·계절),
 * 지형 셰이더 고도대(수목한계·너덜·바위 종류), 숲 수종, 시점, 지명 한국어 이름을 지역마다 둔다.
 * 데이터 생성은 tools/regions.py (같은 id).
 */
export type RegionId = "dolomiti" | "fitzroy" | "fiordland" | "annapurna" | "alai" | "inca" | "everest" | "tmb" | "hauteroute" | "bukhansan" | "seoraksan" | "hallasan" | "jirisan";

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
    /** 성수기 설선 (m, v2.24): 위성 눈 래스터가 없는 원경 지형도 이 위는 눈 */
    snowLine?: number;
    /** 숲이 가파른 비탈(약 60°까지)도 덮음 — 피오르드랜드·히말라야 중간 산지처럼 절벽에 붙은 숲 */
    forestOnSteep?: boolean;
    /** 숲이 덮는 최대 경사(°, 기본 60) */
    forestSteepMax?: number;
    /** 바위가 시작되는 경사(°). 기본 25 — 잉카 트레일처럼 풀이 가파른 비탈(약 40°)까지 덮는 곳은 높임 */
    rockSlope?: number;
  };
  /** alpine = 가문비·낙엽송·잣나무 침엽수림, lenga = 남방너도밤나무(Nothofagus) 활엽수림(파타고니아 렝가 · 뉴질랜드 너도밤나무) */
  forest: { kind: "alpine" | "lenga" | "korean"; treeLine: number; density?: number };
  /**
   * 한국 산 (v2.39, korean 숲): 가을 단풍·떨어지는 잎·아침 빛줄기·시냇물·로프 난간·데크 계단·비법정 탐방로 등
   * (src/lookdev/korea/). 데이터는 public/terrain/<id>/korea.json (tools/build_korea.py)
   */
  korea?: {
    autumn: boolean;
    /** 화강암 바위산 덩어리 (v2.47, 울산바위): 지명 a→b 능선을 따라 큰 둥근 바위 봉우리 n 개 (꼭대기 top m, 크기 size m) */
    massif?: { a: string; b: string; top: number; n: number; size: number };
    /**
     * 철계단 (v2.48, 울산바위): course 의 체크포인트 from 에서 offset m 뒤부터 코스 끝까지 쇠 디딤판 계단.
     * 지형(tools/build_terrain.py MASSIFS ramp)과 같은 규칙 — 노면 경사 상한을 maxGrade 로 풀고 디딤판 높이를 걷는 높이로 씀 (ground.ts)
     */
    stairs?: { course: string; from: string; offset: number; maxGrade: number }[];
  };
  /** 초여름 야생화 (v2.47): 풀포기 일부의 잎 끝을 꽃으로 (돌로미티 성수기 6월 말~7월) */
  flowers?: boolean;
  /** 바다 (v2.24): 해수면 고도(m). 피오르드랜드처럼 바다·피오르가 있는 지역만 */
  sea?: { level: number };
  /**
   * 폭포 (v2.36): 지형 위 위치(m, 이 지역 좌표)와 알려진 낙차(m). drop 0 = 지형으로 정함(최대 60 m).
   * 위치는 OSM 폭포 지점(밀포드 사운드 두 곳은 위키보이지 좌표). 지형을 따라 아래(물웅덩이)·위(낙구)를 찾아 물줄기를 그림
   */
  falls?: { name: string; x: number; z: number; drop: number; width: number }[];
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
    treeLine: 2150, scrubLine: 2300, screeH: 2300, granite: false, ice: false, fogBase: 1500, peakH: 2850, snowLine: 3200,
    // 7월 돌로미티: 초록이 바랜 고산 초지 + 오커 마른 풀, 크림색 돌로마이트에 테라코타 지층 띠, 정상부 분필 흰색
    palette: {
      meadow: "#8e9a56", meadowDry: "#bda766", forest: "#3d5a3b", scrub: "#566b40", scree: "#d3cab6", dirt: "#c9a679",
      rockA: "#dccfb5", rockB: "#c9b89d", band: "#b48e6e", peak: "#f2ece0", wall: "#b4a48c", snow: "#f4f6f8",
    },
  },
  forest: { kind: "alpine", treeLine: 2150 },
  flowers: true,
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
    treeLine: 1020, scrubLine: 1120, screeH: 1250, granite: true, ice: true, fogBase: 400, peakH: 2500, snowLine: 1500,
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
  satCredit: "Copernicus Sentinel-2 (2024-02-20) · 코스 둘레 항공사진: LINZ (CC BY 4.0)",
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
    const ms = L["Milford Sound"];
    return {
      mckinnon: { label: "매키넌 패스 (클린턴 계곡)", pos: eye(mk.x + 60, mk.z + 20, 6), target: new THREE.Vector3(bal.x + 2500, bal.y - 900, bal.z + 3500) },
      clinton: { label: "클린턴 계곡", pos: eye(cl.x - 600, cl.z - 1500, 90), target: new THREE.Vector3(mk.x, mk.y + 200, mk.z) },
      harris: { label: "해리스 새들 (홀리퍼드 계곡)", pos: eye(hs.x + 30, hs.z + 40, 6), target: new THREE.Vector3(ch.x, ch.y - 600, ch.z) },
      mackenzie: { label: "매켄지 호수", pos: eye(lm.x + 150, lm.z - 350, 25), target: new THREE.Vector3(lm.x - 200, lm.y + 300, lm.z + 1200) },
      keysummit: { label: "키 서밋", pos: eye(ks.x, ks.z, 5), target: new THREE.Vector3(ch.x, ch.y - 500, ch.z) },
      // 프레시워터 만 앞 물 위에서 피오르 바깥(북서, 태즈먼해 쪽)을 봄: 왼쪽 마이터 피크, 오른쪽 보웬 폭포 쪽 절벽
      sound: { label: "밀포드 사운드 (마이터 피크)", pos: eye(ms.x - 1260, ms.z - 1460, 16), target: new THREE.Vector3(ms.x - 6700, 250, ms.z - 7800) },
      // 폭포 아래 아서강 골짜기에서 580 m 물줄기를 올려다봄 (Waterfalls.tsx 가 그린 낙구~물웅덩이 기준)
      sutherland: { label: "서덜랜드 폭포", pos: new THREE.Vector3(L["Sutherland Falls"].x + 593, 650, L["Sutherland Falls"].z - 1053), target: new THREE.Vector3(L["Sutherland Falls"].x + 123, 662, L["Sutherland Falls"].z - 218) },
      milford: { label: "샌드플라이 포인트 (밀포드 사운드)", pos: eye(sp.x + 420, sp.z - 150, 60), target: new THREE.Vector3(mp.x, mp.y - 900, mp.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(mk.x + 9000, 3800, mk.z + 9000), target: new THREE.Vector3(mk.x + 6000, 900, mk.z - 2000) },
    };
  },
  // 수목한계: 남섬 남부 약 1,000~1,100 m (서쪽 습한 곳은 은너도밤나무, 동쪽은 산너도밤나무가 한계)
  shader: {
    treeLine: 1050, scrubLine: 1200, screeH: 1300, granite: true, ice: true, fogBase: 200, peakH: 1750, snowLine: 1900, forestOnSteep: true, forestSteepMax: 70, // 밀포드 절벽은 70°까지 숲이 매달림
    // 피오르드랜드: 짙은 너도밤나무 숲, 황금빛 터석(tussock) 초지, 비에 젖은 짙은 회색 편마암·화강암, 고지대 설원
    palette: {
      meadow: "#9a9a58", meadowDry: "#c4a862", forest: "#2f4f33", scrub: "#5e6d3e", scree: "#9d9a93", dirt: "#a88f6c",
      rockA: "#7f8285", rockB: "#686c71", band: "#4f5357", peak: "#9a9ea2", wall: "#464a52", snow: "#f2f5f8", // v2.24 차가운 회색 화강암·편마암 (젖은 절벽이 흰 얼룩으로 뜨지 않게 정상 바위도 중간 회색)
    },
  },
  forest: { kind: "lenga", treeLine: 1050, density: 0.45 }, // 지도의 절반이 숲 → 나무 간격을 넓혀 삼각형 예산 안으로
  sea: { level: 0 }, // 밀포드 사운드(피오르)·태즈먼해
  falls: [
    { name: "Sutherland Falls", x: -2897.3, z: -142.2, drop: 580, width: 16 }, // 3단, 뉴질랜드 최고 낙차
    { name: "Lady Bowen Falls", x: 12591, z: -15187, drop: 162, width: 18 }, // 밀포드 사운드 프레시워터 만
    { name: "Stirling Falls", x: 8322, z: -21318, drop: 151, width: 16 }, // 밀포드 사운드 북쪽 벽 (바다로 떨어짐)
    { name: "Earland Falls", x: 31039.6, z: 167.8, drop: 174, width: 10 }, // 루트번 트랙
    { name: "Hirere Falls", x: 6856.4, z: 7183.4, drop: 0, width: 8 },
    { name: "Mackay Falls", x: 2523.9, z: -7859.0, drop: 0, width: 8 },
    { name: "Giant Gate Falls", x: 6842.9, z: -10828.4, drop: 0, width: 10 },
  ],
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

const TMB: RegionConfig = {
  id: "tmb",
  title: "투르 드 몽블랑 (TMB)",
  subtitle: "레 우슈 · 레 콩타민 · 본옴 · 세뉴 · 쿠르마예 · 페레 · 샹페 · 트리앙 · 락 블랑",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 화강암 첨봉 정상 고도 보정) · 25 m 큰 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2023-08-22) · 코스 둘레 항공사진: IGN BD ORTHO® (Licence Ouverte 2.0) · © swisstopo",
  // 몽블랑 45.8°N, 7월 해 적위 약 +21°: 해가 남쪽 하늘, 낮이 약 15시간 반
  lat: 45.9,
  sunDecl: 21,
  moonDecl: -12,
  seasonNote: "7월 몽블랑 기준 해·달",
  defaultCourse: "tmb3",
  defaultView: "brevent",
  timeJumps: [
    { id: "morning", label: "아침", hour: 7 },
    { id: "noon", label: "한낮", hour: 12.5 },
    // 해 진 직후 몽블랑 만년설이 분홍·주황으로 물드는 알펜글로
    { id: "alpenglow", label: "몽블랑 알펜글로", hour: 19.6 },
    { id: "night", label: "밤", hour: 23 },
  ],
  views: (L, eye) => {
    const mb = L["Mont Blanc"];
    const se = L["Col de la Seigne"];
    const gl = L["Aiguille des Glaciers"];
    const lb = L["Refuge du Lac Blanc"];
    const av = L["Aiguille Verte"];
    const bo = L["Rifugio Bonatti"];
    const gj = L["Grandes Jorasses"];
    const br = L["Le Brevent"];
    const gf = L["Grand Col Ferret"];
    const dl = L["Mont Dolent"];
    return {
      seigne: { label: "세뉴 고개 (베니 계곡·몽블랑 남면)", pos: eye(se.x + 260, se.z - 220, 12), target: new THREE.Vector3(mb.x, mb.y - 1300, mb.z) },
      lacblanc: { label: "락 블랑 (몽블랑·에귀 베르트)", pos: eye(lb.x + 20, lb.z - 30, 6), target: new THREE.Vector3(mb.x + 3000, mb.y - 1600, mb.z) },
      bonatti: { label: "보나티 산장 (그랑드 조라스)", pos: eye(bo.x + 30, bo.z + 30, 13), target: new THREE.Vector3(gj.x, gj.y - 1400, gj.z) },
      brevent: { label: "르 브레방 (몽블랑 정면)", pos: eye(br.x + 120, br.z + 80, 8), target: new THREE.Vector3(mb.x, mb.y - 1500, mb.z) },
      ferret: { label: "그랑 콜 페레 (몽 돌랑)", pos: eye(gf.x + 30, gf.z + 30, 6), target: new THREE.Vector3(dl.x, dl.y - 900, dl.z) },
      glaciers: { label: "에귀 데 글라시에 (본옴 쪽)", pos: eye(gl.x - 5000, gl.z + 4000, 300), target: new THREE.Vector3(gl.x, gl.y - 600, gl.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(mb.x - 16000, 7500, mb.z + 15000), target: new THREE.Vector3(av.x - 1000, 2400, av.z) },
    };
  },
  // 수목한계: 샤모니·콩타민(북·서, 습함) 약 2,000~2,100 m, 이탈리아 베니·페레 계곡 2,200 m 안팎
  shader: {
    treeLine: 2100, scrubLine: 2350, screeH: 2450, granite: true, ice: true, fogBase: 1100, peakH: 3300, snowLine: 3100,
    // 몽블랑: 짙은 가문비·낙엽송 숲, 7월 초록 고산 초지, 회색 화강암(층리 없음)·편암, 흰 빙하. 돌로미티의 크림색 석회암과 구별
    palette: {
      meadow: "#7f9a52", meadowDry: "#a9a462", forest: "#2c4a32", scrub: "#4f6a3c", scree: "#a3a19c", dirt: "#9e8a6c",
      rockA: "#8d8b88", rockB: "#76736f", band: "#5c5a58", peak: "#d6d4cf", wall: "#57565b", snow: "#f3f6f9",
    },
  },
  forest: { kind: "alpine", treeLine: 2100 },
  wind: 4,
  // 프랑스 GR 표지(빨강·흰색): 11단계 중 7단계가 프랑스·이탈리아(CAI 빨강·흰색) 구간, 스위스 산악로도 흰·빨강·흰
  trailMark: ["#c8322b", "#f4f1ea"],
  labelsKo: {
    "Les Houches": "레 우슈 1,008m (출발·도착)",
    "Col de Voza": "보자 고개 1,653m",
    Bionnassay: "비오나세 1,320m",
    "Les Contamines": "레 콩타민 몽주아 1,164m",
    "Refuge de Nant Borrant": "낭 보랑 산장 1,459m",
    "Refuge de la Balme": "라 발름 산장 1,706m",
    "Col du Bonhomme": "본옴 고개 2,329m",
    "Col de la Croix du Bonhomme": "크루아 뒤 본옴 고개 2,479m",
    "Refuge de la Croix du Bonhomme": "크루아 뒤 본옴 산장 2,433m (공사로 닫힘)",
    "Les Chapieux": "레 샤퓌 1,549m",
    "Ville des Glaciers": "빌 데 글라시에 1,789m",
    "Refuge des Mottets": "모테 산장 1,870m",
    "Col de la Seigne": "세뉴 고개 2,516m (프랑스·이탈리아 국경)",
    "Rifugio Elisabetta": "엘리자베타 산장 2,195m",
    "Lac Combal": "콩발 호수 1,940m",
    "Arete du Mont Favre": "몽 파브르 능선 2,435m",
    "Col Checrouit": "셰크루이 고개 · 메종 비에유 1,956m",
    Courmayeur: "쿠르마예 1,224m",
    "Rifugio Bertone": "베르토네 산장 1,989m",
    "Rifugio Bonatti": "보나티 산장 2,025m",
    Arnouvaz: "아르누바 1,769m",
    "Rifugio Elena": "엘레나 산장 2,062m",
    "Grand Col Ferret": "그랑 콜 페레 2,537m (이탈리아·스위스 국경)",
    "La Fouly": "라 풀리 1,593m",
    "Praz-de-Fort": "프라 드 포르 1,151m",
    Champex: "샹페 락 1,466m",
    "Relais d'Arpette": "를레 다르페트 1,627m",
    "Fenetre d'Arpette": "페네트르 다르페트 2,665m",
    "Alp Bovine": "보빈 목장 1,987m",
    "Col de la Forclaz": "포르클라 고개 1,526m",
    Trient: "트리앙 1,279m",
    "Col de Balme": "발름 고개 2,191m (스위스·프랑스 국경)",
    "Aiguillette des Posettes": "에귀예트 데 포제트 2,201m",
    "Tre-le-Champ": "트레르샹 1,417m",
    "Refuge du Lac Blanc": "락 블랑 산장 2,352m",
    "La Flegere": "라 플레제르 1,877m",
    "Col du Brevent": "브레방 고개 2,368m",
    "Le Brevent": "르 브레방 2,525m",
    "Col de Bellachat": "벨라샤 고개 2,130m",
    "Mont Blanc": "몽블랑 4,806m (공식 4,808m)",
    "Mont Blanc du Tacul": "몽블랑 뒤 타퀼 4,248m",
    "Mont Maudit": "몽 모디 4,465m",
    "Dome du Gouter": "돔 뒤 구테 4,304m",
    "Aiguille de Bionnassay": "에귀 드 비오나세 4,052m",
    "Grandes Jorasses": "그랑드 조라스 4,208m",
    "Aiguille Verte": "에귀 베르트 4,122m",
    "Aiguille d'Argentiere": "에귀 다르장티에르 3,901m",
    "Mont Dolent": "몽 돌랑 3,820m",
    "Aiguille Blanche de Peuterey": "에귀 블랑슈 드 푀트레 4,112m",
    "Pointe Helbronner": "푼타 엘브로너 3,462m",
    "Mont Joly": "몽 졸리 2,524m",
    "Aiguille du Midi": "에귀 뒤 미디 3,842m",
    "Dent du Geant": "당 뒤 제앙 4,013m",
    "Grand Dru": "드뤼 3,754m",
    "Aiguille Noire de Peuterey": "에귀 누아르 드 푀트레 3,772m",
    "Aiguille de Blaitiere": "에귀 드 블레티에르 3,522m",
    "Aiguille des Glaciers": "에귀 데 글라시에 3,815m",
    "Tour Noir": "투르 누아르 3,836m",
    "Aiguille de Triolet": "에귀 드 트리올레 3,870m",
    "Aiguille du Tour": "에귀 뒤 투르 3,542m",
  },
  shortKo: {
    "Les Houches": "레 우슈",
    "Col de Voza": "보자 고개",
    Bionnassay: "비오나세",
    "Les Contamines": "레 콩타민",
    "Refuge de Nant Borrant": "낭 보랑",
    "Refuge de la Balme": "라 발름",
    "Col du Bonhomme": "본옴 고개",
    "Col de la Croix du Bonhomme": "크루아 뒤 본옴",
    "Refuge de la Croix du Bonhomme": "본옴 산장",
    "Les Chapieux": "레 샤퓌",
    "Ville des Glaciers": "빌 데 글라시에",
    "Refuge des Mottets": "모테 산장",
    "Col de la Seigne": "세뉴 고개",
    "Rifugio Elisabetta": "엘리자베타",
    "Lac Combal": "콩발 호수",
    "Arete du Mont Favre": "몽 파브르 능선",
    "Col Checrouit": "셰크루이",
    Courmayeur: "쿠르마예",
    "Rifugio Bertone": "베르토네",
    "Rifugio Bonatti": "보나티",
    Arnouvaz: "아르누바",
    "Rifugio Elena": "엘레나",
    "Grand Col Ferret": "그랑 콜 페레",
    "La Fouly": "라 풀리",
    "Praz-de-Fort": "프라 드 포르",
    Champex: "샹페",
    "Relais d'Arpette": "아르페트",
    "Fenetre d'Arpette": "페네트르 다르페트",
    "Alp Bovine": "보빈",
    "Col de la Forclaz": "포르클라",
    Trient: "트리앙",
    "Col de Balme": "발름 고개",
    "Aiguillette des Posettes": "포제트",
    "Tre-le-Champ": "트레르샹",
    "Refuge du Lac Blanc": "락 블랑",
    "La Flegere": "라 플레제르",
    "Col du Brevent": "브레방 고개",
    "Le Brevent": "르 브레방",
    "Col de Bellachat": "벨라샤 고개",
  },
};

const HAUTEROUTE: RegionConfig = {
  id: "hauteroute",
  title: "오트 루트 (샤모니 → 체르마트)",
  subtitle: "트리앙 · 샹페 · 몽포르 · 프라플뢰리 · 아롤라 · 무아리 · 진알 · 그뤼벤 · 유로파벡 · 체르마트",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA) · 30 m 큰 지도 (약 80×48 km)",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2023-08-22·24) · 코스 둘레 항공사진: © swisstopo · IGN BD ORTHO® (Licence Ouverte 2.0)",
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
    treeLine: 2200, scrubLine: 2450, screeH: 2550, granite: true, ice: true, fogBase: 1600, peakH: 3500, snowLine: 3200, rockSlope: 33,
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
    treeLine: 3500, scrubLine: 4000, screeH: 4300, granite: true, ice: true, fogBase: 1300, peakH: 5400, snowLine: 4900, forestOnSteep: true,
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
    treeLine: 2700, scrubLine: 3600, screeH: 4100, granite: false, ice: true, fogBase: 3000, peakH: 5600, snowLine: 4700,
    // 알라이: 밝은 유목 초원 초록·황록 스텝, 붉은 흙과 테라코타 사암, 회색 셰일·빙퇴석, 눈 흰색
    palette: {
      // v2.20 진우님 피드백(산·잔디 색이 이상함): 위성 사진(2024-07-26) 기준으로 — 차분한 올리브 초지, 누런 골짜기 바닥,
      // 회갈색 바위(붉은 사암은 지층 띠로만 조금), 4,800 m 위 흰 눈. 전에는 바위 기본색이 붉어 산 전체가 빨갛고 풀이 형광 초록
      meadow: "#8f9a5e", meadowDry: "#b8a67c", forest: "#4f6b3a", scrub: "#7f8656", scree: "#a39d93", dirt: "#a88d6c",
      rockA: "#968c80", rockB: "#7e766c", band: "#8a5f4e", peak: "#e2dfda", wall: "#5e5753", snow: "#f4f7fb",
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
    treeLine: 3500, scrubLine: 3850, screeH: 4500, granite: true, ice: true, fogBase: 2300, peakH: 4900, snowLine: 5000, forestOnSteep: true, rockSlope: 38,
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
    treeLine: 3950, scrubLine: 4400, screeH: 4700, granite: true, ice: true, fogBase: 2800, peakH: 6000, snowLine: 5500,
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

const BUKHANSAN: RegionConfig = {
  id: "bukhansan",
  title: "대한민국 · 북한산 · 도봉산",
  subtitle: "백운대 836m · 북한산성 · 비봉 · 송추계곡 오봉 · 사패산 · 도봉산 신선대 · 가을 단풍",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 화강암 암봉 정상 고도 보정) · 12.5 m 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2023-10-29)",
  // 북한산 37.66°N, 10월 하순(단풍 절정) 해 적위 약 -12°: 한낮 해 고도 약 40°, 해 6:50 뜨고 17:40 짐
  lat: 37.66,
  sunDecl: -12,
  moonDecl: 10,
  seasonNote: "10월 하순(단풍) 북한산 기준 해·달",
  defaultCourse: "baegundae",
  defaultView: "summit",
  timeJumps: [
    { id: "morning", label: "아침 햇살 (빛줄기)", hour: 7.6 },
    { id: "noon", label: "한낮", hour: 12.4 },
    { id: "evening", label: "저녁 노을", hour: 17.2 },
    { id: "night", label: "서울 야경", hour: 20 },
  ],
  views: (L, eye) => {
    const bd = L["Baegundae"];
    const isb = L["Insubong"];
    const hut = L["Baegun Hut"];
    const hj = L["Harujae"];
    const wm = L["Wimun"];
    const vc = L["Baegundae Visitor Center"];
    return {
      summit: { label: "백운대 정상 (인수봉·도봉산)", pos: eye(bd.x - 20, bd.z + 30, 4), target: new THREE.Vector3(isb.x, isb.y - 30, isb.z) },
      insu: { label: "백운산장 (인수봉 암벽)", pos: eye(hut.x + 40, hut.z + 30, 4), target: new THREE.Vector3(isb.x, isb.y - 80, isb.z) },
      harujae: { label: "하루재 (인수봉·백운대)", pos: eye(hj.x + 20, hj.z - 10, 4), target: new THREE.Vector3(bd.x, bd.y - 80, bd.z) },
      wimun: { label: "백운봉암문(위문) 화강암 슬랩", pos: eye(wm.x + 30, wm.z + 40, 6), target: new THREE.Vector3(bd.x, bd.y - 20, bd.z) },
      doseonsa: { label: "백운대탐방지원센터", pos: eye(vc.x + 60, vc.z + 40, 10), target: new THREE.Vector3(bd.x, bd.y - 100, bd.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(bd.x + 3200, 2300, bd.z + 3600), target: new THREE.Vector3(bd.x, 500, bd.z) },
    };
  },
  // 한국 온대 산지: 골짜기~능선까지 참나무·단풍·소나무 숲(수목한계 없음), 정상부는 숲이 끊기고 희끗한 화강암 암봉·슬랩
  shader: {
    treeLine: 900, scrubLine: 950, screeH: 900, granite: true, ice: false, fogBase: 60, peakH: 640, rockSlope: 31, forestSteepMax: 45,
    // 10월 하순 북한산: 낙엽 쌓인 숲 바닥(가라앉은 갈색 — 단풍색은 나무가 냄), 마른 억새, 마사토(화강암 풍화토) 흙길, 회백색 화강암(정상부 더 밝게)
    palette: {
      meadow: "#9a9064", meadowDry: "#b9a274", forest: "#6f5a3e", scrub: "#7f6a45", scree: "#c9c2b4", dirt: "#c7ab80",
      rockA: "#d6d1c6", rockB: "#bfb8ab", band: "#a39c90", peak: "#ebe7de", wall: "#99938a", snow: "#f4f6f8",
    },
  },
  forest: { kind: "korean", treeLine: 1000, density: 0.8 },
  korea: { autumn: true },
  wind: 2.5,
  // 국립공원 이정표 느낌: 짙은 나무색 + 연한 글자색
  trailMark: ["#5e4128", "#e2d2a8"],
  labelsKo: {
    "Ui Ranger Station": "우이분소",
    "Bukhansan Ui Station": "북한산우이역",
    "Baegundae Visitor Center": "백운대탐방지원센터",
    Doseonsa: "도선사",
    Harujae: "하루재",
    "Kkalddak Pass": "깔딱고개",
    "Baegun Hut": "백운산장 (백운대피소)",
    Wimun: "백운봉암문 (위문)",
    Baegundae: "백운대 836m",
    Yongammun: "용암문 (북한산성 암문)",
    Insubong: "인수봉 810.5m",
    Mangyeongdae: "만경대 799.5m",
    Nojeokbong: "노적봉 716m",
    Yeongbong: "영봉 604m",
    Yeomchobong: "염초봉 662m",
    Wonhyobong: "원효봉 505m",
    Uisangbong: "의상봉 502m",
    Munsubong: "문수봉 727m",
    Bohyeonbong: "보현봉 714m",
    Bibong: "비봉 560m",
    Jaunbong: "도봉산 자운봉 740m",
    Seoninbong: "선인봉 708m",
    Obongsan: "오봉 660m",
    "Bukhansanseong Visitor Center": "북한산성탐방지원센터",
    Daeseomun: "대서문",
    "Yaksuam Rest": "약수암 쉼터",
    "Gugi Visitor Center": "구기탐방지원센터",
    Seunggasa: "승가사",
    "Samo Rock": "사모바위",
    "Songchu Parking": "송추제1주차장",
    "Obong Visitor Center": "오봉탐방지원센터",
    "Songchu Falls Junction": "송추폭포 분기점",
    "Songchu Falls": "송추폭포",
    Yeoseongbong: "여성봉 504m",
    "Hoeryong Visitor Center": "회룡탐방지원센터",
    Hoeryongsa: "회룡사",
    "Sapae Ridge": "사패능선 (회룡골재)",
    Sapaesan: "사패산 552m",
    "Dobong Visitor Center": "도봉탐방지원센터",
    "Dobong Seowon": "도봉서원",
    "Dobong Shelter": "도봉대피소",
    "Madang Rock": "마당바위",
    Sinseondae: "도봉산 신선대 726m",
  },
  shortKo: {
    "Ui Ranger Station": "우이분소",
    "Baegundae Visitor Center": "탐방지원센터",
    Harujae: "하루재",
    "Baegun Hut": "백운산장",
    Wimun: "위문",
    Baegundae: "백운대",
    Yongammun: "용암문",
    Doseonsa: "도선사",
    "Bukhansanseong Visitor Center": "북한산성",
    Daeseomun: "대서문",
    "Yaksuam Rest": "약수암",
    "Gugi Visitor Center": "구기",
    Seunggasa: "승가사",
    "Samo Rock": "사모바위",
    Bibong: "비봉",
    "Songchu Parking": "송추주차장",
    "Obong Visitor Center": "오봉센터",
    "Songchu Falls Junction": "폭포 분기점",
    "Songchu Falls": "송추폭포",
    Yeoseongbong: "여성봉",
    Obongsan: "오봉",
    "Hoeryong Visitor Center": "회룡",
    Hoeryongsa: "회룡사",
    "Sapae Ridge": "사패능선",
    Sapaesan: "사패산",
    "Dobong Visitor Center": "도봉",
    "Dobong Seowon": "도봉서원",
    "Dobong Shelter": "도봉대피소",
    "Madang Rock": "마당바위",
    Sinseondae: "신선대",
  },
};

const SHADER_SEORAK: RegionConfig["shader"] = {
  treeLine: 1650, scrubLine: 1720, screeH: 1500, granite: true, ice: false, fogBase: 150, peakH: 1150, rockSlope: 31, forestSteepMax: 45,
  palette: {
    meadow: "#9a9064", meadowDry: "#b9a274", forest: "#6f5a3e", scrub: "#7a6a48", scree: "#c9c2b4", dirt: "#c7ab80",
    rockA: "#d3cec3", rockB: "#bdb6a9", band: "#a39c90", peak: "#e8e4db", wall: "#99938a", snow: "#f4f6f8",
  },
};
const SHADER_HALLA: RegionConfig["shader"] = {
  treeLine: 1750, scrubLine: 1850, screeH: 1700, granite: false, ice: false, fogBase: 300, peakH: 1850, rockSlope: 30, forestSteepMax: 45,
  // 현무암(검은 회색)·조면암, 고원은 산죽·마른 풀
  palette: {
    meadow: "#8d8a5a", meadowDry: "#a99a68", forest: "#5e5a3c", scrub: "#6f7046", scree: "#6e6964", dirt: "#7a6450",
    rockA: "#5f5a56", rockB: "#4c4744", band: "#3f3b39", peak: "#8a837c", wall: "#3a3634", snow: "#f4f6f8",
  },
};
const SHADER_JIRI: RegionConfig["shader"] = {
  treeLine: 1880, scrubLine: 1920, screeH: 1800, granite: true, ice: false, fogBase: 300, peakH: 1700, rockSlope: 33, forestSteepMax: 48,
  palette: {
    meadow: "#978e62", meadowDry: "#b39e70", forest: "#6a573b", scrub: "#7a6844", scree: "#b8b2a6", dirt: "#a88b66",
    rockA: "#b9b4aa", rockB: "#a39d93", band: "#8d877e", peak: "#d6d2c9", wall: "#87827a", snow: "#f4f6f8",
  },
};

/** 한국 산 공통 (v2.44): 10월 하순 해, 시간 버튼, 바람 */
const KOREA_TIME = [
  { id: "morning", label: "아침 햇살 (빛줄기)", hour: 7.6 },
  { id: "noon", label: "한낮", hour: 12.4 },
  { id: "evening", label: "저녁 노을", hour: 17.2 },
  { id: "night", label: "밤", hour: 20 },
];

const SEORAKSAN: RegionConfig = {
  id: "seoraksan",
  title: "대한민국 · 설악산",
  subtitle: "대청봉 1,708m · 오색 · 한계령 · 울산바위 · 비선대 · 금강굴 · 가을 단풍",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 대청봉·울산바위 정상 고도 보정) · 15 m 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2023-10-29 · 2024-11-12)",
  lat: 38.12,
  sunDecl: -12,
  moonDecl: 10,
  seasonNote: "10월 하순(단풍) 설악산 기준 해·달",
  defaultCourse: "osaek",
  defaultView: "summit",
  timeJumps: KOREA_TIME,
  views: (L, eye) => {
    const dc = L["Daecheongbong"];
    const us = L["Ulsanbawi"];
    const sg = L["Sogongwon"];
    const bs = L["Biseondae"];
    const jc = L["Jungcheongbong"];
    return {
      summit: { label: "대청봉 정상 (공룡능선·동해)", pos: eye(dc.x - 30, dc.z + 25, 4), target: new THREE.Vector3(us.x, us.y - 200, us.z) },
      ulsan: { label: "울산바위 (속초·동해)", pos: eye(us.x - 30, us.z + 20, 5), target: new THREE.Vector3(us.x + 3000, 0, us.z - 1500) },
      biseon: { label: "비선대 (천불동 계곡)", pos: eye(bs.x + 30, bs.z + 30, 5), target: new THREE.Vector3(jc.x, jc.y - 400, jc.z) },
      sogong: { label: "소공원 (권금성·울산바위)", pos: eye(sg.x + 50, sg.z + 40, 10), target: new THREE.Vector3(us.x, us.y - 200, us.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(dc.x + 5000, 4200, dc.z + 6000), target: new THREE.Vector3(dc.x, 900, dc.z) },
    };
  },
  // 설악: 화강암 바위산 (울산바위·공룡능선), 아고산 숲(신갈나무·눈잣나무), 정상부 바위와 덤불
  shader: SHADER_SEORAK,
  forest: { kind: "korean", treeLine: 1650, density: 0.85 },
  // 울산바위: 정상 전망대(동, 873 m) ~ 서봉 사이 약 1 km 에 둥근 화강암 봉우리가 줄지어 섬 (남쪽 벽 약 200 m)
  korea: {
    autumn: true,
    massif: { a: "Ulsanbawi", b: "Ulsanbawi West Peak", top: 870, n: 9, size: 75 },
    stairs: [{ course: "ulsanbawi", from: "Gyejoam Heundeul Rock", offset: 200, maxGrade: 1.0 }],
  },
  sea: { level: 0 }, // 동해 (원경 동쪽, 속초·양양 앞바다) — v2.47
  wind: 4,
  trailMark: ["#5e4128", "#e2d2a8"],
  labelsKo: {
    "Namseorak Visitor Center": "남설악탐방지원센터 (오색)",
    Daecheongbong: "대청봉 1,708m",
    Jungcheongbong: "중청봉 1,664m",
    Socheongbong: "소청봉 1,550m",
    Kkeutcheong: "끝청 1,604m",
    "Hangyeryeong Visitor Center": "한계령탐방지원센터 (한계령 1,004m)",
    "Hangyeryeong Junction": "한계령삼거리",
    Sogongwon: "설악동 소공원 (신흥사)",
    "Gyejoam Heundeul Rock": "계조암 · 흔들바위",
    Ulsanbawi: "울산바위 전망대",
    "Ulsanbawi West Peak": "울산바위 873m",
    Biseondae: "비선대",
    Geumganggul: "금강굴",
    Gwongeumseong: "권금성",
  },
  shortKo: {
    "Namseorak Visitor Center": "오색",
    Daecheongbong: "대청봉",
    Jungcheongbong: "중청",
    Kkeutcheong: "끝청",
    "Hangyeryeong Visitor Center": "한계령",
    "Hangyeryeong Junction": "삼거리",
    Sogongwon: "소공원",
    "Gyejoam Heundeul Rock": "흔들바위",
    Ulsanbawi: "울산바위",
    Biseondae: "비선대",
    Geumganggul: "금강굴",
  },
};

const HALLASAN: RegionConfig = {
  id: "hallasan",
  title: "대한민국 · 한라산",
  subtitle: "한라산 1,947m 백록담 · 성판악 · 관음사 · 영실 · 어리목 · 윗세오름",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 정상 고도 보정) · 15 m 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2024-11-12 · 2023-11-03)",
  lat: 33.36,
  sunDecl: -12,
  moonDecl: 10,
  seasonNote: "10월 하순 한라산 기준 해·달",
  defaultCourse: "seongpanak",
  defaultView: "summit",
  timeJumps: KOREA_TIME,
  views: (L, eye) => {
    const sm = L["Hallasan Summit"];
    const ws = L["Witseoreum Shelter"];
    const bp = L["Byeongpung Rock"];
    const jd = L["Jindallaebat Shelter"];
    return {
      summit: { label: "동능 정상 (백록담)", pos: eye(sm.x + 25, sm.z + 25, 6), target: new THREE.Vector3(sm.x - 300, sm.y - 120, sm.z) },
      witse: { label: "윗세오름 (선작지왓 · 남벽)", pos: eye(ws.x - 40, ws.z + 30, 5), target: new THREE.Vector3(sm.x, sm.y - 100, sm.z) },
      yeongsil: { label: "영실 병풍바위", pos: eye(bp.x - 60, bp.z - 60, 10), target: new THREE.Vector3(bp.x, bp.y, bp.z) },
      jindallae: { label: "진달래밭대피소", pos: eye(jd.x + 40, jd.z + 30, 6), target: new THREE.Vector3(sm.x, sm.y - 100, sm.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(sm.x + 9000, 5000, sm.z + 9000), target: new THREE.Vector3(sm.x, 900, sm.z) },
    };
  },
  // 한라산: 현무암·조면암 (검은 회색 바위), 정상부 초지·구상나무, 해발 1,400 m 위 선작지왓 고원
  shader: SHADER_HALLA,
  forest: { kind: "korean", treeLine: 1750, density: 0.8 },
  korea: { autumn: true },
  sea: { level: 0 }, // 제주 바다 (원경: 섬 둘레 전체) — v2.47
  wind: 6,
  trailMark: ["#5e4128", "#e2d2a8"],
  labelsKo: {
    "Seongpanak Visitor Center": "성판악탐방안내소 750m",
    "Sokbat Shelter": "속밭대피소",
    "Jindallaebat Shelter": "진달래밭대피소 1,500m",
    "Hallasan Summit": "한라산 동능 정상 1,947m (백록담)",
    "Gwaneumsa Trailhead": "관음사 탐방로 입구",
    "Tamna Valley": "탐라계곡",
    "Samgakbong Shelter": "삼각봉대피소",
    "Yeongsil Rest Area": "영실휴게소 1,280m",
    "Byeongpung Rock": "병풍바위",
    "Witseoreum Shelter": "윗세오름대피소 1,700m",
    Eorimok: "어리목탐방안내소 970m",
    "Sajebi Hill": "사제비동산",
    "Manse Hill": "만세동산",
    Witseoreum: "윗세오름 1,741m",
    Saraoreum: "사라오름 1,324m",
    Samgakbong: "삼각봉 1,697m",
  },
  shortKo: {
    "Seongpanak Visitor Center": "성판악",
    "Sokbat Shelter": "속밭",
    "Jindallaebat Shelter": "진달래밭",
    "Hallasan Summit": "정상",
    "Gwaneumsa Trailhead": "관음사",
    "Tamna Valley": "탐라계곡",
    "Samgakbong Shelter": "삼각봉",
    "Yeongsil Rest Area": "영실",
    "Byeongpung Rock": "병풍바위",
    "Witseoreum Shelter": "윗세오름",
    Eorimok: "어리목",
    "Sajebi Hill": "사제비",
    "Manse Hill": "만세동산",
  },
};

const JIRISAN: RegionConfig = {
  id: "jirisan",
  title: "대한민국 · 지리산",
  subtitle: "천왕봉 1,915m · 중산리 · 백무동 · 장터목 · 성삼재 · 노고단",
  terrainCredit: "Copernicus GLO-30 DEM (© ESA, 천왕봉 정상 고도 보정) · 20 m 지도",
  elevCredit: "Copernicus DEM",
  satCredit: "Copernicus Sentinel-2 (2024-11-07 · 2024-11-22)",
  lat: 35.33,
  sunDecl: -12,
  moonDecl: 10,
  seasonNote: "10월 하순 지리산 기준 해·달",
  defaultCourse: "jungsanri",
  defaultView: "summit",
  timeJumps: [{ id: "sunrise", label: "천왕봉 일출", hour: 6.9 }, ...KOREA_TIME.slice(1)],
  views: (L, eye) => {
    const cw = L["Cheonwangbong"];
    const jt = L["Jangteomok Shelter"];
    const ng = L["Nogodan"];
    const bg = L["Beopgyesa"];
    return {
      summit: { label: "천왕봉 정상 (주능선)", pos: eye(cw.x + 20, cw.z + 20, 4), target: new THREE.Vector3(ng.x, ng.y - 300, ng.z) },
      jangteomok: { label: "장터목 (제석봉·천왕봉)", pos: eye(jt.x - 30, jt.z + 20, 5), target: new THREE.Vector3(cw.x, cw.y - 50, cw.z) },
      nogodan: { label: "노고단 (운해·섬진강)", pos: eye(ng.x + 20, ng.z - 20, 4), target: new THREE.Vector3(cw.x, cw.y - 300, cw.z) },
      beopgye: { label: "법계사", pos: eye(bg.x + 30, bg.z + 30, 6), target: new THREE.Vector3(cw.x, cw.y - 50, cw.z) },
      aerial: { label: "항공 뷰", pos: new THREE.Vector3(cw.x + 6000, 5000, cw.z + 9000), target: new THREE.Vector3((cw.x + ng.x) / 2, 900, (cw.z + ng.z) / 2) },
    };
  },
  // 지리산: 흙이 두꺼운 흙산 (바위는 정상부·능선 군데군데, 회색 편마암), 정상까지 숲·주목·구상나무
  shader: SHADER_JIRI,
  forest: { kind: "korean", treeLine: 1880, density: 0.85 },
  korea: { autumn: true },
  wind: 5,
  trailMark: ["#5e4128", "#e2d2a8"],
  labelsKo: {
    "Jungsanri Visitor Center": "중산리탐방지원센터 약 600m",
    "Kal Rock": "칼바위",
    "Mang Rock": "망바위",
    Beopgyesa: "법계사 1,450m (로타리대피소)",
    Cheonwangbong: "천왕봉 1,915m",
    "Baekmudong Visitor Center": "백무동탐방지원센터",
    "Hadong Rock": "하동바위",
    "Jangteomok Shelter": "장터목대피소 1,653m",
    Jeseokbong: "제석봉 1,808m",
    Seongsamjae: "성삼재 1,090m",
    "Nogodan Shelter": "노고단대피소",
    "Nogodan Pass": "노고단고개",
    Nogodan: "노고단 1,507m",
    Tongcheonmun: "통천문",
    "Seseok Shelter": "세석대피소",
  },
  shortKo: {
    "Jungsanri Visitor Center": "중산리",
    "Kal Rock": "칼바위",
    "Mang Rock": "망바위",
    Beopgyesa: "법계사",
    Cheonwangbong: "천왕봉",
    "Baekmudong Visitor Center": "백무동",
    "Hadong Rock": "하동바위",
    "Jangteomok Shelter": "장터목",
    Jeseokbong: "제석봉",
    Seongsamjae: "성삼재",
    "Nogodan Shelter": "노고단대피소",
    "Nogodan Pass": "노고단고개",
    Nogodan: "노고단",
  },
};

export const REGION_CONFIGS: Record<RegionId, RegionConfig> = { dolomiti: DOLOMITI, fitzroy: FITZROY, fiordland: FIORDLAND, annapurna: ANNAPURNA, alai: ALAI, inca: INCA, everest: EVEREST, tmb: TMB, hauteroute: HAUTEROUTE, bukhansan: BUKHANSAN, seoraksan: SEORAKSAN, hallasan: HALLASAN, jirisan: JIRISAN };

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

