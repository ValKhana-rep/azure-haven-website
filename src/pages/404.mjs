import { html, href, reserveHref } from '../lib/helpers.mjs'

export default {
  slug: '404',
  title: 'Page not found',
  description: 'This page is not here. Head back to the Haven.',
  body: (data) => html`
<section class="page-head not-found" aria-labelledby="not-found-title">
  <h1 class="page-head__title" id="not-found-title">This page is not here.</h1>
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
  <p>Looking for something specific? The front desk is ${data.contact.frontDesk.toLowerCase()}: <a href="${data.contact.phoneHref}">${data.contact.phone}</a>.</p>
</section>`,
}
