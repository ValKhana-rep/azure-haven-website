# Azure Haven: design record

The one design record for this site (BRIEF.md and CONTRACT.md still win on facts and build rules).
Owner: design lead. Page designers read all of it, then work only in `src/styles/50-<page>.css` inside
`@layer pages`, plus their own page module. Shared files (`00`-`30` styles, `src/layout.mjs`) change only
through the design lead. `40-chart.css` and `src/lib/chart.mjs` are finished artwork: use, never edit.

## 1. Thesis

**A sea chart of this coast, and an arc that carries the day.** The site reads like an Admiralty chart
of western Jamaica that someone has lived on: white deep water, pale shallows, hairline contours, one
magenta course line. The headline "Where the Caribbean keeps its own time" becomes literal through the
day at the Haven (first light to night), drawn once, large, on the home page (`dayCurve`), and echoed
elsewhere only as a labelled hour. Calm, dry, specific. The photograph is the room; the chart is the
frame around it. Boldness is spent in one place per page.

## 2. Palette (tokens in `00-tokens.css`; never write a hex in a page file)

| Token | Hex | Role |
|---|---|---|
| `--paper` | #FAFBF9 | page ground (deep water on a chart is white) |
| `--shoal` / `--shoal-2` | #D5E8EE / #E7F1F3 | shallows: bands, hover, notices |
| `--sea-blue` | #003F5C | all text, rules that matter (brand) |
| `--sea-blue-2` | #3D6275 | secondary text, on paper or shoal only |
| `--contour` | #7FA3B3 | hairlines and contours; decorative, never text |
| `--magenta` / `--magenta-deep` | #A2245E / #8A1C4F | the course line: primary action, focus, the hour dot. Nothing else |
| `--land` | #EFE6CC | chart art only, never a page background |
| `--night` + `--night-*` | #042B3D, ink #E9F1F2, ink-2 #9FBCC6, magenta #E58BB4 | footer, contact and 404 heads, `[data-tone="night"]` |
| `--day-*` / `--sky-*` | 8 tones | the day chart and page-head skies; read by hour, never by hand |

Measured contrast pairs (WCAG AA needs 4.5 for body text, 3 for large text and UI):
sea-blue on paper 10.8 · sea-blue-2 on paper 6.3 · sea-blue on shoal 8.9 · sea-blue-2 on shoal 5.2 ·
white on magenta 7.1 · magenta on paper 6.9 · sea-blue on the palest dawn/evening skies 7.3-7.6 ·
night-ink on night 12.9 · night-ink-2 on night 7.4 · night on night-magenta 6.1 · error #B3261E on paper 6.3.
Contour on paper is 2.6: decoration only. Roles (`--bg --fg --fg-2 --accent --rule --tint`) re-map under
night tone, so write `var(--fg)`, not `var(--sea-blue)`, in anything that may sit on night.

Colour weight per page is set by its hour (section 8), not by new colours.

## 3. Type

Spectral (300, 400, italics) for headings, ledes, prices and figures; Hanken Grotesk (variable) for
body, labels and controls. Both SIL OFL, self-hosted in `site/assets/fonts/`. The stacks name metric-matched
fallbacks (`Spectral Fallback` on Georgia, `Spectral Fallback Times` for Linux, `Hanken Grotesk Fallback` in 00-tokens.css), so the swap does not move text. Set
heading measures in `em`, not `ch`: `ch` is read from the fallback until the web font lands (17ch of Spectral 300 = 8.5em).

| Step | Size (rem) | Use |
|---|---|---|
| `--step--2` | 0.875 (14px) | **the floor.** Help text, captions, chart keys. Nothing smaller anywhere, SVG text included |
| `--step--1` | 0.9375 | nav, buttons, notes, table headers |
| `--step-0` | 1.0625 | body (line-height 1.6, measure 33em) |
| `--step-1` | 1.19-1.375 | ledes (Spectral 300, 1.5), h4 |
| `--step-2` | 1.375-1.75 | h3, item names |
| `--step-3` | 1.75-2.5 | sub-section titles, reserve step titles |
| `--step-4` | 2.25-3.75 | h2; reserve and my-stays h1 |
| page-head h1 | 2.5-4.75 | one per page, max 14-17ch |

Display sizes (`--step-3` up, page-head and opener h1) stop at a share of their container (`--fit-h1`, `--fit-h2`), so the
longest word stays whole at 360px and 200% text. Heading words are never hyphenated, except in containers under 6rem.

Headings are Spectral 300, sentence case, balanced. No all-caps labels, no tracked eyebrows, no italic
or coloured single word in a heading. Numbers use lining figures; times and prices tabular.

## 4. Grid and spacing

- Page width `--page-max` 82.5rem; side margin `--inset` = max(`--gutter`, centred). Sections are direct
  children of `<main>` and carry the inset themselves (no wrappers).
- Think in 12 columns, used as **7/5** (or 5/7) splits; photographs take the 7. Neighbouring splits
  alternate sides automatically (media split, section 6).
- Space scale `--s1`..`--s10` (0.25-9rem). Between sections `--section-y` (3.5-6.5rem). Inside a section:
  heading, `--s4`, intro, `--s6`, content. Use the tokens, not new numbers.
- Breakpoints: 40rem (phone: Reserve bar, stacked tables), 60rem (page-head split), 80rem (long Reserve label).
  The header is not a breakpoint: chrome.js measures whether the row fits (full nav, then the Menu; then the Menu
  icon and the Wren dot before the wordmark goes, and the labels come back once it has), so it follows text size. Test 360, 390, 1024, 1440, 1920 at 100/150/200%.

## 5. Photographs and chart art

**Photos.** Only the files in BRIEF.md, only for their listed use; one photo appears on one page as its
lead (section 8). Full colour, no filters, duotones, gradients over faces of the photo, or rounded
corners. Crop with `object-fit: cover` and the `--crop` custom property (`--crop: 50% 70%`), never by
distorting. Phones: photos run edge to edge (negative gutter) and get shorter (3/2 or 4/5), never tiny.
Always `img()` from helpers with real `width/height`, `sizes`, and alt that says what is in the frame.

**Chart art** (`src/lib/chart.mjs`, coloured by `40-chart.css`):
- `coastHero` is not used on any page. The home page opens on its full photograph (section 8): on phones it reads better. `dayCurve` home only (the signature; never a second copy).
- `routeMap` the Haven "getting here" only. Labels in it must render at 14px or more (open point).
- `scaleBar(m2)` stay sizes. `durationMark(min)` spa treatment lengths. These replace bare numbers.
- `spot(name)` engraved spot drawings, one per page at most, from the list in section 8.
- `compass`, `contourField` quiet texture for night bands (contact, 404, footer). Never behind body text.
- Art is `aria-hidden` unless it carries information; when it does, the information is also in text.
- Never draw soundings, depths, distances or times that are not in the facts.

**Generated SVG art** (`src/lib/scenes.mjs`, the same way as `chart.mjs`: built in Node, or hand-written as SVG; no
paid or hosted generators such as Figma AI or kie.ai).
- Use it where no fitting photograph exists: spot illustrations, page-intro art, chart details, icons, meaningful
  dividers, empty states, the day-hour art, the favicon and the social card. Never depict a fact the site does not have
  (no boats, rooms or views that the copy does not claim).
- Style: the engraved sea-chart line of `spot()`: one hairline stroke, a light solid fill, a few hatch marks. Colour
  comes from CSS custom properties (`currentColor`, `var(--fg)`, `var(--contour)`, `var(--shoal)`), never a hard-coded palette.
- Decorative art is `aria-hidden="true"` with `focusable="false"`. Informative art carries a `<title>` or the same
  information in text nearby, and is named with `role="img"` and `aria-labelledby`.
- Keep each drawing small (under about 4 KB of markup) and use a shared `<symbol>` in the page's sprite for art that repeats.

**The hour.** A page may name its hour with `<p class="page-head__hour"><time>3 pm</time> Check-in</p>`
inside its page-head (or inside the opener title box). Only then is the arc of the day drawn along the
band's lower edge, with the magenta dot at that hour and the label beside it. No label, no arc. Use only
the hours in section 8; they come from the facts.

## 6. Components (shared; class names from `src/STRUCTURE.md`)

| Class | Use when | Notes |
|---|---|---|
| `button button--primary` | the one reserve action per item, and the page's main action | magenta pill, 48px. One per item, at most one per view on phones besides the bar |
| `button button--secondary` | a second action beside a primary | outline pill |
| `button button--text` | a control that reads as a link (Change, Copy) | 24px min target |
| `link` | a standalone "see more" line | prose links stay plain `<a>` |
| `page-head` | first section of every page except index, reserve, my-stays | sky band at the page's hour. Wide: h1 left (7 cols), lede/notes/toc right, bottom-aligned |
| `page-head__text` + `page-head__aside` | the intro takes a photo or spot drawing on the right | aside holds one `<img>` (4/5 crop) or one `spot()` SVG; on phones it follows the text |
| `page-head__hour` | the page names its hour (section 5) | draws the arc; otherwise none |
| opener (automatic) | first block whose direct child is a `<figure>`/`__media` and no aside | full-bleed photo, title box with double neatline overhanging the bottom. Index, spa, haven only |
| media split (automatic) | a section/article with a figure and a text `<div>` | 7/5, alternates sides, hairline between stacked items. Use this, not cards |
| `facts` (`<dl>`) | label/value pairs | rule above each pair, label in `--fg-2`, value in Spectral |
| `compare` (+ `compare__wrap`) | real comparisons on the same rows | stacks to labelled rows under 40rem; never scrolls sideways |
| `quote` | a guest quote from the original | never as proof of a rating |
| `closing` | the last section, ending in the reserve action | |
| `price-note` | "Prices are in US dollars (USD)." once per page with prices | |
| `toc` | in-page jump links (faq, policies) | sits in the page-head right column |
| `field` | form fields | label above, help, error under; 44px inputs |
| `reserve-bar` | phone only, JS on | the Reserve action on phones; hides over forms and when the menu is open |
| `wren__launcher` | Ask Wren | fixed into the header's last slot at every width (never floats over text). The header reserves `--wren-w` for it |
| `visually-hidden` | names for repeated controls | |

Header on phones (JS on): brand, Menu, Ask Wren; Reserve lives in the bar. When the row is short of room the Menu
button shows only its icon (its name stays). Opening the menu moves nothing: the brand and the Menu button stay where
they were, Reserve and Wren step out (visibility) until it closes. On reserve.html the header Reserve is current-page
text, not a link. JS off: brand and Reserve, nav wraps below as plain links.
The menu panel adds My stays after Contact (`MENU_ONLY` in src/layout.mjs). It is not in the wide header row, which
has no room for a ninth link at 1110-1440px; there it is in the footer. Footer groups: Stay (offers, rooms, The Haven,
FAQ), Spa, dining and experiences, Find us (contact link, address, hours); My stays also in the utility row.

## 7. Motion

- Durations: `--quick` 150ms for colour and state; 180-200ms for menu and panel fades; `--ease-out`.
- Allowed: the day chart's hour crossfade (artwork), menu and Wren fades, button press scale 0.98,
  nav underline growing on hover. Motion answers an action; nothing moves on its own except the day chart.
- Not allowed: fade-up or slide-in on scroll, parallax, hover lifts on cards, animated counters.
- `prefers-reduced-motion: reduce` removes every animation and smooth scroll; nothing is lost without it.

## 8. What each page owns (siblings, not clones)

Every page has exactly one lead image (photo or spot drawing), one colour weight and one composition.
Do not borrow another page's lead. "Hour" = optional `page-head__hour` label, exactly as written here.

| Page | Lead image | Spot drawing | Colour weight (hour) | Composition | Hour label |
|---|---|---|---|---|---|
| index | photo-01, full-photo opener (not `coastHero`: it works better on phones) | none (the day chart is the art) | first light; the only page with the full day strip | hero, then the day as the centrepiece, stays table, closing | none (the day chart carries it) |
| offers | photo-09 lead; photo-05 New Year, photo-06 Solstice in rows | none | golden afternoon band | compare table first, then packages as alternating media splits with badge and nights beside the name | none |
| stay | photo-10 lead (Sea Grape); photo-11 Driftwood, photo-12 Mango Walk, boardroom Blue Mahoe | `sea-grape` in the page-head aside | afternoon | intro with aside, compare table, one media split per stay with `scaleBar`, arrival times as `facts` | `3 pm` Check-in |
| spa | `treatment` crop (opener) | `soaking-pool` (body, once) | morning | opener, treatment list as a ruled menu with `durationMark` (not cards), visit facts | `8 am` The Bath House opens |
| dining | `sorrel` spot drawing as the page-head lead (owner decision); `cascade-plate` further down in The Cascade's split; `verandah` Sorrel & Sea Moss, photo-05 Firefly | `sorrel` | evening, warm | intro with the sorrel drawing in the aside, glance table, three outlets as alternating splits | `6 pm` The Cascade opens |
| experiences | generated `catamaran-dawn` lead (Sunrise Catamaran) and `falls-pool` lead (Blue Hole & Falls), from section 5; `verandah` cooking class; `reef` only for snorkel | `catamaran` (in the sail course) | first light | three experiences, each staged on its hour of the day | First light: the catamaran |
| haven | photo-06 (opener) | `almond-tree` | noon, brightest | opener, family, facts, coast, `routeMap` for getting here | none |
| faq | no photo | `cocoa-coffee` in aside | late morning | type-led: quick facts `dl`, grouped `details`, toc in the head | `11 am` Check-out |
| contact | `compass` in the page-head aside (no photo) | `compass` | night band head | ways to reach the desk as `facts`, form, find us | Night: the front desk is open 24 hours |
| policies | none | none | plain noon | the most restrained page: toc, ruled sections, no art | none |
| reserve | none | none | paper only | task page: small h1, steps lead, estimate beside the form on wide screens | none |
| my-stays | none | none | paper only, print first | records as ruled entries | none |
| 404 | none | `contourField` night + `compass` | night | short, two actions, link list | none |

photo-16 (golden wave) is a spare for a sea band on index or experiences, never as "our beach".

## 9. Do not

- Invent any fact, time, price, rating or distance; print "12 spa rituals", or a price with a bare "$" (write US$1,240).
- Use `photo-02`, `photo-03`, or any image not in BRIEF.md; use `photo-04`/`boardroom` large.
- Put identical rounded cards in rows, shadows under content, or gradient washes as decoration.
- Add a tracked all-caps eyebrow, middle-dot meta strings, "->" on links, or a coloured/italic word in a heading.
- Use magenta for anything except the primary action, focus and the hour dot.
- Draw the arc without an hour label, or a second `dayCurve`.
- Go under 14px, under 24px targets (44px for primary controls), or without a visible focus ring.
- Float anything over body text; add a sticky element besides the header and the phone Reserve bar.
- Scroll sideways at 360px; stack long tables by `data-label` instead.
- Write hex colours, new font sizes or new breakpoints in page files; add a token request to the design lead.
- Style in markup or JS; state lives in attributes, looks live in CSS.
