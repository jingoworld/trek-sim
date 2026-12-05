/**
 * 코스 상태 한곳에서 (v2.51, 진우님 '다녀온 코스인지 구별이 안 됨 · 지구본에서 내 레벨에 갈 수 있는 코스를 알 수 없음'):
 * 내 레벨·장비로 갈 수 있는지(open) · 다녀왔는지(done: 완주 횟수·최고 기록) · 정상부 추위와 지금 옷으로 괜찮은지(cold).
 * 지구본 지역 카드·지역 칩·지도 점, 코스 선택 창이 모두 이것을 씀.
 */
import { REGION_CONFIGS } from "../lookdev/region";
import { COURSES, coursesIn, type Course, type Tag } from "./catalog";
import { airTemp, CLIMATE, clothingWarmth, courseCold, feelsLike } from "./climate";
import { computeStats, courseLock, levelFromXp, useProfile } from "./profile";

export interface CourseCtx {
  level: number;
  tags: Set<Tag>;
  completed: Record<string, { count: number; best: number }>;
  warmth: number;
}

/** 지금 프로필로 판단 기준 만들기 (훅: 레벨·장비·완주 기록이 바뀌면 다시 그림) */
export function useCourseCtx(): CourseCtx {
  const xp = useProfile((s) => s.xp);
  const equipped = useProfile((s) => s.equipped);
  const mastery = useProfile((s) => s.mastery);
  const completed = useProfile((s) => s.completed);
  const level = levelFromXp(xp);
  return { level, tags: computeStats(level, equipped, mastery).tags, completed, warmth: clothingWarmth(equipped) };
}

export function courseState(c: Course, ctx: CourseCtx) {
  const lock = courseLock(c, ctx.level, ctx.tags);
  const rc = REGION_CONFIGS[c.regionId as keyof typeof REGION_CONFIGS];
  const cold = c.alt && rc ? courseCold(c.regionId, c.alt, rc.shader.treeLine, rc.wind ?? 3) : null;
  return {
    lock,
    open: c.playable && lock.ok,
    done: ctx.completed[c.id] ?? null,
    cold,
    /** 지금 옷으로 정상부 새벽에도 저체온 위험이 없는가 */
    warmOk: !cold || ctx.warmth >= cold.need,
  };
}

/** 지역(또는 산) 하나의 요약: 걸을 수 있는 코스 수 · 내가 갈 수 있는 수 · 다녀온 수 */
export function regionSummary(regionId: string, ctx: CourseCtx) {
  const list = coursesIn(regionId).filter((c) => c.playable);
  let open = 0;
  let done = 0;
  for (const c of list) {
    if (courseLock(c, ctx.level, ctx.tags).ok) open++;
    if (ctx.completed[c.id]) done++;
  }
  return { total: list.length, open, done };
}

/** 다음에 열리는 코스 (레벨이 가장 낮은 잠긴 코스들) */
export function nextCourses(ctx: CourseCtx, n = 3) {
  return COURSES.filter((c) => c.playable && c.level > ctx.level)
    .sort((a, b) => a.level - b.level)
    .slice(0, n);
}

/** 보행 시간(초) → "2시간 35분" */
export function fmtHM(sec: number) {
  const m = Math.round(sec / 60);
  const h = Math.floor(m / 60);
  return h ? `${h}시간 ${m % 60}분` : `${m}분`;
}

/**
 * 지역 현지 기온 (v2.53): 기준 관측소(마을) 새벽·한낮 기온과, 이 지역에서 걸을 수 있는 코스 가운데 가장 높은 곳
 * (courseId 를 주면 그 코스 정상부)의 새벽(5시)·한낮(14시) 기온·바람 체감
 */
export function regionWeather(regionId: string, courseId?: string) {
  const cl = CLIMATE[regionId];
  const rc = REGION_CONFIGS[regionId as keyof typeof REGION_CONFIGS];
  if (!cl || !rc) return null;
  const list = coursesIn(regionId).filter((c) => c.playable && c.alt);
  const course = (courseId && list.find((c) => c.id === courseId)) || list.reduce<Course | null>((a, c) => (!a || (c.alt ?? 0) > (a.alt ?? 0) ? c : a), null);
  const alt = course?.alt ?? cl.refAlt;
  const wind = rc.wind ?? 3;
  const tl = rc.shader.treeLine;
  const at = (a: number, h: number) => ({ t: airTemp(regionId, a, h), feel: feelsLike(airTemp(regionId, a, h), wind, a, tl) });
  return {
    ref: cl.ref,
    refAlt: cl.refAlt,
    town: { dawn: at(cl.refAlt, 5), noon: at(cl.refAlt, 14) },
    peak: { name: course?.name ?? "", alt, dawn: at(alt, 5), noon: at(alt, 14) },
  };
}
