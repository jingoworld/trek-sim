"use client";

import { useState } from "react";
import { heroMods } from "../combat/combat";
import { game } from "../game";
import { useDodream } from "../store";
import { BAG_H, BAG_W, EQUIP_LABEL, ITEMS, RARITY_COLOR, RARITY_LABEL, type EquipSlot } from "../items";
import { CLASSES } from "../save/classes";
import { CLASS_SKILLS, LEVEL_DMG } from "../skills";
import { dropIt, equipItem, moveItem, unequipItem } from "../buildActions";
import { modLines } from "./describe";
import css from "./windows.module.css";

/**
 * 인벤토리 (I) — 디아블로 2 식: 위는 장착 칸(머리·목걸이·무기·몸·반지 2·장갑·허리띠·신발), 아래는 10×4 가방 격자.
 * 아이템을 누르면 설명, 두 번 누르면 장착/벗기, 가방 안에서는 끌어서 옮김 (PC).
 */
const C = 34; // 가방 한 칸 px

/** 장착 칸 배치 (종이 인형) — x, y, w, h (칸 단위) */
const DOLL: Record<EquipSlot, [number, number, number, number]> = {
  head: [4, 0, 2, 2],
  amulet: [6.3, 0.9, 1, 1],
  weapon: [0.6, 1.2, 2, 4],
  body: [4, 2.3, 2, 3],
  ring1: [2.9, 5.5, 1, 1],
  ring2: [6.1, 5.5, 1, 1],
  gloves: [0.6, 5.5, 2, 2],
  belt: [4, 5.6, 2, 1],
  boots: [7.4, 5.5, 2, 2],
};

export default function InventoryWindow({ touch }: { touch: boolean }) {
  const open = useDodream((s) => s.invOpen);
  useDodream((s) => s.rev);
  useDodream((s) => s.maxHp);
  const set = useDodream((s) => s.set);
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const h = game.world?.hero;
  if (!open || !h) return null;
  const inv = h.inv;
  const m = heroMods(h);
  const selIt = inv.items.find((i) => i.uid === sel);
  const selDef = selIt ? ITEMS[selIt.id] : null;
  const basic = CLASS_SKILLS[h.cls].basic;
  const bd = "dmg" in basic.effect ? (basic.effect as { dmg: [number, number] }).dmg : [0, 0];

  const itemBox = (uid: string, id: string, style: React.CSSProperties, equipped: boolean) => {
    const d = ITEMS[id];
    return (
      <button
        key={uid}
        data-item={id}
        className={`${css.item} ${sel === uid ? css.itemSel : ""} ${d.cls && d.cls !== h.cls ? css.itemNo : ""}`}
        style={{ ...style, ["--r" as string]: RARITY_COLOR[d.rarity] }}
        onClick={() => setSel(uid)}
        onDoubleClick={() => (equipped ? unequipItem(uid) : equipItem(uid))}
        draggable={!equipped && !touch}
        onDragStart={() => setDrag(uid)}
        onDragEnd={() => setDrag(null)}
        title={d.name}
      >
        <span>{d.icon}</span>
      </button>
    );
  };

  return (
    <div className={`${css.win} ${css.invWin} ${touch ? css.winTouch : ""}`} onPointerDown={(e) => e.stopPropagation()} data-win="inventory">
      <header className={css.winHead}>
        <b>가방 — {CLASSES[h.cls].name}</b>
        <span className={css.points}>💰 {inv.gold.toLocaleString()}</span>
        <button className={css.close} onClick={() => set({ invOpen: false })} aria-label="닫기">
          ✕
        </button>
      </header>
      <div className={css.invTop}>
        <div className={css.doll} style={{ width: 10 * C, height: 7.6 * C }}>
          {(Object.keys(DOLL) as EquipSlot[]).map((s) => {
            const [x, y, w, hh] = DOLL[s];
            const it = inv.items.find((i) => i.slot === s);
            const style = { left: x * C, top: y * C, width: w * C, height: hh * C };
            return (
              <div key={s} className={css.eqSlot} style={style} data-eq={s}>
                {!it && <small>{EQUIP_LABEL[s]}</small>}
                {it && itemBox(it.uid, it.id, { inset: 0, width: "100%", height: "100%" }, true)}
              </div>
            );
          })}
        </div>
        <div className={css.stats}>
          <b>능력치 (Lv {h.level})</b>
          <span>체력 {Math.ceil(h.hp)} / {h.maxHp}</span>
          <span>
            {basic.name} {Math.round(bd[0] + h.weaponDmg[0])}~{Math.round(bd[1] + h.weaponDmg[1])}
          </span>
          <span>방어 {m.armor ?? 0} (받는 피해 -{Math.round(((m.armor ?? 0) / ((m.armor ?? 0) + 50)) * 100)}%)</span>
          <span>주는 피해 +{Math.round(((1 + LEVEL_DMG * (h.level - 1)) * (1 + (m.dmgPct ?? 0) / 100) - 1) * 100)}% (레벨 포함)</span>
          <span>치명타 {m.critPct ?? 0}%</span>
          <span>이동 속도 +{m.speedPct ?? 0}%</span>
          <span>동작 속도 +{m.hastePct ?? 0}%</span>
          {m.lifeSteal ? <span>체력 흡수 {m.lifeSteal}%</span> : null}
          {m.regen ? <span>초당 체력 +{m.regen}</span> : null}
          {m.resRegenPct ? <span>자원 회복 +{m.resRegenPct}%</span> : null}
        </div>
      </div>
      <div
        className={css.bag}
        style={{ width: BAG_W * C, height: BAG_H * C, backgroundSize: `${C}px ${C}px` }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (!drag) return;
          const r = e.currentTarget.getBoundingClientRect();
          const it = inv.items.find((i) => i.uid === drag);
          if (!it) return;
          const d = ITEMS[it.id];
          // 놓은 곳이 아이템 가운데가 되게
          const x = Math.round((e.clientX - r.left) / C - d.w / 2);
          const y = Math.round((e.clientY - r.top) / C - d.h / 2);
          moveItem(drag, Math.max(0, Math.min(BAG_W - d.w, x)), Math.max(0, Math.min(BAG_H - d.h, y)));
          setDrag(null);
        }}
      >
        {inv.items
          .filter((i) => !i.slot && i.x !== undefined)
          .map((i) => {
            const d = ITEMS[i.id];
            return itemBox(i.uid, i.id, { left: i.x! * C, top: i.y! * C, width: d.w * C, height: d.h * C }, false);
          })}
      </div>
      <div className={css.itemInfo}>
        {selIt && selDef ? (
          <>
            <b style={{ color: RARITY_COLOR[selDef.rarity] }}>
              {selDef.icon} {selDef.name}
            </b>
            <small>
              {RARITY_LABEL[selDef.rarity]} · {EQUIP_LABEL[selDef.slot === "ring" ? "ring1" : selDef.slot]}
              {selDef.cls ? ` · ${CLASSES[selDef.cls].name} 전용` : ""}
            </small>
            {selDef.dmg && (
              <span>
                기본 공격 피해 +{selDef.dmg[0]}~{selDef.dmg[1]}
              </span>
            )}
            {modLines(selDef.mods).map((l) => (
              <span key={l} className={css.magic}>
                {l}
              </span>
            ))}
            {selDef.desc && <i>{selDef.desc}</i>}
            <div className={css.actions}>
              {selIt.slot ? (
                <button onClick={() => unequipItem(selIt.uid)}>벗기</button>
              ) : (
                <button className={css.learn} onClick={() => equipItem(selIt.uid)} disabled={!!selDef.cls && selDef.cls !== h.cls}>
                  장착
                </button>
              )}
              <button
                onClick={() => {
                  dropIt(selIt.uid);
                  setSel(null);
                }}
              >
                버리기
              </button>
            </div>
          </>
        ) : (
          <p className={css.hint}>아이템을 눌러 설명을 보세요 · 두 번 누르면 장착/벗기{touch ? "" : " · 가방 안에서는 끌어서 옮김"}</p>
        )}
      </div>
    </div>
  );
}
