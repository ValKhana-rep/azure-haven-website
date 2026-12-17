import { html, href, reserveHref } from '../lib/helpers.mjs'
import { spot } from '../lib/chart.mjs'

// Answers come from data.faq.items. Two wording fixes are applied on the way through, because the
// reservation request is the one booking route and Wren is not the concierge (COPY.md section 11).
const tidy = (s) => s
  .replace(/\bthe concierge\b/g, 'the front desk')
  .replace(/\bwhen you book\b/g, 'to your reservation request')
  .replace(/\bBook at least\b/g, 'Ask for a time at least')

// Group order and membership. Items are looked up by id so the answers stay in site-data.
const GROUPS = [
  { id: 'arriving', title: 'Arriving', ids: ['check-in-and-check-out', 'airport-transfers', 'what-to-pack'] },
  { id: 'during-your-stay', title: 'During your stay', ids: ['children', 'spa-day-guests', 'wifi-and-work'] },
  { id: 'booking-and-events', title: 'Booking and events', ids: ['cancellation-policy', 'events-and-weddings'] },
]

export default {
  slug: 'faq',
  title: 'Guest FAQ',
  description:
    'Check-in and check-out, airport transfers, day guests at the spa, children, cancellation, events, Wi-Fi and what to pack.',
  body: (data, { target } = {}) => {
    const items = new Map(data.faq.items.map((i) => [i.id, i]))
    const p = data.policies
    const hoursOf = (start) => data.hours.find((h) => h.place.startsWith(start))
    const bathHouse = hoursOf('The Bath House')
    const cascade = hoursOf('The Cascade')
    const mahoe = data.stays.find((s) => s.id === 'blue-mahoe-house')
    const villa = data.stays.find((s) => s.id === 'mango-walk-villa')

    // One next step per answer, where one exists. All hrefs come from helpers or data.
    const nextStep = {
      'check-in-and-check-out': { label: 'Contact the front desk', href: href('contact') },
      'airport-transfers': { label: 'Request a reservation with a transfer', href: reserveHref() },
      'spa-day-guests': { label: 'See the Bath House treatments', href: href('spa') },
      'children': { label: `See ${villa.name}`, href: href('stay', villa.id) },
      'cancellation-policy': { label: 'Read the full policy', href: href('policies') },
      'events-and-weddings': { label: `Write to ${data.contact.eventsEmail} ${data.contact.emailNote}`, href: `mailto:${data.contact.eventsEmail}` },
      'wifi-and-work': { label: `See ${mahoe.name}`, href: href('stay', mahoe.id) },
    }

    const entry = (id) => {
      const item = items.get(id)
      if (!item) throw new Error(`faq: no item "${id}" in data.faq.items`)
      const next = nextStep[id]
      return html`
        <details class="faq__item" id="${item.id}" name="faq">
          <summary class="faq__question">${item.question}</summary>
          <div class="faq__answer">
            <p>${tidy(item.answer)}</p>
            ${id === 'cancellation-policy' ? html`<p>${data.policies.cancellationScopeNote}</p>` : ''}
            ${next ? html`<p class="faq__next"><a class="link" href="${next.href}">${next.label}</a></p>` : ''}
          </div>
        </details>`
    }

    const grouped = new Set(GROUPS.flatMap((g) => g.ids))
    const stray = data.faq.items.filter((i) => !grouped.has(i.id))
    if (stray.length) throw new Error(`faq: ungrouped items ${stray.map((i) => i.id).join(', ')}`)

    return html`
<section class="page-head faq-intro" aria-labelledby="faq-title">
 <div class="page-head__text faq-intro__text">
  <h1 class="page-head__title faq-intro__title" id="faq-title">${data.faq.lead.heading}</h1>
  <p class="page-head__lede faq-intro__lede">Before you arrive, the practical answers. Anything else, ask Wren at the top of every page, or the front desk, ${p.frontDesk.toLowerCase()}.</p>
  <nav class="toc faq-intro__jump" aria-label="Question groups">
    <ul class="toc__list faq-intro__jump-list">
      <li><a href="#quick-facts">Quick facts</a></li>
      ${GROUPS.map((g) => html`<li><a href="#${g.id}">${g.title}</a></li>`)}
    </ul>
  </nav>
  <p class="page-head__hour"><time datetime="11:00">11 am</time> Check-out</p>
 </div>
 <div class="page-head__aside faq-intro__aside">${spot('cocoa-coffee')}</div>
</section>

<section class="faq-facts" id="quick-facts" aria-labelledby="faq-facts-title">
  <h2 class="faq-facts__title" id="faq-facts-title">Quick facts</h2>
  <dl class="facts faq-facts__list">
    <div class="faq-facts__row"><dt>Check-in</dt><dd>From ${p.checkIn}</dd></div>
    <div class="faq-facts__row"><dt>Check-out</dt><dd>By ${p.checkOut}</dd></div>
    <div class="faq-facts__row"><dt>Front desk</dt><dd>${p.frontDesk}</dd></div>
    <div class="faq-facts__row"><dt>${bathHouse.place}</dt><dd>${bathHouse.display}</dd></div>
    <div class="faq-facts__row"><dt>${cascade.place}</dt><dd>${cascade.display}</dd></div>
    <div class="faq-facts__row faq-facts__row--wide"><dt>Cancellation</dt><dd>${p.cancellation} ${p.cancellationScopeNote} <a href="${href('policies')}">Read the full policy</a></dd></div>
  </dl>
</section>

${GROUPS.map((g) => html`
<section class="faq-group" id="${g.id}" aria-labelledby="${g.id}-title">
  <h2 class="faq-group__title" id="${g.id}-title">${g.title}</h2>
  <div class="faq-group__items">${g.ids.map(entry)}</div>
</section>`)}

<section class="closing faq-help" aria-labelledby="faq-help-title">
  <h2 class="faq-help__title" id="faq-help-title">Not answered here</h2>
  <p>Ask Wren, which ${target === 'connected' ? 'answers with AI help from this site’s published information' : 'searches the answers on this site'}, or write to the front desk. To book, send a reservation request.</p>
  <ul class="faq-help__links">
    <li><a class="button button--primary faq-help__primary" href="${reserveHref()}">Request a reservation</a></li>
    <li><a class="link" href="${href('contact')}">Contact the front desk</a></li>
    <li><a class="link" href="${data.contact.phoneHref}">${data.contact.phone}</a></li>
  </ul>
</section>`
  },
}
