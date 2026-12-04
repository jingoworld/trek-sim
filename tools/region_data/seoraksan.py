"""
설악산국립공원 (강원 속초·양양·인제) — v2.44
좌표: OSM (Overture 2026-11-18 land peak·saddle, infrastructure tourism=information/viewpoint, places).
고도: 국립공원공단 표기 대청봉 1,708 m · 중청봉 1,664 m · 소청봉 1,550 m · 끝청 1,604 m · 울산바위 873 m.
안내(공단): 오색~대청봉 5.0 km · 소공원~울산바위 3.8 km · 소공원~비선대 3.0 km(+금강굴 0.6 km) · 한계령~대청봉 8.3 km.
"""
LANDMARKS = [
    ("Namseorak Visitor Center", 38.08481, 128.44876, "poi"),  # 남설악탐방지원센터 (오색)
    ("Daecheongbong", 38.11917, 128.46531, "peak"),  # 대청봉 1708
    ("Jungcheongbong", 38.12139, 128.45765, "peak"),  # 중청봉 1664
    ("Socheongbong", 38.12490, 128.45667, "peak"),  # 소청봉 1550
    ("Kkeutcheong", 38.11675, 128.45168, "peak"),  # 끝청 1604
    ("Hangyeryeong Visitor Center", 38.09793, 128.40605, "poi"),  # 한계령탐방지원센터
    ("Hangyeryeong Junction", 38.11203, 128.41029, "pass"),  # 한계령삼거리
    ("Sogongwon", 38.17270, 128.49365, "poi"),  # 소공원 (신흥사 불교문화유산 안내소)
    ("Gyejoam Heundeul Rock", 38.18974, 128.47507, "poi"),  # 계조암·흔들바위
    ("Ulsanbawi", 38.19418, 128.47473, "peak"),  # 울산바위 전망대 (viewpoint)
    ("Ulsanbawi West Peak", 38.19937, 128.46579, "peak"),  # 울산바위 서봉 873
    ("Biseondae", 38.16317, 128.46680, "poi"),  # 비선대
    ("Geumganggul", 38.16453, 128.46415, "poi"),  # 금강굴 (동굴 입구)
    ("Gwongeumseong", 38.16373, 128.48494, "poi"),  # 권금성
]
SPIRES = [
    ("Daecheongbong", 38.11917, 128.46531, 1708, 120),
]
# 울산바위 (v2.47): 둘레 약 4 km, 동서 약 1 km 의 화강암 덩어리. 정상(철계단 끝) 873 m, 남쪽 벽 아래 숲은 약 620 m.
# 능선 선: 동쪽 끝 정상 전망대(계단 끝, OSM viewpoint) → 가운데 봉우리(OSM 837) → 서봉(OSM 873). 봉우리 혹 6개쯤(간격 약 170 m)
MASSIFS = [
    dict(name="Ulsanbawi", crest=[(38.19418, 128.47473, 873), (38.19600, 128.47150, 835), (38.19772, 128.46802, 830), (38.19937, 128.46579, 840)],
         half=70, cliff=55, base=600, knob=170, knobH=22,
         ramp=dict(course="ulsanbawi", from_cp="Gyejoam Heundeul Rock", offset=200, grade=0.95)),  # 철계단 길: 계조암 위 200 m 갈림(2012 새 탐방로)부터 정상
]
# 지그재그 철계단 (v2.48): 흔들바위 뒤 450~760 m(바위 벽 아래 ~ 바위 위, 수평 약 160 m에 260 m 오름)를 축으로 폭 30 m 안에서 12 번 꺾어 오름 (v2.50: 20 m → 30 m, 계단 칸이 축과 거의 직각이라 카메라에 옆모습)
# (계단 경사 약 0.68 ≈ 34°). 실제 철계단도 벽을 좌우로 꺾으며 오름
SWITCHBACKS = [dict(course="ulsanbawi", from_cp="Gyejoam Heundeul Rock", a=450, b=760, flights=12, width=30)]
P = {n: (la, lo) for n, la, lo, _k in LANDMARKS}


def W(*names):
    return [(n, *P[n]) for n in names]


COURSES = {
    "osaek": (W("Namseorak Visitor Center", "Daecheongbong"), "oneway", "wpen"),
    "ulsanbawi": (W("Sogongwon", "Gyejoam Heundeul Rock", "Ulsanbawi"), "oneway", "wpen"),
    "biseondae": (W("Sogongwon", "Biseondae", "Geumganggul"), "oneway", "wpen"),
    "hangyeryeong": (W("Hangyeryeong Visitor Center", "Hangyeryeong Junction", "Kkeutcheong", "Jungcheongbong", "Daecheongbong"), "oneway", "wpen"),
}
COURSE_NAMES = {
    "osaek": "Osaek (Namseorak) - Daecheongbong",
    "ulsanbawi": "Sogongwon - Heundeul Rock - Ulsanbawi",
    "biseondae": "Sogongwon - Biseondae - Geumganggul",
    "hangyeryeong": "Hangyeryeong - Kkeutcheong - Jungcheong - Daecheongbong",
}
MAIN_COURSE = "osaek"
# 쇠난간·철계단: 울산바위 흔들바위 위 철계단(약 800 m), 금강굴 오르는 철계단
CABLES = [("Gyejoam Heundeul Rock", "Ulsanbawi"), ("Biseondae", "Geumganggul")]
RIVER_CPS = []
EXCLUDE_TRAILS = ("비법정", "릿지", "공룡능선 우회", "출입금지")
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/DH/2023/10/S2A_52SDH_20231029_0_L2A/", sun_az=166.83, sun_el=37.35, epsg="EPSG:32652"),
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/DH/2024/11/S2A_52SDH_20241112_0_L2A/", sun_az=167.70, sun_el=32.94, epsg="EPSG:32652"),
]
FOREST_NDVI = (0.45, 1500)
