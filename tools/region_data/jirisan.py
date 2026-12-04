"""
지리산국립공원 (경남 산청·함양 · 전남 구례 · 전북 남원) — v2.44
좌표: OSM (Overture 2026-11-18). 장터목대피소는 OSM 두 점 중 능선 위(35.33245, 127.71627).
고도: 천왕봉 1,915 m (공단 표기; OSM 1,918) · 제석봉 1,808 m · 노고단 1,507 m.
안내(공단): 중산리~칼바위~법계사~천왕봉 5.4 km · 백무동~장터목 5.8 km(+천왕봉 1.7 km) · 성삼재~노고단고개 약 3 km(노고단 정상은 탐방 예약제).
"""
LANDMARKS = [
    ("Jungsanri Visitor Center", 35.30387, 127.74922, "poi"),
    ("Kal Rock", 35.31319, 127.74178, "poi"),  # 칼바위
    ("Mang Rock", 35.31996, 127.73950, "poi"),  # 망바위
    ("Beopgyesa", 35.32750, 127.73631, "hut"),  # 법계사 (로타리대피소 옆)
    ("Cheonwangbong", 35.33695, 127.73059, "peak"),  # 천왕봉
    ("Baekmudong Visitor Center", 35.35869, 127.67972, "poi"),  # 백무동 통제소
    ("Hadong Rock", 35.35315, 127.69176, "poi"),  # 하동바위
    ("Jangteomok Shelter", 35.33245, 127.71627, "hut"),  # 장터목대피소
    ("Jeseokbong", 35.33543, 127.72105, "peak"),  # 제석봉
    ("Seongsamjae", 35.30677, 127.51058, "pass"),  # 성삼재
    ("Nogodan Shelter", 35.29620, 127.52633, "hut"),  # 노고단대피소
    ("Nogodan Pass", 35.29684, 127.52957, "pass"),  # 노고단고개
    ("Nogodan", 35.29371, 127.53213, "peak"),  # 노고단 1507
    ("Tongcheonmun", 35.33653, 127.72747, "poi"),  # 통천문
    ("Seseok Shelter", 35.31811, 127.69341, "hut"),  # 세석대피소
]
SPIRES = [("Cheonwangbong", 35.33695, 127.73059, 1915, 140)]
P = {n: (la, lo) for n, la, lo, _k in LANDMARKS}


def W(*names):
    return [(n, *P[n]) for n in names]


COURSES = {
    "jungsanri": (W("Jungsanri Visitor Center", "Kal Rock", "Mang Rock", "Beopgyesa", "Cheonwangbong"), "oneway", "wpen"),
    "baekmudong": (W("Baekmudong Visitor Center", "Hadong Rock", "Jangteomok Shelter", "Jeseokbong", "Cheonwangbong"), "oneway", "wpen"),
    "nogodan": (W("Seongsamjae", "Nogodan Shelter", "Nogodan Pass", "Nogodan"), "oneway", "wpen"),
}
COURSE_NAMES = {
    "jungsanri": "Jungsanri - Kal Rock - Beopgyesa - Cheonwangbong",
    "baekmudong": "Baekmudong - Hadong Rock - Jangteomok - Cheonwangbong",
    "nogodan": "Seongsamjae - Nogodan Shelter - Nogodan",
}
MAIN_COURSE = "jungsanri"
RIVER_CPS = []
EXCLUDE_TRAILS = ("비법정", "출입금지", "특별통제")
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/CE/2024/11/S2B_52SCE_20241107_0_L2A/", sun_az=166.03, sun_el=36.82, epsg="EPSG:32652"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/CE/2024/11/S2A_52SCE_20241122_0_L2A/", sun_az=166.32, sun_el=32.96, epsg="EPSG:32652"),
]
FOREST_NDVI = (0.45, 1700)
