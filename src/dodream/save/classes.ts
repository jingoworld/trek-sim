import type { Appearance } from "../../game/appearance";
import type { Slot } from "../../game/catalog";

/**
 * 직업 6종 — 외형은 직업마다 고정 (디아블로처럼 꾸미기 없음, 기획서 4절)
 * 몸·옷은 본편 캐릭터 엔진(장비 조합)으로, 직업 상징 소품(와이셔츠 깃·넥타이 머리띠·둥근 안경·청진기·스카프·승무원 모자)만 두드림이 따로 붙임.
 * 색 "#rrggbb" 는 상점에 없는 색 (gear.ts parseRef). 배낭은 가이드만 (그 밖은 "pack_none").
 * 스킬·자원·각성 클래스는 skills/ (CLASS_SKILLS).
 */
export type ClassId = "office" | "professor" | "doctor" | "student" | "stewardess" | "guide";

export type Accessory = "tieBand" | "dressShirt" | "roundGlasses" | "stethoscope" | "scarf" | "stewScarf" | "stewCap" | "hairBun" | "hairPin";

export interface ClassDef {
  id: ClassId;
  name: string;
  /** 디아블로 2 원형 */
  archetype: string;
  /** 고정 외형 설명 */
  look: string;
  /** 한 줄 소개 */
  pitch: string;
  hidden?: boolean;
  appearance: Appearance;
  equipped: Record<Slot, string>;
  accessories: Accessory[];
  /** 체격 (가로, 세로) 배율 — 본편 엔진은 체형 하나라 두드림에서 살짝 늘이고 줄임 */
  build: [number, number];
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
  pack: "pack_none:gray",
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
    look: "30대 · 다부진 체격 · 단추 두 개 푼 와이셔츠 · 넥타이를 머리띠처럼",
    pitch: "야근과 회식으로 단련된 몸. 노트북 가방 하나로 산길을 뚫는다.",
    appearance: base("s2"),
    equipped: { ...none, shoes: "sneakers:#2a2c30", top: "ib_200oasis:#f4f2ec", pants: "pants_basic:#33363d" },
    accessories: ["dressShirt", "tieBand"],
    build: [1.07, 1.0],
  },
  professor: {
    id: "professor",
    name: "교수",
    archetype: "소서리스",
    look: "50대 · 은발 · 트위드 재킷 · 둥근 안경",
    pitch: "30년 강의 경력. 칠판 대신 산을 강의실로 삼아 원소를 다룬다.",
    appearance: base("s1", "#c9c6c0"),
    equipped: { ...none, shoes: "lowa_renegade:brown", top: "ib_200oasis:#e8e2cc", pants: "pants_basic:#5a5048", jacket: "arc_gamma:#7a5f40" },
    accessories: ["roundGlasses"],
    build: [0.98, 0.99],
  },
  doctor: {
    id: "doctor",
    name: "의사",
    archetype: "팔라딘",
    look: "30대 · 흰 가운 · 청진기 · 왕진 가방",
    pitch: "응급실 12시간 근무 뒤에도 웃는다. 지키고, 치료하고, 버틴다.",
    appearance: base("s2"),
    equipped: { ...none, shoes: "sneakers:white", top: "top_tee:#9fc6d8", pants: "pants_basic:#9fc6d8", jacket: "pat_torrentshell:#f2f0ea" },
    accessories: ["stethoscope"],
    build: [1.0, 1.0],
  },
  student: {
    id: "student",
    name: "학생",
    archetype: "어쌔신",
    look: "10대 후반 · 체육복 · 운동화 · 가벼운 체격",
    pitch: "체육 시간의 에이스. 빠르고, 날렵하고, 친구를 부른다.",
    appearance: base("s2", "#1e1a18"),
    equipped: { ...none, shoes: "hoka_speedgoat:sky", top: "top_tee:white", pants: "pants_basic:#24345a", jacket: "pat_houdini:#24345a" },
    accessories: [],
    build: [0.93, 0.97],
  },
  stewardess: {
    id: "stewardess",
    name: "스튜어디스",
    archetype: "아마존",
    look: "20대 · 청자색(하늘빛) 승무원 유니폼 · 베이지 구두 · 청자색·베이지 목 스카프 · 쪽머리와 비녀 머리핀",
    pitch: "만 미터 상공의 비상 상황도 미소로 정리한다. 멀리서, 정확하게.",
    appearance: base("s1", "#2a1e18"),
    equipped: { ...none, shoes: "sneakers:#e8dcc0", top: "top_tee:#efe6d2", pants: "pants_basic:#86bccb", jacket: "arc_gamma:#86bccb" },
    accessories: ["stewScarf", "hairBun", "hairPin"],
    build: [0.94, 0.99],
  },
  guide: {
    id: "guide",
    name: "가이드",
    archetype: "드루이드",
    hidden: true,
    look: "40대 · 햇볕에 그을린 얼굴 · 챙 넓은 모자 + 스카프 · 큰 배낭",
    pitch: "세계의 산길을 걸어 온 길잡이. 산의 날씨와 동물이 그의 편이다.",
    appearance: base("s3"),
    equipped: { ...none, shoes: "lowa_renegade:brown", pack: "osprey_stratos34:#4a5a3a", top: "pat_capilene:forest", pants: "fjr_vidda:khaki", hat: "col_booney:sand", poles: "bd_trailback:gray" },
    accessories: ["scarf"],
    build: [1.02, 1.0],
  },
};

export const CLASS_ORDER: ClassId[] = ["office", "professor", "doctor", "student", "stewardess", "guide"];

/** 캐릭터 이름 규칙 (디아블로처럼 2~12자, 한글·영문·숫자) */
export function nameError(n: string): string | null {
  const t = n.trim();
  if (t.length < 2 || t.length > 12) return "이름은 2~12자로 정해 주세요";
  if (!/^[0-9A-Za-z가-힣]+$/.test(t)) return "이름은 한글·영문·숫자만 쓸 수 있습니다 (띄어쓰기 없이)";
  return null;
}
