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
    # ---------------- 네팔 에베레스트 쿰부: 루클라 ~ 에베레스트 베이스캠프·칼라파타르 ----------------
    "everest": dict(
        origin=(27.80417, 86.7098, "Namche Bazaar"),
        # 루클라(남) ~ 고락셉·EBC·칼라파타르(북), 남체(서) ~ 에베레스트·로체 정상(동): 약 28×42 km
        near=dict(lat=(27.655, 28.035), lon=(86.67, 86.95), cell=25.0),
        # 원경: 초오유(서북), 마칼루(동), 참랑·메라(남동)
        far=dict(lat=(27.40, 28.30), lon=(86.35, 87.25), n=640),
        bbox=(86.66, 27.65, 86.96, 28.04),
        sentinel=None,  # region_data/everest.py 의 SENTINEL
    ),
}
