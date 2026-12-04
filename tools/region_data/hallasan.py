"""
한라산국립공원 (제주) — v2.44
좌표: OSM (Overture 2026-11-18). 정상은 동능 정상(백록담 인증지) 33.36094, 126.53568.
고도: 한라산 1,947 m (국토지리정보원). 윗세오름대피소 약 1,700 m.
안내(공단): 성판악~정상 9.6 km · 관음사~정상 8.7 km (두 코스 탐방 예약제) · 영실~윗세오름 3.7 km · 어리목~윗세오름 4.7 km.
"""
LANDMARKS = [
    ("Seongpanak Visitor Center", 33.38497, 126.61914, "poi"),  # 성판악탐방안내소
    ("Sokbat Shelter", 33.38014, 126.58121, "hut"),  # 속밭대피소
    ("Jindallaebat Shelter", 33.36972, 126.55559, "hut"),  # 진달래밭대피소
    ("Hallasan Summit", 33.36094, 126.53568, "peak"),  # 동능 정상
    ("Gwaneumsa Trailhead", 33.42154, 126.55024, "poi"),  # 관음사 탐방로 입구
    ("Tamna Valley", 33.40015, 126.53974, "poi"),  # 탐라계곡
    ("Samgakbong Shelter", 33.37678, 126.53068, "hut"),  # 삼각봉대피소
    ("Yeongsil Rest Area", 33.34831, 126.49657, "poi"),  # 영실휴게소 (영실 탐방로 입구)
    ("Byeongpung Rock", 33.35922, 126.50175, "poi"),  # 병풍바위 전망
    ("Witseoreum Shelter", 33.36189, 126.51735, "hut"),  # 윗세오름대피소
    ("Eorimok", 33.39217, 126.49508, "poi"),  # 어리목탐방안내소
    ("Sajebi Hill", 33.37498, 126.49733, "peak"),  # 사제비동산 1427
    ("Manse Hill", 33.36819, 126.50602, "peak"),  # 만세동산 1608
    ("Witseoreum", 33.36073, 126.52103, "peak"),  # 윗세오름 1741
    ("Saraoreum", 33.37190, 126.57098, "peak"),  # 사라오름 1324
    ("Samgakbong", 33.37381, 126.52653, "peak"),  # 삼각봉 1697
]
SPIRES = [("Hallasan Summit", 33.36094, 126.53568, 1947, 150)]
P = {n: (la, lo) for n, la, lo, _k in LANDMARKS}


def W(*names):
    return [(n, *P[n]) for n in names]


COURSES = {
    "seongpanak": (W("Seongpanak Visitor Center", "Sokbat Shelter", "Jindallaebat Shelter", "Hallasan Summit"), "oneway", "wpen"),
    "gwaneumsa": (W("Gwaneumsa Trailhead", "Tamna Valley", "Samgakbong Shelter", "Hallasan Summit"), "oneway", "wpen"),
    "yeongsil": (W("Yeongsil Rest Area", "Byeongpung Rock", "Witseoreum Shelter"), "oneway", "wpen"),
    "eorimok": (W("Eorimok", "Sajebi Hill", "Manse Hill", "Witseoreum Shelter"), "oneway", "wpen"),
}
COURSE_NAMES = {
    "seongpanak": "Seongpanak - Jindallaebat - Hallasan summit (Baengnokdam)",
    "gwaneumsa": "Gwaneumsa - Tamna Valley - Samgakbong - Hallasan summit",
    "yeongsil": "Yeongsil - Byeongpung Rock - Witseoreum",
    "eorimok": "Eorimok - Sajebi - Manse Hill - Witseoreum",
}
MAIN_COURSE = "seongpanak"
RIVER_CPS = []
EXCLUDE_TRAILS = ("비법정", "출입금지")
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/BB/2024/11/S2A_52SBB_20241112_0_L2A/", sun_az=164.81, sun_el=37.89, epsg="EPSG:32652"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/BB/2023/11/S2B_52SBB_20231103_0_L2A/", sun_az=164.15, sun_el=40.70, epsg="EPSG:32652"),
]
FOREST_NDVI = (0.45, 1500)
