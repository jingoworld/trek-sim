"""
오트 루트 (워커스 오트 루트, Walker's Haute Route): 샤모니(프랑스) → 체르마트(스위스 발레), 14일 약 214 km

좌표: OSM (Overture Maps 2026-11-18) — 고개 = land class=saddle(이름·ele), 산장 = buildings / places(Cabane du Mont Fort,
      Cabane de Moiry CAS), 마을 = infrastructure(information 안내판·역·버스 정류장). 조사 자료가 DEM 안부로 추정했던
      고개(콜 데 루·파 드 셰브르·콜 드 토랑·소르부아·포르클레타·아우크스트보르트)는 모두 OSM 안부로 바로잡음.
일차·거리·상승: Cicerone (Kev Reynolds / Hilary Sharp) 14단계 기준 (총 213.7 km). 산장 고도는 SAC 공식 값.
"""

# name, lat, lon, kind
LANDMARKS = [
    # --- 마을·숙소 (일차 시작·끝) ---
    ("Chamonix", 45.92241, 6.86730, "poi"),
    ("Argentière", 45.98194, 6.92649, "poi"),
    ("Le Tour", 46.00384, 6.94671, "poi"),
    ("Col de Balme", 46.02637, 6.97029, "pass"),
    ("Trient", 46.05654, 6.99405, "poi"),
    ("Fenêtre d'Arpette", 46.01910, 7.03989, "pass"),
    ("Relais d'Arpette", 46.02999, 7.09291, "hut"),
    ("Champex-Lac", 46.02995, 7.11671, "poi"),
    ("Sembrancher", 46.07863, 7.15142, "poi"),
    ("Le Châble", 46.07872, 7.21519, "poi"),
    ("Verbier", 46.09617, 7.22726, "poi"),
    ("Clambin", 46.08596, 7.23724, "poi"),
    ("Cabane du Mont Fort", 46.08349, 7.28090, "hut"),
    ("Col Termin", 46.05498, 7.29864, "pass"),
    ("Col de Louvie", 46.07395, 7.32961, "pass"),
    ("Col de Prafleuri", 46.08226, 7.36383, "pass"),
    ("Cabane de Prafleuri", 46.07495, 7.37878, "hut"),
    ("Col des Roux", 46.07058, 7.38139, "pass"),
    ("Lac des Dix", 46.05150, 7.39248, "poi"),
    ("Cabane des Dix", 46.01108, 7.41760, "hut"),
    ("Pas de Chèvres", 46.01626, 7.43164, "pass"),
    ("Col de Riedmatten", 46.01817, 7.43283, "pass"),
    ("Arolla", 46.02571, 7.48113, "poi"),
    ("Lac Bleu", 46.05065, 7.48006, "poi"),
    ("Les Haudères", 46.08150, 7.50903, "poi"),
    ("La Sage", 46.09858, 7.51500, "poi"),
    ("Villa", 46.10658, 7.51295, "poi"),
    ("Béplan", 46.12736, 7.51844, "poi"),
    ("Col de Torrent", 46.12999, 7.53264, "pass"),
    ("Barrage de Moiry", 46.13761, 7.57255, "poi"),
    ("Moiry Glacier", 46.10646, 7.57908, "poi"),
    ("Cabane de Moiry", 46.09078, 7.59552, "hut"),
    ("Col de Sorebois", 46.14232, 7.58716, "pass"),
    ("Zinal", 46.13743, 7.62498, "poi"),
    ("Forcletta", 46.18078, 7.65759, "pass"),
    ("Gruben", 46.21102, 7.70540, "poi"),
    ("Augstbordpass", 46.20875, 7.75319, "pass"),
    ("Jungen", 46.19711, 7.79908, "poi"),
    ("St. Niklaus", 46.17710, 7.80178, "poi"),
    ("Gasenried", 46.17864, 7.82449, "poi"),
    ("Europahütte", 46.10565, 7.80595, "hut"),
    ("Charles Kuonen Bridge", 46.09952, 7.79979, "poi"),
    ("Täschalp", 46.05704, 7.81237, "poi"),
    ("Tufteren", 46.02953, 7.77440, "poi"),
    ("Zermatt", 46.02457, 7.74813, "poi"),
    # --- 봉우리 (OSM natural=peak 좌표) ---
    ("Mont Blanc", 45.83271, 6.86517, "peak"),
    ("Aiguille Verte", 45.93459, 6.97002, "peak"),
    ("Aiguille d'Argentière", 45.95972, 7.02021, "peak"),
    ("Grand Combin", 45.93758, 7.29922, "peak"),
    ("Mont Fort", 46.08096, 7.31867, "peak"),
    ("Rosablanche", 46.06051, 7.35424, "peak"),
    ("Mont Blanc de Cheilon", 45.99357, 7.41723, "peak"),
    ("Pigne d'Arolla", 45.99134, 7.45515, "peak"),
    ("Mont Collon", 45.97728, 7.50772, "peak"),
    ("Dent Blanche", 46.03418, 7.61193, "peak"),
    ("Grand Cornier", 46.05213, 7.61157, "peak"),
    ("Ober Gabelhorn", 46.03860, 7.66804, "peak"),
    ("Zinalrothorn", 46.06483, 7.69012, "peak"),
    ("Weisshorn", 46.10125, 7.71607, "peak"),
    ("Bishorn", 46.11792, 7.71496, "peak"),
    ("Brunegghorn", 46.12575, 7.74590, "peak"),
    ("Matterhorn", 45.97643, 7.65860, "peak"),
    ("Dom", 46.09391, 7.85887, "peak"),
    ("Täschhorn", 46.08343, 7.85719, "peak"),
    ("Augstbordhorn", 46.23513, 7.79514, "peak"),
]

# 30 m DEM 이 뭉갠 뾰족한 정상 (build_terrain 출력의 DEM 정상 값이 공식보다 100 m 넘게 낮은 것만): 이름, lat, lon, 공식 고도, 반경 m
SPIRES = [
    # DEM 정상 → 공식: 마터호른 4,320 → 4,478 · 치날로트호른 3,988 → 4,221 · 오버 가벨호른 3,944 → 4,063
    ("Matterhorn", 45.97643, 7.65860, 4478, 480),
    ("Zinalrothorn", 46.06483, 7.69012, 4221, 330),
    ("Ober Gabelhorn", 46.03860, 7.66804, 4063, 320),
    ("Täschhorn", 46.08343, 7.85719, 4491, 300),
    ("Dom", 46.09391, 7.85887, 4545, 320),
    ("Weisshorn", 46.10125, 7.71607, 4506, 380),
    ("Dent Blanche", 46.03418, 7.61193, 4357, 350),
]

P = {n: (n, la, lo) for n, la, lo, _ in LANDMARKS}


def W(*names):
    return [P[n] for n in names]


COURSES = {
    "hr01": (W("Chamonix", "Argentière"), "oneway", "wpen"),
    "hr02": (W("Argentière", "Le Tour", "Col de Balme", "Trient"), "oneway", "wpen"),
    "hr03": (W("Trient", "Fenêtre d'Arpette", "Relais d'Arpette", "Champex-Lac"), "oneway", "wpen"),
    "hr04": (W("Champex-Lac", "Sembrancher", "Le Châble"), "oneway", "wpen"),
    "hr05": (W("Le Châble", "Clambin", "Cabane du Mont Fort"), "oneway", "wpen"),
    "hr06": (W("Cabane du Mont Fort", "Col Termin", "Col de Louvie", "Col de Prafleuri", "Cabane de Prafleuri"), "oneway", "wpen"),
    "hr07": (W("Cabane de Prafleuri", "Col des Roux", "Lac des Dix", "Pas de Chèvres", "Arolla"), "oneway", "wpen"),
    "hr08": (W("Arolla", "Lac Bleu", "Les Haudères", "La Sage"), "oneway", "wpen"),
    "hr09": (W("La Sage", "Villa", "Béplan", "Col de Torrent", "Moiry Glacier", "Cabane de Moiry"), "oneway", "wpen"),
    "hr10": (W("Cabane de Moiry", "Moiry Glacier", "Barrage de Moiry", "Col de Sorebois", "Zinal"), "oneway", "wpen"),
    "hr11": (W("Zinal", "Forcletta", "Gruben"), "oneway", "wpen"),
    "hr12": (W("Gruben", "Augstbordpass", "Jungen", "St. Niklaus"), "oneway", "wpen"),
    "hr13": (W("St. Niklaus", "Gasenried", "Europahütte"), "oneway", "wpen"),
    "hr14": (W("Europahütte", "Charles Kuonen Bridge", "Täschalp", "Tufteren", "Zermatt"), "oneway", "wpen"),
}
COURSE_NAMES = {
    "hr01": "Haute Route day 1: Chamonix - Argentière",
    "hr02": "Haute Route day 2: Argentière - Col de Balme - Trient",
    "hr03": "Haute Route day 3: Trient - Fenêtre d'Arpette - Champex",
    "hr04": "Haute Route day 4: Champex - Sembrancher - Le Châble",
    "hr05": "Haute Route day 5: Le Châble - Cabane du Mont Fort",
    "hr06": "Haute Route day 6: Mont Fort - Col de Louvie - Col de Prafleuri - Cabane de Prafleuri",
    "hr07": "Haute Route day 7: Prafleuri - Col des Roux - Pas de Chèvres - Arolla",
    "hr08": "Haute Route day 8: Arolla - Lac Bleu - La Sage",
    "hr09": "Haute Route day 9: La Sage - Col de Torrent - Lac de Moiry - Cabane de Moiry",
    "hr10": "Haute Route day 10: Cabane de Moiry - Col de Sorebois - Zinal",
    "hr11": "Haute Route day 11: Zinal - Forcletta - Gruben",
    "hr12": "Haute Route day 12: Gruben - Augstbordpass - St. Niklaus",
    "hr13": "Haute Route day 13: St. Niklaus - Gasenried - Europahütte",
    "hr14": "Haute Route day 14: Europahütte - Europaweg - Zermatt",
}
MAIN_COURSE = "hr07"
RIVER_CPS = []
# 폐쇄된 옛 유로파벡(그로세 그라벤 낙석 구간, OSM 이름 "Old Europaweg (Not passable)") — 지금은 갈렌베르크로 우회
EXCLUDE_TRAILS = ("Not passable",)
# 발레 남향 비탈 낙엽송·잣나무 숲이 OSM 에서 일부 빠짐 → 수목한계(약 2,200 m) 아래 식생 지수 0.6 이상 비탈도 숲
FOREST_NDVI = (0.60, 2200)

# 2023-08-22/24 (늦여름, 눈 적어 빙하 경계 또렷), 타일 구름 0.9~6.7% — tools/find_sentinel.py 로 고름
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/MR/2023/8/S2A_32TMR_20230824_0_L2A/", sun_az=154.74, sun_el=53.22, epsg="EPSG:32632"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/LR/2023/8/S2B_32TLR_20230822_0_L2A/", sun_az=156.11, sun_el=54.19, epsg="EPSG:32632"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/LS/2023/8/S2B_32TLS_20230822_0_L2A/", sun_az=156.46, sun_el=53.34, epsg="EPSG:32632"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/MS/2023/8/S2B_32TMS_20230822_0_L2A/", sun_az=158.51, sun_el=53.67, epsg="EPSG:32632"),
]

# 코스에서 1.5 km 넘게 떨어진 건물(론 골짜기 도시 등)은 넣지 않음 — features.json 크기
BUILDING_NEAR_M = 1500
