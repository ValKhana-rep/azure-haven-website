// The --fail-on gate of tools/qa/a11y.mjs: its decisions on plain objects, then the real audit on two fixtures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseFailOn, blockingFindings, gateConflict } from '../qa/a11y-gate.mjs'
import { chromiumLaunchOptions } from '../qa/chromium.mjs'
import { chromium } from 'playwright-core'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixtures = path.join(here, 'fixtures/a11y-gate')

const axe = (impact, check = 'axe:color-contrast') => ({ page: 'index', check, message: 'm', impact, width: 1440, motion: 'normal', state: 'base' })
const other = (check) => ({ page: 'index', check, message: 'm', width: 1440, motion: 'normal', state: 'base' })

test('parseFailOn reads a list of impacts and rejects anything else', () => {
  assert.deepEqual(parseFailOn('serious,critical'), ['serious', 'critical'])
  assert.deepEqual(parseFailOn(' critical , critical '), ['critical'])
  assert.throws(() => parseFailOn('severe'), /unknown impact severe/)
  assert.throws(() => parseFailOn(''), /needs a value/)
  assert.throws(() => parseFailOn(','), /at least one impact/)
  assert.throws(() => parseFailOn(' , '), /at least one impact/)
})

test('gateConflict refuses a gate that cannot check every requested impact', () => {
  assert.equal(gateConflict(null, { skip: ['axe'], impact: 'critical' }), null)
  assert.equal(gateConflict(['serious', 'critical'], {}), null)
  assert.equal(gateConflict(['serious', 'critical'], { skip: ['focus', 'headings'], impact: 'minor' }), null)
  assert.equal(gateConflict(['serious', 'critical'], { impact: 'serious' }), null)
  assert.match(gateConflict(['serious'], { skip: ['axe'] }), /--skip=axe/)
  assert.match(gateConflict(['serious', 'critical'], { impact: 'critical' }), /--fail-on=serious is below --impact=critical/)
})

test('without a gate every finding blocks, as before', () => {
  const all = [axe('minor'), other('focus'), other('audit')]
  assert.deepEqual(blockingFindings(all, null), all)
})

test('with a gate only listed axe impacts and failed audit runs block; the rest is reported', () => {
  const gate = ['serious', 'critical']
  assert.deepEqual(blockingFindings([axe('serious'), axe('critical')], gate).map((f) => f.impact), ['serious', 'critical'])
  assert.deepEqual(blockingFindings([axe('moderate'), axe('minor')], gate), [])
  assert.deepEqual(blockingFindings([other('focus'), other('traps'), other('order'), other('target'), other('headings'), other('axe:menu-state')], gate), [])
  assert.deepEqual(blockingFindings([other('audit')], gate).map((f) => f.check), ['audit'])
})

let browser = true
try { browser = fs.existsSync(chromiumLaunchOptions().executablePath || chromium.executablePath()) } catch { browser = false }
const audit = (name, failOn) => spawnSync(process.execPath, [path.resolve(here, '../qa/a11y.mjs'), '--file=' + path.join(fixtures, name),
  '--widths=1440', '--motion=normal', '--no-states', '--skip=focus,headings,traps,order,target', ...(failOn ? ['--fail-on=' + failOn] : [])],
  { encoding: 'utf8', timeout: 120000 })

test('the audit gate fails a critical violation and passes a serious-only page at critical', { skip: browser ? false : 'no Chromium on this machine' }, () => {
  const critical = audit('critical.html', 'serious,critical')
  assert.equal(critical.status, 1, critical.stdout + critical.stderr)
  assert.match(critical.stdout, /\[axe:image-alt\]/)
  assert.match(critical.stdout, /A11Y FAIL for --fail-on=serious,critical/)

  const seriousAtCritical = audit('serious.html', 'critical')
  assert.equal(seriousAtCritical.status, 0, seriousAtCritical.stdout + seriousAtCritical.stderr)
  assert.match(seriousAtCritical.stdout, /\[axe:color-contrast\]/) // still printed, not blocking
  assert.match(seriousAtCritical.stdout, /A11Y PASS for --fail-on=critical/)

  const seriousAtBoth = audit('serious.html', 'serious,critical')
  assert.equal(seriousAtBoth.status, 1, seriousAtBoth.stdout + seriousAtBoth.stderr)
})

test('an unknown --fail-on value stops before any browser starts', () => {
  const bad = spawnSync(process.execPath, [path.resolve(here, '../qa/a11y.mjs'), '--file=' + path.join(fixtures, 'serious.html'), '--fail-on=severe'], { encoding: 'utf8', timeout: 30000 })
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /unknown impact severe/)
})

// CLI regressions: each refusal exits 2 before any browser starts, so none of these needs Chromium.
const cli = (...extra) => spawnSync(process.execPath, [path.resolve(here, '../qa/a11y.mjs'), '--file=' + path.join(fixtures, 'serious.html'), ...extra],
  { encoding: 'utf8', timeout: 30000 })

test('--fail-on with an empty impact list exits 2, not a silent pass', () => {
  for (const value of [',', ' , ']) {
    const r = cli('--fail-on=' + value)
    assert.equal(r.status, 2, r.stdout + r.stderr)
    assert.match(r.stderr, /at least one impact/)
  }
})

test('--fail-on combined with --skip=axe exits 2, since no axe finding would be checked', () => {
  const r = cli('--fail-on=serious,critical', '--skip=focus,axe')
  assert.equal(r.status, 2, r.stdout + r.stderr)
  assert.match(r.stderr, /cannot be combined with --skip=axe/)
})

test('--fail-on combined with an --impact above a requested severity exits 2', () => {
  const r = cli('--fail-on=serious,critical', '--impact=critical')
  assert.equal(r.status, 2, r.stdout + r.stderr)
  assert.match(r.stderr, /--fail-on=serious is below --impact=critical/)
})
