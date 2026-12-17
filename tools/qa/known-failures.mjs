// Known failures for tools/qa/booking.e2e.mjs, read from tools/qa/known-failures.json.
//
// A failing check listed here is printed as KNOWN FAILURE and does not fail the run. Matching is exact and narrow:
// the test name AND the check name must both equal the entry's. An entry without "check" matches only a plain
// failure of the whole test, never a named check inside it, so nothing unlisted is hidden.
// When a listed failure passes, the run prints a notice asking for the entry to be removed.
import fs from 'node:fs'

/** Parses and validates the JSON text. Accepts { "known": [...] } or a bare array. */
export function parseKnownFailures(text) {
  const data = JSON.parse(text)
  const list = Array.isArray(data) ? data : data?.known
  if (!Array.isArray(list)) throw new Error('known-failures.json: expected a "known" array')
  return list.map((e, i) => {
    for (const k of ['test', 'reason', 'date']) {
      if (typeof e?.[k] !== 'string' || !e[k].trim()) throw new Error(`known-failures.json entry ${i}: "${k}" must be a non-empty string`)
    }
    if (e.check !== undefined && (typeof e.check !== 'string' || !e.check.trim())) {
      throw new Error(`known-failures.json entry ${i}: "check" must be a non-empty string when present`)
    }
    return { test: e.test, check: e.check ?? null, reason: e.reason, date: e.date }
  })
}

/** Reads the file; a missing file means no known failures. */
export function loadKnownFailures(file) {
  if (!fs.existsSync(file)) return []
  return parseKnownFailures(fs.readFileSync(file, 'utf8'))
}

/** Key used to record which named checks passed in a run. */
export function checkKey(test, check) {
  return JSON.stringify([test, check ?? null])
}

/** The entry that exactly matches a failure, or undefined. `check` is null for a plain (unnamed) failure. */
export function findKnownFailure(known, { test, check = null }) {
  return known.find((k) => k.test === test && k.check === (check ?? null))
}

/**
 * True when a listed failure now passes. A plain entry passes when its test passes. A named entry passes only when
 * that check ran and passed: a test that passed without reaching the check says nothing about it.
 */
export function isNowPassing(entry, { testPassed = false, checksPassed = new Set() } = {}) {
  if (entry.check === null) return testPassed
  return checksPassed.has(checkKey(entry.test, entry.check))
}
