#!/usr/bin/env node
// Zero-dependency site generator.
//
//   node tools/build.mjs                 build every src/pages/*.mjs into site/<slug>.html
//   node tools/build.mjs --strict        also fail (exit 1) when an expected page is missing or a check warns
//   node tools/build.mjs --pages=DIR --out=DIR [--styles=DIR] [--assets=DIR]   build other page modules into another folder (tests, stubs)
//
// One broken or missing page is reported and never stops the others. Exit code 1 if any page failed.
// Also concatenates src/styles/*.css (filename order) into <out>/assets/css/site.css when any exist.
// Link check (every page, <head> and <body>): href, src and srcset, both quote styles and unquoted.
// Local page targets and their #ids, local asset files and icon <use> ids are checked. External URLs,
// mailto:, tel: and data: are skipped. A broken target is a warning; --strict turns warnings into a failure.
// --assets=DIR points asset lookups at another folder than the committed site/ (tests use an empty one).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split(/=(.*)/s)
    return [k, v ?? true]
  }),
)
const PAGES_DIR = path.resolve(ROOT, args.pages || 'src/pages')
const OUT_DIR = path.resolve(ROOT, args.out || 'site')
const SITE_DIR = path.resolve(ROOT, args.assets || 'site') // assets (img, js, fonts) live here
const STYLES_DIR = path.resolve(ROOT, args.styles || 'src/styles')
const ICONS_FILE = path.join(SITE_DIR, 'assets/img/icons.svg')
const STRICT = !!args.strict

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
  data = (await import(pathToFileURL(path.join(ROOT, 'content/site-data.mjs')).href)).default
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
if (data.policies?.currency?.code !== 'JMD' && data.currency !== 'JMD') {
  warn('content/site-data.mjs', 'data does not carry currency "JMD" (BRIEF.md: owner decided Jamaican dollars on 2026-12-16)')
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

// ---------------------------------------------------------------- CSS
const cssOut = path.join(OUT_DIR, 'assets/css/site.css')
let cssFiles = []
if (fs.existsSync(STYLES_DIR)) {
  cssFiles = fs.readdirSync(STYLES_DIR).filter((f) => f.endsWith('.css')).sort((a, b) => a.localeCompare(b, 'en'))
}
if (cssFiles.length) {
  const css = cssFiles
    .map((f) => `/* ---- ${rel(path.join(STYLES_DIR, f))} ---- */\n${fs.readFileSync(path.join(STYLES_DIR, f), 'utf8').trim()}\n`)
    .join('\n')
  fs.mkdirSync(path.dirname(cssOut), { recursive: true })
  fs.writeFileSync(cssOut, `/* Generated by tools/build.mjs from ${rel(STYLES_DIR)}/*.css. Do not edit. */\n${css}`)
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

    const bodyOut = await page.body(data)
    const body = String(bodyOut ?? '')
    if (!body.trim()) throw new Error('body returned nothing')

    const doc = layoutMod.layout(page, body, data, { icons, css: hasCss, source: where })
    built.push({ slug: page.slug, where, page, doc, body })
  } catch (e) {
    fail(where, e.stack ? e.stack.split('\n').slice(0, 4).join('\n           ') : String(e))
  }
}

// ---------------------------------------------------------------- checks (warnings; never block a write)
const ids = new Map() // slug -> Set(id)
for (const b of built) ids.set(b.slug, new Set([...b.doc.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])))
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
  const idList = [...doc.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
  const dup = [...new Set(idList.filter((id, i) => idList.indexOf(id) !== i))]
  if (dup.length) warn(where, `duplicate id(s): ${dup.join(', ')}`)
  if (/<main[\s>]/.test(body)) warn(where, 'body contains its own <main>; the layout already provides it')
  if (/\bUSD\b|(?<![J\w])\$\d/.test(body.replace(/<script[\s\S]*?<\/script>/g, ''))) warn(where, 'bare "$" price or "USD" in the page (prices are J$, JMD)')

  for (const r of urlAttributes(doc)) {
    if (r.tag === 'use') { // SVG sprite reference: <use href="#icon-name">
      if (r.attr === 'href' && r.value.startsWith('#') && iconIds.size && !iconIds.has(r.value.slice(1))) warn(where, `icon "${r.value.slice(1)}" not in icons.svg`)
      continue
    }
    for (const raw of urlsOf(r)) {
      if (!raw || isExternalUrl(raw)) continue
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
      // Any other local URL is a file: under site/, or the generated site.css under the output folder.
      const name = safeDecode(file).replace(/^\/+/, '')
      const abs = path.join(name.startsWith('assets/css/') ? OUT_DIR : SITE_DIR, name)
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) continue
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

// ---------------------------------------------------------------- report
const out = []
out.push(`Azure Haven build  pages: ${rel(PAGES_DIR)}  ->  ${rel(OUT_DIR)}`)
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
