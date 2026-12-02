"""
위성 색(최상급 '사실적' 화질용): Copernicus Sentinel-2 L2A 지표 반사율(10 m) → 지도 범위 알베도 텍스처.

입력: AWS 공개 버킷 sentinel-cogs (Element 84), 장면 S2A_32TQS_20230811 (2023-08-11 10:18 UTC, 구름 0.5%)
      red/green/blue 밴드 COG 를 필요한 창만 HTTP 로 읽음
출력: public/terrain/sat.jpg (근경 지형과 같은 범위, 10 m/px, sRGB, 1행 = 북쪽)
      public/terrain/veg.png 의 B 채널 = NDVI (build_vegetation.py 다음에 실행)

위성 사진에는 촬영 시각의 해 그늘(북벽·골짜기)이 찍혀 있어서 게임 조명과 겹치면 이중 그늘이 된다.
DEM 으로 촬영 당시 해 방향(방위 154°, 고도 56.6°)의 조도를 계산해 나눠서 '그늘 없는 알베도'로 만든다.

지역(REGION, tools/regions.py)별 장면:
  dolomiti: S2A_32TQS_20230811 (구름 0.5%)
  fitzroy : S2B_18FXL_20240112 (2024-01-12 남반구 한여름, 지도 범위 구름 0.2%, SCL 로 확인)
            파타고니아는 눈·빙하가 핵심이라 SCL 눈·얼음(11) 분류를 ice.png 로도 저장 (build_vegetation.py 의 OSM 빙하와 합침)

usage: REGION=<id> python3 tools/build_satellite.py
출처 표기: Contains modified Copernicus Sentinel data 2023 / 2024
"""
import json
import math
import os

import numpy as np
import rasterio
from PIL import Image
from rasterio.warp import transform as warp_transform
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter, map_coordinates

from regions import LAT0, LON0, M_LAT, M_LON, R, REGION, TERRAIN, raster_res

SENTINEL_FITZROY = dict(
    scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/18/F/XL/2024/1/S2B_18FXL_20240112_0_L2A/",
    sun_az=58.70, sun_el=50.54, epsg="EPSG:32718",
)
from regions import region_data  # noqa: E402
SEN = R["sentinel"] or ({"fitzroy": SENTINEL_FITZROY}.get(REGION) or region_data().SENTINEL)
# v2.13: 여러 장면 이어 붙이기 (넓은 지도가 Sentinel-2 타일 여러 개에 걸칠 때). 앞 장면 우선, 구름·그림자·자료 없음은 다음 장면으로
SCENES = SEN if isinstance(SEN, list) else [SEN]

meta = json.load(open(os.path.join(TERRAIN, "meta.json")))
G = meta["near"]
RES = raster_res(G, 10.0)  # m/px (기본 10, 큰 지도는 한 변 4096 px 이하)
W = int((G["width"] - 1) * G["cell"] / RES) + 1
H = int((G["height"] - 1) * G["cell"] / RES) + 1
rgba = np.array(Image.open(os.path.join(TERRAIN, "near.png"))).astype(np.float64)
DEM = (rgba[..., 2] * 65536 + rgba[..., 0] * 256 + rgba[..., 1]) / 10 - 100


def scene_albedo(SEN):
    SCENE = SEN["scene"]
    SUN_AZ, SUN_EL = SEN["sun_az"], SEN["sun_el"]
    # 출력 화소 중심의 지역 좌표 → 경위도 → UTM
    xs = G["x0"] + np.arange(W) * RES
    zs = G["z0"] + np.arange(H) * RES
    X, Z = np.meshgrid(xs, zs)
    lon = LON0 + X / M_LON
    lat = LAT0 - Z / M_LAT
    e, n = warp_transform("EPSG:4326", SEN["epsg"], lon.ravel().tolist(), lat.ravel().tolist())
    e = np.array(e).reshape(H, W)
    n = np.array(n).reshape(H, W)
    del lon, lat  # 큰 지도 메모리 절약 (v2.13 TMB)
    bands = []
    for name, b in (("red", "B04"), ("green", "B03"), ("blue", "B02"), ("nir", "B08"), ("scl", "SCL")):
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
            with rasterio.open(SCENE + b + ".tif") as src:
                win = from_bounds(e.min() - 50, n.min() - 50, e.max() + 50, n.max() + 50, src.transform).round_offsets().round_lengths()
                arr = src.read(1, window=win, boundless=True, fill_value=0).astype(np.float32)  # 정수 반사율이라 float32 도 같은 값
                t = src.window_transform(win)
        col = (e - t.c) / t.a - 0.5
        row = (n - t.f) / t.e - 0.5
        if name == "scl":  # 장면 분류(20 m): 11 = 눈·얼음
            scl = map_coordinates(arr, [(n - t.f) / t.e - 0.5, (e - t.c) / t.a - 0.5], order=0, mode="constant", cval=0)
            continue
        v = map_coordinates(arr, [row, col], order=1, mode="nearest")
        # 이 보관본은 값에 +1000 오프셋이 없음 (메타데이터의 offset -0.1 을 적용하면 어두운 곳이 0 이 됨; 중앙값 확인)
        bands.append(np.clip(v * 0.0001, 0, 1))
        print(f"  {name}: window {arr.shape}")
    refl = np.stack(bands[:3], -1)
    nir = bands[3]
    ndvi = (nir - refl[..., 0]) / np.maximum(nir + refl[..., 0], 1e-4)

    # ---- 촬영 당시 조도로 나눠 그늘 제거 ----
    c = (X - G["x0"]) / G["cell"]
    r = (Z - G["z0"]) / G["cell"]
    del X, Z
    hgt = map_coordinates(DEM, [r, c], order=1)
    hs = gaussian_filter(hgt, 1.0)
    gx = np.gradient(hs, RES, axis=1)  # 동쪽(+x)
    gz = np.gradient(hs, RES, axis=0)  # 남쪽(+z)
    nrm = np.stack([-gx, np.ones_like(gx), -gz], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    az, el = math.radians(SUN_AZ), math.radians(SUN_EL)
    # 방위각: 북=0, 동=90 → x=동, z=남
    sun = np.array([math.sin(az) * math.cos(el), math.sin(el), -math.cos(az) * math.cos(el)])
    cosi = np.clip((nrm * sun).sum(-1), 0, 1)
    # 그림자 (해 쪽으로 지형 따라가며 가리는지 확인)
    lit = np.ones_like(hgt)
    hor = math.tan(el)
    dx, dz = sun[0], sun[2]
    dl = math.hypot(dx, dz)
    dx, dz = dx / dl, dz / dl
    for k in range(1, 40):
        d = k * 15.0
        hh = map_coordinates(DEM, [r + dz * d / G["cell"], c + dx * d / G["cell"]], order=1, mode="nearest")
        lit = np.minimum(lit, np.clip((hgt + d * hor - hh) / 8.0 + 1.0, 0, 1))
    AMB = 0.28  # 하늘빛 비율 (맑은 날 산악)
    illum = AMB + (1 - AMB) * cosi * lit / math.sin(el)
    flat = AMB + (1 - AMB)
    gain = np.clip(flat / np.maximum(illum, 1e-3), 0.7, 2.6)[..., None]
    alb = np.clip(refl * gain, 0, 1)
    # 촬영 당시 깊은 그늘(그림자·급한 북벽)은 정보가 거의 없어 검푸르게 남음 → 주변 햇빛 받은 곳 색으로 채움
    trust = np.clip((lit * cosi - 0.12) / 0.25, 0, 1)
    for sig in (3, 8, 20):
        wsum = gaussian_filter(trust, sig)
        fill = np.stack([gaussian_filter(alb[..., k] * trust, sig) for k in range(3)], -1) / np.maximum(wsum, 1e-4)[..., None]
        need = (1 - trust)[..., None]
        ok = (wsum > 0.05)[..., None]
        alb = np.where(ok, alb * (1 - need) + fill * need, alb)
        trust = np.maximum(trust, np.clip(wsum * 3, 0, 1))
    print(f"  shadowed {np.mean(lit < 0.5) * 100:.1f}%  gain p50 {np.median(gain):.2f} p95 {np.percentile(gain, 95):.2f}")
    # 쓸 수 있는 화소: 자료 있음(SCL≠0), 구름(8·9·10)·구름 그림자(3)·결함(1) 아님
    ok = ~np.isin(scl, (0, 1, 3, 8, 9, 10))
    return alb, ndvi, scl, ok


def main():
    alb = ndvi = scl = None
    for i, sen in enumerate(SCENES):
        print(f"scene {i + 1}/{len(SCENES)} {sen['scene'].rstrip('/').rsplit('/', 1)[-1]}")
        a, nd, sc, ok = scene_albedo(sen)
        if alb is None:
            alb, ndvi, scl, have = a, nd, sc, ok
            continue
        take = ok & ~have
        alb = np.where(take[..., None], a, alb)
        ndvi = np.where(take, nd, ndvi)
        scl = np.where(take, sc, scl)
        have |= ok
    print(f"  usable {np.mean(have) * 100:.1f}%")

    srgb = np.where(alb <= 0.0031308, alb * 12.92, 1.055 * np.power(alb, 1 / 2.4) - 0.055)
    img = Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB")
    img.save(os.path.join(TERRAIN, "sat.jpg"), quality=90, optimize=True)
    print(f"sat.jpg {W}x{H}")
    # 식생 지수(NDVI)를 veg.png 의 B 채널에 (풀잎 배치용: 0.3 이상이 풀밭·숲).
    # A 채널에 넣으면 브라우저가 CPU 로 읽을 때 알파를 곱해 낮은 곳의 R·G 가 지워지므로 B 를 씀 (호수는 다각형으로 판정)
    vp = os.path.join(TERRAIN, "veg.png")
    if os.path.exists(vp):
        veg = np.array(Image.open(vp).convert("RGBA"))
        if veg.shape[:2] == ndvi.shape:
            # 32단계로 줄이고 살짝 흐리게 (모든 화질이 내려받는 파일이라 용량 절약; 풀잎 배치엔 충분)
            q = np.round(np.clip(gaussian_filter(ndvi, 0.7), 0, 1) * 31) / 31
            veg[..., 2] = (q * 255).astype(np.uint8)
            # 숲 지도(OSM)가 비어 있는 곳: 수목한계 아래 식생 지수가 높은 곳을 숲으로 (region_data FOREST_NDVI = (문턱, 수목한계 m))
            fn = getattr(region_data(), "FOREST_NDVI", None) if region_data() else None
            if fn:
                thr, tl = fn
                hv = map_coordinates(DEM, [(np.arange(H)[:, None] * RES) / G["cell"] + 0 * np.arange(W)[None, :], (np.arange(W)[None, :] * RES) / G["cell"] + 0 * np.arange(H)[:, None]], order=1)
                nd_s = gaussian_filter(ndvi, 1.2)
                f2 = np.clip((nd_s - thr) / 0.08, 0, 1) * np.clip((tl - hv) / 60, 0, 1)
                before = np.mean(veg[..., 0] > 128)
                veg[..., 0] = np.maximum(veg[..., 0], (f2 * 255).astype(np.uint8))
                veg[..., 0] = np.where(veg[..., 2] < 40, veg[..., 0] // 4, veg[..., 0])  # 물·눈 위는 아님
                print(f"  forest from NDVI>{thr}: {before * 100:.0f}% -> {np.mean(veg[..., 0] > 128) * 100:.0f}%")
            veg[..., 3] = 255
            Image.fromarray(veg, "RGBA").save(vp, optimize=True)
            print(f"veg.png B = NDVI (>0.3: {np.mean(ndvi > 0.3) * 100:.0f}%)")
    # 눈·빙하 (파타고니아): 위성 눈·얼음 분류 + OSM 빙하(ice.png 가 이미 있으면 합침)
    if REGION != "dolomiti":
        snow = gaussian_filter((scl == 11).astype(np.float64), 0.8)
        ip = os.path.join(TERRAIN, "ice.png")
        if os.path.exists(ip):
            osm = np.array(Image.open(ip).convert("L")).astype(np.float64) / 255
            if osm.shape == snow.shape:
                # region_data ICE_OSM_MIN_H: 이 고도 아래 OSM 빙하(빙퇴석에 덮인 쿰부 빙하 혀 등)는 눈으로 칠하지 않음 (위성 눈 분류만)
                mh = getattr(region_data(), "ICE_OSM_MIN_H", None) if region_data() else None
                if mh is not None:
                    hv = map_coordinates(DEM, [(np.arange(H)[:, None] * RES) / G["cell"] + 0 * np.arange(W)[None, :], (np.arange(W)[None, :] * RES) / G["cell"] + 0 * np.arange(H)[:, None]], order=1)
                    osm = osm * np.clip((hv - mh) / 150, 0, 1)
                snow = np.maximum(snow, osm)
        Image.fromarray((np.clip(snow, 0, 1) * 255).astype(np.uint8), "L").save(ip, optimize=True)
        print(f"ice.png 눈·빙하 {np.mean(snow > 0.5) * 100:.1f}%")


if __name__ == "__main__":
    main()
