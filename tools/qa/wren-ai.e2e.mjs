// Ask Wren's AI path in a real browser, on the connected build. Run after: node tools/build.mjs --target=connected
//   node tools/qa/wren-ai.e2e.mjs [--site=<dir>]     default: dist-connected/
// No server: every request is answered by page.route, the pages from the folder and /azure-haven/api/wren by a stub.
// Exit code 1 if any check fails.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromiumLaunchOptions } from './chromium.mjs'
import { PRIVACY_NOTE } from '../../src/lib/connected-concierge.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const siteArg = process.argv.slice(2).find((a) => a.startsWith('--site='))
const SITE = path.resolve(ROOT, siteArg ? siteArg.slice('--site='.length) : 'dist-connected')
const BASE = 'http://haven.test/azure-haven/' // .test never resolves; every request to it is routed
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' }
const AI_NOTE = "Answered by AI from the Haven's published information. The front desk confirms details. The cancellation policy covers stays only; ask the front desk about packages, treatments, tables, experiences and events."
const GOOD = { answer: 'Yes, there is wifi.\n\n<b>Everywhere</b>.', sources: [{ title: 'Wifi and work', href: 'faq.html#wifi-and-work' }, { title: 'Elsewhere', href: 'https://evil.example/' }] }

if (!fs.existsSync(path.join(SITE, 'index.html'))) {
  console.error(`wren-ai.e2e: ${SITE} has no index.html; run node tools/build.mjs --target=connected first`)
  process.exit(2)
}
const browser = await chromium.launch(chromiumLaunchOptions())

/** Opens the home page with Wren open and the API answered by api(route). Returns { page, calls, errors, ctx }. */
async function open(api) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  const calls = []
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const file = path.join(SITE, decodeURIComponent(url.pathname).replace('/azure-haven/', ''))
    if (url.host !== 'haven.test' || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' })
  })
  await page.route('**/azure-haven/api/wren', (route) => { calls.push(route.request().postDataJSON()); return api(route) })
  await page.goto(`${BASE}index.html`)
  await page.getByTestId('wren-launcher').click()
  return { page, calls, errors, ctx }
}
const reply = (status, json) => (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) })
const ask = async (page, q) => { await page.getByTestId('wren-input').fill(q); await page.getByTestId('wren-input').press('Enter') }

const tests = {
  'the privacy line is shown under the input, inside the panel, and describes the input': async () => {
    const { page, ctx } = await open(reply(500, {}))
    const note = page.getByTestId('wren-privacy')
    assert.equal(await note.textContent(), PRIVACY_NOTE)
    await note.scrollIntoViewIfNeeded()
    assert.ok(await note.isVisible())
    const [n, i, p] = await Promise.all([note, page.getByTestId('wren-input'), page.getByTestId('wren-panel')].map((l) => l.boundingBox()))
    assert.ok(n.y >= i.y + i.height, 'the line is not below the input')
    assert.ok(n.x >= p.x && n.x + n.width <= p.x + p.width, 'the line leaves the panel')
    assert.match(await page.getByTestId('wren-input').getAttribute('aria-describedby'), /\bwren-privacy\b/)
    return ctx
  },
  'a 200 shows the AI answer as text, the one valid source and the note': async () => {
    const { page, calls, errors, ctx } = await open(reply(200, GOOD))
    await ask(page, 'Is there wifi?')
    const msg = page.locator('[data-answer="ai"]')
    await msg.waitFor()
    assert.deepEqual(await msg.locator('.wren__p').allTextContents(), ['Yes, there is wifi.', '<b>Everywhere</b>.'])
    assert.deepEqual(await msg.locator('a').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')])), [['Wifi and work', 'faq.html#wifi-and-work']])
    assert.equal(await msg.locator('.wren__source').textContent(), AI_NOTE)
    assert.equal(await page.getByTestId('wren-thinking').count(), 0)
    assert.deepEqual(calls, [{ question: 'Is there wifi?', page: 'index.html' }])
    assert.deepEqual(errors, [])
    return ctx
  },
  'a 500 shows the answer published on the site': async () => {
    const { page, calls, errors, ctx } = await open(reply(500, { error: 'down' }))
    await ask(page, 'Is there wifi?')
    await page.locator('[data-answer="wifi-and-work"]').waitFor()
    assert.equal(await page.locator('[data-answer="ai"]').count(), 0)
    assert.equal(await page.getByTestId('wren-thinking').count(), 0)
    assert.equal(await page.getByTestId('wren-send').isEnabled(), true)
    assert.equal(calls.length, 1)
    assert.deepEqual(errors, [])
    return ctx
  },
  'a double submit while an answer is pending makes one request, and the next question works after it': async () => {
    let release
    const held = new Promise((r) => { release = r })
    const { page, calls, errors, ctx } = await open(async (route) => { await held; return reply(200, GOOD)(route) })
    await ask(page, 'Is there wifi?')
    await page.getByTestId('wren-thinking').waitFor()
    await ask(page, 'Are kids welcome?')
    // Past the disabled button too: the form's own submit event and the public ask().
    await page.evaluate(() => {
      document.querySelector('.wren__form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      window.AH.concierge.ask('Are kids welcome?')
    })
    await page.waitForTimeout(200)
    assert.equal(calls.length, 1)
    assert.equal(await page.locator('.wren__msg--user').count(), 1)
    release()
    await page.locator('[data-answer="ai"]').waitFor()
    assert.equal(calls.length, 1)
    assert.equal(await page.getByTestId('wren-input').inputValue(), 'Are kids welcome?') // it waited in the box
    await page.getByTestId('wren-input').press('Enter')
    await page.locator('[data-answer="ai"]').nth(1).waitFor()
    assert.deepEqual(calls.map((c) => c.question), ['Is there wifi?', 'Are kids welcome?'])
    assert.deepEqual(errors, [])
    return ctx
  },
}

let failed = 0
for (const [name, fn] of Object.entries(tests)) {
  try {
    await (await fn()).close()
    console.log(`ok      ${name}`)
  } catch (e) {
    failed++
    console.log(`FAILED  ${name}\n        ${e.message}`)
  }
}
await browser.close()
console.log(`wren-ai.e2e: ${Object.keys(tests).length - failed} passed, ${failed} failed`)
process.exitCode = failed ? 1 : 0
