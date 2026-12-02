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
    # ---------------- 페루 잉카 트레일 (쿠스코 지방, 마추픽추 역사 보호구역) ----------------
    "inca": dict(
        origin=(-13.24302, -72.48400, "Warmiwañusca / Dead Woman's Pass"),
        # 철도 Km 82 피스카쿠초(동) ~ 마추픽추·아과스칼리엔테스(서북), 와르미와뉴스카·파카이마요(남): 약 22×20 km
        near=dict(lat=(-13.32, -13.14), lon=(-72.57, -72.37), cell=12.5),
        # 원경: 살칸타이(남서)·우만타이, 베로니카(동), 우루밤바 골짜기 아래쪽(북서)
        far=dict(lat=(-13.62, -12.88), lon=(-72.86, -72.08), n=640),
        bbox=(-72.58, -13.33, -72.36, -13.13),
        sentinel=None,  # region_data/inca.py 의 SENTINEL
    ),
}
