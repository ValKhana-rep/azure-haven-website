import { html, price, img, href, staysOnly, reserveHref } from '../lib/helpers.mjs'
import { scaleBar, spot } from '../lib/chart.mjs'

// Every fact (name, guests, size, price, description, amenities, times, policies) is read from site-data.
// Copy written here only frames those facts. Nothing is added to the fact set.

// Who each stay is for, phrased for a reader scanning the comparison. Keyed by the data's category.
const FOR = {
  Solo: 'Travelling alone',
  Couples: 'Two of you',
  Families: 'A family',
  Business: 'A small team',
}
const forLabel = (s) => FOR[s.category] || s.category

const guests = (n) => `${n} ${n === 1 ? 'guest' : 'guests'}`

// Alt text describes what each photo actually shows (BRIEF photo table), not what we wish it showed.
const PHOTO = {
  // the quiet one: a tall crop beside a narrow column of text
  'driftwood-studio': { name: 'photo-11-portrait', alt: 'A room with a sofa, a table lamp and a bed.', sizes: '(min-width: 60rem) min(44.6vw, 40.125rem), 100vw' },
  // the widest picture on the page, edge to edge
  'sea-grape-suite': { name: 'photo-10', alt: 'A white bed on a timber floor, with sun coming through open doors.', sizes: '100vw' },
  // runs off the right edge of a warm band; the text beside it sets the height (about 43rem, then 40rem), so the photo is drawn that x 1.5 wide
  'mango-walk-villa': { name: 'photo-12', alt: 'A warm timber room looking out to the garden.', sizes: '(min-width: 75rem) max(60rem, 26.25vw + 24.1rem), (min-width: 60rem) 65rem, 100vw' },
  // Tight crop of photo-04 (AUDIT R4.3). No boardroom table is in it: the alt is the one in content/images.json.
  'blue-mahoe-house': { name: 'boardroom', alt: 'Glass-walled interior with black metal frames, a grey sofa with blue cushions and a white standing lamp.', sizes: '(min-width: 60rem) min(33.4vw, 30rem), 100vw' },
}
const photoFor = (s) => PHOTO[s.id] || (s.photo && !s.photo.endsWith('.png') ? { name: s.photo, alt: '' } : null)

// One line of character per stay, built only from its own published description and facts.
const LEDE = {
  Solo: 'For one, and quiet on purpose.',
  Couples: 'For two, on the water.',
  Families: 'For the whole family, children included.',
  Business: 'A house for a team that needs to work.',
}

// "3:00 pm" -> "15:00", for <time datetime>
const isoTime = (t) => { const m = /(\d+):(\d+)\s*(am|pm)/i.exec(t || ''); if (!m) return ''; const h = (Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0); return `${String(h).padStart(2, '0')}:${m[2]}` }

const faqAnswer = (data, id) => (data.faq?.items || []).find((q) => q.id === id)?.answer || ''

const stayBlock = (data, s) => {
  const ph = photoFor(s)
  const extra = s.id === 'blue-mahoe-house' ? faqAnswer(data, 'wifi-and-work') : ''
  return html`<section class="stay stay--${s.id}" id="${s.id}" aria-labelledby="${s.id}-h" data-category="${s.category}">
  ${ph ? html`<figure class="stay__media">${img(ph.name, { alt: ph.alt, sizes: ph.sizes || '100vw', cls: 'stay__img', eager: false })}</figure>` : ''}
  <div class="stay__body">
    <div class="stay__intro">
    <p class="stay__for">${forLabel(s)}</p>
    <h2 class="stay__name" id="${s.id}-h">${s.name}</h2>
    <p class="stay__description">${s.description}</p>
    </div>
    <div class="stay__detail">
    <dl class="facts stay__facts">
      <div class="stay__fact"><dt>Sleeps</dt><dd>${guests(s.guests)}</dd></div>
      <div class="stay__fact stay__fact--size"><dt>Size</dt><dd>${scaleBar(s.sizeM2)}</dd></div>
      <div class="stay__fact stay__fact--price"><dt>Price</dt><dd><data value="${s.price}">${price(s.price)}</data> <span class="stay__unit">${s.priceUnit || 'per night'}</span></dd></div>
    </dl>
    ${s.amenities?.length ? html`<h3 class="stay__subhead" id="${s.id}-in">In the ${s.category === 'Families' ? 'villa' : s.category === 'Business' ? 'house' : s.category === 'Solo' ? 'studio' : 'suite'}</h3>
    <ul class="stay__amenities" aria-labelledby="${s.id}-in">
      ${s.amenities.map((a) => html`<li>${a.replace(/^Boardroom for \d+$/, 'Boardroom')}</li>`)}
    </ul>` : ''}
    ${extra ? html`<p class="stay__note">${extra}</p>` : ''}
    ${s.id === 'blue-mahoe-house' && data.contact?.eventsEmail ? html`<p class="stay__note">Planning a boardroom day or a reception? Our events address is <a href="mailto:${data.contact.eventsEmail}">${data.contact.eventsEmail}</a> ${data.contact.emailNote}. In this demo it is an example, so for the events pack phone the front desk on <a href="${data.contact.phoneHref}">${data.contact.phone}</a>.</p>` : ''}
    <p class="stay__action"><a class="button button--primary" href="${reserveHref(s.id)}">Request this stay<span class="visually-hidden">: ${s.name}</span></a></p>
    </div>
  </div>
</section>`
}

export default {
  slug: 'stay',
  title: 'Rooms and suites',
  description:
    'Four stays on the Negril coast: a studio for one, an oceanfront suite for two, a family villa for five and a private house for eight.',
  body: (data) => {
    const stays = data.stays || []
    const p = data.policies || {}
    const transfer = faqAnswer(data, 'airport-transfers').replace(/^Yes\.\s*/, '').replace('when you book', 'to your reservation request').replace(/the concierge/g, 'the front desk')
    const total = (data.stats || []).find((x) => /suites/i.test(x.label))

    return html`<header class="page-head stay-head">
  <div class="page-head__text">
  <h1 class="page-head__title">Rooms and suites for the way you travel</h1>
  <p class="page-head__lede">Four stays for couples, families, solo travellers and small teams, all with the sea in earshot.</p>
  ${total ? html`<p class="page-head__note">${total.value === '31' ? 'Thirty-one' : total.value} ${total.label.toLowerCase()} across the Haven, in the four kinds below. Ask the front desk what is free for your dates.</p>` : ''}
  </div>
  <div class="page-head__aside stay-head__aside">${spot('sea-grape')}</div>
  ${p.checkIn ? html`<p class="page-head__hour"><time datetime="${isoTime(p.checkIn)}">${p.checkIn.replace(':00', '')}</time> Check-in</p>` : ''}
</header>

<section class="stay-compare" aria-labelledby="stay-compare-h">
  <h2 class="stay-compare__title" id="stay-compare-h">Find your stay</h2>
  <p class="stay-compare__intro">Start with who is coming. Each name jumps to its full description.</p>
  ${stays.length ? html`<div class="compare__wrap stay-compare__wrap" role="region" aria-labelledby="stay-compare-caption" tabindex="0">
    <table class="compare stay-compare__table">
      <caption id="stay-compare-caption">The four stays compared: who each suits, how many it sleeps, its size and its price per night</caption>
      <thead>
        <tr>
          <th scope="col">Stay</th>
          <th scope="col">Best for</th>
          <th scope="col">Sleeps</th>
          <th scope="col">Size</th>
          <th scope="col">Per night</th>
        </tr>
      </thead>
      <tbody>
        ${stays.map((s) => html`<tr class="stay-compare__row" data-category="${s.category}">
          <th scope="row"><a href="#${s.id}">${s.name}</a></th>
          <td data-label="Best for">${forLabel(s)}</td>
          <td data-label="Sleeps"><data value="${s.guests}">${guests(s.guests)}</data></td>
          <td data-label="Size" class="stay-compare__size">${scaleBar(s.sizeM2)}</td>
          <td data-label="Per night"><data value="${s.price}">${price(s.price)}</data></td>
        </tr>`)}
      </tbody>
    </table>
  </div>
  <p class="price-note stay-compare__note">${data.priceNotice} Prices are per night. Ask the front desk about taxes and fees.</p>`
  : html`<p class="empty">No stays are listed right now. Ask the front desk on <a href="${data.contact?.phoneHref}">${data.contact?.phone}</a>.</p>`}
</section>

<div class="stay-list">
  ${stays.map((s) => stayBlock(data, s))}
</div>

<section class="stay-arrival" aria-labelledby="stay-arrival-h">
  <h2 class="stay-arrival__title" id="stay-arrival-h">Arriving and leaving</h2>
  <dl class="facts stay-arrival__times">
    <div class="stay-arrival__time"><dt>Check-in</dt><dd>From ${p.checkIn}</dd></div>
    <div class="stay-arrival__time"><dt>Check-out</dt><dd>By ${p.checkOut}</dd></div>
    <div class="stay-arrival__time"><dt>Front desk</dt><dd>${p.frontDesk}</dd></div>
  </dl>
  <p class="stay-arrival__note">${p.earlyArrival.replace('when you book', 'to your reservation request').replace(/the concierge/g, 'the front desk')}</p>
  ${transfer ? html`<h3 class="stay-arrival__subhead">From the airport</h3>
  <p class="stay-arrival__note">${transfer}</p>` : ''}
  <h3 class="stay-arrival__subhead">If your plans change</h3>
  <p class="stay-arrival__note">${staysOnly(p.cancellation)} <a href="${href('policies')}">Read the full policy</a></p>
</section>

<section class="closing stay-close" aria-labelledby="stay-close-h">
  <h2 class="stay-close__title" id="stay-close-h">Not sure which one?</h2>
  <p class="stay-close__text">Tell the front desk who is coming and when, and ask which suite or villa suits you.</p>
  <p class="stay-close__actions">
    <a class="button button--primary" href="${href('contact')}#message">Message the front desk</a>
    <a class="link" href="${reserveHref()}">Request a reservation</a>
  </p>
</section>`
  },
}
