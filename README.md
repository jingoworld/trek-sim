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
- `src/lookdev/materials.ts`: 툰 셰이딩 지형(경사·고도별 색, 지층, 물자국), 높이 안개, 하늘·구름 셰이더
- `src/lookdev/OutlineEffect.ts`: 능선 외곽선 후처리
- `src/lookdev/presets.ts`: 시간대 프리셋 (아침 / 한낮 / 엔로사디라)
- `src/lookdev/Scene.tsx`: 지형, 바위, 빛, 카메라 시점, 지명 라벨

## 다음 과제
- 남티롤 LiDAR DTM(2.5m)으로 지형 교체 (봉우리 재조형 대신 실측값 사용)
- OSM 등산로 데이터로 트레일과 산장 위치 확정
- 근경 풀과 들꽃, 산장 3D 모델
