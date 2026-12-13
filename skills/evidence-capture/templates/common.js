// Shared by both templates. D is the data build.mjs embedded: { config, cap, images, files }.
const D = JSON.parse(document.getElementById('evidence-data').textContent);
const C = D.config, CAP = D.cap;

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pct = v => `${(v * 100).toFixed(3)}%`;
const textFragment = (url, phrase) => `${url.includes('#') ? url : url + '#'}:~:text=${encodeURIComponent(phrase).replace(/-/g, '%2D')}`;
const imgSrc = f => D.images[f];

const LEVEL_DEFAULTS = [['必須', '#d1242f'], ['must', '#d1242f'], ['推奨', '#1a7f37'], ['should', '#1a7f37'], ['rec', '#1a7f37']];
function levelColor(name) {
  const l = (C.levels || []).find(l => l.name === name);
  if (l && l.color) return l.color;
  const d = LEVEL_DEFAULTS.find(([p]) => String(name).toLowerCase().startsWith(p));
  return d ? d[1] : '#9a6700';
}
const levelBadge = name => `<span class="level" style="--lc:${levelColor(name)}">${esc(name)}</span>`;
function sourceName(url) {
  const s = (C.sources || []).find(s => url.startsWith(s.match));
  return s ? s.name : new URL(url).host;
}
const versionBadge = v => v ? ` <span class="ver">${esc(v)}</span>` : '';

function versionsText() {
  const seen = new Map();
  for (const c of Object.values(CAP.captures)) if (c.version) seen.set(sourceName(c.url), c.version);
  return [...seen].map(([s, v]) => `${esc(s)} は ${esc(v)}`).join('、');
}

function principlesPanel() {
  const ps = C.principles || [];
  const lv = (C.levels || []).filter(l => l.desc);
  if (!ps.length && !lv.length) return '';
  return `
  <section class="panel">
    <h2>${esc(C.principlesTitle || '基本思想')}</h2>
    ${ps.length ? `<ol class="principles">${ps.map(p => typeof p === 'string' ? `<li>${esc(p)}</li>` : `<li><b>${esc(p.title)}</b>${esc(p.body || '')}</li>`).join('')}</ol>` : ''}
    ${lv.length ? `<div class="levels">${lv.map(l => `<div>${levelBadge(l.name)}${esc(l.desc)}</div>`).join('')}</div>` : ''}
  </section>`;
}

function recordPanel(extraRows) {
  const links = (C.links || []).map(l => `
      <tr><th>${esc(l.label)}</th><td><a href="${esc(l.href)}">${esc(l.text || l.href)}</a>${l.note ? `。${esc(l.note)}` : ''}</td></tr>`).join('');
  const reproduce = C.reproduce || 'evidence-capture スキルの capture.mjs で撮影し直し、build.mjs で両方の資料を作り直せます。ページの文言が変わって根拠の文が見つからない場合、撮影スクリプトはその文を名指しして失敗します。';
  return `
  <section class="panel">
    <h2>調査の記録</h2>
    <table class="meta">
      <tr><th>調査日時</th><td>${esc(CAP.startedAt)} から ${esc(CAP.finishedAt)} まで</td></tr>
      <tr><th>撮影方法</th><td>${esc(CAP.capturedFrom)}。ページ自体には手を加えていません。枠と吹き出しは、この資料の側で画像の上に重ねて描いています。</td></tr>${extraRows}${links}
      <tr><th>関連する資料</th><td><a href="${esc(D.files.rules)}">ルール単位の根拠資料</a>、<a href="${esc(D.files.pages)}">ドキュメント単位の根拠資料</a></td></tr>
      <tr><th>再現手順</th><td>${esc(reproduce)}</td></tr>
    </table>
  </section>`;
}

const footerHtml = () => `<footer>${esc(C.footer || 'キャプチャは各ページを撮影した時点のものです。最新の内容は元のページで確認してください。')}</footer>`;

function svgEl(name, attrs, color) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (color) { if (name === 'path') e.style.stroke = color; else e.style.fill = color; }
  return e;
}
