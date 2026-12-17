# Audit of the original Azure Haven site

Evidence: `reference/original-screens/d-full.png` (1440x9404), `m-full.png` (390x17727), `dlg-*.png`, `account.png`, `reference/original-home.html`, plus the E:/acc-work catalog (read only). Tiles for reading are in `design/shots/audit/` (d0-d5 desktop, m0-m7 mobile). Contrast figures are estimates from screenshots; the rebuild must measure its own tokens.

## 1. Worth keeping

- Name and voice: "Where the Caribbean keeps its own time." Dry, specific copy ("a kitchen that cooks whatever the boats bring in that morning", "Nothing stronger than ginger", "Market at eight, cook at eleven, eat at one").
- Deep sea blue (~#003F5C) as the one strong colour: header CTA, spa band, footer. Works.
- A real hero with the coast photo and the headline on the left, readable on desktop.
- Content that is concrete: six spa treatments with minutes and prices, three experiences with durations, four room types with guests and m2, seven FAQ questions, hours table.
- Packages carry nights, "for two" and a "From" price. The season line ("12 December to 6 January, rates for two, breakfast on the terrace") is the right level of context.
- Four audience tags on rooms (Solo, Couples, Families, Business) map onto the stated audience.
- Per-outlet ratings (Cascade 5.0/214, Sorrel & Sea Moss 4.9/168, Firefly 5.0/143): allowed to stay.
- Ordering inside the spa list (shortest, cheapest to longest) and the hours table (Front desk 24 h, Bath House 8-8, Cascade 6-10:30) are useful.
- A single dialog pattern for "reserve" that names the item, nights/price and what happens next (the idea, not the "sign in" wall).
- Footer sitemap grouping Stay / Wellness / Find us is sensible.

## 2. Ranked problems and the requirement each creates

### P1. The booking route is broken and contradicts itself (usability, critical)
Every "Reserve" and "Book" opens a dialog whose only action is "Sign in to confirm", leading to a generic Base44 login ("Welcome back", Continue with Google, password, "Create one"). Copy elsewhere says "book at reception", "Arrange with the concierge" and "Ask about the programme", and the contact form is a plain message form. There are four different routes and no real request.
Requirements:
- R1.1 One route everywhere: a reservation request flow at `reserve.html`. Every Reserve/Book/Reserve a table link goes there with the item pre-selected (query string, no JS needed to arrive).
- R1.2 No account or password. Ask name, email, phone, what, dates/party size, note; say what happens next ("we reply, nothing is charged online" only if true on the original; otherwise "we reply to confirm").
- R1.3 Remove "book at reception", "arrange with the concierge", "ask about the programme" as alternative routes. A question goes to Contact; a booking goes to Reserve.
- R1.4 `my-stays` exists only as a shell consistent with the original footer link ("My stays"); it must not pretend to hold data. No Google sign-in, no third-party login.
- R1.5 The "Reserve" button is always visible in the header and in a sticky bar on mobile.

### P2. No comparison where the decision is made (hierarchy/usability, critical)
Four packages and four rooms are shown as card rows with different image heights and unequal staggering (rooms row: cards start at different y, see d1.png). Differences that matter (nights, who it is for, what is included, price) are buried in prose; there is no way to compare. Price basis is unclear ($340 couples' massage per person or couple; per night incl. taxes?).
Requirements:
- R2.1 Offers: a comparison table/list with the same rows for each package (nights, for whom, price from, badge, one-line what is included) before any long copy. On mobile it becomes stacked rows, not a table that scrolls sideways.
- R2.2 Stay: the four room types side by side in a spec grid (guests, m2, price per night, who it suits), one shared "what is in every stay" line only if the original supports it.
- R2.3 State price basis exactly as the original does ("for two", "/ night", "from"). Where the original is silent, do not invent; show "$" only. Do not write USD/JMD.
- R2.4 Badges exactly: New Year "Two nights only", Twelve Days "Save 15%", Solstice "Save 20%", Festive "Holiday favourite". Twelve Days always printed with "3 nights".
- R2.5 Equal image heights/crops inside any comparison row.

### P3. Mobile length (17727 px, about 22 screens) (usability, major)
Each card is a full-width tall image plus text, so four packages cost about 4 screens, four rooms about 5, dining three more, reviews and FAQ more. The hero CTAs fit but every section repeats the same big-photo card.
Requirements:
- R3.1 Mobile home <= about 9 screens (~7000 px at 390 wide). Home is a summary plus routes into pages, not the whole site.
- R3.2 Cards become compact rows (small thumbnail left, text right) or horizontal snap rows on mobile; no full-width 390 px tall images repeated more than once per page.
- R3.3 Spa menu, FAQ and policies are lists/accordions with native `<details>`; photos only where they carry meaning.
- R3.4 Page length is set by content: policies and faq long is fine; contact and 404 short.

### P4. Photo mismatch (credibility, major)
- photo-03 (northern pine meadow) is used for "Twelve Days of Haven": wrong country.
- photo-04 (glass office corridor) is the Blue Mahoe House card: looks like an office block, not a private residence. (Brief: boardroom tight crop only.)
- photo-08 (breaking wave) is Firefly Beach Kitchen lunch: not a meal.
- photo-02 shows wine glasses beside the plate for an alcohol-free kitchen.
- photo-09 (timber lodge) is the Festive villa: acceptable, and is also the Mango Walk exterior; do not use it twice on the same page.
- The generated sorrel photo is the best dining image; the hero is not the problem.
Requirements:
- R4.1 Never use photo-03. Twelve Days gets a hand-made SVG/CSS dusk motif (twilight, cocoa) or photo-08 as a dusk texture, not as the card photo of a place.
- R4.2 Cascade uses photo-02 cropped to the plate; no wine glass visible.
- R4.3 Firefly uses photo-05 (beach, thatch umbrella). Blue Mahoe House uses a tight photo-04 crop for the boardroom only, with an SVG/typographic treatment for the rest.
- R4.4 Every image has alt text describing what it actually shows; decorative art is `alt=""`.

### P5. Hierarchy and template tells (visual, major)
- Every section opens with the same tracked all-caps eyebrow over a light serif heading over a grey paragraph (Holiday Season, Accommodation, The Bath House, The Haven, At the table, Before you arrive, Reservations): predictable rhythm, no section feels more important.
- Heading weight is thin and large; body and card headings are small light serif (14-16 px) that read weakly.
- "Reserve" has three or four visual treatments (filled navy header, plain text link on package cards, outlined on rooms, tan "BOOK" text on spa, "RESERVE A TABLE ->" caps on dining).
- The hero stat row ("BEST RATE, BOOKED DIRECT / FREE CANCELLATION TO 7 DAYS / 35 MIN FROM MONTEGO BAY") is small tracked caps on a photo, nearly the weakest element in the hero.
- Four identical card rows (offers, rooms), then three identical cards (dining), repeated.
- The "31 / 12 / 1/2 mile / 35 min" stat strip: stats floating with no job.
Requirements:
- R5.1 Vary section structure on purpose: day timeline, comparison table, menu list, split editorial, full-bleed band. No two adjacent sections share a layout.
- R5.2 One primary action style (filled navy) and one secondary (text-underline) used everywhere; the same label ("Request this stay" or "Reserve", pick one) on every item.
- R5.3 No tracked-caps eyebrow over every heading; use it at most for functional labels (the time of day, a badge).
- R5.4 Body at least 17 px / 1.6; card and menu item titles at least 20 px.
- R5.5 Facts that matter (free cancellation, check-in 3 pm, out 11 am) appear near the action, not as hero decoration.

### P6. Contrast and accessibility (WCAG 2.2 AA)
Estimated failures or risks:
| Item | Observation | Requirement |
|---|---|---|
| Tracked eyebrows and card meta ("2 NIGHTS . FOR TWO", "FROM", "ALL DAY") | ~11 px grey-blue on cream, estimated ~3.5-4:1 | all text >= 4.5:1, small caps text >= 12 px |
| Spa descriptions and "45 MIN" on navy | light blue-grey on #003F5C, minutes at ~11 px | >= 4.5:1, bump size |
| Spa "BOOK" | ~10 px tan on navy, 24 px target missing, six links with the same name | real links with unique accessible names ("Reserve Sea Moss Body Wrap"), >= 24x24 target |
| Hero text over photo | white copy over a photo with bright cloud top-left and sea; stat row over light surf | overlay/scrim sized so every text pixel measures >= 4.5:1; test the actual image |
| Hero secondary button | white 1 px outline on photo | >= 3:1 boundary, visible on every crop |
| Light serif headings (Cormorant-like, weight 300-400) | thin strokes reduce legibility; testimonial italics 15 px | no thin weights under 28 px; italic only for quotes if any |
| FAQ accordions | chevron only, 69 px rows fine but the cue is small; answers hidden in a JS bundle | native `<details>`, answers in HTML and readable with JS off |
| Booking dialog | modal with no clear focus return observed | any modal must trap focus, close on Esc, return focus; prefer a page |
| "Edit with Base44" badge | covers lower right on every shot | not reproduced |
| Hours "empty box" (d5.png): a white 210 px bordered block under the hours table | blank/failed content | nothing empty; remove |
| Icons-only chevrons/clock | decorative but unlabeled | `aria-hidden` or labelled |
| Structure | landmarks/skip link unverifiable from raw HTML; sticky header | skip link, one h1 per page, landmarks, `:focus-visible` ring >= 3:1 |
| Motion | none significant | respect `prefers-reduced-motion` |

### P7. Copy (accuracy, major)
Errors and unsupported claims to fix (all per BRIEF):
- "12 spa rituals" -> six treatments in six treatment rooms; never print 12.
- "1 guests" -> "1 guest".
- Remove "Five-star dining", "Best rate, booked direct", "Verified after departure", and the combined "5.0 from 525 guest reviews" (525 is a sum of three restaurant counts). Per-outlet ratings may stay.
- Three unattributed-seeming testimonials with first name and city are fabricated-looking "guest feedback"; "A guest from Kingston, February" quote on The Haven. Keep only if the BRIEF source supports them; otherwise omit. The brief forbids adding quotes; these are on the original so they may stay, but drop the "verified" framing and do not use them as proof of rating.
- Cancellation incomplete in hero and policy link: always say "free up to seven days before arrival; inside seven days the first night is retained."
- "Twelve Days of Haven" is 3 nights: always show the nights beside the name.
- "Thirty-one suites" and "31" mixed; "four room types" do not obviously cover 31 units, so say "31 suites and villas" and show four types without unit counts.
- "Concierge awake at the bottom of every page" refers to the chat widget; there is no chat in the rebuild. Replace with front desk open 24 hours, phone and email.
- Airport transfer: "Add a transfer when you book" with no step to add one. Rebuild: the reservation form has a transfer line (a request, no price).
- Contradictory hours: Firefly "lunch" and Sorrel "all day" have no hours; do not invent any.
- "Cancellation policy" footer link opens one FAQ, "Accessibility" links to Contact. Give them a real policies page and no accessibility link until a statement exists (policies page may hold a short honest statement of intent only if the brief allows; otherwise omit the link).
- Prices exactly as printed, bare "$".

## 3. Proposed information architecture

Principle: the day at the Haven is the spine of the home page; every other page answers one job and ends in the same reserve action.

Global header: Azure Haven wordmark; Offers, Stay, Spa, Dining, Experiences, The Haven, FAQ, Contact; "Reserve" button (always). On mobile: wordmark, Reserve, menu button; menu is a full list, nav items >= 44 px. Footer: sitemap, address, phone, email, hours snapshot, Policies, My stays, copyright. No "Sign in".

| Page | Job | Sections in order |
|---|---|---|
| index | Make the Haven feel real in one scroll; route to the right page | (1) Hero: headline, one-sentence promise, primary Reserve + See holiday offers, photo-01. (2) "A day at the Haven": the timeline, first light 8 am 11 am 1 pm 3 pm 6 pm 8 pm night, each row linking to its page (the signature section). (3) Holiday season strip: four packages as compact comparison with badges, link to offers. (4) Where you sleep: four types, one line each, link to stay. (5) Spa + dining + experiences: three-way split, photos 07/02/05. (6) The key facts band: free cancellation (full wording), check-in 3 pm / out 11 am, front desk 24 h, 35 min from Montego Bay. (7) Closing reserve call. About 7-9 mobile screens. |
| offers | Compare the four holiday packages and request one | (1) Heading + season dates + "for two unless stated; breakfast on the terrace". (2) Comparison (rows: nights, for, from, saving badge, what is included from original copy). (3) One short detail block per package (short copy, photo only where right; Twelve Days gets SVG art). (4) Cancellation sentence. (5) Reserve CTA with package prefilled. |
| stay | Choose the right room type | (1) Heading, 31 suites and villas, four shapes. (2) Spec comparison grid (guests, m2, $ per night, suits). (3) A block per type: photo 11 Driftwood, photo-10 Sea Grape, photo-12 Mango Walk (and photo-09 only if not used elsewhere on the page), Blue Mahoe tight photo-04 + SVG. Original description verbatim-tightened. (4) Check-in 3 pm / out 11 am, early/late request line from the FAQ. (5) Reserve CTA. |
| spa | Choose a treatment; know the hours | (1) Bath House intro (six treatment rooms, soaking pool, sea moss/coffee/cedar/salt) with photo-07. (2) Six treatments list: name, minutes, price, one-line description, Reserve link each. (3) Hours 8 am-8 pm; day guests welcome by appointment (FAQ-03 wording). (4) Reserve CTA. Short page. |
| dining | Choose a table; know it is alcohol-free and plant-forward | (1) Intro: plant-forward, alcohol-free, island-grown. (2) Three outlets: Sorrel & Sea Moss (all day, from $45, 4.9/168), The Cascade (evening, 6 pm-10:30 pm, from $145, 5.0/214), Firefly Beach Kitchen (lunch, from $85, 5.0/143). Photos generated-13, 02 cropped, 05. (3) Reserve a table CTA. No combined rating. |
| experiences | Choose an activity | (1) Intro. (2) Three: Blue Hole & Falls (half day, $165), Sunrise Catamaran (3 hours, $145), Yard Cooking Class (4 hours, $110, market 8, cook 11, eat 1, Chef Orville). Photos 08, 05, generated-13. (3) Reserve CTA. Short page; also feeds the day timeline. |
| haven | Who we are, the place | (1) Story: family house, coast too rocky for the crowds, still family-run, 31 suites, spa in the old cistern, kitchen buying from whichever boat is first. Photo-06. (2) Facts in a plain list, not a stat strip (31 suites and villas, half a mile of quiet coast, 35 min from Montego Bay). (3) The guest quote, if kept. (4) Link to stay/spa/dining. Short. |
| faq | Answer the practical question fast | (1) Heading + jump links. (2) Eight native `<details>` (check-in/out, transfers, non-guest spa, children, cancellation, events, Wi-Fi, packing) with full answers from the source. (3) "Still unsure" contact line. |
| contact | Reach a person, find the place | (1) Address, phone, email, events email. (2) Hours table (front desk, Bath House, Cascade). (3) Simple message form (name, email, message), mailto-based, labelled "for questions; to book use Reserve". (4) No empty map box. Short. |
| reserve | The one booking route: send a reservation request | (1) What you are requesting (prefilled from the link: stay, package, treatment, table, experience). (2) Form: name, email, phone, dates / party size, transfer yes/no, note. (3) What happens next and the full cancellation wording. (4) Alternative: call/email. Works with JS off (mailto/form summary page); JS enhances. |
| my-stays | Honest placeholder for the original's footer link | Short page: no account system exists; to change or check a request, contact the front desk; link to contact and reserve. |
| policies | One place for cancellation and the stated rules | (1) Cancellation in full (free up to seven days before arrival; inside seven days first night retained). (2) Check-in/out times. (3) Children (Little Turtle, family villas sleep up to five). (4) Currency note: prices shown with "$" as published. Only what the original states. |
| 404 | Recover quickly | Short line in the brand voice, Home, Reserve, Contact links; keep the day idea ("Nothing is kept at this address"-style, no invented facts). |

## 4. Cross-cutting requirements for the rebuild
- Same Reserve link text, style and destination on every page; reserve preselects via `reserve.html?item=...`.
- Every price printed as the original "$" figure; nothing added to or removed from the fact set.
- Hours and times in the day timeline must come from the original only (8 am, 11 am, 1 pm, 3 pm, 6 pm-10:30 pm, 8 pm, 24 h); no times invented for Firefly lunch, sunrise departures or Little Turtle.
- Mobile first: no horizontal scroll 360-1920 px; targets >= 24 px (aim 44); text >= 16 px.
- Test contrast numerically on final tokens; scrim the hero by measurement, not by eye.
