"""
잉카 트레일 (페루 쿠스코 지방, 마추픽추 역사 보호구역 Santuario Histórico de Machupicchu)

좌표: OSM (Overture Maps 2026-11-18 land 의 natural=peak·saddle, places, infrastructure, buildings) — 아래 주석에 출처.
고도: 고개는 OSM ele(와르미와뉴스카 4,216 m · 룬쿠라카이 3,998 m), 안내문에는 운영사·관리청이 흔히 쓰는 값(4,215 m · 약 3,950~4,000 m).
거리: 운영사 공통 안내(1일 약 12 km · 2일 약 11 km · 3일 약 16 km · 4일 약 6 km, 클래식 합계 약 42 km / 짧은 잉카 트레일 약 12 km).
트레일은 문화부(Ministerio de Cultura) 허가(하루 500명, 포터 포함)·등록 여행사 동반으로만 걸을 수 있고 매년 2월은 정비로 닫힌다.
"""

# name, lat, lon, kind — 야영지(hut)는 OSM tourism=camp_site 좌표 (Ayapata, llulluchapampa, Campamento Pacaymayo, Chakiqocha, Wiñay Wayna)
LANDMARKS = [
    # --- 클래식 잉카 트레일 ---
    ("Km 82 Piscacucho", -13.21470, -72.38199, "poi"),
    ("Patallacta", -13.23099, -72.42494, "poi"),
    ("Wayllabamba", -13.26245, -72.45321, "hut"),
    ("Ayapata", -13.25840, -72.46134, "hut"),
    ("Llulluchapampa", -13.25016, -72.47215, "hut"),
    ("Warmiwañusca", -13.24302, -72.48400, "pass"),
    ("Pacaymayo", -13.23368, -72.49815, "hut"),
    ("Runkurakay", -13.22843, -72.50165, "poi"),
    ("Abra Runkurakay", -13.22670, -72.50540, "pass"),
    ("Sayacmarca", -13.22817, -72.51692, "poi"),
    ("Phuyupatamarca", -13.20685, -72.53020, "poi"),
    ("Chaquicocha", -13.22299, -72.51897, "hut"),
    ("Wiñay Wayna", -13.19010, -72.53680, "hut"),
    ("Wiñay Wayna ruins", -13.19306, -72.53631, "poi"),
    ("Inti Punku", -13.16978, -72.53408, "pass"),
    ("Machu Picchu", -13.16353, -72.54592, "poi"),
    # --- 짧은 잉카 트레일 ---
    ("Km 104", -13.18570, -72.50961, "poi"),
    ("Chachabamba", -13.18650, -72.51039, "poi"),
    ("Aguas Calientes", -13.15450, -72.52550, "poi"),
    # --- 봉우리 (OSM natural=peak, ele) ---
    ("Montaña Machu Picchu", -13.17473, -72.54188, "peak"),
    ("Putukusi", -13.15727, -72.53476, "peak"),
    ("Cerro Padreyoc", -13.19629, -72.41349, "peak"),
    ("Nevado Bonanta", -13.17104, -72.40621, "peak"),
    ("P'allqay", -13.28947, -72.50288, "peak"),
    ("Nevado Huayanay", -13.32550, -72.38125, "peak"),
    # 원경 (근경 밖): 살칸타이 정상 = DEM 최고점(-13.3333, -72.5436), 베로니카 = DEM 최고점 (OSM Waqaywillka 점은 5,295 m 부봉)
    ("Salkantay", -13.33330, -72.54360, "peak"),
    ("Verónica", -13.16470, -72.32750, "peak"),
]
# 30 m DEM 이 와이나픽추(OSM 2,693 m) 첨봉을 약 2,555 m 로 뭉갬 → 원뿔꼴로 들어 올림
SPIRES = [("Huayna Picchu", -13.15666, -72.54599, 2693, 260)]

P = {n: (la, lo) for n, la, lo, _k in LANDMARKS}


def W(*names):
    return [(n, *P[n]) for n in names]


# 일차별 코스 (야영지 ~ 야영지). 끝 야영지에서 다음 날 코스로 '이어 걷기'
COURSES = {
    "inca1": (W("Km 82 Piscacucho", "Patallacta", "Wayllabamba"), "oneway", "wpen"),
    "inca2": (W("Wayllabamba", "Ayapata", "Llulluchapampa", "Warmiwañusca", "Pacaymayo"), "oneway", "wpen"),
    "inca3": (W("Pacaymayo", "Runkurakay", "Abra Runkurakay", "Sayacmarca", "Phuyupatamarca", "Wiñay Wayna ruins", "Wiñay Wayna"), "oneway", "wpen"),
    "inca4": (W("Wiñay Wayna", "Wiñay Wayna ruins", "Inti Punku", "Machu Picchu"), "oneway", "wpen"),
    "incashort": (W("Km 104", "Chachabamba", "Wiñay Wayna ruins", "Inti Punku", "Machu Picchu"), "oneway", "wpen"),
}
COURSE_NAMES = {
    "inca1": "Classic Inca Trail day 1: Km 82 Piscacucho - Wayllabamba",
    "inca2": "Classic Inca Trail day 2: Wayllabamba - Warmiwañusca - Pacaymayo",
    "inca3": "Classic Inca Trail day 3: Pacaymayo - Runkurakay - Phuyupatamarca - Wiñay Wayna",
    "inca4": "Classic Inca Trail day 4: Wiñay Wayna - Inti Punku - Machu Picchu",
    "incashort": "Short Inca Trail: Km 104 Chachabamba - Wiñay Wayna - Inti Punku - Machu Picchu",
}
MAIN_COURSE = "inca2"
RIVER_CPS = []
# 2024-06-10 15:2x UTC (건기), 타일 구름 0.4% — tools/find_sentinel.py 로 고름. 자료 없는 곳·구름은 2024-08-14 장면으로 채움
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/18/L/YL/2024/6/S2A_18LYL_20240610_0_L2A/", sun_az=32.44, sun_el=47.16, epsg="EPSG:32718"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/18/L/YL/2024/8/S2B_18LYL_20240814_0_L2A/", sun_az=42.72, sun_el=53.46, epsg="EPSG:32718"),
]
# OSM 숲 지도가 마추픽추 쪽 운무림만 덮음 → 수목한계(약 3,500 m) 아래 식생 지수 0.70 이상(OSM 숲 안 하위 10% 값)도 숲
# (와이야밤바·율루차야크 골짜기의 운무림, 폴리레피스 숲 조각)
FOREST_NDVI = (0.70, 3500)
