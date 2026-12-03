import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeFlatMaterial } from "./materials";
import { getRegion } from "./region";
import { heightAt, terrainHeight, waterLevel, type TerrainData } from "./terrainData";

/**
 * 폭포 (v2.36, 움직이지 않는 물줄기). region.ts 의 falls 지점에서
 * - 아래로: 가장 가파르게 내려가는 길을 따라 경사가 완만해지거나 물(바다·호수)에 닿는 곳 = 물웅덩이
 * - 위로: 가장 가파르게 오르는 길을 따라 알려진 낙차만큼 (모르면 낙구가 나올 때까지, 최대 60 m) = 낙구
 * 그 사이를 절벽에서 3 m 띄운 흰 물줄기 띠로 잇고, 바닥에 물보라 덩어리를 둔다. 띠는 아래로 갈수록 넓어짐.
 */
const STEP = 4;

function makeHeight(d: TerrainData) {
  const g = d.near.grid;
  return (x: number, z: number) => {
    const inNear = x >= g.x0 && z >= g.z0 && x <= g.x0 + (g.width - 1) * g.cell && z <= g.z0 + (g.height - 1) * g.cell;
    return inNear ? terrainHeight(d, x, z) : heightAt(d.far.h, d.far.grid, x, z);
  };
}

type FallInfo = { name: string; top: number[]; base: number[]; len: number };
function buildFall(d: TerrainData, H: (x: number, z: number) => number, f: { name: string; x: number; z: number; drop: number; width: number }, info: FallInfo[]) {
  const grad = (x: number, z: number) => new THREE.Vector2((H(x + 3, z) - H(x - 3, z)) / 6, (H(x, z + 3) - H(x, z - 3)) / 6);
  const floorAt = (x: number, z: number) => Math.max(H(x, z), waterLevel(d, x, z));
  // 아래로 (물웅덩이)
  const down: THREE.Vector2[] = [];
  let p = new THREE.Vector2(f.x, f.z);
  const y0 = H(f.x, f.z);
  // 낙차를 모르면 아래로도 최대 40 m 만 (계곡 바닥까지 끝없이 이어지지 않게)
  const maxDown = f.drop > 0 ? f.drop : 40;
  for (let i = 0; i < 150; i++) {
    const gr = grad(p.x, p.y);
    const wl = waterLevel(d, p.x, p.y);
    if (gr.length() < 0.25 || H(p.x, p.y) <= wl + 0.5 || y0 - H(p.x, p.y) >= maxDown) break;
    p = p.clone().addScaledVector(gr.normalize(), -STEP);
    down.push(p);
  }
  const base = down.length ? down[down.length - 1] : new THREE.Vector2(f.x, f.z);
  const baseY = floorAt(base.x, base.y);
  const want = f.drop > 0 ? f.drop : 60;
  // 위로 (낙구)
  const up: THREE.Vector2[] = [];
  p = new THREE.Vector2(f.x, f.z);
  for (let i = 0; i < 400; i++) {
    const climbed = H(p.x, p.y) - baseY;
    if (climbed >= want) break;
    const gr = grad(p.x, p.y);
    if (gr.length() < (f.drop > 0 ? 0.12 : 0.45) && climbed > want * 0.3) break;
    if (gr.length() < 1e-3) break;
    p = p.clone().addScaledVector(gr.normalize(), STEP);
    up.push(p);
  }
  const n = up.length + 1 + down.length;
  const path = [...up.reverse(), new THREE.Vector2(f.x, f.z), ...down];
  if (path.length < 3) return null;
  const top = path[0];
  const topY = H(top.x, top.y);
  if (topY - baseY < 8) return null;
  info.push({ name: f.name, top: [top.x, topY, top.y], base: [base.x, baseY, base.y], len: n });
  // 점마다 흐름(내려가는) 방향 → 절벽에서 3 m 띄우고, 폭은 흐름에 수직
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 2)];
    const b = path[Math.min(n - 1, i + 2)];
    const dir = b.clone().sub(a);
    if (dir.lengthSq() < 1e-6) dir.set(1, 0);
    dir.normalize();
    const side = new THREE.Vector2(-dir.y, dir.x);
    const t = i / (n - 1);
    const w = f.width * (0.7 + 0.7 * t) * 0.5;
    const c = path[i].clone().addScaledVector(dir, 3);
    const y = Math.max(H(path[i].x, path[i].y), baseY) + 1.2;
    pos.push(c.x - side.x * w, y, c.y - side.y * w, c.x + side.x * w, y, c.y + side.y * w);
    if (i > 0) {
      const k = (i - 1) * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  sheet.setIndex(idx);
  sheet.computeVertexNormals();
  // 물보라: 물웅덩이 위 납작한 덩어리
  const spray = new THREE.IcosahedronGeometry(1, 1);
  spray.scale(f.width * 1.5, f.width * 0.55, f.width * 1.5);
  spray.translate(base.x, baseY + f.width * 0.15, base.y);
  spray.deleteAttribute("uv");
  return mergeGeometries([sheet.toNonIndexed(), spray.toNonIndexed()]);
}

export default function Waterfalls({ data }: { data: TerrainData }) {
  const falls = getRegion().falls;
  const geo = useMemo(() => {
    if (!falls?.length) return null;
    const H = makeHeight(data);
    const info: FallInfo[] = [];
    const parts = falls.map((f) => buildFall(data, H, f, info)).filter((g): g is THREE.BufferGeometry => !!g);
    if (typeof location !== "undefined" && location.search.includes("dev")) Object.assign(globalThis, { __falls: info });
    return parts.length ? mergeGeometries(parts) : null;
  }, [data, falls]);
  const mat = useMemo(() => {
    // 흰 물줄기에 세로로 긴 푸른 회색 결 (멈춘 물살)
    const m = makeFlatMaterial(0.93, 0.96, 0.98, "waterfall", false, {
      albedo: `mix(srgb(0.70, 0.80, 0.86), srgb(0.97, 0.985, 1.0), smoothstep(0.32, 0.62, vnoise(vec3(vWPos.x * 0.35, vWPos.y * 0.015, vWPos.z * 0.35))))`,
    });
    m.side = THREE.DoubleSide;
    return m;
  }, []);
  if (!geo) return null;
  return <mesh geometry={geo} material={mat} />;
}
