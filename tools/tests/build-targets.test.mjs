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
import { dataForTarget } from '../../src/lib/demo-notice.mjs'
import { WREN_ENDPOINT } from '../../src/layout.mjs'
import { REDIRECTS } from '../../src/lib/redirect.mjs'
import { connectedConcierge, EDITS, PRIVACY_NOTE } from '../../src/lib/connected-concierge.mjs'

/** The HTML with each <script>…</script> element cut out (any case), for text checks on our own built pages. Not a sanitizer. */
function withoutScripts(html) {
  const lower = html.toLowerCase()
  let out = ''
  let i = 0
  for (;;) {
    const start = lower.indexOf('<script', i)
    if (start < 0) return out + html.slice(i)
    out += html.slice(i, start)
    const end = lower.indexOf('</script', start)
    if (end < 0) return out
    const close = lower.indexOf('>', end)
    i = close < 0 ? html.length : close + 1
  }
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BUILD = path.join(ROOT, 'tools/build.mjs')
const SITE = path.join(ROOT, 'site')
// The one wording for a request saved while signed out (signedOutNote in src/lib/helpers.mjs); My stays says "this page" instead of linking to itself.
const signedOut = (where, details) => new RegExp('A request you save while signed out is not sent until you send it\\. Within 24 hours of saving it, use the “Sign in” link on the request, which sends it once you are signed in, or sign in first and choose “Send now” ' + where + '\\. After that, this site cannot send it: copy its details ' + details + 'and contact the front desk\\.')
const SIGNED_OUT = signedOut('in <a href="my-stays\\.html">My stays</a>', 'in My stays ')
const SIGNED_OUT_HERE = signedOut('on this page', '')
let tmp

before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-targets-')) })
after(() => { fs.rmSync(tmp, { recursive: true, force: true }) })

/** Runs the build; returns { status, out }. */
function build(args) {
  const r = spawnSync(process.execPath, [BUILD, ...args], { encoding: 'utf8', env: { ...process.env, DISABLE_TELEMETRY: '1', DO_NOT_TRACK: '1' } })
  return { status: r.status, out: r.stdout + r.stderr }
}
const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8')
// The redirect pages (src/lib/redirect.mjs) are not pages: no notice, no Wren script. Their own rules are in redirect.test.mjs.
const REDIRECT_FILES = new Set(REDIRECTS.map((r) => `${r.from}.html`))
const listHtml = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.html') && !REDIRECT_FILES.has(f))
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
    assert.match(reserve, /<a class="button button--primary" href="\/help\/my-tickets\/new" data-reserve-if-saved>Send request to the Haven<\/a>/)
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
    assert.match(html, /First use <strong>Copy request details<\/strong>\. Then sign in with your Haven guest login and paste the details, with your reference, into the request; the link does not carry them\./)
    assert.match(html, /data-testid="reference"/)
  })

  test('both links to the request form say which type to choose, and the public site never does', () => {
    for (const f of ['reserve.html', 'contact.html']) {
      assert.match(read(out, f), /In the form, choose Booking as the type\./, f)
      assert.doesNotMatch(read(SITE, f), /choose Booking as the type/, f)
    }
  })

  test('every page of both builds carries the demonstration notice, in its own words, and no reply promise', () => {
    const call = `For real enquiries, call <a href="${siteData.contact.phoneHref}">${siteData.contact.phone}</a>.</p>`
    const notice = (middle) => `<p class="demo-notice" data-demo-notice>Azure Haven is a demonstration site. ${middle}${call}`
    const texts = { public: notice('Requests are not monitored. '), connected: notice('') }
    for (const [target, dir] of [['public', SITE], ['connected', out]]) {
      for (const f of listHtml(dir)) {
        const html = read(dir, f)
        const early = ['contact.html', 'reserve.html'].includes(f) // also near the top, before any details are asked for
        assert.equal(html.split(texts[target]).length - 1, early ? 2 : 1, `${target} ${f}`)
        assert.ok(html.lastIndexOf('data-demo-notice') > html.indexOf('<footer class="site-footer"'), `${target} ${f}: not in the footer`)
        if (early) assert.ok(html.indexOf('data-demo-notice') < html.indexOf('<form'), `${target} ${f}: after the form`)
        assert.doesNotMatch(html, /same day|same-day/i, `${target} ${f}: reply promise`)
        if (target === 'connected') assert.doesNotMatch(html, /Requests are not monitored/, f)
        // every printed address is marked as an example
        const text = withoutScripts(html).split('<').map((s, i) => (i === 0 ? s : s.slice(s.indexOf('>') + 1))).join('') // the text between tags
        for (const after of text.split(/@azurehaven\.example/).slice(1)) assert.match(after, /^ \(example address\)|^ is an example address/, `${target} ${f}: an unmarked address`)
      }
    }
  })

  test('the policies say where a raised request is held and that Ask Wren uses an AI service; the public ones say neither', () => {
    const con = withoutScripts(read(out, 'policies.html'))
    const pub = withoutScripts(read(SITE, 'policies.html'))
    for (const id of ['arrival', 'privacy']) {
      const section = con.slice(con.indexOf(`<section class="policy" id="${id}"`)).split('</section>')[0]
      assert.match(section, /signed in with your Haven guest login/, `#${id}: the guest login`)
      assert.match(section, SIGNED_OUT, `#${id}: signed out`)
      assert.match(section, /in <a href="\/help\/my-tickets">My tickets<\/a>/, `#${id}: My tickets`)
      assert.match(section, /held in the Haven’s guest desk/, `#${id}: held in the guest desk`)
    }
    assert.match(con, /Ask Wren are sent to an AI service, so please do not include personal details\./)
    assert.doesNotMatch(con, /Nothing is sent to us|nothing is sent to us|Nothing is stored on a server/)
    assert.doesNotMatch(pub, /My tickets|guest desk|\bAI\b/)
    assert.match(pub, /Nothing is sent to us\./)
    assert.match(pub, /Nothing is stored on a server/)
  })

  test('the connected policies say who carries a call (LiveKit, Google) and keep the transcript about 30 days; the public policies say none of it', () => {
    const con = withoutScripts(read(out, 'policies.html'))
    const pub = withoutScripts(read(SITE, 'policies.html'))
    assert.match(con, /Calls to the AI receptionist go through LiveKit, which carries the sound, and Google, whose AI listens and answers\. These companies may process and keep call data outside Jamaica, under their own terms\./)
    assert.match(con, /We do not keep a sound recording\. We keep a written transcript of what you and the AI say, with your earlier chat with Wren, for about 30 days\. Managers and the staff who handle your request can read it\./)
    assert.match(con, /If you leave a name and number for a call back, we remove them from your request 30 days after saving, or 7 days after your request is resolved, whichever comes first\. The rest of the request and a record that the call took place are kept longer\./)
    assert.doesNotMatch(pub, /LiveKit|Google|transcript|sound recording|AI receptionist|Calls to the AI|for a call back/)
  })

  test('deleting in My stays: the connected copy says a request already sent stays with the Haven; the public copy is unchanged', () => {
    const note = (dir) => /<p data-role="delete-note">([\s\S]*?)<\/p>/.exec(read(dir, 'my-stays.html'))[1]
    assert.match(note(out), /removes only the copy in this browser/)
    assert.match(note(out), /to change or cancel it, reply on your ticket in <a href="\/help\/my-tickets">My tickets<\/a>\./)
    assert.doesNotMatch(read(out, 'my-stays.html'), /Nothing was sent to the Haven/)
    assert.match(note(SITE), /Nothing was sent to the Haven\. If you have already emailed or phoned the front desk about it, contact them to cancel\./)
  })

  test('the unsaved request screen: both builds say it was not saved; only the connected one says to paste into a ticket', () => {
    for (const dir of [out, SITE]) assert.match(read(dir, 'reserve.html'), /data-reserve-unsaved hidden>\s*<p><strong>We couldn’t save this request in your browser\. Copy the details now\./)
    assert.match(read(out, 'reserve.html'), /data-reserve-if-unsaved hidden>.*paste them into the request; there is no reference to include/)
    assert.doesNotMatch(read(SITE, 'reserve.html'), /paste them into/)
  })

  test('the Haven and FAQ pages are true for the connected build, and the public wording stays', () => {
    assert.match(read(out, 'haven.html'), /when you save it, it also goes to the front desk\. A request you save while signed out is not sent until you send it\./)
    assert.match(read(SITE, 'haven.html'), /nothing is sent to the hotel\.<\/p>/)
    assert.match(read(out, 'faq.html'), /Ask Wren, which answers with AI help from this site’s published information,/)
    assert.match(read(SITE, 'faq.html'), /Ask Wren, which searches the answers on this site,/)
  })

  test('the request copy says it is a request, not a confirmed booking, and names the Haven guest login', () => {
    for (const f of ['reserve.html', 'my-stays.html', 'contact.html']) {
      const html = read(out, f)
      assert.match(html, /not a confirmed booking/, `${f}: missing "not a confirmed booking"`)
      assert.match(html, /Haven guest login/, `${f}: missing "Haven guest login"`)
    }
  })

  test('the reserve copy says saving sends the request (Level 2), and that the saved screen points to the status line', () => {
    const html = read(out, 'reserve.html')
    assert.match(html, /Sent to the Haven when you save while signed in\./)
    assert.match(html, /Saving sends your request to the Haven’s front desk when you are signed in with your Haven guest login\./)
    assert.match(html, /When you save it while signed in with your Haven guest login, it goes to the Haven’s front desk/)
    // The checkbox label and the message shown when it is not ticked make the same conditional promise.
    assert.match(html, /that it is sent to the Haven’s front desk only when I am signed in with my Haven guest login\./)
    assert.match(read(out, 'assets/js/reserve.js'), /that it is sent to the Haven’s front desk only when you are signed in with your Haven guest login\./)
    assert.match(read(out, 'assets/js/reserve-ticket.js'), /If it is not sent then, you can send it from My stays within 24 hours of saving it\./)
    assert.match(html, /<strong>Saved in this browser on this device\.<\/strong> When you are signed in with the same guest login, the status line on this page says what we know about sending it\. A request you save while signed out is not sent until you send it\./)
    assert.match(html, SIGNED_OUT)
    // The block stays on screen after a send and after a sign-out, so it may only speak of how the request was saved.
    assert.doesNotMatch(html, /If you are not signed in[^.]*not sent/)
    assert.doesNotMatch(html, /not yet sent/)
    assert.doesNotMatch(html, /until you raise it in/)
    assert.doesNotMatch(html, /saved only in this browser until you raise it in My tickets/)
  })

  test('no connected page says a request is sent only when the guest raises it by hand; the public pages still say nothing is sent (P-191)', () => {
    for (const f of ['index.html', 'haven.html', 'my-stays.html', 'policies.html']) {
      const html = read(out, f)
      assert.doesNotMatch(html, /until you raise (it|them) in|[Oo]nce (you raise a request|raised)|sent it from <a/, f)
      assert.match(html, /signed in with your Haven guest login/, f)
      assert.match(html, f === 'my-stays.html' ? SIGNED_OUT_HERE : SIGNED_OUT, f)
    }
    // Signing in does not by itself send a request saved earlier (only its own "Sign in" link or "Send now" does), so no page may suggest that it does. The public pages never say any of this.
    for (const f of fs.readdirSync(out).filter((x) => x.endsWith('.html'))) assert.doesNotMatch(read(out, f), /not sent before you sign in/, f)
    for (const f of fs.readdirSync(SITE).filter((x) => x.endsWith('.html'))) assert.doesNotMatch(read(SITE, f), /signed out|Send now/, f)
    // The words follow the button and the time limit in reserve-ticket.js.
    const ticket = read(out, 'assets/js/reserve-ticket.js')
    assert.match(ticket, /'Send now as ' \+ view\.user/)
    assert.match(ticket, /s\.textContent = 'Sign in'/)
    assert.match(ticket, /UNOWNED_SEND_MS = 24 \* 60 \* 60 \* 1000/)
    assert.match(read(out, 'my-stays.html'), /id="my-stays"[^>]* data-delivery="hub"/)
    assert.doesNotMatch(read(SITE, 'my-stays.html'), /data-delivery/)
    assert.match(read(SITE, 'index.html'), /nothing is sent to the hotel until you write to us\./)
    assert.match(read(SITE, 'my-stays.html'), /kept in this browser only\. There is no account, and nothing has been sent to the hotel\./)
  })

  test('the connected pages say what is sent, not that three details are all we ask (P-191)', () => {
    // Everything a visitor sees comes before the page data block, the last element of the body (events.html has none).
    const visible = (f) => read(out, f).split('id="ah-data"')[0]
    for (const f of fs.readdirSync(out).filter((n) => n.endsWith('.html'))) assert.doesNotMatch(visible(f), /and nothing more/, f)
    for (const f of ['index.html', 'haven.html', 'policies.html', 'reserve.html']) assert.match(visible(f), /\bnote\b/, f)
    assert.match(read(out, 'policies.html'), /What is sent to us is those details, your request \(.*?\) and your note if you write one\./)
    assert.match(read(SITE, 'policies.html'), /and nothing more\./)
    assert.match(read(out, 'my-stays.html'), /When you are signed in with the same guest login, this page says what we know about sending; <a href="\/help\/my-tickets">My tickets<\/a> is the sure place to check\./)
  })

  test('a saved request says "only" in this browser on the public site alone, in My stays, the email and the copy (P-191)', () => {
    for (const dir of [out, SITE]) {
      const stays = read(dir, 'assets/js/my-stays.js')
      assert.match(stays, /var hub = root\.getAttribute\('data-delivery'\) === 'hub'/)
      assert.match(stays, /hub \? ' \(saved in this browser\)' : ' \(this browser only\)'\) : hub \? 'Saved in this browser' : 'This browser only'/)
      assert.match(stays, /hub \? '\. Requested, saved in this browser\.' : '\. Requested, saved in this browser only\.'/)
      assert.match(stays, /B\.requestMailto\(rec, email, hub\)/)
      const reserve = read(dir, 'assets/js/reserve.js')
      assert.match(reserve, /booking\.requestText\(rec, root\.getAttribute\('data-delivery'\) === 'hub'\)/)
      // The public text on both sites: on the connected one reserve-ticket.js hides, then rewrites or removes this link.
      assert.match(reserve, /ui\.saved\)\.href = booking\.requestMailto\(rec, contact\.email\)\n/)
    }
    assert.match(read(out, 'assets/js/reserve-ticket.js'), /AH\.booking\.requestMailto\(rec, email, true\)/)
    assert.match(read(out, 'reserve.html'), /<div class="reserve" data-reserve data-delivery="hub">/)
    assert.match(read(SITE, 'reserve.html'), /<div class="reserve" data-reserve data-delivery="local">/)
  })

  test('the connected 404 has no relative href or src (a nested missing path keeps its links), and keeps its CSP and Wren meta', () => {
    const con = read(out, '404.html')
    const relative = [...con.matchAll(/\b(?:href|src)="([^"]*)"/g)].map((m) => m[1]).filter((u) => !/^([#/?]|[a-z][a-z0-9+.-]*:)/i.test(u))
    assert.deepEqual(relative, [])
    assert.match(con, /href="\/azure-haven\/index\.html"/)
    assert.match(con, /<meta http-equiv="Content-Security-Policy" content="/)
    assert.match(con, WREN_META)
  })

  test('the public 404 is unchanged: relative links, no CSP and no Wren meta', () => {
    const pub = read(SITE, '404.html')
    assert.match(pub, /href="index\.html"/)
    assert.doesNotMatch(pub, /\/azure-haven\//)
    assert.doesNotMatch(pub, /Content-Security-Policy|wren-endpoint/)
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
      const js = `${f === '404.html' ? '/azure-haven/' : ''}assets/js/` // the connected 404's links are root-relative
      const srcs = [...html.matchAll(/<script src="([^"]+)"( defer)?><\/script>/g)]
      const names = srcs.map((m) => m[1])
      assert.equal(names.filter((n) => n === `${js}wren-ai.js`).length, 1, `${f}: wren-ai.js not loaded once`)
      assert.ok(names.indexOf(`${js}wren-ai.js`) > names.indexOf(`${js}concierge.js`), `${f}: wren-ai.js before concierge.js`)
      assert.ok(names.includes(`${js}concierge.js`), `${f}: no concierge.js`)
      assert.ok(srcs.find((m) => m[1] === `${js}wren-ai.js`)[2], `${f}: wren-ai.js is not deferred`)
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

  test('what a request asks for and sends: Wren\'s knowledge, the hidden page data and the pages say the same (P-191)', () => {
    const knowledge = JSON.parse(read(out, WREN_KNOWLEDGE_FILE))
    const { body, requestFields } = knowledge.policies.reservation
    const plain = (f) => read(out, f).split('id="ah-data"')[0].replace(/\s+/g, ' ')
    // The sentence Wren can quote is the one the pages show, the privacy text on the policies page included.
    for (const f of ['policies.html', 'index.html', 'haven.html']) assert.ok(plain(f).includes(body), `${f} does not say: ${body}`)
    assert.match(body, /with your request and a note/)
    assert.ok(plain('policies.html').includes(`The request asks for ${requestFields[0].toLowerCase()}, ${requestFields[1].toLowerCase()} and ${requestFields[2].toLowerCase()}. What is sent to us is`))
    // Every fact in the file about asking, sending, saving, signing in or privacy is known here: a new one must be checked against the pages.
    const strings = []
    const walk = (v) => { if (typeof v === 'string') strings.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk) }
    walk(knowledge)
    const events = knowledge.faq.items.find((i) => i.id === 'events-and-weddings').answer
    assert.deepEqual(strings.filter((s) => /\b(we ask|nothing more|sen[dt]|sav(e|ed|ing)|browser|priva(cy|te data)|personal|sign(ed)? in|log ?in|account|ticket|stor(e|ed|age))\b/i.test(s) && !/^Save \d+%$/.test(s)).sort(), [body, events].sort()) // "Save 15%" is a price
    assert.match(events, /phone the front desk on .* and we will send it to you/) // the events pack, not a guest's data
    // The data inlined for the scripts carries the same facts on every connected page, and the public build keeps its own sentence.
    for (const f of listHtml(out)) {
      assert.doesNotMatch(read(out, f), /and nothing more/, f)
      const m = /id="ah-data">([^<]*)</.exec(read(out, f))
      if (m) assert.equal(JSON.parse(m[1]).policies.reservation.body, body, f)
    }
    assert.match(read(SITE, 'policies.html'), /"body":"We ask for a name, an email and a phone number, and nothing more\."/)
  })

  test('wren-knowledge.json: the public facts from site-data, sorted, pretty-printed, with generatedFrom', () => {
    const file = path.join(out, WREN_KNOWLEDGE_FILE)
    assert.equal(WREN_KNOWLEDGE_FILE, 'assets/data/wren-knowledge.json')
    const text = fs.readFileSync(file, 'utf8')
    assert.equal(text, wrenKnowledge(dataForTarget(siteData, 'connected')), 'the file is not what wrenKnowledge(site-data) gives')
    assert.equal(text, `${JSON.stringify(JSON.parse(text), null, 2)}\n`, 'not pretty-printed with two spaces')
    const json = JSON.parse(text)
    assert.equal(json.generatedFrom, 'content/site-data.mjs')
    // The facts the pages show are there.
    assert.equal(json.brand.name, siteData.brand.name)
    assert.equal(json.demoNotice, `Azure Haven is a demonstration site. For real enquiries, call ${siteData.contact.phone}.`)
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
