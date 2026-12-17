// Shared helpers for driving the reservation flow (reserve.html) in browser tests. Used by booking.e2e.mjs and by
// tools/qa/capture.mjs, so both fill the same fields the same way. Moved out of booking.e2e.mjs without changes to its code.
// Nothing here launches a browser or runs tests on import.
export class Fail extends Error {
  constructor(msg, check) { super(msg); this.check = check }
}
export const expect = (cond, msg) => { if (!cond) throw new Fail(msg) }

// ---------- DOM helpers ----------
export const T = (p, id) => p.locator(`[data-testid="${id}"]`)
export async function vis(p, id) {
  const l = T(p, id)
  const n = await l.count()
  for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i)
  return null
}
export const info = (loc) => loc.evaluate((el) => {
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
export async function isSelected(p, id) {
  const l = T(p, id)
  if (!(await l.count())) return null
  return (await info(l.first())).selected
}
export async function bodyText(p) { return p.evaluate(() => document.body.innerText) }
export async function visibleErrors(p) {
  return p.evaluate(() => [...document.querySelectorAll('[data-testid^="error-"]')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.textContent.trim())
    .map((e) => ({ field: e.dataset.testid.slice(6), text: e.textContent.trim() })))
}
export async function waitRef(p, ms = 4000) {
  return T(p, 'reference').first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false)
}
export async function refText(p) {
  const l = await vis(p, 'reference')
  return l ? (await l.innerText()).trim() : null
}

// Tick a radio or checkbox the way a guest would: on the control, or on its label when the design draws the label over
// it (a styled choice). Then check that the state really changed.
export async function tick(loc, on = true) {
  try { await loc.setChecked(on, { timeout: 1500 }) } catch {
    const lab = loc.page().locator(`label[for="${await loc.getAttribute('id')}"]`)
    if (await lab.count()) await lab.first().click()
  }
  expect((await loc.isChecked()) === on, `could not ${on ? 'tick' : 'untick'} ${await loc.getAttribute('data-testid')}`)
}

// Pick an item: select its kind, then the item (radio, button, label or <option>).
export async function choose(p, kind, id) {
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
export async function setField(p, field, value) {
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
export async function resolveOption(sel, field, value) {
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
export async function extras(p, { ack = true, staying = 'yes' } = {}) {
  const a = await vis(p, 'ack')
  if (a && (await a.isChecked()) !== !!ack) await tick(a, !!ack)
  if (staying) {
    const s = await vis(p, `staying-${staying}`)
    if (s && !(await s.isChecked())) await tick(s)
  }
}
export const FIELDS = ['arrive', 'depart', 'date', 'time', 'guests', 'transfer', 'name', 'email', 'phone', 'notes']

// Drive the flow: fill whatever fields are visible, press submit if shown else next, until a reference or an error.
export async function runFlow(p, req, { max = 8, onStep, ack = true, staying = 'yes' } = {}) {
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
