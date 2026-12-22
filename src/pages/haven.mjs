import { html, img, href, staysOnly, reserveHref, OPENER_ART, OPENER_SIZES } from '../lib/helpers.mjs'
import { routeMap, spot } from '../lib/chart.mjs'

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const word = (n) => WORDS[n] ?? String(n)
const firstSentence = (s) => (s.match(/^[^.]*\./) || [s])[0]
const lastSentence = (s) => (s.match(/[^.]*\.\s*$/) || [s])[0].trim()

export default {
  slug: 'haven',
  title: 'The Haven',
  description:
    'A family house on a stretch of Negril coast too rocky for the crowds, now thirty-one suites, a spa built into the old cistern and a kitchen that buys from whichever boat comes in first.',
  body: (data, { target } = {}) => {
    const { haven, contact, policies, quoteFromKingston: kingston, hours, stats } = data
    const stat = (re) => stats.find((s) => re.test(s.label))
    const suites = stat(/^Suites/)
    const drive = stat(/Montego Bay/)
    const byId = (list, id) => list.find((x) => x.id === id)
    const transfer = byId(data.faq.items, 'airport-transfers')
    const children = byId(data.faq.items, 'children')
    const frontDesk = hours.find((h) => h.place === 'Front desk')
    const smallest = [...data.stays].sort((a, b) => a.guests - b.guests)[0]
    const largest = [...data.stays].sort((a, b) => b.guests - a.guests)[0]
    const seaGrape = byId(data.stays, 'sea-grape-suite')
    const mangoWalk = byId(data.stays, 'mango-walk-villa')
    const firefly = byId(data.outlets, 'firefly-beach-kitchen')
    const catamaran = byId(data.experiences, 'sunrise-catamaran')
    const blueHole = byId(data.experiences, 'blue-hole-and-falls')
    const driveWords = drive.value.replace('min', 'minutes')
    const reservation = policies.reservation

    // Places on the coast, in the order a guest meets them through the day. Each line is the item's own words.
    const shore = [
      { name: catamaran.name, when: catamaran.duration, line: catamaran.description, to: href('experiences', `${catamaran.id}-h`) },
      { name: seaGrape.name, when: `Sleeps ${seaGrape.guests}`, line: firstSentence(seaGrape.description), to: href('stay', `${seaGrape.id}-h`) },
      { name: mangoWalk.name, when: `Sleeps ${mangoWalk.guests}`, line: lastSentence(mangoWalk.description), to: href('stay', `${mangoWalk.id}-h`) },
      { name: firefly.name, when: firefly.meal, line: firefly.description, to: href('dining', `${firefly.id}-title`) },
    ]

    return html`
<section class="page-head haven-intro" aria-labelledby="haven-title">
  <div class="haven-intro__text">
    <h1 class="page-head__title haven-intro__title" id="haven-title">${haven.heading}</h1>
    <p class="page-head__lede haven-intro__lead">${haven.body}</p>
  </div>
  <figure class="haven-intro__figure">
    ${img('photo-06', {
      alt: 'The infinity pool at Azure Haven, with palms and the deep blue sea beyond.',
      sizes: OPENER_SIZES,
      art: OPENER_ART('photo-06-portrait'),
      cls: 'haven-intro__img',
      eager: true,
    })}
  </figure>
</section>

<section class="haven-family" aria-labelledby="haven-family-title">
  <div class="haven-family__text">
    <h2 class="haven-family__title" id="haven-family-title">The house today</h2>
    <p><strong class="haven-family__runin">The rooms.</strong> From ${smallest.name} for ${word(smallest.guests)} guest to ${largest.name} for ${word(largest.guests)}: ${suites.value} suites and villas in all.</p>
    <p><strong class="haven-family__runin">The Bath House.</strong> ${firstSentence(data.spa.body)}</p>
    <p><strong class="haven-family__runin">The kitchens.</strong> ${data.dining.body}</p>
    <p><strong class="haven-family__runin">Children.</strong> Welcome. ${children.answer.replace(/^Very\.\s*/, '')}</p>
    <ul class="haven-family__links">
      <li><a href="${href('stay')}">The suites and villas</a></li>
      <li><a href="${href('spa')}">The Bath House</a></li>
      <li><a href="${href('dining')}">The three kitchens</a></li>
    </ul>
  </div>
  <div class="haven-facts" role="group" aria-labelledby="haven-facts-title">
    <h2 class="haven-facts__title" id="haven-facts-title">In figures</h2>
    <dl class="haven-facts__list">
      ${stats.map((s) => html`<div class="haven-facts__item">
        <dt class="haven-facts__label">${s.label}</dt>
        <dd class="haven-facts__value">${s.value}</dd>
      </div>`)}
    </dl>
  </div>
</section>

<section class="haven-coast" aria-labelledby="haven-coast-title">
  <div class="haven-coast__head">
    ${spot('almond-tree', { cls: 'haven-coast__art' })}
    <h2 class="haven-coast__title" id="haven-coast-title">The coast</h2>
    <p class="haven-coast__intro">${stat(/coast/).value} of it, too rocky for the crowds. Along it, from first light on:</p>
  </div>
  <ol class="haven-coast__list">
    ${shore.map((p) => html`<li class="haven-coast__place">
      <h3 class="haven-coast__name"><a href="${p.to}">${p.name}</a></h3>
      <p class="haven-coast__when">${p.when}</p>
      <p class="haven-coast__line">${p.line}</p>
    </li>`)}
  </ol>
  <p class="haven-coast__trip">A trip out from here: <a href="${href('experiences', `${blueHole.id}-h`)}">${blueHole.name}</a>. ${blueHole.description} ${blueHole.duration}.</p>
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
  <div class="haven-getting-here__grid">
    <div class="haven-getting-here__text">
      <h2 class="haven-getting-here__title" id="haven-getting-title">Getting here</h2>
      <p class="haven-getting-here__lede">${transfer.answer.replace(/^Yes\.\s*/, '').replace('when you book', 'to your reservation request').replace('the concierge', 'the front desk')}</p>
      <dl class="facts haven-getting-here__details">
        <div class="haven-getting-here__address">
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
          <dd>${frontDesk.display}</dd>
        </div>
      </dl>
      <p class="haven-getting-here__ask">For step-by-step directions, call <a href="${contact.phoneHref}">${contact.phone}</a> or <a href="${href('contact')}">ask the front desk</a>.</p>
    </div>
    <div class="haven-getting-here__map">
      ${routeMap({ caption: `Negril, at the western tip of Jamaica, and Montego Bay (MBJ) on the north-west coast: about ${driveWords} apart by road.` })}
    </div>
  </div>
</section>

<section class="closing haven-reserve" aria-labelledby="haven-reserve-title">
  <h2 id="haven-reserve-title">${reservation.heading}</h2>
  <p>${target === 'connected' ? 'We ask for a name, an email and a phone number, with your request and a note if you want to add one.' : reservation.body} The request is saved in this browser${target === 'connected' ? html`. If you are signed in with your Haven guest login when you save it, it also goes to the front desk. If not, it is not sent before you sign in. <a href="/help/my-tickets">My tickets</a> lists what was sent` : '; nothing is sent to the hotel'}.</p>
  <p class="haven-reserve__action"><a class="button button--primary haven-reserve__cta" href="${reserveHref()}">Request a reservation</a></p>
  <p class="haven-reserve__note">${staysOnly(policies.cancellation)}</p>
</section>
`
  },
}
