# LOUVRE: design notes

The material is the jalousie: horizontal slats in a painted frame, the light they let through and the
shadow they throw on a lime-washed wall. Precise, cool, tropical-modernist. Every structural device on
the page is a slat: windows of 3D-rotated slats over photographs, raked slat-shadows on walls, and
striped bars whose segments carry real quantities (guests, m², 15-minute units).

Files: `index.html`, `louvre.css`, `louvre.js`, `fonts/` (woff2 + `OFL.txt`).

## Palette

| Token | Hex | Role | Contrast |
|---|---|---|---|
| wash | `#EFF2F0` | page wall (cool lime-wash, not cream) | base |
| paper | `#F8FAF9` | lit wall: the day section | base |
| sea | `#003F5C` | brand; headings, buttons, footer | 9.99:1 on wash; white on sea 11.26:1 |
| ink | `#14313E` | body text | 12.11:1 on wash |
| ink-2 | `#47606A` | secondary text | 5.92:1 on wash, 6.36:1 on paper |
| slat / slat-lo | `#D3DDDA` / `#A9BAB8` | shutter paint (decoration only) | n/a |
| sun | `#EBB44A` | raked sun: fills, bars, focus on dark; never text on light | 8.33:1 on night; 5.98:1 on sea; night text on sun 8.33:1 |
| night | `#072636` | Bath House; the day section at Night | text `#E8EFEE` 13.45:1; mist `#B8CDD1` 9.47:1 |
| footer secondary | `#C4D6DD` on sea | small text in footer | 7.51:1 |
| hover | `#00547A` | button hover | white 8.24:1 |

Lines: `rgba(0,63,92,.16)` on light, `rgba(255,255,255,.14–.16)` on dark. Focus: 3px sea outline (sun on dark).

## Type

Sofia Sans (variable, 1–1000) and Sofia Sans Extra Condensed (variable). SIL OFL 1.1, self-hosted woff2, licence in `fonts/OFL.txt`.
One superfamily, two widths: the extra-condensed cut is tall and slatted, so display type reads as louvres;
the normal width carries reading text. No italics, no all-caps, no eyebrows.

| Role | Face | Size / line-height | Weight |
|---|---|---|---|
| Display (hero) | XC | clamp(60px, 9.2vw, 148px) / .88 | 300 |
| H2 | XC | clamp(46px, 6vw, 92px) / .92 | 300 |
| Clock face (hour panel) | XC | clamp(64px, 7vw, 112px) / .85 | 300 |
| Names, prices (stays, treatments) | XC | 26–42px / 1–1.05 | 400–500 |
| Lede | Sofia Sans | 18–21px / 1.55 | 400 |
| Body | Sofia Sans | 17px / 1.6 (16.5px under 560px) | 400 |
| Item names | Sofia Sans | 18px | 650 |
| Labels, meta | Sofia Sans | 14–15px | 500 |

Numbers in tables use tabular figures. Measure is held under ~34em.

## Spacing and layout

- Container 1360px max, gutter clamp(20px, 4vw, 64px). Section padding clamp(72px, 9vw, 140px).
- Base rhythm 4px; common steps 12, 16, 20, 24, 32, 48, 56.
- Left-aligned everything; ragged right. Two-column heads: heading left, short explanation right, bottom-aligned.
- Radius: 2px on buttons only. No cards, no drop shadows except the slat's own shading.
- Photographs only appear inside a "window" (frame + stiles + slats) or a framed crop with slat shadow. Never full-bleed behind text.
- Comparison is a ledger, not cards: one row per stay with the same columns (made for, sleeps, size, per night); quantities are drawn
  as slat bars so differences read before the numbers. A row opens like a slat to show the photo and description.
- Crops: The Cascade uses photo-02 at scale 3.1 centred on the plate (no glassware visible); Blue Mahoe uses photo-04 scaled 1.5;
  photo-03 is unused.

## Motion

- One orchestrated moment: on load the hero shutters swing from closed (2°) to open (64°), 1.4s, cubic-bezier(.2,.7,.2,1), slats staggered 0–80ms.
- The signature: "A day at the Haven". Eight hours (First light to Night) in a vertical tablist (horizontal on mobile).
  Each hour sets the slat angle (open at dawn and dusk, narrow at 1 pm, shut at Night), swaps the photo (700ms crossfade),
  and rotates the raked shadow on the wall. At Night the whole section turns night blue and the slats close.
  Arrow keys, Home and End move between hours; each panel is focusable.
- Everything else moves only in answer to an action (row open 700ms, nav underline 250ms, button colour 200ms).
- Reduced motion: all durations collapse to ~0; the hero arrives open; hours still change state instantly. Nothing scroll-linked.
- JS off: all eight hours are shown as a list, all stay rows are open, the nav is visible.

## Extending the language

**Booking form (reservation request).** A single column on the wash, at ledger width. Each field is a row like a stay row:
label left in Sofia Sans 500, input right, separated by 1px sea rules; no boxed inputs, a 1.5px sea underline that thickens to 3px on focus.
What is being requested (stay, package, treatment, table, experience) is a segmented choice of slats; picking one opens the relevant
fields beneath it like a row opening. Dates sit in one row with nights counted as slat segments. The cancellation rule is printed
in full directly above the submit button ("Send reservation request"). Errors appear inline under the field in ink on a sun-tinted
rule, saying what to fix. Confirmation page: the shutters of a small window open once.

**FAQ page.** The questions are a ledger: each question is a row button in XC 30–34px; opening it drops the answer beneath like
a slat, one at a time or several. Group by the guest's moment in the day (before you travel, arriving, during the stay, leaving),
reusing the hour vocabulary. The contact block ("Write or call") closes the page on the sea footer. No accordion chevrons;
the slat glyph (stacked lines that compress when open) is the open/closed indicator, as in the stays ledger.
