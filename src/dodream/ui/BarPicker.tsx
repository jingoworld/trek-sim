"use client";

import { game } from "../game";
import { useDodream } from "../store";
import { BAR_KEYS, CLASS_SKILLS, rankOf } from "../skills";
import { assign } from "../buildActions";
import css from "./windows.module.css";

/** 단축 칸 하나를 눌렀을 때: 배운 액티브 스킬 중에서 고르기 (디아블로 2 스킬 선택 줄처럼) */
export default function BarPicker({ slot, onClose, touch }: { slot: number; onClose: () => void; touch?: boolean }) {
  useDodream((s) => s.rev);
  const h = game.world?.hero;
  if (!h) return null;
  const list = CLASS_SKILLS[h.cls].skills.filter((s) => s.kind === "active" && rankOf(h.build, s.id) > 0);
  return (
    <div className={`${css.picker} ${touch ? css.pickerTouch : ""}`} onPointerDown={(e) => e.stopPropagation()} data-picker={slot}>
      <header>
        <b>{BAR_KEYS[slot]} 칸에 넣을 스킬</b>
        <button onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </header>
      {list.length ? (
        <div className={css.pickGrid}>
          {list.map((s) => (
            <button
              key={s.id}
              className={h.build.bar[slot] === s.id ? css.pickOn : ""}
              style={{ ["--c" as string]: s.color }}
              title={`${s.name} — ${s.desc}`}
              onClick={() => {
                assign(slot, s.id);
                onClose();
              }}
            >
              <span>{s.icon}</span>
              <small>{s.name}</small>
              <i>{rankOf(h.build, s.id)}</i>
            </button>
          ))}
          <button
            onClick={() => {
              assign(slot, null);
              onClose();
            }}
          >
            <span>∅</span>
            <small>비우기</small>
          </button>
        </div>
      ) : (
        <p>배운 액티브 스킬이 없습니다 — 스킬창(T)에서 먼저 배우세요.</p>
      )}
    </div>
  );
}
