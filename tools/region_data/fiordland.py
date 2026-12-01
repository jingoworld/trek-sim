"""
피오르드랜드 (뉴질랜드 남섬): 밀포드 트랙 · 루트번 트랙 (DOC Great Walks)

좌표: OSM (Overture Maps 2026-11-18 places·land·water·infrastructure 이름 그대로), 산장 위치는 DOC 격자 좌표(NZTM2000→WGS84)와 대조.
고도·거리: DOC 안내(밀포드 53.5 km = 5 + 17.5 + 13 + 18 km, 매키넌 패스 1,154 m / 루트번 33 km, 해리스 새들 1,255 m).
트랙은 한 방향(밀포드: 글레이드 워프 → 샌드플라이 포인트)만 허용되며 성수기(11월~4월)엔 산장 예약제.
"""

# name, lat, lon, kind
LANDMARKS = [
    # --- 밀포드 트랙 ---
    ("Glade Wharf", -44.93209, 167.93022, "poi"),
    ("Glade House", -44.92176, 167.92843, "hut"),
    ("Clinton Hut", -44.90589, 167.90830, "hut"),
    ("Hirere Falls", -44.86658, 167.85277, "poi"),
    ("Pompolona Lodge", -44.83750, 167.80095, "hut"),
    ("Mintaro Hut", -44.80922, 167.77016, "hut"),
    ("McKinnon Pass", -44.80249, 167.76578, "pass"),
    ("Quintin Lodge", -44.79158, 167.75295, "hut"),
    ("Sutherland Falls", -44.80066, 167.72949, "poi"),
    ("Dumpling Hut", -44.76870, 167.76439, "hut"),
    ("Mackay Falls", -44.73122, 167.79801, "poi"),
    ("Giant Gate Falls", -44.70450, 167.85260, "poi"),
    ("Sandfly Point", -44.68356, 167.90253, "poi"),
    ("Milford Sound", -44.66776, 167.92631, "poi"),
    # --- 루트번 트랙 ---
    ("Routeburn Shelter", -44.71802, 168.27425, "poi"),
    ("Routeburn Flats Hut", -44.72556, 168.21536, "hut"),
    ("Routeburn Falls Hut", -44.72591, 168.19940, "hut"),
    ("Harris Saddle", -44.72583, 168.17268, "pass"),
    ("Lake Harris", -44.72566, 168.17650, "poi"),
    ("Lake Mackenzie Hut", -44.76759, 168.17326, "hut"),
    ("Earland Falls", -44.80345, 168.15843, "poi"),
    ("Lake Howden", -44.81948, 168.13673, "poi"),
    ("The Divide", -44.82492, 168.11729, "poi"),
    # --- 봉우리 (OSM natural=peak, 고도 OSM ele) ---
    ("Mount Balloon", -44.79965, 167.78801, "peak"),
    ("Mount Hart", -44.80647, 167.74686, "peak"),
    ("Mount Elliot", -44.77976, 167.78499, "peak"),
    ("Mitre Peak", -44.63258, 167.85489, "peak"),
    ("Pariroa / Castle Mount", -44.84897, 167.78420, "peak"),
    ("Mount Christina", -44.79293, 168.04859, "peak"),
    ("Key Summit", -44.81513, 168.12743, "peak"),
    ("Conical Hill", -44.72152, 168.16911, "peak"),
    ("Mount Xenicus", -44.71367, 168.18954, "peak"),
    ("Emily Peak", -44.74543, 168.20502, "peak"),
    ("Mount Bonpland", -44.82655, 168.27917, "peak"),
]
SPIRES = []

# 일차별 코스 (산장 ~ 산장). 끝 산장에서 다음 날 코스로 '이어 걷기'
MILFORD1 = [("Glade Wharf", -44.93209, 167.93022), ("Glade House", -44.92176, 167.92843), ("Clinton Hut", -44.90589, 167.90830)]
MILFORD2 = [("Clinton Hut", -44.90589, 167.90830),
            ("Pompolona Lodge", -44.83750, 167.80095), ("Mintaro Hut", -44.80922, 167.77016)]
MILFORD3 = [("Mintaro Hut", -44.80922, 167.77016), ("McKinnon Pass", -44.80249, 167.76578),
            ("Quintin Lodge", -44.79158, 167.75295), ("Dumpling Hut", -44.76870, 167.76439)]
MILFORD4 = [("Dumpling Hut", -44.76870, 167.76439), ("Mackay Falls", -44.73122, 167.79801),
            ("Giant Gate Falls", -44.70450, 167.85260), ("Sandfly Point", -44.68356, 167.90253)]
SUTHERLAND = [("Quintin Lodge", -44.79158, 167.75295), ("Sutherland Falls", -44.80066, 167.72949)]
ROUTEBURN1 = [("Routeburn Shelter", -44.71802, 168.27425), ("Routeburn Flats Hut", -44.72556, 168.21536),
              ("Routeburn Falls Hut", -44.72591, 168.19940)]
ROUTEBURN2 = [("Routeburn Falls Hut", -44.72591, 168.19940), ("Harris Saddle", -44.72583, 168.17268),
              ("Lake Mackenzie Hut", -44.76759, 168.17326)]
ROUTEBURN3 = [("Lake Mackenzie Hut", -44.76759, 168.17326), ("Earland Falls", -44.80345, 168.15843),
              ("Lake Howden", -44.81948, 168.13673), ("The Divide", -44.82492, 168.11729)]
KEYSUMMIT = [("The Divide", -44.82492, 168.11729), ("Key Summit", -44.81513, 168.12743)]
CONICAL = [("Harris Saddle", -44.72583, 168.17268), ("Conical Hill", -44.72152, 168.16911)]

COURSES = {
    "milford1": (MILFORD1, "oneway", "wpen"),
    "milford2": (MILFORD2, "oneway", "wpen"),
    "milford3": (MILFORD3, "oneway", "wpen"),
    "milford4": (MILFORD4, "oneway", "wpen"),
    "sutherland": (SUTHERLAND, "outback"),
    "routeburn1": (ROUTEBURN1, "oneway", "wpen"),
    "routeburn2": (ROUTEBURN2, "oneway", "wpen"),
    "routeburn3": (ROUTEBURN3, "oneway", "wpen"),
    "keysummit": (KEYSUMMIT, "outback"),
    "conical": (CONICAL, "outback"),
}
COURSE_NAMES = {
    "milford1": "Milford Track day 1: Glade Wharf - Clinton Hut",
    "milford2": "Milford Track day 2: Clinton Hut - Mintaro Hut",
    "milford3": "Milford Track day 3: Mintaro Hut - McKinnon Pass - Dumpling Hut",
    "milford4": "Milford Track day 4: Dumpling Hut - Sandfly Point",
    "sutherland": "Sutherland Falls side trip",
    "routeburn1": "Routeburn Track day 1: Routeburn Shelter - Routeburn Falls Hut",
    "routeburn2": "Routeburn Track day 2: Routeburn Falls Hut - Harris Saddle - Lake Mackenzie Hut",
    "routeburn3": "Routeburn Track day 3: Lake Mackenzie Hut - The Divide",
    "keysummit": "Key Summit",
    "conical": "Conical Hill",
}
MAIN_COURSE = "milford3"
RIVER_CPS = []
# OSM 숲 지도가 골짜기 바닥만 덮음 → 수목한계(약 1,050 m) 아래 식생 지수 0.62 이상 비탈도 너도밤나무 숲
FOREST_NDVI = (0.62, 1050)

# 2024-02-20 22:4x UTC (남반구 늦여름), 타일 구름 0.2% — tools/find_sentinel.py 로 고름
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/58/G/GR/2024/2/S2A_58GGR_20240220_0_L2A/", sun_az=53.10, sun_el=44.45, epsg="EPSG:32758"),
]
