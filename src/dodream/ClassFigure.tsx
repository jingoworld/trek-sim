"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import Character, { type CharacterHandle } from "../lookdev/Character";
import type { Rig } from "../character/rig";
import { SKINS } from "../game/appearance";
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

function buildAccessory(kind: Accessory, rig: Rig, skin: string): { bone: keyof Rig["bones"]; obj: THREE.Object3D } {
  const g = new THREE.Group();
  const h = headFrame(rig);
  const J = rig.spec.joint;
  /** 가슴 뼈 기준 목 밑 높이 */
  const neckY = J.neck.y - J.chest.y;
  if (kind === "dressShirt") {
    // 단추 두 개 푼 와이셔츠: 흰 깃 두 장이 벌어지고, 그 사이로 살이 보이는 V, 아래로 단추
    const white = toon("#fbfaf6");
    const skinMat = toon(skin);
    const z = 0.103;
    const vTop = neckY - 0.005;
    const vDepth = 0.115;
    const v = new THREE.Shape();
    v.moveTo(-0.042, 0);
    v.lineTo(0.042, 0);
    v.lineTo(0, -vDepth);
    v.closePath();
    const vm = new THREE.Mesh(new THREE.ShapeGeometry(v), skinMat);
    vm.position.set(0, vTop, z);
    vm.rotation.x = -0.12;
    g.add(vm);
    for (const sx of [-1, 1]) {
      // 깃: 목 옆에서 바깥 아래로 펼쳐진 삼각 판
      const c = new THREE.Shape();
      c.moveTo(0, 0);
      c.lineTo(sx * 0.07, -0.02);
      c.lineTo(sx * 0.012, -0.085);
      c.closePath();
      const cm = new THREE.Mesh(new THREE.ShapeGeometry(c), white);
      (cm.material as THREE.Material).side = THREE.DoubleSide;
      cm.position.set(sx * 0.034, vTop + 0.012, z + 0.006);
      cm.rotation.set(-0.15, sx * 0.25, 0);
      g.add(cm);
      // 목 뒤로 두른 깃 띠
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.1), white);
      band.position.set(sx * 0.06, vTop + 0.01, 0.03);
      band.rotation.y = sx * 0.5;
      g.add(band);
    }
    const btnMat = toon("#d8d4c8");
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), btnMat);
      b.rotation.x = Math.PI / 2;
      b.position.set(0, vTop - vDepth - 0.025 - i * 0.075, z - 0.003 - i * 0.004);
      g.add(b);
    }
    // 단추 줄 (앞섶)
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.003), toon("#efece4"));
    placket.position.set(0, vTop - vDepth - 0.13, z - 0.008);
    g.add(placket);
    return { bone: "chest", obj: g };
  }
  if (kind === "patrolCap") {
    // 전투모: 머리에 푹 눌러 쓴 국방색 모자 (윗면 평평, 낮은 높이) + 이마 위 앞 챙
    const olive = toon("#55603f");
    const bottom = h.y + h.b * 0.3;
    const top = h.y + h.b * 0.98;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(h.a * 1.08, h.a * 1.1, top - bottom, 24), olive);
    crown.scale.set(1, 1, h.d / h.a);
    crown.position.set(0, (top + bottom) / 2, h.z - h.d * 0.02);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(h.a * 0.9, h.a * 0.9, 0.018, 20, 1, false, -Math.PI / 2, Math.PI), toon("#3f4830"));
    visor.scale.set(1, 1, 0.85);
    visor.position.set(0, bottom + 0.01, h.z + h.d * 0.85);
    visor.rotation.x = 0.28;
    g.add(crown, visor);
    return { bone: "head", obj: g };
  }
  if (kind === "dogTag") {
    // 군번줄: 목에 건 은색 줄 + 가슴 앞 인식표 두 장
    const steel = toon("#c9ccd2");
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.003, 4, 24), steel);
    chain.rotation.x = Math.PI / 2 - 0.9;
    chain.position.set(0, -0.06, 0.045);
    g.add(chain);
    for (const [x, rz] of [
      [-0.008, 0.12],
      [0.01, -0.1],
    ] as const) {
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.04, 0.004), steel);
      tag.position.set(x, -0.135, 0.11);
      tag.rotation.set(-0.15, 0, rz);
      g.add(tag);
    }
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
      const { bone, obj } = buildAccessory(k, c.rig, SKINS.find((x) => x.id === def.appearance.skin)?.c ?? "#e8bf9c");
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
