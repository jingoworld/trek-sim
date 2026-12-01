import data from "./data/ualLoco.json";
import { loadLocoClips, type LocoData } from "./clipLocomotion";

/**
 * 서기·걷기·빠르게 걷기 동작 클립 — Quaternius Universal Animation Library vol.1 (CC0 1.0)을 우리 29본 뼈대로 옮긴 것
 * (tools/anim/retarget_ual.ts). 앱 전체가 한 벌을 공유 (Float32Array, 약 50 KB)
 */
export const UAL_LOCO = loadLocoClips(data as unknown as LocoData);
