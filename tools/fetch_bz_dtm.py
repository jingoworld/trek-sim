"""
남티롤(Provinz Bozen / Provincia di Bolzano) LiDAR 지형 모델 내려받기 (WCS 2.0.1, CC0)

  DTM 2.5 m  p_bz-Elevation__DigitalTerrainModel-2.5m     (지표면, 근경 지도 전체)
  DSM 2.5 m  p_bz-Elevation__DigitalElevationModel-2.5m   (표면 모델, 트레치메 탑 꼭대기 보정용)
  서버: https://geoservices9.civis.bz.it/geoserver/ows (카탈로그: data.civis.bz.it, 'modello-digitale-del-terreno-dtm-25m')
  좌표계 EPSG:25832 (UTM 32N), nodata -9999. 0.5 m 모델은 트레치메 일대에 데이터가 없음(전부 nodata).

usage: python3 tools/fetch_bz_dtm.py <out_dir>
  → <out_dir>/dtm25.tif, <out_dir>/dsm25.tif
"""
import os
import sys
import time
import urllib.request

import numpy as np
import rasterio
from rasterio.merge import merge

WCS = "https://geoservices9.civis.bz.it/geoserver/ows"
# 근경 지도(46.535~46.648N, 12.205~12.460E)를 덮는 UTM 범위. 남티롤 데이터는 E 758 512 까지
JOBS = {
    "dtm25": ("p_bz-Elevation__DigitalTerrainModel-2.5m", (745000, 758510), (5158000, 5173000)),
    "dsm25": ("p_bz-Elevation__DigitalElevationModel-2.5m", (751000, 756000), (5166500, 5171500)),
}
TILE = 2500


def get(url, path):
    for k in range(4):
        try:
            with urllib.request.urlopen(url, timeout=180) as r, open(path, "wb") as f:
                f.write(r.read())
            return
        except Exception as e:  # noqa: BLE001
            print("  retry", k + 1, e)
            time.sleep(2 ** k)
    raise RuntimeError(url)


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for name, (cov, (e0, e1), (n0, n1)) in JOBS.items():
        tdir = os.path.join(out, name + "_tiles")
        os.makedirs(tdir, exist_ok=True)
        files = []
        for e in range(e0, e1, TILE):
            for n in range(n0, n1, TILE):
                p = os.path.join(tdir, f"{e}_{n}.tif")
                if not os.path.exists(p):
                    url = (f"{WCS}?service=WCS&version=2.0.1&request=GetCoverage&coverageId={cov}&format=image/tiff"
                           f"&subset=E({e},{min(e + TILE, e1)})&subset=N({n},{min(n + TILE, n1)})")
                    get(url, p)
                files.append(p)
        src = [rasterio.open(f) for f in files]
        m, tr = merge(src, nodata=-9999)
        prof = src[0].profile
        prof.update(width=m.shape[2], height=m.shape[1], transform=tr, compress="deflate", predictor=3, nodata=-9999)
        with rasterio.open(os.path.join(out, name + ".tif"), "w", **prof) as o:
            o.write(m[0], 1)
        print(name, m.shape[1:], "valid", f"{np.mean(m[0] > -1000) * 100:.0f}%")


if __name__ == "__main__":
    main()
