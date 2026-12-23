// Shared template helpers. Values interpolated into html`` are escaped unless wrapped in raw() or produced by html``.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

class Raw {
  constructor(s) { this.s = s }
  toString() { return this.s }
}
export const raw = (s) => new Raw(String(s ?? ''))
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c])

const out = (v) => {
  if (Array.isArray(v)) return v.map(out).join('')
  if (v instanceof Raw) return v.s
  if (v === null || v === undefined || v === false) return ''
  return esc(v)
}
export const html = (strings, ...vals) =>
  raw(strings.reduce((acc, s, i) => acc + s + (i < vals.length ? out(vals[i]) : ''), ''))

/** A no-break space between a time and its am/pm ("7:00&nbsp;pm", "6&nbsp;pm"), so a line never breaks between
    them. For a whole document: <script> and <style> contents are left alone (JSON and CSS must not get an entity). */
export const keepTimes = (doc) =>
  String(doc).split(/(<(script|style)\b[\s\S]*?<\/\2>)/i)
    .map((part, i) => (i % 3 === 0 ? part.replace(/(\d) (am|pm)\b/g, '$1&nbsp;$2') : i % 3 === 1 ? part : ''))
    .join('')

/** US$1,240 (US dollars, decided by the owner). */
export const price = (n) => `US$${Number(n).toLocaleString('en-US')}`
/** The cancellation rule with its scope in front ("Stays: free cancellation …"), for places that do not print
    policies.cancellationScopeNote beside it. tools/qa/facts.mjs [cancellation-scope] requires one or the other. */
export const staysOnly = (rule) => `Stays: ${rule.charAt(0).toLowerCase()}${rule.slice(1)}`
export const href = (page, hash) => `${page}.html${hash ? `#${hash}` : ''}`
/** Connected build only: what happens to a request saved while signed out. One wording for every page. It is sent by the request's own
    "Sign in" link (on return) or by "Send now" in My stays, both within the 24 hours of reserve-ticket.js. onMyStays: the note is on My stays. */
export const signedOutNote = (onMyStays = false) => html`A request you save while signed out is not sent until you send it. Within 24 hours of saving it, use the “Sign in” link on the request, which sends it once you are signed in, or sign in first and choose “Send now” ${onMyStays ? 'on this page' : html`in <a href="${href('my-stays')}">My stays</a>`}. After that, this site cannot send it: copy its details ${onMyStays ? '' : 'in My stays '}and contact the front desk.`
export const reserveHref = (itemId, kind) => {
  const query = [itemId ? `item=${encodeURIComponent(itemId)}` : '', kind ? `kind=${encodeURIComponent(kind)}` : ''].filter(Boolean)
  return query.length ? `reserve.html?${query.join('&')}` : 'reserve.html'
}

const renditions = (name) => {
  const widths = fs.readdirSync(path.join(ROOT, 'site/assets/img'))
    .map((f) => f.match(new RegExp(`^${name}-(\\d+)\\.webp$`)))
    .filter(Boolean).map((m) => Number(m[1])).sort((a, b) => a - b)
  if (!widths.length) throw new Error(`img(): no files for "${name}" in site/assets/img`)
  const file = (w) => `assets/img/${name}-${w}.webp`
  const meta = imageMeta(`${name}-${widths.at(-1)}.webp`)
  return {
    src: file(widths[Math.min(1, widths.length - 1)]),
    srcset: widths.map((w) => `${file(w)} ${w}w`).join(', '),
    dims: meta ? `width="${meta.width}" height="${meta.height}"` : '',
  }
}

/** Responsive image. name = file stem in site/assets/img without the width, e.g. 'photo-10' or 'cascade-plate'.
 *  sizes must describe the width the photo is DRAWN at, not its box: object-fit: cover scales a photo that is wider than
 *  its box until it fills the height, so the drawn width is the box width x (photo ratio / box ratio) when that is more
 *  than 1. Sizing for the box alone picks a file that is then enlarged (tools/qa/layout.mjs, "image"). When a box is much
 *  taller than the photo, give it a crop that fits through `art` instead.
 *  art = { name, media, sizes }: a second crop (e.g. 'photo-06-portrait') served through <picture> when `media` matches.
 *  eager = the page's LCP photo: fetchpriority="high" and no lazy. Every other photo is lazy. */
export const img = (name, { alt = '', sizes = '100vw', cls = '', eager = false, art = null } = {}) => {
  const r = renditions(name)
  const attrs = [
    `src="${r.src}"`,
    `srcset="${r.srcset}"`,
    `sizes="${esc(sizes)}"`,
    `alt="${esc(alt)}"`,
    r.dims,
    cls ? `class="${esc(cls)}"` : '',
    eager ? 'fetchpriority="high"' : 'loading="lazy"',
    'decoding="async"',
  ]
  const tag = `<img ${attrs.filter(Boolean).join(' ')}>`
  if (!art) return raw(tag)
  const a = renditions(art.name)
  const source = [`media="${esc(art.media)}"`, `srcset="${a.srcset}"`, `sizes="${esc(art.sizes || sizes)}"`, a.dims].filter(Boolean).join(' ')
  return raw(`<picture><source ${source}>${tag}</picture>`)
}

/** The opener's 3:2 photo on landscape screens fills a box min(92svh - header, 60rem) tall (--opener-h, 20-components),
 *  so on a screen narrower than about 5:4 it is drawn wider than the viewport. */
export const OPENER_SIZES = 'max(100vw, min(126svh, 90rem))'

/** The full-bleed opener (index, haven) is a 4:5 box on phones (20-components, width < 40rem) and a tall box on
 *  portrait tablets, so a 3:2 photo there is cropped to half its width and the phone fetches twice the pixels it shows.
 *  Those screens get the photo's 4:5 crop instead, at the box's own width. */
export const OPENER_ART = (name) => ({ name, media: '(width < 40rem), (orientation: portrait)', sizes: '100vw' })

let metaCache
const imageMeta = (file) => {
  if (!metaCache) {
    try { metaCache = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/images.json'), 'utf8')) } catch { metaCache = {} }
  }
  const list = Array.isArray(metaCache) ? metaCache : metaCache.images || metaCache
  const hit = Array.isArray(list) ? list.find((m) => (m.file || m.name || '').endsWith(file)) : list[file]
  return hit && hit.width ? hit : null
}

/** Icons are <symbol>s in site/assets/img/icons.svg. The layout inlines the sprite only on pages whose markup uses one. */
export const icon = (id) =>
  raw(`<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${esc(id)}"></use></svg>`)
