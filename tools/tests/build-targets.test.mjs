// The two build targets. Public: no /help/ link, no fetch(, and the build reproduces the committed site/ byte for byte.
// Connected: the three Hub links, the request copy, the final-step form, the asset copy, and the guard.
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

  test('an unknown target is refused', () => {
    const r = build(['--target=staging', `--out=${path.join(tmp, 'never')}`])
    assert.equal(r.status, 2)
    assert.match(r.out, /--target must be one of public, connected/)
  })
})
