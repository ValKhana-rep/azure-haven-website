// The focus-order decisions of a11y.mjs, on their own so they can be tested. Pure: no browser, no files.

/**
 * Is `cur` in the column to the right of the one `prev` is in, inside a container marked data-reading-order="columns"?
 * The container has to be their nearest common ancestor, so the two columns are its own children: left one wholly left,
 * sharing height. Being side by side is not enough, because a step 2 placed before and left of step 1 looks the same:
 * the page's author states, by marking the container, that each column is read to its end before the next.
 * Runs in the page (a11y.mjs sends its source there), so it must not use anything outside itself.
 */
export function inNextColumn(prev, cur) {
  if (!prev || !prev.isConnected || prev.contains(cur) || cur.contains(prev)) return false
  let top = prev.parentElement
  while (top && !top.contains(cur)) top = top.parentElement
  if (!top || top.getAttribute('data-reading-order') !== 'columns') return false
  const under = (el) => { while (el.parentElement !== top) el = el.parentElement; return el.getBoundingClientRect() }
  const l = under(prev), n = under(cur)
  return l.right <= n.left && l.top < n.bottom && n.top < l.bottom
}

const ROW_TOLERANCE = 12

/**
 * The problem with moving focus from a to b, or null. Each is { rect: { dx, dy, w, h } in page px, fixed, nextColumn }.
 */
export function orderIssue(a, b) {
  if (a.fixed || b.fixed) return null
  const A = a.rect, B = b.rect
  const tolerance = Math.max(ROW_TOLERANCE, Math.min(A.h, B.h) / 2)
  const midA = A.dy + A.h / 2, midB = B.dy + B.h / 2
  // nested/overlapping boxes (button inside a card link area) are not a reading-order jump
  if (A.dx < B.dx + B.w && A.dx + A.w > B.dx && A.dy < B.dy + B.h && A.dy + A.h > B.dy) return null
  if (midB < midA - tolerance) return b.nextColumn ? null : `focus moves UP the page (${Math.round(A.dy)}px -> ${Math.round(B.dy)}px)`
  if (Math.abs(midA - midB) <= tolerance && B.dx + B.w / 2 < A.dx + A.w / 2 - 8) return 'focus moves LEFT along a row'
  return null
}
