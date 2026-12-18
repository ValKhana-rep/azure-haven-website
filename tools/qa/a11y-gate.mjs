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
  const bad = list.filter((s) => !IMPACTS.includes(s))
  if (bad.length) throw new Error(`--fail-on: unknown impact ${bad.join(', ')} (use ${IMPACTS.join(', ')})`)
  return [...new Set(list)]
}

export function blockingFindings(findings, failOn) {
  if (!failOn) return findings
  return findings.filter((f) =>
    (f.check.startsWith('axe:') && failOn.includes(f.impact)) || f.check === 'audit')
}
