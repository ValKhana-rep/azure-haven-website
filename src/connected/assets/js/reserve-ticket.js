/* Azure Haven: the reservation form sends its request to the Haven's Helpdesk as a ticket (CONNECTED BUILD only).
   Level 2 (S3-9). Classic deferred script, IIFE, shares only window.AH. It is in src/connected/assets/js, so the public
   site never carries it; in the public site and without the reserve form it does nothing at all.
   It wraps AH.booking.submitReservation (booking-core.js must load first): the request is still saved in this browser
   first, then a Helpdesk ticket is created through the native portal endpoint, with the booking reference in the subject.
   Idempotent: a second press while a send is in flight returns the same promise; a retry after a failed send reuses the
   saved record; before a create, the server is asked for a ticket that already carries the reference.
   The pending reference (the saved record whose ticket is not created yet) is kept in this browser under PENDING_KEY as
   reference -> fingerprint of the request, so a retry after a page reload reuses the same record and reference. No name,
   email, phone or note is kept there, and no code or token.
   My stays (connected): the page gets a "sent" or "not yet sent" line per saved request (decorateStays).
   Every URL is a same-origin path. No host, no XMLHttpRequest. The one fetch( here is the sign-in token read (see notes). */
(function () {
  'use strict'

  var TICKET_TYPE = 'Booking' // the Helpdesk ticket type for booking-category requests (C2)
  var NEW_URL = '/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new'
  var LIST_URL = '/api/method/frappe.client.get_list'
  var PORTAL_URL = '/help/my-tickets' // read once for the sign-in token when the page has none
  var MY_TICKETS = '/help/my-tickets'
  var SENT_KEY = 'azurehaven.sent.v1'
  var PENDING_KEY = 'azurehaven.pending.v1'
  var TIMEOUT_MS = 10000
  var REF_RE = /^AH-[A-Z0-9]{6}$/
  var FAILED = 'We could not send your request to the Haven, so the front desk does not have it yet. It is still saved in this browser. Sign in with your Haven guest login and send it from My tickets, or phone the front desk.'

  /* ---------------- pure helpers (also loaded in Node by the tests) ---------------- */

  function coded(code, message) { var e = new Error(message); e.code = code; return e }
  function normRef(ref) { return String(ref || '').trim().toUpperCase() }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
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

  /** Subject: "Booking request AH-7K3M9Q: Sea Grape Suite". The reference is what the lookup searches for. */
  function subjectFor(rec) {
    var ref = validRef(normRef(rec.ref))
    var item = String(rec.itemName || rec.kind || 'Request').slice(0, 80)
    return 'Booking request ' + ref + ': ' + item
  }

  /** Description: one paragraph per fact, every value escaped. */
  function descriptionFor(rec) {
    return linesFor(rec).map(function (r) { return '<p><strong>' + esc(r[0]) + ':</strong> ' + esc(r[1]) + '</p>' }).join('')
  }

  /** The body of helpdesk.helpdesk.doctype.hd_ticket.api.new (the portal's own call). */
  function buildTicketPayload(rec) {
    return {
      doc: { subject: subjectFor(rec), description: descriptionFor(rec), ticket_type: TICKET_TYPE },
      attachments: [],
    }
  }

  /** The dedupe lookup: a ticket this guest can read whose subject already carries the reference. */
  function buildLookupPayload(ref) {
    return {
      doctype: 'HD Ticket',
      fields: ['name'],
      filters: [['HD Ticket', 'subject', 'like', '%' + validRef(normRef(ref)) + '%']],
      limit_page_length: 1,
    }
  }

  /**
   * Creates the ticket, unless one with the reference already exists. io.post(path, body) returns a Promise of the JSON
   * reply. Resolves to the ticket name.
   */
  function sendTicket(rec, io) {
    return io.post(LIST_URL, buildLookupPayload(rec.ref)).then(function (found) {
      var hit = found && found.message && found.message[0]
      if (hit && hit.name) return hit.name
      return io.post(NEW_URL, buildTicketPayload(rec)).then(function (made) {
        var doc = made && made.message
        if (!doc || !doc.name) throw coded('no-ticket', FAILED)
        return doc.name
      })
    })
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
  /** The My stays state of one saved request: 'sent', 'unsent' (saved here, not yet sent) or 'none' (withdrawn). */
  function stayState(ref, sent, withdrawn) {
    if (withdrawn) return 'none'
    return sent && Object.prototype.hasOwnProperty.call(sent, normRef(ref)) ? 'sent' : 'unsent'
  }

  /**
   * The submitReservation replacement. deps (all but save and send optional):
   *   save(record) -> Promise(saved record, with ref); send(saved) -> Promise(name); markSent(ref, name);
   *   loadPending() -> { ref: fingerprint } persisted by an earlier page; storePending(map) persists it;
   *   find(ref) -> the saved record in this browser, or null (a reload has no in-memory copy, so the store is asked).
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
              // The ticket exists already: a failure to note it on this page must not turn the send into a failure.
              try { deps.markSent(saved.ref, name) } catch (e) { /* My stays shows it as not yet sent in this browser only */ }
              return Object.assign({}, saved, { delivery: 'sent', ticket: name })
            },
            function (err) {
              // a send failure keeps the saved record for the retry; the guest sees the fallback, not a storage error
              throw err && err.code === 'storage-unavailable' ? err : coded('send-failed', FAILED)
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
    TICKET_TYPE: TICKET_TYPE, NEW_URL: NEW_URL, LIST_URL: LIST_URL, FAILED: FAILED, PENDING_KEY: PENDING_KEY,
    subjectFor: subjectFor, descriptionFor: descriptionFor, buildTicketPayload: buildTicketPayload,
    buildLookupPayload: buildLookupPayload, sendTicket: sendTicket, makeSubmit: makeSubmit, normRef: normRef,
    fingerprint: fingerprint, stayState: stayState,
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

  function post(path, body) {
    return token().then(function (csrf) {
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null
      var timer = ctrl ? setTimeout(function () { ctrl.abort() }, TIMEOUT_MS) : null
      return fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Frappe-CSRF-Token': csrf },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined,
      }).then(function (r) {
        if (!r.ok) throw coded('http-' + r.status, FAILED)
        return r.json()
      }).finally(function () { if (timer) clearTimeout(timer) })
    }).catch(function (err) { throw err && err.code ? err : coded('network', FAILED) })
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

  /* ---------------- My stays (connected): a sent or not-yet-sent line per saved request ---------------- */

  /** Adds or replaces the state line under each saved request. Idempotent: a line that is already right is left alone,
      so the observer that calls this does not loop. Text only (no innerHTML). */
  function decorateStays(root, sent) {
    var arts = root.querySelectorAll('article.stay-record[data-ref]')
    Array.prototype.forEach.call(arts, function (art) {
      var state = stayState(art.getAttribute('data-ref'), sent, art.getAttribute('data-state') === 'withdrawn')
      var old = art.querySelector('[data-reserve-state]')
      if (old && old.getAttribute('data-reserve-state') === state) return
      if (old && old.parentNode) old.parentNode.removeChild(old)
      var kind = art.querySelector('.stay-record__kind')
      if (state === 'none' || !kind || !kind.parentNode) return
      var p = document.createElement('p')
      p.className = 'stay-record__state'
      p.setAttribute('data-reserve-state', state)
      if (state === 'sent') {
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
    var run = function () { decorateStays(root, readSent()) }
    new MutationObserver(run).observe(root, { childList: true, subtree: true })
    run()
  }

  /* ---------------- reserve form (connected) ---------------- */

  function install() {
    var AH = window.AH
    if (!AH || !AH.booking || typeof AH.booking.submitReservation !== 'function') return
    if (!document.querySelector('[data-reserve]')) return
    var booking = AH.booking
    var sent = readSent()
    var announce = document.querySelector('[data-reserve-announce]')
    var notice = document.querySelector('[data-reserve-notice]')
    if (notice) notice.setAttribute('aria-live', 'assertive')

    var save = booking.submitReservation
    var get = booking.get
    var submit = makeSubmit({
      save: function (record) { return save.call(booking, record) },
      send: function (saved) {
        if (announce) announce.textContent = 'Sending your request to the Haven.'
        return sendTicket(saved, { post: post })
      },
      loadPending: readPending,
      storePending: writePending,
      // The saved record a retry after a reload reuses (its reference is the one the lookup searches for).
      find: function (ref) { return get.call(booking, ref) },
      markSent: function (ref, name) {
        sent[normRef(ref)] = name
        writeSent(sent)
        if (announce) announce.textContent = 'Your request has been sent to the Haven.'
      },
    })
    booking.submitReservation = submit
    booking.get = function (ref) {
      var r = get.call(booking, ref)
      var name = r && sent[normRef(r.ref)]
      return name ? Object.assign({}, r, { delivery: 'sent', ticket: name }) : r
    }

    /* The saved view is built by reserve.js, which shows the "send" link and the "not yet sent" lines. For a sent request
       this hides them and adds one line of confirmation. It runs after reserve.js has drawn the view. */
    function markSentView() {
      var saved = document.querySelector('[data-reserve-saved]')
      var refEl = document.querySelector('[data-reserve-reference]')
      if (!saved || saved.hidden || !refEl) return
      var ref = normRef(refEl.textContent)
      if (!sent[ref]) return
      saved.querySelectorAll('a[href="' + MY_TICKETS + '/new"], .reserve-saved__hub').forEach(function (el) { el.hidden = true })
      if (!saved.querySelector('[data-reserve-sent]')) {
        var p = document.createElement('p')
        p.className = 'reserve-saved__sent'
        p.setAttribute('data-reserve-sent', '')
        p.setAttribute('role', 'status')
        p.appendChild(document.createTextNode('Sent to the Haven. Your request is in '))
        var a = document.createElement('a')
        a.href = MY_TICKETS
        a.textContent = 'My tickets'
        p.appendChild(a)
        p.appendChild(document.createTextNode(' under your Haven guest login. Nothing is confirmed until the front desk replies.'))
        var title = saved.querySelector('[data-reserve-saved-title]')
        if (title && title.parentNode) title.parentNode.insertBefore(p, title.nextSibling)
        else saved.insertBefore(p, saved.firstChild)
      }
    }
    window.addEventListener('hashchange', function () { setTimeout(markSentView, 0) })
    setTimeout(markSentView, 0)
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    install()
    installStays()
  }

  if (typeof module === 'object' && module && module.exports) module.exports = api
})()
