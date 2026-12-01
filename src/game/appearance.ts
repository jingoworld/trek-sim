// 캐릭터 기본 외형 (회원가입 후 만들기, 꾸미기에서 머리는 언제든 무료로 바꿀 수 있음)

export type Gender = "male" | "female";

/** 체형 (남녀 각 5가지): 보통 · 건장 · 뚱뚱 · 마름 · 왜소 */
export type BodyType = "normal" | "athletic" | "heavy" | "slim" | "small";
export const BODY_TYPES: Record<Gender, { id: BodyType; label: string }[]> = {
  male: [
    { id: "normal", label: "보통" },
    { id: "athletic", label: "건장" },
    { id: "heavy", label: "뚱뚱" },
    { id: "slim", label: "마름" },
    { id: "small", label: "왜소" },
  ],
  female: [
    { id: "normal", label: "보통" },
    { id: "athletic", label: "탄탄" },
    { id: "heavy", label: "통통" },
    { id: "slim", label: "마름" },
    { id: "small", label: "왜소" },
  ],
};

export interface Appearance {
  nickname: string;
  gender: Gender;
  skin: string; // SKINS id
  hair: string; // HAIR_STYLES id
  hairColor: string; // HAIR_COLORS id
  beard: boolean; // 남성만
  /** 체형 (예전 저장본에는 없음 → 보통) */
  body?: BodyType;
}

export const SKINS = [
  { id: "s1", label: "밝은", c: "#f4d8c2" },
  { id: "s2", label: "보통", c: "#e8bf9c" },
  { id: "s3", label: "구릿빛", c: "#c99573" },
  { id: "s4", label: "갈색", c: "#9a6a4a" },
  { id: "s5", label: "짙은", c: "#6b4430" },
];

export const HAIR_COLORS = [
  { id: "black", label: "검정", c: "#1e1a18" },
  { id: "darkbrown", label: "흑갈색", c: "#3b2a20" },
  { id: "brown", label: "갈색", c: "#6b4a30" },
  { id: "blonde", label: "금발", c: "#c9a45a" },
  { id: "red", label: "적갈색", c: "#8a3a22" },
  { id: "gray", label: "회색", c: "#9a9a98" },
];

/** 머리 모양: male·female 각각 */
export const HAIR_STYLES: Record<Gender, { id: string; label: string }[]> = {
  male: [
    { id: "short", label: "짧은 머리" },
    { id: "crew", label: "스포츠" },
    { id: "curly", label: "곱슬" },
    { id: "side", label: "옆 가르마" },
    { id: "bald", label: "삭발" },
  ],
  female: [
    { id: "ponytail", label: "포니테일" },
    { id: "bob", label: "단발" },
    { id: "long", label: "긴 머리" },
    { id: "bun", label: "올림머리" },
    { id: "braid", label: "땋은 머리" },
  ],
};

/** 머리 모양 전체 (성별 고르기 없이 한 목록, v2.6) */
export const ALL_HAIR_STYLES = [...HAIR_STYLES.male, ...HAIR_STYLES.female];

export const defaultAppearance = (gender: Gender = "male", nickname = ""): Appearance => ({
  nickname,
  gender,
  skin: "s2",
  hair: HAIR_STYLES[gender][0].id,
  hairColor: "black",
  beard: false,
  body: "normal",
});

export const skinHex = (id: string) => (SKINS.find((s) => s.id === id) ?? SKINS[1]).c;
export const hairHex = (id: string) => (HAIR_COLORS.find((s) => s.id === id) ?? HAIR_COLORS[0]).c;

/** 닉네임 규칙: 2~12자, 한글·영문·숫자·_ */
export const nicknameError = (n: string) =>
  n.trim().length < 2 || n.trim().length > 12 ? "닉네임은 2~12자로 정해 주세요" : /^[0-9A-Za-z가-힣_ ]+$/.test(n.trim()) ? null : "닉네임은 한글·영문·숫자·_ 만 쓸 수 있습니다";
