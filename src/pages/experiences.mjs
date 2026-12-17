import { html, price, img, reserveHref } from '../lib/helpers.mjs'
import { spot } from '../lib/chart.mjs'
import { scene } from '../lib/scenes.mjs'

// Experiences: each one drawn as its shape in time. Facts come from `data`; only connecting copy is written here.
// Leads (DESIGN.md section 8): Sunrise Catamaran is a generated dawn scene (catamaran-dawn, src/lib/scenes.mjs), Blue
// Hole & Falls a generated falls-pool scene (same file), and the cooking class the verandah photo. No photograph shows
// a boat or a wave that the copy does not describe. The catamaran spot stays in the sail course as the boat at the start of the line.
// Sunrise Catamaran: the dawn scene plus the catamaran drawing on an out-and-back course (no clock times are published).
// Yard Cooking Class: its start times (data: startTimes) are shown as start times, never as one span of the day.
// Blue Hole & Falls: a half day in two parts.
const VERB_NOTE = { market: 'To market with Chef Orville.' }

/** "8:00 am" -> "8 am"; "11:00 am" -> "11 am". */
const shortTime = (t) => String(t).replace(/:00\s*/, ' ')
/** ["8 am", "11 am", "1 pm"] -> "8 am, 11 am or 1 pm". */
const orList = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`)

const ORDER = ['sunrise-catamaran', 'yard-cooking-class', 'blue-hole-and-falls']

const facts = (e) => html`<dl class="facts experience__facts">
  <div><dt>Takes</dt><dd>${e.duration}</dd></div>
  <div><dt>Price</dt><dd>${price(e.price)}</dd></div>
</dl>`
const action = (e) => html`<p class="experience__action"><a class="button button--primary" href="${reserveHref(e.id)}" aria-label="Request this experience: ${e.name}">Request this experience</a></p>`

const catamaran = (e) => html`<article class="experience experience--${e.id}" id="${e.id}" aria-labelledby="${e.id}-h">
  <div class="experience__media experience__media--scene" aria-hidden="true">
    ${scene('catamaran-dawn', { cls: 'experience__scene' })}
  </div>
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
  const starts = (e.startTimes || []).map(shortTime)
  return html`<article class="experience experience--${e.id}" id="${e.id}" aria-labelledby="${e.id}-h">
  <div class="experience__body">
    <div class="experience__intro">
      <h2 class="experience__title" id="${e.id}-h">${e.name}</h2>
      <p class="experience__lede">${e.description}</p>
    </div>
    <figure class="experience__photo">
      ${img('verandah', { alt: 'A verandah table with cut pineapple, guava and mango, two tall drinks with mint and lime, and a bowl of sea moss and ginger.', sizes: '(min-width: 82.5rem) 33rem, (min-width: 56rem) 38vw, 100vw', cls: 'experience__img' })}
    </figure>
    ${starts.length ? html`<p class="experience__starts" data-testid="class-starts">Starts ${orList(starts)} · takes ${e.duration}</p>` : ''}
    <div class="experience__close">
      ${facts(e)}
      ${action(e)}
    </div>
  </div>
</article>`
}

const falls = (e) => html`<article class="experience experience--${e.id}" id="${e.id}" aria-labelledby="${e.id}-h">
  <div class="experience__media experience__media--scene" aria-hidden="true">
    ${scene('falls-pool', { cls: 'experience__falls' })}
  </div>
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
    return html`<header class="page-head experiences-head">
  <h1 class="page-head__title">${data.experiencesIntro.heading}</h1>
  <p class="page-head__lede">Three experiences: a sunrise catamaran, a yard cooking class with Chef Orville, and a guided morning at Blue Hole and the falls.</p>
  <p class="page-head__note price-note">${data.priceNotice} Request any of them with a reservation request.</p>
  <p class="page-head__hour"><span class="page-head__hour-name">First light</span> The catamaran</p>
</header>
<section class="experiences" aria-label="The three experiences">
  ${list.length ? list.map((e) => RENDER[e.id](e)) : html`<p class="empty">No experiences are listed right now. Ask the front desk.</p>`}
</section>
<section class="experiences-practical" aria-labelledby="exp-practical-h">
  <h2 id="exp-practical-h">Before you request</h2>
  <dl class="facts experiences-practical__list">
    ${transfer ? html`<div><dt>Getting here</dt><dd>${transfer.answer.replace(/^Yes\.\s*/, '')}</dd></div>` : ''}
    <div><dt>Cancelling</dt><dd>${data.policies.cancellationScopeNote}</dd></div>
    <div><dt>Departure times</dt><dd>We do not publish departure times. Tell us when you would like to go in your request, or ask the front desk.</dd></div>
  </dl>
</section>`
  },
}
