# Home (index): art direction

Source module: `src/pages/index.mjs`. Order: hero, a day at the Haven, the four stays, holiday season, the Bath House, the table, one guest voice, getting here, closing request.

## What the eye meets
1. **First:** the headline over photo-01 (pastel sunrise, turquoise shore). One primary button, "Request a reservation"; the two secondary links sit quieter. The full cancellation sentence and "About 90 minutes from Montego Bay" sit under the buttons as plain small text, not tracked caps on the photo. Scrim measured so every text pixel is at least 4.5:1.
2. **Second:** the day. Eight times down the page in one strong column (time large, deep sea blue; title; one line; one link). This is the signature: it should feel like reading a tide table, not a card grid. On desktop the times can sit in a left rail with the text to the right; a sticky first-light-to-night colour shift (dawn pastel to deep blue) behind the list is welcome if it respects reduced motion and contrast. No photos inside the timeline: the hero already shows first light, and eight thumbnails would double the mobile length.
3. **Third:** the stays table. A real `<table>`, smallest to largest, the rate column right-aligned with tabular figures. On phones each row stacks into a two-line block (name and rate on line one; suits, sleeps, size on line two) with the button underneath. No photos here; the stay page has them.

## Then, with varied rhythm (no two neighbours share a layout)
- **Holiday season:** typographic, no photos. Four entries as a ledger: name with nights, badge as a small functional label, who it is for, "From" price. Two by two on desktop, a plain stacked list on phone. Must not become four identical image cards.
- **Bath House:** the one full-bleed band in deep sea blue, `treatment` crop (photo-07) on one side, text and the two facts (hours, six treatments) on the other. On phone the photo is a short landscape strip above the text, not a tall square.
- **The table:** split editorial, `verandah` (generated-13, sorrel and sea moss) smaller and offset; the three kitchens as a short list with meal and hours. Chosen over `cascade-plate` because it carries "nothing stronger than ginger" without any risk of a wine glass.
- **Guest voice:** one quote, large, generous white space, no stars, no rating, no "verified".
- **Getting here:** the western Jamaica map (`jamaica-west.svg`) beside the arrival facts in a `<dl>`. On phone the map goes first at full width, the facts below.
- **Closing:** short, centred, one button and one policy link.

## Left out on purpose (and why)
- **Experiences** as a section: the timeline already links to the catamaran and the cooking class at their real times; a third card row would repeat them.
- **The Haven story and the stat strip:** they belong on `haven.html`; the 31 suites and 90 minutes are already said in the hero copy.
- **Per-outlet ratings and dining prices:** detail for the dining page; the home sells the kitchen, not the menu.
- **The six treatments in full:** the section names the shortest and longest only.
- **FAQ:** the practical facts guests ask first (check-in, check-out, transfer, front desk) are in Getting here.
- **Two of the three testimonials and the Kingston quote:** one voice reads as a person; three in a row read as a widget.
- **Package and stay photos:** keeps the phone page near the audit's nine-screen target.

## Notes for the skin
- `visually-hidden` is used for the unique part of repeated button names ("Request this stay: Sea Grape Suite") and for the guest-voice heading. It must be defined in the base CSS.
- Button classes: `button--primary` (filled deep sea blue) and `button--secondary`; text links use `link`. One style per role, everywhere.
- Prices are `<data value>` inside the text; use tabular numerals.
