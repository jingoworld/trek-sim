"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { Atmosphere, Boulders, Effects, Lakes, Sky, Terrain } from "../lookdev/Scene";
import Forest from "../lookdev/Forest";
import Huts from "../lookdev/Huts";
import TrailProps from "../lookdev/TrailProps";
import { OutlineEffect } from "../lookdev/OutlineEffect";
import { STYLE_SPEC, type RenderStyle } from "../lookdev/style";
import type { QualitySpec } from "../lookdev/quality";
import type { TerrainData } from "../lookdev/terrainData";
import Hero from "./Hero";
import Enemies from "./enemies/Enemies";
import GameLoop from "./GameLoop";
import { game, heightFn } from "./game";

/**
 * 두드림 온라인 장면: 본편의 실지형·하늘·빛·숲·산장을 그대로 쓰고,
 * 본편의 걷기·코스 안내·동물·사진 등 게임 요소는 넣지 않는다 (게임 내용 완전 분리).
 */
export default function DodreamScene({ data, q, style, touch }: { data: TerrainData; q: QualitySpec; style: RenderStyle; touch: boolean }) {
  const spec = STYLE_SPEC[style];
  const ol = spec.outline;
  const outline = useMemo(
    () => (ol ? new OutlineEffect(ol.thickness, ol.threshold, ol.planar, ol.color, ol.strength, ol.brush) : style === "lite" ? new OutlineEffect(1.2, 0.035, false) : null),
    [ol, style]
  );
  // 그림자 범위가 주인공을 따라가도록 (Atmosphere 의 focus)
  const focus = useMemo(() => new THREE.Vector3(), []);
  const styled = !!spec.outline || !!spec.post;
  return (
    <>
      <FocusFollower focus={focus} data={data} />
      <Sky octaves={q.fbmOctaves} cloudSteps={10} />
      <Atmosphere outline={outline} shadowMap={q.shadowMap} fogMul={q.fogMul} style={style} focus={focus} />
      <Terrain data={data} lod={q.lod} smooth={spec.smoothNormals} />
      <Boulders data={data} count={q.boulders} />
      {q.trees && data.veg && <Forest data={data} spec={q.trees} />}
      <TrailProps data={data} density={q.props} />
      <Huts buildings={data.features.buildings} viewDist={q.buildingDist} data={data} lod={q.lod} />
      <Lakes data={data} />
      <GameLoop data={data} touch={touch} />
      <Hero data={data} />
      <Enemies data={data} />
      {(q.postFx || styled) && <Effects outline={outline} style={style} light={!q.postFx} />}
    </>
  );
}

function FocusFollower({ focus, data }: { focus: THREE.Vector3; data: TerrainData }) {
  const height = useMemo(() => heightFn(data), [data]);
  useFrame(() => {
    const h = game.world?.hero;
    if (h) focus.set(h.x, height(h.x, h.z), h.z);
  });
  return null;
}
