"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import Character, { type CharacterHandle } from "../lookdev/Character";
import type { Rig } from "../character/rig";
import { CLASSES, type Accessory, type ClassId } from "./save/classes";

/**
 * 직업 고정 외형: 본편 캐릭터(몸·옷) + 직업 상징 소품 + 체격 배율.
 * 소품은 뼈에 직접 붙여 걷기·스킬 동작을 그대로 따라감 (쉬는 자세의 뼈는 회전 0 → 뼈 기준 위치 = 관절에서 떨어진 거리).
 */
const toon = (c: string) => new THREE.MeshToonMaterial({ color: c });

function headFrame(rig: Rig) {
  const S = rig.spec;
  return { y: S.headH * 0.4, z: 0.014, a: S.headW / 2, b: S.headH / 2, d: S.headD / 2 };
}

function buildAccessory(kind: Accessory, rig: Rig): { bone: keyof Rig["bones"]; obj: THREE.Object3D } {
  const g = new THREE.Group();
  const h = headFrame(rig);
  if (kind === "tieBand") {
    // 넥타이 머리띠: 이마를 두른 붉은 띠 + 뒤통수에 늘어진 두 가닥
    const mat = toon("#c8372d");
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.034, 24, 1, true), mat);
    band.material.side = THREE.DoubleSide;
    band.scale.set(h.a * 1.06, 1, h.d * 1.06);
    band.position.set(0, h.y + h.b * 0.42, h.z);
    band.rotation.x = -0.12;
    g.add(band);
    for (const [sx, rz, len] of [
      [-1, 0.35, 0.16],
      [1, -0.2, 0.12],
    ] as const) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.028, len, 0.006), mat);
      tail.geometry.translate(0, -len / 2, 0);
      tail.position.set(sx * 0.012, h.y + h.b * 0.3, h.z - h.d * 1.04);
      tail.rotation.set(0.5, 0, rz);
      g.add(tail);
    }
    return { bone: "head", obj: g };
  }
  if (kind === "roundGlasses") {
    // 둥근 금테 안경: 눈은 그리지 않고 렌즈 반사로만 (얼굴 최소화 규칙)
    const frame = toon("#c9a44a");
    const lens = new THREE.MeshBasicMaterial({ color: "#dff1ff", transparent: true, opacity: 0.75 });
    const y = h.y - h.b * 0.02;
    const z = h.z + h.d * 1.0;
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0035, 5, 18), frame);
      ring.position.set(sx * 0.029, y, z);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.019, 16), lens);
      glass.position.set(sx * 0.029, y, z + 0.001);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, h.d * 1.3), frame);
      temple.position.set(sx * h.a * 0.98, y + 0.004, z - h.d * 0.62);
      g.add(ring, glass, temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.004, 0.004), frame);
    bridge.position.set(0, y + 0.006, z);
    g.add(bridge);
    return { bone: "head", obj: g };
  }
  if (kind === "stethoscope") {
    // 청진기: 목에 건 고리 + 가슴 앞으로 늘어진 두 관 + 은색 판
    const tube = toon("#2a2c30");
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.006, 6, 24, Math.PI * 1.25), tube);
    ring.rotation.set(Math.PI / 2, 0, Math.PI * 1.125 + Math.PI / 2);
    ring.position.set(0, -0.015, 0.0);
    g.add(ring);
    const ends: [number, number][] = [
      [-0.055, 0.045],
      [0.055, 0.045],
    ];
    for (const [x, z] of ends) {
      const a = new THREE.Vector3(x, -0.015, z);
      const b = new THREE.Vector3(x * 0.4, -0.2, 0.115);
      const len = a.distanceTo(b);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, len, 5), tube);
      c.position.copy(a).add(b).multiplyScalar(0.5);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
      g.add(c);
    }
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 14), toon("#c9ccd2"));
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, -0.215, 0.12);
    g.add(disc);
    return { bone: "neck", obj: g };
  }
  // scarf: 목에 두른 두꺼운 스카프 + 앞으로 늘어진 끝자락
  const mat = toon("#d0683a");
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.026, 8, 22), mat);
  wrap.rotation.x = Math.PI / 2;
  wrap.scale.set(1, 1, 0.8);
  wrap.position.set(0, 0.0, 0.005);
  const end = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.016), mat);
  end.geometry.translate(0, -0.065, 0);
  end.position.set(0.035, -0.01, 0.075);
  end.rotation.set(0.25, 0, 0.12);
  g.add(wrap, end);
  return { bone: "neck", obj: g };
}

const ClassFigure = forwardRef<CharacterHandle, { cls: ClassId }>(function ClassFigure({ cls }, ref) {
  const inner = useRef<CharacterHandle>(null);
  const def = CLASSES[cls];
  // 안쪽 캐릭터 핸들이 바뀌어도(장비 변경) 늘 최신 것을 가리키게
  useImperativeHandle(
    ref,
    () => ({
      get root() {
        return inner.current!.root;
      },
      get rig() {
        return inner.current!.rig;
      },
      get tris() {
        return inner.current!.tris;
      },
      pose: (...a: Parameters<CharacterHandle["pose"]>) => inner.current!.pose(...a),
    }),
    []
  );
  const look = useMemo(() => def.appearance, [def]);
  useEffect(() => {
    const c = inner.current;
    if (!c) return;
    c.root.scale.set(def.build[0], def.build[1], def.build[0]);
    const added = def.accessories.map((k) => {
      const { bone, obj } = buildAccessory(k, c.rig);
      c.rig.bones[bone].add(obj);
      return { bone, obj };
    });
    return () => {
      for (const { bone, obj } of added) {
        c.rig.bones[bone].remove(obj);
        obj.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();
          }
        });
      }
    };
  }, [def]);
  return <Character ref={inner} equipped={def.equipped} look={look} />;
});

export default ClassFigure;
