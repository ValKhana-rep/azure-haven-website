import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { html, raw, img, href, reserveHref } from '../lib/helpers.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
// The Jamaica map is read at build time and inlined, so it works from file:// and with JS off.
const readMap = () => {
  try {
    return fs.readFileSync(path.join(ROOT, 'site/assets/img/jamaica-map.svg'), 'utf8').replace(/^<\?xml[^>]*>\s*/, '').trim()
  } catch {
    return ''
  }
}

const statValue = (data, label) => data.stats.find((s) => s.label === label)

export default {
  slug: 'haven',
  title: 'The Haven',
  description:
    'A family house on a stretch of Negril coast too rocky for the crowds, now thirty-one suites, a spa built into the old cistern and a kitchen that buys from whichever boat comes in first.',
  body: (data) => {
    const { haven, brand, contact, policies, quoteFromKingston: kingston, hours } = data
    const suites = statValue(data, 'Suites and villas')
    const coast = statValue(data, 'Of quiet coast')
    const drive = statValue(data, 'From Montego Bay')
    const rooms = data.stats.find((s) => /treatment rooms/.test(s.label))
    const transfer = data.faq.items.find((q) => q.id === 'airport-transfers')
    const children = data.faq.items.find((q) => q.id === 'children')
    const frontDesk = hours.find((h) => h.place === 'Front desk')
    const bathHouse = hours.find((h) => h.place.startsWith('The Bath House'))
    const map = readMap()

    return html`
<section class="page-head haven-intro" aria-labelledby="haven-title">
  <div class="haven-intro__text">
    <h1 class="page-head__title haven-intro__title" id="haven-title">${haven.heading}</h1>
    <p class="page-head__lede haven-intro__lead">${haven.body}</p>
  </div>
  <figure class="haven-intro__figure">
    ${img('photo-06', {
      alt: 'The infinity pool at Azure Haven, with palms and the deep blue sea beyond.',
      sizes: '(min-width: 60rem) 50vw, 100vw',
      cls: 'haven-intro__img',
      eager: true,
    })}
  </figure>
</section>

<section class="haven-family" aria-labelledby="haven-family-title">
  <h2 id="haven-family-title">The house today</h2>
  <p>There are ${suites.value === '31' ? 'thirty-one' : suites.value} suites and villas, from the ${data.stays[0].name} for one guest to ${[...data.stays].sort((a, b) => b.guests - a.guests)[0].name} for ${['zero','one','two','three','four','five','six','seven','eight','nine','ten'][Math.max(...data.stays.map((x) => x.guests))] ?? Math.max(...data.stays.map((x) => x.guests))}.</p>
  <p>The Bath House has six treatment rooms behind louvered shutters and an outdoor soaking pool.</p>
  <p>The kitchen is plant-forward and alcohol-free: fruit picked that morning, fish landed at first light.</p>
  <p>Children are welcome. ${children.answer.replace(/^Very\.\s*/, '')}</p>
  <ul class="haven-family__links">
    <li><a href="${href('stay')}">See the suites and villas</a></li>
    <li><a href="${href('spa')}">Visit the Bath House</a></li>
    <li><a href="${href('dining')}">See the three kitchens</a></li>
  </ul>
</section>

<section class="haven-facts" aria-labelledby="haven-facts-title">
  <h2 id="haven-facts-title">In figures</h2>
  <dl class="facts haven-facts__list">
    <div class="haven-facts__item">
      <dt>${suites.label}</dt>
      <dd>${suites.value}</dd>
    </div>
    <div class="haven-facts__item">
      <dt>${coast.label}</dt>
      <dd>${coast.value}</dd>
    </div>
    <div class="haven-facts__item">
      <dt>${drive.label}</dt>
      <dd>${drive.value}</dd>
    </div>
    ${rooms ? html`<div class="haven-facts__item">
      <dt>${rooms.label}</dt>
      <dd>${rooms.value}</dd>
    </div>` : ''}
  </dl>
</section>

<section class="haven-coast" aria-labelledby="haven-coast-title">
  <h2 id="haven-coast-title">The coast</h2>
  <p>The house keeps ${coast.value} of quiet coast. ${data.stays[1].name} is oceanfront, ${data.stays[2].name} is steps from the family beach, and ${data.outlets[2].name} serves lunch in the sand.</p>
  <p>The ${data.experiences[1].name} (${data.experiences[1].duration.toLowerCase()}) leaves at first light for the reef. ${data.experiences[0].name} is a guided morning at the falls (${data.experiences[0].duration.toLowerCase()}).</p>
  <p class="haven-coast__links">
    <a href="${href('experiences')}">See the experiences</a>
  </p>
</section>

<section class="haven-quote" aria-labelledby="haven-quote-title">
  <h2 class="haven-quote__heading" id="haven-quote-title">From a guest</h2>
  <figure class="quote haven-quote__figure">
    <blockquote class="quote__text haven-quote__text">
      <p>${kingston.quote}</p>
    </blockquote>
    <figcaption class="quote__by haven-quote__cite">${kingston.attribution}</figcaption>
  </figure>
</section>

<section class="haven-getting-here" aria-labelledby="haven-getting-title">
  <h2 id="haven-getting-title">Getting here</h2>
  <div class="haven-getting-here__grid">
    <div class="haven-getting-here__text">
      <p>${transfer.answer.replace(/^Yes\.\s*/, '').replace('when you book', 'to your reservation request').replace('the concierge', 'the front desk')}</p>
      <dl class="facts haven-getting-here__details">
        <div>
          <dt>Address</dt>
          <dd>${contact.address}</dd>
        </div>
        <div>
          <dt>Check-in</dt>
          <dd>From ${policies.checkIn}</dd>
        </div>
        <div>
          <dt>Check-out</dt>
          <dd>By ${policies.checkOut}</dd>
        </div>
        <div>
          <dt>${frontDesk.place}</dt>
          <dd>${frontDesk.display}. <a href="${contact.phoneHref}">${contact.phone}</a></dd>
        </div>
        <div>
          <dt>${bathHouse.place}</dt>
          <dd>${bathHouse.display}</dd>
        </div>
      </dl>
      <p>We have not published step-by-step directions. <a href="${href('contact')}">Ask the front desk for directions</a>.</p>
    </div>
    <figure class="haven-getting-here__map">
      ${raw(map)}
      <figcaption>Negril, at the western tip of Jamaica, and Montego Bay (MBJ) on the north-west coast: about ${drive.value.replace('min', 'minutes')} apart by road.</figcaption>
    </figure>
  </div>
</section>

<section class="closing haven-reserve" aria-labelledby="haven-reserve-title">
  <h2 id="haven-reserve-title">Tell us when you would like to come</h2>
  <p>We ask for a name, an email and a phone number, and nothing more. The request is saved in this browser; nothing is sent to the hotel until you write to us.</p>
  <p><a class="button button--primary haven-reserve__cta" href="${reserveHref()}">Request a reservation</a></p>
  <p class="haven-reserve__note">${policies.cancellation}</p>
</section>
`
  },
}
