"""
등산로·일주 코스·산장 데이터 생성.

입력: tools/fetch_overture.py 결과(segments.geojson, buildings.geojson), public/terrain/meta.json + near.png
출력: public/terrain/trails.png  (R = 모든 길, G = 일주 코스; 근경 지형과 같은 범위, 2.5 m/px)
      public/terrain/features.json (코스 선·고도 단면·통계, 건물 직사각형)

usage: python3 tools/build_features.py <overture_dir>
"""
import json
import math
import os
import sys

import networkx as nx
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates
from shapely.geometry import LineString, Point, box, shape

HERE = os.path.dirname(__file__)
TERRAIN = os.path.join(HERE, "..", "public", "terrain")
RES = 5.0  # m/px (넓어진 지도: 텍스처 한 변 4096 px 이하)
HYST = 5.0  # m, 누적 상승 계산 임계값

# 트레치메 일주 (반시계 방향, 일반적인 코스). 좌표: OSM
ROUTE = [
    ("Rifugio Auronzo", 46.61220, 12.29610),
    ("Rifugio Lavaredo", 46.61833, 12.31209),
    ("Forcella Lavaredo", 46.62250, 12.31145),
    ("Rifugio Locatelli", 46.63693, 12.31048),
    ("Malga Langalm", 46.62566, 12.28979),
    ("Forcella Col di Mezzo", 46.61752, 12.28425),
    ("Rifugio Auronzo", 46.61220, 12.29610),
]
# 카디니 디 미수리나 전망대: 아우론초 산장에서 117번 길(폰다 사비오 산장 방향)을 따라
# 능선 고점(약 1.5 km)까지 갔다가 같은 길로 돌아옴
CADINI = [
    ("Rifugio Auronzo", 46.61220, 12.29610),
    ("Cadini Viewpoint", 46.60180, 12.29565),
]
# 미수리나 호수 → 아우론초 산장 (안토르노 호수, 린 비앙코 계곡, 보나코사 길)
MISURINA = [
    ("Lago di Misurina", 46.58200, 12.25600),
    ("Lago d'Antorno", 46.59500, 12.26650),
    ("Rifugio Auronzo", 46.61220, 12.29610),
]
# 아우론초 마을 → 아우론초 산장 (안시에이 계곡 로얄레 길, 마르촌 계곡)
AURONZO_VILLAGE = [
    ("Auronzo di Cadore", 46.55400, 12.43300),
    ("Val Marzon", 46.58362, 12.35398),
    ("Sentiero Val Marzon", 46.59927, 12.32206),
    ("Rifugio Auronzo", 46.61220, 12.29610),
]
# 모드: loop(일주) / outback(왕복) / oneway(편도)
COURSES = {
    "trecime": (ROUTE, "loop"),
    "cadini": (CADINI, "outback"),
    "misurina": (MISURINA, "oneway", "wpen"),
    "auronzo": (AURONZO_VILLAGE, "oneway", "wpen"),
}
COURSE_NAMES = {
    "trecime": "Giro delle Tre Cime",
    "cadini": "Cadini di Misurina viewpoint",
    "misurina": "Lago di Misurina - Rifugio Auronzo",
    "auronzo": "Auronzo di Cadore - Rifugio Auronzo",
}
# 경로 탐색 가중치: 등산객이 걷는 길 우선, 차도는 불리하게
PEN = {"path": 1, "footway": 1, "bridleway": 1.2, "steps": 1.2, "track": 1.4, "unknown": 1.5, "pedestrian": 1.5,
       "cycleway": 2, "living_street": 2, "residential": 2.5, "service": 3, "unclassified": 3,
       "tertiary": 6, "secondary": 8, "primary": 10}
TRAIL_CLASSES = {"path", "footway", "bridleway", "steps", "track"}

WIDTH = {"path": 2.2, "footway": 2.0, "steps": 2.0, "track": 3.5, "service": 5.0, "unclassified": 5.5,
         "residential": 5.0, "pedestrian": 4.0, "unknown": 2.2}

meta = json.load(open(os.path.join(TERRAIN, "meta.json")))
LAT0, LON0 = meta["origin"]["lat"], meta["origin"]["lon"]
M_LAT = 111132.954 - 559.822 * math.cos(2 * math.radians(LAT0))
M_LON = 111412.84 * math.cos(math.radians(LAT0)) - 93.5 * math.cos(3 * math.radians(LAT0))
G = meta["near"]
rgba = np.array(Image.open(os.path.join(TERRAIN, "near.png"))).astype(np.float64)
H = (rgba[..., 0] * 256 + rgba[..., 1]) / 10 - 100


def loc(lon, lat):
    return (lon - LON0) * M_LON, -(lat - LAT0) * M_LAT


def elev(x, z):
    c = (np.asarray(x) - G["x0"]) / G["cell"]
    r = (np.asarray(z) - G["z0"]) / G["cell"]
    return map_coordinates(H, [np.atleast_1d(r), np.atleast_1d(c)], order=1)


def main():
    src = sys.argv[1]
    segs = json.load(open(os.path.join(src, "segments.geojson")))["features"]

    # ---- 길 그래프 ----
    g = nx.Graph()
    lines = []
    for f in segs:
        cls = f["properties"].get("class") or "unknown"
        geom = shape(f["geometry"])
        parts = [geom] if geom.geom_type == "LineString" else list(geom.geoms)
        for ln in parts:
            pts = [loc(x, y) for x, y in ln.coords]
            lines.append((cls, pts))
            for a, b in zip(pts[:-1], pts[1:]):
                ka = (round(a[0], 1), round(a[1], 1))
                kb = (round(b[0], 1), round(b[1], 1))
                d = math.dist(a, b)
                # weight: 기존 코스(트레치메·카디니)용 — 경로가 바뀌지 않도록 그대로
                # wpen: 새 코스용 — 등산로 우선, 차도 불리
                w = d * (1.15 if cls in ("service", "unclassified", "residential") else 1)
                wp = d * PEN.get(cls, 2)
                if not g.has_edge(ka, kb) or g[ka][kb]["wpen"] > wp:
                    g.add_edge(ka, kb, weight=w, wpen=wp, c=cls)
    nodes = np.array(list(g.nodes))

    def snap(lat, lon):
        x, z = loc(lon, lat)
        i = np.argmin(((nodes - (x, z)) ** 2).sum(1))
        return tuple(nodes[i]), math.dist(nodes[i], (x, z))

    def build_course(waypoints, mode="loop", wkey="weight"):
        out_and_back = mode == "outback"
        path = []
        for (n0, la0, lo0), (n1, la1, lo1) in zip(waypoints[:-1], waypoints[1:]):
            a, da = snap(la0, lo0)
            b, db = snap(la1, lo1)
            p = nx.shortest_path(g, a, b, weight=wkey)
            print(f"  {n0} -> {n1}: snap {da:.0f}/{db:.0f} m")
            path += p if not path else p[1:]
        if out_and_back:
            path = path + path[-2::-1]  # 같은 길로 되돌아옴

        # ---- 코스 재샘플(5 m) + 고도 ----
        ls = LineString(path)
        n = int(ls.length / 5) + 1
        pts = np.array([ls.interpolate(i * ls.length / (n - 1)).coords[0] for i in range(n)])
        ys = elev(pts[:, 0], pts[:, 1])
        # 고도 노이즈(지형 디테일)로 상승이 부풀지 않게 살짝 평활
        k = np.ones(9) / 9
        ys_s = np.convolve(np.pad(ys, 4, mode="edge"), k, mode="valid")
        # 누적 상승/하강: GPS 트랙 표준 방식처럼 임계값(히스테리시스) 이상 변화만 센다
        up = down = 0.0
        ref = ys_s[0]
        for v in ys_s[1:]:
            if v - ref >= HYST:
                up += v - ref
                ref = v
            elif ref - v >= HYST:
                down += ref - v
                ref = v
        km = ls.length / 1000
        # DIN 33466 산행 시간
        th, tv = km / 4.0, up / 300 + down / 500
        hours = float(max(th, tv) + min(th, tv) / 2)
        cum = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])

        # 체크포인트: 코스 위 거리
        checkpoints = []
        for j, (name, la, lo) in enumerate(waypoints[:-1] if mode == "loop" else waypoints):
            x, z = loc(lo, la)
            i = 0 if j == 0 else int(np.argmin(((pts - (x, z)) ** 2).sum(1)))
            checkpoints.append(dict(name=name, d=round(float(cum[i]), 1), y=round(float(ys[i]), 1)))

        stats = dict(km=round(km, 2), ascent=round(up), descent=round(down), hours=round(hours, 2),
                     min=round(float(ys.min())), max=round(float(ys.max())))
        print("  route:", stats)

        # ---- 갈림길: 코스 위 노드 중 다른 길이 갈라지는 곳 ----
        on_path = set(path)
        junctions = []
        cp_xy = [loc(lo, la) for _, la, lo in waypoints]
        for k in range(1, len(path) - 1):
            node = path[k]
            if g.degree(node) < 3:
                continue
            branches = []
            for nb in g.neighbors(node):
                if nb in on_path or g[node][nb].get("c") not in TRAIL_CLASSES:
                    continue  # 마을 골목·차도 교차로는 갈림길 이정표를 세우지 않음
                v = np.array(nb) - np.array(node)
                n_ = np.linalg.norm(v)
                if n_ > 0.5:
                    branches.append([round(float(v[0] / n_), 3), round(float(v[1] / n_), 3)])
            if not branches:
                continue
            if any(math.dist(node, j["p"]) < 40 for j in junctions):
                continue  # 가까운 갈림길은 하나로
            if any(math.dist(node, c) < 25 for c in cp_xy):
                continue  # 체크포인트에는 이미 안내판이 있음
            i = int(np.argmin(((pts - node) ** 2).sum(1)))
            nxt = np.array(path[min(k + 1, len(path) - 1)]) - np.array(node)
            nxt = nxt / (np.linalg.norm(nxt) + 1e-9)
            junctions.append(dict(p=node, x=round(node[0], 1), z=round(node[1], 1), d=round(float(cum[i]), 1),
                                  route=[round(float(nxt[0]), 3), round(float(nxt[1]), 3)], branches=branches))
        for j in junctions:
            j.pop("p")
        print(f"  junctions: {len(junctions)}")

        return dict(path=path, pts=pts, ys=ys, ys_s=ys_s, cum=cum, n=n, stats=stats,
                    checkpoints=checkpoints, junctions=junctions)

    courses = {cid: build_course(*spec) for cid, spec in COURSES.items()}
    route = courses["trecime"]
    path, pts = route["path"], route["pts"]

    # ---- 래스터: R=모든 길, G=코스, B=코스 정밀 지면 구역(±6.5 m, 이 안의 거친 지형은 그리지 않음) ----
    W = int((G["width"] - 1) * G["cell"] / RES) + 1
    Ht = int((G["height"] - 1) * G["cell"] / RES) + 1
    ss = 2
    def px(p):
        return ((p[0] - G["x0"]) / RES * ss, (p[1] - G["z0"]) / RES * ss)
    imr = Image.new("L", (W * ss, Ht * ss), 0)
    dr = ImageDraw.Draw(imr)
    for cls, pl in lines:
        w = max(1, round(WIDTH.get(cls, 2.2) / RES * ss))
        dr.line([px(p) for p in pl], fill=255, width=w, joint="curve")
    img = Image.new("L", (W * ss, Ht * ss), 0)
    dg = ImageDraw.Draw(img)
    dg.line([px(p) for p in path], fill=255, width=round(4.0 / RES * ss), joint="curve")
    imb = Image.new("L", (W * ss, Ht * ss), 0)
    dbb = ImageDraw.Draw(imb)
    for c in courses.values():
        centre = [(float(x), float(z)) for (x, z) in c["pts"][::2]]  # 화면의 코스 모델과 같은 10 m 간격 점
        dbb.line([px(p) for p in centre], fill=255, width=round(13.0 / RES * ss), joint="curve")
    bch = np.array(imb.resize((W, Ht), Image.BILINEAR))
    r = np.array(imr.resize((W, Ht), Image.BILINEAR))
    gch = np.array(img.resize((W, Ht), Image.BILINEAR))
    out = np.zeros((Ht, W, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2], out[..., 3] = r, gch, bch, 255
    Image.fromarray(out, "RGBA").save(os.path.join(TERRAIN, "trails.png"), optimize=True)

    # ---- 건물 (최소 회전 직사각형) ----
    bld = []
    for f in json.load(open(os.path.join(src, "buildings.geojson")))["features"]:
        geom = shape(f["geometry"])
        poly = geom if geom.geom_type == "Polygon" else max(geom.geoms, key=lambda q: q.area)
        lp = shape({"type": "Polygon", "coordinates": [[loc(x, y) for x, y in poly.exterior.coords]]})
        cx, cz = lp.centroid.x, lp.centroid.y
        if not (G["x0"] < cx < G["x0"] + (G["width"] - 1) * G["cell"] and G["z0"] < cz < G["z0"] + (G["height"] - 1) * G["cell"]):
            continue
        rect = lp.minimum_rotated_rectangle
        c = list(rect.exterior.coords)[:4]
        e1 = math.dist(c[0], c[1])
        e2 = math.dist(c[1], c[2])
        if e1 >= e2:
            length, width, ang = e1, e2, math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0])
        else:
            length, width, ang = e2, e1, math.atan2(c[2][1] - c[1][1], c[2][0] - c[1][0])
        area = lp.area
        if area < 8:
            continue
        pr = f["properties"]
        kind = pr.get("class") or ""
        height = pr.get("height") or (12 if area > 500 else 9 if area > 250 else 7 if area > 100 else 4.5)
        if kind == "chapel":
            height = 6
        ground = float(elev([p[0] for p in c], [p[1] for p in c]).min())
        bld.append(dict(name=(pr.get("names") or {}).get("primary"), kind=kind, x=round(cx, 1), z=round(cz, 1),
                        y=round(ground, 1), length=round(length, 1), width=round(width, 1),
                        angle=round(ang, 4), height=height))

    # ---- 호수: 수면 높이 = 둘레 지형의 낮은 쪽(20%) ----
    lakes = []
    wpath = os.path.join(src, "water.geojson")
    if os.path.exists(wpath):
        for f in json.load(open(wpath))["features"]:
            pr = f["properties"]
            nm = (pr.get("names") or {}).get("primary") or ""
            if pr.get("class") not in ("lake", "reservoir", "pond") and "lag" not in nm.lower():
                continue
            geom = shape(f["geometry"])
            for poly in ([geom] if geom.geom_type == "Polygon" else list(getattr(geom, "geoms", []))):
                if poly.geom_type != "Polygon":
                    continue
                lp = shape({"type": "Polygon", "coordinates": [[loc(x, y) for x, y in poly.simplify(0.00003).exterior.coords]]})
                # 지도 가장자리에 걸친 호수(산타 카테리나 등)는 지도 안쪽만 잘라서 사용
                rect = box(G["x0"], G["z0"], G["x0"] + (G["width"] - 1) * G["cell"], G["z0"] + (G["height"] - 1) * G["cell"])
                lp = lp.intersection(rect)
                if lp.is_empty or lp.area < 200:
                    continue
                if lp.geom_type != "Polygon":
                    lp = max(lp.geoms, key=lambda q: q.area)
                ring = list(lp.exterior.coords)
                xs = np.array([p[0] for p in ring])
                zs = np.array([p[1] for p in ring])
                if len(ring) < 4:
                    continue
                y = float(np.percentile(elev(xs, zs), 20))
                lakes.append(dict(name=nm, y=round(y, 1), ring=[[round(float(a), 1), round(float(b), 1)] for a, b in ring]))
    print(f"  lakes: {len(lakes)}")

    def course_json(c, name):
        n, pts, ys, ys_s, cum = c["n"], c["pts"], c["ys"], c["ys_s"], c["cum"]
        return dict(name=name, stats=c["stats"], checkpoints=c["checkpoints"], junctions=c["junctions"],
                    points=[[round(float(x), 1), round(float(y), 1), round(float(z), 1)] for (x, z), y in zip(pts[::2], ys[::2])],
                    profile=[[round(float(cum[i]), 1), round(float(ys_s[i]), 1)] for i in range(0, n, 4)])

    cj = {cid: course_json(c, COURSE_NAMES[cid]) for cid, c in courses.items()}
    feats = dict(
        source="Overture Maps (OpenStreetMap contributors, ODbL)",
        trailsRaster=dict(x0=G["x0"], z0=G["z0"], width=W, height=Ht, res=RES),
        courses=cj,
        route=cj["trecime"],
        junctions=cj["trecime"]["junctions"],
        buildings=bld,
        lakes=lakes,
        corridorHalfWidth=6.5,
    )
    json.dump(feats, open(os.path.join(TERRAIN, "features.json"), "w"), separators=(",", ":"))
    print(f"  trails.png {W}x{Ht}, buildings {len(bld)}")


if __name__ == "__main__":
    main()
