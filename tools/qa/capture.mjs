// Capture harness for the design Council audit of the Azure Haven site. Plain Node + playwright-core, file:// only, no
// servers. It reads site/*.html and writes screenshots, a contact sheet and a summary.
//
//   node tools/qa/capture.mjs                          every site/*.html, into design/shots/audit/
//   node tools/qa/capture.mjs --pages=index,offers     only these pages (names without .html)
//   node tools/qa/capture.mjs --out=<dir>              another output folder, inside design/shots/ only (else exit 2)
//   node tools/qa/capture.mjs --skip=keyboard,states   leave out groups: reduced, nojs, zoom, keyboard, states
//
// Per page (folder <out>/<page>/):
//   first-<w>.png, full-<w>.png    first screen and full page at 1440, 768, 390, 360
//   reduced-<w>.png                prefers-reduced-motion at 390 and 1440 (animations disabled for these shots only)
//   nojs-390.png                   JavaScript off at 390
//   zoom200-360.png                200% text at 360: the root font-size is set to 200%; the method is in summary.json
//   focus-walk-<w>.json            keyboard walk at 390 and 1440 (60 Tab presses), every stop, with its coverage by fixed/sticky chrome
//   kbd-<w>-<NN>.png               a keyboard stop every 10th, and every stop with no visible focus indicator or with chrome over it
//   menu-390-open.png              the phone menu open at 390
//   wren-<w>-open.png              Ask Wren dialog open at 390 and 1440
//   reserve-<w>-step-<n>.png       each reservation step, reached by filling valid data (reserve only, 390 and 1440)
// Plus <out>/index.html (contact sheet of every image, grouped by page) and <out>/summary.json.
//
// Deterministic: fixed viewport heights, a fixed clock (the booking suite's NOW), Jamaica time zone, en-US, light
// scheme; waits for fonts and images before each shot and lets transitions finish; animations are disabled only in the
// reduced-motion shots. Robust: a step that throws is logged and the page goes on; the exit code is 1 only when a page
// failed to load (exit 2 for bad usage).
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromiumLaunchOptions } from './chromium.mjs'
import { runFlow, choose } from './booking-driver.mjs'
import {
  VIEWPORTS, WIDTHS, KEYBOARD_WIDTHS, REDUCED_WIDTHS, KEYBOARD_STOPS, SKIPPABLE, OUT_MARKER,
  parseArgs, discoverPages, selectPages, aggregateWeight, imageReport, largestImage,
  focusIndicatorDiff, summarizeFocusStops, textScalePlan, contactSheetHtml, classifyBodyLanding, indicatorPossible,
  OUT_BASE_SEGMENTS, resolveOutDir, canUseOutFolder, isInsideFolder, coverSamplePoints, coverageSummary, classifySamples,
} from './capture-core.mjs'

process.env.DISABLE_TELEMETRY = '1'
process.env.DO_NOT_TRACK = '1'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const SITE = path.join(ROOT, 'site')
const NOW = '2026-11-20T15:00:00Z' // the booking suite's fixed clock: 10:00 Friday in Jamaica
const TZ = 'America/Jamaica'
// Chromium's OS text-scale emulation is not reachable through Playwright or CDP here (Emulation.setFontSizes and
// Emulation.setDefaultFontSize do not exist in this Chromium). So 200% text is the root font-size everywhere.
const OS_TEXT_SCALE_AVAILABLE = false
// The reservation the step shots fill in: the booking suite's standard stay, at Driftwood Studio.
const RESERVE_ITEM = { kind: 'stay', id: 'driftwood-studio' }
const RESERVE_FIELDS = { arrive: '2026-12-01', depart: '2026-12-04', guests: 1, transfer: true, name: 'Ada Test', email: 'ada@example.com', phone: '+1 876 555 0100', notes: 'capture harness' }

const USAGE = `usage: node tools/qa/capture.mjs [--pages=a,b] [--out=<dir>] [--skip=${SKIPPABLE.join(',')}]`

class LoadError extends Error {}
const STEP_TIMEOUT_MS = 150000

const round1 = (n) => Math.round(n * 10) / 10
const pad = (n) => String(n).padStart(2, '0')
const relToRoot = (p) => path.relative(ROOT, p).split(path.sep).join('/')

// ---------------------------------------------------------------------------------------------------------------------
// Browser helpers
// ---------------------------------------------------------------------------------------------------------------------

async function openPage(browser, { width, reduced = false, js = true, weight = false }, rec, where) {
  const ctx = await browser.newContext({
    viewport: VIEWPORTS[width],
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    javaScriptEnabled: js,
    locale: 'en-US',
    timezoneId: TZ,
    colorScheme: 'light',
    deviceScaleFactor: 1,
  })
  if (js) await ctx.clock.setFixedTime(new Date(NOW))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => rec.console.push({ where, kind: 'pageerror', text: e.message }))
  page.on('console', (m) => { if (m.type() === 'error') rec.console.push({ where, kind: 'console', text: m.text() }) })
  let net = null
  if (weight) net = await watchNetwork(await ctx.newCDPSession(page))
  return { ctx, page, net }
}

/** Records what the browser requests: one entry per request id, its bytes once it finishes. */
async function watchNetwork(cdp) {
  const reqs = new Map()
  cdp.on('Network.requestWillBeSent', (e) => { if (!reqs.has(e.requestId)) reqs.set(e.requestId, { url: e.request.url, cdpType: e.type }) })
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) r.bytes = e.encodedDataLength })
  cdp.on('Network.loadingFailed', (e) => { const r = reqs.get(e.requestId); if (r) r.failed = true })
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  return { requests: () => [...reqs.values()] }
}

async function loadPage(page, url) {
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 })
  } catch (e) {
    throw new LoadError(String(e.message).split('\n')[0])
  }
}

/**
 * Fonts, then images that are not lazy-loaded, then a short pause for transitions to finish. Never hangs: 6 s cap.
 * With JavaScript off, page.evaluate code cannot rely on timers, so only the pause is kept.
 */
async function settle(page, { lazyToo = false, js = true } = {}) {
  if (!js) { await page.waitForTimeout(800); return }
  await page.evaluate(async (lazyToo) => {
    const waits = [document.fonts.ready]
    for (const img of document.images) {
      if (img.complete || (!lazyToo && img.loading === 'lazy')) continue
      waits.push(new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }) }))
    }
    await Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 6000))])
  }, lazyToo).catch(() => {})
  await page.waitForTimeout(800)
}

/**
 * Scrolls the whole page once so lazy images and scroll reveals load, then returns to the top. With JavaScript off it
 * uses real wheel input instead (page code cannot run, so nothing can be measured from the page).
 */
async function scrollPass(page, { js = true } = {}) {
  if (js) {
    await page.evaluate(async () => {
      for (let y = 0; y <= document.documentElement.scrollHeight; y += 400) {
        window.scrollTo({ top: y, behavior: 'instant' })
        await new Promise((r) => setTimeout(r, 50))
      }
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
  } else {
    await page.mouse.move(195, 400)
    for (let i = 0; i < 40; i++) {
      await page.mouse.wheel(0, 400)
      await page.waitForTimeout(60)
    }
    await page.mouse.wheel(0, -100000)
    await page.waitForTimeout(200)
  }
  await settle(page, { lazyToo: true, js })
}

// Runs inside the page (serialised by Playwright, so self-contained). Reads the focused element, then blurs it to read
// its unfocused outline and box-shadow, then puts focus back without scrolling. Returns body:true when focus is on BODY.
function focusProbe() {
  const el = document.activeElement
  const prev = window.__qaPrev || null
  const real = el && el !== document.body && el !== document.documentElement ? el : null
  window.__qaPrev = real
  // The tab order as the page stands now: elements a Tab press can land on, in document order.
  const tabbables = []
  const radioGroups = new Map()
  for (const e of document.querySelectorAll('a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]:not([contenteditable="false"])')) {
    if (e.disabled || e.closest('[inert]')) continue
    if (e.tagName === 'INPUT' && e.type === 'hidden') continue
    const ti = e.getAttribute('tabindex')
    if (ti !== null && parseInt(ti, 10) < 0) continue
    if (e.checkVisibility ? !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : e.getClientRects().length === 0) continue
    if (e.tagName === 'INPUT' && e.type === 'radio' && e.name) {
      const key = `${e.form ? e.form.id || 'form' : 'doc'}|${e.name}`
      if (!radioGroups.has(key)) radioGroups.set(key, [])
      radioGroups.get(key).push(e)
      continue
    }
    tabbables.push(e)
  }
  // One radio per named group is in the tab order: the checked one, else the first.
  for (const group of radioGroups.values()) tabbables.push(group.find((r) => r.checked) || group[0])
  tabbables.sort((a, b) => (a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  if (!real) return { body: true, prevGone: !!(prev && !prev.isConnected), tabbableCount: tabbables.length }

  const pick = (s) => ({ outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, outlineColor: s.outlineColor, outlineOffset: s.outlineOffset, boxShadow: s.boxShadow })
  const roleOf = (e) => {
    const r = e.getAttribute('role')
    if (r) return r.split(' ')[0]
    const t = e.tagName.toLowerCase()
    if (t === 'a') return e.hasAttribute('href') ? 'link' : 'generic'
    if (t === 'button' || t === 'summary') return 'button'
    if (t === 'select') return 'combobox'
    if (t === 'textarea') return 'textbox'
    if (t === 'dialog') return 'dialog'
    if (t === 'input') {
      const ty = (e.type || 'text').toLowerCase()
      if (['button', 'submit', 'reset', 'image'].includes(ty)) return 'button'
      if (ty === 'checkbox' || ty === 'radio') return ty
      if (ty === 'range') return 'slider'
      if (ty === 'search') return 'searchbox'
      return 'textbox'
    }
    return t
  }
  const nameOf = (e) => {
    const lb = e.getAttribute('aria-labelledby')
    if (lb) {
      const t = lb.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ').trim()
      if (t) return t
    }
    const al = (e.getAttribute('aria-label') || '').trim()
    if (al) return al
    if (e.labels && e.labels.length) {
      const t = [...e.labels].map((l) => l.textContent).join(' ').replace(/\s+/g, ' ').trim()
      if (t) return t
    }
    if (e.tagName === 'IMG') return e.getAttribute('alt') || ''
    if (e.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(e.type)) return e.value || e.getAttribute('title') || ''
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName)) return e.getAttribute('placeholder') || e.getAttribute('title') || ''
    const t = (e.textContent || '').replace(/\s+/g, ' ').trim()
    if (t) return t
    const img = e.querySelector('img[alt]')
    return img ? img.getAttribute('alt') : (e.getAttribute('title') || e.getAttribute('alt') || '')
  }

  const cs = getComputedStyle(real)
  const r = real.getBoundingClientRect()
  const hidden = r.width === 0 || r.height === 0 || real.getClientRects().length === 0 || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0
  const offscreen = !hidden && (r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth)
  const targets = [{ target: 'element', node: real }]
  const lab = real.closest('label') || (real.labels && real.labels[0]) || null
  if (lab && lab !== real) targets.push({ target: 'label', node: lab })
  const focused = targets.map((t) => pick(getComputedStyle(t.node)))
  // Opacity multiplies down the tree, so an ancestor at opacity 0 hides the indicator too.
  let opacity = 1
  for (let n = real; n && n.nodeType === 1; n = n.parentElement) opacity *= parseFloat(getComputedStyle(n).opacity)
  const vis = {
    check: real.checkVisibility ? real.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : null,
    opacity,
    visibility: cs.visibility,
  }
  real.blur()
  const unfocused = targets.map((t) => pick(getComputedStyle(t.node)))
  real.focus({ preventScroll: true })
  return {
    body: false,
    prevGone: false,
    tabbableCount: tabbables.length,
    pos: tabbables.indexOf(real),
    tag: real.tagName.toLowerCase(),
    role: roleOf(real),
    name: nameOf(real).slice(0, 120),
    box: { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) },
    rect: { x: r.x, y: r.y, width: r.width, height: r.height },
    hidden,
    offscreen,
    vis,
    restored: document.activeElement === real,
    styles: targets.map((t, i) => ({ target: t.target, focused: focused[i], unfocused: unfocused[i] })),
  }
}

/**
 * Runs in the page after a Tab, on the points the harness chose from the focused box. For each point it reports the raw
 * facts (see classifySamples in capture-core): whether anything is there, whether the topmost element is the focused
 * element (window.__qaPrev) or one of its descendants, the nearest fixed or sticky ancestor of the topmost element, and
 * whether that ancestor contains the focused element. The decision is made in Node, where it can be unit tested.
 */
function hitTestProbe(points) {
  const real = window.__qaPrev
  const chromeOf = (e) => {
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      const p = getComputedStyle(n).position
      if (p === 'fixed' || p === 'sticky') return n
    }
    return null
  }
  const describe = (n) => {
    const cls = typeof n.className === 'string' ? n.className.trim().split(/\s+/)[0] : ''
    return n.tagName.toLowerCase() + (n.id ? `#${n.id}` : '') + (cls ? `.${cls}` : '')
  }
  return points.map((p) => {
    const top = document.elementsFromPoint(p.x, p.y)[0]
    if (!top) return { hasTop: false, topIsFocus: false, chrome: null, chromeContainsFocus: false }
    const c = chromeOf(top)
    return {
      hasTop: true,
      topIsFocus: !!real && (top === real || real.contains(top)),
      chrome: c ? describe(c) : null,
      chromeContainsFocus: !!c && !!real && c.contains(real),
    }
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------------------------------------------------

async function capturePage(browser, slug, OUT, opts) {
  const dir = path.join(OUT, slug)
  // Clears only a folder of this run's output root (the root carries the harness marker), never anything outside it.
  if (!isInsideFolder(OUT, dir)) throw new Error(`refusing to write page folder outside the output root: ${dir}`)
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  const url = pathToFileURL(path.join(SITE, `${slug}.html`)).href
  const rec = {
    page: slug, file: `${slug}.html`, ok: true, loadError: null,
    shots: [], errors: [], console: [], textScale: null, focusWalks: {}, pageWeight: null, states: {},
  }

  const shot = async (page, name, { full = false, reduced = false } = {}) => {
    const rel = `${slug}/${name}`
    await page.screenshot({
      path: path.join(dir, name), fullPage: full, caret: 'hide',
      ...(reduced ? { animations: 'disabled' } : {}),
    })
    rec.shots.push(rel)
    return rel
  }
  const step = async (name, fn) => {
    try {
      // A backstop: one stuck step must not stall the run. Its browser is closed by its own finally when it unblocks.
      let timer
      const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${STEP_TIMEOUT_MS / 1000}s`)), STEP_TIMEOUT_MS) })
      try {
        return await Promise.race([fn(), limit])
      } finally {
        clearTimeout(timer)
      }
    } catch (e) {
      if (e instanceof LoadError) throw e
      const message = String(e && e.message ? e.message : e).split('\n')[0]
      rec.errors.push({ step: name, message })
      console.log(`  ! ${slug} ${name}: ${message}`)
      return undefined
    }
  }

  try {
    // 1. First screen and full page at each width. Page weight is measured at 390, after the scroll pass.
    for (const w of WIDTHS) {
      await step(`width ${w}`, async () => {
        const { ctx, page, net } = await openPage(browser, { width: w, weight: w === 390 }, rec, `width ${w}`)
        try {
          await loadPage(page, url)
          await settle(page)
          await shot(page, `first-${w}.png`)
          await scrollPass(page)
          await shot(page, `full-${w}.png`, { full: true })
          if (w === 390) rec.pageWeight = await measureWeight(page, net)
        } finally {
          await ctx.close()
        }
      })
    }

    // 2. Reduced motion, 390 and 1440.
    if (!opts.skip.has('reduced')) {
      for (const w of REDUCED_WIDTHS) {
        await step(`reduced ${w}`, async () => {
          const { ctx, page } = await openPage(browser, { width: w, reduced: true }, rec, `reduced ${w}`)
          try {
            await loadPage(page, url)
            await settle(page)
            rec.states[`reducedMotionMatches${w}`] = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
            await scrollPass(page)
            await shot(page, `reduced-${w}.png`, { full: true, reduced: true })
          } finally {
            await ctx.close()
          }
        })
      }
    }

    // 3. JavaScript off, 390.
    if (!opts.skip.has('nojs')) {
      await step('nojs 390', async () => {
        const { ctx, page } = await openPage(browser, { width: 390, js: false }, rec, 'nojs 390')
        try {
          await loadPage(page, url)
          await settle(page, { js: false })
          await scrollPass(page, { js: false })
          await shot(page, 'nojs-390.png', { full: true })
        } finally {
          await ctx.close()
        }
      })
    }

    // 4. 200% text at 360: the root font-size is doubled, then the page must still fit and the text must have grown.
    if (!opts.skip.has('zoom')) {
      await step('zoom 360', async () => {
        const { ctx, page } = await openPage(browser, { width: 360 }, rec, 'zoom 360')
        try {
          await loadPage(page, url)
          await settle(page)
          await scrollPass(page)
          const before = await page.evaluate(() => getComputedStyle(document.body).fontSize)
          const hasMeta = await page.evaluate(() => !!document.querySelector('meta[name="text-scale"]'))
          await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
          await settle(page)
          const after = await page.evaluate(() => ({
            body: getComputedStyle(document.body).fontSize,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }))
          rec.textScale = {
            ...textScalePlan({ hasMeta, osAvailable: OS_TEXT_SCALE_AVAILABLE }),
            hasMeta,
            bodyFontSize: { before, after: after.body },
            scaled: parseFloat(after.body) > parseFloat(before),
            horizontalOverflowPx: Math.max(0, after.scrollWidth - after.clientWidth),
          }
          await shot(page, 'zoom200-360.png', { full: true })
        } finally {
          await ctx.close()
        }
      })
    }

    // 5. Keyboard walks, 390 and 1440.
    if (!opts.skip.has('keyboard')) {
      for (const w of KEYBOARD_WIDTHS) {
        await step(`keyboard ${w}`, async () => {
          const { ctx, page } = await openPage(browser, { width: w }, rec, `keyboard ${w}`)
          try {
            await loadPage(page, url)
            await settle(page)
            const walk = await keyboardWalk(page, w, (name) => shot(page, name))
            fs.writeFileSync(path.join(dir, `focus-walk-${w}.json`), JSON.stringify(walk.records, null, 2) + '\n')
            rec.focusWalks[w] = {
              stops: walk.stops,
              endedBy: walk.endedBy,
              noVisibleFocus: walk.noIndicator.length,
              byType: walk.byType,
              issues: walk.issues,
              notes: walk.notes,
            }
          } finally {
            await ctx.close()
          }
        })
      }
    }

    // 6. Interactive states: phone menu at 390, Ask Wren at 390 and 1440, reservation steps (reserve only).
    if (!opts.skip.has('states')) {
      await step('menu 390', async () => {
        const { ctx, page } = await openPage(browser, { width: 390 }, rec, 'menu 390')
        try {
          await loadPage(page, url)
          await settle(page)
          const toggle = page.locator('[data-menu-toggle]').first()
          if (!(await toggle.count())) { rec.states.menu390 = { toggleFound: false }; return }
          const visible = await toggle.isVisible()
          if (visible) {
            await toggle.click({ timeout: 4000 })
            await page.waitForFunction(() => document.documentElement.hasAttribute('data-menu-open'), null, { timeout: 3000 }).catch(() => {})
            await page.waitForTimeout(500)
          }
          rec.states.menu390 = { toggleFound: true, visible, open: await page.evaluate(() => document.documentElement.hasAttribute('data-menu-open')) }
          await shot(page, 'menu-390-open.png')
        } finally {
          await ctx.close()
        }
      })
      for (const w of [390, 1440]) {
        await step(`wren ${w}`, async () => {
          const { ctx, page } = await openPage(browser, { width: w }, rec, `wren ${w}`)
          try {
            await loadPage(page, url)
            await settle(page)
            const launcher = page.locator('[data-testid="wren-launcher"]').first()
            if (!(await launcher.count())) { rec.states[`wren${w}`] = { launcherFound: false }; return }
            await launcher.click({ timeout: 4000 })
            await page.waitForFunction(() => { const d = document.querySelector('[data-testid="wren-panel"]'); return !!(d && d.open) }, null, { timeout: 3000 }).catch(() => {})
            await page.waitForTimeout(400)
            rec.states[`wren${w}`] = {
              launcherFound: true,
              open: await page.evaluate(() => { const d = document.querySelector('[data-testid="wren-panel"]'); return !!(d && d.open) }),
            }
            await shot(page, `wren-${w}-open.png`)
          } finally {
            await ctx.close()
          }
        })
      }
      if (slug === 'reserve') {
        for (const w of [390, 1440]) {
          await step(`reserve ${w}`, async () => {
            const { ctx, page } = await openPage(browser, { width: w }, rec, `reserve ${w}`)
            try {
              await loadPage(page, url)
              await settle(page)
              await choose(page, RESERVE_ITEM.kind, RESERVE_ITEM.id)
              const steps = []
              const result = await runFlow(page, RESERVE_FIELDS, {
                onStep: async (p, i) => {
                  await p.waitForTimeout(300)
                  const n = await p.evaluate(() => {
                    const v = document.querySelector('[data-reserve-step]:not([hidden])')
                    return v ? v.getAttribute('data-reserve-step') : null
                  })
                  const label = n ?? String(i)
                  const file = await shot(p, `reserve-${w}-step-${label}.png`, { full: true })
                  steps.push({ index: i, step: n, file })
                },
              })
              let saved = null
              if (result.ref) {
                await settle(page)
                saved = await shot(page, `reserve-${w}-saved.png`, { full: true })
              }
              rec.states[`reserve${w}`] = {
                steps,
                reference: result.ref || null,
                saved,
                stuck: result.stuck || null,
                flowErrors: result.errors || [],
              }
            } finally {
              await ctx.close()
            }
          })
        }
      }
    }
  } catch (e) {
    if (!(e instanceof LoadError)) throw e
    rec.ok = false
    rec.loadError = e.message
    console.log(`  x ${slug}: did not load: ${e.message}`)
  }
  return rec
}

/** Keyboard walk: Tab up to KEYBOARD_STOPS times from the top. Returns the stops and the summary. */
async function keyboardWalk(page, width, shot) {
  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur()
    window.scrollTo({ top: 0, behavior: 'instant' })
  })
  const stops = []
  let endedBy = 'limit'
  let reached = 0 // real (non-BODY) stops so far
  let lastPos = -1 // where the last real stop sits in the tabbable list
  for (let i = 1; i <= KEYBOARD_STOPS; i++) {
    await page.keyboard.press('Tab')
    await waitScrollStill(page)
    const probe = await page.evaluate(focusProbe)
    if (probe.body) {
      const landing = classifyBodyLanding({ tabbableCount: probe.tabbableCount, reached, lastPos, prevGone: probe.prevGone })
      stops.push({ index: i, body: true, prevGone: probe.prevGone, issue: landing.issue })
      endedBy = landing.endedBy
      if (landing.issue) await shot(`kbd-${width}-${pad(i)}-body.png`)
      break
    }
    const { styles, rect, ...rest } = probe
    // Covered by fixed or sticky chrome? The walk has already waited for the browser's focus scroll to settle, so the
    // box is measured where the user would see it. Hit testing runs straight after the probe, before any other step.
    const coverage = probe.hidden || probe.offscreen ? null : await coverageOf(page, rect, VIEWPORTS[width])
    // The probe blurs and re-focuses the element. A blur handler may run its own timers after the probe returns, so
    // give those a moment and check focus is still on the element before the next Tab press.
    await page.waitForTimeout(50)
    const stillOn = await page.evaluate(() => document.activeElement === window.__qaPrev)
    const restored = probe.restored && stillOn
    if (!restored) {
      // A blur handler moved focus away from the element the walk reached. It is recorded as an issue on this stop;
      // focus goes back so the walk continues from that element rather than from wherever the handler left it.
      await page.evaluate(() => { const p = window.__qaPrev; if (p && p.isConnected) p.focus({ preventScroll: true }) })
    }
    // An element can show no indicator at all when checkVisibility fails, an ancestor is at opacity 0, or it is hidden.
    const canShow = indicatorPossible(probe.vis)
    const indicator = canShow ? indicatorFromStyles(styles) : { visible: false, via: null, changed: [] }
    stops.push({ index: i, ...rest, restored, hidden: probe.hidden || !canShow, canShow, indicator, coverage })
    reached++
    lastPos = probe.pos
    const flagged = coverage && (coverage.status === 'obscured' || coverage.status === 'partial')
    if (i % 10 === 0 || !indicator.visible || !restored || flagged) await shot(`kbd-${width}-${pad(i)}.png`)
  }
  return { ...summarizeFocusStops(stops, endedBy), records: stops }
}

/** Hit-tests the sampled points of the focused box and returns the coverage summary (see capture-core coverageSummary). */
async function coverageOf(page, rect, viewport) {
  const points = coverSamplePoints(rect, viewport)
  if (!points.length) return { ...coverageSummary([]), by: [] }
  const samples = await page.evaluate(hitTestProbe, points)
  const { hits, by } = classifySamples(samples)
  return { ...coverageSummary(hits), by }
}

/** Waits until the browser has finished scrolling the focused element into view (smooth scrolling takes a few frames). */
async function waitScrollStill(page) {
  await page.waitForTimeout(40)
  let last = null
  for (let i = 0; i < 25; i++) {
    const y = await page.evaluate(() => window.scrollY)
    if (y === last) return
    last = y
    await page.waitForTimeout(80)
  }
}

function indicatorFromStyles(styles) {
  const diffs = styles.map((st) => ({ target: st.target, ...focusIndicatorDiff(st.unfocused, st.focused) }))
  const hit = diffs.find((d) => d.visible)
  return { visible: !!hit, via: hit ? hit.target : null, changed: hit ? hit.changed : [] }
}

/** Page weight: what the browser requested while loading and scrolling, by type, plus the largest image. */
async function measureWeight(page, net) {
  const requests = net.requests().map((r) => {
    if (!Number.isFinite(r.bytes) && r.url.startsWith('file:')) {
      try { return { ...r, bytes: fs.statSync(fileURLToPath(r.url)).size } } catch { return { ...r, bytes: 0 } }
    }
    return r
  })
  const agg = aggregateWeight(requests)
  const dom = await page.evaluate(() => [...document.images].map((i) => {
    const r = i.getBoundingClientRect()
    return { src: i.currentSrc || i.src, natural: { w: i.naturalWidth, h: i.naturalHeight }, rendered: { w: Math.round(r.width), h: Math.round(r.height) } }
  }))
  const images = imageReport(agg.items, dom)
  const biggest = largestImage(images.filter((i) => i.used))
  const rel = (u) => (u.startsWith('file:') ? path.relative(SITE, fileURLToPath(u)).split(path.sep).join('/') : u)
  return {
    viewport: 390,
    requests: agg.requests,
    totalBytes: agg.total,
    byType: agg.byType,
    failed: agg.failed.map(rel),
    external: agg.external,
    imageCount: images.length,
    largestImage: biggest
      ? { file: rel(biggest.url), bytes: biggest.bytes, natural: biggest.natural, rendered: biggest.rendered, ratio: biggest.ratio }
      : null,
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Output: index.html and summary.json
// ---------------------------------------------------------------------------------------------------------------------

function pageNotes(rec) {
  const notes = []
  for (const [w, fw] of Object.entries(rec.focusWalks)) {
    const issue = fw.issues.length ? `${fw.issues.length} focus issue(s) (${Object.entries(fw.byType).map(([k, v]) => `${v} ${k}`).join(', ')})` : 'no focus issues'
    notes.push(`keyboard ${w}: ${fw.stops} stops, ${issue}, walk ended by ${fw.endedBy}`)
    for (const n of fw.notes) notes.push(`keyboard ${w}, stop ${n.stop} ${n.element}: partly covered by fixed or sticky chrome (${n.detail})`)
  }
  if (rec.pageWeight) notes.push(`weight at 390: ${(rec.pageWeight.totalBytes / 1024).toFixed(1)} KB in ${rec.pageWeight.requests} requests`)
  if (rec.textScale) notes.push(`200% text: ${rec.textScale.method}, ${rec.textScale.scaled ? 'text grew' : 'text did NOT grow'}, overflow ${rec.textScale.horizontalOverflowPx}px`)
  for (const e of rec.errors) notes.push(`step failed: ${e.step}: ${e.message}`)
  return notes
}

function pageSummary(rec) {
  const focus = Object.fromEntries(Object.entries(rec.focusWalks).map(([w, fw]) => [w, {
    stops: fw.stops, endedBy: fw.endedBy, noVisibleFocus: fw.noVisibleFocus, byType: fw.byType, issues: fw.issues, notes: fw.notes,
  }]))
  return {
    page: rec.page,
    file: rec.file,
    ok: rec.ok,
    loadError: rec.loadError,
    images: rec.shots.length,
    focusWalk: focus,
    pageWeight: rec.pageWeight,
    textScale: rec.textScale,
    states: rec.states,
    consoleErrors: rec.console,
    errors: rec.errors,
  }
}

function listPngs(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((d) => (d.isDirectory() ? listPngs(path.join(dir, d.name)).map((f) => `${d.name}/${f}`) : d.name.endsWith('.png') ? [d.name] : []))
}

// ---------------------------------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------------------------------

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) { console.log(USAGE); return 0 }
  if (opts.error) { console.error(`capture: ${opts.error}\n${USAGE}`); return 2 }
  const all = discoverPages(fs.readdirSync(SITE))
  const { selected, unknown } = selectPages(all, opts.pages)
  if (unknown.length) { console.error(`capture: no such page: ${unknown.join(', ')}. Pages: ${all.join(', ')}`); return 2 }
  if (!selected.length) { console.error(`capture: no pages in ${relToRoot(SITE)}`); return 2 }

  // The output folder is checked before anything is written: it must sit inside design/shots/, and it must be new,
  // empty, or a folder this harness made before (marked). Its real location must not leave design/shots/ through a link.
  const resolved = resolveOutDir(ROOT, opts.out)
  if (!resolved.ok) { console.error(`capture: ${resolved.error}`); return 2 }
  const OUT = resolved.dir
  // design/shots/ itself is ours to create; the real (link-resolved) location of OUT must stay inside its real location.
  fs.mkdirSync(path.join(ROOT, ...OUT_BASE_SEGMENTS), { recursive: true })
  const realBase = fs.realpathSync(path.join(ROOT, ...OUT_BASE_SEGMENTS))
  let probeAt = OUT
  while (!fs.existsSync(probeAt)) probeAt = path.dirname(probeAt)
  const realOut = fs.realpathSync(probeAt)
  if (realOut !== realBase && !isInsideFolder(realBase, realOut)) {
    console.error(`capture: ${relToRoot(OUT)} leads outside design/shots/ (through a link?); refusing`)
    return 2
  }
  const existing = fs.existsSync(OUT) ? fs.readdirSync(OUT) : []
  if (!canUseOutFolder({ exists: fs.existsSync(OUT), fileNames: existing })) {
    console.error(`capture: ${relToRoot(OUT)} is not empty and was not made by this harness (no ${OUT_MARKER} file); choose another folder inside design/shots/`)
    return 2
  }
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(path.join(OUT, OUT_MARKER), 'Written by tools/qa/capture.mjs. Only folders with this marker are cleared.\n')
  const started = Date.now()
  console.log(`capture: ${selected.length} page(s) -> ${relToRoot(OUT) || '.'}${opts.skip.size ? ` (skipping ${[...opts.skip].join(', ')})` : ''}`)

  const browser = await chromium.launch(chromiumLaunchOptions())
  const pages = []
  try {
    for (const slug of selected) {
      const t0 = Date.now()
      const rec = await capturePage(browser, slug, OUT, opts)
      const seconds = round1((Date.now() - t0) / 1000)
      pages.push({ rec, seconds })
      const walks = Object.entries(rec.focusWalks).map(([w, fw]) => `${w}: ${fw.issues.length} focus issue(s)`).join(', ')
      console.log(`${rec.ok ? 'ok  ' : 'FAIL'} ${slug}: ${rec.shots.length} images, ${rec.errors.length} step error(s)${walks ? `, ${walks}` : ''} (${seconds}s)`)
    }
  } finally {
    await browser.close()
  }

  const runtimeSeconds = round1((Date.now() - started) / 1000)
  const generatedAt = new Date().toISOString()
  const recs = pages.map((p) => p.rec)
  const sheet = recs.map((rec) => ({
    page: rec.page,
    items: rec.shots.map((rel) => ({ rel, label: path.basename(rel) })),
    notes: pageNotes(rec),
  }))
  fs.writeFileSync(path.join(OUT, 'index.html'), contactSheetHtml({ generatedAt, pages: sheet, summaryHref: 'summary.json' }))

  const focusIssues = recs.reduce((n, r) => n + Object.values(r.focusWalks).reduce((m, fw) => m + fw.issues.length, 0), 0)
  const summary = {
    generatedAt,
    runtimeSeconds,
    site: 'site',
    out: relToRoot(OUT),
    widths: WIDTHS,
    viewports: VIEWPORTS,
    skipped: [...opts.skip],
    textScaleMethod: 'root-font-size (200%)',
    textScaleReason: 'no page has <meta name="text-scale">, and Chromium OS text-scale emulation is not available through Playwright or CDP here',
    totals: {
      pages: recs.length,
      pagesFailedToLoad: recs.filter((r) => !r.ok).length,
      pngFiles: 0,
      focusIssues,
      stepErrors: recs.reduce((n, r) => n + r.errors.length, 0),
    },
    pages: recs.map(pageSummary),
  }
  summary.totals.pngFiles = recs.reduce((n, r) => n + (fs.existsSync(path.join(OUT, r.page)) ? listPngs(path.join(OUT, r.page)).length : 0), 0)
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')

  console.log(`done: ${summary.totals.pngFiles} png files for ${recs.length} page(s) in ${runtimeSeconds}s; ${focusIssues} focus issue(s); ${summary.totals.stepErrors} step error(s); ${summary.totals.pagesFailedToLoad} page(s) failed to load`)
  console.log(`contact sheet: ${relToRoot(path.join(OUT, 'index.html'))}`)
  return summary.totals.pagesFailedToLoad ? 1 : 0
}

main().then((code) => { process.exitCode = code }, (e) => {
  console.error(`capture: ${e && e.stack ? e.stack : e}`)
  process.exitCode = 1
})
