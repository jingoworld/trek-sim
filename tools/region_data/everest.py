"""
에베레스트 쿰부 (네팔 사가르마타 국립공원): 루클라 → 남체 바자르 → 텡보체 → 딩보체 → 로부체 → 고락셉 → EBC · 칼라파타르

좌표: OSM (Overture Maps 2026-11-18 divisions locality = 마을 place 점, land peak/saddle, segments 다리, infrastructure).
  조사 자료(위키백과 미러)에 좌표가 없던 몬조·팡보체·투클라도 OSM 마을 점으로.
고도: 마을·롯지는 흔히 쓰는 안내 고도(위키백과·운영사), 봉우리는 공식 측량값(에베레스트 8,848.86 m 2020 중국·네팔 공동 측량).
일정: 한국 단체 일반 일정(올라가는 9일 + 고소 적응 2일), 하산은 고락셉 → 페리체 → 남체 → (역방향) 루클라.
"""

# name, lat, lon, kind
LANDMARKS = [
    # --- 마을·롯지 (OSM place 점) ---
    ("Lukla", 27.68897, 86.73067, "poi"),
    ("Phakding", 27.74013, 86.71269, "hut"),
    ("Monjo", 27.77192, 86.72300, "poi"),
    ("Jorsale", 27.77855, 86.72209, "poi"),
    ("Hillary Bridge", 27.79027, 86.71881, "poi"),
    ("Namche Bazaar", 27.80417, 86.70980, "hut"),
    ("Syangboche", 27.81187, 86.71086, "poi"),
    ("Hotel Everest View", 27.81660, 86.72366, "poi"),
    ("Khumjung", 27.82362, 86.71730, "poi"),
    ("Kyangjuma", 27.82303, 86.73111, "poi"),
    ("Phunki Thanga", 27.83183, 86.74643, "poi"),
    ("Tengboche", 27.83581, 86.76461, "hut"),
    ("Deboche", 27.83971, 86.77041, "poi"),
    ("Pangboche", 27.85578, 86.79017, "poi"),
    ("Shomare", 27.86774, 86.80539, "poi"),
    ("Pheriche", 27.89339, 86.81999, "hut"),
    ("Dingboche", 27.89352, 86.83094, "hut"),
    ("Chhukung", 27.90467, 86.87137, "poi"),
    ("Thukla", 27.92371, 86.80551, "poi"),
    ("Thukla Pass", 27.93100, 86.80456, "pass"),
    ("Lobuche", 27.94809, 86.81010, "hut"),
    ("Gorak Shep", 27.98068, 86.82893, "hut"),
    ("Everest Base Camp", 27.99890, 86.84928, "poi"),
    ("Kala Patthar", 27.99580, 86.82844, "peak"),
    ("Nangkartshang", 27.90485, 86.83472, "peak"),
    ("Phortse", 27.84635, 86.74933, "poi"),
    # --- 봉우리 (OSM natural=peak) ---
    ("Thamserku", 27.78997, 86.78521, "peak"),
    ("Kangtega", 27.79302, 86.81748, "peak"),
    ("Kusum Kangguru", 27.73089, 86.78930, "peak"),
    ("Kongde Ri", 27.79301, 86.64278, "peak"),
    ("Khumbila", 27.84879, 86.70671, "peak"),
    ("Taboche", 27.89731, 86.77937, "peak"),
    ("Cholatse", 27.91962, 86.76518, "peak"),
    ("Lobuche East", 27.95936, 86.79174, "peak"),
    ("Pokalde", 27.92477, 86.83319, "peak"),
    ("Island Peak", 27.92001, 86.93465, "peak"),
    ("Changtse", 28.02433, 86.91519, "peak"),
]

# 30 m DEM 이 뭉갠 정상 (Copernicus 최고점: 에베레스트 8,738 / 로체 8,416 / 눕체 7,798 / 아마다블람 6,661 / 푸모리 7,107 / 캉테가 6,509)
# name, lat, lon, 공식 고도, 반경 m
SPIRES = [
    ("Mount Everest", 27.98806, 86.92521, 8849, 750),
    ("Lhotse", 27.96199, 86.93250, 8516, 600),
    ("Nuptse", 27.96737, 86.88696, 7861, 450),
    ("Pumori", 28.01585, 86.82735, 7161, 450),
    ("Ama Dablam", 27.86210, 86.86043, 6812, 500),
    ("Kangtega", 27.79302, 86.81748, 6782, 450),
]
# 원경(far) 격자(약 140 m)에서만 보이는 8천 m 봉 (근경 밖): 원경에서 같은 방식으로 들어 올림
FAR_SPIRES = [
    ("Makalu", 27.89144, 87.08844, 8485, 1200),
    ("Cho Oyu", 28.09675, 86.65963, 8188, 1200),
]

LUKLA = ("Lukla", 27.68897, 86.73067)
PHAKDING = ("Phakding", 27.74013, 86.71269)
NAMCHE = ("Namche Bazaar", 27.80417, 86.70980)
TENGBOCHE = ("Tengboche", 27.83581, 86.76461)
DINGBOCHE = ("Dingboche", 27.89352, 86.83094)
LOBUCHE = ("Lobuche", 27.94809, 86.81010)
GORAKSHEP = ("Gorak Shep", 27.98068, 86.82893)
PHERICHE = ("Pheriche", 27.89339, 86.81999)

# 일차별 코스 (롯지 마을 ~ 롯지 마을). 끝 마을에서 다음 날 코스로 '이어 걷기'
DAY1 = [LUKLA, PHAKDING]
DAY2 = [PHAKDING, ("Monjo", 27.77192, 86.72300), ("Jorsale", 27.77855, 86.72209),
        ("Hillary Bridge", 27.79027, 86.71881), NAMCHE]
DAY3 = [NAMCHE, ("Syangboche", 27.81187, 86.71086), ("Hotel Everest View", 27.81660, 86.72366)]
DAY4 = [NAMCHE, ("Kyangjuma", 27.82303, 86.73111), ("Phunki Thanga", 27.83183, 86.74643), TENGBOCHE]
DAY5 = [TENGBOCHE, ("Deboche", 27.83971, 86.77041), ("Pangboche", 27.85578, 86.79017),
        ("Shomare", 27.86774, 86.80539), DINGBOCHE]
DAY6 = [DINGBOCHE, ("Nangkartshang", 27.90485, 86.83472)]
DAY7 = [DINGBOCHE, ("Thukla", 27.92371, 86.80551), ("Thukla Pass", 27.93100, 86.80456), LOBUCHE]
DAY8 = [LOBUCHE, GORAKSHEP, ("Everest Base Camp", 27.99890, 86.84928), GORAKSHEP]
DAY9 = [GORAKSHEP, ("Kala Patthar", 27.99580, 86.82844)]
DOWN1 = [GORAKSHEP, LOBUCHE, ("Thukla", 27.92371, 86.80551), PHERICHE]
DOWN2 = [PHERICHE, ("Pangboche", 27.85578, 86.79017), TENGBOCHE, ("Phunki Thanga", 27.83183, 86.74643), NAMCHE]

COURSES = {
    "ebc1": (DAY1, "oneway", "wpen"),
    "ebc2": (DAY2, "oneway", "wpen"),
    "ebc3": (DAY3, "outback", "wpen"),
    "ebc4": (DAY4, "oneway", "wpen"),
    "ebc5": (DAY5, "oneway", "wpen"),
    "ebc6": (DAY6, "outback", "wpen"),
    "ebc7": (DAY7, "oneway", "wpen"),
    "ebc8": (DAY8, "oneway", "wpen"),
    "ebc9": (DAY9, "outback", "wpen"),
    "ebcdown1": (DOWN1, "oneway", "wpen"),
    "ebcdown2": (DOWN2, "oneway", "wpen"),
}
COURSE_NAMES = {
    "ebc1": "EBC trek day 1: Lukla - Phakding",
    "ebc2": "EBC trek day 2: Phakding - Monjo - Hillary Bridge - Namche Bazaar",
    "ebc3": "EBC trek day 3 (acclimatisation): Namche - Hotel Everest View",
    "ebc4": "EBC trek day 4: Namche Bazaar - Phunki Thanga - Tengboche",
    "ebc5": "EBC trek day 5: Tengboche - Pangboche - Dingboche",
    "ebc6": "EBC trek day 6 (acclimatisation): Dingboche - Nangkartshang",
    "ebc7": "EBC trek day 7: Dingboche - Thukla Pass - Lobuche",
    "ebc8": "EBC trek day 8: Lobuche - Gorak Shep - Everest Base Camp - Gorak Shep",
    "ebc9": "EBC trek day 9: Kala Patthar sunrise",
    "ebcdown1": "EBC descent: Gorak Shep - Lobuche - Pheriche",
    "ebcdown2": "EBC descent: Pheriche - Tengboche - Namche Bazaar",
}
MAIN_COURSE = "ebc8"
RIVER_CPS = []

# Sentinel-2 L2A 2024-11-17 04:5x UTC (트레킹 성수기), 타일 구름 45RVM 0.0% / 45RVL 6.3% — tools/find_sentinel.py 로 고름.
# 11월 7일(구름 0%)은 첫눈이 고락셉·칼라파타르까지 덮어(상부 쿰부 눈 분류 64%) 17일(37%)을 씀
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/45/R/VM/2024/11/S2A_45RVM_20241117_0_L2A/", sun_az=161.89, sun_el=40.45, epsg="EPSG:32645"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/45/R/VL/2024/11/S2A_45RVL_20241117_0_L2A/", sun_az=161.72, sun_el=41.32, epsg="EPSG:32645"),
]

# OSM 숲 지도가 두드코시 골짜기 일부만 덮음 → 수목한계(약 3,950 m) 아래 식생 지수 0.5 이상(11월 상록 침엽수·만병초)도 숲
FOREST_NDVI = (0.5, 3950)
# 쿰부·눕체·로부체 빙하 혀는 빙퇴석(회갈색 돌)에 덮여 있음 → 5,700 m 아래 OSM 빙하(칼라파타르 꼭대기 포함)는 눈으로 칠하지 않음(위성 눈 분류만)
ICE_OSM_MIN_H = 5700
