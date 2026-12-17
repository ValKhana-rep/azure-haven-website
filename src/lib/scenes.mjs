// Generated SVG scenes for Azure Haven (DESIGN.md section 5, "Generated SVG art"). Build-time only (Node).
// The engraved sea-chart line of the spot drawings in chart.mjs: hairline strokes, a very light tint, and fine
// parallel hatching for tone instead of flat fills. No colour is written here. Strokes and fills are classes
// (sc-*), coloured in the experiences stylesheet from the tokens in 00-tokens.css; the strokes are non-scaling,
// so they stay hairline at any display size. Decorative (aria-hidden) unless `label` is given.
//
// Exports
//   scene(name, { label, cls })   the drawing as inline SVG, aria-hidden unless labelled
//   SCENES                        the names scene() knows
//   hatch(poly, angle, gap)       parallel engraved lines clipped to a convex polygon (exported for tests)
import { raw, esc } from './helpers.mjs'

const r1 = (n) => Math.round(n * 10) / 10
const pt = (p) => `${r1(p[0])} ${r1(p[1])}`
const cross = (u, v) => u[0] * v[1] - u[1] * v[0]

/** The part of the line through p in direction d that lies inside the convex polygon, or null. */
function clipLine(poly, p, d) {
  const ts = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const e = [b[0] - a[0], b[1] - a[1]]
    const ap = [a[0] - p[0], a[1] - p[1]]
    const den = cross(d, e)
    if (Math.abs(den) < 1e-9) continue
    const t = cross(ap, e) / den
    const s = cross(ap, d) / den
    if (s >= -1e-9 && s <= 1 + 1e-9) ts.push(t)
  }
  if (ts.length < 2) return null
  const t0 = Math.min(...ts)
  const t1 = Math.max(...ts)
  return [[p[0] + d[0] * t0, p[1] + d[1] * t0], [p[0] + d[0] * t1, p[1] + d[1] * t1]]
}

/** Parallel lines at `angle` (radians), `gap` apart, clipped to a convex polygon. Returns path data. */
export function hatch(poly, angle, gap) {
  const d = [Math.cos(angle), Math.sin(angle)]
  const n = [-d[1], d[0]]
  const offs = poly.map((v) => v[0] * n[0] + v[1] * n[1])
  const lo = Math.min(...offs)
  const hi = Math.max(...offs)
  let out = ''
  for (let o = Math.ceil(lo / gap) * gap; o <= hi; o += gap) {
    const seg = clipLine(poly, [n[0] * o, n[1] * o], d)
    if (seg) out += `M${pt(seg[0])}L${pt(seg[1])}`
  }
  return out
}

const ellipse = (cx, cy, rx, ry, n = 28) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })

// Sunrise Catamaran. A low sun on the horizon with ruled lines, a catamaran running right on a hatched sea:
// the near hull is a light tint with hatching under its bilge, the far hull is knocked out behind it, and the
// mast carries a mainsail and a jib. Drawn only from the copy: the boat leaves at first light for the reef.
const NEAR_HULL = [[24, 82], [92, 82], [99, 86], [72, 95], [34, 95], [25, 89]]
const FAR_HULL = NEAR_HULL.map(([x, y]) => [x + 9, y - 9])
const BRIDGE = [[40, 82], [84, 82], [93, 73], [49, 73]] // the cross-deck between the two hulls
const BILGE = [[24, 88], [99, 86], [72, 95], [34, 95], [25, 89]]
const MAIN = [[58, 36], [58, 80], [30, 80]]
const JIB = [[58, 36], [58, 80], [90, 80]]
const SUN = { cx: 22, cy: 70, r: 12 }
const sunRules = [3, 6].map((dy) => {
  const hw = Math.sqrt(SUN.r ** 2 - dy ** 2)
  return `M${r1(SUN.cx - hw)} ${SUN.cy - dy}H${r1(SUN.cx + hw)}`
}).join('')
const CATAMARAN_DAWN = `<path class="sc-rule" d="M4 70H116"/>
<path class="sc-contour" d="M4 74H116"/>
<path class="sc-tint sc-rule" d="M${SUN.cx - SUN.r} ${SUN.cy}A${SUN.r} ${SUN.r} 0 0 1 ${SUN.cx + SUN.r} ${SUN.cy}Z"/>
<path class="sc-hatch" d="${sunRules}"/>
<path class="sc-contour" d="M6 78H114M10 83H110M16 88H64M74 88H108M6 94H24M32 94H116M10 101H50M58 101H106M22 108H96"/>
<path class="sc-knock" d="M${FAR_HULL.map(pt).join('L')}Z"/>
<path class="sc-tint sc-rule" d="M${BRIDGE.map(pt).join('L')}Z"/>
<path class="sc-tint sc-rule" d="M${NEAR_HULL.map(pt).join('L')}Z"/>
<path class="sc-hatch" d="${hatch(BILGE, Math.PI / 3, 2.6)}"/>
<path class="sc-rule" d="M58 82V34M58 34l7 2.5-7 2.5"/>
<path class="sc-tint sc-rule" d="M${MAIN.map(pt).join('L')}Z"/>
<path class="sc-hatch" d="${hatch(MAIN, 1.0, 2.4)}"/>
<path class="sc-rule" d="M${JIB.map(pt).join('L')}Z"/>`

// Blue Hole & Falls. Rock ledges in contour lines above a notch, the falls as fine vertical strokes dropping
// into a pool, and the pool with its ripple contours. The copy is a guided morning at the falls; nothing else.
const POOL = ellipse(60, 92, 44, 13)
const ROCK_L = [[10, 40], [30, 40], [32, 96], [10, 96]] // the cliff masses either side of the falls
const ROCK_R = [[110, 40], [90, 40], [88, 96], [110, 96]]
const falls = [50, 53.5, 57, 60.5, 64, 67.5, 71].map((x, i) => {
  const end = 80 + (i % 3) * 2
  return `M${x} 34Q${x + (i % 2 ? 1.5 : -1.5)} 58 ${x} ${end}`
}).join('')
const FALLS_POOL = `<path class="sc-contour" d="M10 28Q30 24 46 28L74 28Q90 24 110 28M14 22Q30 18 46 22L74 22Q90 18 106 22M20 16Q34 12 46 16L74 16Q86 12 100 16"/>
<path class="sc-rule" d="M6 36Q30 30 46 34L74 34Q90 30 114 36"/>
<path class="sc-contour" d="M8 40C18 44 22 54 20 66S16 84 26 94M14 40C26 46 30 58 28 70S24 86 34 96M20 40C32 48 36 60 35 72S32 88 42 98"/>
<path class="sc-contour" d="M112 40C102 44 98 54 100 66S104 84 94 94M106 40C94 46 90 58 92 70S96 86 86 96M100 40C88 48 84 60 85 72S88 88 78 98"/>
<path class="sc-hatch" d="${hatch(ROCK_L, 1.1, 3)}${hatch(ROCK_R, 1.1, 3)}"/>
<path class="sc-hatch" d="${falls}"/>
<path class="sc-tint sc-rule" d="M${POOL.map(pt).join('L')}Z"/>
<path class="sc-hatch" d="${hatch(POOL, 0, 2.6)}"/>
<path class="sc-contour" d="M${ellipse(60, 92, 30, 8, 24).map(pt).join('L')}Z"/>
<path class="sc-contour" d="M${ellipse(60, 92, 18, 4.5, 20).map(pt).join('L')}Z"/>
<path class="sc-contour" d="M${ellipse(60, 92, 8, 2, 14).map(pt).join('L')}Z"/>`

const SCENE_ART = {
  'catamaran-dawn': CATAMARAN_DAWN,
  'falls-pool': FALLS_POOL,
}

export const SCENES = Object.keys(SCENE_ART)

/** An engraved scene. Decorative (aria-hidden) unless `label` is given, which makes it an image with that name. */
export function scene(name, { label = '', cls = '' } = {}) {
  const art = SCENE_ART[name]
  if (!art) throw new Error(`scene(): no drawing called "${name}". Known: ${SCENES.join(', ')}`)
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'
  return raw(`<svg class="spot spot--${name} ${esc(cls)}" viewBox="0 0 120 120" ${a11y} focusable="false">${art}</svg>`)
}
