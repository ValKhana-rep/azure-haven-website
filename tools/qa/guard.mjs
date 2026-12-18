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
//
// Ask Wren's AI path (connected only): assets/js/wren-ai.js must exist and is the one script allowed to call fetch(;
//   every .html page must have exactly one <meta name="wren-endpoint"> (one inside an HTML comment does not count), and
//   every such meta must have content exactly "/azure-haven/api/wren"; assets/data/wren-knowledge.json must exist, parse
//   as JSON and hold no IPv4 address, no :809x port and no "@example.test" address.
// public: none of the three (wren-ai.js, a wren-endpoint meta, wren-knowledge.json) may appear at all.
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
export const ANY_IPV4 = /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/
export const TEST_EMAIL = /@example\.test/

export const WREN_AI_JS = 'assets/js/wren-ai.js'
export const WREN_KNOWLEDGE = 'assets/data/wren-knowledge.json'
export const WREN_ENDPOINT = '/azure-haven/api/wren'
// Level 2 (S3-9): the connected reserve form creates a Helpdesk ticket through the native API. Connected build only.
export const RESERVE_TICKET_JS = 'assets/js/reserve-ticket.js'
export const HELPDESK_API = /\/api\/method\//
// A string that names a host or an absolute URL: forbidden in reserve-ticket.js (same-origin paths only).
export const ABSOLUTE_URL_IN_STRING = /(["'`])(?:https?:)?\/\/[^"'`]*/

// The call panel (S2-4), connected build only. The token request goes through wren-ai.js (the one script that makes network
// requests); the vendored livekit-client UMD contains one fetch( of its own. Nothing else may. The vendor files are pinned
// by hash in src/lib/call-vendor.mjs; the public build carries none of them.
export const WREN_CALL_JS = 'assets/js/wren-call.js'
export const VENDOR_LIVEKIT = 'assets/js/vendor/livekit-client.umd.js'
export const VENDOR_CORE = 'assets/js/vendor/acc-call-core.js'
export const CONNECTED_HEADERS = '_headers'
// Anything that belongs to the call panel. The public site may contain none of it (its chip, its script, its token path,
// the LiveKit origins, the SDK and the core under any name).
export const CALL_UI = /wren-call|call-token|AccCall|LivekitClient|livekit|Call front desk|acc-call-core|wren__call|wren__chip--call|setCall|call-panel|audio-sink|call-mute|call-hangup|call-state|call-timer|call-hold|call-enable-audio/
export const CSP_META = /http-equiv\s*=\s*["']?Content-Security-Policy/i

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

/** The rules for each target. kinds: which file types a rule reads (all files when absent). allow: the paths
 * (relative to the scanned folder, with forward slashes) the rule does not apply to. */
export const RULES = {
  public: [
    { name: 'no /help/ link in the public site', re: HUB_PATH },
    { name: 'no 100.x.x.x IPv4 address', re: IPV4 },
    { name: 'no :809x port', re: PORT_809 },
    { name: 'no fetch( in a script', re: FETCH_CALL, kinds: ['js'] },
    { name: 'no Helpdesk API call in the public site', re: HELPDESK_API },
    { name: 'no call panel, chip, token path, LiveKit origin or SDK in the public site', re: CALL_UI },
    { name: 'no Content-Security-Policy meta in the public site (connected build only)', re: CSP_META },
  ],
  connected: [
    { name: 'no 100.x.x.x IPv4 address', re: IPV4 },
    { name: 'no :809x port', re: PORT_809 },
    { name: 'no fetch( in a script or page', re: FETCH_CALL, kinds: ['js', 'html'], allow: [WREN_AI_JS, RESERVE_TICKET_JS, VENDOR_LIVEKIT] },
    { name: 'no XMLHttpRequest in a script or page', re: XHR, kinds: ['js', 'html'] },
  ],
}

/** The value of attribute name in one start tag ("...", '...' or bare), or null when the tag lacks it. */
function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'))
  return m ? (m[1] ?? m[2] ?? m[3]) : null
}

/** Every <meta name="wren-endpoint"> in a page: [{ line, content }] (content is null when absent). Pure. */
export function wrenEndpointMetas(text) {
  const found = []
  for (const m of text.matchAll(/<meta\b[^>]*>/gi)) {
    if ((attr(m[0], 'name') ?? '').trim().toLowerCase() !== 'wren-endpoint') continue
    found.push({ line: text.slice(0, m.index).split('\n').length, content: attr(m[0], 'content') })
  }
  return found
}

/** Problems in the Wren knowledge file's text (connected build): [{ line, rule, match }]. Pure. */
export function checkWrenKnowledge(text) {
  try {
    JSON.parse(text)
  } catch (err) {
    return [{ line: 1, rule: 'wren-knowledge.json must parse as JSON', match: String(err.message).slice(0, 80) }]
  }
  return scanText(WREN_KNOWLEDGE, text, [
    { name: 'no IPv4 address in wren-knowledge.json', re: ANY_IPV4 },
    { name: 'no :809x port in wren-knowledge.json', re: PORT_809 },
    { name: 'no @example.test address in wren-knowledge.json', re: TEST_EMAIL },
  ])
}

/** Ask Wren's AI rules for one file (rel: its path in the build, forward slashes): [{ line, rule, match }]. */
function wrenProblems(rel, text, target) {
  const problems = []
  const isHtml = /\.html?$/i.test(rel)
  if (target === 'public') {
    if (rel === WREN_CALL_JS || rel.startsWith('assets/js/vendor/') || rel === CONNECTED_HEADERS) {
      problems.push({ line: 1, rule: 'no call panel files in the public site', match: rel })
    }
    if (rel === WREN_AI_JS) problems.push({ line: 1, rule: 'no wren-ai.js in the public site', match: rel })
    if (rel === WREN_KNOWLEDGE) problems.push({ line: 1, rule: 'no wren-knowledge.json in the public site', match: rel })
    if (rel === RESERVE_TICKET_JS) problems.push({ line: 1, rule: 'no reserve-ticket.js in the public site', match: rel })
    if (isHtml) {
      for (const m of wrenEndpointMetas(text)) {
        problems.push({ line: m.line, rule: 'no wren-endpoint meta in the public site', match: m.content ?? '' })
      }
    }
  } else if (target === 'connected') {
    // Every full page (one with an <html> tag) carries exactly one CSP meta; a fragment in a test fixture does not.
    if (isHtml && /<html\b/i.test(text)) {
      const csp = text.match(/<meta\s+http-equiv\s*=\s*["']?Content-Security-Policy["']?[^>]*>/gi) || []
      if (csp.length !== 1) problems.push({ line: 1, rule: 'every connected page must have exactly one Content-Security-Policy meta', match: `found ${csp.length}` })
    }
    if (rel === WREN_KNOWLEDGE) problems.push(...checkWrenKnowledge(Buffer.from(text, 'latin1').toString('utf8')))
    if (rel === RESERVE_TICKET_JS) {
      // the request goes to a same-origin path only: no host, no protocol-relative URL, in the script's strings
      problems.push(...scanText(RESERVE_TICKET_JS, text, [{ name: 'no absolute URL in reserve-ticket.js', re: ABSOLUTE_URL_IN_STRING, kinds: ['js'] }]))
    }
    if (isHtml) {
      const live = wrenEndpointMetas(text.replace(/<!--[\s\S]*?-->/g, blank))
      if (live.length !== 1) {
        problems.push({ line: live[1]?.line ?? 1, rule: 'every page must have exactly one wren-endpoint meta', match: `found ${live.length}` })
      }
      for (const m of wrenEndpointMetas(text)) {
        if (m.content !== WREN_ENDPOINT) {
          problems.push({ line: m.line, rule: `wren-endpoint meta content must be "${WREN_ENDPOINT}"`, match: m.content ?? '(none)' })
        }
      }
    }
  }
  return problems
}

/** Scan every file under dir with the rules for target. Returns { files, problems: [{ file, line, rule, match }] }. */
export function scanTree(dir, target) {
  if (!RULES[target]) throw new Error(`unknown target "${target}" (use public or connected)`)
  const files = listFiles(dir)
  const problems = []
  for (const abs of files) {
    const rel = path.relative(dir, abs).split(path.sep).join('/')
    const text = fs.readFileSync(abs, 'latin1') // byte-exact, and safe for images and fonts
    const rules = RULES[target].filter((r) => !r.allow || !r.allow.includes(rel))
    for (const p of scanText(abs, text, rules)) problems.push({ file: rel, ...p })
    for (const p of wrenProblems(rel, text, target)) problems.push({ file: rel, ...p })
  }
  if (target === 'connected') {
    const have = new Set(files.map((abs) => path.relative(dir, abs).split(path.sep).join('/')))
    for (const file of [WREN_AI_JS, WREN_KNOWLEDGE, RESERVE_TICKET_JS, WREN_CALL_JS, VENDOR_CORE, VENDOR_LIVEKIT, CONNECTED_HEADERS]) {
      if (!have.has(file)) problems.push({ file, line: 1, rule: `${path.posix.basename(file)} must exist in the connected build`, match: 'missing' })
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
