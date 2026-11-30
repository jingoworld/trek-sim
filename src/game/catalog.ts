// 장비·코스 카탈로그. 기획 조정은 이 파일의 숫자만 바꾸면 된다.

export type Slot = "shoes" | "poles" | "pack" | "jacket" | "safety" | "lamp";
export type Tag = "boots" | "approach" | "helmet" | "harness" | "vf_set" | "lamp";

export const SLOT_LABEL: Record<Slot, string> = {
  shoes: "신발",
  poles: "스틱",
  pack: "배낭",
  jacket: "재킷",
  safety: "안전장비",
  lamp: "조명",
};

/** 장비 효과. 곱셈 값은 1 = 변화 없음 */
export interface GearEffect {
  speed?: number; // 전체 보행 속도 배율
  downhill?: number; // 내리막 속도 배율
  uphillStamina?: number; // 오르막 체력 소모 배율 (낮을수록 좋음)
  slopeLimit?: number; // 오를 수 있는 최대 경사 (1.0 = 45°)
  staminaMax?: number; // 최대 체력 + 값
  regen?: number; // 체력 회복 배율
  light?: number; // 조명 세기 (1 기본, 2 강력)
}

export interface Gear {
  id: string;
  slot: Slot;
  name: string;
  desc: string;
  level: number; // 필요 레벨
  cost: number; // 포인트
  effect: GearEffect;
  tags?: Tag[];
  color?: string; // 캐릭터 외형 (sRGB hex)
}

export const GEAR: Gear[] = [
  // 신발
  { id: "sneakers", slot: "shoes", name: "운동화", desc: "가벼운 산책용. 내리막과 너덜에서 미끄럽다.", level: 1, cost: 0,
    effect: { downhill: 0.9, slopeLimit: 0.8 }, color: "#e8e4dc" },
  { id: "trail_light", slot: "shoes", name: "경량 트레킹화", desc: "일반 등산로(E)에 알맞은 접지력.", level: 3, cost: 150,
    effect: { speed: 1.04, downhill: 1.0, slopeLimit: 0.9 }, color: "#6d7f5a" },
  { id: "boots_mid", slot: "shoes", name: "중등산화", desc: "발목을 잡아줘 가파른 너덜(EE)도 안정적.", level: 7, cost: 400,
    effect: { speed: 1.05, downhill: 1.1, slopeLimit: 1.0 }, tags: ["boots"], color: "#6b4a32" },
  { id: "approach", slot: "shoes", name: "어프로치화", desc: "바위 마찰력이 좋아 비아페라타 접근에 최적.", level: 12, cost: 800,
    effect: { speed: 1.08, downhill: 1.15, slopeLimit: 1.1 }, tags: ["boots", "approach"], color: "#3d4f6b" },
  // 스틱
  { id: "poles_none", slot: "poles", name: "스틱 없음", desc: "", level: 1, cost: 0, effect: {} },
  { id: "poles_alu", slot: "poles", name: "알루미늄 스틱", desc: "내리막 무릎 부담과 오르막 체력 소모를 줄여준다.", level: 2, cost: 120,
    effect: { downhill: 1.08, uphillStamina: 0.85 }, color: "#9aa0a6" },
  { id: "poles_carbon", slot: "poles", name: "카본 스틱", desc: "가볍고 단단하다. 장거리에서 차이가 난다.", level: 9, cost: 500,
    effect: { speed: 1.02, downhill: 1.12, uphillStamina: 0.75 }, color: "#30343a" },
  // 배낭
  { id: "pack15", slot: "pack", name: "데이팩 15L", desc: "물과 간식 정도.", level: 1, cost: 0, effect: {}, color: "#335c80" },
  { id: "pack25", slot: "pack", name: "데이팩 25L", desc: "여벌옷과 행동식까지. 하루 산행 표준.", level: 4, cost: 200,
    effect: { staminaMax: 20, regen: 1.1 }, color: "#2f6b4f" },
  { id: "pack30", slot: "pack", name: "경량 백팩 30L", desc: "등판 통기성이 좋아 오래 걸어도 덜 지친다.", level: 10, cost: 600,
    effect: { staminaMax: 40, regen: 1.2 }, color: "#8a4b2a" },
  // 재킷
  { id: "windbreaker", slot: "jacket", name: "기본 바람막이", desc: "", level: 1, cost: 0, effect: {}, color: "#d9473a" },
  { id: "softshell", slot: "jacket", name: "소프트쉘 재킷", desc: "땀 배출이 좋아 체력 회복이 빠르다.", level: 5, cost: 250,
    effect: { regen: 1.1, speed: 1.02 }, color: "#2f7fb3" },
  { id: "goretex", slot: "jacket", name: "고어텍스 재킷", desc: "고산 날씨 변화에 대비하는 방수·투습 재킷.", level: 11, cost: 700,
    effect: { regen: 1.15, staminaMax: 10 }, color: "#e0a526" },
  // 조명: 밤과 터널에서 앞을 비춤 (없으면 어둠 속에서 느려짐)
  { id: "lamp_none", slot: "lamp", name: "없음", desc: "", level: 1, cost: 0, effect: {} },
  { id: "headlamp", slot: "lamp", name: "헤드랜턴 200 lm", desc: "기본 헤드랜턴. 터널(갤러리)과 해 진 뒤 하산에 필수.", level: 2, cost: 80,
    effect: { light: 1 }, tags: ["lamp"], color: "#f2c230" },
  { id: "headlamp_pro", slot: "lamp", name: "헤드랜턴 450 lm", desc: "밝고 멀리 비추는 충전식 헤드랜턴. 밤에도 거의 낮처럼 걷는다.", level: 10, cost: 300,
    effect: { light: 2 }, tags: ["lamp"], color: "#e86a2a" },
  // 안전장비
  { id: "safety_none", slot: "safety", name: "없음", desc: "", level: 1, cost: 0, effect: {} },
  { id: "helmet", slot: "safety", name: "헬멧", desc: "낙석 구간 필수. EEA 코스 조건.", level: 12, cost: 300,
    effect: {}, tags: ["helmet"], color: "#f2c230" },
  { id: "vf_set", slot: "safety", name: "헬멧 + 비아페라타 세트", desc: "헬멧·하네스·충격흡수 랜야드. 비아페라타(EEA) 필수.", level: 14, cost: 900,
    effect: {}, tags: ["helmet", "harness", "vf_set"], color: "#f2c230" },
];

export const GEAR_BY_ID = Object.fromEntries(GEAR.map((g) => [g.id, g])) as Record<string, Gear>;
export const STARTER: Record<Slot, string> = {
  shoes: "sneakers",
  poles: "poles_none",
  pack: "pack15",
  jacket: "windbreaker",
  safety: "safety_none",
  lamp: "lamp_none",
};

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
