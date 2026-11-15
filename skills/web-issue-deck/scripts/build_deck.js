#!/usr/bin/env node
/**
 * Webシステム課題説明資料（1課題＝1資料）を spec.json から生成する。
 *
 *   node build_deck.js spec.json [--layout wide|callout|zoom|all] [--out out.pptx]
 *
 * - 画像パスは spec.json のあるディレクトリからの相対パスでも可
 * - 未入力の項目は「【記入】」のまま残る（テンプレートとしても使える）
 * - 画像が無い枠はブラウザ風のプレースホルダ枠になる
 * - pos: [x, y] は画像上の位置を 0〜1 の比率で指定（左上が [0,0]）
 * - crop: [x, y, w, h] も 0〜1 の比率。ズーム型の拡大画像を元画像から切り出す
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");

const PPTX_SKILL = process.env.PPTX_SKILL_DIR || "/mnt/skills/public/pptx";
let applyTheme = null;
try { ({ applyTheme } = require(path.join(PPTX_SKILL, "scripts/apply_theme.js"))); } catch (e) { /* 任意 */ }

// ---------------- 引数・spec ----------------
const args = process.argv.slice(2);
if (!args[0]) { console.error("usage: node build_deck.js spec.json [--layout wide|callout|zoom|all] [--out file.pptx]"); process.exit(1); }
const specPath = path.resolve(args[0]);
const baseDir = path.dirname(specPath);
const spec = JSON.parse(fs.readFileSync(specPath, "utf-8"));
const argOf = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const LAYOUT = argOf("--layout") || spec.layout || "wide";
const OUT = argOf("--out") || spec.output;

const PH = "【記入】";
const t = (v, d) => (v === undefined || v === null || v === "" ? (d === undefined ? PH : d) : String(v));
const meta = spec.meta || {}, premise = spec.premise || {}, issue = spec.issue || {}, detail = spec.detail || {}, policy = spec.policy || {};
const resolve = (p) => (p ? (path.isAbsolute(p) ? p : path.join(baseDir, p)) : null);

const problems = (issue.problems && issue.problems.length ? issue.problems : [{}, {}, {}]).slice(0, 4);
const changes = (policy.changes && policy.changes.length ? policy.changes : [{}, {}]).slice(0, 4);
const NUM = ["①", "②", "③", "④"];
const DEFAULT_POS = [[0.2, 0.25], [0.75, 0.35], [0.35, 0.75], [0.8, 0.8]];

// ---------------- デザイン定数 ----------------
const THEME = {
  name: "Issue Review", headFontFace: "Meiryo", bodyFontFace: "Meiryo",
  colors: { dk1: "1F2933", lt1: "FFFFFF", dk2: "243B53", lt2: "F0F4F8", accent1: "0E7C86", accent2: "D9822B", accent3: "C0392B", accent4: "829AB1", accent5: "2F855A", accent6: "BCCCDC", hlink: "0E7C86", folHlink: "627D98" },
};
const NAVY = "243B53", TEAL = "0E7C86", RED = "C0392B", ORANGE = "D9822B", MUTED = "627D98", TINT = "F0F4F8", LINE = "BCCCDC", INK = "1F2933", PINK = "FDF1EF", MINT = "E0F2F1";
const M = 0.6;
const CH = ["前提", "課題", "課題の詳細", "対応方針"];
const levelColor = (lv) => (lv === "高" ? RED : lv === "中" ? ORANGE : MUTED);

// ---------------- 画像の前処理 ----------------
const IMG = {}; // abs path -> {w, h}
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "issue-deck-"));
async function cropTo(src, crop, name) {
  const m = await sharp(src).metadata();
  const [cx, cy, cw, ch] = crop;
  const left = Math.max(0, Math.round(cx * m.width)), top = Math.max(0, Math.round(cy * m.height));
  const width = Math.min(m.width - left, Math.round(cw * m.width)), height = Math.min(m.height - top, Math.round(ch * m.height));
  const out = path.join(tmpDir, `${name}.png`);
  await sharp(src).extract({ left, top, width, height }).png().toFile(out);
  return out;
}
async function prepareImages() {
  const issueImg = resolve(issue.screenImage), asisImg = resolve(policy.asisImage), tobeImg = resolve(policy.tobeImage);
  issue._img = issueImg; policy._asis = asisImg; policy._tobe = tobeImg; premise._img = resolve(premise.screenImage) || issueImg;
  for (const [i, p] of problems.entries()) {
    p._zoom = resolve(p.zoomImage);
    if (!p._zoom && p.crop && issueImg) p._zoom = await cropTo(issueImg, p.crop, `zoom-${i}`);
  }
  for (const [i, c] of changes.entries()) {
    c._asis = resolve(c.asisImage); c._tobe = resolve(c.tobeImage);
    if (!c._asis && c.asisCrop && asisImg) c._asis = await cropTo(asisImg, c.asisCrop, `asis-${i}`);
    if (!c._tobe && c.tobeCrop && tobeImg) c._tobe = await cropTo(tobeImg, c.tobeCrop, `tobe-${i}`);
  }
  const all = [issueImg, asisImg, tobeImg, premise._img, ...problems.map(p => p._zoom), ...changes.flatMap(c => [c._asis, c._tobe])].filter(Boolean);
  for (const f of all) {
    if (IMG[f]) continue;
    if (!fs.existsSync(f)) { console.warn(`WARN: 画像が見つかりません: ${f}（プレースホルダ枠にします）`); continue; }
    const m = await sharp(f).metadata(); IMG[f] = { w: m.width, h: m.height };
  }
}

// ---------------- 共通ヘルパ ----------------
function setup() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.title = t(meta.title, "課題説明資料");
  pres.theme = { headFontFace: "Meiryo", bodyFontFace: "Meiryo" };
  const C = pres.SchemeColor;
  const h = {};
  h.card = (s, n, x, y, w, hh, fill) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: hh, rectRadius: 0.08, fill: { color: fill || TINT }, line: { color: fill || TINT, width: 0 }, objectName: n });
  h.box = (s, n, x, y, w, hh) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: hh, rectRadius: 0.08, fill: { color: "FFFFFF" }, line: { color: LINE, width: 1 }, objectName: n });
  h.txt = (s, tx, x, y, w, hh, o = {}) => s.addText(tx, { x, y, w, h: hh, fontSize: 13, color: INK, margin: 0, valign: "top", isTextBox: true, ...o });
  h.head = (s, tx, x, y, w, o = {}) => h.txt(s, tx, x, y, w, 0.4, { fontSize: 15, bold: true, color: NAVY, ...o });
  h.badge = (s, tx, x, y, w, fill, hh = 0.36) => s.addText(tx, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.15, x, y, w, h: hh, fontSize: 12, bold: true, color: "FFFFFF", fill: { color: fill }, align: "center", valign: "middle", margin: 0, isTextBox: true });
  h.marker = (s, n, x, y, d, fill) => s.addText(String(n), { shape: pres.shapes.OVAL, x, y, w: d, h: d, fill: { color: fill }, line: { color: "FFFFFF", width: 1.5 }, color: "FFFFFF", bold: true, fontSize: Math.round(d * 26), align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: `marker-${n}` });
  h.line = (s, n, x1, y1, x2, y2, color) => s.addShape(pres.shapes.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.001, h: Math.abs(y2 - y1) || 0.001, flipH: (x2 < x1) !== (y2 < y1), line: { color, width: 1.25 }, objectName: n });
  h.arrowR = (s, n, x, y, w, hh, color) => s.addShape(pres.shapes.RIGHT_ARROW, { x, y, w, h: hh, fill: { color }, line: { color, width: 0 }, objectName: n });
  h.arrowD = (s, n, x, y, w, hh, color) => s.addShape(pres.shapes.DOWN_ARROW, { x, y, w, h: hh, fill: { color }, line: { color, width: 0 }, objectName: n });
  /** ブラウザ風フレーム。画像があれば枠内にアスペクト比を保って配置。画像の実配置矩形を返す */
  h.screen = (s, n, x, y, w, hh, img, cap, accent) => {
    s.addShape(pres.shapes.RECTANGLE, { x, y, w, h: hh, fill: { color: "FFFFFF" }, line: { color: accent || LINE, width: accent ? 2 : 1 }, objectName: `${n}-frame` });
    s.addShape(pres.shapes.RECTANGLE, { x, y, w, h: 0.3, fill: { color: "E4E9F0" }, line: { color: "E4E9F0", width: 0 }, objectName: `${n}-bar` });
    ["E0786F", "E8B04B", "6FBF73"].forEach((c, i) => s.addShape(pres.shapes.OVAL, { x: x + 0.14 + i * 0.19, y: y + 0.095, w: 0.11, h: 0.11, fill: { color: c }, line: { color: c, width: 0 }, objectName: `${n}-dot${i}` }));
    const area = { x: x + 0.1, y: y + 0.4, w: w - 0.2, h: hh - 0.5 };
    if (img && IMG[img]) {
      const r = Math.min(area.w / IMG[img].w, area.h / IMG[img].h);
      const iw = IMG[img].w * r, ih = IMG[img].h * r;
      const rect = { x: area.x + (area.w - iw) / 2, y: area.y + (area.h - ih) / 2, w: iw, h: ih };
      s.addImage({ path: img, ...rect, altText: cap || "画面イメージ", objectName: `${n}-image` });
      return rect;
    }
    s.addShape(pres.shapes.RECTANGLE, { ...area, fill: { color: "F7F9FB" }, line: { color: "D9E2EC", width: 1, dashType: "dash" }, objectName: `${n}-area` });
    if (cap) h.txt(s, cap, area.x + 0.1, area.y, area.w - 0.2, area.h, { fontSize: 12, color: "9FB3C8", align: "center", valign: "middle" });
    return area;
  };
  /** 画像矩形上の比率位置にマーカーを置き、中心座標を返す */
  h.pin = (s, n, rect, pos, d, color) => {
    const [rx, ry] = pos;
    const cx = rect.x + rx * rect.w, cy = rect.y + ry * rect.h;
    h.marker(s, n, cx - d / 2, cy - d / 2, d, color);
    return [cx, cy];
  };
  h.HDR = { bold: true, color: "FFFFFF", fill: { color: NAVY }, fontSize: 13, valign: "middle", align: "center" };
  h.cell = (tx, o = {}) => ({ text: tx, options: { fontSize: 12, color: INK, valign: "middle", ...o } });
  h.border = { type: "solid", pt: 0.75, color: LINE };
  h.footerText = t(meta.footer, `${t(meta.system, "【システム名】")} 課題説明資料`);
  return { pres, C, h };
}
const kicker = () => `課題No.${t(meta.issueNo, "◯◯")}　／　${t(meta.system, "【システム名】")}`;
const metaLine = () => `${t(meta.date, "20XX年◯月◯日")}　${t(meta.team, "◯◯チーム")}　作成者：${t(meta.author, "◯◯")}`;
const premiseRows = () => [
  ["対象画面 / 機能", t(premise.screen)], ["利用者", t(premise.users)], ["利用シーン", t(premise.scene)],
  ["現行仕様", t(premise.spec)], ["関連資料", t(premise.docs)],
];
const stats = () => (issue.stats && issue.stats.length ? issue.stats : [{ value: "◯◯件", label: "月間エラー件数" }, { value: "◯◯分", label: "1件あたりの手戻り" }, { value: "◯◯件", label: "関連する問い合わせ" }]).slice(0, 4);
const facts = issue.facts || {};
const posOf = (o, k, i) => (o[k] && o[k].length === 2 ? o[k] : DEFAULT_POS[i % 4]);
const schedText = () => Array.isArray(policy.schedule) ? policy.schedule.map(x => `${x.label} ${x.date || ""}`).join(" → ") : t(policy.schedule);
const detailRows = (h) => problems.map((p, i) => [h.cell(NUM[i], { align: "center", bold: true, color: RED, fontSize: 16 }), h.cell(t(p.place, t(p.title))), h.cell(t(p.current)), h.cell(t(p.ideal)), h.cell(t(p.cause)), h.cell(t(p.level, "—"), { align: "center", bold: true, color: levelColor(p.level) })]);
const bottom3 = (s, h, y, hh) => [["影響範囲・リスク", ORANGE, t(policy.risk)], ["スケジュール", "829AB1", schedText()], ["ご判断いただきたいこと", TEAL, t(policy.decision)]].forEach(([tt, c, b], i) => {
  const x = M + i * 4.12; h.card(s, `next-${i}`, x, y, 3.86, hh); h.badge(s, tt, x + 0.25, y + 0.2, 3.36, c); h.txt(s, b, x + 0.3, y + 0.75, 3.3, hh - 0.9); });
const flowItems = () => (premise.flow && premise.flow.length ? premise.flow : ["ログイン", "メニュー", "対象画面", "詳細画面"]).slice(0, 5);
const flowTarget = () => (premise.flowTarget !== undefined ? premise.flowTarget : Math.min(2, flowItems().length - 1));

async function save(pres, file) {
  await pres.writeFile({ fileName: file });
  if (applyTheme) await applyTheme(file, THEME);
  console.log("wrote", file);
}

// =====================================================================
// レイアウト1：ワイド画面型
// =====================================================================
async function layoutWide(file) {
  const { pres, C, h } = setup();
  pres.defineSlideMaster({ title: "W_TITLE", background: { color: C.background1 }, objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: 5.2, y: 1.9, w: 7.5, h: 0.45, fontSize: 15, bold: true, color: C.accent1, align: "left" }, text: "課題No." } },
    { placeholder: { options: { name: "title", type: "title", x: 5.2, y: 2.4, w: 7.5, h: 2.0, fontSize: 32, bold: true, color: C.text2, align: "left", valign: "top" }, text: "タイトル" } },
    { placeholder: { options: { name: "body", type: "body", x: 5.2, y: 4.5, w: 7.5, h: 0.5, fontSize: 16, color: C.accent4, align: "left" }, text: "サブタイトル" } },
    { placeholder: { options: { name: "meta", type: "body", x: 5.2, y: 6.2, w: 7.5, h: 0.5, fontSize: 13, color: C.accent4, align: "left" }, text: "日付" } },
  ] });
  pres.defineSlideMaster({ title: "W_CONTENT", background: { color: C.background1 }, objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.35, w: 7.2, h: 0.75, fontSize: 26, bold: true, color: C.text2, margin: 0, valign: "middle", align: "left" }, text: "タイトル" } },
    { text: { text: h.footerText, options: { x: M, y: 7.0, w: 6, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } },
  ], slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: "829AB1", align: "right" } });
  const TW = [0.9, 0.9, 1.4, 1.2];
  const tabs = (s, cur) => CH.forEach((tt, i) => {
    const x = 12.73 - TW.slice(i).reduce((a, b) => a + b + 0.08, 0) + 0.08;
    s.addText(tt, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.15, x, y: 0.55, w: TW[i], h: 0.36, fontSize: 11, bold: i === cur, color: i === cur ? "FFFFFF" : MUTED, fill: { color: i === cur ? TEAL : "FFFFFF" }, line: { color: i === cur ? TEAL : LINE, width: 1 }, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: `tab-${i}` });
  });
  const slide = (cur, title) => { const s = pres.addSlide({ masterName: "W_CONTENT", sectionTitle: CH[cur] }); s.addText(title, { placeholder: "title" }); tabs(s, cur); return s; };

  pres.addSection({ title: "表紙" });
  { const s = pres.addSlide({ masterName: "W_TITLE", sectionTitle: "表紙" });
    s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: 4.4, h: 7.5, fill: { color: NAVY }, line: { color: NAVY, width: 0 }, objectName: "title-panel" });
    const r = h.screen(s, "title-screen", 0.6, 2.3, 3.2, 2.2, issue._img, "");
    h.pin(s, "!", r, posOf(problems[0], "pos", 0), 0.5, RED);
    s.addText(kicker(), { placeholder: "kicker" });
    s.addText(t(meta.title, "【課題名】"), { placeholder: "title" });
    s.addText(t(meta.subtitle, "課題の説明と対応方針のご提案"), { placeholder: "body" });
    s.addText(metaLine(), { placeholder: "meta" }); }

  pres.addSection({ title: CH[0] });
  { const s = slide(0, "前提：対象画面と現行仕様");
    [["対象画面 / 機能", t(premise.screen)], ["利用者・利用シーン", `${t(premise.users)}\n${t(premise.scene, "")}`.trim()], ["現行仕様", t(premise.spec)]].forEach(([tt, b], i) => {
      const x = M + i * 4.12; h.card(s, `premise-${i}`, x, 1.55, 3.86, 2.3);
      h.head(s, tt, x + 0.3, 1.75, 3.3); h.txt(s, b, x + 0.3, 2.3, 3.3, 1.4); });
    h.head(s, "画面遷移の中での位置づけ", M, 4.2, 6);
    const fl = flowItems(), fw = Math.min(2.0, (12.1 - (fl.length - 1) * 0.48) / fl.length);
    fl.forEach((tt, i) => {
      const x = M + i * (fw + 0.48), tgt = i === flowTarget();
      s.addText(tt, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.08, x, y: 4.8, w: fw, h: 0.9, fill: { color: tgt ? TEAL : "FFFFFF" }, line: { color: tgt ? TEAL : LINE, width: 1 }, color: tgt ? "FFFFFF" : INK, bold: tgt, fontSize: 12, align: "center", valign: "middle", margin: 0.05, isTextBox: true, objectName: `flow-${i}` });
      if (i < fl.length - 1) h.arrowR(s, `flow-arrow-${i}`, x + fw + 0.08, 5.1, 0.32, 0.3, "9FB3C8"); });
    h.txt(s, `※ 今回の対象画面を強調表示　　関連資料：${t(premise.docs)}`, M, 6.0, 12, 0.35, { fontSize: 11, color: MUTED }); }

  pres.addSection({ title: CH[1] });
  { const s = slide(1, "課題：何が問題か");
    const r = h.screen(s, "issue-screen", M, 1.4, 12.1, 3.55, issue._img, "現行の画面キャプチャ");
    problems.forEach((p, i) => h.pin(s, i + 1, r, posOf(p, "pos", i), 0.45, RED));
    const n = problems.length, cw = (12.1 - (n - 1) * 0.26) / n;
    problems.forEach((p, i) => {
      const x = M + i * (cw + 0.26); h.card(s, `problem-${i}`, x, 5.15, cw, 1.6, PINK);
      h.marker(s, i + 1, x + 0.2, 5.32, 0.4, RED);
      h.txt(s, t(p.title), x + 0.68, 5.32, cw - 0.8, 0.4, { fontSize: 12, bold: true, color: NAVY, valign: "middle" });
      h.txt(s, t(p.desc), x + 0.25, 5.85, cw - 0.45, 0.8, { fontSize: 12 }); }); }
  { const s = slide(1, "課題：発生状況と影響");
    const st = stats(), sw = (12.1 - (st.length - 1) * 0.22) / st.length;
    st.forEach((x0, i) => {
      const x = M + i * (sw + 0.22); h.card(s, `stat-${i}`, x, 1.5, sw, 1.9);
      h.txt(s, t(x0.value), x + 0.25, 1.7, sw - 0.5, 0.95, { fontSize: 34, bold: true, color: RED, valign: "middle" });
      h.txt(s, t(x0.label), x + 0.25, 2.7, sw - 0.5, 0.5, { fontSize: 13, color: MUTED }); });
    [["事象", t(facts.event)], ["発生条件", t(facts.condition)], ["業務への影響", t(facts.impact)], ["原因（推定/確定）", t(facts.cause)]].forEach(([tt, b], i) => {
      const y = 3.65 + i * 0.8; h.box(s, `fact-${i}`, M, y, 12.1, 0.68);
      h.txt(s, tt, M + 0.3, y, 2.6, 0.68, { fontSize: 14, bold: true, color: NAVY, valign: "middle" });
      h.txt(s, b, M + 2.95, y, 8.9, 0.68, { valign: "middle" }); }); }

  pres.addSection({ title: CH[2] });
  { const s = slide(2, "課題の詳細：問題点ごとの分析");
    const cols = [["問題箇所", 2.3, "place"], ["現状の挙動", 2.7, "current"], ["原因", 2.7, "cause"], ["あるべき姿", 2.7, "ideal"]];
    let x0 = M + 0.9; cols.forEach(([tt, w]) => { h.txt(s, tt, x0, 1.45, w, 0.35, { fontSize: 12, bold: true, color: MUTED }); x0 += w + 0.15; });
    h.txt(s, "影響", 12.0, 1.45, 0.7, 0.35, { fontSize: 12, bold: true, color: MUTED, align: "center" });
    const rh = problems.length > 3 ? 0.92 : 1.2, gap = problems.length > 3 ? 0.1 : 0.15;
    problems.forEach((p, i) => {
      const y = 1.9 + i * (rh + gap); h.card(s, `row-${i}`, M, y, 12.1, rh);
      h.marker(s, i + 1, M + 0.25, y + rh / 2 - 0.22, 0.45, RED);
      let x = M + 0.9; cols.forEach(([, w, k]) => { h.txt(s, t(k === "place" ? (p.place || p.title) : p[k]), x, y + 0.1, w, rh - 0.2, { valign: "middle", fontSize: 12 }); x += w + 0.15; });
      h.badge(s, t(p.level, "—"), 12.05, y + rh / 2 - 0.18, 0.6, levelColor(p.level)); });
    h.box(s, "repro", M, 6.0, 12.1, 0.75);
    h.txt(s, "再現手順", M + 0.3, 6.0, 1.6, 0.75, { fontSize: 13, bold: true, color: NAVY, valign: "middle" });
    h.txt(s, `${t(detail.repro)}　／　根拠：${t(detail.evidence)}`, M + 2.0, 6.0, 9.8, 0.75, { valign: "middle", fontSize: 12 }); }

  pres.addSection({ title: CH[3] });
  { const s = slide(3, "対応方針：AS-IS / TO-BE");
    h.badge(s, "AS-IS（現状）", M, 1.4, 2.0, "829AB1"); h.badge(s, "TO-BE（対応後）", 7.1, 1.4, 2.2, TEAL);
    const ra = h.screen(s, "asis", M, 1.9, 5.6, 4.85, policy._asis || issue._img, "現行画面のキャプチャ");
    const rt = h.screen(s, "tobe", 7.1, 1.9, 5.6, 4.85, policy._tobe, "対応後の画面イメージ", TEAL);
    h.arrowR(s, "arrow", 6.33, 4.0, 0.62, 0.62, TEAL);
    changes.forEach((c, i) => { h.pin(s, i + 1, ra, posOf(c, "asisPos", i), 0.4, RED); h.pin(s, i + 1, rt, posOf(c, "tobePos", i), 0.4, TEAL); }); }
  { const s = slide(3, "対応方針：変更点と対応内容");
    const head = ["No", "AS-IS（現状）", "", "TO-BE（対応後）", "改修対象", "工数"].map(x => ({ text: x, options: h.HDR }));
    const rows = changes.map((c, i) => [h.cell(NUM[i], { align: "center", bold: true, color: TEAL, fontSize: 16 }), h.cell(t(c.asis)), h.cell("→", { align: "center", color: TEAL, bold: true, fontSize: 16 }), h.cell(t(c.tobe), { bold: true, color: NAVY }), h.cell(t(c.target)), h.cell(t(c.effort, "◯人日"), { align: "center" })]);
    const rh = changes.length > 3 ? 0.62 : 0.8;
    s.addTable([head, ...rows], { x: M, y: 1.45, w: 12.1, colW: [0.6, 3.6, 0.5, 3.6, 2.5, 1.3], rowH: [0.5, ...rows.map(() => rh)], border: h.border, objectName: "change-table" });
    bottom3(s, h, 4.75, 2.0); }
  await save(pres, file);
}

// =====================================================================
// レイアウト2：コールアウト型
// =====================================================================
async function layoutCallout(file) {
  const { pres, C, h } = setup();
  pres.defineSlideMaster({ title: "C_TITLE", background: { color: C.text2 }, objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: M, y: 3.3, w: 7.2, h: 0.45, fontSize: 15, bold: true, color: C.accent1, align: "left" }, text: "課題No." } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 3.8, w: 7.2, h: 1.7, fontSize: 32, bold: true, color: C.background1, align: "left", valign: "top" }, text: "タイトル" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 5.55, w: 7.2, h: 0.5, fontSize: 16, color: C.accent6, align: "left" }, text: "サブ" } },
    { placeholder: { options: { name: "meta", type: "body", x: M, y: 6.4, w: 7.2, h: 0.45, fontSize: 13, color: C.accent6, align: "left" }, text: "日付" } },
  ] });
  pres.defineSlideMaster({ title: "C_CONTENT", background: { color: C.background1 }, objects: [
    { placeholder: { options: { name: "chapter", type: "body", x: M, y: 0.3, w: 8, h: 0.35, fontSize: 12, bold: true, color: C.accent1, margin: 0, align: "left" }, text: "章" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.65, w: 12.1, h: 0.7, fontSize: 26, bold: true, color: C.text2, margin: 0, valign: "middle", align: "left" }, text: "タイトル" } },
    { text: { text: h.footerText, options: { x: M, y: 7.0, w: 6, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } },
  ], slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: "829AB1", align: "right" } });
  const slide = (cur, title) => { const s = pres.addSlide({ masterName: "C_CONTENT", sectionTitle: CH[cur] }); s.addText(`${cur + 1}. ${CH[cur]}`, { placeholder: "chapter" }); s.addText(title, { placeholder: "title" }); return s; };

  pres.addSection({ title: "表紙" });
  { const s = pres.addSlide({ masterName: "C_TITLE", sectionTitle: "表紙" });
    const r = h.screen(s, "deco-screen", 8.4, 1.2, 4.3, 3.0, issue._img, "");
    problems.slice(0, 2).forEach((p, i) => h.pin(s, i + 1, r, posOf(p, "pos", i), 0.42, RED));
    s.addText(kicker(), { placeholder: "kicker" });
    s.addText(t(meta.title, "【課題名】"), { placeholder: "title" });
    s.addText(t(meta.subtitle, "課題の説明と対応方針のご提案"), { placeholder: "body" });
    s.addText(metaLine(), { placeholder: "meta" }); }

  pres.addSection({ title: CH[0] });
  { const s = slide(0, "前提：対象画面と現行仕様");
    h.screen(s, "target", M, 1.55, 6.6, 5.2, premise._img, "対象画面のキャプチャ");
    premiseRows().forEach(([k, v], i) => {
      const y = 1.55 + i * 1.05;
      h.txt(s, k, 7.6, y, 5.1, 0.35, { fontSize: 12, bold: true, color: TEAL });
      h.txt(s, v, 7.6, y + 0.36, 5.1, 0.56, { fontSize: 13 });
      if (i < 4) s.addShape(pres.shapes.LINE, { x: 7.6, y: y + 0.95, w: 5.1, h: 0, line: { color: "D9E2EC", width: 1 }, objectName: `sep-${i}` }); }); }

  pres.addSection({ title: CH[1] });
  { const s = slide(1, "課題：何が問題か");
    const r = h.screen(s, "issue-screen", 3.55, 1.5, 6.2, 5.25, issue._img, "現行の画面キャプチャ");
    // 問題点の位置で左右に振り分け（x<0.5 は左）
    const order = problems.map((p, i) => ({ p, i, pos: posOf(p, "pos", i) }));
    const left = order.filter(o => o.pos[0] < 0.5), right = order.filter(o => o.pos[0] >= 0.5);
    const place = (list, x, side) => {
      const ch = list.length > 1 ? 2.45 : 2.6, gap = list.length > 1 ? 0.25 : 0;
      list.sort((a, b) => a.pos[1] - b.pos[1]).forEach((o, k) => {
        const y = 1.55 + k * (ch + gap);
        h.card(s, `callout-${o.i}`, x, y, 2.68, ch, PINK);
        h.marker(s, o.i + 1, x + 0.15, y + 0.15, 0.38, RED);
        h.txt(s, t(o.p.title), x + 0.62, y + 0.12, 1.95, 0.5, { fontSize: 12, bold: true, color: NAVY, valign: "middle" });
        h.txt(s, t(o.p.desc), x + 0.2, y + 0.72, 2.3, ch - 0.85, { fontSize: 11.5 });
        const cx = r.x + o.pos[0] * r.w, cy = r.y + o.pos[1] * r.h;
        h.line(s, `leader-${o.i}`, side === "left" ? x + 2.68 : x, y + ch / 2, cx + (side === "left" ? -0.2 : 0.2), cy, RED);
      });
    };
    // 片側に3つ以上寄ったら、もう一方へ回す
    while (left.length > 2) right.push(left.pop());
    while (right.length > 2) left.push(right.shift());
    place(left, M, "left"); place(right, 10.05, "right");
    order.forEach(o => h.pin(s, o.i + 1, r, o.pos, 0.4, RED)); }
  { const s = slide(1, "課題：発生状況と影響");
    [["事象", t(facts.event)], ["原因", t(facts.cause)], ["影響", t(facts.impact)]].forEach(([tt, b], i) => {
      const x = M + i * 4.12;
      s.addText(tt, { shape: i === 0 ? pres.shapes.PENTAGON : pres.shapes.CHEVRON, x, y: 1.55, w: 3.96, h: 0.7, fill: { color: [NAVY, TEAL, RED][i] }, color: "FFFFFF", bold: true, fontSize: 16, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: `chev-${i}` });
      h.card(s, `step-${i}`, x, 2.45, 3.86, 2.2); h.txt(s, b, x + 0.3, 2.7, 3.3, 1.8); });
    const st = stats().slice(0, 3);
    st.forEach((x0, i) => {
      const x = M + i * 4.12;
      h.txt(s, t(x0.value), x, 5.0, 2.0, 0.9, { fontSize: 32, bold: true, color: RED, valign: "middle" });
      h.txt(s, t(x0.label), x + 2.05, 5.0, 1.8, 0.9, { color: MUTED, valign: "middle" }); });
    h.txt(s, `発生条件：${t(facts.condition)}`, M, 6.15, 12.1, 0.5, { fontSize: 12, color: MUTED }); }

  pres.addSection({ title: CH[2] });
  { const s = slide(2, "課題の詳細：問題点ごとの分析");
    const head = ["No", "問題箇所", "現状の挙動", "あるべき姿", "原因", "影響度"].map(x => ({ text: x, options: h.HDR }));
    const rows = detailRows(h);
    s.addTable([head, ...rows], { x: M, y: 1.55, w: 12.1, colW: [0.6, 2.3, 2.7, 2.7, 2.7, 1.1], rowH: [0.5, ...rows.map(() => 0.85)], border: h.border, objectName: "detail-table" });
    h.txt(s, `再現手順：${t(detail.repro)}\n根拠：${t(detail.evidence)}`, M, 5.75, 12.1, 0.95, { valign: "middle", fontSize: 12 }); }

  pres.addSection({ title: CH[3] });
  { const s = slide(3, "対応方針：AS-IS → TO-BE");
    h.badge(s, "AS-IS（現状）", M, 1.5, 2.0, "829AB1");
    const ra = h.screen(s, "asis", M, 1.95, 4.1, 2.75, policy._asis || issue._img, "現行画面");
    h.arrowR(s, "arrow", 4.85, 3.0, 0.55, 0.55, TEAL);
    h.badge(s, "TO-BE（対応後）", 5.6, 1.5, 2.2, TEAL);
    const rt = h.screen(s, "tobe", 5.6, 1.95, 7.1, 4.8, policy._tobe, "対応後の画面イメージ", TEAL);
    changes.forEach((c, i) => { h.pin(s, i + 1, ra, posOf(c, "asisPos", i), 0.32, RED); h.pin(s, i + 1, rt, posOf(c, "tobePos", i), 0.42, TEAL); });
    h.head(s, "変更点", M, 4.9, 4);
    const lh = changes.length > 3 ? 0.42 : 0.55;
    changes.forEach((c, i) => {
      h.marker(s, i + 1, M, 5.35 + i * lh, 0.34, TEAL); h.txt(s, t(c.tobe), M + 0.45, 5.35 + i * lh, 3.75, 0.34, { valign: "middle", fontSize: 12 }); }); }
  { const s = slide(3, "対応方針：対応内容と進め方");
    const n = changes.length, cw = (12.1 - (n - 1) * 0.26) / n;
    changes.forEach((c, i) => {
      const x = M + i * (cw + 0.26); h.box(s, `act-${i}`, x, 1.55, cw, 2.6);
      h.txt(s, NUM[i], x + 0.25, 1.7, 0.6, 0.6, { fontSize: 26, bold: true, color: TEAL, valign: "middle" });
      h.txt(s, t(c.tobe), x + 0.85, 1.7, cw - 1.05, 0.65, { fontSize: 13, bold: true, color: NAVY, valign: "middle" });
      h.txt(s, `改修対象：${t(c.target)}\n工数：${t(c.effort, "◯人日")}\n効果：${t(c.effect)}`, x + 0.25, 2.5, cw - 0.45, 1.55, { fontSize: 12, paraSpaceAfter: 4 }); });
    h.head(s, "スケジュール", M, 4.45, 4);
    const sc = Array.isArray(policy.schedule) && policy.schedule.length ? policy.schedule.slice(0, 5) : [{ label: "設計", date: "◯/◯〜" }, { label: "実装", date: "◯/◯〜" }, { label: "テスト", date: "◯/◯〜" }, { label: "リリース", date: "◯/◯" }];
    const sw = (12.1 - (sc.length - 1) * 0.1) / sc.length;
    sc.forEach((x0, i) => {
      const last = i === sc.length - 1;
      s.addText(`${x0.label}\n${x0.date || ""}`, { shape: i === 0 ? pres.shapes.PENTAGON : pres.shapes.CHEVRON, x: M + i * (sw + 0.1), y: 4.95, w: sw, h: 0.8, fill: { color: last ? TEAL : TINT }, color: last ? "FFFFFF" : NAVY, bold: true, fontSize: 12, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: `sched-${i}` }); });
    h.card(s, "decision", M, 6.0, 12.1, 0.75, MINT);
    h.badge(s, "ご判断事項", M + 0.25, 6.2, 1.5, TEAL);
    h.txt(s, `${t(policy.decision)}　（リスク：${t(policy.risk)}）`, M + 2.0, 6.0, 9.8, 0.75, { valign: "middle", fontSize: 12 }); }
  await save(pres, file);
}

// =====================================================================
// レイアウト3：ズーム型（問題点・変更点を1枚ずつ）
// =====================================================================
async function layoutZoom(file) {
  const { pres, C, h } = setup();
  pres.defineSlideMaster({ title: "Z_TITLE", background: { color: C.background1 }, objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: M, y: 1.8, w: 7.2, h: 0.45, fontSize: 15, bold: true, color: C.accent1, align: "left" }, text: "課題No." } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.3, w: 7.2, h: 2.1, fontSize: 32, bold: true, color: C.text2, align: "left", valign: "top" }, text: "タイトル" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 4.5, w: 7.2, h: 0.5, fontSize: 16, color: C.accent4, align: "left" }, text: "サブ" } },
    { placeholder: { options: { name: "meta", type: "body", x: M, y: 6.3, w: 7.2, h: 0.45, fontSize: 13, color: C.accent4, align: "left" }, text: "日付" } },
  ] });
  pres.defineSlideMaster({ title: "Z_DIVIDER", background: { color: C.background2 }, objects: [
    { placeholder: { options: { name: "num", type: "body", x: M, y: 2.3, w: 3, h: 1.4, fontSize: 80, bold: true, color: C.accent1, align: "left" }, text: "01" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 3.7, w: 11, h: 1.0, fontSize: 36, bold: true, color: C.text2, align: "left" }, text: "章" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 4.75, w: 11, h: 0.6, fontSize: 16, color: C.accent4, align: "left" }, text: "説明" } },
  ] });
  pres.defineSlideMaster({ title: "Z_CONTENT", background: { color: C.background1 }, objects: [
    { placeholder: { options: { name: "chapter", type: "body", x: M, y: 0.3, w: 8, h: 0.35, fontSize: 12, bold: true, color: C.accent1, margin: 0, align: "left" }, text: "章" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.65, w: 12.1, h: 0.7, fontSize: 26, bold: true, color: C.text2, margin: 0, valign: "middle", align: "left" }, text: "タイトル" } },
    { text: { text: h.footerText, options: { x: M, y: 7.0, w: 6, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } },
  ], slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: "829AB1", align: "right" } });
  const divider = (cur, sub) => { pres.addSection({ title: CH[cur] }); const s = pres.addSlide({ masterName: "Z_DIVIDER", sectionTitle: CH[cur] }); s.addText(`0${cur + 1}`, { placeholder: "num" }); s.addText(CH[cur], { placeholder: "title" }); s.addText(sub, { placeholder: "body" }); };
  const slide = (cur, title) => { const s = pres.addSlide({ masterName: "Z_CONTENT", sectionTitle: CH[cur] }); s.addText(`${cur + 1}. ${CH[cur]}`, { placeholder: "chapter" }); s.addText(title, { placeholder: "title" }); return s; };

  pres.addSection({ title: "表紙" });
  { const s = pres.addSlide({ masterName: "Z_TITLE", sectionTitle: "表紙" });
    s.addShape(pres.shapes.RECTANGLE, { x: 8.4, y: 0, w: 4.93, h: 7.5, fill: { color: NAVY }, line: { color: NAVY, width: 0 }, objectName: "toc-panel" });
    h.txt(s, "CONTENTS", 9.0, 1.8, 3.8, 0.4, { fontSize: 13, bold: true, color: "5FC4CC" });
    CH.forEach((tt, i) => { h.txt(s, `0${i + 1}`, 9.0, 2.45 + i * 0.85, 0.8, 0.6, { fontSize: 22, bold: true, color: "5FC4CC", valign: "middle" }); h.txt(s, tt, 9.85, 2.45 + i * 0.85, 3.0, 0.6, { fontSize: 18, color: "FFFFFF", valign: "middle" }); });
    s.addText(kicker(), { placeholder: "kicker" });
    s.addText(t(meta.title, "【課題名】"), { placeholder: "title" });
    s.addText(t(meta.subtitle, "課題の説明と対応方針のご提案"), { placeholder: "body" });
    s.addText(metaLine(), { placeholder: "meta" }); }

  divider(0, "対象画面と、いまどう動いているか");
  { const s = slide(0, "前提：対象画面と現行仕様");
    s.addTable(premiseRows().map(([k, v]) => [h.cell(k, { bold: true, fill: { color: TINT }, color: NAVY }), h.cell(v)]), { x: M, y: 1.55, w: 6.2, colW: [1.8, 4.4], rowH: 1.0, border: h.border, objectName: "premise-table" });
    h.screen(s, "target", 7.1, 1.55, 5.6, 5.0, premise._img, "対象画面のキャプチャ"); }

  divider(1, "画面のどこに、どんな問題があるか");
  { const s = slide(1, `課題：この画面の問題点は ${problems.length} つ`);
    const r = h.screen(s, "issue-screen", M, 1.55, 7.4, 5.2, issue._img, "現行の画面キャプチャ");
    problems.forEach((p, i) => h.pin(s, i + 1, r, posOf(p, "pos", i), 0.45, RED));
    const rh = problems.length > 3 ? 1.28 : 1.65;
    problems.forEach((p, i) => {
      const y = 1.6 + i * rh;
      h.txt(s, `0${i + 1}`, 8.4, y, 1.0, 0.8, { fontSize: 34, bold: true, color: RED, valign: "middle" });
      h.txt(s, t(p.title), 9.45, y, 3.25, 0.8, { fontSize: 14, bold: true, color: NAVY, valign: "middle" });
      h.txt(s, "→ 詳細は次ページ以降", 9.45, y + 0.82, 3.25, 0.3, { fontSize: 11, color: MUTED });
      if (i < problems.length - 1) s.addShape(pres.shapes.LINE, { x: 8.4, y: y + rh - 0.12, w: 4.3, h: 0, line: { color: "D9E2EC", width: 1 }, objectName: `sep-${i}` }); }); }
  problems.forEach((p, i) => {
    const s = slide(1, `問題点${NUM[i]}：${t(p.title)}`);
    h.badge(s, `${NUM[i]}を拡大`, M, 1.45, 1.4, RED);
    h.screen(s, `zoom-${i}`, M, 1.95, 6.6, 4.8, p._zoom, "問題箇所を拡大（トリミング）した画像", RED);
    [["現状", t(p.current)], ["何が問題か", t(p.why, t(p.desc))], ["影響", t(p.impact)]].forEach(([tt, b], k) => {
      const y = 1.5 + k * 1.78; h.card(s, `point-${k}`, 7.5, y, 5.2, 1.6, k === 1 ? PINK : TINT);
      h.head(s, tt, 7.8, y + 0.18, 4.6, { color: k === 1 ? RED : NAVY }); h.txt(s, b, 7.8, y + 0.68, 4.6, 0.85); }); });

  divider(2, "原因と影響を、問題点ごとに整理する");
  { const s = slide(2, "課題の詳細：問題点ごとの分析");
    const head = ["No", "問題箇所", "現状の挙動", "あるべき姿", "原因", "影響度"].map(x => ({ text: x, options: h.HDR }));
    const rows = detailRows(h), rh = rows.length > 3 ? 0.72 : 0.95;
    s.addTable([head, ...rows], { x: M, y: 1.55, w: 12.1, colW: [0.6, 2.3, 2.7, 2.7, 2.7, 1.1], rowH: [0.5, ...rows.map(() => rh)], border: h.border, objectName: "detail-table" });
    [["再現手順", t(detail.repro)], ["根拠データ", t(detail.evidence)], ["発生状況", `${t(facts.event)}／${stats().map(x => `${x.label} ${x.value}`).join("、")}`]].slice(0, 2).forEach(([tt, b], i) => {
      const x = M + i * 6.15; h.card(s, `extra-${i}`, x, 5.2, 5.95, 1.55); h.head(s, tt, x + 0.3, 5.35, 5.3); h.txt(s, b, x + 0.3, 5.85, 5.35, 0.8, { fontSize: 12 }); }); }

  divider(3, "どう変えるか（AS-IS / TO-BE）");
  changes.forEach((c, i) => {
    const s = slide(3, `変更点${NUM[i]}：${t(c.title, t(c.tobe))}`);
    h.badge(s, "AS-IS", M, 1.5, 1.2, "829AB1");
    h.screen(s, `asis-${i}`, M, 1.95, 6.9, 2.3, c._asis, "現状（該当箇所をトリミング）");
    h.arrowD(s, `arrow-${i}`, 3.75, 4.3, 0.6, 0.45, TEAL);
    h.badge(s, "TO-BE", M, 4.45, 1.2, TEAL);
    h.screen(s, `tobe-${i}`, M, 4.85, 6.9, 1.95, c._tobe, "対応後（同じ範囲のイメージ）", TEAL);
    [["変更内容", `${t(c.asis)}\n→ ${t(c.tobe)}`], ["期待効果", t(c.effect)], ["改修対象 / 工数", `${t(c.target)}／${t(c.effort, "◯人日")}`]].forEach(([tt, b], k) => {
      const y = 1.5 + k * 1.8; h.card(s, `change-${k}`, 7.8, y, 4.9, 1.6, k === 0 ? MINT : TINT);
      h.head(s, tt, 8.1, y + 0.18, 4.3, { color: k === 0 ? TEAL : NAVY }); h.txt(s, b, 8.1, y + 0.68, 4.3, 0.85, { fontSize: 12 }); }); });
  { const s = slide(3, "対応方針：まとめ");
    const head = ["No", "対応内容", "改修対象", "工数", "優先度"].map(x => ({ text: x, options: h.HDR }));
    const rows = changes.map((c, i) => [h.cell(NUM[i], { align: "center", bold: true, color: TEAL, fontSize: 16 }), h.cell(t(c.tobe)), h.cell(t(c.target)), h.cell(t(c.effort, "◯人日"), { align: "center" }), h.cell(t(c.priority, "—"), { align: "center", bold: true, color: NAVY })]);
    s.addTable([head, ...rows], { x: M, y: 1.55, w: 12.1, colW: [0.6, 5.4, 3.2, 1.4, 1.5], rowH: [0.5, ...rows.map(() => (rows.length > 3 ? 0.55 : 0.7))], border: h.border, objectName: "summary-table" });
    bottom3(s, h, 4.6, 2.15); }
  await save(pres, file);
}

// ---------------- main ----------------
(async () => {
  await prepareImages();
  const base = OUT ? OUT.replace(/\.pptx$/i, "") : path.join(process.cwd(), `課題説明_${t(meta.issueNo, "XX")}`);
  const run = { wide: layoutWide, callout: layoutCallout, zoom: layoutZoom };
  const names = { wide: "ワイド画面型", callout: "コールアウト型", zoom: "ズーム型" };
  const targets = LAYOUT === "all" ? Object.keys(run) : [LAYOUT];
  for (const k of targets) {
    if (!run[k]) { console.error(`unknown layout: ${k}`); process.exit(1); }
    const file = targets.length > 1 || !OUT ? `${base}_${names[k]}.pptx` : `${base}.pptx`;
    await run[k](file);
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
})().catch(e => { console.error(e); process.exit(1); });
