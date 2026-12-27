#!/usr/bin/env python3
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

if len(sys.argv) < 2:
    print("usage: python3 check.py <evidence.config.json>")
    sys.exit(2)

cfg_path = Path(sys.argv[1]).resolve()
cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
base = cfg_path.parent
slug = cfg.get("slug", "evidence-report")
output = cfg.get("output", {})
html_files = []
report_file = output.get("report") or f"{slug}-report.html"
if (base / report_file).exists():
    html_files.append(base / report_file)
inline_file = output.get("inline") or f"{slug}-report-inline.html"
if (base / inline_file).exists():
    html_files.append(base / inline_file)

problems = []
for html_path in html_files:
    if not html_path.exists():
        problems.append(f"HTMLがありません: {html_path}")
        continue
    html = html_path.read_text(encoding="utf-8")
    ids = re.findall(r'\sid="([^"]+)"', html)
    dupes = sorted({x for x in ids if ids.count(x) > 1})
    if dupes:
        problems.append(f"{html_path.name}: id重複 {dupes[:20]}")
    anchors = set(re.findall(r'href="#([^"]+)"', html))
    broken = sorted(x for x in anchors if x and x not in set(ids))
    if broken:
        problems.append(f"{html_path.name}: 飛び先のない内部リンク {broken[:20]}")
    imgs = re.findall(r'<img[^>]+src="([^"]+)"', html)
    missing = [x for x in imgs if not x.startswith(("data:", "http://", "https://")) and not (html_path.parent / x).exists()]
    if missing:
        problems.append(f"{html_path.name}: 読み込めない画像参照 {missing[:10]}")
    if "conclusion" not in html.lower() and "結論" not in html:
        problems.append(f"{html_path.name}: 結論パネルがありません")
    print(f"{html_path.name}: rules={len(cfg['rules'])} captures={sum(len(r['evidence']) for r in cfg['rules'])} images={len(imgs)} size={html_path.stat().st_size//1024}KB")

if problems:
    print("NG")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("OK")
