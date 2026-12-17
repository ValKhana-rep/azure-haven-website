// The focus-order check of tools/qa/a11y.mjs: its decisions on plain objects, then the real audit on two fixtures.
// Run: node --test tools/tests/reading-order.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { chromiumLaunchOptions } from '../qa/chromium.mjs'
import { inNextColumn, orderIssue } from '../qa/reading-order.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))

/** The few DOM members inNextColumn uses. box: [left, top, right, bottom]. */
function node(box, children = [], mark = null) {
  const el = {
    parentElement: null, isConnected: true,
    contains: (o) => { for (let e = o; e; e = e.parentElement) if (e === el) return true; return false },
    getAttribute: (n) => (n === 'data-reading-order' ? mark : null),
    getBoundingClientRect: () => ({ left: box[0], top: box[1], right: box[2], bottom: box[3] }),
  }
  children.forEach((c) => { c.parentElement = el })
  return el
}
const LOW_LEFT = [0, 300, 120, 340], TOP_RIGHT = [500, 0, 620, 40]
function grid(mark, leftBox = [0, 0, 460, 340], rightBox = [500, 0, 960, 340]) {
  const a = node(LOW_LEFT), b = node(TOP_RIGHT)
  const top = node([0, 0, 960, 340], [node(leftBox, [a]), node(rightBox, [b])], mark)
  return { a, b, top }
}
const stop = (box, nextColumn = false) => ({ fixed: false, nextColumn, rect: { dx: box[0], dy: box[1], w: box[2] - box[0], h: box[3] - box[1] } })

test('Step 1 seen above Step 2, Step 2 reached first, wrappers side by side: reported', () => {
  const { a, b } = grid(null)
  assert.equal(inNextColumn(a, b), false)
  assert.match(orderIssue(stop(LOW_LEFT), stop(TOP_RIGHT, inNextColumn(a, b))), /moves UP/)
})

test('the same boxes in a container marked as columns are in order', () => {
  const { a, b } = grid('columns')
  assert.equal(inNextColumn(a, b), true)
  assert.equal(orderIssue(stop(LOW_LEFT), stop(TOP_RIGHT, true)), null)
})

test('a mark further out does not excuse a defect nested inside it', () => {
  const { a, b, top } = grid(null)
  node([0, 0, 960, 340], [top], 'columns')
  assert.equal(inNextColumn(a, b), false)
})

test('a marked container excuses only left to right, between boxes that share height', () => {
  const { a, b } = grid('columns')
  assert.equal(inNextColumn(b, a), false, 'right to left')
  const stacked = grid('columns', [0, 200, 460, 340], [500, 0, 960, 100])
  assert.equal(inNextColumn(stacked.a, stacked.b), false, 'no shared height')
  assert.equal(inNextColumn(null, b), false, 'first stop')
})

test('moving left along a row is reported; down, right, fixed and overlapping are not', () => {
  assert.match(orderIssue(stop([300, 0, 400, 40]), stop([0, 0, 100, 40])), /LEFT/)
  assert.equal(orderIssue(stop([0, 0, 100, 40]), stop([300, 0, 400, 40])), null)
  assert.equal(orderIssue(stop([300, 0, 400, 40]), stop([0, 100, 100, 140])), null)
  assert.equal(orderIssue({ ...stop(LOW_LEFT), fixed: true }, stop(TOP_RIGHT)), null)
  assert.equal(orderIssue(stop([0, 0, 400, 400]), stop([10, 10, 50, 50])), null)
})

test('only the contact form and the empty My stays grid are marked', () => {
  const site = path.resolve(here, '../../site')
  const marked = fs.readdirSync(site).filter((f) => f.endsWith('.html') && /data-reading-order=/.test(fs.readFileSync(path.join(site, f), 'utf8')))
  assert.deepEqual(marked.sort(), ['contact.html', 'my-stays.html'])
})

let browser = true
try { browser = fs.existsSync(chromiumLaunchOptions().executablePath || chromium.executablePath()) } catch { browser = false }
const audit = (name) => spawnSync(process.execPath, [path.resolve(here, '../qa/a11y.mjs'), '--file=' + path.join(here, 'fixtures/reading-order', name),
  '--widths=1440', '--motion=normal', '--no-states', '--skip=axe,headings,focus,target'], { encoding: 'utf8', timeout: 60000 })

test('the audit fails the Step 1 / Step 2 page and passes the marked columns', { skip: browser ? false : 'no Chromium on this machine' }, () => {
  const bad = audit('steps.html')
  assert.equal(bad.status, 1, bad.stdout + bad.stderr)
  assert.match(bad.stdout, /\[order\] focus moves UP the page[\s\S]*Step 2[\s\S]*Step 1/)
  const good = audit('columns.html')
  assert.equal(good.status, 0, good.stdout + good.stderr)
})
