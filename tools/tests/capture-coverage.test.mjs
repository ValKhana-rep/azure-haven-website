import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coverSamplePoints, coverageSummary, classifySamples, summarizeFocusStops } from '../qa/capture-core.mjs'

const VP = { width: 390, height: 844 }
const inside = (p) => p.x >= 0 && p.y >= 0 && p.x < VP.width && p.y < VP.height

test('coverSamplePoints: centre and the four edge midpoints (inset 2px), never the corners', () => {
  const pts = coverSamplePoints({ x: 20, y: 800, width: 120, height: 44 }, VP)
  assert.equal(pts.length, 5)
  assert.deepEqual(pts[0], { x: 80, y: 822 }, 'centre')
  assert.deepEqual(pts.slice(1), [
    { x: 80, y: 802 }, { x: 80, y: 842 },
    { x: 22, y: 822 }, { x: 138, y: 822 },
  ], 'top, bottom, left and right edge midpoints inset 2px')
  assert.ok(pts.every(inside))
  // A pill-shaped control (radius 22px for a 44px box) has no painted pixel 2px in from its corner, so no sample sits there.
  const corner = pts.some((p) => (p.x < 40 || p.x > 120) && (p.y < 810 || p.y > 834))
  assert.equal(corner, false)
})

test('coverSamplePoints: points off the viewport are dropped, and a box with no size has none', () => {
  const partlyAbove = coverSamplePoints({ x: 20, y: -10, width: 120, height: 44 }, VP)
  assert.ok(partlyAbove.length > 0 && partlyAbove.length < 5)
  assert.ok(partlyAbove.every(inside))
  assert.deepEqual(coverSamplePoints({ x: 20, y: 900, width: 120, height: 44 }, VP), [])
  assert.deepEqual(coverSamplePoints({ x: 20, y: 300, width: 0, height: 44 }, VP), [])
})

test('coverSamplePoints: a tiny box collapses its corners onto the centre instead of leaving the box', () => {
  const pts = coverSamplePoints({ x: 100, y: 100, width: 3, height: 3 }, VP)
  assert.ok(pts.length === 5 && pts.every((p) => p.x >= 100 && p.x <= 103 && p.y >= 100 && p.y <= 103))
})

test('coverageSummary: all chrome is obscured, some is partial, none is clear, no samples is unsampled', () => {
  assert.deepEqual(coverageSummary(['chrome', 'chrome', 'chrome', 'chrome', 'chrome']), { status: 'obscured', covered: 5, total: 5 })
  assert.deepEqual(coverageSummary(['chrome', 'focus', 'chrome', 'other', 'chrome']), { status: 'partial', covered: 3, total: 5 })
  assert.deepEqual(coverageSummary(['focus', 'focus', 'other', 'focus', 'focus']), { status: 'clear', covered: 0, total: 5 })
  assert.deepEqual(coverageSummary(['none', 'none']), { status: 'clear', covered: 0, total: 2 })
  assert.deepEqual(coverageSummary([]), { status: 'unsampled', covered: 0, total: 0 })
})

const stop = (index, coverage) => ({
  index, body: false, tag: 'a', role: 'link', name: 'Earlier', restored: true, hidden: false, offscreen: false,
  indicator: { visible: true }, coverage,
})

test('summarizeFocusStops: a fully covered focus is focus-obscured, naming the chrome', () => {
  const cov = { status: 'obscured', covered: 5, total: 5, by: ['div.reserve-bar'] }
  const r = summarizeFocusStops([stop(10, cov)], 'limit')
  assert.equal(r.byType['focus-obscured'], 1)
  const issue = r.issues.find((i) => i.type === 'focus-obscured')
  assert.equal(issue.stop, 10)
  assert.match(issue.detail, /covered by fixed or sticky chrome \(div\.reserve-bar\)/)
})

test('summarizeFocusStops: partial coverage is a note, not an issue; clear and unsampled say nothing', () => {
  const partial = { status: 'partial', covered: 2, total: 5, by: ['header.site'] }
  const r = summarizeFocusStops([stop(3, partial), stop(4, { status: 'clear', covered: 0, total: 5, by: [] }), stop(5, { status: 'unsampled', covered: 0, total: 0, by: [] })], 'limit')
  assert.equal(r.byType['focus-obscured'], undefined)
  assert.equal(r.notes.length, 1)
  assert.equal(r.notes[0].stop, 3)
  assert.match(r.notes[0].detail, /2 of 5 sampled points/)
})

// Raw probe samples as the page reports them. `own` is a fixed header that contains the focused control (its Menu
// button, or a sample that lands on the header behind a rounded control); `other` is fixed chrome that does not contain it.
const hitHere = { hasTop: true, topIsFocus: false }
const focusHere = { hasTop: true, topIsFocus: true, chrome: null, chromeContainsFocus: false }
const own = { ...hitHere, chrome: 'header.site-header', chromeContainsFocus: true }
const other = { ...hitHere, chrome: 'nav.reserve-bar', chromeContainsFocus: false }

test('classifySamples: chrome that contains the focused element does not cover it (Menu button in its header)', () => {
  // Centre is on the button; the edge samples land on the header behind it.
  const r = classifySamples([focusHere, own, own, own, own])
  assert.deepEqual(r.hits, ['focus', 'other', 'other', 'other', 'other'])
  assert.deepEqual(r.by, [])
  assert.equal(coverageSummary(r.hits).status, 'clear')
})

test('classifySamples: unrelated chrome over the focused element covers it and is named once', () => {
  const r = classifySamples([other, other, other, other, other])
  assert.deepEqual(r.hits, ['chrome', 'chrome', 'chrome', 'chrome', 'chrome'])
  assert.deepEqual(r.by, ['nav.reserve-bar'])
  assert.equal(coverageSummary(r.hits).status, 'obscured')
})

test('classifySamples: a mix of own chrome and unrelated chrome is partial, and only the covering chrome is named', () => {
  const r = classifySamples([own, other, own, other, focusHere])
  assert.deepEqual(r.hits, ['other', 'chrome', 'other', 'chrome', 'focus'])
  assert.deepEqual(r.by, ['nav.reserve-bar'])
  const cov = { ...coverageSummary(r.hits), by: r.by }
  assert.equal(cov.status, 'partial')
  assert.equal(cov.covered, 2)
})

test('classifySamples: a point with nothing under it is none; chrome with no focused element is treated as covering', () => {
  assert.deepEqual(classifySamples([{ hasTop: false }]).hits, ['none'])
  // No focused element on the page to compare against: unrelated chrome still counts, as it always did.
  assert.deepEqual(classifySamples([{ hasTop: true, topIsFocus: false, chrome: 'header.x', chromeContainsFocus: false }]).hits, ['chrome'])
})

test('summarizeFocusStops: a Menu-style control in its own header is clear, not a note or an issue', () => {
  const r = classifySamples([focusHere, own, own, own, own])
  const cov = { ...coverageSummary(r.hits), by: r.by }
  const s = summarizeFocusStops([stop(3, cov)], 'limit')
  assert.equal(s.issues.filter((i) => i.type === 'focus-obscured').length, 0)
  assert.equal(s.notes.length, 0)
})
