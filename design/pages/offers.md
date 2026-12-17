# offers: art direction

**First, the title and the season line.** "Four ways to spend December on the coast", then the dates (12 December to 6 January) and the currency notice, set quietly. No hero photo; the comparison is the hero.

**Second, the comparison table.** One row per package, same columns: Package (with nights in the name), Nights, For, What is in it, From, Note (badge). Price is the loudest cell in each row; the badge reads as a small label, not a banner. Row headers are links down to the detail. Desktop: full-width table, price column right-aligned and tabular figures so the four prices line up. Phone: the table stacks into one block per package using each cell's `data-label` (no sideways scroll); name and price sit at the top of each block.

**Third, each package in full.** Four articles, deliberately not a row of identical cards: alternate photo left and right on desktop, one package per full row, text column carrying description, a four-item fact list, the full cancellation sentence, and the one primary button. On phone: photo above text, same equal crop (3:2) for all four.

**Photos** (from data): New Year photo-05 (beach, sailboat, umbrella); Twelve Days photo-10 (bed, doors; room, not a place name, so give it a calm crop and consider a dusk SVG wash instead as the audit suggests); Solstice photo-06 (infinity pool); Festive photo-09 (lodge at dusk). Never photo-03.

**Last,** a short plain closing block: breakfast on the terrace, cancellation in full, link to the policy. No second call-to-action row.

**Must not become:** four equal rounded cards with a price and a button; a tracked all-caps eyebrow over each heading; fade-ups on every article.

Hooks: `.offers__table`, `.offers__badge`, `.package`, `.package__figure`, `.package__facts`, `.visually-hidden` (needed in the design CSS).
