// Chart art for Azure Haven: one idea, a sea chart of the Negril coast and a curve that carries the day.
// Build-time only (Node). Every function returns html`` (see helpers.mjs). No colour is written here:
// every stroke and fill is a class, coloured in src/styles/40-chart.css from the tokens in 00-tokens.css.
//
// Exports
//   coastHero({ content, photo, photoAlt })  hero: generous photograph + chart card of western Jamaica
//   contourField({ seed, tone, cls })        decorative depth contours (aria-hidden)
//   compass({ cls })                         compass rose (aria-hidden)
//   scaleBar(m2)                             room size: visible "38 m²" + a bar of 10 m² blocks
//   durationMark(minutes, { label })         treatment length: visible "45 min" + a 15-minute tick rule
//   dayCurve(dayTimeline, { linkHref, headingLevel })  the day: an ordered list (complete with JS off),
//                                            enhanced by site/assets/js/day.js into tabs on the curve
//   routeMap({ caption })                    Negril to Montego Bay, with a locator of the whole island
//   spot(name, { label })                    engraved spot drawings: sea-grape, sorrel, catamaran,
//                                            falls-blue-hole, cocoa-coffee, soaking-pool, almond-tree
//   SPOTS                                    the list of spot names
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { html, raw, esc, img } from './helpers.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const IMG = path.join(ROOT, 'site/assets/img')
const r1 = (n) => Math.round(n * 10) / 10

/* ------------------------------------------------------------------ geometry */

/** Flatten an absolute SVG path (M, L, C, Z) into polylines. */
function flatten(d, steps = 10) {
  const tok = d.match(/[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi)
  const out = []
  let cur = null, cmd = null, i = 0, x = 0, y = 0
  const num = () => Number(tok[i++])
  while (i < tok.length) {
    if (/[MLCZ]/i.test(tok[i])) cmd = tok[i++].toUpperCase()
    if (cmd === 'M') { x = num(); y = num(); cur = [[x, y]]; out.push(cur); cmd = 'L' }
    else if (cmd === 'L') { x = num(); y = num(); cur.push([x, y]) }
    else if (cmd === 'C') {
      const a = [num(), num()], b = [num(), num()], e = [num(), num()]
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t
        cur.push([
          u * u * u * x + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * e[0],
          u * u * u * y + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * e[1],
        ])
      }
      ;[x, y] = e
    } else if (cmd === 'Z') { cur.closed = true; i = i }
  }
  return out
}

/** Points at even spacing along a closed polyline. */
function resample(poly, step) {
  const pts = [...poly, poly[0]], out = []
  let carry = 0
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1]
    const len = Math.hypot(bx - ax, by - ay)
    let t = carry
    while (t < len) { out.push([ax + ((bx - ax) * t) / len, ay + ((by - ay) * t) / len]); t += step }
    carry = t - len
  }
  return out
}

function inside(p, poly) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

function smooth(pts, win, passes = 2) {
  let a = pts
  const n = a.length
  for (let p = 0; p < passes; p++) {
    const b = new Array(n)
    for (let i = 0; i < n; i++) {
      let sx = 0, sy = 0
      for (let k = -win; k <= win; k++) { const q = a[(i + k + n) % n]; sx += q[0]; sy += q[1] }
      b[i] = [sx / (2 * win + 1), sy / (2 * win + 1)]
    }
    a = b
  }
  return a
}

/** Seaward offsets of a closed coastline: depth contours that follow the real shape of the coast. */
function offsets(poly, dists, step = 3) {
  const base = resample(poly, step)
  const n = base.length
  const normal = (i) => {
    const [ax, ay] = base[(i - 1 + n) % n], [bx, by] = base[(i + 1) % n]
    const l = Math.hypot(bx - ax, by - ay) || 1
    return [(by - ay) / l, -(bx - ax) / l]
  }
  // Pick the outward sign once, at a convex-ish point.
  const probe = base[0], nn = normal(0)
  const sign = inside([probe[0] + nn[0] * 2, probe[1] + nn[1] * 2], poly) ? -1 : 1
  return dists.map((d) => {
    const pre = smooth(base, Math.max(2, Math.round(d / step)), 2)
    const moved = pre.map((p, i) => { const q = normal(i); return [p[0] + sign * q[0] * d, p[1] + sign * q[1] * d] })
    return smooth(moved, Math.max(1, Math.round(d / (step * 2))), 1)
  })
}

/** Polyline -> path data, keeping only runs that fall inside a box (plus margin), smoothed with quadratics. */
function toPath(pts, box, closed = false) {
  const [bx, by, bw, bh] = box, m = 30
  const inBox = ([x, y]) => x > bx - m && x < bx + bw + m && y > by - m && y < by + bh + m
  const runs = []
  let run = null
  for (const p of pts) {
    if (inBox(p)) { if (!run) runs.push((run = [])); run.push(p) } else run = null
  }
  if (closed && runs.length > 1 && inBox(pts[0]) && inBox(pts.at(-1))) runs[0] = runs.pop().concat(runs[0])
  return runs.filter((r) => r.length > 2).map((r) => {
    let s = `M${r1(r[0][0])} ${r1(r[0][1])}`
    for (let i = 1; i < r.length - 1; i++) {
      const mx = (r[i][0] + r[i + 1][0]) / 2, my = (r[i][1] + r[i + 1][1]) / 2
      s += `Q${r1(r[i][0])} ${r1(r[i][1])} ${r1(mx)} ${r1(my)}`
    }
    s += `L${r1(r.at(-1)[0])} ${r1(r.at(-1)[1])}`
    return s
  }).join('')
}

/* ------------------------------------------------------------------ source maps */

let maps
function sourceMaps() {
  if (maps) return maps
  const read = (f) => fs.readFileSync(path.join(IMG, f), 'utf8')
  const paths = (s) => [...s.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1])
  const west = read('jamaica-west.svg'), whole = read('jamaica-map.svg')
  const [westCoast, westRoad] = paths(west)
  const [wholeCoast, wholeRoad] = paths(whole)
  // The two files draw the same outline at two scales. Fit west = whole * k + o from matching points.
  const a = flatten(wholeCoast, 1)[0], b = flatten(westCoast, 1)[0]
  const n = Math.min(a.length, b.length)
  let sx = 0, sy = 0, sX = 0, sY = 0, sxx = 0, sxX = 0, syy = 0, syY = 0
  for (let i = 0; i < n; i++) {
    sx += a[i][0]; sX += b[i][0]; sy += a[i][1]; sY += b[i][1]
    sxx += a[i][0] ** 2; sxX += a[i][0] * b[i][0]; syy += a[i][1] ** 2; syY += a[i][1] * b[i][1]
  }
  const kx = (n * sxX - sx * sX) / (n * sxx - sx * sx), ox = (sX - kx * sx) / n
  const ky = (n * syY - sy * sY) / (n * syy - sy * sy), oy = (sY - ky * sy) / n
  maps = {
    westCoast, westRoad, wholeCoast, wholeRoad,
    westPoly: flatten(westCoast, 12)[0],
    wholePoly: flatten(wholeCoast, 12)[0],
    wholeView: (whole.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 640 297.3',
    toWhole: ([X, Y]) => [(X - ox) / kx, (Y - oy) / ky],
  }
  return maps
}

/* Facts the maps carry (positions are the source files' own label points). */
const WEST = {
  negril: [78.3, 339.1],
  mbj: [535.2, 95.2],
  lucea: [269.7, 114.4],
  sav: [330.0, 392.4],
  minutes: [226.7, 257.8],
}

const FLARE = 'M0 0C-9-14-12-26 0-38C12-26 9-14 0 0Z' // chart light flare, the Haven's mark

/** Western Jamaica as an engraved chart. Decorative wrapper; text equivalents live in captions. */
function westChart({ view = [20, 36, 600, 414], compact = false, cls = '' } = {}) {
  const m = sourceMaps()
  const box = view
  const deep = offsets(m.westPoly, compact ? [7, 15, 26] : [6, 13, 22, 34, 50])
  const contours = deep.map((p, i) => `<path class="chart__depth chart__depth--${i}" d="${toPath(p, box, true)}"/>`).join('')
  const [nx, ny] = WEST.negril, [mx, my] = WEST.mbj
  const fsz = compact ? 21 : 17
  const label = (x, y, t, c = '', anchor = 'start') =>
    `<text class="chart__label ${c}" x="${x}" y="${y}" text-anchor="${anchor}" font-size="${fsz}">${esc(t)}</text>`
  return raw(`<svg class="chart chart--west ${esc(cls)}" viewBox="${view.join(' ')}" aria-hidden="true" focusable="false">
  <g class="chart__sea-lines">${contours}</g>
  <path class="chart__land" d="${m.westCoast}"/>
  <path class="chart__road" d="${m.westRoad}"/>
  <g transform="translate(${mx} ${my})"><circle class="chart__town" r="6"/></g>
  <g transform="translate(${nx} ${ny})"><path class="chart__flare" d="${FLARE}" transform="rotate(-58) scale(${compact ? 0.9 : 0.75})"/><circle class="chart__haven" r="5.5"/></g>
  ${label(nx + 20, ny - 12, 'Azure Haven', 'chart__label--key')}
  ${label(nx + 20, ny + 12, 'Negril')}
  ${label(mx - 14, my - 20, 'Montego Bay (MBJ)', '', 'end')}
  ${compact ? '' : label(WEST.lucea[0], WEST.lucea[1], 'Lucea', '', 'middle')}
  ${compact ? '' : label(WEST.sav[0], WEST.sav[1], 'Savanna-la-Mar', '', 'middle')}
  ${label(WEST.minutes[0], WEST.minutes[1], 'about 35 minutes', 'chart__label--route', 'middle')}
  <text class="chart__water" x="${view[0] + 22}" y="${view[1] + 48}" font-size="${compact ? 25 : 22}">Caribbean Sea</text>
  <g transform="translate(${view[0] + 62} ${view[1] + (compact ? 150 : 140)}) scale(${compact ? 0.62 : 0.55})">${compassBody()}</g>
</svg>`)
}

/* ------------------------------------------------------------------ hero */

/**
 * The hero: the photograph is the reason to come; the chart says where it is.
 * `content` is the page's own markup (h1, lede, actions) as html``. The section element is the page's.
 */
export function coastHero({ content = '', photo = 'photo-01-portrait', photoAlt } = {}) {
  const alt = photoAlt ?? altFor(photo)
  return html`<div class="coast-hero">
  ${contourField({ seed: 11, tone: 'paper', cls: 'coast-hero__contours' })}
  <div class="coast-hero__text">${content}</div>
  <figure class="coast-hero__photo">
    ${img(photo, { alt, sizes: '(min-width: 900px) 58vw, 100vw', eager: true, cls: 'coast-hero__img' })}
  </figure>
  <figure class="coast-hero__chart">
    ${westChart({ view: [24, 48, 560, 380], compact: true, cls: 'coast-hero__map' })}
    <figcaption class="coast-hero__caption">Azure Haven is on Norman Manley Boulevard in Negril, at the western tip of Jamaica, about 35 minutes by road from Montego Bay (MBJ).</figcaption>
  </figure>
</div>`
}

/* ------------------------------------------------------------------ contour field */

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Decorative bathymetry: closed and open contours from a seeded field (marching squares). */
export function contourField({ seed = 1, tone = 'paper', cls = '', width = 1440, height = 900, levels = 9 } = {}) {
  const rand = rng(seed)
  const blobs = Array.from({ length: 7 }, () => ({
    x: rand() * width, y: rand() * height, s: 160 + rand() * 320, a: (rand() < 0.3 ? -1 : 1) * (0.6 + rand()),
  }))
  const ph = [rand() * 6.28, rand() * 6.28]
  const f = (x, y) =>
    blobs.reduce((v, b) => v + b.a * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.s * b.s)), 0) +
    0.18 * Math.sin(x / 260 + ph[0]) * Math.cos(y / 210 + ph[1])
  const cols = 64, rows = Math.round((cols * height) / width)
  const dx = width / cols, dy = height / rows
  const g = []
  let lo = Infinity, hi = -Infinity
  for (let j = 0; j <= rows; j++) {
    g.push([])
    for (let i = 0; i <= cols; i++) { const v = f(i * dx, j * dy); g[j].push(v); lo = Math.min(lo, v); hi = Math.max(hi, v) }
  }
  let d = ''
  for (let L = 1; L <= levels; L++) {
    const lv = lo + ((hi - lo) * L) / (levels + 1)
    const pt = (key) => {
      const [t, i, j] = key.split(',').map((s, k) => (k ? +s : s))
      if (t === 'h') { const a = g[j][i], b = g[j][i + 1]; return [(i + (lv - a) / (b - a)) * dx, j * dy] }
      const a = g[j][i], b = g[j + 1][i]; return [i * dx, (j + (lv - a) / (b - a)) * dy]
    }
    const adj = new Map()
    const link = (p, q) => { (adj.get(p) || adj.set(p, []).get(p)).push(q); (adj.get(q) || adj.set(q, []).get(q)).push(p) }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const c = (g[j][i] > lv) * 8 + (g[j][i + 1] > lv) * 4 + (g[j + 1][i + 1] > lv) * 2 + (g[j + 1][i] > lv)
      const T = `h,${i},${j}`, B = `h,${i},${j + 1}`, Lf = `v,${i},${j}`, R = `v,${i + 1},${j}`
      const segs = {
        1: [[Lf, B]], 2: [[B, R]], 3: [[Lf, R]], 4: [[T, R]], 5: [[T, Lf], [B, R]], 6: [[T, B]], 7: [[T, Lf]],
        8: [[T, Lf]], 9: [[T, B]], 10: [[T, R], [Lf, B]], 11: [[T, R]], 12: [[Lf, R]], 13: [[B, R]], 14: [[Lf, B]],
      }[c]
      if (segs) segs.forEach(([p, q]) => link(p, q))
    }
    const seen = new Set()
    const walk = (start) => {
      const line = [start]; seen.add(start)
      let cur = start
      for (;;) {
        const nx = (adj.get(cur) || []).find((k) => !seen.has(k))
        if (!nx) break
        seen.add(nx); line.push(nx); cur = nx
      }
      return line
    }
    // Open lines first (start at ends), then loops.
    const keys = [...adj.keys()]
    for (const k of keys.filter((k) => adj.get(k).length === 1)) if (!seen.has(k)) d += toPath(walk(k).map(pt), [0, 0, width, height])
    for (const k of keys) if (!seen.has(k)) {
      const line = walk(k).map(pt)
      if (line.length > 6) d += toPath(line.concat([line[0]]), [0, 0, width, height])
    }
  }
  return raw(`<svg class="contour-field contour-field--${esc(tone)} ${esc(cls)}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`)
}

/* ------------------------------------------------------------------ compass, scale, duration */

function compassBody() {
  let ticks = ''
  for (let a = 0; a < 360; a += 10) {
    const r = a % 90 === 0 ? 30 : 34, t = (a * Math.PI) / 180
    ticks += `M${r1(Math.sin(t) * 38)} ${r1(-Math.cos(t) * 38)}L${r1(Math.sin(t) * r)} ${r1(-Math.cos(t) * r)}`
  }
  return `<g class="compass__body"><circle r="38"/><circle r="27" class="compass__inner"/><path class="compass__ticks" d="${ticks}"/>
<path class="compass__needle" d="M0-52L6 0L0 52L-6 0Z"/><path class="compass__north" d="M0-52L6 0L-6 0Z"/><path d="M-46 0L0-4L46 0L0 4Z"/>
<text class="compass__n" y="-58" text-anchor="middle" font-size="15">N</text></g>`
}

/** Compass rose. Decorative. */
export const compass = ({ cls = '' } = {}) =>
  raw(`<svg class="compass ${esc(cls)}" viewBox="-60 -78 120 138" aria-hidden="true" focusable="false">${compassBody()}</svg>`)

/** Room size: the number is the text; the bar (one block per 10 m²) is decoration. */
export function scaleBar(m2) {
  const n = Number(m2)
  let blocks = ''
  for (let x = 0, k = 0; x < n; x += 10, k++) blocks += `<rect class="scalebar__block scalebar__block--${k % 2 ? 'b' : 'a'}" x="${x}" y="0" width="${Math.min(10, n - x)}" height="6"/>`
  return html`<span class="scalebar" style="--m:${n}"><span class="scalebar__value">${n} m²</span>${raw(
    `<svg class="scalebar__bar" viewBox="0 0 ${n} 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">${blocks}<rect class="scalebar__frame" x="0" y="0" width="${n}" height="6"/></svg>`,
  )}</span>`
}

/** Length of a treatment or experience: a rule with a tick every 15 minutes, and the words. */
export function durationMark(minutes, { label } = {}) {
  const m = Number(minutes)
  const words = label ?? (m >= 120 && m % 60 === 0 ? `${m / 60} hours` : `${m} min`)
  let ticks = ''
  for (let t = 0; t <= m; t += 15) ticks += `M${t} ${t % 60 === 0 ? 2 : 5}V12`
  return html`<span class="duration" style="--min:${m}">${raw(
    `<svg class="duration__rule" viewBox="-1 0 ${m + 2} 12" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="duration__line" d="M0 11.5H${m}"/><path class="duration__ticks" d="${ticks}M${m} 0V12"/></svg>`,
  )}<span class="duration__value">${words}</span></span>`
}

/* ------------------------------------------------------------------ the day */

// The curve is the shape of the day's light, not a measurement: an arc that rises from the sea at first light,
// is highest in the middle of the day and goes under the horizon after dark. No axis, no units, no heights.
export const DAY = {
  w: 1200, h: 400, horizon: 250, from: 270, to: 1500, rise: 330, len: 1560,
  x(t) { return ((t - this.from) / (this.to - this.from)) * this.w },
  alt(t) { return Math.sin((2 * Math.PI * (t - this.rise)) / this.len) },
  y(t) { const a = this.alt(t); return this.horizon - a * (a > 0 ? 200 : 120) },
}

const TONES = [[420, 'dawn'], [600, 'morning'], [720, 'late'], [840, 'noon'], [1020, 'afternoon'], [1140, 'evening'], [1290, 'dusk'], [Infinity, 'night']]
export const toneFor = (minutes) => TONES.find(([t]) => minutes < t)[1]

const clock = (e) => {
  if (!/\d/.test(e.timeLabel)) return null
  return `${String(Math.floor(e.sortMinutes / 60)).padStart(2, '0')}:${String(e.sortMinutes % 60).padStart(2, '0')}`
}

let altCache
function altFor(stem) {
  if (!altCache) { try { altCache = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/images.json'), 'utf8')) } catch { altCache = {} } }
  const key = Object.keys(altCache).find((k) => k.startsWith(`${stem}-`) && /^\d+\.webp$/.test(k.slice(stem.length + 1)))
  return (key && altCache[key].alt) || ''
}

function curvePaths() {
  let day = '', under = ''
  const step = 6
  let prevAbove = null
  for (let t = DAY.from; t <= DAY.to; t += step) {
    const p = `${r1(DAY.x(t))} ${r1(DAY.y(t))}`
    const above = DAY.alt(t) >= 0
    if (above) day += (day && prevAbove ? 'L' : 'M') + p
    else under += (under && prevAbove === false ? 'L' : 'M') + p
    // Join the two at the horizon crossing so the line is unbroken.
    if (prevAbove !== null && above !== prevAbove) { if (above) under += `L${p}`; else day += `L${p}` }
    prevAbove = above
  }
  const fill = `M0 ${DAY.horizon}` + day.replace(/^M/, 'L').replace(/M/g, 'L') + `L${r1(DAY.x(DAY.to))} ${DAY.horizon}Z`
  return { day, under, fill }
}

/**
 * The day at the Haven. Renders a complete ordered list (every hour: time, title, line, link and photo).
 * day.js turns it into tabs set on the curve. `linkHref` maps the data's in-page hashes to pages.
 * headingLevel: the level of each hour's heading (default 3, under the section's h2).
 */
export function dayCurve(dayTimeline, { linkHref = (h) => h, headingLevel = 3, id = 'day' } = {}) {
  const entries = [...dayTimeline].sort((a, b) => a.sortMinutes - b.sortMinutes)
  const H = `h${headingLevel}`
  const { day, under, fill } = curvePaths()
  const ticks = entries.map((e) => `M${r1(DAY.x(e.sortMinutes))} ${DAY.horizon - 6}V${DAY.horizon + 6}`).join('')
  const plate = raw(`<div class="daychart__plate" data-daychart-plate hidden>
    <div class="daychart__sky" aria-hidden="true"></div>
    <div class="daychart__sea" aria-hidden="true"></div>
    <svg class="daychart__art" viewBox="0 0 ${DAY.w} ${DAY.h}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path class="daychart__glow" d="${fill}"/>
      <path class="daychart__horizon" d="M0 ${DAY.horizon}H${DAY.w}"/>
      <path class="daychart__ticks" d="${ticks}"/>
      <path class="daychart__curve" d="${day}"/>
      <path class="daychart__under" d="${under}"/>
    </svg>
    <div class="daychart__marks" aria-hidden="true"></div>
    <div class="daychart__now" data-daychart-now hidden><span class="daychart__now-label"></span></div>
  </div>`)
  return html`<div class="daychart" id="${id}-chart" data-daychart data-tone="${toneFor(entries[0].sortMinutes)}">
  ${plate}
  <p class="daychart__key" data-daychart-key hidden>The line follows the light through one day, from first light to night. It is a picture of the day, not a forecast.</p>
  <ol class="daychart__list">
    ${entries.map((e, i) => {
      const dt = clock(e)
      const time = dt ? html`<time class="daychart__time" datetime="${dt}">${e.timeLabel}</time>` : html`<span class="daychart__time">${e.timeLabel}</span>`
      const title = e.title !== e.timeLabel ? html`<span class="daychart__title">${e.title}</span>` : ''
      const x = (DAY.x(e.sortMinutes) / DAY.w) * 100, y = (DAY.y(e.sortMinutes) / DAY.h) * 100
      return html`
    <li class="daychart__hour" id="${id}-hour-${i}" data-tone="${toneFor(e.sortMinutes)}" data-minutes="${e.sortMinutes}" data-x="${r1(x)}" data-y="${r1(y)}" data-label="${e.timeLabel}">
      ${e.photo ? html`<figure class="daychart__photo">${img(e.photo, { alt: altFor(e.photo), sizes: '(min-width: 761px) min(51.1vw, 46rem), 100vw', cls: 'daychart__img' })}</figure>` : ''}
      <div class="daychart__text">
        ${raw(`<${H} class="daychart__heading">`)}${time}${title ? raw(' ') : ''}${title}${raw(`</${H}>`)}
        <p class="daychart__line">${e.line}</p>
        ${e.link ? html`<a class="daychart__link" href="${linkHref(e.link.href)}">${e.link.label}</a>` : ''}
      </div>
    </li>`
    })}
  </ol>
</div>`
}

/* ------------------------------------------------------------------ route map */

/** Negril to Montego Bay, with a locator of the whole island. Informative: the caption is its text. */
export function routeMap({ caption = 'Azure Haven is in Negril, at the western tip of Jamaica. Montego Bay (MBJ) is along the north coast, about 35 minutes by road; we meet guests there and drive them to the Haven.' } = {}) {
  const m = sourceMaps()
  const view = [20, 36, 600, 414]
  // Locator: the whole island, with the chart's frame drawn on it.
  const [wx, wy, ww, wh] = m.wholeView.split(/\s+/).map(Number)
  const a = m.toWhole([view[0], view[1]]), b = m.toWhole([view[0] + view[2], view[1] + view[3]])
  const locator = `<svg class="routemap__locator" viewBox="${wx + 120} ${wy + 70} ${ww - 180} ${wh - 110}" aria-hidden="true" focusable="false">
    <path class="chart__land chart__land--small" d="${m.wholeCoast}"/>
    <rect class="routemap__frame" x="${r1(a[0])}" y="${r1(a[1])}" width="${r1(b[0] - a[0])}" height="${r1(b[1] - a[1])}"/>
  </svg>`
  return html`<figure class="routemap">
  <div class="routemap__plate">
    ${westChart({ view })}
    ${raw(locator)}
  </div>
  <figcaption class="routemap__caption">${caption}</figcaption>
</figure>`
}

/* ------------------------------------------------------------------ spot drawings */

const SPOT_ART = {
  // Sea grape: a round leaf with its red-veined pattern, and a small hanging cluster.
  'sea-grape': `<path d="M60 112C60 102 58 92 60 84"/>
<path class="spot__solid" d="M60 84C30 86 14 64 18 42C22 20 44 8 62 10C84 12 104 28 102 52C100 74 84 84 60 84Z"/>
<path d="M60 84C60 66 60 40 62 14M60 71C48 67 36 61 26 58M60 71C72 67 84 63 94 60M60 57C48 51 38 43 30 35M61 57C72 51 82 43 90 37M61 43C55 37 49 29 45 21M61 43C68 37 74 29 79 21"/>
<path class="spot__hatch" d="M24 50l6-4M22 58l9-6M26 66l8-6M32 73l6-4M28 42l5-4"/>
<path d="M84 82C90 88 94 90 96 96"/><circle cx="96" cy="99" r="4.5"/><circle cx="104" cy="104" r="4.5"/><circle cx="94" cy="108" r="4.5"/><circle cx="102" cy="113" r="4.5"/>`,
  // Sorrel (roselle): a fleshy calyx with pointed sepals, its spiky collar, and a leaf.
  sorrel: `<path class="spot__solid" d="M60 98C44 94 37 80 40 62C42 50 50 40 60 30C70 40 78 50 80 62C83 80 76 94 60 98Z"/>
<path d="M60 98C54 82 53 60 60 30M60 98C66 82 67 60 60 30M48 92C44 78 46 56 54 38M72 92C76 78 74 56 66 38"/>
<path d="M60 30L57 16M60 30L66 15M58 32L47 23M62 32L74 23"/>
<path d="M52 96L44 107M56 98L52 111M64 98L68 111M68 96L76 107"/>
<path d="M60 99C60 107 62 113 65 118"/>
<path d="M64 112C74 104 90 102 106 92C98 110 82 118 64 112Z"/><path d="M64 112C78 108 92 102 106 92"/>
<path class="spot__hatch" d="M44 70l5-3M43 78l6-4M46 86l5-3"/>`,
  // Catamaran under sail at first light.
  catamaran: `<path d="M60 18V78M60 14l8 3-8 3"/>
<path class="spot__solid" d="M62 20L62 74L94 74Z"/><path d="M58 24L58 72L30 74Z"/>
<path class="spot__hatch" d="M62 34L72 74M62 50L80 74"/>
<path d="M22 78H100"/><path class="spot__solid" d="M16 82H104L97 90H24Z"/>
<path d="M4 96C14 92 22 100 32 96S50 92 60 96S78 100 88 96S106 92 116 96M24 104C32 101 38 107 46 104S60 101 68 104S82 107 90 104"/>`,
  // Falls and the blue hole: water over a ledge into a deep round pool.
  'falls-blue-hole': `<path d="M8 32C22 26 34 36 50 30M70 30C84 24 96 36 112 28"/>
<path d="M8 32L13 58C17 70 30 74 42 77M112 28L107 58C103 70 90 74 78 77"/>
<path d="M51 30C51 48 52 62 53 78M56 30C56 48 57 64 57 80M61 30C61 48 61 64 61 80M66 30C66 48 65 62 64 78M70 30C70 46 69 60 67 77"/>
<path d="M46 80C50 75 54 76 56 80M62 80C65 75 70 75 74 80"/>
<ellipse cx="60" cy="92" rx="48" ry="15"/><ellipse class="spot__solid" cx="60" cy="93" rx="32" ry="9.5"/><ellipse cx="60" cy="94" rx="16" ry="4.5"/>
<path class="spot__hatch" d="M18 40l6 3M16 48l7 3M100 38l-6 3M102 46l-7 3M18 56l6 2M102 54l-6 2"/>`,
  // Cocoa and Blue Mountain coffee: a cocoa pod and two coffee beans (for Twelve Days of Haven).
  'cocoa-coffee': `<g transform="translate(42 64) rotate(-22)">
<path d="M0-48L2-56"/>
<path class="spot__solid" d="M0-46C18-44 22-14 20 8C18 28 8 42 0 44C-8 42-18 28-20 8C-22-14-18-44 0-46Z"/>
<path d="M0-46C6-24 6 22 0 44M0-46C-6-24-6 22 0 44M0-46C14-28 15 22 9 40M0-46C-14-28-15 22-9 40"/>
<path class="spot__hatch" d="M-16 0l-3 4M-15 10l-3 4M-13 20l-3 4M-17-10l-2 4"/></g>
<g transform="translate(86 42) rotate(28)"><ellipse rx="12" ry="16"/><path d="M0-13C6-4-6 4 0 13"/></g>
<g transform="translate(94 82) rotate(-18)"><ellipse class="spot__solid" rx="12" ry="16"/><path d="M0-13C6-4-6 4 0 13"/></g>`,
  // The outdoor soaking pool, below the louvered shutters of the Bath House.
  'soaking-pool': `<path d="M30 10H90V46H30Z"/><path d="M60 10V46M34 16H56M34 22H56M34 28H56M34 34H56M34 40H56M64 16H86M64 22H86M64 28H86M64 34H86M64 40H86"/>
<ellipse cx="60" cy="80" rx="54" ry="24"/><ellipse class="spot__solid" cx="60" cy="80" rx="45" ry="18"/>
<path d="M28 78C40 74 50 82 62 78S84 74 92 78M34 87C44 84 52 90 62 87S80 84 86 87"/>
<path d="M92 72C96 74 99 77 101 80M86 66C91 68 95 71 98 74"/>`,
  // The tropical almond: flat tiers of leaves on horizontal branches.
  'almond-tree': `<path d="M57 112C59 96 57 84 59 70V24M63 112C61 96 63 84 62 70V24"/>
<path d="M59 72L26 64M62 72L96 62M59 52L34 45M62 52L90 43M60 34L42 29M62 34L80 27"/>
<path class="spot__solid" d="M10 64C14 56 24 55 30 58C34 51 46 51 50 55C55 49 67 49 71 54C77 48 90 50 94 55C101 52 110 57 108 64C92 68 30 68 10 64Z"/>
<path d="M24 46C28 39 36 38 41 41C45 35 55 35 59 39C64 33 74 34 78 38C84 34 94 38 94 45C80 49 40 49 24 46Z"/>
<path class="spot__solid" d="M38 29C41 23 48 22 52 25C56 20 64 20 67 24C72 20 81 23 82 28C72 32 48 32 38 29Z"/>
<path d="M50 14C53 9 58 9 61 12C64 8 70 9 71 13C66 17 55 17 50 14Z"/>
<path d="M14 112H106"/><path class="spot__hatch" d="M30 116l6-4M42 116l6-4M54 116l6-4M66 116l6-4M78 116l6-4"/>`,
}
export const SPOTS = Object.keys(SPOT_ART)

/**
 * An engraved spot drawing. Decorative (aria-hidden) unless `label` is given, which makes it an image with that name.
 */
export function spot(name, { label = '', cls = '' } = {}) {
  const art = SPOT_ART[name]
  if (!art) throw new Error(`spot(): no drawing called "${name}". Known: ${SPOTS.join(', ')}`)
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'
  return raw(`<svg class="spot spot--${name} ${esc(cls)}" viewBox="0 0 120 120" ${a11y} focusable="false">${art}</svg>`)
}
