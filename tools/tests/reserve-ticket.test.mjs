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
    postStarted: false, ticket: null, attempts: 0, lastCode: null, lease: null, updatedAt: w.clock.t }))
  w.kv.delete(T.CLAIM_PREFIX + fp)
  dispatchStorage(w, t1)
  const out = await pending
  assert.equal(out.ref, saved.ref, 'the waiting tab reuses the reference')
  assert.equal(w.records.length, 1, 'one saved record')
  assert.equal(out.state, 'sent')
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
