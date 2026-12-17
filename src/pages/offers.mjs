import { html, raw, price, img, href, reserveHref } from '../lib/helpers.mjs'
import { spot } from '../lib/chart.mjs'

// Alt text describes what each permitted photo actually shows (BRIEF photo table).
const ALT = {
  'photo-05': 'A white beach with a palm, a sailboat and a thatch umbrella.',
  'photo-06': 'An infinity pool among palms above a deep blue sea.',
  'photo-09': 'A timber lodge with a pool and loungers at dusk.',
}

// How each package is pictured on this page (DESIGN.md section 8: photo-09 is the page's lead, in the
// page-head; New Year and Solstice carry their own photographs). Twelve Days of Haven has no suitable
// photograph, so it gets the engraved cocoa and coffee drawing. The Festive Family Escape is the lead
// photograph itself, so its own entry is type-led and points back up to it.
const PICTURE = {
  'new-year-on-the-terrace': { photo: 'photo-05' },
  'twelve-days-of-haven': { spot: 'cocoa-coffee' },
  'the-solstice-wellness-package': { photo: 'photo-06' },
  'festive-family-escape': { lead: true },
}
const LEAD = 'festive-family-escape'

// Short "what is in it" phrases. Each one restates the package description; nothing is added.
// A package with no entry here falls back to its full description.
const HIGHLIGHTS = {
  'new-year-on-the-terrace': ['A terrace dinner', 'A live mento band', 'A midnight swim'],
  'twelve-days-of-haven': [
    'A twilight couples’ massage',
    'A tasting of Jamaican cocoa, sorrel and Blue Mountain coffee, led by our culinary host',
  ],
  'the-solstice-wellness-package': ['A daily ritual at the Bath House', 'Sunrise yoga on the upper deck'],
  'festive-family-escape': [
    'A two-bedroom villa',
    'The Little Turtle programme every morning',
    'Christmas Eve dinner beneath the almond trees',
  ],
}

const nightsText = (n) => `${n} ${n === 1 ? 'night' : 'nights'}`
// Package names always carry their nights: "Twelve Days of Haven, 3 nights".
const fullName = (p) => `${p.name}, ${nightsText(p.nights)}`

// The nights drawn as small crescents, one per night: a count, not decoration. aria-hidden, since the
// number is always written beside it.
const moons = (n) =>
  raw(
    `<svg class="nights__moons" viewBox="0 0 ${n * 16} 16" width="${n * 16}" height="16" aria-hidden="true" focusable="false">${Array.from(
      { length: n },
      (_, i) => `<path d="M${i * 16 + 11} 2a6 6 0 1 0 0 12a12 12 0 0 1 0-12z"/>`,
    ).join('')}</svg>`,
  )
const nights = (p, cls) => html`<span class="nights ${cls}">${moons(p.nights)}<span class="nights__text">${nightsText(p.nights)}</span></span>`

// "Twelve Days of Haven" on one line, "3 nights" with its crescents beside it. Reads as "Twelve Days of Haven, 3 nights".
const nameWithNights = (p, cls) => html`<span class="${cls}__name">${p.name}</span><span class="visually-hidden">, </span>${nights(p, `${cls}__nights`)}`

const amount = (p, cls) =>
  html`<p class="${cls}__price">${p.priceLabel ? html`<span class="${cls}__from">${p.priceLabel}</span> ` : ''}<data class="${cls}__amount" value="${p.price}">${price(p.price)}</data>${p.priceUnit ? html` <span class="${cls}__unit">${p.priceUnit}</span>` : ''}</p>`

export default {
  slug: 'offers',
  title: 'Holiday offers',
  description:
    'Four holiday packages from 12 December to 6 January, each with breakfast on the terrace: New Year on the Terrace, Twelve Days of Haven, the Solstice Wellness Package and the Festive Family Escape.',
  body: (data) => {
    const pkgs = data.packages || []
    const intro = data.packagesIntro
    const pol = data.policies

    if (!pkgs.length) {
      return html`<section class="page-head offers offers--empty" aria-labelledby="offers-title">
  <h1 class="page-head__title offers__title" id="offers-title">${intro.subheading}</h1>
  <p class="empty offers__empty">The packages are not listed right now. <a href="${reserveHref()}">Request a stay</a> and say what you have in mind.</p>
</section>`
    }

    const lead = pkgs.find((p) => p.id === LEAD && p.photo)

    const highlights = (p) => {
      const list = HIGHLIGHTS[p.id]
      return list
        ? html`<ul class="offers__includes">${list.map((t) => html`<li>${t}</li>`)}</ul>`
        : html`<p>${p.description}</p>`
    }

    const figure = (p) => {
      const pic = PICTURE[p.id] || (p.photo ? { photo: p.photo } : null)
      if (!pic || pic.lead) return ''
      if (pic.spot) return html`<figure class="package__figure package__figure--drawing">${spot(pic.spot)}</figure>`
      return html`<figure class="package__figure">${img(pic.photo, { alt: ALT[pic.photo] || '', sizes: '(min-width: 56rem) 66vw, 100vw' })}</figure>`
    }

    return html`<section class="page-head offers offers__intro" aria-labelledby="offers-title">
  <div class="page-head__text offers__text">
    <h1 class="page-head__title offers__title" id="offers-title">${intro.subheading}</h1>
    <p class="page-head__lede offers__lede">${intro.body}</p>
    <p class="price-note offers__notice">${data.priceNotice}</p>
  </div>
  ${lead
    ? html`<figure class="page-head__aside offers__lead">
    ${img(`${lead.photo}-portrait`, { alt: ALT[lead.photo] || '', sizes: '(min-width: 60rem) 38vw, 100vw', eager: true })}
    <figcaption class="offers__lead-caption"><a href="#${lead.id}-title">${lead.name}</a>, ${nightsText(lead.nights)}</figcaption>
  </figure>`
    : ''}
</section>

<section class="offers offers__compare" aria-labelledby="compare-title">
  <h2 class="offers__heading" id="compare-title">The four side by side</h2>
  <div class="compare__wrap offers__table-wrap" role="region" aria-label="Table of the four packages" tabindex="0">
    <table class="compare offers__table">
      <caption class="offers__caption">${pol.packagesPeriod}</caption>
      <thead>
        <tr>
          <th scope="col">Package</th>
          <th scope="col">For</th>
          <th scope="col">What is in it</th>
          <th scope="col">From</th>
        </tr>
      </thead>
      <tbody>
        ${pkgs.map(
          (p) => html`<tr>
          <th scope="row"><a class="offers__row-link" href="#${p.id}-title">${nameWithNights(p, 'offers__row')}</a>${p.badge ? html`<span class="offers__badge">${p.badge}</span>` : ''}</th>
          <td data-label="For">${p.audience}</td>
          <td data-label="What is in it">${highlights(p)}</td>
          <td data-label="From" class="offers__price"><data value="${p.price}">${price(p.price)}</data>${p.priceUnit ? html`<span class="offers__basis">${p.priceUnit}</span>` : ''}</td>
        </tr>`,
        )}
      </tbody>
    </table>
  </div>
</section>

<section class="offers offers__details" aria-label="Each package in full">
  ${pkgs.map(
    (p) => html`<article class="package package--${p.id}${PICTURE[p.id]?.lead ? ' package--lead' : ''}" id="${p.id}" aria-labelledby="${p.id}-title">
    ${figure(p)}
    <div class="package__body">
      <h2 class="package__title" id="${p.id}-title">${nameWithNights(p, 'package')}</h2>
      ${p.badge ? html`<p class="package__badge">${p.badge}</p>` : ''}
      <p class="package__description">${p.description}</p>
      <dl class="facts package__facts">
        <div class="package__fact"><dt>Who it is for</dt><dd>${p.audience}</dd></div>
        <div class="package__fact"><dt>Breakfast</dt><dd>Included, on the terrace</dd></div>
      </dl>
      <div class="package__deal">
        ${amount(p, 'package')}
        <p class="package__action"><a class="button button--primary" href="${reserveHref(p.id)}" aria-label="Request this package (${fullName(p)})">Request this package</a></p>
      </div>
    </div>
  </article>`,
  )}
</section>

<section class="offers offers__terms" aria-labelledby="terms-title">
  <h2 class="offers__heading" id="terms-title">If plans change</h2>
  <p class="offers__terms-text">${pol.cancellation}</p>
  <p><a href="${href('policies', 'cancellation')}">Read the full cancellation policy</a></p>
</section>`
  },
}
