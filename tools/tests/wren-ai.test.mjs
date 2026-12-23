// Wren's AI path: the remote client (src/connected/assets/js/wren-ai.js) and the hook the connected build patches into
// concierge.js (src/lib/connected-concierge.mjs), which shows its answer or
// falls back to Wren's own. Run: node --test tools/tests/wren-ai.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectedConcierge, EDITS } from '../../src/lib/connected-concierge.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')

// The root package.json is type:module, so evaluate the classic scripts as classic scripts, without a DOM.
const publicSource = fs.readFileSync(path.join(root, 'site/assets/js/concierge.js'), 'utf8')
const connectedSource = connectedConcierge(publicSource)
const wrenAiSource = fs.readFileSync(path.join(root, 'src/connected/assets/js/wren-ai.js'), 'utf8')
function load(source, file) {
  const sandbox = { module: { exports: {} }, setTimeout, clearTimeout, AbortController }
  vm.runInNewContext(source, sandbox, { filename: file })
  return sandbox.module.exports
}
const { wrenAi } = load(wrenAiSource, 'wren-ai.js')
const { concierge } = load(connectedSource, 'concierge.js')

const plain = (v) => JSON.parse(JSON.stringify(v)) // values from the vm realm, compared by shape

/** A fetch stand-in: records each call and answers with reply(init). */
function mockFetch(reply) {
  const calls = []
  const fn = (url, init) => { calls.push({ url, init }); return reply(init) }
  fn.calls = calls
  return fn
}
const ok = (json, status = 200) => Promise.resolve({ status, json: () => Promise.resolve(json) })

// ------------------------------------------------------------------ the href filter

test('sources link only to the site’s own pages, with an optional #id', () => {
  const good = ['index.html', 'offers.html', 'spa.html', 'dining.html', 'experiences.html', 'haven.html', 'faq.html#children',
    'contact.html', 'stay.html#sea-grape-suite', 'policies.html', 'reserve.html', 'my-stays.html', 'faq.html#wifi-and-work']
  for (const href of good) assert.ok(concierge.SOURCE_HREF.test(href), href)
  const bad = ['https://evil.example/spa.html', '//evil.example/spa.html', 'javascript:alert(1)', 'data:text/html,x',
    '/help/my-tickets', 'spa.html?x=1', 'spa.html#a b', 'spa.htm', 'reserve.html?item=x', 'SPA.html', ' spa.html',
    'spa.html#x"onmouseover', '../spa.html', 'mailto:a@b.c', 'tel:+1', 'secret.html', 'faq.html#', 'spa.html\n']
  for (const href of bad) assert.ok(!concierge.SOURCE_HREF.test(href), href)
})

test('safeSources keeps titled local links, drops the rest, de-duplicates and caps at five', () => {
  const out = plain(concierge.safeSources([
    { title: ' The Bath House ', href: 'spa.html' },
    { title: 'Evil', href: 'https://evil.example/' },
    { title: '', href: 'faq.html' },
    { title: 'No href' },
    null,
    { title: 'Again', href: 'spa.html' },
    { title: 'FAQ', href: 'faq.html#children' },
    { title: 'A', href: 'index.html' }, { title: 'B', href: 'offers.html' }, { title: 'C', href: 'dining.html' },
    { title: 'D', href: 'contact.html' },
  ]))
  assert.deepEqual(out, [
    { label: 'The Bath House', href: 'spa.html' }, { label: 'FAQ', href: 'faq.html#children' },
    { label: 'A', href: 'index.html' }, { label: 'B', href: 'offers.html' }, { label: 'C', href: 'dining.html' },
  ])
  assert.deepEqual(plain(concierge.safeSources(undefined)), [])
  assert.deepEqual(plain(concierge.safeSources('spa.html')), [])
})

// ------------------------------------------------------------------ shape validation

test('validate accepts { answer, sources } and trims the answer to 1200 characters', () => {
  assert.deepEqual(plain(wrenAi.validate({ answer: '  Yes.  ', sources: [] })), { answer: 'Yes.', sources: [] })
  const long = wrenAi.validate({ answer: 'x'.repeat(5000), sources: [{ title: 'Spa', href: 'spa.html', extra: 1 }] })
  assert.equal(long.answer.length, 1200)
  assert.deepEqual(plain(long.sources), [{ title: 'Spa', href: 'spa.html' }])
})

test('validate rejects every other shape', () => {
  const bad = [null, undefined, 'text', 42, [], {}, { answer: 3, sources: [] }, { answer: '   ', sources: [] },
    { answer: 'Yes' }, { answer: 'Yes', sources: 'spa.html' }, { answer: 'Yes', sources: [null] },
    { answer: 'Yes', sources: [{ title: 'Spa' }] }, { answer: 'Yes', sources: [{ title: 1, href: 'spa.html' }] }]
  for (const v of bad) assert.throws(() => wrenAi.validate(v), undefined, JSON.stringify(v))
})

test('readEndpoint takes a same-host path only', () => {
  assert.equal(wrenAi.readEndpoint('/azure-haven/api/wren'), '/azure-haven/api/wren')
  assert.equal(wrenAi.readEndpoint('  /azure-haven/api/wren '), '/azure-haven/api/wren')
  for (const v of [null, undefined, '', 'https://x.example/api', '//x.example/api', 'api/wren', '/api?x=1', 'javascript:x'])
    assert.equal(wrenAi.readEndpoint(v), null, String(v))
})

test('pageName is the file name, index.html for a folder', () => {
  assert.equal(wrenAi.pageName('/azure-haven/spa.html'), 'spa.html')
  assert.equal(wrenAi.pageName('/azure-haven/'), 'index.html')
  assert.equal(wrenAi.pageName(''), 'index.html')
})

// ------------------------------------------------------------------ the request

test('the remote POSTs { question, page } as JSON with credentials omitted and an abort signal', async () => {
  const f = mockFetch(() => ok({ answer: 'Check-in is at 3 pm.', sources: [{ title: 'FAQ', href: 'faq.html#check-in-and-check-out' }] }))
  const ask = wrenAi.createRemote('/azure-haven/api/wren', { fetch: f, page: 'faq.html' })
  const r = await ask('  What time is check-in?  ')
  assert.deepEqual(plain(r), { answer: 'Check-in is at 3 pm.', sources: [{ title: 'FAQ', href: 'faq.html#check-in-and-check-out' }] })
  assert.equal(f.calls.length, 1)
  const { url, init } = f.calls[0]
  assert.equal(url, '/azure-haven/api/wren')
  assert.equal(init.method, 'POST')
  assert.equal(init.credentials, 'omit')
  assert.equal(init.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(init.body), { question: 'What time is check-in?', page: 'faq.html' })
  assert.ok(init.signal && init.signal.aborted === false)
})

test('the remote rejects without a request for an empty or over-long question', async () => {
  const f = mockFetch(() => ok({ answer: 'x', sources: [] }))
  const ask = wrenAi.createRemote('/api', { fetch: f })
  await assert.rejects(ask('   '))
  await assert.rejects(ask('x'.repeat(501)))
  await assert.rejects(ask(undefined))
  assert.equal(f.calls.length, 0)
})

test('the remote rejects on a non-200 status, bad JSON, a bad shape or a network error', async () => {
  const replies = [
    () => ok({ answer: 'x', sources: [] }, 500),
    () => ok({ answer: 'x', sources: [] }, 204),
    () => Promise.resolve({ status: 200, json: () => Promise.reject(new SyntaxError('bad json')) }),
    () => ok({ answer: '', sources: [] }),
    () => ok({ text: 'hi' }),
    () => Promise.reject(new TypeError('network')),
    () => { throw new TypeError('sync failure') },
    () => Promise.resolve(null),
  ]
  for (const reply of replies) await assert.rejects(wrenAi.createRemote('/api', { fetch: mockFetch(reply) })('Is there wifi?'))
})

// ------------------------------------------------------------------ timeout and abort

test('the default timeout is 8 seconds', () => {
  assert.equal(wrenAi.TIMEOUT_MS, 8000)
})

test('a slow endpoint is aborted and the remote rejects at the timeout', async () => {
  let signal
  const f = mockFetch((init) => {
    signal = init.signal
    return new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))
  })
  const started = Date.now()
  await assert.rejects(wrenAi.createRemote('/api', { fetch: f, timeoutMs: 40 })('Is there wifi?'), /no reply within 40 ms/)
  assert.ok(Date.now() - started >= 35)
  assert.equal(signal.aborted, true)
})

test('a body that never finishes is also cut off by the timeout', async () => {
  const f = mockFetch(() => Promise.resolve({ status: 200, json: () => new Promise(() => {}) }))
  await assert.rejects(wrenAi.createRemote('/api', { fetch: f, timeoutMs: 30 })('Is there wifi?'), /no reply/)
})

test('a reply in time is not aborted afterwards', async () => {
  let signal
  const f = mockFetch((init) => { signal = init.signal; return ok({ answer: 'Yes.', sources: [] }) })
  await wrenAi.createRemote('/api', { fetch: f, timeoutMs: 30 })('Is there wifi?')
  await new Promise((r) => setTimeout(r, 50))
  assert.equal(signal.aborted, false)
})

// ------------------------------------------------------------------ the fallback (concierge.askRemote)

test('askRemote resolves with the answer and only the safe links', async () => {
  const r = await concierge.askRemote(async () => ({ answer: ' Yes, fibre wifi. ', sources: [{ title: 'FAQ', href: 'faq.html#wifi-and-work' }, { title: 'x', href: 'https://x.example' }] }), 'wifi?')
  assert.deepEqual(plain(r), { answer: 'Yes, fibre wifi.', links: [{ label: 'FAQ', href: 'faq.html#wifi-and-work' }] })
})

test('askRemote rejects, so Wren shows its own answer, whenever the remote fails', async () => {
  const failing = [
    () => Promise.reject(new Error('down')),
    () => { throw new Error('sync') },
    async () => null,
    async () => ({ answer: '' }),
    async () => ({ answer: 42 }),
    () => new Promise(() => {}), // never settles: the hook's own limit ends it
  ]
  for (const fn of failing) await assert.rejects(concierge.askRemote(fn, 'wifi?', 30))
})

test('end to end: an endpoint failure falls back, a good reply is shown', async () => {
  const down = wrenAi.createRemote('/api', { fetch: mockFetch(() => ok({}, 502)) })
  await assert.rejects(concierge.askRemote(down, 'Is there wifi?'))
  const up = wrenAi.createRemote('/api', { fetch: mockFetch(() => ok({ answer: 'Yes.', sources: [{ title: 'Spa', href: 'spa.html' }] })) })
  assert.deepEqual(plain(await concierge.askRemote(up, 'Is there wifi?')), { answer: 'Yes.', links: [{ label: 'Spa', href: 'spa.html' }] })
})

test('setRemote takes a function or clears; concierge.js never calls fetch(', () => {
  concierge.setRemote(() => Promise.resolve({ answer: 'x', sources: [] }))
  concierge.setRemote('not a function')
  concierge.setRemote(null)
  const src = connectedSource
  assert.ok(!/\bfetch\s*\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')))
  assert.ok(!/innerHTML/.test(src))
  assert.equal(concierge.AI_NOTE, "Answered by AI from the Haven's published information. The front desk confirms details. The cancellation policy covers stays only; ask the front desk about packages, treatments, tables, experiences and events.")
})

test('wren-ai.js does nothing without the endpoint meta, and never uses innerHTML', () => {
  const src = wrenAiSource
  assert.ok(!/innerHTML/.test(src))
  // A page without the meta: init() looks once and stops, so setRemote is never called.
  let set = 0
  const doc = { readyState: 'complete', querySelector: () => null, addEventListener() {} }
  const win = { AH: { concierge: { setRemote: () => { set++ } } }, location: { pathname: '/spa.html' } }
  vm.runInNewContext(src, { window: win, document: doc, setTimeout, clearTimeout, AbortController }, { filename: 'wren-ai.js' })
  assert.equal(set, 0)
  // A page with the meta: setRemote gets a function.
  let got
  const doc2 = { readyState: 'interactive', querySelector: (s) => (s === 'meta[name="wren-endpoint"]' ? { getAttribute: () => '/azure-haven/api/wren' } : null), addEventListener() {} }
  const win2 = { AH: { concierge: { setRemote: (fn) => { got = fn } } }, location: { pathname: '/spa.html' } }
  vm.runInNewContext(src, { window: win2, document: doc2, setTimeout, clearTimeout, AbortController }, { filename: 'wren-ai.js' })
  assert.equal(typeof got, 'function')
})

test('the connected concierge.js keeps every line of the public one, in order (only the hooked lines differ)', () => {
  const pub = publicSource.split('\n')
  const con = connectedSource.split('\n')
  // The public lines the hook replaces: the header's last line, the subheading, the local answer call, the greeting, the exports.
  const replaced = [
    /^ {3}Also loadable in Node for tests \(module\.exports guard\): require\(\) it and call AH\.concierge\.createEngine\(data\)\. \*\/$/,
    /^ {4}head\.appendChild\(el\('p', \{ class: 'wren__sub'/,
    /^ {6}say\(engine\.search\(q\)\)$/,
    /^ {10}paragraphs\(b, \["Good day\. I’m Wren\. I search the answers on this site/,
    /^ {2}var api = \{ createEngine: createEngine, buildEntries: buildEntries, mount: mount \}$/
  ]
  let at = 0
  const missing = []
  for (const line of pub) {
    const i = con.indexOf(line, at)
    if (i >= 0) { at = i + 1; continue }
    if (!replaced.some((re) => re.test(line))) missing.push(line)
  }
  assert.deepEqual(missing, [], 'public concierge.js lines missing from the generated connected one: see src/lib/connected-concierge.mjs')
})

test('each edit must find its text exactly once: missing or repeated text throws, naming the edit', () => {
  for (const { name, find } of EDITS) {
    const named = (e) => e.message.includes(`edit "${name}"`)
    assert.throws(() => connectedConcierge(publicSource.replace(find, () => '')), named, `${name} missing`)
    assert.throws(() => connectedConcierge(publicSource.replace(find, () => find + find)), named, `${name} repeated`)
  }
})

test('cancellation questions never go to the AI: Wren answers them itself with the stays scope and front desk', () => {
  const src = connectedConcierge(publicSource)
  assert.match(src, /var ownAnswer = local\.type === 'answer' && local\.entry && \(local\.entry\.id === 'cancellation-policy' \|\| local\.entry\.id === 'demo'\)/)
  assert.match(src, /if \(remote && !ownAnswer && \(local\.type === 'answer' \|\| local\.type === 'none'\)\) askAi\(q, local\)/)
})

test('the connected cancellation answer first says Wren cannot change or cancel anything, and what the guest can do', () => {
  assert.match(connectedSource, /if \(e\.id === 'cancellation-policy'\) paragraphs\(b, \["I cannot change or cancel a booking or a request myself\. For a request you have already sent, reply on its ticket in My tickets, or ask the front desk\."\]\)\n {10}paragraphs\(b, e\.lines\)\n/)
  assert.doesNotMatch(publicSource, /I cannot change or cancel/)
})

test('an AI reply that talks about cancelling is replaced by Wren\'s own scoped answer', () => {
  assert.match(connectedSource, /var CANCEL_TALK = /)
  assert.match(connectedSource, /if \(CANCEL_TALK\.test\(r\.answer\)\) \{ var own = engine\.search\('cancellation policy'\); if \(own\.type === 'answer'\) \{ say\(own\); return \} \}/)
})
