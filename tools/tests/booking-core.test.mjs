// Tests for site/assets/js/booking-core.js (AH.booking). Run: node --test tools/tests/booking-core.test.mjs
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { pathToFileURL, fileURLToPath } from 'node:url'
import path from 'node:path'
import data from '../../content/site-data.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
await import(pathToFileURL(path.join(ROOT, 'site/assets/js/booking-core.js')).href)
const B = globalThis.AH && globalThis.AH.booking
assert.ok(B, 'booking-core.js must define AH.booking')

// A moment that is 16 Dec 2026, mid-morning in Jamaica.
const NOW = new Date('2026-12-16T15:00:00Z')

class MemoryStorage {
  constructor() { this.map = new Map() }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null }
  setItem(k, v) { this.map.set(k, String(v)) }
  removeItem(k) { this.map.delete(k) }
  clear() { this.map.clear() }
  key(i) { return [...this.map.keys()][i] ?? null }
  get length() { return this.map.size }
}

const setStorage = (s) => {
  Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true, writable: true })
}
const blockStorage = () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { const e = new Error('The operation is insecure.'); e.name = 'SecurityError'; throw e },
  })
}
const clearStorage = () => { delete globalThis.localStorage }

const person = { name: 'Ana Brown', email: 'ana@example.com', phone: '+1 876 555 0100' }
const req = (over) => ({ ...person, transfer: false, notes: '', ...over })

describe('getItem', () => {
  test('finds items in every group and tags the kind', () => {
    assert.equal(B.getItem(data, 'sea-grape-suite').kind, 'stay')
    assert.equal(B.getItem(data, 'twelve-days-of-haven').kind, 'package')
    assert.equal(B.getItem(data, 'sunrise-sound-bath').kind, 'treatment')
    assert.equal(B.getItem(data, 'the-cascade').kind, 'table')
    assert.equal(B.getItem(data, 'yard-cooking-class').kind, 'experience')
    assert.equal(B.getItem(data, 'sea-grape-suite').price, 680)
  })
  test('unknown, empty or missing data gives null', () => {
    assert.equal(B.getItem(data, 'nope'), null)
    assert.equal(B.getItem(data, ''), null)
    assert.equal(B.getItem(null, 'sea-grape-suite'), null)
    assert.equal(B.getItem({}, 'sea-grape-suite'), null)
  })
})

describe('dates', () => {
  test('month ends', () => {
    assert.equal(B.addDays('2026-01-31', 1), '2026-02-01')
    assert.equal(B.addDays('2026-04-30', 1), '2026-05-01')
    assert.equal(B.addDays('2026-03-01', -1), '2026-02-28')
    assert.equal(B.nights('2026-01-30', '2026-02-02'), 3)
  })
  test('year ends', () => {
    assert.equal(B.addDays('2026-12-31', 1), '2027-01-01')
    assert.equal(B.addDays('2027-01-01', -1), '2026-12-31')
    assert.equal(B.nights('2026-12-30', '2027-01-02'), 3)
    assert.equal(B.addDays('2026-12-12', 25), '2027-01-06')
  })
  test('leap day', () => {
    assert.equal(B.addDays('2028-02-28', 1), '2028-02-29')
    assert.equal(B.addDays('2028-02-29', 1), '2028-03-01')
    assert.equal(B.addDays('2027-02-28', 1), '2027-03-01')
    assert.equal(B.nights('2028-02-28', '2028-03-01'), 2)
    assert.equal(B.nights('2027-02-28', '2027-03-01'), 1)
    assert.equal(B.isISODate('2028-02-29'), true)
    assert.equal(B.isISODate('2027-02-29'), false)
    assert.equal(B.isISODate('2100-02-29'), false)
    assert.equal(B.isISODate('2000-02-29'), true)
  })
  test('malformed dates are rejected, not rolled over', () => {
    for (const bad of ['2026-02-30', '2026-13-01', '2026-1-01', '26-01-01', '', null, undefined, '2026-01-01T00:00']) {
      assert.equal(B.isISODate(bad), false, String(bad))
      assert.equal(B.nights(bad, '2026-01-05'), null)
      assert.equal(B.addDays(bad, 1), null)
    }
  })
  test('nights can be zero or negative so callers can detect reversed dates', () => {
    assert.equal(B.nights('2026-12-20', '2026-12-20'), 0)
    assert.equal(B.nights('2026-12-20', '2026-12-18'), -2)
  })

  describe('in another time zone', () => {
    const saved = process.env.TZ
    afterEach(() => { if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved })

    for (const tz of ['Pacific/Kiritimati', 'Asia/Tokyo', 'Europe/London', 'America/Los_Angeles', 'Pacific/Pago_Pago']) {
      test(`today() is the Jamaica date when the browser is in ${tz}`, () => {
        process.env.TZ = tz
        // 03:00 UTC on the 17th is 22:00 on the 16th in Jamaica (UTC-5, no DST).
        assert.equal(B.today(new Date('2026-12-17T03:00:00Z')), '2026-12-16')
        assert.equal(B.today(new Date('2026-12-17T05:00:00Z')), '2026-12-17')
        assert.equal(B.today(new Date('2027-01-01T04:59:59Z')), '2026-12-31')
        assert.equal(B.today(new Date('2027-01-01T05:00:00Z')), '2027-01-01')
        // Jamaica has no daylight saving: the same offset in July.
        assert.equal(B.today(new Date('2026-07-01T04:30:00Z')), '2026-06-30')
      })
      test(`date arithmetic does not shift in ${tz} across DST changes`, () => {
        process.env.TZ = tz
        assert.equal(B.nights('2026-03-07', '2026-03-09'), 2) // US DST starts 8 Mar 2026
        assert.equal(B.nights('2026-03-28', '2026-03-30'), 2) // EU DST starts 29 Mar 2026
        assert.equal(B.addDays('2026-10-31', 2), '2026-11-02') // US DST ends 1 Nov 2026
      })
    }
    test('today() with no argument returns an ISO date', () => {
      assert.equal(B.isISODate(B.today()), true)
    })
  })
})

describe('package season (12 December to 6 January)', () => {
  test('season window is found from either side of the new year', () => {
    assert.deepEqual(B.packageSeason('2026-12-20'), { start: '2026-12-12', end: '2027-01-06' })
    assert.deepEqual(B.packageSeason('2027-01-03'), { start: '2026-12-12', end: '2027-01-06' })
    assert.equal(B.packageSeason('2026-11-30'), null)
    assert.equal(B.packageSeason('2027-01-07'), null)
    assert.equal(B.packageSeason('2026-12-11'), null)
  })
  test('fixed nights must fit wholly inside the season', () => {
    assert.equal(B.fitsPackageSeason('2026-12-12', 5), true) // first day
    assert.equal(B.fitsPackageSeason('2026-12-11', 2), false) // day before
    assert.equal(B.fitsPackageSeason('2027-01-01', 5), true) // leaves 6 Jan
    assert.equal(B.fitsPackageSeason('2027-01-02', 5), false) // would leave 7 Jan
    assert.equal(B.fitsPackageSeason('2027-01-04', 2), true)
    assert.equal(B.fitsPackageSeason('2027-01-05', 2), false)
    assert.equal(B.fitsPackageSeason('2027-01-06', 1), false) // last day is departure only
    assert.equal(B.fitsPackageSeason('2026-12-30', 3), true) // crosses the year
    assert.equal(B.fitsPackageSeason('2026-12-31', 2), true) // New Year on the Terrace
  })
  test('validate rejects a package outside the season with the published wording', () => {
    const e = B.validate(data, req({ kind: 'package', itemId: 'the-solstice-wellness-package', arrive: '2027-01-02', guests: 2 }), NOW)
    assert.match(e.arrive, /must end by 6 January\. The latest arrival is Friday 1 January 2027\./)
    const ok = B.validate(data, req({ kind: 'package', itemId: 'the-solstice-wellness-package', arrive: '2027-01-01', guests: 2 }), NOW)
    assert.deepEqual(ok, {})
  })
  test('package departure is fixed by the package nights', () => {
    const bad = B.validate(data, req({ kind: 'package', itemId: 'twelve-days-of-haven', arrive: '2026-12-20', depart: '2026-12-25', guests: 2 }), NOW)
    assert.ok(bad.depart, 'a departure that does not match the nights is an error')
    const good = B.validate(data, req({ kind: 'package', itemId: 'twelve-days-of-haven', arrive: '2026-12-20', depart: '2026-12-23', guests: 2 }), NOW)
    assert.deepEqual(good, {})
    assert.equal(B.packageDepart(B.getItem(data, 'twelve-days-of-haven'), '2026-12-30'), '2027-01-02')
  })
})

describe('validate', () => {
  test('a complete stay request is valid', () => {
    assert.deepEqual(B.validate(data, req({ kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-23', guests: 2 }), NOW), {})
  })
  test('missing item, unknown item and kind mismatch', () => {
    assert.ok(B.validate(data, req({ kind: 'stay', guests: 1 }), NOW).itemId)
    assert.ok(B.validate(data, req({ kind: 'stay', itemId: 'ghost', guests: 1 }), NOW).itemId)
    assert.ok(B.validate(data, req({ kind: 'table', itemId: 'sea-grape-suite', date: '2026-12-20', guests: 1 }), NOW).itemId)
  })
  test('kind can be inferred from the item', () => {
    assert.deepEqual(B.validate(data, req({ itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-21', guests: 2 }), NOW), {})
  })
  test('stay dates: missing, reversed, same day, past', () => {
    const base = { kind: 'stay', itemId: 'sea-grape-suite', guests: 2 }
    assert.ok(B.validate(data, req({ ...base, depart: '2026-12-21' }), NOW).arrive)
    assert.ok(B.validate(data, req({ ...base, arrive: '2026-12-21' }), NOW).depart)
    assert.match(B.validate(data, req({ ...base, arrive: '2026-12-21', depart: '2026-12-20' }), NOW).depart, /must be after arrival. The earliest is Tuesday 22 December 2026/)
    assert.ok(B.validate(data, req({ ...base, arrive: '2026-12-21', depart: '2026-12-21' }), NOW).depart)
    assert.match(B.validate(data, req({ ...base, arrive: '2026-12-15', depart: '2026-12-18' }), NOW).arrive, /passed/)
    assert.ok(B.validate(data, req({ ...base, arrive: '2026-02-30', depart: '2026-12-18' }), NOW).arrive)
  })
  test('today in Jamaica is allowed even when it is already tomorrow in UTC', () => {
    const lateEvening = new Date('2026-12-17T03:00:00Z') // 16 Dec, 22:00 in Jamaica
    const e = B.validate(data, req({ kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-16', depart: '2026-12-17', guests: 2 }), lateEvening)
    assert.deepEqual(e, {})
  })
  test('guest limits per stay (1, 2, 5, 8)', () => {
    const cases = [['driftwood-studio', 1], ['sea-grape-suite', 2], ['mango-walk-villa', 5], ['blue-mahoe-house', 8]]
    for (const [id, max] of cases) {
      const r = (g) => B.validate(data, req({ kind: 'stay', itemId: id, arrive: '2026-12-20', depart: '2026-12-22', guests: g }), NOW)
      assert.deepEqual(r(max), {}, `${id} takes ${max}`)
      assert.deepEqual(r(1), {}, `${id} takes 1`)
      const over = r(max + 1).guests
      assert.ok(over, `${id} refuses ${max + 1}`)
      assert.ok(over.includes(B.getItem(data, id).name), 'message names the room')
      assert.ok(over.includes(max === 1 ? '1 guest' : `${max} guests`) || over.includes(String(max)))
      assert.ok(r(0).guests, 'zero guests refused')
      assert.ok(r(1.5).guests, 'fractions refused')
      assert.ok(r('two').guests, 'non-numbers refused')
    }
    assert.ok(B.maxGuests(B.getItem(data, 'driftwood-studio')) === 1)
  })
  test('guests given as a numeric string are accepted', () => {
    assert.deepEqual(B.validate(data, req({ kind: 'stay', itemId: 'mango-walk-villa', arrive: '2026-12-20', depart: '2026-12-22', guests: '5' }), NOW), {})
  })
  test('packages for two take at most two; the family villa package follows the family villa', () => {
    const p = (id, g) => B.validate(data, req({ kind: 'package', itemId: id, arrive: '2026-12-20', guests: g }), NOW)
    assert.deepEqual(p('twelve-days-of-haven', 2), {})
    assert.ok(p('twelve-days-of-haven', 3).guests)
    assert.deepEqual(p('festive-family-escape', 5), {})
    assert.ok(p('festive-family-escape', 6).guests)
  })
  test('treatment last start so it ends by 8 pm, and not before 8 am', () => {
    const t = (id, time) => B.validate(data, req({ kind: 'treatment', itemId: id, date: '2026-12-20', time, guests: 1 }), NOW)
    // Salt & Cedar Ritual is 90 minutes: last start 6:30 pm.
    assert.equal(B.lastStart(B.getItem(data, 'salt-and-cedar-ritual'), data), '18:30')
    assert.deepEqual(t('salt-and-cedar-ritual', '18:30'), {})
    assert.match(t('salt-and-cedar-ritual', '18:31').time, /6:30\spm/)
    // Sunrise Sound Bath is 45 minutes: last start 7:15 pm.
    assert.equal(B.lastStart(B.getItem(data, 'sunrise-sound-bath'), data), '19:15')
    assert.deepEqual(t('sunrise-sound-bath', '19:15'), {})
    assert.ok(t('sunrise-sound-bath', '19:16').time)
    // Bamboo Deep Tissue is 75 minutes: last start 6:45 pm.
    assert.equal(B.lastStart(B.getItem(data, 'bamboo-deep-tissue'), data), '18:45')
    assert.deepEqual(t('bamboo-deep-tissue', '08:00'), {})
    assert.match(t('bamboo-deep-tissue', '07:59').time, /8:00\sam/)
    assert.ok(t('bamboo-deep-tissue', '').time, 'a treatment needs a time')
    assert.ok(t('bamboo-deep-tissue', '25:00').time)
    assert.ok(t('bamboo-deep-tissue', '9am').time)
  })
  test('couples\' massage is for two', () => {
    const c = (g) => B.validate(data, req({ kind: 'treatment', itemId: 'twilight-couples-massage', date: '2026-12-20', time: '17:00', guests: g }), NOW)
    assert.deepEqual(c(2), {})
    assert.ok(c(1).guests)
    assert.ok(c(3).guests)
  })
  test('The Cascade takes tables from 6 pm until 10:30 pm', () => {
    const c = (time) => B.validate(data, req({ kind: 'table', itemId: 'the-cascade', date: '2026-12-20', time, guests: 4 }), NOW)
    assert.deepEqual(c('18:00'), {})
    assert.deepEqual(c('22:00'), {})
    assert.match(c('17:59').time, /6:00\spm/)
    assert.match(c('22:30').time, /10:30\spm/)
    assert.ok(c('23:00').time)
    assert.ok(c('').time, 'The Cascade needs a time')
  })
  test('outlets without published hours accept any time, or none, as a preferred time', () => {
    for (const id of ['firefly-beach-kitchen', 'sorrel-and-sea-moss']) {
      for (const time of ['07:00', '13:00', '21:45', '', undefined]) {
        assert.deepEqual(B.validate(data, req({ kind: 'table', itemId: id, date: '2026-12-20', time, guests: 3 }), NOW), {}, `${id} ${time}`)
      }
      assert.ok(B.validate(data, req({ kind: 'table', itemId: id, date: '2026-12-20', time: '99:99', guests: 3 }), NOW).time)
      const q = B.quote(data, { kind: 'table', itemId: id, date: '2026-12-20', time: '13:00', guests: 3 })
      assert.ok(q.notes.some((n) => /preferred time/i.test(n)), 'quote says the time is a preferred time')
    }
  })
  test('table, treatment and experience need a date that has not passed', () => {
    assert.ok(B.validate(data, req({ kind: 'experience', itemId: 'sunrise-catamaran', guests: 2 }), NOW).date)
    assert.ok(B.validate(data, req({ kind: 'experience', itemId: 'sunrise-catamaran', date: '2026-12-15', guests: 2 }), NOW).date)
    assert.deepEqual(B.validate(data, req({ kind: 'experience', itemId: 'sunrise-catamaran', date: '2026-12-16', guests: 2 }), NOW), {})
  })
  test('contact details', () => {
    const base = { kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-21', guests: 2 }
    assert.ok(B.validate(data, { ...base, name: ' ', email: 'a@b.co', phone: '+1 876 555 0100' }, NOW).name)
    assert.ok(B.validate(data, { ...base, name: 'A', email: 'not-an-email', phone: '+1 876 555 0100' }, NOW).email)
    assert.ok(B.validate(data, { ...base, name: 'A', email: 'a@b.co', phone: '12' }, NOW).phone)
    assert.ok(B.validate(data, { ...base, name: 'A', email: 'a@b.co', phone: 'call me' }, NOW).phone)
  })
  test('null or empty request does not throw', () => {
    assert.ok(B.validate(data, null, NOW).itemId)
    assert.ok(B.validate(data, {}, NOW).itemId)
  })
})

describe('quote', () => {
  const sum = (q) => q.lines.reduce((a, l) => a + l.amount, 0)
  test('stay: price per night times nights', () => {
    const q = B.quote(data, { kind: 'stay', itemId: 'mango-walk-villa', arrive: '2026-12-30', depart: '2027-01-02', guests: 4 })
    assert.equal(q.currency, 'USD')
    assert.equal(q.total, 3 * 1240)
    assert.equal(sum(q), q.total)
    assert.match(q.lines[0].label, /3 nights/)
    assert.match(q.lines[0].label, /US\$1,240/)
    assert.ok(!/(?<!\bUS)\$/.test(JSON.stringify(q)), 'no bare $ anywhere')
    assert.ok(!/jmd|\bj\$|jamaican dollar/i.test(JSON.stringify(q)), 'the old currency is gone')
    assert.ok(q.notes.some((n) => n.includes('Prices are in US dollars (USD).')))
  })
  test('stay of one night says "1 night"', () => {
    const q = B.quote(data, { kind: 'stay', itemId: 'driftwood-studio', arrive: '2028-02-28', depart: '2028-02-29', guests: 1 })
    assert.equal(q.total, 420)
    assert.match(q.lines[0].label, /1 night\b/)
  })
  test('package: one total, not per night, not per guest, labelled an estimate', () => {
    const q = B.quote(data, { kind: 'package', itemId: 'twelve-days-of-haven', arrive: '2026-12-20', guests: 2 })
    assert.equal(q.total, 2140)
    assert.equal(q.lines.length, 1)
    assert.match(q.lines[0].label, /Twelve Days of Haven, 3 nights/)
    assert.match(q.lines[0].label, /estimate/i)
    assert.equal(q.estimate, true)
    assert.ok(q.notes.some((n) => /estimate/i.test(n) && /from/i.test(n)))
    const fam = B.quote(data, { kind: 'package', itemId: 'festive-family-escape', arrive: '2026-12-20', guests: 5 })
    assert.equal(fam.total, 4180)
  })
  test('treatment: per guest where the data says per guest', () => {
    assert.equal(B.getItem(data, 'sunrise-sound-bath').priceUnit, 'per guest')
    const q = B.quote(data, { kind: 'treatment', itemId: 'sunrise-sound-bath', date: '2026-12-20', time: '10:00', guests: 3 })
    assert.equal(q.total, 3 * 90)
    assert.match(q.lines[0].label, /3 guests/)
    assert.match(q.lines[0].label, /US\$90 per guest/)
    const one = B.quote(data, { kind: 'treatment', itemId: 'sunrise-sound-bath', date: '2026-12-20', time: '10:00', guests: 1 })
    assert.match(one.lines[0].label, /1 guest\b/)
    assert.doesNotMatch(one.lines[0].label, /1 guests/)
  })
  test('couples\' massage for two is priced once', () => {
    const q = B.quote(data, { kind: 'treatment', itemId: 'twilight-couples-massage', date: '2026-12-20', time: '17:00', guests: 2 })
    assert.equal(q.total, 340)
    assert.equal(q.totalNote, 'price per couple or per person to be confirmed', 'the unknown unit is said to guests, not the internal note')
    assert.doesNotMatch(JSON.stringify(q), /Original|internalPriceNote|does not say/, 'no internal wording reaches a guest')
  })
  test('couples\' massage follows the data if the data says per guest', () => {
    const d2 = structuredClone(data)
    d2.treatments.find((t) => t.id === 'twilight-couples-massage').priceUnit = 'per guest'
    const q = B.quote(d2, { kind: 'treatment', itemId: 'twilight-couples-massage', date: '2026-12-20', time: '17:00', guests: 2 })
    assert.equal(q.total, 680)
  })
  test('table: per guest where the data says per guest, from price labelled as an estimate', () => {
    assert.equal(B.getItem(data, 'sorrel-and-sea-moss').priceUnit, 'per guest')
    const q = B.quote(data, { kind: 'table', itemId: 'sorrel-and-sea-moss', date: '2026-12-20', time: '19:00', guests: 4 })
    assert.equal(q.total, 4 * 45)
    assert.match(q.lines[0].label, /estimate/i)
    assert.equal(q.estimate, true)
  })
  test('a unit the data leaves unverified (null) is priced once, never multiplied, and says so', () => {
    for (const [kind, id, extra] of [
      ['table', 'the-cascade', { time: '19:00' }],
      ['treatment', 'sea-moss-body-wrap', { time: '10:00' }],
      ['experience', 'sunrise-catamaran', {}],
    ]) {
      const item = B.getItem(data, id)
      if (item.priceUnit !== null) continue // the data has since confirmed a unit
      const q = B.quote(data, { kind, itemId: id, date: '2026-12-20', guests: 4, ...extra })
      assert.equal(q.total, item.price, id)
      assert.match(q.totalNote, /price per person or per group to be confirmed/, id)
      assert.doesNotMatch(q.totalNote, /does not say/i, id)
    }
    const cascade = B.quote(data, { kind: 'table', itemId: 'the-cascade', date: '2026-12-20', time: '19:00', guests: 4 })
    assert.equal(cascade.estimate, true)
    assert.match(cascade.lines[0].label, /estimate/i)
  })
  test('experience without a published unit is priced once, labelled to be confirmed, never multiplied', () => {
    const q = B.quote(data, { kind: 'experience', itemId: 'blue-hole-and-falls', date: '2026-12-20', guests: 3 })
    assert.equal(q.total, 165)
    assert.equal(q.totalNote, 'price per person or per group to be confirmed')
  })
  test('yard cooking class has start times, so it gets no "no published hours" note', () => {
    const q = B.quote(data, { kind: 'experience', itemId: 'yard-cooking-class', date: '2026-12-20', guests: 2 })
    assert.ok(!q.notes.some((n) => /hours/i.test(n)), JSON.stringify(q.notes))
    assert.ok(!q.notes.some((n) => /preferred time/i.test(n)), 'experiences have no time field')
    assert.equal(B.getItem(data, 'yard-cooking-class').startTimes, undefined, 'one class, not three sessions')
  })
  test('the data every page inlines carries no internal wording about prices', () => {
    assert.doesNotMatch(JSON.stringify(data), /Original|does not say|not stated in the original|internalPriceNote/)
  })
  test('items without a "From" label are not called estimates', () => {
    const q = B.quote(data, { kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-22', guests: 2 })
    assert.equal(q.estimate, false)
    assert.doesNotMatch(q.lines[0].label, /estimate/i)
  })
  test('a transfer is noted but never priced', () => {
    const q = B.quote(data, { kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-22', guests: 2, transfer: true })
    assert.equal(q.total, 1360)
    assert.equal(q.lines.length, 1)
    assert.ok(q.notes.some((n) => /transfer/i.test(n)))
  })
  test('an incomplete request gives no total rather than a wrong one', () => {
    for (const r of [
      { kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-22', depart: '2026-12-20', guests: 2 },
      { kind: 'stay', itemId: 'sea-grape-suite', guests: 2 },
      { kind: 'treatment', itemId: 'sunrise-sound-bath', guests: 0 },
      { kind: 'experience', itemId: 'sunrise-catamaran', guests: 'many' },
      { itemId: 'ghost' },
      null,
    ]) {
      const q = B.quote(data, r)
      assert.equal(q.total, null, JSON.stringify(r))
      assert.deepEqual(q.lines, [])
      assert.equal(q.currency, 'USD')
    }
  })
  test('formatPrice writes US$ with thousands separators', () => {
    assert.equal(B.formatPrice(1240), 'US$1,240')
    assert.equal(B.formatPrice(420), 'US$420')
    assert.equal(B.formatPrice(12400), 'US$12,400')
  })
})

describe('storage', () => {
  beforeEach(() => setStorage(new MemoryStorage()))
  afterEach(clearStorage)

  const record = (over) => ({ kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-22', guests: 2, ...person, ...over })

  test('submit, list, get, withdraw', async () => {
    assert.equal(B.storageAvailable(), true)
    const saved = await B.submitReservation(record())
    assert.match(saved.ref, /^AH-[A-HJKMNP-Z2-9]{6}$/)
    assert.equal(saved.status, 'requested')
    assert.equal(saved.savedOnlyInThisBrowser, true)
    assert.ok(saved.createdAt)
    assert.equal(B.list().length, 1)
    assert.equal(B.get(saved.ref).name, 'Ana Brown')
    assert.equal(B.get(saved.ref.toLowerCase()).ref, saved.ref, 'lookup ignores case')
    assert.equal(B.get('AH-NOPE00'), null)
    const w = B.withdraw(saved.ref)
    assert.equal(w.status, 'withdrawn')
    assert.equal(B.get(saved.ref).status, 'withdrawn')
    assert.equal(B.withdraw('AH-NOPE00'), null)
  })
  test('submitted record is a copy; callers cannot change the stored record', async () => {
    const r = record()
    const saved = await B.submitReservation(r)
    saved.name = 'Changed'
    assert.equal(B.get(saved.ref).name, 'Ana Brown')
    assert.equal(r.ref, undefined)
  })
  test('references are unique', async () => {
    const refs = new Set()
    for (let i = 0; i < 300; i++) refs.add((await B.submitReservation(record())).ref)
    assert.equal(refs.size, 300)
    assert.equal(B.list().length, 300)
  })
  test('a reference that already exists is never reused', () => {
    // An rng that first repeats the same draw, then moves on.
    const seq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]
    let i = 0
    const rng = () => seq[i++ % seq.length]
    const first = B.makeRef(new Set(), () => 0)
    const second = B.makeRef(new Set([first]), rng)
    assert.notEqual(first, second)
    assert.match(second, /^AH-[A-HJKMNP-Z2-9]{6}$/)
  })
  test('blocked storage: not available, submit rejects with a code, list is empty', async () => {
    blockStorage()
    assert.equal(B.storageAvailable(), false)
    await assert.rejects(B.submitReservation(record()), (e) => e.code === 'storage-unavailable')
    assert.deepEqual(B.list(), [])
    assert.equal(B.get('AH-AAAAAA'), null)
    assert.throws(() => B.withdraw('AH-AAAAAA'), (e) => e.code === 'storage-unavailable')
  })
  test('no storage at all (old browser, Node)', async () => {
    clearStorage()
    assert.equal(B.storageAvailable(), false)
    await assert.rejects(B.submitReservation(record()), (e) => e.code === 'storage-unavailable')
  })
  test('full storage: submit rejects with storage-full and nothing is half-saved', async () => {
    const s = new MemoryStorage()
    await B.submitReservation(record()) // into the beforeEach storage
    for (const [k, v] of globalThis.localStorage.map) s.map.set(k, v)
    let writes = 0
    s.setItem = function (k, v) {
      writes++
      if (k === B.STORAGE_KEY) { const e = new Error('quota'); e.name = 'QuotaExceededError'; e.code = 22; throw e }
      MemoryStorage.prototype.setItem.call(this, k, v)
    }
    setStorage(s)
    await assert.rejects(B.submitReservation(record()), (e) => e.code === 'storage-full')
    assert.ok(writes > 0)
    assert.equal(B.list().length, 1)
  })
  test('corrupted storage: list is empty, the value is left untouched, and a new request is refused (BOOKING-SPEC 11)', async () => {
    globalThis.localStorage.setItem(B.STORAGE_KEY, '{not json')
    assert.deepEqual(B.list(), [])
    assert.deepEqual(B.readState(), { corrupt: true, unreadable: 0, readable: 0 })
    await assert.rejects(B.submitReservation(record()), (e) => e.code === 'unreadable')
    assert.equal(globalThis.localStorage.getItem(B.STORAGE_KEY), '{not json')
    assert.equal([...globalThis.localStorage.map.keys()].length, 1, 'nothing was backed up or written beside it')
  })
  test('corrupted storage: wrong shape and junk entries are counted, not shown, and never overwritten by a save', async () => {
    globalThis.localStorage.setItem(B.STORAGE_KEY, JSON.stringify({ a: 1 }))
    assert.deepEqual(B.list(), [])
    assert.deepEqual(B.readState(), { corrupt: true, unreadable: 0, readable: 0 })
    globalThis.localStorage.setItem(B.STORAGE_KEY, JSON.stringify([null, 3, 'x', { ref: 'AH-ABCDEF', status: 'requested' }, { noRef: true }]))
    assert.equal(B.list().length, 1)
    assert.deepEqual(B.readState(), { corrupt: false, unreadable: 4, readable: 1 })
    await assert.rejects(B.submitReservation(record()), (e) => e.code === 'unreadable')
    assert.equal(JSON.parse(globalThis.localStorage.getItem(B.STORAGE_KEY)).length, 5)
    assert.equal(B.get('AH-ABCDEF').status, 'requested')
  })
  test('removeUnreadable deletes only the unreadable entries, and a second call finds nothing to do', async () => {
    const good = { ref: 'AH-ABCDEF', status: 'requested', createdAt: '2026-12-01T00:00:00.000Z' }
    globalThis.localStorage.setItem(B.STORAGE_KEY, JSON.stringify([null, good, 'x']))
    assert.equal(B.removeUnreadable(), 2)
    assert.deepEqual(JSON.parse(globalThis.localStorage.getItem(B.STORAGE_KEY)), [good])
    assert.deepEqual(B.readState(), { corrupt: false, unreadable: 0, readable: 1 })
    assert.equal(B.removeUnreadable(), 0)
    const saved = await B.submitReservation(record())
    assert.equal(B.get(saved.ref).ref, saved.ref)
  })
  test('removeUnreadable clears a value that cannot be read at all', () => {
    globalThis.localStorage.setItem(B.STORAGE_KEY, '{not json')
    assert.equal(B.removeUnreadable(), 1)
    assert.equal(globalThis.localStorage.getItem(B.STORAGE_KEY), null)
    assert.deepEqual(B.readState(), { corrupt: false, unreadable: 0, readable: 0 })
  })
  test('withdraw keeps unreadable entries where they are', () => {
    globalThis.localStorage.setItem(B.STORAGE_KEY, JSON.stringify([null, { ref: 'AH-ABCDEF', status: 'requested' }]))
    assert.equal(B.withdraw('AH-ABCDEF').status, 'withdrawn')
    const after = JSON.parse(globalThis.localStorage.getItem(B.STORAGE_KEY))
    assert.equal(after.length, 2)
    assert.equal(after[0], null)
    assert.equal(after[1].status, 'withdrawn')
  })
  test('readState is null when storage cannot be read', () => {
    blockStorage()
    assert.equal(B.readState(), null)
    assert.equal(B.removeUnreadable(), null)
  })
  test('submit rejects a non-object record', async () => {
    await assert.rejects(B.submitReservation(null), (e) => e.code === 'invalid-record')
  })
  test('list is newest first', async () => {
    const a = await B.submitReservation(record({ createdAt: undefined }))
    const b = await B.submitReservation(record())
    const st = JSON.parse(globalThis.localStorage.getItem(B.STORAGE_KEY))
    st.find((r) => r.ref === a.ref).createdAt = '2026-12-01T00:00:00.000Z'
    st.find((r) => r.ref === b.ref).createdAt = '2026-12-02T00:00:00.000Z'
    globalThis.localStorage.setItem(B.STORAGE_KEY, JSON.stringify(st))
    assert.deepEqual(B.list().map((r) => r.ref), [b.ref, a.ref])
  })
})

describe('contact rules and plain messages (BOOKING-SPEC section 8)', () => {
  const stay = (over) => req({ kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-23', guests: 2, ...over })
  test('name: required, at most 100 characters', () => {
    assert.match(B.validate(data, stay({ name: '   ' }), NOW).name, /Enter your name/)
    assert.match(B.validate(data, stay({ name: 'a'.repeat(101) }), NOW).name, /100 characters/)
    assert.equal(B.validate(data, stay({ name: 'a'.repeat(100) }), NOW).name, undefined)
  })
  test('email: no spaces, needs text@text.text', () => {
    for (const bad of ['a@b', 'a b@c.com', 'ada.example.com']) assert.match(B.validate(data, stay({ email: bad }), NOW).email, /looks incomplete/, bad)
    assert.match(B.validate(data, stay({ email: '' }), NOW).email, /Enter an email/)
    assert.equal(B.validate(data, stay({ email: 'name@example.com' }), NOW).email, undefined)
  })
  test('phone: allowed characters and 7 to 15 digits', () => {
    for (const bad of ['12345', 'abc', '+1 (876) 555-0100 99999', '1234567<b>']) assert.ok(B.validate(data, stay({ phone: bad }), NOW).phone, bad)
    for (const good of ['+1 (876) 555-0100', '+44 20 7946 0000', '1234567']) assert.equal(B.validate(data, stay({ phone: good }), NOW).phone, undefined, good)
  })
  test('note: at most 500 characters', () => {
    assert.match(B.validate(data, stay({ notes: 'n'.repeat(501) }), NOW).notes, /500 characters/)
    assert.equal(B.validate(data, stay({ notes: 'n'.repeat(500) }), NOW).notes, undefined)
  })
  test('non-string contact values are refused, not turned into text', () => {
    const e = B.validate(data, stay({ name: ['<b>'], email: { a: 1 }, phone: 8765550100 }), NOW)
    assert.ok(e.name && e.email && e.phone)
  })
  test('a past date names today in Jamaica, written out', () => {
    assert.match(B.validate(data, stay({ arrive: '2026-12-15' }), NOW).arrive, /Today in Jamaica is Wednesday 16 December 2026/)
  })
  test('longDate cannot drift a day', () => {
    assert.equal(B.longDate('2026-12-20'), 'Sunday 20 December 2026')
    assert.equal(B.longDate('2027-01-01'), 'Friday 1 January 2027')
    assert.equal(B.longDate('nope'), '')
  })
  test('references never use 0, O, 1, I or L', () => {
    let n = 0
    const ref = B.makeRef([], () => (n++ % 31) / 31)
    assert.match(ref, /^AH-[A-HJKMNP-Z2-9]{6}$/)
    for (let i = 0; i < 200; i++) assert.doesNotMatch(B.makeRef([]).slice(3), /[01OIL]/)
  })
  test('estimate wording never claims a confirmed rate', () => {
    const q = B.quote(data, { kind: 'table', itemId: 'the-cascade', date: '2026-12-20', time: '19:00', guests: 2 })
    for (const n of q.notes) assert.doesNotMatch(n, /the original|does not say|the haven has not/i)
  })
  test('notes are guest wording: no "the Haven does not say" or "not published" phrasing', () => {
    const all = []
    for (const id of ['twelve-days-of-haven', 'festive-family-escape', 'sorrel-and-sea-moss', 'the-cascade', 'firefly-beach-kitchen', 'blue-hole-and-falls', 'twilight-couples-massage']) {
      const kind = B.getItem(data, id).kind
      const q = B.quote(data, { kind, itemId: id, arrive: '2026-12-20', depart: '2026-12-23', date: '2026-12-20', time: '19:00', guests: 2, transfer: true })
      all.push(...q.notes, q.totalNote)
    }
    for (const n of all) assert.doesNotMatch(n, /does not say|not published|has not said|The Haven has|Original/i, n)
  })
})

describe('remove (delete from this browser)', () => {
  const rec = (ref, extra = {}) => ({
    ref, kind: 'stay', itemId: 'sea-grape-suite', itemName: 'Sea Grape Suite', arrive: '2026-12-20', depart: '2026-12-22',
    guests: 2, name: 'Ada', email: 'ada@example.com', phone: '+1 876 555 0100', status: 'requested', createdAt: '2026-12-10T10:00:00.000Z', ...extra,
  })
  let mem
  beforeEach(() => { mem = new MemoryStorage(); setStorage(mem) })
  afterEach(() => { setStorage(new MemoryStorage()) })

  test('deletes one request, personal details and all, and leaves the others', () => {
    mem.setItem(B.STORAGE_KEY, JSON.stringify([rec('AH-AAAAAA'), rec('AH-BBBBBB', { name: 'Bo', email: 'bo@example.com' })]))
    assert.equal(B.remove('ah-aaaaaa'), true, 'reference matching ignores case')
    const left = JSON.parse(mem.getItem(B.STORAGE_KEY))
    assert.deepEqual(left.map((r) => r.ref), ['AH-BBBBBB'])
    assert.doesNotMatch(mem.getItem(B.STORAGE_KEY), /Ada|ada@example/, 'nothing of the deleted record is left in storage')
  })
  test('returns false for an unknown reference and changes nothing', () => {
    mem.setItem(B.STORAGE_KEY, JSON.stringify([rec('AH-AAAAAA')]))
    const before = mem.getItem(B.STORAGE_KEY)
    assert.equal(B.remove('AH-ZZZZZZ'), false)
    assert.equal(mem.getItem(B.STORAGE_KEY), before)
  })
  test('keeps unreadable items exactly as they are', () => {
    mem.setItem(B.STORAGE_KEY, JSON.stringify([{ broken: true }, rec('AH-AAAAAA'), 'junk']))
    assert.equal(B.remove('AH-AAAAAA'), true)
    assert.deepEqual(JSON.parse(mem.getItem(B.STORAGE_KEY)), [{ broken: true }, 'junk'])
  })
  test('withdraw keeps the record; remove is the only call that deletes it', () => {
    mem.setItem(B.STORAGE_KEY, JSON.stringify([rec('AH-AAAAAA')]))
    B.withdraw('AH-AAAAAA')
    assert.equal(JSON.parse(mem.getItem(B.STORAGE_KEY)).length, 1)
  })
  test('throws a coded error when storage is blocked', () => {
    blockStorage()
    assert.throws(() => B.remove('AH-AAAAAA'), (e) => e.code === 'storage-unavailable')
  })
  test('the last line of requestText and the mailto: "saved only in my browser" on the public site, neutral on the connected one (P-191)', () => {
    const only = 'Saved only in my browser on the Azure Haven website; this email is the request.'
    const also = 'Also saved in my browser on the Azure Haven website. If it was sent from there too, please treat both as one request.'
    const notSaved = 'Not saved on the Azure Haven website; this message is the request.'
    const last = (text) => text.split('\n').pop()
    const r = rec('AH-AAAAAA')
    assert.equal(last(B.requestText(r)), only)
    assert.equal(last(B.requestText(r, false)), only)
    assert.equal(last(B.requestText(r, true)), also)
    // Only the last line differs, and a request without a reference was neither saved nor sent on either site.
    assert.deepEqual(B.requestText(r, true).split('\n').slice(0, -1), B.requestText(r).split('\n').slice(0, -1))
    for (const hub of [false, true]) assert.equal(last(B.requestText({ ...r, ref: '' }, hub)), notSaved)
    const body = (url) => decodeURIComponent(url.split('&body=')[1])
    assert.equal(body(B.requestMailto(r, 'stay@azurehaven.example')), B.requestText(r))
    assert.equal(body(B.requestMailto(r, 'stay@azurehaven.example', true)), B.requestText(r, true))
  })
  test('requestText carries the reference, the item and the dates, and no undefined', () => {
    const text = B.requestText({ ...rec('AH-AAAAAA'), transfer: true, quote: B.quote(data, { kind: 'stay', itemId: 'sea-grape-suite', arrive: '2026-12-20', depart: '2026-12-22', guests: 2 }) })
    assert.match(text, /^Reservation request AH-AAAAAA/)
    assert.match(text, /Sea Grape Suite/)
    assert.match(text, /Sunday 20 December 2026 to Tuesday 22 December 2026, 2 nights/)
    assert.match(text, /Estimate: US\$1,360/)
    assert.doesNotMatch(text, /undefined|null/)
    assert.match(B.requestMailto({ ...rec('AH-AAAAAA') }, 'stay@azurehaven.example'), /^mailto:stay@azurehaven\.example\?subject=Request%20AH-AAAAAA%3A%20Sea%20Grape%20Suite&body=/)
  })
})
