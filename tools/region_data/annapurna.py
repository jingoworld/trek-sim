"""
안나푸르나 (네팔 간다키주, 안나푸르나 보전지역 ACAP): 고레파니·푼힐 + 안나푸르나 베이스캠프(ABC, 안나푸르나 성역)

좌표: OSM (Overture Maps 2026-11-18). 롯지 마을은 이름 있는 롯지 건물·ACAP 검문소·places, 봉우리는 OSM natural=peak.
  (Overture places 의 'Tadapani'(83.7656 은 맞음)·'Banthanti'(28.4112)·'Gorepani'(83.765) 같은 장소 점 일부는 엉뚱해서 롯지 건물로 확인)
고도: ACAP·롯지 표지에 흔히 쓰는 값 (마을마다 출처에 따라 수십 m 차이 → 안내문에 범위). DEM 값은 docs/regions/annapurna.md 표.
한국 단체 일반 일정(푼힐 + ABC 9~10일)을 일차별(롯지 ~ 롯지)로 나눔. 하산은 역방향 걷기 + 지누 단다(온천) 경유 하산 코스.
"""

# name, lat, lon, kind
LANDMARKS = [
    # --- 푼힐 구간 ---
    ("Nayapul", 28.29618, 83.76780, "poi"),              # 나야풀 버스 정류장 (포카라에서 차로 약 1.5시간)
    ("Birethanti", 28.30960, 83.77526, "hut"),            # NTNC/ACAP 검문소 (모디 콜라 다리 건너)
    ("Hile", 28.34200, 83.74116, "hut"),
    ("Tikhedhunga", 28.34922, 83.74221, "hut"),           # Chandra Guest House
    ("Ulleri", 28.35680, 83.73568, "hut"),
    ("Banthanti", 28.36844, 83.73233, "hut"),             # 울레리~고레파니 사이 반탄티
    ("Ghorepani", 28.40263, 83.70001, "hut"),             # 고레파니 바자르(윗마을)
    ("Poon Hill", 28.40011, 83.68951, "peak"),            # 푼힐 전망탑 (OSM Pun Danda 3,210 m)
    ("Deurali Pass", 28.39549, 83.71272, "pass"),         # 고레파니~타다파니 능선 데우랄리 전망대
    ("Tadapani", 28.39658, 83.76541, "hut"),              # Tadapani Guest House
    ("Ghandruk", 28.37671, 83.80787, "poi"),
    ("Kimrong Khola", 28.40584, 83.79558, "hut"),         # Kimrong Guest House (김롱 콜라 다리 옆)
    # --- ABC 구간 ---
    ("Chhomrong", 28.41867, 83.81827, "hut"),             # Chomrong Mountain View Lodge (마을 가운데)
    ("Jhinu Danda", 28.40985, 83.82402, "hut"),           # Hotel Ever Green, Jhinu
    ("Jhinu Hot Spring", 28.41554, 83.82838, "poi"),      # 모디 콜라 강가 온천
    ("New Bridge", 28.39235, 83.82798, "poi"),
    ("Syauli Bazar", 28.33971, 83.80213, "poi"),
    ("Sinuwa", 28.43484, 83.83848, "hut"),                # Sinuwa Lodge (윗 시누와)
    ("Bamboo", 28.45745, 83.85705, "hut"),                # Bamboo Lodge
    ("Dovan", 28.46987, 83.86965, "hut"),                 # Dovan Guest House
    ("Himalaya Hotel", 28.48477, 83.88867, "hut"),        # Himalaya Hotel and restaurant
    ("Hinku Cave", 28.49311, 83.89270, "poi"),
    ("Deurali (ABC)", 28.49728, 83.89770, "hut"),         # New Panorama Guest House, Deurali
    ("Machapuchare Base Camp", 28.52695, 83.90747, "hut"),  # Fishtail Guest House MBC
    ("Annapurna Base Camp", 28.53109, 83.87907, "hut"),
    # --- 봉우리 (OSM natural=peak, ele) ---
    ("Annapurna South", 28.51840, 83.80634, "peak"),      # 7,219
    ("Hiunchuli", 28.51000, 83.85000, "peak"),            # 6,441
    ("Baraha Shikhar", 28.57830, 83.80072, "peak"),       # 7,647 (안나푸르나 팽)
    ("Annapurna Middle", 28.59557, 83.82726, "peak"),     # 8,013
    ("Annapurna East", 28.59758, 83.83343, "peak"),       # 7,980
    ("Singu Chuli", 28.58783, 83.88296, "peak"),          # 6,501
    ("Tharpu Chuli", 28.56172, 83.88970, "peak"),         # 5,695 (텐트 피크)
    ("Gandharwa Chuli", 28.53917, 83.95984, "peak"),      # 6,248
    ("Mardi Himal", 28.47377, 83.92753, "peak"),          # 5,553
    ("Mohare Danda", 28.37137, 83.67941, "peak"),         # 3,313
    ("Muldai", 28.42050, 83.73298, "peak"),               # 3,637
    # 근경 밖 (원경 지형 위): 위키백과 좌표
    ("Gangapurna", 28.60500, 83.96417, "peak"),           # 7,455
    ("Annapurna III", 28.58472, 84.00000, "peak"),        # 7,555
    ("Dhaulagiri", 28.69833, 83.48750, "peak"),           # 8,167
]
# 30 m DEM 이 뭉갠 정상 (DEM 6,879 / 7,930 m): 공식 고도로 들어 올림. 나머지 7천 m 봉은 DEM 이 공식보다 100 m 안쪽
SPIRES = [
    ("Machapuchare", 28.49798, 83.94588, 6993, 700),
    ("Annapurna I", 28.59581, 83.81992, 8091, 900),
]

L = {n: (la, lo) for n, la, lo, _k in LANDMARKS}


def P(name, **o):
    la, lo = L[name]
    return (name, la, lo, o) if o else (name, la, lo)


def V(la, lo):
    """경유점 (체크포인트 아님): 길 찾기가 능선 위 마을길로 돌아가지 않게 골짜기 길에 붙잡음"""
    return ("via", la, lo, {"silent": True})


# 일차별 (롯지 ~ 롯지). 끝 롯지에서 다음 날 코스로 '이어 걷기'
# 1일차: 비레탄티에서 부룽디 콜라 골짜기 길(수다메·람가이)을 따라 힐레로 (OSM 은 차도(tertiary)라 경로 탐색이 피하던 길)
DAY1 = [P("Nayapul"), P("Birethanti"), V(28.3117, 83.7720), V(28.3138, 83.7661), V(28.3193, 83.7592), V(28.3289, 83.7481), P("Hile"), P("Tikhedhunga")]
DAY2 = [P("Tikhedhunga"), P("Ulleri"), P("Banthanti"), P("Ghorepani")]
POONHILL = [P("Ghorepani"), P("Poon Hill")]
DAY4 = [P("Ghorepani"), P("Deurali Pass"), P("Tadapani")]
DAY5 = [P("Tadapani"), P("Kimrong Khola"), P("Chhomrong")]
DAY6 = [P("Chhomrong"), P("Sinuwa"), P("Bamboo")]
DAY7 = [P("Bamboo"), P("Dovan"), P("Himalaya Hotel"), P("Deurali (ABC)")]
DAY8 = [P("Deurali (ABC)"), P("Machapuchare Base Camp"), P("Annapurna Base Camp")]
DOWN1 = [P("Bamboo"), P("Sinuwa"), P("Chhomrong"), P("Jhinu Danda")]
# 하산 2: 모디 콜라 강가 길(뉴 브리지 → 키우미 → 시와이)로 — 간드룩 쪽 고갯길로 올라가지 않게
DOWN2 = [P("Jhinu Danda"), P("New Bridge"), V(28.3694, 83.8160), V(28.3575, 83.8112), V(28.3485, 83.8066), P("Syauli Bazar"), V(28.3248, 83.7929), V(28.3203, 83.7875), V(28.3150, 83.7803), P("Birethanti"), P("Nayapul")]
HOTSPRING = [P("Jhinu Danda"), P("Jhinu Hot Spring")]

COURSES = {
    "abc1": (DAY1, "oneway", "wpen"),
    "abc2": (DAY2, "oneway", "wpen"),
    "poonhill": (POONHILL, "outback"),
    "abc4": (DAY4, "oneway", "wpen"),
    "abc5": (DAY5, "oneway", "wpen"),
    "abc6": (DAY6, "oneway", "wpen"),
    "abc7": (DAY7, "oneway", "wpen"),
    "abc8": (DAY8, "oneway", "wpen"),
    "abcdown1": (DOWN1, "oneway", "wpen"),
    "abcdown2": (DOWN2, "oneway", "wpen"),
    "jhinuhot": (HOTSPRING, "outback"),
}
COURSE_NAMES = {
    "abc1": "Poon Hill-ABC day 1: Nayapul - Birethanti - Tikhedhunga",
    "abc2": "Poon Hill-ABC day 2: Tikhedhunga - Ulleri - Ghorepani",
    "poonhill": "Poon Hill sunrise (from Ghorepani)",
    "abc4": "Poon Hill-ABC day 4: Ghorepani - Deurali - Tadapani",
    "abc5": "Poon Hill-ABC day 5: Tadapani - Kimrong Khola - Chhomrong",
    "abc6": "Poon Hill-ABC day 6: Chhomrong - Sinuwa - Bamboo",
    "abc7": "Poon Hill-ABC day 7: Bamboo - Dovan - Himalaya - Deurali",
    "abc8": "Poon Hill-ABC day 8: Deurali - MBC - Annapurna Base Camp",
    "abcdown1": "ABC descent: Bamboo - Chhomrong - Jhinu Danda",
    "abcdown2": "ABC descent: Jhinu Danda - New Bridge - Nayapul",
    "jhinuhot": "Jhinu hot spring",
}
MAIN_COURSE = "abc8"
# 코스가 건너는 강 = 체크포인트 (OSM 강 이름: 촘롱 콜라 'Chhomgrong Khola')
RIVER_CPS = [("Chhomrong Khola", "Chhomgrong Khola")]
# OSM 숲 지도 빈 곳: 수목한계(약 3,500 m) 아래 식생 지수 높은 비탈도 숲 (가을 논밭은 0.5 안팎이라 빠짐)
FOREST_NDVI = (0.66, 3500)

# 2023-11-16 05:1x UTC, 타일 구름 0.0% (가을 성수기) — tools/find_sentinel.py. 둘째 장면은 구름 화소 메우기용
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/44/R/QS/2023/11/S2A_44RQS_20231116_0_L2A/", sun_az=161.31, sun_el=40.79, epsg="EPSG:32644"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/44/R/QS/2023/11/S2B_44RQS_20231121_0_L2A/", sun_az=161.45, sun_el=39.58, epsg="EPSG:32644"),
]
