#!/usr/bin/env python3
"""根拠集HTML（単一ファイル）の機械チェック。

使い方: python3 check_evidence.py <out.html>

確認すること:
  - ページ内リンク(href="#...")の飛び先がすべて存在する
  - id の重複がない
  - キャプチャ画像がすべて埋め込み(data URI)で、ローカルの別ファイルを参照していない
    （原稿に含まれる http(s) の画像は警告のみ）
  - 一覧の各ルール行に根拠リンクが1件以上ある
問題があれば終了コード 1 を返す。
"""
import re
import sys
from collections import Counter

html = open(sys.argv[1], encoding="utf-8").read()
ids = re.findall(r'\sid="([^"]+)"', html)
idset = set(ids)
problems = []

dups = [i for i, n in Counter(ids).items() if n > 1]
if dups:
    problems.append(f"id の重複: {dups[:10]}")

anchors = set(re.findall(r'href="#([^"]+)"', html))
broken = sorted(a for a in anchors if a not in idset)
if broken:
    problems.append(f"飛び先のないページ内リンク: {broken[:20]}")

srcs = re.findall(r'<img[^>]+src="([^"]+)"', html)
local = [s for s in srcs if not s.startswith(("data:", "http://", "https://"))]
if local:
    problems.append(f"埋め込まれていないローカル画像（別ファイル参照）: {local[:10]}")
remote = [s for s in srcs if s.startswith(("http://", "https://"))]
if remote:
    print(f"注意: 原稿内の外部画像 {len(remote)} 件はオンライン時のみ表示されます（例: {remote[0][:70]}）")

rows = re.findall(r'<tr id="([^"]+)">(.*?)</tr>', html, re.S)
for rid, body in rows:
    if not re.search(r'href="#ev-', body):
        problems.append(f"{rid} に根拠リンクがありません")

ev = [i for i in ids if i.startswith("ev-")]
print(f"rules: {len(rows)}  evidence blocks: {len(ev)}  in-page links: {len(anchors)}  size: {len(html)//1024}KB")
if problems:
    print("NG")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("OK")
