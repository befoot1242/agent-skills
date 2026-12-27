// Helpers for choosing evidence phrases. They print the page as the capture script will see it.
//   node inspect.mjs headings <url>                       list headings with their ids (anchor candidates)
//   node inspect.mjs section  <url> <anchor> [...]        print the text of a section, block by block
//   node inspect.mjs find     <url> <phrase> [...]        print the nearest heading id above each phrase
// Optional: --selector "<css>" (content area; default ".vp-doc, article, main, body")
import { launch } from './cdp.mjs';

const argv = process.argv.slice(2);
const si = argv.indexOf('--selector');
const selector = si >= 0 ? argv.splice(si, 2)[1] : '.vp-doc, article, main, body';
const [cmd, url, ...rest] = argv;
if (!['headings', 'section', 'find'].includes(cmd) || !url) {
  console.log('usage: node inspect.mjs headings|section|find <url> [...]');
  process.exit(2);
}
const b = await launch();
try {
  await b.goto(url);
  const out = await b.evaluate(({ cmd, rest, selector }) => {
    const root = selector.split(',').map(s => document.querySelector(s.trim())).find(Boolean) ?? document.body;
    const clean = s => s.replace(/\s+/g, ' ').replace(/[​¶]/g, '').trim();
    const hs = [...root.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    const idOf = h => h.id || h.querySelector('[id]')?.id || h.closest('section[id]')?.id || '';
    if (cmd === 'headings') return hs.map(h => `${'  '.repeat(+h.tagName[1] - 1)}${h.tagName} #${idOf(h)}  ${clean(h.textContent)}`).join('\n');
    if (cmd === 'section') return rest.map(anchor => {
      let h = document.getElementById(anchor);
      if (!h) return `NO HEADING #${anchor}`;
      if (!/^H\d$/.test(h.tagName)) h = h.closest('h1,h2,h3,h4,h5,h6') ?? h;
      const level = /^H(\d)$/.test(h.tagName) ? +h.tagName[1] : 1;
      const lines = [`===== #${anchor}  ${clean(h.textContent)}`];
      for (let el = h.nextElementSibling; el; el = el.nextElementSibling) {
        const m = /^H(\d)$/.exec(el.tagName);
        if (m && +m[1] <= level) break;
        lines.push(`[${el.tagName.toLowerCase()}] ${clean(el.textContent)}`);
      }
      return lines.join('\n').slice(0, 4000);
    }).join('\n\n');
    return rest.map(p => {
      const blocks = [...root.querySelectorAll('p, li, td, blockquote, pre, .line, div.custom-block')];
      const hit = blocks.find(e => clean(e.textContent).includes(p));
      if (!hit) return `NOT FOUND: ${p}`;
      const before = hs.filter(h => h.compareDocumentPosition(hit) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
      return `${before?.tagName}#${before ? idOf(before) : ''} <- [${hit.tagName.toLowerCase()}] ${clean(hit.textContent).slice(0, 300)}`;
    }).join('\n');
  }, { cmd, rest, selector });
  console.log(out);
} finally {
  await b.close();
}
