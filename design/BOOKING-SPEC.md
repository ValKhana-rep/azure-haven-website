# Reservation request flow: spec for reserve.html and my-stays.html

Status: design spec. Facts come from `BRIEF.md` and the read-only catalogue (IDs such as RM-02, HR-03 refer to it). Anything marked **ASSUMPTION** is a design decision the original does not state; the list is repeated at the end for the owner.

Currency changed to USD (written US$) on 2026-12-17 per BRIEF.md. QA revision 2026-12-16: Jamaica-clock parsing hardened; past start times filtered with a no-times-left state; holiday-season and package-cancellation scope marked as assumptions; invented promises ("the front desk will confirm") softened; table groups routed away from events@; extra guest-limit and year-end tests.

## 0. What this flow is, honestly

- The site has no backend. A request is **kept only in this browser** (localStorage). **Nothing is sent.** The Haven does not receive it.
- Because of that, the words on screen are "request" and "save", never "booked", "confirmed" or "sent". The button on the last step is **Save my request**.
- The guest is told this plainly at three points: (1) a notice at the top of step 2, before any personal detail is typed; (2) an acknowledgement checkbox on the review step; (3) the confirmation page. My stays repeats it as a one-line banner.
- To actually reach the Haven the guest gets two real routes, both started by the guest: an **Email this request** link (`mailto:stay@azurehaven.example`, subject and body prefilled) and the front-desk phone **+1 (876) 899-5492** (open 24 hours). The site never claims a reply time (the original's "usually the same day" is dropped).
- The original asks for exactly three personal details: **name, email, phone**. These are the only personal fields. One optional free-text note is added (**ASSUMPTION**, see section 5) with a warning not to put payment or health details in it.
- No payment, card, deposit or account. Not asked, not mentioned as available.
- No network requests on save. No analytics, no cookies.

## 1. Files and one shared script

| File | Role |
|---|---|
| `site/reserve.html` | The whole flow, steps 1 to 3 and confirmation, one document. |
| `site/my-stays.html` | Lists saved requests from the same record. |
| `site/assets/js/reservations.js` | Classic `defer` script, no modules. Holds the catalogue data, date and money helpers, storage, `submitReservation`, `loadReservations`, `removeReservation`. Loaded by both pages. |
| `site/assets/js/reserve.js`, `my-stays.js` | Page behaviour only. |

Any page may link to the flow. Header "Reserve" goes to `reserve.html` (chooser). Cards go to a deep link (section 2).

## 2. Deep links

`reserve.html?item=<id>` opens step 1 with that item chosen and the chooser collapsed (a "Change" button reopens it).

| Kind | item ids |
|---|---|
| stay | `driftwood-studio`, `sea-grape-suite`, `mango-walk-villa`, `blue-mahoe-house` |
| package | `new-year-on-the-terrace`, `twelve-days-of-haven`, `solstice-wellness-package`, `festive-family-escape` |
| treatment | `sunrise-sound-bath`, `blue-mountain-coffee-scrub`, `sea-moss-body-wrap`, `bamboo-deep-tissue`, `salt-and-cedar-ritual`, `twilight-couples-massage` |
| table | `sorrel-and-sea-moss`, `the-cascade`, `firefly-beach-kitchen` |
| experience | `blue-hole-and-falls`, `sunrise-catamaran`, `yard-cooking-class` |

Optional prefill parameters (all validated; an invalid one is dropped and a polite line says so at the top of step 1: "We ignored the date in the link because it has already passed."):

- `arrive=YYYY-MM-DD`, `depart=YYYY-MM-DD` (stay), `arrive=` only (package), `date=YYYY-MM-DD` (treatment, table, experience), `guests=N`.
- `kind=stay|package|treatment|table|experience` with no `item`: chooser opens on that kind's list only.
- No parameters: chooser opens on a kind picker.
- Unknown `item`: chooser opens, message "We could not find that one. Choose from the list." Item wins over a mismatched `kind`.
- Parameters are read with `URLSearchParams` (works from file://). Step is kept in the hash (`#step-2`, `#step-3`, `#saved-AH-7K4M2Q`), never in the query.

## 3. Catalogue the flow uses (all values from the original)

| id | Name | Kind | Price as listed | Limit or length | Notes |
|---|---|---|---|---|---|
| driftwood-studio | Driftwood Studio | stay | US$420 / night | 1 guest | |
| sea-grape-suite | Sea Grape Suite | stay | US$680 / night | 2 guests | |
| mango-walk-villa | Mango Walk Villa | stay | US$1,240 / night | 5 guests | |
| blue-mahoe-house | Blue Mahoe House | stay | US$1,960 / night | 8 guests | |
| new-year-on-the-terrace | New Year on the Terrace | package | From US$1,680 | 2 nights, for two | badge "Two nights only" |
| twelve-days-of-haven | Twelve Days of Haven | package | From US$2,140 | 3 nights, for two | badge "Save 15%" |
| solstice-wellness-package | The Solstice Wellness Package | package | From US$2,950 | 5 nights, for two | badge "Save 20%" |
| festive-family-escape | Festive Family Escape | package | From US$4,180 | 4 nights, family villa | badge "Holiday favourite" |
| sunrise-sound-bath | Sunrise Sound Bath | treatment | US$90 | 45 min | |
| blue-mountain-coffee-scrub | Blue Mountain Coffee Scrub | treatment | US$120 | 60 min | |
| sea-moss-body-wrap | Sea Moss Body Wrap | treatment | US$140 | 60 min | |
| bamboo-deep-tissue | Bamboo Deep Tissue | treatment | US$160 | 75 min | |
| salt-and-cedar-ritual | Salt & Cedar Ritual | treatment | US$185 | 90 min | |
| twilight-couples-massage | Twilight Couples' Massage | treatment | US$340 | 90 min | "Two therapists" (original copy); whether US$340 is per couple or per person is not stated (WI-10) |
| sorrel-and-sea-moss | Sorrel & Sea Moss | table | from US$45 | "All day"; no hours published | |
| the-cascade | The Cascade | table | from US$145 | 6:00 pm to 10:30 pm | seven courses |
| firefly-beach-kitchen | Firefly Beach Kitchen | table | from US$85 | "Lunch"; no hours published | |
| blue-hole-and-falls | Blue Hole & Falls | experience | US$165 | half day | guided morning |
| sunrise-catamaran | Sunrise Catamaran | experience | US$145 | 3 hours | leaves at first light |
| yard-cooking-class | Yard Cooking Class | experience | US$110 | 5 hours | market at eight, cook at eleven, eat at one |



**Currency (owner decision 2026-12-17, BRIEF.md): US dollars.** Money is always written `US$` plus the original integer with thousands separators (`US$1,240`). The numbers are exactly the original's; never converted. Never a bare `$`. Both `reserve.html` and `my-stays.html` state once, near the first price: "Prices are in US dollars (USD)." Data carries `currency: "USD"`. All prices are whole numbers; all arithmetic is integer.

## 4. Steps and what each shows

A single form region with four panels. Inactive panels are `hidden` (and therefore out of tab order and the accessibility tree). Progress is an `<ol aria-label="Progress">` with `aria-current="step"` on the active item, never a clickable jump past an invalid step; earlier steps are links back.

Page chrome above the steps, always visible: one line, "Times and dates are Jamaica time. Your request is saved only in this browser." (keeps the honesty message in view; step 2 carries the full notice).

### Step 0 (only when no item): choose
`<fieldset><legend>What would you like to request?</legend>` five radios: A stay, A holiday package, A treatment at the Bath House, A table, An experience. Choosing one shows that kind's items as radios (prices and lengths visible: this is why six treatments are radios and not a select). "Continue" goes to step 1. Skipped when `item` is valid.

### Step 1 of 3: Your request
Heading: "Your request: {item name}". Shows the item name, its listed price line, and the fields for its kind (section 5). Beside or below on narrow screens: the **live estimate** (section 7). "Continue" validates and goes to step 2. A "Change" button returns to step 0.

### Step 2 of 3: Your details
Order on the page, top to bottom:
1. A bordered notice (`role="note"`, not an alert, not dismissible): **"Before you type anything: this site has no booking system. When you save, your request stays in this browser on this device. It is not sent to the Haven, and nobody there can see it until you email or phone. Anyone who uses this browser could read it. You can remove it at any time in My stays."**
2. Fields: Name, Email, Phone, and the optional Note (section 5).
3. Buttons: Back, Continue.

### Step 3 of 3: Review
- A definition list of everything entered, with an **Edit** link per group (request, details) that returns to that step with focus on the first field.
- The estimate with its exclusions (section 7).
- Cancellation, in full, for stays and packages: "Free cancellation up to seven days before arrival. Inside seven days, the first night is retained." For treatments, tables and experiences: "The Haven has not published cancellation terms for this; ask the front desk." The published rule is shown on packages as well as stays, but the original does not say whether it covers packages (WI-04, WI-19), so package screens add: "The Haven does not say whether packages follow the same rule; ask the front desk." (**ASSUMPTION**, see section 14.)
- A required checkbox: "I understand this request is saved only in this browser and has not been sent to the Haven."
- Button **Save my request**. After a valid click it is disabled and its label becomes "Saving"; re-enabled only on an error.

### Confirmation (same document, `#saved-<reference>`)
Heading "Request saved" (not "Booking confirmed"). Shows, in order:
1. The reference in large type with a **Copy reference** button, labelled "Request reference".
2. The plain notice, first line bold: **"Nothing has been sent. This request is saved only in this browser on this device."** Then: "Clearing this browser's site data removes it. To reach the Haven, email or phone: stay@azurehaven.example, +1 (876) 899-5492 (front desk open 24 hours)."
3. **Email this request to the front desk** (a `mailto:` link, the guest sends it themselves) and **Copy request details**.
4. The summary and estimate as in review.
5. Links: **View in My stays**, **Make another request**.
No promise of a reply time and no word "confirmed".

Reloading `#saved-<reference>` re-renders the confirmation from storage. If the reference is not found, the hash is cleared and the chooser (step 0, or step 1 if the draft holds an item) shows with the line "We could not find that request in this browser." and a link to My stays.

### Draft handling
Choices from step 1 (not contact details) are kept in `sessionStorage` key `azurehaven.draft.v1` so Back, reload and a returned-to tab do not lose them. Contact details are held in memory only until saved; they are written to storage once, by `submitReservation`. The draft is cleared on save and when the tab closes. If `sessionStorage` is unavailable the flow works the same without the draft.

## 5. Fields per kind

Common to every kind (step 2): 
- **Name** `autocomplete="name"`, required, 1 to 100 characters, one field (no first/last split).
- **Email** `type="email"`, `autocomplete="email"`, required.
- **Phone** `type="tel"`, `autocomplete="tel"`, `inputmode="tel"`, required. Allowed characters digits, spaces, `+ ( ) - .`; 7 to 15 digits.
- **Note for the desk (optional)**, textarea, 500 characters max. Hint: "Optional. Flight number and arrival time for a transfer, or anything the desk should know. Please do not write payment or health details." (**ASSUMPTION**.)

Step 1 fields:

### stay
- Arrival date, Departure date (`type="date"`), Guests (select 1..room limit, labelled "1 guest", "2 guests").
- Transfer request checkbox (section 9).
- Helper text: "Check-in from 3:00 pm, check-out by 11:00 am. Early arrival and late departure can usually be arranged: write to the concierge the day before you travel." (FQ-01 as the original words it, "usually" kept. Do not route it to the note: the note is never sent.)
- Nights are computed, shown "3 nights", never typed.

### package
- Arrival date. Departure is computed from the package's fixed nights and shown read-only ("Check-out: Wednesday 23 December 2026, 3 nights"); it is not an input.
- Guests: fixed at 2 and shown as text "For two" for New Year, Twelve Days and Solstice ("Rates are for two unless the package says otherwise", original intro). A `guests=` link parameter is ignored for these, with the line "These packages are for two, so we ignored the guest number in the link." For Festive Family Escape, select 1 to 5 (family villas sleep up to five, FQ-04) with the helper "Listed as a family villa; the original does not say how the price changes with guests." (**ASSUMPTION** that 1 is allowed; the original gives no minimum.)
- Transfer request checkbox.
- Reminder line: "Every package includes breakfast on the terrace." (original intro.)
- The badge is shown beside the name as the original words ("Save 15%"), never turned into arithmetic (the base price it applies to is not published).

### treatment
- Date (`type="date"`).
- "Are you staying at the Haven?" radios: "Yes, I'm staying" / "No, I'm a day guest". Required.
- Start time: select in 15-minute steps from 8:00 am to the last start for that treatment (section 6). Under it, once chosen: "Finishes at 9:00 am." (start plus the listed minutes.)
- People: select 1 to 6 (six treatment rooms, ASSUMPTION as a cap); fixed at 2 for Twilight Couples' Massage ("Two therapists, for two people").
- Hours line: "The Bath House is open 8:00 am to 8:00 pm."
- Note under Sunrise Sound Bath: "Offered from the Bath House's opening time, 8:00 am." (The original describes "as the light comes up" yet publishes 8:00 am as opening; the form follows the published hours. See section 14.)

### table
- Date, People (select 1 to 12, **ASSUMPTION** as a form limit; larger groups: "For a group larger than 12, write to stay@azurehaven.example or phone the front desk." events@ is not used here: the original gives it only for weddings and business functions, FQ-06).
- The Cascade: Time select 6:00 pm to 10:00 pm in 30-minute steps. Helper: "The Cascade is open 6:00 pm to 10:30 pm." Latest selectable 10:00 pm is a form limit, **ASSUMPTION**.
- Firefly Beach Kitchen and Sorrel & Sea Moss: **Preferred time** (`type="time"`, required, no min or max). Helper: "No opening hours are published for {outlet}. Give the time you would like; the time is not confirmed until the front desk agrees it." Recorded as `timeStatus: "to-be-confirmed"`.

### experience
- Date, People (select 1 to 12, ASSUMPTION).
- No time field. A fixed line from the original, per item: Blue Hole & Falls "A guided morning at the falls, with a picnic packed by the kitchen. No start time is published; ask the front desk."; Sunrise Catamaran "Leave at first light for the reef, back in time for breakfast. No start time is published; ask the front desk."; Yard Cooking Class "Market at eight, cook at eleven, eat at one, with Chef Orville."
- Recorded `time: null`, `timeStatus: "fixed-by-item"` for the cooking class, `"to-be-confirmed"` for the other two.

## 6. Date and time rules

All rules use **Jamaica time**, IANA zone `America/Jamaica`. The browser's own time zone is never used to decide "today" or "now".

- `jamaicaNow()` returns `{ date: "YYYY-MM-DD", minutes: 0..1439 }` built from `Intl.DateTimeFormat("en-US", { timeZone: "America/Jamaica", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts()`. Use `formatToParts`, never the formatted string (locale output shape varies), and `hourCycle: "h23"` (with `hour12: false` some engines print midnight as "24", which would push minutes past 1439 and make "today" wrong for the first hour). Treat an hour of 24 as 0 defensively. Fallback if the zone is unavailable: UTC minus 5 hours, fixed (Jamaica has no daylight-saving change).
- Dates are plain `YYYY-MM-DD` strings throughout, never `Date` objects with a local zone. Arithmetic uses `Date.UTC(y, m-1, d)` and whole days. Display uses `Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" })` on that UTC-midnight value, so a date cannot drift by a day (for example "Sunday 20 December 2026").
- `<input type="date">` gets `min` and `max` from Jamaica "today", so the native picker also hides past days regardless of the device zone. The bounds are per kind and update live: departure `min` = arrival + 1 day and `max` = arrival + 28 days; package arrival `min`/`max` = the season window (earliest and latest arrival); treatment date `min` = tomorrow when the guest is a day guest and today is in holiday season. `min`/`max` are a convenience only; the section 8 checks still run (typed values and old browsers ignore them).
- Times already past: when the chosen date is today in Jamaica, the treatment and Cascade selects **omit** start times at or before the current Jamaica time (they are re-filtered when the date changes and when Continue is pressed). If no time is left today, the select is replaced by the line "No start times are left today in Jamaica. Choose another date." and the date field gets that error; the guest is never shown an empty select. Times are compared in whole minutes; a time equal to now counts as past.
- No past dates for any kind. Earliest selectable date is today in Jamaica. Latest is today plus 730 days (**ASSUMPTION**, a form limit, not a policy).
- If the chosen date is today in Jamaica and a time is chosen, that time must be later than the current Jamaica time.

### stay
- Departure at least 1 night after arrival. Maximum 28 nights (**ASSUMPTION**; the original publishes no minimum or maximum stay). Message points to stay@azurehaven.example for longer.
- Guests 1 to the room's listed limit.

### package
- Season: **12 December to 6 January**, crossing the year end. The original gives no year, so the year is derived.
- Whole stay inside the season (**ASSUMPTION**: arrival on or after 12 December, check-out on or before 6 January; the original says only "packages run from 12 December to 6 January").
- Nights are fixed by the package (2, 3, 5, 4). Latest arrival = 6 January minus the nights.
- Choosing the season year: with Jamaica today `T`, consider seasons (Y-1: 12 Dec Y-1 to 6 Jan Y) then (Y: 12 Dec Y to 6 Jan Y+1), where Y is the Jamaica year of `T`; use the first whose **latest arrival is on or after T**. Earliest arrival = max(T, 12 December of that season).
- The picker shows the window as text: "This package runs 12 December 2026 to 6 January 2027. For 3 nights the latest arrival is Sunday 3 January 2027."

### treatment
- Hours 8:00 am to 8:00 pm. Last start = 8:00 pm minus the listed minutes, so the treatment **finishes by closing**: 45 min 7:15 pm, 60 min 7:00 pm, 75 min 6:45 pm, 90 min 6:30 pm.
- Day guests (answer "No") must "book at least a day ahead in holiday season" (FQ-03). The original never defines holiday season (WI-16); the form uses the package window, 12 December to 6 January inclusive (**ASSUMPTION**), tested on the **requested treatment date**. "A day ahead" is read as "the treatment date is a later calendar day than today in Jamaica" (**ASSUMPTION**; not 24 hours). So a day guest cannot request today when today falls in the window; tomorrow is always allowed. Outside the window, or for staying guests, today is allowed.
- The original also says staying guests "book at reception". The brief makes this flow the one booking route, so that line is not repeated; staying guests use the same request.

### table
- The Cascade: times 6:00 pm to 10:00 pm, 30-minute steps (hours 6:00 to 10:30 pm).
- Others: preferred time free; no range check except "not already past if the date is today"; confirmed by the desk.

### experience
- Date only, same date limits.

## 7. Live estimate

A visible panel, heading "Estimate", updated on `change` events (date, select, checkbox). The panel itself is **not** a live region (announcing the whole panel, exclusions included, on every change is noise). A separate visually-hidden `role="status"` element carries one short sentence, debounced 300 ms, for example "Estimate US$2,040 for 3 nights." or "Choose your dates to see an estimate." All numbers integers.

| Kind | Lines shown | Total |
|---|---|---|
| stay | `US$680 per night x 3 nights` = `US$2,040` | **US$2,040** (estimate) |
| package | `From US$2,140, for two, 3 nights` (Festive: `From US$4,180, family villa, 4 nights`) | **From US$2,140** (the listed "from" price, not multiplied, not discounted) |
| treatment | `Listed price US$120`; if people > 1: `For 3 people: US$360 if the price is per person` | one person or couples' massage: listed price; more: "US$120 each, US$360 if per person" |
| table | `From US$145 as listed` | "From US$145"; with people > 1 add `US$435 for 3 if per person` |
| experience | as treatment | as treatment |

Rules:
- Stay arithmetic is `nightly price x nights`, shown as a sentence with both numbers, and the sum. No rounding exists because prices are integers.
- If dates are incomplete or invalid the panel says "Choose your dates to see an estimate." and shows no number.
- Per-person lines exist because the original does not say whether treatment, dining or experience prices are per person or per booking (WI-10). The panel says so in one sentence: "The Haven does not say whether this price is per person or per booking; ask the front desk."
- **What it cannot include, always listed under the number**: "Taxes and service charges: not stated by the Haven, so none are included. Extra-guest charges: not stated. Airport transfer: no price is published. Early arrival or late departure: not priced." For non-stay kinds the stay-only lines are left out.
- The word is "Estimate", never "Total due", and the panel ends "This is not a quote or a charge. Nothing is charged."
- Currency is written `US$`; the page carries "Prices are in US dollars (USD)." once (section 3). Never a bare `$`.
- The guest count never changes the stay or package estimate (no extra-guest pricing is published); the "Extra-guest charges: not stated" line covers it.

## 8. Validation (messages in plain words)

Mechanics, following the forms guidance: the `<form>` has `novalidate` and uses custom checks so every message is ours.
- `input`: clear that field's error as soon as it becomes valid.
- `blur`: if the field was edited, validate and show its message.
- `submit` (Continue or Save): validate the whole step; on failure show an error summary at the top and move focus to it (heading `tabindex="-1"`), each summary item a link that focuses the field. Do not disable Continue to block validation.
- Each error is text beside an icon (not colour alone), in an element with an id referenced by `aria-describedby` on the field; the field gets `aria-invalid="true"` while it is wrong and loses it when fixed. No errors on page load; no error on every keystroke.
- Required fields carry `required` and the label says nothing extra; optional fields say "(optional)".

Messages (`{x}` is filled in; dates are written out in full, in Jamaica terms):

| Field and case | Message |
|---|---|
| Name empty | "Enter your name so the front desk knows who the request is from." |
| Name over 100 | "Please keep your name to 100 characters or fewer." |
| Email empty | "Enter an email address." |
| Email wrong shape (must match text@text.text, no spaces) | "That email address looks incomplete. It should look like name@example.com." |
| Phone empty | "Enter a phone number." |
| Phone wrong (characters outside the allowed set, or fewer than 7 or more than 15 digits) | "Use only numbers, spaces and + ( ) - . and 7 to 15 digits. If you can, start with the country code, for example +44 20 7946 0000." |
| Note over 500 | "Please keep the note to 500 characters or fewer." |
| Arrival empty | "Choose an arrival date." |
| Date in the past | "That date has passed. Today in Jamaica is {Wednesday 16 December 2026}; choose that day or a later one." |
| Date too far ahead | "Requests can be made up to {date} (two years ahead)." |
| Departure empty | "Choose a departure date." |
| Departure not after arrival | "Departure must be after arrival. The earliest is {Monday 21 December 2026}." |
| Stay over 28 nights | "A request here is limited to 28 nights. For a longer stay, write to stay@azurehaven.example." |
| Guests over limit (arrives by link) | "{Sea Grape Suite} is listed for up to 2 guests. {Mango Walk Villa} (up to 5) and {Blue Mahoe House} (up to 8) fit {6} guests." Suggestions are computed from the catalogue and are links that keep the dates (`?item=mango-walk-villa&arrive=…&depart=…&guests=6`). If no room fits (more than 8): "No single room or villa is listed for more than 8 guests. For a larger group, write to stay@azurehaven.example." The guests select is left empty (never silently clamped). A `guests=` value that is not a whole number from 1 upward is dropped with the "we ignored" line. |
| Package before season | "{Package} starts on 12 December. Choose {Saturday 12 December 2026} or later." |
| Package after latest arrival | "{Solstice Package} is 5 nights and must end by 6 January. The latest arrival is {Friday 1 January 2027}." |
| Treatment time empty | "Choose a start time." |
| Treatment time too late | "The Bath House closes at 8:00 pm. {Salt & Cedar Ritual} takes 90 minutes, so it must start by 6:30 pm." (guarded even though the select only offers valid times, for links and tampering) |
| Day guest in season, too soon | "In holiday season, day guests book at least a day ahead. The earliest date is {Thursday 17 December 2026}." |
| Staying question unanswered | "Tell us whether you are staying at the Haven." |
| Time already passed today | "That time has already passed in Jamaica (it is now {10:00 am}). Choose a later time." (for the free-time Firefly / Sorrel field, and for forced values; the selects omit past times) |
| No time left today | "No start times are left today in Jamaica. Choose another date." |
| Cascade time empty / outside | "Choose a time between 6:00 pm and 10:00 pm. The Cascade is open 6:00 pm to 10:30 pm." |
| Preferred time empty (Firefly, Sorrel) | "Give the time you would like. It is not confirmed until the front desk agrees it." |
| People empty | "Choose how many people." |
| Acknowledgement unticked (review) | "Tick the box to confirm you understand this request is saved only in this browser." |

## 9. Transfer request (stay and package only)

Checkbox: "Request an airport transfer from Montego Bay (MBJ)". Help: "The Haven meets guests at Montego Bay (MBJ) and drives to the Haven in about 90 minutes. No transfer price is published, so none is shown; ask the front desk for it. Put your flight number and arrival time in the note, and include them when you email the request." Stored as `transfer: { requested: true }`. Never added to the estimate. Not offered for treatments, tables or experiences. The original mentions only arrival transfers, so no departure transfer option exists.

## 10. Record shape and the one backend seam

One record, stored as an element of `{ "schema": 1, "records": [ ... ] }` under localStorage key `azurehaven.reservations.v1`.

```js
{
  schema: 1,
  reference: "AH-7K4M2Q",                 // set by the system, see below; absent before submit
  createdAt: "2026-12-16T15:04:05.000Z",  // UTC ISO string; absent before submit
  status: "requested",                    // the only status the front end writes
  kind: "stay",                           // stay | package | treatment | table | experience
  item: { id: "sea-grape-suite", name: "Sea Grape Suite" },
  dates: { start: "2026-12-20", end: "2026-12-23" }, // end is check-out for stay and package; null otherwise
  nights: 3,                              // stay and package; null otherwise
  time: "19:00",                          // "HH:MM" 24-hour, Jamaica time; null if none
  timeStatus: "within-hours",             // "within-hours" | "to-be-confirmed" | "fixed-by-item" | null
  endTime: "20:30",                       // treatment only (start plus minutes); else null
  guests: 2,                              // people or guests, integer >= 1
  staying: null,                          // treatment: true or false; else null
  transfer: null,                         // stay and package: { requested: true|false }; else null
  contact: { name: "A. Guest", email: "a@example.com", phone: "+44 20 7946 0000" },
  note: "",                               // up to 500 characters
  estimate: {
    currency: "USD",                      // owner decision 2026-12-17; display prefix "US$"
    basis: "per-night",                   // "per-night" | "package-from" | "listed" | "from"
    unitPrice: 680, units: 3,             // units = nights or 1
    total: 2040,                          // integer, or null when it cannot be stated
    totalIsFrom: false,
    ifPerPerson: null,                    // integer when people > 1 on a non-stay kind
    excludes: ["taxes", "service charges", "extra-guest charges", "airport transfer"]
  },
  timeZone: "America/Jamaica",
  delivery: "local"                       // "local" now; a backend sets "received"
}
```

`reference` format: `AH-` plus 6 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0, O, 1, I, L), via `crypto.getRandomValues`; regenerated if it already exists (up to 5 tries). It identifies a request, never a confirmed booking.

### The seam

```js
// reservations.js: the only function a real backend replaces.
// record: the shape above without reference, createdAt, delivery.
// Always returns a Promise so callers do not change when it becomes network code.
async function submitReservation(record) { ... }
```

Result, always one of:

```js
{ ok: true,  reference: "AH-7K4M2Q", createdAt: "2026-12-16T15:04:05.000Z", delivery: "local", record }
{ ok: false, code: "invalid" | "storage-unavailable" | "quota" | "limit", message: "plain words", fields?: { "contact.email": "..." } }
```

Today's body: re-validate the whole record (defence in depth, same rules as section 8), generate `reference` and `createdAt`, read, append, write `JSON.stringify` back, return `delivery: "local"`. A future body POSTs the record and returns `delivery: "received"` with the server reference. The UI chooses its wording from `delivery`: for `"local"` it shows the "Nothing has been sent" notices; for `"received"` those notices are not rendered and the confirmation says the Haven has it. The notice markup carries `data-delivery="local"` so the switch is one attribute, not a rewrite. `loadReservations()` and `removeReservation(reference)` sit in the same file for the same reason.

Limits: at most 50 saved requests; the 51st returns `code: "limit"` ("This browser is already holding 50 requests. Remove an old one in My stays, then try again."). A `QuotaExceededError` returns `code: "quota"` ("This browser has no room left to save the request."). Storage that throws on access returns `"storage-unavailable"`.

## 11. My stays (`my-stays.html`)

Reads `loadReservations()` from the same record. Banner always at the top: "These requests are saved only in this browser. They have not been sent to the Haven."

- **Sections**: "Coming up" (for stays and packages: check-out date today or later in Jamaica, so a stay in progress stays here; for other kinds: date today or later; ascending by start) and "Earlier" (descending). Heading counts: "Coming up (2)".
- **Card per request** (`<article>` with the reference as its heading): kind and item name, dates written out with nights, time (with "to be confirmed" where recorded), guests ("1 guest", "2 guests"), transfer line if requested ("Airport transfer requested, price to be confirmed"), estimate lines and exclusions, status "Requested. Saved on this browser only." The saved time is shown as "Saved {date and time in Jamaica}".
- **Actions** (real buttons): Email this request to the front desk (`mailto:`), Copy details, **Remove from this browser** (opens a native `<dialog>`: "Remove request {AH-7K4M2Q} from this browser? This does not cancel anything with the Haven. If you emailed or phoned the Haven about it, contact them to cancel." Buttons Cancel (autofocus) and Remove). A cancellation sentence ("Free cancellation up to seven days before arrival...") appears on stay and package cards.
- **Empty state**: "No requests saved in this browser yet." with a link "Make a request" and a line "Requests you make on another device or browser will not appear here."
- **Error state**: if some records cannot be parsed or have an unknown `schema`: the readable ones show; above them "N saved items could not be read." with a **Remove unreadable items** button. If the whole value is corrupt JSON, the empty state shows with the same error line, and nothing is overwritten until the guest chooses to remove.
- **Storage unavailable**: "This browser is not letting the site save anything, so there is nothing to show. Private browsing or blocked site data can cause this." plus a link to reserve.
- **Live update**: listens to the `storage` event so a second tab updates; announces "Request removed" via `role="status"`.
- After Remove, focus moves to the next card's heading, else to the previous, else to the page heading.

## 12. States in the flow

| State | Behaviour |
|---|---|
| JS off | `reserve.html` shows a `<noscript>` block: "This form needs JavaScript to keep your request in your browser. Without it, write to stay@azurehaven.example or phone +1 (876) 899-5492 (front desk open 24 hours)." Item names and prices stay readable. |
| Empty (no item chosen) | Step 0 chooser, nothing preselected. |
| Loading | None; everything is local and synchronous in effect. The Save button shows "Saving" briefly. |
| Validation error | Section 8. |
| Save error | Summary at the top of the review step with the `message` from `submitReservation`, focus moved to it, Save re-enabled, entered data kept. |
| Storage unavailable (detected on load by a write-and-remove test, and again at save) | A non-dismissible banner on step 1: "This browser is not letting the site save anything (private browsing or blocked site data). You can still fill the form and email it, but the request will not be kept." The Save button reads **Show my request** and, instead of storing, displays the confirmation layout headed "Request ready to email" with the summary, **Email this request to the front desk** and **Copy request details**, and no reference. |
| Quota / limit | As in section 10, with a link to My stays. |
| Duplicate submit | A flag plus the disabled button prevent a second save in one page life; a reload on `#saved-<ref>` never re-saves. |
| Unknown schema in storage | Treated as unreadable (section 11); never overwritten silently. |
| Offline | Irrelevant; nothing uses the network. |

## 13. Keyboard and screen-reader behaviour

- Landmarks: skip link, `header`, `main` (one `h1`: "Request a reservation"), `footer`. Each step panel is a `<section aria-labelledby>`; its `h2` is "Step 2 of 3: Your details".
- On every step change: the new step's `h2` (`tabindex="-1"`) takes focus, the document title updates ("Step 2 of 3: Your details | Azure Haven"), and a polite live region says the same. Previous panels are `hidden`, so they leave tab order. Browser Back goes to the previous step because step lives in the hash; at step 1 it leaves the page.
- Tab order matches visual order (no CSS reordering). Enter in a text field moves to Continue only if that step is valid, else shows the error summary. Enter does not submit from the review step except on the Save button.
- Labels sit above fields; hints and errors via `aria-describedby`; `fieldset` and `legend` for radios (kind picker, staying question); `aria-invalid` as in section 8. Error summary heading focus, items are links.
- Selects, date inputs, radios, checkbox are native, so arrow, space and picker keys are the browser's. After a date is chosen, the written-out date is read back in a status line under the field ("You chose Sunday 20 December 2026"), so the guest confirms the day without relying on the picker's own format.
- The estimate panel is not a live region; its one-sentence `role="status"` summary (section 7) updates on change, not on key press. Totals are read as sentences, not bare numbers.
- Dialog in My stays is a native modal `<dialog>` opened with `showModal()`: Esc cancels, focus lands on Cancel, returns to the Remove button that opened it, page inert behind it. No custom focus trap.
- Copy buttons announce "Reference copied" through a status region. `navigator.clipboard` may be missing on file://; fallback selects the text in a read-only input and tells the guest to press Ctrl+C or Cmd+C.
- Targets at least 44 px tall (24 px is the floor); focus rings visible at 3:1 against adjacent colours; text contrast AA; no information by colour alone; reduced motion: step changes are instant regardless, no slide.

## 14. Compatibility, open choices

### file:// (double-click)
- Classic `defer` scripts, relative URLs, no `fetch` of local files, no modules, no service worker, no `pushState` (hash only).
- `localStorage` works for file:// pages in Chromium browsers and is shared across pages in the same folder. **Risk**: Firefox treats each local file as its own origin, so `my-stays.html` may not see what `reserve.html` saved. Test T-31. If it fails, ship My stays as a view inside `reserve.html` (`reserve.html#my-stays`) and make `my-stays.html` a one-line link to it; the record, `submitReservation` and copy do not change. When the site is served over http(s) the problem does not exist.
- `crypto.getRandomValues`, `Intl.DateTimeFormat` with a time zone and `URLSearchParams` need no secure context.

### Decisions for the owner (the original is silent)
1. Package season year is derived; the stay must fit wholly inside 12 December to 6 January.
2. Stay cap 28 nights, future limit two years, table and experience group cap 12, treatment cap 6 people, Cascade last request 10:00 pm. Form limits only.
3. Treatment price, dining "from" price and experience price basis (per person or per booking) is not published; shown as "if per person" with the sentence in section 7.
4. Cancellation text for treatments, tables and experiences (section 4); the original states the rule only for arrival and does not say what it covers (WI-04, WI-19).
5. The optional note field.
6. Sunrise Sound Bath: the copy says "as the light comes up" while the Bath House opens at 8:00 am. The form allows 8:00 am onward; the copy or hours need an owner decision.
7. Savings badges are shown but never applied to the estimate.
8. Whether the day-guest "a day ahead in holiday season" rule also applies to guests staying (assumed not); that holiday season means 12 December to 6 January (the original never defines it); that "a day ahead" means a later calendar day.
9. Whether the seven-day cancellation rule covers packages (shown, with a line saying the scope is not stated).
10. Larger tables (over 12) are pointed to stay@ and the front desk, not events@ (which the original reserves for weddings and business functions).
11. Festive Family Escape allows 1 to 5 guests; the original gives no minimum and no price change by guest count.

## 15. Test list

Assume Jamaica "now" is **Wednesday 16 December 2026, 10:00 am** (UTC 15:00) unless stated. Tests marked [clock] need the clock stubbed.

### Deep links and chooser
| ID | Input | Expected |
|---|---|---|
| T-01 | `reserve.html?item=sea-grape-suite` | Step 1, "Your request: Sea Grape Suite", price line "US$680 / night", guests select 1 to 2, chooser collapsed. |
| T-02 | `reserve.html` | Step 0 kind picker, nothing preselected. |
| T-03 | `reserve.html?kind=treatment` | Chooser lists six treatments with durations and prices. |
| T-04 | `reserve.html?item=nope` | Chooser opens; message "We could not find that one. Choose from the list." |
| T-05 | `?item=sea-grape-suite&arrive=2020-01-01` | Arrival left empty; line says the date in the link was ignored. |
| T-06 | `?item=sea-grape-suite&guests=6` | Guests select empty (not clamped), error naming Mango Walk Villa (up to 5) and Blue Mahoe House (up to 8) as links keeping the dates. |
| T-06b | `?item=sea-grape-suite&guests=9` | "No single room or villa is listed for more than 8 guests" message with stay@ address. |
| T-06c | `?item=solstice-wellness-package&guests=4` | "For two" shown; ignored-parameter line. |
| T-06d | `?item=sea-grape-suite&guests=0`, `guests=2.5`, `guests=abc` | Each dropped with the ignored-parameter line. |
| T-07 | `?item=twelve-days-of-haven&kind=stay` | Item wins; package form shows. |

### Stay dates, guests, arithmetic
| ID | Input | Expected |
|---|---|---|
| T-10 | Sea Grape, 2026-12-20 to 2026-12-23, 2 guests | "3 nights"; estimate "US$680 per night x 3 nights = US$2,040". |
| T-11 | Driftwood, 2026-12-20 to 2026-12-22 | 2 nights, US$840. |
| T-12 | Mango Walk, 2026-12-20 to 2026-12-25 | 5 nights, US$6,200. |
| T-13 | Blue Mahoe, 2026-12-20 to 2026-12-27 | 7 nights, US$13,720. |
| T-14 | Arrival 2026-12-15 | Error "That date has passed. Today in Jamaica is Wednesday 16 December 2026; ..." |
| T-15 | Arrival 2026-12-16 (today) | Accepted. |
| T-16 | Arrival 2026-12-20, departure 2026-12-20 | Error "Departure must be after arrival. The earliest is Monday 21 December 2026." |
| T-17 | Arrival 2026-12-20, departure 2027-01-18 (29 nights) | Error, 28 nights limit message. 2027-01-17 (28 nights) accepted. |
| T-18 | Arrival 2026-12-30, departure 2027-01-02 | 3 nights, crossing year end, correct count. |
| T-19 | Driftwood guests select | Options: "1 guest" only; never "1 guests". |
| T-20 | Sea Grape guests select | "1 guest", "2 guests". |

### Packages
| ID | Input | Expected |
|---|---|---|
| T-21 | Twelve Days, arrive 2026-12-30 | Check-out read-only "Saturday 2 January 2027, 3 nights"; estimate "From US$2,140". |
| T-22 | Twelve Days, arrive 2027-01-03 | Accepted (3 Jan + 3 nights = 6 Jan). |
| T-23 | Twelve Days, arrive 2027-01-04 | Error naming latest arrival "Sunday 3 January 2027". |
| T-24 | New Year (2 nights), latest accepted arrival | 2027-01-04; 2027-01-05 rejected. |
| T-25 | Solstice (5 nights) | 2027-01-01 accepted (check-out 6 Jan); 2027-01-02 rejected with "Friday 1 January 2027". |
| T-26 | Festive (4 nights) | 2027-01-02 accepted; 2027-01-03 rejected. |
| T-27 [clock] now 2026-12-01 | Earliest arrival 2026-12-12; arrival 2026-12-11 gives "starts on 12 December" message. |
| T-27b [clock] now 2027-01-02 | Solstice (latest arrival 2027-01-01 < today) rolls to the 2027-28 season while Twelve Days (latest 2027-01-03) still offers 2027-01-02 to 2027-01-03. Each package picks its own season. |
| T-27c [clock] now 2027-06-15 | Every package shows "12 December 2027 to 6 January 2028". |
| T-28 [clock] now 2027-01-03 | New Year: season 2026-27, latest arrival 2027-01-04 >= today, still offered. |
| T-29 [clock] now 2027-01-05 | New Year (latest arrival 2027-01-04 < today) rolls to the 2027-28 season: window text "12 December 2027 to 6 January 2028". |
| T-30 | Package guests | New Year, Twelve Days, Solstice show "For two", no select. Festive shows select 1 to 5. |

### Treatments, tables, experiences
| ID | Input | Expected |
|---|---|---|
| T-35 | Salt & Cedar, start options | Last option 6:30 pm. Sound Bath last 7:15 pm; scrub and wrap 7:00 pm; Bamboo 6:45 pm. First option 8:00 am for all. |
| T-36 | Salt & Cedar at 6:30 pm | "Finishes at 8:00 pm." |
| T-37 | Forced value 6:45 pm (script) | Time error "The Bath House closes at 8:00 pm. Salt & Cedar Ritual takes 90 minutes, so it must start by 6:30 pm." |
| T-38 | Twilight Couples' Massage | People fixed at 2; estimate "Listed price US$340"; no multiplication. |
| T-39 | Coffee Scrub, 3 people | "Listed price US$120. For 3 people: US$360 if the price is per person" with the basis sentence. |
| T-40 | Day guest, date 2026-12-16 (in season) | Error "In holiday season, day guests book at least a day ahead. The earliest date is Thursday 17 December 2026." |
| T-41 | Staying guest, 2026-12-16, 9:00 am | 9:00 am is not offered in the select; forced by script or link it gives "That time has already passed in Jamaica (it is now 10:00 am)". 10:30 am accepted. |
| T-42 | Day guest, 2027-01-07 | Accepted (outside season). |
| T-42b | Day guest, date 2027-01-06 [clock now 2027-01-06] | Rejected (6 January is inside the window, inclusive); 2027-01-07 accepted. |
| T-42c [clock] now 2026-12-11 | Day guest, date 2026-12-11 | Accepted (11 December is outside the window). Day guest, date 2026-12-12 accepted (a day ahead). |
| T-42d [clock] now 2026-12-16 6:45 pm | Salt & Cedar, staying, today | No start times left; line "No start times are left today in Jamaica. Choose another date."; no empty select. Bamboo (last 6:45 pm) also none (equal to now counts as past). |
| T-42e [clock] now 2026-12-16 10:00 am | Any treatment, today | First offered start 10:15 am; 10:00 am not offered. |
| T-42f [clock] now 2026-12-16 10:05 pm | The Cascade, today | No times left; same message. |
| T-43 | Cascade options | 6:00 pm through 10:00 pm in 30-minute steps (9 options). |
| T-44 | Firefly, no time | Error "Give the time you would like. It is not confirmed until the front desk agrees it." Any entered time saves with `timeStatus: "to-be-confirmed"`. |
| T-45 | Cascade, 4 people | Estimate "From US$145 as listed" and "US$580 for 4 if per person". |
| T-46 | Sunrise Catamaran | No time field; line "Leave at first light for the reef, back in time for breakfast. No start time is published; ask the front desk."; record `time: null`, `timeStatus: "to-be-confirmed"`. |
| T-47 | Yard Cooking Class | Line "Market at eight, cook at eleven, eat at one."; `timeStatus: "fixed-by-item"`. |
| T-48 | Table, 13 people (forced) | Error and pointer to stay@azurehaven.example and the front desk phone (not events@). |

### Time zone
| ID | Input | Expected |
|---|---|---|
| T-50 | Browser zone Pacific/Auckland, UTC 2026-12-16T22:00Z (Jamaica 5:00 pm Dec 16, Auckland already Dec 17) | Date `min` is 2026-12-16; "today" text says Wednesday 16 December 2026. |
| T-51 | UTC 2026-12-17T03:00Z | Jamaica 10:00 pm Dec 16; today still 2026-12-16. |
| T-52 | UTC 2026-12-17T05:00Z | Jamaica midnight Dec 17; today is 2026-12-17, minutes = 0 (not 1440; guards the "24" hour bug). |
| T-52b | UTC 2026-12-31T05:30Z and 2027-01-01T04:59Z | Jamaica 31 Dec 00:30 → today 2026-12-31; Jamaica 31 Dec 23:59 → today still 2026-12-31 (UTC already 1 January). |
| T-52c | Browser zone Pacific/Kiritimati (UTC+14), UTC 2026-12-31T12:00Z | Device shows 1 January 2027; Jamaica today is 2026-12-31 and `min` is 2026-12-31. |
| T-53 | Browser zone America/Los_Angeles, any date | Displayed weekdays identical to Jamaica. |
| T-54 | Stub `Intl` zone failure | Fallback UTC-5 gives the same results as T-50 to T-52. |

### Contact fields
| ID | Input | Expected |
|---|---|---|
| T-60 | Name empty, Continue | Summary appears, focus on summary, name error message as in section 8, `aria-invalid="true"` on name. |
| T-61 | Email `a@b`, `a b@c.com`, `name@example.com` | First two rejected with the incomplete-address message; third accepted. |
| T-62 | Phone `+1 (876) 555-0100` | Accepted. |
| T-63 | Phone `12345` | Rejected. `abc` rejected. 16 digits rejected. `+44 20 7946 0000` accepted. |
| T-64 | Name 101 characters | Rejected. 100 accepted. |
| T-65 | Note 501 characters | Rejected. |
| T-66 | Typing an invalid email without leaving the field | No error shown until blur; error clears on the first input that makes it valid. |

### Save, reference, storage
| ID | Input | Expected |
|---|---|---|
| T-70 | Complete flow Sea Grape, acknowledged, Save | Confirmation with reference matching `^AH-[A-HJKMNP-Z2-9]{6}$`; first line "Nothing has been sent. This request is saved only in this browser on this device."; no network requests after page load (devtools Network panel stays empty when Save is pressed). |
| T-71 | Inspect localStorage `azurehaven.reservations.v1` | `schema: 1`, one record in the section 10 shape, `status: "requested"`, `delivery: "local"`, `estimate.total: 2040`. |
| T-72 | Save without ticking acknowledgement | Error message, nothing stored. |
| T-73 | Double-click Save | One record only. |
| T-74 | Reload on `#saved-<ref>` | Confirmation re-renders; still one record. |
| T-75 | `#saved-AH-ZZZZZZ` | Chooser (step 0 with no draft) with "We could not find that request in this browser." and a My stays link; never a blank step 1. |
| T-76 | Two saves | Different references. Force the random function to repeat once: second attempt used, still unique. |
| T-77 | `localStorage.setItem` throws QuotaExceededError | Save returns `code: "quota"`; message on review; entered data kept. |
| T-78 | `localStorage` access throws SecurityError | Banner on step 1; button reads "Show my request"; "Request not saved" screen: "We couldn't save this request in your browser. Copy or email the details now.", no reference, no "saved" wording, mailto works. The same screen when the save itself fails. |
| T-79 | 50 stored records, save a 51st | `code: "limit"`; message in section 10. |
| T-80 | Call `submitReservation` with a record missing `contact.email` | `{ ok: false, code: "invalid", fields: { "contact.email": ... } }`; nothing stored. |
| T-81 | Replace `submitReservation` body with a stub returning `delivery: "received"` | "Nothing has been sent" notices not rendered; no other file edited. |
| T-82 | Confirmation mailto | Opens a mail draft to stay@azurehaven.example, subject "Request AH-xxxxxx: Sea Grape Suite", body lists the details; the site sent nothing. |

### My stays
| ID | Input | Expected |
|---|---|---|
| T-90 | No records | Empty state text and link. |
| T-91 | Records starting 2026-12-20 and 2026-12-10 | First under "Coming up (1)", second under "Earlier (1)". |
| T-91b | Stay 2026-12-14 to 2026-12-18, today 2026-12-16 | Under "Coming up" (check-out not yet past). |
| T-92 | Card for T-70 record | Shows reference, "Sea Grape Suite", "Sunday 20 December 2026 to Wednesday 23 December 2026, 3 nights", "2 guests", estimate lines, exclusions, the cancellation sentence in full. |
| T-93 | Remove | Dialog opens, Cancel focused, Esc closes and returns focus to Remove button; Remove deletes only that record and focus goes to the next card heading. |
| T-94 | Corrupt JSON in storage | Empty state plus "saved items could not be read" with remove action; value untouched until chosen. |
| T-95 | One valid record and one `schema: 2` record | Valid card shown; "1 saved item could not be read." |
| T-96 | Second tab removes a record | First tab list updates and announces. |
| T-97 | Storage blocked | Storage-unavailable message and link. |

### Keyboard, screen reader, layout
| ID | Input | Expected |
|---|---|---|
| T-100 | Whole flow keyboard only | Every control reachable and operable; no trap; focus visible at each stop. |
| T-101 | Continue on each step | Focus lands on the new step's h2; title and live region update; hidden steps unreachable by Tab. |
| T-102 | Browser Back from step 3 | Step 2, entered data intact. |
| T-103 | Screen reader on a failed Continue | Hears the summary heading and count; each item link moves focus to the field; field announces its error and "invalid". |
| T-104 | Step 2 | Notice is the first thing after the step heading and precedes the Name field in DOM order. |
| T-105 | 360 px and 1920 px | No horizontal scroll; estimate panel stacks below at 360 px. Targets at least 44 px. |
| T-106 | Reduced motion on | No animation anywhere in the flow. |
| T-107 | Zoom 200% | No loss of content or function. |

### file://, JS off, copy
| ID | Input | Expected |
|---|---|---|
| T-30F | Double-click `reserve.html` in Chrome or Edge, run T-70 | Works; no console errors. |
| T-31 | Same in Firefox, then open `my-stays.html` | Saved request visible. If not, apply the section 14 fallback and rerun. |
| T-32 | JS disabled | `<noscript>` message with email and phone; item prices readable. |
| T-33 | Search the built pages and scripts | No "booked", "Booking confirmed" or any claim that a request is confirmed or sent ("to be confirmed" and "Nothing has been sent" are allowed), no bare "$" amount (every amount is "US$"), "Prices are in US dollars (USD)." present once on each page that shows prices, no "12 rituals", no "1 guests"; amounts match section 3. |
| T-34 | Cancellation sentence | On stay and package review, confirmation and My stays cards, exactly: "Free cancellation up to seven days before arrival. Inside seven days, the first night is retained." |
