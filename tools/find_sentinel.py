"""
Sentinel-2 L2A 장면 찾기 (STAC 검색 서버에 못 닿는 환경용): AWS 공개 버킷 sentinel-cogs 의 목록을 직접 읽는다.

지역(REGION)의 근경 범위를 덮는 MGRS 타일마다, 주어진 연·월의 장면을 구름 비율·자료 없음 비율 순으로 보여 준다.
고른 장면은 tools/region_data/<id>.py 의 SENTINEL 목록에 넣는다 (scene URL, 해 방위·고도, EPSG).

usage: REGION=<id> python3 tools/find_sentinel.py 2024 1,2,12 [최대 개수]
"""
import json
import sys
import urllib.request
import xml.etree.ElementTree as ET

import mgrs

from regions import R

BUCKET = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
NS = "{http://s3.amazonaws.com/doc/2006-03-01/}"


def tiles():
    m = mgrs.MGRS()
    la0, la1 = R["near"]["lat"]
    lo0, lo1 = R["near"]["lon"]
    out = set()
    for i in range(9):
        for j in range(9):
            la = la0 + (la1 - la0) * i / 8
            lo = lo0 + (lo1 - lo0) * j / 8
            out.add(m.toMGRS(la, lo, MGRSPrecision=0))
    return sorted(out)


def ls(prefix):
    url = f"{BUCKET}?list-type=2&delimiter=/&prefix={prefix}"
    x = ET.fromstring(urllib.request.urlopen(url, timeout=60).read())
    return [p.find(f"{NS}Prefix").text for p in x.findall(f"{NS}CommonPrefixes")]


def main():
    year = int(sys.argv[1])
    months = [int(v) for v in sys.argv[2].split(",")]
    top = int(sys.argv[3]) if len(sys.argv) > 3 else 6
    for t in tiles():
        zone, band, sq = t[:2].lstrip("0"), t[2], t[3:5]
        rows = []
        if not ls(f"sentinel-s2-l2a-cogs/{zone}/{band}/{sq}/"):
            # 위도 띠 경계(예: 40°N) 근처 타일은 Sentinel-2 이름이 다음 띠 글자 (43SCE → 43TCE)
            band = chr(ord(band) + 1)
            t = f"{t[:2]}{band}{sq}"
        for mo in months:
            for p in ls(f"sentinel-s2-l2a-cogs/{zone}/{band}/{sq}/{year}/{mo}/"):
                sid = p.rstrip("/").rsplit("/", 1)[-1]
                try:
                    d = json.load(urllib.request.urlopen(f"{BUCKET}{p}{sid}.json", timeout=60))["properties"]
                except Exception as e:  # noqa: BLE001
                    print("  skip", sid, e)
                    continue
                rows.append((d["eo:cloud_cover"], d.get("s2:nodata_pixel_percentage", 0), sid, p, d))
        rows.sort(key=lambda r: (r[0] + r[1] * 0.3))
        print(f"== {t} ({len(rows)} scenes)")
        for cc, nd, sid, p, d in rows[:top]:
            print(f"  {sid}  cloud {cc:5.1f}%  nodata {nd:5.1f}%  sun az {d['view:sun_azimuth']:.2f} el {d['view:sun_elevation']:.2f}  EPSG:{d['proj:epsg']}")
            print(f"    dict(scene=\"{BUCKET}{p}\", sun_az={d['view:sun_azimuth']:.2f}, sun_el={d['view:sun_elevation']:.2f}, epsg=\"EPSG:{d['proj:epsg']}\"),")


if __name__ == "__main__":
    main()
