# Direction: MARKET

The material is what the island grows. Flat, saturated colour fields taken from produce, cut-paper leaf and fruit
forms drawn in SVG, one condensed grotesque used loudly. Joyful, but held in a strict grid with a lot of empty field
around it, so it reads expensive rather than souvenir.

Files: `index.html`, `market.css`, `market.js` (classic defer script, works on file://), `fonts/bricolage-standard.woff2`
and `fonts/OFL.txt`. Photos are referenced from `../../../site/assets/img/`.

## Palette

| Name | Hex | Role |
|---|---|---|
| Sea | `#003F5C` | Brand. Header, hero, footer field; also the ink on every light field |
| Sea deep | `#002B40` | Hover state for sea buttons only |
| Sorrel | `#B0162F` | Hero art field; 6 pm field; ackee pod |
| Hibiscus | `#6E0F2A` | 8 pm field |
| Callaloo | `#1C5E34` | 3 pm field; leaf cut-outs |
| Callaloo deep | `#123F27` | The Bath House (the dark section) |
| Sea-grape | `#7DB86A` | 1 pm field; Sea Grape Suite; duration bars |
| Ackee | `#F7C948` | Primary action (Reserve), 8 am field, reservation band, prices on dark |
| Mango | `#F59E3B` | First-light field; Mango Walk Villa; the sun |
| Cane | `#DCE6A4` | 11 am field; Driftwood Studio; secondary text on dark |
| Paper | `#FFFFFF` | Stays section. No cream anywhere |

Contrast (WCAG 2.2, text on field):

| Pair | Ratio | Use |
|---|---|---|
| Sea on white | 11.26 | Body text, stays |
| White on sea | 11.26 | Header, hero, footer |
| Sea on ackee | 7.18 | Buttons, reservation band, 8 am |
| Sea on mango | 5.27 | First light, Mango Walk panel |
| Sea on cane | 8.52 | 11 am, Driftwood panel |
| Sea on sea-grape | 4.79 | 1 pm, Sea Grape panel (AA body) |
| White on callaloo | 7.78 | 3 pm |
| White on sorrel | 7.00 | 6 pm |
| White on hibiscus | 11.90 | 8 pm |
| White on callaloo deep | 11.89 | Bath House body |
| Ackee on callaloo deep | 7.59 | Bath House headings, prices |
| Cane on callaloo deep | 9.00 | Bath House subline, durations |
| `#E7EDD2` on callaloo deep | 9.88 | Treatment descriptions |
| Cane on sea | 8.52 | Hero place line |
| `#D8E6EC` on sea | 8.82 | Footer secondary text |
| Ackee on sorrel | 4.46 | Decorative cut-out only, never text |

Rule: a field is either light (ink = sea) or dark (ink = white). Nothing else is used as a text colour except ackee and
cane on the two darkest fields.

## Type

One family: **Bricolage Grotesque** (SIL OFL 1.1, variable: wght 200-800, wdth 75-100, opsz 12-96), self-hosted.
Its optical-size axis gives a calm text cut at 18px and an ink-trap, poster cut at display sizes; the width axis
gives the market-sign condensed headline. No second face: the contrast comes from width and weight.

| Role | Size | Weight / width | Leading |
|---|---|---|---|
| Hero | clamp(5rem, 1.6rem + 8.4vw, 9.6rem) | 800 / 75% | 0.86 |
| Clock (day section) | clamp(4rem, 1rem + 11vw, 12rem); 4.5rem on phones | 800 / 75% | 0.82 |
| Section title | clamp(2.75rem, 1.6rem + 4.2vw, 5.5rem) | 800 / 75% | 0.9 |
| H3 / prices | clamp(1.5rem, 1.2rem + 1vw, 2rem) | 700-800 / 80-85% | 1.1 |
| Lead | 1.375rem | 400 / 100% | 1.45 |
| Body | 1.125rem | 400 / 100% | 1.55 |
| Small (table heads, legal) | 0.875rem | 600 | 1.5 |

Ratio is roughly a perfect fourth. Sentence case everywhere. No all-caps labels, no eyebrows, no italic accents,
no single highlighted word. Numbers are lining; prices in tables are tabular.

## Spacing and layout

- 8px base: 0.5, 1, 1.5, 2, 3, 4.5, 7rem. Section padding 7rem desktop, 4.5rem phone. Gutter clamp(1.25rem, 4vw, 4rem).
  Max content width 88rem.
- Every section is one flat field running edge to edge. Fields never get gradients, shadows or rounded corners.
  Rounding is reserved for pills (buttons) and the organic clip shapes.
- Left-aligned throughout. Headings sit low-left with the lead paragraph bottom-right on the same baseline band.
- Photos are never plain rectangles in editorial moments: they are cut to a sea-grape leaf, callaloo leaf, mango or
  circle (SVG `clipPath`, objectBoundingBox). In functional moments (the stay panel) they are flat rectangles.
- Photo crops follow the brief: photo-02 is cropped to the plate only (420% zoom, no glasses); photo-04 is used small
  and scaled 1.6x into the glass partitions; photo-03 is never used.
- Cut-paper forms (sea-grape, callaloo, ackee, sorrel, mango, cane) are an SVG symbol sprite. Max three in any one
  view. They mark: the brand (sea-grape), the sun (mango), each stay (its produce), the reservation band (ackee).

## The signature: a day at the Haven

A tablist of eight times (First light, 8 am, 11 am, 1 pm, 3 pm, 6 pm, 8 pm, Night). Choosing a time recolours the
whole section through the produce palette, mango at first light to sea at night, and moves a mango sun (a moon at
night) along a dotted arc. Only facts from the original appear in each slot.

- Keyboard: one tab stop; Left/Right/Up/Down cycle, Home/End jump; Earlier/Later buttons for pointer users.
- Reduced motion: colour and sun position change instantly (all transitions set to 0s).
- No JS: the tabs, dial and buttons stay hidden; all eight times are stacked, each on its own colour field.

## Motion rules

- Only motion that answers a person: field colour cross-fade 0.7s, sun travel 0.8s, tab underline 0.35s,
  button press scale 0.97. Easing cubic-bezier(.2,.7,.2,1).
- No scroll reveals, no fade-up, no hover lifts on content blocks, no autoplay.

## Stays comparison

A real `<table>`: who for, stay, sleeps (dot count), size (bar proportional to m²), price per night. The chosen row
fills with that stay's produce colour and the panel below repeats the same field, so row and detail read as one.
On phones each row becomes a two-line entry with price top-right; the comparison survives. Without JS all four
panels are listed.

## Extending the language

**Booking form (reservation request).** One field per screen-width row, on white, labels above inputs in sea 600.
Inputs: 3rem tall, 2px sea border, no radius, focus ring 3px ackee + sea outline. The "what are you requesting" choice
(stay, package, treatment, table, experience) is a row of large radio tiles, each tile its produce field when
selected (stay = sea-grape, package = mango, treatment = callaloo deep, table = sorrel, experience = ackee). A side
summary panel in the chosen field restates name, dates, guests and price "as shown on the site", ending with the
cancellation rule in full. Errors print in sea on a cane strip under the field, saying what to fix ("Add a departure
date after 14 December"). Primary button is the ackee pill "Send request"; the confirmation page says "Request sent"
on an ackee field with the ackee pod.

**FAQ page.** Sea-blue hero with a short condensed title "Before you arrive". Questions grouped by the time of day
they matter (getting here, arriving, during the day, leaving), each group headed by its clock word in the 4.5rem clock
style and tinted with that slot's field as a 12px band on the left edge. Each question is a native
`<details>`/`<summary>` with a 3rem target and a plus that turns to a minus; answers are the original text verbatim.
Cancellation answer always printed in full. Ends on the ackee reservation band.

## Known gaps

- On phones, choosing a stay row updates the panel below the table without scrolling to it.
- The "Earlier" button is shown disabled at first light (low contrast by design, WCAG-exempt).
- Sea-grape field (4.79:1) is the weakest text pairing; keep text on it at 18px+ regular or bold.
