// The build guard (tools/qa/guard.mjs): its patterns, its comment-aware fetch( check, and its folder scan.
// Run: node --test tools/tests/guard.test.mjs
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { IPV4, PORT_809, HUB_PATH, FETCH_CALL, stripJsComments, scanTree } from '../qa/guard.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const GUARD = path.join(ROOT, 'tools/qa/guard.mjs')
let tmp

before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-guard-')) })
after(() => { fs.rmSync(tmp, { recursive: true, force: true }) })

describe('IPv4 pattern: the Hub address is caught, ordinary numbers are not', () => {
  test('catches the Hub address in a URL', () => {
    assert.ok(IPV4.test('http://100.100.156.33:8091/azure-haven/'))
    assert.ok(IPV4.test('100.100.156.33'))
  })
  test('catches any dotted quad that starts with 100.', () => {
    assert.ok(IPV4.test('address 100.0.0.1 here'))
  })
  test('does not catch "100.5px" (a CSS length) or "version 100." (prose)', () => {
    assert.equal(IPV4.test('width: 100.5px'), false)
    assert.equal(IPV4.test('version 100.'), false)
  })
  test('does not catch an SVG path coordinate such as 100.2 or 100.25 14.5', () => {
    assert.equal(IPV4.test('L100.2 14.5'), false)
    assert.equal(IPV4.test('M100.25 14.5Z'), false)
  })
  test('does not catch a longer number that merely ends in 100', () => {
    assert.equal(IPV4.test('1100.1.1.1'), false)
  })
})

describe('port pattern: :809x is caught, other ports are not', () => {
  test('catches :8091 and :8090', () => {
    assert.ok(PORT_809.test('http://host:8091/x'))
    assert.ok(PORT_809.test('host:8090'))
  })
  test('does not catch :8080, :80 or 809 without a colon', () => {
    assert.equal(PORT_809.test('host:8080'), false)
    assert.equal(PORT_809.test('host:80'), false)
    assert.equal(PORT_809.test('809 apps'), false)
  })
})

describe('Hub path pattern', () => {
  test('catches /help/ but not /helpdesk or the word help', () => {
    assert.ok(HUB_PATH.test('href="/help/my-tickets"'))
    assert.equal(HUB_PATH.test('/helpdesk'), false)
    assert.equal(HUB_PATH.test('need help with the form'), false)
  })
})

describe('stripJsComments: fetch( in a comment does not count, in code it does', () => {
  test('a line comment and a block comment are blanked', () => {
    const src = '// No fetch(), no network\n/* fetch(url) */\nvar a = 1'
    assert.equal(FETCH_CALL.test(stripJsComments(src)), false)
  })
  test('a fetch( in code is still found', () => {
    assert.ok(FETCH_CALL.test(stripJsComments('var r = fetch(url)')))
  })
  test('a // inside a string does not hide the code after it', () => {
    const src = 'var u = "https://example.test/a"; fetch(u)'
    assert.ok(FETCH_CALL.test(stripJsComments(src)))
  })
  test('line numbers are kept (comments become spaces, line breaks stay)', () => {
    const src = '/* one\ntwo */\nfetch(x)'
    assert.equal(stripJsComments(src).split('\n').length, src.split('\n').length)
  })
})

describe('scanTree on fixture folders', () => {
  const dir = (name, files) => {
    const d = path.join(tmp, name)
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(d, file)), { recursive: true })
      fs.writeFileSync(path.join(d, file), text)
    }
    return d
  }

  test('a clean public folder has no problems; a fetch( in a comment is allowed', () => {
    const d = dir('public-clean', {
      'index.html': '<a href="index.html">Home</a>',
      'assets/js/a.js': '// No fetch(), no network\nfunction a() {}',
    })
    assert.deepEqual(scanTree(d, 'public').problems, [])
  })

  test('public: a /help/ link, a Hub address and a fetch( in code are each reported', () => {
    const d = dir('public-bad', {
      'reserve.html': '<a href="/help/my-tickets/new">x</a> http://100.100.156.33:8091/',
      'assets/js/b.js': 'function b(u) { return fetch(u) }',
    })
    const rules = scanTree(d, 'public').problems.map((p) => p.rule).sort()
    assert.deepEqual(rules, ['no /help/ link in the public site', 'no 100.x.x.x IPv4 address', 'no :809x port', 'no fetch( in a script'])
  })

  test('connected: /help/ links are allowed; an IPv4 address or :809x port is not', () => {
    const ok = dir('connected-ok', { 'contact.html': '<a href="/help/my-tickets/new">Raise a request</a>' })
    assert.deepEqual(scanTree(ok, 'connected').problems, [])
    const bad = dir('connected-bad', { 'contact.html': 'http://100.100.156.33:8091/azure-haven/' })
    const rules = scanTree(bad, 'connected').problems.map((p) => p.rule).sort()
    assert.deepEqual(rules, ['no 100.x.x.x IPv4 address', 'no :809x port'])
  })

  test('connected: fetch( and XMLHttpRequest are reported in scripts and pages', () => {
    const d = dir('connected-net', {
      'assets/js/n.js': 'x(fetch("/a"))',
      'reserve.html': '<script>new XMLHttpRequest()</script>',
    })
    const rules = scanTree(d, 'connected').problems.map((p) => p.rule).sort()
    assert.deepEqual(rules, ['no XMLHttpRequest in a script or page', 'no fetch( in a script or page'])
  })

  test('the report gives the file and line of each problem', () => {
    const d = dir('lines', { 'a.html': 'line one\nline two\n<a href="/help/x">x</a>' })
    const [p] = scanTree(d, 'public').problems
    assert.equal(p.file, 'a.html')
    assert.equal(p.line, 3)
  })
})

describe('the command line', () => {
  test('the committed public site passes the public guard', () => {
    const r = spawnSync(process.execPath, [GUARD, 'public', path.join(ROOT, 'site')], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stdout + r.stderr)
  })

  test('a bad folder exits 1 and names the problem', () => {
    const d = path.join(tmp, 'cli-bad')
    fs.mkdirSync(d, { recursive: true })
    fs.writeFileSync(path.join(d, 'x.html'), '<a href="/help/my-tickets">x</a>')
    const r = spawnSync(process.execPath, [GUARD, 'public', d], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stdout, /no \/help\/ link in the public site/)
  })

  test('an unknown target or a missing folder exits 2', () => {
    assert.equal(spawnSync(process.execPath, [GUARD, 'nope', tmp], { encoding: 'utf8' }).status, 2)
    assert.equal(spawnSync(process.execPath, [GUARD, 'public', path.join(tmp, 'missing')], { encoding: 'utf8' }).status, 2)
  })
})
