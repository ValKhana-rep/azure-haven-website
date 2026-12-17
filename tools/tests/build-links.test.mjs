// Link and asset checks in tools/build.mjs, run on fixture pages in a temp folder (never touches site/).
// Covers both quote styles, unquoted values, srcset candidates, fragments, external URLs and head assets.
// Run: node --test tools/tests/build-links.test.mjs
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BUILD = path.join(ROOT, 'tools/build.mjs')
let tmp

before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-links-')) })
after(() => { fs.rmSync(tmp, { recursive: true, force: true }) })

/** A fixture folder: pages/<slug>.mjs for each entry, assets/ with the given files (text: { file: content }), no CSS. */
function fixture(name, pages, assetFiles = [], text = {}) {
  const dir = path.join(tmp, name)
  fs.mkdirSync(path.join(dir, 'pages'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'styles'), { recursive: true })
  for (const f of assetFiles) {
    fs.mkdirSync(path.dirname(path.join(dir, 'assets', f)), { recursive: true })
    fs.writeFileSync(path.join(dir, 'assets', f), text[f] ?? '')
  }
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true })
  for (const [slug, body] of Object.entries(pages)) {
    fs.writeFileSync(path.join(dir, 'pages', `${slug}.mjs`), [
      'export default {',
      `  slug: '${slug}', title: 'Fixture ${slug}', description: 'Fixture page ${slug} for the link check.',`,
      `  body: () => \`${body}\`,`,
      '}',
      '',
    ].join('\n'))
  }
  return dir
}

function build(dir, { assets = dir } = {}) { // assets: the folder that holds assets/ (the site root)
  const r = spawnSync(process.execPath, [
    BUILD,
    `--pages=${path.join(dir, 'pages')}`,
    `--out=${path.join(dir, 'out')}`,
    `--styles=${path.join(dir, 'styles')}`,
    `--assets=${assets}`,
  ], { encoding: 'utf8' })
  return { code: r.status, warnings: r.stdout.split('\n').filter((l) => /^\s+warn\s/.test(l)).join('\n') }
}

describe('link and asset checks', () => {
  const fx = fixture('quotes', {
    a: '<section id="top"><p>'
      + `<a href='ghost.html'>single, missing page</a> `
      + `<a href="ghost2.html">double, missing page</a> `
      + `<a href=ghost3.html>unquoted, missing page</a> `
      + `<a href='b.html#nope'>single, missing fragment</a> `
      + `<a href="b.html#here">double, fragment ok</a> `
      + `<a href='b.html#here'>single, fragment ok</a> `
      + `<a href='#nowhere'>same page, missing fragment</a> `
      + `<a href='https://example.com/'>external</a> <a href='mailto:x@example.com'>mail</a> <a href='tel:+18765550100'>tel</a>`
      + '</p>'
      + `<img src='assets/img/gone.webp' alt=''><img src="assets/img/ok.webp" alt="">`
      + `<img srcset='assets/img/ok.webp 1x, assets/img/gone-2x.webp 2x' src='assets/img/ok.webp' alt=''>`
      + `<a href='assets/docs/missing.pdf'>download</a>`
      + `<script>var t = '<a href="ghost9.html">not markup to check</a>';</script>`
      + '</section>',
    b: '<section id="top"><h2 id="here">B</h2><p><a href="a.html">back</a></p></section>',
  }, ['img/ok.webp'])

  const { code, warnings } = build(fx)

  test('single-quoted and unquoted links are checked like double-quoted ones', () => {
    assert.match(warnings, /link "ghost\.html" points to a page that is not planned/)
    assert.match(warnings, /link "ghost2\.html" points to a page that is not planned/)
    assert.match(warnings, /link "ghost3\.html" points to a page that is not planned/)
    assert.match(warnings, /link "b\.html#nope": no id="nope" on b\.html/)
    assert.match(warnings, /link "#nowhere": no id="nowhere" on a\.html/)
  })

  test('missing images, srcset candidates and files linked from <a> are reported', () => {
    assert.match(warnings, /gone\.webp: missing/)
    assert.match(warnings, /gone-2x\.webp: missing/)
    assert.match(warnings, /missing\.pdf: missing/)
  })

  test('valid targets, external URLs, mailto:, tel: and markup inside script strings are not reported', () => {
    assert.doesNotMatch(warnings, /b\.html#top|b\.html#here|example\.com|mailto|tel:|ok\.webp|ghost9/)
  })

  test('the build still succeeds without --strict (broken links are warnings by default)', () => {
    assert.equal(code, 0)
  })
})

describe('SVG <use> references to files', () => {
  const sprite = '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="here"><rect/></symbol><!-- <symbol id="old"></symbol> --></svg>'
  const fx = fixture('use-files', {
    a: '<svg><use href="#local-only"></use><use href="assets/img/sprite.svg#here"></use>'
      + '<use href="assets/img/sprite.svg#absent"></use><use href="assets/img/sprite.svg#old"></use>'
      + '<use href="assets/img/missing.svg#here"></use></svg>',
  }, ['img/sprite.svg'], { 'img/sprite.svg': sprite })
  const { warnings } = build(fx)

  test('a file-backed <use> whose fragment id exists in that file is not reported', () => {
    assert.doesNotMatch(warnings, /sprite\.svg#here|sprite\.svg: missing/)
  })

  test('a file-backed <use> whose fragment id is not in that file is reported', () => {
    assert.match(warnings, /link "assets\/img\/sprite\.svg#absent": no id="absent" in assets\/img\/sprite\.svg/)
  })

  test('an id that is only commented out in the SVG file does not satisfy the fragment', () => {
    assert.match(warnings, /link "assets\/img\/sprite\.svg#old": no id="old" in assets\/img\/sprite\.svg/)
  })

  test('a file-backed <use> to a missing file is reported like any other missing asset', () => {
    assert.match(warnings, /missing\.svg: missing/)
  })
})

describe('ids for fragment links', () => {
  test('an id inside an HTML comment does not satisfy a fragment link, and a commented-out copy is not a duplicate', () => {
    const fx = fixture('commented-ids', {
      a: '<section id="top"><!-- <h2 id="gone">old</h2> --><p><a href="#gone">jump</a> <a href="b.html#gone">other page</a></p></section>',
      b: '<section id="top"><h2 id="here">B</h2><!-- <p id="here">old copy</p> --></section>',
    })
    const { warnings } = build(fx)
    assert.match(warnings, /link "#gone": no id="gone" on a\.html/)
    assert.match(warnings, /link "b\.html#gone": no id="gone" on b\.html/)
    assert.doesNotMatch(warnings, /duplicate id/)
  })

  test('an id in single quotes satisfies a fragment link, as the link check reads single-quoted links', () => {
    const fx = fixture('single-quote-ids', {
      a: "<section id='top'><h2 id='sq'>Quoted</h2><p><a href='#sq'>jump</a></p></section>",
    })
    assert.doesNotMatch(build(fx).warnings, /no id="sq"/)
  })
})

describe('head assets', () => {
  const pages = { c: '<section><p>Head assets are checked on every page.</p></section>' }

  test('a missing favicon or script in <head> is reported once, for every page', () => {
    const dir = fixture('head-missing', pages, [])
    const { warnings } = build(dir)
    assert.match(warnings, /assets\/img\/favicon\.ico: missing \(used by every page\)/)
    assert.match(warnings, /assets\/img\/apple-touch-icon\.png: missing \(used by every page\)/)
    assert.match(warnings, /assets\/js\/chrome\.js: missing \(used by every page\)/)
  })

  test('the same head assets, once present, are not reported', () => {
    const files = ['img/favicon.ico', 'img/favicon-32.png', 'img/apple-touch-icon.png', 'img/icons.svg', 'js/chrome.js', 'js/concierge.js']
    const dir = fixture('head-present', pages, files)
    const { warnings } = build(dir)
    assert.doesNotMatch(warnings, /favicon|apple-touch|chrome\.js|concierge\.js/)
  })
})
