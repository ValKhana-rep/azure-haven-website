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
import { html, raw, esc, href, keepTimes } from './lib/helpers.mjs'
import { headTags, scriptJson } from './lib/seo.mjs'
import { demoNotice } from './lib/demo-notice.mjs'
import { cspMeta, connectedPolicy, inlineScriptHashes } from './lib/connected-csp.mjs'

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

/** Links shown only in the open menu panel, after NAV. The wide header has no room for another link (measured at
 *  100% text: the row already wraps at 1025-1110px, and one more link wraps it at 1180 and 1280px too), so on wide
 *  screens these live in the footer only. */
export const MENU_ONLY = [{ slug: 'my-stays', label: 'My stays' }]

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
// The call panel (S2-4): the vendored core and livekit-client come first (hash-pinned, see src/connected/assets/js/vendor/NOTICE.md).
export const CONNECTED_TAIL_SCRIPTS = ['vendor/livekit-client.umd.js', 'vendor/acc-call-core.js', 'wren-ai.js', 'wren-call.js']

const current = (slug, pageSlug) => (slug === pageSlug ? raw(' aria-current="page"') : '')

function header(page, data) {
  // On the reserve page the header's Reserve is where you already are: current-page text with no href, so a click
  // mid-form cannot reload the page and wipe the draft. The menu panel's copy of it is left out there for the same reason.
  const onReserve = page.slug === 'reserve'
  const reserveCta = onReserve
    ? html`<a class="site-header__reserve button button--primary" data-reserve-link aria-current="page"><span class="site-header__reserve-long">Request a reservation</span><span class="site-header__reserve-short">Reserve</span></a>`
    : html`<a class="site-header__reserve button button--primary" href="reserve.html" data-reserve-link><span class="site-header__reserve-long">Request a reservation</span><span class="site-header__reserve-short">Reserve</span></a>`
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
            ${MENU_ONLY.map(
              (n) => html`<li class="site-nav__item site-nav__item--menu-only"><a class="site-nav__link" href="${href(n.slug)}"${current(n.slug, page.slug)}>${n.label}</a></li>`,
            )}
            ${onReserve ? '' : html`<li class="site-nav__item site-nav__item--reserve"><a class="button button--primary" href="reserve.html">Request a reservation</a></li>`}
          </ul>
        </nav>
        ${reserveCta}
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
            ${link('haven', 'The Haven')}
            ${link('faq', 'Guest FAQ')}
          </ul>
        </nav>
        <nav class="site-footer__group" aria-labelledby="footer-do">
          <h2 class="site-footer__heading" id="footer-do">Spa, dining and experiences</h2>
          <ul class="site-footer__list">
            ${link('spa', 'The Bath House')}
            ${link('dining', 'Dining')}
            ${link('experiences', 'Experiences')}
          </ul>
        </nav>
        <div class="site-footer__group site-footer__find">
          <h2 class="site-footer__heading" id="footer-find">Find us</h2>
          <ul class="site-footer__list">
            ${link('contact', 'Contact')}
          </ul>
          <address class="site-footer__address">
            <p>${c.address}</p>
            <p><a href="${c.phoneHref}">${c.phone}</a></p>
            <p><a href="${c.emailHref}">${c.email}</a> ${c.emailNote}</p>
          </address>
          ${data.hours && data.hours.length
            ? html`<dl class="site-footer__hours">
            ${data.hours.map((h) => html`<div class="site-footer__hours-row"><dt>${h.place}</dt><dd>${h.display}</dd></div>`)}
          </dl>`
            : ''}
        </div>
        <div class="site-footer__legal">
          ${demoNotice(data)}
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
  const scripts = [...new Set([...BASE_SCRIPTS, ...(page.scripts || []), ...TAIL_SCRIPTS, ...(connected ? [...CONNECTED_TAIL_SCRIPTS, ...(page.connectedScripts || [])] : [])])]
  // keepTimes: "7:00 pm" never wraps between the time and its am/pm, in every page, header and footer
  const doc = keepTimes(`<!DOCTYPE html>
<!-- Generated by tools/build.mjs from ${esc(source)}. Do not edit: edit the source and rebuild. -->
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="text-scale" content="scale">${connected ? `\n    <meta name="wren-endpoint" content="${esc(WREN_ENDPOINT)}">` : ''}
    <script>
      // The early marker stops the no-JS to JS layout jump: it is set before <body> is parsed, so the first paint is already
      // the enhanced layout, and it is the only place data-js is set. chrome.js sets data-menu-ready once the menu is wired;
      // if that has not happened by the load event (script blocked, failed or threw), the marker goes and the plain nav returns.
      (function () {
        var r = document.documentElement;
        r.setAttribute('data-js', '');
        window.addEventListener('load', function () { if (!r.hasAttribute('data-menu-ready')) r.removeAttribute('data-js'); });
      })();
    </script>
    <link rel="preload" href="assets/fonts/HankenGrotesk-var.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="assets/fonts/Spectral-300.woff2" as="font" type="font/woff2" crossorigin>
    ${head.html}
    <link rel="icon" href="assets/img/favicon.ico" sizes="any">
    <link rel="icon" href="assets/img/favicon-32.png" type="image/png" sizes="32x32">
    <link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
    ${[css ? '<link rel="stylesheet" href="assets/css/site.css">' : '', connected ? '<link rel="stylesheet" href="assets/css/connected.css">' : '', connected ? '<link rel="stylesheet" href="assets/css/call.css">' : '', ...scripts.map((s) => `<script src="assets/js/${esc(s)}" defer></script>`)].filter(Boolean).join('\n    ')}
  </head>
  <body class="page page--${esc(page.slug)}" data-page="${esc(page.slug)}">
    ${icons ? `<svg class="icon-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="display:none">${icons}</svg>` : ''}
    <a class="skip-link" href="#main">Skip to main content</a>
    ${header(page, data)}
    <main id="main" class="site-main" tabindex="-1">
${body}
    </main>
    ${footer(page, data)}
    ${page.slug === 'reserve' ? '' : '<nav class="reserve-bar" data-reserve-bar aria-label="Reservation" hidden><a class="reserve-bar__link" href="reserve.html"><span class="reserve-bar__long">Request a reservation</span><span class="reserve-bar__short">Reserve<span class="visually-hidden">: request a reservation</span></span></a></nav>'}
    <div class="concierge" id="concierge" data-concierge-mount></div>
    <script type="application/json" id="ah-data">${scriptJson(publicData)}</script>
  </body>
</html>
`)
  // Connected build only: a CSP meta built from the inline scripts this page really carries (the header file carries the rest).
  if (!connected) return doc
  const anchor = '    <link rel="preload" href="assets/fonts/HankenGrotesk-var.woff2"'
  if (doc.split(anchor).length !== 2) throw new Error('layout: the CSP insertion point is not unique')
  return doc.replace(anchor, `    ${cspMeta(connectedPolicy(inlineScriptHashes(doc)))}\n${anchor}`)
}
