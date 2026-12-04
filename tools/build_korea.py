"""
한국 산 코스 부가 자료 (v2.39) → public/terrain/<지역>/korea.json

입력: tools/fetch_overture.py 결과(segments.geojson, water.geojson) + build_features.py 결과(features.json)
출력:
  courses.<id>.surface : [[d0, d1, 종류]]  종류 = paved(포장 도로) · dirt(흙길·마사토) · gravel(돌길·자갈) · deck(나무 데크 계단) · slab(화강암 슬랩) · steel(철계단)
  courses.<id>.cable   : [[d0, d1]]  쇠난간(쇠줄)을 잡고 오르는 구간
  courses.<id>.fence   : [[d0, d1]]  등산로 양옆 로프 난간(목책) 구간
  streams              : [[x, z], ...] 코스 둘레 1.5 km 안 시냇물 (OSM waterway=stream)
  unofficial           : [{name, pts, gate}] 코스 둘레 비법정 탐방로(OSM 이름에 '비법정'·'릿지' 등, 또는 코스에 닿는 이름 없는 샛길) — gate = 코스와 만나는 곳(출입금지 표지·로프)

노면 판정 근거
  - OSM 도로(residential·service 등) = 포장, OSM steps 와 25 m 평균 경사 36 % 이상 = 나무 데크 계단(국립공원 급경사 정비 구간)
  - 정상부 암문(위문) 위 = 화강암 슬랩 + 쇠난간, 경사 16 % 이상 = 돌길, 그 밖 = 흙길
  - Overture 에는 OSM surface 태그가 없어서 경사·길 종류로 나눈 근사값이다.

usage: REGION=bukhansan python3 tools/build_korea.py <overture 폴더>
"""
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import LineString, Point, shape
from shapely.strtree import STRtree

from regions import REGION, TERRAIN, region_data

D = region_data()
meta = json.load(open(os.path.join(TERRAIN, "meta.json")))
LAT0, LON0 = meta["origin"]["lat"], meta["origin"]["lon"]
M_LAT = 111132.954 - 559.822 * math.cos(2 * math.radians(LAT0))
M_LON = 111412.84 * math.cos(math.radians(LAT0)) - 93.5 * math.cos(3 * math.radians(LAT0))
ROAD = {"residential", "service", "unclassified", "tertiary", "secondary", "primary", "living_street", "pedestrian"}
UNOFFICIAL_RE = getattr(D, "EXCLUDE_TRAILS", ("비법정",))
# 암문(위문)~정상 = 슬랩·쇠난간 (지역 자료 CABLE = 두 체크포인트 이름, 오름·내림 어느 쪽이든)
CABLE = getattr(D, "CABLE", ("Wimun", "Baegundae"))
# 여러 구간 (v2.44): [(체크포인트 A, B), ...] — 설악산 울산바위 철계단 등
CABLES = getattr(D, "CABLES", [CABLE])
# 철계단 (v2.48): MASSIFS ramp 의 시작(체크포인트 from_cp + offset m)부터 코스 끝까지 — 앱(ground.ts)이 같은 규칙으로 디딤판을 놓음
STAIRS = {m["ramp"]["course"]: m["ramp"] for m in getattr(D, "MASSIFS", []) if m.get("ramp")}


def loc(lon, lat):
    return (lon - LON0) * M_LON, -(lat - LAT0) * M_LAT


def ranges(flags, cum, kinds=None):
    """점마다 붙인 값 → 연속 구간 [[d0, d1, 값]]"""
    out = []
    for i, f in enumerate(flags):
        if out and out[-1][2] == f:
            out[-1][1] = cum[min(i + 1, len(cum) - 1)]
        else:
            out.append([cum[i], cum[min(i + 1, len(cum) - 1)], f])
    return [[round(a, 1), round(b, 1), k] for a, b, k in out if b - a > 0.5]


def main():
    src = sys.argv[1]
    feats = json.load(open(os.path.join(TERRAIN, "features.json")))
    segs = json.load(open(os.path.join(src, "segments.geojson")))["features"]
    lines, cls, names = [], [], []
    for f in segs:
        g = shape(f["geometry"])
        for part in [g] if g.geom_type == "LineString" else list(getattr(g, "geoms", [])):
            lines.append(LineString([loc(x, y) for x, y in part.coords]))
            cls.append(f["properties"].get("class") or "")
            names.append(((f["properties"].get("names") or {}) or {}).get("primary") or "")
    tree = STRtree(lines)

    allpath = []
    out = {"courses": {}, "streams": [], "unofficial": []}
    for cid, c in feats["courses"].items():
        pts = np.array(c["points"])  # x, y, z
        xz = pts[:, [0, 2]]
        cum = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(xz, axis=0).T))])
        allpath.append(LineString(xz.tolist()))
        n = len(pts)
        # 점마다 가장 가까운 OSM 길 종류 (6 m 안)
        near_cls = []
        for x, z in xz:
            p = Point(x, z)
            idx = tree.query(p.buffer(6))
            best, bd = "", 7.0
            for i in idx:
                d = lines[i].distance(p)
                if d < bd:
                    best, bd = cls[i], d
            near_cls.append(best)
        # 25 m 창 평균 경사
        grade = np.zeros(n)
        for i in range(n):
            j0 = np.searchsorted(cum, cum[i] - 12.5)
            j1 = min(n - 1, np.searchsorted(cum, cum[i] + 12.5))
            dd = cum[j1] - cum[j0]
            grade[i] = abs(pts[j1, 1] - pts[j0, 1]) / dd if dd > 1 else 0
        cps = {cp["name"]: cp["d"] for cp in c["checkpoints"]}
        cables = []
        for A, B in CABLES:
            if A in cps and B in cps:
                a0, b0 = sorted((cps[A], cps[B]))
                # 암문 쪽 15 m 는 문 안 평지
                if cps[A] < cps[B]:
                    a0 += 15
                else:
                    b0 -= 15
                cables.append((a0, b0))
        st = STAIRS.get(cid)
        d_st = cps[st["from_cp"]] + st["offset"] if st and st["from_cp"] in cps else None
        if d_st is not None:
            cables = [(a, min(b, d_st)) for a, b in cables if a < d_st]
        surf = []
        for i in range(n):
            d = cum[i]
            if d_st is not None and d >= d_st:
                surf.append("steel")
            elif any(a <= d <= b for a, b in cables):
                surf.append("slab")
            elif near_cls[i] in ROAD:
                surf.append("paved")
            elif near_cls[i] == "steps" or grade[i] >= 0.36:
                surf.append("deck")
            elif grade[i] >= 0.16:
                surf.append("gravel")
            else:
                surf.append("dirt")
        # 아주 짧은 조각(15 m 미만)은 앞 구간에 합침
        sr = ranges(surf, cum.tolist())
        merged = []
        for a, b, k in sr:
            if merged and (b - a < 15 or merged[-1][2] == k):
                merged[-1][1] = b
            else:
                merged.append([a, b, k])
        cable = [[round(a, 1), round(b, 1)] for a, b in cables]
        # 로프 난간: 데크·돌길·슬랩이 아닌 가파른 흙길 + 데크 계단 둘레 (포장 도로 제외)
        fence_flag = [(s in ("deck", "gravel") or (s == "dirt" and grade[i] > 0.1)) for i, s in enumerate(surf)]
        fence = [[a, b] for a, b, k in ranges(fence_flag, cum.tolist()) if k and b - a > 20]
        out["courses"][cid] = {"surface": merged, "cable": cable, "fence": fence}
        kinds = {}
        for a, b, k in merged:
            kinds[k] = kinds.get(k, 0) + (b - a)
        print(f"  {cid}: " + " · ".join(f"{k} {v:.0f} m" for k, v in kinds.items()) + f" · 쇠난간 {sum(b - a for a, b in cable):.0f} m · 로프 {sum(b - a for a, b in fence):.0f} m")

    corridor = allpath[0]
    for p in allpath[1:]:
        corridor = corridor.union(p)
    zone = corridor.buffer(1500)

    # 시냇물
    wpath = os.path.join(src, "water.geojson")
    if os.path.exists(wpath):
        for f in json.load(open(wpath))["features"]:
            if f["properties"].get("class") not in ("stream", "river", "brook"):
                continue
            g = shape(f["geometry"])
            for part in [g] if g.geom_type == "LineString" else list(getattr(g, "geoms", [])):
                ln = LineString([loc(x, y) for x, y in part.coords])
                ln = ln.intersection(zone)
                for q in [ln] if ln.geom_type == "LineString" else list(getattr(ln, "geoms", [])):
                    if q.geom_type != "LineString" or q.length < 60:
                        continue
                    m = max(2, int(q.length / 8))
                    out["streams"].append([[round(q.interpolate(t, normalized=True).x, 1), round(q.interpolate(t, normalized=True).y, 1)] for t in np.linspace(0, 1, m)])
    # 비법정 탐방로: 이름으로 + 코스에서 갈라지는 이름 없는 좁은 샛길(코스 400 m 안, 다른 코스·도로와 겹치지 않음)
    near_zone = corridor.buffer(400)
    for ln, k, nm in zip(lines, cls, names):
        if k not in ("path", "footway", "track"):
            continue
        named = any(x in nm for x in UNOFFICIAL_RE)
        if not named:
            continue
        q = ln.intersection(near_zone)
        if q.is_empty or q.length < 25:
            continue
        for part in [q] if q.geom_type == "LineString" else list(getattr(q, "geoms", [])):
            if part.geom_type != "LineString" or part.length < 25:
                continue
            # 코스에 가장 가까운 끝 = 출입금지 표지 자리
            a, b = Point(part.coords[0]), Point(part.coords[-1])
            gate = a if corridor.distance(a) <= corridor.distance(b) else b
            m = max(2, int(part.length / 6))
            out["unofficial"].append({
                "name": nm,
                "pts": [[round(part.interpolate(t, normalized=True).x, 1), round(part.interpolate(t, normalized=True).y, 1)] for t in np.linspace(0, 1, m)],
                "gate": [round(gate.x, 1), round(gate.y, 1)],
                "gateDist": round(corridor.distance(gate), 1),
            })
    print(f"  streams {len(out['streams'])} · unofficial {len(out['unofficial'])}: " + ", ".join(sorted({u['name'] for u in out['unofficial']})))
    json.dump(out, open(os.path.join(TERRAIN, "korea.json"), "w"), ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
