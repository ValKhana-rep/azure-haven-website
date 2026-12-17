// The icon sprite decision in tools/build.mjs: a page needs it when any rendered part (body, header or footer) uses an icon.
// Run: node --test tools/tests/sprite.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { usesSprite } from '../../src/lib/sprite.mjs'

const icon = '<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-menu"></use></svg>'

test('a body with an icon needs the sprite', () => {
  assert.equal(usesSprite(`<main>${icon}</main>`, '<header></header>', '<footer></footer>'), true)
})
test('an icon only in the footer still needs the sprite (the body alone is not enough)', () => {
  assert.equal(usesSprite('<main><p>text</p></main>', '<header></header>', `<footer>${icon}</footer>`), true)
})
test('an icon only in the header still needs the sprite', () => {
  assert.equal(usesSprite('<main><p>text</p></main>', `<header>${icon}</header>`, '<footer></footer>'), true)
})
test('no icon anywhere: no sprite bytes', () => {
  assert.equal(usesSprite('<main><p>text</p></main>', '<header><a href="#main">Skip</a></header>', '<footer></footer>'), false)
})
test('a link to an in-page anchor is not an icon', () => {
  assert.equal(usesSprite('<a href="#contact">Contact</a>', '<use>', undefined, null), false)
})
test('missing parts are treated as empty', () => {
  assert.equal(usesSprite(), false)
  assert.equal(usesSprite(undefined, null), false)
})
