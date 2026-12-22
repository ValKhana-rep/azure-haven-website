import { html, esc, price, href, reserveHref } from '../lib/helpers.mjs'

export default {
  slug: 'my-stays',
  title: 'My stays',
  description: 'The reservation requests saved in this browser. View, print or withdraw them.',
  scripts: ['booking-core.js', 'my-stays.js'],
  connectedScripts: ['reserve-ticket.js'], // connected build only: the sent or not-yet-sent line per saved request (S3-9)
  body: (data, ctx = {}) => html`
<section class="my-stays" id="my-stays" aria-labelledby="my-stays-title" data-state="loading"${ctx.target === 'connected' ? html` data-delivery="hub"` : ''}>
  <header class="my-stays__head" data-hides-reserve-bar>
    <h1 id="my-stays-title">My stays</h1>
    <p class="my-stays__lede">${ctx.target === 'connected'
      ? html`Requests saved in this browser are listed here. A request you save while signed in with your Haven guest login also goes to the front desk. One you save while signed out is not sent before you sign in. When you are signed in with the same guest login, this page says whether a request was sent; <a href="/help/my-tickets">My tickets</a> is the sure place to check. Each one is a request, not a confirmed booking. To ask the front desk about a request, call <a href="${esc(data.contact.phoneHref)}">${data.contact.phone}</a> or write to <a href="${esc(data.contact.emailHref)}">${data.contact.email}</a> ${data.contact.emailNote}.`
      : html`Requests you make on this site are kept in this browser only. There is no account, and nothing has been sent to the hotel. To have the front desk act on a request, call <a href="${esc(data.contact.phoneHref)}">${data.contact.phone}</a> or write to <a href="${esc(data.contact.emailHref)}">${data.contact.email}</a> ${data.contact.emailNote}.`}</p>
    <p class="my-stays__currency">${data.policies.currency.notice}</p>
  </header>

  <noscript>
    <p class="my-stays__notice">This page needs JavaScript to read the requests saved in this browser. Without it, you can still <a href="${href('reserve')}">make a request</a>, or call <a href="${esc(data.contact.phoneHref)}">${data.contact.phone}</a>.</p>
    <ul class="my-stays__routes">
      <li><a href="${href('offers')}">Holiday packages</a></li>
      <li><a href="${href('stay')}">Suites and villas</a></li>
      <li><a href="${href('spa')}">Spa treatments</a></li>
      <li><a href="${href('dining')}">Dining</a></li>
      <li><a href="${href('experiences')}">Experiences</a></li>
    </ul>
  </noscript>

  <div class="my-stays__damaged" data-role="damaged" hidden>
    <h2 class="my-stays__subhead" id="my-stays-damaged-title">Saved requests could not be read</h2>
    <p data-role="damaged-count"></p>
    <p>Nothing has been removed. Removing the unreadable data cannot be undone. It does not cancel anything with the Haven.</p>
    <p><button type="button" class="button button--secondary" data-action="clear-damaged" data-testid="clear-damaged">Remove unreadable items</button></p>
  </div>

  <div class="my-stays__unavailable" data-role="unavailable" hidden>
    <h2 class="my-stays__subhead" id="my-stays-unavailable-title">This browser cannot save requests</h2>
    <p>Storage is switched off here, which happens in some private windows and with some privacy settings. Requests cannot be kept or listed on this page.</p>
    <p>Call <a href="${esc(data.contact.phoneHref)}">${data.contact.phone}</a> or write to <a href="${esc(data.contact.emailHref)}">${data.contact.email}</a> ${data.contact.emailNote}, or <a href="${href('contact')}">find the front desk’s details</a>.</p>
  </div>

  <div class="my-stays__empty" data-role="empty" data-reading-order="columns" data-hides-reserve-bar hidden>
    <h2 class="my-stays__subhead" id="my-stays-empty-title">No requests saved in this browser</h2>
    <p>When you request a stay, package, treatment, table or experience, it is listed here. Start with whichever is closest to what you have in mind.</p>
    <p data-role="cta-wrap"><a class="my-stays__cta" href="${reserveHref()}">Request a reservation</a></p>
    <p class="my-stays__blocked" data-role="blocked" hidden>Remove the unreadable items first to save a new request.</p>
    <ul class="my-stays__routes">
      <li><a href="${href('offers')}">Holiday packages</a></li>
      <li><a href="${href('stay')}">Suites and villas</a></li>
      <li><a href="${href('spa')}">Spa treatments</a></li>
      <li><a href="${href('dining')}">Dining</a></li>
      <li><a href="${href('experiences')}">Experiences</a></li>
    </ul>
  </div>

  <div class="my-stays__lists" data-role="lists" hidden>
    <section class="my-stays__group" data-group="upcoming" aria-labelledby="my-stays-upcoming-title" hidden>
      <h2 class="my-stays__subhead" id="my-stays-upcoming-title">Upcoming</h2>
      <ol class="my-stays__list" data-role="list-upcoming"></ol>
    </section>
    <section class="my-stays__group" data-group="past" aria-labelledby="my-stays-past-title" hidden>
      <h2 class="my-stays__subhead" id="my-stays-past-title">Past</h2>
      <ol class="my-stays__list" data-role="list-past"></ol>
    </section>
    <p class="my-stays__footnote">Cancellation: ${data.policies.cancellation} ${data.policies.cancellationScopeNote}</p>
  </div>

  <p class="my-stays__status" role="status" aria-live="polite" data-role="status"></p>

  <dialog class="my-stays__dialog" data-role="withdraw-dialog" aria-labelledby="my-stays-dialog-title">
    <form method="dialog" class="my-stays__dialog-form">
      <h2 id="my-stays-dialog-title">Withdraw this request?</h2>
      <p data-role="dialog-what"></p>
      <p data-role="dialog-policy" hidden></p>
      ${ctx.target === 'connected'
        ? html`<p>It stays listed here, marked as withdrawn. This does not cancel anything with the Haven: if it was already sent, reply on your ticket in <a href="/help/my-tickets">My tickets</a> to cancel; if you emailed or phoned the front desk about it, contact them to cancel.</p>`
        : html`<p>It stays listed here, marked as withdrawn. This does not cancel anything with the Haven: if you emailed or phoned the front desk about it, contact them to cancel.</p>`}
      <div class="my-stays__dialog-actions">
        <button value="keep" autofocus>Keep it</button>
        <button value="withdraw" data-testid="confirm-withdraw">Withdraw</button>
      </div>
    </form>
  </dialog>

  <dialog class="my-stays__dialog" data-role="delete-dialog" aria-labelledby="my-stays-delete-title">
    <form method="dialog" class="my-stays__dialog-form">
      <h2 id="my-stays-delete-title">Delete this request from this browser?</h2>
      <p data-role="delete-what"></p>
      ${ctx.target === 'connected'
        ? html`<p data-role="delete-note">This removes only the copy in this browser, with the name, email, phone and note saved in it. It cannot be undone. If the request was already sent to the Haven, it stays there: to change or cancel it, reply on your ticket in <a href="/help/my-tickets">My tickets</a>.</p>`
        : html`<p data-role="delete-note">This removes the request, and the name, email, phone and note saved with it, from this browser. It cannot be undone. Nothing was sent to the Haven. If you have already emailed or phoned the front desk about it, contact them to cancel.</p>`}
      <div class="my-stays__dialog-actions">
        <button value="keep" autofocus>Keep it</button>
        <button value="delete" data-testid="confirm-delete">Delete from this browser</button>
      </div>
    </form>
  </dialog>

  <dialog class="my-stays__dialog" data-role="clear-dialog" aria-labelledby="my-stays-clear-title">
    <form method="dialog" class="my-stays__dialog-form">
      <h2 id="my-stays-clear-title">Remove unreadable items?</h2>
      <p data-role="clear-what"></p>
      <p>They cannot be opened or recovered in this browser. Readable requests stay. This does not cancel anything with the Haven.</p>
      <div class="my-stays__dialog-actions">
        <button value="keep" autofocus>Keep them</button>
        <button value="remove" data-testid="confirm-clear">Remove unreadable items</button>
      </div>
    </form>
  </dialog>
</section>`,
}
