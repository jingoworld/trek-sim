"""
바다 지형 바로잡기 (v2.54, 진우님 '샌드플라이 포인트가 왜 물에 잠겨 있나').

Copernicus GLO-30 은 위성 레이더 표면 고도(DSM)라, 큰 바다는 0 m 로 다듬어져 있지만 피오르 안쪽 만
(밀포드 사운드 머리의 프레시워터·딥워터 베이슨 등)은 물 위가 −30 ~ +20 m 의 울퉁불퉁한 '땅'으로 남아 있음
→ 해수면(0 m) 평면과 섞여 모래톱·웅덩이 늪처럼 보이고, 바닷가 끝점 샌드플라이 포인트가 늪에 잠긴 듯 보였음.
OSM 해안선에서 만든 바다 다각형(Overture base/water, subtype=ocean) 안쪽을 해수면보다 낮게 내림:
  가장자리 −1.5 m 에서 안쪽으로 들어갈수록 깊게 (해안에서 100 m 마다 2 m, 최대 −30 m).
바다 다각형 밖(강·호수·땅)은 건드리지 않음. 코스(features.json) 12 m 안은 바다 다각형 안이어도 해수면 + 1.5 m 둑으로 남김
(25 m 격자·해안선 오차로 바닷가 길 끝 — 샌드플라이 포인트 선착장 — 이 물에 들어가지 않게), 30 m 까지 바다 쪽으로 이어짐.
바다 다각형 밖에서도 코스 30 m 안의 해수면보다 낮은 땅(강바닥과 섞인 강가 길)은 같은 둑으로 올림.
v2.56: 바다에서 3 km 안의 해안 땅(바다 다각형·호수·석호·강 다각형 밖)이 해수면 + 1.2 m 보다 낮으면 + 1.2 m 로 (흰 거품 웅덩이 방지).

입력: tools/fetch_overture.py 의 water.geojson (theme water), public/terrain/<지역>/near.png·far.png·meta.json
usage: REGION=fiordland python3 tools/patch_sea.py <overture_dir> [sea_level]
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt
from shapely.geometry import box, shape

from regions import REGION, TERRAIN as OUT, to_local


def load_png(path):
    a = np.array(Image.open(path)).astype(np.int64)
    return (a[..., 2] * 65536 + a[..., 0] * 256 + a[..., 1]) / 10.0 - 100.0


def save_png(H, path):
    v = np.clip(np.round((H.astype(np.float64) + 100.0) * 10.0), 0, 16777215).astype(np.uint32)
    rgba = np.zeros(H.shape + (4,), np.uint8)
    rgba[..., 0] = (v >> 8) & 255
    rgba[..., 1] = v & 255
    rgba[..., 2] = v >> 16
    rgba[..., 3] = 255
    Image.fromarray(rgba, "RGBA").save(path, optimize=True)


def rasterize(polys, g):
    """바다 다각형 → 격자 마스크 (화소 중심 = x0 + i·cell)"""
    w, h, x0, z0, cell = g["width"], g["height"], g["x0"], g["z0"], g["cell"]
    img = Image.new("L", (w, h), 0)
    dr = ImageDraw.Draw(img)

    def ring_px(coords):
        out = []
        for lo, la in coords:
            x, z = to_local(la, lo)
            out.append(((x - x0) / cell, (z - z0) / cell))
        return out

    for p in polys:
        for poly in getattr(p, "geoms", [p]):
            dr.polygon(ring_px(poly.exterior.coords), fill=1)
            for hole in poly.interiors:
                dr.polygon(ring_px(hole.coords), fill=0)
    return np.array(img, bool)


def main():
    src = sys.argv[1]
    level = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
    meta = json.load(open(os.path.join(OUT, "meta.json")))
    feats = json.load(open(os.path.join(src, "water.geojson")))["features"]
    feats_c = json.load(open(os.path.join(OUT, "features.json")))["courses"]
    polys = [shape(f["geometry"]) for f in feats if f["properties"].get("subtype") == "ocean" and f["geometry"]["type"] in ("Polygon", "MultiPolygon")]
    # 바다가 아닌 물(호수·석호·저수지·강 다각형) — 이 안은 해안 땅 올리기에서 뺌
    inland = [shape(f["geometry"]) for f in feats if f["properties"].get("subtype") != "ocean" and f["geometry"]["type"] in ("Polygon", "MultiPolygon")]
    # 강은 선(LineString)으로만 있는 곳이 많음 → 강 선 둘레 약 25 m (경위도 0.00025°) 도 물로 봄 (아서강 하구 등)
    inland += [shape(f["geometry"]).buffer(0.00025) for f in feats if f["properties"].get("subtype") == "river" and f["geometry"]["type"] in ("LineString", "MultiLineString")]
    if not polys:
        print("바다 다각형 없음")
        return
    for key in ("near", "far"):
        g = meta[key]
        path = os.path.join(OUT, f"{key}.png")
        H = load_png(path)
        m = rasterize(polys, g)
        if not m.any():
            print(f"  {key}: 바다 없음")
            continue
        dist = distance_transform_edt(m) * g["cell"]  # 해안선에서 안쪽으로 m
        depth = np.minimum(30.0, 1.5 + dist * 0.02)
        target = level - depth
        # 코스 둘레 둑
        course = np.zeros(H.shape, bool)
        for c in feats_c.values():
            for x, _y, z in c["points"]:
                i = int(round((z - g["z0"]) / g["cell"]))
                j = int(round((x - g["x0"]) / g["cell"]))
                if 0 <= i < H.shape[0] and 0 <= j < H.shape[1]:
                    course[i, j] = True
        dc = distance_transform_edt(~course) * g["cell"]
        bank = np.clip((dc - 12.0) / 18.0, 0, 1)  # 0 = 코스 12 m 안(둑), 1 = 30 m 밖(바다)
        target = (level + 1.5) * (1 - bank) + target * bank
        before = (m & (H > level - 0.5)).sum()
        H2 = np.where(m, np.where(bank < 1, target, np.minimum(H, target)), H)
        # 바다 다각형 밖이어도 코스 30 m 안의 해수면보다 낮은 땅(강바닥과 섞인 강가 길, 아서강 하구)은 둑으로 올림
        low = (~m) & (bank < 1) & (H < level + 1.5)
        H2 = np.where(low, np.maximum(H, level + 1.5 - (level + 1.5 - H) * bank), H2)
        # v2.56 해안 땅 (설악산 속초 앞 해안 등): 바다 다각형 밖이고 호수·석호·강도 아닌데 해수면 + 1.2 m 보다 낮은 땅 (앱의 seaProcess 가 + 1 m 아래를 바다로 보고 다시 깎으므로 그보다 높게)
        # (DSM 해안 평지 잡음) 은 수면이 비쳐 흰 거품 웅덩이처럼 보였음 → 바다에서 3 km 안은 해수면 + 1.2 m 로 올림
        wet = rasterize(inland, g) if inland else np.zeros(H.shape, bool)
        # v2.58: 호수·강 다각형을 격자에 칠하면 물가 한 칸이 빠져, 그 칸이 '해안 낮은 땅'으로 올라가 물가가 계단 모양이 됐음 (맥케로 호수)
        #   → 물 다각형 둘레 두 칸까지 물로 봄
        from scipy.ndimage import binary_dilation as _dil
        wet = _dil(wet, iterations=2) if wet.any() else wet
        coast = distance_transform_edt(~m) * g["cell"] <= 3000
        dry_low = (~m) & (~wet) & coast & (H2 < level + 1.2) & (H2 > -90)
        H2 = np.where(dry_low, level + 1.2, H2)
        print(f"  {key}: 해안 낮은 땅 {dry_low.sum()} 칸을 해수면 + 1.2 m 로")
        # v2.57 내륙 구멍: 바다와 이어지지 않은 작은(400 칸 미만) 해수면 아래 웅덩이 — 위성 고도의 빈칸·잡음 (피오르드랜드 골짜기 등) →
        # 둘레 땅의 가장 낮은 높이로 메움 (해수면 + 1.2 m 아래로는 안 내려감). 호수·강 다각형 안은 그대로
        from scipy.ndimage import binary_dilation, label
        lab, n = label((H2 < level + 1) & (~m) & (~wet))
        sea_near = binary_dilation(m, iterations=2)
        filled = 0
        for k in range(1, n + 1):
            cells = lab == k
            sz = int(cells.sum())
            if sz >= 400 or (cells & sea_near).any():
                continue
            ring = binary_dilation(cells) & ~cells
            fill = max(level + 1.2, float(H2[ring].min())) if ring.any() else level + 1.2
            H2 = np.where(cells, fill, H2)
            filled += sz
        print(f"  {key}: 내륙 구멍 {filled} 칸을 메움")
        save_png(H2.astype(np.float32), path)
        print(f"  {key}: 바다 칸 {m.sum()} 중 해수면 위로 솟아 있던 {before} 칸을 내림")


if __name__ == "__main__":
    main()
