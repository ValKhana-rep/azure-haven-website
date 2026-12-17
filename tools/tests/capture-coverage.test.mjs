import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coverSamplePoints, coverageSummary, summarizeFocusStops } from '../qa/capture-core.mjs'

const VP = { width: 390, height: 844 }
const inside = (p) => p.x >= 0 && p.y >= 0 && p.x < VP.width && p.y < VP.height

test('coverSamplePoints: centre and four inset corners of a box inside the viewport', () => {
  const pts = coverSamplePoints({ x: 20, y: 800, width: 120, height: 44 }, VP)
  assert.equal(pts.length, 5)
  assert.deepEqual(pts[0], { x: 80, y: 822 }, 'centre')
  assert.deepEqual(pts.slice(1), [
    { x: 22, y: 802 }, { x: 138, y: 802 },
    { x: 22, y: 842 }, { x: 138, y: 842 },
  ], 'corners inset 2px')
  assert.ok(pts.every(inside))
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
