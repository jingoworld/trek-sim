"use client";

import { useState } from "react";
import { game } from "../game";
import { useDodream } from "../store";
import { useAccount } from "../save/account";
import { CLASSES } from "../save/classes";
import {
  AWAKEN_LEVEL,
  BAR_KEYS,
  canLearn,
  CLASS_SKILLS,
  MAX_RANK,
  pointsLeft,
  rankOf,
  reqLevel,
  skillOf,
  TEST_MODE,
  type SkillDef,
  type TreeDef,
} from "../skills";
import { assign, chooseAwakening, learnSkill, resetSkills } from "../buildActions";
import { RANK_FX, rankLines } from "./describe";
import css from "./windows.module.css";

/**
 * 스킬창 (T) — 디아블로 2 스킬트리 구조: 탭 3개 (공통 트리 2개 + 각성 트리), 단마다 요구 레벨, 하위 → 상위 화살표.
 * 스킬을 눌러 고르면 아래에 설명·배우기(강화)·단축 칸 넣기.
 */
const CELL = 64;
const GAP_X = 40;
const GAP_Y = 22;
const ROWS = 5;
const cx = (col: number) => col * (CELL + GAP_X) + CELL / 2;
const cy = (row: number) => row * (CELL + GAP_Y) + CELL / 2;
const W = 3 * CELL + 2 * GAP_X;
const H = ROWS * CELL + (ROWS - 1) * GAP_Y;

function Tree({ tree, skills, sel, onSel, locked }: { tree: TreeDef; skills: SkillDef[]; sel: string | null; onSel: (id: string) => void; locked: boolean }) {
  const h = game.world?.hero;
  if (!h) return null;
  const mine = skills.filter((s) => s.tree === tree.id);
  return (
    <div className={css.tree} style={{ width: W + 40, height: H }}>
      {/* 단 요구 레벨 */}
      {tree.tiers.map((lv, r) => (
        <span key={r} className={`${css.tier} ${h.level >= lv ? css.tierOk : ""}`} style={{ top: cy(r) - 8 }}>
          {lv}
        </span>
      ))}
      <svg className={css.arrows} width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <marker id={`ah-${tree.id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#c9a46b" />
          </marker>
        </defs>
        {mine.flatMap((s) =>
          (s.pre ?? []).map((p) => {
            const a = mine.find((x) => x.id === p);
            if (!a) return null;
            const x1 = cx(a.col);
            const y1 = cy(a.row) + CELL / 2;
            const x2 = cx(s.col);
            const y2 = cy(s.row) - CELL / 2 - 2;
            const on = rankOf(h.build, p) > 0;
            return <line key={`${p}-${s.id}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? "#f2d060" : "#6b5848"} strokeWidth={on ? 3 : 2} markerEnd={`url(#ah-${tree.id})`} />;
          })
        )}
      </svg>
      {mine.map((s) => {
        const r = rankOf(h.build, s.id);
        const can = canLearn(h.cls, h.build, h.level, s.id).ok;
        return (
          <button
            key={s.id}
            data-skill={s.id}
            className={`${css.node} ${r > 0 ? css.nodeOn : ""} ${can ? css.nodeCan : ""} ${sel === s.id ? css.nodeSel : ""} ${locked ? css.nodeLocked : ""}`}
            style={{ left: cx(s.col) - CELL / 2 + 40, top: cy(s.row) - CELL / 2, width: CELL, height: CELL, ["--c" as string]: s.color }}
            onClick={() => onSel(s.id)}
            title={s.name}
          >
            <span className={css.nodeIcon}>{s.icon}</span>
            {s.kind === "passive" && <i className={css.passiveTag}>P</i>}
            <b className={css.rank}>
              {r}/{MAX_RANK}
            </b>
            {r >= 2 && <em className={`${css.glow} ${r >= 3 ? css.glow3 : ""}`} />}
          </button>
        );
      })}
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const h = game.world?.hero;
  const cls = h?.cls ?? "office";
  const s = skillOf(cls, id);
  if (!h || !s) return null;
  const r = rankOf(h.build, id);
  const c = canLearn(cls, h.build, h.level, id);
  const pre = (s.pre ?? []).map((p) => skillOf(cls, p)?.name).filter(Boolean);
  return (
    <div className={css.detail}>
      <div className={css.dHead}>
        <span className={css.dIcon} style={{ ["--c" as string]: s.color }}>
          {s.icon}
        </span>
        <div>
          <b>{s.name}</b>
          <small>
            {s.kind === "passive" ? "패시브" : "액티브"} · 요구 레벨 {reqLevel(s)} · 단계 {r}/{MAX_RANK}
            {pre.length ? ` · 먼저: ${pre.join(" 또는 ")}` : ""}
          </small>
        </div>
      </div>
      <p className={css.desc}>{s.desc}</p>
      <div className={css.ranks}>
        {[1, 2, 3].map((k) => (
          <div key={k} className={`${css.rankCol} ${k === r ? css.rankNow : ""} ${k === r + 1 ? css.rankNext : ""}`}>
            <b>{k}단계{k === r ? " (지금)" : k === r + 1 ? " (다음)" : ""}</b>
            {rankLines(s, k).map((l, i) => (
              <span key={i}>{l}</span>
            ))}
            {k >= 2 && <em>{RANK_FX[k]}</em>}
          </div>
        ))}
      </div>
      {s.syn?.length ? (
        <p className={css.syn}>
          시너지:{" "}
          {s.syn.map((x) => `${skillOf(cls, x.from)?.name} 단계당 피해 +${x.pct}%`).join(" · ")}
        </p>
      ) : null}
      <div className={css.actions}>
        <button className={css.learn} disabled={!c.ok} onClick={() => learnSkill(id)} data-learn={id}>
          {r === 0 ? "배우기" : r >= MAX_RANK ? "최고 단계" : `강화 → ${r + 1}단계`}
        </button>
        {!c.ok && r < MAX_RANK && <small className={css.why}>{c.why}</small>}
      </div>
      {s.kind === "active" && r > 0 && (
        <div className={css.assign}>
          <small>단축 칸에 넣기:</small>
          {BAR_KEYS.map((k, i) => (
            <button key={k} className={h.build.bar[i] === id ? css.assignOn : ""} onClick={() => assign(i, h.build.bar[i] === id ? null : id)} data-assign={i}>
              {k}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AwakenPick() {
  const h = game.world?.hero;
  if (!h) return null;
  const CS = CLASS_SKILLS[h.cls];
  const opts = CS.trees.filter((t) => t.awakening);
  const can = h.level >= AWAKEN_LEVEL;
  return (
    <div className={css.awaken}>
      <p>
        {can
          ? `레벨 ${AWAKEN_LEVEL} — 각성 클래스를 하나 고르세요. 고른 클래스의 고유 스킬 5개가 열립니다 (공통 스킬은 그대로).`
          : `레벨 ${AWAKEN_LEVEL}에 각성 클래스를 고를 수 있습니다 (지금 ${h.level}).`}
      </p>
      <div className={css.awakenCards}>
        {opts.map((t) => (
          <div key={t.id} className={css.awakenCard}>
            <b>{t.awakening}</b>
            <ul>
              {CS.skills
                .filter((s) => s.tree === t.id)
                .map((s) => (
                  <li key={s.id}>
                    {s.icon} {s.name} <small>Lv {reqLevel(s)}</small>
                  </li>
                ))}
            </ul>
            <button disabled={!can} onClick={() => chooseAwakening(t.id)} data-awaken={t.id}>
              {t.awakening}(으)로 각성
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SkillWindow({ touch }: { touch: boolean }) {
  const open = useDodream((s) => s.skillsOpen);
  useDodream((s) => s.rev); // 배우기·각성 때 다시 그림
  const level = useDodream((s) => s.level);
  const set = useDodream((s) => s.set);
  const cls = useAccount((a) => a.playing?.cls ?? "office");
  const [tab, setTab] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const h = game.world?.hero;
  if (!open || !h) return null;
  const CS = CLASS_SKILLS[cls];
  const awTree = h.build.awakening ? CS.trees.find((t) => t.id === h.build.awakening) : null;
  const tabs = [CS.trees[0], CS.trees[1], awTree ?? null];
  const cur = tabs[tab];
  return (
    <div className={`${css.win} ${css.skillWin} ${touch ? css.winTouch : ""}`} onPointerDown={(e) => e.stopPropagation()} data-win="skills">
      <header className={css.winHead}>
        <b>
          스킬 — {CLASSES[cls].name}
          {awTree ? ` · ${awTree.awakening}` : ""}
        </b>
        <span className={css.points}>
          남은 포인트 <em data-points>{pointsLeft(h.build, level)}</em>
        </span>
        <button className={css.close} onClick={() => set({ skillsOpen: false })} aria-label="닫기">
          ✕
        </button>
      </header>
      <nav className={css.tabs}>
        {tabs.map((t, i) => (
          <button key={i} className={tab === i ? css.tabOn : ""} onClick={() => setTab(i)} data-tab={i}>
            {t ? t.name : "각성"}
            {i === 2 && !t && level >= AWAKEN_LEVEL && <em className={css.dot} />}
          </button>
        ))}
      </nav>
      <div className={css.skillBody}>
        <div className={css.treeWrap}>{cur ? <Tree tree={cur} skills={CS.skills} sel={sel} onSel={setSel} locked={false} /> : <AwakenPick />}</div>
        {sel && skillOf(cls, sel) ? <Detail id={sel} /> : <div className={css.detail}><p className={css.hint}>스킬을 눌러 설명을 보세요. 위 단(하위 스킬)을 1단계 이상 배워야 화살표 아래(상위 스킬)를 배울 수 있습니다. 숫자는 단마다 필요한 레벨입니다.</p></div>}
      </div>
      {TEST_MODE && (
        <footer className={css.testBar}>
          <small>테스트 중: 모든 캐릭터 레벨 30</small>
          <button onClick={() => resetSkills(true)}>스킬 초기화</button>
          <button
            onClick={() => {
              resetSkills(false);
              setTab(2);
            }}
          >
            각성까지 초기화
          </button>
        </footer>
      )}
    </div>
  );
}
