import type { Appearance } from "../../game/appearance";
import type { Slot } from "../../game/catalog";

/**
 * 직업 5종 — 외형은 직업마다 고정 (디아블로처럼 꾸미기 없음, 기획서 4절)
 * 몸·옷은 본편 캐릭터 엔진(장비 조합)으로, 직업 상징 소품(넥타이 머리띠·둥근 안경·청진기·스카프)만 두드림이 따로 붙임.
 * 색 "#rrggbb" 는 상점에 없는 색 (gear.ts parseRef).
 */
export type ClassId = "office" | "professor" | "doctor" | "student" | "guide";

export type Accessory = "tieBand" | "roundGlasses" | "stethoscope" | "scarf";

export interface ClassDef {
  id: ClassId;
  name: string;
  /** 디아블로 원형 */
  archetype: string;
  /** 고정 외형 설명 */
  look: string;
  /** 한 줄 소개 */
  pitch: string;
  /** 스킬 갈래 3개 */
  trees: [string, string, string];
  /** 주 능력 (디아블로 자원 대응) */
  resource: string;
  hidden?: boolean;
  appearance: Appearance;
  equipped: Record<Slot, string>;
  accessories: Accessory[];
  /** 체격 (가로, 세로) 배율 — 본편 엔진은 체형 하나라 두드림에서 살짝 늘이고 줄임 */
  build: [number, number];
  /** 이 직업 스킬이 들어오는 단계 (회사원만 M0 부터) */
  skillsFrom: "M0" | "M3" | "M4";
}

const base = (skin: string, hair?: string): Appearance => ({
  nickname: "",
  gender: "male",
  skin,
  hair: "short",
  hairColor: "darkbrown",
  beard: false,
  body: "normal",
  hairOverride: hair,
});

const none = {
  poles: "poles_none:gray",
  jacket: "jacket_none:gray",
  safety: "safety_none:gray",
  lamp: "lamp_none:gray",
  hat: "hat_none:gray",
  glasses: "glasses_none:gray",
  outfit: "outfit_none:gray",
};

export const CLASSES: Record<ClassId, ClassDef> = {
  office: {
    id: "office",
    name: "회사원",
    archetype: "바바리안",
    look: "30대 · 다부진 체격 · 셔츠 소매를 걷고 넥타이를 머리띠처럼",
    pitch: "야근과 회식으로 단련된 몸. 노트북 가방 하나로 산길을 뚫는다.",
    trees: ["야근", "회식", "출근길"],
    resource: "열정 (때릴수록 차오름)",
    appearance: base("s2"),
    equipped: { ...none, shoes: "sneakers:#2a2c30", pack: "pack15:black", top: "top_tee:white", pants: "pants_basic:#33363d" },
    accessories: ["tieBand"],
    build: [1.07, 1.0],
    skillsFrom: "M0",
  },
  professor: {
    id: "professor",
    name: "교수",
    archetype: "소서리스",
    look: "50대 · 은발 · 트위드 재킷 · 둥근 안경",
    pitch: "30년 강의 경력. 칠판 대신 산을 강의실로 삼아 원소를 다룬다.",
    trees: ["강의", "연구", "학사 관리"],
    resource: "집중력 (시간이 지나면 차오름)",
    appearance: base("s1", "#c9c6c0"),
    equipped: { ...none, shoes: "lowa_renegade:brown", pack: "pack15:#5a4632", top: "ib_200oasis:#e8e2cc", pants: "pants_basic:#5a5048", jacket: "arc_gamma:#7a5f40" },
    accessories: ["roundGlasses"],
    build: [0.98, 0.99],
    skillsFrom: "M3",
  },
  doctor: {
    id: "doctor",
    name: "의사",
    archetype: "팔라딘",
    look: "30대 · 흰 가운 · 청진기 · 의료 배낭",
    pitch: "응급실 12시간 근무 뒤에도 웃는다. 지키고, 치료하고, 버틴다.",
    trees: ["처치", "수술", "응급실"],
    resource: "침착함 (오라 유지)",
    appearance: base("s2"),
    equipped: { ...none, shoes: "sneakers:white", pack: "osprey_talon22:#c8372d", top: "top_tee:#9fc6d8", pants: "pants_basic:#9fc6d8", jacket: "pat_torrentshell:#f2f0ea" },
    accessories: ["stethoscope"],
    build: [1.0, 1.0],
    skillsFrom: "M3",
  },
  student: {
    id: "student",
    name: "학생",
    archetype: "어쌔신",
    look: "10대 후반 · 체육복 · 운동화 · 가벼운 체격",
    pitch: "체육 시간의 에이스. 빠르고, 날렵하고, 친구를 부른다.",
    trees: ["태권도", "체육 대회", "단짝 친구"],
    resource: "기합 (연타로 모음)",
    appearance: base("s2", "#1e1a18"),
    equipped: { ...none, shoes: "hoka_speedgoat:sky", pack: "pack15:navy", top: "top_tee:white", pants: "pants_basic:#24345a", jacket: "pat_houdini:#24345a" },
    accessories: [],
    build: [0.93, 0.97],
    skillsFrom: "M3",
  },
  guide: {
    id: "guide",
    name: "가이드",
    archetype: "드루이드",
    look: "40대 · 햇볕에 그을린 얼굴 · 챙 넓은 모자 + 스카프 · 큰 배낭",
    pitch: "세계의 산길을 걸어 온 길잡이. 산의 날씨와 동물이 그의 편이다.",
    trees: ["교감", "산의 날씨", "길잡이"],
    resource: "산의 기운",
    hidden: true,
    appearance: base("s3"),
    equipped: { ...none, shoes: "lowa_renegade:brown", pack: "osprey_stratos34:#4a5a3a", top: "pat_capilene:forest", pants: "fjr_vidda:khaki", jacket: "jacket_none:gray", hat: "col_booney:sand", poles: "bd_trailback:gray" },
    accessories: ["scarf"],
    build: [1.02, 1.0],
    skillsFrom: "M4",
  },
};

export const CLASS_ORDER: ClassId[] = ["office", "professor", "doctor", "student", "guide"];

/** 캐릭터 이름 규칙 (디아블로처럼 2~12자, 한글·영문·숫자) */
export function nameError(n: string): string | null {
  const t = n.trim();
  if (t.length < 2 || t.length > 12) return "이름은 2~12자로 정해 주세요";
  if (!/^[0-9A-Za-z가-힣]+$/.test(t)) return "이름은 한글·영문·숫자만 쓸 수 있습니다 (띄어쓰기 없이)";
  return null;
}
