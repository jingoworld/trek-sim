"""
지형 생성 (지역별). 기본은 돌로미티 트레치메, REGION=fitzroy 는 파타고니아 엘 찰텐.

Input : Copernicus GLO-30 DEM tile(s) (AWS 공개 버킷 copernicus-dem-30m)
        https://copernicus-dem-30m.s3.amazonaws.com/<tile>/<tile>.tif  (tools/regions.py 의 dem_tiles)
Output: public/terrain/<region>/near.png, far.png, meta.json
        PNG: 16-bit height in R (high byte) + G (low byte), h = (R*256+G)/10 - 100 m (0.1 m, lossless)
        row 0 = north

Local frame: origin = tools/regions.py (돌로미티: Cima Grande 정상, 파타고니아: 피츠로이 정상)
  x = east (m), z = south (m)  -> three.js: -z is north, y = elevation (m, real)

Precise terrain: South Tyrol LiDAR DTM 2.5 m (+ DSM 2.5 m on bare rock above ~2,500 m so
the tower summits are not clipped by the ground filter), CC0, Provincia autonoma di Bolzano.
  - near.png: LiDAR where it exists (north of the South Tyrol / Veneto border), Copernicus
    elsewhere, blended over 250 m inside the LiDAR edge
  - hero.png: 2.5 m patch around the Tre Cime + Monte Paterno (3x3 near chunks = 2.4 km),
    used only by the ultra/high quality levels. Its outer ring equals the near grid exactly.
  - TOWERS re-sculpting (old 30 m workaround) only runs for a tower whose summit has no LiDAR.
Download the LiDAR with tools/fetch_bz_dtm.py.


Patagonia (REGION=fitzroy): Copernicus only. 30 m DEM squashes the granite spires
(~2860 m for the 3405 m Fitz Roy, ~2590 m for the 3128 m Cerro Torre), so SPIRES are lifted
cone-wise to their real summit heights (OSM natural=peak).

usage: python3 tools/build_terrain.py <cop30.tif> [<dtm25.tif> <dsm25.tif>]      (돌로미티, 기본)
       REGION=fitzroy python3 tools/build_terrain.py <cop30 tile> [<cop30 tile> ...]
"""
import json
import math
import os
import sys

import numpy as np
import rasterio
from rasterio.merge import merge
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

from regions import LAT0, LON0, M_LAT, M_LON, ORIGIN_NAME, R, REGION, TERRAIN as OUT, region_data, to_local

NEAR = R["near"]
FAR = R["far"]
# hero (돌로미티 LiDAR 만): 2.5 m patch = near chunks (64 cells) cols 8..10, rows 1..4 -> x -1071..1329, z -2375..825 (Locatelli 포함)
CHUNK = 64
HERO = dict(c0=8 * CHUNK, c1=11 * CHUNK, r0=1 * CHUNK, r1=5 * CHUNK, f=5)
LIDAR_FEATHER = 250.0  # m, LiDAR -> Copernicus blend inside the LiDAR edge
HERO_FEATHER = 120.0  # m, hero -> near blend inside the hero edge

# real summit heights; positions from published coordinates
TOWERS_DOLOMITI = [
    # 위치·고도: OpenStreetMap (Overture Maps 경유) 정상 좌표
    # name, lat, lon, summit, rx, ry, rot(deg, +=남쪽으로 기움), top profile along u (-1=W, +1=E)
    #   peak: u of summit, drop: m lost at footprint edge, p: 1=pointed 3=flat,
    #   shoulder: (u, extra drop) lower step towards the east (as seen from the north)
    ("Cima Ovest",     46.61877, 12.29723, 2973, 175, 135, -10, dict(peak=-0.15, drop=170, p=1.8, shoulder=(0.45, 70))),
    ("Cima Grande",    46.61944, 12.30254, 2999, 165, 135, -8,  dict(peak=-0.05, drop=110, p=2.4, shoulder=(0.5, 90))),
    ("Cima Piccola",   46.61939, 12.30613, 2857,  85,  70, -30, dict(peak=0.0, drop=260, p=1.25, shoulder=None)),
    ("Anticima Sud",   46.61893, 12.30681, 2819,  55,  45, -30, dict(peak=0.0, drop=200, p=1.3, shoulder=None)),
    ("Punta di Frida", 46.62037, 12.30769, 2789,  55,  45, -42, dict(peak=0.0, drop=180, p=1.3, shoulder=None)),
    ("Piccolissima",   46.62076, 12.30838, 2699,  45,  38, -42, dict(peak=0.0, drop=150, p=1.3, shoulder=None)),
    # 몬테 파테르노: DEM이 약 60m 낮게 잡는 정상부만 보정 (넓고 뾰족하게)
    ("Monte Paterno",  46.63041, 12.31518, 2744, 120, 100, 20,  dict(peak=0.0, drop=200, p=1.2, shoulder=None)),
]

LANDMARKS_DOLOMITI = [
    # name, lat, lon, kind  (OSM 좌표)
    ("Rifugio Auronzo", 46.61220, 12.29610, "hut"),
    ("Maria Ausiliatrice", 46.61360, 12.30735, "poi"),
    ("Rifugio Lavaredo", 46.61833, 12.31209, "hut"),
    ("Forcella Lavaredo", 46.62250, 12.31145, "pass"),
    ("Rifugio Locatelli", 46.63693, 12.31048, "hut"),
    ("Malga Langalm", 46.62566, 12.28979, "hut"),
    ("Forcella Col di Mezzo", 46.61752, 12.28425, "pass"),
    ("Monte Paterno", 46.63041, 12.31518, "peak"),
    ("Lago dei Piani", 46.63440, 12.32654, "poi"),
    ("Cadini Viewpoint", 46.60180, 12.29565, "poi"),
    ("Rifugio Fonda Savio", 46.58541, 12.28750, "hut"),
    ("Cima Cadin di Misurina", 46.57441, 12.27600, "peak"),
    ("Lago di Misurina", 46.58211, 12.25482, "poi"),
    ("Auronzo di Cadore", 46.55400, 12.43300, "poi"),
    ("Landro", 46.64127, 12.23180, "poi"),
    ("Forcella del Camoscio", 46.63012, 12.31644, "pass"),
]



# ---- 파타고니아 엘 찰텐: 화강암 첨봉 (정상 좌표·고도 OSM natural=peak, Overture base/land 경유) ----
# Copernicus 30 m 가 뭉갠 정도: 피츠로이 2,858 m(실제 3,405), 세로토레 2,593 m(3,128), 포인세노 2,704 m(3,002)
# name, lat, lon, summit, radius(m) — 반경 안을 원뿔꼴로 들어 올려 실제 정상 고도에 맞춤(벽이 가팔라짐)
SPIRES_FITZROY = [
    ("Monte Fitz Roy", -49.27125, -73.04321, 3405, 520),
    ("Aguja Poincenot", -49.28045, -73.03979, 3002, 300),
    ("Aguja Val de Biois", -49.26680, -73.04067, 2653, 170),
    ("Aguja Mermoz", -49.26362, -73.03712, 2732, 230),
    ("Aguja Guillaumet", -49.26090, -73.03298, 2574, 210),
    ("Aguja Desmochada", -49.27822, -73.04886, 2550, 160),
    ("Aguja Rafael Juárez", -49.28447, -73.03978, 2482, 140),
    ("Aguja Saint-Exupéry", -49.28818, -73.03882, 2558, 210),
    ("Cerro Torre", -49.29194, -73.09923, 3128, 280),
    # 토레 에거(문헌 2,685 m / OSM 2,850 m)는 120 m 옆 세로토레를 올리면서 약 2,830 m 가 됨 (그대로 둠)
    ("Torre Egger", -49.29089, -73.09913, 2685, 170),
    ("Cerro Standhardt", -49.28672, -73.09648, 2730, 200),  # 2,730 m (OSM 3,050 은 과대)
]
LANDMARKS_FITZROY = [
    # name, lat, lon, kind  (OSM: tourism=viewpoint·camp_site, information, water 이름)
    ("El Chaltén", -49.33152, -72.88629, "poi"),
    ("Centro de Visitantes", -49.33748, -72.88141, "poi"),
    ("Mirador Río de las Vueltas", -49.31645, -72.89858, "poi"),
    ("Laguna Capri", -49.30285, -72.92968, "poi"),
    ("Mirador Fitz Roy", -49.30023, -72.92007, "poi"),
    ("Campamento Poincenot", -49.28123, -72.96091, "hut"),
    ("Laguna de los Tres", -49.27979, -72.98572, "poi"),
    ("Laguna Sucia", -49.28530, -73.00173, "poi"),
    ("Laguna Madre", -49.29687, -72.95620, "poi"),
    ("Laguna Hija", -49.30570, -72.95288, "poi"),
    ("Mirador Cascada Margarita", -49.33618, -72.90434, "poi"),
    ("Mirador Cerro Torre", -49.33278, -72.92710, "poi"),
    ("Campamento De Agostini", -49.32600, -72.98650, "hut"),
    ("Mirador Laguna Torre", -49.33010, -72.98893, "poi"),
    ("Mirador Maestri", -49.31820, -73.00176, "poi"),
    ("Laguna Torre", -49.32293, -73.00841, "poi"),
    ("Cerro Madsen", -49.26939, -72.99246, "peak"),
    ("Loma del Pliegue Tumbado", -49.35944, -72.96752, "peak"),
    ("Cerro Solo", -49.34291, -73.02771, "peak"),
]

TOWERS = TOWERS_DOLOMITI if REGION == "dolomiti" else []
_D = region_data()
SPIRES = SPIRES_FITZROY if REGION == "fitzroy" else getattr(_D, "SPIRES", [])
LANDMARKS = {"dolomiti": LANDMARKS_DOLOMITI, "fitzroy": LANDMARKS_FITZROY}.get(REGION) or _D.LANDMARKS

# 화소 위치 보정: 돌로미티는 처음 만들 때의 식(타일 북서 모서리 정수 경위도 기준 -0.5 px)을 그대로 유지
PX_SHIFT = {"dolomiti": -0.5}.get(REGION, 0.0)


def sample(dem, lat, lon, order):
    # dem = (배열, 북서 모서리 lon, lat, 화소 크기 deg). 화소 중심 = 모서리 + (i + 0.5) * res
    a, lon0, lat0, res = dem
    r = (lat0 - lat) / res - 0.5 + PX_SHIFT
    c = (lon - lon0) / res - 0.5 + PX_SHIFT
    return map_coordinates(a, [r, c], order=order, mode="nearest")


class Lidar:
    """South Tyrol DTM (+ DSM on high rock), sampled at lat/lon; NaN where there is no data"""

    def __init__(self, dtm_path, dsm_path=None):
        from pyproj import Transformer
        self.T = Transformer.from_crs(4326, 25832, always_xy=True)
        self.layers = [self._open(dtm_path)] + ([self._open(dsm_path)] if dsm_path else [])

    @staticmethod
    def _open(path):
        ds = rasterio.open(path)
        a = ds.read(1).astype(np.float32)
        valid = (a > -1000).astype(np.float32)
        a[valid == 0] = 0
        return a, valid, ds.transform

    def _one(self, layer, e, n, prefilter):
        a, valid, tr = layer
        if prefilter:
            # normalised so nodata does not bleed in
            a = gaussian_filter(a * valid, prefilter)
            vv = gaussian_filter(valid, prefilter)
            a = np.where(vv > 1e-3, a / np.maximum(vv, 1e-3), 0)
            valid = vv
        col = (e - tr.c) / tr.a - 0.5
        row = (n - tr.f) / tr.e - 0.5
        h = map_coordinates(a, [row, col], order=1, mode="constant", cval=0)
        v = map_coordinates(valid, [row, col], order=1, mode="constant", cval=0)
        h[v < 0.999] = np.nan
        return h

    def sample(self, lat, lon, prefilter=0.0):
        e, n = self.T.transform(lon, lat)
        h = self._one(self.layers[0], e, n, prefilter)
        if len(self.layers) > 1:
            # DSM only on bare high rock (no trees or huts above ~2,500 m): restores summits the DTM filter clipped
            s = self._one(self.layers[1], e, n, prefilter)
            w = np.clip((np.nan_to_num(h) - 2500) / 100, 0, 1)
            ok = ~np.isnan(s) & ~np.isnan(h)
            h[ok] = h[ok] + np.maximum(0, s[ok] - h[ok]) * w[ok]
        return h


def edge_weight(valid, cell, feather):
    """0 outside / at the edge of valid, smoothly 1 at `feather` metres inside"""
    d = distance_transform_edt(valid) * cell
    t = np.clip(d / feather, 0, 1)
    return t * t * (3 - 2 * t)


# 공식 정상 높이 (LiDAR 2.5 m 격자는 뾰족한 꼭대기를 몇 m 낮게 잡음 → 정상 둘레 반경 R 만 살짝 들어 올림)
SUMMITS = [("Cima Grande", 2999), ("Cima Ovest", 2973), ("Cima Piccola", 2857), ("Monte Paterno", 2744)]


def summit_fix(H, m, radius):
    X = m["x0"] + np.arange(m["width"]) * m["cell"]
    Z = m["z0"] + np.arange(m["height"]) * m["cell"]
    for name, official in SUMMITS:
        t = next(t for t in TOWERS if t[0] == name)
        cx, cz = to_local(t[1], t[2])
        ci = int(round((cx - m["x0"]) / m["cell"]))
        ri = int(round((cz - m["z0"]) / m["cell"]))
        k = int(round(50 / m["cell"]))
        if not (k <= ci < m["width"] - k and k <= ri < m["height"] - k):
            continue
        win = H[ri - k:ri + k + 1, ci - k:ci + k + 1]
        rr, cc = np.unravel_index(np.argmax(win), win.shape)
        px, pz = X[ci - k + cc], Z[ri - k + rr]
        delta = official - float(win.max())
        if delta <= 0:
            continue
        d = np.hypot(X[None, :] - px, Z[:, None] - pz)
        H += (delta * np.clip(1 - d / radius, 0, 1) ** 2).astype(H.dtype)
        print(f"  {name:15s} LiDAR max {win.max():7.1f} -> {official} (+{delta:.1f} m within {radius:.0f} m)")


def value_noise(shape, scale_cells, rng):
    """smooth random field with feature size ~scale_cells, roughly in [-1,1]"""
    f = gaussian_filter(rng.standard_normal(shape), scale_cells)
    return f / (np.abs(f).max() + 1e-9)


def build_near(dem, lidar=None):
    cell = NEAR["cell"]
    x0, z0 = to_local(NEAR["lat"][1], NEAR["lon"][0])  # NW corner
    x1, z1 = to_local(NEAR["lat"][0], NEAR["lon"][1])  # SE corner
    w = int((x1 - x0) / cell) + 1
    h = int((z1 - z0) / cell) + 1
    xs = x0 + np.arange(w) * cell
    zs = z0 + np.arange(h) * cell
    X, Z = np.meshgrid(xs, zs)
    lat = LAT0 - Z / M_LAT
    lon = LON0 + X / M_LON
    H = sample(dem, lat, lon, order=3).astype(np.float64)

    # 1) recover relief lost by the 30 m DSM: unsharp mask, stronger on steep ground
    gy, gx = np.gradient(H, cell)
    slope = np.sqrt(gx * gx + gy * gy)
    steep = np.clip((slope - 0.35) / 0.6, 0, 1)
    k = 12.5 / cell  # 필터 크기는 m 기준 (12.5 m 격자에서 만든 값; 큰 지도 25 m 격자도 같은 모양)
    H = H + (H - gaussian_filter(H, 5 * k)) * (0.5 + 0.8 * steep)

    rng = np.random.default_rng(7)

    # LiDAR (2.5 m) where available; light prefilter (1 px) against aliasing on the 12.5 m grid
    W = np.zeros_like(H)
    L = None
    if lidar is not None:
        L = lidar.sample(lat.ravel(), lon.ravel(), prefilter=1.0).reshape(H.shape)
        W = edge_weight(~np.isnan(L), cell, LIDAR_FEATHER)
        print(f"  LiDAR covers {np.mean(~np.isnan(L)) * 100:.0f}% of near")

    # 2) re-sculpt the towers
    def periodic_noise(ang, k, seed):
        r = np.random.default_rng(seed)
        out = np.zeros_like(ang)
        for f in range(1, k + 1):
            out += r.standard_normal() * np.sin(ang * f + r.uniform(0, 6.283)) / f ** 0.9
        return out / np.sqrt(k)

    for ti, (name, la, lo, summit, rx, ry, rot, top) in enumerate(TOWERS):
        cx, cz = to_local(la, lo)
        ci = int(round((cx - x0) / cell))
        ri = int(round((cz - z0) / cell))
        if W[ri, ci] > 0.99:
            print(f"  {name:15s} LiDAR (no re-sculpting)")
            continue
        a = math.radians(rot)
        u = (X - cx) * math.cos(a) + (Z - cz) * math.sin(a)
        v = -(X - cx) * math.sin(a) + (Z - cz) * math.cos(a)
        ang = np.arctan2(v, u)
        # irregular footprint: buttresses + deep chimneys/gullies
        wob = 1 + 0.09 * periodic_noise(ang, 24, 100 + ti)
        r2 = np.random.default_rng(200 + ti)
        for _ in range(7):
            k = r2.integers(3, 9)
            wob -= 0.10 * np.maximum(0, np.sin(ang * k + r2.uniform(0, 6.283))) ** 24
        n = 3.0
        d = ((np.abs(u) / rx) ** n + (np.abs(v) / ry) ** n) ** (1 / n) / wob
        ring = (d > 1.0) & (d < 1.35)
        base = np.percentile(H[ring], 30)
        # top profile along u (this is the silhouette seen from north/south)
        un = np.clip(u / rx, -1.2, 1.2)
        top_h = summit - top["drop"] * np.abs(un - top["peak"]) ** top["p"]
        if top["shoulder"]:
            su, sd = top["shoulder"]
            top_h -= sd * np.clip((un - su) / 0.08, 0, 1)
        # crenellated summit edge
        top_h += 10 * value_noise(H.shape, 1.5, rng)
        # walls: vertical with a ledge band at ~35% height
        wall = np.clip((1.0 - d) / 0.07, 0, 1)
        f = wall ** 0.35
        ledge = np.clip((1.0 - d) / 0.03, 0, 1) * 0.12
        f = np.maximum(f, ledge)
        stamp = base + (top_h - base) * f
        stamp[d >= 1] = -1e9
        H = np.maximum(H, stamp)
        print(f"  {name:15s} base {base:6.0f} -> summit {summit}")

    # 2b) 화강암 첨봉: DEM 모양은 살리고 정상 둘레를 원뿔꼴로 들어 올려 실제 고도로 (3번 반복해 정확히 맞춤)
    for name, la, lo, summit, rad in SPIRES:
        cx, cz = to_local(la, lo)
        d = np.hypot(X - cx, Z - cz)
        win = d < rad * 1.8
        ring = (d > rad) & (d < rad * 1.6)
        base = np.percentile(H[ring], 25)
        before = H[d < 40].max()
        for _ in range(3):
            top = H[d < 40].max()
            if summit - top < 1:
                break
            rel = np.clip((H - base) / max(top - base, 1), 0, 1) ** 1.3
            cone = np.clip(1 - d / rad, 0, 1) ** 1.5
            H = np.where(win, H + (summit - top) * cone * rel, H)
        print(f"  {name:20s} DEM {before:6.0f} -> {H[d < 40].max():6.0f} (real {summit}, base {base:.0f})")

    # 2c) 화강암 바위산 덩어리 (v2.47, region_data MASSIFS — 설악산 울산바위): 30 m DEM 이 뭉갠 거대한 바위 덩어리를 다시 세움.
    #     능선 선(crest)을 따라 둥근 정상부 + 봉우리 혹 + 둘레 수직에 가까운 절벽. 원래 지형보다 높은 곳만 바꿈
    for m in getattr(_D, "MASSIFS", []) if _D is not None else []:
        pts = [(*to_local(la, lo), hh) for la, lo, hh in m["crest"]]
        half, cliff, base = m["half"], m["cliff"], m["base"]
        best_d = np.full(H.shape, 1e9)
        crest_h = np.zeros(H.shape)
        along = np.zeros(H.shape)
        acc = 0.0
        for (ax, az, ah), (bx, bz, bh) in zip(pts[:-1], pts[1:]):
            vx, vz = bx - ax, bz - az
            L2 = vx * vx + vz * vz
            t = np.clip(((X - ax) * vx + (Z - az) * vz) / L2, 0, 1)
            d = np.hypot(X - (ax + vx * t), Z - (az + vz * t))
            sel = d < best_d
            best_d = np.where(sel, d, best_d)
            crest_h = np.where(sel, ah + (bh - ah) * t, crest_h)
            along = np.where(sel, acc + t * np.sqrt(L2), along)
            acc += float(np.sqrt(L2))
        # 정상부: 가운데가 둥글게 (가장자리 30 m 낮아짐) + 봉우리 혹 (간격 m["knob"], 높이 ±m["knobH"])
        knobs = np.cos(along / m["knob"] * 2 * np.pi) * 0.5 + 0.5
        top = crest_h - 30 * np.clip(best_d / half, 0, 1) ** 2 - m["knobH"] * (1 - knobs)
        # 둘레 절벽: half ~ half + cliff 에서 base 까지 거의 수직 (아래쪽만 조금 완만한 너덜)
        f = np.clip((best_d - half) / cliff, 0, 1)
        sculpt = np.where(best_d <= half, top, top + (base - top) * (f ** 0.45))
        sculpt = np.where(best_d < half + cliff, sculpt, -1e9)
        # 철계단 길 (v2.48): 코스 선 둘레 22 m 는 절벽 대신 계단 경사로 — 이전 build_features 결과(features.json)의 코스 선을 씀.
        #   계단 시작(체크포인트 from_cp + offset m) 전은 원래 지형, 그 뒤는 '원래 지형' 과 '정상에서 grade 경사로 내려오는 선' 중 높은 쪽
        #   (계단은 원래 지형을 따라 오르다가 마지막 바위 벽을 grade 경사의 철계단으로 오름). 바위 덩어리는 이 둘레에서 깎이고 모자란 곳은 돋움
        # v2.48 지그재그: features.json 의 switchbacks [zs, ze] 가 있으면, 그 전 150 m 는 원래 지형(바위 덩어리 없음),
        #   zs~ze 는 축(A→B)을 따라 고르게 오르는 바위 비탈면(높이 = 축 위 진행 비율로 zs 지형 → ze 바위 위 높이) — 지그재그 계단이 이 면을 꺾으며 오름
        rp = m.get("ramp")
        fpath = os.path.join(OUT, "features.json")
        corridor = None
        if rp and os.path.exists(fpath):
            fc = json.load(open(fpath))["courses"][rp["course"]]
            cpts = fc["points"]
            cum = [0.0]
            for pa, pb in zip(cpts[:-1], cpts[1:]):
                cum.append(cum[-1] + float(np.hypot(pb[0] - pa[0], pb[2] - pa[2])))
            cps = {cp["name"]: cp["d"] for cp in fc["checkpoints"]}
            sbz = fc.get("switchbacks")
            zs, ze = sbz[0] if sbz else (cps[rp["from_cp"]] + rp["offset"], cum[-1])
            seg = [(p_, c_) for p_, c_ in zip(cpts, cum) if zs - 150 <= c_ <= ze + 0.5]
            at = lambda pp: float(map_coordinates(H, [[(pp[2] - z0) / cell], [(pp[0] - x0) / cell]], order=1, mode="nearest")[0])
            hpre = [at(p_) for p_, _ in seg]
            iz = min(range(len(seg)), key=lambda i: abs(seg[i][1] - zs))
            A = seg[iz][0]
            Bp = seg[-1][0]
            hA = hpre[iz]
            Hm = np.maximum(H, sculpt)
            hB = float(map_coordinates(Hm, [[(Bp[2] - z0) / cell], [(Bp[0] - x0) / cell]], order=1, mode="nearest")[0])
            axv = np.array([Bp[0] - A[0], Bp[2] - A[2]])
            axL = float(np.linalg.norm(axv))
            rd = np.full(H.shape, 1e9)
            rh = np.zeros(H.shape)
            for (pa, ca), (pb, cb), ha, hb in zip(seg[:-1], seg[1:], hpre[:-1], hpre[1:]):
                vx, vz = pb[0] - pa[0], pb[2] - pa[2]
                L2 = max(vx * vx + vz * vz, 1e-6)
                t = np.clip(((X - pa[0]) * vx + (Z - pa[2]) * vz) / L2, 0, 1)
                d = np.hypot(X - (pa[0] + vx * t), Z - (pa[2] + vz * t))
                sel = d < rd
                rd = np.where(sel, d, rd)
                if ca >= zs - 0.5:
                    pt = np.clip(((X - A[0]) * axv[0] + (Z - A[2]) * axv[1]) / (axL * axL), 0, 1)
                    rh = np.where(sel, hA + (hB - hA) * pt, rh)
                else:
                    rh = np.where(sel, ha + (hb - ha) * t, rh)
            corridor = (rd, rh)
            print(f"  stairs {rp['course']}: 지그재그 {zs:.0f}-{ze:.0f} m, 축 {axL:.0f} m, {hA:.0f} -> {hB:.0f} m (축 경사 {(hB - hA) / max(axL, 1):.2f})")
        before = H[best_d < half].max() if (best_d < half).any() else 0
        H = np.maximum(H, sculpt)
        if corridor is not None:
            rd, rh = corridor
            # 길 6 m 안은 계단 경사로, 34 m 에서 원래 바위 (바위 덩어리에서는 계단이 바위 틈(골)을 따라 오름)
            rw = np.clip((rd - 6) / 28, 0, 1)
            rw = rw * rw * (3 - 2 * rw)
            H = np.where(rd < 34, rh + (H - rh) * rw, H)
        print(f"  massif {m['name']}: crest {before:.0f} -> {H[best_d < half].max():.0f} m, cells {(best_d < half + cliff).sum()}")

    # 3) fine crag detail on rock (horizontal-ish strata + noise), only where steep
    gy, gx = np.gradient(H, cell)
    slope = np.sqrt(gx * gx + gy * gy)
    rock = np.clip((slope - 0.7) / 0.8, 0, 1)
    detail = 7 * value_noise(H.shape, max(0.7, 2.0 * k), rng) + (4 * value_noise(H.shape, 1.0 * k, rng) if k >= 0.7 else 0)
    H = H + detail * rock
    # gentle meadow undulation everywhere
    H = H + 1.5 * value_noise(H.shape, max(1.0, 3.0 * k), rng) * (1 - rock)

    # 4) measured terrain wins where it exists (all the synthetic detail above is only for Copernicus areas)
    if L is not None:
        H = np.where(W > 0, H + (np.nan_to_num(L) - H) * W, H)

    return H.astype(np.float32), dict(width=w, height=h, x0=x0, z0=z0, cell=cell)


def build_hero(near, nm, lidar):
    """2.5 m patch; outer ring = near grid's triangle interpolation (seamless with neighbouring chunks)"""
    f = HERO["f"]
    cell = nm["cell"] / f
    w = (HERO["c1"] - HERO["c0"]) * f + 1
    h = (HERO["r1"] - HERO["r0"]) * f + 1
    x0 = nm["x0"] + HERO["c0"] * nm["cell"]
    z0 = nm["z0"] + HERO["r0"] * nm["cell"]
    X, Z = np.meshgrid(x0 + np.arange(w) * cell, z0 + np.arange(h) * cell)
    # near, interpolated exactly like the mesh triangles (a,d,b), (b,d,e)
    c = (X - nm["x0"]) / nm["cell"]
    r = (Z - nm["z0"]) / nm["cell"]
    c0 = np.minimum(np.floor(c).astype(int), nm["width"] - 2)
    r0 = np.minimum(np.floor(r).astype(int), nm["height"] - 2)
    fc, fr = c - c0, r - r0
    A = near[r0, c0]; B = near[r0, c0 + 1]; D = near[r0 + 1, c0]; E = near[r0 + 1, c0 + 1]
    Hn = np.where(fc + fr < 1, A + (B - A) * fc + (D - A) * fr, E + (D - E) * (1 - fc) + (B - E) * (1 - fr))
    lat = LAT0 - Z / M_LAT
    lon = LON0 + X / M_LON
    L = lidar.sample(lat.ravel(), lon.ravel()).reshape(X.shape)
    valid = ~np.isnan(L)
    inner = np.ones_like(valid)
    inner[0, :] = inner[-1, :] = inner[:, 0] = inner[:, -1] = False
    Wt = edge_weight(valid, cell, LIDAR_FEATHER * 0.5) * edge_weight(inner, cell, HERO_FEATHER)
    H = Hn + (np.nan_to_num(L) - Hn) * Wt
    print(f"  hero {w}x{h} @ {cell} m, LiDAR {np.mean(valid) * 100:.0f}%")
    return H.astype(np.float32), dict(width=w, height=h, x0=x0, z0=z0, cell=cell)


def build_far(dem):
    n = FAR["n"]
    x0, z0 = to_local(FAR["lat"][1], FAR["lon"][0])
    x1, z1 = to_local(FAR["lat"][0], FAR["lon"][1])
    cx = (x1 - x0) / (n - 1)
    cz = (z1 - z0) / (n - 1)
    cell = max(cx, cz)
    w = int((x1 - x0) / cell) + 1
    h = int((z1 - z0) / cell) + 1
    X, Z = np.meshgrid(x0 + np.arange(w) * cell, z0 + np.arange(h) * cell)
    lat = LAT0 - Z / M_LAT
    lon = LON0 + X / M_LON
    H = sample(dem, lat, lon, order=1).astype(np.float64)
    H = H + (H - gaussian_filter(H, 2)) * 0.6  # crisper ridgelines on the horizon
    # v2.13: 근경 밖 원경 봉우리(region_data FAR_SPIRES, 예: 에베레스트 지역의 마칼루·초오유)를 공식 고도로 (없으면 그대로)
    for name, la, lo, summit, rad in getattr(_D, "FAR_SPIRES", []) if _D is not None else []:
        cx, cz = to_local(la, lo)
        d = np.hypot(X - cx, Z - cz)
        top = H[d < max(rad * 0.25, cell)].max()
        if summit > top:
            H += (summit - top) * np.clip(1 - d / rad, 0, 1) ** 1.5
        print(f"  far {name:16s} DEM {top:6.0f} -> {H[d < max(rad * 0.25, cell)].max():6.0f} (real {summit})")
    return H.astype(np.float32), dict(width=w, height=h, x0=x0, z0=z0, cell=cell)


def height_at(H, m, x, z):
    c = (x - m["x0"]) / m["cell"]
    r = (z - m["z0"]) / m["cell"]
    return float(map_coordinates(H, [[r], [c]], order=1)[0])


def save_png(H, path):
    from PIL import Image
    # h = (B*65536 + R*256 + G) / 10 - 100 (m). B 는 6,453.5 m 넘는 고봉(레닌봉 등)만 1 — 기존 지역은 B=0 이라 같은 값
    v = np.clip(np.round((H.astype(np.float64) + 100.0) * 10.0), 0, 16777215).astype(np.uint32)
    rgba = np.zeros(H.shape + (4,), np.uint8)
    rgba[..., 0] = (v >> 8) & 255
    rgba[..., 1] = v & 255
    rgba[..., 2] = v >> 16
    rgba[..., 3] = 255
    Image.fromarray(rgba, "RGBA").save(path, optimize=True)


def main():
    if REGION == "dolomiti":
        # 돌로미티: Copernicus 타일 1개 + (선택) 남티롤 LiDAR DTM/DSM
        srcs = [rasterio.open(sys.argv[1])]
        lidar = Lidar(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None) if len(sys.argv) > 2 else None
    else:
        srcs = [rasterio.open(p) for p in sys.argv[1:]]
        lidar = None
    if len(srcs) == 1:
        a, t = srcs[0].read(1), srcs[0].transform
    else:  # 여러 타일 이어 붙이기
        m, t = merge(srcs)
        a = m[0]
    dem = (a.astype(np.float32), t.c, t.f, t.a)
    os.makedirs(OUT, exist_ok=True)

    print("near ...")
    near, nm = build_near(dem, lidar)
    hero, hm = None, None
    if lidar:
        summit_fix(near, nm, 30)
        hero, hm = build_hero(near, nm, lidar)
        summit_fix(hero, hm, 18)
    print("far ...")
    far, fm = build_far(dem)

    save_png(near, os.path.join(OUT, "near.png"))
    save_png(far, os.path.join(OUT, "far.png"))
    if hero is not None:
        save_png(hero, os.path.join(OUT, "hero.png"))
    for old in ("near.bin", "far.bin"):
        if os.path.exists(os.path.join(OUT, old)):
            os.remove(os.path.join(OUT, old))

    marks = []
    for name, la, lo, kind in LANDMARKS + [(t[0], t[1], t[2], "peak") for t in TOWERS[:3]] + [(t[0], t[1], t[2], "peak") for t in SPIRES]:
        x, z = to_local(la, lo)
        inside = hm and hm["x0"] <= x <= hm["x0"] + (hm["width"] - 1) * hm["cell"] and \
            hm["z0"] <= z <= hm["z0"] + (hm["height"] - 1) * hm["cell"]
        in_near = nm["x0"] <= x <= nm["x0"] + (nm["width"] - 1) * nm["cell"] and nm["z0"] <= z <= nm["z0"] + (nm["height"] - 1) * nm["cell"]
        if not inside and not in_near:
            # 근경 밖 원경 산(잉카: 살칸타이·베로니카): 원경 격자 둘레 최고점
            ci, ri = int(round((x - fm["x0"]) / fm["cell"])), int(round((z - fm["z0"]) / fm["cell"]))
            y = float(far[max(0, ri - 1):ri + 2, max(0, ci - 1):ci + 2].max())
            marks.append(dict(name=name, kind=kind, lat=la, lon=lo, x=round(x, 1), z=round(z, 1), y=round(y, 1)))
            print(f"  {name:22s} x={x:8.0f} z={z:8.0f} elev={y:6.0f} (far)")
            continue
        y = height_at(hero, hm, x, z) if inside else height_at(near, nm, x, z)
        in_near = nm["x0"] <= x <= nm["x0"] + (nm["width"] - 1) * nm["cell"] and \
            nm["z0"] <= z <= nm["z0"] + (nm["height"] - 1) * nm["cell"]
        if not in_near:  # 근경 밖 지명(원경 봉우리): 원경 격자에서 둘레 300 m 안 최고점
            ci, ri = int(round((x - fm["x0"]) / fm["cell"])), int(round((z - fm["z0"]) / fm["cell"]))
            k = max(1, int(round(300 / fm["cell"])))
            y = float(far[max(0, ri - k):ri + k + 1, max(0, ci - k):ci + k + 1].max())
        elif kind == "peak":
            # 정상 표시는 OSM 좌표 둘레 30 m 안 최고점 (좌표가 꼭대기에서 몇 m 어긋나도 정상 높이로)
            Hg, g = (hero, hm) if inside else (near, nm)
            ci, ri = int(round((x - g["x0"]) / g["cell"])), int(round((z - g["z0"]) / g["cell"]))
            k = max(1, int(round(30 / g["cell"])))
            y = max(y, float(Hg[max(0, ri - k):ri + k + 1, max(0, ci - k):ci + k + 1].max()))
        marks.append(dict(name=name, kind=kind, lat=la, lon=lo, x=round(x, 1), z=round(z, 1), y=round(y, 1)))
        print(f"  {name:22s} x={x:8.0f} z={z:8.0f} elev={y:6.0f}")

    meta = dict(
        origin=dict(lat=LAT0, lon=LON0, name=ORIGIN_NAME),
        source=("South Tyrol LiDAR DTM/DSM 2.5 m (CC0, Provincia autonoma di Bolzano) + Copernicus GLO-30 DEM (ESA)"
                if lidar else "Copernicus GLO-30 DEM (ESA) - towers re-sculpted to real summit heights"),
        near=nm,
        **(dict(hero=hm) if hm else {}),
        far=fm,
        landmarks=marks,
    )
    mp = os.path.join(OUT, "meta.json")
    if os.path.exists(mp):  # build_vegetation.py 가 넣은 식생 해상도는 남김
        old = json.load(open(mp))
        if "veg" in old:
            meta["veg"] = old["veg"]
    with open(mp, "w") as f:
        json.dump(meta, f, indent=1)
    print("near", nm["width"], "x", nm["height"], " far", fm["width"], "x", fm["height"],
          f"(far cell {fm['cell']:.0f} m)")


if __name__ == "__main__":
    main()
