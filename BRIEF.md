# Azure Haven website: shared brief

Every agent reads this first. It is the contract.

## The job
A high-end, professional rebuild of https://azure-haven-ddb76a99.base44.app/ as a NEW, separate site.
Never modify, log in to, or submit anything on the original. Azure Haven is a fictional boutique
coastal wellness retreat in Negril, Jamaica (31 suites and villas, family-run).

**Audience:** couples, families, solo travellers and small teams choosing a Caribbean stay.
**Primary action:** request a reservation (stay, package, treatment, table or experience).
**Secondary:** get a practical question answered fast.

## Facts: never invent
- Source of truth: `reference/original-home.html` (raw page), `reference/original-screens/`, and the earlier audit
  the earlier audit catalogue of the original site (kept outside this repository).
- You may tighten or rephrase copy. You may NOT add a price, time, amenity, award, rating, person, policy,
  statistic, quote, distance or promise that is not on the original. If a page feels thin, design it better; do not pad it.
- Corrections to make versus the original:
  - "12 spa rituals" is wrong: six treatments are listed, in six treatment rooms. Never print 12.
  - "1 guests" -> "1 guest".
  - Drop unsupported claims: "Five-star dining", "Best rate, booked direct", "Verified after departure", and the combined
    "5.0 from 525 guest reviews". Per-outlet ratings (Cascade 5.0/214, Sorrel & Sea Moss 4.9/168, Firefly 5.0/143) may stay.
  - Cancellation is always stated in full: free up to seven days before arrival; inside seven days the first night is retained.
  - "Twelve Days of Haven" is three nights; always show the nights beside the name.
  - Booking route is ONE thing everywhere: the reservation request flow. No contradictory "book at reception".
- **Currency: US dollars (USD), decided by the owner on 2026-12-17.** This overrides any earlier note, spec or data comment that
  names another currency or calls it undecided. Keep every number exactly as on the original; never convert. Write prices as "US$1,240", and state
  once per page that shows prices: "Prices are in US dollars (USD)." Data carries `currency: "USD"`. Never print a bare "$".
- Savings badges: New Year "Two nights only", Twelve Days "Save 15%", Solstice "Save 20%", Festive "Holiday favourite".
- Phone +1 (876) 899-5492, supplied by the owner on 2026-12-17. stay@azurehaven.example and events@azurehaven.example are placeholders; use as they are.

## Photos: only these (`site/assets/img/`, described in `content/images.json`, which matches the folder exactly)
Most carry -800, -1600, -2400 .webp; the named crops below have their own sizes. Files in images.json marked `use:false` must not appear on any page.
No other photos, no hotlinks, no paid or generated imagery. Hand-made SVG/CSS art is welcome where a photo is wrong.
| File | Shows | Use for | Avoid |
|---|---|---|---|
| photo-01 | pastel sunrise over a turquoise shoreline | hero, first light, coast | |
| photo-02 | plated dish; wine glasses top-left | NOTHING: flagged `use:false` in images.json | everywhere; use cascade-plate instead |
| cascade-plate (-800, -1300) | landscape crop: seared fish on greens with dark sauce, plate upper left, hands blurred, no glass or wine | The Cascade | |
| photo-03 | sunrise over a northern pine meadow | nothing (not Jamaica) | everywhere |
| photo-04 | glass-walled modern office | prefer boardroom (-800, -1150), the tight crop, for Blue Mahoe House | large hero |
| boardroom (-800, -1150) | near-square crop through a black-framed glass partition: pale sofa, blue cushions, floor lamp, a yellow chair edge | Blue Mahoe House boardroom | large hero |
| photo-05 | white beach, palm, sailboat, thatch umbrella | Firefly Beach Kitchen, New Year, catamaran | |
| photo-06 | infinity pool, palms, deep blue sea | The Haven, Solstice | |
| photo-07 | massage oil poured over a back | Bath House | |
| treatment (-800, -1333) | portrait: golden oil poured from a glass cup into a hand above a back on a white towel (a tighter crop of the photo-07 moment) | Bath House treatments | |
| photo-08 | breaking wave under pink cloud | sea texture, evening, Blue Hole | as a "beach lunch" |
| photo-09 | timber lodge, pool and loungers at dusk | Festive Family Escape, Mango Walk Villa exterior | |
| photo-10 | white bed, timber floor, sun through doors | Sea Grape Suite | |
| photo-11 | classic room, sofa, writing desk by window | Driftwood Studio | |
| photo-12 | warm timber room, garden view | Mango Walk Villa | |
| generated-13.png | sorrel, sea moss and fruit on a verandah (1024 sq) | Sorrel & Sea Moss, cooking class | |
| verandah (-800, -1024) | webp of the same verandah table: pineapple, guava, mango, mint drinks, sea moss | Sorrel & Sea Moss, cooking class | |
| reef (-800, -900) | portrait: a shoal of yellow-striped snapper over dark coral rock, underwater | snorkel / reef experiences, sea texture | showing it as the resort or beach |
| photo-16 (-800, -1600, -2400) | portrait: a small wave at golden hour, spray, pale pink and blue sky, hazy headland right | first light, sea, a hero or the day section's sky-and-sea band (portrait: crop for wide) | claiming it is Negril or Azure Haven's own beach |

## The idea that holds the site together
The headline is "Where the Caribbean keeps its own time." Make that literal: the original's facts already form a day.
First light: catamaran, Sunrise Sound Bath. 8 am: Bath House opens; market with Chef Orville. 11 am: check-out, the class cooks.
1 pm: the class eats; lunch at Firefly (no hours published). 3 pm: check-in. 6 pm: The Cascade opens, to 10:30 pm.
8 pm: Bath House closes. Night: front desk open 24 hours. The signature moment of the site is this day at the Haven.

## Design rules (from the owner's `valkhana-design` skill; load that skill, then the one it routes you to)
- Primary skill: `frontend-design`. Secondary, interaction polish only: `emil-design-eng`. Web platform: `modern-web-guidance`.
- One design record: `DESIGN.md` at the project root. Do not create `.interface-design/`.
- Zero cost: no paid APIs, no keys. Set DISABLE_TELEMETRY=1 DO_NOT_TRACK=1.
- Avoid template tells: tracked all-caps eyebrow over each heading, middle-dot meta strings, "->" on every link, cream +
  high-contrast serif + terracotta, identical rounded cards in rows, fade-up on every section, one italic word in a headline.
- Keep what identifies the brand: the name, deep sea blue (near #003F5C), the calm, dry, specific voice.

## Technical contract
- Plain HTML, CSS and JS. No framework, no CDN, no runtime dependency, no bundler. Output in `site/` must work by
  double-clicking `site/index.html` (file://): relative URLs, classic `defer` scripts (not ES modules), no fetch() of local files.
- Fonts: open-licence only, self-hosted woff2 in `site/assets/fonts/`, with the licence noted.
- WCAG 2.2 AA: contrast, visible focus, keyboard, landmarks, labels, reduced motion, 24px minimum targets.
- Works from 360px to 1920px with no horizontal scroll. Content is readable with JS off.
- No local servers, Docker, WSL or global installs. No git commits, pushes or publishing.
- Screenshots: `node tools/shoot.mjs <html file> <output prefix> [--w=1440,390] [--full] [--click=css] [--reduced]`,
  then OPEN the PNG with the Read tool and judge it. Put shots in `design/shots/`.
- Python is not available here. Use Node. `ffmpeg` is available.
