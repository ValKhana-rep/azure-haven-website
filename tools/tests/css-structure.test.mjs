// CSS structure check in tools/build.mjs (scanCss): braces, declarations outside rules, rules leaking out of a layer.
// Each case writes one stylesheet to a temp folder and runs the build on that folder; the warnings name the problems.
// The fixture under tools/tests/fixtures/chrome-stray-brace is a copy of the broken 30-chrome.css header rule.
// Run: node --test tools/tests/css-structure.test.mjs
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BUILD = path.join(ROOT, 'tools/build.mjs')
const BUG_FIXTURE = path.join(ROOT, 'tools/tests/fixtures/chrome-stray-brace')
let tmp
let counter = 0

before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-css-')) })
after(() => { fs.rmSync(tmp, { recursive: true, force: true }) })

/** Builds a folder holding one stylesheet, with an empty pages folder. Returns the build result. */
function buildCss(css, { strict = false, name = 'site.css' } = {}) {
  const dir = path.join(tmp, `case-${counter++}`)
  const styles = path.join(dir, 'styles')
  fs.mkdirSync(styles, { recursive: true })
  fs.mkdirSync(path.join(dir, 'pages'))
  fs.writeFileSync(path.join(styles, name), css)
  const r = spawnSync(process.execPath, [
    BUILD,
    `--pages=${path.join(dir, 'pages')}`,
    `--out=${path.join(dir, 'out')}`,
    `--styles=${styles}`,
    `--assets=${path.join(dir, 'assets')}`,
    ...(strict ? ['--strict'] : []),
  ], { encoding: 'utf8' })
  return { code: r.status, text: `${r.stdout}${r.stderr}` }
}

/** The CSS warnings only: "  warn    <file>:<line>: <message>" lines. */
const cssWarnings = (text) => text.split('\n').filter((l) => /^\s+warn\s.*\.css:\d+: /.test(l)).map((l) => l.trim())

describe('braces', () => {
  test('balanced braces pass', () => {
    const { text } = buildCss('.a { color: red; .b { margin: 0 } }\n@layer base { .c { top: 0 } }\n')
    assert.deepEqual(cssWarnings(text), [])
  })

  test('a missing closing brace is reported where it was opened', () => {
    const { text } = buildCss('.a {\n  color: red;\n\n.b { top: 0 }\n')
    const w = cssWarnings(text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:1: this \{ is never closed/)
  })

  test('an extra closing brace is reported with its line', () => {
    const { text } = buildCss('.a { color: red }\n.b { top: 0 } }\n')
    const w = cssWarnings(text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:2: unexpected \} with no block open/)
  })

  test('braces inside comments and strings do not count', () => {
    const css = [
      '/* a stray { and } in a comment, and a lone } too */',
      '.a::after { content: "}{"; }',
      ".b[data-x='{'] { color: red; } /* } */",
      '.c { background: url("x}{.png"); }',
      '.d { background: url(a}b.png); }',
      '',
    ].join('\n')
    assert.deepEqual(cssWarnings(buildCss(css).text), [])
  })

  test('an unclosed comment is reported', () => {
    const { text } = buildCss('.a { color: red }\n/* never ends\n.b { top: 0 }\n')
    assert.ok(cssWarnings(text).some((w) => /comment is never closed/.test(w)), text)
  })
})

describe('declarations outside rules', () => {
  test('a top-level orphaned declaration is reported with its line', () => {
    const { text } = buildCss('.a { color: red }\n\ncolor: blue;\n.b { top: 0 }\n')
    const w = cssWarnings(text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:3: declaration outside any rule: "color: blue"/)
  })

  test('a declaration directly inside @layer is reported', () => {
    const { text } = buildCss('@layer base {\n  .a { color: red }\n  margin: 0;\n}\n')
    const w = cssWarnings(text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:3: declaration outside any rule: "margin: 0"/)
  })

  test('a declaration directly inside @media at top level is reported', () => {
    const { text } = buildCss('@media (width > 1px) {\n  padding: 0;\n}\n')
    assert.match(cssWarnings(text).join('\n'), /:2: declaration outside any rule: "padding: 0"/)
  })

  test('legitimate nesting passes: declarations in style rules, nested rules and at-rules, descriptors, keyframes', () => {
    const css = [
      '@layer base {',
      '  .card { color: red; & .title { font: 1em serif; } @media (width > 1px) { padding: 0 } }',
      '  .list { > li { margin: 0 } &:hover { color: blue } }',
      '}',
      '@property --gap { syntax: "<length>"; inherits: false; initial-value: 0px }',
      '@font-face { font-family: X; src: url(x.woff2) }',
      '@keyframes spin { from { transform: none } to { transform: rotate(1turn) } }',
      '',
    ].join('\n')
    assert.deepEqual(cssWarnings(buildCss(css).text), [])
  })
})

describe('layer boundaries', () => {
  test('a rule leaking after the opening layer closes is reported', () => {
    const { text } = buildCss('@layer base {\n  .a { color: red }\n}\n.leak { color: blue }\n')
    const w = cssWarnings(text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:4: rule outside every @layer: "\.leak"/)
  })

  test('a comment saying "unlayered" directly above a rule allows it', () => {
    const css = '@layer base {\n  .a { color: red }\n}\n/* unlayered on purpose: wins over the layers */\n.ok { color: blue }\n'
    assert.deepEqual(cssWarnings(buildCss(css).text), [])
  })

  test('further @layer blocks after the first one are not leaks', () => {
    const css = '@layer base { .a { color: red } }\n@layer utilities {\n  .b { top: 0 }\n}\n'
    assert.deepEqual(cssWarnings(buildCss(css).text), [])
  })

  test('a file that does not open with a layer block is not checked for leaks', () => {
    const css = '@layer tokens, base;\n.a { color: red }\n@layer base { .b { top: 0 } }\n'
    assert.deepEqual(cssWarnings(buildCss(css).text), [])
  })
})

describe('exit codes', () => {
  test('a warning does not fail the build without --strict', () => {
    const r = buildCss('@layer base {\n  .a { color: red }\n}\n.leak { color: blue }\n')
    assert.ok(cssWarnings(r.text).length > 0)
    assert.notEqual(r.code, 1, 'no-strict build must not fail on warnings alone')
  })

  test('the same warning fails the build with --strict', () => {
    const r = buildCss('@layer base {\n  .a { color: red }\n}\n.leak { color: blue }\n', { strict: true })
    assert.equal(r.code, 1)
    assert.match(r.text, /RESULT\s+FAILED in --strict mode/)
  })
})

describe('the broken 30-chrome.css fixture', () => {
  test('build --strict fails on the stray brace in the header rule', () => {
    const dir = path.join(tmp, 'bug')
    fs.mkdirSync(path.join(dir, 'pages'), { recursive: true })
    const r = spawnSync(process.execPath, [
      BUILD,
      `--pages=${path.join(dir, 'pages')}`,
      `--out=${path.join(dir, 'out')}`,
      `--styles=${BUG_FIXTURE}`,
      `--assets=${path.join(dir, 'assets')}`,
      '--strict',
    ], { encoding: 'utf8' })
    const text = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 1)
    assert.match(text, /RESULT\s+FAILED in --strict mode/)
    const w = cssWarnings(text).join('\n')
    assert.match(w, /30-chrome\.css:13: declaration outside any rule: "background: var\(--paper\)"/)
    assert.match(w, /30-chrome\.css:17: rule outside every @layer: "\.site-header\[data-scrolled="true"\]"/)
    assert.match(w, /30-chrome\.css:22: unexpected \} with no block open/)
  })
})

describe('the real stylesheets', () => {
  test('src/styles passes the CSS structure check', () => {
    const dir = path.join(tmp, 'real')
    fs.mkdirSync(path.join(dir, 'pages'), { recursive: true })
    const r = spawnSync(process.execPath, [
      BUILD,
      `--pages=${path.join(dir, 'pages')}`,
      `--out=${path.join(dir, 'out')}`,
      `--assets=${path.join(dir, 'assets')}`,
    ], { encoding: 'utf8' })
    assert.deepEqual(cssWarnings(`${r.stdout}${r.stderr}`), [])
  })
})
