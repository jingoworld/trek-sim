# 트레킹 시뮬레이션: 트레치메 디 라바레도 룩 개발

Cairn풍(셀 셰이딩) 풍경 룩 개발 장면입니다. Next.js + React Three Fiber로 만들었습니다.

## 실행
```bash
npm install
npm run dev   # http://localhost:3000
```

## 정적 단일 페이지 빌드
Next.js 없이 어디에나 올릴 수 있는 정적 파일을 만듭니다.
```bash
npm run build:standalone   # → standalone/dist/
```

## 구조
- `tools/build_terrain.py`: 지형 생성 스크립트 (Copernicus GLO-30 DEM → `public/terrain/near.png`, `far.png`)
  - 높이는 무손실 PNG에 16비트로 저장 (R·G 채널, 0.1m 단위)
  - 30m 위성 DEM은 수직 암탑을 표현하지 못해서, 세 봉우리는 실제 정상 고도(2,999 / 2,973 / 2,857m)로 재조형
  - 실행: `python3 tools/build_terrain.py Copernicus_DSM_COG_10_N46_00_E012_00_DEM.tif`
- `tools/fetch_overture.py`: Overture Maps(OpenStreetMap 기반, AWS 공개 버킷)에서 길·건물·봉우리·호수 추출
  - 실행: `AWS_CA_BUNDLE=... python3 tools/fetch_overture.py <출력폴더> 2026-11-18.0`
- `tools/build_features.py`: 길 래스터(`trails.png`), 일주 코스 경로·고도 단면·통계, 산장 직사각형(`features.json`)
  - 일주 코스는 체크포인트 사이 최단 경로 탐색 (아우론초 → 라바레도 → 포르첼라 라바레도 → 로카텔리 → 랑알름 → 콜 디 메초 → 아우론초)
  - 누적 상승은 5m 히스테리시스, 표준 시간은 DIN 33466
- `src/lookdev/Huts.tsx`: OSM 건물 외곽선으로 만든 산장 3D 모델
- `src/lookdev/Walker.tsx`, `walk.ts`: 코스 걷기
  - 직접 조종: W A S D(카메라 기준) · Shift 빠르게 · 마우스 드래그로 둘러보기
  - 보행 속도: Tobler 등산 함수 × 0.85 (평지 약 4.3 km/h, 최저 1.2 km/h), 게임 속도 1~60배
  - 자동 걷기는 게임의 '자동' 기능 (`store.ts`의 `AUTO_UNLOCK_LEVEL`, 레벨 시스템 전까지 `DEV_UNLOCK_ALL`로 개방)
  - 풍경 위주 3인칭 카메라 `followCamera.ts` (다른 게임 관례 적용)
    - 걷는 방향 뒤로 천천히 회전, 옆걸음은 완만한 궤도, 카메라 쪽으로 걸으면 회전 안 함 (젤다 BotW, 원신)
    - 마우스 조작 1.2초 뒤 자동 추적이 1초에 걸쳐 서서히 복귀, C 키로 즉시 뒤로
    - 진행 방향 앞당김(Journey), 경사에 따라 위·아래 보기, 달리기 때 뒤로 빠지고 시야각 확대(Horizon)
    - 지형이 가리면 먼저 카메라를 올리고, 그래도 가리면 당김(최소 4 m). 캐릭터·카메라 건물 충돌
- `src/lookdev/RouteMarkers.tsx`: 코스 흙길(지면 리본), 머리 위 초록 화살표 이정표(앞쪽 300 m), 체크포인트 안내판
- `src/lookdev/Character.tsx`: 로우폴리 트레커 캐릭터 (걷기 애니메이션)
- `src/lookdev/guideNotes.ts`: 체크포인트 가이드 노트 (직접 수정 가능)
- `src/lookdev/CoursePanel.tsx`: 코스 정보와 고도 단면
- `src/lookdev/materials.ts`: 툰 셰이딩 지형(경사·고도별 색, 지층, 물자국), 높이 안개, 하늘·구름 셰이더
- `src/lookdev/OutlineEffect.ts`: 능선 외곽선 후처리
- `src/lookdev/presets.ts`: 시간대 프리셋 (아침 / 한낮 / 엔로사디라)
- `src/lookdev/Scene.tsx`: 지형, 바위, 빛, 카메라 시점, 지명 라벨

## 데이터 출처
- 지형: Copernicus GLO-30 DEM © ESA
- 길·건물·지명: © OpenStreetMap 기여자 (ODbL), Overture Maps 경유

## 다음 과제
- 캐릭터 커스터마이징, 레벨·장비 시스템
- 남티롤 LiDAR DTM(2.5m)으로 지형 교체 (봉우리 재조형 대신 실측값 사용)
- 근경 풀과 들꽃, 산장 디테일(실제 외관), 등산로 번호(101·105 등) 표시
