import { html, href, reserveHref } from '../lib/helpers.mjs'
import { contourField, compass } from '../lib/chart.mjs'

// Night band. The left half is a patch of chart with nothing on it but depth contours and a
// compass: open water, which is what this address is. The art is decorative (aria-hidden).
export default {
  slug: '404',
  title: 'Page not found',
  description: 'This page is not here. Head back to the Haven.',
  body: (data) => html`
<section class="page-head not-found" aria-labelledby="not-found-title">
  <div class="not-found__chart" aria-hidden="true">
    ${contourField({ seed: 404, tone: 'night', cls: 'not-found__contours', width: 900, height: 900, levels: 11 })}
    ${compass({ cls: 'not-found__compass' })}
  </div>
  <div class="not-found__head">
    <h1 class="page-head__title" id="not-found-title">This page is not here.</h1>
    <p class="not-found__mark">Open water. Nothing charted at this address.</p>
  </div>
  <div class="not-found__body">
    <p class="page-head__lede not-found__lead">It may have moved, or the address may have a typo. The sea is still where you left it.</p>
    <p class="not-found__actions">
      <a class="button button--primary" href="index.html">Back to the Haven</a>
      <a class="button button--secondary" href="${reserveHref()}">Request a reservation</a>
    </p>
    <nav class="not-found__links" aria-label="Pages at ${data.brand.name}">
      <ul>
        <li><a href="${href('offers')}">Holiday offers</a></li>
        <li><a href="${href('stay')}">Rooms and suites</a></li>
        <li><a href="${href('spa')}">The Bath House</a></li>
        <li><a href="${href('dining')}">Dining</a></li>
        <li><a href="${href('faq')}">Guest FAQ</a></li>
        <li><a href="${href('contact')}">Contact</a></li>
      </ul>
    </nav>
    <p class="not-found__desk">Looking for something specific? The front desk is ${data.contact.frontDesk.toLowerCase()}: <a href="${data.contact.phoneHref}">${data.contact.phone}</a>.</p>
  </div>
</section>`,
}
