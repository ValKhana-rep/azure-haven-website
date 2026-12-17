# Stay: art direction

Meet first: the headline "Rooms and suites for the way you travel" and one line naming the four kinds of guest. Second: the
comparison table, high on the page, so a reader picks a row in seconds. Third: the four stay sections, each with its own
character. Last: arrival facts (check-in 3:00 pm, check-out 11:00 am, 24-hour desk, transfer, cancellation in full) and a
closing request link.

Comparison (`.stay-compare__table`): a real table, row header = stay name linking to its section. Columns: Best for, Sleeps,
Size, Per night (US$). Rows ordered by size, which also reads solo, couple, family, team. Set numbers in tabular figures,
right-aligned. No photos in the table. Under 40rem wide, stack each row as a block with labels from `data-label`
(`td::before { content: attr(data-label) }`), hide `thead`; never scroll sideways. Price notice sits directly under it.

The four sections (`.stay--<id>`): same internal order (who for, name, lede, description, facts, "In the ...", button) but
four different compositions, so they never read as a card row:
- Driftwood Studio, photo-11 (sofa, desk by the window): small, narrow image, generous white space. The quiet one.
- Sea Grape Suite, photo-10 (white bed, sun through doors): widest image on the page, full bleed on phone. Light, open.
- Mango Walk Villa, photo-12 (timber room, garden): image and text side by side on a warm tinted band.
- Blue Mahoe House, `boardroom` crop of photo-04 only, never the full glass building: small tight image set into a
  deep sea blue (#003F5C) panel with the facts given typographic weight; the work note and events email live here.
Desktop: alternate media left and right around a 7/5 split. Phone: image first at 4:3, then text; button full width, 44px.

The facts `dl` reads as three label/value pairs on one line on desktop (Sleeps, Size, Price), wrapping on phone. The price is
the largest value. Amenities are a plain short list, not icon tiles.

Must not become: four identical image-over-text cards in a grid, or a row of amenity icons. No fade-up on each section.
Arrival block is a plain definition list on a light band, not cards.
