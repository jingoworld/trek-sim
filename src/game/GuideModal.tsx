"use client";

import { useState } from "react";
import { mb, useDownload } from "../lookdev/regionDownload";
import { isTouchDevice } from "../lookdev/touchInput";
import { TIERS } from "./difficulty";

/** 키 하나 (SVG) */
function Key({ x, y, w = 34, label, hi = false }: { x: number; y: number; w?: number; label: string; hi?: boolean }) {
  return (
    <g>
      <rect x={x} y={y + 3} width={w} height={32} rx={6} fill="#b9ad99" />
      <rect x={x} y={y} width={w} height={32} rx={6} fill={hi ? "#e0562a" : "#fbf6ec"} stroke="#3a3128" strokeWidth={1.5} />
      <text x={x + w / 2} y={y + 21} textAnchor="middle" fontSize={label.length > 2 ? 11 : 14} fontWeight={800} fill={hi ? "#fff" : "#2a241e"}>
        {label}
      </text>
    </g>
  );
}
const Cap = ({ x, y, t }: { x: number; y: number; t: string }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={11.5} fill="#4a3f34">
    {t}
  </text>
);

/** PC: 키보드 + 마우스 그림 */
function PcPicture() {
  return (
    <svg viewBox="0 0 560 250" className="guide-pic" role="img" aria-label="PC 조작: W A S D 이동, 마우스로 시점">
      {/* 이동 */}
      <Key x={58} y={20} label="W" hi />
      <Key x={20} y={58} label="A" hi />
      <Key x={58} y={58} label="S" hi />
      <Key x={96} y={58} label="D" hi />
      <Cap x={77} y={112} t="이동 (방향키도 됨)" />
      {/* Shift · Space */}
      <Key x={20} y={130} w={70} label="Shift" />
      <Cap x={55} y={182} t="빨리 걷기" />
      <Cap x={55} y={197} t="(켜기·끄기)" />
      <Key x={100} y={130} w={120} label="Space" />
      <Cap x={160} y={182} t="자동 걷기 (레벨 8)" />
      {/* 기능 키 */}
      {[
        ["F", "살펴보기"],
        ["V", "1인칭"],
        ["C", "시점 뒤로"],
        ["G", "활공"],
        ["T", "탈것"],
      ].map(([k, t], i) => (
        <g key={k}>
          <Key x={160 + i * 58} y={20} label={k} />
          <Cap x={177 + i * 58} y={72} t={t} />
        </g>
      ))}
      {/* 마우스 */}
      <g transform="translate(465 20)">
        <rect x={0} y={0} width={70} height={110} rx={35} fill="#fbf6ec" stroke="#3a3128" strokeWidth={1.5} />
        <line x1={35} y1={0} x2={35} y2={44} stroke="#3a3128" strokeWidth={1.5} />
        <line x1={0} y1={44} x2={70} y2={44} stroke="#3a3128" strokeWidth={1.5} />
        <rect x={30} y={12} width={10} height={20} rx={5} fill="#e0562a" />
        <path d="M-30 60 h-14 m14 0 l-6 -5 m6 5 l-6 5 M100 60 h14 m-14 0 l6 -5 m-6 5 l6 5" stroke="#e0562a" strokeWidth={2} fill="none" />
      </g>
      <Cap x={495} y={150} t="화면 클릭 → 마우스로 시점" />
      <Cap x={495} y={166} t="휠: 확대·축소" />
      <Cap x={495} y={182} t="휠 클릭: 카메라 뒤로" />
      <Cap x={495} y={198} t="Alt: 마우스 커서 보이기" />
      <text x={280} y={230} textAnchor="middle" fontSize={11.5} fill="#7a6a58">
        독수리를 타고 날 때: Space 올라가기 · Shift 내려가기 · W 빠르게 · S 느리게
      </text>
    </svg>
  );
}

/** 휴대폰: 가로 화면 그림 */
function PhonePicture() {
  return (
    <svg viewBox="0 0 560 270" className="guide-pic" role="img" aria-label="휴대폰 조작: 왼쪽 엄지로 이동, 오른쪽 버튼">
      <rect x={20} y={10} width={520} height={240} rx={28} fill="#2a2620" />
      <rect x={40} y={26} width={480} height={208} rx={12} fill="#cfe0d8" />
      <path d="M40 200 L140 120 L210 165 L300 90 L400 160 L520 110 L520 234 L40 234Z" fill="#b8a37c" />
      {/* 왼쪽 조이스틱 */}
      <circle cx={110} cy={170} r={40} fill="rgba(255,255,255,.45)" stroke="#fff" strokeWidth={2} />
      <circle cx={124} cy={158} r={16} fill="#fff" />
      <text x={110} y={60} textAnchor="middle" fontSize={12} fontWeight={700} fill="#2a241e">
        왼쪽 아무 데나 엄지를 대고 끌기
      </text>
      <text x={110} y={76} textAnchor="middle" fontSize={12} fill="#2a241e">
        → 이동
      </text>
      {/* 오른쪽 드래그·핀치 */}
      <path d="M250 70 h60 m0 0 l-8 -6 m8 6 l-8 6 M250 70 l8 -6 m-8 6 l8 6" stroke="#e0562a" strokeWidth={2.5} fill="none" />
      <text x={280} y={56} textAnchor="middle" fontSize={12} fontWeight={700} fill="#2a241e">
        오른쪽 끌기: 시점
      </text>
      <circle cx={262} cy={120} r={9} fill="#e0562a" />
      <circle cx={298} cy={100} r={9} fill="#e0562a" />
      <path d="M250 132 l-10 10 M310 88 l10 -10" stroke="#e0562a" strokeWidth={2.5} />
      <text x={280} y={160} textAnchor="middle" fontSize={12} fill="#2a241e">
        두 손가락 벌리기: 확대
      </text>
      {/* 오른쪽 버튼 */}
      {["빨리", "탈것", "활공", "1인칭", "자동"].map((t, i) => (
        <g key={t}>
          <circle cx={490} cy={52 + i * 38} r={16} fill="rgba(255,255,255,.9)" stroke="#3a3128" />
          <text x={490} y={56 + i * 38} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#2a241e">
            {t}
          </text>
        </g>
      ))}
      <text x={430} y={248} textAnchor="middle" fontSize={11} fill="#fff">
        버튼은 레벨에 따라 열려요
      </text>
    </svg>
  );
}

function Difficulty() {
  return (
    <div className="tiers">
      <p className="tiers-lead">
        세계 여러 나라의 등급(이탈리아 T·E·EE, 스위스 T1~T6, 고산 높이)을 한국 산에 빗대어 <b>여섯 단계</b>로 묶었습니다. 길이보다 <b>얼마나 가파른지,
        길 바닥이 얼마나 험하고 위험한지, 얼마나 높은지</b>로 정합니다.
      </p>
      <ol>
        {TIERS.map((t) => (
          <li key={t.n}>
            <span className="tier-badge" style={{ background: t.color }}>
              {t.n} {t.name}
            </span>
            <div>
              <b>{t.what}</b>
              <small>한국으로 치면: {t.korea}</small>
              <small>이런 분께: {t.who}</small>
            </div>
          </li>
        ))}
      </ol>
      <p className="fine">
        점수 = 경사(가장 가파른 500 m 구간: 15%·25%·35%마다 +1, 최대 3) + 길 바닥·위험(산책로 0 · 일반 등산로 1 · 숙련자 길 3 · 쇠줄·사다리 바위길 5) +
        높이(해발 2,500·3,500·4,500·5,500 m마다 +1) + 아주 긴 날 +1 → 0~1 등린이 · 2~3 뒷산러 · 4~5 주말 산꾼 · 6~7 산악회 대장 · 8~9 원정대 · 10 이상 산신령. 비아페라타는 알프스 등급 A·B면 원정대, C 이상이면 산신령.
      </p>
    </div>
  );
}

/** 입장 전 안내 (다운로드 받는 동안): 조작법 그림 · 난이도 설명 · 아래 게이지와 입장 버튼 */
export default function GuideModal({ regionName, onEnter, onClose, startTab = "controls" }: { regionName?: string; onEnter?: () => void; onClose: () => void; startTab?: "controls" | "tiers" }) {
  const [tab, setTab] = useState(startTab);
  const [pc, setPc] = useState(!isTouchDevice());
  const { status, loaded, total } = useDownload();
  const pct = total ? Math.round((loaded / total) * 100) : status === "done" ? 100 : 0;
  return (
    <div className="guide-backdrop" onClick={onClose}>
      <div className="guide" role="dialog" aria-label="게임 안내" onClick={(e) => e.stopPropagation()}>
        <header>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "controls"} className={tab === "controls" ? "on" : ""} onClick={() => setTab("controls")}>
              조작 방법
            </button>
            <button role="tab" aria-selected={tab === "tiers"} className={tab === "tiers" ? "on" : ""} onClick={() => setTab("tiers")}>
              코스 난이도
            </button>
          </div>
          <button className="x" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </header>
        <div className="guide-body">
          {tab === "controls" ? (
            <>
              <div className="seg">
                <button className={pc ? "on" : ""} onClick={() => setPc(true)}>
                  PC
                </button>
                <button className={!pc ? "on" : ""} onClick={() => setPc(false)}>
                  휴대폰·태블릿
                </button>
              </div>
              {pc ? <PcPicture /> : <PhonePicture />}
              <p className="fine">코스는 빨강·흰색 안내판과 초록 화살표를 따라가세요. 체크포인트를 차례로 지나 도착하면 완주입니다.</p>
            </>
          ) : (
            <Difficulty />
          )}
        </div>
        {onEnter && (
          <footer>
            <div className="dl-gauge" aria-label={`${regionName ?? ""} 데이터 ${pct}%`}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <span className="dl-text">
              {status === "done" ? `${regionName} 준비 완료` : status === "error" ? "받지 못했습니다" : `${regionName} 지형 받는 중 ${pct}% (${mb(loaded)} / ${mb(total)} MB)`}
            </span>
            <button className="go" disabled={status !== "done"} onClick={onEnter}>
              {status === "done" ? "입장하기" : "받는 중…"}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
