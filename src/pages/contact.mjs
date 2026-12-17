import { html, price, reserveHref, href } from '../lib/helpers.mjs'
import { compass } from '../lib/chart.mjs'
import { demoNotice } from '../lib/demo-notice.mjs'

// Topics in the message form. `to` picks the recipient: events go to the events address.
const topics = (c) => [
  { value: 'A question for the front desk', label: 'A question for the front desk', to: c.email },
  { value: 'A wedding at Blue Mahoe House', label: 'A wedding', to: c.eventsEmail },
  { value: 'A boardroom day at Blue Mahoe House', label: 'A boardroom day', to: c.eventsEmail },
  { value: 'A retreat or other event', label: 'A retreat or other event', to: c.eventsEmail },
  { value: 'An airport transfer', label: 'An airport transfer', to: c.email },
]

const mapHref = (address) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const toFrontDesk = (s) => s.replace('when you book', 'to your reservation request').replace(/the concierge/g, 'the front desk')

export default {
  slug: 'contact',
  title: 'Contact',
  description:
    'Contact the Azure Haven front desk, open 24 hours: Norman Manley Boulevard, Negril, Jamaica. Weddings, retreats, boardroom days and transfers.',
  scripts: ['contact.js'],
  body: (data, ctx = {}) => {
    const target = ctx.target
    const c = data.contact
    const faq = (id) => data.faq.items.find((q) => q.id === id)
    const events = faq('events-and-weddings')
    const transfers = faq('airport-transfers')
    const house = data.stays.find((s) => s.id === 'blue-mahoe-house')
    const unpublished = data.outlets.filter((o) => !o.hours)
    const options = topics(c)
    const mailBody = encodeURIComponent('Hello,\n\n')
    // "holds twenty for a boardroom day and sixty for a reception": the two numbers, as the original words them.
    const [, boardroom = '', reception = ''] = events.answer.match(/holds (\w+) for a boardroom day and (\w+) for a reception/) || []

    // The other way in sits beside the form on wide screens and below it on narrow ones. Focus must follow what is seen
    // (WCAG 2.4.3), so it is in the markup at both places and 50-contact.css displays exactly one of them.
    const fallback = (place) => html`<p class="contact-form__fallback contact-form__fallback--${place}">Prefer to write it yourself? <a href="${c.emailHref}?body=${mailBody}">Open an email to ${c.email}</a> ${c.emailNote}, or call <a href="${c.phoneHref}">${c.phone}</a>.</p>`

    return html`
<section class="page-head contact-intro" id="contact-intro" aria-labelledby="contact-title">
  <div class="page-head__text contact-intro__text">
    <h1 class="page-head__title contact-intro__title" id="contact-title">${c.formHeading}</h1>
    <p class="page-head__lede contact-intro__lede">${c.formCopy.replace('the concierge', 'Wren')}</p>
    ${demoNotice(data)}
    <dl class="contact-intro__ways">
      <div class="contact-intro__way"><dt class="contact-intro__label">Call</dt><dd><a class="contact-intro__route-link" href="${c.phoneHref}">${c.phone}</a></dd></div>
      <div class="contact-intro__way"><dt class="contact-intro__label">Write</dt><dd><a class="contact-intro__route-link" href="${c.emailHref}">${c.email}</a> ${c.emailNote}</dd></div>
    </dl>
    <p class="contact-intro__route">To book a stay, a package, a treatment, a table or an experience, <a href="${reserveHref()}">request a reservation</a>. This page is for questions.${target === 'connected' ? html` Already planning a stay? <a href="/help/my-tickets/new">Raise a request</a> in the Haven's guest desk: sign in with your Haven guest login. In the form, choose Booking as the type. It's a request, not a confirmed booking.` : ''}</p>
    <p class="page-head__hour"><span class="page-head__hour-name">Night</span> The front desk is ${c.frontDesk.toLowerCase()}</p>
  </div>
  <div class="page-head__aside contact-intro__aside">${compass({ cls: 'contact-intro__compass' })}</div>
</section>

<section class="contact-form" id="message" data-reading-order="columns" aria-labelledby="message-title">
  <div class="contact-form__intro">
    <h2 class="contact-form__title" id="message-title">Send a message</h2>
    <p class="contact-form__how" id="message-how">This opens your own email app with the message already written. Nothing is sent from this site: you send it from your mail app.</p>
  </div>
  ${fallback('aside')}
  <form class="contact-form__form" id="contact-form" method="get" action="${c.emailHref}" aria-describedby="message-how"
    data-default-to="${c.email}" data-hides-reserve-bar>
    <div class="field contact-form__field contact-form__field--topic">
      <label for="cf-topic">What is it about?</label>
      <select id="cf-topic" name="subject">
        ${options.map((o) => html`<option value="${o.value}" data-to="${o.to}">${o.label}</option>`)}
      </select>
    </div>
    <div class="field contact-form__field">
      <label for="cf-name">${c.formFields[0]}</label>
      <input id="cf-name" name="name" type="text" autocomplete="name" required aria-describedby="cf-name-help cf-name-error">
      <p class="field__help" id="cf-name-help">The name you would like us to use.</p>
      <p class="field__error" id="cf-name-error" hidden></p>
    </div>
    <div class="field contact-form__field">
      <label for="cf-email">${c.formFields[1]}</label>
      <input id="cf-email" name="email" type="email" autocomplete="email" inputmode="email" spellcheck="false" required aria-describedby="cf-email-help cf-email-error">
      <p class="field__help" id="cf-email-help">The address we would reply to.</p>
      <p class="field__error" id="cf-email-error" hidden></p>
    </div>
    <div class="field contact-form__field contact-form__field--message">
      <label for="cf-message">${c.formFields[2]}</label>
      <textarea id="cf-message" name="body" rows="6" required aria-describedby="cf-message-help cf-message-error"></textarea>
      <p class="field__help" id="cf-message-help">Tell us what you need and the dates, if there are any.</p>
      <p class="field__error" id="cf-message-error" hidden></p>
    </div>
    <div class="contact-form__send">
      <button class="button button--primary contact-form__submit" type="submit">${c.formSubmitLabel}</button>
      <p class="contact-form__note">Name, email and message are required. Your email app opens with the message addressed to an example inbox, so nothing reaches the Haven from here. For real enquiries, phone the front desk on <a href="${data.contact.phoneHref}">${data.contact.phone}</a>.</p>
    </div>
    <p class="contact-form__status" id="cf-status" role="status"></p>
  </form>
  ${fallback('after')}
</section>

<section class="contact-events" id="events" aria-labelledby="events-title">
  <div class="contact-events__text">
    <h2 class="contact-events__title" id="events-title">Weddings, boardroom days and events at ${house.name}</h2>
    <p>${house.description}</p>
    <p>Our events address is <a href="mailto:${c.eventsEmail}">${c.eventsEmail}</a> ${c.emailNote}. In this demo it is an example, so for the events pack phone the front desk on <a href="${c.phoneHref}">${c.phone}</a>.</p>
    <p>${house.name} is also a private residence to stay in, sleeping up to ${house.guests}, from ${price(house.price)} ${house.priceUnit}. We do not publish event prices, so ask for one in your message. ${data.priceNotice}</p>
    <p><a class="link" href="${href('stay', 'blue-mahoe-house')}">See ${house.name}</a></p>
  </div>
  <dl class="contact-events__facts">
    <div class="contact-events__fact"><dt>People, for a boardroom day</dt><dd>${capital(boardroom)}</dd></div>
    <div class="contact-events__fact"><dt>People, for a reception</dt><dd>${capital(reception)}</dd></div>
  </dl>
</section>

<section class="contact-find" id="find-us" aria-labelledby="find-title">
  <div class="contact-find__where">
    <h2 class="contact-find__title" id="find-title">Find us</h2>
    <address class="contact-find__address">${c.address}</address>
    <p><a href="${mapHref(c.address)}">Open the address on a map</a> (your maps app or browser).</p>
    <p>${toFrontDesk(transfers.answer.replace(/^Yes\. /, ''))} For step-by-step directions, ask the front desk when you call.</p>
    <dl class="facts contact-find__times">
      <div><dt>Check-in</dt><dd>From ${data.policies.checkIn}</dd></div>
      <div><dt>Check-out</dt><dd>By ${data.policies.checkOut}</dd></div>
    </dl>
    <p class="contact-find__early">${toFrontDesk(data.policies.earlyArrival)}</p>
  </div>
  <div class="contact-find__hours">
    <h3 class="contact-find__subtitle" id="hours-title">Hours</h3>
    <table class="contact-hours" aria-labelledby="hours-title">
      <thead><tr><th scope="col">Place</th><th scope="col">Hours</th></tr></thead>
      <tbody>
        ${data.hours.map((h) => html`<tr><th scope="row">${h.place}</th><td>${h.display}</td></tr>`)}
        ${unpublished.map((o) => html`<tr><th scope="row">${o.name}</th><td>${o.meal}. Ask the front desk for the hours.</td></tr>`)}
      </tbody>
    </table>
  </div>
</section>`
  },
}
