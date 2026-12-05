"use client";

/**
 * 현지 기온 · 예상 체온 · 적정 체온 (v2.53, 진우님 '방문하는 지역의 기온을 알려줘야 대비한다. 내 체온과 옷 입을 경우 예상 체온,
 * 현지 기온에 맞는 적정 체온을 알려야 복장을 맞춘다'). 지구본 지역 카드 · 장비 창 · 코스 선택에서 같이 씀.
 */
import { BODY_OK, bodyLabel, bodyMaxWarmth, bodyOkWarmth, bodyTemp, warmthHint } from "./climate";
import { regionWeather } from "./courseStatus";

const r1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const r0 = (v: number) => `${Math.round(v)}`;

function Body({ t }: { t: number }) {
  const cls = t < 35 ? "b-danger" : t < BODY_OK[0] ? "b-cold" : t <= BODY_OK[1] ? "b-ok" : "b-hot";
  return (
    <b className={`body ${cls}`} title={bodyLabel(t)}>
      {r1(t)}°C <small>{bodyLabel(t)}</small>
    </b>
  );
}

export default function WeatherCard({
  regionId,
  courseId,
  warmth,
  tryWarmth,
  tryName,
  compact = false,
}: {
  regionId: string;
  courseId?: string;
  /** 지금 입은 옷의 보온값 */
  warmth: number;
  /** 입어 보는 옷으로 바꿨을 때의 보온값 (장비 창) */
  tryWarmth?: number;
  tryName?: string;
  compact?: boolean;
}) {
  const w = regionWeather(regionId, courseId);
  if (!w) return null;
  const town = w.ref.replace(/\s*\(.*\)\s*$/, "");
  // 정상부 새벽(쉬는 동안 포함)까지 적정 체온을 지키는 보온 ~ 마을 한낮에 덥지 않은 보온
  const need = bodyOkWarmth(w.peak.dawn.feel);
  const needRest = bodyOkWarmth(w.peak.dawn.feel, true);
  const maxTown = bodyMaxWarmth(w.town.noon.feel);
  const rows: { label: string; v: number }[] = [{ label: "지금 옷", v: warmth }];
  if (tryWarmth !== undefined && Math.abs(tryWarmth - warmth) > 0.01) rows.push({ label: tryName ? `입어 보기: ${tryName}` : "입어 보기", v: tryWarmth });
  return (
    <div className={compact ? "weather compact" : "weather"}>
      <h4>현지 기온 <small>{town} 기준 · 평년값</small></h4>
      <table>
        <thead>
          <tr>
            <th />
            <th>새벽 5시</th>
            <th>한낮 2시</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>마을 {w.refAlt.toLocaleString()} m</td>
            <td>{r0(w.town.dawn.t)}°C</td>
            <td>{r0(w.town.noon.t)}°C</td>
          </tr>
          <tr>
            <td title={w.peak.name}>최고 지점 {w.peak.alt.toLocaleString()} m</td>
            <td>
              {r0(w.peak.dawn.t)}°C <small>체감 {r0(w.peak.dawn.feel)}</small>
            </td>
            <td>
              {r0(w.peak.noon.t)}°C <small>체감 {r0(w.peak.noon.feel)}</small>
            </td>
          </tr>
        </tbody>
      </table>
      <h4>
        예상 체온 <small>적정 체온 {BODY_OK[0]}~{BODY_OK[1]}°C</small>
      </h4>
      <table className="bt">
        <thead>
          <tr>
            <th />
            <th>정상부 새벽</th>
            <th>정상부 한낮</th>
            <th>마을 한낮</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>
                {r.label} <small>보온 +{r0(r.v)}°C</small>
              </td>
              <td><Body t={bodyTemp(w.peak.dawn.feel, r.v)} /></td>
              <td><Body t={bodyTemp(w.peak.noon.feel, r.v)} /></td>
              <td><Body t={bodyTemp(w.town.noon.feel, r.v)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="advice">
        {need <= 0.5
          ? "정상부 새벽에도 가벼운 옷으로 적정 체온을 지킵니다."
          : `정상부 새벽에 적정 체온을 지키려면 보온 +${r0(need)}°C 이상 — ${warmthHint(need)}${needRest > need + 2 ? ` (쉴 때는 +${r0(needRest)}°C)` : ""}.`}
        {need > maxTown + 0.5 && ` 그만큼 입으면 마을 한낮에는 더우니(+${r0(Math.max(0, maxTown))}°C 넘으면 37.5°C 넘음) 낮은 곳에서는 벗고 올라가며 입으세요.`}
      </p>
    </div>
  );
}
