import { html, esc, price, reserveHref, href } from '../lib/helpers.mjs'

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

export default {
  slug: 'contact',
  title: 'Contact',
  description:
    'Contact the Azure Haven front desk, open 24 hours: Norman Manley Boulevard, Negril, Jamaica. Weddings, retreats, boardroom days and transfers.',
  scripts: ['contact.js'],
  body: (data) => {
    const c = data.contact
    const faq = (id) => data.faq.items.find((q) => q.id === id)
    const events = faq('events-and-weddings')
    const transfers = faq('airport-transfers')
    const early = faq('check-in-and-check-out')
    const house = data.stays.find((s) => s.id === 'blue-mahoe-house')
    const unpublished = data.outlets.filter((o) => !o.hours)
    const options = topics(c)
    const mailBody = encodeURIComponent('Hello,\n\n')

    return html`
<section class="page-head contact-intro" id="contact-intro" aria-labelledby="contact-title">
  <h1 class="page-head__title" id="contact-title">${c.formHeading}</h1>
  <p class="page-head__lede contact-intro__lede">${c.formCopy.replace('the concierge', 'Wren')}</p>
  <dl class="facts contact-intro__ways">
    <div><dt class="contact-intro__label">Phone</dt><dd><a href="${c.phoneHref}">${c.phone}</a></dd></div>
    <div><dt class="contact-intro__label">Email</dt><dd><a href="${c.emailHref}">${c.email}</a></dd></div>
    <div><dt class="contact-intro__label">Front desk</dt><dd>${c.frontDesk}</dd></div>
  </dl>
  <p class="contact-intro__route">To book a stay, a package, a treatment, a table or an experience, <a href="${reserveHref()}">request a reservation</a>. This page is for questions.</p>
</section>

<section class="contact-form" id="message" aria-labelledby="message-title">
  <h2 id="message-title">Send a message</h2>
  <p class="contact-form__how" id="message-how">This opens your own email app with the message already written. Nothing is sent from this site: you send it from your mail app. If it does not open, write to <a href="${c.emailHref}">${c.email}</a>.</p>
  <form class="contact-form__form" id="contact-form" method="get" action="${c.emailHref}" aria-describedby="message-how"
    data-default-to="${c.email}">
    <div class="field">
      <label for="cf-topic">What is it about?</label>
      <select id="cf-topic" name="subject">
        ${options.map((o) => html`<option value="${o.value}" data-to="${o.to}">${o.label}</option>`)}
      </select>
    </div>
    <div class="field">
      <label for="cf-name">${c.formFields[0]}</label>
      <input id="cf-name" name="name" type="text" autocomplete="name" required aria-describedby="cf-name-help cf-name-error">
      <p class="field__help" id="cf-name-help">The name you would like us to use.</p>
      <p class="field__error" id="cf-name-error" hidden></p>
    </div>
    <div class="field">
      <label for="cf-email">${c.formFields[1]}</label>
      <input id="cf-email" name="email" type="email" autocomplete="email" required aria-describedby="cf-email-help cf-email-error">
      <p class="field__help" id="cf-email-help">The address we would reply to.</p>
      <p class="field__error" id="cf-email-error" hidden></p>
    </div>
    <div class="field">
      <label for="cf-message">${c.formFields[2]}</label>
      <textarea id="cf-message" name="body" rows="6" required aria-describedby="cf-message-help cf-message-error"></textarea>
      <p class="field__help" id="cf-message-help">Tell us what you need and the dates, if there are any.</p>
      <p class="field__error" id="cf-message-error" hidden></p>
    </div>
    <p class="contact-form__note">All three fields are needed.</p>
    <button class="button button--primary" type="submit">${c.formSubmitLabel}</button>
    <p class="contact-form__status" id="cf-status" role="status"></p>
  </form>
  <p class="contact-form__fallback">Prefer to write it yourself? <a href="${c.emailHref}?body=${mailBody}">Open an email to ${c.email}</a>, or call <a href="${c.phoneHref}">${c.phone}</a>.</p>
</section>

<section class="contact-events" id="events" aria-labelledby="events-title">
  <h2 id="events-title">Weddings, boardroom days and events</h2>
  <p>${events.answer}</p>
  <dl class="facts contact-events__facts">
    <div><dt>Boardroom day</dt><dd>Twenty people</dd></div>
    <div><dt>Reception</dt><dd>Sixty people</dd></div>
    <div><dt>Where</dt><dd>${house.name}</dd></div>
    <div><dt>Events email</dt><dd><a href="mailto:${c.eventsEmail}">${c.eventsEmail}</a></dd></div>
  </dl>
  <p>${house.name} is also a private residence to stay in, sleeping up to ${house.guests}, from ${price(house.price)} ${house.priceUnit}. Event prices are not published, so ask in your message. ${data.priceNotice}</p>
  <p><a href="${href('stay', 'blue-mahoe-house')}">See ${house.name}</a></p>
</section>

<section class="contact-find" id="find-us" aria-labelledby="find-title">
  <h2 id="find-title">Find us</h2>
  <address class="contact-find__address">${c.address}</address>
  <p><a href="${mapHref(c.address)}">Open ${c.address} on a map</a> (opens in your maps app or browser).</p>
  <p>${transfers.answer.replace(/^Yes\. /, '').replace('when you book', 'to your reservation request').replace(/the concierge/g, 'the front desk')} No step-by-step directions are published.</p>

  <h3 id="hours-title">Hours</h3>
  <table class="compare contact-hours" aria-labelledby="hours-title">
    <thead><tr><th scope="col">Place</th><th scope="col">Hours</th></tr></thead>
    <tbody>
      ${data.hours.map((h) => html`<tr><th scope="row">${h.place}</th><td>${h.display}</td></tr>`)}
      ${unpublished.map((o) => html`<tr><th scope="row">${o.name}</th><td>${o.meal}; hours not published, ask the front desk</td></tr>`)}
    </tbody>
  </table>

  <h3 id="arrive-title">Arriving and leaving</h3>
  <dl class="facts contact-find__times">
    <div><dt>Check-in</dt><dd>from ${data.policies.checkIn}</dd></div>
    <div><dt>Check-out</dt><dd>by ${data.policies.checkOut}</dd></div>
  </dl>
  <p>${data.policies.earlyArrival.replace('when you book', 'to your reservation request').replace(/the concierge/g, 'the front desk')}</p>
</section>`
  },
}
