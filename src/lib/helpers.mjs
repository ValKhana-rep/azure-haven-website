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

/** J$1,240 (Jamaican dollars, decided by the owner). */
export const price = (n) => `J$${Number(n).toLocaleString('en-US')}`
export const href = (page, hash) => `${page}.html${hash ? `#${hash}` : ''}`
export const reserveHref = (itemId) =>
  itemId ? `reserve.html?item=${encodeURIComponent(itemId)}` : 'reserve.html'

/** Responsive image. name = file stem in site/assets/img without the width, e.g. 'photo-10' or 'cascade-plate'. */
export const img = (name, { alt = '', sizes = '100vw', cls = '', eager = false } = {}) => {
  const widths = fs.readdirSync(path.join(ROOT, 'site/assets/img'))
    .map((f) => f.match(new RegExp(`^${name}-(\\d+)\\.webp$`)))
    .filter(Boolean).map((m) => Number(m[1])).sort((a, b) => a - b)
  if (!widths.length) throw new Error(`img(): no files for "${name}" in site/assets/img`)
  const file = (w) => `assets/img/${name}-${w}.webp`
  const meta = imageMeta(`${name}-${widths.at(-1)}.webp`)
  const attrs = [
    `src="${file(widths[Math.min(1, widths.length - 1)])}"`,
    `srcset="${widths.map((w) => `${file(w)} ${w}w`).join(', ')}"`,
    `sizes="${esc(sizes)}"`,
    `alt="${esc(alt)}"`,
    meta ? `width="${meta.width}" height="${meta.height}"` : '',
    cls ? `class="${esc(cls)}"` : '',
    eager ? 'fetchpriority="high"' : 'loading="lazy"',
    'decoding="async"',
  ]
  return raw(`<img ${attrs.filter(Boolean).join(' ')}>`)
}

let metaCache
const imageMeta = (file) => {
  if (!metaCache) {
    try { metaCache = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/images.json'), 'utf8')) } catch { metaCache = {} }
  }
  const list = Array.isArray(metaCache) ? metaCache : metaCache.images || metaCache
  const hit = Array.isArray(list) ? list.find((m) => (m.file || m.name || '').endsWith(file)) : list[file]
  return hit && hit.width ? hit : null
}

/** Icons are <symbol>s in site/assets/img/icons.svg, inlined once per page by the layout. */
export const icon = (id) =>
  raw(`<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${esc(id)}"></use></svg>`)
