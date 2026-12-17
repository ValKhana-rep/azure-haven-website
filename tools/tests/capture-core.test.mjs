import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseArgs, discoverPages, selectPages, classifyAsset, aggregateWeight, imageReport, largestImage,
  isInvisibleColor, hasDrawnOutline, focusIndicatorDiff, summarizeFocusStops, textScalePlan, contactSheetHtml,
  parseBoxShadow, boxShadowDrawn, classifyBodyLanding, indicatorPossible,
} from '../qa/capture-core.mjs'

const ring = { outlineStyle: 'auto', outlineWidth: '1px', outlineColor: 'rgb(0, 0, 0)', outlineOffset: '0px', boxShadow: 'none' }
const plain = { outlineStyle: 'none', outlineWidth: '0px', outlineColor: 'rgb(0, 0, 0)', outlineOffset: '0px', boxShadow: 'none' }

test('parseArgs: pages, out and skip; unknown flags and skip groups are errors', () => {
  const a = parseArgs(['--pages=index,offers', '--out=x/y', '--skip=keyboard,states'])
  assert.deepEqual(a.pages, ['index', 'offers'])
  assert.equal(a.out, 'x/y')
  assert.deepEqual([...a.skip].sort(), ['keyboard', 'states'])
  assert.equal(parseArgs([]).pages, null)
  assert.match(parseArgs(['--nope']).error, /unknown flag/)
  assert.match(parseArgs(['--skip=bogus']).error, /unknown --skip group/)
  assert.match(parseArgs(['--pages=']).error, /needs at least one/)
  assert.match(parseArgs(['stray']).error, /unexpected argument/)
  assert.equal(parseArgs(['--help']).help, true)
})

test('discoverPages and selectPages: html files only, sorted, site order kept, unknown names reported', () => {
  const all = discoverPages(['stay.html', 'index.html', 'assets', 'README.md', '404.html'])
  assert.deepEqual(all, ['404', 'index', 'stay'])
  assert.deepEqual(selectPages(all, ['stay', 'index', 'nope']), { selected: ['index', 'stay'], unknown: ['nope'] })
  assert.deepEqual(selectPages(all, null), { selected: all, unknown: [] })
})

test('classifyAsset: by extension first, then Chromium resource type, else other', () => {
  assert.equal(classifyAsset('file:///s/index.html'), 'html')
  assert.equal(classifyAsset('file:///s/a.CSS'), 'css')
  assert.equal(classifyAsset('file:///s/a.mjs'), 'js')
  assert.equal(classifyAsset('file:///s/f.woff2'), 'font')
  assert.equal(classifyAsset('file:///s/p.webp'), 'image')
  assert.equal(classifyAsset('file:///s/data.json'), 'other')
  assert.equal(classifyAsset('file:///s/whatever', 'Image'), 'image')
  assert.equal(classifyAsset('not a url', 'Script'), 'js')
})

test('aggregateWeight: totals by type, duplicates counted once, failures and data: URLs handled', () => {
  const agg = aggregateWeight([
    { url: 'file:///s/index.html', bytes: 1000, cdpType: 'Document' },
    { url: 'file:///s/a.css', bytes: 500 },
    { url: 'file:///s/a.css', bytes: 700 }, // re-requested: counted once, at the larger size
    { url: 'file:///s/a.js', bytes: 200 },
    { url: 'file:///s/f.woff2', bytes: 300 },
    { url: 'file:///s/p.png', bytes: 4000 },
    { url: 'file:///s/missing.jpg', failed: true },
    { url: 'data:image/png;base64,AAAA', bytes: 99999 },
    { url: 'https://cdn.example/x.js', bytes: 50 },
  ])
  assert.equal(agg.total, 1000 + 700 + 200 + 300 + 4000 + 50)
  assert.deepEqual(agg.byType.css, { count: 1, bytes: 700 })
  assert.deepEqual(agg.byType.image, { count: 1, bytes: 4000 })
  assert.deepEqual(agg.failed, ['file:///s/missing.jpg'])
  assert.deepEqual(agg.external, ['https://cdn.example/x.js'])
  // 7 distinct requests: the data: URL is not a request, the duplicate css collapses, the failed jpg still counts as one
  assert.equal(agg.requests, 7)
})

test('imageReport and largestImage: natural vs drawn size, unused images ignored', () => {
  const requests = aggregateWeight([
    { url: 'file:///s/big.webp', bytes: 90000 },
    { url: 'file:///s/small.webp', bytes: 12000 },
    { url: 'file:///s/hidden.webp', bytes: 150000 },
    { url: 'file:///s/a.css', bytes: 1 },
  ]).items
  const dom = [
    { src: 'file:///s/big.webp', natural: { w: 1600, h: 900 }, rendered: { w: 390, h: 220 } },
    { src: 'file:///s/big.webp', natural: { w: 1600, h: 900 }, rendered: { w: 40, h: 20 } },
    { src: 'file:///s/small.webp', natural: { w: 200, h: 200 }, rendered: { w: 0, h: 0 } },
  ]
  const rep = imageReport(requests, dom)
  assert.equal(rep.length, 3)
  const big = rep.find((r) => r.url.endsWith('big.webp'))
  assert.deepEqual(big.rendered, { w: 390, h: 220 }, 'judged by its largest drawn use')
  assert.equal(big.ratio, 4.1)
  assert.equal(rep.find((r) => r.url.endsWith('small.webp')).used, false)
  assert.equal(rep.find((r) => r.url.endsWith('hidden.webp')).used, false)
  assert.equal(largestImage(rep.filter((r) => r.used)).url, 'file:///s/big.webp')
  assert.equal(largestImage([]), null)
})

test('isInvisibleColor and hasDrawnOutline', () => {
  assert.equal(isInvisibleColor('transparent'), true)
  assert.equal(isInvisibleColor('rgba(0, 0, 0, 0)'), true)
  assert.equal(isInvisibleColor('rgb(0, 0, 0)'), false)
  assert.equal(hasDrawnOutline(ring), true)
  assert.equal(hasDrawnOutline(plain), false)
  assert.equal(hasDrawnOutline({ ...ring, outlineWidth: '0px' }), false)
  assert.equal(hasDrawnOutline({ ...ring, outlineColor: 'rgba(0, 0, 0, 0)' }), false)
})

test('focusIndicatorDiff: visible only when the focused state changed AND draws something', () => {
  assert.deepEqual(focusIndicatorDiff(plain, ring), { visible: true, changed: ['outlineStyle', 'outlineWidth'], drawn: true })
  const shadow = { ...plain, boxShadow: 'rgba(0, 0, 0, 0.5) 0px 0px 0px 3px' }
  assert.equal(focusIndicatorDiff(plain, shadow).visible, true)
  // same outline before and after focus: nothing changed, so no indicator
  assert.equal(focusIndicatorDiff(ring, ring).visible, false)
  // focus removes the outline: changed, but nothing drawn
  assert.equal(focusIndicatorDiff(ring, plain).visible, false)
  // outline: none on focus and no shadow: no indicator
  assert.equal(focusIndicatorDiff({ ...plain }, { ...plain, outlineColor: 'rgb(9, 9, 9)' }).visible, false)
})

test('summarizeFocusStops: issue kinds, body landings, end of page is not an issue', () => {
  const ok = { visible: true }
  const lost = classifyBodyLanding({ tabbableCount: 4, reached: 3, lastPos: 2, prevGone: true })
  const stops = [
    { index: 1, tag: 'a', role: 'link', name: 'Home', hidden: false, offscreen: false, restored: true, indicator: ok },
    { index: 2, tag: 'button', role: 'button', name: 'Hidden one', hidden: true, offscreen: false, restored: true, indicator: { visible: false } },
    { index: 3, tag: 'a', role: 'link', name: 'Far', hidden: false, offscreen: true, restored: true, indicator: ok },
    { index: 4, body: true, prevGone: true, issue: lost.issue },
  ]
  const s = summarizeFocusStops(stops, 'focus-lost')
  assert.equal(s.stops, 3)
  assert.deepEqual(s.noIndicator, [2])
  assert.deepEqual(s.byType, { 'hidden-focus': 1, 'no-visible-focus': 1, 'offscreen-focus': 1, 'focus-lost-to-body': 1 })
  const clean = summarizeFocusStops([stops[0], { index: 2, body: true, prevGone: false, issue: null }], 'end-of-page')
  assert.deepEqual(clean.issues, [])
  assert.equal(clean.endedBy, 'end-of-page')
})

test('summarizeFocusStops: a focus that was put back is reported as focus-not-restored', () => {
  const ok = { visible: true }
  const s = summarizeFocusStops([{ index: 1, tag: 'button', role: 'button', name: 'Menu', hidden: false, offscreen: false, restored: false, indicator: ok }], 'limit')
  assert.deepEqual(s.byType, { 'focus-not-restored': 1 })
  assert.equal(s.issues[0].stop, 1)
})

test('classifyBodyLanding: first Tab on BODY is focus lost; BODY after the last tabbable is the end; earlier is focus lost', () => {
  // no tabbable elements at all: nothing to lose, the walk just ends
  assert.deepEqual(classifyBodyLanding({ tabbableCount: 0, reached: 0, lastPos: -1 }), { endedBy: 'end-of-page', issue: null })
  // first Tab lands on BODY although the page has tabbables
  const first = classifyBodyLanding({ tabbableCount: 5, reached: 0, lastPos: -1 })
  assert.equal(first.endedBy, 'focus-lost')
  assert.equal(first.issue.type, 'focus-not-entered')
  // BODY after the last tabbable element (position 4 of 5): genuine end, no issue
  assert.deepEqual(classifyBodyLanding({ tabbableCount: 5, reached: 5, lastPos: 4 }), { endedBy: 'end-of-page', issue: null })
  // BODY while prev is still connected, but before the last tabbable: focus lost
  const mid = classifyBodyLanding({ tabbableCount: 5, reached: 2, lastPos: 1, prevGone: false })
  assert.equal(mid.endedBy, 'focus-lost')
  assert.equal(mid.issue.type, 'focus-lost-to-body')
  assert.match(mid.issue.detail, /after tabbable element 2 of 5/)
  // the element that had focus was removed: focus lost whatever its position
  const removed = classifyBodyLanding({ tabbableCount: 5, reached: 4, lastPos: 3, prevGone: true })
  assert.equal(removed.endedBy, 'focus-lost')
  assert.equal(removed.issue.type, 'focus-lost-to-body')
  // last stop not in the tabbable list: cannot prove it was the end, so it is focus lost
  assert.equal(classifyBodyLanding({ tabbableCount: 5, reached: 2, lastPos: -1 }).issue.type, 'focus-lost-to-body')
})

test('parseBoxShadow: none, transparent, zero-size, a real ring, offsets, and several shadows', () => {
  assert.deepEqual(parseBoxShadow('none'), [])
  assert.deepEqual(parseBoxShadow(''), [])
  // transparent or zero-size shadows draw nothing
  assert.equal(boxShadowDrawn('rgba(0, 0, 0, 0) 0px 0px 0px 0px'), false)
  assert.equal(boxShadowDrawn('rgba(0, 0, 0, 0) 0px 0px 0px 3px'), false)
  assert.equal(boxShadowDrawn('transparent 0px 0px 0px 3px'), false)
  assert.equal(boxShadowDrawn('rgb(0 0 0 / 0) 0px 0px 0px 3px'), false)
  assert.equal(boxShadowDrawn('hsla(0, 0%, 0%, 0) 0px 0px 0px 3px'), false)
  assert.equal(boxShadowDrawn('rgb(0, 0, 0) 0px 0px 0px 0px'), false)
  // a real ring: opaque, with spread
  assert.equal(boxShadowDrawn('rgb(0, 0, 0) 0px 0px 0px 3px'), true)
  assert.equal(boxShadowDrawn('0px 0px 0px 3px rgb(0, 0, 0)'), true)
  assert.equal(boxShadowDrawn('rgba(0, 0, 0, 0.5) 0px 0px 0px 3px'), true)
  // blur or offset alone are enough when the colour shows
  assert.equal(boxShadowDrawn('rgba(0, 0, 0, 0.4) 0px 2px 4px 0px'), true)
  assert.equal(boxShadowDrawn('rgb(0, 0, 0) 2px 0px 0px 0px'), true)
  // inset ring
  assert.equal(boxShadowDrawn('rgb(0, 0, 0) 0px 0px 0px 2px inset'), true)
  // several shadows: drawn if any one draws
  assert.equal(boxShadowDrawn('transparent 0px 0px 0px 0px, rgb(0, 0, 0) 0px 0px 0px 2px'), true)
  assert.equal(boxShadowDrawn('transparent 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 2px'), false)
  const two = parseBoxShadow('rgb(255, 255, 255) 0px 0px 0px 2px, rgb(0, 0, 0) 0px 0px 0px 4px')
  assert.equal(two.length, 2)
  assert.deepEqual(two.map((x) => x.spread), [2, 4])
})

test('focusIndicatorDiff: a transparent zero box-shadow does not count as a visible indicator', () => {
  const zero = { ...plain, boxShadow: 'rgba(0, 0, 0, 0) 0px 0px 0px 0px' }
  assert.equal(focusIndicatorDiff(plain, zero).changed.includes('boxShadow'), true)
  assert.equal(focusIndicatorDiff(plain, zero).visible, false)
  assert.equal(focusIndicatorDiff(plain, { ...zero, boxShadow: 'rgb(0, 0, 0) 0px 0px 0px 0px' }).visible, false)
})

test('indicatorPossible: checkVisibility, ancestor opacity 0 and visibility hidden each rule out an indicator', () => {
  assert.equal(indicatorPossible({ check: true, opacity: 1, visibility: 'visible' }), true)
  assert.equal(indicatorPossible({ check: null, opacity: 1, visibility: 'visible' }), true)
  assert.equal(indicatorPossible({ check: false, opacity: 1, visibility: 'visible' }), false)
  assert.equal(indicatorPossible({ check: true, opacity: 0, visibility: 'visible' }), false)
  assert.equal(indicatorPossible({ check: true, opacity: 0.5, visibility: 'hidden' }), false)
  assert.equal(indicatorPossible({ check: true, opacity: 1, visibility: 'collapse' }), false)
})

test('textScalePlan: root font-size unless the page asks for the OS method and it is available', () => {
  assert.equal(textScalePlan({ hasMeta: false, osAvailable: true }).method, 'root-font-size')
  assert.equal(textScalePlan({ hasMeta: true, osAvailable: false }).method, 'root-font-size')
  assert.equal(textScalePlan({ hasMeta: true, osAvailable: true }).method, 'os-text-scale')
})

test('contactSheetHtml: links every image, escapes names, groups by page', () => {
  const html = contactSheetHtml({
    generatedAt: '2026-01-01T00:00:00Z',
    summaryHref: 'summary.json',
    pages: [{ page: 'index', items: [{ rel: 'index/full-390.png', label: 'full-390.png' }, { rel: 'index/a <b>.png', label: 'a <b>.png' }], notes: ['note & more'] }],
  })
  assert.match(html, /<img src="index\/full-390\.png"/)
  assert.match(html, /<img src="index\/a%20%3Cb%3E\.png"|index\/a%20<b>\.png/)
  assert.doesNotMatch(html, /<b>\.png/, 'label is escaped')
  assert.match(html, /note &amp; more/)
  assert.match(html, /2 images/)
  assert.match(html, /href="summary\.json"/)
})
