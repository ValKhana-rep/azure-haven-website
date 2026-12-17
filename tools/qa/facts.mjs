#!/usr/bin/env node
// Facts QA for the Azure Haven site. Plain Node, no dependencies.
//
//   node tools/qa/facts.mjs [--root=<dir>] [--json] [--allow-missing] [site/page.html ...]
//
// <root> defaults to the project root and must hold site/, src/ and content/site-data.mjs.
// Exit code 0 = clean, 1 = at least one failure, 2 = the tool could not run.
//
// Checks (rule ids in brackets):
//   [banned]            12 spa rituals, "1 guests", Five-star dining, Best rate, Verified after departure, 525,
//                       the old Jamaican currency, a bare "$" not preceded by US, "book at reception", lorem ipsum, photo-03, unsplash,
//                       base44, plus render glitches (undefined, NaN, [object Object], ${ ). Run on generated
//                       pages (visible text, accessible attributes, inlined ah-data JSON, raw HTML) and on the
//                       source templates / scripts / styles (comments stripped).
//   [price-unknown]     every "US$1,240" on a page must be the price of an item (content/site-data.mjs) whose name
//                       appears on that same page. Limit: the check is page-wide, not per card.
//                       Derived totals may sit inside an element carrying the attribute data-derived-price.
//   [price-format]      a number followed by "per night" / "per guest" without US$.
//   [currency-line]     a page that shows any US$ price must say "Prices are in US dollars (USD)".
//   [cancellation]      every cancellation mention must state the whole rule (free, seven days, before arrival,
//                       first night retained). Short link / heading / question labels are exempt.
//   [cancellation-scope] the rule is for stays only: wherever it is printed, "Stays: " stands right before it or the shared
//                       scope note (policies.cancellationScopeNote) is in the same <section>.
//   [link-*]            every href/src/srcset/poster/action/use/CSS url(): file exists (exact case), hash target
//                       exists, no root-absolute or directory links, no javascript:. A plain https <a href> the visitor
//                       clicks (e.g. Google Maps) is allowed; page-load requests to other hosts (img, script, link, css) are not.
//   [reserve-item]      every reserve.html?item=<id> names an id that exists in site-data.
//   [img-*]             every <img> has an honest alt (see imgAltProblems) and its files exist.
//   [network-api]       fetch / XMLHttpRequest / sendBeacon / WebSocket / EventSource / import() in site JS.
//   [source-literal-price]  a typed-in price in a template (prices must come from data).
//   [data-currency]     site-data must carry currency "USD".
//   [ahdata]            the inlined ah-data JSON parses and agrees with site-data on prices.
//   [page-missing]      one of the thirteen contract pages was not generated (skip with --allow-missing).

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// ---------------------------------------------------------------- arguments
const here = path.dirname(fileURLToPath(import.meta.url))
const opts = { root: path.resolve(here, '../..'), json: false, allowMissing: false, files: [] }
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--root=')) opts.root = path.resolve(a.slice(7))
  else if (a === '--json') opts.json = true
  else if (a === '--allow-missing') opts.allowMissing = true
  else if (a.startsWith('--')) { console.error(`facts: unknown option ${a}`); process.exit(2) }
  else opts.files.push(path.resolve(a))
}
const ROOT = opts.root
const SITE = path.join(ROOT, 'site')
const PAGES = ['index', 'offers', 'stay', 'spa', 'dining', 'experiences', 'haven', 'faq', 'contact', 'reserve', 'my-stays', 'policies', '404']
const CURRENCY_LINE = /Prices are in US dollars \(USD\)/

const findings = []
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/')
const add = (rule, file, line, msg) => findings.push({ rule, file: rel(file), line: line || 0, msg })

// ---------------------------------------------------------------- small utilities
const walk = (dir, filter, out = []) => {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return out }
  for (const e of entries) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, filter, out) } else if (filter(p)) out.push(p)
  }
  return out
}
const read = (f) => fs.readFileSync(f, 'utf8')

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', middot: '·', times: '×', copy: '©', shy: '', thinsp: ' ', ensp: ' ', emsp: ' ', frac12: '½' }
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
  if (e[0] === '#') {
    const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    try { return String.fromCodePoint(cp) } catch { return m }
  }
  return Object.hasOwn(ENT, e.toLowerCase()) ? ENT[e.toLowerCase()] : m
})
const norm = (s) => s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/&/g, ' and ').replace(/[^a-z0-9']+/g, ' ').replace(/\s+/g, ' ').trim()
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length

const lineIndex = (src) => {
  const nl = []
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) nl.push(i)
  return (pos) => {
    let lo = 0, hi = nl.length
    while (lo < hi) { const mid = (lo + hi) >> 1; if (nl[mid] < pos) lo = mid + 1; else hi = mid }
    return lo + 1
  }
}

// exact-case existence (Windows is case-insensitive, real servers are not)
const dirCache = new Map()
const listDir = (d) => {
  if (!dirCache.has(d)) { try { dirCache.set(d, new Set(fs.readdirSync(d))) } catch { dirCache.set(d, null) } }
  return dirCache.get(d)
}
const kindOf = (abs) => {
  const p = path.parse(abs)
  let cur = p.root
  const segs = abs.slice(p.root.length).split(path.sep).filter(Boolean)
  for (const seg of segs) {
    const l = listDir(cur)
    if (!l || !l.has(seg)) return null
    cur = path.join(cur, seg)
  }
  try { return fs.statSync(cur).isDirectory() ? 'dir' : 'file' } catch { return null }
}

// ---------------------------------------------------------------- HTML tokenizer / analyser
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param'])
const RAWTEXT = new Set(['script', 'style', 'textarea', 'title'])
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'body', 'br', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hgroup', 'hr', 'html', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul', 'legend', 'option', 'select', 'textarea', 'title'])
const EXEMPT = new Set(['a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'summary', 'button', 'label', 'legend', 'option', 'dt', 'th'])

function tokenize(src) {
  const toks = []
  const n = src.length
  let i = 0
  while (i < n) {
    const lt = src.indexOf('<', i)
    if (lt < 0) { toks.push({ t: 'text', pos: i, text: src.slice(i) }); break }
    if (lt > i) toks.push({ t: 'text', pos: i, text: src.slice(i, lt) })
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue }
    if (src[lt + 1] === '!' || src[lt + 1] === '?') { const e = src.indexOf('>', lt); i = e < 0 ? n : e + 1; continue }
    const m = /^<(\/?)([a-zA-Z][^\s/>]*)/.exec(src.slice(lt, lt + 80))
    if (!m) { toks.push({ t: 'text', pos: lt, text: '<' }); i = lt + 1; continue }
    const close = m[1] === '/'
    const name = m[2].toLowerCase()
    let j = lt + m[0].length
    const attrs = {}
    let selfClose = false
    while (j < n) {
      while (j < n && /[\s]/.test(src[j])) j++
      if (src[j] === '>') { j++; break }
      if (src[j] === '/') { if (src[j + 1] === '>') selfClose = true; j++; continue }
      let k = j
      while (k < n && !/[\s=/>]/.test(src[k])) k++
      const an = src.slice(j, k).toLowerCase()
      j = k
      while (j < n && /\s/.test(src[j])) j++
      let val = ''
      let has = false
      if (src[j] === '=') {
        has = true
        j++
        while (j < n && /\s/.test(src[j])) j++
        if (src[j] === '"' || src[j] === "'") {
          const q = src[j]
          const e = src.indexOf(q, j + 1)
          val = src.slice(j + 1, e < 0 ? n : e)
          j = e < 0 ? n : e + 1
        } else {
          let e = j
          while (e < n && !/[\s>]/.test(src[e])) e++
          val = src.slice(j, e)
          j = e
        }
      }
      if (an && !(an in attrs)) attrs[an] = has ? decode(val) : ''
    }
    if (close) { toks.push({ t: 'close', pos: lt, name }); i = j; continue }
    toks.push({ t: 'open', pos: lt, name, attrs, selfClose })
    i = j
    if (RAWTEXT.has(name) && !selfClose) {
      const re = new RegExp(`</${name}\\s*>`, 'i')
      const rest = src.slice(i)
      const mm = re.exec(rest)
      const end = mm ? i + mm.index : n
      toks.push({ t: 'raw', pos: i, name, text: src.slice(i, end), attrs })
      i = mm ? end + mm[0].length : n
    }
  }
  return toks
}

class Buf {
  constructor() { this.lines = []; this.cur = null }
  add(text, pos) {
    if (!text) return
    if (!this.cur) { this.cur = { text: '', pos }; this.lines.push(this.cur) }
    this.cur.text += text
  }
  brk() { this.cur = null }
  done() { return this.lines.map((l) => ({ text: l.text.replace(/\s+/g, ' ').trim(), pos: l.pos })).filter((l) => l.text) }
}

const URL_ATTRS = { a: ['href'], area: ['href'], link: ['href'], img: ['src', 'srcset'], source: ['src', 'srcset'], script: ['src'], iframe: ['src'], form: ['action'], video: ['src', 'poster'], audio: ['src'], track: ['src'], object: ['data'], embed: ['src'], use: ['href', 'xlink:href'], image: ['href', 'xlink:href'], input: ['src', 'formaction'], button: ['formaction'] }
const NONFETCH_REL = /\b(canonical|alternate|author|license|help|prev|next|me)\b/i

const analyseCache = new Map()
function analyse(file) {
  if (analyseCache.has(file)) return analyseCache.get(file)
  const src = read(file)
  const lineOf = lineIndex(src)
  const toks = tokenize(src)
  const full = new Buf(), cl = new Buf(), pr = new Buf()
  const ids = new Set()
  const links = []   // {url, attr, tag, pos}
  const imgs = []
  const jsonBlobs = []
  const cssChunks = []
  const svgNeedsName = []
  const page = { text: '', pos: 0 }
  const sections = [page] // visible text by innermost <section>; the page itself holds the rest
  const stack = []
  let cap = null, capDepth = 0, derivedDepth = 0

  const brk = () => { full.brk(); pr.brk(); if (cap) cap.add('', 0), cap.brk(); else cl.brk() }
  const addText = (text, pos, { exemptable = true } = {}) => {
    full.add(text, pos)
    if (!derivedDepth) pr.add(text, pos)
    if (cap && exemptable) cap.add(text, pos); else cl.add(text, pos)
  }
  const addAttrLine = (text, pos) => {
    if (!text) return
    brk()
    full.add(text, pos); if (!derivedDepth) pr.add(text, pos)
    // attributes are short labels: same exemption as link text
    const t = text.replace(/\s+/g, ' ').trim()
    if (!(words(t) <= 6 || t.endsWith('?'))) cl.add(text, pos)
    brk()
  }

  for (const tk of toks) {
    if (tk.t === 'text') {
      const home = stack.findLast((el) => el.section)?.section ?? page
      home.text += decode(tk.text)
    }
    if (tk.t === 'text') { addText(decode(tk.text), tk.pos); continue }
    if (tk.t === 'raw') {
      if (tk.name === 'title') { brk(); const t = decode(tk.text); full.add(t, tk.pos); pr.add(t, tk.pos); cl.add(t, tk.pos); brk() }
      else if (tk.name === 'textarea') addText(decode(tk.text), tk.pos)
      else if (tk.name === 'script') {
        const type = (tk.attrs.type || '').toLowerCase()
        if (type === 'application/json' || type === 'application/ld+json') jsonBlobs.push({ id: tk.attrs.id || '', type, text: tk.text, pos: tk.pos })
      } else if (tk.name === 'style') cssChunks.push({ text: tk.text, pos: tk.pos })
      continue
    }
    if (tk.t === 'close') {
      const idx = (() => { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].name === tk.name) return k; return -1 })()
      if (idx >= 0) {
        const popped = stack.splice(idx)
        for (const el of popped) {
          if (el.derived) derivedDepth--
          if (el.captureStart) {
            const lines = cap.done()
            cap = null; capDepth = 0
            const joined = lines.map((l) => l.text).join(' ')
            const short = lines.length <= 1 && (words(joined) <= 6 || joined.endsWith('?'))
            if (!short) lines.forEach((l, k) => { if (k) cl.brk(); cl.add(l.text + ' ', l.pos) })
          }
        }
      }
      if (BLOCK.has(tk.name)) brk()
      continue
    }
    // open tag
    const { name, attrs, pos } = tk
    if (attrs.id) ids.add(attrs.id)
    if (name === 'a' && attrs.name) ids.add(attrs.name)
    if (BLOCK.has(name)) brk()
    for (const a of URL_ATTRS[name] || []) {
      if (!(a in attrs)) continue
      if (name === 'link' && NONFETCH_REL.test(attrs.rel || '')) continue
      if (name === 'input' && a === 'src' && attrs.type !== 'image') continue
      links.push({ url: attrs[a], attr: a, tag: name, pos, allowExternal: 'data-facts-allow-external' in attrs })
    }
    if (attrs.style) cssChunks.push({ text: attrs.style, pos })
    for (const a of ['alt', 'title', 'aria-label', 'placeholder']) if (attrs[a]) addAttrLine(attrs[a], pos)
    if (name === 'meta' && /^(description|og:title|og:description|twitter:title|twitter:description)$/i.test(attrs.name || attrs.property || '')) addAttrLine(attrs.content, pos)
    if (name === 'img') imgs.push({ attrs, pos, inLink: stack.some((e) => e.name === 'a' || e.name === 'button'), hidden: attrs['aria-hidden'] === 'true' || /^(presentation|none)$/.test(attrs.role || '') || 'data-decorative' in attrs })
    if (name === 'svg' && attrs.role === 'img' && !attrs['aria-label'] && !attrs['aria-labelledby']) svgNeedsName.push(pos)
    if (VOID.has(name) || tk.selfClose) continue
    const el = { name, attrs }
    if (name === 'section') { el.section = { text: '', pos }; sections.push(el.section) }
    if ('data-derived-price' in attrs) { el.derived = true; derivedDepth++ }
    if (EXEMPT.has(name) && !cap) { cap = new Buf(); capDepth = 1; el.captureStart = true }
    stack.push(el)
  }
  // svg role=img needs a <title> child; look ahead in source
  const svgBad = svgNeedsName.filter((pos) => { const e = src.indexOf('</svg', pos); return !/<title[\s>]/i.test(src.slice(pos, e < 0 ? undefined : e)) })
  const res = { file, src, lineOf, ids, links, imgs, jsonBlobs, cssChunks, svgBad, sections, full: full.done(), cl: cl.done(), pr: pr.done() }
  analyseCache.set(file, res)
  return res
}

// ---------------------------------------------------------------- banned strings
const NOT_DIGIT_CTX = '(?<![\\d.,])'
const BANNED = [
  { id: '"12 spa rituals" (six treatments exist)', re: /\b(?:12|twelve)\s+(?:spa\s+)?rituals?\b/i, where: 'text' },
  { id: '"1 guests" (must be "1 guest")', re: new RegExp(`${NOT_DIGIT_CTX}1\\s+guests\\b`, 'i'), where: 'text' },
  { id: '"Five-star dining" (unsupported)', re: /\bfive[\s-]*star\s+dining\b/i, where: 'text' },
  { id: '"Best rate" (unsupported)', re: /\bbest\s+rate\b/i, where: 'text' },
  { id: '"Verified after departure" (unsupported)', re: /\bverified\s+after\s+departure\b/i, where: 'text' },
  { id: '"525" (combined review count dropped)', re: new RegExp(`${NOT_DIGIT_CTX}525(?!\\d)`), src: /\b525\b\s*(?:guest\s+)?reviews?/i, where: 'text' },
  { id: '"book at reception" (one booking route only)', re: /\bbook(?:s|ed|ing)?\s+(?:at|with|via|through)\s+(?:the\s+)?reception\b/i, where: 'text' },
  { id: 'bare "$" (prices are US$)', re: /(?<!\bUS)\$/, src: /(?<!\bUS)\$\s?(?:\d{2,}|\d,\d{3})/, where: 'text' },
  { id: 'render glitch', re: /\bundefined\b|\bNaN\b|\[object Object\]|\$\{|\{\{|\}\}/, src: null, where: 'text' },
  { id: 'old Jamaican currency (prices are US$)', re: /\bjmd\b|\bj\$|\bjamaican dollars?\b/i, where: 'raw' },
  { id: 'lorem ipsum', re: /lorem ipsum|dolor sit amet/i, where: 'raw' },
  { id: 'photo-03 (not Jamaica)', re: /photo-03/i, where: 'raw' },
  { id: 'unsplash', re: /unsplash/i, where: 'raw' },
  { id: 'base44', re: /base44/i, where: 'raw' },
]

function scanText(segments, file, lineOf, kind, offset = 0) {
  // segments: [{text,pos}] ; kind 'html' | 'json'
  for (const b of BANNED) {
    if (b.where !== 'text') continue
    for (const s of segments) {
      const m = b.re.exec(s.text)
      if (m) add('banned', file, lineOf ? lineOf(s.pos) : 0, `${b.id}: "${s.text.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25).trim()}"`)
    }
  }
}
function scanRaw(src, file, lineOf, isScript = false) {
  for (const b of BANNED) {
    if (b.where !== 'raw') continue
    const re = new RegExp(b.re.source, b.re.flags.includes('g') ? b.re.flags : b.re.flags + 'g')
    let m
    while ((m = re.exec(src))) {
      // the concierge's internal synonym list may hold lowercase "jmd" as a search word; printed text is checked on the built pages
      if (isScript && b.id.startsWith('old Jamaican') && m[0] === 'jmd') continue
      add('banned', file, lineOf(m.index), `${b.id}: "${src.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20).replace(/\s+/g, ' ')}"`)
    }
  }
}

// ---------------------------------------------------------------- site data
let data
try {
  const mod = await import(pathToFileURL(path.join(ROOT, 'content/site-data.mjs')).href)
  data = mod.default ?? mod.siteData ?? mod
} catch (e) {
  console.error(`facts: cannot load ${path.join(ROOT, 'content/site-data.mjs')}: ${e.message}`)
  process.exit(2)
}
const items = []
for (const [key, val] of Object.entries(data)) {
  if (Array.isArray(val)) for (const it of val) if (it && typeof it === 'object' && it.id && it.name && typeof it.price === 'number') items.push({ id: it.id, name: it.name, price: it.price, group: key, n: norm(it.name) })
}
const itemIds = new Set(items.map((i) => i.id))
const pricesByValue = new Map()
for (const it of items) { if (!pricesByValue.has(it.price)) pricesByValue.set(it.price, []); pricesByValue.get(it.price).push(it) }

{
  const hasUsd = (v, depth = 0) => {
    if (depth > 6 || v === null || typeof v !== 'object') return false
    for (const [k, x] of Object.entries(v)) {
      if (k === 'currency' && (x === 'USD' || (x && typeof x === 'object' && x.code === 'USD'))) return true
      if (typeof x === 'object' && hasUsd(x, depth + 1)) return true
    }
    return false
  }
  if (!hasUsd(data)) add('data-currency', path.join(ROOT, 'content/site-data.mjs'), 0, 'site-data carries no currency "USD" (expected currency: "USD")')
  if (!items.length) add('data-currency', path.join(ROOT, 'content/site-data.mjs'), 0, 'no priced items found in site-data (arrays of {id,name,price})')
}

// ---------------------------------------------------------------- URL checks
function checkUrl(file, a, url, attr, tag, pos, baseDir, allowExternal = false) {
  const lineOf = a.lineOf
  const ln = pos == null ? 0 : lineOf(pos)
  const u = url.trim()
  const where = `${tag}[${attr}]`
  const isNav = tag === 'a' || tag === 'area'
  const f = (rule, msg) => add(rule, file, ln, `${where} "${u.length > 90 ? u.slice(0, 90) + '…' : u}": ${msg}`)
  if (!u) { f('link-format', 'empty URL'); return }
  if (/^(mailto|tel|sms):/i.test(u) || /^data:/i.test(u)) return
  if (/^javascript:/i.test(u)) { f('link-format', 'javascript: URL'); return }
  if (/^(https?:)?\/\//i.test(u) || /^[a-z][a-z0-9+.-]*:/i.test(u)) { if (isNav && (allowExternal || /^https?:\/\//i.test(u))) return; f('link-external', isNav ? 'unsupported scheme in a link' : 'page-load request to another host or unsupported scheme (no external requests)'); return }
  if (u.startsWith('/')) { f('link-format', 'root-absolute URL breaks under file://'); return }
  let rest = u, hash, query
  const h = rest.indexOf('#'); if (h >= 0) { hash = rest.slice(h + 1); rest = rest.slice(0, h) }
  const q = rest.indexOf('?'); if (q >= 0) { query = rest.slice(q + 1); rest = rest.slice(0, q) }
  if (query !== undefined && /(^|\/)reserve\.html?$/i.test(rest)) {
    const params = new URLSearchParams(query)
    if (params.has('item')) {
      const id = params.get('item')
      if (!id) f('reserve-item', 'empty item id')
      else if (!itemIds.has(id)) f('reserve-item', `item "${id}" is not in site-data (known: ${[...itemIds].join(', ')})`)
    }
  }
  let target = file
  let targetKind = 'file'
  if (rest !== '') {
    let dec
    try { dec = decodeURIComponent(rest) } catch { dec = rest }
    target = path.resolve(baseDir, dec)
    if (!(target + path.sep).startsWith(SITE + path.sep) && target !== SITE) { f('link-missing', 'resolves outside site/'); return }
    targetKind = kindOf(target)
    if (!targetKind) { f('link-missing', `file not found (${rel(target)}), exact case required`); return }
    if (targetKind === 'dir') { f('link-format', 'directory link does not work under file://'); return }
  } else if (hash === undefined && query === undefined) { f('link-format', 'empty URL'); return }
  if (hash !== undefined) {
    let id
    try { id = decodeURIComponent(hash) } catch { id = hash }
    if (id === '') { f('link-hash', 'empty hash (dead link)') }
    else if (id !== 'top') {
      if (/\.html?$/i.test(target)) {
        if (!analyse(target).ids.has(id)) f('link-hash', `no element with id="${id}" in ${rel(target)}`)
      } else if (/\.svg$/i.test(target)) {
        if (!new RegExp(`\\bid=["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(read(target))) f('link-hash', `no id="${id}" in ${rel(target)}`)
      }
    }
  }
  void isNav
}

function cssUrls(css) {
  const out = []
  const re = /url\(\s*(['"]?)(.*?)\1\s*\)|@import\s+(['"])(.*?)\3/gi
  let m
  while ((m = re.exec(css))) out.push({ url: (m[2] ?? m[4] ?? '').trim(), index: m.index })
  return out
}

// ---------------------------------------------------------------- image alt honesty
const PHOTO_RULES = {
  'photo-02': { not: /\b(wine|glass(es)?|champagne|cocktail|alcohol|beer|rum)\b/i, why: 'the kitchen is alcohol-free; crop to the plate' },
  'photo-08': { not: /\b(lunch|picnic|meal|dish|food)\b/i, why: 'photo-08 is a breaking wave, not a beach lunch' },
  'photo-04': { not: /\b(hero|reception|lobby|bedroom|suite)\b/i, why: 'photo-04 is a glass-walled office (boardroom)' },
  'photo-03': { not: /./, why: 'photo-03 is a pine meadow, not Jamaica: never use it' },
}
function imgAltProblems(alt, src, hidden) {
  const out = []
  const photo = (/(photo-\d{2}|generated-\d{2})/.exec(src || '') || [])[1]
  if (alt === undefined) return ['missing alt attribute']
  const a = alt.trim()
  if (a === '') { if (!hidden) out.push('empty alt on an image that is not marked decorative (aria-hidden="true", role="presentation", data-decorative, or inside a link that has its own text)') }
  else {
    if (/\.(webp|jpe?g|png|svg|gif|avif)\b/i.test(a) || /\b(photo|generated)-\d{2}\b/i.test(a) || /^(img|image|photo|picture|graphic|banner|hero|placeholder|untitled)\b[\s\d._-]*$/i.test(a)) out.push(`alt is a filename or a placeholder: "${a}"`)
    if (/^(image|photo|picture|photograph|graphic)\s+of\b/i.test(a)) out.push(`alt starts with "image of / photo of": "${a}"`)
    if (a.length < 8 || words(a) < 2) out.push(`alt too thin to describe anything: "${a}"`)
    if (a.length > 200) out.push(`alt over 200 characters (${a.length})`)
  }
  const rule = photo && PHOTO_RULES[photo]
  if (rule) {
    if (photo === 'photo-03') out.push(rule.why)
    else if (a && rule.not.test(a)) out.push(`alt contradicts ${photo}: ${rule.why} ("${a}")`)
  }
  return out
}

// ---------------------------------------------------------------- cancellation
// a sentence is a cancellation *statement* when it mentions cancel- and talks terms; topic lists and
// "nothing is cancelled" notices are not statements
const POLICY_WORDS = /\b(free|fee|charge[sd]?|refund\w*|retain\w*|(?:\w+\s+)days|first night|arrival|flexible|anytime|any time|penalt\w*|deadline|notice|policy applies|no[- ]charge)\b/i
// A scope note says where the rule does not reach (the shared sentence policies.cancellationScopeNote). It is not a
// restatement of the rule, so it is not checked as one.
const SCOPE_NOTE = /\bcovers stays only\b/i
/** [cancellation-scope]: the innermost <section> texts that print the rule without saying it is for stays, as [{ pos, text }].
    The scope is "Stays: " or "For stays: " right before the rule, or policies.cancellationScopeNote in the same section. */
function unscopedRules(sections, rule, note) {
  const flat = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase()
  const want = flat(rule).split('. ')[0].replace(/\.$/, '') // "free cancellation up to seven days before arrival"
  const out = []
  for (const s of sections) {
    const text = flat(s.text)
    if (text.includes(flat(note))) continue
    for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + 1)) {
      if (!/\bstays: $/.test(text.slice(0, i))) { out.push({ pos: s.pos, text: text.slice(Math.max(0, i - 30), i + want.length) }); break }
    }
  }
  return out
}
const CANCEL_PARTS = [
  [/\bfree\b/i, '"free"'],
  [/\b(seven|7)[\s-]*days?\b/i, '"seven days"'],
  [/\barrival\b/i, '"before arrival"'],
  [/\bfirst night\b/i, '"the first night"'],
  [/\bretain/i, '"retained"'],
]

// ---------------------------------------------------------------- per-page checks
function checkPage(file) {
  const a = analyse(file)
  const { src, lineOf } = a
  const dir = path.dirname(file)

  // banned: raw + text (visible text and accessible attributes)
  scanRaw(src, file, lineOf)
  scanText(a.full, file, lineOf, 'html')

  // inlined JSON (ah-data)
  for (const b of a.jsonBlobs) {
    let parsed
    try { parsed = JSON.parse(b.text) } catch (e) { add('ahdata', file, lineOf(b.pos), `${b.id || b.type} JSON does not parse: ${e.message}`); continue }
    const strings = []
    const vis = (v) => {
      if (typeof v === 'string') strings.push({ text: v, pos: b.pos })
      else if (Array.isArray(v)) v.forEach(vis)
      else if (v && typeof v === 'object') {
        if (b.id === 'ah-data' && v.id && typeof v.price === 'number' && itemIds.has(v.id)) {
          const want = items.find((i) => i.id === v.id).price
          if (want !== v.price) add('ahdata', file, lineOf(b.pos), `ah-data price for "${v.id}" is ${v.price}, site-data says ${want}`)
        }
        Object.values(v).forEach(vis)
      }
    }
    vis(parsed)
    scanText(strings, file, lineOf, 'json')
  }

  // cancellation
  for (const l of a.cl) {
    if (!l.text.split(/(?<=[.!?;])\s+/).some((sn) => /cancel/i.test(sn) && POLICY_WORDS.test(sn) && !SCOPE_NOTE.test(sn))) continue
    // split into sentences only when the line holds more than one statement about cancelling
    const missing = CANCEL_PARTS.filter(([re]) => !re.test(l.text)).map(([, n]) => n)
    if (missing.length) add('cancellation', file, lineOf(l.pos), `incomplete cancellation statement (missing ${missing.join(', ')}): "${l.text.slice(0, 140)}"`)
  }

  for (const u of unscopedRules(a.sections, data.policies.cancellation, data.policies.cancellationScopeNote)) {
    add('cancellation-scope', file, lineOf(u.pos), `the cancellation rule is printed without its stays scope ("Stays: …" or policies.cancellationScopeNote in the same section): "${u.text}"`)
  }

  // prices
  const fullNorm = ` ${norm(a.full.map((l) => l.text).join(' \n '))} `
  const named = items.filter((it) => fullNorm.includes(` ${it.n} `))
  const priceRe = /US\$\s?(\d[\d,]*(?:\.\d+)?)/g
  let anyPrice = false
  for (const l of a.pr) {
    let m
    priceRe.lastIndex = 0
    while ((m = priceRe.exec(l.text))) {
      anyPrice = true
      const v = Number(m[1].replace(/,/g, ''))
      const hit = (pricesByValue.get(v) || []).filter((it) => named.some((n) => n.id === it.id))
      if (!hit.length) {
        const owners = (pricesByValue.get(v) || []).map((i) => i.name)
        add('price-unknown', file, lineOf(l.pos), `${m[0]} is ${owners.length ? `the price of ${owners.join(' / ')}, who is not named on this page` : 'not the price of any item in site-data'} (named here: ${named.map((n) => n.name).join(', ') || 'none'})`)
      }
      if (/^\d{1,3}(,\d{3})*$/.test(m[1]) === false && /,/.test(m[1])) add('price-format', file, lineOf(l.pos), `${m[0]} has malformed thousands separators`)
    }
    const bare = /(?<![$\d,.])\b(\d{1,3}(?:,\d{3})+|\d{2,5})\s+(?:per night|per guest)\b/i.exec(l.text)
    if (bare) add('price-format', file, lineOf(l.pos), `price without US$: "${bare[0]}"`)
    if (/\bUSD\s?\d/.test(l.text)) add('price-format', file, lineOf(l.pos), `write prices as US$1,240, not "${/\bUSD\s?\d[\d,]*/.exec(l.text)[0]}"`)
  }
  const fullJoined = a.full.map((l) => l.text).join(' ')
  if ((anyPrice || /US\$\s?\d/.test(fullJoined)) && !CURRENCY_LINE.test(fullJoined)) add('currency-line', file, 0, 'page shows US$ prices but never says "Prices are in US dollars (USD)."')

  // links and assets
  for (const lk of a.links) {
    if (lk.attr === 'srcset') {
      for (const part of lk.url.split(',')) { const u = part.trim().split(/\s+/)[0]; if (u) checkUrl(file, a, u, 'srcset', lk.tag, lk.pos, dir) }
    } else checkUrl(file, a, lk.url, lk.attr, lk.tag, lk.pos, dir, lk.allowExternal)
  }
  for (const c of a.cssChunks) for (const u of cssUrls(c.text)) { if (u.url.startsWith('#')) { if (!a.ids.has(u.url.slice(1))) add('link-hash', file, lineOf(c.pos), `css url(${u.url}) has no matching id`) } else checkUrl(file, a, u.url, 'url()', 'css', c.pos, dir) }

  // images
  for (const im of a.imgs) {
    const probs = imgAltProblems(im.attrs.alt, `${im.attrs.src || ''} ${im.attrs.srcset || ''}`, im.hidden || im.inLink)
    for (const p of probs) add(im.attrs.alt === undefined ? 'img-missing' : 'img-alt', file, lineOf(im.pos), `${p} (${im.attrs.src || 'no src'})`)
    if (!im.attrs.src && !im.attrs.srcset) add('img-missing', file, lineOf(im.pos), '<img> without src')
  }
  for (const pos of a.svgBad) add('img-alt', file, lineOf(pos), '<svg role="img"> has no aria-label, aria-labelledby or <title>')
}

// ---------------------------------------------------------------- source checks
const stripComments = (code, ext) => {
  if (ext === '.css') return code.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  let out = code.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  out = out.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
  out = out.replace(/(^|[\s;{}(),])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length))
  return out
}

function checkSource(file) {
  const ext = path.extname(file)
  const code = stripComments(read(file), ext)
  const orig = read(file)
  const lineOf = lineIndex(code)
  const allowLines = new Set()
  orig.split('\n').forEach((t, i) => { if (/facts:allow/.test(t)) { allowLines.add(i + 1); allowLines.add(i + 2) } })
  const before = findings.length
  const r = rel(file)
  const isTemplate = r.startsWith('src/') && ['.mjs', '.js', '.html'].includes(ext) && path.basename(file) !== 'helpers.mjs'
  scanRaw(code, file, lineOf, ext === '.js' || ext === '.mjs')
  if (isTemplate) {
    for (const b of BANNED) {
      if (b.where !== 'text') continue
      const re = b.src === undefined ? b.re : b.src
      if (!re) continue
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
      let m
      while ((m = g.exec(code))) add('banned', file, lineOf(m.index), `${b.id} in source: "${code.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20).replace(/\s+/g, ' ')}"`)
    }
    const lit = /(?<![\w$])(?:US\$\s?\d[\d,]*|\$\s?(?:\d{2,}|\d,\d{3})[\d,]*)/g
    let m
    while ((m = lit.exec(code))) add('source-literal-price', file, lineOf(m.index), `typed-in price "${m[0]}": prices come from data via price()`)
  }
  // `facts:allow` in a comment excuses findings on its own line and the next one (e.g. a keyword matcher)
  for (let k = findings.length - 1; k >= before; k--) if (allowLines.has(findings[k].line) && findings[k].rule === 'banned') findings.splice(k, 1)
  if (['.css'].includes(ext) || r.startsWith('site/assets/css')) {
    for (const u of cssUrls(code)) {
      const url = u.url
      if (!url || url.startsWith('#') || /^data:/i.test(url)) continue
      if (/^(https?:)?\/\//i.test(url) || /^[a-z][a-z0-9+.-]*:/i.test(url)) { add('link-external', file, lineOf(u.index), `css "${url}": external (no external requests)`); continue }
      // src/styles/*.css is concatenated into site/assets/css, so its urls are relative to that folder
      const cssBase = r.startsWith('src/styles/') ? path.join(SITE, 'assets', 'css') : path.dirname(file)
      const target = path.resolve(cssBase, decodeURIComponent(url.split(/[?#]/)[0]))
      if (!kindOf(target)) add('link-missing', file, lineOf(u.index), `css url "${url}": file not found`)
    }
  }
  if (ext === '.js' && r.startsWith('site/assets/js/')) {
    const net = /\b(fetch\s*\(|XMLHttpRequest|navigator\.sendBeacon|new\s+WebSocket|new\s+EventSource|import\s*\()/g
    let m
    while ((m = net.exec(code))) add('network-api', file, lineOf(m.index), `network API "${m[1]}" (site scripts must make no requests)`)
    const ext2 = /["'`](https?:)?\/\/(?!www\.w3\.org\/)[a-z0-9.-]+\.[a-z]{2,}[^"'`\s]*/gi
    while ((m = ext2.exec(code))) add('link-external', file, lineOf(m.index), `external URL in script: ${m[0].slice(0, 80)}`)
  }
}

// ---------------------------------------------------------------- run
const htmlFiles = opts.files.length ? opts.files : walk(SITE, (p) => /\.html?$/i.test(p) && !p.split(path.sep).includes('assets'))
if (!opts.files.length && !opts.allowMissing) {
  for (const p of PAGES) if (!htmlFiles.some((f) => path.relative(SITE, f).split(path.sep).join('/') === `${p}.html`)) add('page-missing', path.join(SITE, `${p}.html`), 0, 'page was not generated')
}
if (!htmlFiles.length) add('page-missing', SITE, 0, 'no generated site/*.html found')
for (const f of htmlFiles) { if (!fs.existsSync(f)) { add('page-missing', f, 0, 'file not found'); continue } checkPage(f) }

const srcFiles = [
  ...walk(path.join(ROOT, 'src'), (p) => /\.(mjs|js|css|html)$/i.test(p)),
  ...walk(path.join(SITE, 'assets'), (p) => /\.(js|css)$/i.test(p)),
]
for (const f of srcFiles) checkSource(f)

// de-duplicate and report
const seen = new Set()
const unique = findings.filter((f) => { const k = `${f.rule}|${f.file}|${f.line}|${f.msg}`; if (seen.has(k)) return false; seen.add(k); return true })
unique.sort((x, y) => x.file.localeCompare(y.file) || x.line - y.line || x.rule.localeCompare(y.rule))

if (opts.json) console.log(JSON.stringify({ ok: unique.length === 0, pages: htmlFiles.length, sources: srcFiles.length, findings: unique }, null, 2))
else {
  for (const f of unique) console.log(`FAIL [${f.rule}] ${f.file}${f.line ? `:${f.line}` : ''}  ${f.msg}`)
  const byRule = {}
  for (const f of unique) byRule[f.rule] = (byRule[f.rule] || 0) + 1
  console.log(`\nfacts: ${htmlFiles.length} page(s), ${srcFiles.length} source file(s), ${items.length} priced item(s) in data`)
  console.log(unique.length ? `facts: FAILED, ${unique.length} problem(s): ${Object.entries(byRule).map(([k, v]) => `${k}=${v}`).join(' ')}` : 'facts: OK')
}
process.exit(unique.length ? 1 : 0)
