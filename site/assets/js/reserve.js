/* Azure Haven: reservation request flow (reserve.html). Follows design/BOOKING-SPEC.md.
   Progressive enhancement over a phone-and-email page. Needs AH.booking (booking-core.js) and the page data
   (AH.data() from chrome.js, or the inlined #ah-data JSON); without them the page stays as it is.
   Steps live in the hash: #choose, #step-1, #step-2, #step-3, #saved-<reference>. No pushState, no fetch. */
(function () {
  'use strict'
  var AH = (window.AH = window.AH || {})
  var DRAFT_KEY = 'azurehaven.draft.v1'
  var TZ = 'America/Jamaica'
  var MAX_NIGHTS = 28 // form limit (BOOKING-SPEC section 6, assumption)
  var MAX_DAYS_AHEAD = 730 // form limit
  var GROUP_MAX = 12 // tables and experiences, form limit
  var TREATMENT_MAX = 6 // six treatment rooms, form limit
  var STEP_KEYS = [
    ['kind', 'itemId'],
    ['arrive', 'depart', 'date', 'staying', 'time', 'guests', 'transfer'],
    ['name', 'email', 'phone', 'notes'],
    ['ack'],
  ]
  var STEP_TITLES = ['What would you like to request?', 'Step 1 of 3: Your request', 'Step 2 of 3: Your details', 'Step 3 of 3: Review']
  var KIND_LABEL = { stay: 'Stay', package: 'Holiday package', treatment: 'Treatment', table: 'Table', experience: 'Experience' }
  var FIXED_TIMING = { 'yard-cooking-class': true }
  var started = false

  /* ---------------- small helpers ---------------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel) }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)) }
  function pad(n) { return (n < 10 ? '0' : '') + n }
  function money(n) { return 'US$' + Math.round(Number(n)).toLocaleString('en-US') }
  function word(n, one, many) { return n + ' ' + (n === 1 ? one : many) }
  function guestsText(n) { return word(n, 'guest', 'guests') }
  function nightsText(n) { return word(n, 'night', 'nights') }
  function isISO(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && AH.booking.isISODate(s) }
  /** "Sunday 20 December 2026": formatted at noon UTC in UTC, so no device zone can shift the day. */
  function longDate(iso) {
    if (!isISO(iso)) return ''
    var d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12))
    return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/,/g, '')
  }
  function toMin(hm) {
    if (typeof hm !== 'string' || !/^\d{2}:\d{2}$/.test(hm)) return null
    var h = +hm.slice(0, 2), m = +hm.slice(3, 5)
    return h > 23 || m > 59 ? null : h * 60 + m
  }
  /** Set min or max only when it changes: re-setting it while a guest types a date resets Chromium's
      date field mid-entry (typing 12052026 left the field empty), so keyboard date entry failed. */
  function setBound(el, attr, value) { if (el.getAttribute(attr) !== value) el.setAttribute(attr, value) }
  function own(map, key) { return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : '' }
  function toHM(min) { return pad(Math.floor(min / 60)) + ':' + pad(min % 60) }
  function clock(min) {
    var h = Math.floor(min / 60) % 24
    // a no-break space keeps "7:00 pm" on one line
    return (h % 12 || 12) + ':' + pad(min % 60) + '\u00a0' + (h < 12 ? 'am' : 'pm')
  }
  /** "8:00 am – 8:00 pm" -> {open, close} in minutes. */
  function parseHours(text) {
    if (typeof text !== 'string') return null
    var re = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi, out = [], m
    while ((m = re.exec(text))) out.push(((+m[1] % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + (+m[2] || 0))
    return out.length === 2 ? { open: out[0], close: out[1] } : null
  }
  /** Jamaica date and minutes now, from formatToParts with h23 (BOOKING-SPEC section 6). */
  function jamaicaNow() {
    var d = new Date()
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(d)
      var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value }
      var iso = get('year') + '-' + get('month') + '-' + get('day')
      var h = +get('hour') % 24
      if (isISO(iso)) return { date: iso, minutes: h * 60 + +get('minute') }
    } catch (e) { /* fall through */ }
    var j = new Date(d.getTime() - 5 * 3600000) // Jamaica is UTC-5 all year
    return { date: j.toISOString().slice(0, 10), minutes: j.getUTCHours() * 60 + j.getUTCMinutes() }
  }
  function readData() {
    try {
      if (typeof AH.data === 'function') { var d = AH.data(); if (d) return d }
      var el = document.getElementById('ah-data')
      return el ? JSON.parse(el.textContent) : null
    } catch (e) { return null }
  }
  function readDraft() { try { return JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) || 'null') } catch (e) { return null } }
  function writeDraft(d) { try { window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)) } catch (e) { /* works without a draft */ } }
  function clearDraft() { try { window.sessionStorage.removeItem(DRAFT_KEY) } catch (e) { /* ignore */ } }

  /* ---------------- the flow ---------------- */
  function start() {
    if (started) return
    var root = $('[data-reserve]')
    var booking = AH.booking
    var data = readData()
    if (!root || !booking || !data) return
    started = true

    var form = $('[data-reserve-form]', root)
    var f = form.elements
    var ui = {
      flow: $('[data-reserve-flow]', root),
      steps: $$('[data-reserve-step]', form),
      markers: $$('[data-reserve-marker]', root),
      progress: $('[data-reserve-progress]', root),
      back: $('[data-reserve-back]', form),
      next: $('[data-reserve-next]', form),
      submit: $('[data-reserve-submit]', form),
      summary: $('[data-reserve-errors]', form),
      summaryTitle: $('[data-reserve-errors-title]', form),
      summaryList: $('[data-reserve-error-list]', form),
      notice: $('[data-reserve-notice]', form),
      announce: $('[data-reserve-announce]', root),
      estimate: $('[data-reserve-estimate]', root),
      total: $('[data-reserve-total]', root),
      totalNote: $('[data-reserve-total-note]', root),
      saved: $('[data-reserve-saved]', root),
      timeSelect: $('[data-reserve-time-select]', form),
      timeFree: $('[data-reserve-time-free]', form),
      guests: f.guests,
    }
    var brand = (data.brand && data.brand.name) || 'Azure Haven'
    var contact = data.contact || {}
    var params = new URLSearchParams(window.location.search)
    var link = { item: params.get('item') || '', kind: params.get('kind') || '' }
    var step = 0
    var dirty = {}
    var guestsTouched = false
    var busy = false
    var savedRef = '' // set once a request is saved; the flow will not save it a second time
    var storageOK = booking.storageAvailable()
    var emailText = contact.email + (contact.emailNote ? ' ' + contact.emailNote : '') // the address as printed in a message
    var announceTimer = null
    var lastAnnounced = ''

    $$('[data-reserve-nojs]', root).forEach(function (el) { el.hidden = true })
    ui.flow.hidden = false
    $('[data-reserve-direct]', root).hidden = false
    if (!storageOK) {
      $('[data-reserve-storage-banner]', root).hidden = false
      ui.submit.textContent = 'Show my request'
      // Nothing can be saved here, so the form must not say that it will be.
      $('[data-reserve-ack-label]', form).textContent = 'I understand this request cannot be saved in this browser and has not been sent to the Haven.'
      $$('[data-delivery-local]', form).concat($$('[data-reserve-if-storage]', root)).forEach(function (el) { el.hidden = true })
    }

    /* ---------- reading the form ---------- */
    function kindValue() { var k = $('input[name="kind"]:checked', form); return k ? k.value : '' }
    function itemRadio() {
      var it = $('input[name="itemId"]:checked', form)
      return it && it.getAttribute('data-kind') === kindValue() ? it : null
    }
    function currentItem() { var r = itemRadio(); return r ? booking.getItem(data, r.value) : null }
    function stayingValue() { var s = $('input[name="staying"]:checked', form); return s ? s.value : '' }
    function freeTime(item) { return !!item && item.kind === 'table' && !parseHours(item.hours) }
    function timeValue(item) {
      if (!item || (item.kind !== 'treatment' && item.kind !== 'table')) return ''
      return freeTime(item) ? ui.timeFree.value : ui.timeSelect.value
    }
    function collect() {
      var item = currentItem()
      var kind = item ? item.kind : kindValue()
      var g = String(ui.guests.value).trim()
      var req = {
        itemId: item ? item.id : '', kind: kind,
        arrive: '', depart: '', date: '', time: '',
        guests: g === '' ? null : Number(g),
        transfer: false,
        name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), notes: f.notes.value.trim(),
      }
      if (kind === 'stay' || kind === 'package') {
        req.arrive = f.arrive.value
        req.transfer = f.transfer.checked
        req.depart = kind === 'stay' ? f.depart.value : (item && isISO(req.arrive) ? booking.addDays(req.arrive, item.nights) : '')
      } else if (kind) {
        req.date = f.date.value
        req.time = timeValue(item)
      }
      return req
    }

    /* ---------- limits that come from the data ---------- */
    function guestLimits(item) {
      if (!item) return { min: 1, max: 1, fixed: false }
      var max = booking.maxGuests(item, data)
      if (item.kind === 'package' && max === 2) return { min: 2, max: 2, fixed: 'For two' }
      if (item.kind === 'treatment' && max === 2) return { min: 2, max: 2, fixed: 'For two people (two therapists)' }
      if (max) return { min: 1, max: max, fixed: false }
      if (item.kind === 'treatment') return { min: 1, max: TREATMENT_MAX, fixed: false }
      return { min: 1, max: GROUP_MAX, fixed: false }
    }
    function spaRange() {
      var list = data.hours || []
      for (var i = 0; i < list.length; i++) if (/bath house/i.test(list[i].place)) return parseHours(list[i].display)
      return null
    }
    /** Start times on offer for this item and date, past times today removed. null = free time field. */
    function timeOptions(item, dateISO) {
      if (!item) return []
      var open, last, stepMin
      if (item.kind === 'treatment') {
        var r = spaRange()
        var ls = toMin(booking.lastStart(item, data) || '')
        if (!r || ls === null) return []
        open = r.open; last = ls; stepMin = 15
      } else if (item.kind === 'table') {
        var h = parseHours(item.hours)
        if (!h) return null
        open = h.open; last = h.close - 30; stepMin = 30
      } else return []
      var now = jamaicaNow()
      var out = []
      for (var m = open; m <= last; m += stepMin) {
        if (dateISO === now.date && m <= now.minutes) continue
        out.push(m)
      }
      return out
    }
    /** The season a package can still be requested in, from Jamaica today (BOOKING-SPEC section 6, package). */
    function packageWindow(item) {
      var t = jamaicaNow().date
      var y = +t.slice(0, 4)
      for (var sy = y - 1; sy <= y; sy++) {
        var w = { start: sy + '-12-12', end: (sy + 1) + '-01-06' }
        w.latest = booking.addDays(w.end, -item.nights)
        if (w.latest >= t) { w.earliest = t > w.start ? t : w.start; return w }
      }
      return null
    }
    function inSeason(iso) { return !!booking.packageSeason(iso) }

    /* ---------- what is visible for the chosen kind and item ---------- */
    function showFor(kind, item) {
      $$('[data-reserve-items]', form).forEach(function (fs) { fs.hidden = fs.getAttribute('data-reserve-items') !== kind })
      $$('[data-show-for]', root).forEach(function (el) {
        el.hidden = !kind || el.getAttribute('data-show-for').split(' ').indexOf(kind) === -1
      })
      $$('[data-show-for-item]', root).forEach(function (el) { el.hidden = !item || el.getAttribute('data-show-for-item') !== item.id })
    }

    function applyItem() {
      var kind = kindValue()
      var checked = $('input[name="itemId"]:checked', form)
      if (checked && checked.getAttribute('data-kind') !== kind) checked.checked = false
      var radio = itemRadio()
      var item = currentItem()
      showFor(kind, item)
      $('[data-reserve-item-name]', form).textContent = radio ? radio.getAttribute('data-name') : ''
      $('[data-reserve-item-price]', form).textContent = radio ? radio.getAttribute('data-price-line') : ''
      if (!item) return

      var now = jamaicaNow()
      var t = now.date
      var maxDate = booking.addDays(t, MAX_DAYS_AHEAD)

      // guests
      var lim = guestLimits(item)
      var keep = ui.guests.value
      ui.guests.textContent = ''
      var blank = new Option('Choose', '')
      ui.guests.add(blank)
      for (var g = lim.min; g <= lim.max; g++) ui.guests.add(new Option(guestsText(g), String(g)))
      if (keep && +keep >= lim.min && +keep <= lim.max) ui.guests.value = keep
      else if (lim.fixed) ui.guests.value = '2'
      else if (!guestsTouched) ui.guests.value = String(Math.min(2, lim.max))
      else ui.guests.value = ''
      var fixedEl = $('[data-reserve-guests-fixed]', form)
      fixedEl.textContent = lim.fixed || ''
      fixedEl.hidden = !lim.fixed
      ui.guests.hidden = !!lim.fixed
      $('[data-reserve-label="guests"]', form).textContent = item.kind === 'stay' || item.kind === 'package' ? 'Guests' : 'People'
      var help = ''
      if (item.kind === 'stay') help = item.name + ' is listed for up to ' + guestsText(item.guests) + '.'
      else if (item.kind === 'package' && !lim.fixed) help = 'Listed as a family villa, for up to ' + guestsText(lim.max) + '. Ask the front desk how the price changes with the number of guests.'
      else if (item.kind === 'table') help = 'For a group larger than ' + GROUP_MAX + ', write to ' + emailText + ' or phone the front desk on ' + contact.phone + '.'
      $('[data-reserve-guests-help]', form).textContent = help

      // dates
      if (item.kind === 'stay') {
        setBound(f.arrive, 'min', t); setBound(f.arrive, 'max', maxDate)
        var a = isISO(f.arrive.value) ? f.arrive.value : t
        setBound(f.depart, 'min', booking.addDays(a, 1))
        setBound(f.depart, 'max', booking.addDays(a, MAX_NIGHTS))
      } else if (item.kind === 'package') {
        var w = packageWindow(item)
        if (w) {
          setBound(f.arrive, 'min', w.earliest); setBound(f.arrive, 'max', w.latest)
          $('[data-reserve-season]', form).textContent = 'This package runs ' + longDate(w.start).replace(/^\w+ /, '') + ' to ' +
            longDate(w.end).replace(/^\w+ /, '') + '. For ' + nightsText(item.nights) + ' the latest arrival is ' + longDate(w.latest) + '.'
        }
        var out = isISO(f.arrive.value) ? booking.addDays(f.arrive.value, item.nights) : ''
        $('[data-reserve-checkout]', form).textContent = out ? 'Check-out: ' + longDate(out) + ', ' + nightsText(item.nights) : ''
      } else {
        var earliest = item.kind === 'treatment' && stayingValue() === 'no' && inSeason(t) ? booking.addDays(t, 1) : t
        setBound(f.date, 'min', earliest); setBound(f.date, 'max', maxDate)
      }

      // time
      var free = freeTime(item)
      ui.timeFree.hidden = !free
      ui.timeSelect.hidden = free
      // one element carries the test id: the one in use
      ui.timeSelect.removeAttribute('data-testid'); ui.timeFree.removeAttribute('data-testid')
      ;(free ? ui.timeFree : ui.timeSelect).setAttribute('data-testid', 'time')
      ui.timeSelect.id = free ? 'reserve-time-select' : 'reserve-time'
      ui.timeFree.id = free ? 'reserve-time' : 'reserve-time-free'
      $('[data-reserve-time-label]', form).textContent = free ? 'Preferred time' : item.kind === 'treatment' ? 'Start time' : 'Time'
      var noTimes = $('[data-reserve-no-times]', form)
      noTimes.hidden = true
      if (!free && (item.kind === 'treatment' || item.kind === 'table')) {
        var opts = timeOptions(item, f.date.value)
        var was = ui.timeSelect.value
        ui.timeSelect.textContent = ''
        ui.timeSelect.add(new Option('Choose a time', ''))
        opts.forEach(function (m) { ui.timeSelect.add(new Option(clock(m), toHM(m))) })
        if (opts.indexOf(toMin(was)) !== -1) ui.timeSelect.value = was
        if (!opts.length) { ui.timeSelect.hidden = true; noTimes.hidden = false }
      }
      var after = $('[data-reserve-time-after]', form)
      var st = toMin(timeValue(item))
      after.textContent = item.kind === 'treatment' && st !== null ? 'Finishes at ' + clock(st + item.durationMinutes) + '.' : ''

      // read the chosen dates back in words
      ;['arrive', 'depart', 'date'].forEach(function (n) {
        var el = $('[data-reserve-readback="' + n + '"]', form)
        el.textContent = isISO(f[n].value) ? 'You chose ' + longDate(f[n].value) + '.' : ''
      })
    }

    /* ---------- validation ---------- */
    function localErrors(req, item) {
      var e = {}
      if (!item) return e
      var now = jamaicaNow()
      var t = now.date
      var limitDate = booking.addDays(t, MAX_DAYS_AHEAD)
      var dateKey = item.kind === 'stay' || item.kind === 'package' ? 'arrive' : 'date'
      var v = req[dateKey]
      if (isISO(v) && v > limitDate) e[dateKey] = 'Requests can be made up to ' + longDate(limitDate) + ' (two years ahead).'
      if (item.kind === 'stay' && isISO(req.arrive) && isISO(req.depart) && booking.nights(req.arrive, req.depart) > MAX_NIGHTS) {
        e.depart = 'A request here is limited to ' + MAX_NIGHTS + ' nights. For a longer stay, write to ' + emailText + '.'
      }
      if (item.kind === 'treatment') {
        var staying = stayingValue()
        if (!staying) e.staying = 'Tell us whether you are staying at the Haven.'
        else if (staying === 'no' && v === t && inSeason(t)) {
          e.date = 'In holiday season, day guests book at least a day ahead. The earliest date is ' + longDate(booking.addDays(t, 1)) + '.'
        }
      }
      if ((item.kind === 'treatment' || item.kind === 'table') && v === t) {
        var opts = timeOptions(item, v)
        if (opts && !opts.length) e.date = 'No start times are left today in Jamaica. Choose another date.'
        var tm = toMin(req.time)
        if (tm !== null && tm <= now.minutes) {
          e.time = 'That time has already passed in Jamaica (it is now ' + clock(now.minutes) + '). Choose a later time.'
        }
      }
      if (freeTime(item) && !req.time) e.time = 'Give the time you would like. It is not confirmed until the front desk agrees it.'
      if (item.kind === 'table' && parseHours(item.hours) && !req.time) {
        var h = parseHours(item.hours)
        e.time = 'Choose a time between ' + clock(h.open) + ' and ' + clock(h.close - 30) + '. ' + item.name + ' is open ' + item.hours + '.'
      }
      if (req.guests === null) e.guests = 'Choose how many people.'
      else if ((item.kind === 'table' || item.kind === 'experience') && req.guests > GROUP_MAX) {
        e.guests = 'For a group larger than ' + GROUP_MAX + ', write to ' + emailText + ' or phone the front desk on ' + contact.phone + '.'
      }
      if (req.name.length > 100) e.name = 'Please keep your name to 100 characters or fewer.'
      if (req.notes.length > 500) e.notes = 'Please keep the note to 500 characters or fewer.'
      return e
    }
    /** Errors for one step (0 to 3), or for all steps when n is 'all'. */
    function errorsFor(n) {
      var req = collect()
      var item = currentItem()
      var all = {}
      if (!req.kind) all.kind = 'Choose what you would like to request.'
      else if (!item) all.itemId = 'Choose which one.'
      else {
        var core = booking.validate(data, req) || {}
        var local = localErrors(req, item)
        Object.keys(core).forEach(function (k) {
          all[k] = core[k]
        })
        // the more specific local message wins for time and date problems about "today"
        Object.keys(local).forEach(function (k) {
          if (!all[k] || /already passed in Jamaica|No start times are left|day guests book/.test(local[k])) all[k] = local[k]
        })
      }
      if (!f.ack.checked) all.ack = storageOK ? (root.getAttribute('data-delivery') === 'hub' ? 'Tick the box to confirm you understand this is a request, not a confirmed booking, and that it is sent to the Haven’s front desk only when you are signed in with your Haven guest login.' : 'Tick the box to confirm you understand this request is saved only in this browser.')
        : 'Tick the box to confirm you understand this request cannot be saved in this browser.'
      if (n === 'all') return all
      var out = {}
      Object.keys(all).forEach(function (k) {
        var s = stepOf(k)
        if (s === n) out[k] = all[k]
      })
      return out
    }
    function stepOf(key) {
      for (var i = 0; i < STEP_KEYS.length; i++) if (STEP_KEYS[i].indexOf(key) !== -1) return i
      return 1
    }
    function firstStepWithErrors(upTo) {
      for (var i = 0; i < upTo; i++) if (Object.keys(errorsFor(i)).length) return i
      return upTo
    }

    function fieldTarget(key) {
      if (key === 'kind') return $('input[name="kind"]:checked', form) || $('input[name="kind"]', form)
      if (key === 'itemId') {
        var fs = $('[data-reserve-items="' + kindValue() + '"]', form)
        return (fs && ($('input:checked', fs) || $('input', fs))) || $('input[name="kind"]', form)
      }
      if (key === 'staying') return $('input[name="staying"]:checked', form) || document.getElementById('reserve-staying')
      if (key === 'guests' && ui.guests.hidden) return null
      if (key === 'time') return ui.timeSelect.hidden && ui.timeFree.hidden ? f.date : document.getElementById('reserve-time')
      return document.getElementById('reserve-' + key)
    }
    function invalidEls(key) {
      if (key === 'kind' || key === 'itemId' || key === 'staying') return $$('input[name="' + key + '"]', form)
      var t = fieldTarget(key)
      return t ? [t] : []
    }
    function setFieldError(key, msg) {
      var slot = document.getElementById('reserve-error-' + key)
      if (slot) { slot.textContent = msg || ''; slot.hidden = !msg }
      invalidEls(key).forEach(function (el) {
        if (msg) el.setAttribute('aria-invalid', 'true')
        else el.removeAttribute('aria-invalid')
      })
    }
    function clearErrors() {
      ui.summary.hidden = true
      ui.summaryList.textContent = ''
      $$('.field__error', form).forEach(function (el) { el.hidden = true; el.textContent = '' })
      $$('[aria-invalid]', form).forEach(function (el) { el.removeAttribute('aria-invalid') })
    }
    function showErrors(errs) {
      clearErrors()
      var keys = Object.keys(errs)
      keys.forEach(function (key) {
        setFieldError(key, errs[key])
        var li = document.createElement('li')
        li.setAttribute('data-summary-key', key)
        var a = document.createElement('a')
        var target = fieldTarget(key)
        a.href = '#' + (target ? target.id : 'reserve-step-' + step)
        a.textContent = errs[key]
        a.addEventListener('click', function (ev) {
          ev.preventDefault()
          var t = fieldTarget(key)
          if (t) { t.focus(); if (t.scrollIntoView) t.scrollIntoView({ block: 'center' }) }
        })
        li.appendChild(a)
        ui.summaryList.appendChild(li)
      })
      ui.summary.hidden = !keys.length
      if (keys.length) {
        ui.summaryTitle.textContent = keys.length === 1 ? 'There is a problem' : 'There are ' + keys.length + ' problems'
        ui.summaryTitle.focus()
      }
    }
    /** After an edit: clear a fixed error at once; show a new one only on blur (BOOKING-SPEC section 8). */
    function recheck(key, showNew) {
      var errs = errorsFor(stepOf(key))
      var slot = document.getElementById('reserve-error-' + key)
      var showing = slot && !slot.hidden
      if (!errs[key]) { if (showing) setFieldError(key, '') }
      else if (showNew || showing) setFieldError(key, errs[key])
      refreshSummary()
    }
    /** Keeps the error summary true while it is showing: a corrected field's entry is removed, a changed message is
        updated, and the count is restated. Focus does not move, so someone typing keeps their place. */
    function refreshSummary() {
      if (ui.summary.hidden) return
      $$('[data-summary-key]', ui.summaryList).forEach(function (li) {
        var key = li.getAttribute('data-summary-key')
        var now = errorsFor(stepOf(key))[key]
        if (!now) li.parentNode.removeChild(li)
        else if (li.firstChild.textContent !== now) li.firstChild.textContent = now
      })
      var left = ui.summaryList.children.length
      if (!left) { ui.summary.hidden = true; return }
      ui.summaryTitle.textContent = left === 1 ? 'There is a problem' : 'There are ' + left + ' problems'
    }

    /* ---------- running estimate ---------- */
    function estimate() {
      var req = collect()
      var item = currentItem()
      var linesEl = $('[data-reserve-estimate-lines]', root)
      var notesEl = $('[data-reserve-estimate-notes]', root)
      linesEl.textContent = ''
      notesEl.textContent = ''
      var q = null
      if (item) { try { q = booking.quote(data, req) } catch (e) { q = null } }
      var sentence
      if (q && typeof q.total === 'number' && isFinite(q.total)) {
        ;(q.lines || []).forEach(function (l) {
          var dt = document.createElement('dt'); dt.textContent = l.label
          var dd = document.createElement('dd'); dd.textContent = money(l.amount)
          linesEl.appendChild(dt); linesEl.appendChild(dd)
        })
        var shown = (q.estimate ? 'From ' : '') + money(q.total)
        ui.total.textContent = shown
        ui.totalNote.textContent = q.totalNote ? q.totalNote : ''
        sentence = 'Estimate ' + estimateWords(q) + (item.kind === 'stay' ? ' for ' + nightsText(booking.nights(req.arrive, req.depart)) : '') + '.'
      } else {
        sentence = item && (item.kind === 'stay' || item.kind === 'package') ? 'Choose your dates to see an estimate.' : 'Choose the details to see an estimate.'
        ui.total.textContent = sentence
        ui.totalNote.textContent = ''
      }
      ;((q && q.notes) || []).forEach(function (n) {
        if (/US dollars/.test(n)) return // stated once on the page already
        var li = document.createElement('li'); li.textContent = n; notesEl.appendChild(li)
      })
      announceSoon(sentence)
      return q
    }
    function announceSoon(text) {
      if (announceTimer) clearTimeout(announceTimer)
      announceTimer = setTimeout(function () {
        if (text !== lastAnnounced && step >= 1 && step <= 3) { ui.announce.textContent = text; lastAnnounced = text }
      }, 300)
    }

    /* ---------- review and confirmation summaries ---------- */
    /* The review, the saved screen and the email text all come from booking-core, so they say the same thing. */
    function summaryRows(rec) { return booking.requestRows(rec) }
    function renderSummary(container, rec, editable) {
      container.textContent = ''
      summaryRows(rec).forEach(function (group) {
        var wrap = document.createElement('div'); wrap.className = 'reserve-summary__group'
        var h = document.createElement('h3'); h.className = 'reserve-summary__title'; h.textContent = group.title
        wrap.appendChild(h)
        var dl = document.createElement('dl'); dl.className = 'reserve-summary__list'
        group.rows.forEach(function (r) {
          var row = document.createElement('div'); row.className = 'reserve-summary__row'
          var dt = document.createElement('dt'); dt.textContent = r[0]
          var dd = document.createElement('dd'); dd.textContent = r[1]
          row.appendChild(dt); row.appendChild(dd); dl.appendChild(row)
        })
        wrap.appendChild(dl)
        if (editable) {
          var b = document.createElement('button')
          b.type = 'button'; b.className = 'button button--text reserve-summary__edit'
          b.textContent = 'Edit'
          b.setAttribute('aria-label', 'Edit ' + group.title.toLowerCase())
          b.addEventListener('click', function () { go(group.step, true) })
          wrap.appendChild(b)
        }
        container.appendChild(wrap)
      })
    }
    function record() {
      var req = collect()
      var item = currentItem()
      var rec = {}
      Object.keys(req).forEach(function (k) { rec[k] = req[k] })
      var radio = itemRadio()
      rec.itemName = radio ? radio.getAttribute('data-name') : item ? item.name : ''
      rec.staying = item && item.kind === 'treatment' ? stayingValue() : null
      rec.timeStatus = !item ? null
        : item.kind === 'treatment' || (item.kind === 'table' && !freeTime(item)) ? 'within-hours'
        : freeTime(item) ? 'to-be-confirmed'
        : item.kind === 'experience' ? (FIXED_TIMING[item.id] ? 'fixed-by-item' : 'to-be-confirmed') : null
      rec.endTime = item && item.kind === 'treatment' && toMin(req.time) !== null ? toHM(toMin(req.time) + item.durationMinutes) : null
      var q = null
      try { q = booking.quote(data, req) } catch (e) { q = null }
      rec.quote = q
      rec.total = q ? q.total : null
      rec.currency = 'USD'
      rec.timeZone = TZ
      rec.delivery = 'local'
      return rec
    }
    function detailsText(rec) { return booking.requestText(rec, root.getAttribute('data-delivery') === 'hub') }
    /** "From US$145 — price per person or per group to be confirmed" */
    function estimateWords(q) {
      return (q.estimate ? 'From ' : '') + money(q.total) + (q.totalNote ? ' — ' + q.totalNote : '')
    }

    /* ---------- steps and routing ---------- */
    function hashFor(n) { return n === 0 ? '#choose' : '#step-' + n }
    function go(n, focus, focusField, errs) {
      pendingFocus = { focus: focus !== false, field: focusField, errs: errs }
      if (window.location.hash === hashFor(n)) route()
      else window.location.hash = hashFor(n)
    }
    var pendingFocus = { focus: false }

    function route() {
      var focus = pendingFocus
      pendingFocus = { focus: true }
      var h = window.location.hash
      var m = /^#saved-(.+)$/.exec(h)
      if (m) {
        var rec = null
        try { rec = booking.get(decodeURIComponent(m[1])) } catch (e) { rec = null }
        if (rec) { showSaved(rec, focus.focus); return }
        notice([textNode('We could not find that request in this browser. '), linkNode('my-stays.html', 'Open My stays')])
        window.location.replace('#' + (itemRadio() ? 'step-1' : 'choose'))
        return
      }
      var want = h === '#step-1' ? 1 : h === '#step-2' ? 2 : h === '#step-3' ? 3 : h === '#choose' ? 0 : (itemRadio() ? 1 : 0)
      var n = firstStepWithErrors(want)
      if (n !== want && /^#(step-\d|choose)$/.test(h)) { window.location.replace(hashFor(n)); return }
      render(n, focus.focus, focus.field)
      if (focus.errs && n === step) showErrors(focus.errs)
    }

    function render(n, focus, focusField) {
      step = n
      ui.saved.hidden = true
      form.hidden = false
      ui.progress.hidden = false
      ui.steps.forEach(function (s) { s.hidden = s.getAttribute('data-reserve-step') !== String(n) })
      // The first screen (choosing what to request) is part of step 1 of 3, so step 1 is marked there too.
      var marked = String(n === 0 ? 1 : n)
      ui.markers.forEach(function (mk) {
        if (mk.getAttribute('data-reserve-marker') === marked) mk.setAttribute('aria-current', 'step')
        else mk.removeAttribute('aria-current')
      })
      ui.back.hidden = n === 0
      ui.next.hidden = n === 3
      ui.submit.hidden = n !== 3
      ui.estimate.hidden = n === 0
      clearErrors()
      applyItem()
      estimate()
      if (n === 3) renderSummary($('[data-reserve-review]', form), record(), true)
      // Step 1 names the item with "for", not a second colon: "Step 1 of 3: Your request for Sea Grape Suite".
      var itemName = n === 1 ? ($('[data-reserve-item-name]', form).textContent || '').trim() : ''
      var title = itemName ? STEP_TITLES[1] + ' for ' + itemName : STEP_TITLES[n]
      document.title = title + ' — ' + brand
      if (focus) {
        ui.announce.textContent = title
        lastAnnounced = title
        var target = focusField && document.getElementById(focusField)
        if (target && !target.hidden) target.focus()
        else { var hd = document.getElementById('reserve-step-' + n); if (hd) hd.focus() }
      }
      if (savedRef) {
        ui.submit.disabled = true
        ui.submit.textContent = 'Saved'
        notice([textNode('This request is already saved as ' + savedRef + '. '), linkNode('#saved-' + encodeURIComponent(savedRef), 'Show it'),
          textNode(', or '), linkNode('reserve.html', 'start a new request'), textNode('.')])
        return
      }
      saveDraft()
    }

    function continueFrom() {
      var errs = errorsFor(step)
      if (Object.keys(errs).length) { showErrors(errs); return }
      notice(null)
      go(step + 1, true)
    }

    function save() {
      if (busy || savedRef) return
      var errs = errorsFor('all')
      var keys = Object.keys(errs)
      if (keys.length) {
        var first = Math.min.apply(null, keys.map(stepOf))
        var only = {}
        keys.forEach(function (k) { if (stepOf(k) === first) only[k] = errs[k] })
        if (first !== step) go(first, false, null, only)
        else showErrors(only)
        return
      }
      var rec = record()
      if (!storageOK) { showSaved(rec, true); return }
      busy = true
      ui.submit.disabled = true
      ui.submit.textContent = 'Saving'
      Promise.resolve()
        .then(function () { return booking.submitReservation(rec) })
        .then(function (saved) {
          var ref = saved && (saved.ref || saved.reference)
          clearDraft()
          if (ref) savedRef = String(ref)
          if (ref) window.location.replace('#saved-' + encodeURIComponent(ref))
          else showSaved(saved || rec, true)
        })
        .catch(function (err) {
          busy = false
          ui.submit.disabled = false
          ui.submit.textContent = 'Save my request'
          // Blocked or full storage: the request is finished but was not kept, so the guest gets it to copy or email.
          if (err && (err.code === 'storage-unavailable' || err.code === 'storage-full')) { showSaved(rec, true); return }
          var msg = (err && err.message) || 'Your request was not saved.'
          notice([textNode(msg + ' Nothing you entered has been lost. '), linkNode('my-stays.html', 'Open My stays')], true)
        })
    }

    /** The last screen. Without a reference nothing was saved: it says so, and shows no reference and no "saved" wording. */
    function showSaved(rec, focus) {
      step = 'saved'
      var local = !rec.delivery || rec.delivery === 'local'
      var hasRef = !!rec.ref
      ui.steps.forEach(function (s) { s.hidden = true })
      form.hidden = true
      ui.progress.hidden = true
      ui.estimate.hidden = true
      ui.saved.hidden = false
      $$('[data-delivery-local]', root).forEach(function (el) { el.hidden = !local || !hasRef })
      $('[data-reserve-unsaved]', ui.saved).hidden = hasRef
      $$('[data-reserve-if-saved]', ui.saved).forEach(function (el) { el.hidden = !hasRef })
      $$('[data-reserve-if-unsaved]', ui.saved).forEach(function (el) { el.hidden = hasRef })
      var title = hasRef ? 'Request saved' : 'Request not saved'
      $('[data-reserve-saved-title]', ui.saved).textContent = title
      $('[data-reserve-ref-block]', ui.saved).hidden = !hasRef
      $('[data-reserve-reference]', ui.saved).textContent = rec.ref || ''
      $('[data-reserve-my-stays]', ui.saved).hidden = !hasRef
      $('[data-reserve-mailto]', ui.saved).href = booking.requestMailto(rec, contact.email, root.getAttribute('data-delivery') === 'hub')
      renderSummary($('[data-reserve-saved-summary]', ui.saved), rec, false)
      var est = rec.quote && typeof rec.quote.total === 'number'
      if (est) {
        var p = document.createElement('p')
        p.className = 'reserve-saved__estimate'
        p.textContent = 'Estimate: ' + estimateWords(rec.quote) + '. This is not a quote or a charge. Nothing is charged.'
        $('[data-reserve-saved-summary]', ui.saved).appendChild(p)
      }
      $('[data-reserve-saved-policy]', ui.saved).hidden = rec.kind !== 'stay'
      $('[data-reserve-saved-scope]', ui.saved).hidden = rec.kind === 'stay'
      ui.saved._rec = rec
      document.title = title + ' — ' + brand
      if (focus) $('[data-reserve-saved-title]', ui.saved).focus()
    }

    /* ---------- notices ---------- */
    function textNode(t) { return document.createTextNode(t) }
    function linkNode(hrefValue, text) { var a = document.createElement('a'); a.href = hrefValue; a.textContent = text; return a }
    function notice(nodes, focus) {
      ui.notice.textContent = ''
      if (!nodes || !nodes.length) { ui.notice.hidden = true; return }
      var p = document.createElement('p')
      nodes.forEach(function (n) { p.appendChild(typeof n === 'string' ? textNode(n) : n) })
      ui.notice.appendChild(p)
      ui.notice.hidden = false
      if (focus) { ui.notice.setAttribute('tabindex', '-1'); ui.notice.focus() }
    }
    function addNotice(nodes) {
      var p = document.createElement('p')
      nodes.forEach(function (n) { p.appendChild(typeof n === 'string' ? textNode(n) : n) })
      ui.notice.appendChild(p)
      ui.notice.hidden = false
    }

    /* ---------- copy ---------- */
    function copy(text, done) {
      var fallback = function () {
        var box = $('[data-reserve-copy-fallback]', ui.saved)
        var ta = $('[data-reserve-copy-text]', ui.saved)
        ta.value = text
        box.hidden = false
        ta.focus(); ta.select()
        ui.announce.textContent = 'Select the text and press Ctrl+C or Cmd+C to copy it.'
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { ui.announce.textContent = done }, fallback)
      } else fallback()
    }

    /* ---------- draft (choices only; contact details stay in memory, BOOKING-SPEC section 4) ---------- */
    function saveDraft() {
      if (step === 'saved') return
      writeDraft({
        v: 1, fromItem: link.item, fromKind: link.kind,
        kind: kindValue(), itemId: (itemRadio() || {}).value || '',
        arrive: f.arrive.value, depart: f.depart.value, date: f.date.value,
        time: ui.timeSelect.value, timeFree: ui.timeFree.value,
        guests: ui.guests.value, guestsTouched: guestsTouched, staying: stayingValue(), transfer: f.transfer.checked,
      })
    }
    function check(name, value) {
      var el = $$('input[name="' + name + '"]', form).filter(function (r) { return r.value === value })[0]
      if (el) el.checked = true
      return el
    }

    /* ---------- start: draft, then the link ---------- */
    function restore() {
      var d = readDraft()
      if (d && d.v === 1 && d.fromItem === link.item && d.fromKind === link.kind) {
        if (d.kind) check('kind', d.kind)
        if (d.itemId) check('itemId', d.itemId)
        f.arrive.value = d.arrive || ''; f.depart.value = d.depart || ''; f.date.value = d.date || ''
        if (d.staying) check('staying', d.staying)
        f.transfer.checked = !!d.transfer
        guestsTouched = !!d.guestsTouched
        applyItem()
        if (d.guests) ui.guests.value = d.guests
        ui.timeFree.value = d.timeFree || ''
        applyItem()
        if (d.time) ui.timeSelect.value = d.time
        return
      }
      var t = jamaicaNow().date
      var ignored = []
      var radio = null
      if (link.item) {
        radio = $$('input[name="itemId"]', form).filter(function (r) { return r.value === link.item })[0]
        if (radio) { check('kind', radio.getAttribute('data-kind')); radio.checked = true }
        else {
          if (link.kind) check('kind', link.kind)
          ignored.push('We could not find that one. Choose from the list.')
        }
      } else if (link.kind) check('kind', link.kind)
      var item = currentItem()
      if (item) {
        var dateKeys = item.kind === 'stay' ? ['arrive', 'depart'] : item.kind === 'package' ? ['arrive'] : ['date']
        dateKeys.forEach(function (k) {
          var v = params.get(k)
          if (v === null || v === '') return
          if (!isISO(v)) ignored.push('We ignored the date in the link because it is not a real date.')
          else if (v < t) ignored.push('We ignored the date in the link because it has already passed.')
          else f[k].value = v
        })
        applyItem()
        var gp = params.get('guests')
        if (gp !== null && gp !== '') {
          var lim = guestLimits(item)
          var n = /^\d+$/.test(gp) ? parseInt(gp, 10) : NaN
          if (!(n >= 1)) ignored.push('We ignored the guest number in the link.')
          else if (lim.fixed) ignored.push((item.kind === 'package' ? 'These packages are' : 'This treatment is') + ' for two, so we ignored the guest number in the link.')
          else if (n > lim.max && item.kind === 'stay') {
            guestsTouched = true
            ui.guests.value = ''
            stayTooSmall(item, n)
          } else if (n > lim.max) ignored.push('We ignored the guest number in the link.')
          else { ui.guests.value = String(n); guestsTouched = true }
        }
      }
      if (ignored.length) notice([ignored.filter(function (x, i) { return ignored.indexOf(x) === i }).join(' ')])
    }
    /** A link asked for more guests than the room holds: name the rooms that fit, keeping the dates. */
    function stayTooSmall(item, n) {
      var fits = (data.stays || []).filter(function (s) { return s.guests >= n })
      var nodes = [item.name + ' is listed for up to ' + guestsText(item.guests) + '. ']
      if (!fits.length) {
        var most = Math.max.apply(null, (data.stays || []).map(function (s) { return s.guests }))
        nodes.push('No single room or villa is listed for more than ' + guestsText(most) + '. For a larger group, write to ' + emailText + '.')
      } else {
        fits.forEach(function (s, i) {
          var q = new URLSearchParams()
          q.set('item', s.id)
          if (f.arrive.value) q.set('arrive', f.arrive.value)
          if (f.depart.value) q.set('depart', f.depart.value)
          q.set('guests', String(n))
          nodes.push(linkNode('reserve.html?' + q.toString(), s.name))
          nodes.push(' (up to ' + s.guests + ')' + (i < fits.length - 2 ? ', ' : i === fits.length - 2 ? ' and ' : ''))
        })
        nodes.push(' ' + (fits.length === 1 ? 'fits ' : 'fit ') + guestsText(n) + '.')
      }
      addNotice(nodes)
    }

    /* ---------- events ---------- */
    form.addEventListener('change', function (ev) {
      var name = ev.target.name
      if (name === 'kind') {
        var r = itemRadio()
        if (!r) { var c = $('input[name="itemId"]:checked', form); if (c) c.checked = false }
      }
      if (name === 'guests') guestsTouched = true
      applyItem()
      estimate()
      var key = name === 'timeFree' ? 'time' : name
      if (key && key !== 'ack') recheck(key, false)
      if (key === 'ack' && f.ack.checked) setFieldError('ack', '')
      saveDraft()
    })
    form.addEventListener('input', function (ev) {
      var name = ev.target.name
      if (!name) return
      dirty[name] = true
      if (name === 'name' || name === 'email' || name === 'phone' || name === 'notes') recheck(name, false)
    })
    form.addEventListener('focusout', function (ev) {
      var name = ev.target.name
      if (dirty[name] && (name === 'name' || name === 'email' || name === 'phone' || name === 'notes')) recheck(name, true)
    })
    form.addEventListener('submit', function (ev) {
      ev.preventDefault()
      if (step === 3) save()
      else continueFrom()
    })
    ui.back.addEventListener('click', function () { if (step > 0) go(step - 1, true) })
    $('[data-reserve-change]', form).addEventListener('click', function () { go(0, true) })
    $('[data-reserve-copy-ref]', ui.saved).addEventListener('click', function () {
      copy(($('[data-reserve-reference]', ui.saved).textContent || ''), 'Reference copied')
    })
    $('[data-reserve-copy-details]', ui.saved).addEventListener('click', function () {
      if (ui.saved._rec) copy(detailsText(ui.saved._rec), 'Request details copied')
    })
    window.addEventListener('hashchange', route)

    restore()
    pendingFocus = { focus: false }
    route()
  }

  if (document.readyState === 'complete') start()
  else {
    document.addEventListener('DOMContentLoaded', start)
    window.addEventListener('load', start)
  }
})()
