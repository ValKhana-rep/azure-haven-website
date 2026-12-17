import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { rootRelative } from '../deploy/root-404.mjs'

test('relative URLs move under the base; fragments, root-relative and absolute URLs stay', () => {
  const html = '<a href="#main">Skip</a><a href="index.html">Home</a><link href="assets/css/site.css"><script src="assets/js/chrome.js"></script>' +
    '<a href="/help/">Hub</a><a href="https://x.example/">x</a><a href="mailto:a@b.example">m</a><a href="tel:+18768995492">t</a>' +
    '<img srcset="a-800.webp 800w, /b.webp 2x, https://c.example/c.webp 3x">'
  const out = rootRelative(html, '/azure-haven-website/')
  assert.match(out, /href="#main"/)
  assert.match(out, /href="\/azure-haven-website\/index\.html"/)
  assert.match(out, /href="\/azure-haven-website\/assets\/css\/site\.css"/)
  assert.match(out, /src="\/azure-haven-website\/assets\/js\/chrome\.js"/)
  assert.match(out, /href="\/help\/"/)
  assert.match(out, /href="https:\/\/x\.example\/"/)
  assert.match(out, /href="mailto:a@b\.example"/)
  assert.match(out, /href="tel:\+18768995492"/)
  assert.match(out, /srcset="\/azure-haven-website\/a-800\.webp 800w, \/b\.webp 2x, https:\/\/c\.example\/c\.webp 3x"/)
})

test('the real 404 page keeps no relative URL after the rewrite', () => {
  const out = rootRelative(fs.readFileSync(new URL('../../site/404.html', import.meta.url), 'utf8'), '/azure-haven-website/')
  const rel = [...out.matchAll(/\b(?:href|src)="([^"]*)"/g)].map((m) => m[1]).filter((u) => !/^([#/?]|[a-z][a-z0-9+.-]*:)/i.test(u))
  assert.deepEqual(rel, [])
})

test('a base without slashes on both ends is refused', () => {
  assert.throws(() => rootRelative('', 'azure-haven-website'))
  assert.throws(() => rootRelative('', '/azure-haven-website'))
})
