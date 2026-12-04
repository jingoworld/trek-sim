/**
 * 회사원 스킬 (디아블로 바바리안식, 이름·연출은 자체 제작).
 * 자원 '열정' (바바리안의 분노처럼): 기본 공격으로 모으고, 강한 스킬에 쓴다. 싸움에서 벗어나면 서서히 식음.
 * 스킬은 레벨이 오르면 열림 (스킬 포인트·스킬트리는 M2).
 *
 * 조작 (디아블로식): 좌클릭 = 기본 공격, 우클릭 = 결재 도장, 1~4 = 나머지 (마우스 커서 쪽으로)
 */
export type SkillId = "bash" | "stamp" | "leap" | "shout" | "whirl";

export interface SkillDef {
  id: SkillId;
  name: string;
  icon: string;
  desc: string;
  level: number; // 열리는 레벨
  cost: number; // 열정 (회오리는 초당)
  gain?: number; // 기본 공격 적중 시 얻는 열정
  cd: number; // 재사용 대기 (s)
  dur: number; // 동작 시간 (s)
  hitAt?: number; // 맞히는 순간 (s)
  range?: number; // 몸 앞 거리 / 반경 (m)
  arcDeg?: number; // 앞쪽 부채꼴 반각
  dmg?: [number, number];
  stun?: number; // 기절 (s)
}

export const SKILLS: Record<SkillId, SkillDef> = {
  bash: {
    id: "bash",
    name: "가방 휘두르기",
    icon: "💼",
    desc: "노트북 가방으로 앞을 후려침. 맞히면 열정 +8",
    level: 1,
    cost: 0,
    gain: 8,
    cd: 0,
    dur: 0.62,
    hitAt: 0.3,
    range: 1.75,
    arcDeg: 65,
    dmg: [9, 13],
  },
  stamp: {
    id: "stamp",
    name: "결재 도장 쾅",
    icon: "㊞",
    desc: "열정 30. 커다란 결재 도장을 내려찍어 앞쪽 적에게 큰 피해와 기절",
    level: 1,
    cost: 30,
    cd: 0,
    dur: 0.78,
    hitAt: 0.45,
    range: 3.2,
    arcDeg: 55,
    dmg: [30, 42],
    stun: 0.7,
  },
  leap: {
    id: "leap",
    name: "출근길 점프",
    icon: "🏃",
    desc: "커서 쪽으로 최대 13 m 뛰어올라 착지 둘레 적에게 피해와 기절. 먼 길을 빨리 가는 데도 좋음",
    level: 2,
    cost: 0,
    cd: 6,
    dur: 0.62,
    hitAt: 0.62,
    range: 3,
    dmg: [14, 20],
    stun: 1.0,
  },
  shout: {
    id: "shout",
    name: "회식 함성 '건배!'",
    icon: "🍻",
    desc: "8초 동안 주는 피해 +40%, 체력 15% 회복, 열정 +25",
    level: 3,
    cost: 0,
    cd: 18,
    dur: 0.7,
    hitAt: 0.3,
  },
  whirl: {
    id: "whirl",
    name: "야근 회오리",
    icon: "🌀",
    desc: "누르고 있는 동안 열정 초당 14. 빙글빙글 돌며 커서 쪽으로 움직이고 둘레 적을 계속 때림",
    level: 4,
    cost: 14,
    cd: 0,
    dur: 0,
    range: 2.3,
    dmg: [5, 8],
  },
};

/** 화면 단축 슬롯 (디아블로 4 처럼 좌·우 클릭 + 1~4) */
export const SLOTS: { key: string; skill: SkillId | null }[] = [
  { key: "좌클릭", skill: "bash" },
  { key: "우클릭", skill: "stamp" },
  { key: "1", skill: "leap" },
  { key: "2", skill: "shout" },
  { key: "3", skill: "whirl" },
  { key: "4", skill: null },
];

export const LEAP_MAX = 13;
export const WHIRL_TICK = 0.25;
export const WHIRL_SPEED = 0.55; // 달리기 속도 대비
export const SHOUT_BUFF = 8;
export const SHOUT_MUL = 1.4;
export const FURY_MAX = 100;
export const FURY_DECAY = 4; // 싸움에서 벗어난 뒤 초당
