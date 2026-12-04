// 캐릭터 기본 외형 (회원가입 후 만들기). 머리 모양·색은 고르지 않음 — 모두 같은 짧은 머리 (v2.30 진우님 결정)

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
  hair: string; // 예전 저장본 호환용 (v2.30 부터 무시, FIXED_HAIR)
  hairColor: string; // 예전 저장본 호환용 (v2.30 부터 무시, FIXED_HAIR)
  beard: boolean; // 남성만
  /** 체형 (예전 저장본에는 없음 → 보통) */
  body?: BodyType;
  /** 머리색 직접 지정 (#hex) — 두드림 온라인 직업 고정 외형용. 본편은 쓰지 않음(FIXED_HAIR) */
  hairOverride?: string;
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

/** 모두 같은 머리 (v2.30): 고르는 기능을 없애고 짧은 머리·흑갈색 하나로 — 머리 대신 모자·세트 의상으로 꾸밈 */
export const FIXED_HAIR = { style: "short", color: "darkbrown" } as const;

export const defaultAppearance = (gender: Gender = "male", nickname = ""): Appearance => ({
  nickname,
  gender,
  skin: "s2",
  hair: FIXED_HAIR.style,
  hairColor: FIXED_HAIR.color,
  beard: false,
  body: "normal",
});

export const skinHex = (id: string) => (SKINS.find((s) => s.id === id) ?? SKINS[1]).c;
export const hairHex = (id: string) => (HAIR_COLORS.find((s) => s.id === id) ?? HAIR_COLORS[0]).c;

/** 닉네임 규칙: 2~12자, 한글·영문·숫자·_ */
export const nicknameError = (n: string) =>
  n.trim().length < 2 || n.trim().length > 12 ? "닉네임은 2~12자로 정해 주세요" : /^[0-9A-Za-z가-힣_ ]+$/.test(n.trim()) ? null : "닉네임은 한글·영문·숫자·_ 만 쓸 수 있습니다";
