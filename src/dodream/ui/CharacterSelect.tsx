"use client";
/* eslint-disable react-hooks/immutability -- R3F: three.js 카메라·객체를 직접 갱신 */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { CharacterHandle } from "../../lookdev/Character";
import ClassFigure from "../ClassFigure";
import { ACT1 } from "../acts";
import { levelFromXp } from "../combat/progress";
import { bootAccount, createChar, deleteChar, play, signInGoogle, signOut, startGuest, useAccount, type DdChar } from "../save/account";
import { CLASSES, CLASS_ORDER, nameError, type ClassId } from "../save/classes";
import { AWAKEN_LEVEL, CLASS_SKILLS, MAX_LEVEL, TEST_MODE } from "../skills";
import css from "./select.module.css";

/**
 * 접속 화면 (디아블로식): 로그인 → 캐릭터 슬롯 3개 → 고르고 시작 / 빈 슬롯에서 직업 골라 만들기 / 지우기(확인 2번)
 * 외형은 직업마다 고정이라 만들 때는 직업과 이름만 고름.
 */

const SECTION = ACT1.sections[0];
const BASES = SECTION.waypoints.filter((w) => !w.town).length;
const SPOTS: [number, number][] = [
  [-1.75, -0.35],
  [0, 0],
  [1.75, -0.35],
];

/** 캐릭터 한 명: 서 있기(숨쉬기), 고른 캐릭터는 카메라 쪽으로 돌아섬 */
function Figure({ cls, x, z, selected, face }: { cls: ClassId; x: number; z: number; selected: boolean; face: number }) {
  const ref = useRef<CharacterHandle>(null);
  const t = useRef(x * 3.7 + 5); // 슬롯마다 숨쉬기 박자를 어긋나게
  useFrame((_, dt) => {
    const c = ref.current;
    if (!c) return;
    t.current += dt;
    const want = selected ? 0 : face;
    c.root.position.set(x, 0, z);
    c.root.rotation.y += (want - c.root.rotation.y) * (1 - Math.exp(-dt * 6));
    c.pose(t.current * 1.2, 0, 0, 0, false, t.current);
  });
  return <ClassFigure ref={ref} cls={cls} />;
}

/** 모닥불 (깜빡이는 빛) */
function Campfire() {
  const light = useRef<THREE.PointLight>(null);
  const flame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const f = 1 + 0.18 * Math.sin(t * 13) + 0.1 * Math.sin(t * 7.3);
    if (light.current) light.current.intensity = 7 * f;
    if (flame.current) flame.current.scale.set(1, f, 1);
  });
  return (
    <group position={[0, 0, 1.55]}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} rotation={[Math.PI / 2, 0, (i * Math.PI) / 4]} position-y={0.06}>
          <cylinderGeometry args={[0.035, 0.035, 0.55, 6]} />
          <meshToonMaterial color="#5a3a24" />
        </mesh>
      ))}
      <mesh ref={flame} position-y={0.22}>
        <coneGeometry args={[0.14, 0.42, 8]} />
        <meshBasicMaterial color="#ffb347" />
      </mesh>
      <pointLight ref={light} position={[0, 0.5, 0]} color="#ff9a4a" distance={6} decay={1.6} />
    </group>
  );
}

/** 화면 비율에 맞춘 카메라: 세로 화면은 한 명만 크게, 낮은 가로 화면은 인물을 위로 올려 아래 카드와 안 겹치게 */
function CamRig({ solo, preview }: { solo: boolean; preview: boolean }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const short = size.height < 480;
    // 세로 화면: 아래 절반은 카드 자리라 인물을 화면 위쪽에
    const portrait = size.width / size.height < 0.9;
    // 세로 만들기 화면: 위(직업 버튼)·아래(설명) 사이 띠에 작게
    const z = portrait ? (preview ? 12 : 9) : solo ? 6.4 : 7.6;
    cam.position.set(0, short ? 1.2 : 1.75, z);
    cam.fov = short ? 34 : 30;
    cam.updateProjectionMatrix();
    cam.lookAt(0, portrait ? (preview ? 0.3 : -0.6) : short ? 0.55 : solo ? 0.7 : 0.95, 0);
  }, [camera, size, solo, preview]);
  return null;
}

function SelectStage({ chars, selected, onPick, preview }: { chars: (DdChar | null)[]; selected: number; onPick: (i: number) => void; preview: ClassId | null }) {
  return (
    <Canvas
      className={css.canvas}
      flat
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      camera={{ fov: 30, position: [0, 1.75, 7.6], near: 0.1, far: 60 }}
    >
      <StageInner chars={chars} selected={selected} onPick={onPick} preview={preview} />
    </Canvas>
  );
}

function StageInner({ chars, selected, onPick, preview }: { chars: (DdChar | null)[]; selected: number; onPick: (i: number) => void; preview: ClassId | null }) {
  const { size } = useThree();
  // 세로 화면: 고른 캐릭터 한 명만 가운데
  const solo = size.width / size.height < 0.9;
  return (
    <>
      <CamRig solo={solo || !!preview} preview={!!preview} />
      <hemisphereLight args={["#c9d6ff", "#4a3a2c", 1.4]} />
      <directionalLight position={[2.5, 5, 4]} intensity={1.8} color="#fff1dc" />
      <directionalLight position={[0, 2.5, 7]} intensity={0.9} color="#ffd9b0" />
      <directionalLight position={[-4, 2, -3]} intensity={0.5} color="#9fb6ff" />
      {/* 바위 언덕 바닥 */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.005}>
        <circleGeometry args={[5.2, 48]} />
        <meshToonMaterial color="#4a4036" />
      </mesh>
      <Campfire />
      {preview ? (
        <group>
          <Figure key={preview} cls={preview} x={0} z={0} selected face={0} />
          <mesh rotation-x={-Math.PI / 2} position-y={0.01}>
            <ringGeometry args={[0.55, 0.62, 40]} />
            <meshBasicMaterial color="#f0d9a8" transparent opacity={0.8} />
          </mesh>
        </group>
      ) : (
        SPOTS.map(([sx, sz], i) => {
          const c = chars[i];
          if (solo && i !== selected) return null;
          const x = solo ? 0 : sx;
          const z = solo ? 0 : sz;
          return (
            <group key={i}>
              {c && <Figure key={c.id + c.cls} cls={c.cls} x={x} z={z} selected={i === selected} face={-x * 0.35} />}
              {/* 발밑 고리: 고른 슬롯은 밝게, 빈 슬롯은 흐리게 */}
              <mesh rotation-x={-Math.PI / 2} position={[x, 0.01, z]}>
                <ringGeometry args={[0.5, i === selected ? 0.6 : 0.54, 40]} />
                <meshBasicMaterial color={i === selected ? "#f0d9a8" : "#a89880"} transparent opacity={c ? (i === selected ? 0.9 : 0.35) : 0.25} />
              </mesh>
              {/* 누르는 영역 */}
              <mesh position={[x, 0.95, z]} onClick={() => onPick(i)} visible={false}>
                <cylinderGeometry args={[0.5, 0.5, 1.9, 8]} />
                <meshBasicMaterial />
              </mesh>
            </group>
          );
        })
      )}
    </>
  );
}

function LoginView() {
  const { busy, error } = useAccount();
  return (
    <div className={css.center}>
      <div className={css.logo}>
        <b>두드림 온라인</b>
        <span>트레일 탈환</span>
      </div>
      <div className={css.loginBox}>
        <button className={css.primary} disabled={busy} onClick={() => void signInGoogle()}>
          Google 로 로그인
        </button>
        <small>진고월드와 같은 계정 — 캐릭터는 서버에 저장되어 어느 기기에서나 이어서</small>
        <button className={css.secondary} onClick={startGuest}>
          게스트로 시작
        </button>
        <small>이 기기(브라우저)에만 저장. 나중에 로그인하면 계정으로 옮겨집니다</small>
        {error && <p className={css.error}>{error}</p>}
      </div>
    </div>
  );
}

function CreateView({ slot, onDone }: { slot: number; onDone: (c: DdChar | null) => void }) {
  const [cls, setCls] = useState<ClassId>("office");
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, error } = useAccount();
  const def = CLASSES[cls];
  /** 히든 직업은 잠김 — 테스트 중에는 모두 열어 둠 */
  const lockedCls = !!def.hidden && !TEST_MODE;
  const err = nameError(name);
  const submit = async () => {
    setTried(true);
    if (err || lockedCls) return;
    const c = await createChar(slot, name, cls);
    if (c) onDone(c);
  };
  return (
    <>
      <SelectStage chars={[]} selected={-1} onPick={() => {}} preview={cls} />
      <div className={css.top}>
        <b>새 캐릭터 · 슬롯 {slot + 1}</b>
        <span>직업을 고르세요 — 외형은 직업마다 정해져 있습니다</span>
      </div>
      <div className={css.classList}>
        {CLASS_ORDER.map((id) => {
          const d = CLASSES[id];
          return (
            <button key={id} className={`${css.classCard} ${id === cls ? css.on : ""} ${d.hidden && !TEST_MODE ? css.locked : ""}`} onClick={() => setCls(id)}>
              <b>{d.hidden && !TEST_MODE ? "🔒 " : ""}{d.name}</b>
              <small>{d.hidden ? (TEST_MODE ? "히든 · 테스트 개방" : "히든") : d.archetype}</small>
            </button>
          );
        })}
      </div>
      <div className={css.info}>
        <h2>
          {def.name} <small>· {def.archetype}</small>
        </h2>
        <p className={css.pitch}>{def.pitch}</p>
        <dl>
          <dt>외형</dt>
          <dd>{def.look}</dd>
          <dt>기본 공격</dt>
          <dd>
            {CLASS_SKILLS[cls].basic.icon} {CLASS_SKILLS[cls].basic.name}
          </dd>
          <dt>기본 스킬</dt>
          <dd>{CLASS_SKILLS[cls].trees.filter((t) => !t.awakening).map((t) => t.name).join(" · ")}</dd>
          <dt>각성 (Lv {AWAKEN_LEVEL})</dt>
          <dd>{CLASS_SKILLS[cls].trees.filter((t) => t.awakening).map((t) => t.awakening).join(" 또는 ")}</dd>
          <dt>자원</dt>
          <dd>
            {CLASS_SKILLS[cls].resource.name} — {CLASS_SKILLS[cls].resource.hint}
          </dd>
        </dl>
        {lockedCls ? <p className={css.note}>계정의 아무 캐릭터로 액트 5 최종 보스를 정화하면 열립니다.</p> : null}
        {def.hidden && TEST_MODE ? <p className={css.note}>히든 직업 — 테스트 중이라 바로 고를 수 있습니다 (정식 공개 땐 액트 5 최종 보스 정화 후 열림).</p> : null}
        {!lockedCls && (
          <>
            <input
              className={css.name}
              value={name}
              maxLength={12}
              placeholder="캐릭터 이름 (2~12자)"
              onChange={(e) => setName(e.target.value.replace(/\s/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && void submit()}
              aria-label="캐릭터 이름"
            />
            {tried && err && <p className={css.error}>{err}</p>}
            {error && <p className={css.error}>{error}</p>}
          </>
        )}
        <div className={css.row}>
          <button className={css.secondary} onClick={() => onDone(null)}>
            뒤로
          </button>
          <button className={css.primary} disabled={busy || lockedCls} onClick={() => void submit()}>
            만들기
          </button>
        </div>
      </div>
    </>
  );
}

function DeleteModal({ c, onClose }: { c: DdChar; onClose: () => void }) {
  const [step, setStep] = useState(1);
  const [typed, setTyped] = useState("");
  const { busy, error } = useAccount();
  return (
    <div className={css.modalBack} onClick={onClose}>
      <div className={css.modal} onClick={(e) => e.stopPropagation()}>
        {step === 1 ? (
          <>
            <b>
              {c.name} ({CLASSES[c.cls].name} Lv {(TEST_MODE ? MAX_LEVEL : levelFromXp(c.state.xp))})를 지울까요?
            </b>
            <p>레벨·경험치·탈환한 웨이포인트가 모두 사라지고 되돌릴 수 없습니다.</p>
            <div className={css.row}>
              <button className={css.secondary} onClick={onClose}>
                취소
              </button>
              <button className={css.danger} onClick={() => setStep(2)}>
                지우기
              </button>
            </div>
          </>
        ) : (
          <>
            <b>한 번 더 확인</b>
            <p>
              지우려면 캐릭터 이름 <em>{c.name}</em> 을(를) 그대로 입력하세요.
            </p>
            <input className={css.name} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={c.name} aria-label="지울 캐릭터 이름" autoFocus />
            {error && <p className={css.error}>{error}</p>}
            <div className={css.row}>
              <button className={css.secondary} onClick={onClose}>
                취소
              </button>
              <button
                className={css.danger}
                disabled={busy || typed.trim() !== c.name}
                onClick={async () => {
                  await deleteChar(c);
                  if (!useAccount.getState().error) onClose();
                }}
              >
                영구 삭제
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SlotsView() {
  const { chars, mode, email, error } = useAccount();
  const first = useMemo(() => Math.max(0, chars.findIndex((c) => c)), [chars]);
  const [sel, setSel] = useState(first);
  const [creating, setCreating] = useState<number | null>(null);
  const [del, setDel] = useState<DdChar | null>(null);
  const cur = chars[sel];
  // 게임 시작 키: Enter
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Enter" && cur && creating === null && !del) play(cur);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [cur, creating, del]);

  if (creating !== null)
    return (
      <CreateView
        slot={creating}
        onDone={(c) => {
          setCreating(null);
          if (c) setSel(c.slot);
        }}
      />
    );

  return (
    <>
      <SelectStage chars={chars} selected={sel} onPick={setSel} preview={null} />
      <div className={css.top}>
        <b>두드림 온라인</b>
        <span>캐릭터 선택</span>
      </div>
      <div className={css.account}>
        {mode === "google" ? (
          <>
            <span title={email ?? ""}>☁ 계정 저장</span>
            <button onClick={() => void signOut()}>로그아웃</button>
          </>
        ) : (
          <>
            <span>게스트 (이 기기에만 저장)</span>
            <button onClick={() => void signInGoogle()}>Google 로그인</button>
          </>
        )}
      </div>
      <div className={css.slots}>
        {chars.map((c, i) => (
          <button
            key={i}
            className={`${css.slot} ${i === sel ? css.on : ""} ${c ? "" : css.empty}`}
            onClick={() => (c ? setSel(i) : (setSel(i), setCreating(i)))}
            onDoubleClick={() => c && play(c)}
          >
            {c ? (
              <>
                <b>{c.name}</b>
                <span>
                  Lv {(TEST_MODE ? MAX_LEVEL : levelFromXp(c.state.xp))} {CLASSES[c.cls].name}
                </span>
                <small>
                  액트 1 · 거점 {(c.state.waypoints[SECTION.id] ?? []).filter((id) => id !== SECTION.waypoints[0].id).length}/{BASES}
                </small>
              </>
            ) : (
              <>
                <b>+ 새 캐릭터</b>
                <span>빈 슬롯 {i + 1}</span>
              </>
            )}
          </button>
        ))}
      </div>
      <div className={css.actions}>
        {cur ? (
          <>
            <button className={css.secondary} onClick={() => setDel(cur)}>
              삭제
            </button>
            <button className={css.primary} onClick={() => play(cur)}>
              게임 시작
            </button>
          </>
        ) : (
          <button className={css.primary} onClick={() => setCreating(sel)}>
            캐릭터 만들기
          </button>
        )}
      </div>
      {error && <p className={`${css.error} ${css.floatError}`}>{error}</p>}
      {del && <DeleteModal c={del} onClose={() => setDel(null)} />}
    </>
  );
}

export default function CharacterSelect() {
  const mode = useAccount((s) => s.mode);
  useEffect(() => {
    if (useAccount.getState().mode === "boot") void bootAccount();
  }, []);
  return (
    <div className={css.screen}>
      {mode === "boot" ? (
        <div className={css.center}>
          <div className={css.logo}>
            <b>두드림 온라인</b>
            <span>트레일 탈환</span>
          </div>
          <p>접속 중…</p>
        </div>
      ) : mode === "signedOut" ? (
        <LoginView />
      ) : (
        <SlotsView />
      )}
    </div>
  );
}
