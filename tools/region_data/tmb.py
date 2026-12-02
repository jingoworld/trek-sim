"""
투르 드 몽블랑 (TMB, 프랑스·이탈리아·스위스): 클래식 반시계 방향 11단계 (레 우슈 출발·도착)

좌표: OSM (Overture Maps 2026-11-18 land 의 natural=peak·saddle 이름·ele, buildings 의 산장 건물 이름).
  OSM 에 산장 건물이 없는 곳(엘레나·보빈·라 플레제르·트레르샹)은 조사 자료(alps_alay.json, OSM 기반 기록)를 썼고 길에 붙인 거리(snap)로 확인.
고도: 고개·산장 표지 값(OSM ele, 공식 사이트). 거리·상승: OSM 길 + Copernicus DEM 실측, Cicerone·autourdumontblanc 값과 대조 (docs/regions/tmb.md).
"""

# name, lat, lon, kind
LANDMARKS = [
    # --- 마을·산장 (일차 시작/끝) ---
    ("Les Houches", 45.89080, 6.79860, "poi"),
    ("Col de Voza", 45.87686, 6.76140, "pass"),
    ("Bionnassay", 45.86552, 6.75780, "poi"),
    ("Les Contamines", 45.82250, 6.72680, "poi"),
    ("Refuge de Nant Borrant", 45.77845, 6.71425, "hut"),
    ("Refuge de la Balme", 45.75741, 6.71097, "hut"),
    ("Col du Bonhomme", 45.73501, 6.70660, "pass"),
    ("Col de la Croix du Bonhomme", 45.72214, 6.71874, "pass"),
    ("Refuge de la Croix du Bonhomme", 45.72204, 6.71731, "hut"),
    ("Les Chapieux", 45.69661, 6.73381, "hut"),
    ("Ville des Glaciers", 45.72336, 6.76492, "poi"),
    ("Refuge des Mottets", 45.73707, 6.77925, "hut"),
    ("Col de la Seigne", 45.75126, 6.80721, "pass"),
    ("Rifugio Elisabetta", 45.76700, 6.83744, "hut"),
    ("Lac Combal", 45.77637, 6.86773, "poi"),
    ("Arete du Mont Favre", 45.77218, 6.89003, "pass"),
    ("Col Checrouit", 45.79085, 6.93126, "hut"),
    ("Courmayeur", 45.79670, 6.96910, "poi"),
    ("Rifugio Bertone", 45.80925, 6.97886, "hut"),
    ("Rifugio Bonatti", 45.84691, 7.03366, "hut"),
    ("Arnouvaz", 45.87155, 7.05375, "poi"),
    ("Rifugio Elena", 45.88472, 7.06564, "hut"),
    ("Grand Col Ferret", 45.88903, 7.07786, "pass"),
    ("La Fouly", 45.93312, 7.09897, "poi"),
    ("Praz-de-Fort", 45.98949, 7.12509, "poi"),
    ("Champex", 46.03058, 7.11682, "poi"),
    ("Relais d'Arpette", 46.02999, 7.09291, "hut"),
    ("Fenetre d'Arpette", 46.01910, 7.03989, "pass"),
    ("Alp Bovine", 46.05547, 7.04959, "hut"),
    ("Col de la Forclaz", 46.05773, 7.00135, "pass"),
    ("Trient", 46.05595, 6.99537, "poi"),
    ("Col de Balme", 46.02637, 6.97029, "pass"),
    ("Aiguillette des Posettes", 46.01812, 6.94025, "peak"),
    ("Tre-le-Champ", 45.99488, 6.92743, "poi"),
    ("Refuge du Lac Blanc", 45.98170, 6.89190, "hut"),
    ("La Flegere", 45.96054, 6.88707, "hut"),
    ("Col du Brevent", 45.94135, 6.84353, "pass"),
    ("Le Brevent", 45.93391, 6.83783, "peak"),
    ("Col de Bellachat", 45.92322, 6.82390, "pass"),
    # --- 봉우리 (OSM natural=peak, 고도 OSM ele) ---
    ("Mont Blanc", 45.83271, 6.86517, "peak"),
    ("Mont Blanc du Tacul", 45.85659, 6.88796, "peak"),
    ("Dome du Gouter", 45.84258, 6.84347, "peak"),
    ("Aiguille de Bionnassay", 45.83605, 6.81867, "peak"),
    ("Grandes Jorasses", 45.86816, 6.98898, "peak"),
    ("Aiguille Verte", 45.93459, 6.97002, "peak"),
    ("Aiguille d'Argentiere", 45.95972, 7.02021, "peak"),
    ("Mont Dolent", 45.92196, 7.04617, "peak"),
    ("Aiguille Blanche de Peuterey", 45.82338, 6.88175, "peak"),
    ("Pointe Helbronner", 45.84587, 6.93176, "peak"),
    ("Mont Joly", 45.82599, 6.69299, "peak"),
]

# 30 m DEM 이 뭉갠 화강암 첨봉 (DEM 반경 150 m 최고점이 OSM ele 보다 50 m 이상 낮은 것): 원뿔꼴로 들어 올림
# name, lat, lon, summit(OSM ele), radius(m)
SPIRES = [
    ("Aiguille du Midi", 45.87864, 6.88735, 3842, 260),         # DEM 3,723
    ("Dent du Geant", 45.86190, 6.95190, 4013, 200),            # DEM 3,932
    ("Grand Dru", 45.93283, 6.95622, 3754, 320),                # DEM 3,551 (프티 드뤼 3,733 m 포함)
    ("Aiguille Noire de Peuterey", 45.81518, 6.89340, 3772, 360),  # DEM 3,439
    ("Aiguille de Blaitiere", 45.89928, 6.91305, 3522, 220),    # DEM 3,366
    ("Aiguille des Glaciers", 45.77839, 6.80257, 3815, 320),    # DEM 3,716
    ("Tour Noir", 45.94884, 7.03743, 3836, 260),                # DEM 3,701
    ("Aiguille de Triolet", 45.91647, 7.02420, 3870, 230),      # DEM 3,803
    ("Mont Maudit", 45.84744, 6.87599, 4465, 300),              # DEM 4,409
    ("Aiguille du Tour", 45.99453, 7.01001, 3542, 220),         # DEM 3,490
]

P = {n: (la, lo) for n, la, lo, _ in LANDMARKS}


def W(name, **o):
    la, lo = P[name]
    return (name, la, lo, o) if o else (name, la, lo)


# 일차별 코스 (마을·산장 ~ 마을·산장). 끝점 = 다음 날 시작점 (같은 좌표)
TMB1 = [W("Les Houches"), W("Col de Voza"), W("Bionnassay"), W("Les Contamines")]
TMB2 = [W("Les Contamines"), W("Refuge de Nant Borrant"), W("Refuge de la Balme"), W("Col du Bonhomme"),
        W("Col de la Croix du Bonhomme"), W("Refuge de la Croix du Bonhomme"), W("Les Chapieux")]
TMB3 = [W("Les Chapieux"), W("Ville des Glaciers"), W("Refuge des Mottets"), W("Col de la Seigne"), W("Rifugio Elisabetta")]
TMB4 = [W("Rifugio Elisabetta"), W("Lac Combal"), W("Arete du Mont Favre"), W("Col Checrouit"), W("Courmayeur")]
TMB5 = [W("Courmayeur"), W("Rifugio Bertone"), W("Rifugio Bonatti")]
TMB6 = [W("Rifugio Bonatti"), W("Arnouvaz"), W("Rifugio Elena"), W("Grand Col Ferret"), W("La Fouly")]
TMB7 = [W("La Fouly"), W("Praz-de-Fort"), W("Champex")]
TMB8 = [W("Champex"), W("Alp Bovine"), W("Col de la Forclaz"), W("Trient")]
TMB8A = [W("Champex"), W("Relais d'Arpette"), W("Fenetre d'Arpette"), W("Trient")]
TMB9 = [W("Trient"), W("Col de Balme"), W("Aiguillette des Posettes"), W("Tre-le-Champ")]
TMB10 = [W("Tre-le-Champ"), W("Refuge du Lac Blanc"), W("La Flegere")]
TMB11 = [W("La Flegere"), W("Col du Brevent"), W("Le Brevent"), W("Col de Bellachat"), W("Les Houches")]

COURSES = {
    "tmb1": (TMB1, "oneway", "wpen"),
    "tmb2": (TMB2, "oneway", "wpen"),
    "tmb3": (TMB3, "oneway", "wpen"),
    "tmb4": (TMB4, "oneway", "wpen"),
    "tmb5": (TMB5, "oneway", "wpen"),
    "tmb6": (TMB6, "oneway", "wpen"),
    "tmb7": (TMB7, "oneway", "wpen"),
    "tmb8": (TMB8, "oneway", "wpen"),
    "tmb8a": (TMB8A, "oneway", "wpen"),
    "tmb9": (TMB9, "oneway", "wpen"),
    "tmb10": (TMB10, "oneway", "wpen"),
    "tmb11": (TMB11, "oneway", "wpen"),
}
COURSE_NAMES = {
    "tmb1": "TMB day 1: Les Houches - Col de Voza - Les Contamines",
    "tmb2": "TMB day 2: Les Contamines - Col du Bonhomme - Les Chapieux",
    "tmb3": "TMB day 3: Les Chapieux - Col de la Seigne - Rifugio Elisabetta",
    "tmb4": "TMB day 4: Rifugio Elisabetta - Courmayeur",
    "tmb5": "TMB day 5: Courmayeur - Rifugio Bonatti",
    "tmb6": "TMB day 6: Rifugio Bonatti - Grand Col Ferret - La Fouly",
    "tmb7": "TMB day 7: La Fouly - Champex",
    "tmb8": "TMB day 8: Champex - Bovine - Trient",
    "tmb8a": "TMB day 8 variant: Champex - Fenetre d'Arpette - Trient",
    "tmb9": "TMB day 9: Trient - Col de Balme - Tre-le-Champ",
    "tmb10": "TMB day 10: Tre-le-Champ - Lac Blanc - La Flegere",
    "tmb11": "TMB day 11: La Flegere - Le Brevent - Les Houches",
}
MAIN_COURSE = "tmb3"
RIVER_CPS = []

# 2023-08-22 10:3x UTC, 두 타일 같은 궤도, 구름 1.9% / 2.5% — tools/find_sentinel.py 로 고름
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/LR/2023/8/S2B_32TLR_20230822_0_L2A/", sun_az=156.11, sun_el=54.19, epsg="EPSG:32632"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/LS/2023/8/S2B_32TLS_20230822_0_L2A/", sun_az=156.46, sun_el=53.34, epsg="EPSG:32632"),
]
