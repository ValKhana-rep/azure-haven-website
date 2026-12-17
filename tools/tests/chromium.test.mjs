// Browser lookup precedence (tools/qa/chromium.mjs), with an in-memory file system. Run: node --test tools/tests/chromium.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { chromiumLaunchOptions, findChromium } from '../qa/chromium.mjs'

const LOCAL = 'C:\\Users\\me\\AppData\\Local'
const BASE = path.join(LOCAL, 'ms-playwright')
// A Windows install with two Chromium builds (10 is newer than 9, which a plain string sort gets wrong) plus a headless shell.
const tree = {
  [BASE]: ['chromium-9', 'chromium-1255', 'chromium_headless_shell-1255'],
  [path.join(BASE, 'chromium-9')]: ['chrome-win'],
  [path.join(BASE, 'chromium-1255')]: ['chrome-win64'],
}
const exists = new Set([path.join(BASE, 'chromium-9', 'chrome-win', 'chrome.exe'), path.join(BASE, 'chromium-1255', 'chrome-win64', 'chrome.exe')])
const fsImpl = {
  readdirSync: (dir) => { if (!(dir in tree)) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); return tree[dir] },
  existsSync: (p) => exists.has(p),
}
const win = { platform: 'win32', fsImpl, env: { LOCALAPPDATA: LOCAL } }

test('CHROMIUM_PATH wins over CHROME_PATH and over the Windows lookup', () => {
  assert.equal(findChromium({ ...win, env: { LOCALAPPDATA: LOCAL, CHROMIUM_PATH: 'X:/a/chrome.exe', CHROME_PATH: 'X:/b/chrome.exe' } }), 'X:/a/chrome.exe')
})

test('CHROME_PATH is still honoured when CHROMIUM_PATH is not set', () => {
  assert.equal(findChromium({ ...win, env: { LOCALAPPDATA: LOCAL, CHROME_PATH: 'X:/b/chrome.exe' } }), 'X:/b/chrome.exe')
  assert.deepEqual(chromiumLaunchOptions({ env: { CHROME_PATH: 'X:/b/chrome.exe' }, platform: 'linux' }), { executablePath: 'X:/b/chrome.exe' })
})

test('on Windows with nothing set, the newest chromium-N with a chrome-win folder is used', () => {
  assert.equal(findChromium(win), path.join(BASE, 'chromium-1255', 'chrome-win64', 'chrome.exe'))
})

test('on Windows, a build with no chrome.exe is skipped for an older one that has it', () => {
  const partial = { ...fsImpl, existsSync: (p) => p === path.join(BASE, 'chromium-9', 'chrome-win', 'chrome.exe') }
  assert.equal(findChromium({ ...win, fsImpl: partial }), path.join(BASE, 'chromium-9', 'chrome-win', 'chrome.exe'))
})

test('off Windows the lookup is skipped, so playwright-core uses its own installed browser', () => {
  assert.equal(findChromium({ platform: 'linux', fsImpl, env: { LOCALAPPDATA: LOCAL } }), undefined)
  assert.deepEqual(chromiumLaunchOptions({ platform: 'linux', fsImpl, env: {} }), {})
})

test('no install found: no executable path is returned', () => {
  const none = { platform: 'win32', env: { LOCALAPPDATA: 'C:\\nowhere' }, fsImpl }
  assert.equal(findChromium(none), undefined)
  assert.deepEqual(chromiumLaunchOptions(none), {})
})
