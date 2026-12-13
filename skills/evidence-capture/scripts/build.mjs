// Fills the two HTML templates with the config and captures.json. No HTML is generated here: the templates
// render everything in the browser from the embedded JSON, so a new project only needs a new config.
// Usage: node build.mjs <config> [--inline]   (--inline embeds the images as data URIs: one self-contained file each)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadConfig } from './config.mjs';

const args = process.argv.slice(2);
const inline = args.includes('--inline');
const { cfg, dir, paths } = await loadConfig(args.find(a => !a.startsWith('--')));
if (!existsSync(paths.captures)) throw new Error(`${paths.captures} not found; run capture.mjs first`);
const cap = JSON.parse(readFileSync(paths.captures, 'utf8'));

const missing = cfg.rules.flatMap(r => r.evidence.filter(ev => !cap.captures[ev.id]).map(ev => ev.id));
if (missing.length) throw new Error(`no capture for: ${missing.join(', ')}; run capture.mjs (or --only ${missing.join(',')})`);

// Images each page references: zoomed shots for the rule view, full-page shots for the page view.
const evs = cfg.rules.flatMap(r => r.evidence);
const wanted = { rules: new Set(evs.map(ev => `${ev.id}.png`)), pages: new Set(evs.map(ev => cap.captures[ev.id].pageShot.file)) };
const imagesFor = kind => {
  const images = {};
  for (const f of wanted[kind]) {
    const p = join(paths.img, f);
    if (!existsSync(p)) throw new Error(`image missing: ${p}`);
    images[f] = inline ? `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(p).toString('base64')}` : `${paths.imgRel}/${f}`;
  }
  return images;
};

const tpl = new URL('../templates/', import.meta.url);
const read = f => readFileSync(new URL(f, tpl), 'utf8');
const { capture: _omit, ...meta } = cfg;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

for (const [kind, out, suffix] of [['rules', paths.rulesHtml, 'ルール単位'], ['pages', paths.pagesHtml, 'ドキュメント単位']]) {
  const data = { config: meta, cap, images: imagesFor(kind), files: { rules: paths.rulesHtml, pages: paths.pagesHtml } };
  // "<" is escaped so no string in the data can close the <script> element.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const html = read(`${kind}.html`)
    .split('/*__BASE_CSS__*/').join(read('base.css'))
    .split('/*__COMMON_JS__*/').join(read('common.js'))
    .split('__TITLE__').join(esc(`${cfg.title} ${suffix}`))
    .split('__EVIDENCE_DATA__').join(json);
  writeFileSync(resolve(dir, out), html);
  console.log(`wrote ${resolve(dir, out)}`);
}
const nEv = cfg.rules.reduce((n, r) => n + r.evidence.length, 0);
console.log(`${cfg.rules.length} rules, ${nEv} captures, ${Object.keys(cap.pages).length} pages${inline ? ', images inlined' : ''}`);
