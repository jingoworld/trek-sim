"""
새 지역 정의 (v2.13~). tools/regions.py 가 REGIONS_EXTRA 를 합친다.
각 지역의 지명·첨봉·코스는 같은 폴더의 <id>.py (LANDMARKS, SPIRES, COURSES, COURSE_NAMES, MAIN_COURSE, RIVER_CPS).
near.cell 은 큰 지도면 25 m (Copernicus 원본 30 m 라 잃는 것 거의 없음), far.n 은 원경 격자 수.
"""

REGIONS_EXTRA = {
    # ---------------- 뉴질랜드 피오르드랜드: 밀포드 트랙 + 루트번 트랙 ----------------
    "fiordland": dict(
        origin=(-44.80194, 167.76611, "Omanui / McKinnon Pass"),
        # 밀포드 트랙(글레이드 워프 ~ 샌드플라이 포인트) + 루트번 트랙(루트번 셸터 ~ 더 디바이드): 약 48×38 km
        near=dict(lat=(-44.965, -44.615), lon=(167.69, 168.32), cell=25.0),
        far=dict(lat=(-45.25, -44.35), lon=(167.30, 168.75), n=640),
        bbox=(167.68, -44.97, 168.33, -44.60),
        sentinel=None,  # region_data/fiordland.py 의 SENTINEL
    ),
    # ---------------- 네팔 안나푸르나: 푼힐 + 안나푸르나 베이스캠프(ABC) ----------------
    "annapurna": dict(
        origin=(28.53051, 83.87842, "Annapurna Base Camp"),
        # 나야풀·비레탄티(남) ~ 고레파니·푼힐(서) ~ 간드룩·촘롱 ~ ABC(북), 성역 둘레 안나푸르나 1봉·마차푸차레까지: 약 30×35 km
        near=dict(lat=(28.290, 28.615), lon=(83.665, 83.975), cell=15.0),
        # 원경: 다울라기리(서북 35 km)·닐기리, 람중 히말(동), 포카라 분지(남)
        far=dict(lat=(28.05, 28.85), lon=(83.30, 84.25), n=640),
        bbox=(83.665, 28.290, 83.975, 28.615),
        sentinel=None,  # region_data/annapurna.py 의 SENTINEL
    ),
}
