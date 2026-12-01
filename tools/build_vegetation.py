"""
숲·눈잣나무(무고소나무) 분포 래스터 생성.

입력: tools/fetch_overture.py 결과(land.geojson, water.geojson), public/terrain/meta.json
출력: public/terrain/veg.png  (근경 지형과 같은 범위, 10 m/px)
      R = 숲(OSM natural=wood / landuse=forest), G = 눈잣나무 덤불(natural=scrub), B = 물(호수)
      (B 는 build_satellite.py 가 Sentinel-2 식생 지수(NDVI)로 덮어씀)
      가장자리는 부드럽게(2배 해상도로 그린 뒤 축소). 1행 = 북쪽.

      파타고니아(REGION=fitzroy): R = 렝가(Nothofagus pumilio) 숲, ice.png = OSM 빙하(natural=glacier)

usage: REGION=<id> python3 tools/build_vegetation.py <overture_dir>
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import shape

from regions import LAT0, LON0, M_LAT, M_LON, REGION, TERRAIN, raster_res

SS = 2

meta = json.load(open(os.path.join(TERRAIN, "meta.json")))
G = meta["near"]
RES = raster_res(G, 10.0)  # m/px (기본 10, 큰 지도는 한 변 4096 px 이하)
W = int((G["width"] - 1) * G["cell"] / RES) + 1
H = int((G["height"] - 1) * G["cell"] / RES) + 1


def px(lon, lat):
    x = (lon - LON0) * M_LON
    z = -(lat - LAT0) * M_LAT
    return ((x - G["x0"]) / RES * SS, (z - G["z0"]) / RES * SS)


def polys(geom):
    if geom.geom_type == "Polygon":
        return [geom]
    return [g for g in getattr(geom, "geoms", []) if g.geom_type == "Polygon"]


def draw(features, keep):
    im = Image.new("L", (W * SS, H * SS), 0)
    d = ImageDraw.Draw(im)
    # 큰 면부터 그리고, 안쪽 구멍(숲 속 초지 등)은 0으로 비움
    sel = []
    for f in features:
        if keep(f["properties"]):
            for p in polys(shape(f["geometry"])):
                sel.append(p)
    for p in sorted(sel, key=lambda q: -q.area):
        d.polygon([px(*c[:2]) for c in p.exterior.coords], fill=255)
        for ring in p.interiors:
            d.polygon([px(*c[:2]) for c in ring.coords], fill=0)
    return np.array(im.resize((W, H), Image.BILINEAR))


def main():
    src = sys.argv[1]
    land = json.load(open(os.path.join(src, "land.geojson")))["features"]
    forest = draw(land, lambda p: p.get("subtype") == "forest")
    scrub = draw(land, lambda p: p.get("subtype") == "shrub")
    # 다른 땅 덮개(초지·너덜·바위)가 숲 위에 따로 그려진 곳은 숲에서 뺌 (OSM 다중 매핑)
    other = draw(land, lambda p: p.get("subtype") in ("grass", "rock", "glacier", "wetland", "sand"))
    forest = np.where(other > 128, forest // 4, forest).astype(np.uint8)
    water = np.zeros_like(forest)
    wpath = os.path.join(src, "water.geojson")
    if os.path.exists(wpath):
        wf = json.load(open(wpath))["features"]
        water = draw(wf, lambda p: True)
    forest = np.where(water > 64, 0, forest).astype(np.uint8)
    scrub = np.where(water > 64, 0, scrub).astype(np.uint8)
    out = np.zeros((H, W, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2], out[..., 3] = forest, scrub, water, 255
    Image.fromarray(out, "RGBA").save(os.path.join(TERRAIN, "veg.png"), optimize=True)
    if REGION != "dolomiti":
        ice = draw(land, lambda p: p.get("subtype") == "glacier")
        Image.fromarray(ice, "L").save(os.path.join(TERRAIN, "ice.png"), optimize=True)
        print(f"ice.png glacier {np.mean(ice > 128) * 100:.1f}%")
    meta["veg"] = dict(res=RES)  # 화면이 식생·위성 래스터 해상도를 읽음
    json.dump(meta, open(os.path.join(TERRAIN, "meta.json"), "w"), indent=1)
    print(f"veg.png {W}x{H} @ {RES} m forest {np.mean(forest > 128) * 100:.1f}% scrub {np.mean(scrub > 128) * 100:.1f}%")


if __name__ == "__main__":
    main()
