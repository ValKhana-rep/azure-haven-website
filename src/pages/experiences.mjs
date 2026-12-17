import { html, price, img, reserveHref } from '../lib/helpers.mjs'
import { spot } from '../lib/chart.mjs'

// Experiences: each one drawn as its shape in time. Facts come from `data`; only connecting copy is written here.
// Photos follow each experience's data.photo / DESIGN.md section 8: photo-05 the catamaran (lead), verandah the
// cooking class, photo-08 Blue Hole. One spot drawing per page: the catamaran.
// Sunrise Catamaran: photo plus the catamaran drawing on an out-and-back course (no clock times are published).
// Yard Cooking Class: a clock line read out of its description ("Market at eight, cook at eleven, eat at one").
// Blue Hole & Falls: a half day in two parts.
const CLOCK = { eight: 8, eleven: 11, twelve: 12, one: 13, two: 14 }
const label = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const classStages = (text) =>
  [...String(text).matchAll(/\b(market|cook|eat) at (\w+)/gi)]
    .map((m) => ({ verb: m[1].toLowerCase(), h: CLOCK[m[2].toLowerCase()] }))
    .filter((s) => s.h)
const VERB = { market: 'Market', cook: 'Cook', eat: 'Eat' }
const VERB_NOTE = {
  market: 'To market with Chef Orville.',
  cook: 'At the stove.',
  eat: 'Sit down to what you made.',
}

const ORDER = ['sunrise-catamaran', 'yard-cooking-class', 'blue-hole-and-falls']

const facts = (e) => html`<dl class="facts experience__facts">
  <div><dt>Takes</dt><dd>${e.duration}</dd></div>
  <div><dt>Price</dt><dd>${price(e.price)}</dd></div>
</dl>`
const action = (e) => html`<p class="experience__action"><a class="button button--primary" href="${reserveHref(e.id)}" aria-label="Request this experience: ${e.name}">Request this experience</a></p>`

const catamaran = (e) => html`<article class="experience experience--${e.id}" id="${e.id}" aria-labelledby="${e.id}-h">
  <figure class="experience__media">
    ${img('photo-05-portrait', { alt: 'A white beach with a palm, a sailboat drawn up on the sand, a thatch umbrella and turquoise sea.', sizes: '(min-width: 82.5rem) 46rem, (min-width: 56rem) 56vw, 100vw', cls: 'experience__img', eager: true })}
  </figure>
  <div class="experience__body">
    <h2 class="experience__title" id="${e.id}-h">${e.name}</h2>
    <p class="experience__lede">${e.description}</p>
    <div class="experience__course">
      ${spot('catamaran', { cls: 'experience__boat' })}
      <ol class="experience__shape experience__shape--sail" aria-label="The shape of the sail">
        <li class="experience__stage"><strong class="experience__verb">First light</strong> <span class="experience__note">The boat leaves.</span></li>
        <li class="experience__stage"><strong class="experience__verb">The reef</strong> <span class="experience__note">Out and back.</span></li>
        <li class="experience__stage"><strong class="experience__verb">Breakfast</strong> <span class="experience__note">Back in time for it.</span></li>
      </ol>
    </div>
    ${facts(e)}
    ${action(e)}
  </div>
</article>`

const cookingClass = (e) => {
  const stages = classStages(e.description)
  const first = stages[0]?.h ?? 0
  const span = (stages.at(-1)?.h ?? first) - first || 1
  return html`<article class="experience experience--${e.id}" id="${e.id}" aria-labelledby="${e.id}-h">
  <div class="experience__body">
    <div class="experience__intro">
      <h2 class="experience__title" id="${e.id}-h">${e.name}</h2>
      <p class="experience__lede">${e.description}</p>
    </div>
    <figure class="experience__photo">
      ${img('verandah', { alt: 'A verandah table with cut pineapple, guava and mango, two tall drinks with mint and lime, and a bowl of sea moss and ginger.', sizes: '(min-width: 82.5rem) 33rem, (min-width: 56rem) 38vw, 100vw', cls: 'experience__img' })}
    </figure>
    <ol class="experience__shape experience__shape--day" aria-label="The shape of the class">
      ${stages.map((s) => html`<li class="experience__stage" style="--at: ${((s.h - first) / span).toFixed(3)}"><time class="experience__at" datetime="${String(s.h).padStart(2, '0')}:00">${label(s.h)}</time> <strong class="experience__verb">${VERB[s.verb]}</strong> <span class="experience__note">${VERB_NOTE[s.verb]}</span></li>`)}
    </ol>
    <div class="experience__close">
      ${facts(e)}
      ${action(e)}
    </div>
  </div>
</article>`
}

const falls = (e) => html`<article class="experience experience--${e.id}" id="${e.id}" aria-labelledby="${e.id}-h">
  <figure class="experience__media">
    ${img('photo-08-portrait', { alt: 'A deep-blue wave curling and breaking under a pink-tinged sky.', sizes: '(min-width: 82.5rem) 33rem, (min-width: 56rem) 38vw, 100vw', cls: 'experience__img' })}
  </figure>
  <div class="experience__body">
    <h2 class="experience__title" id="${e.id}-h">${e.name}</h2>
    <p class="experience__lede">${e.description}</p>
    <ol class="experience__shape experience__shape--half" aria-label="The shape of the morning">
      <li class="experience__stage"><strong class="experience__verb">The morning</strong> <span class="experience__note">A guide takes you to the falls.</span></li>
      <li class="experience__stage"><strong class="experience__verb">The picnic</strong> <span class="experience__note">Packed by the kitchen.</span></li>
    </ol>
    ${facts(e)}
    ${action(e)}
  </div>
</article>`

const RENDER = { 'sunrise-catamaran': catamaran, 'yard-cooking-class': cookingClass, 'blue-hole-and-falls': falls }

export default {
  slug: 'experiences',
  title: 'Guest experiences',
  description: 'A sunrise catamaran, a yard cooking class with Chef Orville and a guided morning at Blue Hole and the falls.',
  body: (data) => {
    const list = [...(data.experiences || [])]
      .filter((e) => RENDER[e.id])
      .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
    const transfer = data.faq?.items?.find((q) => q.id === 'airport-transfers')
    const cancel = data.policies?.cancellation
    return html`<header class="page-head experiences-head">
  <h1 class="page-head__title">${data.experiencesIntro.heading}</h1>
  <p class="page-head__lede">Three outings, each with its own shape in time: a sail that is back for breakfast, a class that runs from market to table, and a guided morning at the falls.</p>
  <p class="page-head__note price-note">${data.priceNotice} Each is requested like a stay, with a reservation request.</p>
  <p class="page-head__hour"><span class="page-head__hour-name">First light</span> The catamaran</p>
</header>
<section class="experiences" aria-label="The three experiences">
  ${list.length ? list.map((e) => RENDER[e.id](e)) : html`<p class="empty">No experiences are listed right now. Ask the front desk.</p>`}
</section>
<section class="experiences-practical" aria-labelledby="exp-practical-h">
  <h2 id="exp-practical-h">Before you request</h2>
  <dl class="facts experiences-practical__list">
    ${transfer ? html`<div><dt>Getting here</dt><dd>${transfer.answer.replace(/^Yes\.\s*/, '')}</dd></div>` : ''}
    <div><dt>Cancelling</dt><dd>${cancel} This is the published policy for stays and packages. It does not say whether it covers experiences, so ask the front desk.</dd></div>
    <div><dt>Departure times</dt><dd>Not published. Say when you would like to go on your request, or ask the front desk.</dd></div>
  </dl>
</section>`
  },
}
