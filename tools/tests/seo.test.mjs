// Head metadata from src/lib/seo.mjs. Run: node --test tools/tests/seo.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from '../../content/site-data.mjs'
import { headTags } from '../../src/lib/seo.mjs'

const ogType = (page) => headTags(page, data).html.match(/<meta property="og:type" content="([^"]*)">/)?.[1]

test('og:type is "website" on every page, including inner pages (a hotel site has no articles)', () => {
  for (const slug of ['index', 'stay', 'contact', 'policies', 'reserve', '404']) {
    assert.equal(ogType({ slug, title: 'Fixture', description: 'Fixture description.' }), 'website', slug)
  }
})
