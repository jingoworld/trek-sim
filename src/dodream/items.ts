/**
 * 아이템·인벤토리 (디아블로 2 식: 장착 칸 + 10×4 가방 격자, 아이템마다 크기가 있음) — 순수 계산
 * M3 에서 드롭·상점이 붙음. 지금은 직업 기본 무기 + (테스트 중) 시험용 장비 꾸러미.
 */
import type { ClassId } from "./save/classes";
import { addMods, TEST_MODE, type Mods } from "./skills";

export type ItemSlot = "weapon" | "head" | "body" | "gloves" | "boots" | "belt" | "ring" | "amulet";
export type EquipSlot = "weapon" | "head" | "body" | "gloves" | "boots" | "belt" | "ring1" | "ring2" | "amulet";
export const EQUIP_SLOTS: EquipSlot[] = ["head", "amulet", "weapon", "body", "ring1", "ring2", "gloves", "belt", "boots"];
export const EQUIP_LABEL: Record<EquipSlot, string> = {
  head: "머리",
  amulet: "목걸이",
  weapon: "무기",
  body: "몸",
  ring1: "반지",
  ring2: "반지",
  gloves: "장갑",
  belt: "허리띠",
  boots: "신발",
};

export type Rarity = "normal" | "magic" | "rare" | "unique";
export const RARITY_COLOR: Record<Rarity, string> = { normal: "#f4ecdf", magic: "#7f9fff", rare: "#f2d060", unique: "#c9a46b" };
export const RARITY_LABEL: Record<Rarity, string> = { normal: "일반", magic: "마법", rare: "희귀", unique: "고유" };

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  slot: ItemSlot;
  /** 가방에서 차지하는 칸 (가로×세로) */
  w: number;
  h: number;
  rarity: Rarity;
  /** 무기: 기본 공격 피해에 더함 */
  dmg?: [number, number];
  mods: Mods;
  /** 이 직업만 (무기) */
  cls?: ClassId;
  desc?: string;
}

const I = (o: ItemDef) => o;
export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [
    // 직업 기본 무기
    I({ id: "w_laptopbag", name: "노트북 가방", icon: "💼", slot: "weapon", w: 2, h: 2, rarity: "normal", dmg: [2, 4], mods: {}, cls: "office" }),
    I({ id: "w_pointer", name: "지시봉", icon: "🪄", slot: "weapon", w: 1, h: 3, rarity: "normal", dmg: [1, 3], mods: { resRegenPct: 10 }, cls: "professor" }),
    I({ id: "w_medkit", name: "왕진 가방", icon: "🧰", slot: "weapon", w: 2, h: 2, rarity: "normal", dmg: [2, 3], mods: { regen: 0.5 }, cls: "doctor" }),
    I({ id: "w_wraps", name: "손목 붕대", icon: "🤜", slot: "weapon", w: 1, h: 2, rarity: "normal", dmg: [1, 2], mods: { hastePct: 5 }, cls: "student" }),
    I({ id: "w_tray", name: "서비스 트레이", icon: "🍽️", slot: "weapon", w: 2, h: 2, rarity: "normal", dmg: [1, 3], mods: {}, cls: "stewardess" }),
    I({ id: "w_poles", name: "트레킹 스틱", icon: "🥢", slot: "weapon", w: 1, h: 4, rarity: "normal", dmg: [2, 4], mods: { speedPct: 4 }, cls: "guide" }),
    // 시험용 고유 무기
    I({ id: "u_luxbag", name: "명품 서류 가방", icon: "👜", slot: "weapon", w: 2, h: 2, rarity: "unique", dmg: [8, 14], mods: { dmgPct: 20, critPct: 5 }, cls: "office", desc: "\"이번 분기 실적은 이 가방이 냈다\"" }),
    I({ id: "u_laser", name: "레이저 포인터", icon: "🔦", slot: "weapon", w: 1, h: 2, rarity: "unique", dmg: [4, 8], mods: { dmgPct: 25, resRegenPct: 30 }, cls: "professor", desc: "\"여기 빨간 점 보이시죠?\"" }),
    I({ id: "u_goldscalpel", name: "황금 메스", icon: "🔪", slot: "weapon", w: 1, h: 2, rarity: "unique", dmg: [7, 12], mods: { dmgPct: 20, lifeSteal: 4 }, cls: "doctor", desc: "명의의 손에서 명의의 손으로" }),
    I({ id: "u_blackbelt", name: "검은 띠 붕대", icon: "🥋", slot: "weapon", w: 1, h: 2, rarity: "unique", dmg: [6, 10], mods: { hastePct: 15, critPct: 8 }, cls: "student", desc: "\"관장님이 직접 감아 주심\"" }),
    I({ id: "u_firsttray", name: "퍼스트 클래스 트레이", icon: "🥂", slot: "weapon", w: 2, h: 2, rarity: "unique", dmg: [6, 11], mods: { dmgPct: 22, costPct: 10 }, cls: "stewardess", desc: "은도금, 손님 이름 각인" }),
    I({ id: "u_carbonpoles", name: "카본 스틱", icon: "🦯", slot: "weapon", w: 1, h: 4, rarity: "unique", dmg: [8, 13], mods: { speedPct: 10, dmgPct: 15 }, cls: "guide", desc: "히말라야 세 번 다녀옴" }),
    // 방어구 (모든 직업)
    I({ id: "a_cap", name: "등산 모자", icon: "🧢", slot: "head", w: 2, h: 2, rarity: "normal", mods: { armor: 4 } }),
    I({ id: "a_lampcap", name: "헤드랜턴 비니", icon: "🔦", slot: "head", w: 2, h: 2, rarity: "magic", mods: { armor: 6, critPct: 4 } }),
    I({ id: "a_windbreaker", name: "바람막이", icon: "🧥", slot: "body", w: 2, h: 3, rarity: "normal", mods: { armor: 8 } }),
    I({ id: "a_goretex", name: "고어텍스 재킷", icon: "🧥", slot: "body", w: 2, h: 3, rarity: "rare", mods: { armor: 16, hpPct: 10, regen: 0.5 } }),
    I({ id: "a_gloves", name: "등산 장갑", icon: "🧤", slot: "gloves", w: 2, h: 2, rarity: "magic", mods: { armor: 3, hastePct: 6 } }),
    I({ id: "a_boots", name: "중등산화", icon: "🥾", slot: "boots", w: 2, h: 2, rarity: "magic", mods: { armor: 5, speedPct: 8 } }),
    I({ id: "a_hipbag", name: "힙색", icon: "👝", slot: "belt", w: 2, h: 1, rarity: "normal", mods: { armor: 2, hpPct: 5 } }),
    I({ id: "j_summit", name: "정상 인증 반지", icon: "💍", slot: "ring", w: 1, h: 1, rarity: "rare", mods: { dmgPct: 8, critPct: 3 } }),
    I({ id: "j_club", name: "산악회 반지", icon: "💍", slot: "ring", w: 1, h: 1, rarity: "magic", mods: { resRegenPct: 15, costPct: 5 } }),
    I({ id: "j_charm", name: "산신령 부적", icon: "🧿", slot: "amulet", w: 1, h: 1, rarity: "unique", mods: { armor: 10, regen: 1, cdPct: 8 }, desc: "\"산에서 다치지 마라\"" }),
  ].map((d) => [d.id, d])
);

export const BAG_W = 10;
export const BAG_H = 4;

export interface ItemInst {
  uid: string;
  id: string;
  /** 가방 안 위치 (장착 중이면 없음) */
  x?: number;
  y?: number;
  /** 장착한 칸 */
  slot?: EquipSlot;
}

export interface Inventory {
  items: ItemInst[];
  gold: number;
}

let uidN = 0;
const newUid = () => `i${Date.now().toString(36)}${(uidN++).toString(36)}`;

const fitsSlot = (d: ItemDef, s: EquipSlot) => (d.slot === "ring" ? s === "ring1" || s === "ring2" : d.slot === s);

/** 가방에서 (x,y) 에 w×h 를 놓을 수 있는지 */
function free(inv: Inventory, x: number, y: number, w: number, h: number, ignore?: string) {
  if (x < 0 || y < 0 || x + w > BAG_W || y + h > BAG_H) return false;
  for (const it of inv.items) {
    if (it.uid === ignore || it.x === undefined || it.y === undefined) continue;
    const d = ITEMS[it.id];
    if (x < it.x + d.w && x + w > it.x && y < it.y + d.h && y + h > it.y) return false;
  }
  return true;
}

/** 가방 빈 곳 (왼쪽 위부터, 디아블로처럼 세로로 먼저 채움) */
function findSpot(inv: Inventory, d: ItemDef, ignore?: string) {
  for (let x = 0; x <= BAG_W - d.w; x++) for (let y = 0; y <= BAG_H - d.h; y++) if (free(inv, x, y, d.w, d.h, ignore)) return { x, y };
  return null;
}

export function addItem(inv: Inventory, id: string): ItemInst | null {
  const d = ITEMS[id];
  const p = d && findSpot(inv, d);
  if (!p) return null;
  const it = { uid: newUid(), id, ...p };
  inv.items.push(it);
  return it;
}

/** 장착 (같은 칸에 있던 것은 가방으로). 이유가 있으면 문자열 */
export function equip(inv: Inventory, uid: string, cls: ClassId): string | null {
  const it = inv.items.find((i) => i.uid === uid);
  if (!it) return "없는 아이템";
  const d = ITEMS[it.id];
  if (d.cls && d.cls !== cls) return "이 직업은 쓸 수 없습니다";
  const target: EquipSlot | undefined =
    d.slot === "ring" ? (["ring1", "ring2"] as EquipSlot[]).find((s) => !inv.items.some((i) => i.slot === s)) ?? "ring1" : (d.slot as EquipSlot);
  const old = inv.items.find((i) => i.slot === target);
  if (old) {
    // 빈 가방 자리 (지금 아이템이 비우는 자리 포함)
    const spot = findSpot(inv, ITEMS[old.id], it.uid);
    if (!spot) return "가방에 자리가 없습니다";
    old.slot = undefined;
    old.x = spot.x;
    old.y = spot.y;
  }
  it.x = it.y = undefined;
  it.slot = target;
  return null;
}

export function unequip(inv: Inventory, uid: string): string | null {
  const it = inv.items.find((i) => i.uid === uid);
  if (!it?.slot) return null;
  const spot = findSpot(inv, ITEMS[it.id]);
  if (!spot) return "가방에 자리가 없습니다";
  it.slot = undefined;
  it.x = spot.x;
  it.y = spot.y;
  return null;
}

export function dropItem(inv: Inventory, uid: string) {
  inv.items = inv.items.filter((i) => i.uid !== uid);
}

/** 가방 안에서 옮기기 (끌어 놓기) */
export function moveInBag(inv: Inventory, uid: string, x: number, y: number) {
  const it = inv.items.find((i) => i.uid === uid);
  if (!it || it.slot) return false;
  const d = ITEMS[it.id];
  if (!free(inv, x, y, d.w, d.h, uid)) return false;
  it.x = x;
  it.y = y;
  return true;
}

/** 장착한 아이템 능력치 합 + 무기 피해 */
export function gearStats(inv: Inventory): { mods: Mods; weaponDmg: [number, number] } {
  let mods: Mods = {};
  let wd: [number, number] = [0, 0];
  for (const it of inv.items) {
    if (!it.slot) continue;
    const d = ITEMS[it.id];
    if (!d) continue;
    mods = addMods(mods, d.mods);
    if (d.dmg) wd = [wd[0] + d.dmg[0], wd[1] + d.dmg[1]];
  }
  return { mods, weaponDmg: wd };
}

const STARTER_WEAPON: Record<ClassId, string> = {
  office: "w_laptopbag",
  professor: "w_pointer",
  doctor: "w_medkit",
  student: "w_wraps",
  stewardess: "w_tray",
  guide: "w_poles",
};
const TEST_UNIQUE: Record<ClassId, string> = {
  office: "u_luxbag",
  professor: "u_laser",
  doctor: "u_goldscalpel",
  student: "u_blackbelt",
  stewardess: "u_firsttray",
  guide: "u_carbonpoles",
};

/** 새 캐릭터 인벤토리: 직업 무기 장착 (+ 테스트 중이면 시험용 장비 꾸러미를 가방에) */
export function starterInventory(cls: ClassId): Inventory {
  const inv: Inventory = { items: [], gold: 0 };
  const w = addItem(inv, STARTER_WEAPON[cls]);
  if (w) equip(inv, w.uid, cls);
  if (TEST_MODE) {
    inv.gold = 5000;
    for (const id of [TEST_UNIQUE[cls], "a_cap", "a_lampcap", "a_windbreaker", "a_goretex", "a_gloves", "a_boots", "a_hipbag", "j_summit", "j_club", "j_charm"]) addItem(inv, id);
  }
  return inv;
}

/** 저장된 인벤토리 정리 (없어진 아이템 제거, 겹침 정리) */
export function sanitizeInventory(cls: ClassId, raw: Partial<Inventory> | undefined): Inventory {
  if (!raw?.items) return starterInventory(cls);
  const inv: Inventory = { items: [], gold: raw.gold ?? 0 };
  for (const it of raw.items) {
    const d = ITEMS[it.id];
    if (!d) continue;
    if (it.slot && fitsSlot(d, it.slot) && !inv.items.some((i) => i.slot === it.slot) && (!d.cls || d.cls === cls)) inv.items.push({ uid: it.uid, id: it.id, slot: it.slot });
    else if (it.x !== undefined && it.y !== undefined && free(inv, it.x, it.y, d.w, d.h)) inv.items.push({ uid: it.uid, id: it.id, x: it.x, y: it.y });
    else {
      const p = findSpot(inv, d);
      if (p) inv.items.push({ uid: it.uid, id: it.id, ...p });
    }
  }
  return inv;
}
