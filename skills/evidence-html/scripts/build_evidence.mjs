// 根拠集HTML 生成スクリプト（設定ファイル駆動・単一HTML出力）
//
// 使い方:
//   node build_evidence.mjs <config.json> <out.html>
//
// 設定ファイルの書き方は references/config-schema.md を参照。
// - type "markdown" のページ: 公式リポジトリの原稿(Markdown)を HTML に変換し、根拠箇所に印を付ける
// - type "shots" のページ: 本文を複製せず、画面キャプチャに根拠箇所の枠を重ねる
// 画像はすべて data URI で埋め込み、1ファイルで完結する HTML を出力する。
import MarkdownIt from 'markdown-it'
import container from 'markdown-it-container'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [, , CONFIG, OUTFILE] = process.argv
if (!CONFIG || !OUTFILE) { console.error('usage: node build_evidence.mjs <config.json> <out.html>'); process.exit(1) }
const CFG_DIR = path.dirname(path.resolve(CONFIG))
const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'))
const rel = (p) => path.resolve(CFG_DIR, p)
const SRC = rel(cfg.srcRoot ?? '.')
const CAPS = rel(cfg.capsDir ?? '.')
const RETRIEVED = cfg.retrieved
const REPOS = cfg.repos ?? {}
const KIND = cfg.kinds ?? { rec: { label: '推奨', class: 'rec' }, opt: { label: '選択肢', class: 'opt' }, must: { label: '必須', class: 'must' } }
const RULES = cfg.rules
const RULE = Object.fromEntries(RULES.map((r) => [r.id, r]))
const HERE = path.dirname(fileURLToPath(import.meta.url))
const CSS = fs.readFileSync(cfg.css ? rel(cfg.css) : path.join(HERE, '../assets/style.css'), 'utf8')

// ---------------------------------------------------------------- 共通
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const slug = (s) => s.trim().toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-')
const ghUrl = (p, line) => `https://github.com/${REPOS[p.repo].name}/blob/${REPOS[p.repo].commit}/${p.file}${line ? `#L${line}` : ''}`
const blank = (L, a, b) => { for (let k = a; k <= b && k < L.length; k++) L[k] = '' }

const imgCache = {}
function imageInfo(file) {
  if (imgCache[file]) return imgCache[file]
  const buf = fs.readFileSync(path.join(CAPS, file))
  let w, h, mime
  if (buf.readUInt32BE(0) === 0x89504e47) { mime = 'image/png'; w = buf.readUInt32BE(16); h = buf.readUInt32BE(20) } else if (buf[0] === 0xff && buf[1] === 0xd8) {
    mime = 'image/jpeg'
    let o = 2
    while (o < buf.length) {
      if (buf[o] !== 0xff) { o++; continue }
      const mk = buf[o + 1], len = buf.readUInt16BE(o + 2)
      if (mk >= 0xc0 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) { h = buf.readUInt16BE(o + 5); w = buf.readUInt16BE(o + 7); break }
      o += 2 + len
    }
  } else throw new Error(`未対応の画像形式: ${file}`)
  return (imgCache[file] = { w, h, uri: `data:${mime};base64,${buf.toString('base64')}` })
}

const results = []
const counter = {}
const nextId = (r) => { counter[r] = (counter[r] ?? 0) + 1; return `ev-${r}-${counter[r]}` }
const ruleText = (rs) => rs.map((r) => esc(RULE[r].text)).join(' ／ ')
const badges = (rs) => rs.map((r) => `<a class="rule-badge" href="#${r}" title="一覧で ${r} を見る">${r}</a>`).join('')
const head = (m, evId, withId) => `
<div class="ev-head"${withId ? ` id="${evId}"` : ''}>
  ${badges(m.rules)}
  <span class="ev-rule">${ruleText(m.rules)}</span>
  <span class="ev-note">${esc(m.note)}</span>
  <a class="ev-self" href="#${evId}" title="この根拠へのリンク">#</a>
</div>`

// ---------------------------------------------------------------- 原稿の前処理(行数は保つ)
function preprocess(src, pp = {}) {
  const L = src.split('\n')
  if (pp.frontMatter !== false && L[0] === '---') { let j = 1; while (j < L.length && L[j] !== '---') j++; blank(L, 0, j) }
  if (pp.langsSections) {
    // Playwright 形式「* langs: a, b」: 指定言語を含まない節を除く
    for (let i = 0; i < L.length; i++) {
      const m = L[i].match(/^\* langs: (.*)$/)
      if (!m) continue
      const langs = m[1].split(',').map((s) => s.trim())
      let h = i - 1
      while (h >= 0 && !/^#+ /.test(L[h])) h--
      if (langs.includes(pp.langsSections) || h < 0) { L[i] = ''; continue }
      const level = L[h].match(/^#+/)[0].length
      let e = i + 1
      while (e < L.length && !(new RegExp(`^#{1,${level}} `).test(L[e]))) e++
      blank(L, h, e - 1)
    }
  }
  for (const pat of pp.removeLines ?? []) { const re = new RegExp(pat); for (let i = 0; i < L.length; i++) if (re.test(L[i])) L[i] = '' }
  if (pp.stripJsxTags?.length) {
    const re = new RegExp(`^\\s*<\\/?(${pp.stripJsxTags.join('|')})\\b`)
    for (let i = 0; i < L.length; i++) {
      if (!re.test(L[i])) continue
      let e = i
      while (e < L.length && !/>\s*$/.test(L[e])) e++
      blank(L, i, e); i = e
    }
  }
  // コードブロックの取捨
  const keep = pp.keepFenceLangs, drop = pp.dropFenceLangs, dropInfo = pp.dropFenceInfo && new RegExp(pp.dropFenceInfo)
  if (keep || drop || dropInfo) {
    for (let i = 0; i < L.length; i++) {
      const m = L[i].match(/^```(\S*)(.*)$/)
      if (!m) continue
      let e = i + 1
      while (e < L.length && !/^```\s*$/.test(L[e])) e++
      const lang = m[1], info = m[2]
      const ok = (!keep || keep.includes(lang)) && (!drop || !drop.includes(lang)) && (!dropInfo || !dropInfo.test(info))
      if (!ok) blank(L, i, e)
      i = e
    }
  }
  let out = L.join('\n')
  for (const [pat, rep] of pp.replace ?? []) out = out.replace(new RegExp(pat, 'g'), rep)
  return out
}

// ---------------------------------------------------------------- markdown ページ
function renderMarkdownPage(p) {
  const raw = fs.readFileSync(path.join(SRC, REPOS[p.repo].dir ?? '', p.file), 'utf8')
  const src = preprocess(raw, p.preprocess)
  const md = new MarkdownIt({ html: true })
  for (const name of ['tip', 'info', 'note', 'warning', 'caution', 'danger', 'details', 'important']) {
    md.use(container, name, {
      render(tokens, idx) {
        const t = tokens[idx]
        if (t.nesting === 1) {
          const title = t.info.trim().slice(name.length).trim() || name.toUpperCase()
          return `<div class="custom-block ${name}"><p class="custom-block-title">${esc(title)}</p>\n`
        }
        return '</div>\n'
      },
    })
  }
  const tokens = md.parse(src, {})
  const headings = []
  tokens.forEach((t, i) => {
    if (t.type === 'heading_open') {
      const text = tokens[i + 1].content
      t.attrSet('id', `${p.key}--${slug(text)}`)
      headings.push({ line: t.map[0], text })
    }
  })
  const title = p.title ?? raw.match(/^title: "?([^"\n]+)"?/m)?.[1] ?? headings[0]?.text ?? p.key
  const sectionAt = (line0) => {
    let cur = '冒頭'
    for (const h of headings) { if (h.line > line0) break; cur = h.text }
    return cur.replace(/`/g, '')
  }

  const OPEN = { p: 'paragraph_open', list: 'bullet_list_open', olist: 'ordered_list_open', quote: 'blockquote_open', code: 'fence' }
  for (const m of p.marks) {
    const l0 = m.line - 1
    const want = OPEN[m.type ?? 'p']
    let best = null
    tokens.forEach((t, i) => {
      if (t.type !== want || !t.map) return
      if (t.map[0] <= l0 && l0 < t.map[1] && (best === null || t.map[1] - t.map[0] < tokens[best].map[1] - tokens[best].map[0])) best = i
    })
    if (best === null) throw new Error(`${p.key}: ${m.line} 行目を含む ${want} がありません（前処理で消えていないか、type が正しいか確認）`)
    const evId = nextId(m.rules[0])
    const t = tokens[best]
    t.meta = { ...(t.meta || {}), mark: m, evId }
    if (want !== 'fence') {
      const close = want.replace('_open', '_close')
      for (let j = best + 1; j < tokens.length; j++) if (tokens[j].type === close && tokens[j].level === t.level) { tokens[j].meta = { close: true }; break }
    }
    m._evId = evId
    if (m.codeMatch) m._re = new RegExp(m.codeMatch)
    for (const r of m.rules) results.push({ rule: r, page: p, title, section: sectionAt(l0), evId, note: m.note })
  }

  const rules = md.renderer.rules
  const dflt = (tk, i, o, e, s) => s.renderToken(tk, i, o)
  for (const kind of ['paragraph', 'bullet_list', 'ordered_list', 'blockquote']) {
    const o0 = rules[`${kind}_open`] || dflt, c0 = rules[`${kind}_close`] || dflt
    rules[`${kind}_open`] = (tk, i, o, e, s) => {
      const m = tk[i].meta?.mark
      return m ? `<div class="ev" id="${tk[i].meta.evId}">${head(m, tk[i].meta.evId)}<div class="ev-body">` + o0(tk, i, o, e, s) : o0(tk, i, o, e, s)
    }
    rules[`${kind}_close`] = (tk, i, o, e, s) => c0(tk, i, o, e, s) + (tk[i].meta?.close ? '</div></div>\n' : '')
  }
  rules.fence = (tk, i) => {
    const t = tk[i]
    const info = t.info.trim()
    const lang = info.split(/[\s{[]/)[0]
    const label = (info.match(/title="([^"]+)"/) || info.match(/\[(.+?)\]/) || [])[1]
    const m = t.meta?.mark
    const start = t.map[0] + 2
    const body = t.content.replace(/\n$/, '').split('\n').map((ln, k) => {
      const hl = m?._re && m._re.test(ln)
      if (hl) m._hit = (m._hit ?? 0) + 1
      return `<span class="cl${hl ? ' hl' : ''}"><span class="no">${start + k}</span>${esc(ln) || ' '}</span>`
    }).join('')
    const pre = `<div class="code">${label || lang ? `<div class="code-label">${esc(label || lang)}</div>` : ''}<pre><code>${body}</code></pre></div>\n`
    return m ? `<div class="ev" id="${t.meta.evId}">${head(m, t.meta.evId)}<div class="ev-body">${pre}</div></div>\n` : pre
  }
  const defLink = rules.link_open || dflt
  const lr = p.links ?? {}
  rules.link_open = (tk, i, o, e, s) => {
    let href = tk[i].attrGet('href') || ''
    if (href.startsWith('#')) href = `#${p.key}--${href.slice(1)}`
    else if (!/^(https?:|mailto:)/.test(href)) {
      for (const [from, to] of Object.entries(lr.prefixMap ?? {})) if (href.startsWith(from)) href = to + href.slice(from.length)
      const u = new URL(href, lr.base ?? p.url)
      for (const suf of lr.stripSuffix ?? []) if (u.pathname.endsWith(suf)) { u.pathname = u.pathname.slice(0, -suf.length) + (lr.replaceSuffixWith ?? ''); break }
      href = u.toString()
    }
    tk[i].attrSet('href', href)
    if (!href.startsWith('#')) tk[i].attrSet('target', '_blank')
    return defLink(tk, i, o, e, s)
  }

  let html = md.renderer.render(tokens, md.options, {})
  for (const m of p.marks) {
    if (m.codeMatch && !m._hit) throw new Error(`${p.key}: ${m.line} 行目のコード強調(codeMatch)が0件`)
    for (const ph of m.phrases || []) {
      const at = html.indexOf(`id="${m._evId}"`)
      const end = html.indexOf('</div></div>', at)
      const k = html.indexOf(ph, at)
      if (k < 0 || k > end) throw new Error(`${p.key}: ${m.line} 行目の語句が見つかりません（描画後HTMLの文字列で指定）: ${ph}`)
      html = html.slice(0, k) + `<mark>${ph}</mark>` + html.slice(k + ph.length)
    }
  }
  if (p.shots?.length) {
    html += `<details class="shots"><summary>参考：公式サイトでの表示（${esc(RETRIEVED)} のキャプチャ）</summary>
${p.shots.map((f) => `<p><img src="${imageInfo(f).uri}" alt="" style="max-width:100%;border:1px solid #d8dee4;border-radius:4px"></p>`).join('\n')}
</details>`
  }
  const r = REPOS[p.repo]
  return {
    title, body: html,
    evList: p.marks.map((m) => ({ id: m._evId, rules: m.rules, note: m.note })),
    sourceNote: `公式リポジトリ <a href="${ghUrl(p)}" target="_blank">${esc(r.name)} / ${esc(p.file)}</a>（${esc(r.branch)} ブランチ、コミット ${r.commit.slice(0, 7)}）の原稿から生成`,
  }
}

// ---------------------------------------------------------------- キャプチャページ
function renderShotPage(sp) {
  const evList = []
  const body = sp.shots.map((s) => {
    const img = imageInfo(s.img)
    const heads = s.boxes.map((b) => {
      const evId = nextId(b.rules[0])
      evList.push({ id: evId, rules: b.rules, note: b.note })
      for (const r of b.rules) results.push({ rule: r, page: sp, title: sp.title, section: s.cap, evId, note: b.note })
      return head(b, evId, true)
    }).join('')
    const boxes = s.boxes.map((b) => {
      const [x0, y0, x1, y1] = b.box
      const pc = (v, d) => ((v / d) * 100).toFixed(2)
      return `<div class="box${b.top ? ' top' : ''}" style="left:${pc(x0, img.w)}%;top:${pc(y0, img.h)}%;width:${pc(x1 - x0, img.w)}%;height:${pc(y1 - y0, img.h)}%"><span>${b.rules.join('・')}</span></div>`
    }).join('')
    return `<div class="ev">${heads}<div class="ev-body"><div class="shot"><img src="${img.uri}" alt="${esc(s.cap)}">${boxes}</div><p class="shot-cap">${esc(s.cap)}（赤枠が根拠箇所。枠の右上はルール番号）</p></div></div>`
  }).join('\n')
  return {
    title: sp.title, evList,
    body: `${sp.why ? `<p>${esc(sp.why)}</p>\n` : ''}${body}`,
    sourceNote: sp.sourceNote ?? '公式サイトの画面キャプチャ（ブラウザで表示して撮影）',
  }
}

// ---------------------------------------------------------------- 組み立て
const rendered = cfg.pages.map((p) => ({ p, ...(p.type === 'shots' ? renderShotPage(p) : renderMarkdownPage(p)) }))

const rows = RULES.map((r) => {
  const ev = results.filter((x) => x.rule === r.id)
  if (!ev.length) throw new Error(`${r.id} の根拠がありません`)
  const k = KIND[r.kind] ?? { label: r.kind, class: 'rec' }
  return `<tr id="${r.id}">
  <td class="rid"><span class="rule-badge">${r.id}</span></td>
  <td>${esc(r.text)}${r.layer ? `<br><span class="layer">${esc(cfg.layerLabel ?? '適用範囲')}：${esc(r.layer)}</span>` : ''}</td>
  <td class="kind ${k.class}">${esc(k.label)}</td>
  <td><ul class="evlinks">${ev.map((x) => `<li><a href="#${x.evId}"><b>${esc(x.title)}</b> › ${esc(x.section)}</a><br><span class="ev-note">${esc(x.note)}</span></li>`).join('')}</ul></td>
</tr>`
}).join('\n')

const sources = rendered.map(({ p, title }) => {
  const rs = [...new Set(results.filter((x) => x.page === p).map((x) => x.rule))].sort((a, b) => RULES.findIndex((r) => r.id === a) - RULES.findIndex((r) => r.id === b))
  return `<tr><td><a href="#page-${p.key}">${esc(title)}</a></td><td>${esc(p.org ?? '')}</td><td><a href="${p.url}" target="_blank">${esc(p.url)}</a></td><td>${p.type === 'shots' ? 'キャプチャ' : 'HTML（原稿から生成）'}</td><td>${rs.map((r) => `<a class="rule-badge sm" href="#${r}">${r}</a>`).join(' ')}</td></tr>`
}).join('\n')

const pagesHtml = rendered.map(({ p, title, body, evList, sourceNote }) => `
<section class="page" id="page-${p.key}">
<header class="copy-banner">
  <div><a href="#top">↑ 一覧に戻る</a></div>
  <div class="meta">
    <div><b>保存ページ</b> ${esc(title)}</div>
    <div><b>元ページ</b> <a href="${p.url}" target="_blank">${esc(p.url)}</a></div>
    <div><b>保存元</b> ${sourceNote}</div>
    <div><b>保存日</b> ${esc(RETRIEVED)}</div>
  </div>
  <div class="on-page"><b>このページの根拠</b>
    ${evList.map((e) => `<a href="#${e.id}">${e.rules.map((r) => `<span class="rule-badge sm">${r}</span>`).join('')} ${esc(e.note)}</a>`).join('')}
  </div>
</header>
<div class="content">
${body}
</div>
</section>`).join('\n')

const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(cfg.title)}</title>
<style>
${CSS}
</style></head>
<body>
<a class="to-top" href="#top">↑ 一覧</a>
<main class="content wide" id="top">
<h1>${esc(cfg.title)}</h1>
<p class="lead">${cfg.lead ?? ''}</p>
<div class="legend">
  <div><b>印の見方</b></div>
  <div><span class="rule-badge sm">${RULES[0].id}</span> 黄色の枠：そのルールの根拠になっている段落・リスト・コード。上の帯にルール番号と「何の根拠か」を記載</div>
  <div><mark>黄色の文字</mark>：段落の中で特に決め手になる語句</div>
  <div><span class="legend-hl">コードの網掛け行</span>：コード例の中で根拠になる行（左端の数字は原稿の行番号）</div>
  ${cfg.pages.some((p) => p.type === 'shots') ? '<div><span class="legend-box">赤い枠</span>：キャプチャで保存したページの根拠箇所</div>' : ''}
  <div>ルール番号のバッジをクリックすると、この一覧に戻ります。</div>
</div>
<table class="rules">
<thead><tr><th>#</th><th>${esc(cfg.ruleColumnTitle ?? 'ルール')}</th><th>区分</th><th>根拠の場所（保存ページ）</th></tr></thead>
<tbody>
${rows}
</tbody></table>

<h2>保存したページ</h2>
<table class="sources">
<thead><tr><th>保存ページ</th><th>発行元</th><th>元ページ</th><th>保存方式</th><th>根拠にしているルール</th></tr></thead>
<tbody>
${sources}
</tbody></table>

${cfg.notes?.length ? `<h2>保存方法について</h2>\n<ul class="notes">\n${cfg.notes.map((n) => `  <li>${n}</li>`).join('\n')}\n</ul>` : ''}
</main>
${pagesHtml}
</body></html>`

fs.mkdirSync(path.dirname(path.resolve(OUTFILE)), { recursive: true })
fs.writeFileSync(OUTFILE, html)
console.log('pages:', rendered.length, 'evidence:', results.length, 'size:', (html.length / 1024).toFixed(0) + 'KB')
for (const r of RULES) console.log(r.id, results.filter((x) => x.rule === r.id).map((x) => `${x.page.key}#${x.evId} [${x.section}]`).join(', '))
