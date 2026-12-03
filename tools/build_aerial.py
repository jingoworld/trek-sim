"""
v2.28 항공사진(정사영상) 고해상도 타일 — 실사(STYLE_REAL) 스타일에서 코스 둘레만 sat.jpg(Sentinel-2 10 m) 대신 씀.

출력: public/terrain/<지역>/aerial/index.json + p_<ci>_<cj>.jpg (타일 JPEG 들을 이어 붙인 묶음 파일)
  - 타일: 한 변 TILE_PX 화소, RES m/px, 근경 격자 원점(near.x0, z0)에 맞춘 정사각 격자 (1행 = 북쪽, sRGB)
  - 코스(features.json courses) 에서 CORRIDOR m 안에 걸치는 타일만
  - 묶음: 8×8 타일(4 km)씩 한 파일 (배포 파일 수 제한 — 아티팩트 한 판 511 파일)

자료 (무료·재배포 가능, 출처 표기 필요):
  ign   : 프랑스 IGN BD ORTHO® 20 cm (Licence Ouverte / Etalab 2.0) — data.geopf.fr WMS-R 'ORTHOIMAGERY.ORTHOPHOTOS'
          EPSG:4326 로 타일 범위를 그대로 요청 (지역 좌표는 경위도에 선형이라 재투영 없이 정확히 맞음), PNG 투명 = 자료 없음
  swiss : swisstopo SWISSIMAGE 10 cm (알프스 25 cm, 스위스 공개 정부 자료 OGD — 출처 표기 '© swisstopo')
          wmts.geo.admin.ch EPSG:3857 타일(z17 ≈ 0.83 m) 모자이크 → 지역 격자로 다시 표본
  linz  : 뉴질랜드 LINZ 항공사진 (CC BY 4.0) — AWS 공개 버킷 nz-imagery 의 COG (EPSG:2193)
          남부 Southland 0.25 m (2023-24) > Otago 0.3 m (2017-19) > Southland 0.75 m (2005-11) 순으로 채움

색 맞추기: 항공사진은 촬영일·카메라가 Sentinel 과 달라서 그대로 두면 경계에 이음새가 보인다.
  큰 규모(가우스 σ = MATCH_M m) 색은 Sentinel 알베도(촬영 당시 그늘을 DEM 으로 지운 것)에 맞추고
  작은 무늬(바위·나무·길·집)만 항공사진에서 가져온다: out = A · blur(S) / blur(A) (배율 0.55~1.8 로 제한)
  → 큰 산 그늘도 함께 옅어짐. 자료 없는 화소는 Sentinel 을 키운 색으로 채우고 경계를 부드럽게 섞음.

usage: REGION=<id> python3 tools/build_aerial.py      (캐시: tools/.cache/aerial/<지역>/)
"""
import io
import json
import math
import re
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, binary_erosion, uniform_filter

from regions import HERE, LAT0, LON0, M_LAT, M_LON, REGION, TERRAIN

CFG = {
    # 돌로미티: 남티롤 정사영상 2023 (20 cm, CC0 — data.civis.bz.it 'ortofoto-2023'). 남티롤 경계 + 주변 조금만 있음
    # (아우론초 산장 일대 포함). 베네토(AGEA) 정사영상은 '모든 권리 보유'라 재배포 불가 → 나머지는 Sentinel (v2.30)
    "dolomiti": dict(sources=["bz"], res=1.0, corridor=400),
    "tmb": dict(sources=["ign", "swiss"], res=1.0, corridor=400),
    "hauteroute": dict(sources=["ign", "swiss"], res=1.0, corridor=400),
    "fiordland": dict(sources=["linz"], res=1.0, corridor=400, linz=[
        ("southland", "southland_2023_0.25m", "Southland 0.25m Rural Aerial Photos (2023-2024)"),
        ("otago", "otago_2017-2019_0.3m", "Otago 0.3m Rural Aerial Photos (2017-2019)"),
        ("southland", "southland_2005-2011_0.75m", "Southland 0.75m Rural Aerial Photos (2005-2011)"),
    ]),
}
CREDIT = {
    "ign": "IGN BD ORTHO® (Licence Ouverte 2.0)",
    "swiss": "© swisstopo SWISSIMAGE",
    "linz": "LINZ aerial imagery (CC BY 4.0)",
    "bz": "Orthofoto 2023 © Autonome Provinz Bozen – Südtirol (CC0)",
}
TILE_PX = 512
MARGIN = 96  # 색 맞춤 흐림용 여유 화소 (양쪽, 이웃 타일과 색이 이어지게 넉넉히)
MATCH_M = 25.0
PACK = 8
UA = {"User-Agent": "trek-sim-terrain-builder/1.0"}

C = CFG.get(REGION)
if not C:
    raise SystemExit(f"{REGION}: 항공사진 자료 없음 (CFG)")
RES = C["res"]
T = TILE_PX * RES
CACHE = os.path.join(HERE, ".cache", "aerial", REGION)
os.makedirs(CACHE, exist_ok=True)
OUT = os.path.join(TERRAIN, "aerial")

meta = json.load(open(os.path.join(TERRAIN, "meta.json")))
G = meta["near"]
X0, Z0 = G["x0"], G["z0"]
X1 = X0 + (G["width"] - 1) * G["cell"]
Z1 = Z0 + (G["height"] - 1) * G["cell"]
NX = int(math.ceil((X1 - X0) / T))
NZ = int(math.ceil((Z1 - Z0) / T))


def http(url, tries=5):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            if e.code in (404, 204):
                return e.code, b""
            err = e
        except Exception as e:  # noqa: BLE001
            err = e
        time.sleep(1.5 * (k + 1))
    raise RuntimeError(f"{url}: {err}")


def to_lin(a):
    a = a / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def to_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)


def pix_grid(i, j):
    """타일 (i,j) 의 여유 포함 화소 중심 지역 좌표 (x, z) 1차원 배열"""
    n = TILE_PX + 2 * MARGIN
    xs = X0 + i * T + (np.arange(n) - MARGIN + 0.5) * RES
    zs = Z0 + j * T + (np.arange(n) - MARGIN + 0.5) * RES
    return xs, zs


def nodata_mask(rgb):
    """채움 값(단색 흰/검은 면)을 자료 없음으로: 3×3 에서 값이 거의 변하지 않는 아주 밝거나 어두운 곳"""
    g = rgb.mean(-1)
    var = uniform_filter(g * g, 5) - uniform_filter(g, 5) ** 2
    flat = var < 0.05
    return flat & ((g > 254.5) | (g < 0.5))


# ---------------- IGN (WMS-R, EPSG:4326) ----------------
def fetch_ign(xs, zs):
    lon0 = LON0 + (xs[0] - RES / 2) / M_LON
    lon1 = LON0 + (xs[-1] + RES / 2) / M_LON
    lat1 = LAT0 - (zs[0] - RES / 2) / M_LAT
    lat0 = LAT0 - (zs[-1] + RES / 2) / M_LAT
    n = len(xs)
    url = ("https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS"
           f"&STYLES=&CRS=EPSG:4326&BBOX={lat0:.7f},{lon0:.7f},{lat1:.7f},{lon1:.7f}&WIDTH={n}&HEIGHT={n}"
           "&FORMAT=image/png&TRANSPARENT=TRUE")
    st, b = http(url)
    if st != 200 or not b.startswith(b"\x89PNG"):
        return None, None
    im = np.array(Image.open(io.BytesIO(b)).convert("RGBA")).astype(np.float64)
    ok = (im[..., 3] > 250) & ~nodata_mask(im[..., :3])
    return im[..., :3], ok


# ---------------- 남티롤 (WMS, CRS:84 = 경도·위도 순) ----------------
def fetch_bz(xs, zs):
    lon0 = LON0 + (xs[0] - RES / 2) / M_LON
    lon1 = LON0 + (xs[-1] + RES / 2) / M_LON
    lat1 = LAT0 - (zs[0] - RES / 2) / M_LAT
    lat0 = LAT0 - (zs[-1] + RES / 2) / M_LAT
    n = len(xs)
    url = ("https://geoservices.buergernetz.bz.it/mapproxy/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
           "&LAYERS=p_bz-Orthoimagery:Aerial-2023-RGB&STYLES=&CRS=CRS:84"
           f"&BBOX={lon0:.7f},{lat0:.7f},{lon1:.7f},{lat1:.7f}&WIDTH={n}&HEIGHT={n}&FORMAT=image/png&TRANSPARENT=TRUE")
    st, b = http(url)
    if st != 200 or not b.startswith(b"\x89PNG"):
        return None, None
    im = np.array(Image.open(io.BytesIO(b)).convert("RGBA")).astype(np.float64)
    ok = (im[..., 3] > 250) & ~nodata_mask(im[..., :3])
    if not ok.any():
        return None, None
    return im[..., :3], ok


# ---------------- swisstopo (WMTS EPSG:3857) ----------------
SW_Z = 17


def merc(lon, lat):
    n = 2 ** SW_Z
    x = (lon + 180) / 360 * n * 256
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 256
    return x, y


def swiss_tile(tx, ty):
    p = os.path.join(CACHE, f"sw_{SW_Z}_{tx}_{ty}.jpg")
    if os.path.exists(p):
        b = open(p, "rb").read()
    else:
        st, b = http(f"https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{SW_Z}/{tx}/{ty}.jpeg")
        if st != 200:
            b = b""
        open(p, "wb").write(b)
    if not b:
        return None
    try:
        return np.array(Image.open(io.BytesIO(b)).convert("RGB"))
    except Exception:  # noqa: BLE001
        return None


SW_KEYS = None


def swiss_keys():
    """SWISSIMAGE 실제 자료가 있는 1 km LV95 칸 (STAC 항목). WMTS 는 스위스 밖을 거친 위성사진으로 채우므로 이걸로 거른다"""
    global SW_KEYS
    if SW_KEYS is not None:
        return SW_KEYS
    p = os.path.join(CACHE, "swiss_keys.json")
    if not os.path.exists(p):
        lons = sorted([LON0 + X0 / M_LON, LON0 + X1 / M_LON])
        lats = sorted([LAT0 - Z0 / M_LAT, LAT0 - Z1 / M_LAT])
        url = ("https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissimage-dop10/items"
               f"?bbox={lons[0]},{lats[0]},{lons[1]},{lats[1]}&limit=100")
        keys = {}
        while url:
            _, b = http(url)
            d = json.loads(b)
            for f in d["features"]:
                m = re.search(r"_(\d{4})_(\d{4})-(\d{4})$", f["id"])
                if m:
                    k = f"{m.group(2)},{m.group(3)}"
                    two = [a["href"] for a in f["assets"].values() if a.get("eo:gsd") == 2.0 or "_2_2056" in a["href"]]
                    if two and (k not in keys or keys[k][0] < int(m.group(1))):
                        keys[k] = (int(m.group(1)), two[0])
            url = next((l["href"] for l in d["links"] if l["rel"] == "next"), None)
        json.dump(keys, open(p, "w"))
        print(f"  swissimage: {len(keys)} km² cells")
    SW_KEYS = {tuple(int(v) for v in k.split(",")): u for k, (_, u) in json.load(open(p)).items()}
    return SW_KEYS


SW_MASK = {}


def swiss_cell_mask(key):
    """국경 칸: 2 m COG 의 자료 마스크(스위스 밖은 비어 있음) → (마스크, 변환)"""
    if key not in SW_MASK:
        import rasterio
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
            with rasterio.open(SW_KEYS[key]) as src:
                SW_MASK[key] = (src.dataset_mask() > 0, src.transform)
    return SW_MASK[key]


def fetch_swiss(xs, zs):
    from rasterio.warp import transform as wtf
    X, Z = np.meshgrid(xs, zs)
    # 실제 SWISSIMAGE 칸 안인지 (LV95 km 칸). 국경 칸(이웃 칸이 빠진 곳)은 거친 채움 사진이 섞이므로 잔무늬 세기로 한 번 더 거름
    st = 8
    e, n = wtf("EPSG:4326", "EPSG:2056", (LON0 + X[::st, ::st] / M_LON).ravel().tolist(), (LAT0 - Z[::st, ::st] / M_LAT).ravel().tolist())
    ke = (np.array(e) // 1000).astype(int)
    kn = (np.array(n) // 1000).astype(int)
    keys = swiss_keys()
    inside = np.array([(a, b) in keys for a, b in zip(ke, kn)])
    border = np.array([not all((a + da, b + db) in keys for da in (-1, 0, 1) for db in (-1, 0, 1)) for a, b in zip(ke, kn)])
    if not inside.any():
        return None, None
    shp = X[::st, ::st].shape
    inside = np.kron(inside.reshape(shp), np.ones((st, st)))[: X.shape[0], : X.shape[1]] > 0.5
    border = np.kron(border.reshape(shp), np.ones((st, st)))[: X.shape[0], : X.shape[1]] > 0.5
    mx, my = merc(LON0 + X / M_LON, LAT0 - Z / M_LAT)
    tx0, tx1 = int(mx.min() // 256), int(mx.max() // 256)
    ty0, ty1 = int(my.min() // 256), int(my.max() // 256)
    keys = [(tx, ty) for ty in range(ty0, ty1 + 1) for tx in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(12) as ex:
        tiles = dict(zip(keys, ex.map(lambda k: swiss_tile(*k), keys)))
    H, W = (ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256
    mos = np.zeros((H, W, 3), np.uint8)
    have = np.zeros((H, W), bool)
    for (tx, ty), im in tiles.items():
        if im is None:
            continue
        r, c = (ty - ty0) * 256, (tx - tx0) * 256
        mos[r:r + 256, c:c + 256] = im
        have[r:r + 256, c:c + 256] = True
    if not have.any():
        return None, None
    have &= ~nodata_mask(mos.astype(np.float64))
    rr, cc = my - ty0 * 256 - 0.5, mx - tx0 * 256 - 0.5
    rgb = np.stack([map_coordinates(mos[..., k].astype(np.float32), [rr, cc], order=1, mode="nearest") for k in range(3)], -1)
    ok = map_coordinates(have.astype(np.float32), [rr, cc], order=1, mode="constant", cval=0) > 0.99
    ok &= inside
    if (border & inside).any():
        # 국경 칸은 2 m 원본의 자료 마스크로 정확히
        ef, nf = wtf("EPSG:4326", "EPSG:2056", (LON0 + X / M_LON).ravel().tolist(), (LAT0 - Z / M_LAT).ravel().tolist())
        ef = np.array(ef).reshape(X.shape)
        nf = np.array(nf).reshape(X.shape)
        kef, knf = (ef // 1000).astype(int), (nf // 1000).astype(int)
        for key in set(zip(kef[border & inside].tolist(), knf[border & inside].tolist())):
            if key not in keys:
                continue
            m, t = swiss_cell_mask(key)
            sel = border & (kef == key[0]) & (knf == key[1])
            c = ((ef[sel] - t.c) / t.a).astype(int).clip(0, m.shape[1] - 1)
            r = ((nf[sel] - t.f) / t.e).astype(int).clip(0, m.shape[0] - 1)
            ok[sel] &= m[r, c]
    return rgb.astype(np.float64), ok


# ---------------- LINZ (COG, EPSG:2193) ----------------
LINZ_ITEMS = None


def linz_items():
    global LINZ_ITEMS
    if LINZ_ITEMS is not None:
        return LINZ_ITEMS
    p = os.path.join(CACHE, "linz_items.json")
    if os.path.exists(p):
        LINZ_ITEMS = json.load(open(p))
        return LINZ_ITEMS
    out = []
    lon_a, lon_b = sorted([LON0 + X0 / M_LON, LON0 + X1 / M_LON])
    lat_a, lat_b = sorted([LAT0 - Z0 / M_LAT, LAT0 - Z1 / M_LAT])
    for prio, (reg, col, _title) in enumerate(C["linz"]):
        base = f"https://nz-imagery.s3.ap-southeast-2.amazonaws.com/{reg}/{col}/rgb/2193/"
        _, b = http(base + "collection.json")
        links = [l["href"] for l in json.loads(b)["links"] if l["rel"] == "item"]

        def item(h, base=base):
            _, bb = http(base + h.lstrip("./"))
            d = json.loads(bb)
            tif = [a["href"] for a in d["assets"].values() if a["href"].endswith(".tiff") or a["href"].endswith(".tif")][0]
            return d["bbox"], base + tif.lstrip("./") if not tif.startswith("http") else tif

        with ThreadPoolExecutor(24) as ex:
            res = list(ex.map(item, links))
        keep = [(bb, u) for bb, u in res if bb[0] < lon_b and bb[2] > lon_a and bb[1] < lat_b and bb[3] > lat_a]
        print(f"  {col}: {len(links)} items, {len(keep)} in map")
        out += [dict(prio=prio, bbox=bb, url=u) for bb, u in keep]
    json.dump(out, open(p, "w"))
    LINZ_ITEMS = out
    return out


def fetch_linz(xs, zs):
    import rasterio
    from rasterio.warp import transform as wtf
    from rasterio.windows import from_bounds
    lon = LON0 + xs / M_LON
    lat = LAT0 - zs / M_LAT
    la, lb, ta, tb = lon.min(), lon.max(), min(lat), max(lat)
    items = sorted([it for it in linz_items() if it["bbox"][0] < lb and it["bbox"][2] > la and it["bbox"][1] < tb and it["bbox"][3] > ta], key=lambda it: it["prio"])
    if not items:
        return None, None
    X, Z = np.meshgrid(xs, zs)
    e, n = wtf("EPSG:4326", "EPSG:2193", (LON0 + X / M_LON).ravel().tolist(), (LAT0 - Z / M_LAT).ravel().tolist())
    e = np.array(e).reshape(X.shape)
    n = np.array(n).reshape(X.shape)
    rgb = np.zeros(X.shape + (3,))
    ok = np.zeros(X.shape, bool)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tiff,.tif", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="2"):
        for it in items:
            need = ~ok
            if not need.any():
                break
            with rasterio.open(it["url"]) as src:
                win = from_bounds(e[need].min() - 4, n[need].min() - 4, e[need].max() + 4, n[need].max() + 4, src.transform)
                try:
                    win = win.intersection(rasterio.windows.Window(0, 0, src.width, src.height))
                except rasterio.errors.WindowError:
                    continue  # 이 항목 사진 범위 밖
                if win.width < 2 or win.height < 2:
                    continue
                # 원본 0.25~0.75 m → 출력 RES 에 가까운 개관(overview) 크기로 읽음
                f = max(1.0, RES / abs(src.transform.a) / 1.0)
                oh, ow = max(2, int(win.height / f)), max(2, int(win.width / f))
                arr = src.read(window=win, out_shape=(src.count, oh, ow), resampling=rasterio.enums.Resampling.average).astype(np.float64)
                t = src.window_transform(win) * rasterio.Affine.scale(win.width / ow, win.height / oh)
            col = (e - t.c) / t.a - 0.5
            row = (n - t.f) / t.e - 0.5
            inside = (col > -0.5) & (col < ow - 0.5) & (row > -0.5) & (row < oh - 0.5)
            vals = np.stack([map_coordinates(arr[k], [row, col], order=1, mode="nearest") for k in range(3)], -1)
            if arr.shape[0] >= 4:
                a = map_coordinates(arr[3], [row, col], order=1, mode="constant", cval=0) > 250
            else:
                a = np.ones_like(inside)
            good = inside & a & ~nodata_mask(vals)
            take = good & need
            rgb[take] = vals[take]
            ok |= take
    return (rgb, ok) if ok.any() else (None, None)


FETCH = dict(ign=fetch_ign, swiss=fetch_swiss, linz=fetch_linz, bz=fetch_bz)


# ---------------- 코스 둘레 타일 고르기 ----------------
def pick_tiles():
    f = json.load(open(os.path.join(TERRAIN, "features.json")))
    # 코스 점은 [x, 고도, z]
    pts = np.concatenate([np.array(c["points"])[:, [0, 2]] for c in f["courses"].values()])
    D = C["corridor"]
    s = set()
    for x, z in pts:
        for dx in np.arange(-D, D + 1, T / 6):
            for dz in np.arange(-D, D + 1, T / 6):
                if dx * dx + dz * dz > D * D:
                    continue
                X, Z = x + dx, z + dz
                if X0 <= X < X1 and Z0 <= Z < Z1:
                    s.add((int((X - X0) // T), int((Z - Z0) // T)))
    return sorted(s)


# ---------------- Sentinel 기준 색 ----------------
sat = to_lin(np.array(Image.open(os.path.join(TERRAIN, "sat.jpg")).convert("RGB")).astype(np.float64))
SRES = meta.get("veg", {}).get("res", 10.0)


def sentinel(xs, zs):
    X, Z = np.meshgrid(xs, zs)
    rr, cc = (Z - Z0) / SRES, (X - X0) / SRES
    return np.stack([map_coordinates(sat[..., k], [rr, cc], order=1, mode="nearest") for k in range(3)], -1).clip(0, 1)


def build_tile(i, j):
    xs, zs = pix_grid(i, j)
    rgb = ok = None
    used = []
    for s in C["sources"]:
        a, m = FETCH[s](xs, zs)
        if a is None:
            continue
        if rgb is None:
            rgb, ok = a, m
        else:
            take = m & ~ok
            rgb[take] = a[take]
            ok |= take
        if m.any():
            used.append(s)
        if ok.all():
            break
    if rgb is None:
        return None
    core = (slice(MARGIN, MARGIN + TILE_PX),) * 2
    cov = float(ok[core].mean())
    if cov < 0.03:
        return None
    A = to_lin(rgb)
    S = sentinel(xs, zs)
    sig = MATCH_M / RES
    # 믿을 수 있는 영역: 가장자리 몇 화소는 깎고 부드럽게
    w = gaussian_filter(binary_erosion(ok, iterations=3).astype(np.float64), 6)
    wb = gaussian_filter(w, sig)
    blurA = np.stack([gaussian_filter(A[..., k] * w, sig) for k in range(3)], -1) / np.maximum(wb, 1e-4)[..., None]
    blurS = np.stack([gaussian_filter(S[..., k], sig) for k in range(3)], -1)
    # 밝기 비율(무채색) + 약한 색 비율: 채널별로 마음대로 바꾸면 얼룩진 색이 생겨 밝기 위주로
    lum = lambda c: c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722  # noqa: E731
    # 항공사진은 보정된 밝은 사진이라 Sentinel 반사율보다 2~3배 밝음 → 타일 전체 배율은 자유롭게, 지역 배율만 제한
    rl = lum(blurS) / np.maximum(lum(blurA), 1e-4)
    g_raw = float(np.median(rl[w > 0.5])) if (w > 0.5).any() else 1.0
    # 보통 0.3~0.65. 1.3 보다 크면 사진이 아주 어두운 것(골짜기 그늘·오래된 사진) — 억지로 밝히면 잡티·청록빛이 생김
    g0 = float(np.clip(g_raw, 0.2, 1.3))
    gl = g0 * np.clip(rl / g0, 0.6, 1.6)
    # 믿음: 타일 배율이 범위를 벗어난 만큼, 화소 배율이 제한에 걸린 만큼, 사진이 깊은 그늘(어두움)인 만큼 Sentinel 쪽으로
    lg2 = math.log(2.0)
    t_tile = max(0.0, 1.0 - abs(math.log(g_raw / g0)) / lg2)
    t_pix = np.clip(1.0 - np.abs(np.log(np.maximum(rl, 1e-4) / gl)) / lg2, 0, 1)
    t_dark = np.clip((lum(A) - 0.004) / 0.02, 0, 1)
    w = w * t_tile * gaussian_filter(t_pix * t_dark, 3)
    gc = np.clip((blurS / np.maximum(lum(blurS), 1e-4)[..., None]) / np.maximum(blurA / np.maximum(lum(blurA), 1e-4)[..., None], 1e-4), 0.8, 1.25)
    M = A * gl[..., None] * gc
    if w[core].mean() < 0.1:
        return None  # 거의 Sentinel 이면 타일을 두지 않음
    out = M * w[..., None] + S * (1 - w[..., None])
    img = (to_srgb(out[core]) * 255 + 0.5).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(img, "RGB").save(buf, "JPEG", quality=78, optimize=True, progressive=False)
    return dict(i=i, j=j, cov=round(cov, 3), src=used, jpg=buf.getvalue(), gain=g_raw, trust=round(float(w[core].mean()), 3))


def main():
    tiles = pick_tiles()
    only = os.environ.get("ONLY")  # 시험용: "i,j"
    if only:
        tiles = [tuple(int(v) for v in only.split(","))]
    print(f"{REGION}: {len(tiles)} tiles of {T:.0f} m ({RES} m/px), grid {NX}x{NZ}")
    t0 = time.time()
    # 공유 목록은 병렬 작업 전에 한 번
    if "swiss" in C["sources"]:
        swiss_keys()
    if "linz" in C["sources"]:
        linz_items()
    done = [0]

    def one(ij):
        i, j = ij
        cp = os.path.join(CACHE, f"t{TILE_PX}_{i}_{j}.json")
        cj = os.path.join(CACHE, f"t{TILE_PX}_{i}_{j}.jpg")
        if os.path.exists(cp) and not only:
            d = json.load(open(cp))
            if d.get("cov", 0) > 0:
                d["jpg"] = open(cj, "rb").read()
                return d
            return None
        try:
            d = build_tile(i, j)
        except Exception as e:  # noqa: BLE001
            print(f"  tile {i},{j} 실패: {e}", flush=True)
            return None
        if d is None:
            json.dump(dict(i=i, j=j, cov=0), open(cp, "w"))
        else:
            open(cj, "wb").write(d["jpg"])
            json.dump({k2: v for k2, v in d.items() if k2 != "jpg"}, open(cp, "w"))
        done[0] += 1
        if done[0] % 20 == 0:
            print(f"  {done[0]}/{len(tiles)} ({time.time() - t0:.0f}s)", flush=True)
        return d

    with ThreadPoolExecutor(int(os.environ.get("JOBS", "4"))) as ex:
        built = [d for d in ex.map(one, tiles) if d]
    if only:
        p = os.path.join(CACHE, f"test_{only.replace(',', '_')}.jpg")
        if built:
            open(p, "wb").write(built[0]["jpg"])
            print("test ->", p, len(built[0]["jpg"]) // 1024, "KB", built[0]["src"], built[0]["cov"], built[0]["gain"])
        return
    # 묶음 파일
    if os.path.isdir(OUT):
        for fn in os.listdir(OUT):
            os.remove(os.path.join(OUT, fn))
    os.makedirs(OUT, exist_ok=True)
    packs = {}
    for d in built:
        packs.setdefault((d["i"] // PACK, d["j"] // PACK), []).append(d)
    index = []
    total = 0
    for (ci, cj), ds in sorted(packs.items()):
        name = f"p_{ci}_{cj}.jpg"  # JPEG 를 이어 붙인 묶음 (첫 타일만 그림으로 보임). .jpg 라야 아티팩트가 배포함
        off = 0
        with open(os.path.join(OUT, name), "wb") as fo:
            for d in sorted(ds, key=lambda d: (d["j"], d["i"])):
                fo.write(d["jpg"])
                index.append([d["i"], d["j"], name, off, len(d["jpg"])])
                off += len(d["jpg"])
        total += off
    srcs = sorted({s for d in built for s in d["src"]})
    credit = " · ".join(CREDIT[s] for s in srcs)
    if "linz" in srcs:
        credit = "LINZ aerial imagery " + "/".join(t.split(" ")[0] + " " + t.split("(")[-1].rstrip(")") for _, _, t in C["linz"]) + " (CC BY 4.0)"
    json.dump(dict(res=RES, tilePx=TILE_PX, tile=T, x0=X0, z0=Z0, nx=NX, nz=NZ, credit=credit, sources=srcs, tiles=index),
              open(os.path.join(OUT, "index.json"), "w"), separators=(",", ":"))
    print(f"{len(built)} tiles, {len(packs)} packs, {total / 1e6:.1f} MB, credit: {credit}")


if __name__ == "__main__":
    sys.exit(main())
