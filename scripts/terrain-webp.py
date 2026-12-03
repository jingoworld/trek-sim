#!/usr/bin/env python3
"""지형 데이터 PNG → 무손실 WebP (v2.33).

public/terrain/<지역>/*.png 옆에 같은 이름의 .webp 를 만든다. 높이·길·식생 '데이터' 그림이라
반드시 무손실(lossless) + exact(투명 화소의 RGB 도 보존)로 저장하고, 다시 읽어 화소가 1 비트도
다르지 않은지 검사한다. 하나라도 다르면 .webp 를 지우고 PNG 를 그대로 쓴다.
사용: python3 scripts/terrain-webp.py   (PNG 를 바꾼 뒤 다시 실행)
"""
import glob
import os
import sys

from PIL import Image

total_png = total_webp = 0
bad = []
for png in sorted(glob.glob("public/terrain/*/*.png")):
    webp = png[:-4] + ".webp"
    im = Image.open(png)
    im.load()
    im.save(webp, "WEBP", lossless=True, quality=100, method=6, exact=True)
    back = Image.open(webp)
    back.load()
    if back.convert(im.mode).tobytes() != im.tobytes():
        os.remove(webp)
        bad.append(png)
        continue
    a, b = os.path.getsize(png), os.path.getsize(webp)
    if b >= a:  # 오히려 커지면 PNG 유지
        os.remove(webp)
        continue
    total_png += a
    total_webp += b
    print(f"{png}: {a/1e6:.2f} MB -> {b/1e6:.2f} MB ({b/a*100:.0f}%)")
print(f"합계 {total_png/1e6:.1f} MB -> {total_webp/1e6:.1f} MB")
if bad:
    print("화소 불일치(PNG 유지):", *bad, sep="\n  ")
    sys.exit(1)
