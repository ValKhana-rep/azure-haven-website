// Unit tests for the pure rules behind tools/qa/layout.mjs. The browser audit is not needed: the rules take computed
// style values as plain strings, the same strings getComputedStyle returns.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseClipRect,
  insetRemainder,
  isVisuallyHiddenStyle,
  isStuckPosition,
  isFixedChrome,
  isOverlapReportable,
  fileFontArtifact,
  withoutFileFontArtifacts,
} from '../qa/layout-rules.mjs'

const plain = { clip: 'auto', clipPath: 'none', overflowX: 'visible', overflowY: 'visible' }
const box = (width, height) => ({ width, height })

test('parseClipRect reads the four edges of a computed rect()', () => {
  assert.deepEqual(parseClipRect('rect(0px, 0px, 0px, 0px)'), { top: 0, right: 0, bottom: 0, left: 0 })
  assert.deepEqual(parseClipRect('rect(0 1px 1px 0)'), { top: 0, right: 1, bottom: 1, left: 0 })
  assert.equal(parseClipRect('auto'), null)
  assert.equal(parseClipRect('rect(auto, auto, auto, auto)'), null)
  assert.equal(parseClipRect(undefined), null)
})

test('insetRemainder follows the CSS shorthand order for inset()', () => {
  // inset(50%) on a 200x100 box leaves nothing
  assert.deepEqual(insetRemainder('inset(50%)', 200, 100), { width: 0, height: 0 })
  // inset(10px 20px) = top/bottom 10px, left/right 20px
  assert.deepEqual(insetRemainder('inset(10px 20px)', 200, 100), { width: 160, height: 80 })
  // inset(1px 2px 3px 4px) = top 1, right 2, bottom 3, left 4
  assert.deepEqual(insetRemainder('inset(1px 2px 3px 4px)', 100, 50), { width: 94, height: 46 })
  // round clause is ignored for the geometry
  assert.deepEqual(insetRemainder('inset(10px round 4px)', 100, 100), { width: 80, height: 80 })
  assert.equal(insetRemainder('none', 100, 100), null)
  assert.equal(insetRemainder('circle(50%)', 100, 100), null)
  assert.equal(insetRemainder('inset(1em)', 100, 100), null)
})

test('the usual sr-only clip pattern is visually hidden', () => {
  const srOnly = { ...plain, clip: 'rect(0px, 0px, 0px, 0px)', overflowX: 'hidden', overflowY: 'hidden' }
  assert.equal(isVisuallyHiddenStyle(srOnly, box(1, 1)), true)
})

test('the clip-path inset(50%) pattern is visually hidden (the site .visually-hidden)', () => {
  const site = { ...plain, clipPath: 'inset(50%)', overflowX: 'hidden', overflowY: 'hidden' }
  assert.equal(isVisuallyHiddenStyle(site, box(1, 1)), true)
  // a 1px-clipped element at full size is still hidden: its clip-path leaves less than 1px
  assert.equal(isVisuallyHiddenStyle({ ...plain, clipPath: 'inset(50%)' }, box(300, 40)), true)
})

test('a clip rect with a 1px edge is hidden even when the box is larger', () => {
  assert.equal(isVisuallyHiddenStyle({ ...plain, clip: 'rect(0px, 1px, 1px, 0px)' }, box(40, 40)), true)
})

test('an overflow-hidden box that is 1px tall or wide is hidden', () => {
  assert.equal(isVisuallyHiddenStyle({ ...plain, overflowX: 'hidden', overflowY: 'hidden' }, box(1, 24)), true)
  assert.equal(isVisuallyHiddenStyle({ ...plain, overflowX: 'hidden', overflowY: 'hidden' }, box(120, 1)), true)
})

test('a 1px-tall box with only overflow-x clipped is not visually hidden (the clipped axis is the wide one)', () => {
  const xOnly = { ...plain, overflowX: 'hidden' }
  assert.equal(isVisuallyHiddenStyle(xOnly, box(120, 1)), false)
  // the same with only overflow-y clipped: the clipped axis is the 1px one, so it is hidden
  assert.equal(isVisuallyHiddenStyle({ ...plain, overflowY: 'hidden' }, box(120, 1)), true)
})

test('a 1px-wide box with only overflow-x clipped is hidden, and only overflow-y clipped is not', () => {
  assert.equal(isVisuallyHiddenStyle({ ...plain, overflowX: 'hidden' }, box(1, 24)), true)
  assert.equal(isVisuallyHiddenStyle({ ...plain, overflowY: 'hidden' }, box(1, 24)), false)
})

test('a 1px-tall box with both axes clipped is visually hidden', () => {
  const both = { ...plain, overflowX: 'hidden', overflowY: 'hidden' }
  assert.equal(isVisuallyHiddenStyle(both, box(120, 1)), true)
  assert.equal(isVisuallyHiddenStyle({ ...plain, overflowX: 'clip', overflowY: 'clip' }, box(120, 1)), true)
})

test('ordinary visible text is not visually hidden', () => {
  assert.equal(isVisuallyHiddenStyle(plain, box(300, 22)), false)
  // a clip-path that leaves the element mostly visible
  assert.equal(isVisuallyHiddenStyle({ ...plain, clipPath: 'inset(10%)' }, box(300, 22)), false)
  // overflow hidden on a normal-sized box (a card, a truncated line) is still visible
  assert.equal(isVisuallyHiddenStyle({ ...plain, overflowX: 'hidden', overflowY: 'hidden' }, box(200, 24)), false)
  // a wide clip rect does not hide anything
  assert.equal(isVisuallyHiddenStyle({ ...plain, clip: 'rect(0px, 200px, 40px, 0px)' }, box(200, 40)), false)
})

test('fixed and sticky are chrome, static, relative and absolute are not', () => {
  assert.equal(isStuckPosition('fixed'), true)
  assert.equal(isStuckPosition('sticky'), true)
  for (const p of ['static', 'relative', 'absolute']) assert.equal(isStuckPosition(p), false, p)
})

test('an element is chrome when it or any ancestor is fixed or sticky', () => {
  // the reserve-bar link: a.reserve-bar__link (static) inside nav.reserve-bar (fixed) inside body
  assert.equal(isFixedChrome(['static', 'fixed', 'static', 'static']), true)
  // a header title inside a sticky header
  assert.equal(isFixedChrome(['static', 'static', 'sticky', 'static']), true)
  // ordinary page copy
  assert.equal(isFixedChrome(['static', 'relative', 'static', 'static']), false)
  assert.equal(isFixedChrome([]), false)
})

test('chrome over page content is not reported; chrome over chrome is; content over content is', () => {
  const chrome = true
  const content = false
  // the phone Reserve bar drawn over scrolled text
  assert.equal(isOverlapReportable(content, chrome), false)
  assert.equal(isOverlapReportable(chrome, content), false)
  // the Ask Wren launcher covering the Menu button: two chrome items
  assert.equal(isOverlapReportable(chrome, chrome), true)
  // two ordinary text boxes drawn over one another
  assert.equal(isOverlapReportable(content, content), true)
})

test('fileFontArtifact recognises the three traces of a .woff2 refused on file://, and nothing else', () => {
  const page = 'file:///C:/site/faq.html'
  const font = 'file:///C:/site/assets/fonts/Spectral-300.woff2'
  const cors = (u) => `Access to font at '${u}' from origin 'null' has been blocked by CORS policy: Cross origin requests are only supported for protocol schemes: http, https.`
  const failed = 'Failed to load resource: net::ERR_FAILED'
  assert.equal(fileFontArtifact(page, { kind: 'console', text: cors(font), url: page }), font)
  assert.equal(fileFontArtifact(page, { kind: 'console', text: failed, url: font }), font)
  assert.equal(fileFontArtifact(page, { kind: 'request', text: 'net::ERR_FAILED', url: font }), font)
  // a page that is not on file://
  for (const e of [{ kind: 'console', text: cors(font) }, { kind: 'console', text: failed, url: font }, { kind: 'request', text: 'net::ERR_FAILED', url: font }]) {
    assert.equal(fileFontArtifact('https://example.com/faq.html', e), null)
  }
  // other files, other hosts, other errors
  const others = [
    { kind: 'console', text: failed, url: 'file:///C:/site/assets/js/chrome.js' },
    { kind: 'console', text: failed },
    { kind: 'console', text: 'Failed to load resource: net::ERR_FILE_NOT_FOUND', url: font },
    { kind: 'console', text: cors('https://example.com/a.woff2'), url: page },
    { kind: 'console', text: "Access to script at 'file:///C:/site/a.js' from origin 'null' has been blocked by CORS policy: x", url: page },
    { kind: 'console', text: 'Uncaught TypeError: x is not a function', url: font },
    { kind: 'request', text: 'net::ERR_FAILED', url: 'file:///C:/site/assets/img/a.webp' },
    { kind: 'request', text: 'net::ERR_FAILED', url: 'https://example.com/a.woff2' },
    { kind: 'request', text: 'net::ERR_FILE_NOT_FOUND', url: font },
  ]
  for (const e of others) assert.equal(fileFontArtifact(page, e), null, JSON.stringify(e))
})

test('withoutFileFontArtifacts drops a generic ERR_FAILED only beside the CORS line for the same font', () => {
  const page = 'file:///C:/site/faq.html'
  const a = 'file:///C:/site/assets/fonts/a.woff2'
  const b = 'file:///C:/site/assets/fonts/b.woff2'
  const cors = (u) => ({ kind: 'console', text: `Access to font at '${u}' from origin 'null' has been blocked by CORS policy: x`, url: page })
  const generic = (u) => [{ kind: 'request', text: 'net::ERR_FAILED', url: u }, { kind: 'console', text: 'Failed to load resource: net::ERR_FAILED', url: u }]
  const yes = () => true
  assert.deepEqual(withoutFileFontArtifacts(page, [cors(a), ...generic(a)], yes), [])
  assert.deepEqual(withoutFileFontArtifacts(page, [...generic(a), cors(a)], yes), [], 'the CORS line may come last')
  // no CORS line at all: both events are reported
  assert.deepEqual(withoutFileFontArtifacts(page, generic(a), yes), generic(a))
  // a CORS line for another font does not cover this one
  assert.deepEqual(withoutFileFontArtifacts(page, [cors(a), ...generic(a), ...generic(b)], yes), generic(b))
  // a missing file is refused in the same way and stays reported, and so does anything else
  assert.deepEqual(withoutFileFontArtifacts(page, [cors(a), ...generic(a)], () => false), [cors(a), ...generic(a)])
  const other = { kind: 'pageerror', text: 'x is not a function' }
  assert.deepEqual(withoutFileFontArtifacts(page, [cors(a), other], yes), [other])
})
