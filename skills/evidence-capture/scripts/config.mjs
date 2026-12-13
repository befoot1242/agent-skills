// Loads an evidence config (.json or .mjs with `export default`) and resolves its paths.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadConfig(path) {
  if (!path) throw new Error('usage: node <script> <evidence.config.(json|mjs)> [...]');
  const abs = resolve(path);
  const cfg = abs.endsWith('.json')
    ? JSON.parse(readFileSync(abs, 'utf8'))
    : (await import(pathToFileURL(abs).href)).default;
  if (!cfg?.rules?.length) throw new Error(`${path}: "rules" is empty`);
  const dir = dirname(abs);
  const ids = new Set();
  for (const r of cfg.rules) {
    if (!r.no || !r.title || !r.level) throw new Error(`rule needs no/title/level: ${JSON.stringify(r).slice(0, 120)}`);
    if (!r.evidence?.length) throw new Error(`rule ${r.no} has no evidence`);
    for (const ev of r.evidence) {
      if (!ev.id || !ev.url || !ev.highlights?.length) throw new Error(`evidence in rule ${r.no} needs id/url/highlights`);
      if (ids.has(ev.id)) throw new Error(`duplicate evidence id ${ev.id}`);
      ids.add(ev.id);
    }
  }
  const slug = cfg.slug ?? 'evidence';
  return {
    cfg,
    dir,
    capture: { width: 1280, scale: 2, theme: 'light', localStorage: {}, waitMs: 1500, contentSelector: '.vp-doc, article, main, body', ...cfg.capture },
    paths: {
      captures: resolve(dir, cfg.capturesFile ?? 'captures.json'),
      img: resolve(dir, cfg.imgDir ?? 'img'),
      imgRel: (cfg.imgDir ?? 'img').replace(/\\/g, '/').replace(/\/$/, ''),
      rulesHtml: cfg.output?.rules ?? `${slug}-rules-evidence.html`,
      pagesHtml: cfg.output?.pages ?? `${slug}-pages-evidence.html`,
    },
  };
}
