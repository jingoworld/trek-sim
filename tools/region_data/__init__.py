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
