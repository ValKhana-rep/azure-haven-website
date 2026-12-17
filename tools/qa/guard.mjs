#!/usr/bin/env node
// Build guard: keeps the public site and the connected build apart. Run after each build; exit 1 when a rule is broken.
//
//   node tools/qa/guard.mjs public site                 the committed public site
//   node tools/qa/guard.mjs connected dist-connected    the connected build (never committed)
//
// Both targets: no IPv4 address written as a dotted quad that starts with 100 (the Hub's address is never in a
//   build), and no port 809x (the Hub's port is never in a build). The pattern is the full dotted quad with word
//   boundaries, so "100.5px" and "version 100." do not match.
// public:    also no "/help/" anywhere (the public site never links to the Hub), and no fetch( in any .js file.
// connected: also no fetch( or XMLHttpRequest in any .js or .html file. The Hub links are the only links to it.
// "fetch(" in a comment does not count: the scripts describe their own rules in comments. Strings and comments are
// told apart by a small lexer (see stripJsComments), not a parser; a regex literal holding a quote can confuse it.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const IPV4 = /\b100\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/
export const PORT_809 = /:809\d/
export const HUB_PATH = /\/help\//
export const FETCH_CALL = /\bfetch\s*\(/
export const XHR = /\bXMLHttpRequest\b/

const blank = (s) => s.replace(/[^\n]/g, ' ')

/**
 * The JavaScript with every // line comment and /* block comment *\/ replaced by spaces (line breaks kept, so line
 * numbers hold). String literals ('...', "...") and template literals are copied as they are, so "https://x" survives.
 */
export function stripJsComments(src) {
  let out = ''
  let i = 0
  while (i < src.length) {
    const c = src[i]
    const next = src[i + 1]
    if (c === '/' && next === '/') {
      const end = src.indexOf('\n', i)
      const stop = end === -1 ? src.length : end
      out += blank(src.slice(i, stop))
      i = stop
    } else if (c === '/' && next === '*') {
      const close = src.indexOf('*/', i + 2)
      const stop = close === -1 ? src.length : close + 2
      out += blank(src.slice(i, stop))
      i = stop
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1
      while (j < src.length && src[j] !== c && !(c !== '`' && src[j] === '\n')) j += src[j] === '\\' ? 2 : 1
      const stop = Math.min(j + 1, src.length)
      out += src.slice(i, stop)
      i = stop
    } else {
      out += c
      i++
    }
  }
  return out
}

/** Every file under dir, as absolute paths, in sorted order. */
function listFiles(dir) {
  const found = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...listFiles(abs))
    else if (entry.isFile()) found.push(abs)
  }
  return found
}

/** Problems in one file's text: [{ line, rule, match }]. Pure. */
export function scanText(file, text, rules) {
  const isJs = /\.m?js$/i.test(file)
  const isHtml = /\.html?$/i.test(file)
  const problems = []
  const subject = isJs ? stripJsComments(text) : text
  for (const rule of rules) {
    if (rule.kinds && !rule.kinds.some((k) => (k === 'js' ? isJs : k === 'html' ? isHtml : false))) continue
    const re = new RegExp(rule.re.source, 'g')
    for (const m of subject.matchAll(re)) {
      const line = subject.slice(0, m.index).split('\n').length
      problems.push({ line, rule: rule.name, match: m[0] })
    }
  }
  return problems
}

/** The rules for each target. kinds: which file types a rule reads (all files when absent). */
export const RULES = {
  public: [
    { name: 'no /help/ link in the public site', re: HUB_PATH },
    { name: 'no 100.x.x.x IPv4 address', re: IPV4 },
    { name: 'no :809x port', re: PORT_809 },
    { name: 'no fetch( in a script', re: FETCH_CALL, kinds: ['js'] },
  ],
  connected: [
    { name: 'no 100.x.x.x IPv4 address', re: IPV4 },
    { name: 'no :809x port', re: PORT_809 },
    { name: 'no fetch( in a script or page', re: FETCH_CALL, kinds: ['js', 'html'] },
    { name: 'no XMLHttpRequest in a script or page', re: XHR, kinds: ['js', 'html'] },
  ],
}

/** Scan every file under dir with the rules for target. Returns { files, problems: [{ file, line, rule, match }] }. */
export function scanTree(dir, target) {
  if (!RULES[target]) throw new Error(`unknown target "${target}" (use public or connected)`)
  const files = listFiles(dir)
  const problems = []
  for (const abs of files) {
    const text = fs.readFileSync(abs, 'latin1') // byte-exact, and safe for images and fonts
    for (const p of scanText(abs, text, RULES[target])) {
      problems.push({ file: path.relative(dir, abs).split(path.sep).join('/'), ...p })
    }
  }
  return { files: files.length, problems }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const [target, dir] = process.argv.slice(2)
  if (!RULES[target] || !dir) {
    console.error('usage: node tools/qa/guard.mjs <public|connected> <dir>')
    process.exit(2)
  }
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    console.error(`guard: ${dir} is not a folder`)
    process.exit(2)
  }
  const { files, problems } = scanTree(dir, target)
  if (files === 0) {
    console.error(`guard: ${dir} is empty; nothing to check`)
    process.exit(2)
  }
  for (const p of problems) console.log(`FAILED  ${dir}/${p.file}:${p.line}  ${p.rule}: "${p.match}"`)
  if (problems.length) {
    console.log(`guard ${target}: ${problems.length} problem(s) in ${dir}`)
    process.exit(1)
  }
  console.log(`guard ${target}: ok, ${files} file(s) in ${dir}`)
}
