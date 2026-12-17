// Page shell shared by every page. Owned by the build agent.
// Semantic markup and hooks only: no styling opinions here (the skin lives in src/styles/).
//
// Hooks other scripts rely on (keep stable):
//   chrome.js     [data-site-header], [data-menu-toggle] (button; chrome.js drives aria-expanded and collapses
//                 [data-menu] when the header row does not fit inline: it measures the row, see initFit),
//                 [data-menu] (the nav list, id="site-menu"), [data-reserve-link].
//                 The toggle does nothing without JS: the skin should show it only under html[data-js]
//                 (set by chrome.js), so with JS off the nav is a plain visible list.
//   concierge.js  [data-concierge-mount] (empty container, id="concierge"), [data-concierge-open] buttons
//   AH.data()     <script type="application/json" id="ah-data">
//   <body data-page="<slug>"> on every page
import { html, raw, esc, href } from './lib/helpers.mjs'
import { headTags, scriptJson } from './lib/seo.mjs'

/** Primary navigation, in the order from content/COPY.md section 2. */
export const NAV = [
  { slug: 'offers', label: 'Holiday offers' },
  { slug: 'stay', label: 'Stay' },
  { slug: 'spa', label: 'Spa' },
  { slug: 'dining', label: 'Dining' },
  { slug: 'experiences', label: 'Experiences' },
  { slug: 'haven', label: 'The Haven' },
  { slug: 'faq', label: 'FAQ' },
  { slug: 'contact', label: 'Contact' },
]

/** Section ids the policies page must provide for the footer links. The build warns if they are missing. */
export const POLICY_ANCHORS = { cancellation: 'cancellation', accessibility: 'accessibility' }

/** Scripts on every page. chrome.js first (it defines AH.data), concierge.js last. */
export const BASE_SCRIPTS = ['chrome.js']
export const TAIL_SCRIPTS = ['concierge.js']

/**
 * Connected build only: Wren's AI endpoint on the Hub (same origin, root-relative), read by wren-ai.js from
 * <meta name="wren-endpoint">, and the script itself, loaded after concierge.js. The public build carries neither.
 */
export const WREN_ENDPOINT = '/azure-haven/api/wren'
export const CONNECTED_TAIL_SCRIPTS = ['wren-ai.js']

const current = (slug, pageSlug) => (slug === pageSlug ? raw(' aria-current="page"') : '')

function header(page, data) {
  return html`<header class="site-header" data-site-header>
      <div class="site-header__inner">
        <a class="site-header__brand" href="index.html" aria-label="${esc(data.brand.name)}"${current('index', page.slug)}>
          <svg class="site-header__mark" viewBox="0 0 22 30" width="22" height="30" aria-hidden="true" focusable="false"><path d="M11 29C4 18 2 9 11 1c9 8 7 17 0 28Z" fill="#A2245E"/><circle cx="11" cy="28" r="2" fill="#003F5C"/></svg>
          <span class="site-header__name">${data.brand.name}</span>
        </a>
        <nav class="site-nav" id="site-nav" aria-label="Main">
          <button class="site-nav__toggle" type="button" aria-expanded="false" aria-controls="site-menu" data-menu-toggle>
            <span class="site-nav__toggle-label">Menu</span>
          </button>
          <ul class="site-nav__list" id="site-menu" data-menu>
            ${NAV.map(
              (n) => html`<li class="site-nav__item"><a class="site-nav__link" href="${href(n.slug)}"${current(n.slug, page.slug)}>${n.label}</a></li>`,
            )}
            <li class="site-nav__item site-nav__item--reserve"><a class="button button--primary" href="reserve.html"${current('reserve', page.slug)}>Request a reservation</a></li>
          </ul>
        </nav>
        <a class="site-header__reserve button button--primary" href="reserve.html" data-reserve-link${current('reserve', page.slug)}><span class="site-header__reserve-long">Request a reservation</span><span class="site-header__reserve-short">Reserve</span></a>
      </div>
    </header>`
}

function footer(page, data) {
  const c = data.contact
  const link = (slug, label, hash) =>
    html`<li><a href="${href(slug, hash)}"${hash ? '' : current(slug, page.slug)}>${label}</a></li>`
  return html`<footer class="site-footer">
      <div class="site-footer__inner">
        <div class="site-footer__brand">
          <p class="site-footer__name">${data.brand.name}</p>
          <p class="site-footer__tagline">${data.brand.tagline}</p>
          <p class="site-footer__blurb">${data.brand.footerBlurb}</p>
        </div>
        <nav class="site-footer__group" aria-labelledby="footer-stay">
          <h2 class="site-footer__heading" id="footer-stay">Stay</h2>
          <ul class="site-footer__list">
            ${link('offers', 'Holiday offers')}
            ${link('stay', 'Rooms and suites')}
            ${link('faq', 'Guest FAQ')}
          </ul>
        </nav>
        <nav class="site-footer__group" aria-labelledby="footer-wellness">
          <h2 class="site-footer__heading" id="footer-wellness">Wellness</h2>
          <ul class="site-footer__list">
            ${link('spa', 'The Bath House')}
            ${link('dining', 'Dining')}
            ${link('experiences', 'Experiences')}
            ${link('contact', 'Contact')}
          </ul>
        </nav>
        <div class="site-footer__group site-footer__find">
          <h2 class="site-footer__heading" id="footer-find">Find us</h2>
          <address class="site-footer__address">
            <p>${c.address}</p>
            <p><a href="${c.phoneHref}">${c.phone}</a></p>
            <p><a href="${c.emailHref}">${c.email}</a></p>
          </address>
          ${data.hours && data.hours.length
            ? html`<dl class="site-footer__hours">
            ${data.hours.map((h) => html`<div class="site-footer__hours-row"><dt>${h.place}</dt><dd>${h.display}</dd></div>`)}
          </dl>`
            : ''}
        </div>
        <div class="site-footer__legal">
          <ul class="site-footer__utility">
            ${link('policies', 'Cancellation policy', POLICY_ANCHORS.cancellation)}
            ${link('policies', 'Accessibility', POLICY_ANCHORS.accessibility)}
            ${link('my-stays', 'My stays')}
          </ul>
          <p class="site-footer__copyright">${data.brand.copyright}</p>
        </div>
      </div>
    </footer>`
}

/**
 * Full HTML document.
 * page:    the page module ({ slug, title, description, scripts? })
 * body:    rendered inner HTML of <main> (string)
 * data:    content/site-data.mjs default export
 * opts:    { icons: '<symbol>…' string, css: boolean (site.css exists), publicData: object to inline,
 *            target: 'public' (default) or 'connected' (adds the wren-endpoint meta and wren-ai.js) }
 */
export function layout(page, body, data, { icons = '', css = true, publicData = data, source = `src/pages/${page.slug}.mjs`, target = 'public' } = {}) {
  const head = headTags(page, data)
  const connected = target === 'connected'
  const scripts = [...new Set([...BASE_SCRIPTS, ...(page.scripts || []), ...TAIL_SCRIPTS, ...(connected ? CONNECTED_TAIL_SCRIPTS : [])])]
  return `<!DOCTYPE html>
<!-- Generated by tools/build.mjs from ${esc(source)}. Do not edit: edit the source and rebuild. -->
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="text-scale" content="scale">${connected ? `\n    <meta name="wren-endpoint" content="${esc(WREN_ENDPOINT)}">` : ''}
    <script>
      // The early marker stops the no-JS to JS layout jump. chrome.js sets data-menu-ready once the menu is wired;
      // if that has not happened by the load event (script blocked, failed or threw), the marker goes and the plain nav returns.
      (function () {
        var r = document.documentElement;
        r.setAttribute('data-js', '');
        window.addEventListener('load', function () { if (!r.hasAttribute('data-menu-ready')) r.removeAttribute('data-js'); });
      })();
    </script>
    ${head.html}
    <link rel="icon" href="assets/img/favicon.ico" sizes="any">
    <link rel="icon" href="assets/img/favicon-32.png" type="image/png" sizes="32x32">
    <link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
    ${[css ? '<link rel="stylesheet" href="assets/css/site.css">' : '', ...scripts.map((s) => `<script src="assets/js/${esc(s)}" defer></script>`)].filter(Boolean).join('\n    ')}
  </head>
  <body class="page page--${esc(page.slug)}" data-page="${esc(page.slug)}">
    ${icons ? `<svg class="icon-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="display:none">${icons}</svg>` : ''}
    <a class="skip-link" href="#main">Skip to main content</a>
    ${header(page, data)}
    <main id="main" class="site-main" tabindex="-1">
${body}
    </main>
    ${footer(page, data)}
    ${page.slug === 'reserve' ? '' : '<nav class="reserve-bar" data-reserve-bar aria-label="Reservation" hidden><a class="reserve-bar__link" href="reserve.html">Request a reservation</a></nav>'}
    <div class="concierge" id="concierge" data-concierge-mount></div>
    <script type="application/json" id="ah-data">${scriptJson(publicData)}</script>
  </body>
</html>
`
}
