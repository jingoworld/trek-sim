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
    # ---------------- 투르 드 몽블랑 (프랑스·이탈리아·스위스) ----------------
    "tmb": dict(
        origin=(45.83262, 6.86517, "Mont Blanc"),
        # TMB 고리 전체 (레 샤퓌 남쪽 ~ 트리앙·보빈 북쪽, 레 콩타민 서쪽 ~ 샹페 동쪽): 약 39×47 km
        near=dict(lat=(45.675, 46.095), lon=(6.665, 7.165), cell=25.0),
        # 원경: 그랑 콩뱅·발레 알프스(동), 바누아즈(남), 아라비스(서)
        far=dict(lat=(45.30, 46.40), lon=(6.25, 7.65), n=640),
        bbox=(6.655, 45.665, 7.175, 46.105),
        sentinel=None,  # region_data/tmb.py 의 SENTINEL
    ),
}
