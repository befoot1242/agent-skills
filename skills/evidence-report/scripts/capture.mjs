// Captures each cited section as a PNG and records where each evidence phrase sits (as ratios of the image),
// plus one full-page JPEG per page. The page itself is never modified; boxes are drawn later by build.mjs.
// Usage: node capture.mjs <config> [--only id1,id2]   (--only re-captures those ids and keeps the rest)
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from './cdp.mjs';
import { loadConfig } from './config.mjs';

const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
const only = onlyAt >= 0 ? new Set(args.splice(onlyAt, 2)[1].split(',')) : null;
const { cfg, capture: copt, paths } = await loadConfig(args[0]);
mkdirSync(paths.img, { recursive: true });

function localStamp(d = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} UTC${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

// Runs inside the page. Finds the section, locates each phrase with a DOM Range, returns document coordinates.
function measure({ anchor, phrases, from, contentSelector, versionPattern }) {
  window.scrollTo(0, 0);
  const pick = sel => sel.split(',').map(s => s.trim()).map(s => document.querySelector(s)).find(Boolean);
  const root = pick(contentSelector) ?? document.body;
  let h = null, blocks = [];
  if (anchor) {
    h = document.getElementById(anchor) ?? document.querySelector(`[name="${CSS.escape(anchor)}"]`);
    if (!h) return { error: `heading #${anchor} not found` };
    // The id may sit on an <a> inside the heading or on a wrapping <section>.
    if (!/^H\d$/.test(h.tagName)) h = h.closest('h1,h2,h3,h4,h5,h6') ?? h;
    if (/^H\d$/.test(h.tagName)) {
      const level = +h.tagName[1];
      for (let el = h.nextElementSibling; el; el = el.nextElementSibling) {
        const m = /^H(\d)$/.exec(el.tagName);
        if (m && +m[1] <= level) break;
        blocks.push(el);
      }
      if (!blocks.length) { const sec = h.closest('section'); if (sec) blocks = [...sec.children].filter(e => e !== h && !e.contains(h)); }
    } else {
      blocks = [...h.children];
    }
  } else {
    blocks = [...root.children];
    from = 'highlight';
  }
  const docRect = r => ({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
  const found = [];
  for (const phrase of phrases) {
    let hit = null;
    for (const block of blocks) {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      let norm = '', map = [], prevSpace = false;
      for (let n; (n = walker.nextNode());) {
        const t = n.nodeValue;
        for (let i = 0; i < t.length; i++) {
          const space = /\s/.test(t[i]);
          if (space && prevSpace) continue;
          norm += space ? ' ' : t[i];
          map.push([n, i]);
          prevSpace = space;
        }
      }
      const at = norm.indexOf(phrase);
      if (at < 0) continue;
      const [sn, so] = map[at];
      const [en, eo] = map[at + phrase.length - 1];
      const range = document.createRange();
      range.setStart(sn, so);
      range.setEnd(en, eo + 1);
      // One rect per inline element (bold, code): merge rects on the same line into one box.
      const lines = [];
      for (const r of [...range.getClientRects()].filter(r => r.width > 1 && r.height > 1).map(docRect)) {
        const mid = r.y + r.h / 2;
        const line = lines.find(l => mid > l.y && mid < l.y + l.h);
        if (!line) { lines.push({ ...r }); continue; }
        const x2 = Math.max(line.x + line.w, r.x + r.w), y2 = Math.max(line.y + line.h, r.y + r.h);
        line.x = Math.min(line.x, r.x); line.y = Math.min(line.y, r.y);
        line.w = x2 - line.x; line.h = y2 - line.y;
      }
      // Pad each box a little so the drawn border sits outside the glyphs instead of on them.
      for (const l of lines) { l.x -= 4; l.y -= 3; l.w += 8; l.h += 6; }
      hit = { phrase, rects: lines, block: docRect(block.getBoundingClientRect()) };
      break;
    }
    if (!hit) return { error: `phrase not found in ${anchor ? '#' + anchor : 'page'}: "${phrase}"` };
    found.push(hit);
  }
  const head = h ? docRect(h.getBoundingClientRect()) : null;
  // Horizontal crop: the union of the heading and the cited blocks, so side margins and sidebars stay out.
  const spans = [...found.map(f => f.block), ...(head && from !== 'highlight' ? [head] : [])];
  const left = Math.min(...spans.map(r => r.x)), right = Math.max(...spans.map(r => r.x + r.w));
  const content = { left: left - scrollX, width: right - left };
  const top = (from === 'highlight' || !head ? Math.min(...found.map(f => f.block.y)) : head.y) - 20;
  const bottom = Math.max(...found.map(f => f.block.y + f.block.h)) + 20;
  const page = { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight };
  // 40px left gutter: the box number badges are drawn there, outside the page text.
  const x0 = Math.max(0, content.left + scrollX - 40);
  const clip = { x: x0, y: Math.max(0, top), width: Math.min(page.w - x0, content.width + 64), height: bottom - Math.max(0, top) };
  const rel = r => ({ x: (r.x - clip.x) / clip.width, y: (r.y - clip.y) / clip.height, w: r.w / clip.width, h: r.h / clip.height });
  const relPage = r => ({ x: r.x / page.w, y: r.y / page.h, w: (r.w ?? r.width) / page.w, h: (r.h ?? r.height) / page.h });
  const vre = new RegExp(versionPattern, 'i');
  const version = [...document.querySelectorAll('header button, header a, nav button, nav a, .VPNavBar button, .VPNavBar a')]
    .map(e => e.textContent.trim()).find(t => vre.test(t)) ?? null;
  return {
    heading: (h?.textContent ?? document.title).replace(/[​#¶]/g, '').trim(),
    pageTitle: document.title,
    version,
    clip,
    headingBox: from === 'highlight' || !head ? null : rel(head),
    highlights: found.map(f => ({ phrase: f.phrase, rects: f.rects.map(rel) })),
    page,
    onPage: { clip: relPage(clip), highlights: found.map(f => f.rects.map(relPage)) },
  };
}

const slugOf = url => { const u = new URL(url); return `page-${`${u.host}${u.pathname}`.replace(/\W+/g, '-').replace(/^-|-$/g, '')}`; };

const prev = only && existsSync(paths.captures) ? JSON.parse(readFileSync(paths.captures, 'utf8')) : null;
const out = {
  capturedFrom: `headless browser, ${copt.width}px wide, ${copt.theme ?? 'default'} theme`,
  startedAt: localStamp(),
  pages: only ? { ...prev?.pages } : {},
  captures: only ? { ...prev?.captures } : {},
};
const b = await launch(copt);
let failed = 0, done = 0;
const fresh = new Set();
try {
  for (const rule of cfg.rules) {
    for (const ev of rule.evidence) {
      if (only && !only.has(ev.id)) continue;
      await b.goto(ev.url);
      const m = await b.evaluate(measure, {
        anchor: ev.anchor ?? null, phrases: ev.highlights.map(x => x.phrase), from: ev.from,
        contentSelector: ev.contentSelector ?? copt.contentSelector, versionPattern: copt.versionPattern ?? '^v\\d+(\\.[\\dx]+)*$',
      });
      if (m.error) { console.log(`FAIL ${ev.id}: ${m.error}`); failed++; continue; }
      const shot = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...m.clip, scale: 1 } });
      writeFileSync(join(paths.img, `${ev.id}.png`), Buffer.from(shot.data, 'base64'));
      // One full-page image per page (taken once per run). If the page height changed since, take a separate one.
      let ps = out.pages[ev.url];
      if (!ps || !fresh.has(ev.url) || ps.h !== m.page.h) {
        const file = ps && fresh.has(ev.url) ? `page-${ev.id}.jpg` : `${slugOf(ev.url)}.jpg`;
        await b.setScale(1);
        const full = await b.send('Page.captureScreenshot', {
          format: 'jpeg', quality: 82, captureBeyondViewport: true, clip: { x: 0, y: 0, width: m.page.w, height: m.page.h, scale: 1 },
        });
        await b.setScale(copt.scale);
        writeFileSync(join(paths.img, file), Buffer.from(full.data, 'base64'));
        ps = { file, w: m.page.w, h: m.page.h, capturedAt: localStamp() };
        if (!fresh.has(ev.url)) { out.pages[ev.url] = ps; fresh.add(ev.url); }
      }
      out.captures[ev.id] = { url: ev.anchor ? `${ev.url}#${ev.anchor}` : ev.url, capturedAt: localStamp(), pageShot: ps, ...m };
      done++;
      console.log(`OK   ${ev.id}  ${Math.round(m.clip.width)}x${Math.round(m.clip.height)}  "${m.heading}"${m.version ? `  ${m.version}` : ''}`);
    }
  }
} finally {
  await b.close();
}
out.finishedAt = localStamp();
if (only && prev) out.startedAt = `${prev.startedAt}（一部 ${out.startedAt} に再撮影）`;
writeFileSync(paths.captures, JSON.stringify(out, null, 2));
console.log(`\n${done} captured, ${failed} failed -> ${paths.captures}`);
process.exit(failed ? 1 : 0);
