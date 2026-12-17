import { html, href, reserveHref } from '../lib/helpers.mjs'

// Pull a published FAQ answer by id so the wording is never retyped here.
const faq = (data, id) => {
  const item = data.faq.items.find((i) => i.id === id)
  if (!item) throw new Error(`policies: faq item "${id}" missing from site data`)
  return item.answer
}

export default {
  slug: 'policies',
  title: 'Policies',
  description:
    'Cancellation, check-in and check-out, transfers, children, what this website stores, and accessibility at Azure Haven. Only what is published.',
  body: (data) => {
    const p = data.policies
    const c = data.contact
    const unpublished = [
      'Taxes and service charge',
      'Deposits and payment methods',
      'Cancellation for treatments, tables and experiences',
      'Pets',
      'Children: minimum ages and extra-bed terms',
      'ID and documents at check-in',
    ]
    return html`
<header class="page-head policies-head">
  <h1 class="page-head__title" id="policies-title">Policies, in full</h1>
  <p class="page-head__lede">What the Haven has published, stated once. Anything not listed here, ask the front desk: ${c.frontDesk.toLowerCase()}.</p>
  <nav class="toc policies-nav" aria-label="On this page">
    <ul class="toc__list policies-nav__list">
      <li><a href="#cancellation">Cancellation</a></li>
      <li><a href="#arrival">Arrival and departure</a></li>
      <li><a href="#privacy">Privacy on this website</a></li>
      <li><a href="#accessibility">Accessibility</a></li>
      <li><a href="#ask-the-front-desk">Not yet published</a></li>
    </ul>
  </nav>
</header>

<section class="policy" id="cancellation" aria-labelledby="cancellation-title">
  <h2 id="cancellation-title">Cancellation</h2>
  <p class="policy__rule">${p.cancellation}</p>
  <p>This is the published policy for stays and packages. The Haven has not said whether it also covers spa treatments, tables or experiences, so for those, ask the front desk before you rely on it.</p>
  <p><a href="${href('contact')}">Ask the front desk</a></p>
</section>

<section class="policy" id="arrival" aria-labelledby="arrival-title">
  <h2 id="arrival-title">Arrival and departure</h2>
  <dl class="facts policy__facts">
    <div><dt>Check-in</dt><dd>From ${p.checkIn}</dd></div>
    <div><dt>Check-out</dt><dd>By ${p.checkOut}</dd></div>
    <div><dt>Front desk</dt><dd>${p.frontDesk}</dd></div>
  </dl>
  <p>${p.earlyArrival.replace('when you book', 'to your reservation request').replace(/the concierge/g, 'the front desk')}</p>

  <h3>Airport transfers</h3>
  <p>${faq(data, 'airport-transfers').replace(/^Yes\.\s*/, '').replace('when you book', 'to your reservation request').replace(/the concierge/g, 'the front desk')}</p>

  <h3>Day guests at the Bath House</h3>
  <p>${faq(data, 'spa-day-guests').replace('Book at least', 'Ask for a time at least')}</p>

  <h3>Children</h3>
  <p>${faq(data, 'children').replace(/^Very\.\s*/, 'Children are welcome. ')}</p>

  <h3>Packages</h3>
  <p>${p.packagesPeriod} ${p.packagesRates} ${p.packagesInclude}</p>

  <h3>How to reserve</h3>
  <p>There is one route: the reservation request, for stays, packages, treatments, tables and experiences alike. We ask for a name, an email and a phone number, and nothing more. This site has no booking system yet: a request is saved only in your browser and nothing is sent to the hotel, so follow it up by email or phone.</p>
  <p><a href="${reserveHref()}">Request a reservation</a></p>
</section>

<section class="policy" id="privacy" aria-labelledby="privacy-title">
  <h2 id="privacy-title">Privacy on this website</h2>
  <p>The hotel has not published a privacy policy. What follows describes only how this website behaves.</p>
  <ul class="policy__list">
    <li>A reservation request, and any draft you have not finished, is saved in this browser on this device. Nothing is sent to the hotel.</li>
    <li>The request asks for ${p.reservation.requestFields.map((f) => f.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}, and nothing more.</li>
    <li>You can see, and withdraw, what is saved on <a href="${href('my-stays')}">My stays</a>. Clearing this browser's site data removes it as well.</li>
    <li>The contact form opens your own email app with the message ready to send. It is not sent until you send it, from your account, to <a href="${c.emailHref}">${c.email}</a>.</li>
    <li>Because nothing is stored on a server, a different browser or device will not show your requests.</li>
  </ul>
  <p>Because nothing is sent, a saved request is not yet a booking. To reach the hotel, phone <a href="${c.phoneHref}">${c.phone}</a>, or email <a href="${c.emailHref}">${c.email}</a>.</p>
</section>

<section class="policy" id="accessibility" aria-labelledby="accessibility-title">
  <h2 id="accessibility-title">Accessibility</h2>
  <p>The hotel has not published an accessibility statement for the property. For access needs at the Haven itself, such as step-free routes, bathrooms or mobility help, ask the front desk before you arrive.</p>
  <h3>This website</h3>
  <p>We aim for this website to meet WCAG 2.2 level AA. These are aims, to be confirmed by testing, not a claim of conformance. What we are working to do:</p>
  <ul class="policy__list">
    <li>Every page works from the keyboard, with a visible focus mark and a skip link to the main content.</li>
    <li>Text and controls keep enough contrast, and buttons and links are large enough to tap.</li>
    <li>Pages are readable with scripts turned off, and reflow from a 360 px screen to a wide one without sideways scrolling.</li>
    <li>Motion is kept small and is turned off if your device asks for reduced motion.</li>
    <li>Form fields have labels, and errors say which field and what to change.</li>
  </ul>
  <p>If something here does not work for you, tell us at <a href="${c.emailHref}">${c.email}</a> or on <a href="${c.phoneHref}">${c.phone}</a>, and say how you would like to be answered.</p>
</section>

<section class="policy policy--open" id="ask-the-front-desk" aria-labelledby="open-title">
  <h2 id="open-title">Not yet published: ask the front desk</h2>
  <p>The Haven has not published these. We would rather say so than guess.</p>
  <ul class="policy__list">
    ${unpublished.map((u) => html`<li>${u}</li>`)}
  </ul>
  <p>${data.priceNotice} Whether a price includes taxes and fees is not published; it is the first question for the front desk.</p>
  <p>The front desk is ${c.frontDesk.toLowerCase()}: <a href="${c.phoneHref}">${c.phone}</a> or <a href="${c.emailHref}">${c.email}</a>.</p>
</section>`
  },
}
