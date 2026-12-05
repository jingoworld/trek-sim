"use client";

import { useEffect, useState } from "react";
import { alive, ENEMIES, ENEMY_KINDS, type EnemyKind } from "../combat/combat";
import { game, repopulate, spawnNearHero } from "../game";
import { DEFAULT_CFG, resetCfg, saveCfg, TEST_CFG, type MixMode, type TestCfg } from "../test/testConfig";
import css from "./windows.module.css";

/**
 * 🧪 실험 패널 (TEST_MODE 중에만): 몬스터 수·종류·정예·리젠·적 체력·공격력을 바로 바꿔 보며 손맛을 맞춤.
 * 밀도·종류·보스는 '다시 채우기'를 눌러야 적용, 나머지(리젠·정예·배율)는 다음에 나타나는 적부터 바로 적용.
 */
const REGEN = [0, 10, 20, 45, 90];

export default function TestPanel({ touch }: { touch: boolean }) {
  const [open, setOpen] = useState(false);
  const [cfg, setCfg] = useState<TestCfg>({ ...TEST_CFG });
  const [, tick] = useState(0);
  const [kind, setKind] = useState<EnemyKind>("boar");
  const [count, setCount] = useState(3);
  const [elite, setElite] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [open]);

  const put = (p: Partial<TestCfg>) => {
    saveCfg(p);
    setCfg({ ...TEST_CFG });
  };

  const w = game.world;
  const live = w ? w.enemies.filter(alive) : [];
  const byKind = new Map<EnemyKind, number>();
  for (const e of live) byKind.set(e.kind, (byKind.get(e.kind) ?? 0) + 1);
  const elites = live.filter((e) => e.elite).length;
  const awake = live.filter((e) => !e.asleep).length;
  const gone = w ? w.enemies.length - live.length : 0;

  return (
    <>
      <button className={css.testBtn} onClick={() => setOpen(!open)} onPointerDown={(e) => e.stopPropagation()} title="실험 패널 (테스트 중)">
        🧪 실험
      </button>
      {open && (
        <div className={`${css.win} ${css.testWin} ${touch ? css.winTouch : ""}`} onPointerDown={(e) => e.stopPropagation()} data-win="test">
          <header className={css.winHead}>
            <b>🧪 몬스터 실험</b>
            <span className={css.points}>
              살아 있음 <em>{live.length}</em>
            </span>
            <button className={css.close} onClick={() => setOpen(false)} aria-label="닫기">
              ✕
            </button>
          </header>
          <div className={css.testBody}>
            <p className={css.testStat}>
              가까이 움직이는 적 {awake} · 정예 {elites} · 정화되어 리젠 대기 {gone}
              <br />
              {[...byKind.entries()].map(([k, n]) => `${ENEMIES[k].name.replace("변이 ", "")} ${n}`).join(" · ") || "적 없음"}
            </p>

            <label className={css.testRow}>
              <span>몬스터 수 ×{cfg.density}</span>
              <input type="range" min={0.5} max={4} step={0.25} value={cfg.density} onChange={(e) => put({ density: Number(e.target.value) })} />
            </label>
            <label className={css.testRow}>
              <span>종류</span>
              <select value={cfg.mix} onChange={(e) => put({ mix: e.target.value as MixMode })}>
                <option value="act">구간 생태 (낮은 곳 → 높은 곳)</option>
                <option value="all">모든 종 고루</option>
                {ENEMY_KINDS.filter((k) => !ENEMIES[k].boss).map((k) => (
                  <option key={k} value={k}>
                    {ENEMIES[k].name}만
                  </option>
                ))}
              </select>
            </label>
            <label className={css.testRow}>
              <span>정상 보스</span>
              <input type="checkbox" checked={cfg.boss} onChange={(e) => put({ boss: e.target.checked })} />
            </label>
            <div className={css.actions}>
              <button
                className={css.learn}
                onClick={() => {
                  const n = repopulate();
                  setMsg(`적 ${n}마리로 다시 채웠습니다 (내 둘레 25 m 는 비움)`);
                }}
              >
                이 설정으로 다시 채우기
              </button>
            </div>

            <label className={css.testRow}>
              <span>정예 확률 {Math.round(cfg.eliteChance * 100)}%</span>
              <input type="range" min={0} max={1} step={0.05} value={cfg.eliteChance} onChange={(e) => put({ eliteChance: Number(e.target.value) })} />
            </label>
            <label className={css.testRow}>
              <span>리젠</span>
              <select value={cfg.regenSec} onChange={(e) => put({ regenSec: Number(e.target.value) })}>
                {REGEN.map((s) => (
                  <option key={s} value={s}>
                    {s === 0 ? "끔" : `정화 ${s}초 뒤`}
                  </option>
                ))}
              </select>
            </label>
            <label className={css.testRow}>
              <span>리젠 거리 {cfg.regenDist} m 밖</span>
              <input type="range" min={0} max={80} step={4} value={cfg.regenDist} onChange={(e) => put({ regenDist: Number(e.target.value) })} />
            </label>
            <label className={css.testRow}>
              <span>적 체력 ×{cfg.enemyHp}</span>
              <input type="range" min={0.25} max={4} step={0.25} value={cfg.enemyHp} onChange={(e) => put({ enemyHp: Number(e.target.value) })} />
            </label>
            <label className={css.testRow}>
              <span>적 공격력 ×{cfg.enemyDmg}</span>
              <input type="range" min={0} max={4} step={0.25} value={cfg.enemyDmg} onChange={(e) => put({ enemyDmg: Number(e.target.value) })} />
            </label>

            <div className={css.testSpawn}>
              <span>앞에 불러내기</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as EnemyKind)}>
                {ENEMY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {ENEMIES[k].name}
                  </option>
                ))}
              </select>
              <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[1, 3, 5, 10, 20].map((n) => (
                  <option key={n} value={n}>
                    {n}마리
                  </option>
                ))}
              </select>
              <label>
                <input type="checkbox" checked={elite} onChange={(e) => setElite(e.target.checked)} /> 정예
              </label>
              <button
                onClick={() => {
                  spawnNearHero(kind, ENEMIES[kind].boss ? 1 : count, elite);
                  setMsg(`${ENEMIES[kind].name}${elite ? " (정예)" : ""}을(를) 불렀습니다`);
                }}
              >
                부르기
              </button>
            </div>

            <div className={css.actions}>
              <button
                onClick={() => {
                  resetCfg();
                  setCfg({ ...DEFAULT_CFG });
                  setMsg("기본값으로 돌렸습니다 (밀도·종류는 다시 채우기로 적용)");
                }}
              >
                기본값
              </button>
              {msg && <span className={css.why}>{msg}</span>}
            </div>
            <p className={css.hint}>밀도·종류·보스는 &lsquo;다시 채우기&rsquo;로 적용 · 정예·리젠·체력·공격력은 다음에 나타나는 적부터 · 설정은 이 브라우저에 저장됩니다.</p>
          </div>
        </div>
      )}
    </>
  );
}
