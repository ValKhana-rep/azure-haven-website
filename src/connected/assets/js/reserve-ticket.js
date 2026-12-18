/* Azure Haven: the reservation form sends its request to the Haven's Helpdesk as a ticket (CONNECTED BUILD only).
   Level 2 (S3-9). Classic deferred script, IIFE, shares only window.AH. It is in src/connected/assets/js, so the public
   site never carries it; in the public site and without the reserve form it does nothing at all.
   It wraps AH.booking.submitReservation (booking-core.js must load first): the request is still saved in this browser
   first, then a Helpdesk ticket is created through the native portal endpoint, with the booking reference in the subject.
   Idempotent: a second press while a send is in flight returns the same promise; a retry after a failed send reuses the
   saved record; before a create, the server is asked (the owner lookup, by reference) for this guest's ticket for it. The
   create carries the reference as acc_request_ref, and the server keeps one ticket per reference.
   The pending reference (the saved record whose ticket is not created yet) is kept in this browser under PENDING_KEY as
   reference -> fingerprint of the request, so a retry after a page reload reuses the same record and reference. No name,
   email, phone or note is kept there, and no code or token.
   My stays (connected): the page gets a "sent" or "not yet sent" line per saved request (decorateStays).
   Every URL is a same-origin path. No host, no XMLHttpRequest. The fetch( calls here are the owner lookup, the create and
   the sign-in token read (see notes). */
(function () {
  'use strict'

  var TICKET_TYPE = 'Booking' // the Helpdesk ticket type for booking-category requests (C2)
  var NEW_URL = '/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new'
  // The owner lookup (ACC whitelisted GET): {"ticket": name} or {"ticket": null} for the signed-in guest's own ticket only.
  var FIND_URL = '/api/method/ai_call_center.api.ticket_ref.find_my_ticket'
  var PORTAL_URL = '/help/my-tickets' // read once for the sign-in token when the page has none
  var MY_TICKETS = '/help/my-tickets'
  var SENT_KEY = 'azurehaven.sent.v1'
  var PENDING_KEY = 'azurehaven.pending.v1'
  var UNKNOWN_KEY = 'azurehaven.unknown.v1' // references whose create got no clear reply: checked on the next visit
  var TIMEOUT_MS = 10000
  var REF_RE = /^AH-[A-Z0-9]{6}$/
  var UNKNOWN = 'We have not had a clear reply from the Haven, so we cannot yet tell whether your request arrived. It is saved in this browser and is checked again on your next visit or when you send it again. The Haven will not get two tickets for it.'
  var FAILED = 'We could not send your request to the Haven, so the front desk does not have it yet. It is still saved in this browser. Sign in with your Haven guest login and send it from My tickets, or phone the front desk.'

  /* ---------------- pure helpers (also loaded in Node by the tests) ---------------- */

  function coded(code, message) { var e = new Error(message); e.code = code; return e }
  function normRef(ref) { return String(ref || '').trim().toUpperCase() }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }
  /** A failure where the create may have been processed: no reply, a dropped connection, or a 5xx. */
  function isAmbiguous(err) {
    return !!err && (err.code === 'timeout' || err.code === 'network' || /^http-5\d\d$/.test(String(err.code)))
  }
  function validRef(ref) {
    if (!REF_RE.test(ref)) throw coded('bad-ref', 'The booking reference is not in the expected form.')
    return ref
  }

  /** The request as label/value pairs, empty values left out. Facts only, from the saved record. */
  function linesFor(rec) {
    var q = rec.quote && typeof rec.quote.total === 'number' ? rec.quote : null
    var rows = [
      ['Booking reference', rec.ref],
      ['Request', rec.itemName || rec.itemId],
      ['Kind', rec.kind],
      ['Arrival date', rec.arrive],
      ['Departure date', rec.depart],
      ['Date', rec.date],
      ['Start time', rec.time],
      ['Guests', rec.guests === null || rec.guests === undefined ? '' : String(rec.guests)],
      ['Staying at the Haven', rec.staying === 'yes' ? 'Yes' : rec.staying === 'no' ? 'No (day guest)' : ''],
      ['Airport transfer requested', rec.transfer ? 'Yes' : ''],
      ['Name', rec.name],
      ['Email', rec.email],
      ['Phone', rec.phone],
      ['Note for the desk', rec.notes],
      ['Estimate (not a quote; nothing is charged)', q ? 'US$' + Math.round(q.total) + (q.estimate ? ' or more' : '') : ''],
    ]
    return rows.filter(function (r) { return r[1] !== '' && r[1] !== undefined && r[1] !== null })
  }

  /** Subject: "Booking request AH-7K3M9Q: Sea Grape Suite". The subject is for staff reading; recovery never searches it. */
  function subjectFor(rec) {
    var ref = validRef(normRef(rec.ref))
    var item = String(rec.itemName || rec.kind || 'Request').slice(0, 80)
    return 'Booking request ' + ref + ': ' + item
  }

  /** Description: one paragraph per fact, every value escaped. */
  function descriptionFor(rec) {
    return linesFor(rec).map(function (r) { return '<p><strong>' + esc(r[0]) + ':</strong> ' + esc(r[1]) + '</p>' }).join('')
  }

  /** The body of helpdesk.helpdesk.doctype.hd_ticket.api.new (the portal's own call). acc_request_ref is the atomic
      idempotency key: the server holds one ticket per reference per guest, so a second create gets UniqueValidationError. */
  function buildTicketPayload(rec) {
    return {
      doc: {
        subject: subjectFor(rec), description: descriptionFor(rec), ticket_type: TICKET_TYPE,
        acc_request_ref: validRef(normRef(rec.ref)),
      },
      attachments: [],
    }
  }

  /** The owner lookup URL for a reference. The server matches acc_request_ref for the signed-in guest only, so the
      subject text (which a guest or staff member may edit) plays no part. */
  function buildLookupUrl(ref) {
    return FIND_URL + '?ref=' + encodeURIComponent(validRef(normRef(ref)))
  }

  /** The ticket name for a reference, or null when this guest has none for it yet. The reply is {message: {ticket}}, where
      ticket is a name or null. Any other reply, and any non-200 or transport failure, is a failed lookup: it rejects with
      code 'unknown', so nothing is created and the request stays unknown (never cleared, never marked sent). */
  function lookupTicket(ref, io) {
    return io.get(buildLookupUrl(ref)).then(function (reply) {
      var m = reply && reply.message
      var shaped = !!m && typeof m === 'object' && Object.prototype.hasOwnProperty.call(m, 'ticket') &&
        (m.ticket === null || (typeof m.ticket === 'string' && m.ticket !== ''))
      if (!shaped) throw coded('unknown', UNKNOWN)
      return m.ticket
    }, function () {
      throw coded('unknown', UNKNOWN)
    })
  }

  /**
   * Creates the ticket, unless this guest already has one for the reference. io.get(url) and io.post(path, body) return a
   * Promise of the JSON reply (they reject with err.code, and err.excType from the server's exc_type on an error reply).
   * Resolves to the ticket name. A failed owner lookup (any non-200, transport failure or malformed reply) rejects with
   * 'unknown' and no create is sent. A duplicate-reference refusal means an earlier create holds the reference (still
   * processing, or done), so the owner lookup is asked again. A failure with no clear reply rejects with code 'unknown':
   * the create may have happened, and so may a 200 create reply with no ticket name. A refusal (4xx, not a duplicate)
   * rejects as itself: no ticket was made.
   */
  function sendTicket(rec, io) {
    var ref = validRef(normRef(rec.ref))
    return lookupTicket(ref, io).then(function (name) {
      if (name) return name
      return io.post(NEW_URL, buildTicketPayload(rec)).then(
        function (made) {
          var doc = made && made.message
          if (!doc || typeof doc.name !== 'string' || !doc.name) throw coded('unknown', UNKNOWN) // may have committed
          return doc.name
        },
        function (err) {
          if (!err || err.excType !== 'UniqueValidationError') throw err
          return lookupTicket(ref, io).then(function (again) {
            if (again) return again
            throw coded('unknown', UNKNOWN)
          })
        }
      )
    }).catch(function (err) {
      if (err && err.code !== 'unknown' && isAmbiguous(err)) throw coded('unknown', UNKNOWN)
      throw err
    })
  }

  /**
   * On a later visit: resolves each saved request whose delivery was unknown by sending its create again (sendTicket, the
   * same reference, so the server's one-ticket rule decides). Resolves to { found: { ref: name }, settled: [ref] }.
   * found: the ticket exists now. settled: the create was refused (not a duplicate), so no ticket was made; the request
   * stays saved and pending for a retry. Anything else stays unknown. An empty lookup never clears an unknown delivery.
   */
  function checkUnknown(records, io) {
    var out = { found: {}, settled: [] }
    return Promise.all(records.map(function (rec) {
      var ref = normRef(rec.ref)
      return Promise.resolve().then(function () { return sendTicket(rec, io) }).then(function (name) {
        out.found[ref] = name
      }, function (err) {
        if (err && err.code !== 'unknown') out.settled.push(ref)
      })
    })).then(function () { return out })
  }

  /** A stable text of a value: object keys sorted, so the same form values always give the same text. */
  function stableText(v) {
    if (Array.isArray(v)) return '[' + v.map(stableText).join(',') + ']'
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined }).map(function (k) {
        return JSON.stringify(k) + ':' + stableText(v[k])
      }).join(',') + '}'
    }
    return JSON.stringify(v === undefined ? null : v)
  }
  /** A 32-bit FNV-1a hash of the request. It tells a retry of the same request from an edited one; it is not a copy of
      the request, and it cannot be read back into one. */
  function fingerprint(record) {
    var str = stableText(record)
    var h = 0x811c9dc5
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) }
    return (h >>> 0).toString(16)
  }
  /** The My stays state of one saved request: 'sent', 'checking' (delivery unknown), 'unsent' (saved here, not yet
      sent) or 'none' (withdrawn). */
  function stayState(ref, sent, withdrawn, unknown) {
    if (withdrawn) return 'none'
    if (sent && Object.prototype.hasOwnProperty.call(sent, normRef(ref))) return 'sent'
    return unknown && unknown.indexOf(normRef(ref)) !== -1 ? 'checking' : 'unsent'
  }
  /** The one status line of a saved request on the reserve page: 'sent', 'checking', or null for none. Sent wins over
      unknown, so the page never shows both. */
  function savedStatus(ref, sent, unknown) {
    var s = stayState(ref, sent, false, unknown)
    return s === 'sent' || s === 'checking' ? s : null
  }

  /**
   * The submitReservation replacement. deps (all but save and send optional):
   *   save(record) -> Promise(saved record, with ref); send(saved) -> Promise(name); markSent(ref, name);
   *   loadPending() -> { ref: fingerprint } persisted by an earlier page; storePending(map) persists it;
   *   find(ref) -> the saved record in this browser, or null (a reload has no in-memory copy, so the store is asked);
   *   setUnknown(ref, on) keeps the delivery-unknown flag (optional).
   * Returns the function that reserve.js calls.
   */
  function makeSubmit(deps) {
    var loadPending = deps.loadPending || function () { return {} }
    var storePending = deps.storePending || function () {}
    var find = deps.find
    var inflight = null // the promise of the send in progress: a second press gets the same one
    var pending = {} // ref -> fingerprint: saved here, ticket not created yet; a retry of the SAME request reuses that ref
    var loaded = loadPending()
    Object.keys(loaded || {}).forEach(function (ref) { pending[ref] = loaded[ref] })
    var inThisPage = {} // ref -> saved record, for a page where deps.find is not given

    function persist() {
      try { storePending(pending) } catch (e) { /* a reload then saves a second copy: rare, and the guest sees the copy in My stays */ }
    }
    /** The saved record a retry of this request reuses, or null when there is none (or it was withdrawn or deleted). */
    function reusable(fp) {
      var out = null
      var pruned = false
      Object.keys(pending).forEach(function (ref) {
        if (out || pending[ref] !== fp) return
        var saved
        try { saved = find ? find(ref) : inThisPage[ref] } catch (e) { return } // unreadable now: the entry stays pending
        if (saved && saved.status !== 'withdrawn') { out = saved; return }
        // withdrawn or deleted: nothing to retry, and it must not hide a live entry for the same request
        delete pending[ref]
        delete inThisPage[ref]
        pruned = true
      })
      if (pruned) persist()
      return out
    }

    return function submitReservation(record) {
      if (inflight) return inflight
      // The guest may have edited the form after a failed send: an edited request is saved and sent as it now reads.
      var fp = fingerprint(record)
      inflight = Promise.resolve(reusable(fp) || deps.save(record))
        .then(function (saved) {
          pending[saved.ref] = fp
          inThisPage[saved.ref] = saved
          persist()
          return new Promise(function (resolve) { resolve(deps.send(saved)) }).then(
            function (name) {
              delete pending[saved.ref]
              delete inThisPage[saved.ref]
              persist()
              try { if (deps.setUnknown) deps.setUnknown(saved.ref, false) } catch (e) { /* the flag is cleared on the next visit */ }
              // The ticket exists already: a failure to note it on this page must not turn the send into a failure.
              try { deps.markSent(saved.ref, name) } catch (e) { /* My stays shows it as not yet sent in this browser only */ }
              return Object.assign({}, saved, { delivery: 'sent', ticket: name })
            },
            function (err) {
              // a send failure keeps the saved record for the retry; the guest sees the fallback, not a storage error
              if (err && err.code === 'storage-unavailable') throw err
              if (err && err.code === 'unknown') {
                // no clear reply: the ticket may exist. Shown as checking, not as not sent; the retry or a later visit resolves it.
                try { if (deps.setUnknown) deps.setUnknown(saved.ref, true) } catch (e) { /* shown as not yet sent on this page only */ }
                throw err
              }
              throw coded('send-failed', FAILED)
            }
          )
        })
        .then(
          function (out) { inflight = null; return out },
          function (err) { inflight = null; throw err }
        )
      return inflight
    }
  }

  var api = {
    TICKET_TYPE: TICKET_TYPE, NEW_URL: NEW_URL, FIND_URL: FIND_URL, FAILED: FAILED, PENDING_KEY: PENDING_KEY,
    subjectFor: subjectFor, descriptionFor: descriptionFor, buildTicketPayload: buildTicketPayload,
    buildLookupUrl: buildLookupUrl, sendTicket: sendTicket, checkUnknown: checkUnknown, makeSubmit: makeSubmit,
    normRef: normRef, fingerprint: fingerprint, stayState: stayState, savedStatus: savedStatus,
    isAmbiguous: isAmbiguous, UNKNOWN: UNKNOWN,
  }

  /* ---------------- browser wiring (not reached in Node) ---------------- */

  var tokenPromise = null
  /** The Frappe sign-in token. The Helpdesk pages carry it as window.csrf_token; without one on this page it is read
      once from the portal page of the same origin. Unverified on the Hub: see the commit message. */
  function token() {
    if (window.csrf_token) return Promise.resolve(window.csrf_token)
    if (!tokenPromise) {
      tokenPromise = fetch(PORTAL_URL, { credentials: 'same-origin', headers: { Accept: 'text/html' }, cache: 'no-store' })
        .then(function (r) { return r.ok ? r.text() : '' })
        .then(function (html) {
          var m = /csrf_token["']?\s*[:=]\s*["']([A-Za-z0-9_\-]{8,})["']/.exec(html || '')
          if (!m) throw coded('no-session', FAILED)
          return m[1]
        })
        .catch(function () { tokenPromise = null; throw coded('no-session', FAILED) })
    }
    return tokenPromise
  }

  /** One same-origin request with a timeout. An error reply keeps the server's exception class (exc_type, e.g.
      UniqueValidationError), never its text. */
  function call(url, init) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null
    var timer = ctrl ? setTimeout(function () { ctrl.abort() }, TIMEOUT_MS) : null
    init.credentials = 'same-origin'
    init.cache = 'no-store'
    if (ctrl) init.signal = ctrl.signal
    return fetch(url, init).then(function (r) {
      if (r.ok) return r.json()
      return r.json().catch(function () { return {} }).then(function (body) {
        var e = coded('http-' + r.status, FAILED)
        e.excType = body && typeof body.exc_type === 'string' ? body.exc_type : ''
        throw e
      })
    }).finally(function () { if (timer) clearTimeout(timer) })
  }
  /** Maps a transport failure to a code: an aborted request got no reply, so the server may still have processed it. */
  function transport(p) {
    return p.catch(function (err) {
      if (err && err.code) throw err
      throw err && err.name === 'AbortError' ? coded('timeout', FAILED) : coded('network', FAILED)
    })
  }
  /** The owner lookup: GET, no token needed (the session cookie identifies the guest). */
  function getJson(url) {
    return transport(call(url, { method: 'GET', headers: { Accept: 'application/json' } }))
  }
  /** The create: POST with the sign-in token. */
  function postJson(path, body) {
    return transport(token().then(function (csrf) {
      return call(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Frappe-CSRF-Token': csrf },
        body: JSON.stringify(body),
      })
    }))
  }

  function readSent() { try { return JSON.parse(window.localStorage.getItem(SENT_KEY) || '{}') || {} } catch (e) { return {} } }
  function writeSent(map) { try { window.localStorage.setItem(SENT_KEY, JSON.stringify(map)) } catch (e) { /* the sent view is lost on this browser only */ } }
  /** reference -> fingerprint, only references that are well formed and fingerprints that are strings. */
  function readPending() {
    var out = {}
    try {
      var raw = JSON.parse(window.localStorage.getItem(PENDING_KEY) || '{}')
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        Object.keys(raw).forEach(function (ref) { if (REF_RE.test(ref) && typeof raw[ref] === 'string') out[ref] = raw[ref] })
      }
    } catch (e) { /* unreadable: nothing is pending, and a retry saves a new copy */ }
    return out
  }
  function writePending(map) { window.localStorage.setItem(PENDING_KEY, JSON.stringify(map)) }
  /** The references whose delivery is unknown (a list of well-formed references). */
  function readUnknown() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(UNKNOWN_KEY) || '[]')
      return Array.isArray(raw) ? raw.filter(function (r) { return typeof r === 'string' && REF_RE.test(r) }) : []
    } catch (e) { return [] }
  }
  function writeUnknown(list) { try { window.localStorage.setItem(UNKNOWN_KEY, JSON.stringify(list)) } catch (e) { /* shown as not yet sent on this browser only */ } }
  function setUnknown(ref, on) {
    var r = normRef(ref)
    var list = readUnknown().filter(function (x) { return x !== r })
    if (on) list.push(r)
    writeUnknown(list)
  }
  /** The saved record in this browser for a reference (through AH.booking), or null when there is none. */
  function findSaved(ref) {
    var b = window.AH && window.AH.booking
    if (!b || typeof b.get !== 'function') return null
    try { return b.get(ref) || null } catch (e) { return null }
  }
  /** On a visit: resends the create of each unknown delivery (see checkUnknown). A ticket found is recorded as sent and its
      pending entry is cleared. A refused create clears the unknown flag and leaves the request pending for a retry. A
      reference with no saved record here, or with an unclear reply, stays unknown. */
  function resolveUnknownOnVisit(onDone) {
    var refs = readUnknown()
    if (!refs.length) return
    var records = refs.map(findSaved).filter(function (r) { return r && r.ref && r.status !== 'withdrawn' })
    if (!records.length) return
    checkUnknown(records, { get: getJson, post: postJson }).then(function (res) {
      var found = Object.keys(res.found)
      if (found.length) {
        var sent = readSent()
        var pend = readPending()
        found.forEach(function (ref) { sent[ref] = res.found[ref]; delete pend[ref] })
        writeSent(sent)
        try { writePending(pend) } catch (e) { /* a stale pending entry only means a retry reuses it: the lookup finds the ticket */ }
      }
      var done = found.concat(res.settled.map(normRef))
      writeUnknown(readUnknown().filter(function (r) { return done.indexOf(r) === -1 }))
      if (onDone) onDone()
    }).catch(function () { /* nothing changes: the references stay unknown */ })
  }

  /* ---------------- My stays (connected): a sent or not-yet-sent line per saved request ---------------- */

  /** Adds or replaces the state line under each saved request. Idempotent: a line that is already right is left alone,
      so the observer that calls this does not loop. Text only (no innerHTML). */
  function decorateStays(root, sent, unknown) {
    var arts = root.querySelectorAll('article.stay-record[data-ref]')
    Array.prototype.forEach.call(arts, function (art) {
      var state = stayState(art.getAttribute('data-ref'), sent, art.getAttribute('data-state') === 'withdrawn', unknown)
      var old = art.querySelector('[data-reserve-state]')
      if (old && old.getAttribute('data-reserve-state') === state) return
      if (old && old.parentNode) old.parentNode.removeChild(old)
      var kind = art.querySelector('.stay-record__kind')
      if (state === 'none' || !kind || !kind.parentNode) return
      var p = document.createElement('p')
      p.className = 'stay-record__state'
      p.setAttribute('data-reserve-state', state)
      if (state === 'checking') {
        p.appendChild(document.createTextNode('Delivery unknown, checking. The Haven has not confirmed this request yet. It is checked again on your next visit, or send it again from '))
        var c = document.createElement('a')
        c.href = MY_TICKETS
        c.textContent = 'My tickets'
        p.appendChild(c)
        p.appendChild(document.createTextNode('.'))
      } else if (state === 'sent') {
        p.appendChild(document.createTextNode('Sent to the Haven. It is in '))
        var a = document.createElement('a')
        a.href = MY_TICKETS
        a.textContent = 'My tickets'
        p.appendChild(a)
        p.appendChild(document.createTextNode(' under your Haven guest login. Nothing is confirmed until the front desk replies.'))
      } else {
        p.appendChild(document.createTextNode('Not yet sent to the Haven. It is saved in this browser only. Send it from '))
        var b = document.createElement('a')
        b.href = MY_TICKETS
        b.textContent = 'My tickets'
        p.appendChild(b)
        p.appendChild(document.createTextNode(', or phone the front desk.'))
      }
      kind.parentNode.insertBefore(p, kind.nextSibling)
    })
  }

  function installStays() {
    var root = document.getElementById('my-stays')
    if (!root || typeof MutationObserver !== 'function') return
    var run = function () { decorateStays(root, readSent(), readUnknown()) }
    new MutationObserver(run).observe(root, { childList: true, subtree: true })
    run()
    return run
  }

  /* ---------------- reserve form (connected) ---------------- */

  var refreshReserve = null // redraws the saved view after a visit check (set by install)

  function install() {
    var AH = window.AH
    if (!AH || !AH.booking || typeof AH.booking.submitReservation !== 'function') return
    if (!document.querySelector('[data-reserve]')) return
    var booking = AH.booking
    var announce = document.querySelector('[data-reserve-announce]')
    var notice = document.querySelector('[data-reserve-notice]')
    if (notice) notice.setAttribute('aria-live', 'assertive')

    var save = booking.submitReservation
    var get = booking.get
    var submit = makeSubmit({
      save: function (record) { return save.call(booking, record) },
      send: function (saved) {
        if (announce) announce.textContent = 'Sending your request to the Haven.'
        return sendTicket(saved, { get: getJson, post: postJson })
      },
      loadPending: readPending,
      storePending: writePending,
      // The saved record a retry after a reload reuses.
      find: function (ref) { return get.call(booking, ref) },
      setUnknown: setUnknown,
      markSent: function (ref, name) {
        var sent = readSent()
        sent[normRef(ref)] = name
        writeSent(sent)
        if (announce) announce.textContent = 'Your request has been sent to the Haven.'
      },
    })
    booking.submitReservation = submit
    booking.get = function (ref) {
      var r = get.call(booking, ref)
      var name = r && readSent()[normRef(r.ref)]
      return name ? Object.assign({}, r, { delivery: 'sent', ticket: name }) : r
    }

    /* The saved view is built by reserve.js, which shows the "send" link. This adds exactly one status line for the request
       (sent, or delivery unknown; none when neither) and removes any status line an earlier run added, so the view never
       shows two. For a sent request it also hides the "send" links. It runs after reserve.js has drawn the view. */
    function markSentView() {
      var saved = document.querySelector('[data-reserve-saved]')
      var refEl = document.querySelector('[data-reserve-reference]')
      if (!saved || saved.hidden || !refEl) return
      var status = savedStatus(refEl.textContent, readSent(), readUnknown())
      Array.prototype.forEach.call(saved.querySelectorAll('[data-reserve-sent], [data-reserve-checking]'), function (el) {
        if (el.parentNode) el.parentNode.removeChild(el)
      })
      if (!status) return
      var line = document.createElement('p')
      line.className = 'reserve-saved__sent'
      line.setAttribute('role', 'status')
      if (status === 'sent') {
        saved.querySelectorAll('a[href="' + MY_TICKETS + '/new"], .reserve-saved__hub').forEach(function (el) { el.hidden = true })
        line.setAttribute('data-reserve-sent', '')
        line.appendChild(document.createTextNode('Sent to the Haven. Your request is in '))
        var a = document.createElement('a')
        a.href = MY_TICKETS
        a.textContent = 'My tickets'
        line.appendChild(a)
        line.appendChild(document.createTextNode(' under your Haven guest login. Nothing is confirmed until the front desk replies.'))
      } else {
        line.setAttribute('data-reserve-checking', '')
        line.appendChild(document.createTextNode('Delivery unknown, checking. The Haven has not confirmed this request yet; it is checked again on your next visit.'))
      }
      var title = saved.querySelector('[data-reserve-saved-title]')
      if (title && title.parentNode) title.parentNode.insertBefore(line, title.nextSibling)
      else saved.insertBefore(line, saved.firstChild)
    }
    refreshReserve = markSentView
    window.addEventListener('hashchange', function () { setTimeout(markSentView, 0) })
    setTimeout(markSentView, 0)
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    install()
    var refreshStays = installStays()
    resolveUnknownOnVisit(function () {
      if (refreshStays) refreshStays()
      if (refreshReserve) refreshReserve()
    })
  }

  if (typeof module === 'object' && module && module.exports) module.exports = api
})()
