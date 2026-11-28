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
  { id: "braies", name: "브라이에스 호수 일주", nameLocal: "Lago di Braies", region: "돌로미티", cai: "T",
    km: 3.6, ascent: 50, hours: "1시간", level: 1, tags: [], playable: false,
    desc: "에메랄드빛 호수를 한 바퀴 도는 평탄한 산책로." },
  { id: "misurina", name: "미수리나 호수 → 아우론초 산장", nameLocal: "Lago di Misurina - Rifugio Auronzo", region: "돌로미티", cai: "E",
    km: 6.3, ascent: 650, hours: "2.5~3시간", level: 1, tags: [], playable: true,
    desc: "미수리나 호숫가에서 안토르노 호수를 지나 숲과 초원을 올라 트레치메 아래 아우론초 산장까지 걷는 편도 코스." },
  { id: "auronzo", name: "아우론초 마을 → 아우론초 산장", nameLocal: "Auronzo di Cadore - Rifugio Auronzo", region: "돌로미티", cai: "E",
    km: 16.7, ascent: 1630, hours: "6~8시간", level: 5, tags: [], playable: true,
    desc: "산타 카테리나 호숫가 마을(약 870 m)에서 안시에이 계곡을 거슬러 마르촌 계곡으로 산장(2,320 m)까지 오르는 긴 편도 코스." },
  { id: "trecime", name: "트레치메 일주", nameLocal: "Giro delle Tre Cime", region: "돌로미티", cai: "E",
    km: 9.4, ascent: 518, hours: "3.5~4시간", level: 1, tags: [], playable: true,
    desc: "세 봉우리를 반시계 방향으로 한 바퀴. 돌로미티를 대표하는 코스." },
  { id: "cadini", name: "카디니 디 미수리나 전망대", nameLocal: "Cadini di Misurina", region: "돌로미티", cai: "EE",
    km: 3.0, ascent: 185, hours: "1~1.5시간", level: 8, tags: ["boots"], playable: true,
    desc: "아우론초 산장에서 117번 길을 따라 능선 전망대까지 갔다 오는 왕복 코스. 뾰족한 암봉 군락이 눈앞에 펼쳐진다." },
  { id: "landro", name: "로카텔리 산장 → 란드로", nameLocal: "Rifugio Locatelli - Landro (Rienztal, 102)", region: "돌로미티", cai: "E",
    km: 8.3, ascent: 20, hours: "2.5~3시간 (하산)", level: 3, tags: [], playable: true,
    desc: "로카텔리 산장에서 102번 길로 리엔츠 계곡을 따라 내려가 란드로(드라이 친넨 호텔, SS51 도로)까지 가는 편도 하산 코스. 약 1,000 m를 내려간다." },
  { id: "paterno", name: "몬테 파테르노 비아페라타", nameLocal: "Via ferrata De Luca-Innerkofler", region: "돌로미티", cai: "EEA",
    km: 4.1, ascent: 640, hours: "3.5~4시간", level: 15, tags: ["helmet", "harness"], playable: true,
    desc: "로카텔리 산장에서 1차 대전 터널(갤러리)과 쇠줄·사다리를 따라 정상(2,744 m)에 오르고, 포르첼라 파사포르토를 거쳐 포르첼라 라바레도로 내려오는 일주." },
];

export const TAG_LABEL: Record<Tag, string> = {
  boots: "중등산화 이상",
  approach: "어프로치화",
  helmet: "헬멧",
  harness: "하네스",
  vf_set: "비아페라타 세트",
  lamp: "헤드랜턴",
};
