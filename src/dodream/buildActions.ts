/**
 * 스킬창·인벤토리에서 캐릭터를 바꾸는 동작 (게임 세계의 주인공에 바로 반영 → 능력치 다시 계산 → 화면 갱신 → 저장)
 */
import { refreshHero } from "./combat/combat";
import { game } from "./game";
import { equip, unequip, dropItem, moveInBag, type EquipSlot } from "./items";
import { saveNow } from "./save/autosave";
import { awaken, canLearn, learn, resetBuild, skillOf } from "./skills";
import { useDodream } from "./store";

const hero = () => game.world?.hero ?? null;

function changed() {
  const h = hero();
  if (h) refreshHero(h);
  const s = useDodream.getState();
  s.bump();
  if (h) s.set({ bar: [...h.build.bar] });
  void saveNow();
}

export function learnSkill(id: string) {
  const h = hero();
  if (!h) return;
  const c = canLearn(h.cls, h.build, h.level, id);
  if (!c.ok) {
    useDodream.getState().say(c.why ?? "배울 수 없습니다", "warn");
    return;
  }
  learn(h.cls, h.build, h.level, id);
  changed();
}

export function chooseAwakening(treeId: string) {
  const h = hero();
  if (!h || !awaken(h.cls, h.build, h.level, treeId)) return;
  changed();
}

/** 스킬 초기화 (테스트 중: 각성까지 다시 고를 수 있음) */
export function resetSkills(keepAwakening: boolean) {
  const h = hero();
  if (!h) return;
  resetBuild(h.build, keepAwakening);
  h.buffs = [];
  game.world!.allies = [];
  changed();
}

/** 단축 칸에 넣기 (같은 스킬이 다른 칸에 있으면 그 칸과 맞바꿈) */
export function assign(slot: number, id: string | null) {
  const h = hero();
  if (!h) return;
  const b = h.build.bar;
  if (id) {
    const s = skillOf(h.cls, id);
    if (!s || s.kind !== "active" || !h.build.ranks[id]) return;
    const old = b.indexOf(id);
    if (old >= 0) b[old] = b[slot];
  }
  b[slot] = id;
  changed();
}

function invAct(fn: (cls: Parameters<typeof equip>[2]) => string | null | void) {
  const h = hero();
  if (!h) return;
  const why = fn(h.cls);
  if (typeof why === "string") useDodream.getState().say(why, "warn");
  else changed();
}
export const equipItem = (uid: string) => invAct((cls) => equip(hero()!.inv, uid, cls));
export const unequipItem = (uid: string) => invAct(() => unequip(hero()!.inv, uid));
export const dropIt = (uid: string) => invAct(() => dropItem(hero()!.inv, uid));
export const moveItem = (uid: string, x: number, y: number) => invAct(() => (moveInBag(hero()!.inv, uid, x, y) ? null : "그 자리에는 놓을 수 없습니다"));
export type { EquipSlot };
