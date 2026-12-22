import { html, price, img, href, staysOnly, reserveHref, OPENER_ART, OPENER_SIZES } from '../lib/helpers.mjs'
import { dayCurve, spot } from '../lib/chart.mjs'

// The data file was written for a one-page site: its links are in-page hashes (#rooms, #spa ...).
// This site is multi-page, so each hash maps to the page that now holds that section.
const PAGE_FOR_HASH = {
  '#offers': 'offers',
  '#rooms': 'stay',
  '#spa': 'spa',
  '#dining': 'dining',
  '#experiences': 'experiences',
  '#faq': 'faq',
  '#contact': 'contact',
  '#reserve': 'reserve',
  // The Cascade's own entry on the dining page (its id there is outlet-the-cascade).
  '#outlet-the-cascade': 'dining.html#outlet-the-cascade',
}
const pageLink = (hash) => {
  const target = PAGE_FOR_HASH[hash]
  if (!target) return hash
  return target.includes('.html') ? target : href(target)
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const word = (n) => WORDS[n] ?? String(n)
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

const timeline = (data) => html`
  <section class="day" id="day" aria-labelledby="day-heading">
    <div class="day__head">
      <h2 id="day-heading" class="day__heading">A day at the Haven</h2>
      <p class="day__intro">The island keeps one clock. Here is the Haven’s, from first light to night. Everything else, ask.</p>
    </div>
    ${dayCurve(data.dayTimeline, { linkHref: pageLink, headingLevel: 3, id: 'day' })}
  </section>`

const stays = (data) => html`
  <section class="stays" id="stays" aria-labelledby="stays-heading">
    <h2 id="stays-heading" class="stays__heading">Rooms and suites for the way you travel</h2>
    <p class="stays__intro">Four stays for couples, families, solo travellers and small teams, all with the sea in earshot.</p>
    <table class="compare stays__table">
      <caption class="stays__caption">The ${word(data.stays.length)} stays compared, smallest to largest</caption>
      <thead>
        <tr>
          <th scope="col">Stay</th>
          <th scope="col">Best for</th>
          <th scope="col">Sleeps</th>
          <th scope="col">Size</th>
          <th scope="col">Rate</th>
          <th scope="col"><span class="visually-hidden">Reservation</span></th>
        </tr>
      </thead>
      <tbody>
        ${[...data.stays].sort((a, b) => a.sizeM2 - b.sizeM2).map((s) => html`
        <tr class="stays__row" id="stay-${s.id}">
          <th scope="row" class="stays__name">${s.name}</th>
          <td class="stays__suits" data-label="Best for">${s.category}</td>
          <td class="stays__sleeps" data-label="Sleeps">${s.guests} ${s.guests === 1 ? 'guest' : 'guests'}</td>
          <td class="stays__size" data-label="Size">${s.sizeM2} m²</td>
          <td class="stays__price" data-label="Rate"><data value="${s.price}">${price(s.price)}</data> ${s.priceUnit}</td>
          <td class="stays__action"><a class="button button--primary" href="${reserveHref(s.id)}">Request this stay<span class="visually-hidden">: ${s.name}</span></a></td>
        </tr>`)}
      </tbody>
    </table>
    <p class="price-note">${data.priceNotice}</p>
    <p class="stays__more"><a class="link" href="${href('stay')}">See the ${word(data.stays.length)} stays</a></p>
  </section>`

const season = (data) => {
  const p = data.packagesIntro
  return html`
  <section class="season" id="season" aria-labelledby="season-heading">
    <h2 id="season-heading" class="season__heading">${p.subheading}</h2>
    <p class="season__intro">${p.body}</p>
    <ul class="season__list">
      ${data.packages.map((k) => html`
      <li class="season__item" id="package-${k.id}">
        <h3 class="season__name">${k.name}<span class="season__nights">, ${k.nights} ${k.nights === 1 ? 'night' : 'nights'}</span></h3>
        <p class="season__badge">${k.badge}</p>
        <p class="season__for">${k.audience}</p>
        <p class="season__price">${k.priceLabel} <data value="${k.price}">${price(k.price)}</data>${k.priceUnit ? ` ${k.priceUnit}` : ''}</p>
        <a class="button button--primary" href="${reserveHref(k.id)}">Request this package<span class="visually-hidden">: ${k.name}</span></a>
      </li>`)}
    </ul>
    <p class="season__more"><a class="link" href="${href('offers')}">See all ${word(data.packages.length)} packages</a></p>
  </section>`
}

const bathHouse = (data) => {
  const t = data.treatments
  const shortest = t.reduce((a, b) => (b.durationMinutes < a.durationMinutes ? b : a))
  const longest = t.reduce((a, b) => (b.durationMinutes > a.durationMinutes ? b : a))
  const hours = data.hours.find((h) => h.place.includes('Bath House'))
  return html`
  <section class="bath" id="bath-house" aria-labelledby="bath-heading">
    <figure class="bath__photo bath__drawing">${spot('soaking-pool', { cls: 'bath__spot' })}</figure>
    <div class="bath__text">
      <p class="bath__name">${data.spa.eyebrow}</p>
      <h2 id="bath-heading" class="bath__heading">${data.spa.heading}</h2>
      <p class="bath__body">${data.spa.body}</p>
      <dl class="facts bath__facts">
        <div><dt>Open</dt><dd>${hours.display.replace('–', 'to')}</dd></div>
        <div><dt>Treatments</dt><dd>${cap(word(t.length))}, from the ${shortest.name} (${shortest.durationMinutes} min) to the ${longest.name} (${longest.durationMinutes} min)</dd></div>
      </dl>
      <p class="bath__more"><a class="link" href="${href('spa')}">See the treatments</a></p>
    </div>
  </section>`
}

const kitchens = (data) => html`
  <section class="kitchens" id="kitchens" aria-labelledby="kitchens-heading">
    <figure class="kitchens__photo">${img('verandah', { alt: 'Glasses of sorrel and sea moss with cut fruit on a verandah table.', sizes: '(min-width: 56rem) min(50.5vw, 45.5rem), 100vw' })}</figure>
    <div class="kitchens__text">
      <h2 id="kitchens-heading" class="kitchens__heading">${data.dining.heading}</h2>
      <p class="kitchens__body">${data.dining.body}</p>
      <ul class="kitchens__outlets">
        ${data.outlets.map((o) => html`
        <li class="kitchens__outlet"><span class="kitchens__outlet-name">${o.name}</span> <span class="kitchens__outlet-meal">${o.hours ? `${o.meal}, ${o.hours.replace('–', 'to')}` : o.meal}</span></li>`)}
      </ul>
      <p class="kitchens__more"><a class="link" href="${href('dining')}">See the ${word(data.outlets.length)} kitchens</a></p>
    </div>
  </section>`

const voice = (data) => {
  const q = data.testimonials.find((t) => t.id === 'jonas-m-copenhagen') ?? data.testimonials[0]
  return html`
  <section class="voice" id="voice" aria-labelledby="voice-heading">
    <h2 id="voice-heading" class="visually-hidden">A guest’s word</h2>
    <figure class="quote voice__figure">
      <blockquote class="quote__text voice__quote"><p>${q.quote}</p></blockquote>
      <figcaption class="quote__by voice__by">${q.guest}, ${q.from}</figcaption>
    </figure>
  </section>`
}

// The FAQ answer opens with "Yes." (it answers a question) and ends "Add a transfer when you book, or ask the
// concierge." There is no concierge in the rebuild and booking is one route, so keep only the fact sentence
// and point to the transfer line on the reservation request.
const transferLine = (answer) => {
  const fact = answer.split('. ').find((s) => s.includes('Montego Bay')) ?? answer
  return `${fact.replace(/\.$/, '')}. Ask for a transfer on your reservation request.`
}

const gettingHere = (data) => {
  const transfer = data.faq.items.find((i) => i.id === 'airport-transfers')
  const c = data.contact
  return html`
  <section class="arrive" id="getting-here" aria-labelledby="arrive-heading">
    <h2 id="arrive-heading" class="arrive__heading">Getting here</h2>
    <div class="arrive__text">
      <p class="arrive__transfer">${transferLine(transfer.answer)}</p>
      <dl class="facts arrive__facts">
        <div><dt>Address</dt><dd>${c.address}</dd></div>
        <div><dt>Check-in</dt><dd>From ${data.policies.checkIn}</dd></div>
        <div><dt>Check-out</dt><dd>By ${data.policies.checkOut}</dd></div>
        <div><dt>Front desk</dt><dd>${c.frontDesk}, <a href="${c.phoneHref}">${c.phone}</a></dd></div>
      </dl>
      <p class="arrive__more"><a class="link" href="${href('haven')}">Where the Haven is, on the coast</a></p>
      <p class="arrive__more"><a class="link" href="${href('contact')}">Contact</a></p>
    </div>
  </section>`
}

// The rule sits beside "See holiday offers", so it says that it is for stays (staysOnly).
const heroText = (data) => html`
      <p class="hero__place">${data.brand.location}</p>
      <h1 id="hero-heading" class="hero__heading">${data.hero.headline}</h1>
      <p class="hero__body">${data.hero.body}</p>
      <p class="hero__actions">
        <a class="button button--primary" href="${reserveHref()}">Request a reservation</a>
        ${data.hero.ctas.map((c) => html`<a class="link hero__link" href="${pageLink(c.href)}">${c.label}</a>`)}
      </p>
      <ul class="hero__facts">
        <li>${staysOnly(data.policies.cancellation)}</li>
        ${data.hero.trust.filter((t) => t.includes('Montego')).map((t) => html`<li>${t}</li>`)}
      </ul>`

export default {
  slug: 'index',
  scripts: ['day.js'],
  title: 'Azure Haven — Coastal Wellness Retreat, Jamaica',
  description:
    "A boutique coastal hotel and wellness retreat in Negril, Jamaica. Holiday packages, oceanfront suites, the Bath House spa and dining on the water’s edge.",
  body: (data, { target } = {}) => html`
  <section class="hero" id="top" aria-labelledby="hero-heading">
    <figure class="hero__photo">${img('photo-01', { alt: 'Pastel sunrise over a turquoise shoreline.', eager: true, sizes: OPENER_SIZES, art: OPENER_ART('photo-01-portrait') })}</figure>
    <div class="hero__text">${heroText(data)}</div>
  </section>
  ${timeline(data)}
  ${stays(data)}
  ${season(data)}
  ${bathHouse(data)}
  ${kitchens(data)}
  ${voice(data)}
  ${gettingHere(data)}
  <section class="closing" id="reserve-call" aria-labelledby="closing-heading">
    <h2 id="closing-heading" class="closing__heading">Tell us when you would like to come</h2>
    <p class="closing__body">We ask for a name, an email and a phone number${target === 'connected' ? ', with your request and a note if you want to add one' : ', and nothing more'}. The request is saved in this browser${target === 'connected' ? html`. If you are signed in with your Haven guest login when you save it, it also goes to the front desk. If not, it is not sent before you sign in. <a href="/help/my-tickets">My tickets</a> lists what was sent` : '; nothing is sent to the hotel until you write to us'}.</p>
    <p class="closing__action"><a class="button button--primary" href="${reserveHref()}">Request a reservation</a></p>
    <p class="closing__policy"><a class="link" href="${href('policies')}">Cancellation and house policies</a></p>
  </section>`,
}
