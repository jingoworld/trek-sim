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
    # ---------------- 스위스 발레: 워커스 오트 루트 (샤모니 → 체르마트) ----------------
    "hauteroute": dict(
        # 원점: 피뉴 다롤라 정상 부근(지도 가운데), 이름은 표시용
        origin=(45.99671, 7.46143, "Pigne d'Arolla"),
        # 샤모니·몽블랑(서) ~ 장크트니클라우스·그레헨(동), 몽블랑(남) ~ 아우크스트보르트 패스(북): 약 80×48 km
        near=dict(lat=(45.82, 46.255), lon=(6.83, 7.87), cell=30.0),
        far=dict(lat=(45.50, 46.60), lon=(6.40, 8.30), n=640),
        bbox=(6.82, 45.81, 7.88, 46.27),
        sentinel=None,  # region_data/hauteroute.py 의 SENTINEL
    ),
}
