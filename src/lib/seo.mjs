// Head metadata for every page: title, description, robots, canonical, Open Graph, theme colour, JSON-LD.
// Owned by the build agent. Pure functions: no file access.
import { esc } from './helpers.mjs'

/* ------------------------------------------------------------------------------------------------
 * SETTINGS. The only two switches. Change them here and nowhere else.
 *
 * ALLOW_SEARCH_INDEXING
 *   Azure Haven is a fictional hotel. Until the owner decides otherwise, every page carries
 *   <meta name="robots" content="noindex, nofollow"> so search engines never list it as a real place.
 *   Set to true only on the owner's instruction. The 404 page stays noindex either way.
 *
 * SITE_URL
 *   The real public origin, e.g. 'https://www.example.com/' (with trailing slash). While it is null
 *   the site works from file:// and any folder: no canonical, og:url or og:image tag is written,
 *   because those must be absolute URLs and a guessed one would be wrong. No sitemap is built until
 *   this is set to a real domain.
 * ---------------------------------------------------------------------------------------------- */
export const ALLOW_SEARCH_INDEXING = false
export const SITE_URL = null

export const THEME_COLOR = '#003F5C'
export const LOCALE = 'en_JM'

const absolute = (rel) => (SITE_URL ? new URL(rel, SITE_URL).href : null)
const pageFile = (slug) => (slug === 'index' ? '' : `${slug}.html`)

/** "Rooms and suites" -> "Rooms and suites — Azure Haven"; the home page uses brand.title as is. */
export function pageTitle(page, data) {
  const brand = data.brand.name
  if (page.slug === 'index') {
    const t = String(page.title || '').trim()
    return t && t !== brand && t.includes(brand) ? t : data.brand.title
  }
  const t = String(page.title || '').trim()
  return t.includes(brand) ? t : `${t} — ${brand}`
}

/** JSON for a <script> element: nothing in the payload can close the element. */
export function scriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

/** Hotel structured data from published facts only. No rating, review, price range, amenity list or payment claim. */
export function hotelJsonLd(data) {
  const c = data.contact || {}
  const p = data.policies || {}
  const roomsStat = (data.stats || []).find((s) => /suites/i.test(s.label || ''))
  const to24h = (t) => {
    const m = String(t || '').match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i)
    if (!m) return null
    let h = Number(m[1]) % 12
    if (m[3].toLowerCase() === 'pm') h += 12
    return `${String(h).padStart(2, '0')}:${m[2]}`
  }
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Hotel',
    name: data.brand.name,
    description: data.brand.description,
    address: c.address
      ? {
          '@type': 'PostalAddress',
          streetAddress: c.address.split(',')[0].trim(), // "Norman Manley Boulevard"
          addressLocality: 'Negril',
          addressCountry: 'JM',
        }
      : undefined,
    telephone: c.phone,
    email: c.email,
    checkinTime: to24h(p.checkIn) || undefined,
    checkoutTime: to24h(p.checkOut) || undefined,
    numberOfRooms: roomsStat && /^\d+$/.test(roomsStat.value) ? Number(roomsStat.value) : undefined,
    url: absolute(''),
    image: absolute('assets/img/og.jpg'),
  }
  for (const k of Object.keys(ld)) if (ld[k] === undefined || ld[k] === null) delete ld[k]
  return ld
}

/** Pages that carry the Hotel JSON-LD. */
const LD_PAGES = new Set(['index', 'contact'])

/**
 * Everything that goes in <head> after <meta charset> and viewport.
 * page: { slug, title, description, noindex? }
 */
export function headTags(page, data) {
  const title = pageTitle(page, data)
  const description = String(page.description || data.brand.description || '').trim()
  const noindex = !ALLOW_SEARCH_INDEXING || page.noindex || page.slug === '404'
  const url = absolute(pageFile(page.slug))
  const image = absolute('assets/img/og.jpg')
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    noindex ? '<meta name="robots" content="noindex, nofollow">' : '',
    url ? `<link rel="canonical" href="${esc(url)}">` : '',
    `<meta name="theme-color" content="${THEME_COLOR}">`,
    `<meta property="og:type" content="website">`, // a hotel site: no article pages on any page
    `<meta property="og:site_name" content="${esc(data.brand.name)}">`,
    `<meta property="og:locale" content="${LOCALE}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    url ? `<meta property="og:url" content="${esc(url)}">` : '',
    image ? `<meta property="og:image" content="${esc(image)}">` : '',
    image ? `<meta property="og:image:alt" content="${esc(`${data.brand.name}, ${data.brand.location}`)}">` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    LD_PAGES.has(page.slug)
      ? `<script type="application/ld+json">${scriptJson(hotelJsonLd(data))}</script>`
      : '',
  ]
  return { title, description, noindex, html: tags.filter(Boolean).join('\n    ') }
}
