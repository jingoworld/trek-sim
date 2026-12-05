// 장비·의류 카탈로그. 브랜드별 대표 상품을 기능별로 고르고, 색상마다 따로 산다(여러 벌 보유 가능).
// 기획 조정은 이 파일의 숫자만 바꾸면 된다.
//
// 상품명은 각 브랜드의 실제 대표 모델 이름을 썼지만, 색상 이름·능력치·가격(포인트)은 게임용이다.
// 상표는 각 회사의 것이며 이 게임은 브랜드와 제휴·후원 관계가 없다 (정식 서비스 전 상표 사용 검토 필요).

/** 능력치가 있는 장비 칸 + 겉모습만 바꾸는 의류 칸 */
export type Slot = "shoes" | "poles" | "pack" | "jacket" | "safety" | "lamp" | "hat" | "top" | "pants" | "glasses" | "outfit";
export type Tag = "boots" | "approach" | "helmet" | "harness" | "vf_set" | "lamp";

export const GEAR_SLOTS: Slot[] = ["shoes", "poles", "pack", "jacket", "safety", "lamp"];
/** 의류 칸 (선글라스 칸은 v2.6 에서 뺌 — 저장 데이터 호환을 위해 Slot 에는 남겨 둠) */
export const WEAR_SLOTS: Slot[] = ["hat", "top", "pants", "outfit"];
export const ALL_SLOTS: Slot[] = [...GEAR_SLOTS, ...WEAR_SLOTS];

export const SLOT_LABEL: Record<Slot, string> = {
  shoes: "신발",
  poles: "스틱",
  pack: "배낭",
  jacket: "겉옷",
  safety: "안전장비",
  lamp: "조명",
  hat: "모자",
  top: "상의",
  pants: "하의",
  glasses: "선글라스",
  outfit: "세트 의상",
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

/** 색상: c = 주색, c2 = 보조색(밑창·지퍼·끈 등) */
export interface Swatch {
  id: string;
  label: string;
  c: string;
  c2?: string;
}

/**
 * 캐릭터 모양 종류 (Character.tsx 가 그림)
 * 신발: sneaker · runner · hiker · mid · approach / 배낭: 용량(L) / 겉옷: wind · soft · shell · puff · none
 * 상의: tee · long · polo / 하의: pants · shorts / 모자: none · safari · booney · trucker · beanie
 * 선글라스: none · wrap · glacier / 안전장비: none · helmet · vf / 조명: none · lamp
 * 세트 의상(v2.30): none · alpine · downsuit · poncho — 겉모습만. 입으면 모자·상의·겉옷·하의(판초는 배낭까지)를 한 벌로 덮어 그림.
 *   능력치는 원래 장착한 장비 그대로 (겉옷 능력치도 유지)
 */
export interface Gear {
  id: string;
  slot: Slot;
  brand: string; // 없으면 "" (기본 지급품)
  name: string;
  kind: string;
  desc: string;
  level: number; // 필요 레벨
  cost: number; // 첫 색상 가격 (포인트)
  effect: GearEffect;
  tags?: Tag[];
  /** 보온값 (°C, v2.51): 입은 옷을 더해 '편한 체감 하한'을 낮춤 (climate.ts). 아래 WARMTH 표에서 넣음 */
  warmth?: number;
  /** 배낭 용량(L) — 크기에 반영 */
  liters?: number;
  colors: Swatch[];
}

// 자주 쓰는 색
const S = {
  black: { id: "black", label: "블랙", c: "#2a2c30", c2: "#5a5e66" },
  navy: { id: "navy", label: "네이비", c: "#24345a", c2: "#c9d2e6" },
  red: { id: "red", label: "레드", c: "#c8372d", c2: "#2a2c30" },
  orange: { id: "orange", label: "오렌지", c: "#e86a2a", c2: "#2a2c30" },
  yellow: { id: "yellow", label: "옐로", c: "#f2c230", c2: "#2a2c30" },
  olive: { id: "olive", label: "올리브", c: "#5e6b3f", c2: "#d8d2b8" },
  forest: { id: "forest", label: "포레스트 그린", c: "#2f5e45", c2: "#e8e2cc" },
  sky: { id: "sky", label: "스카이 블루", c: "#4b8fc9", c2: "#1d2a3a" },
  teal: { id: "teal", label: "틸", c: "#1f7f86", c2: "#e8e2cc" },
  sand: { id: "sand", label: "샌드", c: "#cdbb92", c2: "#5a4a32" },
  gray: { id: "gray", label: "그레이", c: "#7d828a", c2: "#2a2c30" },
  white: { id: "white", label: "화이트", c: "#ece8e0", c2: "#9aa0a6" },
  purple: { id: "purple", label: "퍼플", c: "#6a4c93", c2: "#e8e2cc" },
  pink: { id: "pink", label: "핑크", c: "#e07a9a", c2: "#2a2c30" },
  brown: { id: "brown", label: "브라운", c: "#6b4a32", c2: "#2a2018" },
  khaki: { id: "khaki", label: "카키", c: "#8a7f5a", c2: "#3a3424" },
} satisfies Record<string, Swatch>;
const sw = (base: Swatch, c2?: string): Swatch => ({ ...base, c2: c2 ?? base.c2 });

export const GEAR: Gear[] = [
  // ================= 신발 =================
  { id: "sneakers", slot: "shoes", brand: "", name: "기본 운동화", kind: "sneaker", desc: "가벼운 산책용. 내리막과 너덜에서 미끄럽다.", level: 1, cost: 0,
    effect: { downhill: 0.9, slopeLimit: 0.8 }, colors: [sw(S.white, "#d8d4cc"), sw(S.gray, "#e8e4dc"), sw(S.navy, "#e8e4dc")] },
  { id: "hoka_speedgoat", slot: "shoes", brand: "HOKA", name: "Speedgoat 5", kind: "runner", desc: "두꺼운 쿠션의 트레일 러닝화. 빠르지만 급경사에선 발목이 불안하다.", level: 5, cost: 180,
    effect: { speed: 1.06, downhill: 0.98, slopeLimit: 0.85 }, colors: [sw(S.orange, "#2a2c30"), sw(S.sky, "#f2c230"), sw(S.black, "#e86a2a")] },
  { id: "salomon_xu4", slot: "shoes", brand: "Salomon", name: "X Ultra 4 GTX", kind: "hiker", desc: "가벼운 방수 하이킹화. 일반 등산로(E)의 표준.", level: 5, cost: 160,
    effect: { speed: 1.04, downhill: 1.0, slopeLimit: 0.9 }, colors: [sw(S.black, "#7d828a"), sw(S.olive, "#2a2c30"), sw(S.sky, "#2a2c30")] },
  { id: "merrell_moab3", slot: "shoes", brand: "Merrell", name: "Moab 3 Mid GTX", kind: "mid", desc: "편한 미드컷 등산화. 발목을 잡아줘 너덜(EE)도 안정적.", level: 10, cost: 350,
    effect: { speed: 1.03, downhill: 1.08, slopeLimit: 1.0 }, tags: ["boots"], colors: [sw(S.brown, "#2a2018"), sw(S.gray, "#2a2c30"), sw(S.khaki, "#2a2018")] },
  { id: "lowa_renegade", slot: "shoes", brand: "LOWA", name: "Renegade GTX Mid", kind: "mid", desc: "누벅 가죽 중등산화. 긴 하산에서도 무릎이 편하다.", level: 12, cost: 420,
    effect: { speed: 1.05, downhill: 1.12, slopeLimit: 1.0 }, tags: ["boots"], colors: [sw(S.brown, "#2a2018"), sw(S.navy, "#2a2018"), sw(S.black, "#2a2018")] },
  { id: "ls_tx4", slot: "shoes", brand: "La Sportiva", name: "TX4", kind: "approach", desc: "바위 마찰력이 좋은 어프로치화. 비아페라타 접근에 최적.", level: 20, cost: 800,
    effect: { speed: 1.08, downhill: 1.15, slopeLimit: 1.1 }, tags: ["boots", "approach"], colors: [sw(S.gray, "#f2c230"), sw(S.red, "#2a2c30"), sw(S.navy, "#e86a2a")] },
  { id: "scarpa_zodiac", slot: "shoes", brand: "SCARPA", name: "Zodiac Plus GTX", kind: "mid", desc: "어프로치 밑창의 산악 부츠. 바위와 눈 섞인 고산 길까지.", level: 26, cost: 1100,
    effect: { speed: 1.08, downhill: 1.18, slopeLimit: 1.15 }, tags: ["boots", "approach"], colors: [sw(S.gray, "#e86a2a"), sw(S.black, "#c8372d")] },

  // ================= 스틱 =================
  { id: "poles_none", slot: "poles", brand: "", name: "스틱 없음", kind: "none", desc: "", level: 1, cost: 0, effect: {}, colors: [S.gray] },
  { id: "bd_trailback", slot: "poles", brand: "Black Diamond", name: "Trail Back", kind: "alu", desc: "튼튼한 알루미늄 스틱. 내리막 무릎 부담을 줄인다.", level: 3, cost: 120,
    effect: { downhill: 1.08, uphillStamina: 0.85 }, colors: [sw(S.gray, "#2a2c30"), sw(S.sky, "#2a2c30"), sw(S.red, "#2a2c30")] },
  { id: "leki_makalu", slot: "poles", brand: "LEKI", name: "Makalu FX Carbon", kind: "carbon", desc: "접이식 카본 스틱. 가볍고 단단해 장거리에서 차이가 난다.", level: 15, cost: 500,
    effect: { speed: 1.02, downhill: 1.12, uphillStamina: 0.75 }, colors: [sw(S.black, "#c8372d"), sw(S.black, "#f2c230")].map((c, i) => ({ ...c, id: i ? "black-y" : "black-r", label: i ? "블랙/옐로" : "블랙/레드" })) },
  { id: "bd_distance", slot: "poles", brand: "Black Diamond", name: "Distance Carbon Z", kind: "carbon", desc: "초경량 Z 폴딩 카본. 빠른 장거리 산행용.", level: 19, cost: 650,
    effect: { speed: 1.03, downhill: 1.1, uphillStamina: 0.72 }, colors: [sw(S.black, "#4b8fc9"), sw(S.black, "#e86a2a")].map((c, i) => ({ ...c, id: i ? "black-o" : "black-b", label: i ? "블랙/오렌지" : "블랙/블루" })) },

  // ================= 배낭 =================
  { id: "pack15", slot: "pack", brand: "", name: "기본 데이팩 15L", kind: "pack", liters: 15, desc: "물과 간식 정도.", level: 1, cost: 0, effect: {},
    colors: [sw(S.navy, "#2a2c30"), sw(S.gray, "#2a2c30"), sw(S.red, "#2a2c30")] },
  { id: "deuter_speedlite", slot: "pack", brand: "deuter", name: "Speed Lite 25", kind: "pack", liters: 25, desc: "가벼운 데이팩. 빨리 걷는 당일 산행에 맞다.", level: 5, cost: 170,
    effect: { staminaMax: 15, speed: 1.02 }, colors: [sw(S.black, "#7d828a"), sw(S.teal, "#2a2c30"), sw(S.red, "#2a2c30")] },
  { id: "osprey_talon22", slot: "pack", brand: "Osprey", name: "Talon 22", kind: "pack", liters: 22, desc: "몸에 붙는 등판. 여벌옷·행동식까지 하루 산행 표준.", level: 6, cost: 220,
    effect: { staminaMax: 20, regen: 1.1 }, colors: [sw(S.black, "#4b8fc9"), sw(S.forest, "#e8e2cc"), sw(S.orange, "#2a2c30")] },
  { id: "gregory_zulu30", slot: "pack", brand: "Gregory", name: "Zulu 30", kind: "pack", liters: 30, desc: "그물 등판 통기성이 좋아 오래 걸어도 덜 지친다.", level: 17, cost: 600,
    effect: { staminaMax: 40, regen: 1.2 }, colors: [sw(S.sky, "#2a2c30"), sw(S.olive, "#2a2c30"), sw(S.black, "#7d828a")] },
  { id: "osprey_stratos34", slot: "pack", brand: "Osprey", name: "Stratos 34", kind: "pack", liters: 34, desc: "산장 1박까지 담는 통기형 배낭. 무거워도 하중이 잘 분산된다.", level: 22, cost: 780,
    effect: { staminaMax: 50, regen: 1.22, speed: 0.99 }, colors: [sw(S.navy, "#c9d2e6"), sw(S.gray, "#2a2c30")] },

  // ================= 겉옷 =================
  { id: "jacket_none", slot: "jacket", brand: "", name: "겉옷 벗기", kind: "none", desc: "상의만 입는다.", level: 1, cost: 0, effect: {}, colors: [S.gray] },
  { id: "windbreaker", slot: "jacket", brand: "", name: "기본 바람막이", kind: "wind", desc: "", level: 1, cost: 0, effect: {},
    colors: [sw(S.red, "#2a2c30"), sw(S.navy, "#c9d2e6"), sw(S.yellow, "#2a2c30")] },
  { id: "pat_houdini", slot: "jacket", brand: "Patagonia", name: "Houdini Jacket", kind: "wind", desc: "주먹만 하게 접히는 초경량 바람막이.", level: 3, cost: 120,
    effect: { speed: 1.01, regen: 1.03 }, colors: [sw(S.teal, "#2a2c30"), sw(S.orange, "#2a2c30"), sw(S.black, "#7d828a"), sw(S.purple, "#2a2c30")] },
  { id: "arc_gamma", slot: "jacket", brand: "Arc'teryx", name: "Gamma Lightweight Hoody", kind: "soft", desc: "숨 잘 쉬는 소프트쉘. 땀 배출이 좋아 체력 회복이 빠르다.", level: 8, cost: 260,
    effect: { regen: 1.1, speed: 1.02 }, colors: [sw(S.black, "#5a5e66"), sw(S.olive, "#2a2c30"), sw(S.sky, "#1d2a3a")] },
  { id: "pat_torrentshell", slot: "jacket", brand: "Patagonia", name: "Torrentshell 3L", kind: "shell", desc: "3레이어 방수 재킷. 소나기 많은 여름 알프스의 기본.", level: 12, cost: 350,
    effect: { regen: 1.08, staminaMax: 5 }, colors: [sw(S.forest, "#e8e2cc"), sw(S.red, "#2a2c30"), sw(S.navy, "#c9d2e6")] },
  { id: "pat_nanopuff", slot: "jacket", brand: "Patagonia", name: "Nano Puff Jacket", kind: "puff", desc: "가벼운 보온 재킷. 산장 아침과 바람 부는 고개에서 체력을 지킨다.", level: 13, cost: 400,
    effect: { staminaMax: 15, regen: 1.05 }, colors: [sw(S.black, "#5a5e66"), sw(S.orange, "#2a2c30"), sw(S.sky, "#1d2a3a")] },
  // v2.51 보온 단계: 바람막이 → 플리스 → 보온 재킷 → 원정대 다운 파카 (고산 다운 수트는 세트 의상)
  { id: "tnf_denali", slot: "jacket", brand: "The North Face", name: "Denali Jacket", kind: "soft", desc: "두툼한 폴라 플리스. 쌀쌀한 가을 능선과 2,000~3,000 m 새벽에.", level: 3, cost: 150,
    effect: { regen: 1.03 }, colors: [sw(S.black, "#5a5e66"), sw(S.red, "#2a2c30"), sw(S.khaki, "#2a2c30")] },
  { id: "tnf_himalayan", slot: "jacket", brand: "The North Face", name: "Himalayan Parka", kind: "puff", desc: "원정대 다운 파카(보온 +28 °C). 에베레스트 베이스캠프·칼라파타르의 새벽 체감 영하 20~30 °C 를 긴팔·비니와 겹쳐 입어 견딘다. 낮은 곳에선 덥다.", level: 8, cost: 550,
    effect: { staminaMax: 10 }, colors: [sw(S.red, "#2a2c30"), sw(S.yellow, "#2a2c30"), sw(S.black, "#5a5e66")] },
  { id: "arc_beta_ar", slot: "jacket", brand: "Arc'teryx", name: "Beta AR Jacket", kind: "shell", desc: "고어텍스 프로 하드쉘. 고산 날씨 변화에 대비하는 방수·투습 재킷.", level: 19, cost: 700,
    effect: { regen: 1.15, staminaMax: 10 }, colors: [sw(S.yellow, "#2a2c30"), sw(S.red, "#2a2c30"), sw(S.black, "#5a5e66"), sw(S.teal, "#2a2c30")] },

  // ================= 안전장비 =================
  { id: "safety_none", slot: "safety", brand: "", name: "없음", kind: "none", desc: "", level: 1, cost: 0, effect: {}, colors: [S.gray] },
  { id: "bd_halfdome", slot: "safety", brand: "Black Diamond", name: "Half Dome 헬멧", kind: "helmet", desc: "튼튼한 기본 헬멧. 낙석 구간 필수, EEA 코스 조건 중 하나.", level: 20, cost: 280,
    effect: {}, tags: ["helmet"], colors: [sw(S.red), sw(S.sky), sw(S.white)] },
  { id: "petzl_boreo", slot: "safety", brand: "Petzl", name: "Boreo 헬멧", kind: "helmet", desc: "가볍고 통풍구가 넓은 헬멧.", level: 20, cost: 320,
    effect: {}, tags: ["helmet"], colors: [sw(S.yellow), sw(S.orange), sw(S.white)] },
  { id: "bd_vf_set", slot: "safety", brand: "Black Diamond", name: "비아페라타 세트 (Vector 헬멧·Momentum 하네스·Easy Rider)", kind: "vf", desc: "헬멧·하네스·충격흡수 랜야드. 비아페라타(EEA) 필수.", level: 24, cost: 850,
    effect: {}, tags: ["helmet", "harness", "vf_set"], colors: [sw(S.sky, "#2a2c30"), sw(S.red, "#2a2c30")] },
  { id: "petzl_vf_set", slot: "safety", brand: "Petzl", name: "비아페라타 세트 (Sirocco 헬멧·Corax 하네스·Scorpio Vertigo)", kind: "vf", desc: "가장 가벼운 헬멧과 조절식 하네스. 비아페라타(EEA) 필수.", level: 24, cost: 950,
    effect: { speed: 1.01 }, tags: ["helmet", "harness", "vf_set"], colors: [sw(S.orange, "#2a2c30"), sw(S.white, "#2a2c30")] },

  // ================= 조명 =================
  { id: "lamp_none", slot: "lamp", brand: "", name: "없음", kind: "none", desc: "", level: 1, cost: 0, effect: {}, colors: [S.gray] },
  { id: "petzl_tikkina", slot: "lamp", brand: "Petzl", name: "Tikkina (300 lm)", kind: "lamp", desc: "기본 헤드랜턴. 터널(갤러리)과 해 진 뒤 하산에 필수.", level: 3, cost: 80,
    effect: { light: 1 }, tags: ["lamp"], colors: [sw(S.black), sw(S.sky), sw(S.red)] },
  { id: "bd_spot400", slot: "lamp", brand: "Black Diamond", name: "Spot 400", kind: "lamp", desc: "방수 헤드랜턴. 넓게 비춰 밤길이 편하다.", level: 10, cost: 180,
    effect: { light: 1 }, tags: ["lamp"], colors: [sw(S.black), sw(S.orange), sw(S.forest)] },
  { id: "petzl_actik_core", slot: "lamp", brand: "Petzl", name: "Actik Core (600 lm)", kind: "lamp", desc: "밝은 충전식 헤드랜턴. 밤에도 거의 낮처럼 걷는다.", level: 17, cost: 300,
    effect: { light: 2 }, tags: ["lamp"], colors: [sw(S.red), sw(S.black), sw(S.sky)] },

  // ================= 모자 (겉모습) =================
  { id: "hat_none", slot: "hat", brand: "", name: "모자 벗기", kind: "none", desc: "", level: 1, cost: 0, effect: {}, colors: [S.gray] },
  { id: "hat_safari", slot: "hat", brand: "", name: "기본 사파리 모자", kind: "safari", desc: "", level: 1, cost: 0, effect: {}, colors: [sw(S.sand), sw(S.khaki), sw(S.white)] },
  { id: "col_booney", slot: "hat", brand: "Columbia", name: "Bora Bora Booney", kind: "booney", desc: "챙 넓은 햇볕 가리개 모자.", level: 1, cost: 60, effect: {},
    colors: [sw(S.sand), sw(S.olive), sw(S.sky), sw(S.gray)] },
  { id: "pat_p6", slot: "hat", brand: "Patagonia", name: "P-6 Logo Trucker Hat", kind: "trucker", desc: "그물 뒤판 캡 모자.", level: 1, cost: 70, effect: {},
    colors: [sw(S.navy, "#ece8e0"), sw(S.forest, "#ece8e0"), sw(S.black, "#ece8e0"), sw(S.red, "#ece8e0")] },
  { id: "arc_toque", slot: "hat", brand: "Arc'teryx", name: "Bird Head Toque", kind: "beanie", desc: "울 혼방 비니. 새벽 고개 넘을 때.", level: 5, cost: 90, effect: {},
    colors: [sw(S.black), sw(S.orange), sw(S.teal), sw(S.purple)] },

  // ================= 상의 (겉옷을 벗으면 보임) =================
  { id: "top_tee", slot: "top", brand: "", name: "기본 티셔츠", kind: "tee", desc: "", level: 1, cost: 0, effect: {}, colors: [sw(S.gray), sw(S.white), sw(S.navy)] },
  { id: "pat_capilene", slot: "top", brand: "Patagonia", name: "Capilene Cool Daily Shirt", kind: "tee", desc: "빨리 마르는 기능성 반팔.", level: 1, cost: 60, effect: { regen: 1.01 },
    colors: [sw(S.sky), sw(S.forest), sw(S.orange), sw(S.pink)] },
  { id: "ib_techlite", slot: "top", brand: "icebreaker", name: "Tech Lite Merino Tee", kind: "tee", desc: "메리노 울 반팔. 땀 냄새가 덜하다.", level: 5, cost: 110, effect: { regen: 1.02 },
    colors: [sw(S.black), sw(S.teal), sw(S.red), sw(S.sand)] },
  { id: "ib_200oasis", slot: "top", brand: "icebreaker", name: "200 Oasis Long Sleeve", kind: "long", desc: "메리노 울 긴팔 베이스레이어.", level: 8, cost: 150, effect: { regen: 1.03 },
    colors: [sw(S.navy), sw(S.black), sw(S.purple)] },

  // ================= 하의 =================
  { id: "pants_basic", slot: "pants", brand: "", name: "기본 등산바지", kind: "pants", desc: "", level: 1, cost: 0, effect: {}, colors: [sw(S.gray), sw(S.black), sw(S.khaki)] },
  { id: "pat_quandary", slot: "pants", brand: "Patagonia", name: "Quandary Pants", kind: "pants", desc: "가볍고 신축성 좋은 바지.", level: 1, cost: 90, effect: {},
    colors: [sw(S.sand), sw(S.forest), sw(S.black), sw(S.navy)] },
  { id: "pat_quandary_s", slot: "pants", brand: "Patagonia", name: "Quandary Shorts", kind: "shorts", desc: "한여름 낮은 길에서 시원한 반바지.", level: 3, cost: 70, effect: {},
    colors: [sw(S.sand), sw(S.navy), sw(S.olive)] },
  { id: "arc_gamma_pant", slot: "pants", brand: "Arc'teryx", name: "Gamma Pant", kind: "pants", desc: "소프트쉘 바지. 바위에 긁혀도 튼튼하다.", level: 10, cost: 200, effect: { regen: 1.02 },
    colors: [sw(S.black), sw(S.gray), sw(S.olive)] },
  { id: "fjr_vidda", slot: "pants", brand: "Fjällräven", name: "Vidda Pro Trousers", kind: "pants", desc: "G-1000 원단 트레킹 바지. 무릎 보강.", level: 13, cost: 260, effect: { regen: 1.02 },
    colors: [sw(S.forest), sw(S.khaki), sw(S.black)] },

  // ================= 세트 의상 (겉모습만, v2.30) =================
  // 부위별 장비로는 못 만드는 실루엣: 무릎 바지+긴 양말, 위아래 한 벌 다운 수트+후드, 배낭까지 덮는 판초
  // c = 주색, c2 = 보조색 (알파인: 양말·모자 띠 / 다운 수트: 누빔 선·지퍼 / 판초: 가장자리)
  { id: "outfit_none", slot: "outfit", brand: "", name: "세트 벗기", kind: "none", desc: "부위별로 고른 옷을 입는다.", level: 1, cost: 0, effect: {}, colors: [S.gray] },
  { id: "set_alpine", slot: "outfit", brand: "", name: "알파인 클래식", kind: "alpine", desc: "1930년대 알프스 산악회 차림. 펠트 모자·체크 셔츠·멜빵·무릎 바지(니커보커)·긴 울 양말.", level: 6, cost: 260, effect: {},
    colors: [
      { id: "loden", label: "로덴 그린", c: "#4a5a3a", c2: "#c8372d" },
      { id: "tweed", label: "트위드 브라운", c: "#6b5038", c2: "#e8e2cc" },
      { id: "navy", label: "네이비", c: "#2a3550", c2: "#d8a23a" },
    ] },
  { id: "set_downsuit", slot: "outfit", brand: "", name: "고산 다운 수트", kind: "downsuit", desc: "8,000 m 원정대의 위아래 한 벌 거위털 수트와 털 후드. 가장 따뜻함(보온 +40 °C) — 영하 30 °C 체감에도 걷지만 낮은 곳에선 몹시 덥다. 겉옷 능력치는 그대로.", level: 31, cost: 1400, effect: {},
    colors: [
      { id: "red", label: "레드", c: "#c8372d", c2: "#2a2c30" },
      { id: "yellow", label: "옐로", c: "#f2b830", c2: "#2a2c30" },
      { id: "orange", label: "오렌지", c: "#e86a2a", c2: "#2a2c30" },
    ] },
  { id: "set_poncho", slot: "outfit", brand: "", name: "레인 판초", kind: "poncho", desc: "배낭까지 통째로 덮는 무릎 길이 우비와 후드. 소나기 많은 여름 알프스 차림.", level: 3, cost: 150, effect: {},
    colors: [
      { id: "teal", label: "틸", c: "#1f7f86", c2: "#e8e2cc" },
      { id: "yellow", label: "옐로", c: "#f2c230", c2: "#2a2c30" },
      { id: "purple", label: "퍼플", c: "#6a4c93", c2: "#e8e2cc" },
    ] },

  // ================= 선글라스 =================
  { id: "glasses_none", slot: "glasses", brand: "", name: "없음", kind: "none", desc: "", level: 1, cost: 0, effect: {}, colors: [S.gray] },
  { id: "julbo_shield", slot: "glasses", brand: "Julbo", name: "Shield", kind: "glacier", desc: "옆 가리개가 달린 산악용 선글라스.", level: 6, cost: 140, effect: {},
    colors: [sw(S.black, "#4b6a8a"), sw(S.red, "#4b6a8a")] },
  { id: "julbo_explorer", slot: "glasses", brand: "Julbo", name: "Explorer 2.0", kind: "glacier", desc: "빙하·설원용 고글형 선글라스.", level: 15, cost: 220, effect: {},
    colors: [sw(S.black, "#8a5a2a"), sw(S.white, "#8a5a2a")] },
  { id: "oakley_sutro", slot: "glasses", brand: "Oakley", name: "Sutro", kind: "wrap", desc: "넓은 일체형 렌즈의 스포츠 선글라스.", level: 3, cost: 120, effect: {},
    colors: [sw(S.black, "#c86a2a"), sw(S.white, "#4b6a8a")] },
];

/**
 * 보온값 (°C, v2.51 climate.ts): 티셔츠 한 장으로 걸을 때 편한 체감 하한 12 °C 에서 이만큼 더 내려감.
 * 대략 의류 보온 단위(clo)와 등산 활동량을 감안한 게임용 값 — 바람막이 +4 · 플리스 +9 · 보온 재킷 +12 · 원정대 파카 +28 · 다운 수트 +40
 */
const WARMTH: Record<string, number> = {
  windbreaker: 4, pat_houdini: 4, arc_gamma: 6, pat_torrentshell: 6, arc_beta_ar: 7, tnf_denali: 9, pat_nanopuff: 12, tnf_himalayan: 28,
  ib_200oasis: 3, arc_toque: 2, pat_quandary_s: -2, arc_gamma_pant: 1, fjr_vidda: 1,
  set_alpine: 6, set_poncho: 2, set_downsuit: 40,
};
for (const g of GEAR) if (WARMTH[g.id] !== undefined) g.warmth = WARMTH[g.id];

export const GEAR_BY_ID = Object.fromEntries(GEAR.map((g) => [g.id, g])) as Record<string, Gear>;

// ---------- 보유·장착 단위: "상품id:색상id" ----------
export const refOf = (id: string, color: string) => `${id}:${color}`;
export function parseRef(ref: string | undefined): { gear: Gear | undefined; swatch: Swatch | undefined } {
  if (!ref) return { gear: undefined, swatch: undefined };
  const [id, color] = ref.split(":");
  const gear = GEAR_BY_ID[id];
  // "상품id:#rrggbb" — 상점에 없는 색 (두드림 온라인 직업 고정 외형용). 둘째 색은 원래 첫 색의 것
  if (gear && color?.startsWith("#")) return { gear, swatch: { id: color, label: color, c: color, c2: gear.colors[0]?.c2 } };
  return { gear, swatch: gear?.colors.find((c) => c.id === color) ?? gear?.colors[0] };
}
export const gearOf = (ref: string | undefined) => (ref ? GEAR_BY_ID[ref.split(":")[0]] : undefined);

/** 다른 색을 한 벌 더 살 때 가격: 첫 벌의 절반 (기본 지급품의 다른 색은 30 P) */
export const extraColorCost = (g: Gear) => (g.cost > 0 ? Math.max(20, Math.round(g.cost * 0.5)) : 30);

export const STARTER: Record<Slot, string> = {
  shoes: "sneakers:white",
  poles: "poles_none:gray",
  pack: "pack15:navy",
  jacket: "windbreaker:red",
  safety: "safety_none:gray",
  lamp: "lamp_none:gray",
  hat: "hat_safari:sand",
  top: "top_tee:gray",
  pants: "pants_basic:gray",
  glasses: "glasses_none:gray",
  outfit: "outfit_none:gray",
};
/** 처음부터 가진 것: 기본 지급품 첫 색 + '없음' 항목 */
export const STARTER_OWNED = [
  ...Object.values(STARTER),
  ...GEAR.filter((g) => g.kind === "none").map((g) => refOf(g.id, g.colors[0].id)),
];

/** 예전 저장본(단일 장비 id) → 새 상품:색상 */
export const LEGACY_GEAR: Record<string, string> = {
  sneakers: "sneakers:white",
  trail_light: "salomon_xu4:olive",
  boots_mid: "lowa_renegade:brown",
  approach: "ls_tx4:navy",
  poles_none: "poles_none:gray",
  poles_alu: "bd_trailback:gray",
  poles_carbon: "leki_makalu:black-r",
  pack15: "pack15:navy",
  pack25: "osprey_talon22:forest",
  pack30: "gregory_zulu30:olive",
  windbreaker: "windbreaker:red",
  softshell: "arc_gamma:sky",
  goretex: "arc_beta_ar:yellow",
  lamp_none: "lamp_none:gray",
  headlamp: "petzl_tikkina:black",
  headlamp_pro: "petzl_actik_core:red",
  safety_none: "safety_none:gray",
  helmet: "petzl_boreo:yellow",
  vf_set: "petzl_vf_set:orange",
};
