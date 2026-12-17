import { html, price, img, href, reserveHref } from '../lib/helpers.mjs'
import { spot } from '../lib/chart.mjs'

// Dining page. Facts, prices, names, hours, ratings and quotes all come from `data`; only connecting copy is written here.
// The page runs through the day: Sorrel & Sea Moss (all day, morning light), Firefly (lunch, the bright sand),
// The Cascade (evening, a night band). Each guest quote sits with the kitchen it names (testimonial.outletId).
const IMAGES = {
  'sorrel-and-sea-moss': {
    name: 'verandah',
    sizes: '(min-width: 56rem) 40vw, 100vw',
    alt: 'A verandah table with cut pineapple, guava and mango, two tall drinks with mint and lime, a bowl of sea moss and fresh ginger, with palms and the sea beyond the railing.',
  },
  'firefly-beach-kitchen': {
    name: 'photo-05-wide',
    sizes: '(min-width: 82.5rem) 82.5rem, 100vw',
    alt: 'White sand, a palm and a thatch umbrella above a turquoise bay, with a small white sailboat pulled up on the beach.',
  },
  'the-cascade': {
    name: 'cascade-plate',
    sizes: '(min-width: 56rem) 58vw, 100vw',
    alt: 'Seared fish on fresh greens with a dark sauce, plated close up, with a hand at the edge of the frame.',
  },
}

// Order of the day, and the mood of each band.
const ORDER = ['sorrel-and-sea-moss', 'firefly-beach-kitchen', 'the-cascade']
const MOOD = { 'sorrel-and-sea-moss': 'morning', 'firefly-beach-kitchen': 'noon', 'the-cascade': 'night' }

const rating = (o) => `${o.rating.toFixed(1)} from ${o.reviews} reviews`
const from = (o) => `${o.priceLabel ? `${o.priceLabel} ` : ''}${price(o.price)}${o.priceUnit ? ` ${o.priceUnit}` : ''}`
const anchor = (o) => `outlet-${o.id}`
// "6:00 pm – 10:30 pm" -> { label: '6 pm', iso: '18:00' }
const opening = (h) => {
  const m = String(h || '').match(/(\d{1,2}):(\d{2})\s*(am|pm)/i)
  if (!m) return null
  const hr = (Number(m[1]) % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0)
  return { label: `${Number(m[1])}${m[2] === '00' ? '' : `:${m[2]}`} ${m[3].toLowerCase()}`, iso: `${String(hr).padStart(2, '0')}:${m[2]}` }
}

const quote = (q, cls = '') => html`
  <figure class="quote ${cls}">
    <blockquote class="quote__text"><p>${q.quote}</p></blockquote>
    <figcaption class="quote__by">${q.guest}, ${q.from}</figcaption>
  </figure>`

export default {
  slug: 'dining',
  title: 'Dining',
  description:
    'A plant-forward, alcohol-free kitchen on the water\'s edge: Sorrel & Sea Moss all day, Firefly Beach Kitchen for lunch, The Cascade in the evening.',
  body: (data) => {
    const outlets = ORDER.map((id) => data.outlets.find((o) => o.id === id)).filter(Boolean)
    const quotesFor = (o) => data.testimonials.filter((t) => t.outletId === o.id)
    const cascade = outlets.find((o) => o.id === 'the-cascade')
    const opens = cascade && opening(cascade.hours)
    return html`
<section class="page-head dining-intro" id="intro" aria-labelledby="dining-title">
  <div class="page-head__text">
    <h1 class="page-head__title" id="dining-title">${data.dining.heading}</h1>
    <p class="page-head__lede">${data.dining.body}</p>
  </div>
  ${opens ? html`<p class="page-head__hour"><time datetime="${opens.iso}">${opens.label}</time> ${cascade.name} opens</p>` : ''}
  <div class="page-head__aside dining-intro__art">${spot('sorrel')}</div>
</section>

<section class="dining-glance" id="glance" aria-labelledby="glance-title">
  <div class="dining-glance__head">
    <h2 id="glance-title">Three kitchens, one day</h2>
    <p class="price-note">${data.priceNotice} Each rating belongs to its own kitchen.</p>
  </div>
  <table class="compare dining-glance__table">
    <caption class="visually-hidden">The three kitchens compared, in the order of the day</caption>
    <thead>
      <tr><th scope="col">Kitchen</th><th scope="col">Serves</th><th scope="col">Hours</th><th scope="col">Prices</th><th scope="col">Rating</th></tr>
    </thead>
    <tbody>
      ${outlets.map((o) => html`
      <tr>
        <th scope="row"><a href="#${anchor(o)}">${o.name}</a></th>
        <td data-label="Serves">${o.meal}</td>
        <td data-label="Hours">${o.hours ?? 'None published'}</td>
        <td data-label="Prices">${from(o)}</td>
        <td data-label="Rating">${rating(o)}</td>
      </tr>`)}
    </tbody>
  </table>
</section>

${outlets.map((o) => html`
<section class="outlet outlet--${o.id}" id="${anchor(o)}" aria-labelledby="${o.id}-title" data-mood="${MOOD[o.id]}"${MOOD[o.id] === 'night' ? html` data-tone="night"` : ''}>
  <figure class="outlet__media">
    ${img(IMAGES[o.id].name, { alt: IMAGES[o.id].alt, sizes: IMAGES[o.id].sizes, cls: 'outlet__img' })}
  </figure>
  <div class="outlet__body">
    <p class="outlet__when">${o.meal}, <span class="outlet__hours">${o.hours ?? 'no hours published'}</span></p>
    <h2 class="outlet__title" id="${o.id}-title">${o.name}</h2>
    <p class="outlet__description">${o.description}</p>
    <dl class="facts outlet__facts">
      <div class="outlet__fact"><dt>Prices</dt><dd>${from(o)}</dd></div>
      <div class="outlet__fact"><dt>Rating</dt><dd>${rating(o)}</dd></div>
    </dl>
    <p class="outlet__action"><a class="button button--primary" href="${reserveHref(o.id)}">Request a table at ${o.name}</a></p>
  </div>
  ${quotesFor(o).map((q) => quote(q, 'outlet__quote'))}
</section>`)}

<section class="dining-close" id="closing" aria-labelledby="closing-title">
  <h2 id="closing-title">Not sure which table suits your day?</h2>
  <p class="dining-close__help"><a href="${href('contact')}">Ask the front desk</a>. It is ${data.contact.frontDesk.toLowerCase()}.</p>
</section>`
  },
}
