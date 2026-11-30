import * as THREE from "three";
import { getRegion } from "./region";
import { terrainHeight, type TerrainData } from "./terrainData";

/**
 * 사진 명소. 가까이 가면 카메라 표시가 뜨고 [F]로 사진 찍기 화면에 들어감.
 * 좌표: 지역 프레임(m, x = 동, z = 남, 원점 = 치마 그란데 정상).
 *
 * 로카텔리 동굴: 로카텔리 산장 뒤(북서쪽 약 150 m) 사소 디 세스토(Sextner Stein, 2,539 m) 남쪽 기슭의
 * 1차 대전 진지 동굴. 기슭 길 바로 옆에 있고 안에서 내다보면 트레치메 북벽이 동굴 입구에 담긴다.
 * 입구 위치는 남티롤 LiDAR 2.5 m 지형에서 남향 절벽 밑(경사가 갑자기 서는 곳)을 찾아 정함 —
 * OSM 에 동굴 점이 없어 실제 입구와 수 m~수십 m 다를 수 있음.
 */
export interface PhotoSpot {
  id: string;
  /** 지역 (region.ts 의 id) */
  region: string;
  name: string;
  desc: string;
  /** 서서 [F]를 누르는 곳 */
  x: number;
  z: number;
  /** 동굴이면 입구 바닥(절벽 밑) 위치. 동굴은 바라보는 쪽 반대로 파여 들어감 */
  cave?: { x: number; z: number };
  /** 바라볼 곳 (x, y, z) */
  look: [number, number, number];
  fov: number;
  /** 동굴이 아닌 명소: 카메라 높이(지면 위 m) */
  eye?: number;
}

/** 동굴 크기: 깊이, 반폭, 높이 (m) — 1차 대전 진지 동굴(사람이 서서 들어가는 정도) */
export const CAVE = { depth: 8, halfW: 1.6, height: 2.6 };

const GRANDE: [number, number, number] = [0, 2830, 0]; // 치마 그란데 북벽 가운데쯤

export const PHOTO_SPOTS: PhotoSpot[] = [
  {
    id: "cave1",
    region: "dolomiti",
    name: "로카텔리 동굴 ①",
    desc: "사소 디 세스토 남쪽 기슭, 1차 대전 때 판 동굴. 서쪽 첫 번째 입구.",
    x: 445.6,
    z: -2083.5,
    cave: { x: 446, z: -2086 },
    look: GRANDE,
    fov: 55,
  },
  {
    id: "cave2",
    region: "dolomiti",
    name: "로카텔리 동굴 ②",
    desc: "가운데 동굴. 입구 위 절벽이 가장 높아(약 30 m) 안이 깊고 어둡다.",
    x: 493.4,
    z: -2091,
    cave: { x: 494, z: -2093.5 },
    look: GRANDE,
    fov: 55,
  },
  {
    id: "cave3",
    region: "dolomiti",
    name: "로카텔리 동굴 ③",
    desc: "산장에서 올라오는 길과 가장 가까운 동쪽 동굴. 산장 지붕과 세 봉우리가 함께 보인다.",
    x: 517.4,
    z: -2074,
    cave: { x: 518, z: -2076.5 },
    look: GRANDE,
    fov: 55,
  },
  {
    id: "locatelli",
    region: "dolomiti",
    name: "로카텔리 예배당과 트레치메",
    desc: "산장 북서쪽 작은 예배당(산 베르나르도, 산악인의 수호성인) 뒤 비탈. 예배당 너머로 세 봉우리 북벽이 늘어서는 돌로미티 대표 사진 자리.",
    x: 567,
    z: -2022,
    look: [-90, 2640, 40],
    fov: 50,
    eye: 1.8,
  },
  {
    id: "cadini",
    region: "dolomiti",
    name: "카디니 디 미수리나 전망대",
    desc: "능선 끝 전망대. 토치 암봉·카스텔로 인칸타토 등 카디니 암봉 무리가 깊은 골짜기 너머로 솟는다.",
    x: -528,
    z: 1961,
    look: [-1350, 2440, 4100],
    fov: 50,
    eye: 1.6,
  },
];

export const spotById = (id: string | null) => PHOTO_SPOTS.find((s) => s.id === id) ?? null;

/** 지금 지역의 사진 명소 */
export const regionSpots = () => PHOTO_SPOTS.filter((s) => s.region === getRegion().id);

/** 동굴 배치: 바닥 높이, 바깥쪽(입구에서 밖을 향하는) 방위 */
export function caveFrame(d: TerrainData, s: PhotoSpot) {
  const c = s.cave!;
  const yaw = Math.atan2(s.look[0] - c.x, s.look[2] - c.z);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // 입구는 절벽 밑에서 0.5 m 안쪽, 바닥은 절벽 밑 높이
  const mx = c.x - fx * 0.5;
  const mz = c.z - fz * 0.5;
  return { x: mx, z: mz, y: terrainHeight(d, c.x, c.z), yaw, fx, fz };
}

/** 사진 찍기 시점: 카메라 위치·바라보는 곳·인물 위치와 방향 */
export function spotView(d: TerrainData, s: PhotoSpot) {
  if (s.cave) {
    const f = caveFrame(d, s);
    const back = CAVE.depth - 1.6; // 동굴 안쪽 끝 가까이에서 입구를 내다봄
    const cam = new THREE.Vector3(f.x - f.fx * back, f.y + 1.5, f.z - f.fz * back);
    const person = new THREE.Vector3(f.x - f.fx * 0.8 + f.fz * 0.5, f.y, f.z - f.fz * 0.8 - f.fx * 0.5);
    return { cam, look: new THREE.Vector3(...s.look), person, personYaw: f.yaw };
  }
  const y = terrainHeight(d, s.x, s.z);
  const cam = new THREE.Vector3(s.x, y + (s.eye ?? 1.6), s.z);
  const look = new THREE.Vector3(...s.look);
  const yaw = Math.atan2(look.x - s.x, look.z - s.z);
  // 인물은 앞쪽 10 m, 오른쪽 2 m (풍경을 가리지 않게 화면 한쪽에)
  const px = s.x + Math.sin(yaw) * 10 - Math.cos(yaw) * 2;
  const pz = s.z + Math.cos(yaw) * 10 + Math.sin(yaw) * 2;
  return { cam, look, person: new THREE.Vector3(px, terrainHeight(d, px, pz), pz), personYaw: yaw };
}
