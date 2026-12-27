#!/usr/bin/env python3
"""Checks the single self-contained HTML report built by build.mjs."""
import json
import re
import sys
from pathlib import Path

if len(sys.argv) < 2:
    print("usage: python3 check.py <evidence.config.json>")
    sys.exit(2)

cfg_path = Path(sys.argv[1]).resolve()
cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
base = cfg_path.parent
slug = cfg.get("slug", "evidence-report")
report_file = cfg.get("output", {}).get("report") or f"{slug}-report.html"
html_path = base / report_file

problems = []
if not html_path.exists():
    print("NG")
    print(f" - HTMLがありません: {html_path}")
    sys.exit(1)

html = html_path.read_text(encoding="utf-8")

ids = re.findall(r'\sid="([^"]+)"', html)
dupes = sorted({x for x in ids if ids.count(x) > 1})
if dupes:
    problems.append(f"id重複 {dupes[:20]}")

anchors = set(re.findall(r'href="#([^"]+)"', html))
broken = sorted(x for x in anchors if x and x not in set(ids))
if broken:
    problems.append(f"飛び先のない内部リンク {broken[:20]}")

imgs = re.findall(r'<img[^>]+src="([^"]+)"', html)
external = [x[:60] for x in imgs if not x.startswith("data:")]
if external:
    problems.append(f"埋め込みでない画像参照（単一HTMLになっていない） {external[:10]}")

# 回答パネル: 調査事項への回答と、その根拠（ルールへのリンク）が冒頭にあること
if 'class="answer-text"' not in html:
    problems.append("回答パネルがありません（answer / conclusion を設定して再生成する）")
if 'class="basis"' not in html:
    problems.append("回答の根拠リンクがありません（basis にルール番号を設定して再生成する）")
for no in cfg.get("basis", []):
    if f"rule-{no}" not in ids:
        problems.append(f"basis のルール {no} の飛び先 #rule-{no} がありません")

n_rules = len(cfg["rules"])
n_caps = sum(len(r["evidence"]) for r in cfg["rules"])
shown_rules = html.count('class="rule"')
shown_caps = html.count('class="evidence"')
if shown_rules != n_rules:
    problems.append(f"ルール表示数が設定と不一致: html={shown_rules} config={n_rules}")
if shown_caps != n_caps:
    problems.append(f"根拠表示数が設定と不一致: html={shown_caps} config={n_caps}")

print(f"{html_path.name}: rules={n_rules} captures={n_caps} images={len(imgs)} size={html_path.stat().st_size // 1024}KB")

if problems:
    print("NG")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("OK")
