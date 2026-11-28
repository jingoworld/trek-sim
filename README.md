# 진고월드 · Jin Go World

두 발로 떠나는 세계 명산 트레킹. 실제 지형으로 재현한 트레킹 코스를 웹에서 걷는 게임입니다.

## 모바일 조작 (원신 방식)
- 화면 왼쪽: 짚은 자리에 떠오르는 조이스틱 (살짝 = 천천히, 끝까지 = 보통 속도)
- 화면 오른쪽 드래그: 시점 회전 · 두 손가락: 확대·축소
- 오른쪽 아래 둥근 버튼: 달리기(누르는 동안), 자동 걷기
- 가로 화면 권장, 브라우저 확대·텍스트 선택·길게 누르기 메뉴 차단

## 화질 (`src/lookdev/quality.ts`)
휴대폰·태블릿은 자동으로 '가볍게', PC는 '보통'. 메뉴의 '화질' 버튼으로 바꿀 수 있고 브라우저에 기억됨.

| 항목 | 보통 | 가볍게 |
|---|---|---|
| 지형 격자 | 10 m (근경 삼각형 약 100만) | 20 m (1/4) |
| 렌더링 해상도 | 기기 배율 최대 2 | 1 (프레임 저하 시 0.7까지 자동) |
| 그림자 맵 | 4096 | 2048 |
| 후처리(외곽선·비네트·MSAA) | 켬 | 끔 (기본 안티앨리어싱) |
| 셰이더 노이즈 | 4겹 | 2겹 |
| 바위 | 7,000 | 2,500 |

공통: 그림자는 해가 움직일 때만 다시 그림(정적 장면), 프레임이 떨어지면 해상도 자동 조절(PerformanceMonitor).

## 지면 뚫림 방지
- 카메라를 반지름 0.6 m 구로 보고 주변 지면(0.8 m 반경 최고점) 위에 유지, 근평면 0.3 m
- 지면을 양면으로 그려 혹시 카메라가 내려가도 투명하게 뚫려 보이지 않음
- 뒤쪽 오르막에 가리면 먼저 카메라를 들어 올리고(최대 +30°), 그래도 가리면 당김
- 카메라가 1.8 m보다 가까우면 캐릭터 숨김, 자유 시점도 지면 + 3 m 아래로 못 내려감

# 트레치메 디 라바레도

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
  - 3인칭 카메라 `followCamera.ts` (원신 PC 조작감 모티브)
    - 화면 클릭 → 포인터 잠금, 마우스 이동으로 시점 회전. Alt·Esc로 커서 표시. 잠금이 막힌 환경은 드래그로 회전
    - 휠 줌 2.5~16 m, 위아래 −35°~70°, 올려다보면 카메라가 지면에 닿으며 다가옴
    - 움직이는 중 마우스를 잠시 안 쓰면 좌우로만 완만히 진행 방향 뒤로(상하는 그대로), C 키로 즉시 뒤로
    - 지형·건물 가림 처리, 너무 가까우면 캐릭터 숨김. 걷기 중에는 OrbitControls를 끄고 이 카메라가 전담
- `src/lookdev/RouteMarkers.tsx`: 코스 흙길(지면 리본), 머리 위 초록 화살표 이정표(앞쪽 300 m), 체크포인트 안내판
- `src/lookdev/Character.tsx`: 로우폴리 트레커 캐릭터 (걷기 애니메이션)
- `src/lookdev/guideNotes.ts`: 체크포인트 가이드 노트 (직접 수정 가능)
- `src/lookdev/CoursePanel.tsx`: 코스 정보와 고도 단면
- `src/lookdev/materials.ts`: 툰 셰이딩 지형(경사·고도별 색, 지층, 물자국), 높이 안개, 하늘·구름 셰이더
- `src/lookdev/OutlineEffect.ts`: 능선 외곽선 후처리
- `src/lookdev/presets.ts`: 시간대 프리셋 (아침 / 한낮 / 엔로사디라)
- `src/lookdev/Scene.tsx`: 지형, 바위, 빛, 카메라 시점, 지명 라벨

## 첫 화면: 지구본 (`src/globe/`)
- `GlobeScreen.tsx`: Cairn풍 지구본(셀 셰이딩·대기 테두리·별), 트레킹 지역 핀, 지역 카드, 입장 시 줌인 전환
- `regions.ts`: 지역 10곳 (지금 입장 가능: 돌로미티). 지역 추가는 이 파일에
- `tools/build_globe.py`: AWS Terrain Tiles(zoom 3)로 지구본 텍스처 생성 (`public/globe/earth.jpg`)
- 흐름: 지구본 → 돌로미티 → 트레치메 장면 (왼쪽 위 "← 지구본"으로 복귀)

## 레벨·장비 시스템 (`src/game/`)
- `catalog.ts`: 장비 15종(신발·스틱·배낭·재킷·안전장비)과 코스 4개(CAI T·E·EE·EEA). 기획 수치는 이 파일만 고치면 됨
- `profile.ts`: 레벨·경험치·포인트·장비·숙련도·완주 기록, 브라우저(localStorage)에 저장
  - 경험치: 10 m당 1 + 오른 고도 1 m당 1 + 체크포인트 30 + 완주 300 → 트레치메 1회 완주 시 약 레벨 6
  - 포인트: 20 m당 1 + 4 m당 1 + 체크포인트 10 + 완주 100 → 장비 구매
  - 레벨당 보행 속도 +1%(최대 20%), 자동 걷기는 레벨 5부터
  - 장비 숙련도: 장착하고 5 km 걸을 때마다 1단계(최대 5), 단계당 효과 +1%
  - 체력: 달리기(Shift)·급경사 오르막에서 소모, 0이 되면 탈진(속도 70%, 30% 회복까지)
- `GameUI.tsx`: 레벨 배지, 장비 상점, 코스 선택, 획득·레벨업 알림
- 주소 끝에 `?dev`를 붙이면 개발용(자동 걷기 해금, +1000 XP/P, 초기화)

## 데이터 출처
- 지형: Copernicus GLO-30 DEM © ESA
- 길·건물·지명: © OpenStreetMap 기여자 (ODbL), Overture Maps 경유

## 다음 과제
- 캐릭터 커스터마이징, 레벨·장비 시스템
- 남티롤 LiDAR DTM(2.5m)으로 지형 교체 (봉우리 재조형 대신 실측값 사용)
- 근경 풀과 들꽃, 산장 디테일(실제 외관), 등산로 번호(101·105 등) 표시
