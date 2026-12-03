#!/usr/bin/env bash
# 정적 단일 페이지 빌드: standalone/dist 에 index.html + app.js + 지역별 지형 데이터(terrain/<지역>/)
set -e
cd "$(dirname "$0")/.."
rm -rf standalone/dist && mkdir -p standalone/dist/terrain standalone/dist/globe
npx esbuild standalone/main.tsx --bundle --minify --format=iife --target=es2020 \
  --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=standalone/dist/app.js
cp standalone/index.html standalone/dist/
cp standalone/_headers standalone/404.html standalone/manifest.webmanifest standalone/dist/  # Cloudflare Pages: 캐시 헤더 · 없는 파일은 404 · 홈 화면 앱 (v2.38)
cp -r standalone/icons standalone/dist/
cp src/app/globals.css standalone/dist/
for d in public/terrain/*/; do
  r=$(basename "$d")
  mkdir -p "standalone/dist/terrain/$r"
  cp "$d"*.json "standalone/dist/terrain/$r/"
  # 데이터 그림: 무손실 WebP 가 있으면 그것만, 없으면 PNG (v2.33, scripts/terrain-webp.py)
  for f in "$d"*.png; do
    w="${f%.png}.webp"
    if [ -f "$w" ]; then cp "$w" "standalone/dist/terrain/$r/"; else cp "$f" "standalone/dist/terrain/$r/"; fi
  done
  [ -f "$d"sat.jpg ] && cp "$d"sat.jpg "standalone/dist/terrain/$r/"  # 위성 사진: 실사 스타일 (v2.11)
  if [ -d "$d"aerial ]; then cp -r "$d"aerial "standalone/dist/terrain/$r/"; fi  # 코스 둘레 항공사진 묶음: 실사 (v2.28)
done
cp public/globe/* standalone/dist/globe/
cp public/terrain/manifest.json standalone/dist/terrain/  # 지역별 입장 데이터 목록·크기 (v2.38 다운로드 게이지)
ls -la standalone/dist standalone/dist/terrain/*
