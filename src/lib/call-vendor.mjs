// Pins for the vendored call core (src/connected/assets/js/vendor/, see its NOTICE.md). The connected build copies that
// folder into dist-connected/assets/js/vendor/ and fails when a pinned file is missing or its bytes differ.
// Pure apart from reading the folder: verifyVendor(dir) returns problems, it does not write or exit.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export const VENDOR_DIR = 'src/connected/assets/js/vendor'
/** Files the vendor folder must hold, with their SHA-256 (hex). */
export const VENDOR_PINS = Object.freeze({
  'acc-call-core.js': '568f0ef8c1a3e463fb813c02406edbdbfaab7f21c21e40a35dfccfa5b6dc4006',
  'acc-call-core.mjs': 'b7fd66f459578a5c2a7db08be4fb2e05058ed2dedc3cd1c263988936f3e6644c',
  'livekit-client.umd.js': '98f28b9999472f45fb933b1ee566fefb6abed399f8154345642fce8de4aa2494',
  'LICENSE-livekit-client': '09e8a9bcec8067104652c168685ab0931e7868f9c8284b66f5ae6edae5f1130b',
})
/** Other files allowed in the folder (documentation only; never pinned, never loaded by the page). */
export const VENDOR_EXTRA = Object.freeze(['NOTICE.md'])

export const sha256Hex = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')

/** Problems with a vendor folder: [string]. Empty when every pinned file matches and nothing unexpected is there. */
export function verifyVendor(dir) {
  const problems = []
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [`${path.basename(dir)} is missing`]
  for (const [name, pin] of Object.entries(VENDOR_PINS)) {
    const file = path.join(dir, name)
    if (!fs.existsSync(file)) {
      problems.push(`${name} is missing`)
      continue
    }
    if (sha256Hex(fs.readFileSync(file)) !== pin) problems.push(`${name} does not match its pinned SHA-256 (vendored files are never edited)`)
  }
  for (const name of fs.readdirSync(dir)) {
    if (!(name in VENDOR_PINS) && !VENDOR_EXTRA.includes(name)) problems.push(`${name} is not a pinned vendor file`)
  }
  return problems
}
