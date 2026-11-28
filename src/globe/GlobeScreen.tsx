"use client";
/* eslint-disable react-hooks/immutability -- useFrame 루프에서 three.js 객체를 직접 갱신 */

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { CAI_INFO, COURSES } from "../game/catalog";
import { GainsFeed, GearPanel, LevelUpBanner, PlayerBadge } from "../game/GameUI";
import { isTouchDevice } from "../lookdev/touchInput";
import { latLonToVec, REGIONS, type Region } from "./regions";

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

// ---------- 스팟 표시 ----------
function Pin({ r, selected, onSelect }: { r: Region; selected: boolean; onSelect: (r: Region) => void }) {
  const ring = useRef<THREE.Mesh>(null);
  const root = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const { pos, quat } = useMemo(() => {
    const p = new THREE.Vector3(...latLonToVec(r.lat, r.lon, 1));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
    return { pos: p, quat: q };
  }, [r]);
  useFrame(({ clock, camera }) => {
    // 카메라 거리에 비례해 크기를 맞춰 화면에서 늘 비슷한 크기로 보이게
    if (root.current) root.current.scale.setScalar(THREE.MathUtils.clamp((camera.position.length() - 1) / 2.3, 0.04, 1.4));
    if (!ring.current) return;
    const t = (clock.elapsedTime * 0.8) % 1;
    ring.current.scale.setScalar(1 + t * 2.2);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
  });
  const color = r.active ? "#ff8a3d" : "#f3efe6";
  const s = selected || hover ? 1.35 : 1;
  return (
    <group ref={root} position={pos} quaternion={quat}>
      <mesh position-y={0.025 * s}>
        <cylinderGeometry args={[0.003, 0.003, 0.05 * s, 6]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh
        position-y={0.055 * s}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(r);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = "";
        }}
      >
        <sphereGeometry args={[0.014 * s, 16, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {r.active && (
        <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.002}>
          <ringGeometry args={[0.016, 0.022, 32]} />
          <meshBasicMaterial color="#ff8a3d" transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

/** 지명 라벨: DOM 오버레이, 지구 뒤쪽이면 숨김 */
function PinLabels({ selected }: { selected: string | null }) {
  const { camera, gl, size } = useThree();
  const els = useRef<HTMLDivElement[]>([]);
  const pts = useMemo(() => REGIONS.map((r) => new THREE.Vector3(...latLonToVec(r.lat, r.lon, 1.07))), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!parent) return;
    els.current = REGIONS.map((r) => {
      const d = document.createElement("div");
      d.className = r.active ? "glabel active" : "glabel";
      d.textContent = r.name;
      parent.appendChild(d);
      return d;
    });
    const nodes = els.current;
    return () => nodes.forEach((n) => n.remove());
  }, [gl]);
  useFrame(() => {
    // 겹치는 라벨 처리: 선택 > 지금 갈 수 있는 곳 > 나머지 순으로 자리를 잡고, 겹치면 아래·오른쪽·왼쪽으로 옮겨 보고 안 되면 숨김
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const order = REGIONS.map((_, i) => i).sort((a, b) => prio(b) - prio(a));
    function prio(i: number) {
      return (REGIONS[i].id === selected ? 2 : 0) + (REGIONS[i].active ? 1 : 0);
    }
    for (const i of order) {
      const el = els.current[i];
      if (!el) continue;
      const p = pts[i];
      const facing = p.clone().normalize().dot(v.copy(camera.position).sub(p).normalize());
      v.copy(p).project(camera);
      el.classList.toggle("sel", REGIONS[i].id === selected);
      if (facing <= 0.12) {
        el.style.display = "none";
        continue;
      }
      el.style.display = "block";
      const w = el.offsetWidth || 60;
      const h = el.offsetHeight || 16;
      const cx = (v.x * 0.5 + 0.5) * size.width;
      const cy = (-v.y * 0.5 + 0.5) * size.height;
      let ok = false;
      for (const [dx, dy] of [[0, -1.3], [0, 0.9], [0.62, -0.2], [-0.62, -0.2]]) {
        const x0 = cx - w / 2 + dx * w;
        const y0 = cy + dy * h - h / 2;
        const box = { x0, y0, x1: x0 + w, y1: y0 + h };
        if (placed.every((q) => box.x1 < q.x0 || box.x0 > q.x1 || box.y1 < q.y0 || box.y0 > q.y1)) {
          placed.push(box);
          el.style.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px)`;
          ok = true;
          break;
        }
      }
      el.style.opacity = ok ? String(Math.min(1, (facing - 0.12) * 5)) : "0";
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
  const [diving, setDiving] = useState(false);
  const [fade, setFade] = useState(false);
  const [gear, setGear] = useState(false);
  const dolomiti = REGIONS.find((r) => r.id === "dolomiti")!;

  const enter = () => {
    if (!sel?.active) return;
    setDiving(true);
  };

  return (
    <div className="globe-stage">
      <Canvas camera={{ fov: 35, near: 0.01, far: 200 }} dpr={isTouchDevice() ? 1 : [1, 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={() => setSel(null)}>
        <Stars />
        <Suspense fallback={null}>
          <Earth />
        </Suspense>
        {REGIONS.map((r) => (
          <Pin key={r.id} r={r} selected={sel?.id === r.id} onSelect={setSel} />
        ))}
        <PinLabels selected={sel?.id ?? null} />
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
      </header>
      <div className="globe-badge">
        <PlayerBadge onGear={() => setGear(true)} onCourses={() => setSel(dolomiti)} />
      </div>
      <GainsFeed />
      <LevelUpBanner />

      {sel && !diving && (
        <aside className="region-card" role="dialog" aria-label={sel.name}>
          <button className="x" onClick={() => setSel(null)} aria-label="닫기">✕</button>
          <small>{sel.country}</small>
          <h2>{sel.name}</h2>
          <p>{sel.desc}</p>
          {sel.id === "dolomiti" ? (
            <ul className="rc-courses">
              {COURSES.map((c) => (
                <li key={c.id}>
                  <span className={`cai cai-${c.cai}`}>{c.cai}</span>
                  <span className="nm">{c.name}</span>
                  <span className="st">{c.playable ? CAI_INFO[c.cai].stars : "준비 중"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hl">대표 코스: {sel.highlight}</p>
          )}
          {sel.active ? (
            <button className="go" onClick={enter}>입장하기</button>
          ) : (
            <span className="soon">준비 중인 지역입니다</span>
          )}
        </aside>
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
