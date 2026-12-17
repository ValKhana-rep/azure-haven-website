// End-to-end tests for the reservation request flow (reserve.html) and the record on my-stays.html.
// Written from design/BOOKING-SPEC.md, BRIEF.md, CONTRACT.md (data-testids) and content/COPY.md section 13/14,
// WITHOUT reading reserve.js or my-stays.js, so they are an independent check.
// Revised 2026-12-16: the treatment "staying" question (staying-yes / staying-no) and the review tick box (ack) are reached by
// their own test ids instead of label guessing; the ack box is now required, not a warning; attack tests added (injection through
// the URL and saved records, double submit, totals, season edges, wording); the 24px check covers every visible button.
//
// Usage: node tools/qa/booking.e2e.mjs [--site=<dir>] [--fixture] [--only=<substring>] [--list]
//   default site dir: site/. If site/reserve.html does not exist the suite runs against its own fixture
//   (design/shots/booking-e2e/fixture, made by make-fixture.mjs) and says so.
// Exit code 1 if any test fails. Warnings (WCAG niceties the contract does not pin down) never fail the run.
//
// Fixed clocks (no dependence on today's date):
//   NOW      2026-11-20T15:00Z  = 10:00 Fri 20 Nov in Jamaica
//   KIRI     2026-11-20T12:00Z  = 07:00 20 Nov Jamaica, 02:00 21 Nov in Pacific/Kiritimati (browser is a day ahead)
//   LA       2026-11-21T05:30Z  = 00:30 21 Nov Jamaica, 21:30 20 Nov in America/Los_Angeles (browser is a day behind)
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromiumLaunchOptions } from './chromium.mjs'
import { checkKey, findKnownFailure, isNowPassing, loadKnownFailures } from './known-failures.mjs'

process.env.DISABLE_TELEMETRY = '1'
process.env.DO_NOT_TRACK = '1'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.replace(/^--/, '').split(/=(.*)/s)
  return [m[0], m[1] ?? true]
}))
const FIXTURE = path.join(ROOT, 'design/shots/booking-e2e/fixture')
let SITE = args.site ? path.resolve(String(args.site)) : path.join(ROOT, 'site')
let usingFixture = !!args.fixture
if (!usingFixture && !fs.existsSync(path.join(SITE, 'reserve.html'))) {
  console.log(`note: ${path.join(SITE, 'reserve.html')} does not exist yet; running against the fixture instead.`)
  usingFixture = true
}
if (usingFixture) {
  SITE = FIXTURE
  if (!fs.existsSync(path.join(FIXTURE, 'reserve.html'))) {
    console.log('note: fixture missing, building it')
    await import(pathToFileURL(path.join(ROOT, 'design/shots/booking-e2e/make-fixture.mjs')).href)
  }
}
const pageUrl = (file, q = '') => pathToFileURL(path.join(SITE, file)).href + q

// ---------- facts (from content/site-data.mjs, the same source the build uses) ----------
const data = (await import(pathToFileURL(path.join(ROOT, 'content/site-data.mjs')).href)).default
const ITEMS = [
  ...data.stays.map((s) => ({ ...s, kind: 'stay' })),
  ...data.packages.map((s) => ({ ...s, kind: 'package' })),
  ...data.treatments.map((s) => ({ ...s, kind: 'treatment' })),
  ...data.outlets.map((s) => ({ ...s, kind: 'table' })),
  ...data.experiences.map((s) => ({ ...s, kind: 'experience' })),
]
const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]))
const J = (n) => `J$${Number(n).toLocaleString('en-US')}`

const NOW = '2026-11-20T15:00:00Z'
const KIRI = '2026-11-20T12:00:00Z'
const LA = '2026-11-21T05:30:00Z'
const PERSON = { name: 'Ada Test', email: 'ada@example.com', phone: '+1 876 555 0100', notes: 'e2e test' }

// ---------- browser ----------
const browser = await chromium.launch(chromiumLaunchOptions())

// ---------- tiny runner ----------
// A Fail may name the check that failed (`check`); known failures match on the test name and that check name.
class Fail extends Error {
  constructor(msg, check) { super(msg); this.check = check }
}
const expect = (cond, msg) => { if (!cond) throw new Fail(msg) }
let warnings = []
const warn = (cond, msg) => { if (!cond) warnings.push(msg) }
const tests = []
const test = (name, fn) => tests.push({ name, fn })
let openContexts = []
let currentTest = ''
const passedChecks = new Set() // checkKey(test, check) for every named check that passed in this run
// Known failures are about the real site; a fixture run ignores the list so its results are not reported against it.
const KNOWN_FILE = path.join(ROOT, 'tools/qa/known-failures.json')

async function open(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 900 },
    timezoneId: opts.tz || 'America/Jamaica',
    locale: 'en-US',
    javaScriptEnabled: opts.js !== false,
    isMobile: !!opts.mobile,
    hasTouch: !!opts.mobile,
    reducedMotion: 'reduce',
  })
  openContexts.push(ctx)
  if (opts.js !== false) await ctx.clock.setFixedTime(new Date(opts.now || NOW))
  if (opts.blockStorage) {
    await ctx.addInitScript(() => {
      for (const k of ['localStorage', 'sessionStorage', 'indexedDB']) {
        Object.defineProperty(window, k, {
          configurable: true,
          get() { throw new DOMException('The operation is insecure.', 'SecurityError') },
        })
      }
    })
  }
  const p = await ctx.newPage()
  p.errors = []
  p.consoleErrors = []
  p.dialogs = []
  p.on('pageerror', (e) => p.errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') p.consoleErrors.push(m.text()) })
  p.on('dialog', (d) => { p.dialogs.push(d.message()); d.accept().catch(() => {}) })
  ctx.pageRef = p
  return p
}

// ---------- DOM helpers ----------
const T = (p, id) => p.locator(`[data-testid="${id}"]`)
async function vis(p, id) {
  const l = T(p, id)
  const n = await l.count()
  for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i)
  return null
}
const info = (loc) => loc.evaluate((el) => {
  const ctl = el.tagName === 'LABEL' ? el.control : null
  const inner = el.querySelector?.('input[type=radio],input[type=checkbox]')
  const a = (n) => el.getAttribute(n)
  return {
    tag: el.tagName, type: (el.type || '').toLowerCase(), name: el.name || '', value: el.value ?? '',
    min: a('min'), max: a('max'),
    selected: !!(el.checked || el.selected || (ctl && ctl.checked) || (inner && inner.checked) ||
      a('aria-checked') === 'true' || a('aria-pressed') === 'true' || a('aria-selected') === 'true' ||
      a('aria-current') === 'true' || a('aria-current') === 'step' ||
      /^(selected|active|on|checked|chosen|current)$/.test(el.dataset.state || '')),
    ctlType: ctl ? ctl.type : inner ? inner.type : '',
  }
})
async function isSelected(p, id) {
  const l = T(p, id)
  if (!(await l.count())) return null
  return (await info(l.first())).selected
}
async function bodyText(p) { return p.evaluate(() => document.body.innerText) }
async function visibleErrors(p) {
  return p.evaluate(() => [...document.querySelectorAll('[data-testid^="error-"]')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.textContent.trim())
    .map((e) => ({ field: e.dataset.testid.slice(6), text: e.textContent.trim() })))
}
async function waitRef(p, ms = 4000) {
  return T(p, 'reference').first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false)
}
async function refText(p) {
  const l = await vis(p, 'reference')
  return l ? (await l.innerText()).trim() : null
}

// Tick a radio or checkbox the way a guest would: on the control, or on its label when the design draws the label over
// it (a styled choice). Then check that the state really changed.
async function tick(loc, on = true) {
  try { await loc.setChecked(on, { timeout: 1500 }) } catch {
    const lab = loc.page().locator(`label[for="${await loc.getAttribute('id')}"]`)
    if (await lab.count()) await lab.first().click()
  }
  expect((await loc.isChecked()) === on, `could not ${on ? 'tick' : 'untick'} ${await loc.getAttribute('data-testid')}`)
}

// Pick an item: select its kind, then the item (radio, button, label or <option>).
async function choose(p, kind, id) {
  const k = await vis(p, `kind-${kind}`)
  if (k) {
    const i = await info(k)
    if (!i.selected) { if (i.type === 'radio' || i.type === 'checkbox') await tick(k); else await k.click() }
  }
  const l = T(p, `item-${id}`)
  expect(await l.count(), `no element with data-testid="item-${id}" after choosing kind-${kind}`)
  const i = await info(l.first())
  if (i.tag === 'OPTION') await p.locator('select', { has: l.first() }).first().selectOption(i.value)
  else if (!i.selected) { if (i.type === 'radio' || i.type === 'checkbox') await tick(l.first()); else await l.first().click() }
}

// Fill one field by test id, whatever control it turned out to be. Returns 'ok' | 'hidden' | 'no-option'.
async function setField(p, field, value) {
  const loc = await vis(p, field)
  if (!loc) return 'hidden'
  const i = await info(loc)
  if (i.tag === 'SELECT') {
    const pick = await resolveOption(loc, field, value)
    if (pick === null) return 'no-option'
    await loc.selectOption(pick)
    return 'ok'
  }
  if (i.type === 'checkbox') { if ((await loc.isChecked()) !== !!value) await tick(loc, !!value); return 'ok' }
  if (i.type === 'radio') { if (value && !(await loc.isChecked())) await tick(loc); return 'ok' }
  if (i.tag === 'INPUT' || i.tag === 'TEXTAREA') { await loc.fill(String(value ?? '')); return 'ok' }
  const radio = loc.locator(`input[type=radio][value="${typeof value === 'boolean' ? (value ? 'yes' : 'no') : value}"]`)
  if (await radio.count()) { await radio.first().check(); return 'ok' }
  return 'no-option'
}
// Which <option> value stands for a wanted value: exact value, else a label starting with it ("2" -> "2 guests",
// "10:00" -> "10:00 am"), else for time the first real option. null if the select does not offer it.
async function resolveOption(sel, field, value) {
  const opts = await sel.evaluate((s) => [...s.options].map((o) => ({ v: o.value, t: o.textContent.trim(), d: o.disabled })))
  const ok = opts.filter((o) => !o.d)
  let pick
  if (typeof value === 'boolean') pick = ok.find((o) => (value ? /^(yes|true|1|on)/i : /^(no|false|0|off|none)/i).test(o.v || o.t))
  else pick = ok.find((o) => o.v === String(value)) || ok.find((o) => new RegExp(`^${String(value).replace(/[^\w]/g, '.?')}\\b`, 'i').test(o.t))
  if (!pick && field === 'time' && value) pick = ok.find((o) => o.v)
  if (!pick && value === '') pick = opts.find((o) => !o.v)
  return pick ? pick.v : null
}
// Two controls the spec adds beyond the contract list, with their own stable test ids:
//   staying-yes / staying-no: "Are you staying at the Haven?" (treatments only; the day-guest holiday-season rule needs it)
//   ack: the review-step tick box "I understand this request is saved only in this browser..."
// req.staying: 'yes' (default) | 'no' | null (leave unanswered). ack: true (default) | false.
async function extras(p, { ack = true, staying = 'yes' } = {}) {
  const a = await vis(p, 'ack')
  if (a && (await a.isChecked()) !== !!ack) await tick(a, !!ack)
  if (staying) {
    const s = await vis(p, `staying-${staying}`)
    if (s && !(await s.isChecked())) await tick(s)
  }
}
const FIELDS = ['arrive', 'depart', 'date', 'time', 'guests', 'transfer', 'name', 'email', 'phone', 'notes']

// Drive the flow: fill whatever fields are visible, press submit if shown else next, until a reference or an error.
async function runFlow(p, req, { max = 8, onStep, ack = true, staying = 'yes' } = {}) {
  const seen = { total: null, honestyBeforeDetails: null, steps: 0, noOption: [] }
  for (let i = 0; i < max; i++) {
    if (await vis(p, 'reference')) return { ...seen, ref: await refText(p), errors: [] }
    if (seen.honestyBeforeDetails === null && (await vis(p, 'name'))) {
      const t = await bodyText(p)
      seen.honestyBeforeDetails = /this browser/i.test(t) && /(nothing|not)\b[^.]{0,60}\b(sent|hotel)/i.test(t)
    }
    for (const f of FIELDS) {
      if (!(f in req)) continue
      const r = await setField(p, f, req[f])
      if (r === 'no-option') seen.noOption.push(f)
    }
    await extras(p, { ack, staying })
    const tot = await vis(p, 'total')
    if (tot) seen.total = (await tot.innerText()).trim()
    if (onStep) await onStep(p, i)
    const submit = await vis(p, 'submit')
    const next = await vis(p, 'next')
    if (submit && (await submit.isEnabled())) {
      await submit.click()
      if (await waitRef(p)) return { ...seen, ref: await refText(p), errors: [] }
    } else if (next) {
      await next.click()
      await p.waitForTimeout(120)
    } else {
      return { ...seen, ref: null, errors: await visibleErrors(p), stuck: 'no visible next or submit' }
    }
    seen.steps++
    const errs = await visibleErrors(p)
    if (errs.length) return { ...seen, ref: null, errors: errs }
  }
  return { ...seen, ref: await refText(p), errors: await visibleErrors(p), stuck: `no reference after ${max} steps` }
}

async function reserve(p, id, q) {
  await p.goto(pageUrl('reserve.html', q ?? (id ? `?item=${encodeURIComponent(id)}` : '')))
}
async function noOverflow(p, where) {
  const m = await p.evaluate(() => {
    const cw = document.documentElement.clientWidth
    // the innermost elements that reach past the viewport, to say what is too wide
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => el.getBoundingClientRect().right > cw + 0.5 && ![...el.children].some((c) => c.getBoundingClientRect().right > cw + 0.5))
      .slice(0, 3)
      .map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : ''))
    return { sw: document.documentElement.scrollWidth, cw, wide }
  })
  const check = `${where}: horizontal overflow`
  if (m.sw > m.cw) throw new Fail(`${check} ${m.sw}px > ${m.cw}px (widest: ${m.wide.join(', ') || 'not found'})`, check)
  passedChecks.add(checkKey(currentTest, check))
}
async function targetsOk(p, where) {
  for (const id of ['next', 'back', 'submit', 'withdraw']) {
    const l = await vis(p, id)
    if (!l) continue
    const b = await l.boundingBox()
    expect(b && b.width >= 24 && b.height >= 24, `${where}: ${id} target is ${b && Math.round(b.width)}x${b && Math.round(b.height)}px, under 24x24`)
   }
  // every other visible button in the flow or the list (Change, Edit, Copy, Print, dialog buttons): WCAG 2.2 2.5.8
  const small = await p.evaluate(() => [...document.querySelectorAll('main button')]
    .filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden')
    .map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) } })
    .filter((r) => r.w < 24 || r.h < 24))
  expect(!small.length, `${where}: buttons under 24x24px: ${JSON.stringify(small)}`)
}
function hasDate(text, iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const mon = new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
  const s = mon.slice(0, 3)
  return text.includes(iso) || new RegExp(`\\b${d}(st|nd|rd|th)?\\s+(${mon}|${s})\\b|\\b(${mon}|${s})\\.?\\s+${d}\\b`, 'i').test(text)
}
function copyChecks(text, where) {
  expect(!/\b1 guests\b/i.test(text), `${where}: prints "1 guests"`)
  expect(!/(^|[^J\w])\$\s?\d/.test(text), `${where}: prints a bare "$" price`)
  expect(!/\bUSD\b|US\$/.test(text), `${where}: mentions USD`)
  expect(!/\b(undefined|NaN|\[object Object\])\b/.test(text), `${where}: shows undefined/NaN/[object Object]`)
}
async function records(p) {
  await p.goto(pageUrl('my-stays.html'))
  const l = T(p, 'stay-record')
  const n = await l.count()
  const out = []
  for (let i = 0; i < n; i++) out.push((await l.nth(i).innerText()).trim())
  return out
}

// Standard requests per kind (dates are inside or outside the season on purpose; see NOW).
const CASES = {
  stay: { id: 'driftwood-studio', req: { arrive: '2026-12-01', depart: '2026-12-04', guests: 1, transfer: true, ...PERSON }, total: J(420 * 3), date: '2026-12-01' },
  package: { id: 'twelve-days-of-haven', req: { arrive: '2026-12-20', depart: '2026-12-23', guests: 2, transfer: false, ...PERSON }, total: J(2140), date: '2026-12-20' },
  treatment: { id: 'blue-mountain-coffee-scrub', req: { date: '2026-12-02', time: '10:00', guests: 2, ...PERSON }, total: J(120), date: '2026-12-02' },
  table: { id: 'the-cascade', req: { date: '2026-12-02', time: '19:00', guests: 2, ...PERSON }, total: J(145), date: '2026-12-02' },
  experience: { id: 'sunrise-catamaran', req: { date: '2026-12-03', time: '06:00', guests: 2, ...PERSON }, total: J(145), date: '2026-12-03' },
}

// ============================== tests ==============================

for (const [kind, c] of Object.entries(CASES)) {
  test(`kind ${kind}: chosen on step 1, through to a reference, then on my-stays`, async () => {
    const p = await open()
    await reserve(p)
    const h1 = await p.locator('h1').count()
    expect(h1 === 1, `reserve.html has ${h1} <h1> elements, expected 1`)
    await choose(p, kind, c.id)
    const r = await runFlow(p, c.req)
    expect(r.ref, `no reference shown; errors: ${JSON.stringify(r.errors)} ${r.stuck || ''}`)
    expect(r.ref.length >= 4, `reference "${r.ref}" is too short to quote to the front desk`)
    expect(r.total, 'total (data-testid="total") was never shown before submitting')
    expect(/^.*J\$\d/.test(r.total), `total "${r.total}" is not written as J$<amount>`)
    if (c.total) expect(r.total.includes(c.total), `total "${r.total}" does not include the expected ${c.total} (${kind} ${c.id})`)
    expect(r.honestyBeforeDetails, 'before name/email/phone the page does not say the request is saved only in this browser and nothing is sent to the hotel')
    const t = await bodyText(p)
    expect(/this browser/i.test(t) && /(nothing|not)\b[^.]{0,60}\b(sent|hotel)/i.test(t), 'confirmation does not repeat that the request is only in this browser and not sent to the hotel')
    expect(/Jamaican dollars \(JMD\)/.test(t), 'reserve page does not state "Prices are in Jamaican dollars (JMD)."')
    copyChecks(t, 'confirmation')
    const recs = await records(p)
    expect(recs.length === 1, `my-stays shows ${recs.length} stay-record elements, expected 1`)
    expect(recs[0].includes(r.ref), `my-stays record does not show reference ${r.ref}: "${recs[0]}"`)
    expect(recs[0].includes(byId[c.id].name), `my-stays record does not name ${byId[c.id].name}: "${recs[0]}"`)
    expect(hasDate(recs[0], c.date), `my-stays record does not show the date ${c.date} unshifted: "${recs[0]}"`)
    copyChecks(await bodyText(p), 'my-stays')
  })
}

test('every deep link preselects its kind and item', async () => {
  const p = await open()
  for (const it of ITEMS) {
    await reserve(p, it.id)
    const k = await isSelected(p, `kind-${it.kind}`)
    expect(k !== false, `?item=${it.id}: kind-${it.kind} exists but is not selected`)
    const s = await isSelected(p, `item-${it.id}`)
    if (s === null) expect((await bodyText(p)).includes(it.name), `?item=${it.id}: no item-${it.id} element and the name "${it.name}" is not on the page`)
    else expect(s, `?item=${it.id}: item-${it.id} is not selected`)
    copyChecks(await bodyText(p), `?item=${it.id}`)
  }
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('deep link completes without touching step 1 (package, Twelve Days shows 3 nights)', async () => {
  const p = await open()
  await reserve(p, 'twelve-days-of-haven')
  const t = await bodyText(p)
  warn(/Twelve Days of Haven[^\n]{0,40}3 nights|3 nights[^\n]{0,40}Twelve Days of Haven/i.test(t), 'deep link page does not show "3 nights" beside Twelve Days of Haven')
  const r = await runFlow(p, CASES.package.req)
  expect(r.ref, `no reference; errors ${JSON.stringify(r.errors)} ${r.stuck || ''}`)
})

test('unknown and hostile item ids are ignored safely', async () => {
  const p = await open()
  for (const q of ['?item=no-such-room', '?item=%3Cimg%20src%3Dx%20onerror%3Dwindow.__pwned%3D1%3E', '?item=', '?item=__proto__', '?item=constructor']) {
    await reserve(p, null, q)
    const t = await bodyText(p)
    copyChecks(t, `reserve.html${q}`)
    expect(!(await p.locator('img[src="x"]').count()) && !(await p.evaluate(() => window.__pwned)), `reserve.html${q}: item id injected as HTML`)
    const chosen = await p.evaluate(() => [...document.querySelectorAll('[data-testid^="item-"]')].some((e) => e.checked || e.selected && e.value || e.getAttribute('aria-checked') === 'true' || e.getAttribute('aria-pressed') === 'true'))
    expect(!chosen, `reserve.html${q}: some item is preselected`)
    const r = await runFlow(p, { ...PERSON }, { max: 3 })
    expect(!r.ref, `reserve.html${q}: a request went through with no item chosen`)
    expect(r.errors.some((e) => /^(itemId|item|kind)$/.test(e.field)), `reserve.html${q}: advancing with nothing chosen shows no error-itemId/error-kind (got ${JSON.stringify(r.errors)})`)
  }
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

// ---- validation rules (COPY.md section 13, date errors and step 3) ----
const RULES = [
  ['nothing chosen', null, { ...PERSON }, /^(itemId|item|kind)$/],
  ['stay: arrival missing', 'sea-grape-suite', { ...CASES.stay.req, guests: 2, arrive: '' }, /^arrive$/],
  ['stay: departure missing', 'sea-grape-suite', { ...CASES.stay.req, guests: 2, depart: '' }, /^depart$/],
  ['stay: departure before arrival', 'sea-grape-suite', { ...CASES.stay.req, guests: 2, arrive: '2026-12-04', depart: '2026-12-01' }, /^depart$/],
  ['stay: departure same day as arrival (0 nights)', 'sea-grape-suite', { ...CASES.stay.req, guests: 2, arrive: '2026-12-04', depart: '2026-12-04' }, /^depart$/],
  ['stay: arrival in the past', 'sea-grape-suite', { ...CASES.stay.req, guests: 2, arrive: '2026-11-19', depart: '2026-11-22' }, /^arrive$/],
  ['package: arrival outside 12 Dec to 6 Jan', 'new-year-on-the-terrace', { ...CASES.package.req, arrive: '2026-11-25', depart: '2026-11-27' }, /^(arrive|date)$/],
  ['package: arrival in the past', 'new-year-on-the-terrace', { ...CASES.package.req, arrive: '2026-11-19', depart: '2026-11-21' }, /^(arrive|date)$/],
  ['treatment: date missing', 'sunrise-sound-bath', { ...CASES.treatment.req, date: '' }, /^date$/],
  ['treatment: date in the past', 'sunrise-sound-bath', { ...CASES.treatment.req, date: '2026-11-19' }, /^date$/],
  ['table: date missing', 'firefly-beach-kitchen', { ...CASES.table.req, date: '' }, /^date$/],
  ['experience: date in the past', 'blue-hole-and-falls', { ...CASES.experience.req, date: '2026-11-01' }, /^date$/],
  ['name missing', 'sunrise-sound-bath', { ...CASES.treatment.req, name: '' }, /^name$/],
  ['name only spaces', 'sunrise-sound-bath', { ...CASES.treatment.req, name: '   ' }, /^name$/],
  ['email missing', 'sunrise-sound-bath', { ...CASES.treatment.req, email: '' }, /^email$/],
  ['email malformed', 'sunrise-sound-bath', { ...CASES.treatment.req, email: 'ada.example.com' }, /^email$/],
  ['phone missing', 'sunrise-sound-bath', { ...CASES.treatment.req, phone: '' }, /^phone$/],
]
for (const [label, id, req, field] of RULES) {
  test(`validation: ${label}`, async () => {
    const p = await open()
    await reserve(p, id)
    const r = await runFlow(p, req)
    expect(!r.ref, `request went through (reference ${r.ref})`)
    const hit = r.errors.find((e) => field.test(e.field))
    expect(hit, `expected a visible error-${field.source.replace(/[\^$()]/g, '')}; got ${JSON.stringify(r.errors)} ${r.stuck || ''}`)
    const aria = await p.evaluate((f) => {
      const c = document.querySelector(`[data-testid="${f}"]`)
      const e = document.querySelector(`[data-testid="error-${f}"]`)
      return c && e ? { invalid: c.getAttribute('aria-invalid'), described: (c.getAttribute('aria-describedby') || '').split(/\s+/).includes(e.id) && !!e.id } : null
    }, hit.field)
    if (aria) warn(aria.invalid === 'true' && aria.described, `error-${hit.field}: control lacks aria-invalid="true" and aria-describedby pointing at the message`)
    expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
  })
}

// The guests control must never offer more than the room is listed for, and a link that asks for more must not be
// clamped silently: the select is left empty, the page names the limit (and the rooms that do fit), and Continue refuses.
test('validation: too many guests for the room (Driftwood 2, Mango Walk 6, Blue Mahoe 9)', async () => {
  for (const [id, n] of [['driftwood-studio', 2], ['mango-walk-villa', 6], ['blue-mahoe-house', 9]]) {
    const p = await open()
    const limit = byId[id].guests
    await reserve(p, null, `?item=${id}&arrive=2026-12-01&depart=2026-12-04&guests=${n}`)
    const g = await vis(p, 'guests')
    expect(g, `${id}: no visible guests control`)
    const offered = await g.evaluate((s) => [...s.options].filter((o) => o.value && !o.disabled).map((o) => Number(o.value)))
    expect(Math.max(...offered) === limit, `${id}: guests control offers up to ${Math.max(...offered)}, the room is listed for ${limit}`)
    expect((await g.inputValue()) === '', `${id}: guests=${n} in the link was clamped to "${await g.inputValue()}" instead of left empty`)
    const t = await bodyText(p)
    expect(new RegExp(`up to ${limit} guests?\\b`).test(t), `${id}: the page does not say the room is listed for up to ${limit}`)
    for (const s of ITEMS.filter((x) => x.kind === 'stay' && x.guests >= n)) {
      expect(await p.locator(`a[href*="item=${s.id}"][href*="guests=${n}"][href*="arrive=2026-12-01"]`).count(), `${id}: no link to ${s.name}, which fits ${n}, keeping the dates`)
    }
    if (!ITEMS.some((x) => x.kind === 'stay' && x.guests >= n)) expect(/stay@azurehaven\.example/.test(t), `${id}: ${n} guests fits no room and no email route is given`)
    const { guests, ...rest } = CASES.stay.req
    const r = await runFlow(p, rest)
    expect(!r.ref, `${id} with ${n} guests went through (reference ${r.ref})`)
    expect(r.errors.some((e) => e.field === 'guests'), `${id} with ${n} guests: Continue showed no error-guests (errors ${JSON.stringify(r.errors)})`)
    expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
  }
})

test('validation: fixing an error clears it and the request completes', async () => {
  const p = await open()
  await reserve(p, 'sunrise-sound-bath')
  const r1 = await runFlow(p, { ...CASES.treatment.req, email: 'nope' })
  expect(r1.errors.some((e) => e.field === 'email'), `no error-email for "nope": ${JSON.stringify(r1.errors)}`)
  const r2 = await runFlow(p, { ...CASES.treatment.req })
  expect(r2.ref, `still no reference after fixing the email; errors ${JSON.stringify(r2.errors)}`)
  expect(!(await vis(p, 'error-email')), 'error-email still visible after the fix')
})

test('Back button keeps what was entered', async () => {
  const p = await open()
  await reserve(p)
  await choose(p, 'stay', 'sea-grape-suite')
  const req = { ...CASES.stay.req, guests: 2 }
  // advance until the name field shows, fill it, then go back and forward again
  for (let i = 0; i < 6 && !(await vis(p, 'name')); i++) {
    for (const f of FIELDS) if (f in req && !['name', 'email', 'phone'].includes(f)) await setField(p, f, req[f])
    const n = await vis(p, 'next'); expect(n, 'no next button before the details step'); await n.click(); await p.waitForTimeout(120)
    expect(!(await visibleErrors(p)).length, `unexpected errors: ${JSON.stringify(await visibleErrors(p))}`)
  }
  expect(await vis(p, 'name'), 'never reached the name field')
  await setField(p, 'name', 'Back Tester')
  let back = await vis(p, 'back'); expect(back, 'no visible back button on the details step'); await back.click(); await p.waitForTimeout(120)
  const arrive = await vis(p, 'arrive')
  if (arrive) expect((await arrive.inputValue()) === '2026-12-01', `after Back, arrival is "${await arrive.inputValue()}", expected 2026-12-01`)
  for (let i = 0; i < 6 && (back = await vis(p, 'back')); i++) { await back.click(); await p.waitForTimeout(120) }
  expect(await isSelected(p, 'kind-stay') !== false, 'after Back to the start, kind-stay is no longer selected')
  expect(await isSelected(p, 'item-sea-grape-suite') !== false, 'after Back to the start, Sea Grape Suite is no longer selected')
  for (let i = 0; i < 6 && !(await vis(p, 'name')); i++) { const n = await vis(p, 'next'); if (!n) break; await n.click(); await p.waitForTimeout(120) }
  const name = await vis(p, 'name')
  expect(name && (await name.inputValue()) === 'Back Tester', 'name typed before going Back was lost')
  const r = await runFlow(p, req)
  expect(r.ref, `no reference after Back and forward; errors ${JSON.stringify(r.errors)}`)
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('browser history Back and refresh: no crash, no duplicate record', async () => {
  const p = await open()
  await reserve(p, 'sea-grape-suite')
  const req = { ...CASES.stay.req, guests: 2 }
  // refresh in the middle of the flow
  const n = await vis(p, 'next'); if (n) { await setField(p, 'arrive', req.arrive); await setField(p, 'depart', req.depart); await n.click() }
  await p.reload()
  expect(await isSelected(p, 'kind-stay') !== false, 'after refresh, the deep-linked kind is lost')
  const r = await runFlow(p, req)
  expect(r.ref, `no reference after a mid-flow refresh; errors ${JSON.stringify(r.errors)} ${r.stuck || ''}`)
  await p.reload()
  await p.goBack().catch(() => {})
  await p.goForward().catch(() => {})
  const recs = await records(p)
  expect(recs.length === 1, `after refresh and history navigation my-stays has ${recs.length} records, expected 1`)
  expect(recs[0].includes(r.ref), 'record does not carry the reference')
  await p.goBack()
  expect((await p.locator('h1').count()) === 1, 'history Back from my-stays to reserve broke the page')
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('phone width 360px: every step fits, targets at least 24px, flow completes', async () => {
  const p = await open({ viewport: { width: 360, height: 740 }, mobile: true })
  await reserve(p)
  await noOverflow(p, 'reserve step 1')
  await choose(p, 'package', 'the-solstice-wellness-package')
  const r = await runFlow(p, { ...CASES.package.req, arrive: '2026-12-26', depart: '2026-12-31' }, {
    onStep: async (pp, i) => { await noOverflow(pp, `reserve step ${i + 1}`); await targetsOk(pp, `reserve step ${i + 1}`) },
  })
  expect(r.ref, `no reference at 360px; errors ${JSON.stringify(r.errors)}`)
  await noOverflow(p, 'confirmation')
  expect(r.total && r.total.includes(J(2950)), `Solstice total "${r.total}" lacks ${J(2950)}`)
  await records(p)
  // The my-stays overflow is a listed known failure, so its Fail is held and rethrown last. The touch targets and
  // the page-error check still run first: a new undersized button or page error fails the test even with the waiver.
  let heldOverflow = null
  try { await noOverflow(p, 'my-stays') } catch (e) { if (!(e instanceof Fail)) throw e; heldOverflow = e }
  await targetsOk(p, 'my-stays')
  expect(!p.errors.length, `my-stays page errors: ${p.errors.join(' | ')}`)
  if (heldOverflow) throw heldOverflow
})

test('review: saving without ticking the acknowledgement is refused', async () => {
  const p = await open()
  await reserve(p, 'sea-grape-suite')
  const r = await runFlow(p, { ...CASES.stay.req, guests: 2 }, { ack: false, max: 6 })
  expect(await vis(p, 'ack'), 'no visible acknowledgement tick box (data-testid="ack") on the review step (spec section 4)')
  expect(!r.ref, `saved (reference ${r.ref}) without the acknowledgement ticked`)
  const t = await bodyText(p)
  expect(/tick the box|acknowledg|confirm you understand/i.test(t), 'no message asks the guest to tick the acknowledgement')
  const recs = await records(p)
  expect(recs.length === 0, `${recs.length} record(s) stored without the acknowledgement`)
})

test('browser Back during the flow returns to the previous step with data intact', async () => {
  const p = await open()
  await reserve(p, 'sea-grape-suite')
  const req = { ...CASES.stay.req, guests: 2 }
  for (let i = 0; i < 6 && !(await vis(p, 'name')); i++) {
    for (const f of ['arrive', 'depart', 'guests', 'transfer']) await setField(p, f, req[f])
    const n = await vis(p, 'next'); expect(n, 'no next button before the details step'); await n.click(); await p.waitForTimeout(120)
  }
  expect(await vis(p, 'name'), 'never reached the details step')
  await setField(p, 'name', 'History Tester')
  await p.goBack()
  await p.waitForTimeout(200)
  const onReserve = /reserve\.html/.test(p.url())
  expect(onReserve, `browser Back left the reserve page (now ${p.url()}); spec section 13 keeps the step in the hash`)
  const arrive = await vis(p, 'arrive')
  expect(arrive, `after browser Back the previous step (with arrival) is not shown (url ${p.url()})`)
  expect((await arrive.inputValue()) === req.arrive, `after browser Back arrival is "${await arrive.inputValue()}", expected ${req.arrive}`)
  await p.goForward()
  await p.waitForTimeout(200)
  const name = await vis(p, 'name')
  warn(name && (await name.inputValue()) === 'History Tester', 'after browser Forward the typed name is gone')
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

// ---- attacks: injection, refresh, double submit, totals, season edges, wording ----
const PWN = '<img src=x onerror="window.__pwned=1">'
async function notInjected(p, where) {
  expect(!(await p.locator('img[src="x"]').count()) && !(await p.evaluate(() => window.__pwned)), `${where}: text was injected as HTML`)
}
// Words that would claim a booking exists or that something reached the Haven. "to be confirmed" and
// "Nothing has been sent" are honest and allowed.
function honestWording(text, where) {
  const t = text.replace(/to be confirmed|not (yet )?confirmed|confirm you understand|nothing has been sent|has not been sent|not sent|until the front desk agrees/gi, '')
  const bad = t.match(/\b(booked|booking (is )?confirmed|reservation (is )?confirmed|is confirmed|confirmed|has been sent|we have received|we've received|cancelled|canceled|best rate)\b/i)
  expect(!bad, `${where}: misleading wording "${bad && bad[0]}"`)
}

test('attack: HTML in every link parameter and in the hash is shown as text, never run', async () => {
  const p = await open()
  const e = encodeURIComponent(PWN)
  for (const q of [`?item=sea-grape-suite&arrive=${e}&depart=${e}&guests=${e}`, `?kind=${e}`, `?item=sunrise-sound-bath&date=${e}&guests=${e}`,
    `?item=sea-grape-suite#saved-${e}`, `?item=sea-grape-suite#saved-%E0%A4%A`, `?item=sea-grape-suite#step-3`, `?kind=__proto__&item=toString`]) {
    await reserve(p, null, q)
    await p.waitForTimeout(100)
    await notInjected(p, `reserve.html${q}`)
    copyChecks(await bodyText(p), `reserve.html${q}`)
    expect(!(await vis(p, 'submit')), `reserve.html${q}: a link jumped straight to the review step with nothing filled in`)
  }
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('attack: a saved record carrying HTML and junk values is shown as plain text, with a total worked out again', async () => {
  const p = await open()
  await reserve(p, 'sea-grape-suite')
  const key = await p.evaluate(() => window.AH.booking.STORAGE_KEY)
  await p.evaluate(([key, pwn]) => localStorage.setItem(key, JSON.stringify([
    { ref: 'AH-XSS234', status: 'requested', createdAt: '2026-11-20T15:00:00.000Z', kind: 'stay', itemId: 'sea-grape-suite', itemName: pwn,
      arrive: '2026-12-20', depart: '2026-12-23', guests: 2, name: pwn, email: pwn, phone: pwn, notes: pwn, total: 1, quote: { total: 1 } },
    { ref: 'AH-JUNK23', status: 'requested', createdAt: { evil: 1 }, kind: '__proto__', itemId: 'constructor', itemName: { a: 1 },
      date: pwn, time: pwn, guests: { a: 1 }, name: ['x'], email: 5, phone: null, notes: { toString: 1 }, transfer: pwn, total: 'abc' },
  ])), [key, PWN])
  await p.goto(pageUrl('my-stays.html'))
  await notInjected(p, 'my-stays')
  const t = await bodyText(p)
  copyChecks(t, 'my-stays with junk records')
  expect(t.includes('<img src=x'), 'my-stays: the saved text is not shown literally')
  const rec = (await T(p, 'stay-record').filter({ hasText: 'AH-XSS234' }).first().innerText())
  expect(rec.includes(J(2040)) && !/J\$1\b/.test(rec), `my-stays: estimate not worked out from the price list (3 nights x ${J(680)} = ${J(2040)}): "${rec}"`)
  await reserve(p, null, '#saved-AH-XSS234')
  await p.waitForTimeout(100)
  await notInjected(p, 'reserve.html#saved-AH-XSS234')
  copyChecks(await bodyText(p), 'reserve confirmation from a junk record')
  await reserve(p, null, '#saved-AH-JUNK23')
  await p.waitForTimeout(100)
  await notInjected(p, 'reserve.html#saved-AH-JUNK23')
  copyChecks(await bodyText(p), 'reserve confirmation from a junk record')
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('attack: double click, Enter, then browser Back and Save again: still one record', async () => {
  const p = await open()
  await reserve(p, 'sea-grape-suite')
  const req = { ...CASES.stay.req, guests: 2 }
  for (let i = 0; i < 6 && !(await vis(p, 'submit')); i++) {
    for (const f of FIELDS) if (f in req) await setField(p, f, req[f])
    await (await vis(p, 'next')).click(); await p.waitForTimeout(120)
  }
  await extras(p)
  const s = await vis(p, 'submit')
  expect(s, 'never reached the review step')
  await s.dblclick()
  await p.keyboard.press('Enter').catch(() => {})
  expect(await waitRef(p), 'no reference after a double click')
  await p.goBack(); await p.waitForTimeout(150)
  for (let i = 0; i < 3; i++) {
    const n = await vis(p, 'next'); if (n) { await n.click(); await p.waitForTimeout(120) }
    const sb = await vis(p, 'submit')
    if (sb && (await sb.isEnabled())) { await extras(p); await sb.click(); await p.waitForTimeout(200) }
  }
  const n = await p.evaluate(() => window.AH.booking.list().length)
  expect(n === 1, `${n} records saved from one request`)
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('attack: estimates are the price list arithmetic, across the year end, and match the saved record', async () => {
  const p = await open()
  for (const [id, a, d, n, price] of [['sea-grape-suite', '2026-12-30', '2027-01-02', 3, 680], ['blue-mahoe-house', '2026-12-20', '2026-12-27', 7, 1960],
    ['mango-walk-villa', '2026-12-20', '2026-12-25', 5, 1240], ['driftwood-studio', '2027-02-27', '2027-03-01', 2, 420]]) {
    await reserve(p, id)
    const r = await runFlow(p, { ...CASES.stay.req, guests: 1, arrive: a, depart: d })
    expect(r.ref, `${id}: no reference; errors ${JSON.stringify(r.errors)}`)
    expect(r.total && r.total.includes(J(n * price)) && !/From/i.test(r.total), `${id} ${a} to ${d}: total "${r.total}", expected ${J(n * price)} (${n} x ${J(price)})`)
    const rec = (await records(p)).find((x) => x.includes(r.ref)) || ''
    expect(rec.includes(J(n * price)) && rec.includes(`${n} nights`), `${id}: my-stays does not show ${n} nights and ${J(n * price)}: "${rec}"`)
  }
  await reserve(p, 'festive-family-escape')
  const f = await runFlow(p, { ...CASES.package.req, guests: 5, arrive: '2026-12-21' })
  expect(f.ref && /From J\$4,180/.test(f.total), `Festive Family Escape for 5: total "${f.total}" should be the listed "From J$4,180", never multiplied`)
})

test('attack: package season edges (Twelve Days 3 Jan in, 4 Jan out; New Year 11 Dec out, 12 Dec in)', async () => {
  const p = await open()
  for (const [id, a, ok, msg] of [['twelve-days-of-haven', '2027-01-03', true], ['twelve-days-of-haven', '2027-01-04', false, /Sunday 3 January 2027/],
    ['new-year-on-the-terrace', '2026-12-11', false, /12 December/], ['new-year-on-the-terrace', '2026-12-12', true], ['new-year-on-the-terrace', '2027-01-04', true],
    ['new-year-on-the-terrace', '2027-01-05', false, /Monday 4 January 2027/]]) {
    await reserve(p, id)
    const r = await runFlow(p, { ...CASES.package.req, arrive: a })
    if (ok) expect(r.ref, `${id} arriving ${a} should be accepted; errors ${JSON.stringify(r.errors)}`)
    else {
      expect(!r.ref, `${id} arriving ${a} should be refused`)
      const e = r.errors.find((x) => x.field === 'arrive')
      expect(e && msg.test(e.text), `${id} arriving ${a}: error-arrive "${e && e.text}" should match ${msg}`)
    }
  }
})

test('staying question: unanswered is refused; a day guest cannot take today in holiday season, a staying guest can', async () => {
  const p = await open({ now: '2026-12-16T15:00:00Z' }) // 10:00 Wed 16 Dec in Jamaica, inside 12 Dec to 6 Jan
  await reserve(p, 'blue-mountain-coffee-scrub')
  let r = await runFlow(p, { ...CASES.treatment.req, date: '2026-12-17', time: '11:00' }, { staying: null })
  expect(!r.ref && r.errors.some((e) => e.field === 'staying' && /staying at the Haven/.test(e.text)), `unanswered staying question: ${JSON.stringify(r.errors)}`)
  await reserve(p, 'blue-mountain-coffee-scrub')
  r = await runFlow(p, { ...CASES.treatment.req, date: '2026-12-16', time: '11:00' }, { staying: 'no' })
  const e = r.errors.find((x) => x.field === 'date')
  expect(!r.ref && e && /day ahead/.test(e.text) && /Thursday 17 December 2026/.test(e.text), `day guest today in season: ${JSON.stringify(r.errors)}`)
  await reserve(p, 'blue-mountain-coffee-scrub')
  r = await runFlow(p, { ...CASES.treatment.req, date: '2026-12-16', time: '11:00' }, { staying: 'yes' })
  expect(r.ref, `staying guest today: ${JSON.stringify(r.errors)}`)
  await reserve(p, 'blue-mountain-coffee-scrub')
  await setField(p, 'date', '2026-12-16'); await extras(p, { ack: false })
  const first = await (await vis(p, 'time')).evaluate((s) => [...s.options].find((o) => o.value)?.value)
  expect(first === '10:15', `first start offered today at 10:00 should be 10:15, got ${first}`)
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('wording: no step, confirmation or list claims a booking, a confirmation or a cancellation', async () => {
  const p = await open()
  await reserve(p)
  honestWording(await bodyText(p), 'reserve step 0')
  await reserve(p, 'the-cascade')
  const r = await runFlow(p, CASES.table.req, { onStep: async (pp, i) => honestWording(await bodyText(pp), `reserve step ${i + 1}`) })
  expect(r.ref, `no reference; ${JSON.stringify(r.errors)}`)
  honestWording(await bodyText(p), 'confirmation')
  await p.goto(pageUrl('my-stays.html'))
  honestWording(await bodyText(p), 'my-stays')
  await T(p, 'withdraw').first().click()
  honestWording(await p.locator('dialog[open]').innerText(), 'withdraw dialog')
  await confirmWithdraw(p)
  honestWording(await bodyText(p), 'my-stays after withdrawing')
})

// ---- keyboard only ----
async function tabTo(p, id, max = 160) {
  const css = id.startsWith('[') ? id : `[data-testid="${id}"]`
  for (let i = 0; i < max; i++) {
    const hit = await p.evaluate((css) => {
      const t = [...document.querySelectorAll(css)].find((e) => e.getClientRects().length || e.tagName === 'OPTION')
      const a = document.activeElement
      if (!t || !a) return false
      const ctl = t.tagName === 'LABEL' ? t.control : t
      if (a === t || a === ctl) return true
      if (t.tagName === 'OPTION' && a === t.closest('select')) return true
      if (ctl && ctl.type === 'radio' && a.type === 'radio' && a.name === ctl.name) return true
      return t.contains(a) && a !== document.body
    }, css)
    if (hit) return true
    await p.keyboard.press('Tab')
  }
  return false
}
async function kbAct(p, id, value) {
  expect(await tabTo(p, id), `keyboard: Tab never reaches ${id}`)
  const t = (id.startsWith('[') ? p.locator(id) : T(p, id)).first()
  const i = await info(t)
  const isRadio = i.type === 'radio' || i.ctlType === 'radio'
  if (i.tag === 'OPTION' || i.tag === 'SELECT') {
    const sel = i.tag === 'OPTION' ? p.locator('select', { has: t }).first() : t
    const want = i.tag === 'OPTION' ? i.value : await resolveOption(sel, id, value)
    expect(want !== null, `keyboard: ${id} offers no option for "${value}"`)
    for (const key of ['ArrowDown', 'ArrowUp']) {
      for (let k = 0; k < 40 && (await sel.inputValue()) !== want; k++) await p.keyboard.press(key)
    }
    expect((await sel.inputValue()) === want, `keyboard: could not pick "${want}" in ${id} with arrow keys`)
  } else if (isRadio) {
    for (let k = 0; k < 12 && !(await info(t)).selected; k++) await p.keyboard.press(k === 0 ? 'Space' : 'ArrowRight')
    expect((await info(t)).selected, `keyboard: arrow keys never select ${id}`)
  } else if (i.type === 'checkbox' || i.ctlType === 'checkbox') {
    if ((await info(t)).selected !== !!value) await p.keyboard.press('Space')
  } else if (i.tag === 'BUTTON' || i.tag === 'A' || i.type === 'submit' || i.type === 'button') {
    await p.keyboard.press('Enter')
  } else if (i.type === 'date') {
    const [y, m, d] = String(value).split('-')
    await p.keyboard.type(`${m}${d}${y}`)
    expect((await t.inputValue()) === value, `keyboard: typing into date ${id} gave "${await t.inputValue()}", expected ${value}`)
  } else if (i.type === 'time') {
    const [h, mi] = String(value).split(':').map(Number)
    await p.keyboard.type(`${String(((h + 11) % 12) + 1).padStart(2, '0')}${String(mi).padStart(2, '0')}${h < 12 ? 'A' : 'P'}`)
  } else if (i.tag === 'INPUT' || i.tag === 'TEXTAREA') {
    await p.keyboard.press('Control+A')
    await p.keyboard.type(String(value))
  } else {
    await p.keyboard.press(isRadio ? 'Space' : 'Enter')
  }
}
test('keyboard only: a treatment from step 1 to a reference, then withdraw it', async () => {
  const p = await open()
  await reserve(p)
  await kbAct(p, 'kind-treatment')
  await kbAct(p, 'item-salt-and-cedar-ritual')
  const req = { date: '2026-12-05', time: '15:00', guests: 2, ...PERSON }
  let ref = null
  for (let s = 0; s < 8 && !ref; s++) {
    for (const f of FIELDS) if (f in req && (await vis(p, f))) await kbAct(p, f, req[f])
    for (const id of ['staying-yes', 'ack']) {
      const l = await vis(p, id)
      if (l && !(await l.isChecked())) await kbAct(p, id, true)
    }
    const focusVisible = await p.evaluate(() => { const a = document.activeElement; const cs = a && getComputedStyle(a); return !!a && a !== document.body && (cs.outlineStyle !== 'none' || cs.boxShadow !== 'none') })
    warn(focusVisible, 'keyboard: focused control shows no outline or box-shadow (visible focus may come with the design wave)')
    if (await vis(p, 'submit')) { await kbAct(p, 'submit'); if (await waitRef(p)) ref = await refText(p) }
    else { expect(await vis(p, 'next'), 'keyboard: no next or submit visible'); await kbAct(p, 'next'); await p.waitForTimeout(120) }
    const errs = await visibleErrors(p)
    expect(!errs.length, `keyboard: errors ${JSON.stringify(errs)}`)
    const onBody = await p.evaluate(() => document.activeElement === document.body || !document.activeElement)
    warn(!onBody || ref, `keyboard: after step ${s + 1} focus fell back to <body> instead of the new step`)
  }
  expect(ref, 'keyboard: no reference')
  await p.goto(pageUrl('my-stays.html'))
  expect(await T(p, 'stay-record').count() === 1, 'keyboard: my-stays has no record')
  await kbAct(p, 'withdraw')
  await confirmWithdrawByKeyboard(p)
  await p.reload()
  expect(await withdrawn(p, ref), 'keyboard: withdrawing with Enter did not withdraw the request')
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

// A confirmation step may be window.confirm (auto-accepted) or an in-page <dialog>; handle both.
async function confirmWithdraw(p) {
  await p.waitForTimeout(150)
  const btn = p.locator('dialog[open] button, [role=dialog]:visible button, [role=alertdialog]:visible button').filter({ hasText: /withdraw|remove|cancel (this |the )?request|^\s*yes|confirm/i }).filter({ hasNotText: /^\s*(cancel|keep[^]*)\s*$/i })
  if (await btn.count()) await btn.first().click()
  await p.waitForTimeout(150)
}
async function confirmWithdrawByKeyboard(p) {
  await p.waitForTimeout(150)
  const btn = p.locator('dialog[open] button, [role=dialog]:visible button, [role=alertdialog]:visible button').filter({ hasText: /withdraw|remove|cancel (this |the )?request|^\s*yes|confirm/i }).filter({ hasNotText: /^\s*(cancel|keep[^]*)\s*$/i })
  if (await btn.count()) {
    for (let i = 0; i < 20 && !(await btn.first().evaluate((b) => b === document.activeElement)); i++) await p.keyboard.press('Tab')
    expect(await btn.first().evaluate((b) => b === document.activeElement), 'keyboard: confirmation button in the dialog is not reachable with Tab')
    await p.keyboard.press('Enter')
  }
  await p.waitForTimeout(150)
}
async function withdrawn(p, ref) {
  const recs = T(p, 'stay-record')
  const n = await recs.count()
  for (let i = 0; i < n; i++) {
    const r = recs.nth(i)
    const t = await r.innerText()
    if (!t.includes(ref)) continue
    const stillWithdrawable = await r.locator('[data-testid="withdraw"]').filter({ visible: true }).count()
    return /withdrawn|cancelled|canceled/i.test(t) && !stillWithdrawable
  }
  return true // the record is gone entirely
}

test('my-stays: the record carries the request, withdraw it, and it stays withdrawn', async () => {
  const p = await open()
  await reserve(p, 'mango-walk-villa')
  const r = await runFlow(p, { ...CASES.stay.req, arrive: '2026-12-10', depart: '2026-12-12', guests: 4 })
  expect(r.ref, `no reference; errors ${JSON.stringify(r.errors)}`)
  expect(r.total && r.total.includes(J(1240 * 2)), `Mango Walk 2 nights total "${r.total}" lacks ${J(2480)}`)
  const recs = await records(p)
  expect(recs.length === 1, `expected 1 record, got ${recs.length}`)
  for (const s of [r.ref, 'Mango Walk Villa']) expect(recs[0].includes(s), `record lacks "${s}": "${recs[0]}"`)
  expect(hasDate(recs[0], '2026-12-10'), `record lacks arrival 10 December: "${recs[0]}"`)
  warn(hasDate(recs[0], '2026-12-12'), `record lacks departure 12 December: "${recs[0]}"`)
  warn(/\b4 guests\b/.test(recs[0]), `record does not say "4 guests": "${recs[0]}"`)
  const t = await bodyText(p)
  warn(/this browser/i.test(t), 'my-stays does not say records live only in this browser')
  copyChecks(t, 'my-stays')
  const w = T(p, 'stay-record').first().locator('[data-testid="withdraw"]')
  expect(await w.count(), 'record has no data-testid="withdraw" control')
  await w.first().click()
  await confirmWithdraw(p)
  expect(await withdrawn(p, r.ref), 'after withdraw the record is neither removed nor marked withdrawn/cancelled')
  await p.reload()
  expect(await withdrawn(p, r.ref), 'withdrawal did not survive a reload')
  expect(!p.errors.length, `page errors: ${p.errors.join(' | ')}`)
})

test('my-stays: two requests are listed separately; withdrawing one leaves the other', async () => {
  const p = await open()
  const refs = []
  for (const [id, req] of [['sea-grape-suite', { ...CASES.stay.req, guests: 2 }], ['the-cascade', CASES.table.req]]) {
    await reserve(p, id)
    const r = await runFlow(p, req)
    expect(r.ref, `${id}: no reference; errors ${JSON.stringify(r.errors)}`)
    refs.push(r.ref)
  }
  expect(refs[0] !== refs[1], `two requests got the same reference ${refs[0]}`)
  const recs = await records(p)
  expect(recs.length === 2, `expected 2 records, got ${recs.length}`)
  const target = T(p, 'stay-record').filter({ hasText: refs[0] }).first()
  await target.locator('[data-testid="withdraw"]').first().click()
  await confirmWithdraw(p)
  await p.reload()
  expect(await withdrawn(p, refs[0]), 'first request not withdrawn')
  const other = T(p, 'stay-record').filter({ hasText: refs[1] })
  expect(await other.count() === 1, 'second request disappeared')
  expect(!/withdrawn|cancelled|canceled/i.test(await other.first().innerText()), 'second request was withdrawn too')
})

test('time zone Pacific/Kiritimati (a day ahead): Jamaica "today" is still bookable, dates do not shift', async () => {
  const p = await open({ tz: 'Pacific/Kiritimati', now: KIRI })
  expect(await p.evaluate(() => new Date().getDate()) === 21, 'test setup: browser clock is not 21 Nov local')
  await reserve(p, 'sunrise-sound-bath')
  const r = await runFlow(p, { ...CASES.treatment.req, date: '2026-11-20' })
  expect(r.ref, `20 Nov (today in Jamaica) was refused in a UTC+14 browser: ${JSON.stringify(r.errors)}`)
  await reserve(p, 'sea-grape-suite')
  const s = await runFlow(p, { ...CASES.stay.req, guests: 2, arrive: '2026-12-20', depart: '2026-12-23' })
  expect(s.ref, `stay refused: ${JSON.stringify(s.errors)}`)
  expect(s.total && s.total.includes(J(680 * 3)), `Sea Grape 3 nights total "${s.total}" lacks ${J(2040)}`)
  const recs = await records(p)
  const rec = recs.find((x) => x.includes(s.ref)) || ''
  expect(hasDate(rec, '2026-12-20'), `record shows a shifted arrival (expected 20 December): "${rec}"`)
  const tr = recs.find((x) => x.includes(r.ref)) || ''
  expect(hasDate(tr, '2026-11-20'), `treatment record shows a shifted date (expected 20 November): "${tr}"`)
  await reserve(p, 'sunrise-sound-bath')
  const min = await p.evaluate(() => document.querySelector('[data-testid="date"]')?.getAttribute('min'))
  if (min) expect(min === '2026-11-20', `date min is ${min}; Jamaica's today is 2026-11-20`)
})

test('time zone America/Los_Angeles (a day behind): yesterday in Jamaica is refused, DST does not change nights', async () => {
  const p = await open({ tz: 'America/Los_Angeles', now: LA })
  expect(await p.evaluate(() => new Date().getDate()) === 20, 'test setup: browser clock is not 20 Nov local')
  await reserve(p, 'sunrise-sound-bath')
  const r = await runFlow(p, { ...CASES.treatment.req, date: '2026-11-20' })
  expect(!r.ref, '20 Nov was accepted although it is already 21 Nov in Jamaica')
  expect(r.errors.some((e) => e.field === 'date'), `no error-date for a date past in Jamaica: ${JSON.stringify(r.errors)}`)
  await reserve(p, 'driftwood-studio')
  const s = await runFlow(p, { ...CASES.stay.req, arrive: '2027-03-13', depart: '2027-03-15' })
  expect(s.ref, `stay across the US DST change refused: ${JSON.stringify(s.errors)}`)
  expect(s.total && s.total.includes(J(840)), `2 nights across DST: total "${s.total}" lacks ${J(840)}`)
  const rec = (await records(p)).find((x) => x.includes(s.ref)) || ''
  expect(hasDate(rec, '2027-03-13'), `record shows a shifted arrival (expected 13 March): "${rec}"`)
})

test('storage blocked: no crash, no fake reference, details kept, my-stays explains', async () => {
  const p = await open({ blockStorage: true })
  expect(await p.evaluate(() => { try { window.localStorage; return false } catch { return true } }) || true, 'setup')
  await reserve(p, 'sea-grape-suite')
  const r = await runFlow(p, { ...CASES.stay.req, guests: 2 }, { max: 6 })
  expect(!p.errors.length, `uncaught page errors with storage blocked: ${p.errors.join(' | ')}`)
  expect(!r.ref, `a reference (${r.ref}) was shown although nothing could be saved`)
  const t0 = await bodyText(p)
  expect(/(not|n't|cannot|unable)\b[^.]{0,60}\b(sav|kept|keep|stor)/i.test(t0), 'no visible message says this browser cannot save the request')
  warn(await p.locator('a[href^="mailto:"]').filter({ visible: true }).count(), 'storage blocked: no visible mailto route to send the request instead')
  const name = await vis(p, 'name')
  if (name) expect((await name.inputValue()) === PERSON.name, 'the guest\'s name was lost after the failed save')
  await p.goto(pageUrl('my-stays.html'))
  expect(!p.errors.length, `my-stays page errors with storage blocked: ${p.errors.join(' | ')}`)
  const t = await bodyText(p)
  copyChecks(t, 'my-stays (storage blocked)')
  expect((await p.locator('h1').count()) === 1, 'my-stays lost its h1 with storage blocked')
})

test('JavaScript off: reserve and my-stays are readable, the email/phone route is shown', async () => {
  const p = await open({ js: false })
  await reserve(p, 'sea-grape-suite')
  expect((await p.locator('h1').count()) === 1, 'reserve.html without JS: not exactly one h1')
  const t = await bodyText(p)
  expect(t.trim().length > 80, 'reserve.html without JS: almost no readable text')
  expect(t.includes('stay@azurehaven.example') && t.includes('+1 (876) 000-0000'), 'reserve.html without JS: the email and phone route is not visible (spec section 12 noscript)')
  warn(/needs JavaScript|without (it|JavaScript)/i.test(t), 'reserve.html without JS: no line saying the form needs JavaScript')
  copyChecks(t, 'reserve.html without JS')
  await p.goto(pageUrl('my-stays.html'))
  expect((await p.locator('h1').count()) === 1, 'my-stays.html without JS: not exactly one h1')
})

// ============================== run ==============================
const only = args.only ? String(args.only) : null
if (args.list) { tests.forEach((t) => console.log(t.name)); await browser.close(); process.exit(0) }
console.log(`booking e2e against ${usingFixture ? 'FIXTURE ' : ''}${SITE}`)
const known = usingFixture ? [] : loadKnownFailures(KNOWN_FILE)
if (usingFixture) console.log('note: known failures (tools/qa/known-failures.json) are not applied to the fixture')
const GITHUB = process.env.GITHUB_ACTIONS === 'true'
const label = (test, check) => (check ? `${test} > ${check}` : test)
let failed = 0, passed = 0, knownCount = 0
const allWarnings = []
const ranTests = new Map() // test name -> passed?
for (const t of tests) {
  if (only && !t.name.includes(only)) continue
  warnings = []
  openContexts = []
  currentTest = t.name
  const t0 = Date.now()
  let testPassed = false
  try {
    await t.fn()
    for (const c of openContexts) {
      const p = c.pageRef
      if (p?.errors.length) throw new Fail(`uncaught page errors: ${p.errors.join(' | ')}`)
    }
    testPassed = true
    passed++
    console.log(`  ok    ${t.name} (${Date.now() - t0} ms)`)
  } catch (e) {
    const check = e instanceof Fail ? e.check ?? null : null
    const message = e instanceof Fail ? e.message : (e.stack || e).toString().split('\n').slice(0, 3).join('\n        ')
    const entry = findKnownFailure(known, { test: t.name, check })
    if (entry) {
      knownCount++
      console.log(`  KNOWN FAILURE  ${label(t.name, check)}\n        ${message}\n        reason: ${entry.reason} (listed ${entry.date})`)
    } else {
      failed++
      console.log(`  FAIL  ${t.name}\n        ${message}`)
    }
  }
  ranTests.set(t.name, testPassed)
  for (const w of warnings) { console.log(`        warn: ${w}`); allWarnings.push(`${t.name}: ${w}`) }
  for (const c of openContexts) await c.close().catch(() => {})
}
// A listed known failure that now passes must come off the list, so the list stays honest.
for (const entry of known) {
  if (!ranTests.has(entry.test)) continue
  if (!isNowPassing(entry, { testPassed: ranTests.get(entry.test), checksPassed: passedChecks })) continue
  const text = `known failure now passing — remove it from tools/qa/known-failures.json: ${label(entry.test, entry.check)}`
  console.log(`\n  NOTICE  ${text}`)
  if (GITHUB) console.log(`::warning title=Known failure now passing::${text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`)
}
await browser.close()
console.log(`\n${passed} passed, ${failed} failed, ${knownCount} known failure${knownCount === 1 ? '' : 's'}, ${allWarnings.length} warnings${usingFixture ? ' (fixture, not the real site)' : ''}`)
process.exit(failed ? 1 : 0)
