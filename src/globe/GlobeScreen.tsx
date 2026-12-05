"use client";
/* eslint-disable react-hooks/immutability -- useFrame 루프에서 three.js 객체를 직접 갱신 */

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { coursesIn } from "../game/catalog";
import { GainsFeed, GearPanel, LevelUpBanner, PlayerBadge } from "../game/GameUI";
import { isTouchDevice } from "../lookdev/touchInput";
import { useLookDev } from "../lookdev/store";
import { signOut, useAuth } from "../game/cloud";
import { GoogleButton, GUEST_WARNING } from "../game/AuthScreen";
import { useProfile } from "../game/profile";
import { useMp } from "../game/multiplayer";
import { downloadRegion, mb, useDownload } from "../lookdev/regionDownload";
import GuideModal from "../game/GuideModal";
import FullscreenButton from "../game/FullscreenButton";
import { tierOf } from "../game/difficulty";
import { courseState, fmtHM, nextCourses, regionSummary, useCourseCtx, type CourseCtx } from "../game/courseStatus";
import { COURSES } from "../game/catalog";
import WeatherCard from "../game/WeatherCard";

/** 오른쪽 위: 닉네임 · 저장 상태 · 로그아웃 */
function AccountChip() {
  const { user, offline, saving } = useAuth();
  const nick = useProfile((s) => s.character?.nickname);
  return (
    <div className="account">
      <span className="nick">{nick ?? "트레커"}</span>
      <small title={offline ? GUEST_WARNING : undefined}>{offline ? "게스트 · 이 기기에만 저장" : saving ? "저장 중…" : user ? "Google 계정에 저장됨" : ""}</small>
      {offline ? <GoogleButton linkGuest label="Google로 기록 보관" /> : <button onClick={() => void signOut()}>로그아웃</button>}
    </div>
  );
}
import { GLOBE_ITEMS, GROUPS, globeItemOf, latLonToVec, membersOf, REGIONS, type Region } from "./regions";

// 정적 단일 페이지 빌드에서는 상대 경로
const BASE = (globalThis as { TERRAIN_BASE?: string }).TERRAIN_BASE ? "globe/" : "/globe/";

// ---------- 지구 ----------
const globeVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const globeFrag = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uLight;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main(){
  vec3 albedo = texture2D(uMap, vUv).rgb;
  float ndl = dot(normalize(vN), uLight);
  // 셀 셰이딩: 부드러운 2단 명암 + 밤쪽은 푸른 그림자
  float lit = smoothstep(-0.12, 0.05, ndl) * 0.55 + smoothstep(0.25, 0.4, ndl) * 0.45;
  vec3 col = albedo * mix(vec3(0.22, 0.27, 0.45), vec3(1.0), lit);
  // 가장자리 대기
  float rim = pow(1.0 - max(dot(normalize(vN), vV), 0.0), 2.5);
  col = mix(col, vec3(0.62, 0.8, 1.0), rim * 0.55 * (0.4 + 0.6 * lit));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
const atmoFrag = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main(){
  float f = pow(1.0 - abs(dot(normalize(vN), vV)), 3.0);
  gl_FragColor = vec4(vec3(0.55, 0.75, 1.0) * f * 0.9, f * 0.8);
  #include <colorspace_fragment>
}`;

function Earth() {
  const tex = useLoader(THREE.TextureLoader, BASE + "earth.jpg");
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const { camera } = useThree();
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: globeVert,
        fragmentShader: globeFrag,
        uniforms: { uMap: { value: tex }, uLight: { value: new THREE.Vector3(1, 1, 1).normalize() } },
      }),
    [tex]
  );
  const atmo = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: globeVert,
        fragmentShader: atmoFrag,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  );
  // 빛은 카메라 왼쪽 위에서 (어느 쪽을 보든 밝은 면이 보이게)
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  useFrame(() => {
    const l = mat.uniforms.uLight.value as THREE.Vector3;
    l.copy(camera.position).normalize().applyAxisAngle(up, 0.7);
    l.y += 0.35;
    l.normalize();
  });
  return (
    <>
      <mesh material={mat}>
        <sphereGeometry args={[1, 128, 64]} />
      </mesh>
      <mesh material={atmo} scale={1.06}>
        <sphereGeometry args={[1, 64, 32]} />
      </mesh>
    </>
  );
}

function Stars() {
  const geo = useMemo(() => {
    const n = 1800;
    const p = new Float32Array(n * 3);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1;
      const t = r() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      p.set([q * Math.cos(t) * 60, u * 60, q * Math.sin(t) * 60], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  return (
    <points geometry={geo}>
      <pointsMaterial color="#cfe0ff" size={0.12} sizeAttenuation transparent opacity={0.8} />
    </points>
  );
}

// ---------- 스팟 표시: HTML 마커(점) + 이름. 점은 늘 보이고, 이름은 다른 점·이름을 피해 배치 ----------
function GlobeMarkers({ selected, onSelect, badges }: { selected: string | null; onSelect: (r: Region) => void; badges: Record<string, string> }) {
  const { camera, gl, size } = useThree();
  const els = useRef<{ dot: HTMLButtonElement; label: HTMLButtonElement }[]>([]);
  const pts = useMemo(() => GLOBE_ITEMS.map((r) => new THREE.Vector3(...latLonToVec(r.lat, r.lon, 1.0))), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const w = useMemo(() => new THREE.Vector3(), []);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!parent) return;
    els.current = GLOBE_ITEMS.map((r) => {
      const dot = document.createElement("button");
      dot.className = r.active ? "gdot active" : "gdot";
      dot.setAttribute("aria-label", r.name);
      const label = document.createElement("button");
      label.className = r.active ? "glabel active" : "glabel";
      label.textContent = r.name;
      // 내 레벨로 갈 수 있는 코스 수 (v2.51)
      const b = document.createElement("span");
      b.className = "gcnt";
      label.appendChild(b);
      const pick = (e: Event) => {
        e.stopPropagation();
        select.current(r);
      };
      dot.addEventListener("click", pick);
      label.addEventListener("click", pick);
      parent.appendChild(dot);
      parent.appendChild(label);
      return { dot, label };
    });
    const nodes = els.current;
    return () => nodes.forEach((n) => (n.dot.remove(), n.label.remove()));
  }, [gl]);
  // 지명 옆 배지: '갈 수 있는 코스 / 전체' (다 다녀왔으면 ✓)
  useEffect(() => {
    els.current.forEach((n, i) => {
      const b = n.label.querySelector(".gcnt");
      if (!b) return;
      const t = badges[GLOBE_ITEMS[i].id] ?? "";
      b.textContent = t;
      b.className = t ? (t.startsWith("✓") ? "gcnt all" : t.startsWith("0/") ? "gcnt zero" : "gcnt") : "gcnt none";
    });
  }, [badges, gl]);

  useFrame(() => {
    // 1) 점 위치 (앞면만)
    const screen = GLOBE_ITEMS.map((_, i) => {
      const p = pts[i];
      const facing = w.copy(p).normalize().dot(v.copy(camera.position).sub(p).normalize());
      v.copy(p).project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height, facing };
    });
    const R = 11; // 점 주변 비울 반경 (px)
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = screen
      .filter((p) => p.facing > 0.12)
      .map((p) => ({ x0: p.x - R, y0: p.y - R, x1: p.x + R, y1: p.y + R }));
    // 2) 이름: 선택 > 지금 갈 수 있는 곳 > 나머지 순으로, 오른쪽·왼쪽·위·아래 중 빈 곳에
    const order = GLOBE_ITEMS.map((_, i) => i).sort(
      (a, b) => (GLOBE_ITEMS[b].id === selected ? 4 : 0) + (GLOBE_ITEMS[b].active ? 2 : 0) - ((GLOBE_ITEMS[a].id === selected ? 4 : 0) + (GLOBE_ITEMS[a].active ? 2 : 0))
    );
    for (const i of order) {
      const { dot, label } = els.current[i] ?? {};
      if (!dot) continue;
      const p = screen[i];
      const vis = p.facing > 0.12;
      const op = String(Math.min(1, (p.facing - 0.12) * 5));
      dot.style.display = vis ? "block" : "none";
      dot.style.opacity = op;
      dot.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
      dot.classList.toggle("sel", GLOBE_ITEMS[i].id === selected);
      label.classList.toggle("sel", GLOBE_ITEMS[i].id === selected);
      if (!vis) {
        label.style.display = "none";
        continue;
      }
      label.style.display = "block";
      const lw = label.offsetWidth || 60;
      const lh = label.offsetHeight || 18;
      let ok = false;
      const cands: [number, number][] = [
        [p.x + R + 2, p.y - lh / 2], // 오른쪽
        [p.x - R - 2 - lw, p.y - lh / 2], // 왼쪽
        [p.x - lw / 2, p.y - R - 2 - lh], // 위
        [p.x - lw / 2, p.y + R + 2], // 아래
      ];
      for (const [x0, y0] of cands) {
        const box = { x0, y0, x1: x0 + lw, y1: y0 + lh };
        if (placed.every((q) => box.x1 <= q.x0 || box.x0 >= q.x1 || box.y1 <= q.y0 || box.y0 >= q.y1)) {
          placed.push(box);
          label.style.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px)`;
          ok = true;
          break;
        }
      }
      label.style.opacity = ok ? op : "0";
      label.style.pointerEvents = ok ? "auto" : "none";
    }
  });
  return null;
}

// ---------- 카메라: 자동 자전, 선택 시 그 지역으로, 입장 시 날아 들어감 ----------
function Rig({ focus, diving, onDived }: { focus: Region | null; diving: boolean; onDived: () => void }) {
  const ctrl = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; dive: boolean } | null>(null);
  const done = useRef(false);

  useEffect(() => {
    // 처음: 유럽·아시아가 보이게
    camera.position.set(...latLonToVec(38, 30, 3.3));
    camera.lookAt(0, 0, 0);
  }, [camera]);

  useEffect(() => {
    if (!focus) return;
    // 선택: 약간 남쪽에서 비스듬히 / 입장: 그 지점 바로 위로 내려감
    const to = diving
      ? new THREE.Vector3(...latLonToVec(focus.lat, focus.lon, 1.06))
      : new THREE.Vector3(...latLonToVec(focus.lat - 8, focus.lon, 2.4));
    anim.current = { from: camera.position.clone(), to, t: 0, dur: diving ? 1.6 : 1.2, dive: diving };
    done.current = false;
  }, [focus, diving, camera]);

  useFrame((_, dt) => {
    const a = anim.current;
    if (!a) return;
    a.t = Math.min(1, a.t + dt / a.dur);
    const s = a.t * a.t * (3 - 2 * a.t);
    // 구면 위로 보간 (지구를 뚫지 않게)
    const r = THREE.MathUtils.lerp(a.from.length(), a.to.length(), a.dive ? s * s : s);
    camera.position.copy(a.from).normalize().lerp(a.to.clone().normalize(), s).normalize().multiplyScalar(r);
    camera.lookAt(0, 0, 0);
    ctrl.current?.update();
    if (a.t >= 1) {
      anim.current = null;
      if (a.dive && !done.current) {
        done.current = true;
        onDived();
      }
    }
  });

  return (
    <OrbitControls
      ref={ctrl}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.45}
      zoomSpeed={0.6}
      minDistance={1.5}
      maxDistance={6}
      autoRotate={!focus}
      autoRotateSpeed={0.35}
      enabled={!diving}
    />
  );
}

// ---------- 화면 ----------
export default function GlobeScreen({ onEnter }: { onEnter: (regionId: string) => void }) {
  const [sel, setSel] = useState<Region | null>(null);
  /** 나라 묶음(대한민국)을 고른 상태: 카드에서 산을 고름 (v2.44) */
  const isGroup = !!sel && !!GROUPS[sel.id];
  /** 접속 인원: 나라 묶음은 산들의 합 */
  const countOf = (id: string) => (GROUPS[id] ? membersOf(id).reduce((n, m) => n + (online[m.id] ?? 0), 0) : (online[id] ?? 0));
  const selActive = !!sel && !isGroup && sel.active;
  const online = useMp((s) => s.counts);
  const mpOn = useMp((s) => s.enabled);
  const mpTotal = useMp((s) => s.total);
  // 지역 데이터 다운로드 (v2.38): 위쪽 게이지가 차야 입장. 받는 동안 조작법·난이도 안내
  const dl = useDownload();
  const [guide, setGuide] = useState<null | "download" | "tiers">(null);
  const selReady = !!sel && !!dl.ready[sel.id];
  const startDownload = () => {
    if (!sel || !selActive) return;
    void downloadRegion(sel.id);
    setGuide("download");
  };
  const [diving, setDiving] = useState(false);
  const [fade, setFade] = useState(false);
  const [gear, setGear] = useState(false);
  // 내 레벨·장비로 갈 수 있는 코스 · 다녀온 코스 (v2.51)
  const ctx = useCourseCtx();
  const [availOpen, setAvailOpen] = useState(false);
  const sumOf = (id: string) => {
    const ids = GROUPS[id] ? membersOf(id).map((m) => m.id) : [id];
    return ids.map((x) => regionSummary(x, ctx)).reduce((a, b) => ({ total: a.total + b.total, open: a.open + b.open, done: a.done + b.done }), { total: 0, open: 0, done: 0 });
  };
  const badges = useMemo(() => {
    const out: Record<string, string> = {};
    for (const r of GLOBE_ITEMS) {
      const sm = sumOf(r.id);
      if (sm.total) out[r.id] = sm.done === sm.total ? `✓ ${sm.total}` : `${sm.open}/${sm.total}`;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.level, ctx.tags, ctx.completed]);
  // '코스' 버튼: 마지막으로 들어간 지역 카드를 엶 (지명·점·아래 목록을 눌렀을 때와 같은 카드)
  const lastRegion = useLookDev((s) => s.region);
  const home = REGIONS.find((r) => r.id === lastRegion) ?? REGIONS.find((r) => r.active)!;

  const enter = () => {
    if (!sel || !selActive) return;
    if (!useDownload.getState().ready[sel.id]) return startDownload();
    setGuide(null);
    setDiving(true);
  };
  const dlHere = !!sel && dl.region === sel.id;
  const pct = dlHere && dl.total ? Math.round((dl.loaded / dl.total) * 100) : selReady ? 100 : 0;

  /** 지역 데이터 게이지 + 다운로드 버튼: 넓은 화면은 맨 위, 좁은 화면은 지역 카드 안 (v2.38) */
  const dlBar = (where: "top" | "incard") =>
    sel && (
      <div className={`dl-bar ${where}`} role="status">
        <b>{sel.name}</b>
        <div className="dl-gauge">
          <i style={{ width: `${pct}%` }} />
        </div>
        <span className="dl-text">
          {selReady
            ? "준비 완료"
            : dlHere && dl.status === "downloading"
              ? `${pct}% · ${mb(dl.loaded)} / ${mb(dl.total)} MB`
              : dlHere && dl.status === "error"
                ? "받지 못했습니다"
                : "지형 데이터 필요"}
        </span>
        {selReady ? (
          <button className="dl-btn" onClick={enter}>
            입장하기
          </button>
        ) : (
          <button className="dl-btn" disabled={dlHere && dl.status === "downloading"} onClick={startDownload}>
            {dlHere && dl.status === "error" ? "다시 받기" : dlHere && dl.status === "downloading" ? "받는 중…" : "다운로드"}
          </button>
        )}
        <button className="dl-help" onClick={() => setGuide("tiers")} aria-label="조작법·난이도 안내">
          ?
        </button>
      </div>
    );

  return (
    <div className="globe-stage">
      <Canvas camera={{ fov: 35, near: 0.01, far: 200 }} dpr={isTouchDevice() ? 1 : [1, 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={() => setSel(null)}>
        <Stars />
        <Suspense fallback={null}>
          <Earth />
        </Suspense>
        <GlobeMarkers selected={sel ? (globeItemOf(sel.id)?.id ?? sel.id) : null} onSelect={setSel} badges={badges} />
        <Rig
          focus={sel}
          diving={diving}
          onDived={() => {
            setFade(true);
            setTimeout(() => onEnter(sel!.id), 500);
          }}
        />
      </Canvas>

      <header className="globe-title">
        <h1>
          진고월드 <span>Jin Go World</span>
        </h1>
        <p>두 발로 떠나는 세계 명산 트레킹</p>
        <p className="mp-total">{mpOn ? `● 지금 ${mpTotal}명 접속 중` : "○ 혼자 모드 (서버 연결 안 됨)"}</p>
      </header>
      <AccountChip />
      <FullscreenButton className="globe-fs" label={false} />
      <div className="globe-badge">
        <PlayerBadge onGear={() => setGear(true)} onCourses={() => setSel(home)} />
      </div>
      <GainsFeed />
      <LevelUpBanner />

      {selActive && !diving && dlBar("top")}
      {guide && !diving && (
        <GuideModal
          regionName={sel?.name}
          startTab={guide === "tiers" ? "tiers" : "controls"}
          onEnter={guide === "download" && selActive ? enter : undefined}
          onClose={() => setGuide(null)}
        />
      )}

      {sel && isGroup && !diving && (
        <aside className="region-card" role="dialog" aria-label={sel.name}>
          <button className="x" onClick={() => setSel(null)} aria-label="닫기">✕</button>
          <small>{sel.country}</small>
          <h2>{sel.name}</h2>
          <p>{sel.desc}</p>
          <p className="rc-summary">산을 고르세요</p>
          <ul className="rc-mountains">
            {membersOf(sel.id).map((m) => {
              const sm = regionSummary(m.id, ctx);
              return (
                <li key={m.id}>
                  <button onClick={() => setSel(m)}>
                    <b>{m.name}</b>
                    <small>{m.highlight}</small>
                    <span className="cnt">
                      코스 {sm.total}개 · <em className={sm.open ? "open" : "zero"}>갈 수 있음 {sm.open}</em>
                      {sm.done ? ` · ✓ 다녀옴 ${sm.done}` : ""}
                      {mpOn ? ` · ${online[m.id] ?? 0}명` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      )}

      {sel && !isGroup && !diving && (
        <aside className="region-card" role="dialog" aria-label={sel.name}>
          <button className="x" onClick={() => setSel(null)} aria-label="닫기">✕</button>
          {sel.group && GROUPS[sel.group] && (
            <button className="rc-back" onClick={() => setSel(GROUPS[sel.group!])}>
              ← {GROUPS[sel.group].name}
            </button>
          )}
          <small>{sel.country}</small>
          <h2>{sel.name}</h2>
          <p>{sel.desc}</p>
          {/* 모든 지역 같은 구성: 코스 수 요약 → 이 지역 코스 목록(없으면 대표 코스) → 입장 */}
          {(() => {
            const list = coursesIn(sel.id);
            if (!list.length) return <p className="hl">대표 코스: {sel.highlight}</p>;
            const ready = list.filter((c) => c.playable).length;
            const sm = regionSummary(sel.id, ctx);
            return (
              <>
                <p className="rc-summary">
                  걸을 수 있는 코스 {ready}개{list.length > ready ? ` · 준비 중 ${list.length - ready}개` : ""}
                  <button className="link" onClick={() => setGuide("tiers")}>난이도 안내</button>
                </p>
                <p className="rc-mine">
                  내 레벨 {ctx.level}: <b className={sm.open ? "open" : "zero"}>갈 수 있음 {sm.open}</b> · 다녀옴 {sm.done}/{sm.total}
                </p>
                <WeatherCard regionId={sel.id} warmth={ctx.warmth} compact />
                <ul className="rc-courses">
                  {list.map((c) => {
                    const t = tierOf(c);
                    const cs = courseState(c, ctx);
                    const st = !c.playable
                      ? "준비 중"
                      : cs.done
                        ? `✓ 다녀옴${cs.done.count > 1 ? ` ${cs.done.count}회` : ""}`
                        : cs.open
                          ? "갈 수 있음"
                          : !cs.lock.levelOk
                            ? `Lv ${c.level} 필요`
                            : "장비 필요";
                    return (
                      <li key={c.id} className={!c.playable ? "prep" : cs.done ? "done" : cs.open ? "open" : "locked"}>
                        <span className="tier-badge sm" style={{ background: t.color }} title={`${t.what} · 한국으로 치면 ${t.korea}`}>
                          {t.name}
                        </span>
                        <span className="nm" title={cs.done && cs.done.best > 0 ? `최고 기록 ${fmtHM(cs.done.best)}` : undefined}>
                          {c.name}
                          {c.playable && !cs.warmOk && <i className="cold" title="지금 옷으로는 정상부 새벽이 너무 춥습니다"> ❄</i>}
                        </span>
                        <span className="st">{st}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            );
          })()}
          {sel.active ? (
            <>
              {dlBar("incard")}
              {mpOn && <span className={online[sel.id] ? "online-count" : "online-count zero"}>지금 {online[sel.id] ?? 0}명 걷는 중</span>}
              <button className="go" onClick={enter}>{selReady ? "입장하기" : "데이터 받고 입장"}</button>
            </>
          ) : (
            <span className="soon">준비 중인 지역입니다</span>
          )}
        </aside>
      )}

      {!diving && !sel && (
        <button className="avail-btn" onClick={() => setAvailOpen((v) => !v)} aria-expanded={availOpen}>
          Lv {ctx.level} · 갈 수 있는 코스 {COURSES.filter((c) => courseState(c, ctx).open).length}개
        </button>
      )}
      {availOpen && !diving && !sel && <AvailPanel ctx={ctx} onPick={(id) => { setAvailOpen(false); setSel(REGIONS.find((r) => r.id === id) ?? null); }} onClose={() => setAvailOpen(false)} />}
      {!diving && (
        <nav className="region-chips" aria-label="지역 목록">
          {[...GLOBE_ITEMS].sort((a, b) => Number(b.active) - Number(a.active)).map((r) => (
            <button key={r.id} className={`${r.active ? "active" : ""} ${sel && (globeItemOf(sel.id)?.id ?? sel.id) === r.id ? "sel" : ""}`} onClick={() => setSel(r)}>
              {r.name}
              {!r.active && <small>준비 중</small>}
              {r.active && badges[r.id] && <small className={`avail ${badges[r.id].startsWith("✓") ? "all" : badges[r.id].startsWith("0/") ? "zero" : ""}`}>{badges[r.id]}</small>}
              {r.active && mpOn ? (
                <span className={countOf(r.id) ? "online-count" : "online-count zero"} title={`지금 이 지역에서 ${countOf(r.id)}명 걷는 중`}>
                  {countOf(r.id)}명
                </span>
              ) : null}
            </button>
          ))}
        </nav>
      )}
      {!sel && (
        <p className="globe-hint">
          {isTouchDevice() ? "드래그로 돌리기 · 두 손가락으로 확대" : "드래그로 돌리기 · 휠로 확대"} · 주황색 지점이 지금 걸을 수 있는 곳입니다
        </p>
      )}
      {gear && <GearPanel onClose={() => setGear(false)} />}
      <div className={fade ? "globe-fade on" : "globe-fade"} />
    </div>
  );
}

/** 지구본: 내 레벨·장비로 지금 갈 수 있는 코스를 지역별로 (v2.51). 다녀온 코스는 ✓, 아래에 곧 열리는 코스 */
function AvailPanel({ ctx, onPick, onClose }: { ctx: CourseCtx; onPick: (regionId: string) => void; onClose: () => void }) {
  const open = COURSES.filter((c) => courseState(c, ctx).open);
  const byRegion = new Map<string, typeof open>();
  for (const c of open) byRegion.set(c.regionId, [...(byRegion.get(c.regionId) ?? []), c]);
  const next = nextCourses(ctx, 4);
  return (
    <aside className="avail-panel" role="dialog" aria-label="갈 수 있는 코스">
      <button className="x" onClick={onClose} aria-label="닫기">✕</button>
      <h2>레벨 {ctx.level} · 갈 수 있는 코스 {open.length}개</h2>
      <p className="sub">✓ 는 다녀온 코스. 지역을 누르면 지구본에서 그 지역 카드가 열립니다.</p>
      {[...byRegion.entries()].map(([rid, list]) => {
        const reg = REGIONS.find((r) => r.id === rid);
        return (
          <section key={rid}>
            <button className="rg" onClick={() => onPick(rid)}>
              {reg?.name ?? rid} <small>{list.filter((c) => ctx.completed[c.id]).length}/{list.length} 다녀옴</small>
            </button>
            <ul>
              {list.map((c) => {
                const cs = courseState(c, ctx);
                return (
                  <li key={c.id} className={cs.done ? "done" : ""}>
                    <span className="tier-badge sm" style={{ background: tierOf(c).color }}>{tierOf(c).name}</span>
                    <span className="nm">{c.name}</span>
                    <span className="st">
                      {cs.done ? "✓" : ""}
                      {!cs.warmOk ? " ❄" : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {next.length > 0 && (
        <section className="next">
          <h3>곧 열리는 코스</h3>
          <ul>
            {next.map((c) => (
              <li key={c.id}>
                <span className="lv">Lv {c.level}</span>
                <span className="nm">{c.name}</span>
                <span className="st">{REGIONS.find((r) => r.id === c.regionId)?.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
