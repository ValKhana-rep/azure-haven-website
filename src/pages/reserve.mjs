// Reservation request flow: the one booking route for every stay, package, treatment, table and experience.
// Follows design/BOOKING-SPEC.md. With JS off this is a phone-and-email page with every item and price;
// reserve.js reveals and drives the form (chooser, then steps 1 to 3, then the saved confirmation).
import { html, price, href } from '../lib/helpers.mjs'
import { demoNotice } from '../lib/demo-notice.mjs'

const KINDS = [
  { kind: 'stay', list: 'stays', label: 'A stay', legend: 'Which suite or villa?', page: 'stay', plural: 'Suites and villas' },
  { kind: 'package', list: 'packages', label: 'A holiday package', legend: 'Which package?', page: 'offers', plural: 'Holiday packages' },
  { kind: 'treatment', list: 'treatments', label: 'A treatment at the Bath House', legend: 'Which treatment?', page: 'spa', plural: 'Treatments at the Bath House' },
  { kind: 'table', list: 'outlets', label: 'A table', legend: 'Which restaurant?', page: 'dining', plural: 'Tables' },
  { kind: 'experience', list: 'experiences', label: 'An experience', legend: 'Which experience?', page: 'experiences', plural: 'Experiences' },
]

// Experiences whose own description fixes the timing (BOOKING-SPEC section 5, experience).
const FIXED_TIMING = new Set(['yard-cooking-class'])

// Connected build only: the saved confirmation links to the Haven's helpdesk (a plain link, no data sent).
const HUB_SEND = 'Send request to the Haven'
const HUB_LINK = '/help/my-tickets/new'

const guestsText = (n) => `${n} ${n === 1 ? 'guest' : 'guests'}`
const nightsText = (n) => `${n} ${n === 1 ? 'night' : 'nights'}`
const itemName = (kind, item) => (kind === 'package' ? `${item.name}, ${nightsText(item.nights)}` : item.name)

/** The listed price line, as the original states it (BOOKING-SPEC section 3). */
const priceLine = (kind, item) => {
  if (kind === 'stay') return `${price(item.price)} / night`
  return [item.priceLabel, price(item.price), item.priceUnit].filter(Boolean).join(' ')
}
/** One plain line per item: length or limit, then the price. Facts from data only. */
const itemDetail = (kind, item) => {
  if (kind === 'stay') return `Up to ${guestsText(item.guests)}. ${priceLine(kind, item)}.`
  if (kind === 'package') return `${item.audience}. ${item.badge ? `${item.badge}. ` : ''}${priceLine(kind, item)}.`
  if (kind === 'treatment') return `${item.durationMinutes} minutes. ${priceLine(kind, item)}.`
  if (kind === 'table') return `${item.meal}${item.hours ? `, ${item.hours}` : ''}. ${priceLine(kind, item)}.`
  return `${item.duration}. ${priceLine(kind, item)}.`
}

/** A labelled control with its help and error slots. The error slot id is reserve-error-<name>. */
const field = (name, label, control, { help = '', show = '', cls = '' } = {}) => html`
        <div class="field field--${name}${cls ? ` ${cls}` : ''}" data-reserve-field="${name}"${show ? html` data-show-for="${show}"` : ''}>
          <label class="field__label" for="reserve-${name}" data-reserve-label="${name}">${label}</label>
          ${help}
          ${control}
          <p class="field__error" id="reserve-error-${name}" data-testid="error-${name}" hidden></p>
        </div>`

export default {
  slug: 'reserve',
  title: 'Request a reservation',
  description:
    'Request a stay, a holiday package, a spa treatment, a table or an experience at Azure Haven, Negril. For your details we ask only a name, an email and a phone number.',
  scripts: ['booking-core.js', 'reserve.js'],
  connectedScripts: ['reserve-ticket.js'], // connected build only: the form sends the request to the Haven (S3-9)
  body: (data, ctx = {}) => {
    const hub = ctx.target === 'connected'
    const c = data.contact
    const p = data.policies
    const mailto = `${c.emailHref}?subject=${encodeURIComponent('Reservation request')}`
    const bathHouse = (data.hours || []).find((h) => /Bath House/i.test(h.place))
    const itemsOf = (k) => data[k.list] || []
    const frontDesk = c.frontDesk.charAt(0).toLowerCase() + c.frontDesk.slice(1)

    return html`
<div class="reserve" data-reserve data-delivery="${hub ? 'hub' : 'local'}">
  <header class="reserve__intro">
    <h1 class="reserve__title">Request a <span class="reserve__title-word">reser&shy;va&shy;tion</span></h1>
    <p class="reserve__lede">Request a stay, a holiday package, a treatment, a table or an experience. Three short steps; for your details we ask ${hub ? 'for a name, an email and a phone number, and you can add a note. It is a request, not a confirmed booking. When you save it while signed in with your Haven guest login, it goes to the Haven’s front desk and shows in My tickets.' : 'only a name, an email and a phone number.'}</p>
    ${demoNotice(data)}
    <p class="reserve__currency">Prices are in US dollars (USD).</p>
  </header>

  <section class="reserve-offline" data-reserve-nojs aria-labelledby="reserve-offline-title">
    <h2 class="reserve-offline__title" id="reserve-offline-title">Reserve by phone or email</h2>
    <p class="reserve-offline__why">The request form needs JavaScript, which is off or blocked in this browser. Phone or email works just as well.</p>
    <dl class="reserve-offline__contacts">
      <div class="reserve-offline__contact"><dt>Phone</dt><dd><a href="${c.phoneHref}">${c.phone}</a>. The front desk is ${frontDesk}.</dd></div>
      <div class="reserve-offline__contact"><dt>Email</dt><dd><a href="${mailto}">${c.email}</a> ${c.emailNote}</dd></div>
    </dl>
    <p class="reserve-offline__tell">Tell us what you would like, your dates (or the day and time), how many guests, your name and a phone number.</p>
    <p class="reserve-offline__policy">${p.cancellation} ${p.cancellationScopeNote} <a href="${href('policies', 'cancellation')}">Read the full policy</a></p>
    <h3 class="reserve-offline__subtitle">What you can request</h3>
    ${KINDS.map((k) => html`
    <div class="reserve-offline__group">
      <h4 class="reserve-offline__kind"><a href="${href(k.page)}">${k.plural}</a></h4>
      <ul class="reserve-offline__items">
        ${itemsOf(k).map((item) => html`<li><strong>${itemName(k.kind, item)}</strong>. ${itemDetail(k.kind, item)}</li>`)}
      </ul>
    </div>`)}
  </section>

  <div class="reserve__flow" data-reserve-flow hidden>
    <p class="reserve__honesty-line"><span>Times and dates are Jamaica time.<span data-reserve-if-storage> ${hub ? 'Saving sends your request to the Haven’s front desk when you are signed in with your Haven guest login.' : 'Your request is saved only in this browser.'}</span></span></p>
    <p class="reserve__storage-banner" data-reserve-storage-banner hidden>This browser is not letting the site save anything (private browsing or blocked site data). You can still fill in the form, but the request will not be kept: copy the details at the end and ${hub ? html`paste them into a request in <a href="${HUB_LINK}">My tickets</a>` : html`phone the front desk on <a href="${c.phoneHref}">${c.phone}</a>`}.</p>
    <p class="visually-hidden" role="status" data-reserve-announce></p>

    <ol class="reserve-progress" aria-label="Progress" data-reserve-progress>
      <li class="reserve-progress__step" data-reserve-marker="1">Your request</li>
      <li class="reserve-progress__step" data-reserve-marker="2">Your details</li>
      <li class="reserve-progress__step" data-reserve-marker="3">Review</li>
    </ol>

    <form class="reserve-form" data-reserve-form novalidate>
      <div class="reserve-errors" data-reserve-errors hidden>
        <h2 class="reserve-errors__title" id="reserve-errors-title" tabindex="-1" data-reserve-errors-title>There is a problem</h2>
        <ul class="reserve-errors__list" data-reserve-error-list></ul>
      </div>
      <div class="reserve-notice" data-reserve-notice hidden></div>

      <section class="reserve-step reserve-step--choose" data-reserve-step="0" aria-labelledby="reserve-step-0">
        <h2 class="reserve-step__title" id="reserve-step-0" tabindex="-1">What would you like to request?</h2>
        <fieldset class="reserve-kinds" aria-describedby="reserve-error-kind">
          <legend class="reserve-kinds__legend visually-hidden">Kind of request</legend>
          ${KINDS.map((k) => html`
          <div class="choice choice--kind">
            <input class="choice__input" type="radio" name="kind" id="reserve-kind-${k.kind}" value="${k.kind}" data-testid="kind-${k.kind}">
            <label class="choice__label" for="reserve-kind-${k.kind}">${k.label}</label>
          </div>`)}
          <p class="field__error" id="reserve-error-kind" data-testid="error-kind" hidden></p>
        </fieldset>
        ${KINDS.map((k) => html`
        <fieldset class="reserve-items reserve-items--${k.kind}" data-reserve-items="${k.kind}" aria-describedby="reserve-error-itemId" hidden>
          <legend class="reserve-items__legend">${k.legend}</legend>
          ${itemsOf(k).map((item) => html`
          <div class="choice choice--item">
            <input class="choice__input" type="radio" name="itemId" id="reserve-item-${item.id}" value="${item.id}"
              data-testid="item-${item.id}" data-kind="${k.kind}" data-name="${itemName(k.kind, item)}" data-price-line="${priceLine(k.kind, item)}"
              aria-describedby="reserve-item-${item.id}-detail">
            <label class="choice__label" for="reserve-item-${item.id}">${itemName(k.kind, item)}</label>
            <span class="choice__detail" id="reserve-item-${item.id}-detail">${itemDetail(k.kind, item)}</span>
          </div>`)}
        </fieldset>`)}
        <p class="field__error" id="reserve-error-itemId" data-testid="error-itemId" hidden></p>
      </section>

      <section class="reserve-step reserve-step--request" data-reserve-step="1" aria-labelledby="reserve-step-1" hidden>
        <h2 class="reserve-step__title" id="reserve-step-1" tabindex="-1">Step 1 of 3: Your request for <span data-reserve-item-name></span></h2>
        <p class="reserve-step__price"><span data-reserve-item-price></span> <button class="button button--text reserve-step__change" type="button" data-reserve-change>Change<span class="visually-hidden"> what you are requesting</span></button></p>

        <div class="reserve-step__facts">
          <p data-show-for="stay">Check-in from ${p.checkIn}, check-out by ${p.checkOut}. ${p.earlyArrival}</p>
          <p data-show-for="package" data-reserve-season></p>
          <p data-show-for="package">${p.packagesInclude}</p>
          ${bathHouse ? html`<p data-show-for="treatment">The Bath House is open ${bathHouse.display}.</p>` : ''}
          ${(data.treatments || []).filter((t) => t.id === 'sunrise-sound-bath').map((t) => html`<p data-show-for-item="${t.id}">Offered from the Bath House’s opening time${bathHouse ? `, ${bathHouse.display.split('–')[0].trim()}` : ''}.</p>`)}
          ${(data.outlets || []).map((o) => html`<p data-show-for-item="${o.id}">${o.hours ? `${o.name} is open ${o.hours}.` : `Ask the front desk for the opening hours at ${o.name}. Give the time you would like; the front desk confirms it.`}</p>`)}
          ${(data.experiences || []).map((e) => html`<p data-show-for-item="${e.id}">${e.description}${FIXED_TIMING.has(e.id) ? '' : ' Ask the front desk for start times.'}</p>`)}
        </div>

        ${field('arrive', 'Arrival date', html`<input class="field__input" type="date" id="reserve-arrive" name="arrive" data-testid="arrive" aria-describedby="reserve-error-arrive reserve-arrive-readback">
          <p class="field__readback" id="reserve-arrive-readback" data-reserve-readback="arrive"></p>`, { show: 'stay package' })}
        ${field('depart', 'Departure date', html`<input class="field__input" type="date" id="reserve-depart" name="depart" data-testid="depart" aria-describedby="reserve-error-depart reserve-depart-readback">
          <p class="field__readback" id="reserve-depart-readback" data-reserve-readback="depart"></p>`, { show: 'stay' })}
        <p class="reserve-step__checkout" data-show-for="package" data-reserve-checkout></p>

        ${field('date', 'Date', html`<input class="field__input" type="date" id="reserve-date" name="date" data-testid="date" aria-describedby="reserve-error-date reserve-date-readback">
          <p class="field__readback" id="reserve-date-readback" data-reserve-readback="date"></p>`, { show: 'treatment table experience' })}

        <fieldset class="field field--staying" data-reserve-field="staying" data-show-for="treatment" data-testid="staying" aria-describedby="reserve-error-staying reserve-staying-help">
          <legend class="field__label">Are you staying at the Haven?</legend>
          <div class="choice"><input class="choice__input" type="radio" name="staying" id="reserve-staying" value="yes" data-testid="staying-yes"><label class="choice__label" for="reserve-staying">Yes, I’m staying</label></div>
          <div class="choice"><input class="choice__input" type="radio" name="staying" id="reserve-staying-no" value="no" data-testid="staying-no"><label class="choice__label" for="reserve-staying-no">No, I’m a day guest</label></div>
          <p class="field__help" id="reserve-staying-help">We ask because the Bath House welcomes day guests by appointment, and in holiday season (12 December to 6 January) day guests book at least a day ahead.</p>
          <p class="field__error" id="reserve-error-staying" data-testid="error-staying" hidden></p>
        </fieldset>

        <div class="field field--time" data-reserve-field="time" data-show-for="treatment table">
          <label class="field__label" for="reserve-time" data-reserve-time-label>Start time</label>
          <select class="field__input" id="reserve-time" name="time" data-testid="time" aria-describedby="reserve-error-time reserve-time-after" data-reserve-time-select></select>
          <input class="field__input" type="time" id="reserve-time-free" name="timeFree" aria-describedby="reserve-error-time" data-reserve-time-free hidden>
          <p class="field__readback" id="reserve-time-after" data-reserve-time-after></p>
          <p class="field__help" data-reserve-no-times hidden>No start times are left today in Jamaica. Choose another date.</p>
          <p class="field__error" id="reserve-error-time" data-testid="error-time" hidden></p>
        </div>

        ${field('guests', 'Guests', html`<select class="field__input" id="reserve-guests" name="guests" data-testid="guests" aria-describedby="reserve-error-guests reserve-guests-help"></select>
          <p class="field__fixed" data-reserve-guests-fixed hidden></p>`, {
          help: html`<p class="field__help" id="reserve-guests-help" data-reserve-guests-help></p>`,
        })}

        <div class="field field--transfer field--check" data-reserve-field="transfer" data-show-for="stay package">
          <input class="field__check" type="checkbox" id="reserve-transfer" name="transfer" value="yes" data-testid="transfer" aria-describedby="reserve-transfer-help reserve-error-transfer">
          <label class="field__label" for="reserve-transfer">Request an airport transfer from Montego Bay (MBJ)</label>
          <p class="field__help" id="reserve-transfer-help">The Haven meets guests at Montego Bay (MBJ) and drives to the Haven in about 90 minutes. We do not have a transfer price to show here. Ask the front desk for it. Put your flight number and arrival time in the note on the next step.</p>
          <p class="field__error" id="reserve-error-transfer" data-testid="error-transfer" hidden></p>
        </div>
      </section>

      <section class="reserve-step reserve-step--details" data-reserve-step="2" aria-labelledby="reserve-step-2" hidden>
        <h2 class="reserve-step__title" id="reserve-step-2" tabindex="-1">Step 2 of 3: Your details</h2>
        <div class="reserve-honesty" role="note" data-delivery-local>
          <p>${hub
            ? html`<strong>Sent to the Haven when you save while signed in.</strong> Use your Haven guest login (<a href="${HUB_LINK}">My tickets</a>). If you are signed out, the request is not sent before you sign in. It is also kept in this browser; in <a href="${href('my-stays')}">My stays</a> you can see that copy, or delete it from this browser, at any time.`
            : html`<strong>Before you type anything: this site has no booking system.</strong> When you save, your request stays in this browser on this device. It is not sent to the Haven, and nobody there can see it until you email or phone. Anyone who uses this browser could read it. In <a href="${href('my-stays')}">My stays</a> you can withdraw it, or delete it from this browser, at any time.`}</p>
        </div>
        ${field('name', 'Name', html`<input class="field__input" type="text" id="reserve-name" name="name" autocomplete="name" required data-testid="name" aria-describedby="reserve-error-name">`)}
        ${field('email', 'Email', html`<input class="field__input" type="email" id="reserve-email" name="email" autocomplete="email" spellcheck="false" required data-testid="email" aria-describedby="reserve-error-email">`)}
        ${field('phone', 'Phone', html`<input class="field__input" type="tel" id="reserve-phone" name="phone" autocomplete="tel" inputmode="tel" required data-testid="phone" aria-describedby="reserve-error-phone reserve-phone-help">`, {
          help: html`<p class="field__help" id="reserve-phone-help">If you can, start with the country code.</p>`,
        })}
        ${field('notes', 'Note for the desk (optional)', html`<textarea class="field__input field__input--area" id="reserve-notes" name="notes" rows="4" data-testid="notes" aria-describedby="reserve-error-notes reserve-notes-help"></textarea>`, {
          help: html`<p class="field__help" id="reserve-notes-help">Flight number and arrival time for a transfer, or anything the desk should know. Please do not write payment or health details.</p>`,
        })}
      </section>

      <section class="reserve-step reserve-step--review" data-reserve-step="3" aria-labelledby="reserve-step-3" hidden>
        <h2 class="reserve-step__title" id="reserve-step-3" tabindex="-1">Step 3 of 3: Review</h2>
        <div class="reserve-review" data-reserve-review></div>
        <div class="reserve-policy">
          <h3 class="reserve-policy__title">Cancellation</h3>
          <p data-show-for="stay">${p.cancellation}</p>
          <p data-show-for="package treatment table experience">${p.cancellationScopeNote}</p>
        </div>
        <div class="field field--ack field--check" data-reserve-field="ack">
          <input class="field__check" type="checkbox" id="reserve-ack" name="ack" value="yes" required data-testid="ack" aria-describedby="reserve-error-ack">
          <label class="field__label" for="reserve-ack" data-reserve-ack-label>${hub ? 'I understand this is a request, not a confirmed booking, and that it is sent to the Haven’s front desk only when I am signed in with my Haven guest login.' : 'I understand this request is saved only in this browser and has not been sent to the Haven.'}</label>
          <p class="field__error" id="reserve-error-ack" data-testid="error-ack" hidden></p>
        </div>
      </section>

      <aside class="reserve-estimate" aria-labelledby="reserve-estimate-title" data-reserve-estimate hidden>
        <h2 class="reserve-estimate__title" id="reserve-estimate-title">Estimate</h2>
        <dl class="reserve-estimate__lines" data-reserve-estimate-lines></dl>
        <p class="reserve-estimate__total"><span class="reserve-estimate__total-label">Estimated total</span> <strong class="reserve-estimate__figure" data-testid="total" data-reserve-total></strong> <span class="reserve-estimate__total-note" data-reserve-total-note></span></p>
        <ul class="reserve-estimate__notes" data-reserve-estimate-notes></ul>
        <ul class="reserve-estimate__excludes">
          <li>Taxes and service charges are not included. Ask the front desk about them.</li>
          <li data-show-for="stay package">Extra-guest charges are not included. Ask the front desk.</li>
          <li data-show-for="stay package" data-reserve-exclude="transfer">The airport transfer is not priced here. Ask the front desk.</li>
          <li data-show-for="stay package">Early arrival and late departure are not priced. Ask the front desk.</li>
        </ul>
        <p class="reserve-estimate__disclaimer">This is not a quote or a charge. Nothing is charged.</p>
      </aside>

      <div class="reserve-nav" data-reserve-nav>
        <button class="button button--secondary reserve-nav__back" type="button" data-testid="back" data-reserve-back hidden>Back</button>
        <button class="button button--primary reserve-nav__next" type="submit" data-testid="next" data-reserve-next>Continue</button>
        <button class="button button--primary reserve-nav__submit" type="submit" data-testid="submit" data-reserve-submit hidden>Save my request</button>
      </div>
    </form>

    <section class="reserve-saved" data-reserve-saved aria-labelledby="reserve-saved-title" hidden>
      <h2 class="reserve-saved__title" id="reserve-saved-title" tabindex="-1" data-reserve-saved-title>Request saved</h2>
      <div class="reserve-saved__ref" data-reserve-ref-block>
        <p class="reserve-saved__ref-label" id="reserve-ref-label">Request reference</p>
        <p class="reserve-saved__ref-value" aria-labelledby="reserve-ref-label"><strong data-testid="reference" data-reserve-reference></strong></p>
        <button class="button button--secondary" type="button" data-reserve-copy-ref>Copy reference</button>
      </div>
      <div class="reserve-honesty" data-delivery-local>
        ${hub
          ? html`<p><strong>Saved in this browser on this device.</strong> When you are signed in with the same guest login, the status line on this page says what we know about sending it. A request you save while signed out is not sent before you sign in.</p>
        <p>To reach the front desk by email or phone instead: <a href="${c.emailHref}">${c.email}</a> ${c.emailNote}, <a href="${c.phoneHref}">${c.phone}</a>.</p>`
          : html`<p><strong>Nothing has been sent. This request is saved only in this browser on this device.</strong></p>
        <p>Clearing this browser’s site data removes it. To reach the Haven, email or phone: <a href="${c.emailHref}">${c.email}</a> ${c.emailNote}, <a href="${c.phoneHref}">${c.phone}</a> (front desk ${frontDesk}).</p>`}
      </div>
      <div class="reserve-honesty" data-reserve-unsaved hidden>
        <p><strong>We couldn’t save this request in your browser. Copy the details now.</strong></p>
        <p>Nothing has been sent to the Haven. The details are lost when you close or reload this page.${hub ? '' : html` Or phone the front desk: <a href="${c.phoneHref}">${c.phone}</a>.`}</p>
      </div>
      <p class="reserve-saved__actions">
        ${hub ? html`<a class="button button--primary" href="${HUB_LINK}" data-reserve-if-saved>${HUB_SEND}</a>
        ` : ''}${hub ? '' : html`<button class="button button--primary" type="button" data-reserve-copy-details>Copy request details</button>
        `}<a class="button button--secondary" href="${c.emailHref}" data-reserve-mailto data-reserve-if-saved>${hub ? 'Email this request to the front desk' : 'Email this request (example address)'}</a>${hub ? html`
        <button class="button button--secondary" type="button" data-reserve-copy-details>Copy request details</button>` : ''}
      </p>${hub ? html`
      <p class="reserve-saved__hub" data-reserve-if-saved>First use <strong>Copy request details</strong>. Then sign in with your Haven guest login and paste the details, with your reference, into the request; the link does not carry them. In the form, choose Booking as the type.</p>
      <p class="reserve-saved__hub" data-reserve-if-unsaved hidden>Copy the request details first. Then open <a href="${HUB_LINK}">My tickets</a>, sign in with your Haven guest login and paste them into the request; there is no reference to include. In the form, choose Booking as the type.</p>` : ''}
      <p class="reserve-saved__copy-fallback" data-reserve-copy-fallback hidden>
        <label for="reserve-copy-text">Select the text and press Ctrl+C or Cmd+C to copy it.</label>
        <textarea id="reserve-copy-text" readonly rows="6" data-reserve-copy-text></textarea>
      </p>
      <div class="reserve-saved__summary" data-reserve-saved-summary></div>
      <p class="reserve-saved__policy" data-reserve-saved-policy>${p.cancellation}</p>
      <p class="reserve-saved__policy" data-reserve-saved-scope>${p.cancellationScopeNote}</p>
      <p class="reserve-saved__links">
        <a href="${href('my-stays')}" data-reserve-my-stays>View in My stays</a>
        <a href="${href('reserve')}">Make another request</a>
      </p>
    </section>
  </div>

  <section class="reserve-direct" aria-labelledby="reserve-direct-title" data-reserve-direct hidden>
    <h2 class="reserve-direct__title" id="reserve-direct-title">Rather phone or email?</h2>
    <p>The front desk is ${frontDesk}: <a href="${c.phoneHref}">${c.phone}</a>, or write to <a href="${mailto}">${c.email}</a> ${c.emailNote}.</p>
  </section>
</div>`
  },
}
