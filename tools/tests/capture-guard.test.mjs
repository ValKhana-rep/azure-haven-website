import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { resolveOutDir, canUseOutFolder, isInsideFolder, OUT_MARKER } from '../qa/capture-core.mjs'

// A fake repo root on the current drive, so the same cases run on Windows and POSIX.
const ROOT = path.join(path.parse(process.cwd()).root, 'azure-haven')
const SHOTS = path.join(ROOT, 'design', 'shots')

test('resolveOutDir: the default is design/shots/audit', () => {
  assert.deepEqual(resolveOutDir(ROOT, undefined), { ok: true, dir: path.join(SHOTS, 'audit') })
})

test('resolveOutDir: a subfolder of design/shots is accepted, relative to the repo root', () => {
  assert.deepEqual(resolveOutDir(ROOT, 'design/shots/mine'), { ok: true, dir: path.join(SHOTS, 'mine') })
  assert.deepEqual(resolveOutDir(ROOT, 'design/shots/a/b'), { ok: true, dir: path.join(SHOTS, 'a', 'b') })
  assert.equal(resolveOutDir(ROOT, path.join(SHOTS, 'x')).ok, true, 'an absolute path inside design/shots is fine')
})

test('resolveOutDir: site is refused (it would overwrite site/index.html)', () => {
  const r = resolveOutDir(ROOT, 'site')
  assert.equal(r.ok, false)
  assert.match(r.error, /inside design\/shots/)
  assert.equal(resolveOutDir(ROOT, 'site/').ok, false)
})

test('resolveOutDir: a path that climbs out with ../ is refused, including one that climbs back in', () => {
  assert.equal(resolveOutDir(ROOT, '../').ok, false)
  assert.equal(resolveOutDir(ROOT, '..').ok, false)
  assert.equal(resolveOutDir(ROOT, '../azure-haven/site').ok, false)
  assert.equal(resolveOutDir(ROOT, 'design/shots/../../site').ok, false)
})

test('resolveOutDir: an absolute path elsewhere is refused', () => {
  const elsewhere = path.join(path.parse(process.cwd()).root, 'elsewhere', 'out')
  assert.equal(resolveOutDir(ROOT, elsewhere).ok, false)
  assert.equal(resolveOutDir(ROOT, path.join(ROOT, 'site')).ok, false)
})

test('resolveOutDir: design/shots itself is refused, and so is a sibling with the same prefix', () => {
  assert.equal(resolveOutDir(ROOT, 'design/shots').ok, false)
  assert.equal(resolveOutDir(ROOT, 'design/shots/').ok, false)
  assert.equal(resolveOutDir(ROOT, 'design/shotsX').ok, false)
  assert.equal(resolveOutDir(ROOT, 'design').ok, false)
})

test('canUseOutFolder: missing, empty and harness-marked folders are fine; other content is not', () => {
  assert.equal(canUseOutFolder({ exists: false }), true)
  assert.equal(canUseOutFolder({ exists: true, fileNames: [] }), true)
  assert.equal(canUseOutFolder({ exists: true, fileNames: [OUT_MARKER, 'index.html'] }), true)
  assert.equal(canUseOutFolder({ exists: true, fileNames: ['notes.txt'] }), false)
})

test('isInsideFolder: strictly inside only; the folder itself and prefix siblings are not inside', () => {
  assert.equal(isInsideFolder(SHOTS, path.join(SHOTS, 'audit')), true)
  assert.equal(isInsideFolder(SHOTS, path.join(SHOTS, 'audit', 'index')), true)
  assert.equal(isInsideFolder(SHOTS, SHOTS), false)
  assert.equal(isInsideFolder(SHOTS, path.join(ROOT, 'site')), false)
  assert.equal(isInsideFolder(SHOTS, path.join(SHOTS, '..', 'shotsX')), false)
})
