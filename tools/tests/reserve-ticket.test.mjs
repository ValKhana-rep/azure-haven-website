// The connected reservation form's Helpdesk ticket (S3-9, src/connected/assets/js/reserve-ticket.js): the payload builder,
// the owner lookup (by reference, never by subject), the idempotent submit (in-flight lock, retry reuses the saved record),
// the unknown-delivery resolution on a later visit, and the one status line on the saved view.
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

// Classic script, no window and no document here: the browser wiring does not run, and module.exports carries the API.
function load() {
  const sandbox = { module: { exports: {} }, setTimeout, clearTimeout, Promise }
  vm.runInNewContext(source, sandbox, { filename: 'reserve-ticket.js' })
  return sandbox.module.exports
}
const T = load()
// The sandbox has its own Array and Object: copy results into this realm before a strict deepEqual.
const plain = (x) => JSON.parse(JSON.stringify(x))

const REC = {
  ref: 'AH-7K3M9Q', kind: 'stay', itemId: 'sea-grape-suite', itemName: 'Sea Grape Suite',
  arrive: '2027-01-10', depart: '2027-01-13', guests: 2, transfer: true, staying: null,
  name: 'Test Guest', email: 'guest@example.test', phone: '+1 555 0100', notes: 'Late <b>flight</b> & "quiet" room',
  quote: { total: 645, estimate: false },
}

test('subject carries the booking reference and the item; the ticket type is Booking', () => {
  assert.equal(T.subjectFor(REC), 'Booking request AH-7K3M9Q: Sea Grape Suite')
  const body = T.buildTicketPayload(REC)
  assert.equal(body.doc.subject, 'Booking request AH-7K3M9Q: Sea Grape Suite')
  assert.equal(body.doc.ticket_type, 'Booking')
  assert.deepEqual(plain(body.attachments), [])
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
  const html = T.descriptionFor(sparse)
  assert.match(html, /Guests:<\/strong> 1/)
  assert.doesNotMatch(html, /undefined|null|Name:/)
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
  for (const url of [T.NEW_URL, T.FIND_URL]) {
    assert.ok(url.startsWith('/api/method/'), url)
    assert.ok(!url.startsWith('//'), url)
    assert.doesNotMatch(url, /^https?:|\/\/[a-z0-9.-]+\./i, url)
  }
  assert.equal(T.NEW_URL, '/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new')
})

// ---- fakes -------------------------------------------------------------------------------------------------------------

const settle = (r) => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r))
const NONE = { message: { ticket: null } }
const FOUND = (name) => ({ message: { ticket: name } })
const CREATED = (name) => ({ message: { name } })
const DUP = () => Object.assign(new Error('exists'), { code: 'http-417', excType: 'UniqueValidationError' })
const TIMEOUT = () => Object.assign(new Error('timeout'), { code: 'timeout' })
const REFUSED = (status, exc) => Object.assign(new Error('refused'), { code: 'http-' + status, excType: exc })
const refOf = (url) => new URL(url, 'http://fake.invalid').searchParams.get('ref')

/** A fake io. handler(method, pathOrUrl, body) returns a reply or an Error. calls: the path of each request (query dropped). */
function fakeIo(handler) {
  const calls = []
  return {
    calls,
    get(url) { calls.push(url.split('?')[0]); return settle(handler('GET', url)) },
    post(p, body) { calls.push(p); return settle(handler('POST', p, body)) },
  }
}
/** A handler that answers the calls in order, whatever the method. */
function seq(...replies) {
  let i = 0
  return () => replies[Math.min(i++, replies.length - 1)]
}

test('sendTicket: this guest already has a ticket for the reference, so it is reused and nothing is created', async () => {
  const io = fakeIo((method) => (method === 'GET' ? FOUND('HD-TKT-0001') : assert.fail('no create')))
  assert.equal(await T.sendTicket(REC, io), 'HD-TKT-0001')
  assert.deepEqual(io.calls, [T.FIND_URL])
})

test('sendTicket: no ticket yet, so one is created with the payload', async () => {
  const io = fakeIo(seq(NONE, CREATED('HD-TKT-0002')))
  assert.equal(await T.sendTicket(REC, io), 'HD-TKT-0002')
  assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL])
})

test('sendTicket: a 200 create reply with no ticket name is unknown, not a plain failure: the create may have committed', async () => {
  for (const reply of [{ message: {} }, {}, { message: { name: '' } }, { message: { name: 7 } }]) {
    const io = fakeIo(seq(NONE, reply))
    await assert.rejects(T.sendTicket(REC, io), (e) => e.code === 'unknown' && e.message === T.UNKNOWN, JSON.stringify(reply))
    assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL])
  }
})

test('makeSubmit: a 200 create reply with no ticket name leaves the request unknown (flagged, pending, not marked sent)', async () => {
  const b = browserStore()
  const unknownFlags = []
  const marks = []
  const io = fakeIo(seq(NONE, { message: {} }))
  const submit = T.makeSubmit({
    ...b,
    send: (saved) => T.sendTicket(saved, io),
    setUnknown: (ref, on) => unknownFlags.push([ref, on]),
    markSent: (ref, name) => marks.push([ref, name]),
  })
  await assert.rejects(submit(REC), (e) => e.code === 'unknown' && e.message === T.UNKNOWN)
  assert.deepEqual(unknownFlags, [['AH-7K3M9Q', true]])
  assert.deepEqual(marks, [])
  assert.deepEqual(b.store.pending, { 'AH-7K3M9Q': T.fingerprint(REC) })
})

// --- owner lookup failures: any non-200, transport failure or malformed reply leaves the request unknown; no create ---

test('owner lookup: a non-200 reply (401 guest not signed in, 403 no HD Customer role, 400, 5xx) is a failed lookup, unknown, and no create is sent', async () => {
  for (const code of ['http-401', 'http-403', 'http-400', 'http-500', 'timeout', 'network']) {
    const io = fakeIo((method) => (method === 'GET' ? Object.assign(new Error('x'), { code }) : assert.fail('no create after a failed lookup')))
    await assert.rejects(T.sendTicket(REC, io), (e) => e.code === 'unknown' && e.message === T.UNKNOWN, code)
    assert.deepEqual(io.calls, [T.FIND_URL], code)
  }
})

test('owner lookup: a malformed 200 reply is a failed lookup, unknown, and no create is sent', async () => {
  const malformed = [{}, { message: null }, { message: 'HD-TKT-0001' }, { message: {} }, { message: { ticket: 5 } }, { message: { ticket: '' } }, null, 'ok']
  for (const reply of malformed) {
    const io = fakeIo((method) => (method === 'GET' ? reply : assert.fail('no create after a malformed lookup')))
    await assert.rejects(T.sendTicket(REC, io), (e) => e.code === 'unknown' && e.message === T.UNKNOWN, JSON.stringify(reply))
    assert.deepEqual(io.calls, [T.FIND_URL], JSON.stringify(reply))
  }
})

test('owner lookup: a lookup that says no ticket (ticket null) is the one reply that goes on to create', async () => {
  const io = fakeIo(seq(NONE, CREATED('HD-TKT-0070')))
  assert.equal(await T.sendTicket(REC, io), 'HD-TKT-0070')
})

test('owner lookup failure through the submit: unknown and flagged, never cleared, never marked sent', async () => {
  const b = browserStore()
  const unknownFlags = []
  const marks = []
  const io = fakeIo((method) => (method === 'GET' ? Object.assign(new Error('x'), { code: 'http-401' }) : assert.fail('no create')))
  const submit = T.makeSubmit({
    ...b,
    send: (saved) => T.sendTicket(saved, io),
    setUnknown: (ref, on) => unknownFlags.push([ref, on]),
    markSent: (ref, name) => marks.push([ref, name]),
  })
  await assert.rejects(submit(REC), (e) => e.code === 'unknown' && e.message === T.UNKNOWN)
  assert.deepEqual(unknownFlags, [['AH-7K3M9Q', true]], 'the flag is set, and never set to false by this attempt')
  assert.deepEqual(marks, [])
  assert.deepEqual(b.store.pending, { 'AH-7K3M9Q': T.fingerprint(REC) }, 'still pending for the retry')
})

test('owner lookup failure on a later visit: the create is not sent, and the reference is not settled or cleared', async () => {
  for (const code of ['http-401', 'http-403', 'http-400', 'http-500']) {
    const io = fakeIo((method) => (method === 'GET' ? Object.assign(new Error('x'), { code }) : assert.fail('no create')))
    const res = await T.checkUnknown([REC], io)
    assert.deepEqual(plain(res.found), {}, code)
    assert.deepEqual(plain(res.settled), [], code + ': a failed lookup is not a refused create, so the flag stays')
    assert.deepEqual(io.calls, [T.FIND_URL], code)
  }
})

test('lookup by endpoint after the subject is edited: the ticket is still found, and no second ticket is made', async () => {
  // The ticket's subject was edited (the reference is gone from it). The owner lookup matches acc_request_ref for the
  // signed-in guest only, so the edit does not matter.
  const server = { session: 'guest-a', rows: [{ ref: 'AH-7K3M9Q', owner: 'guest-a', name: 'HD-TKT-0040', subject: 'Please call me about my stay' }], creates: 0 }
  const io = fakeIo((method, p) => {
    if (method === 'GET') {
      const row = server.rows.find((r) => r.ref === refOf(p) && r.owner === server.session)
      return row ? FOUND(row.name) : NONE
    }
    server.creates++
    return CREATED('HD-TKT-9999')
  })
  assert.equal(await T.sendTicket(REC, io), 'HD-TKT-0040')
  assert.deepEqual(io.calls, [T.FIND_URL], 'the subject is never searched and no create is sent')
  assert.equal(server.creates, 0)
})

test('the owner lookup never returns another guest\'s ticket: a ticket owned by someone else is not reused', async () => {
  const server = { session: 'guest-b', rows: [{ ref: 'AH-7K3M9Q', owner: 'guest-a', name: 'HD-TKT-0041' }] }
  const io = fakeIo((method, p) => {
    if (method === 'GET') {
      const row = server.rows.find((r) => r.ref === refOf(p) && r.owner === server.session)
      return row ? FOUND(row.name) : NONE
    }
    return CREATED('HD-TKT-0042')
  })
  assert.equal(await T.sendTicket(REC, io), 'HD-TKT-0042')
  assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL])
})

/** deps for makeSubmit: a save that counts, a send that replays a script of outcomes, and a markSent log. */
function deps({ saveError = null, sendOutcomes = ['ok'] } = {}) {
  const log = { saves: 0, sends: 0, marks: [] }
  let s = 0
  return {
    log,
    save(record) {
      log.saves++
      if (saveError) return Promise.reject(saveError)
      return Promise.resolve({ ...record, ref: 'AH-7K3M9Q', status: 'requested', delivery: 'local' })
    },
    send(saved) {
      log.sends++
      const outcome = sendOutcomes[Math.min(s++, sendOutcomes.length - 1)]
      if (outcome === 'ok') return Promise.resolve('HD-TKT-0003')
      return Promise.reject(new Error('Traceback: internal server detail must not reach the guest'))
    },
    markSent(ref, name) { log.marks.push([ref, name]) },
  }
}

test('a double press while the send is in flight saves once and sends once', async () => {
  const d = deps()
  const submit = T.makeSubmit(d)
  const a = submit(REC)
  const b = submit(REC)
  assert.equal(a, b, 'the second press gets the same promise')
  const [ra, rb] = await Promise.all([a, b])
  assert.equal(ra.ref, 'AH-7K3M9Q')
  assert.equal(rb.ticket, 'HD-TKT-0003')
  assert.equal(ra.delivery, 'sent')
  assert.deepEqual(d.log, { saves: 1, sends: 1, marks: [['AH-7K3M9Q', 'HD-TKT-0003']] })
})

test('a failed send keeps the saved record: the retry sends again without saving a second copy', async () => {
  const d = deps({ sendOutcomes: ['fail', 'ok'] })
  const submit = T.makeSubmit(d)
  await assert.rejects(submit(REC), (e) => e.code === 'send-failed')
  const out = await submit(REC)
  assert.equal(out.ticket, 'HD-TKT-0003')
  assert.deepEqual(d.log, { saves: 1, sends: 2, marks: [['AH-7K3M9Q', 'HD-TKT-0003']] })
})

test('the failure the guest sees is the fallback message, never the server text', async () => {
  const d = deps({ sendOutcomes: ['fail'] })
  const submit = T.makeSubmit(d)
  await assert.rejects(submit(REC), (e) => {
    assert.equal(e.message, T.FAILED)
    assert.match(e.message, /My tickets/)
    assert.match(e.message, /phone the front desk/)
    assert.doesNotMatch(e.message, /Traceback|internal/)
    return true
  })
  assert.deepEqual(d.log.marks, [])
})

test('a local save that cannot happen (blocked storage) is passed through, so reserve.js shows its own state', async () => {
  const storage = Object.assign(new Error('blocked'), { code: 'storage-unavailable' })
  const d = deps({ saveError: storage })
  const submit = T.makeSubmit(d)
  await assert.rejects(submit(REC), (e) => e === storage)
  assert.equal(d.log.sends, 0)
})

test('after a settled attempt the lock is released: a later press is a new attempt', async () => {
  const d = deps({ sendOutcomes: ['fail', 'fail'] })
  const submit = T.makeSubmit(d)
  await assert.rejects(submit(REC))
  await assert.rejects(submit(REC))
  assert.equal(d.log.sends, 2)
  assert.equal(d.log.saves, 1)
})

test('an edited request after a failed send is saved again and sent as the edited one, not the old record', async () => {
  const refs = ['AH-7K3M9Q', 'AH-2B4C6D']
  const log = { saves: 0, sends: [], marks: [] }
  let s = 0
  const submit = T.makeSubmit({
    save(record) {
      log.saves++
      return Promise.resolve({ ...record, ref: refs[log.saves - 1], status: 'requested', delivery: 'local' })
    },
    send(saved) {
      log.sends.push(saved.ref + ':' + saved.guests)
      return s++ === 0 ? Promise.reject(new Error('down')) : Promise.resolve('HD-TKT-0004')
    },
    markSent(ref, name) { log.marks.push([ref, name]) },
  })
  await assert.rejects(submit({ ...REC, guests: 2 }), (e) => e.code === 'send-failed')
  const out = await submit({ ...REC, guests: 4 })
  assert.equal(out.ref, 'AH-2B4C6D')
  assert.equal(out.ticket, 'HD-TKT-0004')
  assert.deepEqual(log.sends, ['AH-7K3M9Q:2', 'AH-2B4C6D:4'])
  assert.equal(log.saves, 2)
  assert.deepEqual(log.marks, [['AH-2B4C6D', 'HD-TKT-0004']])
})

/** What the browser keeps across a page reload: the pending map and the saved records (localStorage in the page). */
function browserStore() {
  const refs = ['AH-7K3M9Q', 'AH-2B4C6D', 'AH-3C5D7E']
  const store = { records: [], pending: {} }
  return {
    store,
    loadPending: () => JSON.parse(JSON.stringify(store.pending)),
    storePending: (map) => { store.pending = JSON.parse(JSON.stringify(map)) },
    find: (ref) => store.records.find((r) => r.ref === ref) || null,
    save(record) {
      const saved = { ...record, ref: refs[store.records.length], status: 'requested', delivery: 'local' }
      store.records.push(saved)
      return Promise.resolve(saved)
    },
  }
}

test('a retry after a page reload reuses the pending reference: no second saved record, and nothing personal is persisted', async () => {
  const b = browserStore()
  const first = T.makeSubmit({ ...b, send: () => Promise.reject(new Error('down')), markSent() {} })
  await assert.rejects(first(REC), (e) => e.code === 'send-failed')
  assert.equal(b.store.records.length, 1)
  assert.deepEqual(b.store.pending, { 'AH-7K3M9Q': T.fingerprint(REC) })
  assert.doesNotMatch(JSON.stringify(b.store.pending), /Test Guest|guest@example|555 0100|Late/)

  // the reload: a new submit that knows only what the browser kept
  const sentRefs = []
  const marks = []
  const second = T.makeSubmit({
    ...b,
    send: (saved) => { sentRefs.push(saved.ref); return Promise.resolve('HD-TKT-0005') },
    markSent: (ref, name) => marks.push([ref, name]),
  })
  const out = await second(REC)
  assert.equal(b.store.records.length, 1, 'no second copy in the browser')
  assert.deepEqual(sentRefs, ['AH-7K3M9Q'])
  assert.equal(out.ref, 'AH-7K3M9Q')
  assert.equal(out.delivery, 'sent')
  assert.deepEqual(marks, [['AH-7K3M9Q', 'HD-TKT-0005']])
  assert.deepEqual(b.store.pending, {}, 'the pending reference is cleared once the ticket exists')
})

test('after a reload the owner lookup finds the ticket a lost reply left behind: one ticket in total', async () => {
  const b = browserStore()
  const server = { tickets: [], creates: 0, loseNextReply: true }
  const io = fakeIo((method, p, body) => {
    if (method === 'GET') {
      const hit = server.tickets.find((t) => t.ref === refOf(p))
      return hit ? FOUND(hit.name) : NONE
    }
    server.creates++
    const name = 'HD-TKT-' + server.creates
    server.tickets.push({ name, ref: body.doc.acc_request_ref })
    if (server.loseNextReply) { server.loseNextReply = false; return TIMEOUT() }
    return CREATED(name)
  })
  const send = (saved) => T.sendTicket(saved, io)
  const first = T.makeSubmit({ ...b, send, markSent() {} })
  await assert.rejects(first(REC), (e) => e.code === 'unknown')
  const second = T.makeSubmit({ ...b, send, markSent() {} })
  const out = await second(REC)
  assert.equal(server.creates, 1, 'the server holds one ticket')
  assert.equal(out.ticket, 'HD-TKT-1')
  assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL, T.FIND_URL], 'the retry looks first and finds the ticket: no second create')
})

test('a withdrawn or deleted saved record is not reused: the retry saves a new one', async () => {
  const b = browserStore()
  const first = T.makeSubmit({ ...b, send: () => Promise.reject(new Error('down')), markSent() {} })
  await assert.rejects(first(REC))
  b.store.records[0].status = 'withdrawn'
  const sentRefs = []
  const second = T.makeSubmit({ ...b, send: (s) => { sentRefs.push(s.ref); return Promise.resolve('HD-TKT-0007') }, markSent() {} })
  await second(REC)
  assert.deepEqual(sentRefs, ['AH-2B4C6D'])
  assert.equal(b.store.records.length, 2)

  const c = browserStore()
  const third = T.makeSubmit({ ...c, send: () => Promise.reject(new Error('down')), markSent() {} })
  await assert.rejects(third(REC))
  c.store.records.length = 0 // deleted from this browser
  const sent2 = []
  const fourth = T.makeSubmit({ ...c, send: (s) => { sent2.push(s.ref); return Promise.resolve('HD-TKT-0008') }, markSent() {} })
  await fourth(REC)
  assert.equal(c.store.records.length, 1, 'one new record in the browser')
  assert.deepEqual(sent2, [c.store.records[0].ref], 'the new record is the one sent')
})

test('a withdrawn entry does not hide a live pending entry for the same request: the retry reuses the live reference', async () => {
  const b = browserStore()
  const fail = T.makeSubmit({ ...b, send: () => Promise.reject(new Error('down')), markSent() {} })
  await assert.rejects(fail(REC))
  b.store.records[0].status = 'withdrawn'
  const again = T.makeSubmit({ ...b, send: () => Promise.reject(new Error('down')), markSent() {} })
  await assert.rejects(again(REC))
  assert.deepEqual(Object.keys(b.store.pending), ['AH-2B4C6D'], 'the withdrawn entry is pruned from the pending map')
  const sentRefs = []
  const third = T.makeSubmit({ ...b, send: (s) => { sentRefs.push(s.ref); return Promise.resolve('HD-TKT-0009') }, markSent() {} })
  await third(REC)
  assert.equal(b.store.records.length, 2, 'no third copy in the browser')
  assert.deepEqual(sentRefs, ['AH-2B4C6D'])
})

test('a throw while noting the sent ticket is caught: the guest still sees the request as sent, and nothing stays pending', async () => {
  const b = browserStore()
  const submit = T.makeSubmit({
    ...b,
    send: () => Promise.resolve('HD-TKT-0006'),
    markSent() { throw new Error('quota exceeded') },
  })
  const out = await submit(REC)
  assert.equal(out.delivery, 'sent')
  assert.equal(out.ticket, 'HD-TKT-0006')
  assert.deepEqual(b.store.pending, {})
})

test('a throw from the send itself is the fallback message, never the raw error', async () => {
  const submit = T.makeSubmit({
    ...browserStore(),
    send: () => { throw new Error('internal detail') },
    markSent() {},
  })
  await assert.rejects(submit(REC), (e) => e.code === 'send-failed' && e.message === T.FAILED)
})

test('a pending map that cannot be written does not fail the send (the retry after a reload then saves a copy)', async () => {
  const b = browserStore()
  const submit = T.makeSubmit({
    ...b,
    storePending: () => { throw new Error('quota') },
    send: () => Promise.resolve('HD-TKT-0009'),
    markSent() {},
  })
  const out = await submit(REC)
  assert.equal(out.ticket, 'HD-TKT-0009')
})

test('the fingerprint is the same for the same request in any key order, and changes with an edit', () => {
  assert.equal(T.fingerprint({ a: 1, b: { c: 2, d: 3 } }), T.fingerprint({ b: { d: 3, c: 2 }, a: 1 }))
  assert.equal(T.fingerprint(REC), T.fingerprint({ ...REC }))
  assert.notEqual(T.fingerprint(REC), T.fingerprint({ ...REC, guests: 3 }))
  assert.match(T.fingerprint(REC), /^[0-9a-f]{1,8}$/)
})

test('My stays state per saved request: sent, not yet sent, or none when withdrawn', () => {
  const sent = { 'AH-7K3M9Q': 'HD-TKT-0003' }
  assert.equal(T.stayState('ah-7k3m9q', sent, false), 'sent')
  assert.equal(T.stayState('AH-2B4C6D', sent, false), 'unsent')
  assert.equal(T.stayState('AH-2B4C6D', {}, false), 'unsent')
  assert.equal(T.stayState('AH-7K3M9Q', sent, true), 'none')
})

// --- S3-9 atomic reference: the create carries the reference, a duplicate is a lookup, an unclear reply is "checking" ---

test('the create carries the plain reference in acc_request_ref, and the subject still carries it', () => {
  const body = T.buildTicketPayload({ ...REC, ref: ' ah-7k3m9q ' })
  assert.equal(body.doc.acc_request_ref, 'AH-7K3M9Q')
  assert.match(body.doc.subject, /AH-7K3M9Q/)
})

test('a create refused as a duplicate reference is a lookup: the existing ticket is returned, nothing is thrown', async () => {
  const io = fakeIo(seq(NONE, DUP(), FOUND('HD-TKT-0010')))
  assert.equal(await T.sendTicket(REC, io), 'HD-TKT-0010')
  assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL, T.FIND_URL])
})

test('a duplicate refusal with no ticket found after it is an unknown delivery, not a failed one', async () => {
  const io = fakeIo((method) => (method === 'GET' ? NONE : DUP()))
  await assert.rejects(T.sendTicket(REC, io), (e) => e.code === 'unknown' && e.message === T.UNKNOWN)
})

test('a validation refusal (not a duplicate) is a plain failure: the create did not happen', async () => {
  const io = fakeIo((method) => (method === 'GET' ? NONE : REFUSED(417, 'ValidationError')))
  await assert.rejects(T.sendTicket(REC, io), (e) => e.code === 'http-417')
})

test('a create with no reply (timeout, dropped connection or 5xx) is unknown; a 4xx refusal is not', async () => {
  for (const code of ['timeout', 'network', 'http-502', 'http-504']) {
    assert.equal(T.isAmbiguous({ code }), true, code)
    const io = fakeIo((method) => (method === 'GET' ? NONE : Object.assign(new Error('x'), { code })))
    await assert.rejects(T.sendTicket(REC, io), (e) => e.code === 'unknown' && e.message === T.UNKNOWN, code)
  }
  for (const code of ['http-403', 'http-417', 'no-session']) {
    assert.equal(T.isAmbiguous({ code }), false, code)
  }
})

/** A Helpdesk stand-in with the server's rules: one ticket per reference (the ACC unique key), and an insert that can
    still be processing when the client gives up. The owner lookup sees committed tickets only. */
function slowInsertServer() {
  const io = { calls: [], rows: [], finishers: {} }
  const inFlight = {}
  let n = 0
  const duplicate = () => Promise.reject(DUP())
  io.get = (url) => {
    io.calls.push(url.split('?')[0])
    const ref = refOf(url)
    const hit = io.rows.find((r) => r.ref === ref)
    return Promise.resolve(hit ? FOUND(hit.name) : NONE)
  }
  io.post = (p, body) => {
    io.calls.push(p)
    const ref = body.doc.acc_request_ref
    if (io.rows.some((r) => r.ref === ref)) return duplicate()
    if (inFlight[ref]) return inFlight[ref].then(duplicate) // waits for the insert in progress, as the unique index does
    const name = 'HD-TKT-' + ++n
    const insert = new Promise((resolve) => { io.finishers[ref] = () => resolve() })
    inFlight[ref] = insert
    insert.then(() => io.rows.push({ ref, name }))
    // the client gives up with no reply; the insert itself carries on in the server
    return Promise.reject(TIMEOUT())
  }
  return io
}

test('Sol scenario: a create still processing when the client gives up, then a retry, gives ONE ticket', async () => {
  const io = slowInsertServer()
  // first attempt: the reply never comes, the insert is still running in the server
  await assert.rejects(T.sendTicket(REC, io), (e) => e.code === 'unknown')
  assert.equal(io.rows.length, 0, 'not committed yet')
  // the retry starts while the insert is still in progress: its lookup finds nothing, its create waits on the reference
  const retry = T.sendTicket(REC, io)
  while (io.calls.filter((p) => p === T.NEW_URL).length < 2) await new Promise((r) => setTimeout(r, 0))
  io.finishers['AH-7K3M9Q']() // the first insert commits now
  assert.equal(await retry, 'HD-TKT-1')
  assert.equal(io.rows.length, 1, 'the server holds one ticket')
  assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL, T.FIND_URL, T.NEW_URL, T.FIND_URL])
})

test('Sol scenario through the submit: the timed-out attempt is checking, the retry marks it sent, one ticket in total', async () => {
  const b = browserStore()
  const io = slowInsertServer()
  const unknownFlags = []
  const submit = T.makeSubmit({
    ...b,
    send: (saved) => T.sendTicket(saved, io),
    setUnknown: (ref, on) => unknownFlags.push([ref, on]),
    markSent() {},
  })
  await assert.rejects(submit(REC), (e) => e.code === 'unknown' && e.message === T.UNKNOWN)
  assert.deepEqual(unknownFlags, [['AH-7K3M9Q', true]])
  assert.deepEqual(b.store.pending, { 'AH-7K3M9Q': T.fingerprint(REC) }, 'still pending, so the retry reuses it')
  const retry = submit(REC)
  while (io.calls.filter((p) => p === T.NEW_URL).length < 2) await new Promise((r) => setTimeout(r, 0))
  io.finishers['AH-7K3M9Q']()
  const out = await retry
  assert.equal(out.delivery, 'sent')
  assert.equal(out.ticket, 'HD-TKT-1')
  assert.equal(b.store.records.length, 1, 'no second saved copy')
  assert.deepEqual(unknownFlags.at(-1), ['AH-7K3M9Q', false])
  assert.equal(io.rows.length, 1)
})

// --- unknown delivery on a later visit: the create is sent again; an empty lookup never clears it ---

test('an empty lookup does not clear an unknown delivery: the create is sent again, times out, and the ref stays unknown', async () => {
  const io = fakeIo((method) => (method === 'GET' ? NONE : TIMEOUT()))
  const res = await T.checkUnknown([REC], io)
  assert.deepEqual(plain(res.found), {})
  assert.deepEqual(plain(res.settled), [], 'not settled: the unknown flag must stay')
  assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL])
})

test('unknown resolves by resend: the same create (same reference) succeeds, so the ticket is found and recorded', async () => {
  const io = fakeIo((method) => (method === 'GET' ? NONE : CREATED('HD-TKT-0050')))
  const res = await T.checkUnknown([REC], io)
  assert.deepEqual(plain(res.found), { 'AH-7K3M9Q': 'HD-TKT-0050' })
  assert.deepEqual(plain(res.settled), [])
  assert.equal(io.calls.at(-1), T.NEW_URL)
  assert.equal(io.calls.length, 2, 'lookup then the resend, no further request')
})

test('unknown resolves by resend: a duplicate refusal is followed by the owner lookup, which finds the ticket', async () => {
  const io = fakeIo(seq(NONE, DUP(), FOUND('HD-TKT-0051')))
  const res = await T.checkUnknown([REC], io)
  assert.deepEqual(plain(res.found), { 'AH-7K3M9Q': 'HD-TKT-0051' })
  assert.deepEqual(io.calls, [T.FIND_URL, T.NEW_URL, T.FIND_URL])
})

test('unknown resolves by resend: a refused create (not a duplicate) settles the request as not sent; it is not found', async () => {
  const io = fakeIo((method) => (method === 'GET' ? NONE : REFUSED(403, 'PermissionError')))
  const res = await T.checkUnknown([REC], io)
  assert.deepEqual(plain(res.found), {})
  assert.deepEqual(plain(res.settled), ['AH-7K3M9Q'], 'the unknown flag may clear; the request stays pending for a retry')
})

test('unknown resolves by resend: an unclear reply to the resend leaves the reference unknown', async () => {
  const io = fakeIo((method) => (method === 'GET' ? NONE : Object.assign(new Error('x'), { code: 'http-502' })))
  const res = await T.checkUnknown([REC], io)
  assert.deepEqual(plain(res.found), {})
  assert.deepEqual(plain(res.settled), [])
})

test('the unknown check handles several saved requests, each on its own reference', async () => {
  const second = { ...REC, ref: 'AH-2B4C6D', itemName: 'Yard cooking class' }
  const io = fakeIo((method, p, body) => {
    if (method === 'GET') return NONE
    return body.doc.acc_request_ref === 'AH-2B4C6D' ? CREATED('HD-TKT-0061') : TIMEOUT()
  })
  const res = await T.checkUnknown([REC, second], io)
  assert.deepEqual(plain(res.found), { 'AH-2B4C6D': 'HD-TKT-0061' })
  assert.deepEqual(plain(res.settled), [])
})

// --- the one status line on the saved view ---

test('the saved view gets one status: sent wins over unknown, so the view never shows both', () => {
  const ref = 'AH-7K3M9Q'
  assert.equal(T.savedStatus('ah-7k3m9q', { [ref]: 'HD-TKT-0070' }, [ref]), 'sent', 'sent and unknown together: sent only')
  assert.equal(T.savedStatus(ref, {}, [ref]), 'checking')
  assert.equal(T.savedStatus(ref, {}, []), null, 'neither: no status line')
  assert.equal(T.savedStatus('AH-2B4C6D', { [ref]: 'HD-TKT-0070' }, [ref]), null, 'another reference is neither sent nor unknown by this one')
})

test('My stays: a delivery with no clear reply shows checking, not not-sent; a sent one still shows sent', () => {
  assert.equal(T.stayState('AH-2B4C6D', {}, false, ['AH-2B4C6D']), 'checking')
  assert.equal(T.stayState('AH-2B4C6D', { 'AH-2B4C6D': 'HD-TKT-0030' }, false, ['AH-2B4C6D']), 'sent')
  assert.equal(T.stayState('AH-2B4C6D', {}, true, ['AH-2B4C6D']), 'none')
  assert.equal(T.stayState('AH-3C5D7E', {}, false, ['AH-2B4C6D']), 'unsent')
})
