/** 스킬·아이템 수치를 사람이 읽는 글로 (스킬창·인벤토리 설명) */
import { atRank, RANK_MUL, type Effect, type Mods, type SkillDef } from "../skills";

const MOD_LABEL: Record<keyof Mods, (v: number) => string> = {
  dmgPct: (v) => `주는 피해 +${v}%`,
  hpPct: (v) => `최대 체력 +${v}%`,
  armor: (v) => `방어 +${v}`,
  speedPct: (v) => `이동 속도 +${v}%`,
  hastePct: (v) => `동작 속도 +${v}%`,
  critPct: (v) => `치명타 확률 +${v}%`,
  costPct: (v) => `자원 소모 -${v}%`,
  cdPct: (v) => `재사용 대기 -${v}%`,
  resRegenPct: (v) => `자원 회복 +${v}%`,
  lifeSteal: (v) => `피해의 ${v}% 체력 흡수`,
  regen: (v) => `초당 체력 +${v}`,
};

export function modLines(m: Mods | undefined): string[] {
  if (!m) return [];
  return (Object.keys(m) as (keyof Mods)[]).filter((k) => m[k]).map((k) => MOD_LABEL[k](m[k]!));
}

const dmgText = (d: [number, number], mul: number) => `${Math.round(d[0] * mul)}~${Math.round(d[1] * mul)}`;

/** 효과 수치 (피해는 단계 배율 반영) */
export function effectLines(e: Effect, mul = 1): string[] {
  const L: string[] = [];
  const st = e as { stun?: number; slow?: number; slowDur?: number; dot?: number; dotDur?: number; knock?: number };
  switch (e.t) {
    case "melee":
      L.push(`피해 ${dmgText(e.dmg, mul)}${e.hits && e.hits > 1 ? ` × ${e.hits}번` : ""}`, `거리 ${e.range} m · 폭 ${e.arc * 2}°`);
      break;
    case "projectile":
      L.push(`피해 ${dmgText(e.dmg, mul)}${e.count && e.count > 1 ? ` · ${e.count}개` : ""}`, `사거리 ${e.range} m`);
      if (e.pierce) L.push(e.pierce >= 99 ? "모든 적 관통" : `${e.pierce}마리 관통`);
      if (e.explode) L.push(`맞으면 반경 ${e.explode} m 폭발`);
      break;
    case "area":
      L.push(`피해 ${dmgText(e.dmg, mul)}`, `${e.at === "self" ? "내 둘레" : `최대 ${e.range ?? 12} m 앞`} 반경 ${e.radius} m`);
      if (e.delay) L.push(`${e.delay}초 뒤 떨어짐`);
      break;
    case "zone":
      L.push(`${e.tick}초마다 피해 ${dmgText(e.dmg, mul)}`, `반경 ${e.radius} m · ${e.dur}초 동안`);
      if (e.heal) L.push(`안에 있으면 ${e.tick}초마다 체력 ${Math.round(e.heal * 100)}% 회복`);
      break;
    case "leap":
      L.push(`최대 ${e.max} m 점프`, `착지 피해 ${dmgText(e.dmg, mul)} · 반경 ${e.radius} m`);
      break;
    case "dash":
      L.push(`최대 ${e.max} m 돌진${e.twice ? " 후 되돌아옴" : ""}`, `피해 ${dmgText(e.dmg, mul)}`);
      break;
    case "chain":
      L.push(`피해 ${dmgText(e.dmg, mul)}`, `${e.jumps}번 옮겨 붙음 (${e.jumpRange} m)`);
      break;
    case "channel":
      L.push(`누르고 있는 동안 ${e.tick}초마다 피해 ${dmgText(e.dmg, mul)}`, `반경 ${e.radius} m · 이동 ${Math.round(e.move * 100)}%`);
      break;
    case "summon":
      L.push(`${e.count}명 · ${e.dur}초`, `공격 ${dmgText(e.dmg, mul)}${e.ranged ? " (원거리)" : ""}`);
      break;
    case "buff":
      L.push(`${e.dur}초 동안`, ...modLines(e.mods));
      if (e.heal) L.push(`체력 ${Math.round(e.heal * 100)}% 회복`);
      if (e.res) L.push(`자원 +${e.res}`);
      break;
    case "heal":
      L.push(`체력 ${Math.round(e.pct * 100)}% 회복`);
      if (e.hot) L.push(`${e.dur ?? 5}초 동안 초당 ${Math.round(e.hot * 100)}%`);
      if (e.res) L.push(`자원 +${e.res}`);
      break;
    case "passive":
      L.push(...modLines(e.mods));
      break;
  }
  if (st.stun) L.push(`기절 ${st.stun}초`);
  if (st.slow) L.push(`${Math.round(st.slow * 100)}% 느려짐 ${st.slowDur ?? 2}초`);
  if (st.dot) L.push(`초당 ${Math.round(st.dot * mul)} 지속 피해 ${st.dotDur ?? 3}초`);
  if (st.knock && st.knock >= 1) L.push(`${st.knock} m 밀어냄`);
  return L;
}

/** 스킬 단계별 설명 (비용·재사용 포함) */
export function rankLines(s: SkillDef, rank: number): string[] {
  const r = atRank(s, Math.max(1, rank));
  const L = effectLines(r.effect, RANK_MUL[Math.max(1, rank)]);
  if (r.cost) L.push(s.effect.t === "channel" ? `초당 자원 ${r.cost}` : `자원 ${r.cost}`);
  if (r.cd) L.push(`재사용 대기 ${r.cd}초`);
  return L;
}

/** 단계를 올리면 붙는 연출 */
export const RANK_FX = ["", "", "강화 2단계: 빛 고리 이펙트 추가", "강화 3단계: 파편 폭발 이펙트 추가"];
