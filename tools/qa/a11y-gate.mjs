// Which a11y.mjs findings fail the run when --fail-on is given. Pure, so it can be unit-tested without a browser.
//
//   parseFailOn('serious,critical')  -> ['serious', 'critical']   (throws on an unknown or empty impact)
//   blockingFindings(findings, failOn)
//     without failOn: every finding blocks (the default behaviour of a11y.mjs)
//     with failOn:    axe violations whose impact is listed block, and so does an audit run that could not complete.
//                     Every other finding (focus, traps, order, target, headings, lower-impact axe) is reported only.

export const IMPACTS = ['minor', 'moderate', 'serious', 'critical']

export function parseFailOn(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('--fail-on needs a value, e.g. --fail-on=serious,critical')
  const list = value.split(',').map((s) => s.trim()).filter(Boolean)
  if (!list.length) throw new Error('--fail-on needs at least one impact, e.g. --fail-on=serious,critical')
  const bad = list.filter((s) => !IMPACTS.includes(s))
  if (bad.length) throw new Error(`--fail-on: unknown impact ${bad.join(', ')} (use ${IMPACTS.join(', ')})`)
  return [...new Set(list)]
}

// A gate that could not check one of its impacts must not pass. Returns the reason to refuse, or null.
//   gateConflict(failOn, { skip: ['axe', ...], impact: 'serious' })
export function gateConflict(failOn, { skip = [], impact = 'minor' } = {}) {
  if (!failOn) return null
  if (skip.includes('axe')) return '--fail-on cannot be combined with --skip=axe: no axe findings would be checked'
  const min = IMPACTS.indexOf(impact)
  const hidden = failOn.filter((i) => IMPACTS.indexOf(i) < min)
  if (hidden.length) return `--fail-on=${hidden.join(',')} is below --impact=${impact}: those findings would not be checked`
  return null
}

export function blockingFindings(findings, failOn) {
  if (!failOn) return findings
  return findings.filter((f) =>
    (f.check.startsWith('axe:') && failOn.includes(f.impact)) || f.check === 'audit')
}
