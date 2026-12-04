"""
등산로·일주 코스·산장 데이터 생성.

입력: tools/fetch_overture.py 결과(segments.geojson, buildings.geojson), public/terrain/meta.json + near.png
지역: 환경 변수 REGION (tools/regions.py). 출력은 public/terrain/<지역>/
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

from regions import REGION, TERRAIN, raster_res, region_data

HERE = os.path.dirname(__file__)
RES = 5.5  # m/px (넓어진 지도: 텍스처 한 변 4096 px 이하) — 큰 지도(v2.13)는 main() 에서 raster_res 로 키움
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
# 로카텔리 산장 → 리엔츠 계곡(102번) → 란드로 (바우어스 호텔 드라이 친넨, SS51 도로)
LANDRO = [
    ("Rifugio Locatelli", 46.63693, 12.31048),
    ("Rienztal", 46.63122, 12.27670),
    ("Landro", 46.64127, 12.23180),
]
# 몬테 파테르노 비아페라타 (De Luca–Innerkofler): 로카텔리 → 파테르노 갤러리(1차대전 터널) → 포르첼라 델 카모시오
# → 정상 → 카모시오 → 포르첼라 파사포르토 → 파스포르텐 길(터널) → 포르첼라 라바레도 → 로카텔리
# OSM 에 끊긴 구간(갤러리 끝–카모시오–정상–파사포르토)은 지점 사이 직선(direct)으로 잇는다 (근사)
PATERNO = [
    ("Rifugio Locatelli", 46.63693, 12.31048),
    ("Galleria del Paterno", 46.63128, 12.31509),
    ("Forcella del Camoscio", 46.63012, 12.31644, {"direct": True, "ferrata": True}),
    ("Monte Paterno", 46.63041, 12.31518, {"direct": True, "ferrata": True}),
    ("Forcella del Camoscio", 46.63012, 12.31644, {"direct": True, "ferrata": True, "silent": True}),
    ("Forcella Passaporto", 46.62618, 12.31490, {"direct": True, "ferrata": True}),
    ("Forcella Lavaredo", 46.62250, 12.31145),
    ("Rifugio Locatelli", 46.63693, 12.31048),
]
import re as _re
FERRATA_RE = _re.compile(r"ferrata|klettersteig|gallerie|galleria|kriegssteig|passportensteig|schartensteig", _re.I)
# OSM 에 터널 표시가 없는 갤러리: 길 이름 → 터널 구간들(길 진행 비율 0=위쪽 끝, 1=로카텔리 쪽, 근사).
# 자료(via-ferrata.de, ferrate365, bergsteigen.com 등): 터널 두 개 — 아래쪽 짧은 것, 위쪽 약 300 m. 안은 캄캄함
TUNNEL_BY_NAME = {"Patern Gallerie": [[0.80, 0.88], [0.40, 0.76]]}

# ---------------- 파타고니아 엘 찰텐 ----------------
# 좌표: OSM (Overture base/infrastructure 의 tourism=viewpoint·camp_site, information, water 이름)
# 피츠로이: 엘 찰텐 북쪽 끝 '센다 알 피츠로이' 입구 → 리오 데 라스 부엘타스 전망대 → 카프리 호수 → 포인세노 야영장
# → 리오 블랑코(다리) → 마지막 약 1 km 급경사(상승 약 400 m) → 트레스 호수 전망(빙퇴석 마루)
FITZROY = [
    ("Sendero al Fitz Roy", -49.32026, -72.89502),
    ("Mirador Río de las Vueltas", -49.31645, -72.89858),
    ("Laguna Capri", -49.30285, -72.92968),
    ("Campamento Poincenot", -49.28123, -72.96091),
    ("Laguna de los Tres", -49.27979, -72.98572),
]
# 세로토레: 엘 찰텐 서쪽 '센다 아 라구나 토레' 입구 → 마르가리타 폭포 전망대 → 세로토레 전망대 → 데 아고스티니 야영장 → 토레 호수 전망대
TORRE = [
    ("Senda a Laguna Torre", -49.33128, -72.89468),
    ("Mirador Cascada Margarita", -49.33618, -72.90434),
    ("Mirador Cerro Torre", -49.33278, -72.92710),
    ("Campamento De Agostini", -49.32600, -72.98650),
    ("Mirador Laguna Torre", -49.33010, -72.98893),
]
# 마에스트리 전망대: 토레 호수 북쪽 빙퇴석 능선 길 (토레 호수 전망대에서 연장)
MAESTRI = [
    ("Mirador Laguna Torre", -49.33010, -72.98893),
    ("Mirador Maestri", -49.31653, -73.00512),
]
# 트레스 호수 → 포인세노 → 마드레·이하 호수 연결로(공원 안내: 피츠로이 길과 토레 길을 잇는 길) → 토레 호수 전망대
MADREHIJA = [
    ("Laguna de los Tres", -49.27979, -72.98572),
    ("Campamento Poincenot", -49.28123, -72.96091),
    ("Laguna Madre", -49.29687, -72.95620),
    ("Laguna Hija", -49.30570, -72.95288),
    ("Campamento De Agostini", -49.32600, -72.98650),
    ("Mirador Laguna Torre", -49.33010, -72.98893),
]

# 모드: loop(일주) / outback(왕복) / oneway(편도)
COURSES_DOLOMITI = {
    "trecime": (ROUTE, "loop"),
    "cadini": (CADINI, "outback"),
    "misurina": (MISURINA, "oneway", "wpen"),
    "auronzo": (AURONZO_VILLAGE, "oneway", "wpen"),
    "landro": (LANDRO, "oneway", "wpen"),
    "paterno": (PATERNO, "loop", "wpen"),
}
COURSES_FITZROY = {
    "fitzroy": (FITZROY, "oneway", "wpen"),
    "torre": (TORRE, "oneway", "wpen"),
    "maestri": (MAESTRI, "oneway", "wpen"),
    "madrehija": (MADREHIJA, "oneway", "wpen"),
}
# 코스가 강을 건너는 다리 = 체크포인트 (이름, OSM 강 이름). 피츠로이: 리오 블랑코 다리부터 마지막 급경사
RIVER_CPS = {"fitzroy": [("Río Blanco", "Río Blanco")]}
_D = region_data()
if _D is not None:  # v2.13: 새 지역은 tools/region_data/<id>.py
    RIVER_CPS[REGION] = getattr(_D, "RIVER_CPS", [])
COURSES = {"dolomiti": COURSES_DOLOMITI, "fitzroy": COURSES_FITZROY}.get(REGION) or _D.COURSES
MAIN_COURSE = {"dolomiti": "trecime", "fitzroy": "fitzroy"}.get(REGION) or _D.MAIN_COURSE
COURSE_NAMES = {
    "fitzroy": "Laguna de los Tres (Fitz Roy)",
    "torre": "Laguna Torre (Cerro Torre)",
    "maestri": "Mirador Maestri",
    "madrehija": "Laguna de los Tres - Madre e Hija - Laguna Torre",
    "trecime": "Giro delle Tre Cime",
    "cadini": "Cadini di Misurina viewpoint",
    "misurina": "Lago di Misurina - Rifugio Auronzo",
    "auronzo": "Auronzo di Cadore - Rifugio Auronzo",
    "landro": "Rifugio Locatelli - Landro (Rienztal)",
    "paterno": "Via ferrata De Luca-Innerkofler (Monte Paterno)",
}
if _D is not None:
    COURSE_NAMES.update(_D.COURSE_NAMES)
# 경로 탐색 가중치: 등산객이 걷는 길 우선, 차도는 불리하게
PEN = {"path": 1, "footway": 1, "bridleway": 1.2, "steps": 1.2, "track": 1.4, "unknown": 1.5, "pedestrian": 1.5,
       "cycleway": 2, "living_street": 2, "residential": 2.5, "service": 3, "unclassified": 3,
       "tertiary": 6, "secondary": 8, "primary": 10}
TRAIL_CLASSES = {"path", "footway", "bridleway", "steps", "track"}

WIDTH = {"path": 2.2, "footway": 2.0, "steps": 2.0, "track": 3.5, "service": 5.0, "unclassified": 5.5,
         "residential": 5.0, "pedestrian": 4.0, "unknown": 2.2}

meta = json.load(open(os.path.join(TERRAIN, "meta.json")))  # build_terrain.py 결과
LAT0, LON0 = meta["origin"]["lat"], meta["origin"]["lon"]
M_LAT = 111132.954 - 559.822 * math.cos(2 * math.radians(LAT0))
M_LON = 111412.84 * math.cos(math.radians(LAT0)) - 93.5 * math.cos(3 * math.radians(LAT0))
G = meta["near"]
rgba = np.array(Image.open(os.path.join(TERRAIN, "near.png"))).astype(np.float64)
H = (rgba[..., 2] * 65536 + rgba[..., 0] * 256 + rgba[..., 1]) / 10 - 100


def loc(lon, lat):
    return (lon - LON0) * M_LON, -(lat - LAT0) * M_LAT


# 트레치메 둘레 2.5 m 정밀 지형 (build_terrain.py 가 남티롤 LiDAR 로 만듦). 게임도 이 범위에선 이것을 씀
HG = meta.get("hero")
if HG:
    _h = np.array(Image.open(os.path.join(TERRAIN, "hero.png"))).astype(np.float64)
    HH = (_h[..., 2] * 65536 + _h[..., 0] * 256 + _h[..., 1]) / 10 - 100


def elev(x, z):
    x = np.atleast_1d(np.asarray(x, dtype=np.float64))
    z = np.atleast_1d(np.asarray(z, dtype=np.float64))
    c = (x - G["x0"]) / G["cell"]
    r = (z - G["z0"]) / G["cell"]
    out = map_coordinates(H, [r, c], order=1)
    if HG:
        hc = (x - HG["x0"]) / HG["cell"]
        hr = (z - HG["z0"]) / HG["cell"]
        inside = (hc >= 0) & (hr >= 0) & (hc <= HG["width"] - 1) & (hr <= HG["height"] - 1)
        if inside.any():
            out[inside] = map_coordinates(HH, [hr[inside], hc[inside]], order=1)
    return out


RIVERS = {}


def main():
    src = sys.argv[1]
    segs = json.load(open(os.path.join(src, "segments.geojson")))["features"]
    RIVERS.clear()
    wpath0 = os.path.join(src, "water.geojson")
    if RIVER_CPS.get(REGION) and os.path.exists(wpath0):
        for f in json.load(open(wpath0))["features"]:
            nm0 = (f["properties"].get("names") or {}).get("primary")
            if f["geometry"]["type"] in ("LineString", "MultiLineString") and nm0:
                gg = shape(f["geometry"])
                for part in ([gg] if gg.geom_type == "LineString" else list(gg.geoms)):
                    RIVERS.setdefault(nm0, []).append(LineString([loc(x, y) for x, y in part.coords]))

    # ---- 길 그래프 ----
    g = nx.Graph()
    lines = []
    for f in segs:
        if f["properties"].get("subtype") == "water":
            continue  # 여객선 항로 (파타고니아 피오르)
        cls = f["properties"].get("class") or "unknown"
        nm = ((f["properties"].get("names") or {}) or {}).get("primary") or ""
        if nm and any(x in nm for x in getattr(_D, "EXCLUDE_TRAILS", ())):
            continue  # 지역 자료가 지정한 폐쇄 구간 (예: 오트 루트 옛 유로파벡 "Not passable")
        # 터널 구간 (Overture road_flags: is_tunnel, between=[시작, 끝] 비율)
        tun_ranges = []
        for fl in f["properties"].get("road_flags") or []:
            if "is_tunnel" in (fl.get("values") or []):
                tun_ranges.append(fl.get("between") or [0, 1])
        for nmre, rngs in TUNNEL_BY_NAME.items():
            if nmre in nm:
                tun_ranges.extend(rngs)
        geom = shape(f["geometry"])
        parts = [geom] if geom.geom_type == "LineString" else list(geom.geoms)
        for ln in parts:
            pts = [loc(x, y) for x, y in ln.coords]
            lines.append((cls, pts))
            seglen = [math.dist(a, b) for a, b in zip(pts[:-1], pts[1:])]
            tot = sum(seglen) or 1
            acc = 0.0
            for (a, b), sl in zip(zip(pts[:-1], pts[1:]), seglen):
                mid = (acc + sl / 2) / tot
                acc += sl
                tun = any(r[0] <= mid <= r[1] for r in tun_ranges)
                fer = bool(FERRATA_RE.search(nm))
                ka = (round(a[0], 1), round(a[1], 1))
                kb = (round(b[0], 1), round(b[1], 1))
                d = math.dist(a, b)
                # weight: 기존 코스(트레치메·카디니)용 — 경로가 바뀌지 않도록 그대로
                # wpen: 새 코스용 — 등산로 우선, 차도 불리
                w = d * (1.15 if cls in ("service", "unclassified", "residential") else 1)
                wp = d * PEN.get(cls, 2)
                if not g.has_edge(ka, kb) or g[ka][kb]["wpen"] > wp:
                    g.add_edge(ka, kb, weight=w, wpen=wp, c=cls, n=nm, tun=tun, fer=fer)
    if _D is not None:
        # v2.13 새 지역: OSM 길 조각이 끝점에서 몇 m 어긋나 끊긴 곳(다리·산장 앞 등)을 잇는다.
        # 막다른 끝(차수 1) 노드를 다른 연결 요소의 가장 가까운 노드(GAP_M 안)와 연결 (기존 지역 코스는 그대로)
        GAP_M = getattr(_D, "GAP_M", 30.0)
        comp_of = {}
        for ci, comp in enumerate(nx.connected_components(g)):
            for nd in comp:
                comp_of[nd] = ci
        alln = np.array(list(g.nodes))
        alln_t = [tuple(v) for v in alln]
        ends = [nd for nd in g.nodes if g.degree(nd) == 1]
        added = 0
        # 가까운 노드 찾기는 KD 트리로 (큰 지도는 노드 수십만 개라 전수 비교가 몇 시간 걸림; 결과는 같음)
        from scipy.spatial import cKDTree
        tree = cKDTree(alln)
        for nd in ends:
            dd, ii = tree.query(nd, k=min(40, len(alln)), distance_upper_bound=GAP_M)
            for dist, i in zip(np.atleast_1d(dd), np.atleast_1d(ii)):
                if not np.isfinite(dist) or dist > GAP_M:
                    break
                o = alln_t[i]
                if comp_of[o] != comp_of[nd]:
                    d = float(dist)
                    g.add_edge(nd, o, weight=d, wpen=d * 1.5, c="gap", n="", tun=False, fer=False)
                    added += 1
                    break
        print(f"  gap links: {added} (<= {GAP_M:.0f} m)")
    nodes = np.array(list(g.nodes))

    def snap(lat, lon):
        x, z = loc(lon, lat)
        i = np.argmin(((nodes - (x, z)) ** 2).sum(1))
        return tuple(nodes[i]), math.dist(nodes[i], (x, z))

    def build_course(waypoints, mode="loop", wkey="weight"):
        out_and_back = mode == "outback"
        path = []
        wp_idx = [0]  # 각 경유지가 path 에서 끝나는 위치
        flags = []  # path[k] → path[k+1] 구간의 (비아페라타, 터널)
        wps = [(w[0], w[1], w[2], (w[3] if len(w) > 3 else {})) for w in waypoints]
        for (n0, la0, lo0, o0), (n1, la1, lo1, o1) in zip(wps[:-1], wps[1:]):
            if o1.get("direct"):
                # 지도 데이터에 길이 없는 구간(비아페라타 정상부 등): 지점 사이를 직선으로 5 m 간격
                a = np.array(path[-1] if path else loc(lo0, la0))
                b = np.array(loc(lo1, la1))
                m = max(1, int(np.linalg.norm(b - a) / 5))
                seg = [tuple((a + (b - a) * t).tolist()) for t in np.linspace(0, 1, m + 1)]
                fl = [(bool(o1.get("ferrata")), False)] * (len(seg) - 1)
                print(f"  {n0} -> {n1}: direct {np.linalg.norm(b - a):.0f} m")
            else:
                b, db = snap(la1, lo1)
                if path and path[-1] in g and nx.has_path(g, path[-1], b):
                    a, da = path[-1], 0.0
                elif path:  # 직선 구간 끝 → 목적지와 이어진 길 중 가장 가까운 노드로 이어 붙임
                    comp = np.array(list(nx.node_connected_component(g, b)))
                    i_ = int(np.argmin(((comp - np.array(path[-1])) ** 2).sum(1)))
                    a, da = tuple(comp[i_]), math.dist(comp[i_], path[-1])
                else:
                    a, da = snap(la0, lo0)
                seg = nx.shortest_path(g, a, b, weight=wkey)
                if path and a != path[-1]:
                    seg = [path[-1]] + seg
                    fl0 = [(flags[-1][0] if flags else False, False)]
                    print(f"    (지도 데이터 끊김: {da:.0f} m 직선으로 연결)")
                else:
                    fl0 = []
                seg_g = seg[len(fl0):]
                fl = fl0 + [(g[u][v].get("fer", False), g[u][v].get("tun", False)) for u, v in zip(seg_g[:-1], seg_g[1:])]
                names = sorted({g[u][v].get("n") for u, v in zip(seg_g[:-1], seg_g[1:]) if g[u][v].get("n")})
                print(f"  {n0} -> {n1}: snap {da:.0f}/{db:.0f} m  {names[:4]}")
            if path:
                seg = seg[1:]
            else:
                pass
            path += seg
            flags += fl
            wp_idx.append(len(path) - 1)
        # 비아페라타 코스가 아니면 이름 때문에 걸린 짧은 구간(트레치메 일주가 갤러리 길 입구를 스치는 곳 등)은 무시
        if not any(w[3].get("ferrata") for w in wps):
            flags = [(False, t) for _, t in flags]
        if out_and_back:
            path = path + path[-2::-1]  # 같은 길로 되돌아옴
            flags = flags + flags[::-1]

        # ---- 지그재그 철계단 (v2.48, region_data SWITCHBACKS — 울산바위): 바위 벽 구간을 좌우로 꺾어 오르는 계단으로 ----
        # 지도 자료의 선은 벽을 거의 곧게 오르지만 실제 철계단은 벽을 지그재그로 오름. 구간 [from_cp + a, from_cp + b] 의
        # 시작점 A → 끝점 B 를 축으로, 폭 width m 안에서 flights 번 꺾음 (꺾이는 각마다 축 좌우로 width/2)
        zig = None
        for sb in getattr(_D, "SWITCHBACKS", []) if _D is not None else []:
            if sb["course"] != CUR[0]:
                continue
            names = [w[0] for w in wps]
            j = names.index(sb["from_cp"])
            rc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(path), axis=0).T))])
            d0 = rc[wp_idx[j]] + sb["a"]
            d1 = rc[wp_idx[j]] + sb["b"]
            i0 = int(np.searchsorted(rc, d0))
            i1 = int(np.searchsorted(rc, d1))
            lsz = LineString(path)
            A = np.array(lsz.interpolate(d0).coords[0])
            B = np.array(lsz.interpolate(d1).coords[0])
            ax = (B - A) / np.linalg.norm(B - A)
            pe = np.array([-ax[1], ax[0]])
            nf, W = sb["flights"], sb["width"]
            zz = [tuple(A)] + [tuple(A + (B - A) * ((k - 0.5) / nf) + pe * (W / 2) * (1 if k % 2 else -1)) for k in range(1, nf + 1)] + [tuple(B)]
            path = path[:i0] + zz + path[i1:]
            flags = flags[:max(0, i0 - 1)] + [(False, False)] * (len(zz) + 1) + flags[i1:]
            flags = flags[:len(path) - 1] + [(False, False)] * max(0, len(path) - 1 - len(flags))
            shift = len(zz) - (i1 - i0)
            wp_idx = [w if w < i0 else w + shift for w in wp_idx]
            zig = (i0, i0 + len(zz) - 1)
            print(f"  지그재그 계단: {nf} 번 꺾음, 폭 {W} m, 축 {np.linalg.norm(B - A):.0f} m")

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
        # 새 지역(Copernicus 30 m DSM: 숲 지붕 높이·25 m 격자 잡음)은 통계만 약 150 m 창으로 더 평활, 임계 10 m
        # (밀포드 4일차 골짜기 길이 상승 670 m 로 부풀던 것 → 공식 안내와 비슷하게)
        ys_t, hyst = ys_s, HYST
        if _D is not None:
            k2 = np.ones(31) / 31
            ys_t, hyst = np.convolve(np.pad(ys, 15, mode="edge"), k2, mode="valid"), 10.0
        ref = ys_t[0]
        for v in ys_t[1:]:
            if v - ref >= hyst:
                up += v - ref
                ref = v
            elif ref - v >= hyst:
                down += ref - v
                ref = v
        km = ls.length / 1000
        # DIN 33466 산행 시간
        th, tv = km / 4.0, up / 300 + down / 500
        hours = float(max(th, tv) + min(th, tv) / 2)
        cum = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])

        # 비아페라타·터널 구간 (코스 거리 범위)
        raw = np.array(path)
        rawcum = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(raw, axis=0).T))])
        def ranges(idx):
            out = []
            for i in range(n):
                dl = i * ls.length / (n - 1)
                e = min(len(flags) - 1, max(0, int(np.searchsorted(rawcum, dl, side="right")) - 1))
                on = flags[e][idx] if flags else False
                if on and (not out or out[-1][1] < cum[i] - 6):
                    out.append([float(cum[i]), float(cum[i])])
                elif on:
                    out[-1][1] = float(cum[i])
            return [[round(a, 1), round(b, 1)] for a, b in out if b - a >= 25]
        ferrata = ranges(0)
        tunnels = ranges(1)
        switchbacks = []
        if zig is not None:
            sc_ = cum[-1] / max(rawcum[-1], 1e-6)
            switchbacks = [[round(float(rawcum[zig[0]] * sc_), 1), round(float(rawcum[zig[1]] * sc_), 1)]]
        if ferrata or tunnels:
            print(f"  ferrata {ferrata}  tunnels {tunnels}")

        # 체크포인트: 코스 위 거리 (순서대로, 앞 체크포인트 이후에서 가장 가까운 점)
        # 경유지가 path 에 들어간 위치의 거리를 재샘플 거리로 환산 (같은 지점을 두 번 지나도 순서가 맞음)
        checkpoints = []
        scale = cum[-1] / max(rawcum[-1], 1e-6)
        last = len(wps) - 1 if mode == "loop" else len(wps)
        for j in range(last):
            name, la, lo, o = wps[j]
            if o.get("silent") or j >= len(wp_idx):
                continue
            dcp = 0.0 if j == 0 else rawcum[wp_idx[j]] * scale
            i = int(np.argmin(np.abs(cum - dcp)))
            checkpoints.append(dict(name=name, d=round(float(cum[i]), 1), y=round(float(ys[i]), 1)))
        # 강을 건너는 곳을 체크포인트로 (다리 위치를 지도 데이터의 강 선과 코스의 교차점으로 찾음)
        for cname, river in RIVER_CPS.get(REGION, []):
            for rl in RIVERS.get(river, []):
                hit = ls.intersection(rl)
                for q in ([hit] if hit.geom_type == "Point" else list(getattr(hit, "geoms", []))):
                    if q.geom_type != "Point":
                        continue
                    i = int(np.argmin(((pts - (q.x, q.y)) ** 2).sum(1)))
                    if all(abs(cp["d"] - cum[i]) > 150 for cp in checkpoints):
                        checkpoints.append(dict(name=cname, d=round(float(cum[i]), 1), y=round(float(ys[i]), 1)))
        checkpoints.sort(key=lambda cp: cp["d"])

        stats = dict(km=round(km, 2), ascent=round(up), descent=round(down), hours=round(hours, 2),
                     min=round(float(ys.min())), max=round(float(ys.max())))
        print("  route:", stats)

        # ---- 갈림길: 코스 위 노드 중 다른 길이 갈라지는 곳 ----
        on_path = set(path)
        junctions = []
        cp_xy = [loc(w[2], w[1]) for w in waypoints]
        for k in range(1, len(path) - 1):
            node = path[k]
            if node not in g or g.degree(node) < 3:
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
                    checkpoints=checkpoints, junctions=junctions, ferrata=ferrata, tunnels=tunnels, switchbacks=switchbacks)

    CUR = [None]
    courses = {}
    for cid, spec in COURSES.items():
        CUR[0] = cid
        courses[cid] = build_course(*spec)
    route = courses[MAIN_COURSE]
    path, pts = route["path"], route["pts"]

    # ---- 래스터: R=모든 길, G=코스, B=코스 정밀 지면 구역(±6.5 m, 이 안의 거친 지형은 그리지 않음) ----
    global RES
    RES = raster_res(G, 5.5)
    # 큰 지도: 화소가 굵어 구역 경계가 몇 m 어긋날 수 있으므로 구멍을 조금 좁게 (정밀 지면은 ±11 m 까지 덮음)
    # v2.20: 거친 래스터는 구멍을 ±(11 + res/2) 로 넓힘 — 정밀 지면이 ±(11 + 1.6·res) 까지 덮으므로(RouteMarkers corrFor)
    # 경계가 ±res/2 어긋나도 빈 곳이 안 생기고, 길옆 깎은 비탈(±11 m) 위로 거친 지형이 튀어나오지 않음
    hole_w = 13.0 if RES <= 6 else 2 * (11.0 + RES / 2)
    # 길(R): 화소보다 가는 길은 옅게 그려 넓은 흙띠가 되지 않게
    def trail_fill(wm):
        return 255 if RES <= 6 else int(min(255, 255 * 1.6 * wm / RES))
    W = int((G["width"] - 1) * G["cell"] / RES) + 1
    Ht = int((G["height"] - 1) * G["cell"] / RES) + 1
    ss = 2
    def px(p):
        return ((p[0] - G["x0"]) / RES * ss, (p[1] - G["z0"]) / RES * ss)
    imr = Image.new("L", (W * ss, Ht * ss), 0)
    dr = ImageDraw.Draw(imr)
    for cls, pl in lines:
        w = max(1, round(WIDTH.get(cls, 2.2) / RES * ss))
        dr.line([px(p) for p in pl], fill=trail_fill(WIDTH.get(cls, 2.2)), width=w, joint="curve")
    img = Image.new("L", (W * ss, Ht * ss), 0)
    dg = ImageDraw.Draw(img)
    dg.line([px(p) for p in path], fill=255, width=max(1, round(4.0 / RES * ss)), joint="curve")
    imb = Image.new("L", (W * ss, Ht * ss), 0)
    dbb = ImageDraw.Draw(imb)
    for c in courses.values():
        # 비아페라타·터널 구간은 원래 지형을 그대로 두고(좁은 턱만 얹음) 정밀 지면 구역에서 뺀다
        skip = c["ferrata"] + c["tunnels"]
        run = []
        for (x, z), d in zip(c["pts"][::2], c["cum"][::2]):  # 화면의 코스 모델과 같은 10 m 간격 점
            if any(a - 8 <= d <= b + 8 for a, b in skip):
                if len(run) > 1:
                    dbb.line([px(p) for p in run], fill=255, width=round(hole_w / RES * ss), joint="curve")
                run = []
            else:
                run.append((float(x), float(z)))
        if len(run) > 1:
            dbb.line([px(p) for p in run], fill=255, width=round(hole_w / RES * ss), joint="curve")
    bch = np.array(imb.resize((W, Ht), Image.BILINEAR))
    r = np.array(imr.resize((W, Ht), Image.BILINEAR))
    gch = np.array(img.resize((W, Ht), Image.BILINEAR))
    out = np.zeros((Ht, W, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2], out[..., 3] = r, gch, bch, 255
    Image.fromarray(out, "RGBA").save(os.path.join(TERRAIN, "trails.png"), optimize=True)

    # ---- 건물 (최소 회전 직사각형) ----
    bld = []
    # 큰 지도(지역 자료 BUILDING_NEAR_M): 코스에서 먼 도시·골짜기 건물은 빼서 features.json 을 작게 (오트 루트: 론 골짜기 도시 12만 채)
    near_m = getattr(_D, "BUILDING_NEAR_M", None)
    if near_m:
        from scipy.spatial import cKDTree
        ctree = cKDTree(np.array([(p[0], p[1]) for c in courses.values() for p in c["path"]]))
    for f in json.load(open(os.path.join(src, "buildings.geojson")))["features"]:
        geom = shape(f["geometry"])
        poly = geom if geom.geom_type == "Polygon" else max(geom.geoms, key=lambda q: q.area)
        lp = shape({"type": "Polygon", "coordinates": [[loc(x, y) for x, y in poly.exterior.coords]]})
        cx, cz = lp.centroid.x, lp.centroid.y
        if not (G["x0"] < cx < G["x0"] + (G["width"] - 1) * G["cell"] and G["z0"] < cz < G["z0"] + (G["height"] - 1) * G["cell"]):
            continue
        if near_m and ctree.query((cx, cz))[0] > near_m:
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
                if REGION != "dolomiti":
                    # Copernicus DEM 은 호수 면을 평평하게 채워 두므로 수면이 호수 안 지형보다 낮으면 묻힘 → 안쪽 지형 85 백분위 + 0.3 m 이상 (만든 지형의 잔물결 높이까지 덮음)
                    x0b, z0b, x1b, z1b = lp.bounds
                    gx, gz = np.meshgrid(np.arange(x0b, x1b, 10.0), np.arange(z0b, z1b, 10.0))
                    inside = [Point(a, b).within(lp) for a, b in zip(gx.ravel(), gz.ravel())]
                    if any(inside):
                        ins = elev(gx.ravel()[inside], gz.ravel()[inside])
                        cap = float(np.percentile(elev(xs, zs), 60)) + 3.0  # 빙하 혀가 걸친 호수(토레) 범람 방지
                        y = min(max(y, float(np.percentile(ins, 85)) + 0.3), max(cap, y))
                lakes.append(dict(name=nm, y=round(y, 1), ring=[[round(float(a), 1), round(float(b), 1)] for a, b in ring]))
    print(f"  lakes: {len(lakes)}")

    def keep_idx(c):
        # 화면 코스 모델은 10 m 간격 점. 지그재그 계단 구간은 꺾이는 각이 무뎌지지 않게 5 m 점을 모두
        sb = c["switchbacks"]
        return [i for i in range(c["n"]) if i % 2 == 0 or any(a - 10 <= c["cum"][i] <= b + 10 for a, b in sb)]

    def course_json(c, name):
        n, pts, ys, ys_s, cum = c["n"], c["pts"], c["ys"], c["ys_s"], c["cum"]
        return dict(name=name, stats=c["stats"], checkpoints=c["checkpoints"], junctions=c["junctions"],
                    ferrata=c["ferrata"], tunnels=c["tunnels"], **({"switchbacks": c["switchbacks"]} if c["switchbacks"] else {}),
                    points=[[round(float(pts[i][0]), 1), round(float(ys[i]), 1), round(float(pts[i][1]), 1)] for i in keep_idx(c)],
                    profile=[[round(float(cum[i]), 1), round(float(ys_s[i]), 1)] for i in range(0, n, 4)])

    cj = {cid: course_json(c, COURSE_NAMES[cid]) for cid, c in courses.items()}
    feats = dict(
        source="Overture Maps (OpenStreetMap contributors, ODbL)",
        trailsRaster=dict(x0=G["x0"], z0=G["z0"], width=W, height=Ht, res=RES),
        courses=cj,
        route=cj[MAIN_COURSE],
        junctions=cj[MAIN_COURSE]["junctions"],
        buildings=bld,
        lakes=lakes,
        corridorHalfWidth=6.5,
    )
    json.dump(feats, open(os.path.join(TERRAIN, "features.json"), "w"), separators=(",", ":"))
    print(f"  trails.png {W}x{Ht}, buildings {len(bld)}")


if __name__ == "__main__":
    main()
