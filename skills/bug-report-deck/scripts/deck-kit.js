
// deck-kit.js — 仕様変更説明資料用のスライド部品（pptxgenjs）
// 方針: スライドマスター／プレースホルダーは使わない。全要素を白紙スライドに明示的に置く。
// 保存時に Anthropic 公式 pptx スキルの apply_theme.js でテーマ色を書き込み（vendor/ 同梱, Apache-2.0）、
// ZIP内のフォルダ項目を取り除く。
const pptxgen = require("pptxgenjs");
const path = require("path");
const fs = require("fs");

const THEMES = {
  navy:  { name: "標準ネイビー", primary: "2E4A62", dark: "1F2D3A", accent: "0E7C7B", issue: "D1495B", asis: "8A96A3", warn: "E09F3E", bg: "FFFFFF", panel: "EEF2F5", font: "Meiryo UI" },
  blue:  { name: "コーポレートブルー", primary: "1F4E99", dark: "14284B", accent: "1E8C5A", issue: "C8372D", asis: "8C96A0", warn: "D98C1F", bg: "FFFFFF", panel: "EDF2F9", font: "Meiryo UI" },
  mono:  { name: "モノトーン", primary: "333333", dark: "1A1A1A", accent: "2B7A78", issue: "C0392B", asis: "999999", warn: "C9891A", bg: "FFFFFF", panel: "F2F2F2", font: "Meiryo UI" },
  green: { name: "フォレスト", primary: "2C5F2D", dark: "1E3A1F", accent: "2A7FA8", issue: "C2452D", asis: "8E9A8F", warn: "D4A017", bg: "FFFFFF", panel: "EEF3EC", font: "Meiryo UI" },
};

// 白に混ぜて淡色を作る（ratio: 0=元の色, 1=白）
function tint(hex, ratio) {
  const n = parseInt(hex, 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = c => Math.round(c + (255 - c) * ratio).toString(16).padStart(2, "0");
  return (f(r) + f(g) + f(b)).toUpperCase();
}

function createDeck(themeInput = {}) {
  const base = THEMES[themeInput.preset] || THEMES.navy;
  const T = { ...base, ...themeInput };
  T.issueT = tint(T.issue, 0.86); T.accentT = tint(T.accent, 0.87); T.warnT = tint(T.warn, 0.85); T.asisT = tint(T.asis, 0.8);
  T.muted = T.muted || "4A5A68"; T.line = T.line || "C9D1D9";
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  pres.theme = { headFontFace: T.font, bodyFontFace: T.font };
  const W = 13.333, H = 7.5;
  let page = 0, part = null;
  // セクション（PowerPointの左ペインで章ごとに折りたためる）。以降のスライドはこの章に入る
  const add = () => pres.addSlide(part ? { sectionTitle: part } : {});
  const K = { issue: T.issue, tobe: T.accent, asis: T.asis, navy: T.primary, warn: T.warn };
  const FILL = { plain: [T.bg, T.line], issue: [T.issueT, T.issueT], tobe: [T.accentT, T.accentT], grey: [T.panel, T.panel], rec: [T.accentT, T.accent], warn: [T.warnT, T.warnT] };
  const sh = () => ({ type: "outer", color: "1F2D3A", opacity: 0.12, blur: 6, offset: 2, angle: 90 });

  const api = { pres, T, W, H };
  api.text = (s, text, x, y, w, h, o = {}) => s.addText(text, Object.assign({ x, y, w, h, fontFace: T.font, fontSize: 14, color: T.dark, isTextBox: true, margin: 0, valign: "top" }, o));

  api.part = title => { pres.addSection({ title }); part = title; };
  api.cover = (title, sub, meta) => {
    const s = add(); s.background = { color: T.dark };
    api.text(s, title, 0.8, 2.0, 11.7, 1.8, { fontSize: 38, bold: true, color: "FFFFFF", valign: "bottom" });
    if (sub) api.text(s, sub, 0.8, 4.0, 11.7, 0.8, { fontSize: 18, color: tint(T.accent, 0.6) });
    if (meta) api.text(s, meta, 0.8, 6.4, 11.7, 0.5, { fontSize: 13, color: tint(T.asis, 0.4) });
    return s;
  };
  api.section = (title, lead) => {
    const s = add(); s.background = { color: T.primary }; page++;
    api.text(s, title, 0.8, 2.5, 11.7, 1.1, { fontSize: 34, bold: true, color: "FFFFFF", valign: "bottom" });
    if (lead) api.text(s, lead, 0.8, 3.8, 11.7, 1.6, { fontSize: 16, color: tint(T.primary, 0.75) });
    api.text(s, String(page), 12.2, 7.0, 0.7, 0.3, { fontSize: 10, color: tint(T.primary, 0.6), align: "right" });
    return s;
  };
  // 本文スライド。opt: { tag:"UI-2", showTag:true, lead:"…", notes:"…" }
  api.content = (title, opt = {}) => {
    const s = add(); s.background = { color: T.bg }; page++;
    const showTag = opt.tag && opt.showTag !== false;
    api.text(s, title, 0.6, 0.35, showTag ? 9.6 : 12.1, 0.75, { fontSize: 24, bold: true, valign: "middle" });
    if (showTag) {
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 10.55, y: 0.5, w: 2.2, h: 0.44, rectRadius: 0.22, fill: { color: T.panel }, line: { color: T.panel } });
      api.text(s, opt.tag, 10.55, 0.5, 2.2, 0.44, { fontSize: 11, color: T.muted, align: "center", valign: "middle" });
    }
    if (opt.lead) api.text(s, opt.lead, 0.6, 1.12, 12.1, 0.45, { fontSize: 14, color: T.muted, valign: "middle" });
    api.text(s, String(page), 12.2, 7.05, 0.7, 0.3, { fontSize: 10, color: T.muted, align: "right" });
    if (opt.notes) s.addNotes(opt.notes);
    return s;
  };
  // kind: issue / tobe / asis / navy / warn
  api.pill = (s, text, x, y, w, kind = "navy", h = 0.36) => {
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: h / 2, fill: { color: K[kind] }, line: { color: K[kind] } });
    api.text(s, text, x, y, w, h, { fontSize: 12, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
  };
  // kind: plain / issue / tobe / grey / rec(推奨) / warn
  api.card = (s, x, y, w, h, kind = "plain") => {
    const [f, l] = FILL[kind];
    s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: f }, line: { color: l, width: kind === "rec" ? 1.5 : 0.75 }, shadow: kind === "plain" ? sh() : undefined });
  };
  api.marker = (s, n, x, y, kind = "issue", d = 0.34) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: K[kind] }, line: { color: "FFFFFF", width: 1.5 } });
    api.text(s, String(n), x, y, d, d, { fontSize: d > 0.3 ? 13 : 10, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
  };
  api.arrow = (s, x, y, w = 0.45, h = 0.45, kind = "tobe") => s.addShape(pres.shapes.RIGHT_ARROW, { x, y, w, h, fill: { color: K[kind] }, line: { color: K[kind] } });
  // 線・矢印線。o: { color, width, arrow:false, dash:true, flipV:true }
  api.line = (s, x, y, w, h, o = {}) => s.addShape(pres.shapes.LINE, { x, y, w, h, line: { color: o.color || T.asis, width: o.width || 1.5, endArrowType: o.arrow === false ? undefined : "triangle", dashType: o.dash ? "dash" : "solid" }, flipV: !!o.flipV });
  // 点線の枠囲み（画像上の問題箇所など）
  api.frame = (s, x, y, w, h, kind = "issue") => s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { type: "none" }, line: { color: K[kind], width: 2, dashType: "dash" } });
  // フローの箱 kind: normal / issue / tobe / removed
  api.flowBox = (s, text, x, y, w = 1.9, h = 0.8, kind = "normal") => {
    const m = { normal: [T.bg, T.primary, T.dark, "solid"], issue: [T.issueT, T.issue, T.issue, "solid"], tobe: [T.accentT, T.accent, T.accent, "solid"], removed: [T.panel, T.asis, T.asis, "dash"] }[kind];
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: m[0] }, line: { color: m[1], width: 1.25, dashType: m[3] } });
    api.text(s, text, x, y, w, h, { fontSize: 13, bold: true, color: m[2], align: "center", valign: "middle" });
  };
  // 画像。path が null なら【画像：label】の枠を置く。返り値 box は at() でマーカー位置計算に使う
  // alt: 代替テキスト（読み上げ用。省略時は label）
  api.image = (s, file, x, y, w, h, label = "画像", alt) => {
    s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: file ? T.bg : T.panel }, line: { color: T.asis, width: 0.75, dashType: file ? "solid" : "dash" } });
    if (file) s.addImage({ path: file, x, y, w, h, sizing: { type: "contain", w, h }, altText: alt || label, objectName: label });
    else api.text(s, `【画像：${label}】`, x, y, w, h, { fontSize: 14, color: T.muted, align: "center", valign: "middle" });
    return { x, y, w, h };
  };
  // 画像枠内の比率 → スライド座標（contain で余白が出る場合は縦横比から補正すること）
  api.at = (box, rx, ry) => ({ x: box.x + box.w * rx, y: box.y + box.h * ry });
  // 表。head: 文字列 or {t, k:"asis"|"tobe"}。cells: 文字列 or {t, k:"new"|"ng"|"bold"|"add"|"chg"|"del"}
  api.table = (s, head, rows, o) => {
    const hc = { asis: T.asis, tobe: T.accent };
    const Hd = head.map(c => { const t = typeof c === "string" ? c : c.t; const k = typeof c === "string" ? "" : c.k; return { text: t, options: { bold: true, color: "FFFFFF", fill: { color: hc[k] || T.primary }, fontSize: 12, valign: "middle" } }; });
    const KS = { new: { bold: true, fill: { color: T.accentT } }, ng: { fill: { color: T.issueT } }, bold: { bold: true }, add: { bold: true, color: T.accent }, chg: { bold: true, color: T.warn }, del: { bold: true, color: T.issue } };
    const R = rows.map(r => r.map(c => typeof c === "string" ? { text: c, options: { fontSize: 12, valign: "middle" } } : { text: c.t, options: Object.assign({ fontSize: 12, valign: "middle" }, KS[c.k] || {}) }));
    s.addTable([Hd, ...R], Object.assign({ fontFace: T.font, color: T.dark, border: { type: "solid", pt: 0.75, color: T.line }, margin: [0, 0.08, 0, 0.08], rowH: 0.5 }, o));
  };
  // 数値の比較カード（効果数値型・操作量比較型）
  api.stat = (s, label, sub, before, after, x, y, w = 3.85, h = 2.2) => {
    api.card(s, x, y, w, h);
    api.text(s, label, x + 0.25, y + 0.15, w - 0.5, 0.4, { fontSize: 16, bold: true });
    if (sub) api.text(s, sub, x + 0.25, y + 0.55, w - 0.5, 0.3, { fontSize: 11, color: T.muted });
    api.text(s, "AS-IS", x + 0.25, y + 0.95, 1.4, 0.25, { fontSize: 10, bold: true, color: T.asis });
    api.text(s, before, x + 0.25, y + 1.2, 1.5, 0.75, { fontSize: 26, bold: true, color: T.asis, valign: "middle", fit: "shrink" });
    api.arrow(s, x + 1.75, y + 1.38, 0.38, 0.38);
    api.text(s, "TO-BE", x + 2.25, y + 0.95, 1.4, 0.25, { fontSize: 10, bold: true, color: T.accent });
    api.text(s, after, x + 2.25, y + 1.2, w - 2.4, 0.75, { fontSize: 32, bold: true, color: T.accent, valign: "middle", fit: "shrink" });
  };
  // コード片（差分表示）。lines: 文字列 or {t, k:"add"|"del"|"hl"}。add=追加行, del=削除行, hl=注目行
  api.code = (s, lines, x, y, w, o = {}) => {
    const rh = o.rowH || 0.3, fs = o.fontSize || 11;
    const bg = { add: T.accentT, del: T.issueT, hl: T.warnT };
    const mark = { add: "+ ", del: "- ", hl: "▶ " };
    const rows = lines.map(l => { const t = typeof l === "string" ? l : l.t, k = typeof l === "string" ? "" : l.k;
      return [{ text: (mark[k] || "  ") + t, options: { fontFace: o.font || "Consolas", fontSize: fs, color: k === "del" ? T.issue : T.dark, fill: { color: bg[k] || "F7F8FA" }, valign: "middle" } }]; });
    if (o.title) rows.unshift([{ text: o.title, options: { fontFace: T.font, fontSize: 11, bold: true, color: "FFFFFF", fill: { color: T.primary }, valign: "middle" } }]);
    s.addTable(rows, { x, y, w, colW: [w], rowH: rh, border: { type: "none" }, margin: [0, 0.1, 0, 0.1] });
  };
  api.bullets = (s, items, x, y, w, h, o = {}) => api.text(s, items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })), x, y, w, h, Object.assign({ paraSpaceAfter: 4 }, o));
  // 保存: 書き出し → テーマ色をPowerPointのテーマに反映 → ZIP内のフォルダ項目を除去
  api.save = async file => {
    await pres.writeFile({ fileName: file });
    try {
      const { applyTheme } = require(path.join(__dirname, "..", "vendor", "anthropic-pptx", "scripts", "apply_theme.js"));
      await applyTheme(file, { name: T.name || "SpecChange", colors: {
        dk1: T.dark, lt1: T.bg, dk2: T.muted, lt2: T.panel, accent1: T.primary, accent2: T.accent,
        accent3: T.issue, accent4: T.warn, accent5: T.asis, accent6: T.accentT, hlink: T.primary, folHlink: T.dark } });
    } catch (e) { console.warn("[deck-kit] テーマ色の書き込みをスキップ:", e.message); }
    await stripFolders(file);
    return file;
  };
  return api;
}
// ZIP内のフォルダ項目（"xxx/"）を除いて詰め直す（Teams/OneDrive等で開けない・崩れる原因になる）
function stripFolders(file) {
  const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }));
  return JSZip.loadAsync(fs.readFileSync(file)).then(async z => {
    const dirs = Object.keys(z.files).filter(n => z.files[n].dir);
    if (!dirs.length) return;
    dirs.forEach(d => z.remove(d));
    const out = new JSZip();
    for (const n of Object.keys(z.files)) if (!z.files[n].dir) out.file(n, await z.files[n].async("nodebuffer"), { createFolders: false });
    fs.writeFileSync(file, await out.generateAsync({ type: "nodebuffer", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }));
  });
}
module.exports = { createDeck, THEMES, tint, stripFolders };
