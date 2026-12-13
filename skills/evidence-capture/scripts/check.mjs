// Opens the two generated pages in the headless browser and checks them; optionally saves screenshots.
// Usage: node check.mjs <config> [--shots <dir>]
// Checks: the page rendered, every image loaded, every highlight box and bubble exists, every in-page link resolves.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './cdp.mjs';
import { loadConfig } from './config.mjs';

const args = process.argv.slice(2);
const si = args.indexOf('--shots');
const shots = si >= 0 ? resolve(args.splice(si, 2)[1]) : null;
const { cfg, dir, paths } = await loadConfig(args[0]);
const expectHl = cfg.rules.reduce((n, r) => n + r.evidence.reduce((m, ev) => m + ev.highlights.length, 0), 0);
if (shots) mkdirSync(shots, { recursive: true });

const b = await launch({ width: 1400, scale: 1, waitMs: 800 });
let bad = 0;
try {
  for (const [kind, file] of [['rules', paths.rulesHtml], ['pages', paths.pagesHtml]]) {
    await b.goto(pathToFileURL(resolve(dir, file)).href);
    const r = await b.evaluate(async () => {
      for (const img of document.images) { img.loading = 'eager'; if (!img.complete) await new Promise(res => { img.onload = img.onerror = res; }); }
      dispatchEvent(new Event('resize'));
      const ids = new Set([...document.querySelectorAll('[id]')].map(e => e.id));
      return {
        rendered: document.getElementById('app')?.children.length ?? 0,
        rules: document.querySelectorAll('.rule').length,
        docs: document.querySelectorAll('.doc').length,
        bubbles: document.querySelectorAll('.bubble').length,
        brokenImages: [...document.images].filter(i => !i.naturalWidth).map(i => i.getAttribute('src').slice(0, 80)),
        brokenLinks: [...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href').slice(1)).filter(id => id && !ids.has(decodeURIComponent(id))),
        height: document.documentElement.scrollHeight,
      };
    });
    const problems = [];
    if (!r.rendered) problems.push('page did not render (script error?)');
    if (kind === 'rules' && r.rules !== cfg.rules.length) problems.push(`rules ${r.rules} != ${cfg.rules.length}`);
    if (r.bubbles !== expectHl) problems.push(`bubbles ${r.bubbles} != highlights ${expectHl}`);
    if (r.brokenImages.length) problems.push(`broken images: ${r.brokenImages.join(', ')}`);
    if (r.brokenLinks.length) problems.push(`broken in-page links: ${r.brokenLinks.join(', ')}`);
    console.log(`${problems.length ? 'NG' : 'OK'}  ${file}  rules=${r.rules} docs=${r.docs} bubbles=${r.bubbles}${problems.map(p => `\n    - ${p}`).join('')}`);
    bad += problems.length;
    if (shots) {
      // Top of the page plus the first evidence block, for a visual check of boxes and bubbles.
      for (const [name, sel] of [['top', 'main'], ['first', '.shot']]) {
        const y = await b.evaluate(sel => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect().top + scrollY : 0; }, sel);
        const shot = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y, width: 1400, height: Math.min(1600, r.height - y), scale: 1 } });
        const out = join(shots, `${kind}-${name}.png`);
        writeFileSync(out, Buffer.from(shot.data, 'base64'));
        console.log(`    shot: ${out}`);
      }
    }
  }
} finally {
  await b.close();
}
process.exit(bad ? 1 : 0);
