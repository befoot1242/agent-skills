// Builds ONE self-contained HTML report (images inlined as data: URIs).
// Usage: node build.mjs <evidence.config.json>
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.mjs';

const args = process.argv.slice(2);
const configArg = args.find(a => !a.startsWith('--'));
const { cfg, dir, paths } = await loadConfig(configArg);

if (!existsSync(paths.captures)) throw new Error(`${paths.captures} not found; run capture.mjs first`);
const captures = JSON.parse(readFileSync(paths.captures, 'utf8'));
const missing = cfg.rules.flatMap(r => r.evidence.filter(ev => !captures.captures[ev.id]).map(ev => ev.id));
if (missing.length) throw new Error(`no capture for: ${missing.join(', ')}; run capture.mjs (or --only ${missing.join(',')})`);

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pct = n => `${(n * 100).toFixed(3)}%`;
const slug = cfg.slug ?? 'evidence-report';
const reportFile = cfg.output?.report ?? `${slug}-report.html`;

const levels = cfg.levels ?? [
  { name: '必須', color: '#c62828' },
  { name: '推奨', color: '#1565c0' },
  { name: 'チーム判断', color: '#6a1b9a' },
];
const levelMap = Object.fromEntries(levels.map(x => [x.name, x]));
const ruleByNo = Object.fromEntries(cfg.rules.map(r => [r.no, r]));

function sourceName(url) {
  for (const s of cfg.sources ?? []) if (url.startsWith(s.match)) return s.name;
  try { return new URL(url).host; } catch { return url; }
}

function imageSrc(file) {
  const p = join(paths.img, file);
  if (!existsSync(p)) throw new Error(`image missing: ${p}`);
  const mime = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${readFileSync(p).toString('base64')}`;
}

function ruleRefItem(no) {
  const rule = ruleByNo[no];
  return `<li><a href="#rule-${esc(no)}"><span class="rule-badge">${esc(no)}</span>${esc(rule?.title ?? '')}</a></li>`;
}

// The report opens with: the question investigated, the answer to it, and links to the rules that back the answer.
function answerHtml() {
  const answer = cfg.answer ?? cfg.conclusion ?? '';
  const basis = cfg.basis ?? [];
  return `
  <section class="panel answer">
    ${cfg.question ? `<div class="qa"><span class="qa-label">調査事項</span><p class="question-text">${esc(cfg.question)}</p></div>` : ''}
    <div class="qa"><span class="qa-label qa-label-answer">回答</span><p class="answer-text">${esc(answer)}</p></div>
    ${basis.length ? `<div class="basis"><b>この回答の根拠（公式ドキュメントのキャプチャへ）</b><ul>${basis.map(ruleRefItem).join('')}</ul></div>` : ''}
  </section>`;
}

function findingsHtml() {
  const findings = cfg.findings ?? [];
  if (!findings.length) return '';
  return `
  <section class="panel findings">
    <h2>調査で確認できた事実</h2>
    <ol>${findings.map(f => typeof f === 'string'
      ? `<li>${esc(f)}</li>`
      : `<li><b>${esc(f.title)}</b>${(f.rules ?? []).map(no => ` <a class="rule-badge" href="#rule-${esc(no)}">${esc(no)}</a>`).join('')}<p>${esc(f.body)}</p></li>`).join('')}</ol>
  </section>`;
}

function limitsHtml() {
  const limits = cfg.limits ?? [];
  if (!limits.length) return '';
  return `<section class="panel"><h2>調査範囲・制約</h2><ul>${limits.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
}

function levelsHtml() {
  if (!levels.length) return '';
  return `<section class="panel"><h2>区分</h2><div class="levels">${levels.map(l => `
    <div><span class="level" style="--level:${esc(l.color ?? '#59636e')}">${esc(l.name)}</span>${esc(l.desc ?? '')}</div>`).join('')}</div></section>`;
}

function textFragment(url, phrase) {
  return `${url.split('#')[0]}#:~:text=${encodeURIComponent(phrase)}`;
}

function ruleHtml(rule) {
  const level = levelMap[rule.level] ?? { name: rule.level, color: '#59636e' };
  const evidence = rule.evidence.map(ev => evidenceHtml(rule, ev)).join('');
  return `
  <article class="rule" id="rule-${esc(rule.no)}">
    <header>
      <span class="rule-no">${esc(rule.no)}</span>
      <span class="level" style="--level:${esc(level.color)}">${esc(level.name)}</span>
      <h2>${esc(rule.title)}</h2>
    </header>
    ${rule.summary ? `<p class="summary">${esc(rule.summary)}</p>` : ''}
    ${evidence}
  </article>`;
}

function evidenceHtml(rule, ev) {
  const c = captures.captures[ev.id];
  const boxes = c.highlights.map((h, i) => h.rects.map((r, j) => `
    <div class="box" style="left:${pct(r.x)};top:${pct(r.y)};width:${pct(r.w)};height:${pct(r.h)}">
      ${j === 0 ? `<span class="box-no">${i + 1}</span>` : ''}
    </div>`).join('')).join('');
  const bubbles = ev.highlights.map((h, i) => `
    <div class="bubble">
      <span class="bubble-no">${i + 1}</span>
      <b>${esc(h.note)}</b>
      <blockquote>${esc(h.phrase)}</blockquote>
      <a href="${esc(textFragment(c.url, h.phrase))}" target="_blank" rel="noopener">元のページのこの文へ</a>
    </div>`).join('');
  const headingBox = c.headingBox ? `
    <div class="heading-box" style="left:${pct(c.headingBox.x)};top:${pct(c.headingBox.y)};width:${pct(c.headingBox.w)};height:${pct(c.headingBox.h)}">
      <span class="heading-label">見出し「${esc(c.heading)}」</span>
    </div>` : '';

  return `
  <section class="evidence" id="ev-${esc(ev.id)}">
    <header class="copy-banner">
      <div><a href="#top">一覧に戻る</a></div>
      <div class="meta">
        <div><b>保存ページ</b> ${esc(c.pageTitle ?? c.heading)}</div>
        <div><b>元ページ</b> <a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a></div>
        <div><b>発行元</b> ${esc(sourceName(c.url))}</div></div>
        <div><b>撮影日</b> ${esc(c.capturedAt)}</div>
      </div>
    </header>
    <div class="evidence-shot">
      <div class="image-wrap">
        <img src="${esc(imageSrc(ev.id + '.png'))}" alt="${esc(c.heading)} のキャプチャ">
        ${headingBox}${boxes}
      </div>
      <div class="bubbles">${bubbles}</div>
    </div>
  </section>`;
}

function collectDocuments() {
  const docs = new Map();
  for (const rule of cfg.rules) {
    for (const ev of rule.evidence) {
      const c = captures.captures[ev.id];
      const key = c.pageShot.file;
      if (!docs.has(key)) docs.set(key, {
        shot: c.pageShot,
        url: c.url.split('#')[0],
        title: c.pageTitle ?? c.heading,
        items: [],
      });
      docs.get(key).items.push({ rule, ev, c });
    }
  }
  return [...docs.values()];
}

function documentHtml(doc, index) {
  const rules = [...new Map(doc.items.map(x => [x.rule.no, x.rule])).values()];
  const palette = ['#d1242f', '#8250df', '#0969da', '#1a7f37', '#bc4c00', '#bf3989'];
  const colorOf = Object.fromEntries(rules.map((r, i) => [r.no, palette[i % palette.length]]));

  const refs = doc.items.map(({ rule, ev, c }) => `
    <li><a href="#mark-${esc(ev.id)}"><span class="rule-badge" style="--badge:${esc(colorOf[rule.no])}">${esc(rule.no)}</span>${esc(rule.title)}</a>
      <span class="refsec">見出し「${esc(c.heading)}」</span></li>`).join('');

  const marks = [];
  const bubbles = [];
  for (const { rule, ev, c } of doc.items) {
    const color = colorOf[rule.no];
    marks.push(`<div class="anchor" id="mark-${esc(ev.id)}" style="left:${pct(c.onPage.clip.x)};top:${pct(c.onPage.clip.y)}"></div>`);
    c.onPage.highlights.forEach((rects, i) => {
      rects.forEach((r, j) => marks.push(`
        <div class="page-box" style="--frame:${esc(color)};left:${pct(r.x)};top:${pct(r.y)};width:${pct(r.w)};height:${pct(r.h)}">
          ${j === 0 ? `<span class="page-box-no">${esc(rule.no)}-${i + 1}</span>` : ''}
        </div>`));
      const h = ev.highlights[i];
      bubbles.push(`
        <div class="page-bubble" style="--frame:${esc(color)}">
          <span class="rule-badge" style="--badge:${esc(color)}">${esc(rule.no)}</span>
          <b>${esc(h.note)}</b>
          <blockquote>${esc(h.phrase)}</blockquote>
          <a href="${esc(textFragment(c.url, h.phrase))}" target="_blank" rel="noopener">元の文へ</a>
        </div>`);
    });
  }

  return `
  <article class="document" id="document-${index + 1}">
    <header class="copy-banner">
      <div><a href="#top">一覧に戻る</a></div>
      <div class="meta">
        <div><b>保存ページ</b> ${esc(doc.title)}</div>
        <div><b>元ページ</b> <a href="${esc(doc.url)}" target="_blank" rel="noopener">${esc(doc.url)}</a></div>
        <div><b>発行元</b> ${esc(sourceName(doc.url))}</div>
        <div><b>撮影</b> ${esc(doc.shot.capturedAt)}・${doc.shot.w}×${doc.shot.h}px</div>
      </div>
    </header>
    <div class="document-content">
      <div class="refs">
        <b>このページを根拠にしているルール</b>
        <ul>${refs}</ul>
      </div>
      <div class="document-shot">
        <div class="image-wrap page-image">
          <img src="${esc(imageSrc(doc.shot.file))}" alt="${esc(doc.title)} の全体キャプチャ">
          ${marks.join('')}
        </div>
        <div class="bubbles">${bubbles.join('')}</div>
      </div>
    </div>
  </article>`;
}

const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../assets/style.css'), 'utf8');
const nCaptures = cfg.rules.reduce((n, r) => n + r.evidence.length, 0);
const nHighlights = cfg.rules.reduce((n, r) => n + r.evidence.reduce((m, ev) => m + ev.highlights.length, 0), 0);

const tocRules = cfg.rules.map(r => `
  <li><a href="#rule-${esc(r.no)}"><span class="rule-badge">${esc(r.no)}</span>${esc(r.title)}</a></li>`).join('');
const docs = collectDocuments();
const nPages = docs.length;
const tocDocs = docs.map((d, i) => `
  <li><a href="#document-${i + 1}">${esc(d.title)}</a><span class="refsec">${esc(sourceName(d.url))}</span></li>`).join('');

const linksHtml = cfg.links?.length
  ? `<section class="panel"><h2>調査記録</h2><ul>${cfg.links.map(x => `<li><a href="${esc(x.href)}">${esc(x.label)}</a>${x.text ? `：${esc(x.text)}` : ''}${x.note ? `（${esc(x.note)}）` : ''}</li>`).join('')}</ul></section>`
  : '';

const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(cfg.title)}</title>
<style>${css}</style>
</head>
<body>
<a class="to-top" href="#top">一覧へ</a>
<main class="content wide" id="top">
  <h1>${esc(cfg.title)}</h1>
  ${cfg.lead ? `<p class="lead">${esc(cfg.lead)}</p>` : ''}

  ${answerHtml()}
  ${findingsHtml()}
  ${limitsHtml()}
  ${levelsHtml()}
  ${linksHtml}

  <section class="panel record">
    <h2>収録内容</h2>
    <table class="meta">
      <tr><th>収録</th><td>${nCaptures} 件の根拠、${nHighlights} 個の原文、${nPages} ページ</td></tr>
      <tr><th>保存日</th><td>${esc(cfg.retrieved ?? '')}</td></tr>
    </table>
  </section>

  <section class="panel">
    <h2>収録したルール</h2>
    <ul class="toc">${tocRules}</ul>
  </section>
  <section class="panel">
    <h2>収録したドキュメント</h2>
    <ul class="toc">${tocDocs}</ul>
  </section>
  <section class="panel legend">
    <h2>図の見方</h2>
    <div><span class="legend-box">赤い枠</span> 根拠文の位置。枠の左にある番号が右側の吹き出しの番号と対応する</div>
    <div><span class="legend-heading">青い帯</span> 根拠が属する見出し。名前は帯の上のラベルに表示する</div>
    <div><span class="rule-badge">A-1</span> ルール番号。回答・事実・ページ一覧からこの番号で根拠へ飛べる</div>
  </section>
</main>

<section class="report-section" id="rules">
  <main class="content wide">
    <h2>ルールごとの根拠</h2>
    ${cfg.rules.map(ruleHtml).join('\n')}
  </main>
</section>

<section class="report-section" id="documents">
  <main class="content wide">
    <h2>ドキュメントごとの根拠</h2>
    ${docs.map(documentHtml).join('\n')}
  </main>
</section>

<footer class="footer">${esc(cfg.footer ?? '公式ページの内容は調査時点のもので、更新により変わる場合があります。')}</footer>
</body>
</html>`;

mkdirSync(resolve(dir), { recursive: true });
const reportOut = resolve(dir, reportFile);
writeFileSync(reportOut, html);
console.log(`wrote ${reportOut} (single self-contained HTML)`);
console.log(`${cfg.rules.length} rules, ${nCaptures} captures, ${nPages} pages, ${nHighlights} highlights`);
