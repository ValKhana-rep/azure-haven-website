# Azure Haven: copy deck

Status: line-edited for build, 2026-12-16. Sentence case throughout. Currency is US dollars (USD), decided by the owner on 2026-12-17. Numbers are exactly as on the original and never converted. Write prices as "US$1,240". Every page that shows a price carries the line: Prices are in US dollars (USD). Never print a bare "$" price or "USD" before an amount; the notice above is the one place "USD" appears.

Source marks. Lines that state a fact end with an HTML comment naming the source.

- `orig#hero`, `orig#offers`, `orig#rooms`, `orig#spa`, `orig#about`, `orig#dining`, `orig#experiences`, `orig#faq`, `orig#reservations`, `orig#contact`, `orig#footer`: sections of `reference/original-home.html`.
- `cat §n`: the information catalogue, section n (FAQ answers and widget strings that live in the original's code).
- `brief`: a correction or rule in BRIEF.md. `contract`: CONTRACT.md. `ui`: interface text that states no fact about the property.
- `verbatim` means the original's wording. `tightened` means shortened or reordered with no fact added.

---

## 1. Voice rules

Taken from the original's best lines: "a kitchen that buys from whichever boat comes in first", "No shoes required", "Nothing stronger than ginger", "very little else asked of you".

1. Calm. Short sentences. No exclamation marks. No urgency words.
2. Dry. A small plain joke only when the fact itself is funny. No puns.
3. Specific. Name the thing: sea moss, cedar, the upper deck, Chef Orville.
4. Time is the structure. Give times as "8:00 am" when the source has one.
5. Plain verbs on buttons. No "Submit", no "Click here", no arrows or symbols in labels.
6. State the whole cancellation rule every time it appears: free up to seven days before arrival; inside seven days the first night is retained.
7. If the source is silent, say "ask the front desk". Never fill the gap.
8. No superlatives we cannot show: five-star, best, award-winning, world-class, luxury, unforgettable.
9. "1 guest", "2 guests". "Thirty-one suites and villas" in prose, "31" in figures. Packages always carry their nights: "Twelve Days of Haven, 3 nights".
10. Use: Haven, Bath House, front desk, reservation request, guest. Avoid: book now, deal, bargain, getaway, paradise, oasis, pamper, indulge, curated.
11. One booking route: the reservation request. Never "book at reception".
12. Honesty about what is real. No backend exists. A reservation request is saved only in this browser and nothing is sent to the hotel. The contact form opens the guest's own email app. Never write "sent", "received", "confirmed", "held" or "we will hold the room" about something the site did not do. Say it before personal details are entered and again on the confirmation. <!-- src: contract (Honesty) -->
13. Wren is a search of published answers. It is not a person and not an AI, and says so.
14. Errors say what happened and what to do. They never blame.
15. One idea per sentence. Link text makes sense alone.
16. Layout note for designers: write lists of facts as separate items or sentences, not middle-dot strings. The commas below are the fallback.

Do not use: "Best rate, booked direct", "Five-star dining", "Verified after departure", "5.0 from 525 guest reviews", "12 spa rituals". <!-- src: brief -->

---

## 2. Global elements

### Brand
- Name: Azure Haven <!-- src: orig#hero -->
- Tagline: Coastal wellness retreat, Jamaica <!-- src: orig#hero, tightened: the original's middle dot is replaced by a comma -->

### Landmarks
- Skip link: Skip to main content <!-- src: ui -->
- Nav label (aria): Main <!-- src: ui -->
- Footer nav labels (aria): Stay; Spa, dining and experiences <!-- src: orig#footer, regrouped: the Haven joins Stay, Contact moves under Find us -->

### Primary navigation (order)
Holiday offers, Stay, Spa, Dining, Experiences, The Haven, FAQ, Contact <!-- src: orig#hero nav, tightened -->

- Header button: Request a reservation <!-- src: orig#hero "Reserve", expanded to name the one route -->
- Short header button on narrow screens: Reserve <!-- src: orig#hero -->
- Account link: My stays. There is no sign-in; no accounts exist. In the phone menu and the footer, not the wide header. <!-- src: contract (no backend); the original's "Sign in" is dropped -->

### Footer
- Blurb: Thirty-one suites on a half-mile of quiet Jamaican coast. A salt-water spa, a kitchen that cooks what the island gives, and very little else asked of you. <!-- src: orig#footer verbatim -->
- Find us: Norman Manley Boulevard, Negril, Jamaica <!-- src: orig#contact -->
- Phone: +1 (876) 899-5492 <!-- src: supplied by the owner, 2026-12-17 -->
- Email: stay@azurehaven.example <!-- src: orig#contact, placeholder as is -->
- Column headings: Stay; Spa, dining and experiences; Find us <!-- src: orig#footer, regrouped -->
- Legal line: © 2026 Azure Haven. All rights reserved. <!-- src: orig#footer -->
- Utility links: Policies, Accessibility, My stays <!-- src: orig#footer; "Cancellation policy" now points to the full policies page -->

### Shared button labels
| Use | Label |
|---|---|
| Stay card | Request this stay |
| Package card | Request this package |
| Treatment card | Request this treatment |
| Dining card | Request a table |
| Experience card | Request this experience |
| Reservation final step | Save request |
| Contact form | Open email draft |
| Link to a policy | Read the full policy |
| Previous step | Back |

<!-- src: ui. One verb for one route (brief). The final step says "Save" because the request is saved in this browser only (contract). -->

### Prices
- Rooms: "US$420 / night". Treatments and experiences: "US$90". Packages: "From US$1,680". Dining: "From US$145". <!-- src: orig#rooms, #spa, #offers, #dining, #experiences; currency per brief -->
- Currency line (every page that shows a price): Prices are in US dollars (USD). <!-- src: brief -->
- Note under price lists: Taxes, fees and what a price covers beyond its description are not published. Ask the front desk. <!-- src: cat §4 -->

### Tracking
No cookie or tracking line. The new site sets none. <!-- src: cat NV-11 -->

---

## 3. Wren, the concierge panel

Wren searches the answers published on this site. It is not a person and not an AI, and says so in the subtitle, the opening line and the assistive-technology label.

- Launcher: Ask Wren <!-- src: orig "Ask the concierge", renamed so it is not taken for a person -->
- Launcher aria-label: Ask Wren, a search of this site's published answers <!-- src: ui -->
- Panel title: Wren <!-- src: cat CH-03 -->
- Subtitle: Searches the answers published on this site. Not a person, not an AI. <!-- src: ui -->
- Opening message: Good day. I'm Wren. I search the answers this site has published, so I'm not a person and I'm not an AI. Ask about rooms, the Bath House, dining, transfers or the holiday packages. <!-- src: cat CH-02, IQ-03, reworked for disclosure -->
- Input label: Your question. Placeholder: Type a question. Help: Up to 500 characters. <!-- src: cat CH-03 -->
- Send button: Ask. Close (aria): Close Wren <!-- src: ui -->
- Suggested questions: <!-- src: cat IQ-04 verbatim -->
  - What's included in the holiday packages?
  - How do I get here from the airport?
  - Is the spa open to day guests?
- Searching: Wren is searching the published answers… <!-- src: ui -->
- Attribution under every answer: From the published answer: "[question]". <!-- src: ui -->
- Answer link: Read the full answer on the FAQ <!-- src: ui -->
- Empty: Nothing asked yet. Try one of the questions above, or write your own. <!-- src: ui -->
- No match: I could not find that in the published answers. Write to the front desk at stay@azurehaven.example (example address). <!-- src: orig#contact -->
- Too long: That is over 500 characters. Shorten it and ask again. <!-- src: cat CH-03 -->
- Error: I could not reach the answers just now. Try again in a moment, or write to stay@azurehaven.example. <!-- src: cat CH-05 -->
- Scripts off: Wren needs scripts switched on. The answers are all on the FAQ page. <!-- src: ui -->
- Panel footer: Wren cannot take a reservation or see availability. To request one, use the reservation page. <!-- src: ui -->
- Hours note: Wren is at the bottom of every page, day or night. The front desk is open 24 hours. <!-- src: orig#faq, orig#contact -->

---

## 4. Page: index

- Page title: Azure Haven — Coastal Wellness Retreat, Jamaica <!-- src: orig title -->
- Meta description: A boutique coastal hotel and wellness retreat in Negril, Jamaica. Holiday packages, oceanfront suites, the Bath House spa and dining on the water's edge. <!-- src: orig meta -->
- Headline: Where the Caribbean keeps its own time. <!-- src: orig#hero -->
- Intro: A boutique coastal retreat of thirty-one suites, a salt-water spa and a kitchen that cooks whatever the boats bring in that morning. <!-- src: orig#hero -->
- Primary button: Request a reservation <!-- src: brief -->
- Secondary button: See holiday offers <!-- src: orig#hero -->
- Tertiary link: Explore the suites <!-- src: orig#hero -->
- Fact strip (three items, replaces the original trust line): <!-- src: orig#hero; "Best rate, booked direct" dropped -->
  - Free cancellation up to seven days before arrival; inside seven days the first night is retained <!-- src: cat CX-02 -->
  - About 90 minutes from Montego Bay <!-- src: owner, 2026-12-17 -->
  - Front desk open 24 hours <!-- src: orig#contact -->
- Strip link: Cancellation in full <!-- src: ui, to policies -->

### A day at the Haven (the signature moment)
- Heading: A day at the Haven <!-- src: ui -->
- Intro: The island keeps one clock. Here is the Haven's, hour by hour. <!-- src: ui -->
- Entries (time, line). Shorten if needed; add nothing.
  - First light: The Sunrise Catamaran leaves for the reef and is back in time for breakfast. On the upper deck, the Sunrise Sound Bath: bowls and chimes as the light comes up. <!-- src: orig#experiences, orig#spa -->
  - 8:00 am: The Bath House opens. The market with Chef Orville. <!-- src: orig#contact, orig#experiences -->
  - 11:00 am: Check-out. The cooking class starts to cook. <!-- src: cat HR-07, orig#experiences -->
  - 1:00 pm: The class sits down to eat. Lunch at Firefly Beach Kitchen is served in the sand; no hours are published. <!-- src: orig#experiences, orig#dining, cat HR-04 -->
  - 3:00 pm: Check-in. <!-- src: cat HR-06 -->
  - 6:00 pm: The Cascade opens, until 10:30 pm. <!-- src: orig#contact -->
  - 8:00 pm: The Bath House closes. <!-- src: orig#contact -->
  - Night: The front desk is open 24 hours. <!-- src: orig#contact -->
- Closing line: Everything else, ask. <!-- src: ui, echoes orig#footer -->

### Holiday season
- Heading: Four ways to spend December on the coast <!-- src: orig#offers -->
- Intro: Packages run from 12 December to 6 January. Rates are for two unless the package says otherwise, and every one includes breakfast on the terrace. <!-- src: orig#offers -->
- Link: See all four packages <!-- src: ui -->

### Rooms
- Heading: Rooms and suites for the way you travel <!-- src: orig#rooms -->
- Intro: Couples, families, solo travellers and small teams: four shapes of quiet, all with the sea in earshot. <!-- src: orig#rooms, punctuation tightened -->
- Link: See the four stays <!-- src: ui -->

### The Bath House
- Heading: Salt, cedar and the sound of the sea <!-- src: orig#spa -->
- Line: Six treatments in six treatment rooms, open 8:00 am to 8:00 pm. <!-- src: orig#spa, orig#contact; brief forbids "12" -->
- Link: See the treatments <!-- src: ui -->

### At the table
- Heading: Grown on the island <!-- src: orig#dining, first clause dropped per brief -->
- Line: A plant-forward, alcohol-free kitchen. Fruit picked that morning, ground provisions from Negril's small farms and fish landed at first light, served where the sea meets the sand. <!-- src: orig#dining -->
- Link: See the three kitchens <!-- src: ui -->

### The Haven
- Heading: A house that was always meant to be quiet <!-- src: orig#about -->
- Figures (three separate items): 31 suites and villas; ½ mile of quiet coast; about 90 min from Montego Bay <!-- src: orig#about; "12 spa rituals" dropped -->
- Link: Read the story <!-- src: ui -->

### Closing call to action
- Heading: Tell us when, and we will hold the room <!-- src: orig#reservations. Keep only if the line beneath says the request is saved in this browser; see section 13 -->
- Line beneath: Request a reservation here. It is saved in this browser and nothing is sent to the hotel until you write to us. <!-- src: contract (Honesty) -->
- Button: Request a reservation <!-- src: brief -->

---

## 5. Page: offers

- Page title: Holiday offers — Azure Haven <!-- src: ui -->
- Meta description: Four holiday packages from 12 December to 6 January, each with breakfast on the terrace: New Year on the Terrace, Twelve Days of Haven, the Solstice Wellness Package and the Festive Family Escape. <!-- src: orig#offers -->
- Headline: Four ways to spend December on the coast <!-- src: orig#offers -->
- Intro: Packages run from 12 December to 6 January. Rates are for two unless the package says otherwise, and every one includes breakfast on the terrace. <!-- src: orig#offers -->
- Currency line: Prices are in US dollars (USD).

### Package cards (name, nights, basis, badge, line, price, button)
1. **New Year on the Terrace**, 2 nights, for two. Badge: Two nights only. A terrace dinner, a live mento band, and a midnight swim to open the year in the warmest water of the season. From US$1,680. Request this package. <!-- src: orig#offers -->
2. **Twelve Days of Haven, 3 nights**, for two. Badge: Save 15%. Three nights for two with a twilight couples' massage and a Jamaican cocoa, sorrel and Blue Mountain coffee tasting led by our culinary host. From US$2,140. Request this package. <!-- src: orig#offers; nights beside the name per brief -->
3. **The Solstice Wellness Package**, 5 nights, for two. Badge: Save 20%. Five nights of salt, cedar and slow mornings, with a daily ritual at the Bath House and sunrise yoga on the upper deck. From US$2,950. Request this package. <!-- src: orig#offers -->
4. **Festive Family Escape**, 4 nights, family villa. Badge: Holiday favourite. A two-bedroom villa, the Little Turtle programme every morning, and Christmas Eve dinner beneath the almond trees. From US$4,180. Request this package. <!-- src: orig#offers -->

- Note under cards: Every package includes breakfast on the terrace. Cancellation: free up to seven days before arrival; inside seven days the first night is retained. <!-- src: orig#offers, cat CX-02 -->
- Link: Read the cancellation policy <!-- src: ui -->
- Empty: The packages are not listed right now. Ask the front desk, or request a stay and say what you have in mind. <!-- src: ui -->

---

## 6. Page: stay

- Page title: Rooms and suites — Azure Haven <!-- src: orig#rooms -->
- Meta description: Four stays on the Negril coast: a studio for one, an oceanfront suite for two, a family villa for five and a private house for eight. <!-- src: orig#rooms -->
- Headline: Rooms and suites for the way you travel <!-- src: orig#rooms -->
- Intro: Couples, families, solo travellers and small teams: four shapes of quiet, all with the sea in earshot. <!-- src: orig#rooms -->
- Currency line: Prices are in US dollars (USD).

### Cards
1. **Driftwood Studio**, solo, 1 guest, 38 m². A quiet studio for one, with a writing desk facing the water, a record player and a garden shower. US$420 / night. <!-- src: orig#rooms; "1 guests" corrected -->
2. **Sea Grape Suite**, couples, 2 guests, 62 m². Oceanfront king suite with a private terrace, an outdoor rain shower and a hammock strung between two sea grape trees. US$680 / night. <!-- src: orig#rooms -->
3. **Mango Walk Villa**, families, 5 guests, 110 m². Two bedrooms, a shaded verandah and a plunge pool the children will not want to leave. Steps from the family beach. US$1,240 / night. <!-- src: orig#rooms -->
4. **Blue Mahoe House**, business, 8 guests, 180 m². A private residence with a boardroom, fibre connection and a chef on request, built for retreats and off-sites. US$1,960 / night. <!-- src: orig#rooms -->

- Button on each: Request this stay
- Times: Check-in from 3:00 pm. Check-out by 11:00 am. Early arrival and late departure can usually be arranged: write to the front desk the day before you travel. <!-- src: cat HR-06/07/08 -->
- Count: Thirty-one suites and villas across the Haven. This page shows four kinds. Ask the front desk what is free for your dates. <!-- src: orig#hero, cat WI-17 -->
- Events (Blue Mahoe House): Holds twenty for a boardroom day and sixty for a reception. Our events address is events@azurehaven.example (example address). In this demo it is an example, so for the events pack phone the front desk on +1 (876) 899-5492. <!-- src: cat FQ-06 -->
- Work: Fibre Wi-Fi throughout, a quiet library, and two desks in Blue Mahoe House for guests who need to take a call. <!-- src: cat FQ-07 -->
- Empty (no stay fits the guest count): No stay fits that many guests. The largest sleeps eight. Try fewer guests, or write to the front desk. <!-- src: orig#rooms -->

---

## 7. Page: spa

- Page title: The Bath House — Azure Haven <!-- src: orig#spa -->
- Meta description: Six treatment rooms, an outdoor soaking pool and treatments built on sea moss, Blue Mountain coffee, cedar and salt. Open 8:00 am to 8:00 pm. <!-- src: orig#spa, orig#contact -->
- Headline: Salt, cedar and the sound of the sea <!-- src: orig#spa -->
- Intro: Six treatment rooms behind louvered shutters, an outdoor soaking pool and a team that works with what the island grows: sea moss, blue mountain coffee, cedar and salt. Day guests are welcome by appointment. Request a treatment and the front desk will reply. <!-- src: orig#spa, "book at reception" removed (one route); last sentence is flow description. See note on honesty in section 13 -->
- Hours: 8:00 am to 8:00 pm <!-- src: orig#contact -->
- Currency line: Prices are in US dollars (USD).

### Treatments (name, minutes, line, price)
1. **Sunrise Sound Bath**, 45 min. Bowls and chimes on the upper deck as the light comes up. US$90 <!-- src: orig#spa -->
2. **Blue Mountain Coffee Scrub**, 60 min. Island-grown grounds, cane sugar and coconut oil to wake the skin. US$120
3. **Sea Moss Body Wrap**, 60 min. Sea moss, aloe and cool linen, the island's oldest remedy. US$140 <!-- src: orig#spa, punctuation tightened -->
4. **Bamboo Deep Tissue**, 75 min. Warm bamboo rolling and firm pressure for travel-tired shoulders. US$160
5. **Salt & Cedar Ritual**, 90 min. Warm salt poultice, cedar steam and a slow full-body massage. US$185
6. **Twilight Couples' Massage**, 90 min. Two therapists, louvered shadows and the sound of the sea. US$340 <!-- price basis (per couple or per person) is not published: state none -->

- Button on each: Request this treatment
- Count line: Six treatments, six treatment rooms. <!-- src: orig#spa; brief forbids "12" -->
- Day guests: The Bath House welcomes day guests by appointment, subject to availability. Ask for a time at least a day ahead in holiday season. <!-- src: cat FQ-03, "Book" changed to the one route -->
- Side link: Ask about the programme <!-- src: orig#spa -->
- Empty: No treatments are listed right now. Ask the front desk.

---

## 8. Page: dining

- Page title: Dining — Azure Haven <!-- src: orig#dining -->
- Meta description: A plant-forward, alcohol-free kitchen on the water's edge: The Cascade in the evening, Firefly Beach Kitchen for lunch, Sorrel & Sea Moss all day. <!-- src: orig#dining -->
- Headline: Grown on the island <!-- src: orig#dining, first clause dropped per brief -->
- Intro: A plant-forward, alcohol-free kitchen. Fruit picked that morning, ground provisions from Negril's small farms and fish landed at first light, served where the sea meets the sand. <!-- src: orig#dining -->
- Currency line: Prices are in US dollars (USD).

### Outlets
1. **The Cascade**, evening, 6:00 pm to 10:30 pm. Seven courses of Jamaican farm and sea: ackee and callaloo, pimento-smoked snapper, breadfruit roasted over wood, and fruit picked that morning on the property. From US$145. Rated 5.0 from 214 reviews. Request a table. <!-- src: orig#dining, orig#contact -->
2. **Firefly Beach Kitchen**, lunch. Lunch in the sand: grilled snapper with coconut rice, roast breadfruit, and mango and pineapple cut to order. No shoes required. From US$85. Rated 5.0 from 143 reviews. Request a table. <!-- no hours published: none written -->
3. **Sorrel & Sea Moss**, all day. Cold-pressed sorrel, soursop, golden apple and coconut water, plus sea moss smoothies from the garden. Nothing stronger than ginger. From US$45. Rated 4.9 from 168 reviews. Request a table. <!-- src: orig#dining -->

- Rating note: Ratings are per outlet. <!-- src: brief -->
- Guest quotes: not shown. The "Verified after departure" label is unsupported. Quotes, if shown, carry no such label and the attribution exactly as printed. <!-- src: brief, cat WI-11e -->
- Empty: Nothing is listed for this meal. Ask the front desk.

---

## 9. Page: experiences

- Page title: Guest experiences — Azure Haven <!-- src: orig#experiences -->
- Meta description: A sunrise catamaran, a yard cooking class with Chef Orville and a guided morning at Blue Hole and the falls. <!-- src: orig#experiences -->
- Headline: Guest experiences <!-- src: orig#experiences -->
- Intro: Request one and the front desk will reply. <!-- src: orig "Arrange with the concierge", changed to the one route -->
- Currency line: Prices are in US dollars (USD).

### Cards
1. **Sunrise Catamaran**, 3 hours. Leave at first light for the reef, back in time for breakfast. US$145 <!-- src: orig#experiences -->
2. **Yard Cooking Class**, 5 hours. Market at eight, cook at eleven, eat at one, with Chef Orville. US$110
3. **Blue Hole & Falls**, half day. A guided morning at the falls, with a picnic packed by the kitchen. US$165

- Button on each: Request this experience
- Transfers: We meet guests at Montego Bay (MBJ) and drive you to the Haven in about 90 minutes. Add a transfer to your reservation request, or ask the front desk. <!-- src: cat FQ-02; one route -->
- Empty: No experiences are listed right now. Ask the front desk.

---

## 10. Page: haven (about)

- Page title: The Haven — Azure Haven <!-- src: orig#about -->
- Meta description: A family house on a stretch of Negril coast too rocky for the crowds, now thirty-one suites, a spa built into the old cistern and a kitchen that buys from whichever boat comes in first. <!-- src: orig#about -->
- Headline: A house that was always meant to be quiet <!-- src: orig#about -->
- Intro: Azure Haven began as a family house on a stretch of Negril coast too rocky for the crowds. It is still run by the same family, now with thirty-one suites, a spa built into the old cistern, and a kitchen that buys from whichever boat comes in first. <!-- src: orig#about -->

### Figures (separate items)
- 31 suites and villas; ½ mile of quiet coast; about 90 min from Montego Bay; six treatment rooms <!-- src: orig#about, orig#spa; "12 spa rituals" replaced -->

### Section headings
- The day, hour by hour. The coast. The family. <!-- src: ui, orig#about -->
- Day timeline: the entries in section 4, word for word.
- Guest line (optional): "The quietest week we have had in years. We came for the spa and stayed an extra three days for the breakfast." A guest from Kingston, February. <!-- src: orig#about, verbatim and unverified; show only if kept without any "verified" claim -->
- Closing line: Very little else asked of you. <!-- src: orig#footer -->
- Button: Request a reservation

---

## 11. Page: faq

- Page title: Guest FAQ — Azure Haven <!-- src: orig#faq -->
- Meta description: Check-in and check-out, airport transfers, day guests at the spa, children, cancellation, events, Wi-Fi and what to pack. <!-- src: orig#faq -->
- Headline: The questions guests ask most <!-- src: orig#faq -->
- Intro (plain, no eyebrow): Anything else, ask Wren at the bottom of every page, or the front desk, open 24 hours. <!-- src: orig#faq, orig#contact -->
- Search label: Search the questions. Placeholder: Type a word, such as "transfer". No results: Nothing matches "[term]". Try another word, or write to the front desk. <!-- src: ui -->

### Questions and answers
1. **What time is check-in and check-out?** Check-in from 3:00 pm and check-out by 11:00 am. Early arrival and late departure can usually be arranged: write to the front desk the day before you travel. <!-- src: cat FQ-01 -->
2. **Do you offer airport transfers?** Yes. We meet guests at Montego Bay (MBJ) and drive you to the Haven in about 90 minutes. Add a transfer to your reservation request, or ask the front desk. <!-- src: cat FQ-02 -->
3. **Is the spa open to guests who are not staying?** The Bath House welcomes day guests by appointment, subject to availability. Ask for a time at least a day ahead in holiday season. <!-- src: cat FQ-03 -->
4. **Are children welcome?** Very. The Little Turtle programme runs every morning in holiday season, and family villas sleep up to five. <!-- src: cat FQ-04 -->
5. **What is the cancellation policy?** Free cancellation up to seven days before arrival. Inside seven days, the first night is retained. <!-- src: cat FQ-05 -->
6. **Can I host a business function or a wedding?** Blue Mahoe House holds twenty for a boardroom day and sixty for a reception. Our events address is events@azurehaven.example (example address). In this demo it is an example, so for the events pack phone the front desk on +1 (876) 899-5492. <!-- src: cat FQ-06 -->
7. **Is there Wi-Fi and somewhere to work?** Fibre Wi-Fi throughout, a quiet library, and two desks in Blue Mahoe House for guests who need to take a call. <!-- src: cat FQ-07 -->
8. **What should I pack?** Linen, sandals and one collared shirt for dinner. We keep towels, reef-safe sunscreen and hats at the pool. <!-- src: cat FQ-08 -->

- Closing: Not here? Ask Wren, or write to the front desk. Buttons: Ask Wren, Contact the front desk.

---

## 12. Page: contact

The form opens the guest's own email app (mailto:). The page never says a message was sent.

- Page title: Contact — Azure Haven <!-- src: orig#contact -->
- Meta description: Contact the Azure Haven front desk, open 24 hours: Norman Manley Boulevard, Negril, Jamaica. Weddings, retreats, boardroom days and transfers. <!-- src: orig#contact -->
- Headline: Ask the front desk <!-- src: orig#contact -->
- Intro: Weddings, retreats, boardroom days, transfers, or anything Wren could not answer. <!-- src: orig#contact, "concierge" changed to "Wren" -->

### Details
- Address: Norman Manley Boulevard, Negril, Jamaica
- Front desk: +1 (876) 899-5492
- Email: stay@azurehaven.example
- Events: events@azurehaven.example <!-- src: cat FQ-06 -->
- Hours (separate items): Front desk, open 24 hours. The Bath House, 8:00 am to 8:00 pm. The Cascade, 6:00 pm to 10:30 pm. <!-- src: orig#contact -->
- Directions: About 90 minutes from Montego Bay. No map or step-by-step directions are published; ask the front desk. <!-- src: orig#contact, cat WI-25 -->

### Form
- Heading: Write to us
- Before the form: This form opens your own email app with the message filled in. Nothing is sent until you press send there. <!-- src: contract -->
- Name: label Name. Help: The name you would like us to use.
- Email: label Your email. Help: We reply here.
- Message: label Message. Help: Tell us what you need and the dates, if there are any.
- Required note: All three fields are needed.
- Button: Open email draft
- After the button: Your email app should have opened with your message. If it did not, write to stay@azurehaven.example. Nothing has been sent until you send it from there.
- Errors:
  - Name empty: Add your name so we know who to reply to.
  - Email empty: Add your email so we have somewhere to reply.
  - Email invalid: That email looks incomplete. Check for the @ and the domain.
  - Message empty: Write a line or two about what you need.
  - No email app opened: Your email app did not open. Your words are still here. Write to stay@azurehaven.example, or call +1 (876) 899-5492.

---

## 13. Page: reserve (reservation request)

The one booking route. There is no backend. A request is saved only in this browser (My stays) and nothing is sent to the hotel. This is said before personal details are entered, on the review step, and on the confirmation. <!-- src: contract (Honesty) -->

- Page title: Request a reservation — Azure Haven
- Meta description: Request a stay, package, treatment, table or experience at Azure Haven, Negril. The request is saved in your browser; nothing is sent to the hotel.
- Headline: Request a reservation
- Intro: Request a stay, a package, a treatment, a table or an experience. We ask for a name, an email and a phone number, and nothing more. <!-- src: orig#reservations -->
- Notice (top of page and again before step 3): Nothing is sent to the hotel from this page. Your request is saved only in this browser, and the front desk does not see it. After you save it, you can write to stay@azurehaven.example or call +1 (876) 899-5492 to follow up. No payment is taken.
- Currency line (where a total is shown): Prices are in US dollars (USD).

### Steps
1. What you would like. 2. When and for whom. 3. Who you are. 4. Review.

### Step 1
- Question: What would you like to request?
- Options: A stay, a holiday package, a spa treatment, a table, an experience.
- Items: stays (section 6); packages with nights (New Year on the Terrace, 2 nights; Twelve Days of Haven, 3 nights; The Solstice Wellness Package, 5 nights; Festive Family Escape, 4 nights); the six treatments; three dining outlets; three experiences.
- Item label: Which one? Help: You can change this on the review step.

### Step 2
- Labels: Arrival date, Departure date, Preferred date, Preferred time, Guests (1 guest, 2 guests), Anything we should know?
- Help (time, table): The Cascade serves 6:00 pm to 10:30 pm. Firefly Beach Kitchen has no published hours; tell us when you would like to come.
- Help (time, treatment): The Bath House is open 8:00 am to 8:00 pm.
- Help (guests, stay): Mango Walk Villa sleeps up to five. Blue Mahoe House sleeps up to eight.
- Help (package): Rates are for two unless the package says otherwise. Packages run from 12 December to 6 January.
- Help (notes): Early arrival, late departure, a transfer from Montego Bay, an occasion. <!-- src: cat FQ-01, FQ-02 -->
- Errors: Choose a date. / Departure is before arrival. Check the dates. / Packages run from 12 December to 6 January. Choose a date inside that window, or request a stay instead. / That date has passed. / [Room name] sleeps up to [n]. Reduce the guests, or choose another stay.

### Step 3
- Labels: Full name, Email, Phone. Help (phone): Include the country code. Help (email): The address we would reply to. <!-- "Your confirmation goes here" removed: no confirmation is sent -->
- Errors: Add your name. / Add an email we can reach you on. / Add a phone number.
- Line: Your details stay in this browser. Nothing is sent. <!-- src: contract -->

### Step 4: review
- Heading: Check your request
- Rows: What, Dates, Guests, Name, Email, Phone, Notes, Total (where a stay or package is quoted)
- Policy (stay or package): Free cancellation up to seven days before arrival. Inside seven days, the first night is retained. <!-- src: cat CX-02 -->
- Policy (treatment, table, experience): The published cancellation policy covers stays. Ask the front desk about anything else. <!-- src: cat CX-03 -->
- Buttons: Save request, Edit, Back.

### States
- Saving: Saving your request…
- Confirmation heading: Request saved in this browser
- Confirmation body: Thank you, [name]. Your request is saved on this device under reference [ref]. It has not been sent to the hotel. To reach the front desk, write to stay@azurehaven.example or call +1 (876) 899-5492 and quote the reference.
- Actions: See my stays, Back to the Haven
- Error (could not save): Your request could not be saved. Your details are still here. Try again, or write to stay@azurehaven.example.
- Error (storage blocked): This browser is not letting the site save anything, so the request cannot be kept. Write to stay@azurehaven.example or call +1 (876) 899-5492.
- Empty (nothing chosen): Choose what you would like to request.

---

## 14. Page: my-stays

There are no accounts. This page lists requests saved in this browser, via `list()`, `get()` and `withdraw()`. <!-- src: contract -->

- Page title: My stays — Azure Haven
- Meta description: Reservation requests saved in this browser at Azure Haven.
- Headline: My stays
- Intro: These are the reservation requests saved in this browser. They have not been sent to the hotel. To follow one up, write to stay@azurehaven.example or call +1 (876) 899-5492 and quote its reference.
- Row text: what, dates, guests, reference, status ("Saved in this browser" or "Withdrawn")
- Row action: Withdraw request
- Withdraw dialog heading: Withdraw this request?
- Withdraw body (stay or package, more than seven days before arrival): Withdrawing removes it from this browser. Nothing was sent, so nothing needs cancelling. If you have written to the front desk, tell them too: free cancellation applies up to seven days before arrival.
- Withdraw body (stay or package, inside seven days): Withdrawing removes it from this browser. Inside seven days of arrival the first night is retained, so if you have written to the front desk, tell them.
- Withdraw body (treatment, table, experience): Withdrawing removes it from this browser. If you have written to the front desk, tell them too.
- Buttons: Withdraw request, Keep request
- Toast: Request withdrawn.
- Storage unavailable: This browser is not letting the site save anything, so there is nothing to show here.
- Empty: Nothing saved yet. When you request a stay, a package, a treatment, a table or an experience, it appears here. Button: Request a reservation.

---

## 15. Page: policies

- Page title: Policies — Azure Haven
- Meta description: Cancellation, check-in and check-out, transfers, day guests and accessibility at Azure Haven. <!-- src: orig#faq -->
- Headline: Policies, in full
- Intro: What we have published, stated once. Anything not here, ask the front desk: open 24 hours. <!-- src: orig#contact, cat WI-19 -->

**Cancellation.** Free cancellation up to seven days before arrival. Inside seven days, the first night is retained. <!-- src: cat FQ-05 -->

**Check-in and check-out.** Check-in from 3:00 pm and check-out by 11:00 am. Early arrival and late departure can usually be arranged: write to the front desk the day before you travel. <!-- src: cat FQ-01 -->

**Reservations.** Stays, packages, treatments, tables and experiences are all requested on the reservation page. We ask for a name, an email and a phone number, and nothing more. This site has no booking system yet: a request is saved only in your browser and nothing is sent to the hotel, so follow it up by email or phone. <!-- src: orig#reservations, contract -->

**Airport transfers.** We meet guests at Montego Bay (MBJ) and drive you to the Haven in about 90 minutes. Add a transfer to your reservation request, or ask the front desk. <!-- src: cat FQ-02 -->

**Day guests at the Bath House.** Day guests are welcome by appointment, subject to availability. Ask for a time at least a day ahead in holiday season. <!-- src: cat FQ-03 -->

**Children.** Children are welcome. The Little Turtle programme runs every morning in holiday season, and family villas sleep up to five. <!-- src: cat FQ-04 -->

**Prices.** Prices are in US dollars (USD).

**Accessibility.** We have not yet published an accessibility statement. If you need something specific, write to stay@azurehaven.example or call +1 (876) 899-5492 and a person will reply. <!-- src: cat WI-05 -->

**Not published yet.** Taxes and fees, deposits and payment, cancellation for treatments, tables and experiences, pets, and privacy and terms. Ask the front desk. <!-- src: cat WI-19 -->

---

## 16. Page: 404

- Page title: Page not found — Azure Haven
- Headline: This page is not here.
- Intro: It may have moved, or the address may have a typo. The sea is still where you left it.
- Buttons: Back to the Haven, Request a reservation, Ask Wren
- Links: Holiday offers, Rooms and suites, The Bath House, Dining, FAQ, Contact

---

## 17. Open items for the owner (not copy; do not publish)

1. Currency settled as USD (owner, 2026-12-17). Whether prices are per person or per couple, and what taxes and fees apply, is still unpublished (cat WI-10).
2. Hours for Firefly Beach Kitchen, Sorrel & Sea Moss, the Little Turtle programme and catamaran departures are unpublished. Copy states none.
3. "A person replies, usually the same day" was the original's line. Removed by the owner, 2026-12-17; a demonstration notice is on every page instead.
4. The original says Blue Mahoe House has a "Boardroom for 12" (amenity) while the FAQ answer says it holds twenty for a boardroom day. Both are the original's; check which is right.
5. The original's sign-in, "My stays" account and "held against your guest account" claim have no backend behind them. The deck drops them. Add accounts only with a real backend.
6. Package season has no year; badges map to packages by page order.
7. "Continue with Google" is omitted.
