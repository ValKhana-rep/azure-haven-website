// The connected reservation form's Helpdesk ticket (S3-9, src/connected/assets/js/reserve-ticket.js): the ACC envelope
// parser (shapes from tools/tests/fixtures/acc-envelope.json), the owner binding to the native session user, the
// cross-tab rules (one record per reference, one update path, fingerprint lease, send lease, orphans), the sign-in
// action, and the ambiguity rules of the transition table. Every lookup reply is read from the fixture.
// Run: node --test tools/tests/reserve-ticket.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const source = fs.readFileSync(path.join(root, 'src/connected/assets/js/reserve-ticket.js'), 'utf8')
const FIX = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/acc-envelope.json'), 'utf8'))

// Classic script, no window and no document here: the browser wiring does not run, and module.exports carries the API.
function load() {
  const sandbox = { module: { exports: {} }, setTimeout, clearTimeout, Promise, URLSearchParams }
  vm.runInNewContext(source, sandbox, { filename: 'reserve-ticket.js' })
  return sandbox.module.exports
}
const T = load()
const plain = (x) => JSON.parse(JSON.stringify(x))

const REC = {
  ref: 'AH-7K3M9Q', kind: 'stay', itemId: 'sea-grape-suite', itemName: 'Sea Grape Suite',
  arrive: '2027-01-10', depart: '2027-01-13', guests: 2, transfer: true, staying: null,
  name: 'Test Guest', email: 'guest@example.test', phone: '+1 555 0100', notes: 'Late <b>flight</b> & "quiet" room',
  quote: { total: 645, estimate: false },
}
const USER_A = 'guest-a@example.test'
const USER_B = 'guest-b@example.test'

// ---- payload, subject, escaping, same-origin paths, reference shape, fingerprint (unchanged behaviour) -------------------

test('subject carries the booking reference and the item; the ticket type is Booking', () => {
  assert.equal(T.subjectFor(REC), 'Booking request AH-7K3M9Q: Sea Grape Suite')
  const body = T.buildTicketPayload(REC)
  assert.equal(body.doc.subject, 'Booking request AH-7K3M9Q: Sea Grape Suite')
  assert.equal(body.doc.ticket_type, 'Booking')
  assert.deepEqual(plain(body.attachments), [])
})

test('the create carries the plain reference in acc_request_ref, and the subject still carries it', () => {
  const body = T.buildTicketPayload({ ...REC, ref: ' ah-7k3m9q ' })
  assert.equal(body.doc.acc_request_ref, 'AH-7K3M9Q')
  assert.match(body.doc.subject, /AH-7K3M9Q/)
})

test('description: one paragraph per fact, every value escaped, empty facts left out', () => {
  const html = T.descriptionFor(REC)
  assert.match(html, /<p><strong>Booking reference:<\/strong> AH-7K3M9Q<\/p>/)
  assert.match(html, /Late &lt;b&gt;flight&lt;\/b&gt; &amp; &quot;quiet&quot; room/)
  assert.doesNotMatch(html, /<b>/)
  assert.match(html, /Airport transfer requested:<\/strong> Yes/)
  assert.match(html, /US\$645/)
  assert.doesNotMatch(html, /Start time|Date:|undefined|null/)
})

test('the payload builder does not depend on a missing field', () => {
  const sparse = { ref: 'AH-222222', kind: 'experience', itemName: 'Yard cooking class', guests: 1 }
  assert.match(T.descriptionFor(sparse), /Guests:<\/strong> 1/)
  assert.doesNotMatch(T.descriptionFor(sparse), /undefined|null|Name:/)
  assert.equal(T.subjectFor({ ref: 'AH-222222', kind: 'experience' }), 'Booking request AH-222222: experience')
})

test('a reference that is not AH-plus-six capitals or digits is refused before anything is sent', () => {
  for (const bad of ['', 'AH-7K3M9', 'AH-7K3M9Q%', 'AH-7K3M9Q_', 'ah-7k3m9q x', "AH-7K3M9Q' OR 1=1"]) {
    assert.throws(() => T.buildLookupUrl(bad), (e) => e.code === 'bad-ref', bad)
    assert.throws(() => T.subjectFor({ ref: bad, kind: 'stay' }), (e) => e.code === 'bad-ref', bad)
  }
  assert.equal(T.normRef(' ah-7k3m9q '), 'AH-7K3M9Q')
})

test('the owner lookup is the ACC find_my_ticket endpoint with the reference as its only argument', () => {
  assert.equal(T.FIND_URL, '/api/method/ai_call_center.api.ticket_ref.find_my_ticket')
  assert.equal(T.buildLookupUrl('ah-7k3m9q'), T.FIND_URL + '?ref=AH-7K3M9Q')
  assert.doesNotMatch(T.buildLookupUrl('AH-7K3M9Q'), /subject|filters|frappe\.client/)
})

test('every endpoint is a same-origin path: no host, no protocol-relative URL', () => {
  for (const url of [T.NEW_URL, T.FIND_URL, T.USER_URL]) {
    assert.ok(url.startsWith('/api/method/'), url)
    assert.ok(!url.startsWith('//'), url)
    assert.doesNotMatch(url, /^https?:|\/\/[a-z0-9.-]+\./i, url)
  }
  assert.equal(T.NEW_URL, '/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new')
  assert.equal(T.USER_URL, '/api/method/frappe.auth.get_logged_user')
})

test('the fingerprint is the same for the same request in any key order, and changes with an edit', () => {
  assert.equal(T.fingerprint({ a: 1, b: { c: 2, d: 3 } }), T.fingerprint({ b: { d: 3, c: 2 }, a: 1 }))
  assert.equal(T.fingerprint(REC), T.fingerprint({ ...REC }))
  assert.notEqual(T.fingerprint(REC), T.fingerprint({ ...REC, guests: 3 }))
  assert.match(T.fingerprint(REC), /^[0-9a-f]{1,8}$/)
})

test('the sign-in link keeps the path as the redirect, encoded, and never a fragment', () => {
  assert.equal(T.signInHref('/reserve.html?item=sea&x=1'), '/login?redirect-to=%2Freserve.html%3Fitem%3Dsea%26x%3D1')
  assert.equal(T.cookieUserOf('a=1; user_id=guest-a%40example.test; b=2'), 'guest-a@example.test')
  assert.equal(T.cookieUserOf('system_user=no; user_id=Guest'), null, 'Guest is no user')
  assert.equal(T.cookieUserOf('a=1'), null, 'a missing cookie is no user')
})

// ---- Sol 1: the envelope (fixture only) --------------------------------------------------------------------------------

test('parseAccEnvelope reads each fixture shape: ok, not found, the error codes, and retryable on 429', () => {
  const ok = T.parseAccEnvelope(FIX.found.http, FIX.found.body)
  assert.deepEqual(plain(ok), { kind: 'ok', data: { ticket: 'HD-TKT-0001' } })
  assert.deepEqual(plain(T.parseAccEnvelope(FIX.not_found.http, FIX.not_found.body)), { kind: 'ok', data: { ticket: null } })
  for (const [key, code, retryable] of [
    ['unauthenticated_401', 'unauthenticated', false], ['forbidden_403', 'forbidden', false],
    ['invalid_400', 'invalid_request', false], ['rate_limited_429', 'rate_limited', true],
  ]) {
    const r = T.parseAccEnvelope(FIX[key].http, FIX[key].body)
    assert.equal(r.kind, 'error', key)
    assert.equal(r.code, code, key)
    assert.equal(r.retryable, retryable, key)
  }
})

test('parseAccEnvelope: the old shape {message:{ticket}} is malformed, and so is a 200 with no status ok', () => {
  assert.equal(T.parseAccEnvelope(200, { message: { ticket: 'HD-TKT-0001' } }).kind, 'malformed')
  assert.equal(T.parseAccEnvelope(200, { message: { status: 'rejected', data: { ticket: null } } }).kind, 'malformed')
  assert.equal(T.parseAccEnvelope(200, null).kind, 'malformed')
  assert.equal(T.parseAccEnvelope(500, { message: { ticket: 'x' } }).kind, 'malformed')
})

// ---- the world: one browser (shared storage and cookie jar), several tabs, a fake clock, a fake ACC/Helpdesk --------

function world() {
  const w = {
    clock: { t: 1000000 }, timers: [], kv: new Map(), user: null, redraws: 0, csrfResets: 0,
    refs: ['AH-7K3M9Q', 'AH-2B4C6D', 'AH-3C5D7E', 'AH-4D6E8F'], refIdx: 0, records: [],
    tickets: new Map(), nextTicket: 1, tabs: [],
  }
  w.cookie = () => (w.user ? 'system_user=yes; user_id=' + encodeURIComponent(w.user) : 'system_user=no; user_id=Guest')
  w.sleep = (ms) => (ms <= 0 ? Promise.resolve() : new Promise((res) => w.timers.push({ at: w.clock.t + ms, res })))
  w.advance = (ms) => {
    w.clock.t += ms
    const due = w.timers.filter((x) => x.at <= w.clock.t)
    w.timers = w.timers.filter((x) => x.at > w.clock.t)
    due.forEach((x) => x.res())
  }
  w.booking = {
    save(record) {
      const saved = { ...record, ref: w.refs[w.refIdx++], status: 'requested', delivery: 'local' }
      w.records.push(saved)
      return Promise.resolve(JSON.parse(JSON.stringify(saved)))
    },
    get(ref) { const r = w.records.find((x) => x.ref === ref); return r ? { ...r } : null },
    withdraw(ref) { const r = w.records.find((x) => x.ref === ref); if (!r) return null; r.status = 'withdrawn'; return { ...r } },
  }
  w.server = fakeServer(w)
  return w
}

const settle = (r) => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r))
const fixture = (key) => ({ status: FIX[key].http, body: JSON.parse(JSON.stringify(FIX[key].body)) })
const withTicket = (reply, name) => { const r = JSON.parse(JSON.stringify(reply)); r.body.message.data.ticket = name; return r }
const timeoutErr = () => Object.assign(new Error('timeout'), { code: 'timeout' })
const refOf = (url) => new URL(url, 'http://fake.invalid').searchParams.get('ref')
const CREATED = (name) => ({ status: 200, body: { message: { name, doctype: 'HD Ticket' } } })
const refused = (status, exc) => ({ status, body: { exc_type: exc } })

/** The Frappe/ACC stand-in. Replies follow the fixture; hooks let a test script one reply. Creates keep one ticket per reference. */
function fakeServer(w) {
  const s = { gets: [], posts: [], onGet: null, onPost: null, userReply: null }
  s.get = (url) => {
    s.gets.push(url.split('?')[0])
    if (s.onGet) { const r = s.onGet(url); if (r !== undefined) return settle(r) }
    if (url.indexOf('/api/method/frappe.auth.get_logged_user') === 0) {
      if (s.userReply) return settle(s.userReply)
      return settle(w.user ? { status: 200, body: { message: w.user } } : { status: 403, body: { exc_type: 'PermissionError' } })
    }
    if (url.indexOf(T.FIND_URL) === 0) {
      if (!w.user) return settle(fixture('unauthenticated_401'))
      const t = w.tickets.get(refOf(url))
      if (t && t.owner === w.user) return settle(withTicket(fixture('found'), t.name))
      return settle(fixture('not_found'))
    }
    throw new Error('unexpected GET ' + url)
  }
  s.post = (p, body, meta) => {
    s.posts.push({ path: p, ref: body.doc.acc_request_ref, owner: meta.owner, user: w.user })
    if (s.onPost) { const r = s.onPost(body, meta); if (r !== undefined) return r instanceof Promise ? r : settle(r) }
    if (!meta.stillOwner()) return Promise.reject(Object.assign(new Error('identity'), { code: 'identity' }))
    if (!w.user) return settle(refused(403, 'PermissionError'))
    const ref = body.doc.acc_request_ref
    if (w.tickets.has(ref)) return settle(refused(417, 'UniqueValidationError'))
    const name = 'HD-TKT-' + String(w.nextTicket++).padStart(4, '0')
    w.tickets.set(ref, { name, owner: w.user })
    return settle(CREATED(name))
  }
  return s
}

/** One tab of the browser: its own session storage, the shared local storage, the shared cookie and booking store. */
function tab(w, name) {
  const session = new Map()
  const env = {
    tab: name,
    storage: {
      getItem: (k) => (w.kv.has(k) ? w.kv.get(k) : null),
      setItem: (k, v) => { w.kv.set(k, String(v)) },
      removeItem: (k) => { w.kv.delete(k) },
      keys: () => [...w.kv.keys()],
    },
    session: {
      getItem: (k) => (session.has(k) ? session.get(k) : null),
      setItem: (k, v) => { session.set(k, String(v)) },
      removeItem: (k) => { session.delete(k) },
    },
    now: () => w.clock.t,
    sleep: w.sleep,
    cookie: w.cookie,
    here: () => '/reserve.html?item=sea-grape-suite',
    io: {
      get: (url) => w.server.get(url),
      post: (p, body, meta) => w.server.post(p, body, meta),
    },
    booking: w.booking,
    csrf: { reset() { w.csrfResets++ } },
    redraw() { w.redraws++ },
  }
  const flow = T.createFlow(env)
  flow.name = name
  w.tabs.push(flow)
  return flow
}
/** A storage event in every other tab (a browser does not deliver it to the writer). */
function dispatchStorage(w, writer) {
  w.tabs.forEach((t) => { if (t !== writer) t.notify() })
}
const entryOf = (w, ref) => JSON.parse(w.kv.get(T.ENTRY_PREFIX + ref) || 'null')

test('Sol 1: a found lookup reuses the ticket with no POST; not_found sends exactly one POST and is sent', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? fixture('found') : undefined)
  const out = await t.submit(REC)
  assert.equal(out.delivery, 'sent')
  assert.equal(out.ticket, 'HD-TKT-0001')
  assert.equal(w.server.posts.length, 0, 'found: no create')

  const w2 = world()
  w2.user = USER_A
  const t2 = tab(w2, 't2')
  w2.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? fixture('not_found') : undefined)
  const out2 = await t2.submit(REC)
  assert.equal(out2.delivery, 'sent')
  assert.equal(w2.server.posts.length, 1, 'not found: exactly one create')
})

test('Sol 1: the old reply shape is malformed, so the lookup fails before any create (failed, unreachable)', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? { status: 200, body: { message: { ticket: 'HD-TKT-0001' } } } : undefined)
  const out = await t.submit(REC)
  assert.equal(out.delivery, 'local')
  assert.equal(out.state, 'failed')
  assert.equal(entryOf(w, REC.ref).lastCode, 'unreachable')
  assert.equal(w.server.posts.length, 0)
})

// ---- Sol 2: owner binding (the native session user) and privacy ---------------------------------------------------------

test('Sol 2: after a sign-out and a switch to another guest, A\'s request is suspended: no GET or POST, hidden, no details shown', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr()) // the reply never comes: unknown, owner A
  const first = await t.submit(REC)
  assert.equal(first.state, 'unknown')
  assert.equal(entryOf(w, REC.ref).owner, USER_A)
  assert.equal(entryOf(w, REC.ref).ambiguous, true)

  w.user = USER_B
  const page = tab(w, 't2')
  const gets = w.server.gets.length
  const posts = w.server.posts.length
  await page.visit()
  assert.equal(w.server.gets.length, gets, 'no lookup for A\'s ref')
  assert.equal(w.server.posts.length, posts, 'no create for A\'s ref')
  const view = page.view(REC.ref)
  assert.equal(view.kind, 'suspended')
  assert.equal(view.text, T.COPY.suspended, 'one summary line, not the owner')
  assert.doesNotMatch(JSON.stringify(view), /guest-a|guest@example|Test Guest|555/)
})

test('Sol 2: a signed-out guest does not see an owned request either (suspended, no network)', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t.submit(REC)
  w.user = null
  const page = tab(w, 't2')
  const posts = w.server.posts.length
  await page.visit()
  assert.equal(page.view(REC.ref).kind, 'suspended')
  assert.equal(w.server.posts.length, posts)
})

test('Sol 2: B signs in and submits an identical form: A\'s reference is not reused, a new reference is created for B', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t.submit(REC)
  const aRef = REC.ref
  w.server.onPost = undefined
  w.user = USER_B
  const page = tab(w, 't2')
  const out = await page.submit(REC)
  assert.notEqual(out.ref, aRef)
  assert.equal(out.delivery, 'sent')
  assert.equal(entryOf(w, out.ref).owner, USER_B)
  assert.equal(entryOf(w, aRef).owner, USER_A, 'A\'s entry untouched')
})

test('Sol 2: the owner is bound only after get_logged_user returns U and the lookup is ok; a different user means nothing is sent', async () => {
  const w = world()
  w.user = USER_A
  w.server.userReply = { status: 200, body: { message: USER_B } }
  const t = tab(w, 't1')
  const out = await t.submit(REC)
  assert.equal(out.delivery, 'local')
  assert.equal(w.server.posts.length, 0, 'nothing sent when the server names another user')
  assert.equal(entryOf(w, REC.ref).owner, null, 'no owner bound')
})

test('Sol 2: the cookie changes between the lookup and the POST: the POST is not sent and the state is definitive (no POST left)', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onGet = (url) => {
    if (url.indexOf(T.FIND_URL) === 0) { w.user = USER_B; return fixture('not_found') }
    return undefined
  }
  const out = await t.submit(REC)
  assert.equal(w.server.posts.length, 0, 'the synchronous re-check stops the POST')
  assert.equal(out.state, 'draft', 'no POST left: definitive and not ambiguous')
  assert.equal(entryOf(w, REC.ref).postStarted, false)
})

test('Sol 2: the CSRF token cache is reset when the signed-in user changes', () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  assert.equal(w.csrfResets, 0)
  t.refresh()
  assert.equal(w.csrfResets, 0, 'same user: no reset')
  w.user = USER_B
  t.refresh()
  assert.equal(w.csrfResets, 1, 'a changed user resets the token cache')
})

// P-23: the sign-in token read (makeCsrf) has the same timeout as the POST path. A stalled read aborts after TIMEOUT_MS
// and ends in the retryable no-session failure; no token is cached and nothing is posted. The timer is cleared either way.
function loadCsrf(fetchImpl) {
  const timers = []
  const cleared = []
  const seen = []
  const sandbox = {
    module: { exports: {} }, Promise, URLSearchParams, AbortController, window: {},
    setTimeout: (fn, ms) => { const id = { fn, ms }; timers.push(id); return id },
    clearTimeout: (id) => { cleared.push(id) },
    fetch: (url, init) => { seen.push({ url, init }); return fetchImpl(init) },
  }
  vm.runInNewContext(source, sandbox, { filename: 'reserve-ticket.js' })
  return { csrf: sandbox.module.exports.makeCsrf(), timers, cleared, seen }
}

test('P-23: a stalled sign-in token read aborts after TIMEOUT_MS, ends no-session, and clears its timer', async () => {
  const stall = (init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
  })
  const { csrf, timers, cleared, seen } = loadCsrf(stall)
  const pending = csrf.forUser('guest@example.test')
  assert.equal(timers.length, 1, 'one timer is armed for the token read')
  assert.equal(timers[0].ms, T.TIMEOUT_MS)
  assert.equal(seen[0].init.signal.aborted, false)
  timers[0].fn() // the timeout fires: the read is aborted
  await assert.rejects(pending, (e) => e.code === 'no-session')
  assert.equal(seen[0].init.signal.aborted, true)
  assert.deepEqual(cleared, [timers[0]], 'the timer is cleared after the failure')
})

test('P-23: the sign-in token read clears its timer on success and on a network error', async () => {
  const ok = async () => ({ ok: true, text: async () => '<script>csrf_token = "abcdefgh12";</script>' })
  const a = loadCsrf(ok)
  assert.equal(await a.csrf.forUser('guest@example.test'), 'abcdefgh12')
  assert.deepEqual(a.cleared, [a.timers[0]], 'success clears the timer')

  const broken = async () => { throw new Error('offline') }
  const b = loadCsrf(broken)
  await assert.rejects(b.csrf.forUser('guest@example.test'), (e) => e.code === 'no-session')
  assert.deepEqual(b.cleared, [b.timers[0]], 'a network error clears the timer')
})

// ---- Sol 3: cross-tab ---------------------------------------------------------------------------------------------------

test('Sol 3: tab 2, opened before tab 1 saved, reuses tab 1\'s reference: one reference is posted and one record is saved', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const t2 = tab(w, 't2') // opened before t1 saves anything
  w.server.onPost = (body) => (w.server.posts.length === 1 ? Promise.reject(timeoutErr()) : undefined)
  const first = await t1.submit(REC)
  assert.equal(first.state, 'unknown')
  const second = await t2.submit(REC)
  assert.equal(second.ref, REC.ref, 'the stored entry is re-read at submit')
  assert.equal(new Set(w.server.posts.map((p) => p.ref)).size, 1, 'one distinct reference posted')
  assert.equal(w.records.length, 1, 'one saved record')
  assert.equal(second.state, 'sent')
})

test('Sol 3: two tabs send the same reference: the server refuses the second create as a duplicate, the lookup finds it, both end sent', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const t2 = tab(w, 't2')
  const first = await t1.submit(REC) // the one ticket exists now, owned by A
  assert.equal(first.delivery, 'sent')
  // t2 holds a stale copy of the entry (draft) and its lookup lags once: not_found, then found.
  w.kv.set(T.ENTRY_PREFIX + REC.ref, JSON.stringify({ ...entryOf(w, REC.ref), state: 'draft', owner: USER_A, lease: null }))
  let lag = true
  w.server.onGet = (url) => {
    if (url.indexOf(T.FIND_URL) !== 0) return undefined
    if (lag) { lag = false; return fixture('not_found') }
    return undefined
  }
  const out = await t2.run(REC.ref)
  assert.equal(w.tickets.size, 1, 'the server holds one ticket')
  assert.equal(w.server.posts.filter((p) => p.ref === REC.ref).length, 2, 'the second create was refused as a duplicate')
  assert.equal(out.state, 'sent')
  assert.equal(entryOf(w, REC.ref).state, 'sent')
})

test('Sol 3: a stale tab cannot write unknown after the other tab wrote sent (update() is a no-op)', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  await t1.submit(REC)
  assert.equal(entryOf(w, REC.ref).state, 'sent')
  const stale = tab(w, 't2')
  const back = stale.update(REC.ref, (x) => ({ ...x, state: 'unknown', ambiguous: true, lastCode: 500 }))
  assert.equal(back.state, 'sent', 'the stored entry is returned unchanged')
  assert.equal(entryOf(w, REC.ref).state, 'sent')
  assert.equal(entryOf(w, REC.ref).lastCode, null)
})

test('Sol 3: a storage event redraws the status lines without a reload', () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const t2 = tab(w, 't2')
  const before = w.redraws
  dispatchStorage(w, t1)
  assert.ok(w.redraws > before, 'the other tab redraws on a storage event')
})

test('Sol 3: an orphaned sending entry with postStarted becomes unknown (ambiguous); without it, draft', () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  const base = { v: 2, ref: REC.ref, fp: T.fingerprint(REC), owner: USER_A, state: 'sending', ambiguous: false,
    postStarted: true, ticket: null, attempts: 1, lastCode: null, lease: { tab: 'gone', until: w.clock.t - 1 }, updatedAt: 1 }
  w.kv.set(T.ENTRY_PREFIX + REC.ref, JSON.stringify(base))
  t.visit()
  const a = entryOf(w, REC.ref)
  assert.equal(a.state, 'unknown')
  assert.equal(a.ambiguous, true)
  assert.equal(a.lease, null)

  const other = { ...base, ref: 'AH-2B4C6D', postStarted: false, owner: null }
  w.kv.set(T.ENTRY_PREFIX + 'AH-2B4C6D', JSON.stringify(other))
  t.visit()
  assert.equal(entryOf(w, 'AH-2B4C6D').state, 'draft')
})

test('Sol 3: the fingerprint lease: the second tab waits for the first tab\'s claim and then reuses its reference', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const t2 = tab(w, 't2')
  const fp = T.fingerprint(REC)
  w.kv.set(T.CLAIM_PREFIX + fp, JSON.stringify({ tab: 't1', until: w.clock.t + 15000 }))
  const pending = t2.submit(REC)
  await new Promise((r) => setTimeout(r, 0))
  // tab 1 finishes its save: entry persisted, claim released, then the storage event reaches tab 2
  const saved = await w.booking.save(REC)
  w.kv.set(T.ENTRY_PREFIX + saved.ref, JSON.stringify({ v: 2, ref: saved.ref, fp, owner: null, state: 'draft', ambiguous: false,
    postStarted: false, ticket: null, attempts: 0, lastCode: null, lease: null, updatedAt: w.clock.t, createdAt: w.clock.t }))
  w.kv.delete(T.CLAIM_PREFIX + fp)
  dispatchStorage(w, t1)
  const out = await pending
  assert.equal(out.ref, saved.ref, 'the waiting tab reuses the reference')
  assert.equal(w.records.length, 1, 'one saved record')
  // a reused unowned draft is not sent by the form submit: it waits for the confirm line
  assert.equal(out.state, 'draft')
  assert.equal(w.server.posts.length, 0)
  await t2.askSend(out.ref)
  const sent = await t2.confirmSend(out.ref)
  assert.equal(sent.state, 'sent')
  assert.equal(w.server.posts.length, 1, 'one create after the confirm')
  assert.equal(t1.name, 't1')
})

// ---- Sign-in (e) ------------------------------------------------------------------------------------------------------

test('Sol 4: a guest submits: no lookup or POST, the state is needs_sign_in, the sign-in link keeps the path, and no manual form is offered', async () => {
  const w = world()
  const t = tab(w, 't1')
  const out = await t.submit(REC)
  assert.equal(out.state, 'needs_sign_in')
  assert.equal(w.server.gets.length, 0)
  assert.equal(w.server.posts.length, 0)
  const view = t.view(REC.ref)
  assert.ok(view.actions.indexOf('signin') !== -1)
  assert.equal(view.actions.indexOf('sendnow'), -1, 'a guest has no account to send as')
  assert.equal(T.signInHref(t.here()), '/login?redirect-to=%2Freserve.html%3Fitem%3Dsea-grape-suite')
  assert.doesNotMatch(JSON.stringify(view), /my-tickets\/new/)
})

test('Sol 4: a lookup 401 gives needs_sign_in, not unknown, and sends nothing', async () => {
  const w = world()
  w.user = USER_A
  w.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? fixture('unauthenticated_401') : undefined)
  const t = tab(w, 't1')
  const out = await t.submit(REC)
  assert.equal(out.state, 'needs_sign_in')
  assert.equal(w.server.posts.length, 0)
})

test('Sol 4: sign-in with a fresh intent resumes, binds the owner to the new user and sends once; a stale intent does not send', async () => {
  const w = world()
  const t = tab(w, 't1')
  await t.submit(REC) // guest: needs_sign_in, owner null
  t.beginSignIn(REC.ref)
  w.user = USER_A
  await t.visit()
  assert.equal(entryOf(w, REC.ref).state, 'sent')
  assert.equal(entryOf(w, REC.ref).owner, USER_A)
  assert.equal(w.server.posts.length, 1)

  const w2 = world()
  const t2 = tab(w2, 't2')
  await t2.submit(REC)
  t2.beginSignIn(REC.ref)
  w2.advance(31 * 60 * 1000) // the intent is stale
  w2.user = USER_B
  await t2.visit()
  assert.equal(entryOf(w2, REC.ref).state, 'needs_sign_in', 'no automatic send')
  assert.equal(w2.server.posts.length, 0)
  const view = t2.view(REC.ref)
  assert.ok(view.actions.indexOf('sendnow') !== -1)
  assert.equal(view.user, USER_B, 'Send now as the current account')
})

test('Sol 4: a lookup 403 (role missing) gives needs_sign_in with the role copy', async () => {
  const w = world()
  w.user = USER_A
  w.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? fixture('forbidden_403') : undefined)
  const t = tab(w, 't1')
  const out = await t.submit(REC)
  assert.equal(out.state, 'needs_sign_in')
  assert.equal(out.lastCode, 'role')
  assert.equal(t.view(REC.ref).text, T.COPY.signInRole)
  assert.equal(w.server.posts.length, 0)
})

test('Sol 4: needs_sign_in with ambiguity: after sign-in it recovers and can only end as sent or unknown', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => { w.tickets.set(REC.ref, { name: 'HD-TKT-0100', owner: USER_A }); return Promise.reject(timeoutErr()) } // committed, reply lost
  await t.submit(REC)
  assert.equal(entryOf(w, REC.ref).state, 'unknown')
  w.server.onPost = undefined
  const saved = w.server.userReply
  w.server.userReply = { status: 403, body: { exc_type: 'PermissionError' } } // session gone: a guest now
  await t.run(REC.ref)
  assert.equal(entryOf(w, REC.ref).state, 'needs_sign_in')
  assert.equal(entryOf(w, REC.ref).ambiguous, true, 'ambiguity is kept')
  w.server.userReply = saved
  const page = tab(w, 't2')
  await page.visit()
  assert.equal(entryOf(w, REC.ref).state, 'sent')
  assert.equal(entryOf(w, REC.ref).ambiguous, true)
})

// ---- Ambiguity (d) ----------------------------------------------------------------------------------------------------

test('Sol 5: the first POST times out (unknown); the recovery lookup is null and the resend gets 429: stays unknown with lastCode 429; the commit is found on the next visit', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = (body, meta) => (w.server.posts.length === 1 ? Promise.reject(timeoutErr()) : refused(429, undefined))
  await t.submit(REC)
  assert.equal(entryOf(w, REC.ref).state, 'unknown')
  await t.run(REC.ref)
  const e = entryOf(w, REC.ref)
  assert.equal(e.state, 'unknown', 'not failed, not cleared')
  assert.equal(e.lastCode, 429)
  assert.equal(e.ambiguous, true)
  w.tickets.set(REC.ref, { name: 'HD-TKT-0200', owner: USER_A }) // the original create commits later
  w.server.onPost = undefined
  const page = tab(w, 't2')
  await page.visit()
  assert.equal(entryOf(w, REC.ref).state, 'sent')
  assert.equal(entryOf(w, REC.ref).ticket, 'HD-TKT-0200')
})

for (const [label, reply] of [
  ['417 validation', refused(417, 'ValidationError')],
  ['400 CSRFTokenError', refused(400, 'CSRFTokenError')],
]) {
  test(`Sol 5 (${label}): a definitive refusal on the resend after an ambiguous create stays unknown`, async () => {
    const w = world()
    w.user = USER_A
    const t = tab(w, 't1')
    w.server.onPost = () => (w.server.posts.length === 1 ? Promise.reject(timeoutErr()) : reply)
    await t.submit(REC)
    await t.run(REC.ref)
    const e = entryOf(w, REC.ref)
    assert.equal(e.state, 'unknown')
    assert.equal(e.ambiguous, true)
    assert.equal(e.lastCode, reply.status)
  })
}

test('Sol 5: a definitive 417 with no prior ambiguity gives failed/refused; Try again reuses the same reference', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => (w.server.posts.length === 1 ? refused(417, 'ValidationError') : undefined)
  const out = await t.submit(REC)
  assert.equal(out.state, 'failed')
  assert.equal(entryOf(w, REC.ref).lastCode, 417)
  const retry = await t.run(REC.ref)
  assert.equal(retry.state, 'sent')
  assert.equal(w.records.length, 1, 'the same reference, no second record')
  assert.equal(w.server.posts.length, 2)
})

test('Sol 5: a lookup 5xx with no POST ever started gives failed/unreachable; with ambiguity set it stays unknown', async () => {
  const w = world()
  w.user = USER_A
  w.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? { status: 500, body: null } : undefined)
  const t = tab(w, 't1')
  const out = await t.submit(REC)
  assert.equal(out.state, 'failed')
  assert.equal(entryOf(w, REC.ref).lastCode, 'unreachable')
  assert.equal(w.server.posts.length, 0)

  const w2 = world()
  w2.user = USER_A
  const t2 = tab(w2, 't1')
  w2.server.onPost = () => Promise.reject(timeoutErr())
  await t2.submit(REC)
  w2.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? { status: 500, body: null } : undefined)
  await t2.run(REC.ref)
  assert.equal(entryOf(w2, REC.ref).state, 'unknown')
  assert.equal(entryOf(w2, REC.ref).ambiguous, true)
})

for (const [label, reply] of [
  ['200 with no name', { status: 200, body: { message: {} } }],
  ['200 unreadable body', { status: 200, body: null }],
  ['502', { status: 502, body: null }],
  ['504', { status: 504, body: null }],
  ['abort', 'abort'],
]) {
  test(`Sol 5: a create with ${label} is unknown with ambiguity set`, async () => {
    const w = world()
    w.user = USER_A
    const t = tab(w, 't1')
    w.server.onPost = () => (reply === 'abort' ? Promise.reject(timeoutErr()) : reply)
    const out = await t.submit(REC)
    assert.equal(out.state, 'unknown')
    assert.equal(entryOf(w, REC.ref).ambiguous, true)
    assert.equal(entryOf(w, REC.ref).state, 'unknown')
  })
}

test('Sol 5: withdraw on an unknown entry makes recovery lookup-only: no create is sent', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t.submit(REC)
  w.booking.withdraw(REC.ref)
  t.afterWithdraw(REC.ref)
  assert.equal(entryOf(w, REC.ref).state, 'unknown', 'kept: an ambiguous create may still be in the Haven')
  const posts = w.server.posts.length
  const out = await t.run(REC.ref)
  assert.equal(w.server.posts.length, posts, 'no create for a withdrawn request')
  assert.equal(out.state, 'unknown')
})

test('Sol 5: withdraw on a draft entry removes it', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  const saved = await w.booking.save(REC)
  w.kv.set(T.ENTRY_PREFIX + saved.ref, JSON.stringify({ v: 2, ref: saved.ref, fp: T.fingerprint(REC), owner: null, state: 'draft',
    ambiguous: false, postStarted: false, ticket: null, attempts: 0, lastCode: null, lease: null, updatedAt: 1 }))
  w.booking.withdraw(saved.ref)
  t.afterWithdraw(saved.ref)
  assert.equal(w.kv.has(T.ENTRY_PREFIX + saved.ref), false)
})

test('at most one automatic attempt per reference per page load, and no timers are added by the visits', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t.submit(REC)
  const page = tab(w, 't2')
  await page.visit()
  const gets = w.server.gets.length
  const posts = w.server.posts.length
  const timers = w.timers.length
  await page.visit()
  await page.visit()
  assert.equal(w.server.gets.length, gets, 'no second automatic lookup')
  assert.equal(w.server.posts.length, posts, 'no second automatic create')
  assert.equal(w.timers.length, timers, 'no timers')
})

test('no personal detail is stored in the per-reference entries or the claim keys', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  await t.submit(REC)
  for (const k of w.kv.keys()) {
    if (k.indexOf('azurehaven.') !== 0) continue
    assert.doesNotMatch(w.kv.get(k), /Test Guest|guest@example|555 0100|Late|flight/, k)
  }
})

// ---- the invariants: a property test over random write sequences ---------------------------------------------------------

test('property: random writes through update() never break I1 (sticky ambiguity), I2 (postStarted implies owner), I3 (sent implies ticket), and never make an ambiguous entry failed or draft', () => {
  let seed = 20261218
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n }
  const states = ['draft', 'sending', 'sent', 'unknown', 'needs_sign_in', 'failed']
  for (let run = 0; run < 40; run++) {
    const w = world()
    w.user = USER_A
    const t = tab(w, 't1')
    const ref = REC.ref
    w.kv.set(T.ENTRY_PREFIX + ref, JSON.stringify({ v: 2, ref, fp: 'abc', owner: null, state: 'draft', ambiguous: false,
      postStarted: false, ticket: null, attempts: 0, lastCode: null, lease: null, updatedAt: 0 }))
    for (let step = 0; step < 60; step++) {
      const before = entryOf(w, ref)
      const next = {
        state: states[rnd(states.length)], ambiguous: rnd(2) === 0, postStarted: rnd(2) === 0,
        owner: [null, USER_A, USER_B][rnd(3)], ticket: [null, 'HD-TKT-0009'][rnd(2)],
      }
      const after = t.update(ref, (x) => ({ ...x, ...next }))
      assert.ok(after, 'the entry stays readable')
      const e = entryOf(w, ref)
      if (before.ambiguous) assert.equal(e.ambiguous, true, 'I1: ambiguity is sticky')
      if (before.ambiguous && e.state !== 'sent') {
        assert.ok(e.state !== 'failed' && e.state !== 'draft', 'an ambiguous entry never becomes failed or draft')
      }
      if (e.postStarted) assert.notEqual(e.owner, null, 'I2: postStarted implies owner')
      if (e.state === 'sent') assert.ok(typeof e.ticket === 'string' && e.ticket !== '', 'I3: sent implies a ticket')
      if (before.owner !== null) assert.equal(e.owner, before.owner, 'the owner never changes once set')
      if (before.state === 'sent') assert.equal(e.state, 'sent', 'sent is terminal')
    }
  }
})

// ---- the reservation form: one submit at a time (double press), and a blocked store passes its error through -----------

test('a double press while the send is in flight gives the same promise and saves once', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  const a = t.submit(REC)
  const b = t.submit(REC)
  assert.equal(a, b, 'the second press gets the same promise')
  const [ra, rb] = await Promise.all([a, b])
  assert.equal(ra.ref, rb.ref)
  assert.equal(w.records.length, 1)
  assert.equal(w.server.posts.length, 1)
})

test('a storage failure from the booking store passes through (reserve.js shows its own state)', async () => {
  const w = world()
  w.user = USER_A
  const storage = Object.assign(new Error('blocked'), { code: 'storage-unavailable' })
  w.booking.save = () => Promise.reject(storage)
  const t = tab(w, 't1')
  await assert.rejects(t.submit(REC), (e) => e === storage)
  assert.equal(w.server.posts.length, 0)
})

test('the lookup never returns another guest\'s ticket: a ticket owned by someone else is not reused', async () => {
  const w = world()
  w.user = USER_B
  w.tickets.set(REC.ref, { name: 'HD-TKT-0041', owner: USER_A })
  const io = { get: (url) => w.server.get(url), post: (p, b, m) => w.server.post(p, b, m) }
  const out = await T.lookupTicket(REC.ref, io)
  assert.deepEqual(plain(out), { kind: 'ok', ticket: null }, 'the scope is the session user')
})

// ---- Review round (Neon 1-4): the lease in the POST path, the saved view's privacy, the withdrawn lines, the render key ----

const flush = () => new Promise((r) => setTimeout(r, 0)) // lets every pending promise settle (the flow uses microtasks only)

/** A minimal DOM for the two helpers under test: elements, text nodes, attributes, and the simple selectors they use. */
class FakeText { constructor(t) { this.nodeType = 3; this.data = String(t); this.parentNode = null } get textContent() { return this.data } }
class FakeEl {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.attrs = new Map(); this.childNodes = []; this.parentNode = null }
  get firstChild() { return this.childNodes[0] || null }
  get nextSibling() {
    if (!this.parentNode) return null
    const sib = this.parentNode.childNodes
    return sib[sib.indexOf(this) + 1] || null
  }
  getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null }
  setAttribute(n, v) { this.attrs.set(n, String(v)) }
  removeAttribute(n) { this.attrs.delete(n) }
  get hidden() { return this.attrs.has('hidden') }
  set hidden(v) { if (v) this.attrs.set('hidden', ''); else this.attrs.delete('hidden') }
  get href() { return this.getAttribute('href') }
  set href(v) { this.setAttribute('href', v) }
  get className() { return this.getAttribute('class') || '' }
  set className(v) { this.setAttribute('class', v) }
  get textContent() { return this.childNodes.map((c) => c.textContent).join('') }
  set textContent(v) {
    this.childNodes.forEach((c) => { c.parentNode = null })
    this.childNodes = []
    if (v !== '') this.appendChild(new FakeText(v))
  }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.childNodes.push(c); return c }
  insertBefore(c, ref) {
    if (!ref) return this.appendChild(c)
    if (c.parentNode) c.parentNode.removeChild(c)
    c.parentNode = this
    this.childNodes.splice(this.childNodes.indexOf(ref), 0, c)
    return c
  }
  removeChild(c) {
    const i = this.childNodes.indexOf(c)
    if (i < 0) throw new Error('not a child')
    this.childNodes.splice(i, 1)
    c.parentNode = null
    return c
  }
  querySelector(s) { return collect(this, s)[0] || null }
  querySelectorAll(s) { return collect(this, s) }
}
function matches(el, compound) {
  const m = /^([a-zA-Z][\w-]*)?((?:\.[\w-]+|\[[\w-]+(?:="[^"]*")?\])*)$/.exec(compound)
  if (!m) throw new Error('unsupported selector in the fake DOM: ' + compound)
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false
  const parts = m[2].match(/\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]/g) || []
  return parts.every((p) => {
    if (p[0] === '.') return el.className.split(/\s+/).indexOf(p.slice(1)) !== -1
    const eq = p.indexOf('=')
    const name = eq < 0 ? p.slice(1, -1) : p.slice(1, eq)
    if (!el.attrs.has(name)) return false
    return eq < 0 || el.attrs.get(name) === p.slice(eq + 2, -2)
  })
}
function collect(root, sel) {
  const out = []
  const walk = (n) => n.childNodes.forEach((c) => { if (c instanceof FakeEl) { if (matches(c, sel)) out.push(c); walk(c) } })
  walk(root)
  return out
}
function fakeDocument() {
  const body = new FakeEl('body')
  return {
    body,
    createElement: (t) => new FakeEl(t),
    createTextNode: (t) => new FakeText(t),
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
  }
}
/** The helpers run against a global document, so each test loads the script with its own stand-in. */
function domTest() {
  const doc = fakeDocument()
  const sandbox = { module: { exports: {} }, document: doc, setTimeout, clearTimeout, Promise, URLSearchParams, WeakMap }
  vm.runInNewContext(source, sandbox, { filename: 'reserve-ticket.js' })
  return { doc, D: sandbox.module.exports }
}
/** Everything a person could read from an element: text, attribute values and the control value. */
function dump(n) {
  if (n instanceof FakeText) return n.data
  const attrs = [...n.attrs.entries()].map(([k, v]) => k + '=' + v).join(' ')
  return attrs + ' ' + (typeof n.value === 'string' ? n.value : '') + ' ' + n.childNodes.map(dump).join(' ')
}
/** The reserve saved view as reserve.js draws it for a signed-in owner (summary, copy text, mailto, copy buttons). */
function savedPage(doc, ref) {
  const saved = doc.createElement('section')
  saved.setAttribute('data-reserve-saved', '')
  const title = doc.createElement('h2')
  title.setAttribute('data-reserve-saved-title', '')
  title.textContent = 'Request saved'
  const block = doc.createElement('div')
  block.setAttribute('data-reserve-ref-block', '')
  const strong = doc.createElement('strong')
  strong.setAttribute('data-reserve-reference', '')
  strong.textContent = ref
  block.appendChild(strong)
  const summary = doc.createElement('div')
  summary.setAttribute('data-reserve-saved-summary', '')
  summary.textContent = 'Sea Grape Suite. Test Guest, guest@example.test, +1 555 0100. Late flight.'
  const ta = doc.createElement('textarea')
  ta.setAttribute('data-reserve-copy-text', '')
  ta.value = 'Name: Test Guest\nEmail: guest@example.test'
  const fallback = doc.createElement('p')
  fallback.setAttribute('data-reserve-copy-fallback', '')
  fallback.hidden = true
  fallback.appendChild(ta)
  const mail = doc.createElement('a')
  mail.setAttribute('data-reserve-mailto', '')
  mail.setAttribute('href', 'mailto:guest@example.test?subject=Booking%20AH-7K3M9Q')
  const copy = doc.createElement('button')
  copy.setAttribute('data-reserve-copy-details', '')
  copy.textContent = 'Copy request details'
  const hub = doc.createElement('p')
  hub.setAttribute('class', 'reserve-saved__hub')
  hub.textContent = 'First use Copy request details.'
  const manual = doc.createElement('a')
  manual.setAttribute('href', '/help/my-tickets/new')
  manual.textContent = 'Manual form'
  const honesty = doc.createElement('div')
  honesty.setAttribute('class', 'reserve-honesty')
  honesty.setAttribute('data-delivery-local', '')
  const desk = doc.createElement('a')
  desk.setAttribute('href', 'mailto:frontdesk@example.test')
  desk.textContent = 'frontdesk@example.test'
  honesty.appendChild(desk)
  ;[title, block, summary, fallback, mail, copy, hub, manual, honesty].forEach((n) => saved.appendChild(n))
  doc.body.appendChild(saved)
  return { saved, summary, ta, fallback, mail, copy, hub, manual }
}
function staysRoot(doc, ref, state) {
  const root = doc.createElement('div')
  root.setAttribute('id', 'my-stays')
  const art = doc.createElement('article')
  art.setAttribute('class', 'stay-record')
  art.setAttribute('data-ref', ref)
  if (state) art.setAttribute('data-state', state)
  const kind = doc.createElement('span')
  kind.setAttribute('class', 'stay-record__kind')
  kind.textContent = 'Stay'
  art.appendChild(kind)
  root.appendChild(art)
  return { root, art }
}
const PRIVATE = /guest@example|guest-b@example|Test Guest|Guest B|555 0100|Late flight|Name:/
const mailtoFor = (rec, email) => 'mailto:' + email + '?subject=' + rec.ref

test('Neon 1: the saved view decides for each reference: the owner sees its details, another guest sees none, and a switch re-decides', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr()) // A's request: unknown, owned by A
  await t1.submit(REC)
  const { doc, D } = domTest()
  const page = savedPage(doc, REC.ref)
  const flow = tab(w, 't2')

  D.markSentView(flow, mailtoFor) // the owner's own reference
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), '', 'the decision: the owner may see the details')
  assert.ok(page.saved.querySelector('[data-reserve-state="unknown"]'), 'the owner sees its own status line')
  assert.match(page.summary.textContent, /guest@example/)
  assert.equal(page.mail.getAttribute('href'), 'mailto:frontdesk@example.test?subject=' + REC.ref, 'the mailto is rebuilt from the record')

  w.user = USER_B // an account switch in another tab; focus re-evaluates
  const before = w.redraws
  flow.refresh()
  assert.ok(w.redraws > before, 'focus re-evaluates the saved view')
  D.releaseSavedDecision()
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), null, 'the old decision is dropped')
  D.markSentView(flow, mailtoFor)
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), null)
  assert.equal(page.summary.textContent, '', 'no detail text')
  assert.equal(page.ta.value, '', 'no copy text')
  assert.equal(page.mail.getAttribute('href'), null, 'no mailto with the details')
  assert.equal(page.hub.hidden, true, 'the connected hub paragraph is hidden')
  assert.equal(page.manual.hidden, true, 'the manual form link is hidden')
  const note = page.saved.querySelector('[data-reserve-suspended]')
  assert.ok(note, 'one summary line')
  assert.equal(note.textContent, T.COPY.suspended)
  assert.equal(note.getAttribute('role'), 'status')
  assert.equal(page.saved.querySelector('[data-reserve-state]'), null, 'no status line for another owner\'s request')
  assert.doesNotMatch(dump(page.saved), PRIVATE, 'none of the details are in the DOM')

  w.user = USER_A // back to the owner: the decision is made again from the record
  D.releaseSavedDecision()
  D.markSentView(flow, mailtoFor)
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), '')
  assert.equal(page.saved.querySelector('[data-reserve-suspended]'), null)
  assert.match(page.summary.textContent, /guest@example/)
  assert.match(page.ta.value, /guest@example/)
  assert.equal(page.mail.getAttribute('href'), 'mailto:frontdesk@example.test?subject=' + REC.ref)
  assert.equal(page.hub.hidden, true, 'the hub paragraph stays hidden for every connected entry')
})

test('Neon 1: a signed-out visitor gets the same summary line and no details', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t1.submit(REC)
  w.user = null
  const { doc, D } = domTest()
  const page = savedPage(doc, REC.ref)
  const flow = tab(w, 't2')
  const gets = w.server.gets.length
  D.markSentView(flow, mailtoFor)
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), null)
  assert.equal(page.saved.querySelector('[data-reserve-suspended]').textContent, T.COPY.suspended)
  assert.doesNotMatch(dump(page.saved), PRIVATE)
  assert.equal(w.server.gets.length, gets, 'the view makes no lookup')
})

test('Neon 3: a withdrawn sent request keeps its status line, the withdrawn copy and the My tickets link', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  await t.submit(REC)
  w.booking.withdraw(REC.ref)
  const { doc, D } = domTest()
  const { root, art } = staysRoot(doc, REC.ref, 'withdrawn')
  D.decorateStays(root, t)
  const line = art.querySelector('[data-reserve-state]')
  assert.ok(line, 'the line is not removed for a withdrawn record')
  assert.equal(line.getAttribute('data-reserve-state'), 'sent')
  assert.ok(line.textContent.indexOf(T.COPY.sent + ' ' + T.COPY.withdrawnSent) === 0, 'sent, then the withdrawn copy')
  const link = line.querySelector('a[href="/help/my-tickets"]')
  assert.ok(link, 'the My tickets link')
  assert.equal(link.textContent, 'My tickets')
})

test('Neon 3: a withdrawn unknown request keeps the unknown line', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t.submit(REC)
  w.booking.withdraw(REC.ref)
  const { doc, D } = domTest()
  const { root, art } = staysRoot(doc, REC.ref, 'withdrawn')
  D.decorateStays(root, t)
  const line = art.querySelector('[data-reserve-state]')
  assert.ok(line, 'the unknown line stays')
  assert.equal(line.getAttribute('data-reserve-state'), 'unknown')
  assert.ok(line.textContent.indexOf(T.COPY.unknown) === 0)
  assert.ok(line.querySelector('button[data-reserve-action="check"]'), 'Check now stays for recovery')
})

test('Neon 4: the status line is redrawn when the signed-in user changes, so "Send now as <user>" appears', async () => {
  const w = world()
  w.user = null
  const t = tab(w, 't1')
  await t.submit(REC) // a guest: needs_sign_in with no owner
  const { doc, D } = domTest()
  const { root, art } = staysRoot(doc, REC.ref)
  D.decorateStays(root, t)
  let line = art.querySelector('[data-reserve-state]')
  assert.equal(line.getAttribute('data-reserve-state'), 'needs_sign_in')
  assert.equal(art.querySelector('button[data-reserve-action="sendnow"]'), null, 'no send-now while signed out')

  w.user = USER_A
  D.decorateStays(root, t)
  line = art.querySelector('[data-reserve-state]')
  const btn = line.querySelector('button[data-reserve-action="sendnow"]')
  assert.ok(btn, 'the action appears after sign-in')
  assert.equal(btn.textContent, 'Send now as ' + USER_A)
  assert.ok(line.querySelector('a[data-reserve-action="signin"]'), 'the sign-in link stays')

  w.user = USER_B // an account switch: the action names the new user
  D.decorateStays(root, t)
  assert.equal(art.querySelector('button[data-reserve-action="sendnow"]').textContent, 'Send now as ' + USER_B)
})

test('Neon 2: a stalled tab whose lease was taken over sends nothing; the takeover sends once', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const t2 = tab(w, 't2')
  let release = null
  let stall = true
  w.server.onGet = (url) => {
    if (stall && url.indexOf(T.FIND_URL) === 0) { stall = false; return new Promise((res) => { release = res }) }
    return undefined
  }
  const stalled = t1.submit(REC)
  await flush()
  assert.ok(release, 't1 is stalled in the owner lookup')
  assert.equal(entryOf(w, REC.ref).lease.tab, 't1')

  w.advance(T.LEASE_MS + 1) // t1 stops renewing; its lease expires
  await t2.askSend(REC.ref) // an unowned entry: the takeover needs the confirm line
  const taken = await t2.confirmSend(REC.ref)
  assert.equal(taken.state, 'sent')
  assert.equal(w.server.posts.length, 1, 't2 sent once')

  release(fixture('not_found')) // t1 wakes up with a lookup reply and reaches the create step
  const late = await stalled
  assert.equal(w.server.posts.length, 1, 'the stalled tab sent nothing')
  assert.equal(late.state, 'sent', 'it reports the stored state')
  assert.equal(entryOf(w, REC.ref).state, 'sent')
  assert.equal(w.tickets.size, 1)
})

test('Neon 2: a late finish from a stalled tab does not clobber another tab\'s lease; the holder then finishes and recovery converges', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const t2 = tab(w, 't2')
  let rejectPost = null
  let releaseT2 = null
  w.server.onPost = () => new Promise((res, rej) => { rejectPost = rej })
  const first = t1.submit(REC)
  await flush()
  assert.ok(rejectPost, 't1 has sent the create and waits for its reply')
  assert.equal(entryOf(w, REC.ref).postStarted, true)

  w.advance(T.LEASE_MS + 1) // t1's lease expires while its create is in flight
  w.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? new Promise((res) => { releaseT2 = res }) : undefined)
  const t2run = t2.run(REC.ref) // t2 takes over and stalls in its owner lookup
  await flush()
  const held = entryOf(w, REC.ref)
  assert.equal(held.lease.tab, 't2', 't2 holds the send lease after the takeover')
  assert.equal(held.ambiguous, true, 'the create that left keeps the entry ambiguous')

  rejectPost(timeoutErr()) // t1's late reply: the create's outcome is unknown
  const out = await first
  const after = entryOf(w, REC.ref)
  assert.equal(after.state, 'sending', 'a stale tab does not change the state while another tab holds the lease')
  assert.equal(after.ambiguous, true, 'only the ambiguity mark is merged')
  assert.deepEqual(after.lease, held.lease, 'the late finish does not take the lease away')
  assert.equal(out.state, 'sending')

  w.server.onPost = undefined // recovery converges: t2 looks up, finds no ticket and creates it once
  releaseT2(fixture('not_found'))
  const t2out = await t2run
  assert.equal(t2out.state, 'sent')
  assert.equal(entryOf(w, REC.ref).state, 'sent')
  assert.equal(entryOf(w, REC.ref).owner, USER_A)
  assert.equal(w.tickets.size, 1, 'one ticket')
  assert.equal(w.server.posts.length, 2, 't1 sent one create and t2 the converging one')
})

test('Neon 2: while another tab holds a live send lease, a stale write that is not a ticket or an ambiguity mark is refused', () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const base = { v: 2, ref: REC.ref, fp: T.fingerprint(REC), owner: USER_A, state: 'sending', ambiguous: false,
    postStarted: false, ticket: null, attempts: 0, lastCode: null, lease: { tab: 't2', until: w.clock.t + 15000 }, updatedAt: 1 }
  w.kv.set(T.ENTRY_PREFIX + REC.ref, JSON.stringify(base))
  const back = t1.update(REC.ref, (x) => ({ ...x, state: 'failed', lastCode: 'unreachable' }))
  assert.equal(back.state, 'sending')
  assert.deepEqual(entryOf(w, REC.ref), base, 'nothing is written, the lease is still t2\'s')
})

// ---- Unowned entries (saved while signed out): resume only by intent (a); a click, 24 h, and a confirm line (b); copy (c) ----

const DAY = 24 * 60 * 60 * 1000
const REC2 = { ...REC, itemName: 'Other Suite', guests: 3 } // a different request, so a different fingerprint and reference
/** A guest (signed out) saves REC: needs_sign_in, no owner. Returns the flow and the reference. */
async function guestSaved(w, name, rec = REC) {
  w.user = null
  const t = tab(w, name)
  const out = await t.submit(rec)
  assert.equal(out.state, 'needs_sign_in')
  assert.equal(w.server.posts.length, 0)
  return { t, ref: out.ref }
}

// (a) automatic resume only by the sign-in link's intent for that exact reference

test('(a) the sign-in link\'s intent for this reference resumes it after sign-in: it is sent once, owned by the new user', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  t.beginSignIn(ref)
  w.user = USER_A
  await t.visit()
  assert.equal(entryOf(w, ref).state, 'sent')
  assert.equal(entryOf(w, ref).owner, USER_A)
  assert.equal(w.server.posts.length, 1)
})

test('(a) an intent for another reference does not resume this one', async () => {
  const w = world()
  const first = await guestSaved(w, 't1')
  const second = await first.t.submit(REC2)
  assert.equal(second.state, 'needs_sign_in')
  first.t.beginSignIn(second.ref) // the link was followed for the second request
  w.user = USER_A
  await first.t.visit()
  assert.equal(entryOf(w, second.ref).state, 'sent', 'the reference with the intent resumes')
  assert.equal(entryOf(w, first.ref).state, 'needs_sign_in', 'the other one does not')
  assert.equal(w.server.posts.length, 1)
})

test('(a) with no sign-in link, signing in does not send an unowned entry; it offers Send now', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  await t.visit()
  assert.equal(w.server.posts.length, 0, 'nothing is sent by itself')
  assert.equal(entryOf(w, ref).state, 'needs_sign_in')
  assert.ok(t.view(ref).actions.indexOf('sendnow') !== -1)
})

test('(a) an expired intent (over 30 minutes) does not resume', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  t.beginSignIn(ref)
  w.advance(T.RESUME_MS + 1)
  w.user = USER_A
  await t.visit()
  assert.equal(w.server.posts.length, 0)
  assert.equal(entryOf(w, ref).state, 'needs_sign_in')
})

test('(a) the intent is consumed by the first page load: a later sign-in does not resume', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  t.beginSignIn(ref)
  w.user = null
  await t.visit() // the page loads, still signed out: the intent is used up here
  w.user = USER_A
  await t.visit()
  assert.equal(w.server.posts.length, 0, 'no resume from the spent intent')
  assert.equal(entryOf(w, ref).state, 'needs_sign_in')
})

// (b) "Send now as <user>" for an unowned entry: 24 h, an explicit click, then a confirm line

test('(b) the Send now action is offered for an unowned entry within 24 h of its creation, and not after', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  assert.ok(t.view(ref).actions.indexOf('sendnow') !== -1, 'offered within 24 h')
  w.advance(DAY - 1)
  assert.ok(t.view(ref).actions.indexOf('sendnow') !== -1, 'still offered just before 24 h')
  w.advance(1)
  const v = t.view(ref)
  assert.ok(v.actions.indexOf('sendnow') === -1, 'not offered at 24 h')
  assert.ok(v.actions.indexOf('signin') === -1, 'no sign-in route to send it either')
})

test('(b) past 24 h an unowned entry shows only "Saved on this device; not sent" with the copy action', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  w.advance(DAY + 1)
  const v = t.view(ref)
  assert.equal(v.text, T.COPY.savedNotSent)
  assert.equal(v.text, 'Saved on this device; not sent')
  assert.deepEqual(plain(v.actions), ['copy'])
  assert.equal(v.phone, undefined)
})

test('(b) Send now is never a send by itself: the click shows the confirm line, and only the confirm sends', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  await t.askSend(ref)
  assert.equal(w.server.posts.length, 0, 'the click sent nothing')
  const v = t.view(ref)
  assert.equal(v.text, 'This request was saved on this device while signed out. Send it to the Haven from ' + USER_A + '?')
  assert.deepEqual(plain(v.actions).slice(0, 2), ['confirmsend', 'cancelsend'])
  const out = await t.confirmSend(ref)
  assert.equal(w.server.posts.length, 1, 'the confirm sends it once')
  assert.equal(out.state, 'sent')
  assert.equal(entryOf(w, ref).owner, USER_A)
})

test('(b) the confirm line belongs to the signed-in user who was asked: a different user confirming sends nothing', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  await t.askSend(ref)
  w.user = USER_B
  const v = t.view(ref)
  assert.ok(v.actions.indexOf('confirmsend') === -1, 'B is not shown A\'s confirm line')
  assert.ok(v.actions.indexOf('sendnow') !== -1)
  await t.confirmSend(ref)
  assert.equal(w.server.posts.length, 0)
  assert.equal(entryOf(w, ref).state, 'needs_sign_in')
})

test('(b) cancelling the confirm line leaves the entry unsent, and a later confirm without asking sends nothing', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  await t.askSend(ref)
  t.cancelSend()
  assert.ok(t.view(ref).actions.indexOf('sendnow') !== -1)
  assert.ok(t.view(ref).actions.indexOf('confirmsend') === -1)
  await t.confirmSend(ref)
  assert.equal(w.server.posts.length, 0)
})

test('(b) the 24 h limit also holds for a confirm and a visit: past 24 h nothing is sent by a click', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  await t.askSend(ref) // inside the window: the confirm line is showing
  w.advance(DAY + 1)
  await t.confirmSend(ref)
  await t.run(ref)
  await t.visit()
  assert.equal(w.server.posts.length, 0, 'nothing is sent after 24 h')
  assert.equal(entryOf(w, ref).state, 'needs_sign_in')
})

test('(b) an owner\'s own unknown entry keeps Send now as a direct action (no unowned confirm)', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  const first = await t.submit(REC) // unknown, owned by A
  assert.equal(first.state, 'unknown')
  w.server.onPost = undefined
  const out = await t.askSend(first.ref) // owned: no confirm line, the resend runs at once
  assert.equal(out.state, 'sent')
  assert.equal(w.server.posts.length, 2, 'the resend was sent without a confirm')
})

// (c) copy: the copy action and its text

test('(b) an unowned failed entry (A\x27s, unreachable) offers B only Send now as B: no retry, a click sends nothing, the confirm sends once as B', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1')
  w.server.onGet = (url) => (url.indexOf(T.FIND_URL) === 0 ? { status: 500, body: null } : undefined)
  const failed = await t.submit(REC)
  assert.equal(failed.state, 'failed')
  assert.equal(entryOf(w, failed.ref).owner, null)
  w.server.onGet = undefined
  w.user = USER_B
  assert.deepEqual(plain(t.view(failed.ref).actions), ['sendnow'], 'no retry or plain send for B')
  await t.run(failed.ref) // the click path
  assert.equal(w.server.posts.length, 0, 'a click sent nothing')
  assert.equal(entryOf(w, failed.ref).owner, null)
  await t.askSend(failed.ref)
  assert.equal(w.server.posts.length, 0, 'Send now only asks')
  assert.ok(t.view(failed.ref).text.indexOf(USER_B) !== -1, 'the confirm line names B')
  const out = await t.confirmSend(failed.ref)
  assert.equal(out.state, 'sent')
  assert.equal(w.server.posts.length, 1, 'the confirm sends once')
  assert.equal(w.server.posts[0].user, USER_B)
  assert.equal(entryOf(w, failed.ref).owner, USER_B)
})

test('(b) an unowned draft entry (A\x27s) offers B only Send now as B: a click sends nothing, the confirm sends once as B', async () => {
  const w = world()
  w.user = null
  const t = tab(w, 't1')
  const saved = await w.booking.save(REC)
  w.kv.set(T.ENTRY_PREFIX + saved.ref, JSON.stringify({ v: 2, ref: saved.ref, fp: T.fingerprint(REC), owner: null, state: 'draft',
    ambiguous: false, postStarted: false, ticket: null, attempts: 0, lastCode: null, lease: null, updatedAt: w.clock.t, createdAt: w.clock.t }))
  w.user = USER_B
  assert.deepEqual(plain(t.view(saved.ref).actions), ['sendnow'], 'no plain send for B')
  await t.run(saved.ref) // the click path
  assert.equal(w.server.posts.length, 0, 'a click sent nothing')
  await t.askSend(saved.ref)
  const out = await t.confirmSend(saved.ref)
  assert.equal(out.state, 'sent')
  assert.equal(w.server.posts.length, 1, 'the confirm sends once')
  assert.equal(w.server.posts[0].user, USER_B)
  assert.equal(entryOf(w, saved.ref).owner, USER_B)
})

test('(c) the copy action is offered for an unowned entry, and its text lists the request facts', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  w.user = USER_A
  assert.ok(t.view(ref).actions.indexOf('copy') !== -1, 'offered within 24 h')
  const text = T.plainTextFor(w.booking.get(ref))
  assert.ok(text.indexOf('Booking reference: ' + ref) === 0)
  assert.ok(text.indexOf('Email: guest@example.test') !== -1, 'the facts of the request')
  assert.ok(text.indexOf('\n') !== -1, 'one line per fact')
  assert.ok(text.indexOf('Late <b>flight</b> & "quiet" room') !== -1, 'the note as the guest wrote it, not escaped')
})

// ---- Round 5 (Neon): default-deny saved view, per-reference decisions, the lease merge, and the polish ------------------

const REC_B = { ...REC, name: 'Guest B', email: 'guest-b@example.test', itemName: 'Ocean Villa' }
const CONNECTED_CSS = fs.readFileSync(path.join(root, 'src/connected/assets/css/connected.css'), 'utf8')

test('default-hidden: before any decision the saved view has no owner mark, and the connected stylesheet hides the details', () => {
  const { doc } = domTest()
  const page = savedPage(doc, REC.ref)
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), null, 'no decision yet')
  for (const sel of ['.reserve-saved__summary', '.reserve-saved__ref', '[data-reserve-mailto]', '[data-reserve-copy-text]', '[data-reserve-copy-details]']) {
    assert.ok(CONNECTED_CSS.indexOf('[data-reserve-saved]:not([data-reserve-owner-ok]) ' + sel) !== -1, 'hidden by default: ' + sel)
  }
  assert.match(CONNECTED_CSS, /display:\s*none\s*!important/)
  // The public build is unchanged: its styles never mention the decision, and the connected sheet is linked only in the connected build.
  const styles = fs.readdirSync(path.join(root, 'src/styles')).map((f) => fs.readFileSync(path.join(root, 'src/styles', f), 'utf8')).join('\n')
  assert.doesNotMatch(styles, /owner-ok/)
  const layout = fs.readFileSync(path.join(root, 'src/layout.mjs'), 'utf8')
  assert.match(layout, /connected \? '<link rel="stylesheet" href="assets\/css\/connected\.css">' : ''/)
})

test('an initial load of another owner\'s reference shows no details: the decision clears them and shows the summary line', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t1.submit(REC)
  w.user = USER_B
  const { doc, D } = domTest()
  const page = savedPage(doc, REC.ref) // reserve.js has drawn A's details for the reference in the hash
  assert.match(page.summary.textContent, /guest@example/, 'the page as reserve.js drew it')
  const flow = tab(w, 't2')
  D.markSentView(flow, mailtoFor) // DOMContentLoaded
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), null)
  assert.equal(page.summary.textContent, '')
  assert.equal(page.ta.value, '')
  assert.equal(page.mail.getAttribute('href'), null)
  assert.equal(page.saved.querySelector('[data-reserve-suspended]').textContent, T.COPY.suspended)
  assert.doesNotMatch(dump(page.saved), PRIVATE)
})

test('a reload of your own reference shows the status line and your details', async () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  await t1.submit(REC)
  const { doc, D } = domTest()
  const page = savedPage(doc, REC.ref)
  D.markSentView(tab(w, 't2'), mailtoFor)
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), '')
  assert.equal(page.saved.querySelector('[data-reserve-suspended]'), null)
  assert.equal(page.saved.querySelector('[data-reserve-state]').getAttribute('data-reserve-state'), 'unknown')
  assert.match(page.summary.textContent, /guest@example/)
})

test('a hash change from A\'s view to B\'s own view never shows A\'s mailto or copy text', async () => {
  const w = world()
  w.user = USER_A
  const ta = tab(w, 't1')
  w.server.onPost = () => Promise.reject(timeoutErr())
  const a = await ta.submit(REC) // A's reference (unknown, owned by A)
  w.server.onPost = undefined
  w.user = USER_B
  const tb = tab(w, 't3')
  const b = await tb.submit(REC_B) // B's own reference (sent)
  assert.equal(entryOf(w, b.ref).owner, USER_B)

  w.user = USER_A
  const { doc, D } = domTest()
  const page = savedPage(doc, a.ref)
  const flow = tab(w, 't4')
  D.markSentView(flow, mailtoFor)
  assert.match(page.mail.getAttribute('href'), new RegExp(a.ref))

  // The hash changes to B's reference: reserve.js draws B's view; our listener drops the old decision first.
  doc.body.querySelector('[data-reserve-reference]').textContent = b.ref
  D.releaseSavedDecision()
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), null, 'hidden until decided')
  w.user = USER_B
  D.markSentView(flow, mailtoFor)
  assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), '', 'B decides for B\'s own reference')
  assert.match(page.summary.textContent, /guest-b@example/)
  assert.match(page.mail.getAttribute('href'), new RegExp(b.ref))
  assert.doesNotMatch(page.mail.getAttribute('href'), new RegExp(a.ref), 'no A mailto')
  assert.doesNotMatch(page.ta.value, /guest@example|Test Guest/, 'no A copy text')
  assert.doesNotMatch(dump(page.saved), /guest@example|Test Guest/, 'nothing of A is in the view')
})

/** The script as the connected page runs it: its own wiring (install), the real requestMailto, and the world's storage. */
function wired(w, page, doc) {
  const on = { window: {}, document: {} }
  const listen = (map) => (type, fn) => { (map[type] = map[type] || []).push(fn) }
  const observers = []
  const session = new Map()
  const store = (map) => ({
    getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) }, key: (i) => [...map.keys()][i] ?? null, get length() { return map.size },
  })
  const core = { module: { exports: {} } }
  core.window = core
  core.globalThis = core
  vm.runInNewContext(fs.readFileSync(path.join(root, 'site/assets/js/booking-core.js'), 'utf8'), core, { filename: 'booking-core.js' })
  const B = core.AH.booking
  const booking = { ...w.booking, submitReservation: () => Promise.reject(new Error('not used')), requestMailto: B.requestMailto }
  const document = Object.assign(doc, { readyState: 'complete', addEventListener: listen(on.document), getElementById: () => null })
  Object.defineProperty(document, 'cookie', { get: () => w.cookie() })
  const window = { AH: { booking }, localStorage: store(w.kv), sessionStorage: store(session), addEventListener: listen(on.window) }
  class MutationObserver { constructor(fn) { observers.push(fn) } observe() {} takeRecords() { return [] } }
  vm.runInNewContext(source, {
    window, document, MutationObserver, Promise, URLSearchParams, WeakMap, AbortController, navigator: {},
    location: { pathname: '/reserve.html', search: '' }, fetch: () => new Promise(() => {}), clearTimeout,
    setTimeout: (fn, ms) => (ms ? 0 : setTimeout(fn, 0)), // no long timers: no reply is ever awaited here
  }, { filename: 'reserve-ticket.js' })
  return {
    /** reserve.js draws the saved view: it sets the link with the public text, then the observer runs. */
    render() { page.mail.setAttribute('href', B.requestMailto(w.booking.get(REC.ref), 'frontdesk@example.test')); observers.forEach((fn) => fn()) },
    fire(type) { (on.window[type] || []).forEach((fn) => fn()) },
    publicHref: B.requestMailto(w.booking.get(REC.ref), 'frontdesk@example.test'),
  }
}

test('the prepared email of the connected saved view carries the connected line on load, after a second render, a retry and a user change (P-191)', async () => {
  const w = world()
  w.user = USER_A
  w.server.onPost = () => (w.server.posts.length === 1 ? refused(417, 'ValidationError') : undefined)
  const t = tab(w, 't1')
  assert.equal((await t.submit(REC)).state, 'failed')
  const { doc } = domTest()
  const page = savedPage(doc, REC.ref)
  const body = (href) => decodeURIComponent(href.split('&body=')[1])
  const page1 = wired(w, page, doc)
  const connected = (when) => {
    assert.equal(page.saved.getAttribute('data-reserve-owner-ok'), '', when + ': the owner sees the link')
    const text = body(page.mail.getAttribute('href'))
    assert.match(text, /\nAlso saved in my browser on the Azure Haven website\. If it was sent from there too, please treat both as one request\.$/, when)
    assert.doesNotMatch(text, /only in my browser|this email is the request/, when)
  }
  assert.match(body(page1.publicHref), /\nSaved only in my browser on the Azure Haven website; this email is the request\.$/, 'the public text')
  connected('on load')
  page1.render()
  connected('after a second render')
  assert.equal(page.saved.querySelector('[data-reserve-state]').getAttribute('data-reserve-state'), 'failed')
  assert.equal((await t.run(REC.ref)).state, 'sent') // Try again
  page1.fire('storage')
  assert.equal(page.saved.querySelector('[data-reserve-state]').getAttribute('data-reserve-state'), 'sent')
  connected('after a retry')
  page1.render()
  connected('after a render of the sent request')
  w.user = USER_B
  page1.fire('focus')
  assert.equal(page.mail.getAttribute('href'), null, 'another guest: no link')
  page1.render()
  assert.equal(page.mail.getAttribute('href'), null, 'another guest: no link after a render either')
  w.user = USER_A
  page1.fire('focus')
  connected('back to the owner')
})

test('copy fallback: without a clipboard a select-able read-only box and a note appear beside the button', async () => {
  const { doc, D } = domTest()
  const parent = doc.createElement('p')
  const btn = doc.createElement('button')
  parent.appendChild(btn)
  doc.body.appendChild(parent)
  const outcome = await D.copyText('Booking reference: AH-7K3M9Q', btn, undefined)
  assert.equal(outcome, 'selectable')
  const box = parent.querySelector('textarea[data-reserve-copy-box]')
  assert.ok(box, 'the box')
  assert.equal(box.readOnly, true)
  assert.equal(box.value, 'Booking reference: AH-7K3M9Q')
  const note = parent.querySelector('[data-reserve-copy-note]')
  assert.equal(note.textContent, 'Select the text and press Ctrl+C or Cmd+C to copy it.')
  assert.equal(note.getAttribute('role'), 'status')
})

test('copy fallback: a refused clipboard gives the same box; an accepted one gives the copied feedback', async () => {
  const { doc, D } = domTest()
  const parent = doc.createElement('p')
  const btn = doc.createElement('button')
  parent.appendChild(btn)
  doc.body.appendChild(parent)
  const refused = { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }
  assert.equal(await D.copyText('x', btn, refused), 'selectable')
  assert.ok(parent.querySelector('textarea[data-reserve-copy-box]'))

  const accepted = { clipboard: { writeText: () => Promise.resolve() } }
  const other = doc.createElement('p')
  const btn2 = doc.createElement('button')
  other.appendChild(btn2)
  doc.body.appendChild(other)
  assert.equal(await D.copyText('y', btn2, accepted), 'copied')
  assert.equal(other.querySelector('[data-reserve-copy-note]').textContent, 'Copied to the clipboard.')
  assert.equal(other.querySelector('textarea'), null, 'no box when the copy worked')
})

test('withdraw removes a sign-in entry that was never ambiguous', async () => {
  const w = world()
  const { t, ref } = await guestSaved(w, 't1')
  assert.equal(entryOf(w, ref).ambiguous, false)
  t.afterWithdraw(ref)
  assert.equal(entryOf(w, ref), null, 'removed')
})

test('a user switch drops a pending confirm line', async () => {
  const w = world()
  w.user = USER_A
  const t = tab(w, 't1') // signed in when the flow starts
  w.user = null
  const out = await t.submit(REC)
  w.user = USER_A
  await t.askSend(out.ref)
  assert.ok(t.view(out.ref).actions.indexOf('confirmsend') !== -1, 'the confirm line shows')
  w.user = USER_B
  t.refresh()
  w.user = USER_A
  assert.ok(t.view(out.ref).actions.indexOf('confirmsend') === -1, 'the confirm line is gone after the switch')
  assert.ok(t.view(out.ref).actions.indexOf('sendnow') !== -1)
})

test('while another tab holds the lease, a stale write keeps the state and merges only the ambiguity mark', () => {
  const w = world()
  w.user = USER_A
  const t1 = tab(w, 't1')
  const base = { v: 2, ref: REC.ref, fp: T.fingerprint(REC), owner: USER_A, state: 'sending', ambiguous: false,
    postStarted: true, ticket: null, attempts: 1, lastCode: null, lease: { tab: 't2', until: w.clock.t + 15000 }, updatedAt: 1 }
  w.kv.set(T.ENTRY_PREFIX + REC.ref, JSON.stringify(base))
  const back = t1.update(REC.ref, (x) => ({ ...x, state: 'unknown', lastCode: 500, ambiguous: true }))
  const e = entryOf(w, REC.ref)
  assert.equal(e.state, 'sending', 'the state stays with the lease holder')
  assert.equal(e.ambiguous, true, 'the ambiguity mark is merged')
  assert.equal(e.lastCode, null, 'nothing else is merged')
  assert.deepEqual(e.lease, base.lease)
  assert.equal(back.state, 'sending')
})
