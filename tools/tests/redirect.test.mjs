// Static redirect pages (src/lib/redirect.mjs): /events.html goes to contact.html#events in both targets.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { REDIRECTS, redirectPage } from '../../src/lib/redirect.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

test('events redirects to the events section of the contact page', () => {
  const r = REDIRECTS.find((x) => x.from === 'events')
  assert.ok(r, 'no redirect from events')
  assert.equal(r.to, 'contact.html#events')
  assert.ok(fs.existsSync(path.join(root, 'site/contact.html')), 'the target page is not built')
  assert.match(fs.readFileSync(path.join(root, 'site/contact.html'), 'utf8'), /id="events"/, 'the target has no #events id')
})

test('the public redirect page has a meta refresh, a canonical link to the target and no Wren endpoint', () => {
  const html = redirectPage({ to: 'contact.html#events', label: 'Events', connected: false })
  assert.match(html, /<meta http-equiv="refresh" content="0; url=contact\.html#events">/)
  assert.match(html, /<link rel="canonical" href="contact\.html#events">/)
  assert.match(html, /<a href="contact\.html#events">/)
  assert.doesNotMatch(html, /wren-endpoint/)
  assert.doesNotMatch(html, /\/help\/|fetch\(|https?:\/\//)
})

test('the connected redirect page carries exactly one Wren endpoint meta, as every connected page must', () => {
  const html = redirectPage({ to: 'contact.html#events', label: 'Events', connected: true })
  assert.equal((html.match(/<meta name="wren-endpoint"/g) || []).length, 1)
  assert.match(html, /<meta name="wren-endpoint" content="\/azure-haven\/api\/wren">/)
  assert.match(html, /<meta http-equiv="refresh" content="0; url=contact\.html#events">/)
})

test('a redirect to an absolute or script URL is refused', () => {
  assert.throws(() => redirectPage({ to: 'https://x.example/', label: 'x' }))
  assert.throws(() => redirectPage({ to: 'javascript:alert(1)', label: 'x' }))
  assert.throws(() => redirectPage({ to: '', label: 'x' }))
})

test('the built public and connected folders hold events.html as a redirect', () => {
  for (const dir of ['site', 'dist-connected']) {
    const file = path.join(root, dir, 'events.html')
    if (!fs.existsSync(file)) continue // a target that has not been built in this checkout
    const html = fs.readFileSync(file, 'utf8')
    assert.match(html, /url=contact\.html#events/, `${dir}/events.html does not redirect`)
  }
})
