// 지역별 '입장에 필요한 데이터' 목록과 크기 (v2.38 지구본 다운로드 게이지). public/terrain/manifest.json 을 만든다.
// 사용: node scripts/terrain-manifest.mjs  (지형 데이터를 바꾸면 다시 실행)
import fs from "node:fs";
const root = "public/terrain";
const NEED = ["meta.json", "features.json", "near.webp", "far.webp", "trails.webp", "veg.webp", "hero.webp", "ice.webp", "korea.json"];
const out = {};
for (const r of fs.readdirSync(root)) {
  const d = `${root}/${r}`;
  if (!fs.statSync(d).isDirectory() || !fs.existsSync(`${d}/meta.json`)) continue;
  const files = {};
  for (const f of NEED) if (fs.existsSync(`${d}/${f}`)) files[f] = fs.statSync(`${d}/${f}`).size;
  // 실사 스타일에서만 쓰는 위성 사진
  const extra = fs.existsSync(`${d}/sat.jpg`) ? { "sat.jpg": fs.statSync(`${d}/sat.jpg`).size } : {};
  out[r] = { files, real: extra };
}
fs.writeFileSync(`${root}/manifest.json`, JSON.stringify(out, null, 1) + "\n");
console.log(Object.entries(out).map(([r, v]) => `${r} ${(Object.values(v.files).reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB`).join("\n"));
