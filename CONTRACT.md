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
The connected build only (`src/connected/assets/js/reserve-ticket.js`, added to the reserve and My stays pages by `connectedScripts`)
sends the reserve form to the Haven's Helpdesk as a ticket of type Booking, through the native portal endpoint
`/api/method/helpdesk.helpdesk.doctype.hd_ticket.api.new` (pinned Helpdesk 16.3.0, `hd_ticket/api.py`). The request is still saved
in this browser first; the booking reference (`AH-` plus six) is in the ticket subject and in `acc_request_ref`, which the
server keeps unique. Public `booking-core.js`, `reserve.js` and `my-stays.js` are unchanged; everything above is in the connected script.

- The public site is unchanged and has none of it: guard.mjs refuses `reserve-ticket.js` and `/api/method/` in the public folder,
  and tools/tests/build-targets.test.mjs checks the public reserve copy.
- The only fetch( allowed in the connected build besides wren-ai.js is this file. Every URL in it is a same-origin path.

### Replies (verified against ACC head dc7945b and Helpdesk 16.3.0)
- Owner lookup: `GET /api/method/ai_call_center.api.ticket_ref.find_my_ticket?ref=AH-XXXXXX` (ACC whitelisted, GET only, role
  HD Customer). The scope is the Frappe session user: `raised_by` is the session user and the server computes the scoped
  `acc_request_ref` digest. The lookup does not use the subject and does not use a sign-in token.
- Success (HTTP 200): `{"message":{"status":"ok","correlation_id":"<32 hex>","data":{"ticket":"<HD Ticket name>"}}}`, or with
  `"ticket":null` when this guest has none for the reference.
- Error: `{"message":{"status":"rejected","code":"<code>","correlation_id":"<32 hex>","retryable":<bool>}}`, with no `exc_type`.
  The HTTP status is the error's own: 401 `unauthenticated` or `session_expired` (guest), 403 `forbidden` (signed in without
  HD Customer, reason `role_missing`), 400 `invalid_request`, 429 `rate_limited` (retryable, with Retry-After).
- Parser: `parseAccEnvelope(http, body)` returns `ok` (HTTP 200, `message.status==='ok'`, a plain `message.data`),
  `error` (HTTP >= 400, string `message.code`, `retryable`), or `malformed` (anything else, including the old `{message:{ticket}}`).
- Fixture: `tools/tests/fixtures/acc-envelope.json` holds the replies (keys `found`, `not_found`, `unauthenticated_401`,
  `forbidden_403`, `invalid_400`, `rate_limited_429`), built from the ACC code. Every lookup test reads from it.
- Session user: the `user_id` cookie (Helpdesk's `stores/auth.ts` parsing; `Guest` or missing is no user) gates synchronously.
  `GET /api/method/frappe.auth.get_logged_user` is the authoritative check: a user (`{message:"<user>"}`), a guest 403 or 401.
- Create: `POST NEW_URL` with the sign-in token. Success is `{message:{name}}`. A duplicate is `exc_type` `UniqueValidationError`
  or `DuplicateEntryError` (or HTTP 409). A refusal is 400 (incl. `CSRFTokenError`), 403 for a signed-in user, 404, 405, 413,
  417 (not a duplicate) or 429.

### Storage (per reference, no personal detail)
- `azurehaven.req.v2.<REF>` = `{v:2, ref, fp, owner|null, state, ambiguous, postStarted, ticket|null, attempts, lastCode|null,
  lease:{tab,until}|null, updatedAt}`. `fp` is the FNV hash of the request. No name, email, phone or note.
- `azurehaven.claim.v2.<fp>` = `{tab, until}`: the fingerprint lease (15 s), held while the entry is saved.
- `azurehaven.resume.v2` (sessionStorage, this tab): `{ref, at}`, the sign-in intent (30 minutes).
- `azurehaven.tab.v2` (sessionStorage): this tab's id. The three v1 keys (`azurehaven.sent.v1`, `.pending.v1`, `.unknown.v1`) never
  reached main; the script removes them on load.
- The records themselves stay in `ah.reservations.v1` (booking-core, unchanged). Anyone with dev tools can read them. This is a
  known limitation (L-15): the suspended view hides them, but does not encrypt or remove them.

### States (the table of the spec)
States: `draft`, `sending`, `sent`, `unknown`, `needs_sign_in`, `failed`, plus `suspended` (derived, never stored: the entry has
an owner that is not the current user, so nothing is sent or shown for it).
- `failed` has `lastCode` `unreachable` (no POST ever started, the lookup failed) or a number (a definitive refusal: 400, 403, 404, 405,
  413, 417, 429, or `no-session`).
- `needs_sign_in` has `lastCode` `role` for a 403 `forbidden`, otherwise null.
- `unknown` has `ambiguous:true` and the last code (a number, `timeout`, `network`, `no-name`, `no-ticket`).
- Invariants, enforced by `update()`: I1 `ambiguous` is sticky and leaves only as `sent`; I2 `postStarted` implies `owner`;
  I3 `sent` implies a non-empty `ticket`; the owner is set once and never changes; `sent` is terminal; an ambiguous entry is never
  `failed` or `draft`; `ambiguous` implies `postStarted`. I4 (one live entry per request shape) is enforced by the fingerprint
  lease and by reuse, not by `update()`. I5: nothing is sent for an entry whose owner is not the current user. I6: at most one
  automatic attempt per reference per page load; no timers resend.
- Owner: set only after `get_logged_user` returned U and the lookup was `ok` for U, persisted before the POST. Right before the
  fetch, the cookie user is compared with the owner in the same task; a mismatch aborts with no POST (definitive).
- The sign-in action writes the intent (with the reference and a 30-minute expiry) before the link is followed. The next page
  load consumes it once: a fresh intent for exactly that reference resumes the entry, and only when its owner is null or the
  current user. Without an intent a `needs_sign_in` entry never sends by itself.
- An unowned entry (saved while signed out, `owner` null) has `createdAt`. "Send now as <account>" is offered only within 24 h of
  `createdAt`. The click shows the confirm line "This request was saved on this device while signed out. Send it to the Haven
  from <account>?"; only that confirm sends, and only for the same signed-in user. Past 24 h the entry shows "Saved on this device;
  not sent" with the copy action only, and nothing sends it. Known limitation (L-16): on a shared device another person could
  send it within 24 h.
- Withdraw: a draft or failed entry is removed. An ambiguous entry stays and recovery is lookup-only: a withdrawn request is never
  created, and a ticket found shows that withdrawing here does not cancel it.
- Two tabs: the reference is re-read at each step; a second tab reuses the stored reference for the same request.
  A duplicate refusal is resolved by the owner lookup, so the result is one ticket. Two tabs that miss each other's
  fingerprint lease within a few milliseconds can save two references; the server cannot deduplicate across references
  (a limitation, L-17).

### Copy (connected build only)
The status copy of each state is in `COPY` in the script and is shown as plain text nodes on the reserve saved view and My stays.
A sent request is never shown as confirmed: "Nothing is confirmed until the front desk replies."
A `suspended` entry shows one summary line and no details of another owner.
The saved view is default-deny: its details (summary, copy text, mailto, reference block) are hidden by `connected.css`
(connected build only) unless `reserve-ticket.js` has decided that the viewer may see that reference (`data-reserve-owner-ok`).
The decision is made on load and after every reserve.js render, and the mark is dropped on every hash, user or storage change.
When the owner is confirmed the details are rebuilt from the record for the reference on screen; nothing is kept from another reference.
The manual form link `/help/my-tickets/new` is hidden for every connected entry: it omits `acc_request_ref`.

### Open on the Hub (follow-up, not built here)
The sign-in token is read from the portal page (`window.csrf_token` or the page boot). The Booking ticket type must exist. The
Helpdesk API path must be reachable through the Hub proxy at the root. The ACC pin in apps/ai_call_center/ai_call_center/tests/test_ticket_ref_lookup.py
(#110) is an ACC-side change and is listed, not made, by this site change.

## Definition of done
You ran it, you looked at it, and you report what you verified and what you could not. Never claim a check you did not run.
