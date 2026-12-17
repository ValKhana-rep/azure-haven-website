import { html, price, img, href, reserveHref } from '../lib/helpers.mjs'
import { durationMark, spot } from '../lib/chart.mjs'

// The Bath House: the morning page (DESIGN.md section 8: colour weight "morning", 8 am).
// Night tone is kept for the footer, contact and 404; looks live in src/styles/50-spa.css.

const hoursOf = (data) => data.hours.find((h) => /bath house/i.test(h.place))
const words = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']

const treatment = (t) => html`
  <li class="spa-menu__item">
    <article class="treatment" id="${t.id}" aria-labelledby="${t.id}-name">
      <h3 class="treatment__name" id="${t.id}-name">${t.name}</h3>
      <p class="treatment__minutes">${durationMark(t.durationMinutes)}</p>
      <p class="treatment__what">${t.description}</p>
      <p class="treatment__price">
        <span class="treatment__amount">${price(t.price)}</span>${t.priceUnit ? html` <span class="treatment__unit">${t.priceUnit}</span>` : ''}
      </p>
      <a class="button button--primary treatment__reserve" href="${reserveHref(t.id)}">Request this treatment<span class="visually-hidden">: ${t.name}</span></a>
    </article>
  </li>`

export default {
  slug: 'spa',
  title: 'The Bath House',
  description:
    'Six treatment rooms, an outdoor soaking pool and treatments built on sea moss, Blue Mountain coffee, cedar and salt. Open 8:00 am to 8:00 pm.',
  body: (data) => {
    const ts = [...data.treatments].sort((a, b) => a.durationMinutes - b.durationMinutes || a.price - b.price)
    const n = words[ts.length] || String(ts.length)
    const hours = hoursOf(data)
    const dayGuests = data.faq.items.find((q) => q.id === 'spa-day-guests')
    return html`
<section class="page-head spa-intro" id="bath-house" aria-labelledby="spa-title">
  <div class="spa-intro__text">
    <p class="page-head__hour"><time datetime="08:00">8 am</time> The Bath House opens</p>
    <h1 class="page-head__title spa-intro__title" id="spa-title">${data.spa.heading}</h1>
    <p class="page-head__lede spa-intro__lede">${data.spa.body}</p>
    <p class="spa-intro__facts">Open ${hours.display}. ${n} treatments, ${n.toLowerCase()} treatment rooms.</p>
    <p class="spa-intro__action"><a class="button button--secondary" href="#treatments">See the treatments</a></p>
  </div>
  <figure class="spa-intro__figure">
    ${img('treatment', { alt: 'Golden oil poured from a small glass cup into a therapist’s hand, above a guest’s back on a white towel', sizes: '(min-width: 60rem) max(57.6vw, 42.5rem), 100vw', eager: true })}
  </figure>
</section>

<section class="spa-menu" id="treatments" aria-labelledby="treatments-title">
  <div class="spa-menu__head">
    <h2 class="spa-menu__title" id="treatments-title">The treatments</h2>
    <p class="price-note spa-menu__note">${n} treatments, shortest to longest. ${data.priceNotice}</p>
  </div>
  ${ts.length
    ? html`<ol class="spa-menu__list">${ts.map(treatment)}</ol>`
    : html`<p class="empty spa-menu__empty">No treatments are listed right now. Ask the front desk.</p>`}
</section>

<section class="spa-place" id="the-place" aria-labelledby="place-title">
  <div class="spa-place__art">${spot('soaking-pool', { cls: 'spa-place__spot' })}</div>
  <div class="spa-place__words">
    <h2 class="spa-place__title" id="place-title">Built into the old cistern</h2>
    <p class="spa-place__text">The Bath House is built into the old cistern of the family house where Azure Haven began. The soaking pool is outside, in the open air.</p>
  </div>
</section>

<section class="spa-visit" id="visit" aria-labelledby="visit-title">
  <h2 class="spa-visit__title" id="visit-title">Hours and day guests</h2>
  <dl class="facts spa-visit__facts">
    <div class="spa-visit__fact">
      <dt>${hours.place}</dt>
      <dd>${hours.display}</dd>
    </div>
    <div class="spa-visit__fact">
      <dt>Not staying with us</dt>
      <dd>${dayGuests.answer.replace('Book at least', 'Ask for a time at least')}</dd>
    </div>
  </dl>
  <p class="spa-visit__action">
    <a class="button button--primary" href="${reserveHref(null, 'treatment')}">Request a treatment</a>
    <a class="spa-visit__link" href="${href('faq')}">Read the guest questions</a>
  </p>
</section>`
  },
}
