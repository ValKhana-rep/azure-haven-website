#!/usr/bin/env node
// One command: run the same checks CI runs, plus the browser audits, and print one summary table.
//
//   node tools/check.mjs                      CI parity: the blocking group below, then the audits (never blocking)
//   node tools/check.mjs --quick              the blocking group without browser steps (booking e2e); audits skipped too
//   node tools/check.mjs --only=tests,facts   run only these steps (ids: build, freshness, tests, facts, images, booking, a11y, layout,
//                                             and unit, concierge: the two test scopes that tests already covers, for a quick run)
//   node tools/check.mjs --verbose            print each step's full output, not just its tail on failure
//
// Blocking (same as .github/workflows/ci.yml, plus the images check): build --strict, site/ matches a fresh build
// (nothing under site/ changed or untracked), unit tests (tools/tests/*.test.mjs), facts, booking end-to-end.
// Non-blocking, reported but never changes the exit code (CI runs these as informational too): a11y and layout audits.
//
// Exit codes: 0 every blocking step that ran passed; 1 a blocking step failed; 2 bad arguments (unknown flag or step,
// or an empty --only), nothing was run.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env, DISABLE_TELEMETRY: '1', DO_NOT_TRACK: '1' }

// ---------------------------------------------------------------- arguments
const USAGE = 'usage: node tools/check.mjs [--quick] [--verbose] [--only=<step>[,<step>...]]'
function parseArgs(argv) {
  const opts = { quick: false, verbose: false, only: null }
  for (const a of argv) {
    if (a === '--quick' || a === '--verbose') opts[a.slice(2)] = true
    else if (a.startsWith('--only=')) opts.only = a.slice(7).split(',').map((s) => s.trim()).filter(Boolean)
    else return { error: `unknown argument "${a}"\n${USAGE}` }
  }
  return opts
}
const parsed = parseArgs(process.argv.slice(2))

// ---------------------------------------------------------------- helpers
const run = (cmd, argv) => new Promise((resolve) => {
  const t0 = Date.now()
  const p = spawn(process.execPath, [cmd, ...argv], { cwd: ROOT, env })
  let out = ''
  p.stdout.on('data', (d) => { out += d })
  p.stderr.on('data', (d) => { out += d })
  p.on('error', (e) => resolve({ code: 2, out: String(e), ms: Date.now() - t0 }))
  p.on('close', (code) => resolve({ code: code ?? 2, out, ms: Date.now() - t0 }))
})

// site/ must equal a fresh build: no modified, deleted or untracked file under site/ (same test as CI).
function freshness() {
  return new Promise((resolve) => {
    const p = spawn('git', ['status', '--porcelain', '--untracked-files=all', '--', 'site/'], { cwd: ROOT, env })
    let out = ''
    let err = ''
    p.stdout.on('data', (d) => { out += d })
    p.stderr.on('data', (d) => { err += d })
    p.on('error', (e) => resolve({ code: 2, out: `git is not available: ${e.message}`, ms: 0 }))
    p.on('close', (code) => {
      if (code !== 0) return resolve({ code: 2, out: err.trim() || 'git status failed', ms: 0 })
      const changes = out.trim()
      if (!changes) return resolve({ code: 0, out: 'site/ matches a fresh build', ms: 0 })
      resolve({
        code: 1,
        out: `${changes}\nsite/ is out of date: run 'node tools/build.mjs' and commit every change under site/ (new files included).`,
        ms: 0,
      })
    })
  })
}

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

// ---------------------------------------------------------------- steps
// stage: 0 build (nothing runs without it); 1 in parallel; 2 browser e2e alone (timing-sensitive); 3 audits in parallel.
// blocking: false means reported but never changes the exit code.
// inDefault: false means the step runs only when named with --only (unit and concierge are inside the tests step).
const steps = [
  { id: 'build', blocking: true, stage: 0, browser: false, run: () => run('tools/build.mjs', ['--strict']) },
  { id: 'freshness', blocking: true, stage: 1, browser: false, run: () => freshness() },
  { id: 'tests', blocking: true, stage: 1, browser: false, run: () => run('--test', ['tools/tests/*.test.mjs']) },
  { id: 'unit', blocking: true, stage: 1, browser: false, inDefault: false, run: () => run('--test', ['tools/tests/booking-core.test.mjs']) },
  { id: 'concierge', blocking: true, stage: 1, browser: false, inDefault: false, run: () => run('tools/tests/concierge.test.mjs', []) },
  { id: 'facts', blocking: true, stage: 1, browser: false, run: () => run('tools/qa/facts.mjs', []) },
  { id: 'images', blocking: true, stage: 1, browser: false, run: async () => images() },
  { id: 'booking', blocking: true, stage: 2, browser: true, run: () => run('tools/qa/booking.e2e.mjs', []) }, // alone: flaky when other browsers compete
  { id: 'a11y', blocking: false, stage: 3, browser: true, run: () => run('tools/qa/a11y.mjs', []) },
  { id: 'layout', blocking: false, stage: 3, browser: true, run: () => run('tools/qa/layout.mjs', ['--no-shots']) },
]
const ALL_IDS = steps.map((s) => s.id)

if (parsed.error) {
  console.error(`check: ${parsed.error}`)
  process.exit(2)
}
if (parsed.only !== null) {
  if (!parsed.only.length) {
    console.error(`check: --only needs at least one step id\nsteps: ${ALL_IDS.join(', ')}`)
    process.exit(2)
  }
  const unknown = parsed.only.filter((id) => !ALL_IDS.includes(id))
  if (unknown.length) {
    console.error(`check: unknown step${unknown.length > 1 ? 's' : ''} in --only: ${unknown.join(', ')}\nsteps: ${ALL_IDS.join(', ')}`)
    process.exit(2)
  }
}

const selected = steps.filter((s) => {
  if (parsed.only) return parsed.only.includes(s.id)
  if (s.inDefault === false) return false
  return !(parsed.quick && s.browser) // --quick: no browser steps (booking e2e and both audits)
})
const results = []
for (const stage of [0, 1, 2, 3]) {
  const group = selected.filter((s) => s.stage === stage)
  if (!group.length) continue
  if (stage > 0 && results.some((r) => r.id === 'build' && r.code !== 0)) {
    for (const s of group) results.push({ id: s.id, blocking: s.blocking, code: 2, out: 'not run: the build failed', ms: 0, skipped: true })
    continue
  }
  const rs = await Promise.all(group.map(async (s) => ({ id: s.id, blocking: s.blocking, ...(await s.run()) })))
  results.push(...rs)
}

// ---------------------------------------------------------------- report
const lastLine = (out) => {
  const lines = out.split('\n').map((l) => l.trim()).filter(Boolean)
  return (lines.reverse().find((l) => /fail|ok|pass|result|error|\d+ (tests?|problem|finding)/i.test(l)) || lines[0] || '').slice(0, 90)
}
console.log('')
for (const r of results) {
  if (r.skipped) continue
  if (r.code !== 0 || parsed.verbose) console.log(`---- ${r.id} (exit ${r.code}${r.blocking ? '' : ', non-blocking'}) ----\n${r.out.split('\n').slice(parsed.verbose ? 0 : -30).join('\n')}\n`)
}
console.log('step        gate         result  time   detail')
for (const r of results) {
  const gate = r.blocking ? 'blocking' : 'audit'
  const result = r.skipped ? 'SKIP' : r.code === 0 ? 'PASS' : r.blocking ? 'FAIL' : 'WARN'
  console.log(`${r.id.padEnd(11)} ${gate.padEnd(12)} ${result.padEnd(7)} ${(r.ms ? (r.ms / 1000).toFixed(0) + 's' : '-').padEnd(6)} ${r.skipped ? r.out : lastLine(r.out)}`)
}
const blockingFailed = results.filter((r) => r.blocking && r.code !== 0).map((r) => r.id)
const auditFailed = results.filter((r) => !r.blocking && r.code !== 0).map((r) => r.id)
if (blockingFailed.length) console.log(`\ncheck: FAILED (${blockingFailed.join(', ')})`)
else if (auditFailed.length) console.log(`\ncheck: PASSED (blocking steps); audits reported problems, not blocking: ${auditFailed.join(', ')}`)
else console.log('\ncheck: ALL PASSED')
process.exit(blockingFailed.length ? 1 : 0)
