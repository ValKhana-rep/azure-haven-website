// Matching rules for tools/qa/known-failures.json (tools/qa/known-failures.mjs). Run: node --test tools/tests/known-failures.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkKey, findKnownFailure, isNowPassing, parseKnownFailures } from '../qa/known-failures.mjs'

const TEST = 'phone width 360px: every step fits'
const CHECK = 'my-stays: horizontal overflow'
const known = parseKnownFailures(JSON.stringify({
  known: [{ test: TEST, check: CHECK, reason: 'fix coming', date: '2026-12-16' }],
}))
const plain = parseKnownFailures(JSON.stringify([{ test: 'plain test', reason: 'r', date: '2026-12-16' }]))

test('the exact test and check name match', () => {
  assert.equal(findKnownFailure(known, { test: TEST, check: CHECK })?.reason, 'fix coming')
})

test('a different check inside the same test is not hidden', () => {
  assert.equal(findKnownFailure(known, { test: TEST, check: 'confirmation: horizontal overflow' }), undefined)
  assert.equal(findKnownFailure(known, { test: TEST, check: null }), undefined, 'a plain failure of the test is not a known check')
  assert.equal(findKnownFailure(known, { test: TEST }), undefined)
})

test('a different test with the same check name is not hidden', () => {
  assert.equal(findKnownFailure(known, { test: 'another test', check: CHECK }), undefined)
})

test('a name that only contains the listed name does not match (exact, not substring)', () => {
  assert.equal(findKnownFailure(known, { test: TEST + ' again', check: CHECK }), undefined)
  assert.equal(findKnownFailure(known, { test: TEST, check: CHECK + ' (other)' }), undefined)
})

test('an entry without a check matches only a plain failure of that test', () => {
  assert.ok(findKnownFailure(plain, { test: 'plain test' }))
  assert.ok(findKnownFailure(plain, { test: 'plain test', check: null }))
  assert.equal(findKnownFailure(plain, { test: 'plain test', check: CHECK }), undefined)
})

test('a listed failure counts as now passing when its check passed, or its whole test passed', () => {
  const checksPassed = new Set([checkKey(TEST, CHECK)])
  assert.equal(isNowPassing(known[0], { testPassed: false, checksPassed }), true)
  assert.equal(isNowPassing(known[0], { testPassed: false, checksPassed: new Set() }), false)
  assert.equal(isNowPassing(known[0], { testPassed: true, checksPassed: new Set() }), false,
    'the test passed without reaching the named check, so the check is not known to pass')
  assert.equal(isNowPassing(plain[0], { testPassed: false, checksPassed: new Set([checkKey('plain test', null)]) }), false,
    'a plain entry is only passing when its test passes')
  assert.equal(isNowPassing(plain[0], { testPassed: true }), true)
})

test('validation: every entry needs test, reason and date; check is optional but must be a non-empty string', () => {
  assert.throws(() => parseKnownFailures('{"known":[{"test":"t","reason":"r"}]}'), /"date"/)
  assert.throws(() => parseKnownFailures('{"known":[{"test":"","reason":"r","date":"2026-12-16"}]}'), /"test"/)
  assert.throws(() => parseKnownFailures('{"known":[{"test":"t","reason":"r","date":"2026-12-16","check":""}]}'), /"check"/)
  assert.throws(() => parseKnownFailures('{"nope":1}'), /known/)
  assert.deepEqual(parseKnownFailures('{"known":[]}'), [])
})
