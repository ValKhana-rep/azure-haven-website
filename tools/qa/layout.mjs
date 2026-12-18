// Layout QA for the Azure Haven site. Plain Node + playwright-core, no servers (file:// only).
//
//   node tools/qa/layout.mjs                       audit every site/*.html, write shots to design/shots/pages/
//   node tools/qa/layout.mjs --pages=index,stay    only these pages
//   node tools/qa/layout.mjs --widths=390,1440     only these viewport widths
//   node tools/qa/layout.mjs --dir=path --out=path other site folder / shots folder
//   node tools/qa/layout.mjs --no-shots            skip screenshots     --jobs=3 pages in parallel
//   node tools/qa/layout.mjs --selftest            build a broken and a clean fixture, prove the checks fire
//
// Per page and width (360, 390, 768, 1024, 1440, 1920):
//   overflow    horizontal scroll, or any visible element hanging off the right edge (body overflow-x:hidden is not trusted)
//   clipped     text cut by an overflow:hidden ancestor, ellipsis or line-clamp truncation
//   overlap     two text boxes drawn over each other, or text covered by another element (first screen).
//               Visually hidden text (sr-only, clip-path inset(50%)) is ignored. Fixed or sticky chrome (the phone
//               Reserve bar, the sticky header) drawn over page content is by design and is ignored; two chrome
//               items covering each other is still reported. Rules: layout-rules.mjs
//   small-text  visible text under 14px
//   long-line   body copy (main p, li, dd, blockquote, figcaption) with more than 80 characters on a line
//   image       drawn larger than its file (upscaled), distorted ratio, or broken
//   shift       cumulative layout shift above 0.1, counted from two frames after data-js is set (before load, so late images
//               and font swaps count), through a full scroll and a quiet second, user-input shifts excluded. The detail
//               names the elements that moved (entry.sources).
//   shift:js-switch  <main> moves when the page's scripts run. Pages whose <head> sets data-js before <body> (src/layout.mjs)
//               never paint the no-JS layout with JavaScript on, so the start is the no-JS page with data-js added by hand;
//               otherwise it is the no-JS layout. Compared with the JS-on page, every run, not left to paint timing.
//   weight      first load at 390 above 1.5 MB (HTML + every request before any scrolling), external or failed requests
//   console     page errors and console errors (fonts that exist but that Chromium refuses to load on file:// are left out
//               here and in weight: RULES.withoutFileFontArtifacts)
//   zoom200     html font-size 200%: no overflow, clipping or overlap; text must actually scale
//   forced      forced-colors: no overflow, clipping or overlap; controls keep a border or outline; focus ring survives
//   nojs        JavaScript off: <main>, one <h1>, most of the text, nothing stuck at opacity 0
//   print       my-stays printed (A4): no overflow, no nav, widgets or fixed/sticky chrome, no light text; also writes a PDF
//
// Opt a node out of the text checks with data-qa-ignore (decorative ghost numerals, deliberate carousels). Exit 1 on any failure.
import { chromium } from 'playwright-core'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromiumLaunchOptions } from './chromium.mjs'
import * as RULES from './layout-rules.mjs'
import { REDIRECTS } from '../../src/lib/redirect.mjs'
const REDIRECT_FILES = new Set(REDIRECTS.map((r) => `${r.from}.html`))

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const WIDTHS_ALL = [360, 390, 768, 1024, 1440, 1920]
const WEIGHT_BUDGET = 1_500_000
const CLS_BUDGET = 0.1
const MAX_LINE = 80

const argv = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.replace(/^--/, '').split(/=(.*)/s); return [m[0], m[1] ?? true] }))
process.env.DISABLE_TELEMETRY = '1'
process.env.DO_NOT_TRACK = '1'


// ---------------------------------------------------------------------------------------------------------------------
// In-page code. Serialised by Playwright, so it must not reference anything outside itself.
// ---------------------------------------------------------------------------------------------------------------------
function auditBody(opts) {
  const want = new Set(opts.checks)
  const out = {}
  const add = (k, v) => { (out[k] ||= []).push(v) }
  const vw = document.documentElement.clientWidth
  const vh = window.innerHeight
  const ignored = (el) => !!el.closest('[data-qa-ignore]')
  const ariaHidden = (el) => !!el.closest('[aria-hidden="true"]')
  const snip = (s, n = 36) => { s = (s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '...' : s }
  const desc = (el) => {
    if (!el || !el.tagName) return '?'
    let s = el.tagName.toLowerCase()
    if (el.id) s += '#' + el.id
    const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : []
    if (c.length) s += '.' + c.join('.')
    return s
  }
  const csCache = new Map()
  const cs = (el) => { let v = csCache.get(el); if (!v) { v = getComputedStyle(el); csCache.set(el, v) } return v }
  const visCache = new Map()
  const vis = (el) => {
    if (visCache.has(el)) return visCache.get(el)
    let ok = true
    if (cs(el).visibility === 'hidden') ok = false
    for (let e = el, prev = null; ok && e && e !== document.documentElement; prev = e, e = e.parentElement) {
      const s = cs(e)
      if (s.display === 'none' || s.contentVisibility === 'hidden' || parseFloat(s.opacity) < 0.05) ok = false
      else if (e.tagName === 'DETAILS' && !e.open && prev && prev.tagName !== 'SUMMARY') ok = false
      // sr-only text is read aloud but never drawn: it cannot overlap or be covered by anything on screen
      else if (isVisuallyHiddenStyle(s, e.getBoundingClientRect())) ok = false
    }
    visCache.set(el, ok)
    return ok
  }
  // true when the element is site chrome (itself or an ancestor is fixed or sticky); see isOverlapReportable
  const chromeCache = new Map()
  const chrome = (el) => {
    let v = chromeCache.get(el)
    if (v === undefined) {
      const positions = []
      for (let e = el; e && e !== document.documentElement; e = e.parentElement) positions.push(cs(e).position)
      v = isFixedChrome(positions)
      chromeCache.set(el, v)
    }
    return v
  }
  const union = (rects) => {
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9
    for (const q of rects) { l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom) }
    return { left: l, top: t, right: r, bottom: b }
  }
  const lum = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return 0
    const [r, g, b] = m[1].split(',').slice(0, 3).map((x) => { x = parseFloat(x) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }

  out.vw = vw
  const main = document.querySelector('main')
  out.mainTextLen = main ? main.innerText.replace(/\s+/g, ' ').trim().length : 0
  out.h1 = [...document.querySelectorAll('h1')].filter(vis).length

  // visible text nodes with their line boxes
  const texts = []
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n; (n = tw.nextNode());) {
    if (!n.nodeValue.trim()) continue
    const p = n.parentElement
    if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE|OPTION)$/.test(p.tagName) || !vis(p)) continue
    const r = document.createRange(); r.selectNodeContents(n)
    const rects = [...r.getClientRects()].filter((q) => q.width > 2 && q.height > 2)
    if (rects.length) texts.push({ n, p, rects, s: cs(p) })
  }

  if (want.has('fontscale')) out.fontSample = texts.map((t) => ({ fs: parseFloat(t.s.fontSize), len: t.n.nodeValue.trim().length }))

  if (want.has('overflow')) {
    const sw = document.documentElement.scrollWidth
    if (sw > vw + 1) add('overflow', `page scrolls sideways: scrollWidth ${sw} > viewport ${vw}`)
    const bad = new Set()
    for (const el of document.body.querySelectorAll('*')) {
      const svg = el.closest('svg'); if (svg && svg !== el) continue
      if (ignored(el) || !vis(el)) continue
      const r = el.getBoundingClientRect()
      if (r.width < 1 || r.height < 1) continue
      const hasText = [...el.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim())
      const right = r.right > vw + 1
      const left = hasText && r.left < -1
      if (!right && !left) continue
      let contained = false
      for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
        const s = cs(a)
        if (/hidden|clip|auto|scroll/.test(s.overflowX)) { const ar = a.getBoundingClientRect(); if (ar.right <= vw + 1 && ar.left >= -1) { contained = true; break } }
      }
      if (contained) continue
      if (el.parentElement && bad.has(el.parentElement)) { bad.add(el); continue }
      bad.add(el)
      add('overflow', `${desc(el)} ${right ? 'ends at ' + Math.round(r.right) : 'starts at ' + Math.round(r.left)} (viewport ${vw})${hasText ? ' "' + snip(el.textContent) + '"' : ''}`)
    }
    for (const e of [document.documentElement, document.body]) if (cs(e).overflowX === 'hidden' && sw <= vw + 1 && out.overflow) add('overflow', `${desc(e)} has overflow-x:hidden, which can mask the overflow above`)
  }

  if (want.has('clipped')) {
    const seen = new Set()
    for (const t of texts) {
      if (ignored(t.p) || ariaHidden(t.p) || seen.has(t.p)) continue
      const u = union(t.rects)
      for (let a = t.p; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
        const s = cs(a)
        const cx = /hidden|clip/.test(s.overflowX), cy = /hidden|clip/.test(s.overflowY)
        if (!cx && !cy) continue
        const r = a.getBoundingClientRect()
        if (r.width < 3 || r.height < 3) break // collapsed on purpose (closed accordion)
        const tol = 2
        if ((cx && (u.left < r.left - tol || u.right > r.right + tol)) || (cy && (u.top < r.top - tol || u.bottom > r.bottom + tol))) {
          seen.add(t.p)
          add('clipped', `${desc(t.p)} "${snip(t.n.nodeValue)}" is cut by ${desc(a)} (${Math.round(r.width)}x${Math.round(r.height)})`)
          break
        }
      }
      const s = t.s
      if (!seen.has(t.p) && ((s.textOverflow === 'ellipsis' && t.p.scrollWidth > t.p.clientWidth + 1) || (s.webkitLineClamp && s.webkitLineClamp !== 'none' && t.p.scrollHeight > t.p.clientHeight + 1))) {
        seen.add(t.p); add('clipped', `${desc(t.p)} "${snip(t.n.nodeValue)}" is truncated with an ellipsis or line clamp`)
      }
    }
  }

  if (want.has('overlap')) {
    const lines = []
    for (const t of texts) { if (ignored(t.p) || ariaHidden(t.p)) continue; for (const r of t.rects) lines.push({ p: t.p, r, n: t.n }) }
    lines.sort((a, b) => a.r.top - b.r.top)
    let found = 0
    for (let i = 0; i < lines.length && found < 12; i++) {
      for (let j = i + 1; j < lines.length && lines[j].r.top < lines[i].r.bottom; j++) {
        const a = lines[i], b = lines[j]
        if (a.p === b.p) continue
        const iw = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
        const ih = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
        if (iw > 3 && ih > 0.35 * Math.min(a.r.height, b.r.height) && isOverlapReportable(chrome(a.p), chrome(b.p))) {
          found++; add('overlap', `"${snip(a.n.nodeValue, 28)}" (${desc(a.p)}) overlaps "${snip(b.n.nodeValue, 28)}" (${desc(b.p)})`)
        }
      }
    }
  }

  if (want.has('covered')) {
    const seen = new Set()
    for (const t of texts) {
      if (ignored(t.p) || ariaHidden(t.p) || seen.has(t.p)) continue
      const r = t.rects[0]
      if (r.left < 0 || r.top < 0 || r.right > vw || r.bottom > vh) continue
      const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
      if (!top || top === t.p || t.p.contains(top) || top.contains(t.p)) continue
      if (getComputedStyle(top, '::after').position === 'absolute') continue // stretched link
      if (!isOverlapReportable(chrome(t.p), chrome(top))) continue // chrome over content, or content under chrome: by design
      seen.add(t.p); add('overlap', `"${snip(t.n.nodeValue, 28)}" (${desc(t.p)}) is covered by ${desc(top)}`)
    }
  }

  if (want.has('chromeboxes')) {
    // Two controls of fixed or sticky chrome drawn over one another, e.g. the Ask Wren launcher over the Menu button.
    // Compared by box, not by text: an icon-only button has no text line to compare, and a visually hidden label
    // must not count. Controls nested in one another are skipped.
    const boxes = []
    for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button]')) {
      if (ignored(el) || !vis(el) || !chrome(el)) continue
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue
      boxes.push({ el, r })
    }
    const label = (el) => snip(el.textContent || el.getAttribute('aria-label') || el.value || '', 24)
    let found = 0
    for (let i = 0; i < boxes.length && found < 12; i++) {
      for (let j = i + 1; j < boxes.length && found < 12; j++) {
        const a = boxes[i], b = boxes[j]
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue
        const iw = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
        const ih = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
        if (iw > 2 && ih > 2) { found++; add('overlap', `${desc(a.el)} "${label(a.el)}" and ${desc(b.el)} "${label(b.el)}" are both fixed or sticky and overlap by ${Math.round(iw)}x${Math.round(ih)}px`) }
      }
    }
  }

  if (want.has('small')) {
    const seen = new Set()
    for (const t of texts) {
      const fs = parseFloat(t.s.fontSize)
      if (fs < 13.99 && !/^(SUP|SUB)$/.test(t.p.tagName) && !ignored(t.p) && !seen.has(t.p)) { seen.add(t.p); add('small', `${desc(t.p)} ${fs.toFixed(1)}px "${snip(t.n.nodeValue)}"`) }
    }
  }

  if (want.has('longline')) {
    const r = document.createRange()
    for (const el of document.querySelectorAll('main p, main li, main dd, main blockquote, main figcaption')) {
      if (ignored(el) || !vis(el) || el.textContent.trim().length < 100) continue
      const fs = parseFloat(cs(el).fontSize)
      const lines = new Map()
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let n; (n = w.nextNode());) {
        const re = /\S+\s*/g; let m
        while ((m = re.exec(n.nodeValue))) {
          r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length)
          const q = r.getClientRects()[0]; if (!q || q.width < 1) continue
          const k = Math.round((q.top + q.bottom) / 2 / (fs * 0.9))
          lines.set(k, (lines.get(k) || 0) + m[0].length)
        }
      }
      if (lines.size < 2) continue
      let max = 0; for (const v of lines.values()) max = Math.max(max, v)
      // trailing space of a wrapped line is not on screen; allow it
      if (max - 1 > opts.maxLine) add('longline', `${desc(el)} has ${max - 1} characters on a line (${Math.round(el.getBoundingClientRect().width)}px wide, ${fs}px text)`)
    }
  }

  if (want.has('images')) {
    for (const img of document.images) {
      if (ignored(img) || !vis(img)) continue
      const rect = img.getBoundingClientRect(); if (rect.width < 2 || rect.height < 2) continue
      const src = img.currentSrc || img.src
      const name = decodeURIComponent((src.split('/').pop() || '').split('?')[0])
      if (/\.svg($|\?)/i.test(src) || src.startsWith('data:image/svg')) continue
      if (img.complete && img.naturalWidth === 0) { add('images', `${desc(img)} ${name} failed to decode`); continue }
      if (!img.complete) { add('images', `${desc(img)} ${name} still loading after a full scroll`); continue }
      const s = cs(img)
      const px = (v) => parseFloat(v) || 0
      const rw = rect.width - px(s.borderLeftWidth) - px(s.borderRightWidth) - px(s.paddingLeft) - px(s.paddingRight)
      const rh = rect.height - px(s.borderTopWidth) - px(s.borderBottomWidth) - px(s.paddingTop) - px(s.paddingBottom)
      const nw = img.naturalWidth, nh = img.naturalHeight
      const sx = rw / nw, sy = rh / nh
      const fit = s.objectFit
      let scale
      if (fit === 'cover') scale = Math.max(sx, sy)
      else if (fit === 'contain') scale = Math.min(sx, sy)
      else if (fit === 'none') scale = 1
      else if (fit === 'scale-down') scale = Math.min(1, sx, sy)
      else scale = Math.max(sx, sy)
      if (scale > 1.05 && Math.max(rw - nw, rh - nh) > 2) add('images', `${desc(img)} ${name} is drawn ${Math.round(rw)}x${Math.round(rh)} from a ${nw}x${nh} file (${(scale * 100).toFixed(0)}%)`)
      if (fit === 'fill' && Math.abs(sx / sy - 1) > 0.03) add('images', `${desc(img)} ${name} is distorted: drawn ${Math.round(rw)}x${Math.round(rh)}, file ratio ${(nw / nh).toFixed(2)} vs box ${(rw / rh).toFixed(2)}`)
    }
  }

  if (want.has('controls')) {
    const sel = 'button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea, [role=button], a[class*=btn], a[class*=button], a[class*=cta], a[class*=pill], a[class*=chip]'
    for (const el of document.querySelectorAll(sel)) {
      if (ignored(el) || !vis(el)) continue
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue
      const s = cs(el)
      const b = ['Top', 'Right', 'Bottom', 'Left'].some((k) => parseFloat(s['border' + k + 'Width']) > 0 && s['border' + k + 'Style'] !== 'none')
      const o = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0
      const u = /underline/.test(s.textDecorationLine) && el.tagName === 'A'
      if (!b && !o && !u) add('controls', `${desc(el)} "${snip(el.textContent || el.value || el.getAttribute('aria-label'), 24)}" has no border, outline or underline in forced-colors mode`)
    }
    for (const el of document.querySelectorAll('*')) {
      if (cs(el).forcedColorAdjust === 'none' && vis(el) && !ignored(el)) add('controls', `${desc(el)} opts out with forced-color-adjust:none (check it is intentional, then add data-qa-ignore)`)
    }
  }

  if (want.has('printchrome')) {
    for (const el of document.body.querySelectorAll('*')) {
      if (ignored(el) || !vis(el)) continue
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue
      const s = cs(el)
      if (s.position === 'fixed' || s.position === 'sticky') add('printchrome', `${desc(el)} is ${s.position} in print`)
      else if (el.matches('nav, [role=navigation], dialog[open], [class*=concierge], [class*=wren], [class*=cookie], [class*=chat-]')) add('printchrome', `${desc(el)} is visible in print`)
    }
    for (const t of texts) {
      if (ignored(t.p)) continue
      if (lum(t.s.color) > 0.55) add('printchrome', `${desc(t.p)} "${snip(t.n.nodeValue)}" is light text (${t.s.color}) that will vanish on white paper`)
    }
    if (lum(cs(document.body).backgroundColor) < 0.2 && cs(document.body).backgroundColor !== 'rgba(0, 0, 0, 0)') add('printchrome', `body background is dark in print (${cs(document.body).backgroundColor})`)
  }

  if (want.has('hiddenmain')) {
    for (const t of texts) { /* opacity is already filtered by vis(); look for text kept invisible instead */ }
    if (main) {
      const seen = new Set()
      const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
      for (let n; (n = w.nextNode());) {
        const p = n.parentElement
        if (!n.nodeValue.trim() || !p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName) || ignored(p)) continue
        for (let e = p; e && e !== document.documentElement; e = e.parentElement) {
          const s = cs(e)
          if ((parseFloat(s.opacity) < 0.05 && s.display !== 'none') || (s.visibility === 'hidden' && e === p)) {
            if (!seen.has(e)) { seen.add(e); add('hiddenmain', `${desc(e)} "${snip(n.nodeValue)}" stays invisible without JavaScript (opacity ${s.opacity}, visibility ${s.visibility})`) }
            break
          }
        }
      }
    }
  }
  return out
}

// The page cannot import modules, so every export of layout-rules.mjs is written into the page function itself.
// Playwright sends the source of the function it is given, so `audit` is a self-contained page function that
// carries the rules the unit tests cover. The source is only this repo's own files, read at load time: no page
// or user data is interpolated.
const RULES_SRC = Object.values(RULES).filter((f) => typeof f === 'function').map((f) => f.toString()).join('\n')
const audit = new Function('opts', `${RULES_SRC}\nreturn (${auditBody.toString()})(opts)`)

// ---------------------------------------------------------------------------------------------------------------------
const issues = []
const notes = []
const fail = (page, w, mode, check, detail) => issues.push({ page, w, mode, check, detail })

function attach(page, track) {
  page.on('request', (r) => { track.reqs.push(r.url()) })
  page.on('requestfinished', async (r) => {
    const u = r.url()
    try {
      let size = 0
      if (u.startsWith('file:')) size = fs.statSync(fileURLToPath(u.split('#')[0].split('?')[0])).size
      else if (u.startsWith('http')) { const s = await r.sizes(); size = s.responseBodySize + s.responseHeadersSize }
      else if (u.startsWith('data:')) size = u.length
      track.sizes.push({ url: u, size })
    } catch { track.sizes.push({ url: u, size: 0 }) }
  })
  page.on('requestfailed', (r) => {
    track.problems.push({ kind: 'request', text: r.failure()?.errorText || '', url: r.url() })
  })
  page.on('console', (m) => {
    if (m.type() === 'error') track.problems.push({ kind: 'console', text: m.text(), url: m.location().url })
  })
  page.on('pageerror', (e) => track.problems.push({ kind: 'pageerror', text: e.message }))
}

/** What attach() collected, sorted into failed requests and console lines. Read when the page is done: a font's CORS line may come last. */
function readProblems(page, track) {
  const left = RULES.withoutFileFontArtifacts(page.url(), track.problems, (u) => fs.existsSync(fileURLToPath(u)))
  return {
    failed: left.filter((e) => e.kind === 'request').map((e) => e.url + ' ' + e.text),
    errors: left.filter((e) => e.kind !== 'request').map((e) => (e.kind === 'console' ? 'console: ' : 'page error: ') + e.text),
  }
}

// Quiet time after the scroll before the layout-shift window is read: late timers and transitions land inside it.
const CLS_QUIET_MS = 1000

// Waits until fonts and images have settled, so a later font or image swap cannot be mistaken for a measured shift.
// Lazy images that are still off screen are left alone here; scrollThrough() brings them in and the caller waits again.
// The race is capped so a page with a stuck image cannot hang the run.
async function settleAssets(page) {
  await page.evaluate(async () => {
    const settled = (img) => {
      if (img.complete) return (img.decode ? img.decode() : Promise.resolve()).catch(() => {})
      return new Promise((resolve) => { img.addEventListener('load', resolve, { once: true }); img.addEventListener('error', resolve, { once: true }) })
    }
    const images = [...document.images].filter((img) => img.complete || img.loading !== 'lazy').map(settled)
    const cap = new Promise((resolve) => setTimeout(resolve, 8000))
    await Promise.race([Promise.all([document.fonts.ready, ...images]), cap])
  })
}

async function settle(page) {
  await settleAssets(page)
  await page.waitForTimeout(450)
}

// data-js on <html> marks the enhanced layout. The site sets it from an inline script in <head> (src/layout.mjs), before
// first paint; a page that left it to a deferred script would show its no-JS layout first, and whether that paint lands
// before the script is a race. So the window starts two frames after data-js is set (recorded by
// the init script as window.__dataJsAt). The size of the switch jump is measured on its own, every run (state.mainTop
// here, compared in runNoJs), and reported there. Returns the window start on the performance.now() clock that
// layout-shift entries use, or 0 when the page never sets data-js (a page without chrome.js: the window covers the load).
async function enhancedFrom(page) {
  const set = await page.waitForFunction(() => typeof window.__dataJsAt === 'number' && window.__dataJsAt >= 0, undefined, { timeout: 5000 }).then(() => true, () => false)
  if (!set) return 0
  return page.evaluate(() => window.__dataJsAt)
}

// Layout shifts since `since` (ms), user-input shifts excluded. Each shift keeps its source elements, so the report can
// name what moved. Sum over the window: stricter than the session-window CLS used by field tools, and simpler to reproduce.
async function readShifts(page, since) {
  return page.evaluate((since) => {
    const describe = (el) => {
      if (!el || !el.tagName) return '(not an element)'
      let s = el.tagName.toLowerCase()
      if (el.id) s += '#' + el.id
      const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : []
      if (c.length) s += '.' + c.join('.')
      return s
    }
    const box = (r) => (r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null)
    const shifts = (window.__shifts || []).filter((e) => !e.hadRecentInput && e.startTime >= since)
    return {
      total: shifts.reduce((a, e) => a + e.value, 0),
      shifts: shifts.map((e) => ({
        value: e.value,
        at: Math.round(e.startTime),
        sources: (e.sources || []).map((s) => ({ node: describe(s.node), before: box(s.previousRect), after: box(s.currentRect) })),
      })),
    }
  }, since)
}

// Element-level totals: which elements moved, by summed shift value, biggest first.
function shiftCulprits(shifts) {
  const by = new Map()
  for (const s of shifts) {
    const names = [...new Set(s.sources.map((x) => x.node))]
    for (const n of names) by.set(n, (by.get(n) || 0) + s.value / names.length)
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, v]) => ({ node: n, value: +v.toFixed(4) }))
}

async function scrollThrough(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight)
  const vh = await page.evaluate(() => window.innerHeight)
  for (let y = 0; y < h; y += Math.round(vh * 0.7)) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await page.waitForTimeout(110) }
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForTimeout(350)
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await page.waitForTimeout(350)
}

const KIND = { overflow: 'overflow', clipped: 'clipped', overlap: 'overlap', small: 'small-text', longline: 'long-line', images: 'image', controls: 'forced', printchrome: 'print', hiddenmain: 'nojs' }
function record(res, page, w, mode) {
  for (const [k, list] of Object.entries(res)) {
    if (!Array.isArray(list) || !KIND[k] || k === 'fontSample') continue
    let check = KIND[k]
    if (mode === 'zoom200') check = 'zoom200:' + check
    else if (mode === 'forced') check = k === 'controls' ? 'forced' : 'forced:' + check
    else if (mode === 'nojs') check = k === 'hiddenmain' ? 'nojs' : 'nojs:' + check
    else if (mode === 'print') check = 'print'
    for (const d of list) fail(page, w, mode, check, d)
  }
}

async function runStandard(browser, file, name, w, o, state) {
  const url = pathToFileURL(file).href
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, deviceScaleFactor: 1 })
  await ctx.addInitScript(() => {
    // every layout-shift entry since navigation start, kept whole so its sources can be read later
    window.__shifts = []
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__shifts.push(e) }).observe({ type: 'layout-shift', buffered: true }) } catch {}
    // When chrome.js sets data-js, the layout-shift window opens: two frames later, so the switch to the enhanced layout
    // itself is not counted (it is measured on its own in runNoJs). Recorded here, not after load, so a shift that lands
    // between data-js and load (late images, font swaps, load-time scripts changing <main>) is inside the window.
    window.__dataJsAt = null
    window.__dataJsBeforeBody = null // true when data-js was set while the parser was still in <head>: before any paint
    const markEnhanced = () => {
      if (window.__dataJsAt !== null || !document.documentElement || !document.documentElement.hasAttribute('data-js')) return
      window.__dataJsBeforeBody = !document.body
      window.__dataJsAt = -1 // pending: the two frames are still to come
      requestAnimationFrame(() => requestAnimationFrame(() => { window.__dataJsAt = performance.now() }))
    }
    new MutationObserver(markEnhanced).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-js'] })
    markEnhanced()
  })
  const page = await ctx.newPage()
  const track = { reqs: [], sizes: [], problems: [] }
  attach(page, track)
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 })
    const windowFrom = await enhancedFrom(page)
    state.earlyJs[w] = await page.evaluate(() => window.__dataJsBeforeBody === true)
    await settle(page)
    // first load weight: everything requested before any scrolling
    const first = track.sizes.slice()
    const total = first.reduce((a, b) => a + b.size, 0)
    state.weight[w] = total
    if (w === 390 && total > WEIGHT_BUDGET) {
      const top = first.slice().sort((a, b) => b.size - a.size).slice(0, 3).map((x) => `${path.basename(x.url)} ${(x.size / 1024).toFixed(0)} KB`).join(', ')
      fail(name, w, 'std', 'weight', `first load is ${(total / 1e6).toFixed(2)} MB, budget ${(WEIGHT_BUDGET / 1e6).toFixed(1)} MB; heaviest: ${top}`)
    }
    await scrollThrough(page)
    await settleAssets(page) // lazy images the scroll brought in, and fonts first needed further down the page
    await page.waitForTimeout(CLS_QUIET_MS)
    for (const u of track.reqs) if (!/^(file|data|blob|about):/.test(u)) fail(name, w, 'std', 'weight', `external request ${u}`)
    const { failed, errors } = readProblems(page, track)
    for (const f of failed) fail(name, w, 'std', 'weight', `failed request ${f}`)
    for (const e of [...new Set(errors)]) fail(name, w, 'std', 'console', e)

    state.mainTop[w] = await page.evaluate(() => { const m = document.querySelector('main'); return m ? m.getBoundingClientRect().top : null })
    const shifts = await readShifts(page, windowFrom)
    const cls = shifts.total
    state.cls[w] = +cls.toFixed(4)
    state.shiftSources[w] = shiftCulprits(shifts.shifts)
    if (cls > CLS_BUDGET) {
      const who = state.shiftSources[w].map((c) => `${c.node} ${c.value.toFixed(3)}`).join(', ') || 'no attributed source'
      fail(name, w, 'std', 'shift', `cumulative layout shift ${cls.toFixed(3)} (budget ${CLS_BUDGET}); moved: ${who}`)
    }

    const res = await page.evaluate(audit, { checks: ['overflow', 'clipped', 'overlap', 'covered', 'chromeboxes', 'small', 'longline', 'images', 'fontscale'], maxLine: MAX_LINE })
    record(res, name, w, 'std')
    state.mainText[w] = res.mainTextLen

    if (o.shots) {
      fs.mkdirSync(o.out, { recursive: true })
      const f = path.join(o.out, `${name}-${w}.png`)
      try { await page.screenshot({ path: f, fullPage: true }) } catch (e) {
        try { await page.screenshot({ path: f, clip: { x: 0, y: 0, width: w, height: 16000 }, fullPage: true }); notes.push(`${name}-${w}: page taller than screenshot limit, saved first 16000px`) } catch (e2) { fail(name, w, 'std', 'screenshot', e2.message.split('\n')[0]) }
      }
    }

    // 200 percent text zoom (text-only: root font size doubled, like the browser font-size setting)
    const before = res.fontSample || []
    await page.addStyleTag({ content: 'html{font-size:200% !important}' })
    await page.waitForTimeout(350)
    const z = await page.evaluate(audit, { checks: ['overflow', 'clipped', 'overlap', 'chromeboxes', 'fontscale'], maxLine: MAX_LINE })
    record(z, name, w, 'zoom200')
    const after = z.fontSample || []
    let tot = 0, stuck = 0
    for (let i = 0; i < Math.min(before.length, after.length); i++) {
      tot += before[i].len
      if (before[i].fs > 0 && after[i].fs / before[i].fs < 1.3) stuck += before[i].len
    }
    if (tot && stuck / tot > 0.25) fail(name, w, 'zoom200', 'zoom200:text-scale', `${Math.round((100 * stuck) / tot)}% of the text does not follow the root font size (fixed px or vw sizes); use rem`)
  } catch (e) { fail(name, w, 'std', 'crash', e.message.split('\n')[0]) }
  await ctx.close()
}

async function runForced(browser, file, name, w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, forcedColors: 'active', deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 30000 })
    await settle(page)
    await scrollThrough(page)
    const fc = await page.evaluate(() => matchMedia('(forced-colors: active)').matches)
    if (!fc) fail(name, w, 'forced', 'forced', 'forced-colors emulation did not engage; result not trustworthy')
    record(await page.evaluate(audit, { checks: ['overflow', 'clipped', 'overlap', 'chromeboxes', 'controls'], maxLine: MAX_LINE }), name, w, 'forced')
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab')
      const f = await page.evaluate(() => {
        const e = document.activeElement; if (!e || e === document.body) return null
        const s = getComputedStyle(e)
        return { d: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : ''), style: s.outlineStyle, width: parseFloat(s.outlineWidth) }
      })
      if (f && (f.style === 'none' || f.width === 0)) fail(name, w, 'forced', 'forced:focus', `${f.d} shows no focus outline in forced-colors mode (box-shadow is dropped there)`)
    }
  } catch (e) { fail(name, w, 'forced', 'crash', e.message.split('\n')[0]) }
  await ctx.close()
}

async function runNoJs(browser, file, name, w, state) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, javaScriptEnabled: false, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 30000 })
    await page.waitForTimeout(300)
    const res = await page.evaluate(audit, { checks: ['overflow', 'clipped', 'overlap', 'chromeboxes', 'hiddenmain'], maxLine: MAX_LINE })
    record(res, name, w, 'nojs')
    const hasMain = await page.evaluate(() => !!document.querySelector('main'))
    if (!hasMain) fail(name, w, 'nojs', 'nojs', 'no <main> element')
    if (res.h1 !== 1) fail(name, w, 'nojs', 'nojs', `${res.h1} visible <h1> without JavaScript (need exactly 1)`)
    const on = state.mainText[w]
    // What a JS visitor sees before the deferred scripts run: the no-JS layout, or, when <head> sets data-js before
    // <body>, the no-JS page with data-js on (the inline script is the only script that has run). If <main> sits
    // somewhere else once the scripts have run, the page jumps when they land. Measured every run, not left to paint timing.
    // This toggles data-js on the no-JS page, so it runs after the no-JS checks above.
    const early = state.earlyJs[w] === true
    const mainTopBefore = await page.evaluate((early) => {
      if (early) document.documentElement.setAttribute('data-js', '')
      const m = document.querySelector('main'); return m ? m.getBoundingClientRect().top : null
    }, early)
    const mainTopJs = state.mainTop[w]
    if (mainTopBefore !== null && mainTopJs !== null && Math.abs(mainTopBefore - mainTopJs) > 2) {
      const before = early ? 'before the scripts run, with the early data-js' : 'without JavaScript'
      fail(name, w, 'nojs', 'shift:js-switch', `content moves ${Math.round(mainTopBefore - mainTopJs)}px when the page's scripts run (main at ${Math.round(mainTopBefore)}px ${before}, ${Math.round(mainTopJs)}px after); a first paint before the scripts run shows that jump as layout shift`)
    }
    if (hasMain && res.mainTextLen < 80 && name !== '404') fail(name, w, 'nojs', 'nojs', `main holds only ${res.mainTextLen} characters without JavaScript`)
    if (on && res.mainTextLen < 0.8 * on) fail(name, w, 'nojs', 'nojs', `main text is ${res.mainTextLen} characters without JavaScript against ${on} with it (${Math.round((100 * res.mainTextLen) / on)}%)`)
  } catch (e) { fail(name, w, 'nojs', 'crash', e.message.split('\n')[0]) }
  await ctx.close()
}

async function runPrint(browser, file, name, o) {
  const ctx = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 30000 })
    await settle(page)
    await page.emulateMedia({ media: 'print' })
    await page.waitForTimeout(250)
    const res = await page.evaluate(audit, { checks: ['overflow', 'clipped', 'overlap', 'printchrome'], maxLine: MAX_LINE })
    record(res, name, 'print', 'print')
    if (!(res.mainTextLen > 0)) fail(name, 'print', 'print', 'print', 'main has no text in print view')
    if (o.shots) {
      fs.mkdirSync(o.out, { recursive: true })
      await page.screenshot({ path: path.join(o.out, `${name}-print.png`), fullPage: true })
      try {
        const buf = await page.pdf({ format: 'A4', printBackground: false })
        fs.writeFileSync(path.join(o.out, `${name}-print.pdf`), buf)
        const pages = (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length
        notes.push(`${name} print: ${pages} A4 page(s), ${(buf.length / 1024).toFixed(0)} KB PDF`)
      } catch (e) { notes.push(`${name} print: PDF not written (${e.message.split('\n')[0]})`) }
    }
  } catch (e) { fail(name, 'print', 'print', 'crash', e.message.split('\n')[0]) }
  await ctx.close()
}

async function runAudit({ dir, out, pages, widths, shots, jobs }) {
  issues.length = 0; notes.length = 0
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html') && !REDIRECT_FILES.has(f)).map((f) => f.replace(/\.html$/, '')).sort() // redirect pages navigate away at once: no page to audit
  const names = pages ? pages.filter((p) => files.includes(p)) : files
  if (pages) for (const p of pages) if (!files.includes(p)) fail(p, '-', '-', 'missing', `${path.join(dir, p + '.html')} does not exist`)
  if (!names.length) fail('-', '-', '-', 'missing', `no .html files in ${dir}`)
  if (!pages && !files.includes('my-stays') && files.length) notes.push('my-stays.html not found: print check skipped (not run against a full site)')
  const browser = await chromium.launch(chromiumLaunchOptions())
  const summary = {}
  const queue = names.slice()
  async function worker() {
    for (let name; (name = queue.shift());) {
      const file = path.join(dir, name + '.html')
      const state = { weight: {}, cls: {}, shiftSources: {}, mainText: {}, mainTop: {}, earlyJs: {} }
      for (const w of widths) {
        await runStandard(browser, file, name, w, { out, shots }, state)
        await runForced(browser, file, name, w)
        await runNoJs(browser, file, name, w, state)
      }
      if (name === 'my-stays') await runPrint(browser, file, name, { out, shots })
      summary[name] = { weightBytes: state.weight, cls: state.cls, shiftSources: state.shiftSources }
      process.stdout.write(`  checked ${name}.html\n`)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, jobs) }, worker))
  await browser.close()
  return { names, summary }
}

function report({ names, summary }, label) {
  const by = new Map()
  for (const i of issues) {
    const k = `${i.page}\u0000${i.check}\u0000${i.detail}`
    const e = by.get(k) || { ...i, ws: new Set() }
    e.ws.add(i.w); by.set(k, e)
  }
  const perPage = new Map()
  for (const e of by.values()) { if (!perPage.has(e.page)) perPage.set(e.page, new Map()); const m = perPage.get(e.page); if (!m.has(e.check)) m.set(e.check, []); m.get(e.check).push(e) }
  console.log(`\n${label}: ${names.length} page(s)`)
  for (const n of names) {
    const m = perPage.get(n)
    const cnt = m ? [...m.values()].reduce((a, b) => a + b.length, 0) : 0
    const w390 = summary[n]?.weightBytes?.[390]
    console.log(`${cnt ? 'FAIL' : 'PASS'}  ${n}.html${w390 ? `  (${(w390 / 1e6).toFixed(2)} MB at 390)` : ''}${cnt ? `  ${cnt} problem(s)` : ''}`)
  }
  for (const [page, m] of perPage) {
    console.log(`\n${page}`)
    for (const [check, list] of [...m].sort()) {
      console.log(`  [${check}] ${list.length} distinct`)
      for (const e of list.slice(0, 5)) console.log(`    at ${[...e.ws].join(',')}: ${e.detail}`)
      if (list.length > 5) console.log(`    ... and ${list.length - 5} more`)
    }
  }
  for (const n of notes) console.log('note: ' + n)
  console.log(`\n${issues.length ? 'FAILED' : 'OK'}: ${by.size} distinct problem(s), ${issues.length} total across widths/modes`)
  return { by, perPage }
}

// ---------------------------------------------------------------------------------------------------------------------
// Fixtures for --selftest
// ---------------------------------------------------------------------------------------------------------------------
function png(w, h, pixel) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const [r, g, b] = pixel(x, y); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b } }
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0); return Buffer.concat([len, td, crc]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))])
}

const LOREM = 'The sea here keeps its own time, and so do we. Breakfast is slow, the water is warm, and nobody will hurry you toward the next thing on the day. '
function writeFixtures(root) {
  fs.rmSync(root, { recursive: true, force: true })
  const clean = path.join(root, 'clean'), broken = path.join(root, 'broken')
  for (const d of [clean, broken]) fs.mkdirSync(d, { recursive: true })
  const good = png(800, 400, (x, y) => [20 + (x >> 4), 90 + (y >> 3), 140])
  fs.writeFileSync(path.join(clean, 'photo.png'), good)
  fs.writeFileSync(path.join(broken, 'photo.png'), good)
  const rb = crypto.randomBytes(900 * 700 * 3)
  const noise = png(900, 700, (x, y) => { const o = (y * 900 + x) * 3; return [rb[o], rb[o + 1], rb[o + 2]] })
  fs.writeFileSync(path.join(broken, 'noise.png'), noise)

  const cleanCss = `*{box-sizing:border-box}html{font-size:100%}body{margin:0;font:1rem/1.6 system-ui,sans-serif;color:#111;background:#fff}
.nav a,.nav button{display:inline-block;margin:.25rem;padding:.4rem .8rem;border:1px solid currentColor;background:#eee;color:#111;font:inherit;text-decoration:underline}
a:focus-visible,button:focus-visible{outline:3px solid #036;outline-offset:2px}
main{max-width:60rem;margin:0 auto;padding:1rem}p,li{max-width:62ch}figure{margin:0}img{display:block;width:100%;max-width:640px;height:auto}
.small{font-size:.875rem}@media (forced-colors:active){button{border:1px solid ButtonText}}
.visually-hidden{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media print{.nav,.fixed{display:none}body{background:#fff;color:#000}}`
  const cleanPage = (title, extra = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${cleanCss}</style></head>
<body><nav class="nav"><a href="index.html">Home</a> <a href="my-stays.html">My stays</a> <button type="button">Menu</button></nav>
<main id="main"><h1>${title}</h1><p>${LOREM.repeat(3)}</p><figure><img src="photo.png" width="800" height="400" alt="Gradient"><figcaption class="small">A plain gradient, shown no larger than its file.</figcaption></figure>
<ul><li>${LOREM}</li><li>${LOREM}</li></ul>${extra}</main><noscript></noscript></body></html>`
  // must NOT be reported: sr-only text drawn over the paragraph (visually hidden), and a fixed bar over page copy (chrome over content)
  const cleanExtra = `<span class="visually-hidden" style="position:absolute">Screen reader copy that repeats the opening words of the paragraph above</span>`
  const cleanChrome = `<div class="fixed-bar" style="position:fixed;bottom:0;left:0;right:0;height:44px;background:#fff;border-top:1px solid #999">Reserve bar</div>`
  fs.writeFileSync(path.join(clean, 'index.html'), cleanPage('Clean fixture', cleanExtra + cleanChrome))
  fs.writeFileSync(path.join(clean, 'my-stays.html'), cleanPage('My stays'))

  const brokenIndex = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Broken</title>
<style>
body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#111;background:#fff}
main{padding:8px}
.wide{width:900px;background:#cde;height:30px}
.box{width:200px;height:24px;overflow:hidden;border:1px solid #999}
.stack{position:relative;height:60px}.stack span{position:absolute;left:0}.stack .b{top:6px}
.tiny{font-size:11px}
.long{max-width:none}
.reveal{opacity:0}
button.flat{border:0;background:none;outline:none;font:inherit;color:#111}button.flat:focus,a:focus{outline:none}
.over{position:relative}.over::before{content:"";position:absolute;inset:0;background:#fc0}
.over .cover{position:absolute;inset:0;background:#fc0}
</style></head><body>
<a href="#main" style="text-decoration:none;color:#111">Skip</a> <button class="flat" type="button">Plain button</button>
<main id="main"><h1>Broken fixture</h1>
<div class="wide">sideways</div>
<div class="box">This sentence is much too long for the little box it was put in and gets cut off.</div>
<div class="stack"><span class="a">Overlapping line one</span><span class="b">Overlapping line two</span></div>
<p class="tiny">Fine print at eleven pixels that nobody can read comfortably on a phone.</p>
<p class="long">${LOREM.repeat(4)}</p>
<img src="photo.png" width="800" height="400" style="width:1200px;max-width:none;height:600px" alt="upscaled">
<img src="photo.png" style="width:300px;height:60px" alt="distorted">
<img src="noise.png" width="900" height="700" alt="heavy" style="max-width:100%;height:auto">
<div class="over" style="height:40px"><span>Text under a cover</span><div class="cover"></div></div>
<button type="button" style="position:fixed;top:60px;right:10px">Menu</button><a href="#main" style="position:fixed;top:60px;right:30px;background:#fc0;color:#000">Ask</a>
<p class="reveal">Text that is only revealed by script.</p>
<div id="app"></div></main>
<script>
setTimeout(function(){var d=document.createElement('div');d.textContent='Late banner';d.style.cssText='height:180px;background:#fed';document.body.insertBefore(d,document.body.firstChild)},600);
document.querySelectorAll('.reveal').forEach(function(e){e.style.opacity=1});
document.getElementById('app').innerHTML='<p>'+'Content that exists only when scripting runs. '.repeat(40)+'</p>';
</script></body></html>`
  fs.writeFileSync(path.join(broken, 'broken.html'), brokenIndex)
  fs.writeFileSync(path.join(broken, 'my-stays.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Print broken</title>
<style>body{margin:0;font:16px/1.6 system-ui;background:#003f5c;color:#fff}nav{padding:8px}.fixed{position:fixed;bottom:0;right:0;background:#fc0;color:#000}main{padding:12px}</style></head>
<body><nav><a href="x.html" style="color:#fff">Home</a></nav><main id="main"><h1>My stays</h1><p>${LOREM.repeat(2)}</p></main><div class="fixed">Wren concierge</div></body></html>`)
  return { clean, broken }
}

// Two .woff2 failures on one file:// page. used.woff2 is refused by CORS (an artifact of file://, left out). lone.woff2 is
// requested as an image and aborted, so it fails with the same net::ERR_FAILED and no CORS line: it must be reported.
async function fontFailures(root) {
  for (const f of ['used.woff2', 'lone.woff2']) fs.writeFileSync(path.join(root, f), 'not a real font')
  const file = path.join(root, 'fonts.html')
  fs.writeFileSync(file, '<!doctype html><title>Fonts</title><link rel="preload" as="font" type="font/woff2" href="used.woff2" crossorigin><p>Text</p><img src="lone.woff2" alt="">')
  const browser = await chromium.launch(chromiumLaunchOptions())
  const page = await browser.newPage()
  const track = { reqs: [], sizes: [], problems: [] }
  attach(page, track)
  await page.route('**/lone.woff2', (r) => r.abort('failed'))
  await page.goto(pathToFileURL(file).href)
  await settle(page)
  const { failed, errors } = readProblems(page, track)
  const refused = track.problems.filter((e) => /^Access to font at .*used\.woff2/.test(e.text)).length
  await browser.close()
  return { refused, failed, errors }
}

async function selftest() {
  const root = path.join(ROOT, 'design', 'shots', 'layout-qa', 'selftest')
  const { clean, broken } = writeFixtures(root)
  const widths = [390, 1440]
  console.log('--- broken fixture (every category must fire) ---')
  const rb = await runAudit({ dir: broken, out: path.join(root, 'out-broken'), widths, shots: true, jobs: 2 })
  const brokenIssues = issues.slice()
  const repB = report(rb, 'broken fixture')
  console.log('\n--- clean fixture (must pass with zero problems) ---')
  const rc = await runAudit({ dir: clean, out: path.join(root, 'out-clean'), widths, shots: true, jobs: 2 })
  const cleanIssues = issues.slice()
  report(rc, 'clean fixture')
  const expected = ['overflow', 'clipped', 'overlap', 'small-text', 'long-line', 'image', 'shift', 'weight', 'zoom200:text-scale', 'forced:focus', 'forced', 'nojs', 'print']
  const got = new Set(brokenIssues.map((i) => i.check))
  const missing = expected.filter((c) => !got.has(c))
  const imgKinds = { upscale: brokenIssues.some((i) => /is drawn/.test(i.detail)), distort: brokenIssues.some((i) => /distorted/.test(i.detail)) }
  console.log('\nselftest: categories seen in broken fixture: ' + [...got].sort().join(', '))
  let ok = true
  if (missing.length) { ok = false; console.log('SELFTEST FAIL: broken fixture did not trigger: ' + missing.join(', ')) }
  if (!imgKinds.upscale || !imgKinds.distort) { ok = false; console.log('SELFTEST FAIL: image upscale/distort not both detected ' + JSON.stringify(imgKinds)) }
  // two fixed controls over one another must be reported; the fixed-over-page-copy and sr-only cases must not be (cleanIssues check below)
  if (!brokenIssues.some((i) => /both fixed or sticky/.test(i.detail))) { ok = false; console.log('SELFTEST FAIL: two overlapping fixed controls not reported') }
  if (cleanIssues.length) { ok = false; console.log(`SELFTEST FAIL: clean fixture raised ${cleanIssues.length} problem(s)`) }
  const fonts = await fontFailures(root)
  if (!fonts.refused || fonts.failed.length !== 1 || !/lone\.woff2 net::ERR_FAILED$/.test(fonts.failed[0]) || fonts.errors.length !== 1) {
    ok = false
    console.log('SELFTEST FAIL: a font refused on file:// must be left out and a font failing without a CORS line reported ' + JSON.stringify(fonts))
  }
  console.log(ok ? 'SELFTEST OK: broken fixture fails on every check, clean fixture passes' : 'SELFTEST FAILED')
  process.exit(ok ? 0 : 1)
}

async function main() {
  if (argv.selftest) return selftest()
  const dir = path.resolve(argv.dir || path.join(ROOT, 'site'))
  const out = path.resolve(argv.out || path.join(ROOT, 'design', 'shots', 'pages'))
  const widths = argv.widths ? String(argv.widths).split(',').map(Number) : WIDTHS_ALL
  const pages = argv.pages ? String(argv.pages).split(',') : null
  const r = await runAudit({ dir, out, pages, widths, shots: !argv['no-shots'], jobs: +(argv.jobs || 3) })
  fs.mkdirSync(out, { recursive: true })
  const { by } = report(r, 'layout QA')
  fs.writeFileSync(path.join(out, 'layout-report.json'), JSON.stringify({ widths, summary: r.summary, problems: [...by.values()].map((e) => ({ page: e.page, check: e.check, widths: [...e.ws], detail: e.detail })), notes }, null, 1))
  process.exit(issues.length ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(2) })
