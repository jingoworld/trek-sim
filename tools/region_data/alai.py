"""
알라이 · 레닌봉 (키르기스스탄 남부, 오시주 치온알라이 지구)

좌표: OSM (Overture Maps 2026-11-18 land(class=peak·saddle, ele)·water·infrastructure(camp_site)·places 이름 그대로).
  - 트래블러스 패스 = OSM saddle 'Перевал Путешественников' ele 4130 (조사 자료의 DEM 추정 39.42063, 72.90791 은 남쪽으로 약 1.9 km 틀림)
  - 집틱 패스 = OSM saddle 'Жиптик' ele 4185 (조사 자료의 추정 39.82036, 72.95316 은 약 2 km 틀림), 고개 표지(information) 같은 자리
  - 사리모굴 패스 = OSM saddle 'Сары-Могол' ele 4300
  - 유르트 캠프: OSM camp_site (CBT Darvaza Tash yurt camp, CBT Yurt Camp(집틱 북쪽), Apish Yurt Camp, Visit Alay Yurt Camp, 툴파르콜 CBT yurt homestay)
  - 레닌봉 베이스캠프(아치크타시) = OSM place 'Base Camp Pik Lenina' (Ak-Sai Travel 캠프 옆)
고도·거리 공식값: 레닌봉 7,134 m, 툴파르콜 약 3,500 m, 아치크타시 3,600 m, 트래블러스 패스 4,130~4,150 m, 집틱 패스 4,185 m,
  사리모굴 패스 4,280~4,306 m (회사마다 다름). 일정: Journal of Nomads / Visit Alay 'Best of Alay', Sary-Mogol loop(2 passes), Beyond Wild Places.
국경 지대: 레닌봉 베이스캠프 너머(트래블러스 패스·캠프 1)는 국경 지대 허가 필요 (사리모굴 CBT 사무소, 약 40 USD).
"""

# name, lat, lon, kind
LANDMARKS = [
    # --- 알라이 계곡 · 사리모굴 ---
    ("Sary-Mogol", 39.67375, 72.88417, "poi"),  # CBT Sary Mogul office (마을 중심)
    # --- 사리모굴 패스 쪽 (알라이 산맥) ---
    ("Apish Yurt Camp", 39.77374, 72.83376, "hut"),
    ("Besh-Kol Lakes", 39.82213, 72.78558, "poi"),  # 베시콜(다섯 호수) OSM water 'Беш-Көл'
    ("Besh-Kol Trail", 39.82540, 72.80823, "poi"),  # 고개 길에서 호수가 가장 가까운 곳 (OSM 길 위, 호수 서쪽 약 0.8 km)
    ("Sary-Mogol Pass", 39.83234, 72.80100, "pass"),
    ("Visit Alay Yurt Camp", 39.87290, 72.80397, "hut"),
    # --- 집틱 패스 쪽 ---
    ("Jiptik Yurt Camp", 39.84238, 72.95366, "hut"),  # OSM 'CBT Yurt Camp'
    ("Jiptik Pass", 39.80697, 72.93419, "pass"),
    ("Darvaza-Tash Yurt Camp", 39.75860, 72.92590, "hut"),  # OSM 'CBT Darvaza Tash yurt camp'
    # --- 툴파르콜 · 레닌봉 베이스캠프 (자알라이 산맥) ---
    ("Tulpar-Kol Yurt Camps", 39.50135, 72.92992, "hut"),  # OSM 'CBT yurt homestay' (툴파르콜 유르트 캠프 모인 곳)
    ("Tulpar-Kol", 39.50715, 72.93673, "poi"),
    ("Lenin Peak Base Camp", 39.48265, 72.91248, "hut"),
    ("Traveller's Pass", 39.43720, 72.89935, "pass"),
    ("Traveller's Pass Viewpoint", 39.43870, 72.90252, "poi"),  # OSM peak ele 4200 + viewpoint (고개 동쪽 둔덕)
    ("Lenin Camp 1", 39.40570, 72.86602, "hut"),  # OSM camp_site 'Camp 1' (레닌 빙하 옆 원정대 캠프, 약 4,400 m)
    ("Lenin Glacier", 39.40525, 72.87912, "poi"),
    # --- 봉우리 (OSM natural=peak, ele) ---
    ("Lenin Peak", 39.34698, 72.87918, "peak"),
    ("Razdelnaya", 39.36279, 72.82764, "peak"),
    ("Dzerzhinsky Peak", 39.34649, 72.78380, "peak"),
    ("Oktyabrsky Peak", 39.32956, 72.97042, "peak"),
    ("Pik Yedinstva", 39.34922, 72.95671, "peak"),
    ("Petrovsky Peak", 39.45854, 72.88402, "peak"),
    ("Pik Dzhipak", 39.47058, 72.88384, "peak"),
    ("Pik Spartak", 39.37078, 72.93930, "peak"),
]
# 레닌봉: 30 m DEM 정상 7,128 m (공식 7,134 m) → 차이 100 m 미만이라 들어 올리지 않음
SPIRES = []

TULPAR = ("Tulpar-Kol Yurt Camps", 39.50135, 72.92992)
BC = ("Lenin Peak Base Camp", 39.48265, 72.91248)
TRAV = ("Traveller's Pass", 39.43720, 72.89935)
SARYMOGOL = ("Sary-Mogol", 39.67375, 72.88417)

# ① 툴파르콜 → 레닌봉 베이스캠프(아치크타시) — 유르트 캠프 사이 초원길 (OSM 길·찻길)
LENINBC = [TULPAR, BC]
# ② 베이스캠프 → 트래블러스 패스 (OSM 길, 레닌봉 정면 전망) 왕복
TRAVELLERS = [BC, TRAV]
# ②' 트래블러스 패스 너머 캠프 1 (레닌 빙하 옆 원정대 캠프) — OSM 길 (고개 서쪽 내리막, 빙하 언저리)
CAMP1 = [TRAV, ("Lenin Camp 1", 39.40570, 72.86602)]
# 툴파르콜 출발 당일 왕복(트래블러스 패스) — 대부분의 트레커가 하는 하루 일정
TULPARTRAV = [TULPAR, BC, TRAV]
# ③ 라운드: 사리모굴 → 사리모굴 패스 → (북쪽, 차량으로 코조켈렌 경유, 지도 밖) → 집틱 패스 → 다르바자타시 → 사리모굴 → 툴파르콜
ROUND1 = [SARYMOGOL, ("Apish Yurt Camp", 39.77374, 72.83376)]
ROUND2 = [("Apish Yurt Camp", 39.77374, 72.83376), ("Besh-Kol Trail", 39.82540, 72.80823),
          ("Sary-Mogol Pass", 39.83234, 72.80100), ("Visit Alay Yurt Camp", 39.87290, 72.80397)]
ROUND3 = [("Jiptik Yurt Camp", 39.84238, 72.95366), ("Jiptik Pass", 39.80697, 72.93419),
          ("Darvaza-Tash Yurt Camp", 39.75860, 72.92590)]
ROUND4 = [("Darvaza-Tash Yurt Camp", 39.75860, 72.92590), SARYMOGOL]
ROUND5 = [SARYMOGOL, TULPAR]

COURSES = {
    "leninbc": (LENINBC, "oneway", "wpen"),
    "lenintrav": (TRAVELLERS, "outback", "wpen"),
    "tulpartrav": (TULPARTRAV, "outback", "wpen"),
    "lenincamp1": (CAMP1, "oneway", "wpen"),
    "alai1": (ROUND1, "oneway", "wpen"),
    "alai2": (ROUND2, "oneway", "wpen"),
    "alai3": (ROUND3, "oneway", "wpen"),
    "alai4": (ROUND4, "oneway", "wpen"),
    "alai5": (ROUND5, "oneway", "wpen"),
}
COURSE_NAMES = {
    "leninbc": "Tulpar-Kol - Lenin Peak Base Camp (Achik-Tash)",
    "lenintrav": "Lenin Peak Base Camp - Traveller's Pass",
    "tulpartrav": "Tulpar-Kol - Traveller's Pass day hike",
    "lenincamp1": "Traveller's Pass - Lenin Camp 1",
    "alai1": "Alay round day 1: Sary-Mogol - Apish Yurt Camp",
    "alai2": "Alay round day 2: Apish - Besh-Kol trail - Sary-Mogol Pass - Visit Alay Yurt Camp",
    "alai3": "Alay round day 4: Jiptik Yurt Camp - Jiptik Pass - Darvaza-Tash",
    "alai4": "Alay round day 5: Darvaza-Tash - Sary-Mogol",
    "alai5": "Alay round day 6: Sary-Mogol - Tulpar-Kol",
}
MAIN_COURSE = "lenintrav"
RIVER_CPS = []
# OSM 길이 끊긴 곳 잇기 (유목 초원 길은 조각이 많음)
GAP_M = 40.0

# 2024-07-26 (성수기 7월 하순, 같은 궤도 두 타일: 43SCD 구름 2.0% + 북쪽 43TCE 3.8%) — tools/find_sentinel.py 로 고름.
# 구름·빈 곳은 2024-08-25 (0.7% / 5.0%)로 채움. 북쪽 타일은 위도 띠가 T (find_sentinel 이 S 로 찾으면 0장)
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/S/CD/2024/7/S2B_43SCD_20240726_0_L2A/", sun_az=140.20, sun_el=65.63, epsg="EPSG:32643"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/T/CE/2024/7/S2B_43TCE_20240726_0_L2A/", sun_az=141.28, sun_el=64.89, epsg="EPSG:32643"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/S/CD/2024/8/S2B_43SCD_20240825_0_L2A/", sun_az=150.76, sun_el=58.31, epsg="EPSG:32643"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/T/CE/2024/8/S2B_43TCE_20240825_0_L2A/", sun_az=151.31, sun_el=57.50, epsg="EPSG:32643"),
]

# v2.20: 레닌 빙하 아래쪽(약 3,800~4,400 m)은 바위 부스러기에 덮인 회색 빙하 혀 → 이 아래 OSM 빙하는 눈으로 칠하지 않음 (위성 눈 분류만)
ICE_OSM_MIN_H = 4500
