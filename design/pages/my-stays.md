# my-stays: art direction

**Job.** Show what this browser holds, honestly. No account, no hotel-side record. The page is a ledger, not a dashboard.

**First, second, third.**
1. The title and one plain sentence: kept in this browser, nothing sent to the hotel, front desk phone and email.
2. The next stay. Upcoming comes first, soonest at the top, so the thing the guest probably came to check is on screen without scrolling.
3. Actions on each record: Print request, then Withdraw request, kept apart so the destructive one is not the nearest thumb target.

**Photo.** None. A guest looking up a reference wants information; a photo would only push the list down. If the design wave wants atmosphere, one narrow band of photo-08 (sea texture) or a drawn horizon line above the title is enough.

**Desktop.** One reading column about 46rem wide, left aligned, with a wide margin to the right. Each record is a ruled block, not a card: title and reference line, then a two-column label/value list (labels in a narrow column), actions on a baseline below. Past records follow the Upcoming group, quieter in weight.

**Phone.** Same column; label/value list stacks to label over value; buttons full width, at least 44px tall, Print above Withdraw.

**States.** Empty: a short sentence and five routes (packages, suites, spa, dining, experiences) as a plain list, then one primary Request a reservation link. Storage unavailable: a calm notice with phone and email; no form. Both live in the markup and are revealed by script; JS off shows only the noscript line.

**Print.** The script hides everything except the chosen record for the print, then restores it. A design pass should add an `@media print` rule: black on white, no header or footer, reference printed large at the top.

**Must not become.** A stack of identical rounded cards with a status chip, a progress tracker, or a fake "booking confirmed" look. Requests are requests: the word Confirmed never appears here.
