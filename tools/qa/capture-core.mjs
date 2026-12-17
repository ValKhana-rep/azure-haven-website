// Pure helpers for the capture harness (tools/qa/capture.mjs). No browser, no file system writes: everything here
// takes plain data and returns plain data, so tools/tests/capture-core.test.mjs can check it without Chromium.
import path from 'node:path'

export const VIEWPORTS = {
  1440: { width: 1440, height: 900 },
  768: { width: 768, height: 1024 },
  390: { width: 390, height: 844 },
  360: { width: 360, height: 740 },
}
export const WIDTHS = [1440, 768, 390, 360]
export const KEYBOARD_WIDTHS = [390, 1440]
export const REDUCED_WIDTHS = [390, 1440]
export const SKIPPABLE = ['reduced', 'nojs', 'zoom', 'keyboard', 'states']
export const KEYBOARD_STOPS = 60
export const ASSET_TYPES = ['html', 'css', 'js', 'font', 'image', 'other']

const splitList = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean)

/** Parses --pages=a,b  --out=dir  --skip=x,y  --help. Returns { pages, out, skip:Set, help, error }. */
export function parseArgs(argv) {
  const res = { pages: null, out: null, skip: new Set(), help: false, error: null }
  for (const a of argv) {
    const m = /^--([\w-]+)(?:=(.*))?$/s.exec(a)
    if (!m) return { ...res, error: `unexpected argument "${a}"` }
    const [, key, val] = m
    if (key === 'help') res.help = true
    else if (key === 'pages') {
      const list = splitList(val)
      if (!list.length) return { ...res, error: '--pages needs at least one page name' }
      res.pages = list
    } else if (key === 'out') {
      if (!val) return { ...res, error: '--out needs a folder' }
      res.out = val
    } else if (key === 'skip') {
      for (const s of splitList(val)) {
        if (!SKIPPABLE.includes(s)) return { ...res, error: `unknown --skip group "${s}" (use ${SKIPPABLE.join(', ')})` }
        res.skip.add(s)
      }
    } else return { ...res, error: `unknown flag --${key}` }
  }
  return res
}

// ---------- output folder ----------
/** The only place --out may point: a folder strictly inside <repo>/design/shots/. */
export const OUT_BASE_SEGMENTS = ['design', 'shots']
/** Marker file in the output root. The harness writes it, and clears only folders that carry it. */
export const OUT_MARKER = '.capture-harness'

/**
 * Resolves --out. Relative paths resolve against the repo root (not the current folder), and the result must sit
 * strictly inside <root>/design/shots/: the folder itself is refused, and so is anything outside it, including
 * `site`, `../x` and absolute paths elsewhere. With no --out the default is design/shots/audit.
 * Returns { ok: true, dir } or { ok: false, error }.
 */
export function resolveOutDir(root, requested) {
  const base = path.resolve(root, ...OUT_BASE_SEGMENTS)
  const dir = requested ? path.resolve(root, requested) : path.join(base, 'audit')
  const rel = path.relative(base, dir)
  const inside = rel !== '' && !path.isAbsolute(rel) && rel.split(path.sep)[0] !== '..'
  if (!inside) return { ok: false, error: `--out must be a folder inside design/shots/ (got "${requested}")` }
  return { ok: true, dir }
}

/** Whether a folder may be written into: missing, empty, or already marked as a harness output folder. */
export function canUseOutFolder({ exists, fileNames = [] }) {
  if (!exists) return true
  if (fileNames.includes(OUT_MARKER)) return true
  return fileNames.length === 0
}

/** True when `child` is a folder strictly inside `parent` (both absolute, already resolved). */
export function isInsideFolder(parent, child) {
  const rel = path.relative(parent, child)
  return rel !== '' && !path.isAbsolute(rel) && rel.split(path.sep)[0] !== '..'
}

/** Page slugs from a folder listing: every *.html file, sorted, without the extension. */
export function discoverPages(fileNames) {
  return fileNames.filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -'.html'.length)).sort((a, b) => a.localeCompare(b, 'en'))
}

/** Keeps site order. Returns { selected, unknown } where unknown names were asked for but do not exist. */
export function selectPages(all, requested) {
  if (!requested) return { selected: [...all], unknown: [] }
  return {
    selected: all.filter((p) => requested.includes(p)),
    unknown: [...new Set(requested.filter((p) => !all.includes(p)))],
  }
}

const EXT_TYPE = {
  html: 'html', htm: 'html', css: 'css', js: 'js', mjs: 'js',
  woff2: 'font', woff: 'font', ttf: 'font', otf: 'font',
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', svg: 'image', ico: 'image', avif: 'image',
}
const CDP_TYPE = { Document: 'html', Stylesheet: 'css', Script: 'js', Font: 'font', Image: 'image' }

/** Asset type from the file extension, falling back to Chromium's resource type, else 'other'. */
export function classifyAsset(url, cdpType) {
  let pathname = ''
  try { pathname = new URL(url).pathname.toLowerCase() } catch { /* not a URL: use the resource type */ }
  const ext = /\.([a-z0-9]+)$/.exec(pathname)?.[1]
  return (ext && EXT_TYPE[ext]) || CDP_TYPE[cdpType] || 'other'
}

/**
 * Totals what the browser requested. `requests` is [{ url, bytes, cdpType, failed }] as seen on the wire; the same URL
 * counted twice (a re-request, a redirect) is counted once, at its largest size. data: and blob: URLs are not requests.
 * Failed requests add no bytes. Anything not from file:// is listed as external (there should be none).
 */
export function aggregateWeight(requests) {
  const byUrl = new Map()
  for (const r of requests) {
    if (!r || typeof r.url !== 'string' || /^(data|blob):/i.test(r.url)) continue
    const prev = byUrl.get(r.url)
    const bytes = Number.isFinite(r.bytes) ? r.bytes : 0
    byUrl.set(r.url, {
      url: r.url,
      type: classifyAsset(r.url, r.cdpType),
      bytes: Math.max(prev ? prev.bytes : 0, bytes),
      failed: !!((prev && prev.failed) || r.failed),
      local: r.url.startsWith('file:'),
    })
  }
  const items = [...byUrl.values()]
  const byType = Object.fromEntries(ASSET_TYPES.map((t) => [t, { count: 0, bytes: 0 }]))
  let total = 0
  for (const i of items) {
    if (i.failed) continue
    byType[i.type].count++
    byType[i.type].bytes += i.bytes
    total += i.bytes
  }
  return {
    requests: items.length,
    total,
    byType,
    failed: items.filter((i) => i.failed).map((i) => i.url),
    external: items.filter((i) => !i.local).map((i) => i.url),
    items,
  }
}

const area = (d) => (d && d.w > 0 && d.h > 0 ? d.w * d.h : 0)

/**
 * Joins requested images with what the DOM drew. `dom` is [{ src, natural:{w,h}, rendered:{w,h} }], src being the
 * element's currentSrc. An image used several times is judged by its largest drawn use. ratio is natural px per
 * drawn CSS px (above 1 means the file is bigger than it needs to be; below 1 means it is stretched).
 */
export function imageReport(requests, dom) {
  return requests
    .filter((r) => r.type === 'image' && !r.failed)
    .map((r) => {
      const uses = dom.filter((d) => d.src === r.url)
      const best = uses.reduce((a, b) => (area(b.rendered) > area(a && a.rendered) ? b : a), null)
      const rendered = best ? best.rendered : null
      const natural = best ? best.natural : null
      return {
        url: r.url,
        bytes: r.bytes,
        used: uses.length > 0 && area(rendered) > 0,
        natural,
        rendered,
        ratio: natural && rendered && natural.w > 0 && rendered.w > 0 ? Math.round((natural.w / rendered.w) * 100) / 100 : null,
      }
    })
}

/** The heaviest image by file bytes (ties: the first). null when there are none. */
export function largestImage(images) {
  if (!images.length) return null
  return images.reduce((a, b) => (b.bytes > a.bytes ? b : a))
}

// ---------- focus indicator ----------
const FOCUS_KEYS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset', 'boxShadow']

/** true when a computed outline colour is absent or see-through */
export function isInvisibleColor(c) {
  if (!c || c === 'transparent') return true
  const compact = String(c).replace(/\s+/g, '')
  return /^rgba\(\d+,\d+,\d+,0(\.0+)?\)$/.test(compact)
}

/** A computed style that draws an outline ring (style not none, width above zero, colour visible). */
export function hasDrawnOutline(s) {
  return !!s && s.outlineStyle !== undefined && s.outlineStyle !== 'none' &&
    parseFloat(s.outlineWidth) > 0 && !isInvisibleColor(s.outlineColor)
}

const LENGTH_RE = /^[-+]?(\d+\.?\d*|\.\d+)(px|em|rem|pt|cm|mm|in|vh|vw|vmin|vmax|ch|ex|%)?$/i
const COLOR_FN_RE = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i

/** Splits on whitespace (or on commas when sep is ',') that sits outside parentheses. */
function splitTopLevel(s, sep) {
  const out = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    else if (ch === ')') depth--
    if (depth === 0 && (sep === ',' ? ch === ',' : /\s/.test(ch))) {
      if (cur.trim()) out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** Alpha of a computed colour: 0 for transparent, the last channel of rgba()/hsla() or the slash form, 1 otherwise. */
export function colorAlpha(c) {
  if (!c) return 1
  const lower = String(c).trim().toLowerCase()
  if (lower === 'transparent') return 0
  if (!COLOR_FN_RE.test(lower)) return 1
  const slash = /\/\s*([\d.]+%?)\s*\)$/.exec(lower)
  const parseA = (a) => (a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a))
  if (slash) return parseA(slash[1])
  const inner = lower.slice(lower.indexOf('(') + 1, -1)
  const args = inner.split(',')
  if (args.length === 4) return parseA(args[3].trim())
  return 1
}

/**
 * Parses a computed box-shadow list. 'none' gives []. Each shadow: { color, alpha, offsetX, offsetY, blur, spread, inset }.
 * The colour may come first or last, as Chromium and older engines serialise it.
 */
export function parseBoxShadow(value) {
  const v = String(value ?? '').trim()
  if (!v || v === 'none') return []
  return splitTopLevel(v, ',').map((part) => {
    const tokens = splitTopLevel(part, ' ')
    const lengths = []
    const colorTokens = []
    let inset = false
    for (const t of tokens) {
      if (/^inset$/i.test(t)) inset = true
      else if (LENGTH_RE.test(t) || t === '0') lengths.push(parseFloat(t) || 0)
      else colorTokens.push(t)
    }
    const color = colorTokens.length ? colorTokens.join(' ') : 'currentcolor'
    return {
      color,
      alpha: colorAlpha(color),
      offsetX: lengths[0] || 0,
      offsetY: lengths[1] || 0,
      blur: lengths[2] || 0,
      spread: lengths[3] || 0,
      inset,
    }
  })
}

/**
 * true when a shadow can paint something: its colour is not see-through (alpha above 0) AND it has a blur, a
 * positive spread, or an offset. A 0 0 0 0 transparent shadow, or an opaque one with no size, draws nothing.
 */
export function shadowDrawn(sh) {
  return sh.alpha > 0 && (sh.blur > 0 || sh.spread > 0 || sh.offsetX !== 0 || sh.offsetY !== 0)
}

/** true when a computed box-shadow value paints at least one visible shadow. */
export function boxShadowDrawn(value) {
  return parseBoxShadow(value).some(shadowDrawn)
}

/**
 * Compares an element's computed outline and box-shadow when unfocused with the same when focused.
 * A focus indicator is visible when one of those properties changed on focus AND the focused state draws an outline
 * or a drawn box-shadow. changed lists the properties that differ; drawn says whether the focused state paints anything.
 */
export function focusIndicatorDiff(unfocused, focused) {
  const changed = FOCUS_KEYS.filter((k) => ((unfocused && unfocused[k]) ?? '') !== ((focused && focused[k]) ?? ''))
  const drawn = hasDrawnOutline(focused) || boxShadowDrawn(focused && focused.boxShadow)
  return { visible: changed.length > 0 && drawn, changed, drawn }
}

/**
 * Can the focused element show any indicator at all? vis is what the page reported: check is the result of
 * checkVisibility({ opacityProperty, visibilityProperty }) (null when the method is missing), opacity the product of
 * the element's and its ancestors' opacity, visibility its computed visibility.
 */
export function indicatorPossible(vis = {}) {
  if (vis.check === false) return false
  if (Number.isFinite(vis.opacity) && vis.opacity <= 0) return false
  if (vis.visibility === 'hidden' || vis.visibility === 'collapse') return false
  return true
}

/**
 * What a Tab that landed on BODY means. tabbableCount: tabbable elements in the page now. reached: real stops before
 * this landing. lastPos: where the last real stop sits in that tabbable list (-1 when it is not in the list). prevGone:
 * the element that had focus was removed from the page.
 *   - the first Tab on BODY, with tabbable elements present, is focus lost (focus never entered the page)
 *   - reaching BODY after the last tabbable element is the genuine end of the page
 *   - reaching BODY anywhere earlier is focus lost (a blur handler or a removed widget moved focus)
 * Returns { endedBy: 'end-of-page' | 'focus-lost', issue: null | { type, detail } }.
 */
export function classifyBodyLanding({ tabbableCount = 0, reached = 0, lastPos = -1, prevGone = false } = {}) {
  if (prevGone) {
    return { endedBy: 'focus-lost', issue: { type: 'focus-lost-to-body', detail: 'the focused element was removed and focus fell to BODY' } }
  }
  if (tabbableCount === 0) return { endedBy: 'end-of-page', issue: null }
  if (reached === 0) {
    return { endedBy: 'focus-lost', issue: { type: 'focus-not-entered', detail: `the first Tab landed on BODY although the page has ${tabbableCount} tabbable elements` } }
  }
  if (lastPos === tabbableCount - 1) return { endedBy: 'end-of-page', issue: null }
  const where = lastPos < 0
    ? 'the last stop is not in the tabbable list'
    : `focus fell to BODY after tabbable element ${lastPos + 1} of ${tabbableCount}`
  return { endedBy: 'focus-lost', issue: { type: 'focus-lost-to-body', detail: where } }
}

// ---------- focus covered by fixed or sticky chrome ----------
/**
 * Points to test whether a focused box is covered: its centre and the midpoint of each edge, each edge point inset by
 * `inset` px so the border is not sampled. rect is { x, y, width, height } in viewport coordinates. Only points inside
 * the viewport are returned, because hit testing outside it finds nothing; a box that is partly off screen is judged on
 * its visible part.
 * Corners are deliberately not sampled. Buttons and links are pills (border-radius 999px), so an inset corner lies
 * outside the painted shape and hit testing there finds whatever sits behind the control, not the control. Edge
 * midpoints lie inside the shape of a rounded box, so they test what the reader can actually see of the control.
 */
export function coverSamplePoints(rect, viewport, inset = 2) {
  const { x, y, width, height } = rect || {}
  if (!(width > 0 && height > 0)) return []
  const ix = Math.min(inset, width / 2)
  const iy = Math.min(inset, height / 2)
  const pts = [
    [x + width / 2, y + height / 2],
    [x + width / 2, y + iy], [x + width / 2, y + height - iy],
    [x + ix, y + height / 2], [x + width - ix, y + height / 2],
  ]
  return pts
    .map(([px, py]) => ({ x: px, y: py }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < viewport.width && p.y < viewport.height)
}

/**
 * Classifies the raw hit test taken at each sampled point. The probe runs inside the page and can only report facts:
 *   hasTop               something is painted at the point
 *   topIsFocus           the topmost element is the focused element or one of its descendants
 *   chrome               the label of the nearest fixed or sticky ancestor of the topmost element, or null
 *   chromeContainsFocus  that chrome element contains the focused element
 * A point is 'chrome' only when different chrome covers the focused element. Chrome that contains the focused element
 * (a header holding its own Menu button, a rounded button whose corner samples land on the bar behind it) is not
 * covering it, so it is 'other'. Returns { hits, by } where by lists the labels of the chrome that really covers it.
 */
export function classifySamples(samples) {
  const hits = []
  const by = []
  for (const s of samples) {
    if (!s || !s.hasTop) { hits.push('none'); continue }
    if (s.topIsFocus) { hits.push('focus'); continue }
    if (!s.chrome || s.chromeContainsFocus) { hits.push('other'); continue }
    hits.push('chrome')
    if (!by.includes(s.chrome)) by.push(s.chrome)
  }
  return { hits, by }
}

/**
 * Reads the hit test at each sampled point. hits: one of 'focus' (the topmost element is the focused element or one of
 * its descendants), 'chrome' (the topmost element is covered by different fixed or sticky chrome), 'other' or 'none'.
 * status: 'obscured' when every sampled point is chrome-covered, 'partial' when some are, 'clear' when none are,
 * 'unsampled' when no point was inside the viewport.
 */
export function coverageSummary(hits) {
  const total = hits.length
  const covered = hits.filter((h) => h === 'chrome').length
  const status = total === 0 ? 'unsampled' : covered === total ? 'obscured' : covered > 0 ? 'partial' : 'clear'
  return { status, covered, total }
}

/**
 * Reads one walk. stops: [{ index, body, issue, restored, hidden, offscreen, name, tag, role, indicator:{visible},
 * coverage }] in order, where a body stop carries the issue classifyBodyLanding gave it; endedBy: 'limit' |
 * 'end-of-page' | 'focus-lost'. Issues:
 *   focus-not-entered    the first Tab landed on BODY although the page has tabbable elements
 *   focus-lost-to-body   focus went to BODY before the last tabbable element (or the element that had it was removed)
 *   focus-not-restored   a blur handler moved focus away from the element the walk had just reached
 *   hidden-focus         focus landed on an element that is not rendered, has no size, or cannot show any indicator
 *   offscreen-focus      focus landed on an element outside the viewport after the browser should have scrolled it in
 *   focus-obscured       every sampled point of the focused box is covered by fixed or sticky chrome (WCAG 2.4.11)
 *   no-visible-focus     no outline or box-shadow appeared when the element took focus
 * Partial coverage is not an issue: it is listed in notes. A walk that reaches BODY after the last tabbable element is the
 * genuine end (endedBy 'end-of-page'), not an issue.
 */
export function summarizeFocusStops(stops, endedBy) {
  const issues = []
  const notes = []
  const noIndicator = []
  let count = 0
  for (const s of stops) {
    if (s.body) {
      if (s.issue) issues.push({ type: s.issue.type, stop: s.index, element: null, detail: s.issue.detail })
      continue
    }
    count++
    const element = `${s.tag}${s.role && s.role !== s.tag ? `[${s.role}]` : ''} "${s.name}"`
    if (s.restored === false) issues.push({ type: 'focus-not-restored', stop: s.index, element, detail: 'a blur handler moved focus away; the walk put it back on this element' })
    if (s.hidden) issues.push({ type: 'hidden-focus', stop: s.index, element, detail: 'focus is on an element that is not rendered, is invisible, or cannot show an indicator' })
    if (s.offscreen) issues.push({ type: 'offscreen-focus', stop: s.index, element, detail: 'focus is on an element outside the viewport' })
    const cov = s.coverage
    const by = cov && cov.by && cov.by.length ? ` (${cov.by.join(', ')})` : ''
    if (cov && cov.status === 'obscured') {
      issues.push({ type: 'focus-obscured', stop: s.index, element, detail: `all ${cov.total} sampled points of the focused box are covered by fixed or sticky chrome${by}` })
    } else if (cov && cov.status === 'partial') {
      notes.push({ stop: s.index, element, detail: `${cov.covered} of ${cov.total} sampled points are covered by fixed or sticky chrome${by}` })
    }
    if (!s.indicator || !s.indicator.visible) {
      noIndicator.push(s.index)
      issues.push({ type: 'no-visible-focus', stop: s.index, element, detail: 'no outline or box-shadow change when focused' })
    }
  }
  const byType = {}
  for (const i of issues) byType[i.type] = (byType[i.type] || 0) + 1
  return { stops: count, endedBy, noIndicator, issues, notes, byType }
}

/** Chooses how the 200% text is applied. Pages with <meta name="text-scale"> ask for the OS method, and only when Chromium offers it. */
export function textScalePlan({ hasMeta, osAvailable }) {
  if (!hasMeta) return { method: 'root-font-size', reason: 'no <meta name="text-scale"> on this page' }
  if (!osAvailable) return { method: 'root-font-size', reason: 'page has <meta name="text-scale"> but Chromium OS text-scale emulation is not available here' }
  return { method: 'os-text-scale', reason: 'page has <meta name="text-scale"> and OS text-scale emulation is available' }
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The contact sheet. pages: [{ page, items:[{ rel, label }], notes:[string] }] where rel is the image path relative to
 * the output folder. summaryHref links to summary.json.
 */
export function contactSheetHtml({ generatedAt, pages, summaryHref }) {
  const total = pages.reduce((n, p) => n + p.items.length, 0)
  const nav = pages.map((p) => `<li><a href="#${esc(p.page)}">${esc(p.page)}</a> (${p.items.length})</li>`).join('')
  const sections = pages.map((p) => `
  <section id="${esc(p.page)}">
    <h2>${esc(p.page)}.html <span class="count">${p.items.length} images</span></h2>
    ${p.notes.length ? `<ul class="notes">${p.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <div class="grid">
      ${p.items.map((i) => `<figure><a href="${esc(encodeURI(i.rel))}"><img src="${esc(encodeURI(i.rel))}" loading="lazy" decoding="async" alt="${esc(i.label)}"></a><figcaption>${esc(i.label)}</figcaption></figure>`).join('\n      ')}
    </div>
  </section>`).join('\n')
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Capture contact sheet</title>
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 24px; color: #1b1b1b; background: #f6f5f2; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  nav ul { list-style: none; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 14px; }
  section { margin: 32px 0; }
  h2 { font-size: 16px; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
  .count, .meta { color: #666; font-weight: normal; font-size: 13px; }
  .notes { color: #7a3b00; padding-left: 18px; margin: 6px 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
  figure { margin: 0; background: #fff; border: 1px solid #ddd; padding: 6px; }
  figure img { display: block; width: 100%; height: auto; }
  figcaption { font-size: 12px; word-break: break-all; margin-top: 4px; }
</style>
</head>
<body>
<h1>Capture contact sheet</h1>
<p class="meta">Generated ${esc(generatedAt)} · ${total} images · <a href="${esc(summaryHref)}">summary.json</a></p>
<nav aria-label="Pages"><ul>${nav}</ul></nav>
${sections}
</body>
</html>
`
}
