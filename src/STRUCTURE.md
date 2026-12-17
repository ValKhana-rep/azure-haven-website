# Markup structure: blocks for the design wave

Written by the structure and accessibility reviewer on 2026-12-16, from the rendered output of every `src/pages/*.mjs`
(re-imported in Node after the edits). Class naming is BEM: `block`, `block__part`, `block--variant`. State lives in
attributes (`hidden`, `aria-expanded`, `aria-current`, `data-state`), never in classes.

How to dress the site with one stylesheet: style the **shared blocks** (section 1) first. Every page carries them next to
its own page block (for example `class="page-head spa-intro"`, `class="facts stay__facts"`), so the shared rule sets the
default and the page block only adjusts. Page blocks (section 3) are for layout that is truly local.

## 1. Shared blocks (style these first)

| Block | Element and meaning | Parts / variants | Pages |
|---|---|---|---|
| `page-head` | The first section of a page: holds the only `<h1>`. A `<section>` or `<header>` inside `<main>` | `__title` (the h1), `__lede` (first paragraph), `__note` (smaller line), `__text` (wrapper when a figure sits beside it) | offers, stay, spa, dining, experiences, haven, faq, contact, policies, 404. Not index (it uses `hero`), not reserve or my-stays (own blocks) |
| `facts` | A `<dl>` of label/value pairs. Each pair is wrapped in a `<div>` (`<div><dt>…</dt><dd>…</dd></div>`), so a grid or a row-per-pair both work | none; page parts such as `stay__fact`, `package__fact`, `faq-facts__row`, `stay__fact--price` sit on the `<div>`s where a page needs them | index (bath, arrive), offers (package), stay (stay, stay-arrival), spa (spa-visit), dining (outlet), experiences (experience, experiences-practical), haven (haven-facts, haven-getting-here), faq (faq-facts), contact (contact-intro, contact-events, contact-find), policies (policy) |
| `compare` | A real `<table>` comparing items on the same rows. Row headers are `<th scope="row">`; every `<td>` carries `data-label="<column name>"` so a narrow screen can stack rows as cards with `td::before { content: attr(data-label) }` (AUDIT R2.1: no sideways scroll) | `compare__wrap`: a focusable `role="region"` wrapper (`tabindex="0"`, named) around the wider tables | index (`stays__table`, 6 columns incl. the reserve button; no wrapper), offers (`offers__table`, wrapped), stay (`stay-compare__table`, wrapped), dining (`dining-glance__table`, caption is visually hidden), contact (`contact-hours`, 2 columns, no `data-label`) |
| `quote` | `<figure>` with `<blockquote class="quote__text">` and `<figcaption class="quote__by">`. Quotes are on the original; never present them as proof of a rating | `__text`, `__by`; page parts `voice__*`, `haven-quote__*`, `outlet__quote`, `dining-close__quote` | index (voice), dining (outlet, dining-close), haven (haven-quote) |
| `closing` | The last section of a page, ending in the one reserve action | parts only on index: `__heading`, `__body`, `__action`, `__policy` | index (`closing`), stay (`stay-close`), haven (`haven-reserve`), faq (`faq-help`) |
| `price-note` | The paragraph that carries "Prices are in Jamaican dollars (JMD)." (sometimes with one more sentence). Once per page that shows prices | none | index, offers, stay, spa, dining, experiences. Contact states it inside a prose paragraph of `contact-events` |
| `toc` | In-page jump navigation: `<nav aria-label>` with `<ul class="toc__list">` of `#anchor` links | `__list` | faq (`faq-intro__jump`), policies (`policies-nav`) |
| `button` | Link or button that looks like a button | `--primary`: the one reserve action per item, and the main page action. `--secondary`: a second action beside it (hero "See holiday offers", spa "See the treatments", 404 reserve, reserve-flow Back/Copy). `--text`: a button that looks like a link (reserve "Change") | all pages except policies and my-stays |
| `link` | A standalone "see more" text link on its own line | none | index, stay. Elsewhere plain `<a>` inside prose |
| `empty` | Empty-state paragraph when a data list is empty (normally never renders) | none | offers, stay, spa, experiences |
| `field` | Form field wrapper (label, input, help, error) | `__label __input __help __error __check`; many `--<name>` variants on reserve | contact, reserve |
| `visually-hidden` | Text for screen readers only (unique names on repeated buttons, hidden captions and headings) | none | most pages; must stay readable when focused if ever put on a focusable element |

Layout chrome (from `src/layout.mjs`, on every page): `skip-link`, `site-header` (`__inner __brand __mark __name
__reserve __reserve-long __reserve-short`), `site-nav` (`__toggle __toggle-label __list __item __link`), `site-main`,
`site-footer` (`__inner __brand __name __tagline __blurb __group __heading __list __find __address __hours __hours-row
__legal __utility __copyright`), `concierge`, `icon`, `icon-sprite`. Body: `page page--<slug>`.

## 2. Rules the markup now follows

- One `<h1>` per page, first heading in `<main>`; no skipped levels (checked on all 13 pages). The footer's `<h2>`s follow `<main>`.
- Every `<section>` is named by `aria-labelledby` (its heading) or `aria-label`. Two sections are named with headings
  that are visually hidden: index `voice` ("A guest's word") and the dining table caption.
- Label/value facts are `<dl>`; true comparisons are `<table>` with `scope`; FAQ answers are native `<details>`
  (`name="faq"`, so one opens at a time; answers stay in the HTML with JS off).
- One primary reserve link per bookable item on each page: `reserveHref(item.id)`, text "Request this stay / package /
  treatment / experience" plus the item name in `visually-hidden`, or "Request a table at <name>". General
  "Request a reservation" links have no item. Comparison tables on offers, stay and dining link to the item's own
  section, not to reserve, so the item's reserve link is not duplicated.
- Every in-page and cross-page `#anchor` resolves (checked), including footer `policies.html#cancellation` and `#accessibility`.
- Images: every `<img>` has `alt` describing what the photo actually shows; the inline Jamaica map on haven is
  `role="img"` with `<title>` and `<desc>`. `<time>` elements carry a machine-readable `datetime` when their text is not one.

## 3. Page blocks, by page

Order is document order. Variants listed after `--`.

- **index**: `hero` (`__photo __text __place __heading __body __actions __facts`) · `day` (the signature timeline:
  `__heading __intro __list __entry __heading-row __time __title __line __link __close`; each entry is an `<li>` with an
  h3 holding a `<time>`) · `stays` (comparison: `__heading __intro __table __caption __row __name __suits __sleeps __size
  __price __action __more`) · `season` (packages: `__heading __intro __list __item __name __nights __badge __for __price
  __more`) · `bath` (split photo/text: `__photo __text __name __heading __body __facts __more`) · `kitchens` (split:
  `__photo __text __heading __body __outlets __outlet __outlet-name __outlet-meal __more`; renamed from `table` so it
  cannot clash with table styling) · `voice` (+`quote`) · `arrive` (`__heading __map __text __transfer __facts __more`) · `closing`.
- **offers**: `page-head offers offers__intro` (`offers--empty` when no data) · `offers offers__compare`
  (`__heading __table-wrap __table __caption __includes __price __basis __badge`) · `offers offers__details` with one
  `article.package` each (`__figure __body __title __badge __description __facts __fact __action`) · `offers offers__terms`.
  Note: `offers` is used as one block whose sections are its parts; treat `offers__intro/compare/details/terms` as section modifiers.
- **stay**: `page-head stay-head` · `stay-compare` (`__title __intro __wrap __table __row __note`) · `stay-list` (wrapper;
  renamed from `stays` so it does not collide with the index block) holding one `section.stay` per type
  (`stay--driftwood-studio --sea-grape-suite --mango-walk-villa --blue-mahoe-house`; parts `__media __img __body __for
  __name __description __facts __fact __fact--price __subhead __amenities __note __action`) · `stay-arrival`
  (`__title __times __time __note __subhead`) · `closing stay-close` (`__title __text __actions`).
- **spa**: `page-head spa-intro` (`__text __title __lede __flow __facts __action __figure`) · `spa-menu` (`__title __note
  __list __item __empty`) with `article.treatment` in each `<li>` (`__name __minutes __figure __what __price __amount __unit
  __reserve`) · `spa-place` (`__title __text`) · `spa-visit` (`__title __facts __fact __action __link`).
- **dining**: `page-head dining-intro` · `dining-glance` (`__table`) · one `section.outlet` per kitchen
  (`outlet--sorrel-and-sea-moss --firefly-beach-kitchen --the-cascade`; `__media __img __body __title __description __facts
  __fact __quote __action`) · `dining-close` (`__quote __help`).
- **experiences**: `page-head experiences-head` · `experiences` (list wrapper, named by `aria-label`) holding
  `article.experience` (`experience--sunrise-catamaran --yard-cooking-class --blue-hole-and-falls`; `__media __img __body
  __title __lede __shape __shape--day __stage __at __verb __note __facts __action`) · `experiences-practical` (`__list`).
- **haven**: `page-head haven-intro` (`__text __title __lead __figure __img`) · `haven-family` (`__links`, now a `<ul>`) ·
  `haven-facts` (`__list __item`) · `haven-coast` (`__links`) · `haven-quote` (`__heading __figure __text __cite`, +`quote`) ·
  `haven-getting-here` (`__grid __text __details __map`; inline SVG map) · `closing haven-reserve` (`__cta __note`).
- **faq**: `page-head faq-intro` (`__title __lede __jump __jump-list`, +`toc`) · `faq-facts` (`__title __list __row`) ·
  three `faq-group` sections (`__title __items`) of `details.faq__item` (`__question` on `<summary>`, `__answer __next`) ·
  `closing faq-help` (`__title __links __primary`).
- **contact**: `page-head contact-intro` (`__lede __ways __label __route`; `__ways` is now a `<dl>` of Phone, Email,
  Front desk) · `contact-form` (`__how __form __note __status __fallback`, fields use `field`) · `contact-events`
  (`__facts`) · `contact-find` (`__address __times`, with `table.compare.contact-hours` under an h3).
- **policies**: `page-head policies-head` with `toc policies-nav` (`__list`) · five `section.policy` (`__rule __facts
  __list`; `policy--open` on "Not yet published").
- **404**: `page-head not-found` (`__lead __actions __links`).
- **reserve, my-stays** (not edited here; own reviewers): `reserve`, `reserve-*` blocks, `choice`, `field`; `my-stays`,
  `stay-record`. They use `button` and `field` from the shared set.

## 4. Open points for the design wave

- Index `stays__table` has six columns, including a full button, and no `compare__wrap`. Stack it under about 40rem via
  `data-label` (now on every value cell) rather than scrolling.
- Spa shows six `button--primary` reserve links in a menu list. They are the correct primary action per item; the
  skin may quieten `treatment__reserve` inside the list, but keep the 24px minimum target and the same label.
- `link` is used only on index and stay; other pages use bare `<a>` in prose. A base `a` style plus `link` for standalone lines is enough.
- `haven-intro__lead` and `not-found__lead` are spelled `lead`; the shared part is `page-head__lede`, which they also carry.
- `offers` uses one block for four sections (see above). Style it through the section parts, not through `.offers` alone.
