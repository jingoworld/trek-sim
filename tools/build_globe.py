"""
지구본 텍스처 생성: AWS Terrain Tiles(Terrarium, zoom 3) → 등장방형(equirectangular) 2048×1024
Cairn풍 색: 바다 깊이 2~3단계, 육지는 고도·위도별 색 + 음영(hillshade), 살짝 포스터화.

usage: python3 tools/build_globe.py
출력: public/globe/earth.jpg
"""
import io
import math
import os
import urllib.request

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

Z = 3
N = 2 ** Z
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "globe")
W, H = 2048, 1024


def tile(x, y):
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png"
    with urllib.request.urlopen(url, timeout=30) as r:
        a = np.array(Image.open(io.BytesIO(r.read())).convert("RGB")).astype(np.float64)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def main():
    os.makedirs(OUT, exist_ok=True)
    merc = np.vstack([np.hstack([tile(x, y) for x in range(N)]) for y in range(N)])  # 2048x2048
    S = merc.shape[0]
    lon = (np.arange(W) + 0.5) / W * 360 - 180
    lat = 90 - (np.arange(H) + 0.5) / H * 180
    LON, LAT = np.meshgrid(lon, lat)
    latc = np.clip(LAT, -85.0, 85.0)
    mx = (LON + 180) / 360 * S - 0.5
    my = (1 - np.log(np.tan(np.radians(latc)) + 1 / np.cos(np.radians(latc))) / math.pi) / 2 * S - 0.5
    h = map_coordinates(merc, [my, mx], order=1, mode="nearest")

    land = h > 0
    rgb = np.zeros((H, W, 3))

    # 바다: 깊이 단계
    deep = np.array([0.13, 0.30, 0.47])
    mid = np.array([0.19, 0.42, 0.58])
    shallow = np.array([0.25, 0.51, 0.63])
    d = np.clip(-h / 4000, 0, 1)
    t1 = (d < 0.04)[..., None]
    t2 = (d < 0.5)[..., None]
    ocean = np.where(t1, shallow, np.where(t2, mid, deep))

    # 육지: 고도 띠 + 건조 지대(위도 15~32°) + 고위도 눈
    def c(hexs):
        return np.array([int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    green, olive, tan, rock, snow, sand = c("#7da55a"), c("#9aa961"), c("#bba878"), c("#9c8b77"), c("#f1f0ea"), c("#d6c08a")
    hl = h[..., None]
    # 티베트 고원(4~5 km)이 눈처럼 하얗게 되지 않게 만년설은 5.3 km 이상
    col = np.where(hl < 400, green, np.where(hl < 1200, olive, np.where(hl < 2400, tan, np.where(hl < 5300, rock, snow))))
    arid = np.clip(1 - np.abs(np.abs(LAT) - 24) / 10, 0, 1)[..., None] * (hl < 2400)
    col = col * (1 - arid * 0.85) + sand * arid * 0.85
    polar = np.clip((np.abs(LAT) - 62) / 8, 0, 1)[..., None]
    col = col * (1 - polar) + snow * polar

    # 음영 (북서쪽 빛)
    hs = gaussian_filter(np.where(land, h, 0), 1.0)
    gy, gx = np.gradient(hs)
    gx = gx / np.maximum(np.cos(np.radians(LAT)), 0.2)
    k = 0.004
    nx, ny = -gx * k, gy * k
    shade = (nx * -0.6 + ny * 0.6 + 1) / np.sqrt(nx * nx + ny * ny + 1)
    shade = np.clip(shade, 0.6, 1.25)
    # 포스터화 (Cairn풍 계단 음영)
    shade = np.round(shade * 10) / 10
    col = col * shade[..., None]

    rgb = np.where(land[..., None], col, ocean)
    # 해안선 살짝 밝게
    coast = gaussian_filter(land.astype(float), 1.2)
    edge = ((coast > 0.05) & (coast < 0.5) & ~land)[..., None]
    rgb = np.where(edge, rgb * 0.7 + shallow * 0.3 + 0.05, rgb)

    # 극지방: 메르카토르 원본(±85°) 밖은 줄무늬가 생기므로 해빙·빙상 색으로 덮음
    ice = c("#e4ecef")
    north = np.clip((LAT - 80) / 4, 0, 1)[..., None]
    south = np.clip((-LAT - 78) / 4, 0, 1)[..., None]
    rgb = rgb * (1 - north) + ice * north
    rgb = rgb * (1 - south) + snow * south

    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))
    img.save(os.path.join(OUT, "earth.jpg"), quality=88)
    print("earth.jpg", img.size)


if __name__ == "__main__":
    main()
