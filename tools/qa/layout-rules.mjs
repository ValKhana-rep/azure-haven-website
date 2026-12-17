// Pure rules behind tools/qa/layout.mjs. No DOM and no Node APIs in here: the browser side passes in computed style
// values and box sizes, so every rule can be unit tested in Node (tools/tests/layout-rules.test.mjs).
//
// layout.mjs cannot import this file inside the page, so it serialises every exported function into the audit
// (see RULES_SRC there). Each function must therefore be self-contained: it may call other functions in this file,
// and must not use module-level variables.

/** Computed `clip`, e.g. "rect(0px, 0px, 0px, 0px)", to {top, right, bottom, left} in px. Null for "auto" or anything unparseable. */
export function parseClipRect(value) {
  const m = /^rect\((.*)\)$/.exec(String(value ?? '').trim())
  if (!m) return null
  const parts = m[1].split(/[\s,]+/).filter(Boolean).map((p) => parseFloat(p))
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return null
  const [top, right, bottom, left] = parts
  return { top, right, bottom, left }
}

/**
 * Computed `clip-path: inset(...)` for a box of width x height. Returns the size left after the inset, in px,
 * or null when the value is not an inset() with plain px or % lengths (circle(), polygon(), none, ...).
 */
export function insetRemainder(value, width, height) {
  const m = /^inset\(([^)]*)\)$/.exec(String(value ?? '').trim())
  if (!m) return null
  const tokens = m[1].split(/\bround\b/)[0].trim().split(/\s+/).filter(Boolean)
  if (!tokens.length || tokens.length > 4) return null
  // CSS shorthand order: top, right, bottom, left; missing sides copy the opposite side.
  const sides = [tokens[0], tokens[1] ?? tokens[0], tokens[2] ?? tokens[0], tokens[3] ?? tokens[1] ?? tokens[0]]
  const px = (tok, dim) => {
    if (!/^-?\d*\.?\d+(px|%)$/.test(tok)) return NaN
    const n = parseFloat(tok)
    return tok.endsWith('%') ? (n / 100) * dim : n
  }
  const [top, right, bottom, left] = [
    px(sides[0], height), px(sides[1], width), px(sides[2], height), px(sides[3], width),
  ]
  if ([top, right, bottom, left].some(Number.isNaN)) return null
  return { width: width - left - right, height: height - top - bottom }
}

/**
 * Whether an element is visually hidden but still read by screen readers: the usual sr-only / .visually-hidden
 * pattern (clip rect of 1px or less, or clip-path: inset(50%)), or an overflow-clipped box that is 1px wide or tall.
 * For the overflow case the clipped axis must be the one that is 1px: a 1px-tall box with only overflow-x hidden is
 * a visible strip of text, not a hidden one. Both axes clipped counts either dimension.
 * `s` holds computed clip, clipPath, overflowX and overflowY; `box` holds the element's width and height in px.
 */
export function isVisuallyHiddenStyle(s, box) {
  const clip = parseClipRect(s.clip)
  if (clip && (clip.right - clip.left <= 1 || clip.bottom - clip.top <= 1)) return true
  const rest = insetRemainder(s.clipPath, box.width, box.height)
  if (rest && (rest.width <= 1 || rest.height <= 1)) return true
  const clipX = /hidden|clip/.test(s.overflowX ?? '')
  const clipY = /hidden|clip/.test(s.overflowY ?? '')
  if (clipX && clipY) return box.width <= 1 || box.height <= 1
  if (clipX) return box.width <= 1
  if (clipY) return box.height <= 1
  return false
}

/** Computed `position` value that pins an element to the viewport (fixed) or to its scroll container (sticky). */
export function isStuckPosition(position) {
  return position === 'fixed' || position === 'sticky'
}

/** `positions`: computed `position` of an element and each of its ancestors. True when any of them is fixed or sticky, i.e. site chrome. */
export function isFixedChrome(positions) {
  return positions.some((p) => isStuckPosition(p))
}

/**
 * Whether an overlap between two drawn items is a defect. Fixed and sticky chrome sits over scrolled content on purpose
 * (the phone Reserve bar, the header), so an overlap is reported only when both items are chrome (two fixed controls
 * covering one another) or neither is. Chrome over page content is skipped.
 */
export function isOverlapReportable(aIsChrome, bIsChrome) {
  return Boolean(aIsChrome) === Boolean(bIsChrome)
}

const FILE_WOFF2 = /^file:\/\/[^?#]+\.woff2$/
const FONT_CORS = /^Access to font at '(file:\/\/[^']+\.woff2)' from origin 'null' has been blocked by CORS policy\b/

/**
 * The .woff2 URL behind a font failure that only happens because the audit opens pages on file://, or null. Chromium
 * refuses every cross-origin font there, whatever the site does; over http the same fonts load. One refusal shows up as
 * two console errors and one failed request, and nothing else is recognised:
 *   { kind: 'console', text: "Access to font at 'file://….woff2' … blocked by CORS policy…" }
 *   { kind: 'console', text: 'Failed to load resource: net::ERR_FAILED', url: 'file://….woff2' }
 *   { kind: 'request', text: 'net::ERR_FAILED', url: 'file://….woff2' }
 * Only the first one says why. The other two read the same for any failure, so on their own they prove nothing: callers
 * go through withoutFileFontArtifacts, which pairs them with the first and checks that the font file exists.
 */
export function fileFontArtifact(pageUrl, { kind, text, url = '' }) {
  if (!/^file:/.test(pageUrl || '')) return null
  if (kind === 'console') {
    const cors = FONT_CORS.exec(text)
    if (cors) return cors[1]
    return text === 'Failed to load resource: net::ERR_FAILED' && FILE_WOFF2.test(url) ? url : null
  }
  return kind === 'request' && text === 'net::ERR_FAILED' && FILE_WOFF2.test(url) ? url : null
}

/**
 * One page's problems ({ kind, text, url }) without the fonts refused on file://. A generic ERR_FAILED is dropped only when
 * the same page also logged the CORS diagnostic for the same URL, in any order, so call this when the page is done.
 * `exists(url)` says whether the font file is there: a missing one is refused in exactly the same way and stays reported.
 */
export function withoutFileFontArtifacts(pageUrl, events, exists) {
  const refused = new Set()
  for (const e of events) {
    if (e.kind !== 'console' || !/^Access to font at /.test(e.text)) continue
    const font = fileFontArtifact(pageUrl, e)
    if (font && exists(font)) refused.add(font)
  }
  return events.filter((e) => !refused.has(fileFontArtifact(pageUrl, e)))
}
