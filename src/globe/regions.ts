// 지구본 트레킹 지역. 좌표는 대표 지점(코스 중심부) 근사값. active 지역의 id 는 src/lookdev/region.ts 와 같아야 함
export interface Region {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  active: boolean; // 지금 들어갈 수 있는가
  desc: string;
  highlight: string; // 대표 코스
  /** 나라 묶음 (v2.44): 같은 묶음의 지역은 지구본에 나라 하나로 보이고, 누르면 산(지역)을 고름 */
  group?: string;
}

/** 나라 묶음 (v2.44): 지구본 점·목록에는 이것 하나만 */
export const GROUPS: Record<string, Region> = {
  korea: {
    id: "korea", name: "대한민국", country: "국립공원 명산", lat: 36.3, lon: 127.6, active: true,
    desc: "희끗한 화강암 암봉의 북한산, 공룡능선·울산바위의 설악산, 백록담이 있는 한라산, 남한 내륙 최고봉 천왕봉의 지리산. 우리나라 국립공원 명산을 코스별로 걷습니다.",
    highlight: "북한산 백운대 · 설악산 대청봉 · 한라산 백록담 · 지리산 천왕봉",
  },
};

export const REGIONS: Region[] = [
  { id: "dolomiti", name: "돌로미티", country: "이탈리아", lat: 46.62, lon: 12.3, active: true,
    desc: "수직 석회암 탑과 초원이 어우러진 알프스 동쪽의 산군. 유네스코 세계자연유산.",
    highlight: "트레치메 디 라바레도 일주" },
  { id: "tmb", name: "투르 드 몽블랑 (TMB)", country: "프랑스·이탈리아·스위스", lat: 45.88, lon: 6.92, active: true,
    desc: "몽블랑(4,806 m) 산군을 세 나라에 걸쳐 한 바퀴 도는 알프스 대표 장거리 트레일. 레 우슈에서 반시계 방향 11일, 약 170 km·누적 상승 약 1만 m, 고개 10여 개와 빙하 전망.",
    highlight: "클래식 11단계: 본옴 · 세뉴 · 그랑 콜 페레 · 락 블랑" },
  { id: "hauteroute", name: "오트 루트 (샤모니 → 체르마트)", country: "프랑스·스위스 발레", lat: 46.05, lon: 7.45, active: true,
    desc: "몽블랑 아래 샤모니에서 마터호른 아래 체르마트까지, 고개 11개(그중 8개는 2,800 m 넘음)를 넘는 워커스 오트 루트(14일 약 214 km). 4,000 m 급 봉우리 열 개가 넘게 보이는 알프스 최고의 종주.",
    highlight: "파 드 셰브르 사다리 · 콜 드 토랑 · 유로파벡(마터호른)" },
  { id: "jungfrau", name: "융프라우 지역", country: "스위스", lat: 46.54, lon: 7.96, active: false,
    desc: "아이거·묀히·융프라우 북벽 아래를 걷는 스위스 알프스의 고전.", highlight: "아이거 트레일" },
  { id: "annapurna", name: "네팔 · 안나푸르나", country: "네팔", lat: 28.45, lon: 83.82, active: true,
    desc: "계단식 논과 만병초 숲을 지나 안나푸르나 1봉(8,091 m)·남봉·마차푸차레에 둘러싸인 성역으로 오르는 히말라야 대표 트레킹. 푼힐 일출과 안나푸르나 베이스캠프(4,130 m)를 잇는 9~10일 일정.",
    highlight: "푼힐 일출 · 안나푸르나 베이스캠프(ABC)" },
  { id: "everest", name: "네팔 · 에베레스트 쿰부", country: "네팔 사가르마타 국립공원", lat: 27.88, lon: 86.79, active: true,
    desc: "루클라에서 셰르파 마을 남체·텡보체 곰파를 지나 쿰부 빙하 끝 에베레스트 베이스캠프(5,364 m)와 칼라파타르(5,644 m)까지. 에베레스트·로체·아마다블람 아래를 걷는 히말라야 대표 트레킹(올라가는 9일, 고소 적응 이틀 포함).",
    highlight: "에베레스트 베이스캠프 · 칼라파타르 일출" },
  { id: "hutiao", name: "호도협", country: "중국 윈난", lat: 27.19, lon: 100.1, active: false,
    desc: "옥룡설산과 하바설산 사이 깊은 협곡 위 하이 트레일.", highlight: "호도협 하이 트레일" },
  { id: "alai", name: "알라이 · 레닌봉", country: "키르기스스탄", lat: 39.6, lon: 72.9, active: true,
    desc: "나무 없는 유목 초원과 붉은 흙 언덕, 레닌봉(7,134 m) 북벽 아래 유르트 캠프를 잇는 알라이 계곡. 툴파르콜에서 레닌봉 베이스캠프·트래블러스 패스, 사리모굴 패스·집틱 패스 라운드.",
    highlight: "트래블러스 패스(레닌봉 전망) · 집틱 패스 라운드" },
  { id: "issykkul", name: "이식쿨·알라쿨", country: "키르기스스탄", lat: 42.48, lon: 78.55, active: false,
    desc: "천산 산맥의 에메랄드빛 고산 호수를 넘는 코스.", highlight: "알라쿨 호수" },
  { id: "kilimanjaro", name: "킬리만자로", country: "탄자니아", lat: -3.07, lon: 37.35, active: false,
    desc: "열대 우림에서 빙하까지, 아프리카 최고봉.", highlight: "마랑구 루트" },
  { id: "fitzroy", name: "파타고니아 · 엘 찰텐", country: "아르헨티나 파타고니아", lat: -49.3, lon: -72.98, active: true,
    desc: "피츠로이(3,405 m)와 세로토레(3,128 m) 화강암 첨봉 아래 빙하호를 찾아가는 로스 글라시아레스 국립공원 북부. 아르헨티나 '트레킹의 수도'.",
    highlight: "트레스 호수(피츠로이) · 토레 호수(세로토레)" },
  { id: "fiordland", name: "뉴질랜드 · 피오르드랜드", country: "뉴질랜드 남섬", lat: -44.78, lon: 167.98, active: true,
    desc: "너도밤나무 원시림과 빙하가 깎은 U자 골짜기, 폭포가 쏟아지는 피오르드랜드. 밀포드 트랙(53.5 km, 4일)과 루트번 트랙(33 km, 2~3일) — 뉴질랜드 Great Walks 의 대표.",
    highlight: "밀포드 트랙(매키넌 패스) · 루트번 트랙(해리스 새들)" },
  { id: "inca", name: "페루 · 잉카 트레일", country: "페루 쿠스코", lat: -13.22, lon: -72.49, active: true,
    desc: "잉카 제국의 돌길을 따라 운무림과 푸나 초원, 해발 4,215 m 와르미와뉴스카 고개를 넘어 태양의 문으로 마추픽추에 들어가는 길. 클래식 4일(Km 82)과 짧은 잉카 트레일(Km 104).",
    highlight: "와르미와뉴스카 고개 · 위냐이와이나 · 인티푼쿠(태양의 문) · 마추픽추" },
  { id: "bukhansan", name: "북한산 · 도봉산", country: "대한민국 서울·경기 (북한산국립공원)", lat: 37.66, lon: 126.98, active: true, group: "korea",
    desc: "서울 북쪽, 희끗한 화강암 암봉(백운대 836 m·인수봉·만경대)과 도봉산(자운봉·신선대·오봉), 사패산이 이어진 북한산국립공원. 백운대·북한산성·비봉·송추계곡·사패산·도봉산 신선대 코스.",
    highlight: "백운대 · 북한산성 · 비봉 · 송추계곡 오봉 · 사패산 · 도봉산 신선대" },
  { id: "seoraksan", name: "설악산", country: "대한민국 강원 (설악산국립공원)", lat: 38.12, lon: 128.47, active: true, group: "korea",
    desc: "남한에서 세 번째로 높은 대청봉(1,708 m)과 울산바위·천불동 계곡·공룡능선의 화강암 산. 가을 단풍이 가장 먼저 내려오는 산.",
    highlight: "오색 → 대청봉 · 소공원 → 울산바위 · 비선대 · 금강굴" },
  { id: "hallasan", name: "한라산", country: "대한민국 제주 (한라산국립공원)", lat: 33.36, lon: 126.53, active: true, group: "korea",
    desc: "남한 최고봉(1,947 m)인 화산. 정상 분화구 백록담, 구상나무 숲과 선작지왓 고원의 진달래·철쭉. 성판악·관음사 정상 코스는 탐방 예약제.",
    highlight: "성판악 → 백록담 · 관음사 → 백록담 · 영실 · 어리목 → 윗세오름" },
  { id: "jirisan", name: "지리산", country: "대한민국 경남·전남·전북 (지리산국립공원)", lat: 35.33, lon: 127.63, active: true, group: "korea",
    desc: "우리나라 첫 국립공원. 남한 내륙 최고봉 천왕봉(1,915 m)에서 노고단까지 큰 능선이 이어진 흙산. 중산리·백무동에서 천왕봉, 성삼재에서 노고단.",
    highlight: "중산리 → 천왕봉 · 백무동 → 장터목 → 천왕봉 · 성삼재 → 노고단" },
  { id: "torres", name: "토레스 델 파이네", country: "칠레 파타고니아", lat: -50.94, lon: -72.98, active: false,
    desc: "화강암 첨봉과 빙하호, 파타고니아의 바람 속을 걷는 W 트레일.", highlight: "W 트레일" },
];

/** 지구본에 보이는 항목: 묶음 없는 지역 + 나라 묶음 (v2.44) */
export const GLOBE_ITEMS: Region[] = [...REGIONS.filter((r) => !r.group), ...Object.values(GROUPS)];
export const membersOf = (groupId: string) => REGIONS.filter((r) => r.group === groupId);
/** 지역 → 지구본 항목 (묶음에 속하면 그 나라) */
export const globeItemOf = (id: string) => GROUPS[REGIONS.find((r) => r.id === id)?.group ?? ""] ?? REGIONS.find((r) => r.id === id);

/** 위도·경도 → 반지름 1 구 위의 점 (three.js SphereGeometry 의 UV 와 같은 방향) */
export function latLonToVec(lat: number, lon: number, r = 1): [number, number, number] {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;
  return [-Math.cos(phi) * Math.sin(theta) * r, Math.cos(theta) * r, Math.sin(phi) * Math.sin(theta) * r];
}
