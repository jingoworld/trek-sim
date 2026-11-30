"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { parseRef, type Slot } from "../game/catalog";
import { defaultAppearance, hairHex, skinHex, type Appearance } from "../game/appearance";
import { makeFlatMaterial } from "./materials";

// 트레커 캐릭터: 머리가 조금 크고 손발이 뭉툭한 로우폴리 스타일. 성별·피부·머리 + 입은 장비(브랜드 상품의 모양·색)가 그대로 보인다.
export interface CharacterHandle {
  root: THREE.Group;
  /** phase: 걸음 주기(라디안), amount: 0=서 있음 ~ 1=걷기, rest: 0~1 지쳐서 주저앉음 */
  pose: (phase: number, amount: number, rest?: number, climb?: number, roped?: boolean) => void;
}

/** 카라비너에서 하네스까지 이어지는 슬링 (to: 카라비너 기준 하네스 위치) */
function Sling({ to, material }: { to: [number, number, number]; material: THREE.Material }) {
  const v = new THREE.Vector3(...to);
  const len = v.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
  return (
    <mesh material={material} position={v.clone().multiplyScalar(0.5)} quaternion={q}>
      <cylinderGeometry args={[0.012, 0.012, len, 4]} />
    </mesh>
  );
}

/** 성별 체형 (m) */
const BODY = {
  male: { hip: 0.9, legX: 0.11, thighR: 0.1, shinR: 0.088, torsoY: 1.24, torsoR: 0.205, torsoLen: 0.34, torsoSX: 1.14, hipsSX: 1.0,
    shoulderX: 0.29, shoulderY: 1.45, armR: 0.07, headY: 1.71, headR: 0.17, handR: 0.07, foot: 1 },
  female: { hip: 0.86, legX: 0.1, thighR: 0.097, shinR: 0.08, torsoY: 1.18, torsoR: 0.182, torsoLen: 0.3, torsoSX: 1.0, hipsSX: 1.12,
    shoulderX: 0.245, shoulderY: 1.37, armR: 0.058, headY: 1.64, headR: 0.164, handR: 0.06, foot: 0.9 },
};

const DARK = "#2a2c30";

/** 색(sRGB hex) → 툰 재질. 같은 색은 한 번만 만들어 모든 캐릭터·미리보기가 함께 씀 */
const MATS = new Map<string, THREE.Material>();
function mat(hexColor: string) {
  let m = MATS.get(hexColor);
  if (!m) {
    const c = new THREE.Color(hexColor).convertLinearToSRGB();
    m = makeFlatMaterial(c.r, c.g, c.b, "ch-" + hexColor, true);
    m.side = THREE.DoubleSide; // 열린 원통(머리카락·챙)도 안쪽이 보이게
    MATS.set(hexColor, m);
  }
  return m;
}

const shade = (h: string, k: number) => "#" + new THREE.Color(h).multiplyScalar(k).getHexString();

interface Props {
  equipped: Record<Slot, string>;
  look?: Appearance | null;
}

const Character = forwardRef<CharacterHandle, Props>(function Character({ equipped, look }, ref) {
  const root = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const lanyard = useRef<THREE.Group>(null);
  const clipA = useRef<THREE.Group>(null);
  const clipB = useRef<THREE.Group>(null);

  const a = look ?? defaultAppearance();
  const B = BODY[a.gender];
  const skin = skinHex(a.skin);
  const hair = hairHex(a.hairColor);

  // 입은 것: 칸마다 상품 모양(kind)과 색
  const w = useMemo(() => {
    const get = (s: Slot) => {
      const { gear, swatch } = parseRef(equipped[s]);
      return { kind: gear?.kind ?? "none", c: swatch?.c ?? "#888888", c2: swatch?.c2 ?? DARK, liters: gear?.liters ?? 15, tags: gear?.tags ?? [] };
    };
    return {
      shoes: get("shoes"), poles: get("poles"), pack: get("pack"), jacket: get("jacket"), safety: get("safety"),
      lamp: get("lamp"), hat: get("hat"), top: get("top"), pants: get("pants"), glasses: get("glasses"),
    };
  }, [equipped]);

  const helmet = w.safety.tags.includes("helmet");
  const harness = w.safety.tags.includes("harness");
  const jacketOn = w.jacket.kind !== "none";
  const shirt = jacketOn ? w.jacket.c : w.top.c;
  const sleeveLower = jacketOn || w.top.kind === "long" ? shirt : skin;
  const shorts = w.pants.kind === "shorts";
  const hatOn = !helmet && w.hat.kind !== "none";
  const covered = helmet || hatOn; // 정수리를 덮는 것이 있으면 머리 윗부분을 숨김

  useImperativeHandle(ref, () => ({
    get root() {
      return root.current!;
    },
    pose(phase: number, amount: number, rest = 0, climb = 0, roped = false) {
      const s = Math.sin(phase) * 0.6 * amount * (1 - rest) * (1 - climb);
      // 비아페라타: 하네스에 달린 랜야드 두 개를 쇠줄에 걸고, 오를 때 번갈아 옮겨 검
      if (lanyard.current) lanyard.current.visible = roped;
      if (roped && clipA.current && clipB.current) {
        const swap = Math.sin(phase * 0.5) > 0;
        clipA.current.position.z = swap ? 0.35 : -0.05;
        clipB.current.position.z = swap ? -0.05 : 0.35;
      }
      const knee = Math.sin(phase) * 0.55 * amount;
      const reach = Math.sin(phase) * 0.5 * amount;
      if (legL.current) legL.current.rotation.x = s - 1.45 * rest + (-0.55 - knee) * climb;
      if (legR.current) legR.current.rotation.x = -s - 1.45 * rest + (-0.55 + knee) * climb;
      if (armL.current) armL.current.rotation.x = (-s * 0.8 - 0.5 * rest) * (1 - climb) + (-2.5 + reach) * climb;
      if (armR.current) armR.current.rotation.x = (s * 0.8 - 0.5 * rest) * (1 - climb) + (-2.5 - reach) * climb;
      if (body.current) {
        body.current.position.y = Math.abs(Math.cos(phase)) * 0.04 * amount * (1 - rest) - 0.72 * rest;
        body.current.rotation.x = 0.25 * rest + Math.sin(phase * 0.3) * 0.03 * rest + 0.3 * climb;
      }
    },
  }));

  const cap = (r: number, len: number) => <capsuleGeometry args={[r, len, 4, 10]} />;
  const H = B.headR;

  // ---------- 신발 ----------
  const shoe = () => {
    const { kind, c, c2 } = w.shoes;
    const f = B.foot;
    const sole = kind === "runner" ? 0.06 : 0.035;
    return (
      <group position={[0, -B.hip + 0.06, 0.045]} scale={[f, 1, f]}>
        <mesh position-y={-0.045 + sole / 2 - 0.01} material={mat(kind === "sneaker" || kind === "runner" ? c2 : DARK)}>
          <boxGeometry args={[0.16, sole, 0.31]} />
        </mesh>
        <mesh position-y={0.01 + (kind === "runner" ? 0.015 : 0)} material={mat(c)}>
          <boxGeometry args={[0.145, kind === "sneaker" || kind === "runner" ? 0.09 : 0.11, 0.29]} />
        </mesh>
        {kind === "hiker" && (
          <mesh position={[0, -0.01, 0.13]} material={mat(c2)}>
            <boxGeometry args={[0.15, 0.06, 0.05]} />
          </mesh>
        )}
        {kind === "approach" && (
          <mesh position-y={-0.025} material={mat(c2)}>
            <boxGeometry args={[0.152, 0.04, 0.3]} />
          </mesh>
        )}
        {kind === "mid" && (
          <mesh position={[0, 0.1, -0.03]} material={mat(c)}>
            <cylinderGeometry args={[0.078, 0.082, 0.14, 10]} />
          </mesh>
        )}
      </group>
    );
  };

  // ---------- 머리카락 ----------
  const hairMesh = () => {
    const st = a.hair;
    const cm = mat(hair);
    const out: React.ReactNode[] = [];
    if (st !== "bald" && !covered)
      out.push(
        <group key="cap">
          {/* 정수리~뒤통수: 뒤로 갈수록 깊이 내려옴 (앞머리는 이마까지만, 눈은 가리지 않음) */}
          <mesh position={[0, 0.02, -0.01]} rotation-x={-0.35} material={cm}>
            <sphereGeometry args={[H * (st === "crew" ? 1.03 : 1.07), 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          </mesh>
        </group>
      );
    if (st === "curly" && !covered)
      for (let i = 0; i < 9; i++) {
        const t = (i / 9) * Math.PI * 2;
        out.push(
          <mesh key={"c" + i} position={[Math.sin(t) * H * 0.72, H * 0.62 + (i % 2) * 0.02, Math.cos(t) * H * 0.72 - 0.02]} material={cm}>
            <sphereGeometry args={[0.048, 8, 6]} />
          </mesh>
        );
      }
    if (st === "side" && !covered)
      out.push(
        <mesh key="side" position={[0.04, H * 0.86, 0.05]} rotation={[0.5, 0, -0.4]} material={cm}>
          <boxGeometry args={[0.16, 0.05, 0.12]} />
        </mesh>
      );
    // 뒤·옆으로 내려오는 머리 (모자·헬멧을 써도 보임)
    if (st === "bob" || st === "long")
      out.push(
        <mesh key="skirt" position-y={st === "long" ? -0.1 : -0.04} material={cm}>
          <cylinderGeometry args={[H * 1.08, H * (st === "long" ? 1.0 : 1.1), st === "long" ? 0.34 : 0.17, 16, 1, true, Math.PI * 0.32, Math.PI * 1.36]} />
        </mesh>
      );
    if (st === "ponytail")
      out.push(
        <group key="pt" position={[0, 0.01, -H * 0.95]}>
          <mesh material={cm}>
            <sphereGeometry args={[0.04, 8, 6]} />
          </mesh>
          <mesh position={[0, -0.12, -0.04]} rotation-x={0.3} material={cm}>
            {cap(0.042, 0.16)}
          </mesh>
        </group>
      );
    if (st === "bun" && !helmet)
      out.push(
        <mesh key="bun" position={[0, H * 0.7, -H * 0.6]} material={cm}>
          <sphereGeometry args={[0.065, 10, 8]} />
        </mesh>
      );
    if (st === "braid")
      for (let i = 0; i < 5; i++)
        out.push(
          <mesh key={"b" + i} position={[0, -0.02 - i * 0.065, -H * 0.98 - i * 0.012]} material={cm}>
            <sphereGeometry args={[0.042 - i * 0.003, 8, 6]} />
          </mesh>
        );
    if (a.gender === "male" && a.beard)
      out.push(
        <mesh key="beard" position={[0, -0.03, 0.008]} rotation-x={Math.PI} material={cm}>
          <sphereGeometry args={[H * 1.03, 14, 8, -Math.PI * 0.3, Math.PI * 0.6, 0, Math.PI * 0.36]} />
        </mesh>
      );
    return out;
  };

  // ---------- 모자 ----------
  const hatMesh = () => {
    if (!hatOn) return null;
    const { kind, c, c2 } = w.hat;
    const m = mat(c);
    if (kind === "safari")
      return (
        <group position-y={H * 0.55}>
          <mesh position-y={0.05} material={m}>
            <cylinderGeometry args={[H * 0.82, H * 0.92, 0.1, 16]} />
          </mesh>
          <mesh material={m}>
            <cylinderGeometry args={[H * 1.55, H * 1.55, 0.015, 20]} />
          </mesh>
        </group>
      );
    if (kind === "booney")
      return (
        <group position-y={H * 0.5}>
          <mesh position-y={0.06} material={m}>
            <cylinderGeometry args={[H * 0.85, H * 0.95, 0.11, 16]} />
          </mesh>
          <mesh position-y={-0.01} material={m}>
            <cylinderGeometry args={[H * 1.0, H * 1.75, 0.06, 20, 1, true]} />
          </mesh>
        </group>
      );
    if (kind === "trucker")
      return (
        <group>
          <mesh position-y={0.01} material={m}>
            <sphereGeometry args={[H * 1.08, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          </mesh>
          <mesh position={[0, H * 0.45, H * 0.72]} rotation-x={-0.35} material={mat(c2)}>
            <boxGeometry args={[H * 1.1, H * 0.5, 0.02]} />
          </mesh>
          <mesh position={[0, 0.03, H + 0.05]} rotation-x={0.12} material={m}>
            <boxGeometry args={[H * 1.4, 0.015, 0.13]} />
          </mesh>
        </group>
      );
    // beanie
    return (
      <group>
        <mesh position-y={0.015} material={m}>
          <sphereGeometry args={[H * 1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        </mesh>
        <mesh position-y={0.02} material={mat(shade(c, 0.8))}>
          <cylinderGeometry args={[H * 1.12, H * 1.12, 0.06, 16, 1, true]} />
        </mesh>
      </group>
    );
  };

  // ---------- 겉옷 장식 ----------
  const jacketDetail = () => {
    const { kind, c, c2 } = w.jacket;
    const out: React.ReactNode[] = [];
    if (kind === "shell" || kind === "wind" || kind === "soft")
      out.push(
        <mesh key="zip" position={[0, B.torsoY, B.torsoR * 0.86]} material={mat(kind === "shell" ? c2 : shade(c, 0.7))}>
          <boxGeometry args={[0.014, B.torsoLen + 0.28, 0.012]} />
        </mesh>
      );
    if (kind === "shell")
      out.push(
        <mesh key="hood" position={[0, B.shoulderY + 0.04, -0.07]} rotation-x={-0.4} material={mat(c)}>
          <torusGeometry args={[0.1, 0.045, 6, 12, Math.PI]} />
        </mesh>
      );
    if (kind === "soft" || kind === "wind")
      out.push(
        <mesh key="collar" position-y={B.shoulderY + 0.03} material={mat(c)}>
          <cylinderGeometry args={[0.075, 0.09, 0.07, 12, 1, true]} />
        </mesh>
      );
    if (kind === "puff")
      [-0.14, -0.02, 0.1, 0.22].forEach((dy, i) =>
        out.push(
          <mesh key={"p" + i} position-y={B.torsoY + dy} scale={[B.torsoSX * 1.04, 1, 0.92]} rotation-x={Math.PI / 2} material={mat(shade(c, 0.82))}>
            <torusGeometry args={[B.torsoR * 1.02, 0.022, 6, 18]} />
          </mesh>
        )
      );
    return out;
  };

  const packS = 0.85 + w.pack.liters / 100;
  const torsoZ = 0.85;

  // 모델은 +z 방향을 바라봄
  return (
    <group ref={root}>
      {/* 발밑 그림자 */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} renderOrder={1}>
        <circleGeometry args={[0.55, 20]} />
        <meshBasicMaterial color="#000" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <group ref={body}>
        {/* 다리 (엉덩이 관절 기준): 허벅지·정강이·신발 */}
        {[
          [legL, -B.legX],
          [legR, B.legX],
        ].map(([r, x], i) => (
          <group key={i} ref={r as React.RefObject<THREE.Group>} position={[x as number, B.hip, 0]}>
            <mesh position-y={-0.2} material={mat(w.pants.c)}>
              {cap(B.thighR, 0.26)}
            </mesh>
            <mesh position-y={-0.56} material={mat(shorts ? skin : w.pants.c)}>
              {cap(B.shinR, 0.3)}
            </mesh>
            {shoe()}
          </group>
        ))}
        {/* 골반 */}
        <mesh position-y={B.hip + 0.04} scale={[B.hipsSX, 0.62, 0.78]} material={mat(w.pants.c)}>
          <sphereGeometry args={[0.185, 14, 10]} />
        </mesh>
        {/* 몸통 */}
        <mesh position-y={B.torsoY} scale={[B.torsoSX, 1, torsoZ]} material={mat(shirt)}>
          {cap(B.torsoR, B.torsoLen)}
        </mesh>
        {/* 반팔·긴팔 티셔츠만 입었을 때 목둘레 */}
        {!jacketOn && (
          <mesh position-y={B.shoulderY + 0.01} material={mat(shade(shirt, 0.85))}>
            <torusGeometry args={[0.075, 0.015, 6, 14]} />
          </mesh>
        )}
        {jacketDetail()}
        {/* 목 */}
        <mesh position-y={B.shoulderY + 0.06} material={mat(skin)}>
          <cylinderGeometry args={[0.055, 0.06, 0.1, 10]} />
        </mesh>
        {/* 배낭: 용량이 클수록 크게, 위 덮개·어깨끈은 보조색 */}
        <group position={[0, B.torsoY + 0.04, -(B.torsoR * torsoZ + 0.1 * packS)]} scale={packS}>
          <mesh material={mat(w.pack.c)}>
            <boxGeometry args={[0.32, 0.48, 0.2]} />
          </mesh>
          <mesh position={[0, 0.27, 0.01]} material={mat(w.pack.c2)}>
            <boxGeometry args={[0.28, 0.07, 0.18]} />
          </mesh>
          <mesh position={[0, -0.1, 0.11]} material={mat(w.pack.c2)}>
            <boxGeometry args={[0.2, 0.14, 0.03]} />
          </mesh>
        </group>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * 0.11, B.torsoY + 0.05, 0]} rotation-y={Math.PI / 2} scale={[torsoZ * 1.05, 1, 1]} material={mat(shade(w.pack.c, 0.7))}>
            <torusGeometry args={[B.torsoR * 1.02, 0.016, 4, 16, Math.PI]} />
          </mesh>
        ))}
        {/* 하네스 (비아페라타 세트) */}
        {harness && (
          <mesh position-y={B.hip + 0.06} rotation-x={Math.PI / 2} scale={[B.hipsSX, 1, 1]} material={mat(w.safety.c2)}>
            <torusGeometry args={[0.19, 0.025, 6, 16]} />
          </mesh>
        )}
        {harness && (
          <group ref={lanyard} visible={false}>
            <group ref={clipA} position={[-0.82, 1.08, 0.35]}>
              <mesh material={mat("#bfc4cc")} rotation-y={Math.PI / 2}>
                <torusGeometry args={[0.04, 0.009, 4, 10]} />
              </mesh>
              <Sling to={[0.82, -0.12, -0.35]} material={mat("#f07020")} />
            </group>
            <group ref={clipB} position={[-0.82, 1.08, -0.05]}>
              <mesh material={mat("#bfc4cc")} rotation-y={Math.PI / 2}>
                <torusGeometry args={[0.04, 0.009, 4, 10]} />
              </mesh>
              <Sling to={[0.82, -0.12, 0.05]} material={mat("#f07020")} />
            </group>
          </group>
        )}
        {/* 머리 */}
        <group position-y={B.headY}>
          <mesh scale={[1, 1.06, 1]} material={mat(skin)}>
            <sphereGeometry args={[H, 18, 14]} />
          </mesh>
          {/* 눈·눈썹 */}
          {[-1, 1].map((sx) => (
            <group key={sx}>
              <mesh position={[sx * H * 0.34, 0.005, H * 0.92]} material={mat("#1b1b1f")}>
                <sphereGeometry args={[0.016, 8, 6]} />
              </mesh>
              <mesh position={[sx * H * 0.34, 0.04, H * 0.9]} rotation-z={sx * (a.gender === "female" ? 0.12 : -0.05)} material={mat(hair)}>
                <boxGeometry args={[0.04, a.gender === "female" ? 0.008 : 0.012, 0.01]} />
              </mesh>
            </group>
          ))}
          {/* 코 */}
          <mesh position={[0, -0.02, H * 0.98]} material={mat(shade(skin, 0.92))}>
            <sphereGeometry args={[0.016, 6, 5]} />
          </mesh>
          {hairMesh()}
          {hatMesh()}
          {/* 선글라스 */}
          {w.glasses.kind !== "none" && (
            <group position={[0, 0.008, H * 0.9]}>
              <mesh material={mat(w.glasses.c2)}>
                <boxGeometry args={[H * 1.55, 0.045, 0.025]} />
              </mesh>
              <mesh position-y={0.026} material={mat(w.glasses.c)}>
                <boxGeometry args={[H * 1.6, 0.01, 0.03]} />
              </mesh>
              {w.glasses.kind === "glacier" &&
                [-1, 1].map((sx) => (
                  <mesh key={sx} position={[sx * H * 0.82, 0, -0.05]} material={mat(w.glasses.c)}>
                    <boxGeometry args={[0.015, 0.045, 0.08]} />
                  </mesh>
                ))}
            </group>
          )}
          {/* 헬멧 */}
          {helmet && (
            <mesh position-y={0.02} material={mat(w.safety.c)}>
              <sphereGeometry args={[H * 1.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            </mesh>
          )}
          {/* 헤드랜턴: 이마 띠 + 램프 */}
          {w.lamp.kind === "lamp" && (
            <group position-y={helmet ? 0.07 : 0.05}>
              <mesh rotation-x={Math.PI / 2} material={mat(DARK)}>
                <torusGeometry args={[H * (helmet ? 1.15 : 1.04), 0.01, 4, 18]} />
              </mesh>
              <mesh position-z={H * (helmet ? 1.15 : 1.04)} material={mat(w.lamp.c)}>
                <boxGeometry args={[0.08, 0.05, 0.04]} />
              </mesh>
              <mesh position-z={H * (helmet ? 1.15 : 1.04) + 0.021}>
                <circleGeometry args={[0.018, 10]} />
                <meshBasicMaterial color="#fff6c8" />
              </mesh>
            </group>
          )}
        </group>
        {/* 팔 (어깨 관절 기준): 윗팔·아랫팔(소매)·손 + 스틱 */}
        {[
          [armL, -B.shoulderX],
          [armR, B.shoulderX],
        ].map(([r, x], i) => (
          <group key={i} ref={r as React.RefObject<THREE.Group>} position={[x as number, B.shoulderY, 0]}>
            <mesh position-y={-0.13} material={mat(shirt)}>
              {cap(B.armR + 0.004, 0.18)}
            </mesh>
            <mesh position-y={-0.37} material={mat(sleeveLower)}>
              {cap(B.armR * 0.9, 0.18)}
            </mesh>
            <mesh position={[0, -0.55, 0.02]} material={mat(harness ? DARK : skin)}>
              <sphereGeometry args={[B.handR, 8, 6]} />
            </mesh>
            {w.poles.kind !== "none" && (
              <group position={[0, -0.55, 0.06]} rotation-x={0.35}>
                <mesh position-y={-0.42} material={mat(w.poles.c)}>
                  <cylinderGeometry args={[0.012, 0.009, 0.9, 5]} />
                </mesh>
                <mesh position-y={0.02} material={mat(w.poles.c2)}>
                  <cylinderGeometry args={[0.02, 0.02, 0.12, 6]} />
                </mesh>
              </group>
            )}
          </group>
        ))}
      </group>
    </group>
  );
});

export default Character;
