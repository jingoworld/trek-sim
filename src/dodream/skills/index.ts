/**
 * 스킬트리 규칙 (디아블로 2 식) — 순수 계산
 * - 스킬 포인트: 레벨업마다 1 + 4레벨마다 1 더 (30레벨 = 36점) = 기본 트리 7개 + 각성 트리 5개를 모두 3단계로 올리는 만큼.
 *   남는 포인트도, 쓸데없는 세 번째 트리도 없음 — 각성 전엔 기본 트리에 먼저 투자, 각성 뒤 각성 트리를 채움
 * - 배우기 조건: 요구 레벨(트리의 단), 하위 스킬 1단계 이상, 각성 트리는 각성 클래스를 고른 뒤 그 트리만
 * - 강화: 각 스킬 3단계까지. 단계마다 피해 ×1 / ×1.4 / ×1.9 + 스킬별 덮어쓰기 값 + 이펙트 추가
 */
import type { ClassId } from "../save/classes";
import type { ClassSkills, Effect, Mods, SkillDef } from "./types";
import { OFFICE } from "./classes/office";
import { PROFESSOR } from "./classes/professor";
import { DOCTOR } from "./classes/doctor";
import { STUDENT } from "./classes/student";
import { SOLDIER } from "./classes/soldier";
import { GUIDE } from "./classes/guide";

export * from "./types";

/** 테스트 중: 모든 캐릭터를 만렙으로 (스킬 포인트·각성 모두 바로 시험). 정식 공개 때 false */
export const TEST_MODE = true;

export const MAX_LEVEL = 30;
export const MAX_RANK = 3;
export const AWAKEN_LEVEL = 15;
export const RANK_MUL = [0, 1, 1.4, 1.9];
/** 레벨당 기본 공격·스킬 피해 +4% */
export const LEVEL_DMG = 0.04;

export const CLASS_SKILLS: Record<ClassId, ClassSkills> = {
  office: OFFICE,
  professor: PROFESSOR,
  doctor: DOCTOR,
  student: STUDENT,
  soldier: SOLDIER,
  guide: GUIDE,
};

const BY_ID: Record<string, Record<string, SkillDef>> = {};
for (const [cls, cs] of Object.entries(CLASS_SKILLS)) BY_ID[cls] = Object.fromEntries(cs.skills.map((s) => [s.id, s]));

export const skillOf = (cls: ClassId, id: string | null | undefined): SkillDef | undefined => (id ? BY_ID[cls]?.[id] : undefined);

/** 캐릭터 스킬 구성 (저장됨) */
export interface Build {
  /** 고른 각성 트리 id (없으면 null) */
  awakening: string | null;
  /** 스킬별 단계 (0~3) */
  ranks: Record<string, number>;
  /** 단축 칸: [우클릭, 1, 2, 3, 4] */
  bar: (string | null)[];
}

export const BAR_KEYS = ["우클릭", "1", "2", "3", "4"] as const;

export function emptyBuild(): Build {
  return { awakening: null, ranks: {}, bar: [null, null, null, null, null] };
}

export const pointsTotal = (level: number) => Math.max(0, level - 1) + Math.floor(level / 4);
export const pointsSpent = (b: Build) => Object.values(b.ranks).reduce((a, r) => a + r, 0);
export const pointsLeft = (b: Build, level: number) => pointsTotal(level) - pointsSpent(b);
export const rankOf = (b: Build, id: string) => b.ranks[id] ?? 0;

export function treeOf(cls: ClassId, id: string) {
  return CLASS_SKILLS[cls].trees.find((t) => t.id === id)!;
}
export function reqLevel(s: SkillDef) {
  return treeOf(s.cls, s.tree).tiers[s.row];
}

/** 배우기·강화할 수 있는지 (안 되면 이유) */
export function canLearn(cls: ClassId, b: Build, level: number, id: string): { ok: boolean; why?: string } {
  const s = skillOf(cls, id);
  if (!s) return { ok: false, why: "없는 스킬" };
  const r = rankOf(b, id);
  if (r >= MAX_RANK) return { ok: false, why: "최고 단계" };
  if (pointsLeft(b, level) <= 0) return { ok: false, why: "스킬 포인트가 없습니다" };
  const t = treeOf(cls, s.tree);
  if (t.awakening && b.awakening !== t.id) return { ok: false, why: b.awakening ? "다른 각성 클래스의 스킬" : `레벨 ${AWAKEN_LEVEL}에 각성 클래스를 고르면 열림` };
  const need = reqLevel(s);
  if (level < need) return { ok: false, why: `레벨 ${need} 필요` };
  if (r === 0 && s.pre?.length && !s.pre.some((p) => rankOf(b, p) > 0)) {
    const names = s.pre.map((p) => skillOf(cls, p)?.name).join(" 또는 ");
    return { ok: false, why: `먼저 배울 스킬: ${names}` };
  }
  return { ok: true };
}

/** 스킬 단계를 1 올림 (되면 true) */
export function learn(cls: ClassId, b: Build, level: number, id: string) {
  if (!canLearn(cls, b, level, id).ok) return false;
  b.ranks[id] = rankOf(b, id) + 1;
  // 처음 배운 액티브는 빈 단축 칸에 자동으로
  const s = skillOf(cls, id)!;
  if (b.ranks[id] === 1 && s.kind === "active" && !b.bar.includes(id)) {
    const i = b.bar.indexOf(null);
    if (i >= 0) b.bar[i] = id;
  }
  return true;
}

/** 각성 클래스 고르기 (레벨 15 이상, 한 번만 — 테스트 중엔 초기화로 바꿀 수 있음) */
export function awaken(cls: ClassId, b: Build, level: number, treeId: string) {
  const t = treeOf(cls, treeId);
  if (!t?.awakening || b.awakening || level < AWAKEN_LEVEL) return false;
  b.awakening = treeId;
  return true;
}

/** 스킬 초기화 (모든 포인트 돌려받음) */
export function resetBuild(b: Build, keepAwakening: boolean) {
  b.ranks = {};
  b.bar = [null, null, null, null, null];
  if (!keepAwakening) b.awakening = null;
}

type EffectPatch = Partial<Effect> & { cost?: number; cd?: number; mods?: Mods };

/** 단계를 반영한 효과·비용·재사용 대기 */
export function atRank(s: SkillDef, rank: number): { effect: Effect; cost: number; cd: number } {
  let effect = { ...s.effect } as Effect & { mods?: Mods };
  let cost = s.cost ?? 0;
  let cd = s.cd ?? 0;
  for (let r = 2; r <= rank; r++) {
    const p = s.up?.[r - 2] as EffectPatch | undefined;
    if (!p) continue;
    const { cost: c2, cd: d2, mods, ...rest } = p;
    effect = { ...effect, ...rest } as typeof effect;
    if (mods && "mods" in effect) effect.mods = { ...effect.mods, ...mods };
    if (c2 !== undefined) cost = c2;
    if (d2 !== undefined) cd = d2;
  }
  return { effect, cost, cd };
}

/** 피해 배율: 단계 × 시너지 (다른 스킬 단계당 +%) */
export function skillDmgMul(cls: ClassId, b: Build, s: SkillDef) {
  const r = rankOf(b, s.id);
  let syn = 0;
  for (const x of s.syn ?? []) syn += (x.pct / 100) * rankOf(b, x.from);
  void cls;
  return RANK_MUL[Math.max(1, r)] * (1 + syn);
}

export function addMods(a: Mods, m: Mods | undefined): Mods {
  if (!m) return a;
  const out: Mods = { ...a };
  for (const k of Object.keys(m) as (keyof Mods)[]) out[k] = (out[k] ?? 0) + (m[k] ?? 0);
  return out;
}

/** 배운 패시브의 능력치 합 */
export function passiveMods(cls: ClassId, b: Build): Mods {
  let m: Mods = {};
  for (const [id, r] of Object.entries(b.ranks)) {
    const s = skillOf(cls, id);
    if (!s || s.kind !== "passive" || r <= 0) continue;
    const e = atRank(s, r).effect;
    if (e.t === "passive") m = addMods(m, e.mods);
  }
  return m;
}

/** 처음 만든 캐릭터 구성: 테스트 중에는 포인트를 그대로 두고, 기본 트리 첫 스킬만 배워 칸에 넣어 둠 */
export function starterBuild(cls: ClassId): Build {
  const b = emptyBuild();
  const cs = CLASS_SKILLS[cls];
  for (const t of cs.trees.filter((t) => !t.awakening)) {
    const first = cs.skills.find((s) => s.tree === t.id && s.row === 0 && s.kind === "active");
    if (first) {
      b.ranks[first.id] = 1;
      b.bar[b.bar.indexOf(null)] = first.id;
    }
  }
  return b;
}

/** 저장된 구성 정리 (없어진 스킬·다른 직업 스킬 제거) */
export function sanitizeBuild(cls: ClassId, raw: Partial<Build> | undefined): Build {
  if (!raw || !raw.ranks) return starterBuild(cls);
  const b = emptyBuild();
  b.awakening = raw.awakening && treeOf(cls, raw.awakening)?.awakening ? raw.awakening : null;
  for (const [id, r] of Object.entries(raw.ranks)) if (skillOf(cls, id) && r > 0) b.ranks[id] = Math.min(MAX_RANK, Math.floor(r));
  (raw.bar ?? []).slice(0, 5).forEach((id, i) => {
    const s = skillOf(cls, id);
    b.bar[i] = s && s.kind === "active" && rankOf(b, s.id) > 0 ? s.id : null;
  });
  return b;
}
