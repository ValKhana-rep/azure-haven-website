// The two build targets. Public: no /help/ link, no fetch(, and the build reproduces the committed site/ byte for byte.
// Connected: the three Hub links, the request copy, the final-step form, the asset copy, and the guard.
// Wren AI (connected only): the wren-endpoint meta, wren-ai.js after concierge.js, and assets/data/wren-knowledge.json.
// Every build writes to a temp folder, never to site/ or dist-connected/.
// Run: node --test tools/tests/build-targets.test.mjs
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripJsComments, FETCH_CALL, HUB_PATH, scanTree } from '../qa/guard.mjs'
import siteData from '../../content/site-data.mjs'
import { publicFacts, wrenKnowledge, INTERNAL_KEYS, WREN_KNOWLEDGE_FILE } from '../../src/lib/wren-knowledge.mjs'
import { WREN_ENDPOINT } from '../../src/layout.mjs'
import { connectedConcierge, EDITS, PRIVACY_NOTE } from '../../src/lib/connected-concierge.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BUILD = path.join(ROOT, 'tools/build.mjs')
const SITE = path.join(ROOT, 'site')
let tmp

before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-targets-')) })
after(() => { fs.rmSync(tmp, { recursive: true, force: true }) })

/** Runs the build; returns { status, out }. */
function build(args) {
  const r = spawnSync(process.execPath, [BUILD, ...args], { encoding: 'utf8', env: { ...process.env, DISABLE_TELEMETRY: '1', DO_NOT_TRACK: '1' } })
  return { status: r.status, out: r.stdout + r.stderr }
}
const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8')
const listHtml = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.html'))
/** Every file under dir, relative, with / separators. */
const listAll = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join('/'))
const WREN_META = /<meta name="wren-endpoint"/
const WREN_SCRIPT = /wren-ai\.js/
/** Every key at any depth of a JSON value. */
const keysOf = (v, found = new Set()) => {
  if (Array.isArray(v)) v.forEach((x) => keysOf(x, found))
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) { found.add(k); keysOf(v[k], found) }
  return found
}

describe('public target', () => {
  const out = path.join(tmp, 'public')
  before(() => {
    const r = build(['--strict', `--out=${out}`])
    assert.equal(r.status, 0, r.out)
  })

  test('no page links to the Hub and no page carries a fetch(', () => {
    const pages = listHtml(out)
    assert.ok(pages.length >= 13, `expected the 13 pages, found ${pages.length}`)
    for (const f of pages) {
      const html = read(out, f)
      assert.equal(HUB_PATH.test(html), false, `${f} links to /help/`)
      assert.equal(FETCH_CALL.test(html), false, `${f} has fetch(`)
    }
  })

  test('the committed public scripts have no fetch( in code (comments are not code)', () => {
    for (const f of fs.readdirSync(path.join(SITE, 'assets/js'))) {
      const code = stripJsComments(fs.readFileSync(path.join(SITE, 'assets/js', f), 'utf8'))
      assert.equal(FETCH_CALL.test(code), false, `site/assets/js/${f} calls fetch(`)
    }
  })

  test('the public build reproduces the committed site/ byte for byte', () => {
    const built = [...listHtml(out), path.join('assets', 'css', 'site.css')]
    for (const f of built) {
      assert.ok(fs.readFileSync(path.join(out, f)).equals(fs.readFileSync(path.join(SITE, f))), `${f} differs from site/${f}`)
    }
  })

  test('the committed public site passes the public guard', () => {
    assert.deepEqual(scanTree(SITE, 'public').problems, [])
  })

  test('no Wren AI in the public build: no wren-endpoint meta, no wren-ai.js, no knowledge file', () => {
    for (const f of listHtml(out)) {
      const html = read(out, f)
      assert.doesNotMatch(html, WREN_META, `${f} has the wren-endpoint meta`)
      assert.doesNotMatch(html, WREN_SCRIPT, `${f} loads wren-ai.js`)
      assert.doesNotMatch(html, /\/azure-haven\/api\//, `${f} names the Hub's API`)
    }
    for (const dir of [out, SITE]) {
      const wren = listAll(dir).filter((f) => /wren/i.test(f))
      assert.deepEqual(wren, [], `${dir} has Wren AI files`)
    }
  })

  test('the public build does not warn about a connected-only script in site/', () => {
    const r = build([`--out=${path.join(tmp, 'public-again')}`])
    assert.doesNotMatch(r.out, /connected-only script in the public site/)
  })

  test('the reserve page keeps its public wording and has no Hub form', () => {
    const html = read(out, 'reserve.html')
    assert.match(html, /Save my request/)
    assert.doesNotMatch(html, /Send request to the Haven/)
    assert.doesNotMatch(html, /action="\/help/)
  })
})

describe('connected target', () => {
  const out = path.join(tmp, 'connected')
  before(() => {
    const r = build(['--target=connected', '--strict', `--out=${out}`])
    assert.equal(r.status, 0, r.out)
  })

  test('writes the same 13 pages, with the shared assets copied and the CSS generated', () => {
    assert.equal(listHtml(out).length, 13)
    for (const f of ['assets/js/reserve.js', 'assets/img/icons.svg', 'assets/fonts/HankenGrotesk-var.woff2', 'assets/css/site.css']) {
      assert.ok(fs.existsSync(path.join(out, f)), `missing ${f}`)
    }
  })

  test('the Hub links are plain root-relative /help/ links, with no POST form and no query string', () => {
    assert.match(read(out, 'contact.html'), /<a href="\/help\/my-tickets\/new">Raise a request<\/a>/)
    assert.match(read(out, 'my-stays.html'), /<a href="\/help\/my-tickets">My tickets<\/a>/)
    const reserve = read(out, 'reserve.html')
    assert.match(reserve, /<a class="button button--primary" href="\/help\/my-tickets\/new">Send request to the Haven<\/a>/)
    assert.doesNotMatch(reserve, /method="post"/i)
    assert.doesNotMatch(reserve, /action="\/help/)
    for (const f of ['contact.html', 'my-stays.html', 'reserve.html']) {
      assert.doesNotMatch(read(out, f), /\/help\/[^"]*\?/, `${f} has a query string on a Hub link`)
    }
  })

  test('the reserve flow still saves locally: step 3 says "Save my request", and no inline script takes over', () => {
    const html = read(out, 'reserve.html')
    assert.match(html, /data-reserve-submit hidden>Save my request</)
    assert.doesNotMatch(html, /<script>\s*\(function \(\) \{\s*var form = document\.querySelector/)
  })

  test('the saved state keeps the reference, shows the sign-in line, and links to the Haven', () => {
    const html = read(out, 'reserve.html')
    assert.match(html, /Sign in with your Haven guest login, then include your reference and dates in the request\./)
    assert.match(html, /data-testid="reference"/)
  })

  test('both links to the request form say which type to choose, and the public site never does', () => {
    for (const f of ['reserve.html', 'contact.html']) {
      assert.match(read(out, f), /In the form, choose Booking as the type\./, f)
      assert.doesNotMatch(read(SITE, f), /choose Booking as the type/, f)
    }
  })

  test('the request copy says it is a request, not a confirmed booking, and names the Haven guest login', () => {
    for (const f of ['reserve.html', 'my-stays.html', 'contact.html']) {
      const html = read(out, f)
      assert.match(html, /not a confirmed booking/, `${f}: missing "not a confirmed booking"`)
      assert.match(html, /Haven guest login/, `${f}: missing "Haven guest login"`)
    }
  })

  test('the reserve copy says both things: saved here, and not sent until raised in My tickets', () => {
    const html = read(out, 'reserve.html')
    assert.match(html, /saved only in this browser until you raise it in My tickets/)
    assert.match(html, /Saved here, not yet sent\./)
    assert.match(html, /It is not sent to the Haven until you raise it in/)
  })

  test('the connected output has no Hub address, no :809x port, no fetch( and no XMLHttpRequest', () => {
    const r = scanTree(out, 'connected')
    assert.deepEqual(r.problems, [])
  })

  test('the connected output has no credential-looking words', () => {
    for (const f of listHtml(out)) {
      assert.doesNotMatch(read(out, f), /password|bearer|api[_-]?key|authorization|secret/i, `${f} mentions a credential`)
    }
  })

  test('the connected build never writes into the public site/ folder', () => {
    const before = fs.readdirSync(SITE).sort().join(',')
    const r = build(['--target=connected', '--out=site'])
    assert.equal(r.status, 2)
    assert.match(r.out, /must not write into the public site/)
    assert.equal(fs.readdirSync(SITE).sort().join(','), before)
  })

  test('every page carries the wren-endpoint meta in <head>, with the Hub path', () => {
    for (const f of listHtml(out)) {
      const html = read(out, f)
      const head = html.slice(0, html.indexOf('</head>'))
      const metas = head.match(/<meta name="wren-endpoint" content="([^"]*)">/g) || []
      assert.equal(metas.length, 1, `${f}: expected one wren-endpoint meta in <head>`)
      assert.ok(metas[0].includes('content="/azure-haven/api/wren"'), `${f}: ${metas[0]}`)
      assert.equal(WREN_ENDPOINT, '/azure-haven/api/wren')
    }
  })

  test('every page loads wren-ai.js deferred, once, after concierge.js', () => {
    for (const f of listHtml(out)) {
      const html = read(out, f)
      const srcs = [...html.matchAll(/<script src="([^"]+)"( defer)?><\/script>/g)]
      const names = srcs.map((m) => m[1])
      assert.equal(names.filter((n) => n === 'assets/js/wren-ai.js').length, 1, `${f}: wren-ai.js not loaded once`)
      assert.ok(names.indexOf('assets/js/wren-ai.js') > names.indexOf('assets/js/concierge.js'), `${f}: wren-ai.js before concierge.js`)
      assert.ok(names.includes('assets/js/concierge.js'), `${f}: no concierge.js`)
      assert.ok(srcs.find((m) => m[1] === 'assets/js/wren-ai.js')[2], `${f}: wren-ai.js is not deferred`)
    }
  })

  test('wren-ai.js is copied from src/connected/assets, and only into the connected build', () => {
    const copied = path.join(out, 'assets/js/wren-ai.js')
    assert.ok(fs.existsSync(copied), 'dist has no assets/js/wren-ai.js')
    assert.ok(fs.readFileSync(copied).equals(fs.readFileSync(path.join(ROOT, 'src/connected/assets/js/wren-ai.js'))))
    assert.equal(fs.existsSync(path.join(SITE, 'assets/js/wren-ai.js')), false, 'site/assets/js/wren-ai.js exists: GitHub Pages would serve it')
  })

  test('the connected concierge.js is generated from the public one; the public one has no hook and no privacy line', () => {
    const pub = read(SITE, 'assets/js/concierge.js')
    const con = read(out, 'assets/js/concierge.js')
    assert.equal(con, connectedConcierge(pub), 'dist concierge.js is not the patched public file')
    assert.equal(fs.existsSync(path.join(ROOT, 'src/connected/assets/js/concierge.js')), false, 'a hand-kept copy would be ignored by the build')
    assert.equal(con.split(PRIVACY_NOTE).length, 2, 'the connected concierge.js has the privacy line once')
    assert.ok(con.includes('setRemote'), 'connected concierge.js has no setRemote hook')
    assert.ok(!pub.includes('setRemote'), 'the public concierge.js has the AI hook')
    assert.ok(!pub.includes('AI service'), 'the public concierge.js has the privacy line')
  })

  test('the connected build fails, naming the edit, when the public concierge.js no longer fits the patch', () => {
    const assets = path.join(tmp, 'assets-drifted')
    fs.cpSync(path.join(SITE, 'assets'), path.join(assets, 'assets'), { recursive: true })
    const edit = EDITS.find((e) => e.name === 'ask the remote first')
    fs.writeFileSync(path.join(assets, 'assets/js/concierge.js'), read(SITE, 'assets/js/concierge.js').replace(edit.find, ''))
    const r = build(['--target=connected', `--assets=${assets}`, `--out=${path.join(tmp, 'connected-drifted')}`])
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /edit "ask the remote first" expects its text once/)
  })

  test('wren-knowledge.json: the public facts from site-data, sorted, pretty-printed, with generatedFrom', () => {
    const file = path.join(out, WREN_KNOWLEDGE_FILE)
    assert.equal(WREN_KNOWLEDGE_FILE, 'assets/data/wren-knowledge.json')
    const text = fs.readFileSync(file, 'utf8')
    assert.equal(text, wrenKnowledge(siteData), 'the file is not what wrenKnowledge(site-data) gives')
    assert.equal(text, `${JSON.stringify(JSON.parse(text), null, 2)}\n`, 'not pretty-printed with two spaces')
    const json = JSON.parse(text)
    assert.equal(json.generatedFrom, 'content/site-data.mjs')
    // The facts the pages show are there.
    assert.equal(json.brand.name, siteData.brand.name)
    assert.equal(json.policies.checkIn, siteData.policies.checkIn)
    assert.equal(json.policies.cancellation, siteData.policies.cancellation)
    assert.equal(json.contact.phone, siteData.contact.phone)
    assert.deepEqual(json.stays.map((s) => s.price), siteData.stays.map((s) => s.price))
    assert.deepEqual(json.faq, publicFacts(siteData.faq))
    // Internal-only fields and unpublished (null) facts are gone, at every depth.
    const keys = keysOf(json)
    for (const k of INTERNAL_KEYS) assert.equal(keys.has(k), false, `internal key "${k}" leaked`)
    assert.doesNotMatch(text, /: null/)
    // Deterministic: every object's keys are in sorted order.
    const sorted = (v) => {
      if (Array.isArray(v)) return v.every(sorted)
      if (v && typeof v === 'object') {
        const k = Object.keys(v)
        return k.join('\u0000') === [...k].sort().join('\u0000') && k.every((x) => sorted(v[x]))
      }
      return true
    }
    assert.ok(sorted(json), 'keys are not sorted')
    // Same data, same bytes.
    assert.equal(wrenKnowledge(siteData), wrenKnowledge(siteData))
  })

  test('publicFacts strips internal keys and nulls and sorts keys, without touching arrays order', () => {
    const input = { z: 1, photo: 'p', a: { sortMinutes: 5, b: null, a: [3, null, { outletId: 'x', y: 2, link: {}, nav: [] }] }, periodNote: 'n' }
    assert.equal(JSON.stringify(publicFacts(input)), '{"a":{"a":[3,{"y":2}]},"z":1}')
  })

  test('the connected build warns when a connected-only script sits in the public assets', () => {
    const assets = path.join(tmp, 'assets-with-wren')
    fs.cpSync(path.join(SITE, 'assets'), path.join(assets, 'assets'), { recursive: true })
    fs.writeFileSync(path.join(assets, 'assets/js/wren-ai.js'), '// misplaced\n')
    const r = build(['--target=connected', `--assets=${assets}`, `--out=${path.join(tmp, 'connected-misplaced')}`])
    assert.match(r.out, /connected-only script in the public site/)
  })

  test('an unknown target is refused', () => {
    const r = build(['--target=staging', `--out=${path.join(tmp, 'never')}`])
    assert.equal(r.status, 2)
    assert.match(r.out, /--target must be one of public, connected/)
  })
})
