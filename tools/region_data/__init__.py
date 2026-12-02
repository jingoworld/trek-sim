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
    # ---------------- 키르기스스탄 알라이 · 레닌봉 (파미르 북쪽 자알라이 산맥 + 알라이 산맥) ----------------
    "alai": dict(
        origin=(39.48265, 72.91248, "Lenin Peak Base Camp (Achik-Tash)"),
        # 사리모굴 패스·집틱 패스(알라이 산맥, 북) ~ 사리모굴 마을·알라이 계곡 ~ 툴파르콜·아치크타시 ~ 레닌봉 정상·캠프 1(자알라이 산맥, 남): 약 26×63 km
        near=dict(lat=(39.315, 39.885), lon=(72.70, 73.00), cell=25.0),
        # 원경: 알라이 산맥(북), 자알라이 산맥 동서 끝·코무니즘봉(이스모일 소모니봉, 남서), 키질수강 계곡
        far=dict(lat=(38.85, 40.20), lon=(71.90, 73.60), n=640),
        bbox=(72.69, 39.31, 73.01, 39.89),
        sentinel=None,  # region_data/alai.py 의 SENTINEL
    ),
}
