#!/usr/bin/env bash
# 정적 단일 페이지 빌드: standalone/dist 에 index.html + app.js + 지형 데이터
set -e
cd "$(dirname "$0")/.."
rm -rf standalone/dist && mkdir -p standalone/dist/terrain standalone/dist/globe
npx esbuild standalone/main.tsx --bundle --minify --format=iife --target=es2020 \
  --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=standalone/dist/app.js
cp standalone/index.html standalone/dist/
cp src/app/globals.css standalone/dist/
cp public/terrain/*.png public/terrain/*.jpg public/terrain/*.json standalone/dist/terrain/
cp public/globe/* standalone/dist/globe/
ls -la standalone/dist standalone/dist/terrain
