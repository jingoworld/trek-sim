"use client";

import { COURSES } from "../game/catalog";
import { courseLock, currentStats, useProfile } from "../game/profile";
import { courseTitle, connectable, reverseCourse } from "./courseDir";
import { useLookDev } from "./store";
import type { TerrainData } from "./terrainData";
import { walkState } from "./walk";

/** 완주 후: 지금 선 자리에서 이어 걸을 수 있는 코스 (위치·보행 시간·체력 유지) */
export default function ContinuePanel({ data }: { data: TerrainData }) {
  const s = useLookDev();
  useProfile((p) => p.xp); // 레벨이 바뀌면 다시 그림
  const stats = currentStats();
  const opts = connectable(data, walkState.pos, 80).filter((o) => !(o.id === s.course && o.reverse === s.reverse));
  return (
    <div className="continue">
      <h3>이어서 걷기</h3>
      <p className="sub">지금 위치에서 시작하는 코스입니다. 보행 시간과 체력이 그대로 이어집니다.</p>
      {opts.length === 0 && <p className="none">여기서 이어지는 코스가 없습니다.</p>}
      <ul>
        {opts.map((o) => {
          const info = COURSES.find((c) => c.id === o.id)!;
          const c0 = data.features.courses[o.id];
          const c = o.reverse ? reverseCourse(c0) : c0;
          const lock = courseLock(info, stats.level, stats.tags);
          return (
            <li key={o.id + o.reverse}>
              <div>
                <strong>{courseTitle(o.id, o.reverse)}</strong>
                <small>
                  {info.cai} · {c.stats.km.toFixed(1)} km · 상승 {c.stats.ascent} m · 하강 {c.stats.descent} m
                </small>
              </div>
              {lock.ok ? (
                <button onClick={() => s.continueCourse(o.id, o.reverse)}>이어 걷기</button>
              ) : (
                <span className="tag lock">{!lock.levelOk ? `Lv.${info.level}` : "장비 부족"}</span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="foot">
        <button onClick={s.restart}>이 코스 처음부터</button>
        <button onClick={() => s.setMode("free")}>걷기 끝내기</button>
      </div>
    </div>
  );
}
