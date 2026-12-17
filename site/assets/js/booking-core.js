/* Azure Haven booking core: AH.booking.
   Pure date, validation and quote logic, plus the one place a reservation is saved.
   No backend exists: submitReservation() saves to this browser only (localStorage).
   Classic deferred script (IIFE). Also loadable in Node for tests. Prices are Jamaican dollars (JMD). */
(function () {
  'use strict'

  var root = typeof window !== 'undefined' ? window : globalThis
  root.AH = root.AH || {}

  var CURRENCY = 'JMD'
  var TZ = 'America/Jamaica'
  var STORAGE_KEY = 'ah.reservations.v1'
  var UNREADABLE_SAVE = 'Some requests saved in this browser could not be read, so this one was not saved. Open My stays to remove the unreadable items, then try again.'
  var REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L (BOOKING-SPEC section 10)
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  var GROUPS = [['stays', 'stay'], ['packages', 'package'], ['treatments', 'treatment'], ['outlets', 'table'], ['experiences', 'experience']]
  // "Packages run from 12 December to 6 January." Month is 1-based.
  var SEASON = { startMonth: 12, startDay: 12, endMonth: 1, endDay: 6 }

  /* ---------- dates (ISO YYYY-MM-DD, computed in UTC so no local zone can shift them) ---------- */

  function isISODate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
    var y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10)
    if (m < 1 || m > 12 || d < 1) return false
    var dt = new Date(Date.UTC(y, m - 1, d))
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
  }
  function toUTC(s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) }
  function pad(n) { return (n < 10 ? '0' : '') + n }
  function fromUTC(ms) {
    var dt = new Date(ms)
    var y = dt.getUTCFullYear()
    return (y < 1000 ? ('000' + y).slice(-4) : String(y)) + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate())
  }
  function addDays(iso, n) {
    if (!isISODate(iso) || typeof n !== 'number' || !isFinite(n)) return null
    return fromUTC(toUTC(iso) + Math.round(n) * 86400000)
  }
  function nights(fromISO, toISO) {
    if (!isISODate(fromISO) || !isISODate(toISO)) return null
    return Math.round((toUTC(toISO) - toUTC(fromISO)) / 86400000)
  }
  /** Today's date in Jamaica, whatever zone the browser is in. */
  function today(now) {
    var d = now instanceof Date ? now : new Date(now === undefined ? Date.now() : now)
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d)
      var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value }
      var iso = get('year') + '-' + get('month') + '-' + get('day')
      if (isISODate(iso)) return iso
    } catch (e) { /* fall through */ }
    // Jamaica keeps UTC-5 all year (no daylight saving).
    return fromUTC(d.getTime() - 5 * 3600000).slice(0, 10)
  }
  function formatDate(iso) {
    if (!isISODate(iso)) return ''
    return +iso.slice(8, 10) + ' ' + MONTHS[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4)
  }

  /* ---------- package season ---------- */

  /** The season window that contains iso, or null. end is the last possible departure date. */
  function packageSeason(iso) {
    if (!isISODate(iso)) return null
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7)
    var startYear = m === SEASON.startMonth ? y : y - 1
    var w = {
      start: startYear + '-' + pad(SEASON.startMonth) + '-' + pad(SEASON.startDay),
      end: (startYear + 1) + '-' + pad(SEASON.endMonth) + '-' + pad(SEASON.endDay),
    }
    return iso >= w.start && iso <= w.end ? w : null
  }
  /** True when every night of a fixed-length package falls inside one season. */
  function fitsPackageSeason(arriveISO, n) {
    var w = packageSeason(arriveISO)
    if (!w || !(n >= 1)) return false
    var out = addDays(arriveISO, n)
    return arriveISO < w.end && out <= w.end
  }
  function packageDepart(item, arriveISO) {
    return item && item.nights ? addDays(arriveISO, item.nights) : null
  }

  /* ---------- times ---------- */

  function parseTime(s) {
    if (typeof s !== 'string' || !/^\d{2}:\d{2}$/.test(s)) return null
    var h = +s.slice(0, 2), m = +s.slice(3, 5)
    return h > 23 || m > 59 ? null : h * 60 + m
  }
  function toHHMM(min) { return pad(Math.floor(min / 60)) + ':' + pad(min % 60) }
  function formatTime(min) {
    var h = Math.floor(min / 60), m = min % 60
    return (h % 12 === 0 ? 12 : h % 12) + ':' + pad(m) + ' ' + (h < 12 ? 'am' : 'pm')
  }
  /** "8:00 am – 8:00 pm" -> {open: 480, close: 1200}. */
  function parseHours(text) {
    if (typeof text !== 'string') return null
    var re = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi, out = [], m
    while ((m = re.exec(text))) out.push(((+m[1] % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + (+m[2] || 0))
    return out.length === 2 ? { open: out[0], close: out[1] } : null
  }
  function spaHours(data) {
    var list = (data && data.hours) || []
    for (var i = 0; i < list.length; i++) if (/bath house/i.test(list[i].place)) return { text: list[i].display, range: parseHours(list[i].display) }
    return null
  }
  /** Latest start (HH:MM) so the treatment ends by the Bath House closing time. */
  function lastStart(item, data) {
    var h = spaHours(data)
    if (!item || !h || !h.range || !(item.durationMinutes > 0)) return null
    return toHHMM(h.range.close - item.durationMinutes)
  }

  /* ---------- items, guests, prices ---------- */

  function getItem(data, id) {
    if (!data || !id) return null
    for (var g = 0; g < GROUPS.length; g++) {
      var list = data[GROUPS[g][0]]
      if (!Array.isArray(list)) continue
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id === id) {
          var copy = {}
          for (var k in list[i]) copy[k] = list[i][k]
          copy.kind = GROUPS[g][1]
          return copy
        }
      }
    }
    return null
  }
  function isCouples(item) { return !!item && item.kind === 'treatment' && /couple/i.test(item.name || '') }
  function familyVillaGuests(data) {
    var max = null, stays = (data && data.stays) || []
    for (var i = 0; i < stays.length; i++) if (/famil/i.test(stays[i].category || '')) max = Math.max(max || 0, stays[i].guests)
    return max
  }
  /** Most guests the item takes, from the data; null when nothing is published. */
  function maxGuests(item, data) {
    if (!item) return null
    if (item.kind === 'stay') return item.guests || null
    if (isCouples(item)) return 2
    if (item.kind === 'package') {
      if (/\btwo\b/i.test(item.audience || '')) return 2
      if (/family villa/i.test(item.audience || '')) return familyVillaGuests(data)
    }
    return null
  }
  function parseGuests(v) {
    if (typeof v === 'number') return Number.isInteger(v) ? v : NaN
    if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return parseInt(v, 10)
    return NaN
  }
  function guestWord(n) { return n + (n === 1 ? ' guest' : ' guests') }
  function nightWord(n) { return n + (n === 1 ? ' night' : ' nights') }
  function formatPrice(n) {
    var s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    return (n < 0 ? '-' : '') + 'J$' + s
  }
  function packageName(item) { return item.name + ', ' + nightWord(item.nights) }

  /* ---------- validate ---------- */

  function validate(data, req, now) {
    var e = {}
    req = req || {}
    var item = getItem(data, req.itemId)
    if (!item) { e.itemId = 'Choose what you would like to request.'; return e }
    if (req.kind && req.kind !== item.kind) { e.itemId = 'Choose what you would like to request.'; return e }
    var t = today(now)

    if (item.kind === 'stay') {
      checkDate(e, 'arrive', req.arrive, t)
      if (!req.depart) e.depart = 'Choose a departure date.'
      else if (!isISODate(req.depart)) e.depart = 'Choose a real date.'
      else if (!e.arrive) {
        var n = nights(req.arrive, req.depart)
        if (n < 1) e.depart = 'Departure must be after arrival. The earliest is ' + longDate(addDays(req.arrive, 1)) + '.'
      }
    } else if (item.kind === 'package') {
      checkDate(e, 'arrive', req.arrive, t)
      if (!e.arrive) {
        if (!packageSeason(req.arrive)) {
          e.arrive = item.name + ' runs from 12 December to 6 January. Choose an arrival inside that window, or request a stay instead.'
        } else if (!fitsPackageSeason(req.arrive, item.nights)) {
          e.arrive = item.name + ' is ' + nightWord(item.nights) + ' and must end by 6 January. The latest arrival is ' +
            longDate(addDays(packageSeason(req.arrive).end, -item.nights)) + '.'
        } else if (req.depart && req.depart !== packageDepart(item, req.arrive)) {
          e.depart = packageName(item) + ': departure is ' + formatDate(packageDepart(item, req.arrive)) + '.'
        }
      }
    } else {
      checkDate(e, 'date', req.date, t)
      checkTime(e, item, req.time, data)
    }

    var g = parseGuests(req.guests)
    var max = maxGuests(item, data)
    if (!(g >= 1)) e.guests = 'Choose how many people.'
    else if (isCouples(item) && g !== 2) e.guests = item.name + ' is for two guests.'
    else if (max && g > max) {
      if (item.kind === 'stay') e.guests = item.name + ' is listed for up to ' + guestWord(max) + '. Choose fewer guests, or another suite or villa.'
      else e.guests = packageName(item) + ' is for up to ' + guestWord(max) + '.'
    }

    var name = typeof req.name === 'string' ? req.name.trim() : ''
    if (!name) e.name = 'Enter your name.'
    else if (name.length > 100) e.name = 'Please keep your name to 100 characters or fewer.'
    var email = typeof req.email === 'string' ? req.email.trim() : ''
    if (!email) e.email = 'Enter an email address.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'That email address looks incomplete. It should look like name@example.com.'
    var phone = typeof req.phone === 'string' ? req.phone.trim() : ''
    var digits = phone.replace(/\D/g, '').length
    if (!phone) e.phone = 'Enter a phone number.'
    else if (!/^[+\d\s().-]+$/.test(phone) || digits < 7 || digits > 15) {
      e.phone = 'Use only numbers, spaces and + ( ) - . and 7 to 15 digits. If you can, start with the country code, for example +44 20 7946 0000.'
    }
    if (req.notes !== undefined && req.notes !== null && String(req.notes).length > 500) e.notes = 'Please keep the note to 500 characters or fewer.'
    return e
  }
  function checkDate(e, field, v, t) {
    if (!v) e[field] = field === 'arrive' ? 'Choose an arrival date.' : 'Choose a date.'
    else if (!isISODate(v)) e[field] = 'Choose a real date.'
    else if (v < t) e[field] = 'That date has passed. Today in Jamaica is ' + longDate(t) + '; choose that day or a later one.'
  }
  /** "Sunday 20 December 2026", computed in UTC so no device zone can shift the day. */
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  function longDate(iso) {
    if (!isISODate(iso)) return ''
    return WEEKDAYS[new Date(toUTC(iso)).getUTCDay()] + ' ' + formatDate(iso)
  }
  function checkTime(e, item, v, data) {
    var has = v !== undefined && v !== null && v !== ''
    var min = has ? parseTime(v) : null
    if (has && min === null) { e.time = 'Enter a time such as 18:30.'; return }
    if (item.kind === 'treatment') {
      var h = spaHours(data)
      if (!has) { e.time = 'Choose a start time.'; return }
      if (h && h.range) {
        var last = h.range.close - item.durationMinutes
        if (min < h.range.open) e.time = 'The Bath House opens at ' + formatTime(h.range.open) + '. Choose that time or later.'
        else if (min > last) {
          e.time = 'The Bath House closes at ' + formatTime(h.range.close) + '. ' + item.name + ' takes ' + item.durationMinutes +
            ' minutes, so it must start by ' + formatTime(last) + '.'
        }
      }
    } else if (item.kind === 'table' && item.hours) {
      var r = parseHours(item.hours)
      if (!has) { e.time = 'Choose a time.'; return }
      if (r && (min < r.open || min >= r.close)) e.time = item.name + ' is open ' + item.hours + '. Choose a time in those hours.'
    }
    // Outlets and experiences without published hours: any time is a preferred time.
  }

  /* ---------- quote ---------- */

  function quote(data, req) {
    var q = { lines: [], total: null, currency: CURRENCY, notes: ['Prices are in Jamaican dollars (JMD).'], estimate: false }
    req = req || {}
    var item = getItem(data, req.itemId)
    if (!item || (req.kind && req.kind !== item.kind) || typeof item.price !== 'number') return q
    var isFrom = /^from$/i.test(item.priceLabel || '')
    var tag = isFrom ? ' (from price, an estimate)' : ''
    var g = parseGuests(req.guests)
    if (!(g >= 1)) return q
    var label, amount

    if (item.kind === 'stay') {
      var n = nights(req.arrive, req.depart)
      if (!(n >= 1)) return q
      label = item.name + ', ' + nightWord(n) + ' × ' + formatPrice(item.price) + ' per night' + tag
      amount = n * item.price
    } else if (item.kind === 'package') {
      label = packageName(item) + (item.priceUnit ? ', ' + item.priceUnit : '') + tag
      amount = item.price
      if (!item.priceUnit) q.notes.push('The Haven does not say how the ' + item.name + ' price changes with the number of guests; ask the front desk.')
    } else if (item.priceUnit === 'per guest') {
      label = item.name + ', ' + guestWord(g) + ' × ' + formatPrice(item.price) + ' per guest' + tag
      amount = g * item.price
    } else if (isCouples(item)) {
      label = item.name + ', for two' + tag
      amount = item.price
    } else {
      label = item.name + tag
      amount = item.price
      q.notes.push('The Haven does not say whether this price is per person or per booking; ask the front desk.')
    }

    if (item.priceNote) q.notes.push(item.priceNote)
    if ((item.kind === 'table' || item.kind === 'experience') && !item.hours) {
      q.notes.push(item.name + ' has no published hours. The time you give is a preferred time.')
    }
    if (req.transfer === true || req.transfer === 'yes' || req.transfer === 'on') {
      q.notes.push('Airport transfer from Montego Bay requested. No transfer price is published; it is not in this total.')
    }
    if (isFrom) {
      q.estimate = true
      q.notes.push('"From" is the lowest listed price, so this is an estimate. Ask the front desk for the rate on your dates.')
    }
    q.lines.push({ label: label, amount: amount })
    q.total = amount
    return q
  }

  /* ---------- storage (this browser only) ---------- */

  function storage() {
    try { return root.localStorage || null } catch (e) { return null }
  }
  function storageAvailable() {
    var s = storage()
    if (!s) return false
    try { s.setItem('ah.__probe', '1'); s.removeItem('ah.__probe'); return true } catch (e) { return false }
  }
  function coded(code, message, cause) {
    var err = new Error(message)
    err.code = code
    if (cause) err.cause = cause
    return err
  }
  function isQuota(e) {
    return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014)
  }
  function isRecord(r) { return !!r && typeof r === 'object' && !Array.isArray(r) && typeof r.ref === 'string' && !!r.ref }
  /** {items, records, unreadable, corrupt}. items is the stored array as it is (unreadable entries included, so
      writing it back never drops them); records are the readable ones; corrupt is true when the whole value is not
      a JSON array. Throws coded storage-unavailable when storage cannot be read. */
  function readAll(s) {
    var raw
    try { raw = s.getItem(STORAGE_KEY) } catch (e) { throw coded('storage-unavailable', 'This browser is not letting the site save anything.', e) }
    if (raw === null || raw === undefined || raw === '') return { items: [], records: [], unreadable: 0, corrupt: false }
    var parsed
    try { parsed = JSON.parse(raw) } catch (e) { return { items: [], records: [], unreadable: 0, corrupt: true } }
    if (!Array.isArray(parsed)) return { items: [], records: [], unreadable: 0, corrupt: true }
    var records = parsed.filter(isRecord)
    return { items: parsed, records: records, unreadable: parsed.length - records.length, corrupt: false }
  }
  function writeAll(s, records) {
    try { s.setItem(STORAGE_KEY, JSON.stringify(records)) } catch (e) {
      if (isQuota(e)) throw coded('storage-full', 'This browser has no room left to save the request.', e)
      throw coded('storage-unavailable', 'This browser is not letting the site save anything.', e)
    }
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)) }
  function defaultRng() {
    var c = root.crypto
    if (c && typeof c.getRandomValues === 'function') {
      var a = new Uint32Array(1)
      c.getRandomValues(a)
      return a[0] / 4294967296
    }
    return Math.random()
  }
  /** A reference like AH-7K3M9Q that is not in existing (a Set or array of refs). */
  function makeRef(existing, rng) {
    rng = rng || defaultRng
    var taken = existing instanceof Set ? existing : new Set(existing || [])
    for (var tries = 0; tries < 100; tries++) {
      var s = 'AH-'
      for (var i = 0; i < 6; i++) s += REF_ALPHABET[Math.floor(rng() * REF_ALPHABET.length) % REF_ALPHABET.length]
      if (!taken.has(s)) return s
    }
    throw coded('ref-exhausted', 'Could not make a unique reference.')
  }

  /** The ONLY place a real backend would connect. Today: saves to this browser, nothing is sent. */
  function submitReservation(record) {
    return new Promise(function (resolve, reject) {
      if (!record || typeof record !== 'object' || Array.isArray(record)) return reject(coded('invalid-record', 'Nothing to save.'))
      var s = storage()
      if (!s) return reject(coded('storage-unavailable', 'This browser is not letting the site save anything.'))
      try {
        var state = readAll(s)
        // BOOKING-SPEC 11: unreadable saved data is never overwritten until the guest chooses to remove it.
        if (state.corrupt || state.unreadable > 0) return reject(coded('unreadable', UNREADABLE_SAVE))
        var saved = clone(record)
        saved.ref = makeRef(state.records.map(function (r) { return r.ref }))
        saved.status = 'requested'
        saved.createdAt = new Date().toISOString()
        saved.savedOnlyInThisBrowser = true
        writeAll(s, state.items.concat([saved]))
        resolve(clone(saved))
      } catch (e) {
        reject(e && e.code ? e : coded('storage-unavailable', 'This browser is not letting the site save anything.', e))
      }
    })
  }
  function list() {
    var s = storage()
    if (!s) return []
    try {
      return readAll(s).records.map(clone).sort(function (a, b) {
        var x = String(a.createdAt || ''), y = String(b.createdAt || '')
        return x < y ? 1 : x > y ? -1 : 0
      })
    } catch (e) { return [] }
  }
  function normRef(ref) { return String(ref || '').trim().toUpperCase() }
  function get(ref) {
    var r = normRef(ref)
    var all = list()
    for (var i = 0; i < all.length; i++) if (normRef(all[i].ref) === r) return all[i]
    return null
  }
  /** Marks a request withdrawn in this browser. Returns the record, or null when the reference is unknown. Throws coded errors. */
  function withdraw(ref) {
    var s = storage()
    if (!s) throw coded('storage-unavailable', 'This browser is not letting the site save anything.')
    var state = readAll(s)
    var r = normRef(ref)
    for (var i = 0; i < state.items.length; i++) {
      if (isRecord(state.items[i]) && normRef(state.items[i].ref) === r) {
        // "withdrawn", not "cancelled": nothing was ever sent to the Haven, so nothing there is cancelled.
        // state.items keeps every unreadable entry as it is, so this write cannot drop saved data.
        state.items[i].status = 'withdrawn'
        state.items[i].withdrawnAt = new Date().toISOString()
        writeAll(s, state.items)
        return clone(state.items[i])
      }
    }
    return null
  }
  /** What is in storage, without changing it: null when storage cannot be read, else whether the whole value is
      unreadable and how many saved items are not. */
  function readState() {
    var s = storage()
    if (!s) return null
    try {
      var state = readAll(s)
      return { corrupt: state.corrupt, unreadable: state.unreadable, readable: state.records.length }
    } catch (e) { return null }
  }
  /** Deletes ONLY what could not be read. Call it only after the guest has confirmed. Returns the number of
      items removed (1 when the whole value was unreadable), or null when storage cannot be used. */
  function removeUnreadable() {
    var s = storage()
    if (!s) return null
    var state = readAll(s)
    if (state.corrupt) { s.removeItem(STORAGE_KEY); return 1 }
    if (state.unreadable === 0) return 0
    writeAll(s, state.records)
    return state.unreadable
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    CURRENCY: CURRENCY,
    getItem: getItem,
    today: today,
    nights: nights,
    addDays: addDays,
    isISODate: isISODate,
    formatDate: formatDate,
    longDate: longDate,
    packageSeason: packageSeason,
    fitsPackageSeason: fitsPackageSeason,
    packageDepart: packageDepart,
    parseTime: parseTime,
    formatTime: formatTime,
    lastStart: lastStart,
    maxGuests: maxGuests,
    formatPrice: formatPrice,
    quote: quote,
    validate: validate,
    submitReservation: submitReservation,
    list: list,
    get: get,
    withdraw: withdraw,
    readState: readState,
    removeUnreadable: removeUnreadable,
    storageAvailable: storageAvailable,
    makeRef: makeRef,
  }
  root.AH.booking = api
  if (typeof module === 'object' && module && module.exports) module.exports = api
})()
