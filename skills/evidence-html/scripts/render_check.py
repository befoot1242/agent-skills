#!/usr/bin/env python3
"""根拠集HTMLをヘッドレスブラウザで開き、指定アンカーのスクリーンショットを撮る。

使い方: python3 render_check.py <out.html> <出力フォルダ> [アンカー ...]
  例:   python3 render_check.py out.html shots top ev-E1-1 ev-E6-2

ブラウザは Playwright の chromium、なければ /usr/bin/google-chrome を使う。
コンソールエラーと読み込み失敗も表示する。撮った画像は Read で目視確認する。
"""
import os
import sys
from playwright.sync_api import sync_playwright

src, out, *anchors = sys.argv[1:]
anchors = anchors or ["top"]
os.makedirs(out, exist_ok=True)
with sync_playwright() as p:
    try:
        b = p.chromium.launch()
    except Exception:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    pg = b.new_page(viewport={"width": 1280, "height": 900})
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("requestfailed", lambda r: errs.append("FAIL " + r.url[:80]))
    url = "file://" + os.path.abspath(src)
    for a in anchors:
        pg.goto(f"{url}#{a}")
        pg.wait_for_timeout(300)
        path = os.path.join(out, f"{a}.png")
        pg.screenshot(path=path, full_page=(a == "top" and len(anchors) == 1))
        print("saved", path)
    print("errors:", errs)
    b.close()
