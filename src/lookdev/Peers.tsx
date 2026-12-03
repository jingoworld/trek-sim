"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MAX_PEERS, peerPose, sendMyPos, visiblePeers } from "../game/multiplayer";
import { useLookDev } from "./store";
import { walkState } from "./walk";

/**
 * 같은 지역의 다른 플레이어 (멀티 1단계, v2.37).
 * 저폴리 몸통(캡슐 + 배낭, 약 90 삼각형) 하나를 InstancedMesh 로 → 최대 12명이어도 그리기 호출 1개.
 * 이름표는 캔버스 위 DOM(그리기 호출 0). 내 위치 전송(3 Hz)도 여기서.
 */
export default function Peers() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const { camera, gl, size } = useThree();
  const tags = useRef<HTMLDivElement[]>([]);
  const geo = useMemo(() => {
    const body = new THREE.CapsuleGeometry(0.26, 1.15, 2, 6);
    body.translate(0, 0.84, 0);
    const pack = new THREE.BoxGeometry(0.38, 0.5, 0.2);
    pack.translate(0, 1.05, -0.24);
    const g = mergeGeometries([body.toNonIndexed(), pack.toNonIndexed()])!;
    body.dispose();
    pack.dispose();
    return g;
  }, []);
  const mat = useMemo(() => new THREE.MeshLambertMaterial({ color: "#ffffff" }), []);
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), c: new THREE.Color(), v: new THREE.Vector3() }), []);

  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!parent) return;
    tags.current = Array.from({ length: MAX_PEERS }, () => {
      const d = document.createElement("div");
      d.className = "peer-tag";
      d.style.cssText = "position:absolute;left:0;top:0;display:none;z-index:3";
      parent.appendChild(d);
      return d;
    });
    const nodes = tags.current;
    return () => {
      nodes.forEach((n) => n.remove());
      geo.dispose();
      mat.dispose();
    };
  }, [gl, geo, mat]);

  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const walking = useLookDev.getState().mode === "walk";
    if (walking) sendMyPos(walkState.pos.x, walkState.pos.y, walkState.pos.z, walkState.heading);
    const now = performance.now();
    const list = visiblePeers(camera.position.x, camera.position.z, now);
    m.count = list.length;
    list.forEach((p, i) => {
      const q = peerPose(p, now);
      tmp.o.position.set(q.x, q.y, q.z);
      tmp.o.rotation.set(0, Math.PI / 2 - q.h, 0);
      tmp.o.updateMatrix();
      m.setMatrixAt(i, tmp.o.matrix);
      m.setColorAt(i, tmp.c.set(p.color));
      // 이름표: 머리 위, 화면 밖·카메라 뒤·300 m 넘으면 숨김
      const tag = tags.current[i];
      if (!tag) return;
      tmp.v.set(q.x, q.y + 2.1, q.z);
      const far = tmp.v.distanceTo(camera.position) > 300;
      tmp.v.project(camera);
      if (far || tmp.v.z > 1 || Math.abs(tmp.v.x) > 1.1 || Math.abs(tmp.v.y) > 1.1) {
        tag.style.display = "none";
        return;
      }
      if (tag.textContent !== p.nick) tag.textContent = p.nick;
      tag.style.display = "block";
      tag.style.transform = `translate(${((tmp.v.x + 1) / 2) * size.width}px, ${((1 - tmp.v.y) / 2) * size.height}px) translate(-50%, -100%)`;
    });
    for (let i = list.length; i < tags.current.length; i++) tags.current[i].style.display = "none";
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geo, mat, MAX_PEERS]} frustumCulled={false} castShadow={false} />;
}
