#!/usr/bin/env bash
# 정적 단일 페이지 빌드: standalone/dist 에 index.html + app.js + 지역별 지형 데이터(terrain/<지역>/)
set -e
cd "$(dirname "$0")/.."
rm -rf standalone/dist && mkdir -p standalone/dist/terrain standalone/dist/globe
npx esbuild standalone/main.tsx --bundle --minify --format=iife --target=es2020 \
  --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=standalone/dist/app.js
cp standalone/index.html standalone/dist/
cp src/app/globals.css standalone/dist/
for d in public/terrain/*/; do
  r=$(basename "$d")
  mkdir -p "standalone/dist/terrain/$r"
  cp "$d"*.png "$d"*.json "standalone/dist/terrain/$r/"  # sat.jpg(위성 사진)는 v2.0 Sable 스타일에서 쓰지 않음
done
cp public/globe/* standalone/dist/globe/
ls -la standalone/dist standalone/dist/terrain/*
