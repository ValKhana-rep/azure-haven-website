// The build guard (tools/qa/guard.mjs): its patterns, its comment-aware fetch( check, and its folder scan.
// Run: node --test tools/tests/guard.test.mjs
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  IPV4, PORT_809, HUB_PATH, FETCH_CALL, ANY_IPV4, stripJsComments, scanTree, wrenEndpointMetas, checkWrenKnowledge,
} from '../qa/guard.mjs'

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

describe('Wren helpers', () => {
  test('wrenEndpointMetas finds the meta in any attribute order and quoting, with its line', () => {
    const page = '<head>\n<meta charset="utf-8">\n<meta content=/azure-haven/api/wren name=wren-endpoint>\n</head>'
    assert.deepEqual(wrenEndpointMetas(page), [{ line: 3, content: '/azure-haven/api/wren' }])
    assert.deepEqual(wrenEndpointMetas('<meta name="wren-endpoint">'), [{ line: 1, content: null }])
    assert.deepEqual(wrenEndpointMetas('<meta name="description" content="x"><meta data-name="wren-endpoint">'), [])
  })
  test('checkWrenKnowledge passes clean JSON and reports broken JSON', () => {
    assert.deepEqual(checkWrenKnowledge('{"facts": [{"title": "Spa", "href": "spa.html"}]}'), [])
    assert.equal(checkWrenKnowledge('not json').length, 1)
  })
  test('ANY_IPV4 catches any dotted quad but not a version-like triple or out-of-range octets', () => {
    assert.ok(ANY_IPV4.test('10.0.0.1'))
    assert.ok(ANY_IPV4.test('100.100.156.33'))
    assert.equal(ANY_IPV4.test('v1.2.3'), false)
    assert.equal(ANY_IPV4.test('999.1.1.1'), false)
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
  // A connected folder must hold wren-ai.js, wren-knowledge.json, reserve-ticket.js, the call panel's files and _headers,
  // and each page one wren-endpoint meta and one CSP meta (for a full page): the smallest complete build, so each test
  // below adds only the problem it is about. A null file is left out.
  const META = '<meta name="wren-endpoint" content="/azure-haven/api/wren"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'">'
  const connected = (name, files) => dir(name, Object.fromEntries(Object.entries({
    'assets/js/wren-ai.js': 'fetch("/azure-haven/api/wren")',
    'assets/data/wren-knowledge.json': '{"facts": []}',
    'assets/js/reserve-ticket.js': 'function ticket() {}',
    'assets/js/wren-call.js': '// call panel',
    'assets/js/vendor/acc-call-core.js': '// core',
    'assets/js/vendor/livekit-client.umd.js': '// sdk',
    '_headers': '/*\n  Content-Security-Policy: default-src \'self\'\n',
    ...files,
  }).filter(([, text]) => text !== null)))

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
    const ok = connected('connected-ok', { 'contact.html': `${META}<a href="/help/my-tickets/new">Raise a request</a>` })
    assert.deepEqual(scanTree(ok, 'connected').problems, [])
    const bad = connected('connected-bad', { 'contact.html': `${META}http://100.100.156.33:8091/azure-haven/` })
    const rules = scanTree(bad, 'connected').problems.map((p) => p.rule).sort()
    assert.deepEqual(rules, ['no 100.x.x.x IPv4 address', 'no :809x port'])
  })

  test('connected: fetch( and XMLHttpRequest are reported in scripts and pages', () => {
    const d = connected('connected-net', {
      'assets/js/n.js': 'x(fetch("/a"))',
      'reserve.html': `${META}<script>new XMLHttpRequest()</script>`,
    })
    const rules = scanTree(d, 'connected').problems.map((p) => p.rule).sort()
    assert.deepEqual(rules, ['no XMLHttpRequest in a script or page', 'no fetch( in a script or page'])
  })

  test('public: wren-ai.js, wren-knowledge.json and a wren-endpoint meta are each reported', () => {
    const d = dir('public-wren', {
      'index.html': '<head>\n<meta name="wren-endpoint" content="/azure-haven/api/wren">\n</head>',
      'assets/js/wren-ai.js': 'export const ask = () => null',
      'assets/data/wren-knowledge.json': '{"facts": []}',
    })
    const problems = scanTree(d, 'public').problems
    assert.deepEqual(problems.map((p) => p.rule).sort(), [
      'no wren-ai.js in the public site',
      'no wren-endpoint meta in the public site',
      'no wren-knowledge.json in the public site',
    ])
    assert.equal(problems.find((p) => p.file === 'index.html').line, 2)
  })

  test('public: other metas and similarly named files are not Wren problems', () => {
    const d = dir('public-wren-ok', {
      'index.html': '<meta name="description" content="wren-endpoint">',
      'assets/js/concierge.js': '// wren-ai.js lives only in the connected build\nfunction a() {}',
      'assets/data/facts.json': '{}',
    })
    assert.deepEqual(scanTree(d, 'public').problems, [])
  })

  test('connected: fetch( is allowed in assets/js/wren-ai.js only', () => {
    const ok = connected('connected-wren-ai', {
      'assets/js/wren-ai.js': 'fetch("/azure-haven/api/wren", { method: "POST", credentials: "omit" })',
      'assets/js/concierge.js': '// no fetch( here\nfunction a() {}',
    })
    assert.deepEqual(scanTree(ok, 'connected').problems, [])
    const bad = connected('connected-wren-other', {
      'assets/js/wren-ai.js': 'fetch("/azure-haven/api/wren")',
      'assets/js/concierge.js': 'fetch("/azure-haven/api/wren")',
      'assets/js/other/wren-ai.js': 'fetch("/x")',
      'wren-ai.js': 'fetch("/x")',
    })
    const files = scanTree(bad, 'connected').problems.map((p) => `${p.file} ${p.rule}`).sort()
    assert.deepEqual(files, [
      'assets/js/concierge.js no fetch( in a script or page',
      'assets/js/other/wren-ai.js no fetch( in a script or page',
      'wren-ai.js no fetch( in a script or page',
    ])
  })

  test('connected: XMLHttpRequest is still reported in wren-ai.js', () => {
    const d = connected('connected-wren-xhr', { 'assets/js/wren-ai.js': 'new XMLHttpRequest()' })
    assert.deepEqual(scanTree(d, 'connected').problems.map((p) => p.rule), ['no XMLHttpRequest in a script or page'])
  })

  test('connected: a wren-endpoint meta must be exactly /azure-haven/api/wren', () => {
    const ok = connected('connected-meta-ok', {
      'index.html': '<meta name="wren-endpoint" content="/azure-haven/api/wren">',
      'spa.html': "<meta content='/azure-haven/api/wren' name='wren-endpoint' />",
    })
    assert.deepEqual(scanTree(ok, 'connected').problems, [])
    const bad = connected('connected-meta-bad', {
      'a.html': '<meta name="wren-endpoint" content="/azure-haven/api/wren/">',
      'b.html': '<meta name="wren-endpoint" content="https://hub.example/azure-haven/api/wren">',
      'c.html': '<meta name="wren-endpoint">',
      'd.html': '<META NAME="Wren-Endpoint" CONTENT="/api/wren">',
      'e.html': '<meta name="wren-endpoint" content=" /azure-haven/api/wren">',
    })
    const problems = scanTree(bad, 'connected').problems
    assert.deepEqual(problems.map((p) => p.file).sort(), ['a.html', 'b.html', 'c.html', 'd.html', 'e.html'])
    for (const p of problems) assert.equal(p.rule, 'wren-endpoint meta content must be "/azure-haven/api/wren"')
  })

  test('connected: wren-ai.js must exist', () => {
    const d = connected('connected-no-wren-ai', { 'index.html': META, 'assets/js/wren-ai.js': null })
    assert.deepEqual(scanTree(d, 'connected').problems,
      [{ file: 'assets/js/wren-ai.js', line: 1, rule: 'wren-ai.js must exist in the connected build', match: 'missing' }])
  })

  test('connected: wren-knowledge.json must exist', () => {
    const d = connected('connected-no-knowledge', { 'index.html': META, 'assets/data/wren-knowledge.json': null })
    assert.deepEqual(scanTree(d, 'connected').problems,
      [{ file: 'assets/data/wren-knowledge.json', line: 1, rule: 'wren-knowledge.json must exist in the connected build', match: 'missing' }])
  })

  test('connected: every page has exactly one wren-endpoint meta: none, two or a commented-out one is reported', () => {
    const d = connected('connected-meta-count', {
      'index.html': `<head>\n${META}\n</head>`,
      'none.html': '<head></head>',
      'two.html': `${META}\n${META}`,
      'comment.html': `<!-- ${META} -->`,
      'sub/none.html': '<head></head>',
    })
    const problems = scanTree(d, 'connected').problems
    for (const p of problems) assert.equal(p.rule, 'every page must have exactly one wren-endpoint meta')
    assert.deepEqual(problems.map((p) => `${p.file}:${p.line} ${p.match}`).sort(),
      ['comment.html:1 found 0', 'none.html:1 found 0', 'sub/none.html:1 found 0', 'two.html:2 found 2'])
  })

  test('connected: a clean wren-knowledge.json passes', () => {
    const d = connected('connected-knowledge-ok', {
      'assets/data/wren-knowledge.json': JSON.stringify({
        facts: [{ title: 'Spa hours', href: 'spa.html', text: 'Open 08:00 to 21:00; width 100.5px; mail hello@azurehaven.example' }],
      }),
    })
    assert.deepEqual(scanTree(d, 'connected').problems, [])
  })

  test('connected: wren-knowledge.json must parse as JSON', () => {
    const d = connected('connected-knowledge-broken', { 'assets/data/wren-knowledge.json': '{"facts": [' })
    assert.deepEqual(scanTree(d, 'connected').problems.map((p) => p.rule), ['wren-knowledge.json must parse as JSON'])
  })

  test('connected: wren-knowledge.json may not hold an IPv4 address, a :809x port or an @example.test address', () => {
    const cases = {
      ip: ['{"a": "see 192.168.1.20"}', 'no IPv4 address in wren-knowledge.json'],
      port: ['{"a": "host:8092/x"}', 'no :809x port in wren-knowledge.json'],
      email: ['{"a": "guest@example.test"}', 'no @example.test address in wren-knowledge.json'],
    }
    for (const [name, [json, rule]] of Object.entries(cases)) {
      const d = connected(`connected-knowledge-${name}`, { 'assets/data/wren-knowledge.json': json })
      const rules = scanTree(d, 'connected').problems.map((p) => p.rule)
      assert.ok(rules.includes(rule), `${name}: ${rules.join(', ')}`)
    }
  })

  test('connected: the knowledge checks apply to assets/data/wren-knowledge.json only', () => {
    const d = connected('connected-knowledge-elsewhere', { 'assets/data/other.json': '{"a": "guest@example.test"' })
    assert.deepEqual(scanTree(d, 'connected').problems, [])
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

  test('connected: a bad wren-endpoint meta exits 1; the right one exits 0', () => {
    const bad = path.join(tmp, 'cli-wren-bad')
    fs.mkdirSync(bad, { recursive: true })
    fs.writeFileSync(path.join(bad, 'x.html'), '<meta name="wren-endpoint" content="/api/wren">')
    const r = spawnSync(process.execPath, [GUARD, 'connected', bad], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stdout, /wren-endpoint meta content must be/)
    const ok = path.join(tmp, 'cli-wren-ok')
    fs.mkdirSync(path.join(ok, 'assets/js'), { recursive: true })
    fs.writeFileSync(path.join(ok, 'x.html'), '<meta name="wren-endpoint" content="/azure-haven/api/wren">')
    fs.writeFileSync(path.join(ok, 'assets/js/wren-ai.js'), 'fetch("/azure-haven/api/wren")')
    fs.mkdirSync(path.join(ok, 'assets/data'), { recursive: true })
    fs.writeFileSync(path.join(ok, 'assets/data/wren-knowledge.json'), '{"facts": []}')
    fs.writeFileSync(path.join(ok, 'assets/js/reserve-ticket.js'), 'function ticket() {}')
    // The call panel's files (S2-4) are required in the connected build too.
    fs.mkdirSync(path.join(ok, 'assets/js/vendor'), { recursive: true })
    for (const f of ['wren-call.js', 'vendor/acc-call-core.js', 'vendor/livekit-client.umd.js']) fs.writeFileSync(path.join(ok, 'assets/js', f), '// call')
    fs.writeFileSync(path.join(ok, '_headers'), '/*\n  Content-Security-Policy: default-src \'self\'\n')
    assert.equal(spawnSync(process.execPath, [GUARD, 'connected', ok], { encoding: 'utf8' }).status, 0)
    fs.rmSync(path.join(ok, 'assets/js/wren-ai.js'))
    const gone = spawnSync(process.execPath, [GUARD, 'connected', ok], { encoding: 'utf8' })
    assert.equal(gone.status, 1)
    assert.match(gone.stdout, /wren-ai\.js must exist in the connected build/)
  })

  test('an unknown target or a missing folder exits 2', () => {
    assert.equal(spawnSync(process.execPath, [GUARD, 'nope', tmp], { encoding: 'utf8' }).status, 2)
    assert.equal(spawnSync(process.execPath, [GUARD, 'public', path.join(tmp, 'missing')], { encoding: 'utf8' }).status, 2)
  })
})

describe('reserve-ticket.js (S3-9): the Level 2 script is connected-only and uses same-origin paths only', () => {
  const put = (name, files) => {
    const d = path.join(tmp, name)
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(d, file)), { recursive: true })
      fs.writeFileSync(path.join(d, file), text)
    }
    return d
  }
  // The smallest complete connected build: each test adds only the problem it is about.
  const CONNECTED_BASE = {
    'x.html': '<meta name="wren-endpoint" content="/azure-haven/api/wren">',
    'assets/js/wren-ai.js': 'fetch("/azure-haven/api/wren")',
    'assets/data/wren-knowledge.json': '{"facts": []}',
    'assets/js/reserve-ticket.js': 'function ticket() {}',
    'assets/js/wren-call.js': '// call panel',
    'assets/js/vendor/acc-call-core.js': '// core',
    'assets/js/vendor/livekit-client.umd.js': '// sdk',
    '_headers': '/*\n  Content-Security-Policy: default-src \'self\'\n',
  }
  const connectedWith = (name, files) => put(name, { ...CONNECTED_BASE, ...files })

  test('public: reserve-ticket.js and a Helpdesk API path are each reported', () => {
    const d = put('rt-public-bad', {
      'index.html': '<p>ok</p>',
      'assets/js/reserve-ticket.js': 'function ticket() {}',
      'assets/js/x.js': 'const u = "/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new"',
    })
    const rules = scanTree(d, 'public').problems.map((p) => p.rule).sort()
    assert.deepEqual(rules, ['no Helpdesk API call in the public site', 'no reserve-ticket.js in the public site'])
  })

  test('connected: reserve-ticket.js may fetch, and may call the same-origin Helpdesk API path', () => {
    const d = connectedWith('rt-connected-ok', {
      'assets/js/reserve-ticket.js': 'const NEW = "/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new"\nfetch(NEW, { method: "POST" })',
    })
    assert.deepEqual(scanTree(d, 'connected').problems, [])
  })

  test('connected: a copy of reserve-ticket.js under another name may not fetch', () => {
    const d = connectedWith('rt-connected-copy', { 'assets/js/other/reserve-ticket.js': 'fetch("/api/method/x")' })
    const files = scanTree(d, 'connected').problems.map((p) => `${p.file} ${p.rule}`)
    assert.deepEqual(files, ['assets/js/other/reserve-ticket.js no fetch( in a script or page'])
  })

  test('connected: an absolute or protocol-relative URL in reserve-ticket.js is reported; a comment is not', () => {
    const d = connectedWith('rt-connected-host', {
      'assets/js/reserve-ticket.js': '// see https://example.org in a comment is fine\nconst a = "https://ticket.example.org/api"\nconst b = \'//host.example/x\'',
    })
    const problems = scanTree(d, 'connected').problems.filter((p) => p.file === 'assets/js/reserve-ticket.js')
    assert.deepEqual(problems.map((p) => p.rule), ['no absolute URL in reserve-ticket.js', 'no absolute URL in reserve-ticket.js'])
    assert.deepEqual(problems.map((p) => p.line), [2, 3])
  })

  test('connected: the build must contain reserve-ticket.js', () => {
    const { 'assets/js/reserve-ticket.js': _drop, ...rest } = CONNECTED_BASE
    const d = put('rt-connected-missing', rest)
    assert.deepEqual(scanTree(d, 'connected').problems.map((p) => `${p.file} ${p.rule}`), [
      'assets/js/reserve-ticket.js reserve-ticket.js must exist in the connected build',
    ])
  })
})
