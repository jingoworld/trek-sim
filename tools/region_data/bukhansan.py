"""
북한산국립공원 백운대 (서울 강북구 우이동 · 경기 고양시) — v2.39 첫 국내 코스

좌표: OSM (Overture Maps 2026-11-18 — land 의 natural=peak·saddle, places) — 아래 주석에 출처.
고도: 정상은 국립공원공단·국토지리정보원 표기 (백운대 836 m · 인수봉 810.5 m · 만경대 799.5 m).
      30 m DEM(Copernicus GLO-30)은 화강암 암봉 꼭대기를 뭉개므로 SPIRES 로 원뿔꼴 보정.
코스 안내 비교: 백운대탐방지원센터~백운대 편도 약 1.9~2.4 km, 1시간 30분~2시간 / 우이분소~백운대 약 3.9 km, 140분(서울시 안내).
마지막 백운봉암문(위문)~정상 약 300 m 는 화강암 슬랩에 쇠난간(쇠줄)을 잡고 오르는 구간.
"""

# name, lat, lon, kind
LANDMARKS = [
    # --- 코스 ---
    ("Ui Ranger Station", 37.66099, 127.00666, "poi"),  # 우이분소 (places)
    ("Bukhansan Ui Station", 37.66367, 127.01243, "poi"),  # 북한산우이역 (places)
    ("Baegundae Visitor Center", 37.65804, 126.99128, "poi"),  # 백운탐방지원센터 (places, 도선사광장)
    ("Doseonsa", 37.65510, 126.98934, "poi"),  # 도선사
    ("Harujae", 37.66227, 126.98696, "pass"),  # 하루재 (land saddle)
    ("Kkalddak Pass", 37.65992, 126.98475, "pass"),  # 깔딱고개 (land saddle)
    ("Baegun Hut", 37.65847, 126.98110, "hut"),  # 백운산장 (places)
    ("Wimun", 37.65759, 126.97950, "pass"),  # 백운봉암문(위문) (places)
    ("Baegundae", 37.65863, 126.97800, "peak"),  # 북한산(백운대) 836 (land peak)
    ("Yongammun", 37.65089, 126.98234, "pass"),  # 용암문 (places)
    # --- v2.44 추가 코스 (infrastructure tourism=information · places · land) ---
    ("Bukhansanseong Visitor Center", 37.65508, 126.94956, "poi"),  # 북한산성 탐방지원센터
    ("Daeseomun", 37.65345, 126.95589, "pass"),  # 대서문 (북한산성 서문)
    ("Yaksuam Rest", 37.65791, 126.97515, "poi"),  # 약수암쉼터 (spring)
    ("Gugi Visitor Center", 37.61632, 126.96172, "poi"),  # 구기탐방지원센터
    ("Seunggasa", 37.62674, 126.96074, "poi"),  # 승가사
    ("Samo Rock", 37.62810, 126.95960, "peak"),  # 사모바위 556
    # 송추 (v2.45, 진우님: 주차장을 출발점으로 · 송추계곡 길과 여성봉 길) — 좌표: 카카오맵 장소 검색으로 확인
    ("Songchu Parking", 37.71669, 126.97940, "poi"),  # 북한산국립공원 송추제1주차장
    ("Obong Visitor Center", 37.71235, 126.98207, "poi"),  # 북한산국립공원 오봉탐방지원센터 (OSM 이정표 '자운봉 / 오봉 / 여성봉' 자리)
    ("Songchu Falls Junction", 37.71105, 127.00186, "poi"),  # 송추폭포분기점 (카카오맵)
    ("Songchu Falls", 37.70775, 127.00492, "poi"),  # 송추폭포 (카카오맵)
    ("Yeoseongbong", 37.70223, 126.99280, "peak"),  # 여성봉 504 (OSM land peak · 카카오맵)
    ("Hoeryong Visitor Center", 37.72323, 127.03610, "poi"),  # 회룡탐방지원센터
    ("Hoeryongsa", 37.72007, 127.02743, "poi"),  # 회룡사
    ("Sapae Ridge", 37.71491, 127.01475, "pass"),  # 사패능선 (회룡골재)
    ("Sapaesan", 37.72237, 127.01044, "peak"),  # 사패산 551 (land peak; 공식 552)
    ("Dobong Visitor Center", 37.68599, 127.03613, "poi"),  # 도봉산탐방지원센터 (places)
    ("Dobong Seowon", 37.68821, 127.02919, "poi"),  # 도봉서원
    ("Dobong Shelter", 37.69355, 127.02232, "hut"),  # 도봉대피소
    ("Madang Rock", 37.69415, 127.01711, "poi"),  # 도봉산 마당바위
    ("Sinseondae", 37.69866, 127.01506, "peak"),  # 도봉산 신선대 726
    # --- 봉우리 (land natural=peak) ---
    ("Insubong", 37.66022, 126.98018, "peak"),  # 인수봉 811
    ("Mangyeongdae", 37.65626, 126.97975, "peak"),  # 만경대 801
    ("Nojeokbong", 37.65341, 126.97732, "peak"),  # 노적봉 718
    ("Yeongbong", 37.66373, 126.98803, "peak"),  # 영봉 597
    ("Yeomchobong", 37.65902, 126.97250, "peak"),  # 염초봉 662
    ("Wonhyobong", 37.65755, 126.96481, "peak"),  # 원효봉 510
    ("Uisangbong", 37.64817, 126.96057, "peak"),  # 의상봉 502
    ("Munsubong", 37.63243, 126.97163, "peak"),  # 문수봉 728
    ("Bohyeonbong", 37.62858, 126.97422, "peak"),  # 보현봉 722
    ("Bibong", 37.62561, 126.95625, "peak"),  # 비봉 560
    ("Jaunbong", 37.69881, 127.01555, "peak"),  # 도봉산 자운봉 740
    ("Seoninbong", 37.69771, 127.01686, "peak"),  # 선인봉 693
    ("Obongsan", 37.69677, 127.00131, "peak"),  # 오봉 666
]
# 30 m DEM 이 화강암 암봉을 뭉갬 → 공식 고도로 원뿔꼴 들어 올림 (이름, lat, lon, 고도, 반지름 m)
SPIRES = [
    ("Baegundae", 37.65863, 126.97800, 836, 110),
    ("Insubong", 37.66022, 126.98018, 810, 120),
    ("Mangyeongdae", 37.65626, 126.97975, 799, 90),
    ("Jaunbong", 37.69881, 127.01555, 740, 90),
    ("Seoninbong", 37.69771, 127.01686, 708, 80),
]

P = {n: (la, lo) for n, la, lo, _k in LANDMARKS}


def W(*names):
    return [(n, *P[n]) for n in names]


COURSES = {
    # 백운대 코스 (국립공원공단 대표 탐방로): 백운대탐방지원센터 → 하루재 → 백운산장(백운대피소) → 백운봉암문(위문) → 백운대
    "baegundae": (W("Baegundae Visitor Center", "Harujae", "Baegun Hut", "Wimun", "Baegundae"), "oneway", "wpen"),
    # 우이동 코스: 우이분소 → 도선사 길 → 백운대탐방지원센터 → (위와 같음)
    "uidong": (W("Ui Ranger Station", "Baegundae Visitor Center", "Harujae", "Baegun Hut", "Wimun", "Baegundae"), "oneway", "wpen"),
    # 하산: 백운대 → 위문 → (만경대 아래 성곽길) → 용암문 → 용암문~도선사 길 → 도선사
    # v2.44: 북한산성 (서쪽 고전 코스) · 비봉 (구기동) · 송추계곡 → 오봉 · 사패산 (회룡) · 도봉산 신선대
    "bukhansanseong": (W("Bukhansanseong Visitor Center", "Daeseomun", "Yaksuam Rest", "Wimun", "Baegundae"), "oneway", "wpen"),
    "bibong": (W("Gugi Visitor Center", "Seunggasa", "Samo Rock", "Bibong"), "oneway", "wpen"),
    "songchu": (W("Songchu Parking", "Obong Visitor Center", "Songchu Falls Junction", "Songchu Falls", "Obongsan"), "oneway", "wpen"),
    "yeoseongbong": (W("Songchu Parking", "Obong Visitor Center", "Yeoseongbong", "Obongsan"), "oneway", "wpen"),
    "sapaesan": (W("Hoeryong Visitor Center", "Hoeryongsa", "Sapae Ridge", "Sapaesan"), "oneway", "wpen"),
    "sinseondae": (W("Dobong Visitor Center", "Dobong Seowon", "Dobong Shelter", "Madang Rock", "Sinseondae"), "oneway", "wpen"),
    "yongammun": (W("Baegundae", "Wimun", "Yongammun", "Doseonsa", "Baegundae Visitor Center"), "oneway", "wpen"),
}
COURSE_NAMES = {
    "bukhansanseong": "Bukhansanseong Visitor Center - Daeseomun - Wimun - Baegundae",
    "bibong": "Gugi Visitor Center - Seunggasa - Samo Rock - Bibong",
    "songchu": "Songchu Parking - Songchu Valley - Songchu Falls - Obong",
    "yeoseongbong": "Songchu Parking - Yeoseongbong - Obong",
    "sapaesan": "Hoeryong Visitor Center - Hoeryongsa - Sapae Ridge - Sapaesan",
    "sinseondae": "Dobong Visitor Center - Dobong Seowon - Madang Rock - Sinseondae",
    "baegundae": "Bukhansan Baegundae: Baegundae Visitor Center - Harujae - Baegun Hut - Wimun - Baegundae",
    "yongammun": "Bukhansan descent: Baegundae - Wimun - Yongammun - Doseonsa",
    "uidong": "Bukhansan Baegundae from Ui-dong: Ui Ranger Station - Doseonsa - Harujae - Baegundae",
}
MAIN_COURSE = "baegundae"
# 쇠난간(화강암 슬랩) = 이 두 체크포인트 사이 (어느 방향이든). build_korea.py
CABLE = ("Wimun", "Baegundae")
RIVER_CPS = []
# 경로 탐색에서 뺄 길 (OSM 이름): 비법정 탐방로·암벽 릿지·바윗길 — 화면에서는 '비법정 탐방로'로 따로 표시
EXCLUDE_TRAILS = ("비법정", "릿지", "여우굴", "밴드", "슬랩", "크랙", "암장")
# 2023-10-29 02:2x UTC (단풍 절정 무렵), 타일 구름 0.2% — tools/find_sentinel.py 로 고름
SENTINEL = [
    dict(scene="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/CG/2023/10/S2A_52SCG_20231029_0_L2A/", sun_az=165.40, sun_el=38.04, epsg="EPSG:32652"),
]
# 북한산은 OSM 숲 다각형이 빈 곳이 많음 → 수목한계(정상 836 m 라 사실상 없음, 900) 아래 식생 지수 0.45 이상을 숲으로
FOREST_NDVI = (0.45, 900)
