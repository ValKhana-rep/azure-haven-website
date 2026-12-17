// Step selection in tools/check.mjs. The unit and concierge steps still run their original scopes when named with --only.
// Run: node --test tools/tests/check-steps.test.mjs
// (Does not run --only=tests: that step runs this file, so it would recurse.)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const CHECK = path.join(ROOT, 'tools/check.mjs')
const check = (...args) => {
  const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: 'utf8', timeout: 300000 })
  return { code: r.status, text: `${r.stdout}${r.stderr}` }
}

test('--only=unit,concierge runs both original scopes and exits 0', () => {
  const r = check('--only=unit,concierge')
  assert.equal(r.code, 0, r.text)
  assert.match(r.text, /^unit\s+blocking\s+PASS/m)
  assert.match(r.text, /^concierge\s+blocking\s+PASS/m)
})

test('an unknown step name still exits 2 and runs nothing', () => {
  const r = check('--only=unit,nope')
  assert.equal(r.code, 2, r.text)
  assert.match(r.text, /unknown steps? in --only: .*\bnope\b/)
  assert.doesNotMatch(r.text, /^concierge\s+blocking/m)
})

test('an unknown flag still exits 2', () => {
  assert.equal(check('--nope').code, 2)
})
