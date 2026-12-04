// 레벨 보상(칭호·능력)과 지역 완주 도장. 기획 조정은 이 파일의 표만 바꾸면 된다 (v2.21, v2.37 레벨 200 기준으로 옮김)
import { COURSES, GEAR } from "./catalog";

/** 레벨 칭호 (그 레벨부터) */
export const TITLES: [number, string][] = [
  [1, "초보 하이커"],
  [8, "트레커"],
  [17, "고산 트레커"],
  [26, "산악인"],
  [34, "히말라야 트레커"],
  [43, "산악 가이드"],
  [52, "마스터 가이드"],
  [75, "산맥 순례자"],
  [100, "대륙 종주자"],
  [130, "세계 명산 탐험가"],
  [160, "전설의 가이드"],
  [200, "진고월드 그랜드마스터"],
];

export function titleOf(level: number) {
  let t = TITLES[0][1];
  for (const [lv, name] of TITLES) if (level >= lv) t = name;
  return t;
}

/** 레벨 능력 (그 레벨에서 새로 생김). 효과 계산은 profile.ts computeStats */
export const PERKS: Record<number, string> = {
  8: "자동 걷기 · 등산로 밖 비탈 28°까지",
  17: "고소 적응 Ⅰ — 해발 3,000 m 위 오르막에서 더 드는 체력이 절반으로 · 패러글라이딩(G) · 등산로 밖 비탈 32°까지",
  26: "등산로 밖 비탈 35°까지",
  34: "고소 적응 Ⅱ — 해발 3,000 m 위 오르막에서 더 드는 체력이 1/4 로 · 등산로 밖 비탈 38°까지",
  43: "등산로 밖 비탈 40°까지",
  50: "탈것 선물: 말 🐎 — 등산로를 걷기의 1.8배로 (T 키·탈것 버튼)",
  100: "탈것 선물: 아이벡스 — 걷기의 2배 · 바위 비탈 55°까지",
  150: "탈것 선물: 해태 — 걷기의 2.4배 · 지치지 않음",
  200: "탈것 선물: 독수리 — 하늘을 날아 이동 · 능력치 완성(속도 +20% · 최대 체력 +100, 이후 레벨업은 능력치가 조금씩만 오름)",
};

/** 이 레벨에 처음 열리는 것: 능력·칭호·코스·장비 */
export function unlocksAt(level: number): string[] {
  const out: string[] = [];
  if (PERKS[level]) out.push(`능력: ${PERKS[level]}`);
  const t = TITLES.find(([lv]) => lv === level);
  if (t && level > 1) out.push(`칭호: ${t[1]}`);
  const courses = COURSES.filter((c) => c.playable && c.level === level);
  if (courses.length) out.push(`코스 ${courses.length}개: ${courses.slice(0, 2).map((c) => c.name.split(":")[0]).join(", ")}${courses.length > 2 ? " 외" : ""}`);
  const gear = GEAR.filter((g) => g.level === level && g.cost > 0 && g.brand);
  if (gear.length) out.push(`장비 ${gear.length}개: ${gear.slice(0, 2).map((g) => `${g.brand} ${g.name}`).join(", ")}${gear.length > 2 ? " 외" : ""}`);
  return out;
}

/** 지금 레벨 다음으로 무언가가 열리는 레벨과 그 목록 (없으면 null) */
export function nextUnlock(level: number, max = 200): { level: number; items: string[] } | null {
  for (let L = level + 1; L <= max; L++) {
    const items = unlocksAt(L);
    if (items.length) return { level: L, items };
  }
  return null;
}

// ---------- 지역 완주 도장 ----------
export interface Stamp {
  id: string;
  name: string;
  region: string;
  /** 모두 완주해야 받는 코스 (같은 길을 다른 코스로 대신할 수 있으면 [a, b] 중 하나) */
  courses: (string | string[])[];
  color: string;
  xp: number;
  pt: number;
}

export const STAMPS: Stamp[] = [
  { id: "trecime", name: "트레치메 일주", region: "돌로미티", courses: ["trecime"], color: "#c8372d", xp: 150, pt: 60 },
  { id: "paterno", name: "파테르노 비아페라타", region: "돌로미티", courses: ["paterno"], color: "#8b3a2f", xp: 250, pt: 100 },
  { id: "fitzroy", name: "피츠로이 · 세로토레", region: "파타고니아", courses: ["fitzroy", "torre"], color: "#3d6fa0", xp: 300, pt: 120 },
  { id: "milford", name: "밀포드 트랙 완주", region: "피오르드랜드", courses: ["milford1", "milford2", "milford3", "milford4"], color: "#2f6b45", xp: 600, pt: 250 },
  { id: "routeburn", name: "루트번 트랙 완주", region: "피오르드랜드", courses: ["routeburn1", "routeburn2", "routeburn3"], color: "#4f7f5a", xp: 450, pt: 180 },
  { id: "poonhill", name: "푼힐 일출", region: "안나푸르나", courses: ["abc1", "abc2", "poonhill"], color: "#d9822b", xp: 300, pt: 120 },
  { id: "abc", name: "안나푸르나 베이스캠프", region: "안나푸르나", courses: ["abc4", "abc5", "abc6", "abc7", "abc8"], color: "#b5532a", xp: 800, pt: 320 },
  { id: "ebc", name: "에베레스트 베이스캠프", region: "에베레스트", courses: ["ebc1", "ebc2", "ebc4", "ebc5", "ebc7", "ebc8"], color: "#33507a", xp: 1000, pt: 400 },
  { id: "kalapatthar", name: "칼라파타르 일출", region: "에베레스트", courses: ["ebc9"], color: "#5a3f7a", xp: 300, pt: 120 },
  { id: "lenin", name: "레닌봉 트래블러스 패스", region: "알라이", courses: [["lenintrav", "tulpartrav"]], color: "#9a5b3e", xp: 300, pt: 120 },
  { id: "alairound", name: "알라이 라운드", region: "알라이", courses: ["alai1", "alai2", "alai3", "alai4"], color: "#7a6a3a", xp: 600, pt: 250 },
  { id: "inca", name: "잉카 트레일 (클래식 4일)", region: "페루", courses: ["inca1", "inca2", "inca3", "inca4"], color: "#a0762a", xp: 600, pt: 250 },
  {
    id: "tmb",
    name: "투르 드 몽블랑 완주",
    region: "TMB",
    courses: ["tmb1", "tmb2", "tmb3", "tmb4", "tmb5", "tmb6", "tmb7", ["tmb8", "tmb8a"], "tmb9", "tmb10", "tmb11"],
    color: "#2b5f8a",
    xp: 1500,
    pt: 600,
  },
  {
    id: "hauteroute",
    name: "오트 루트 완주",
    region: "오트 루트",
    courses: ["hr01", "hr02", "hr03", "hr04", "hr05", "hr06", "hr07", "hr08", "hr09", "hr10", "hr11", "hr12", "hr13", "hr14"],
    color: "#6a2f2f",
    xp: 2000,
    pt: 800,
  },
  { id: "bukhansan", name: "북한산 백운대", region: "북한산", courses: [["baegundae", "uidong", "bukhansanseong"]], color: "#b4532e", xp: 200, pt: 80 },
  { id: "dobongsan", name: "도봉산 신선대", region: "북한산", courses: ["sinseondae"], color: "#8a5a3a", xp: 150, pt: 60 },
  { id: "seorak", name: "설악산 대청봉", region: "설악산", courses: [["osaek", "hangyeryeong"]], color: "#9a3b2e", xp: 300, pt: 120 },
  { id: "halla", name: "한라산 백록담", region: "한라산", courses: [["seongpanak", "gwaneumsa"]], color: "#3c5a4a", xp: 350, pt: 140 },
  { id: "jiri", name: "지리산 천왕봉", region: "지리산", courses: [["jungsanri", "baekmudong"]], color: "#4d4a7a", xp: 350, pt: 140 },
];

const doneOf = (completed: Record<string, { count: number }>, c: string | string[]) =>
  (Array.isArray(c) ? c : [c]).some((id) => (completed[id]?.count ?? 0) > 0);

/** 도장 진행: 완주한 코스 수 / 전체 */
export function stampProgress(s: Stamp, completed: Record<string, { count: number }>) {
  const done = s.courses.filter((c) => doneOf(completed, c)).length;
  return { done, total: s.courses.length, earned: done === s.courses.length };
}

/** 이 완주 기록으로 새로 받은 도장 (before → after) */
export function newStamps(before: Record<string, { count: number }>, after: Record<string, { count: number }>) {
  return STAMPS.filter((s) => !stampProgress(s, before).earned && stampProgress(s, after).earned);
}
