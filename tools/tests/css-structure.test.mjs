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

const SLUGS = ['index', 'offers', 'stay', 'spa', 'dining', 'experiences', 'haven', 'faq', 'contact', 'reserve', 'my-stays', 'policies', '404']

/**
 * A complete site (every expected page, the head assets and the icon sprite) with one stylesheet, so the only
 * warnings it can produce are the CSS ones. With a clean stylesheet it passes --strict.
 */
function cleanSite(css, { strict = false } = {}) {
  const dir = path.join(tmp, `site-${counter++}`)
  const pages = path.join(dir, 'pages')
  const styles = path.join(dir, 'styles')
  fs.mkdirSync(pages, { recursive: true })
  fs.mkdirSync(styles, { recursive: true })
  for (const slug of SLUGS) {
    const extra = slug === 'policies' ? '<h2 id="cancellation">Cancellation</h2><h2 id="accessibility">Accessibility</h2>' : ''
    fs.writeFileSync(path.join(pages, `${slug}.mjs`), [
      'export default {',
      `  slug: '${slug}', title: 'Fixture ${slug}', description: 'Fixture page ${slug} for the strict build.',`,
      `  body: () => \`<section id="top"><h1>Fixture ${slug}</h1>${extra}<p>Text for ${slug}.</p></section>\`,`,
      '}',
      '',
    ].join('\n'))
  }
  for (const f of ['img/favicon.ico', 'img/favicon-32.png', 'img/apple-touch-icon.png', 'fonts/HankenGrotesk-var.woff2', 'fonts/Spectral-300.woff2', 'js/chrome.js', 'js/concierge.js']) {
    fs.mkdirSync(path.dirname(path.join(dir, 'assets', f)), { recursive: true })
    fs.writeFileSync(path.join(dir, 'assets', f), '')
  }
  fs.writeFileSync(path.join(dir, 'assets/img/icons.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="i-x" viewBox="0 0 1 1"></symbol></svg>')
  fs.writeFileSync(path.join(styles, 'site.css'), css)
  const r = spawnSync(process.execPath, [
    BUILD,
    `--pages=${pages}`,
    `--out=${path.join(dir, 'out')}`,
    `--styles=${styles}`,
    `--assets=${dir}`,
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

  test('a declaration with no semicolon before a rule inside @layer is reported, not read as part of the selector', () => {
    const { text } = buildCss('@layer base { color: red\n.review { color: blue } }\n')
    const w = cssWarnings(text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:1: declaration outside any rule: "color: red"/)
  })

  test('a missing-semicolon declaration in a rule-only block is reported on its own line', () => {
    const { text } = buildCss('@layer base {\n  .a { top: 0 }\n  margin: 0\n  .b { top: 0 }\n}\n')
    assert.match(cssWarnings(text).join('\n'), /:3: declaration outside any rule: "margin: 0"/)
  })

  test('the descriptor block of @view-transition takes declarations', () => {
    assert.deepEqual(cssWarnings(buildCss('@view-transition {\n  navigation: auto;\n}\n').text), [])
  })

  test('selectors with pseudo-classes, pseudo-elements, :is(), :where(), :not(), :has() and attribute colons are not declarations', () => {
    const selectors = [
      'a:hover, a:focus-visible { color: red }',
      '.x::before { content: "a: b" }',
      ':is(.a, .b):not(.c) .d { top: 0 }',
      ':where(',
      '  .e,',
      '  .f:hover',
      ') > .g { top: 0 }',
      '[title="a: b"] { top: 0 }',
      '.k,',
      '[href^="https:"] { top: 0 }',
      'input[type="text"]:focus { top: 0 }',
      '.h:has(> .i) { top: 0 }',
      '.j:nth-child(2n+1) { top: 0 }',
    ]
    assert.deepEqual(cssWarnings(buildCss(['@layer base {', ...selectors.map((l) => `  ${l}`), '}', ''].join('\n')).text), [])
    assert.deepEqual(cssWarnings(buildCss([...selectors, ''].join('\n')).text), [])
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

describe('multiline at-rule preludes', () => {
  test('a multiline @container style() condition inside @layer passes --strict', () => {
    const css = [
      '@layer base {',
      '  @container style(',
      '    --layout: compact',
      '  ) {',
      '    .reserve { padding: 1rem }',
      '  }',
      '}',
      '',
    ].join('\n')
    const r = cleanSite(css, { strict: true })
    assert.equal(r.code, 0, r.text)
    assert.deepEqual(cssWarnings(r.text), [])
  })

  test('a multiline @supports condition inside @layer passes --strict', () => {
    const css = [
      '@layer base {',
      '  @supports (',
      '    display: grid',
      '  ) {',
      '    .x { display: grid }',
      '  }',
      '}',
      '',
    ].join('\n')
    const r = cleanSite(css, { strict: true })
    assert.equal(r.code, 0, r.text)
    assert.deepEqual(cssWarnings(r.text), [])
  })

  test('a multiline @media condition with rules passes --strict', () => {
    const css = '@media (\n  width > 40rem\n) {\n  .grid { display: grid }\n}\n'
    const r = cleanSite(css, { strict: true })
    assert.equal(r.code, 0, r.text)
    assert.deepEqual(cssWarnings(r.text), [])
  })

  test('a multiline @media condition with a colon in a feature passes --strict', () => {
    const css = '@media (\n  min-width: 40rem\n) {\n  .grid { display: grid }\n}\n'
    const r = cleanSite(css, { strict: true })
    assert.equal(r.code, 0, r.text)
    assert.deepEqual(cssWarnings(r.text), [])
  })

  test('the real orphan declaration in @layer is still reported', () => {
    const { text } = buildCss('@layer base { color: red\n.review { color: blue } }\n')
    const w = cssWarnings(text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:1: declaration outside any rule: "color: red"/)
  })

  test('a real orphan declaration right after a multiline @container condition is still reported', () => {
    const css = [
      '@layer base {',
      '  @container style(',
      '    --layout: compact',
      '  ) {',
      '    color: red',
      '    .review { color: blue }',
      '  }',
      '}',
      '',
    ].join('\n')
    const w = cssWarnings(buildCss(css).text)
    assert.equal(w.length, 1, w.join('\n'))
    assert.match(w[0], /:5: declaration outside any rule: "color: red"/)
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

describe('at-rules', () => {
  test('a block at-rule with no block inside @layer is reported', () => {
    const w = cssWarnings(buildCss('@layer base { @media (width > 1px) }\n').text)
    assert.equal(w.length, 1)
    assert.match(w[0], /:1: at-rule needs a block: "@media \(width > 1px\)"/)
  })

  test('every block at-rule that ends with ; instead of a block is reported', () => {
    const css = [
      '@supports (display: grid);',
      '@container card (width > 1px);',
      '@scope (.a);',
      '@starting-style;',
      '@font-face;',
      '@keyframes spin;',
      '@page;',
      '@property --x;',
      '@view-transition;',
      '',
    ].join('\n')
    assert.equal(cssWarnings(buildCss(css).text).length, 9)
  })

  test('@import, @charset, @namespace and the @layer statement end with ; and need no block', () => {
    const css = '@import url(a.css);\n@charset "UTF-8";\n@namespace svg url(http://www.w3.org/2000/svg);\n@layer tokens, base;\n@layer base { .a { top: 0 } }\n'
    assert.deepEqual(cssWarnings(buildCss(css).text), [])
  })
})

describe('exit codes', () => {
  test('a warning does not fail the build without --strict', () => {
    const r = buildCss('@layer base {\n  .a { color: red }\n}\n.leak { color: blue }\n')
    assert.ok(cssWarnings(r.text).length > 0)
    assert.notEqual(r.code, 1, 'no-strict build must not fail on warnings alone')
  })

  test('a complete site with a clean stylesheet passes --strict', () => {
    const r = cleanSite('@layer base {\n  .a { color: red }\n}\n', { strict: true })
    assert.equal(r.code, 0, r.text)
    assert.deepEqual(cssWarnings(r.text), [])
  })

  test('the same CSS defect on that complete site fails --strict with exit 1 and names the warning', () => {
    const r = cleanSite('@layer base {\n  .a { color: red }\n}\n.leak { color: blue }\n', { strict: true })
    assert.equal(r.code, 1, r.text)
    assert.match(r.text, /RESULT\s+FAILED in --strict mode: 1 warning\(s\)\./)
    assert.match(cssWarnings(r.text).join('\n'), /:4: rule outside every @layer: "\.leak"/)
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
