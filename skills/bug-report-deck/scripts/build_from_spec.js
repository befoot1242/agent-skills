// build_from_spec.js — バグ説明資料を spec.json から生成する（中：9枚構成）
//   NODE_PATH=./node_modules node <skill>/scripts/build_from_spec.js spec.json out.pptx
// 構成: 表紙 / SUM-1 / EVT-1 / CAU-1 or CAU-2 / ROOT-1 / HZ-1 / HZ-2 / HZ-3 / PRV-1
// 省略したキーの章は出力しない。spec の書き方は examples/specs/*.json を参照。
const fs = require("fs");
const path = require("path");
const { createDeck } = require(path.join(__dirname, "deck-kit.js"));

// タイトルが長すぎると2行に折り返す（タグ付きで全角約28字まで）。超えたら警告する
function checkTitles(spec) {
  const w = t => [...String(t)].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.55), 0);
  for (const [k, v] of Object.entries(spec)) if (v && v.title && k !== "theme" && w(v.title) > 28) console.warn(`[build_from_spec] ${k}.title が長い（2行になる可能性）: ${v.title}`);
}
function build(spec, out) {
  checkTitles(spec);
  const D = createDeck(spec.theme || {});
  const T = D.T;
  const KC = { issue: T.issue, warn: T.warn, tobe: T.accent, grey: T.dark, plain: T.dark };

  D.part("表紙");
  D.cover(spec.title, spec.subtitle, spec.meta);

  // SUM-1 障害サマリー
  if (spec.summary) {
    const m = spec.summary;
    D.part("サマリー");
    const s = D.content(m.title, { tag: "SUM-1", lead: m.lead, notes: m.notes });
    const cards = [["事象・影響", "issue", m.event], ["原因", "issue", m.cause], ["真因", "warn", m.root], ["対策", "tobe", m.fix], ["横展開結果", "plain", m.hz]];
    cards.forEach(([h, k, b], i) => {
      const x = 0.6 + i * 2.45;
      D.card(s, x, 1.85, 2.3, 3.4, k);
      D.pill(s, h, x + 0.15, 2.0, 2.0, k === "plain" ? "navy" : k);
      D.text(s, b || "【記入】", x + 0.15, 2.55, 2.0, 2.55, { fontSize: 14 });
    });
    if (m.next) D.text(s, "今後：" + m.next, 0.6, 5.55, 12.1, 0.5, { fontSize: 14, bold: true, color: T.primary });
  }

  // EVT-1 事象・影響
  if (spec.event) {
    const e = spec.event;
    D.part("事象");
    const s = D.content(e.title, { tag: "EVT-1", lead: e.lead, notes: e.notes });
    D.card(s, 0.6, 1.75, 7.4, 4.9);
    let y = 1.95;
    e.blocks.forEach(([h, items]) => {
      D.text(s, h, 0.85, y, 7.0, 0.35, { fontSize: 14, bold: true, color: T.issue });
      const hh = 0.38 * items.length + 0.1;
      D.bullets(s, items, 0.85, y + 0.38, 6.9, hh, { fontSize: 13 });
      y += 0.5 + hh + 0.15;
    });
    e.stats.forEach(([label, value, sub], i) => {
      const yy = 1.75 + i * 1.7;
      D.card(s, 8.35, yy, 4.35, 1.5, "issue");
      D.text(s, label, 8.55, yy + 0.12, 4.0, 0.35, { fontSize: 13, bold: true, color: T.muted });
      D.text(s, value, 8.55, yy + 0.45, 4.0, 0.6, { fontSize: 28, bold: true, color: T.issue, valign: "middle" });
      if (sub) D.text(s, sub, 8.55, yy + 1.07, 4.0, 0.3, { fontSize: 11, color: T.muted });
    });
  }

  // CAU-1（flow）/ CAU-2（code）原因
  if (spec.cause) {
    const c = spec.cause;
    D.part("原因");
    const s = D.content(c.title, { tag: c.code ? "CAU-2" : "CAU-1", lead: c.lead, notes: c.notes });
    if (c.code) {
      let y = 1.45;
      c.code.forEach(blk => {
        D.code(s, blk.lines, 0.6, y, 7.3, { title: blk.file, rowH: 0.34 });
        y += 0.34 * (blk.lines.length + 1) + 0.25;
      });
      c.points.forEach(([h, b, k], i) => {
        const yy = 1.45 + i * 1.75;
        D.card(s, 8.2, yy, 4.5, 1.55, k);
        D.text(s, h, 8.4, yy + 0.12, 4.1, 0.35, { fontSize: 14, bold: true, color: KC[k] });
        D.text(s, b, 8.4, yy + 0.5, 4.1, 0.98, { fontSize: 13 });
      });
    } else {
      const n = c.flow.length, gap = 0.45, w = (12.1 - gap * (n - 1)) / n;
      c.flow.forEach(([t, k, mk], i) => {
        const x = 0.6 + i * (w + gap);
        D.flowBox(s, t, x, 1.9, w, 1.25, k || "normal");
        if (i < n - 1) D.line(s, x + w + 0.04, 2.52, gap - 0.08, 0);
        if (mk) D.marker(s, mk, x + w - 0.25, 1.72, k === "tobe" ? "tobe" : "issue");
      });
      c.points.forEach(([h, b, k], i) => {
        const x = 0.6 + i * 4.1;
        D.card(s, x, 3.75, 3.85, 2.75, k);
        D.text(s, h, x + 0.2, 3.9, 3.45, 0.4, { fontSize: 15, bold: true, color: KC[k] });
        D.text(s, b, x + 0.2, 4.35, 3.45, 2.0, { fontSize: 13 });
      });
    }
  }

  // ROOT-1 なぜなぜ（作り込み／流出）
  if (spec.root) {
    const r = spec.root;
    D.part("真因");
    const s = D.content(r.title, { tag: "ROOT-1", notes: r.notes });
    [["作り込み原因", 0.6, r.make], ["流出原因", 6.9, r.leak]].forEach(([label, x, b]) => {
      D.pill(s, label, x, 1.3, 2.4, "warn");
      b.whys.forEach((t, i) => {
        const y = 1.85 + i * 1.05;
        D.card(s, x, y, 5.8, 0.8);
        D.text(s, `なぜ${i + 1}`, x + 0.15, y + 0.08, 0.9, 0.64, { fontSize: 12, bold: true, color: T.warn, valign: "middle" });
        D.text(s, t, x + 1.05, y + 0.08, 4.6, 0.64, { fontSize: 13, valign: "middle" });
        D.line(s, x + 2.9, y + 0.8, 0, 0.25, { arrow: false });
      });
      const y = 1.85 + b.whys.length * 1.05;
      D.card(s, x, y, 5.8, 1.05, "warn");
      D.text(s, [{ text: "真因  ", options: { color: T.warn } }, { text: b.root }], x + 0.15, y + 0.08, 5.5, 0.9, { fontSize: 14, bold: true, valign: "middle" });
    });
  }

  // HZ-1 横展開観点
  if (spec.hzView) {
    const h = spec.hzView;
    D.part("横展開");
    const s = D.content(h.title, { tag: "HZ-1", lead: h.lead, notes: h.notes });
    D.table(s, ["起点", "観点", "調べ方", "対象範囲"], h.rows.map(([o, ...r]) => [{ t: o, k: o === "原因" ? "del" : "chg" }, ...r]),
      { x: 0.6, y: h.lead ? 1.75 : 1.45, w: 12.1, colW: [1.0, 3.6, 4.6, 2.9], rowH: 0.75 });
  }

  // HZ-2 絞り込み数値
  if (spec.hzResult) {
    const h = spec.hzResult;
    if (!spec.hzView) D.part("横展開");
    const s = D.content(h.title, { tag: "HZ-2", lead: h.lead, notes: h.notes });
    const rows = h.groups.length, rh = Math.min(1.6, 4.9 / rows);
    h.groups.forEach(([name, cells], r) => {
      const y = 1.85 + r * rh;
      D.text(s, name, 0.6, y, 2.2, rh - 0.4, { fontSize: 15, bold: true, valign: "middle" });
      cells.forEach(([lab, n, k = "grey", arrow], i) => {
        const x = 2.9 + i * 2.5;
        if (arrow && i > 0) D.arrow(s, x - 0.38, y + (rh - 0.4) / 2 - 0.18, 0.34, 0.36, "asis");
        D.card(s, x, y, 2.1, rh - 0.4, k);
        D.text(s, lab, x + 0.15, y + 0.08, 1.85, 0.3, { fontSize: 12, color: T.muted });
        D.text(s, String(n), x + 0.15, y + 0.38, 1.85, rh - 0.85, { fontSize: 26, bold: true, color: KC[k], valign: "middle" });
      });
    });
    if (h.note) D.text(s, h.note, 0.6, 6.55, 12.1, 0.35, { fontSize: 12, color: T.muted });
  }

  // HZ-3 結果一覧
  if (spec.hzList) {
    const h = spec.hzList;
    const s = D.content(h.title, { tag: "HZ-3", lead: h.lead, notes: h.notes });
    const J = { "要修正": "del", "要確認": "chg", "対応済": "add" };
    D.table(s, ["No", "観点", "箇所", "判定", "対応", "期限"], h.rows.map((r, i) => [String(i + 1), r[0], r[1], { t: r[2], k: J[r[2]] || "" }, r[3], r[4]]),
      { x: 0.6, y: 1.75, w: 12.1, colW: [0.6, 1.9, 3.3, 1.1, 4.0, 1.2], rowH: 0.58 });
  }

  // PRV-1 再発防止
  if (spec.prevent) {
    const p = spec.prevent;
    D.part("再発防止");
    const s = D.content(p.title, { tag: "PRV-1", notes: p.notes });
    p.cols.forEach(([h, n, items, due, chk], i) => {
      const x = 0.6 + i * 4.1;
      D.card(s, x, 1.4, 3.85, 4.1);
      D.pill(s, h, x + 0.2, 1.6, 2.2, "tobe"); D.marker(s, n, x + 3.3, 1.6, "warn");
      D.bullets(s, items, x + 0.2, 2.2, 3.45, 1.85, { fontSize: 14 });
      D.text(s, [{ text: "期限  ", options: { bold: true, color: T.muted } }, { text: due, options: { breakLine: true } }, { text: "効果の確認  ", options: { bold: true, color: T.muted } }, { text: chk }], x + 0.2, 4.15, 3.45, 1.2, { fontSize: 13 });
    });
    D.text(s, "右上の番号は真因との対応（1：作り込み原因、2：流出原因）", 0.6, 5.7, 10, 0.3, { fontSize: 11, color: T.muted });
  }
  return D.save(out);
}

if (require.main === module) {
  const [, , specFile, out] = process.argv;
  if (!specFile) { console.error("usage: node build_from_spec.js spec.json out.pptx"); process.exit(1); }
  const spec = JSON.parse(fs.readFileSync(specFile, "utf8"));
  build(spec, out || specFile.replace(/\.json$/, ".pptx")).then(f => console.log("saved", f));
}
module.exports = { build };
