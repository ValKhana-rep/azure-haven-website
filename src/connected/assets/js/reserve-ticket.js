/* Azure Haven: the reservation form sends its request to the Haven's Helpdesk as a ticket (CONNECTED BUILD only).
   S3-9, Level 2. Classic deferred script, IIFE, shares only window.AH. It is in src/connected/assets/js, so the public
   site never carries it; in the public site and without the reserve form it does nothing at all.
   It wraps AH.booking.submitReservation (booking-core.js must load first). The request is still saved in this browser first
   (booking-core), then one state machine per booking reference sends it to Helpdesk. State is kept per reference under
   azurehaven.req.v2.<REF> and holds no name, email, phone or note. The rules are in CONTRACT.md, "Exception: connected
   reservation request". Every URL is a same-origin path. No host, no XMLHttpRequest. The fetch( calls here are the owner
   lookup, the identity check, the create and the sign-in token read. */
(function () {
  'use strict'

  var TICKET_TYPE = 'Booking' // the Helpdesk ticket type for booking-category requests (C2)
  var NEW_URL = '/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new'
  // The owner lookup (ACC whitelisted GET). Reply {message:{status:'ok', correlation_id, data:{ticket}}}, or an error
  // {message:{status, code, correlation_id, retryable}}. The ticket scope is the Frappe session user (raised_by).
  var FIND_URL = '/api/method/ai_call_center.api.ticket_ref.find_my_ticket'
  var USER_URL = '/api/method/frappe.auth.get_logged_user' // authoritative signed-in user; a guest gets 403 or 401
  var PORTAL_URL = '/help/my-tickets' // read once for the sign-in token when the page has none
  var MY_TICKETS = '/help/my-tickets'
  var NEW_TICKET_PATH = '/help/my-tickets/new' // the manual form: it omits acc_request_ref, so it is never offered here
  var ENTRY_PREFIX = 'azurehaven.req.v2.'
  var CLAIM_PREFIX = 'azurehaven.claim.v2.'
  var RESUME_KEY = 'azurehaven.resume.v2' // sessionStorage: the sign-in intent of this tab
  var TAB_KEY = 'azurehaven.tab.v2' // sessionStorage: this tab's id
  var LEASE_MS = 15000
  var RENEW_MS = 5000
  var RESUME_MS = 30 * 60 * 1000
  var UNOWNED_SEND_MS = 24 * 60 * 60 * 1000 // an entry saved while signed out can be sent by a click for 24 h after it was saved
  var TIMEOUT_MS = 10000
  var REF_RE = /^AH-[A-Z0-9]{6}$/
  var LEGACY_KEYS = ['azurehaven.sent.v1', 'azurehaven.pending.v1', 'azurehaven.unknown.v1'] // never reached main: removed on load
  // The transition table (d). sent is terminal; the update() check enforces it for every write.
  var NEXT = {
    draft: ['sending', 'needs_sign_in'],
    failed: ['sending', 'needs_sign_in'],
    sending: ['sent', 'unknown', 'failed', 'draft', 'needs_sign_in'],
    unknown: ['sending', 'sent', 'needs_sign_in'],
    needs_sign_in: ['sending', 'sent', 'unknown'],
    sent: [],
  }
  var DEFINITIVE = [400, 404, 405, 413, 417, 429] // 403 is definitive for a signed-in user (see postOutcome)
  var DUPLICATE_EXC = ['UniqueValidationError', 'DuplicateEntryError']
  var AUTH_CODES = ['unauthenticated', 'session_expired']
  var ROLE_CODES = ['forbidden', 'role_missing']
  var COPY = {
    draft: 'Saved in this browser. Not sent to the Haven yet.',
    sending: 'Sending your request to the Haven.',
    otherTab: 'Being sent from another tab.',
    sent: 'Sent to the Haven. It is in My tickets under your Haven guest login. Nothing is confirmed until the front desk replies.',
    withdrawnSent: 'Withdrawing here does not cancel it with the Haven.',
    unknown: 'We have not had a clear reply from the Haven, so we cannot yet tell whether your request arrived. We check again when you next open this page while signed in. The Haven will not get two tickets for it.',
    unknownLast: 'The last check could not finish; it will be tried again.',
    signIn: 'Use the link here to sign in with your Haven guest login and send this request. It is saved in this browser. If it is not sent then, you can send it from My stays within 24 hours of saving it.',
    signInRole: 'You are signed in with an account that is not a Haven guest login. Sign in with your guest login to send this request.',
    refused: 'The Haven could not accept this request, so the front desk does not have it. It is still saved in this browser.',
    unreachable: 'We could not reach the Haven. Nothing was sent. It is still saved in this browser.',
    savedNotSent: 'Saved on this device; not sent',
    confirmSend: 'This request was saved on this device while signed out. Send it to the Haven from ',
    suspended: 'Some requests saved on this device belong to another Haven guest login, so they are hidden here.',
    phone: 'Phone the front desk and quote ',
  }

  /* ---------------- pure helpers (also loaded in Node by the tests) ---------------- */

  function coded(code, message) { var e = new Error(message); e.code = code; return e }
  function normRef(ref) { return String(ref || '').trim().toUpperCase() }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }
  function isPlain(x) { return x !== null && typeof x === 'object' && !Array.isArray(x) }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k) }
  function clone(x) { return JSON.parse(JSON.stringify(x)) }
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

  /** The request as plain text, one "Label: value" line per fact (the copy action). */
  function plainTextFor(rec) {
    return linesFor(rec).map(function (r) { return r[0] + ': ' + r[1] }).join('\n')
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
      idempotency key: the server holds one ticket per reference, so a second create gets UniqueValidationError. */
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

  /** The signed-in user from the user_id cookie, as Helpdesk parses it (stores/auth.ts). Missing or "Guest" is null.
      Used for synchronous gating and rendering only; the server (get_logged_user) is the authoritative check. */
  function cookieUserOf(cookie) {
    if (typeof cookie !== 'string' || !cookie) return null
    var u = new URLSearchParams(cookie.split('; ').join('&')).get('user_id')
    return !u || u === 'Guest' ? null : u
  }

  /** The sign-in link for a path (Helpdesk builds its own the same way). The redirect is a same-host path. */
  function signInHref(path) { return '/login?redirect-to=' + encodeURIComponent(path) }

  /** Reads the ACC envelope. kind 'ok' needs HTTP 200, message.status 'ok' and a plain message.data. kind 'error' needs
      HTTP >= 400 and a string message.code. Anything else is malformed (including the old {message:{ticket}} shape). */
  function parseAccEnvelope(http, body) {
    var m = isPlain(body) ? body.message : undefined
    if (http === 200 && isPlain(m) && m.status === 'ok' && isPlain(m.data)) return { kind: 'ok', data: m.data }
    if (typeof http === 'number' && http >= 400 && isPlain(m) && typeof m.code === 'string') {
      return { kind: 'error', code: m.code, retryable: m.retryable === true, http: http }
    }
    return { kind: 'malformed' }
  }

  /** The owner lookup. Never throws. Resolves to {kind:'ok', ticket: name|null} | {kind:'error', code, http, retryable}
      | {kind:'failed', code} (malformed reply, or a transport failure). io.get resolves {status, body} for any HTTP reply. */
  function lookupTicket(ref, io) {
    return io.get(buildLookupUrl(ref)).then(function (r) {
      var env = parseAccEnvelope(r && r.status, r && r.body)
      if (env.kind === 'error') return { kind: 'error', code: env.code, http: env.http, retryable: env.retryable }
      if (env.kind !== 'ok' || !hasOwn(env.data, 'ticket')) return { kind: 'failed', code: 'malformed' }
      var t = env.data.ticket
      if (t === null) return { kind: 'ok', ticket: null }
      if (typeof t === 'string' && t !== '') return { kind: 'ok', ticket: t }
      return { kind: 'failed', code: 'malformed' }
    }, function (err) {
      return { kind: 'failed', code: (err && err.code) || 'network' }
    })
  }

  /** The signed-in user, from frappe.auth.get_logged_user. Resolves {user} (a user, or null for a guest) or {error}. */
  function loggedUser(io) {
    return io.get(USER_URL).then(function (r) {
      var s = r && r.status
      var b = r && r.body
      if (s === 200 && isPlain(b) && typeof b.message === 'string') {
        return b.message && b.message !== 'Guest' ? { user: b.message } : { user: null }
      }
      if (s === 401 || s === 403) return { user: null }
      return { error: s ? 'http-' + s : 'malformed' }
    }, function (err) {
      return { error: (err && err.code) || 'network' }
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

  /**
   * The flow: one state machine per booking reference. env (all but optional ones are required):
   *   storage {getItem, setItem, removeItem, keys()} (shared by tabs); session {getItem, setItem, removeItem} (this tab);
   *   tab (this tab's id); now() ms; sleep(ms) -> Promise; cookie() -> document.cookie text;
   *   io {get(url) -> {status, body}, post(path, body, {owner, stillOwner()}) -> {status, body}}; (both reject with err.code
   *   'timeout' or 'network' for no reply); booking {save(record), get(ref), withdraw(ref)}; csrf {reset()};
   *   redraw() (optional); every(ms, fn) -> stop (optional); withLock(ref, fn) (optional); here() -> path + search.
   */
  function createFlow(env) {
    var me = env.tab
    var store = env.storage
    var io = env.io
    var inflightRun = {}
    var autoTried = {} // ref -> true: the one automatic attempt per reference per page load (I6)
    var submitting = null
    var waiting = [] // resolvers of waitChange(), woken by notify()
    var lastUser = null
    var asking = null // {ref, user}: the confirm line for an unowned entry, shown after an explicit click on Send now

    function now() { return env.now() }
    function readJson(key) {
      try { var raw = store.getItem(key); return raw ? JSON.parse(raw) : null } catch (e) { return null }
    }
    function writeJson(key, v) { store.setItem(key, JSON.stringify(v)) }
    function entryKey(ref) { return ENTRY_PREFIX + ref }
    function claimKey(fp) { return CLAIM_PREFIX + fp }
    function currentUser() { return cookieUserOf(env.cookie()) }
    /** Whether this viewer may see the details of an entry: its own (owner is the signed-in user), or an unowned one within 24 h. */
    function detailsAllowed(e) {
      if (!e) return false
      if (e.owner !== null) return e.owner === currentUser()
      return unownedSendOpen(e)
    }
    function isSuspended(e, cur) { return e.owner !== null && e.owner !== cur }
    /** An entry with no owner (saved while signed out) may be sent by a click only within 24 h of its creation. */
    function unownedSendOpen(e) { return e.owner === null && typeof e.createdAt === 'number' && now() - e.createdAt < UNOWNED_SEND_MS }
    function bookingRecord(ref) { try { return env.booking.get(ref) || null } catch (err) { return null } }
    function isWithdrawn(rec) { return !!rec && (rec.status === 'withdrawn' || rec.status === 'cancelled') }
    function redraw() { if (env.redraw) env.redraw() }

    /** An entry as stored, or null. Only the fields of (c) are accepted; anything else is treated as absent. */
    function readEntry(ref) {
      var r = normRef(ref)
      var raw = readJson(entryKey(r))
      if (!isPlain(raw) || raw.v !== 2 || raw.ref !== r || !hasOwn(NEXT, raw.state)) return null
      if (typeof raw.fp !== 'string' || !(raw.owner === null || typeof raw.owner === 'string')) return null
      if (typeof raw.ambiguous !== 'boolean' || typeof raw.postStarted !== 'boolean') return null
      if (typeof raw.createdAt !== 'number') raw.createdAt = null // entries saved before the 24 h rule have no time: never sent unowned
      return raw
    }
    function listEntries() {
      var keys
      try { keys = store.keys() } catch (e) { keys = [] }
      var out = []
      keys.forEach(function (k) {
        if (k.indexOf(ENTRY_PREFIX) === 0) { var e = readEntry(k.slice(ENTRY_PREFIX.length)); if (e) out.push(e) }
      })
      return out
    }

    /** The transition check of (d) and the invariants I1-I3. A write that breaks one is refused by update(). */
    function legal(p, n) {
      if (p.state === 'sent') return n.state === 'sent' && n.ticket === p.ticket
      if (p.owner !== null && n.owner !== p.owner) return false // the owner is set at most once
      if (p.postStarted && !n.postStarted) return false
      if (p.ambiguous && !n.ambiguous && n.state !== 'sent') return false // I1: sticky, leaves only as sent
      if (p.ambiguous && (n.state === 'failed' || n.state === 'draft')) return false
      if (n.state !== p.state && NEXT[p.state].indexOf(n.state) === -1) return false
      if (n.postStarted && n.owner === null) return false // I2
      if (n.state === 'sent' && !(typeof n.ticket === 'string' && n.ticket !== '')) return false // I3
      if (n.ambiguous && !n.postStarted) return false // an ambiguous delivery always had a POST
      if (n.ambiguous && (n.state === 'draft' || n.state === 'failed')) return false // ambiguity lives only in unknown-type states
      return true
    }
    function holdsSendLease(x) { return x.state === 'sending' && !!x.lease && x.lease.tab === me && x.lease.until > now() }
    /** Another tab holds a live send lease on this entry. */
    function foreignLease(x) { return x.state === 'sending' && !!x.lease && x.lease.tab !== me && x.lease.until > now() }

    /** The one update path: reads the latest entry, applies fn, writes only when the transition is allowed. While another
        tab holds a live send lease, this tab may only record a confirmed ticket or an ambiguity mark, and it never takes
        that lease away. */
    function update(ref, fn) {
      var cur = readEntry(ref)
      if (!cur) return null
      var next = fn(clone(cur))
      if (!next) return cur
      next.v = 2
      next.ref = cur.ref
      next.updatedAt = now()
      if (foreignLease(cur) && next.state !== 'sent') {
        // Another tab holds the send lease: only an ambiguity mark may be merged. State and lease stay with that tab.
        var keep = clone(cur)
        keep.ambiguous = cur.ambiguous || next.ambiguous === true
        if (keep.ambiguous === cur.ambiguous) return cur
        keep.updatedAt = now()
        next = keep
      } else if (foreignLease(cur)) {
        next.lease = null // a confirmed ticket from the holder's side ends the lease
      }
      if (!legal(cur, next)) return cur
      try { writeJson(entryKey(cur.ref), next) } catch (err) { return cur }
      redraw()
      return next
    }
    function finish(ref, patch) {
      return update(ref, function (x) {
        Object.keys(patch).forEach(function (k) { x[k] = patch[k] })
        x.lease = null
        return x
      })
    }
    /** A failed attempt: unknown when a POST may have left (ambiguous), otherwise failed as unreachable. */
    function failedPatch(e, code) {
      return e.ambiguous ? { state: 'unknown', lastCode: code } : { state: 'failed', lastCode: 'unreachable' }
    }
    function abandonPatch(e) { return { state: e && e.ambiguous ? 'unknown' : 'draft' } }
    function orphanFix(x) {
      x.state = x.postStarted ? 'unknown' : 'draft'
      x.ambiguous = x.ambiguous || x.postStarted
      x.lease = null
      return x
    }

    /** The fingerprint lease (1 per request shape): claim, one macrotask, read back. Waits on a live claim by another tab. */
    function acquireFp(fp) {
      var key = claimKey(fp)
      function attempt() {
        var c = readJson(key)
        if (c && c.tab !== me && c.until > now()) return waitChange(c.until).then(attempt)
        writeJson(key, { tab: me, until: now() + LEASE_MS })
        return env.sleep(0).then(function () {
          var back = readJson(key)
          if (back && back.tab === me) return null
          return attempt()
        })
      }
      return attempt()
    }
    function releaseFp(fp) {
      var c = readJson(claimKey(fp))
      if (c && c.tab === me) { try { store.removeItem(claimKey(fp)) } catch (e) { /* the claim expires on its own */ } }
    }
    /** Resolves on the next storage change (notify) or after ms, whichever comes first. */
    function waitChange(until) {
      return Promise.race([
        new Promise(function (res) { waiting.push(res) }),
        env.sleep(Math.max(1, until - now())),
      ])
    }

    /** A saved, not withdrawn record that this guest (or a guest-less page) may reuse for this fingerprint. Sent is excluded. */
    function findReusable(fp) {
      var cur = currentUser()
      var hits = listEntries().filter(function (e) {
        if (e.fp !== fp || e.state === 'sent') return false
        if (!(e.owner === null || e.owner === cur)) return false
        if (e.owner === null && !unownedSendOpen(e)) return false
        var rec = bookingRecord(e.ref)
        return !!rec && !isWithdrawn(rec)
      })
      return hits.length ? hits[0].ref : null
    }
    /** Find-or-create under the fingerprint lease. The draft entry is persisted before the lease is released. */
    function claimRef(record, fp) {
      return acquireFp(fp).then(function () {
        var reuse = findReusable(fp)
        if (reuse) return { ref: reuse, fresh: false }
        return Promise.resolve(env.booking.save(record)).then(function (saved) {
          var ref = normRef(saved && saved.ref)
          validRef(ref)
          writeJson(entryKey(ref), {
            v: 2, ref: ref, fp: fp, owner: null, state: 'draft', ambiguous: false, postStarted: false, ticket: null,
            attempts: 0, lastCode: null, lease: null, updatedAt: now(), createdAt: now(),
          })
          redraw()
          return { ref: ref, fresh: true }
        })
      }).then(function (c) { releaseFp(fp); return c }, function (err) { releaseFp(fp); throw err })
    }

    /** Takes the send lease for a reference. Another tab's live lease, or a sent entry, gives the entry back unchanged. */
    function acquireSend(ref) {
      var e = readEntry(ref)
      if (!e || e.state === 'sent') return Promise.resolve(e)
      if (e.state === 'sending') {
        if (e.lease && e.lease.until > now()) return Promise.resolve(e)
        e = update(ref, orphanFix) // an expired lease: unknown when a POST may have left, otherwise draft
        if (!e || e.state === 'sending') return Promise.resolve(e)
      }
      update(ref, function (x) { x.state = 'sending'; x.lease = { tab: me, until: now() + LEASE_MS }; return x })
      return env.sleep(0).then(function () { return readEntry(ref) })
    }

    /** The identity check and the owner lookup of one attempt; then the create when the lookup finds no ticket. */
    function attempt(ref, lookupOnly) {
      return loggedUser(io).then(function (who) {
        var e = readEntry(ref)
        if (!e) return null
        if (who.error) return finish(ref, failedPatch(e, who.error))
        if (who.user === null) return finish(ref, { state: 'needs_sign_in', lastCode: null })
        if (who.user !== currentUser() || (e.owner !== null && e.owner !== who.user)) return finish(ref, abandonPatch(e))
        return lookupStep(ref, who.user, lookupOnly)
      })
    }
    function lookupStep(ref, user, lookupOnly) {
      return lookupTicket(ref, io).then(function (lk) {
        var e = readEntry(ref)
        if (!e) return null
        if (lk.kind === 'ok' && lk.ticket) return finish(ref, { state: 'sent', ticket: lk.ticket, owner: e.owner === null ? user : e.owner })
        if (lk.kind === 'ok') {
          // No ticket yet. A withdrawn request is never created: lookup-only recovery stays unknown.
          if (lookupOnly) return finish(ref, { state: 'unknown', ambiguous: true, lastCode: 'no-ticket' })
          return postStep(ref, user)
        }
        if (lk.kind === 'error' && AUTH_CODES.indexOf(lk.code) !== -1) return finish(ref, { state: 'needs_sign_in', lastCode: null })
        if (lk.kind === 'error' && ROLE_CODES.indexOf(lk.code) !== -1) return finish(ref, { state: 'needs_sign_in', lastCode: 'role' })
        if (lk.kind === 'error' && lk.http === 400) return finish(ref, e.ambiguous ? { state: 'unknown', lastCode: 400 } : { state: 'failed', lastCode: 400 })
        return finish(ref, failedPatch(e, lk.code || 'malformed'))
      })
    }

    /** The create. From the owner check to the fetch there is no await: the cookie is compared, postStarted is written, and
        the POST is sent, all in one task. */
    function postStep(ref, user) {
      var e = readEntry(ref)
      // No POST unless this tab holds the send lease right now (a stalled tab whose lease was taken over sends nothing).
      if (!e || !holdsSendLease(e)) return Promise.resolve(e)
      var rec = bookingRecord(ref)
      if (!rec) return finish(ref, abandonPatch(e))
      if (currentUser() !== user) return finish(ref, abandonPatch(e)) // the session changed: no POST has left
      var payload
      try { payload = buildTicketPayload(rec) } catch (err) { return finish(ref, failedPatch(e, 'unreachable')) }
      var claimed = false
      var bound = update(ref, function (x) {
        if (!holdsSendLease(x)) return null // re-read: the lease was lost since the check above
        claimed = true
        x.owner = x.owner === null ? user : x.owner
        x.postStarted = true
        x.attempts = (x.attempts || 0) + 1
        return x
      })
      if (!claimed || !bound || !bound.postStarted || bound.owner !== user) return readEntry(ref) // no POST has left
      var p
      try {
        p = Promise.resolve(io.post(NEW_URL, payload, { owner: user, stillOwner: function () { return currentUser() === user } }))
      } catch (err) { p = Promise.reject(err) }
      return p.then(function (r) { return postOutcome(ref, user, r) }, function (err) {
        return postOutcome(ref, user, { error: err || {} })
      })
    }
    function duplicate(ref) {
      return lookupTicket(ref, io).then(function (lk) {
        if (lk.kind === 'ok' && lk.ticket) return finish(ref, { state: 'sent', ticket: lk.ticket })
        return finish(ref, { state: 'unknown', ambiguous: true, lastCode: lk.kind === 'ok' ? 'no-ticket' : lk.code || 'malformed' })
      })
    }
    /** Classifies the create reply (or the failure to get one) into the table of (d). */
    function postOutcome(ref, user, r) {
      var e = readEntry(ref)
      if (!e) return null
      function ambiguous(code) { return finish(ref, { state: 'unknown', ambiguous: true, lastCode: code }) }
      function definitive(code) {
        return finish(ref, e.ambiguous ? { state: 'unknown', lastCode: code } : { state: 'failed', lastCode: code })
      }
      if (r && r.error) {
        var c = r.error.code
        if (c === 'identity') return finish(ref, abandonPatch(e)) // refused before the fetch: no POST left
        if (c === 'no-session') return definitive('no-session') // the sign-in token could not be read: no POST left
        return ambiguous(c || 'network') // no reply: the create may have committed
      }
      var status = r.status
      var body = r.body
      if (status === 200) {
        var m = isPlain(body) ? body.message : null
        if (isPlain(m) && typeof m.name === 'string' && m.name !== '') return finish(ref, { state: 'sent', ticket: m.name })
        return ambiguous('no-name') // 200 without a ticket name, or an unreadable body: the create may have committed
      }
      if (status === 409 || (isPlain(body) && DUPLICATE_EXC.indexOf(body.exc_type) !== -1)) return duplicate(ref)
      if (status === 401 || status === 403) {
        return loggedUser(io).then(function (who) {
          if (who.error) return ambiguous(status)
          if (who.user === null) return finish(ref, { state: 'needs_sign_in', lastCode: null })
          return status === 403 ? definitive(status) : ambiguous(status)
        })
      }
      if (DEFINITIVE.indexOf(status) !== -1) return definitive(status)
      return ambiguous(status)
    }

    /** Starts one attempt for a reference (send, recovery or sign-in resume). The browser's lock (if any) and the send
        lease keep two tabs from sending the same reference. */
    function doRun(ref, o) {
      var e0 = readEntry(ref)
      if (!e0 || e0.state === 'sent') return Promise.resolve(e0)
      var cur = currentUser()
      if (isSuspended(e0, cur)) return Promise.resolve(e0) // I5: nothing is sent for another owner
      if (e0.owner === null && !unownedSendOpen(e0)) return Promise.resolve(e0) // unowned, past 24 h: never sent
      if (o.auto) {
        if (autoTried[ref]) return Promise.resolve(e0) // I6
        autoTried[ref] = true
      }
      if (e0.state === 'sending' && e0.lease && e0.lease.until > now()) return Promise.resolve(e0)
      if (cur === null) return Promise.resolve(finish(ref, { state: 'needs_sign_in', lastCode: null }))
      // An unowned entry is sent by a click only after its confirm line (askSend, then confirmSend), or when this form submit just created it.
      if (e0.owner === null && !o.auto && !o.fresh && !o.confirmed) return Promise.resolve(e0)
      var rec = bookingRecord(ref)
      var withdrawn = isWithdrawn(rec)
      if (!rec || (withdrawn && !e0.ambiguous)) {
        if (e0.ambiguous) return Promise.resolve(e0)
        try { store.removeItem(entryKey(ref)) } catch (err) { /* left in place: it is never sent */ }
        redraw()
        return Promise.resolve(null)
      }
      var go = function () {
        return acquireSend(ref).then(function (e) {
          if (!e || e.state !== 'sending' || !e.lease || e.lease.tab !== me) return e
          var stop = startRenewal(ref)
          return attempt(ref, withdrawn).then(function (out) { stop(); return out }, function (err) { stop(); throw err })
        })
      }
      if (!env.withLock) return go()
      return env.withLock(ref, go).then(function (out) { return out === null ? readEntry(ref) : out })
    }
    function startRenewal(ref) {
      if (!env.every) return function () {}
      return env.every(RENEW_MS, function () {
        update(ref, function (x) {
          if (x.state === 'sending' && x.lease && x.lease.tab === me) x.lease = { tab: me, until: now() + LEASE_MS }
          return x
        })
      }) || function () {}
    }
    function run(ref, o) {
      var r = normRef(ref)
      if (inflightRun[r]) return inflightRun[r]
      var p = doRun(r, o || {}).then(function (e) { delete inflightRun[r]; return e }, function (err) {
        delete inflightRun[r]
        throw err
      })
      inflightRun[r] = p
      return p
    }

    /** Result of submitReservation: sent, or saved here with the state shown on the page (no reject for a state). */
    function resultFor(e) {
      if (!e) throw coded('not-saved', 'The request was not kept. Nothing was sent.')
      if (e.state === 'sent') return { ref: e.ref, delivery: 'sent', ticket: e.ticket, state: 'sent' }
      return { ref: e.ref, delivery: 'local', state: e.state, lastCode: e.lastCode }
    }
    /** The reserve form's submit. A second press while one is in progress gets the same promise. */
    function submit(record) {
      if (submitting) return submitting
      var fp = fingerprint(record)
      submitting = claimRef(record, fp)
        .then(function (c) { return run(c.ref, { auto: false, fresh: c.fresh }) })
        .then(function (e) { submitting = null; return resultFor(e) }, function (err) { submitting = null; throw err })
      return submitting
    }

    /** The sign-in intent (e): written when the sign-in link is pressed, read once on the next page load. */
    function beginSignIn(ref) {
      try { env.session.setItem(RESUME_KEY, JSON.stringify({ ref: normRef(ref), at: now() })) } catch (e) { /* no resume: the guest sends it after signing in */ }
      return signInHref(env.here())
    }
    function readIntent() {
      try {
        var v = JSON.parse(env.session.getItem(RESUME_KEY) || 'null')
        if (isPlain(v) && typeof v.ref === 'string' && typeof v.at === 'number' && now() - v.at < RESUME_MS) return v
      } catch (e) { /* unreadable: no intent */ }
      return null
    }

    /** A page load: a sent-or-not check per visit (no timers). Unknown deliveries are checked when this guest is signed in.
        A needs_sign_in entry resumes only with a fresh intent for it (owner null or the current user), or when it is
        ambiguous and the current user owns it. Each reference gets at most one automatic attempt per page load. */
    function visit() {
      listEntries().forEach(function (e) {
        if (e.state === 'sending' && !(e.lease && e.lease.until > now())) update(e.ref, orphanFix)
      })
      var cur = currentUser()
      var intent = readIntent()
      try { env.session.removeItem(RESUME_KEY) } catch (e) { /* the intent expires in 30 minutes */ }
      var jobs = []
      function go(ref) { jobs.push(run(ref, { auto: true }).catch(function () { /* the entry keeps its state */ })) }
      listEntries().forEach(function (e) {
        if (isSuspended(e, cur) || cur === null) return
        if (e.state === 'unknown') { if (e.owner === cur) go(e.ref) }
        else if (e.state === 'needs_sign_in') {
          var resume = intent && intent.ref === e.ref && (e.owner === null || e.owner === cur)
          if (resume || (e.ambiguous && e.owner === cur)) go(e.ref)
        }
      })
      return Promise.all(jobs)
    }

    /** Withdraw from My stays: a draft or failed entry is removed. Others stay; a withdrawn reference never gets a new create. */
    function afterWithdraw(ref) {
      var e = readEntry(ref)
      if (!e) return
      if (e.state === 'draft' || e.state === 'failed' || (e.state === 'needs_sign_in' && !e.ambiguous)) {
        try { store.removeItem(entryKey(e.ref)) } catch (err) { /* left in place: doRun removes it */ }
        redraw()
      }
    }

    /** The one status view of a saved request (the same for the reserve page and My stays). An unowned entry (saved while
        signed out) offers "Send now as <user>" only within 24 h, and then only after a confirm line; past 24 h it is
        "Saved on this device; not sent" with the copy action only. */
    function viewOf(e) {
      if (!e) return null
      var cur = currentUser()
      if (isSuspended(e, cur)) return { kind: 'suspended', ref: e.ref, text: COPY.suspended, actions: [] }
      var rec = bookingRecord(e.ref)
      var out = { kind: e.state, ref: e.ref, text: '', extra: '', actions: [], user: cur }
      if (e.owner === null && e.state !== 'sent' && !unownedSendOpen(e)) {
        out.text = COPY.savedNotSent
        out.actions = ['copy']
        return out
      }
      // An unowned entry never gets a plain send or retry: its only send is "Send now as <user>", which asks first.
      var unownedSend = e.owner === null ? (cur !== null ? ['sendnow'] : ['signin']) : null
      if (e.state === 'draft') { out.text = COPY.draft; out.actions = unownedSend || ['send'] }
      else if (e.state === 'sending') { out.text = e.lease && e.lease.tab !== me ? COPY.otherTab : COPY.sending }
      else if (e.state === 'sent') {
        out.text = COPY.sent
        out.actions = ['mytickets']
        if (isWithdrawn(rec)) out.extra = COPY.withdrawnSent
      } else if (e.state === 'unknown') {
        out.text = COPY.unknown
        if (e.lastCode !== null && e.lastCode !== undefined) out.extra = COPY.unknownLast
        out.actions = ['check', 'phone']
      } else if (e.state === 'needs_sign_in') {
        out.text = e.lastCode === 'role' ? COPY.signInRole : COPY.signIn
        out.actions = ['signin']
        if (cur !== null) out.actions.push('sendnow')
        if (e.owner === null) out.actions.push('copy')
      } else if (e.state === 'failed') {
        out.text = e.lastCode === 'unreachable' ? COPY.unreachable : COPY.refused
        var retry = unownedSend || ['retry']
        out.actions = e.lastCode === 'unreachable' ? retry : retry.concat(['phone'])
      }
      if (e.owner === null && asking && asking.ref === e.ref && asking.user === cur && cur !== null && (e.state === 'draft' || e.state === 'failed' || e.state === 'needs_sign_in')) {
        out.text = COPY.confirmSend + cur + '?'
        out.actions = ['confirmsend', 'cancelsend', 'copy']
      }
      if (out.actions.indexOf('phone') !== -1) out.phone = COPY.phone + e.ref + '.'
      return out
    }

    /** "Send now as <user>": for the owner's own entry it sends at once; for an unowned entry it asks first (the confirm line). */
    function askSend(ref) {
      var e = readEntry(ref)
      var cur = currentUser()
      if (!e || cur === null) return Promise.resolve(e)
      if (e.owner === cur) return run(ref, { auto: false })
      if (e.owner !== null || !unownedSendOpen(e)) return Promise.resolve(e)
      asking = { ref: e.ref, user: cur }
      redraw()
      return Promise.resolve(e)
    }
    /** The confirm line's button: sends only while the confirm line is showing for this reference and this signed-in user. */
    function confirmSend(ref) {
      var r = normRef(ref)
      var cur = currentUser()
      if (!asking || asking.ref !== r || asking.user !== cur || cur === null) return Promise.resolve(readEntry(r))
      asking = null
      return run(r, { auto: false, confirmed: true })
    }
    function cancelSend() { asking = null; redraw() }

    /** Re-reads the cookie. A changed user resets the CSRF cache (a token from one session fails on another), then redraws. */
    function refresh() {
      var cur = currentUser()
      if (cur !== lastUser) {
        lastUser = cur
        asking = null // a confirm line belongs to the user who was asked
        if (env.csrf) env.csrf.reset()
      }
      redraw()
    }
    /** A storage change in another tab: wakes a waiting fingerprint claim and redraws. */
    function notify() {
      var w = waiting
      waiting = []
      w.forEach(function (res) { res() })
      redraw()
    }

    lastUser = currentUser()
    return {
      submit: submit,
      run: function (ref) { return run(ref, { auto: false }) },
      visit: visit,
      here: function () { return env.here() },
      afterWithdraw: afterWithdraw,
      beginSignIn: beginSignIn,
      view: function (ref) { return viewOf(readEntry(ref)) },
      allowsDetails: function (ref) { return detailsAllowed(readEntry(ref)) },
      record: function (ref) { return bookingRecord(ref) },
      askSend: askSend,
      confirmSend: confirmSend,
      cancelSend: cancelSend,
      viewOf: viewOf,
      entry: readEntry,
      entries: listEntries,
      update: update,
      refresh: refresh,
      notify: notify,
      currentUser: currentUser,
    }
  }

  var api = {
    TICKET_TYPE: TICKET_TYPE, NEW_URL: NEW_URL, FIND_URL: FIND_URL, USER_URL: USER_URL, ENTRY_PREFIX: ENTRY_PREFIX,
    CLAIM_PREFIX: CLAIM_PREFIX, RESUME_KEY: RESUME_KEY, LEGACY_KEYS: LEGACY_KEYS, COPY: COPY, MY_TICKETS: MY_TICKETS,
    NEW_TICKET_PATH: NEW_TICKET_PATH, LEASE_MS: LEASE_MS, RESUME_MS: RESUME_MS, TIMEOUT_MS: TIMEOUT_MS,
    makeCsrf: makeCsrf,
    subjectFor: subjectFor, descriptionFor: descriptionFor, buildTicketPayload: buildTicketPayload,
    buildLookupUrl: buildLookupUrl, lookupTicket: lookupTicket, loggedUser: loggedUser,
    parseAccEnvelope: parseAccEnvelope, cookieUserOf: cookieUserOf, signInHref: signInHref,
    normRef: normRef, fingerprint: fingerprint, createFlow: createFlow, plainTextFor: plainTextFor,
    // The DOM helpers take the page's document (the browser's, or a stand-in in the tests).
    decorateStays: decorateStays, markSentView: markSentView, releaseSavedDecision: releaseSavedDecision,
    copyText: copyText, renderKey: renderKey,
  }

  /* ---------------- browser wiring (not reached in Node) ---------------- */

  /** The Frappe sign-in token for the create: window.csrf_token, else read once from the portal page. The cache is keyed by
      the owner and reset when the owner changes. */
  function makeCsrf() {
    var user = null
    var token = null
    var pending = null
    return {
      reset: function () { user = null; token = null; pending = null },
      forUser: function (owner) {
        if (owner !== user) { user = owner; token = null; pending = null }
        if (window.csrf_token) return Promise.resolve(window.csrf_token)
        if (token) return Promise.resolve(token)
        if (!pending) {
          var asked = owner
          // The same timeout as request(): a stalled read aborts and ends in no-session, and the timer is cleared either way.
          var ctrl = typeof AbortController === 'function' ? new AbortController() : null
          var timer = ctrl ? setTimeout(function () { ctrl.abort() }, TIMEOUT_MS) : null
          var init = { credentials: 'same-origin', headers: { Accept: 'text/html' }, cache: 'no-store' }
          if (ctrl) init.signal = ctrl.signal
          var req = fetch(PORTAL_URL, init)
            .then(function (r) { return r.ok ? r.text() : '' })
            .then(function (html) {
              var m = /csrf_token["']?\s*[:=]\s*["']([A-Za-z0-9_\-]{8,})["']/.exec(html || '')
              if (!m) throw coded('no-session', '')
              if (asked === user) token = m[1] // a late reply for a previous owner is never cached
              return m[1]
            })
            .then(function (t) {
              if (timer) clearTimeout(timer)
              if (pending === req) pending = null
              return t
            }, function () {
              if (timer) clearTimeout(timer)
              if (pending === req) pending = null
              throw coded('no-session', '')
            })
          pending = req
        }
        return pending
      },
    }
  }

  /** One same-origin request with a timeout. Resolves {status, body}; body is null when the reply is not JSON. */
  function request(url, init) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null
    var timer = ctrl ? setTimeout(function () { ctrl.abort() }, TIMEOUT_MS) : null
    init.credentials = 'same-origin'
    init.cache = 'no-store'
    if (ctrl) init.signal = ctrl.signal
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var body = null
        try { body = t ? JSON.parse(t) : null } catch (e) { body = null }
        return { status: r.status, body: body }
      })
    }).catch(function (err) {
      if (err && err.code) throw err
      throw coded(err && err.name === 'AbortError' ? 'timeout' : 'network', '')
    }).then(function (out) { if (timer) clearTimeout(timer); return out }, function (err) {
      if (timer) clearTimeout(timer)
      throw err
    })
  }

  function browserEnv(booking, csrf) {
    var ls = window.localStorage
    var ss = window.sessionStorage
    var storage = {
      getItem: function (k) { return ls.getItem(k) },
      setItem: function (k, v) { ls.setItem(k, v) },
      removeItem: function (k) { ls.removeItem(k) },
      keys: function () {
        var out = []
        for (var i = 0; i < ls.length; i++) out.push(ls.key(i))
        return out
      },
    }
    var session = {
      getItem: function (k) { return ss.getItem(k) },
      setItem: function (k, v) { ss.setItem(k, v) },
      removeItem: function (k) { ss.removeItem(k) },
    }
    var tab = ss.getItem(TAB_KEY)
    if (!tab) { tab = Math.random().toString(36).slice(2) + Date.now().toString(36); ss.setItem(TAB_KEY, tab) }
    var liveLock = typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function'
    return {
      storage: storage,
      session: session,
      tab: tab,
      now: function () { return Date.now() },
      sleep: function (ms) { return new Promise(function (r) { setTimeout(r, ms) }) },
      cookie: function () { return document.cookie },
      here: function () { return location.pathname + location.search },
      io: {
        get: function (url) {
          return request(url, { method: 'GET', headers: { Accept: 'application/json' } })
        },
        post: function (path, body, meta) {
          return csrf.forUser(meta.owner).then(function (token) {
            if (!meta.stillOwner()) throw coded('identity', '') // the session changed after the token: no POST leaves
            return request(path, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Frappe-CSRF-Token': token },
              body: JSON.stringify(body),
            })
          })
        },
      },
      csrf: csrf,
      booking: {
        save: function (record) { return booking.origSave.call(booking.obj, record) },
        get: function (ref) { return booking.origGet.call(booking.obj, ref) },
        withdraw: function (ref) { return booking.origWithdraw.call(booking.obj, ref) },
      },
      every: function (ms, fn) { var id = setInterval(fn, ms); return function () { clearInterval(id) } },
      // The lock is per reference and only where the API exists (secure contexts). The send lease is the primary guard.
      withLock: liveLock ? function (ref, fn) {
        return navigator.locks.request('azurehaven.send.v2.' + ref, { ifAvailable: true }, function (lock) {
          return lock ? fn() : null
        })
      } : null,
    }
  }

  /* ---------------- My stays (connected): one status line per saved request, owner-scoped ---------------- */

  function lineText(view) { return view.text + (view.extra ? ' ' + view.extra : '') }
  /** Everything a status line shows. A line is redrawn when this changes (sign-in, account switch, new actions). */
  function renderKey(view) {
    return JSON.stringify([view.kind, view.ref, lineText(view), view.actions, view.user || null, view.phone || ''])
  }
  function lineFor(view, flow) {
    var p = document.createElement('p')
    p.className = 'stay-record__state'
    p.setAttribute('role', 'status')
    p.setAttribute('data-reserve-state', view.kind)
    p.setAttribute('data-ref', view.ref)
    p.setAttribute('data-key', renderKey(view))
    p.appendChild(document.createTextNode(lineText(view)))
    addActions(p, view, flow)
    return p
  }
  /** The buttons and links of a status view. Text nodes and attributes only. */
  function addActions(parent, view, flow) {
    view.actions.forEach(function (a) {
      if (a === 'mytickets') {
        var l = document.createElement('a')
        l.href = MY_TICKETS
        l.textContent = 'My tickets'
        parent.appendChild(document.createTextNode(' '))
        parent.appendChild(l)
      } else if (a === 'signin') {
        var s = document.createElement('a')
        s.href = signInHref(flow.here())
        s.setAttribute('data-reserve-action', 'signin')
        s.setAttribute('data-ref', view.ref)
        s.textContent = 'Sign in'
        parent.appendChild(document.createTextNode(' '))
        parent.appendChild(s)
      } else {
        var b = document.createElement('button')
        b.type = 'button'
        b.setAttribute('data-reserve-action', a)
        b.setAttribute('data-ref', view.ref)
        b.textContent = a === 'send' ? 'Send' : a === 'retry' ? 'Try again' : a === 'check' ? 'Check now' : a === 'sendnow' ? 'Send now as ' + view.user : a === 'confirmsend' ? 'Send' : a === 'cancelsend' ? 'Cancel' : a === 'copy' ? 'Copy request details' : ''
        if (b.textContent) { parent.appendChild(document.createTextNode(' ')); parent.appendChild(b) }
      }
    })
    if (view.phone) parent.appendChild(document.createTextNode(' ' + view.phone))
  }

  /** Idempotent: a line that is already right is left alone, so the observer that calls this does not loop. A withdrawn
      record keeps its status line (sent: the withdrawn copy and My tickets; unknown: the unknown line). */
  function decorateStays(root, flow) {
    var anyHidden = false
    Array.prototype.forEach.call(root.querySelectorAll('article.stay-record[data-ref]'), function (art) {
      var e = flow.entry(art.getAttribute('data-ref'))
      var view = e ? flow.viewOf(e) : null
      var hidden = !!view && view.kind === 'suspended'
      if (art.hidden !== hidden) art.hidden = hidden
      if (hidden) anyHidden = true
      var want = view && !hidden ? view : null
      var line = art.querySelector('[data-reserve-state]')
      if (line && want && line.getAttribute('data-key') === renderKey(want)) return
      if (line && line.parentNode) line.parentNode.removeChild(line)
      if (!want) return
      var kind = art.querySelector('.stay-record__kind')
      if (!kind || !kind.parentNode) return
      kind.parentNode.insertBefore(lineFor(want, flow), kind.nextSibling)
    })
    var old = root.querySelector('[data-reserve-suspended]')
    if (anyHidden && !old) {
      var s = document.createElement('p')
      s.className = 'my-stays__hidden'
      s.setAttribute('data-reserve-suspended', '')
      s.setAttribute('role', 'status')
      s.textContent = api.COPY.suspended
      root.insertBefore(s, root.firstChild)
    } else if (!anyHidden && old) {
      old.parentNode.removeChild(old)
    }
  }

  /* ---------------- reserve saved view: default-deny. Details show only after a positive decision (data-reserve-owner-ok) ---------------- */

  function eachIn(root, selector, fn) { Array.prototype.forEach.call(root.querySelectorAll(selector), fn) }

  /** Empties the details of the saved view. Nothing is kept: the owner path rebuilds them from the record. */
  function clearDetails(saved) {
    var sum = saved.querySelector('[data-reserve-saved-summary]')
    if (sum) while (sum.firstChild) sum.removeChild(sum.firstChild)
    var ta = saved.querySelector('[data-reserve-copy-text]')
    if (ta) ta.value = ''
    var mail = saved.querySelector('[data-reserve-mailto]')
    if (mail) mail.removeAttribute('href')
  }
  /** The front desk's address, from the saved view's own contact link (the one that is not the request mailto). */
  function contactEmail(saved) {
    var links = saved.querySelectorAll('a')
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href') || ''
      if (h.indexOf('mailto:') === 0 && links[i].getAttribute('data-reserve-mailto') === null) {
        try { return decodeURIComponent(h.slice(7).split('?')[0]) } catch (e) { return '' }
      }
    }
    return ''
  }
  /** The details of one saved record, rebuilt from that record only (never from values kept from another reference). */
  function renderDetails(saved, rec, mailtoFor) {
    var sum = saved.querySelector('[data-reserve-saved-summary]')
    if (sum) {
      while (sum.firstChild) sum.removeChild(sum.firstChild)
      linesFor(rec).forEach(function (r) {
        var p = document.createElement('p')
        var b = document.createElement('strong')
        b.textContent = r[0] + ': '
        p.appendChild(b)
        p.appendChild(document.createTextNode(String(r[1])))
        sum.appendChild(p)
      })
    }
    var ta = saved.querySelector('[data-reserve-copy-text]')
    if (ta) ta.value = plainTextFor(rec)
    var mail = saved.querySelector('[data-reserve-mailto]')
    var email = contactEmail(saved)
    if (mail) {
      if (mailtoFor && email) mail.setAttribute('href', mailtoFor(rec, email))
      else mail.removeAttribute('href')
    }
  }

  /** The decision for the saved view: it shows the reference on screen (reserve.js sets it), and the details only when the
      flow says this viewer may see that entry. Everything else is cleared. Run on load, after every reserve.js render, and
      on each redraw. Callers that changed the hash, the user or storage first call releaseSavedDecision(). */
  function paintSavedView(flow, mailtoFor) {
    var saved = document.querySelector('[data-reserve-saved]')
    var refEl = document.querySelector('[data-reserve-reference]')
    if (!saved || !refEl) return
    var ref = normRef(refEl.textContent)
    var e = flow.entry(ref)
    eachIn(saved, '[data-reserve-state]', function (el) { el.parentNode.removeChild(el) })
    eachIn(saved, '[data-reserve-suspended]', function (el) { el.parentNode.removeChild(el) })
    if (e) {
      eachIn(saved, 'a[href="' + NEW_TICKET_PATH + '"]', function (el) { el.hidden = true })
      eachIn(saved, '.reserve-saved__hub', function (el) { el.hidden = true }) // connected: the manual form is always hidden here
    }
    var rec = e ? flow.record(ref) : null
    if (e && rec && flow.allowsDetails(ref)) {
      saved.setAttribute('data-reserve-owner-ok', '')
      renderDetails(saved, rec, mailtoFor)
    } else {
      saved.removeAttribute('data-reserve-owner-ok')
      clearDetails(saved)
    }
    if (!e) return
    var view = flow.viewOf(e)
    var title = saved.querySelector('[data-reserve-saved-title]')
    var line
    if (view.kind === 'suspended') {
      line = document.createElement('p')
      line.className = 'reserve-saved__sent'
      line.setAttribute('role', 'status')
      line.setAttribute('data-reserve-suspended', '')
      line.textContent = COPY.suspended
    } else {
      line = lineFor(view, flow)
      line.className = 'reserve-saved__sent'
      line.setAttribute('data-ref', view.ref)
    }
    if (title && title.parentNode) title.parentNode.insertBefore(line, title.nextSibling)
    else saved.insertBefore(line, saved.firstChild)
  }
  /** Drops the decision: the details are hidden again until the next decision (called on every hash, user or storage change). */
  function releaseSavedDecision() {
    var saved = document.querySelector('[data-reserve-saved]')
    if (saved) saved.removeAttribute('data-reserve-owner-ok')
  }
  function markSentView(flow, mailtoFor) { paintSavedView(flow, mailtoFor) }

  /** Copies the request text. Without a clipboard, or when it refuses, a select-able read-only box is shown beside the
      button with a note, so the guest can copy it by hand. nav is navigator (undefined in the tests). Resolves the outcome. */
  function copyText(text, anchor, nav) {
    function note(msg) {
      var p = document.createElement('p')
      p.setAttribute('role', 'status')
      p.setAttribute('data-reserve-copy-note', '')
      p.textContent = msg
      if (anchor && anchor.parentNode) anchor.parentNode.appendChild(p)
      return p
    }
    function box() {
      if (!anchor || !anchor.parentNode) return 'nobox'
      note('Select the text and press Ctrl+C or Cmd+C to copy it.')
      var ta = document.createElement('textarea')
      ta.readOnly = true
      ta.rows = 6
      ta.setAttribute('data-reserve-copy-box', '')
      ta.value = text
      anchor.parentNode.appendChild(ta)
      return 'selectable'
    }
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard.writeText(text).then(function () {
        note('Copied to the clipboard.')
        return 'copied'
      }, function () { return box() })
    }
    return Promise.resolve(box())
  }

  function install() {
    var AH = window.AH
    if (!AH || !AH.booking || typeof AH.booking.submitReservation !== 'function') return
    var booking = AH.booking
    var csrf = makeCsrf()
    var env = browserEnv({
      obj: booking,
      origSave: booking.submitReservation,
      origGet: booking.get,
      origWithdraw: booking.withdraw,
    }, csrf)
    env.redraw = function () { redrawAll() }
    var flow = createFlow(env)
    var origGet = booking.get
    var origWithdraw = booking.withdraw
    var savedObserver = null
    function mailtoFor(rec, email) { return AH.booking.requestMailto(rec, email, true) }

    // Legacy keys from the earlier build (never on main): removed on load, no migration.
    LEGACY_KEYS.forEach(function (k) { try { window.localStorage.removeItem(k) } catch (e) { /* nothing to remove */ } })

    booking.submitReservation = function (record) { return flow.submit(record) }
    booking.get = function (ref) {
      var r = origGet.call(booking, ref)
      var e = flow.entry(ref)
      return r && e && e.state === 'sent' ? Object.assign({}, r, { delivery: 'sent', ticket: e.ticket }) : r
    }
    booking.withdraw = function (ref) {
      var r = origWithdraw.call(booking, ref)
      flow.afterWithdraw(ref)
      return r
    }

    function redrawAll() {
      var stays = document.getElementById('my-stays')
      if (stays) decorateStays(stays, flow)
      decideSaved()
    }
    /** One decision. Our own edits queue mutation records; takeRecords() drops them so the observer does not loop. */
    function decideSaved() {
      paintSavedView(flow, mailtoFor)
      if (savedObserver) savedObserver.takeRecords()
    }

    // reserve.js draws the saved view on hashchange (its listener was registered first). Ours runs after it.
    window.addEventListener('hashchange', function () { releaseSavedDecision(); setTimeout(redrawAll, 0) })
    window.addEventListener('storage', function () { releaseSavedDecision(); flow.notify() })
    window.addEventListener('focus', function () { releaseSavedDecision(); flow.refresh() })
    document.addEventListener('visibilitychange', function () { releaseSavedDecision(); flow.refresh() })
    // The action buttons and sign-in links on both pages (event delegation).
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-reserve-action]') : null
      if (!t) return
      var ref = t.getAttribute('data-ref')
      var action = t.getAttribute('data-reserve-action')
      if (action === 'signin') { flow.beginSignIn(ref); return }
      ev.preventDefault()
      if (action === 'copy') {
        var rec = origGet.call(booking, ref)
        if (rec) copyText(plainTextFor(rec), t, navigator)
        return
      }
      if (action === 'sendnow') { flow.askSend(ref); return }
      if (action === 'confirmsend') { flow.confirmSend(ref); return }
      if (action === 'cancelsend') { flow.cancelSend(); return }
      flow.run(ref)
    })
    var stays = document.getElementById('my-stays')
    if (stays && typeof MutationObserver === 'function') {
      new MutationObserver(function () { decorateStays(stays, flow) }).observe(stays, { childList: true, subtree: true })
    }
    // reserve.js renders the saved view on its own: every render (hidden, children) runs the decision again.
    var saved = document.querySelector('[data-reserve-saved]')
    if (saved && typeof MutationObserver === 'function') {
      savedObserver = new MutationObserver(function () { decideSaved() })
      savedObserver.observe(saved, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true })
    }
    // After reserve.js's own DOMContentLoaded listener (this script loads after it).
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decideSaved)
    else decideSaved()
    redrawAll()
    flow.visit().then(redrawAll, redrawAll)
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined' && window.AH) {
    install()
  }

  if (typeof module === 'object' && module && module.exports) module.exports = api
})()
