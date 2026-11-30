"""
Tre Cime di Lavaredo terrain builder (look-dev).

Input : Copernicus GLO-30 DEM tile (N46 E012)
        https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N46_00_E012_00_DEM/Copernicus_DSM_COG_10_N46_00_E012_00_DEM.tif
Output: public/terrain/near.png, far.png, meta.json
        PNG: 16-bit height in R (high byte) + G (low byte), h = (R*256+G)/10 - 100 m (0.1 m, lossless)
        row 0 = north

Local frame: origin = Cima Grande summit (46.61944N, 12.30254E, OSM)
  x = east (m), z = south (m)  -> three.js: -z is north, y = elevation (m, real)

Precise terrain: South Tyrol LiDAR DTM 2.5 m (+ DSM 2.5 m on bare rock above ~2,500 m so
the tower summits are not clipped by the ground filter), CC0, Provincia autonoma di Bolzano.
  - near.png: LiDAR where it exists (north of the South Tyrol / Veneto border), Copernicus
    elsewhere, blended over 250 m inside the LiDAR edge
  - hero.png: 2.5 m patch around the Tre Cime + Monte Paterno (3x3 near chunks = 2.4 km),
    used only by the ultra/high quality levels. Its outer ring equals the near grid exactly.
  - TOWERS re-sculpting (old 30 m workaround) only runs for a tower whose summit has no LiDAR.
Download the LiDAR with tools/fetch_bz_dtm.py.

usage: python3 tools/build_terrain.py <cop30.tif> [<dtm25.tif> <dsm25.tif>]
"""
import json
import math
import os
import sys

import numpy as np
import rasterio
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

LAT0, LON0 = 46.61944, 12.30254
M_LAT = 111132.954 - 559.822 * math.cos(2 * math.radians(LAT0))
M_LON = 111412.84 * math.cos(math.radians(LAT0)) - 93.5 * math.cos(3 * math.radians(LAT0))

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "terrain")

# near: walkable / hero area (includes Cadini di Misurina, Paterno, Locatelli)
NEAR = dict(lat=(46.535, 46.648), lon=(12.205, 12.460), cell=12.5)
# hero: 2.5 m patch = near chunks (64 cells) cols 8..10, rows 2..4 -> x -1071..1329, z -1575..825
CHUNK = 64
HERO = dict(c0=8 * CHUNK, c1=11 * CHUNK, r0=2 * CHUNK, r1=5 * CHUNK, f=5)
LIDAR_FEATHER = 250.0  # m, LiDAR -> Copernicus blend inside the LiDAR edge
HERO_FEATHER = 120.0  # m, hero -> near blend inside the hero edge
# far: horizon ranges (Cristallo, Sorapiss, Antelao, Sesto Dolomites, Croda Rossa)
FAR = dict(lat=(46.40, 46.84), lon=(12.0, 12.66), n=640)

# real summit heights; positions from published coordinates
TOWERS = [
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

LANDMARKS = [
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


def to_local(lat, lon):
    return (lon - LON0) * M_LON, -(lat - LAT0) * M_LAT


def sample(dem, lat, lon, order):
    # tile: row = (47 - lat) * 3600, col = (lon - 12) * 3600 (pixel-is-area, centre +0.5)
    r = (47.0 - lat) * 3600.0 - 0.5
    c = (lon - 12.0) * 3600.0 - 0.5
    return map_coordinates(dem, [r, c], order=order, mode="nearest")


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
    H = H + (H - gaussian_filter(H, 5)) * (0.5 + 0.8 * steep)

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

    # 3) fine crag detail on rock (horizontal-ish strata + noise), only where steep
    gy, gx = np.gradient(H, cell)
    slope = np.sqrt(gx * gx + gy * gy)
    rock = np.clip((slope - 0.7) / 0.8, 0, 1)
    detail = 7 * value_noise(H.shape, 2.0, rng) + 4 * value_noise(H.shape, 1.0, rng)
    H = H + detail * rock
    # gentle meadow undulation everywhere
    H = H + 1.5 * value_noise(H.shape, 3.0, rng) * (1 - rock)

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
    return H.astype(np.float32), dict(width=w, height=h, x0=x0, z0=z0, cell=cell)


def height_at(H, m, x, z):
    c = (x - m["x0"]) / m["cell"]
    r = (z - m["z0"]) / m["cell"]
    return float(map_coordinates(H, [[r], [c]], order=1)[0])


def save_png(H, path):
    from PIL import Image
    v = np.clip(np.round((H.astype(np.float64) + 100.0) * 10.0), 0, 65535).astype(np.uint32)
    rgba = np.zeros(H.shape + (4,), np.uint8)
    rgba[..., 0] = v >> 8
    rgba[..., 1] = v & 255
    rgba[..., 3] = 255
    Image.fromarray(rgba, "RGBA").save(path, optimize=True)


def main():
    src = sys.argv[1]
    dem = rasterio.open(src).read(1).astype(np.float32)
    lidar = Lidar(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None) if len(sys.argv) > 2 else None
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
    for name, la, lo, kind in LANDMARKS + [(t[0], t[1], t[2], "peak") for t in TOWERS[:3]]:
        x, z = to_local(la, lo)
        inside = hm and hm["x0"] <= x <= hm["x0"] + (hm["width"] - 1) * hm["cell"] and \
            hm["z0"] <= z <= hm["z0"] + (hm["height"] - 1) * hm["cell"]
        y = height_at(hero, hm, x, z) if inside else height_at(near, nm, x, z)
        if kind == "peak":
            # 정상 표시는 OSM 좌표 둘레 30 m 안 최고점 (좌표가 꼭대기에서 몇 m 어긋나도 정상 높이로)
            Hg, g = (hero, hm) if inside else (near, nm)
            ci, ri = int(round((x - g["x0"]) / g["cell"])), int(round((z - g["z0"]) / g["cell"]))
            k = max(1, int(round(30 / g["cell"])))
            y = max(y, float(Hg[max(0, ri - k):ri + k + 1, max(0, ci - k):ci + k + 1].max()))
        marks.append(dict(name=name, kind=kind, lat=la, lon=lo, x=round(x, 1), z=round(z, 1), y=round(y, 1)))
        print(f"  {name:22s} x={x:8.0f} z={z:8.0f} elev={y:6.0f}")

    meta = dict(
        origin=dict(lat=LAT0, lon=LON0, name="Cima Grande di Lavaredo"),
        source=("South Tyrol LiDAR DTM/DSM 2.5 m (CC0, Provincia autonoma di Bolzano) + Copernicus GLO-30 DEM (ESA)"
                if lidar else "Copernicus GLO-30 DEM (ESA) - towers re-sculpted to real summit heights"),
        near=nm,
        **(dict(hero=hm) if hm else {}),
        far=fm,
        landmarks=marks,
    )
    with open(os.path.join(OUT, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print("near", nm["width"], "x", nm["height"], " far", fm["width"], "x", fm["height"],
          f"(far cell {fm['cell']:.0f} m)")


if __name__ == "__main__":
    main()
