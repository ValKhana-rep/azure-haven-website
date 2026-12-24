import { html, href, signedOutNote, reserveHref } from '../lib/helpers.mjs'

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
    'Cancellation, check-in and check-out, transfers, children, what this website stores, and accessibility at Azure Haven.',
  body: (data, { target } = {}) => {
    const connected = target === 'connected'
    const tickets = html`<a href="/help/my-tickets">My tickets</a>`
    const p = data.policies
    const c = data.contact
    // Things we have not written down yet. Each is a question for the front desk, not a rule.
    const notYetWritten = [
      'Taxes and service charges',
      'Deposits and payment methods',
      'Pets',
      'Minimum ages for children, and extra-bed terms',
      'ID and documents at check-in',
    ]
    return html`
<header class="page-head policies-head">
  <h1 class="page-head__title" id="policies-title">Policies</h1>
  <p class="page-head__lede">Our policies, stated once. For anything not on this page, ask the front desk. It is ${c.frontDesk.toLowerCase()}.</p>
  <nav class="toc policies-nav" aria-label="On this page">
    <ul class="toc__list policies-nav__list">
      <li><a href="#cancellation">Cancellation</a></li>
      <li><a href="#arrival">Arrival and departure</a></li>
      <li><a href="#privacy">Privacy on this website</a></li>
      <li><a href="#accessibility">Accessibility</a></li>
      <li><a href="#ask-the-front-desk">Ask the front desk</a></li>
    </ul>
  </nav>
</header>

<section class="policy" id="cancellation" aria-labelledby="cancellation-title">
  <h2 id="cancellation-title">Cancellation</h2>
  <p class="policy__rule">${p.cancellation}</p>
  <p>${p.cancellationScopeNote}</p>
  <p><a class="link" href="${href('contact')}">Ask the front desk</a></p>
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
  <p>There is one route: the reservation request, for stays, packages, treatments, tables and experiences alike. We ask for a name, an email and a phone number${connected ? ', with your request and a note if you want to add one' : ', and nothing more'}. ${connected
    ? html`Your request is saved in this browser. If you are signed in with your Haven guest login when you save it, it also goes to the front desk. ${signedOutNote()} Once sent, a request is held in the Haven’s guest desk and is in ${tickets}. It is a request, not a confirmed booking.`
    : 'We do not have a booking system on this website yet. A request is saved only in your browser and nothing is sent to us, so follow it up by email or phone.'}</p>
  <p><a class="link" href="${reserveHref()}">Request a reservation</a></p>
</section>

<section class="policy" id="privacy" aria-labelledby="privacy-title">
  <h2 id="privacy-title">Privacy on this website</h2>
  <p>We have not written a privacy policy for this website yet. We will share how we handle your details on request, so ask the front desk. Until then, this is how the website behaves.</p>
  <ul class="policy__list">
    <li>A reservation request, and any draft you have not finished, is saved in this browser on this device. ${connected ? html`A request you save while signed in with your Haven guest login is also sent to us, and is then in ${tickets}. ${signedOutNote()} A draft is not sent.` : 'Nothing is sent to us.'}</li>
    <li>The request asks for ${p.reservation.requestFields.map((f) => f.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}${connected ? '. What is sent to us is those details, your request (its reference, what you chose, the dates or time, the guests, an airport transfer, whether you are staying with us, and the estimate) and your note if you write one' : ', and nothing more'}.</li>
    <li>You can see, withdraw and delete what is saved on <a href="${href('my-stays')}">My stays</a>. Clearing this browser’s site data removes it as well.</li>
    <li>The contact form opens your own email app with the message ready to send. It is not sent until you send it, from your account, to <a href="${c.emailHref}">${c.email}</a> ${c.emailNote}.</li>
    ${connected
      ? html`<li>Once a request is sent, it is held in the Haven’s guest desk. Deleting it from this browser does not delete it there.</li>
    <li>Questions you put to Ask Wren are sent to an AI service, so please do not include personal details.</li>
    <li>Calls to the AI receptionist go through LiveKit, which carries the sound, and Google, whose AI listens and answers. These companies may process and keep call data outside Jamaica, under their own terms.</li>
    <li>We do not keep a sound recording. We keep a written transcript of what you and the AI say, with your earlier chat with Wren, for about 30 days. Managers and the staff who handle your request can read it.</li>
    <li>If you leave a name and number for a call back, we remove them from your request 30 days after saving, or 7 days after your request is resolved, whichever comes first. The rest of the request and a record that the call took place are kept longer.</li>`
      : html`<li>Nothing is stored on a server, so a different browser or device will not show your requests.</li>`}
  </ul>
  <p>A saved request is not yet a booking. To reach us, phone <a href="${c.phoneHref}">${c.phone}</a>, or email <a href="${c.emailHref}">${c.email}</a> ${c.emailNote}.</p>
</section>

<section class="policy" id="accessibility" aria-labelledby="accessibility-title">
  <h2 id="accessibility-title">Accessibility</h2>
  <p>We do not have a written accessibility statement for the property yet. For step-free routes, bathrooms or mobility help at the Haven, ask the front desk before you arrive.</p>
  <h3>This website</h3>
  <p>We aim for this website to meet WCAG 2.2 level AA. These are aims, to be confirmed by testing, not a claim of conformance. What we are working to do:</p>
  <ul class="policy__list">
    <li>Every page works from the keyboard, with a visible focus mark and a skip link to the main content.</li>
    <li>Text and controls keep enough contrast, and buttons and links are large enough to tap.</li>
    <li>Pages are readable with scripts turned off, and reflow from a 320 px screen to a wide one without sideways scrolling.</li>
    <li>Motion is kept small and is turned off if your device asks for reduced motion.</li>
    <li>Form fields have labels, and errors say which field and what to change.</li>
  </ul>
  <p>If something here does not work for you, tell us at <a href="${c.emailHref}">${c.email}</a> ${c.emailNote} or on <a href="${c.phoneHref}">${c.phone}</a>, and say how you would like to be answered.</p>
</section>

<section class="policy policy--open" id="ask-the-front-desk" aria-labelledby="open-title">
  <h2 id="open-title">Ask the front desk</h2>
  <p>These are not in our policies yet. Please ask the front desk before you rely on any of them:</p>
  <ul class="policy__list">
    ${notYetWritten.map((u) => html`<li>${u}</li>`)}
  </ul>
  <p>${data.priceNotice} Ask whether a price includes taxes and fees.</p>
  <p>The front desk is ${c.frontDesk.toLowerCase()}: <a href="${c.phoneHref}">${c.phone}</a> or <a href="${c.emailHref}">${c.email}</a> ${c.emailNote}.</p>
</section>`
  },
}
