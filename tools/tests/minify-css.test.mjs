// Unit tests for tools/minify-css.mjs. Run: node --test tools/tests/minify-css.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { minifyCss } from '../minify-css.mjs'

test('comments are dropped and whitespace collapses', () => {
  assert.equal(minifyCss('/* x */ a {  color : red ;  }\n\n b > c  ,  d { margin: 0 }'), 'a{color :red}b>c,d{margin:0}')
})

test('calc() keeps the spaces its operators need', () => {
  assert.equal(minifyCss('a { width: calc(100% - 2rem); }'), 'a{width:calc(100% - 2rem)}')
})

test('strings are copied verbatim, including comment-like text and spaces', () => {
  assert.equal(minifyCss('a::after { content: "  /* not a comment */  x " ; }'), 'a::after{content:"  /* not a comment */  x "}')
  assert.equal(minifyCss("a { font-family: 'Hanken  Grotesk' }"), "a{font-family:'Hanken  Grotesk'}")
})

test('url() is copied verbatim, quoted or not', () => {
  assert.equal(minifyCss('a { background: url( "x y.png" ) }'), 'a{background:url( "x y.png" )}')
  assert.equal(minifyCss('a { background: url(data:image/svg+xml;utf8,<svg a="1"/>) }'), 'a{background:url(data:image/svg+xml;utf8,<svg a="1"/>)}')
})

test('@layer and @media keep the space before a parenthesis', () => {
  assert.equal(minifyCss('@layer a, b;\n@media screen and (min-width: 40rem) { a { b: c } }'), '@layer a,b;@media screen and (min-width:40rem){a{b:c}}')
})

test('escapes are kept and the last declaration loses its semicolon', () => {
  assert.equal(minifyCss('.a\\:b { x: 1; y: 2; }'), '.a\\:b{x:1;y:2}')
})

test('descendant selectors keep their space', () => {
  assert.equal(minifyCss('a :hover { x: 1 }'), 'a :hover{x:1}')
})
