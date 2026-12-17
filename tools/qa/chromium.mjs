// Shared browser lookup for the QA tools (tools/qa/*.mjs) and tools/shoot.mjs.
//
//   import { chromiumLaunchOptions } from './chromium.mjs'
//   const browser = await chromium.launch(chromiumLaunchOptions())
//
// Precedence:
//   1. CHROMIUM_PATH, then CHROME_PATH (the older name, still honoured).
//   2. Windows only: the newest %LOCALAPPDATA%\ms-playwright\chromium-N\chrome-win*\chrome.exe.
//   3. Otherwise nothing is returned, so playwright-core uses the browser it installed itself
//      (`npx playwright-core install chromium`, which is what CI does on Linux).
import fs from 'node:fs'
import path from 'node:path'

/** Returns the executable path to use, or undefined for playwright-core's own browser. Dependencies are injectable for tests. */
export function findChromium({ env = process.env, platform = process.platform, fsImpl = fs } = {}) {
  const explicit = env.CHROMIUM_PATH || env.CHROME_PATH
  if (explicit) return explicit
  if (platform !== 'win32') return undefined
  const base = path.join(env.LOCALAPPDATA || '', 'ms-playwright')
  try {
    const versions = fsImpl.readdirSync(base)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort((a, b) => Number(b.slice('chromium-'.length)) - Number(a.slice('chromium-'.length)))
    for (const dir of versions) {
      const sub = fsImpl.readdirSync(path.join(base, dir)).find((x) => x.startsWith('chrome-win'))
      if (!sub) continue
      const exe = path.join(base, dir, sub, 'chrome.exe')
      if (fsImpl.existsSync(exe)) return exe
    }
  } catch { /* no Windows install of Playwright's browser: fall through */ }
  return undefined
}

/** Options for chromium.launch(): { executablePath } when one was found, otherwise {}. */
export function chromiumLaunchOptions(opts) {
  const executablePath = findChromium(opts)
  return executablePath ? { executablePath } : {}
}
