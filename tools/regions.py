"""
지역(트레킹 지도) 정의. 모든 데이터 스크립트가 공유한다.

지역 고르기: 환경 변수 REGION (기본 dolomiti)
  REGION=fitzroy python3 tools/build_terrain.py
출력 폴더: public/terrain/<지역 id>/

좌표 원점(LAT0, LON0)에서 x = 동쪽(m), z = 남쪽(m). 근경(near) = 걸을 수 있는 범위, 원경(far) = 지평선 산군.
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))

REGIONS = {
    # ---------------- 돌로미티 (트레치메 디 라바레도) ----------------
    "dolomiti": dict(
        origin=(46.61944, 12.30254, "Cima Grande di Lavaredo"),
        near=dict(lat=(46.535, 46.648), lon=(12.205, 12.460), cell=12.5),
        far=dict(lat=(46.40, 46.84), lon=(12.0, 12.66), n=640),
        dem_tiles=["Copernicus_DSM_COG_10_N46_00_E012_00_DEM"],
        # Overture 추출 범위 (xmin, ymin, xmax, ymax)
        bbox=(12.205, 46.535, 12.460, 46.648),
        # Sentinel-2 L2A 장면 (AWS sentinel-cogs), 촬영 당시 해 방위·고도, UTM EPSG
        sentinel=dict(
            scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/QS/2023/8/S2A_32TQS_20230811_0_L2A/",
            sun_az=153.99, sun_el=56.59, epsg="EPSG:32632",
        ),
    ),
    # ---------------- 파타고니아 엘 찰텐 (피츠로이·세로토레) ----------------
    "fitzroy": dict(
        # 원점: 피츠로이(세로 찰텐) 정상, OSM natural=peak (Overture base/land)
        origin=(-49.27125, -73.04321, "Monte Fitz Roy"),
        # 엘 찰텐 마을(동) ~ 세로토레·토레 빙하(서), 리오 엘렉트리코(북) ~ 로마 델 플리에게 툼바도(남): 약 20×16 km
        near=dict(lat=(-49.380, -49.235), lon=(-73.140, -72.860), cell=12.5),
        # 원경: 남파타고니아 빙원(서), 비에드마 호수(남), 데시에르토 호수(북)
        far=dict(lat=(-49.62, -48.98), lon=(-73.55, -72.45), n=640),
        dem_tiles=["Copernicus_DSM_COG_10_S50_00_W074_00_DEM", "Copernicus_DSM_COG_10_S50_00_W073_00_DEM"],
        bbox=(-73.15, -49.385, -72.85, -49.23),
        sentinel=None,  # build_satellite.py 에서 STAC 검색으로 고른 장면 (아래 SENTINEL_FITZROY)
    ),
}

# v2.13: 새 지역은 tools/region_data/<id>.py 에 지명(LANDMARKS)·첨봉(SPIRES)·코스(COURSES …)를 둔다
try:
    from region_data import REGIONS_EXTRA
    REGIONS.update(REGIONS_EXTRA)
except ImportError:
    pass

REGION = os.environ.get("REGION", "dolomiti")
if REGION not in REGIONS:
    raise SystemExit(f"알 수 없는 지역 {REGION!r}: {', '.join(REGIONS)}")
R = REGIONS[REGION]
TERRAIN = os.path.join(HERE, "..", "public", "terrain", REGION)
LAT0, LON0, ORIGIN_NAME = R["origin"]
M_LAT = 111132.954 - 559.822 * math.cos(2 * math.radians(LAT0))
M_LON = 111412.84 * math.cos(math.radians(LAT0)) - 93.5 * math.cos(3 * math.radians(LAT0))


def to_local(lat, lon):
    return (lon - LON0) * M_LON, -(lat - LAT0) * M_LAT


def dem_tiles_for(R):
    """Copernicus GLO-30 1°×1° 타일 이름 (근경·원경 범위를 덮는 것 전부)"""
    if R.get("dem_tiles"):
        return R["dem_tiles"]
    la0, la1 = R["far"]["lat"]
    lo0, lo1 = R["far"]["lon"]
    out = []
    for la in range(math.floor(la0), math.floor(la1) + 1):
        for lo in range(math.floor(lo0), math.floor(lo1) + 1):
            ns = f"N{la:02d}" if la >= 0 else f"S{-la:02d}"
            ew = f"E{lo:03d}" if lo >= 0 else f"W{-lo:03d}"
            out.append(f"Copernicus_DSM_COG_10_{ns}_00_{ew}_00_DEM")
    return out


def raster_res(G, base, max_px=4096):
    """근경 범위 래스터(식생·위성·길) 해상도: 기본 base m/px, 넓은 지역은 한 변 max_px 이하가 되게"""
    ext = max((G["width"] - 1) * G["cell"], (G["height"] - 1) * G["cell"])
    return max(base, math.ceil(ext / (max_px - 1) * 10) / 10)


def region_data():
    """tools/region_data/<REGION>.py 모듈 (없으면 None)"""
    import importlib
    try:
        return importlib.import_module(f"region_data.{REGION}")
    except ModuleNotFoundError:
        return None
