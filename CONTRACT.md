# Build contract (read after BRIEF.md)

Three layers, three sets of owners. Structure and behaviour are being built now; the visual skin comes next, once a design
direction is chosen from `design/directions/`. So: semantic markup with meaningful class names, NO styling opinions in markup or JS.

## Files and owners
- `content/site-data.mjs`: all facts (owned by the content agents). Read it, never edit it. If a fact is wrong, report it.
- `content/COPY.md`, `design/AUDIT.md` (page plan), `design/BOOKING-SPEC.md`, `content/images.json`: being finished right now by
  other agents. Use them if present. If one is missing when you need it, work from BRIEF.md and the original, and say so.
  Do not poll or sleep.
- `src/lib/helpers.mjs`: shared template helpers (already written). `src/layout.mjs`, `tools/build.mjs`, `src/lib/seo.mjs`: build agent.
- `src/pages/<page>.mjs`: one owner per page. `site/assets/js/<name>.js`: one owner per script.
- `site/*.html` is generated. Never hand-edit it. `src/styles/` is reserved for the design wave: nobody writes there now.

## Page module
```js
import { html, esc, price, img, href, reserveHref, icon } from '../lib/helpers.mjs'
export default {
  slug: 'stay',                       // -> site/stay.html
  title: 'Suites and villas', description: '...',
  scripts: ['stay.js'],               // extra files in site/assets/js/, optional
  body: (data) => html`<section class="..." id="..." aria-labelledby="...">...</section>`,
}
```
- `body` returns only what goes inside `<main id="main">`. Exactly one `<h1>` per page; headings never skip a level.
- Facts and prices always come from `data`, never typed into a template. Copy may be written in the template.
- Every bookable item has exactly one primary link: `reserveHref(item.id)` gives `reserve.html?item=<id>`.
- Pages: index, offers, stay, spa, dining, experiences, haven, faq, contact, reserve, my-stays, policies, 404.
- Class names: block, `block__part`, `block--variant`. State lives in attributes (`hidden`, `aria-expanded`, `data-state`).
- Use native elements first: `<details>`, `<dialog>`, `<table>` for real comparisons, `<dl>` for label/value facts.
- Content must be complete and readable with JS off. Every page also gets `design/pages/<page>.md`: at most one page of art
  direction (what the eye should meet first, second, third; photo and crop; desktop and phone layout idea; what must not become
  a row of identical cards).

## Scripts
Classic deferred scripts, each an IIFE, sharing only `window.AH`. No fetch(), no modules, must work from file://.
The build inlines the public data as `<script type="application/json" id="ah-data">`; read it through `AH.data()` (in `chrome.js`).
- `booking-core.js` provides `AH.booking`, pure and also loadable in Node for tests (`module.exports` guard):
  `getItem(data,id)`, `today(now?)` (date in America/Jamaica), `nights(fromISO,toISO)`, `addDays(iso,n)`,
  `quote(data,req)` returning `{lines:[{label,amount}], total, currency:'USD', notes:[]}`,
  `validate(data,req,now?)` returning `{field: message}`,
  `submitReservation(record)` returning a Promise (the ONLY place a real backend would connect; today it saves to this browser),
  `list()`, `get(ref)`, `withdraw(ref)`, `storageAvailable()`.
  `req = {itemId, kind:'stay'|'package'|'treatment'|'table'|'experience', arrive, depart, date, time, guests, transfer, name, email, phone, notes}`.
  Dates are ISO `YYYY-MM-DD` strings; never let a local time zone shift them.
- Others: `chrome.js` (menu, header state, `AH.data()`), `concierge.js` (Wren), `reserve.js`, `my-stays.js`.
- Test hooks on the reservation flow: `data-testid` = `kind-<kind>`, `item-<id>`, `arrive`, `depart`, `date`, `time`, `guests`,
  `transfer`, `name`, `email`, `phone`, `notes`, `next`, `back`, `submit`, `total`, `error-<field>`, `reference`, `stay-record`, `withdraw`.

## Honesty
No backend exists. Say before personal details are entered, and again on confirmation, that the request is saved only in this browser
and nothing has been sent to the hotel. The contact form opens the guest's own email app (mailto:) rather than pretending to send.

## Exception: connected reservation request (S3-9, Level 2)
The connected build only (`src/connected/assets/js/reserve-ticket.js`, added to the reserve page by `connectedScripts`) sends the
reserve form to the Haven's Helpdesk as a ticket of type Booking, through the native portal endpoint
`/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new` (pinned Helpdesk 16.3.0, `hd_ticket/api.py`). The request is still saved
in this browser first; the booking reference (`AH-` plus six) is in the ticket subject, and a lookup for that reference runs before
any create (double press and retry are idempotent).
- The public site is unchanged and has none of it: guard.mjs refuses `reserve-ticket.js` and `/api/method/` in the public folder,
  and tools/tests/build-targets.test.mjs checks the public reserve copy.
- The only fetch( allowed in the connected build besides wren-ai.js is this file. Every URL in it is a same-origin path.
- Honesty on the connected build: when the send succeeds the saved view says "Sent to the Haven" and nothing is confirmed; when it
  fails the guest sees the fallback (sign in and send from My tickets, or phone the front desk). Blocked browser storage still
  means nothing is sent, and the form says so.
- Owner lookup: `GET /api/method/ai_call_center.api.ticket_ref.find_my_ticket?ref=AH-XXXXXX` (ACC whitelisted, GET only; the
  portal role HD Customer only). Reply shape `{message: {ticket}}`, where ticket is the guest's Helpdesk ticket name or null.
  Codes: 200 with a valid shape is the answer (a name reuses that ticket; null goes on to the create); 401 guest not signed
  in; 403 signed in without the HD Customer role; 400 malformed reference; any other non-200, a transport failure, or a
  200 whose shape is not `{message: {ticket}}` is a failed lookup. A failed lookup leaves the request unknown: no create is
  sent, the unknown flag is never cleared and the request is never marked sent.
- Create reply: a 200 without a ticket name (`message.name`) is unknown too, since the create may have committed. A 4xx
  refusal that is not a duplicate is a plain failure (no ticket made): the guest sees the fallback and it stays pending.
- Unknown resolution by resend: on a later visit each unknown reference is sent again through the same lookup-then-create
  path with the same reference (the server's one-ticket-per-reference rule decides). A ticket found is recorded as sent. A
  refused create settles it as not sent (pending for a retry). Anything else, including a failed lookup, stays unknown.
  No loop: one attempt per reference per page visit.
- Open on the Hub (follow-up, not built here): the sign-in token is read from the portal page (`window.csrf_token` or the page
  boot); the Booking ticket type must exist; the Helpdesk API path must be reachable through the Hub proxy at the root.

## Definition of done
You ran it, you looked at it, and you report what you verified and what you could not. Never claim a check you did not run.
