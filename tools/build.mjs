#!/usr/bin/env node
// Zero-dependency site generator.
//
//   node tools/build.mjs                 build every src/pages/*.mjs into site/<slug>.html
//   node tools/build.mjs --strict        also fail (exit 1) when an expected page is missing or a check warns
//   node tools/build.mjs --pages=DIR --out=DIR [--styles=DIR] [--assets=DIR]   build other page modules into another folder (tests, stubs)
//   node tools/build.mjs --target=connected [--strict]   the connected build: same pages, written to dist-connected/
//   node tools/build.mjs --target=connected --connected-assets=DIR   connected-only assets from DIR (default src/connected/assets)
//
// Targets. "public" (the default) writes site/, the committed public site: nothing in it links to the Hub.
// "connected" writes dist-connected/ (never committed): the same pages with the Hub's request links and copy
// (page bodies receive { target } as their second argument). Its assets are copied from site/assets/{img,fonts,js},
// then src/connected/assets/ (connected-only: js/wren-ai.js, js/wren-call.js and the hash-pinned js/vendor/ call core) over them. js/concierge.js is generated from the public one with
// the setRemote hook patched in (src/lib/connected-concierge.mjs; an edit that no longer fits fails the build). Its pages also carry
// <meta name="wren-endpoint"> and load wren-ai.js after concierge.js, and it writes assets/data/wren-knowledge.json
// (the public facts from content/site-data.mjs; see src/lib/wren-knowledge.mjs). The public build has none of these.
// Every URL in both builds is relative, so either folder works under a sub-path such as /azure-haven/; the one
// exception is the Hub's own root-relative /help/ links in the connected build, which are not checked here.
//
// One broken or missing page is reported and never stops the others. Exit code 1 if any page failed.
// Also concatenates src/styles/*.css (filename order) into <out>/assets/css/site.css when any exist.
// CSS structure check (each src/styles/*.css): braces balance, no declaration where only rules are allowed,
// and no rule left outside @layer after the file's opening layer closes. See scanCss below.
// Link check (every page, <head> and <body>): href, src and srcset, both quote styles and unquoted.
// Local page targets and their #ids, local asset files and icon <use> ids are checked. External URLs,
// mailto:, tel: and data: are skipped. A broken target is a warning; --strict turns warnings into a failure.
// --assets=DIR points asset lookups at another folder than the committed site/ (tests use an empty one).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { usesSprite } from '../src/lib/sprite.mjs'
import { minifyCss } from './minify-css.mjs'
import { connectedConcierge } from '../src/lib/connected-concierge.mjs'
import { dataForTarget } from '../src/lib/demo-notice.mjs'
import { wrenKnowledge, WREN_KNOWLEDGE_FILE } from '../src/lib/wren-knowledge.mjs'
import { verifyVendor } from '../src/lib/call-vendor.mjs'
import { inlineScriptHashes, connectedPolicy, headersFile, cspMeta } from '../src/lib/connected-csp.mjs'
import { REDIRECTS, redirectPage } from '../src/lib/redirect.mjs'
import { rootRelative } from './deploy/root-404.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split(/=(.*)/s)
    return [k, v ?? true]
  }),
)
const TARGETS = ['public', 'connected']
const TARGET = args.target === undefined ? 'public' : args.target
if (!TARGETS.includes(TARGET)) {
  console.error(`FATAL  --target must be one of ${TARGETS.join(', ')} (got ${JSON.stringify(TARGET)})`)
  process.exit(2)
}
const CONNECTED = TARGET === 'connected'
const PAGES_DIR = path.resolve(ROOT, args.pages || 'src/pages')
const OUT_DIR = path.resolve(ROOT, args.out || (CONNECTED ? 'dist-connected' : 'site'))
const SITE_DIR = path.resolve(ROOT, args.assets || 'site') // assets (img, js, fonts) live here
const STYLES_DIR = path.resolve(ROOT, args.styles || 'src/styles')
const ICONS_FILE = path.join(SITE_DIR, 'assets/img/icons.svg')
const STRICT = !!args.strict
const HUB_PREFIX = '/help/' // the Haven's helpdesk, served at the host root beside this site; connected build only
const CONNECTED_404_BASE = '/azure-haven/' // the connected 404's root-relative base (tools/deploy/root-404.mjs); connected build only
// Assets only the connected build carries (wren-ai.js). Copied over <out>/assets; never part of site/.
const CONNECTED_ASSETS_DIR = path.resolve(ROOT, args['connected-assets'] || 'src/connected/assets')

/** Pages the contract lists. Missing ones are reported, not fatal (unless --strict). */
const EXPECTED = ['index', 'offers', 'stay', 'spa', 'dining', 'experiences', 'haven', 'faq', 'contact', 'reserve', 'my-stays', 'policies', '404']

const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/')
const errors = [] // { where, message }
const warnings = []
const fail = (where, message) => errors.push({ where, message })
const warn = (where, message) => warnings.push({ where, message })

// ---------------------------------------------------------------- reference parsing (pure; used by the link check)
const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'", '#x27': "'" }
const unescapeAttr = (s) => s.replace(/&(#x27|#39|amp|quot|apos|lt|gt);/g, (_, k) => ENTITIES[k])
const safeDecode = (s) => { try { return decodeURIComponent(s) } catch { return s } }

/**
 * Every href, src and srcset value on an element in an HTML document, whatever the quote style
 * (double, single or none). Comments go, and script/style bodies are emptied, so markup inside JS strings is not read.
 * Returns [{ tag, attr, value }] with the attribute value entity-decoded.
 */
function urlAttributes(html) {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b([^>]*)>[\s\S]*?<\/\1\s*>/gi, '<$1$2></$1>')
  const tagRe = /<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g
  const attrRe = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  const found = []
  for (const t of text.matchAll(tagRe)) {
    for (const a of t[2].matchAll(attrRe)) {
      const attr = a[1].toLowerCase()
      if (attr !== 'href' && attr !== 'src' && attr !== 'srcset') continue
      found.push({ tag: t[1].toLowerCase(), attr, value: unescapeAttr(a[2] ?? a[3] ?? a[4] ?? '') })
    }
  }
  return found
}

/** The URLs in one attribute: the single value, or each candidate of a srcset. */
function urlsOf({ attr, value }) {
  if (attr !== 'srcset') return [value.trim()]
  return value.split(',').map((part) => part.trim().split(/\s+/)[0]).filter(Boolean)
}

/** External, mailto:, tel:, data:, javascript: and protocol-relative URLs: not checked here. */
const isExternalUrl = (u) => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(u)

// ---------------------------------------------------------------- shared inputs (fatal if broken)
let data, layoutMod, seoMod
try {
  data = dataForTarget((await import(pathToFileURL(path.join(ROOT, 'content/site-data.mjs')).href)).default, TARGET)
  layoutMod = await import(pathToFileURL(path.join(ROOT, 'src/layout.mjs')).href)
  seoMod = await import(pathToFileURL(path.join(ROOT, 'src/lib/seo.mjs')).href)
} catch (e) {
  console.error(`FATAL  cannot load data, layout or seo: ${e.stack || e.message}`)
  process.exit(2)
}
if (!data || !data.brand) {
  console.error('FATAL  content/site-data.mjs has no default export with .brand')
  process.exit(2)
}
if (data.policies?.currency?.code !== 'USD' && data.currency !== 'USD') {
  warn('content/site-data.mjs', 'data does not carry currency "USD" (BRIEF.md: owner decided US dollars on 2026-12-17)')
}

// ---------------------------------------------------------------- icons
let icons = ''
if (fs.existsSync(ICONS_FILE)) {
  const svg = fs.readFileSync(ICONS_FILE, 'utf8')
  icons = (svg.match(/<symbol[\s\S]*?<\/symbol>/g) || []).join('')
  if (!icons) warn(rel(ICONS_FILE), 'no <symbol> elements found; icon() references will render empty')
} else {
  warn(rel(ICONS_FILE), 'missing; icon() references will render empty until it exists')
}
const iconIds = new Set([...icons.matchAll(/<symbol[^>]*\sid="([^"]+)"/g)].map((m) => m[1]))

// ---------------------------------------------------------------- CSS structure (pure; run on each src/styles file)
// A small hand-written scanner, not a CSS parser. maskCss blanks comments, strings and unquoted url(...), so the
// braces, colons and semicolons inside them never count. scanCss then walks the rest with a stack of open blocks.
// It reports:
//   1. braces that do not balance, or that go negative;
//   2. a declaration (or any other statement) where only rules are allowed: the top level, or directly inside
//      @layer, @media, @container, @supports. Declarations are fine inside a style rule, inside a descriptor
//      block (@property, @font-face, ...), and in any at-rule nested inside those (CSS nesting);
//   3. when the file opens with `@layer <name> {`: a rule or declaration outside every @layer after that first
//      layer has closed. Further @layer blocks may follow it (20-components.css, 50-index.css). A rule with a
//      comment that says "unlayered" directly above it is allowed (30-chrome.css documents one that way).
const DESCRIPTOR_AT = new Set(['property', 'font-face', 'page', 'counter-style', 'font-feature-values', 'position-try', 'view-transition'])
// At-rules that end with ; and have no block. Every other at-rule must have one.
const STATEMENT_AT = new Set(['import', 'charset', 'namespace', 'layer'])
const DECLARATION = /^(?:--[\w-]+|-?[a-zA-Z_][\w-]*)\s*:/
// A line of a rule's prelude that reads as a declaration: "color: red" (colon then whitespace). a:hover and ::before have no space after the colon.
const DECLARATION_LINE = /^[ \t]*(?=-{0,2}[a-z][a-z0-9-]*[ \t]*:[ \t]+\S)/m

/** masked from `from` to `to`, with everything inside an unclosed ( blanked (line breaks kept): a multiline condition is not a declaration list. */
function outsideParens(masked, from, to) {
  let depth = 0
  let out = ''
  for (let i = from; i < to; i++) {
    const c = masked[i]
    out += depth > 0 && c !== ')' && c !== '\n' ? ' ' : c
    if (c === '(') depth++
    else if (c === ')' && depth > 0) depth--
  }
  return out
}

/** Comments, strings and unquoted url(...) replaced by spaces (newlines kept), so the rest is code only. */
function maskCss(src) {
  const blank = (s) => s.replace(/[^\n]/g, ' ')
  const comments = [] // { start, end, text }
  const problems = [] // { index, message }
  let out = ''
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2)
      const end = close === -1 ? src.length : close + 2
      if (close === -1) problems.push({ index: i, message: 'comment is never closed' })
      comments.push({ start: i, end, text: src.slice(i + 2, close === -1 ? src.length : close) })
      out += blank(src.slice(i, end))
      i = end
    } else if (c === '"' || c === "'") {
      let j = i + 1
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1
      j = Math.min(j, src.length)
      const closed = src[j] === c
      if (!closed) problems.push({ index: i, message: 'string is never closed' })
      out += c + blank(src.slice(i + 1, j)) + (closed ? c : '')
      i = closed ? j + 1 : j
    } else if (/^url\(/i.test(src.slice(i, i + 4)) && !/[\w-]/.test(src[i - 1] ?? '')) {
      const open = i + 3
      let k = open + 1
      while (k < src.length && /\s/.test(src[k])) k++
      if (src[k] === '"' || src[k] === "'") { out += src.slice(i, open + 1); i = open + 1; continue } // a quoted url is a string
      const close = src.indexOf(')', open + 1)
      const end = close === -1 ? src.length : close
      out += src.slice(i, open + 1) + blank(src.slice(open + 1, end)) + (close === -1 ? '' : ')')
      i = close === -1 ? src.length : close + 1
    } else if (c === '\\') {
      out += src.slice(i, i + 2)
      i += 2
    } else {
      out += c
      i++
    }
  }
  return { masked: out, comments, problems }
}

/** Problems in one stylesheet: [{ line, message }]. Pure: no files, no output. */
function scanCss(src) {
  const { masked, comments, problems } = maskCss(src) // masked: same length and line breaks as src
  const found = [...problems] // { index, message }
  const starts = [0]
  for (let k = 0; k < masked.length; k++) if (masked[k] === '\n') starts.push(k + 1)
  const lineAt = (index) => {
    let lo = 0
    let hi = starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (starts[mid] <= index) lo = mid
      else hi = mid - 1
    }
    return lo + 1
  }
  const shown = (text) => {
    const t = text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').trim()
    return t.length > 60 ? `${t.slice(0, 57)}...` : t
  }
  const opensWithLayer = /^@layer\b[^;{]*\{/.test(masked.trimStart())
  const stack = [{ kind: 'root', open: -1, layer: false }]
  const permissive = () => stack.some((f) => f.kind === 'style' || f.kind === 'desc') // declarations allowed here
  const inLayer = () => stack.some((f) => f.layer)
  const inKeyframes = () => stack.some((f) => f.kind === 'keyframes') // keyframe selectors (from, 50%) are not cascade rules
  const startOf = (from, to) => { let s = from; while (s < to && /\s/.test(masked[s])) s++; return s }
  const unlayeredAbove = (at) => {
    for (let c = comments.length - 1; c >= 0; c--) {
      if (comments[c].end > at) continue
      return masked.slice(comments[c].end, at).trim() === '' && /\bunlayered\b/i.test(comments[c].text)
    }
    return false
  }
  let firstLayer = null // the frame of the file's opening @layer block
  let closedAt = null // index of the } that closed firstLayer
  let pending = 0 // index just after the last ; { or }

  /** Text from `from` to `to` that is a statement or trailing text: only legal where rules are allowed if it is not an at-rule. */
  const checkStatement = (from, to) => {
    const text = masked.slice(from, to).trim()
    if (!text) return
    if (text.startsWith('@')) {
      const name = (/^@([\w-]+)/.exec(text) || [])[1] || ''
      if (!STATEMENT_AT.has(name)) found.push({ index: startOf(from, to), message: `at-rule needs a block: "${shown(src.slice(from, to))}"` })
      return
    }
    if (permissive()) return
    const message = DECLARATION.test(text)
      ? `declaration outside any rule: "${shown(src.slice(from, to))}"`
      : `text outside any rule: "${shown(src.slice(from, to))}"`
    found.push({ index: startOf(from, to), message })
  }

  for (let k = 0; k < masked.length; k++) {
    const c = masked[k]
    if (c === ';') {
      checkStatement(pending, k)
      pending = k + 1
    } else if (c === '{') {
      const at = startOf(pending, k)
      const text = masked.slice(at, k).trim()
      // In a rule-only context a declaration with no semicolon would swallow the next rule's selector: "color: red" + ".x {".
      // An at-rule prelude (first character @) is never checked: its lines are conditions, even when they contain a colon.
      const decl = permissive() || text.startsWith('@') ? null : DECLARATION_LINE.exec(outsideParens(masked, at, k))
      if (decl) {
        const start = at + decl.index + decl[0].length
        const nl = src.indexOf('\n', start)
        found.push({ index: start, message: `declaration outside any rule: "${shown(src.slice(start, Math.min(nl === -1 ? k : nl, k)))}"` })
      }
      if (text.startsWith('@')) {
        const name = (/^@([\w-]+)/.exec(text) || [])[1] || ''
        const kind = DESCRIPTOR_AT.has(name) ? 'desc' : /keyframes$/.test(name) ? 'keyframes' : 'rules'
        const frame = { kind, open: k, layer: name === 'layer' }
        if (frame.layer && stack.length === 1 && opensWithLayer && !firstLayer) firstLayer = frame
        stack.push(frame)
      } else {
        if (closedAt !== null && !permissive() && !inLayer() && !inKeyframes() && !unlayeredAbove(at)) {
          found.push({ index: at, message: `rule outside every @layer: "${shown(src.slice(at, k))}" (the layer opened on line ${lineAt(firstLayer.open)} closed on line ${lineAt(closedAt)})` })
        }
        stack.push({ kind: 'style', open: k, layer: false })
      }
      pending = k + 1
    } else if (c === '}') {
      checkStatement(pending, k)
      pending = k + 1
      if (stack.length === 1) found.push({ index: k, message: 'unexpected } with no block open' })
      else {
        const frame = stack.pop()
        if (frame === firstLayer) closedAt = k
      }
    }
  }
  checkStatement(pending, masked.length)
  for (const frame of stack.slice(1)) found.push({ index: frame.open, message: 'this { is never closed' })

  return found
    .sort((a, b) => a.index - b.index)
    .map((p) => ({ line: lineAt(p.index), message: p.message }))
}

// ---------------------------------------------------------------- connected target: a fresh folder with the shared assets
if (CONNECTED) {
  if (path.resolve(OUT_DIR) === path.resolve(SITE_DIR)) {
    console.error('FATAL  --target=connected must not write into the public site/ folder: give it another --out')
    process.exit(2)
  }
  fs.rmSync(OUT_DIR, { recursive: true, force: true }) // never leave a page from an earlier build behind
  for (const sub of ['img', 'fonts', 'js']) {
    const from = path.join(SITE_DIR, 'assets', sub)
    if (fs.existsSync(from)) fs.cpSync(from, path.join(OUT_DIR, 'assets', sub), { recursive: true })
  }
  // Connected-only assets (wren-ai.js) come from their own folder, never from site/, so GitHub Pages never serves them.
  if (fs.existsSync(CONNECTED_ASSETS_DIR)) fs.cpSync(CONNECTED_ASSETS_DIR, path.join(OUT_DIR, 'assets'), { recursive: true })
  else warn(rel(CONNECTED_ASSETS_DIR), 'missing; the connected build has no wren-ai.js')
  // The vendored call core and livekit-client: hash-pinned, copied as they are. A changed or missing file fails the build.
  for (const problem of verifyVendor(path.join(CONNECTED_ASSETS_DIR, 'js/vendor'))) fail('src/connected/assets/js/vendor', problem)
  // concierge.js: the public one with the AI hook patched in, so the two cannot drift apart.
  const concierge = path.join(SITE_DIR, 'assets/js/concierge.js')
  try {
    fs.writeFileSync(path.join(OUT_DIR, 'assets/js/concierge.js'), connectedConcierge(fs.readFileSync(concierge, 'utf8')))
  } catch (e) {
    fail(rel(concierge), e.message)
  }
  // Wren's knowledge: the public facts from site-data, for the Hub's Wren service.
  const knowledge = path.join(OUT_DIR, WREN_KNOWLEDGE_FILE)
  fs.mkdirSync(path.dirname(knowledge), { recursive: true })
  fs.writeFileSync(knowledge, wrenKnowledge(data))
}
// A connected-only script in site/ would be published on GitHub Pages and copied into the connected build twice over.
for (const f of layoutMod.CONNECTED_TAIL_SCRIPTS || []) {
  if (fs.existsSync(path.join(SITE_DIR, 'assets/js', f))) {
    warn(rel(path.join(SITE_DIR, 'assets/js', f)), `connected-only script in the public site: move it to ${rel(path.join(CONNECTED_ASSETS_DIR, 'js', f))}`)
  }
}

// ---------------------------------------------------------------- CSS
const cssOut = path.join(OUT_DIR, 'assets/css/site.css')
let cssFiles = []
if (fs.existsSync(STYLES_DIR)) {
  cssFiles = fs.readdirSync(STYLES_DIR).filter((f) => f.endsWith('.css')).sort((a, b) => a.localeCompare(b, 'en'))
}
for (const f of cssFiles) {
  const where = rel(path.join(STYLES_DIR, f))
  for (const p of scanCss(fs.readFileSync(path.join(STYLES_DIR, f), 'utf8'))) warn(`${where}:${p.line}`, p.message)
}
if (cssFiles.length) {
  const css = cssFiles
    .map((f) => `/* ---- ${rel(path.join(STYLES_DIR, f))} ---- */\n${fs.readFileSync(path.join(STYLES_DIR, f), 'utf8').trim()}\n`)
    .join('\n')
  fs.mkdirSync(path.dirname(cssOut), { recursive: true })
  // Minified (tools/minify-css.mjs). The scan above ran on the source, so the structure check is unaffected.
  fs.writeFileSync(cssOut, `/* Generated by tools/build.mjs from ${rel(STYLES_DIR)}/*.css (minified). Do not edit. */\n${minifyCss(css)}\n`)
}
const hasCss = cssFiles.length > 0 || fs.existsSync(cssOut)

// ---------------------------------------------------------------- pages
const pageFiles = fs.existsSync(PAGES_DIR)
  ? fs.readdirSync(PAGES_DIR).filter((f) => f.endsWith('.mjs')).sort()
  : []
if (!fs.existsSync(PAGES_DIR)) fail(rel(PAGES_DIR), 'pages folder does not exist')

const built = [] // { slug, file, html, title, description }
const seenSlugs = new Map()

for (const f of pageFiles) {
  const where = rel(path.join(PAGES_DIR, f))
  try {
    const mod = await import(pathToFileURL(path.join(PAGES_DIR, f)).href)
    const page = mod.default
    if (!page || typeof page !== 'object') throw new Error('no default export object')
    const problems = []
    if (typeof page.slug !== 'string' || !/^[a-z0-9-]+$/.test(page.slug)) problems.push('slug must be lower-case letters, digits and hyphens')
    if (typeof page.title !== 'string' || !page.title.trim()) problems.push('title is missing')
    if (typeof page.description !== 'string' || !page.description.trim()) problems.push('description is missing')
    if (typeof page.body !== 'function') problems.push('body must be a function (data) => html')
    if (page.scripts !== undefined && !Array.isArray(page.scripts)) problems.push('scripts must be an array of file names')
    if (problems.length) throw new Error(problems.join('; '))
    if (page.slug !== f.replace(/\.mjs$/, '')) warn(where, `slug "${page.slug}" differs from the file name`)
    if (seenSlugs.has(page.slug)) throw new Error(`slug "${page.slug}" already used by ${seenSlugs.get(page.slug)}`)
    seenSlugs.set(page.slug, where)

    const bodyOut = await page.body(data, { target: TARGET })
    const body = String(bodyOut ?? '')
    if (!body.trim()) throw new Error('body returned nothing')

    // The sprite is inlined only on pages that reference one, so a page with no icons carries no sprite bytes.
    // The header and footer are part of the rendered page too: an icon there counts, so render without the sprite
    // first, then again with it when the body or that rendered chrome uses an icon.
    const bare = layoutMod.layout(page, body, data, { icons: '', css: hasCss, source: where, target: TARGET })
    const doc = usesSprite(body, bare)
      ? layoutMod.layout(page, body, data, { icons, css: hasCss, source: where, target: TARGET })
      : bare
    built.push({ slug: page.slug, where, page, doc, body })
  } catch (e) {
    fail(where, e.stack ? e.stack.split('\n').slice(0, 4).join('\n           ') : String(e))
  }
}

// ---------------------------------------------------------------- checks (warnings; never block a write)
/** The id values in an HTML or SVG document, comments removed first so a commented-out element does not count. */
const idsIn = (html) => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\sid=(?:"([^"]+)"|'([^']+)')/g)].map((m) => m[1] ?? m[2])

/** The HTML with every <script>…</script> element cut out (any case), for text checks. Not a sanitizer: it only reads our own built pages. */
function withoutScripts(html) {
  const lower = html.toLowerCase()
  let out = ''
  let i = 0
  for (;;) {
    const start = lower.indexOf('<script', i)
    if (start < 0) return out + html.slice(i)
    out += html.slice(i, start)
    const end = lower.indexOf('</script', start)
    if (end < 0) return out
    const close = lower.indexOf('>', end)
    i = close < 0 ? html.length : close + 1
  }
}

const ids = new Map() // slug -> Set(id)
for (const b of built) ids.set(b.slug, new Set(idsIn(b.doc)))
const builtSlugs = new Set(built.map((b) => b.slug))

const missingAssets = new Map() // absolute path -> slugs that use it
for (const b of built) {
  const { where, body, doc } = b
  const h1 = (body.match(/<h1[\s>]/g) || []).length
  if (h1 !== 1) warn(where, `has ${h1} <h1> elements in main (need exactly one)`)
  let last = 1
  for (const m of body.matchAll(/<h([1-6])[\s>]/g)) {
    const lvl = Number(m[1])
    if (lvl > last + 1) warn(where, `heading jumps from h${last} to h${lvl}`)
    last = lvl
  }
  const idList = idsIn(doc)
  const dup = [...new Set(idList.filter((id, i) => idList.indexOf(id) !== i))]
  if (dup.length) warn(where, `duplicate id(s): ${dup.join(', ')}`)
  if (/<main[\s>]/.test(body)) warn(where, 'body contains its own <main>; the layout already provides it')
  if (/\bjmd\b|\bj\$|\bjamaican dollars?\b|(?<!\bUS)\$\d/i.test(withoutScripts(body))) warn(where, 'bare "$" price or the old Jamaican currency in the page (prices are US$, USD)')

  for (const r of urlAttributes(doc)) {
    if (r.tag === 'use' && r.attr === 'href' && r.value.startsWith('#')) { // SVG sprite reference: <use href="#icon-name">
      if (iconIds.size && !iconIds.has(r.value.slice(1))) warn(where, `icon "${r.value.slice(1)}" not in icons.svg`)
      continue
    }
    for (const raw of urlsOf(r)) { // a file-backed <use href="file.svg#id"> goes through the asset check below too
      if (!raw || isExternalUrl(raw)) continue
      if (CONNECTED && raw.startsWith(HUB_PREFIX)) continue // the Hub is another site: its pages are not in this build
      const [, file = '', hash = ''] = raw.match(/^([^#?]*)(?:\?[^#]*)?(?:#(.*))?$/) || []
      if (file === '' || file.endsWith('.html')) { // a page, or a #fragment on this page
        const target = file === '' ? b.slug : file.replace(/^\.\//, '').replace(/\.html$/, '')
        if (!builtSlugs.has(target)) {
          if (file !== '' && !EXPECTED.includes(target)) warn(where, `link "${raw}" points to a page that is not planned`)
          continue // planned but not built yet: reported once under "missing pages"
        }
        if (hash && !ids.get(target).has(safeDecode(hash))) warn(where, `link "${raw}": no id="${hash}" on ${target}.html`)
        continue
      }
      // Any other local URL is a file: under site/, or the generated site.css under the output folder. The connected
      // build also has connected-only files (wren-ai.js) that exist only in its output folder.
      const name = safeDecode(file).replace(/^\/+/, '')
      const inOut = name.startsWith('assets/css/') || (CONNECTED && fs.existsSync(path.join(OUT_DIR, name)))
      const abs = path.join(inOut ? OUT_DIR : SITE_DIR, name)
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        if (r.tag === 'use' && hash) { // <use href="file.svg#id">: the id must be in that file
          const frag = safeDecode(hash)
          if (!idsIn(fs.readFileSync(abs, 'utf8')).includes(frag)) warn(where, `link "${raw}": no id="${frag}" in ${file}`)
        }
        continue
      }
      if ((r.tag === 'a' || r.tag === 'area') && !/\.[a-z0-9]+$/i.test(file)) { warn(where, `link "${raw}" is not a page link`); continue }
      missingAssets.set(abs, [...(missingAssets.get(abs) || []), b.slug])
    }
  }
}

for (const [abs, slugs] of missingAssets) {
  const users = [...new Set(slugs)]
  warn(rel(abs), `missing (used by ${users.length === built.length ? 'every page' : users.join(', ')})`)
}

const dupes = (key) => {
  const by = new Map()
  for (const b of built) {
    const v = key === 'title' ? seoMod.pageTitle(b.page, data) : b.page.description.trim()
    by.set(v, [...(by.get(v) || []), b.slug])
  }
  for (const [v, slugs] of by) if (slugs.length > 1) warn(slugs.map((s) => `${s}.mjs`).join(', '), `share the same ${key}: "${v}"`)
}
dupes('title')
dupes('description')

const missing = EXPECTED.filter((s) => !builtSlugs.has(s) && !pageFiles.includes(`${s}.mjs`))

// ---------------------------------------------------------------- write
fs.mkdirSync(OUT_DIR, { recursive: true })
for (const b of built) {
  try {
    fs.writeFileSync(path.join(OUT_DIR, `${b.slug}.html`), b.doc)
  } catch (e) {
    fail(b.where, `could not write ${b.slug}.html: ${e.message}`)
  }
}
// Connected build: the response headers for the Hub web server (the same policy the pages carry as a meta tag).
const connectedCsp = CONNECTED ? connectedPolicy([...new Set(built.flatMap((b) => inlineScriptHashes(b.doc)))]) : null
if (CONNECTED) {
  const policy = connectedCsp
  try {
    fs.writeFileSync(path.join(OUT_DIR, '_headers'), headersFile(policy))
  } catch (e) {
    fail('_headers', `could not write the header file: ${e.message}`)
  }
}
for (const r of REDIRECTS) {
  if (builtSlugs.has(r.from)) fail(rel(OUT_DIR), `redirect ${r.from}.html would overwrite a built page`)
  else {
    // Connected pages each carry exactly one CSP meta (the same policy as _headers); the redirect page has no inline script.
    const html = redirectPage({ to: r.to, label: r.label, connected: CONNECTED })
    const page = CONNECTED ? html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n    ' + cspMeta(connectedCsp)) : html
    fs.writeFileSync(path.join(OUT_DIR, `${r.from}.html`), page)
  }
}

// Connected build: 404.html's relative URLs become root-relative (the same rewrite the Pages deploy makes for the public
// site), so a missing nested path (/azure-haven/a/b/) still loads its styles and its "Back to the Haven" link.
// The public 404 stays relative and unchanged.
if (CONNECTED && builtSlugs.has('404')) {
  const file = path.join(OUT_DIR, '404.html')
  try {
    fs.writeFileSync(file, rootRelative(fs.readFileSync(file, 'utf8'), CONNECTED_404_BASE))
  } catch (e) {
    fail('404.html', `could not make its links root-relative: ${e.message}`)
  }
}

// ---------------------------------------------------------------- report
const out = []
out.push(`Azure Haven build${CONNECTED ? ' (target: connected)' : ''}  pages: ${rel(PAGES_DIR)}  ->  ${rel(OUT_DIR)}`)
out.push(`  indexing: ${seoMod.ALLOW_SEARCH_INDEXING ? 'ALLOWED' : 'noindex (ALLOW_SEARCH_INDEXING = false in src/lib/seo.mjs)'}`)
out.push(`  css: ${cssFiles.length ? `${cssFiles.length} file(s) -> ${rel(cssOut)}` : 'no src/styles/*.css yet; site.css not written'}`)
const ok = built.filter((b) => !errors.some((e) => e.where === b.where))
out.push(`  built ${ok.length}: ${ok.map((b) => `${b.slug}.html`).join(', ') || '(none)'}`)
if (missing.length) out.push(`  MISSING ${missing.length}: ${missing.map((s) => `${rel(PAGES_DIR)}/${s}.mjs`).join(', ')}`)
for (const e of errors) out.push(`  FAILED  ${e.where}\n           ${e.message}`)
for (const w of warnings) out.push(`  warn    ${w.where}: ${w.message}`)
// --strict also fails on missing pages and on warnings; say so on the RESULT line, not just in the exit code.
const strictReasons = STRICT
  ? [missing.length && `${missing.length} missing page(s)`, warnings.length && `${warnings.length} warning(s)`].filter(Boolean)
  : []
if (errors.length) {
  const strictNote = strictReasons.length ? ` --strict also failed: ${strictReasons.join(', ')}.` : ''
  out.push(`RESULT  ${errors.length} page(s) failed; the others were written.${strictNote}`)
} else if (strictReasons.length) {
  out.push(`RESULT  FAILED in --strict mode: ${strictReasons.join(' and ')}. Pages were written; fix these, or run without --strict.`)
} else {
  out.push('RESULT  ok')
}
console.log(out.join('\n'))

process.exitCode = errors.length || strictReasons.length ? 1 : 0
