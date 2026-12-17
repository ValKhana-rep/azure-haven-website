#!/usr/bin/env node
// One command: build the site, run every check, print one summary table.
//   node tools/check.mjs            everything (browser checks take a few minutes)
//   node tools/check.mjs --quick    build, facts, images and unit tests only (no browser)
//   node tools/check.mjs --only=facts,a11y     run only these steps
//   node tools/check.mjs --verbose  print each step's full output, not just its tail on failure
// Steps: build, images, facts, unit, concierge, booking, a11y, layout. booking runs alone; a11y and layout then run in parallel.
// Exit 0 only if every step that ran passed.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const quick = args.includes('--quick')
const verbose = args.includes('--verbose')
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean)
const env = { ...process.env, DISABLE_TELEMETRY: '1', DO_NOT_TRACK: '1' }

const run = (cmd, argv) => new Promise((resolve) => {
  const t0 = Date.now()
  const p = spawn(process.execPath, [cmd, ...argv], { cwd: ROOT, env })
  let out = ''
  p.stdout.on('data', (d) => { out += d })
  p.stderr.on('data', (d) => { out += d })
  p.on('error', (e) => resolve({ code: 2, out: String(e), ms: Date.now() - t0 }))
  p.on('close', (code) => resolve({ code: code ?? 2, out, ms: Date.now() - t0 }))
})

// content/images.json must match site/assets/img exactly, and files marked use:false must not be referenced
function images() {
  const dir = path.join(ROOT, 'site/assets/img')
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/images.json'), 'utf8'))
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.webp'))
  const bad = []
  for (const f of files) if (!meta[f]) bad.push(`no entry for ${f}`)
  for (const k of Object.keys(meta)) if (!files.includes(k)) bad.push(`entry for missing file ${k}`)
  for (const [k, m] of Object.entries(meta)) {
    if (!files.includes(k)) continue
    if (!m.alt || m.alt.length < 20) bad.push(`${k}: alt text missing or too short`)
    if (!m.focal || m.focal.x == null || m.focal.y == null) bad.push(`${k}: no focal point`)
    if (fs.statSync(path.join(dir, k)).size !== m.bytes) bad.push(`${k}: bytes differ from file (re-measure)`)
  }
  const banned = Object.keys(meta).filter((k) => meta[k].use === false).map((k) => k.replace(/-\d+\.webp$/, ''))
  const pages = fs.readdirSync(path.join(ROOT, 'site')).filter((f) => f.endsWith('.html'))
  for (const p of pages) {
    const h = fs.readFileSync(path.join(ROOT, 'site', p), 'utf8')
    for (const b of new Set(banned)) if (new RegExp(`${b}-\\d+\\.webp`).test(h)) bad.push(`${p} uses ${b}, which is marked use:false`)
  }
  return { code: bad.length ? 1 : 0, out: bad.join('\n') || `${files.length} files match images.json`, ms: 0 }
}

const steps = [
  { id: 'build', run: () => run('tools/build.mjs', []), stage: 0 },
  { id: 'images', run: async () => images(), stage: 1 },
  { id: 'facts', run: () => run('tools/qa/facts.mjs', []), stage: 1 },
  { id: 'unit', run: () => run('--test', ['tools/tests/booking-core.test.mjs']), stage: 1, node: true },
  { id: 'concierge', run: () => run('tools/tests/concierge.test.mjs', []), stage: 1 },
  { id: 'booking', run: () => run('tools/qa/booking.e2e.mjs', []), stage: 2, browser: true }, // alone: timing-sensitive, flaky when other browsers compete
  { id: 'a11y', run: () => run('tools/qa/a11y.mjs', []), stage: 3, browser: true },
  { id: 'layout', run: () => run('tools/qa/layout.mjs', ['--no-shots']), stage: 3, browser: true },
]
const selected = steps.filter((s) => (only.length ? only.includes(s.id) : !(quick && s.browser)))
const results = []
for (const stage of [0, 1, 2, 3]) {
  const group = selected.filter((s) => s.stage === stage)
  const rs = await Promise.all(group.map(async (s) => ({ id: s.id, ...(await s.run()) })))
  results.push(...rs)
  if (stage === 0 && rs[0] && rs[0].code !== 0) break // nothing else means anything without a build
}

const lastLine = (out) => {
  const lines = out.split('\n').map((l) => l.trim()).filter(Boolean)
  return (lines.reverse().find((l) => /fail|ok|pass|result|error|\d+ (tests?|problem|finding)/i.test(l)) || lines[0] || '').slice(0, 90)
}
console.log('')
for (const r of results) {
  if (r.code !== 0 || verbose) console.log(`---- ${r.id} (exit ${r.code}) ----\n${r.out.split('\n').slice(verbose ? 0 : -30).join('\n')}\n`)
}
console.log('step        result  time   detail')
for (const r of results) console.log(`${r.id.padEnd(11)} ${(r.code === 0 ? 'PASS' : 'FAIL').padEnd(7)} ${(r.ms ? (r.ms / 1000).toFixed(0) + 's' : '-').padEnd(6)} ${lastLine(r.out)}`)
const failed = results.filter((r) => r.code !== 0)
console.log(failed.length ? `\ncheck: FAILED (${failed.map((r) => r.id).join(', ')})` : '\ncheck: ALL PASSED')
process.exit(failed.length ? 1 : 0)
