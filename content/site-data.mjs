// Azure Haven: single source of facts for the rebuilt site.
// Every value is taken from the original page (reference/original-home.html and
// reference/original-screens/dlg-*.png) or from BRIEF.md corrections. Nothing is invented.
// Azure Haven is a fictional property. Currency is US dollars (USD), decided by the owner on 2026-12-17.
// Numbers are exactly as on the original; render as "US$1,240". Never convert, never print a bare "$".
// Comments beside values mark where the original is ambiguous or where a correction applies.

function deepFreeze(value) {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

const siteData = {
  currency: "USD",
  priceNotice: "Prices are in US dollars (USD).",

  brand: {
    name: "Azure Haven",
    tagline: "Coastal wellness retreat in Negril, Jamaica",
    location: "Negril, Jamaica",
    title: "Azure Haven — Coastal Wellness Retreat, Jamaica",
    description:
      "A boutique coastal hotel and wellness retreat in Negril, Jamaica. Holiday packages, oceanfront suites, the Bath House spa and dining on the water’s edge.",
    footerBlurb:
      "Thirty-one suites on a half-mile of quiet Jamaican coast. A salt-water spa, a kitchen that cooks what the island gives, and very little else asked of you.",
    copyright: "© 2026 Azure Haven. All rights reserved.",
    // Fictional property. Original facts are sample data (see WI-12, WI-27 in the catalogue).
    fictional: true,
  },

  hero: {
    headline: "Where the Caribbean keeps its own time.",
    body: "A boutique coastal retreat of thirty-one suites, a salt-water spa and a kitchen that cooks whatever the boats bring in that morning.",
    // Corrected: "Best rate, booked direct" dropped (unsupported). Cancellation stated in full per brief.
    trust: [
      "Free cancellation up to seven days before arrival",
      // Travel time set by the owner on 2026-12-17, from published estimates (the original said 35 min).
      "About 90 minutes from Montego Bay",
    ],
    ctas: [
      { label: "See holiday offers", href: "#offers" },
      { label: "Explore the suites", href: "#rooms" },
    ],
  },

  // Owner's decision, 2026-12-17: every page says that this is a demonstration. One text per build target, because a ticket
  // raised on the connected build does reach the Haven's guest desk. {phone} is contact.phone (src/lib/demo-notice.mjs).
  demoNotice: {
    public: "Azure Haven is a demonstration site. Requests are not monitored. For real enquiries, call {phone}.",
    connected: "Azure Haven is a demonstration site. For real enquiries, call {phone}.",
  },

  contact: {
    address: "Norman Manley Boulevard, Negril, Jamaica",
    // Phone supplied by the owner on 2026-12-17. The .example emails are placeholders; owner to confirm before real use.
    phone: "+1 (876) 899-5492",
    phoneHref: "tel:+18768995492",
    email: "stay@azurehaven.example",
    emailHref: "mailto:stay@azurehaven.example",
    emailNote: "(example address)", // printed after every email address: .example never receives mail
    eventsEmail: "events@azurehaven.example",
    eventsEmailNote: "(example address)", // printed after the events address, as emailNote is after the stay address (Wren reads it)
    frontDesk: "Open 24 hours",
    formHeading: "Ask the front desk",
    // "A person replies, usually the same day" was an unsupported promise (WI-11d): removed by the owner, 2026-12-17.
    formCopy:
      "Weddings, retreats, boardroom days, transfers — or anything the concierge could not answer.",
    formFields: ["Name", "Email", "Message"],
    formSubmitLabel: "Open in my email app",
  },

  hours: [
    { place: "Front desk", display: "Open 24 hours" },
    { place: "The Bath House (spa)", display: "8:00 am – 8:00 pm" },
    // Hours for The Cascade are shown on the original contact block.
    { place: "The Cascade (dinner)", display: "6:00 pm – 10:30 pm" },
    // No hours published for Firefly Beach Kitchen ("Lunch" only) or Sorrel & Sea Moss ("All day").
  ],

  stays: [
    {
      id: "driftwood-studio",
      name: "Driftwood Studio",
      category: "Solo",
      guests: 1, // Original prints "1 guests"; corrected to "1 guest".
      sizeM2: 38,
      price: 420,
      priceLabel: null,
      priceUnit: "per night", // Dialog: "per night · sleeps 1"
      description:
        "A quiet studio for one, with a writing desk facing the water, a record player and a garden shower.",
      amenities: ["Garden shower", "Writing desk", "Record player"],
      photo: "photo-11",
    },
    {
      id: "sea-grape-suite",
      name: "Sea Grape Suite",
      category: "Couples",
      guests: 2,
      sizeM2: 62,
      price: 680,
      priceLabel: null,
      priceUnit: "per night",
      description:
        "Oceanfront king suite with a private terrace, an outdoor rain shower and a hammock strung between two sea grape trees.",
      amenities: ["Oceanfront terrace", "Outdoor rain shower", "King bed"],
      photo: "photo-10",
    },
    {
      id: "mango-walk-villa",
      name: "Mango Walk Villa",
      category: "Families",
      guests: 5, // FAQ: "family villas sleep up to five"
      sizeM2: 110,
      price: 1240,
      priceLabel: null,
      priceUnit: "per night",
      description:
        "Two bedrooms, a shaded verandah and a plunge pool the children will not want to leave. Steps from the family beach.",
      amenities: ["Two bedrooms", "Plunge pool", "Verandah dining"],
      // photo-12 is the interior. photo-09 (exterior) is the alternative per the brief.
      photo: "photo-12",
    },
    {
      id: "blue-mahoe-house",
      name: "Blue Mahoe House",
      category: "Business",
      guests: 8,
      sizeM2: 180,
      price: 1960,
      priceLabel: null,
      priceUnit: "per night",
      description:
        "A private residence with a boardroom, fibre connection and a chef on request — built for retreats and off-sites.",
      // The original's hidden record says "Boardroom for 12", but its visible FAQ says twenty for a boardroom day. Only the visible figure is published here; owner to settle.
      amenities: ["Boardroom", "Fibre Wi-Fi", "Chef on request"],
      photo: "photo-04", // Tight crop only, per brief.
    },
  ],

  packages: [
    {
      id: "new-year-on-the-terrace",
      name: "New Year on the Terrace",
      nights: 2,
      audience: "For two",
      price: 1680,
      priceLabel: "From", // Card shows "From"
      priceUnit: "for two", // Dialog: "2 nights · 1,680 for two"
      badge: "Two nights only",
      description:
        "A terrace dinner, a live mento band, and a midnight swim to open the year in the warmest water of the season.",
      photo: "photo-05",
    },
    {
      id: "twelve-days-of-haven",
      name: "Twelve Days of Haven",
      nights: 3, // Name says twelve days; the package is three nights. Show "3 nights" beside the name.
      audience: "For two",
      price: 2140,
      priceLabel: "From",
      priceUnit: "for two",
      badge: "Save 15%",
      description:
        "Three nights for two with a twilight couples’ massage and a Jamaican cocoa, sorrel and Blue Mountain coffee tasting led by our culinary host.",
      // Brief gives no photo for this package. photo-10 (couples' room) chosen from the 13 allowed.
      photo: "photo-10",
    },
    {
      id: "the-solstice-wellness-package",
      name: "The Solstice Wellness Package",
      nights: 5,
      audience: "For two",
      price: 2950,
      priceLabel: "From",
      priceUnit: "for two",
      badge: "Save 20%",
      description:
        "Five nights of salt, cedar and slow mornings, with a daily ritual at the Bath House and sunrise yoga on the upper deck.",
      photo: "photo-06",
    },
    {
      id: "festive-family-escape",
      name: "Festive Family Escape",
      nights: 4,
      audience: "Family villa", // Original gives occupancy as "Family villa", not "for two".
      price: 4180,
      priceLabel: "From",
      // Null: no unit stated for a family villa. "for two" would be wrong. Owner to confirm the basis.
      priceUnit: null,
      badge: "Holiday favourite",
      description:
        "A two-bedroom villa, the Little Turtle programme every morning, and Christmas Eve dinner beneath the almond trees.",
      // Little Turtle programme has no stated time (WI-06, WI-24).
      photo: "photo-09",
    },
  ],

  packagesIntro: {
    heading: "Holiday season",
    subheading: "Four ways to spend December on the coast",
    body:
      "Packages run from 12 December to 6 January. Rates are for two unless the package says otherwise, and every one includes breakfast on the terrace.",
    // The year is not stated on the original (WI-16). Owner to confirm the season dates.
    periodNote: "No year is stated for the holiday period.",
  },

  treatments: [
    {
      id: "sunrise-sound-bath",
      name: "Sunrise Sound Bath",
      durationMinutes: 45,
      price: 90,
      priceLabel: null,
      // Dialog verified: "per guest".
      priceUnit: "per guest",
      description: "Bowls and chimes on the upper deck as the light comes up.",
      photo: "photo-01", // First light, per brief (the catamaran is photo-05).
    },
    {
      id: "blue-mountain-coffee-scrub",
      name: "Blue Mountain Coffee Scrub",
      durationMinutes: 60,
      price: 120,
      priceLabel: null,
      // Unit not verified: only the Sunrise Sound Bath dialog says "per guest".
      priceUnit: null,
      description: "Island-grown grounds, cane sugar and coconut oil to wake the skin.",
      photo: "photo-07",
    },
    {
      id: "sea-moss-body-wrap",
      name: "Sea Moss Body Wrap",
      durationMinutes: 60,
      price: 140,
      priceLabel: null,
      priceUnit: null, // Unit not verified.
      description: "Sea moss, aloe and cool linen — the island’s oldest remedy.",
      photo: "photo-07",
    },
    {
      id: "bamboo-deep-tissue",
      name: "Bamboo Deep Tissue",
      durationMinutes: 75,
      price: 160,
      priceLabel: null,
      priceUnit: null, // Unit not verified.
      description: "Warm bamboo rolling and firm pressure for travel-tired shoulders.",
      photo: "photo-07",
    },
    {
      id: "salt-and-cedar-ritual",
      name: "Salt & Cedar Ritual",
      durationMinutes: 90,
      price: 185,
      priceLabel: null,
      priceUnit: null, // Unit not verified.
      description: "Warm salt poultice, cedar steam and a slow full-body massage.",
      photo: "photo-07",
    },
    {
      id: "twilight-couples-massage",
      name: "Twilight Couples’ Massage",
      durationMinutes: 90,
      price: 340,
      priceLabel: null,
      // Null: the original does not say whether $340 is per couple or per person (WI-10).
      priceUnit: null,
      // Unit unknown (per couple or per person). Guests are told it is to be confirmed (booking-core quote); no internal note
      // is kept in the data, because the whole data is inlined into every page.
      description: "Two therapists, louvered shadows and the sound of the sea.",
      photo: "photo-07",
    },
  ],

  spa: {
    // Corrected: "12 spa rituals" is wrong. Six treatments in six treatment rooms.
    // "Guests staying with us book at reception" is removed (contradicts the reservation route).
    eyebrow: "The Bath House",
    heading: "Salt, cedar and the sound of the sea",
    body:
      "Six treatment rooms behind louvered shutters, an outdoor soaking pool and a team that works with what the island grows — sea moss, Blue Mountain coffee, cedar and salt. Day guests are welcome by appointment.",
    // Day-guest rule from the FAQ. "Book at least a day ahead in holiday season."
    dayGuestNote: "Day guests are welcome by appointment, subject to availability.",
  },

  outlets: [
    {
      id: "sorrel-and-sea-moss",
      name: "Sorrel & Sea Moss",
      meal: "All day",
      hours: null, // Not published.
      rating: 4.9,
      reviews: 168,
      price: 45,
      priceLabel: "From",
      // Dialog verified: "per guest". Card says "from".
      priceUnit: "per guest",
      description:
        "Cold-pressed sorrel, soursop, golden apple and coconut water, plus sea moss smoothies from the garden. Nothing stronger than ginger.",
      // generated-13.png is the only permitted generated image (sorrel, sea moss, fruit on a verandah).
      photo: "verandah",
    },
    {
      id: "the-cascade",
      name: "The Cascade",
      meal: "Evening",
      hours: "6:00 pm – 10:30 pm",
      rating: 5.0,
      reviews: 214,
      price: 145,
      priceLabel: "From",
      // Unit not verified: only the Sorrel & Sea Moss dialog says "per guest".
      priceUnit: null,
      description:
        "Seven courses of Jamaican farm and sea — ackee and callaloo, pimento-smoked snapper, breadfruit roasted over wood, and fruit picked that morning on the property.",
      // Crop to the plate. Never show wine: the kitchen is alcohol-free.
      photo: "cascade-plate",
    },
    {
      id: "firefly-beach-kitchen",
      name: "Firefly Beach Kitchen",
      meal: "Lunch",
      hours: null, // Not published.
      rating: 5.0,
      reviews: 143,
      price: 85,
      priceLabel: "From",
      priceUnit: null, // Unit not verified.
      description:
        "Lunch in the sand: grilled snapper with coconut rice, roast breadfruit, and mango and pineapple cut to order. No shoes required.",
      photo: "photo-05",
    },
  ],

  dining: {
    eyebrow: "Dining",
    // "Five-star dining" dropped: no rating body is named (WI-11a).
    heading: "Grown on the island",
    body:
      "A plant-forward, alcohol-free kitchen. Fruit picked that morning, ground provisions from Negril’s small farms and fish landed at first light — served where the sea meets the sand.",
  },

  experiences: [
    {
      id: "blue-hole-and-falls",
      name: "Blue Hole & Falls",
      duration: "Half day",
      price: 165,
      priceLabel: null,
      // Null: no dialog captured and no unit stated on the original.
      priceUnit: null,
      description: "A guided morning at the falls, with a picnic packed by the kitchen.",
      // Blue Hole is in the brief's photo-08 row ("sea texture, evening, Blue Hole").
      photo: "photo-08",
    },
    {
      id: "sunrise-catamaran",
      name: "Sunrise Catamaran",
      duration: "3 hours",
      price: 145,
      priceLabel: null,
      priceUnit: null, // As above.
      description: "Leave at first light for the reef, back in time for breakfast.",
      photo: "photo-05",
    },
    {
      id: "yard-cooking-class",
      name: "Yard Cooking Class",
      duration: "5 hours",
      price: 110,
      priceLabel: null,
      priceUnit: null, // As above.
      // One class with three stages ("market at eight, cook at eleven, eat at one"), never three start times. Five hours:
      // set by the owner on 2026-12-17 to match those stages (the original said 4 hours).
      description: "Market at eight, cook at eleven, eat at one — with Chef Orville.",
      photo: "verandah",
    },
  ],

  experiencesIntro: {
    heading: "Guest experiences",
    // "Arrange with the concierge" and card "Book" buttons conflict (WI-02, WI-22). Removed.
  },

  testimonials: [
    {
      id: "denise-a-kingston",
      quote:
        "We came back every afternoon for the sorrel and the sea moss — the ginger shot woke us better than coffee.",
      outletId: "sorrel-and-sea-moss", // from the original's own record
      guest: "Denise A.",
      from: "Kingston",
    },
    {
      id: "marisol-r-new-york",
      // Rendered page reads "we ate callaloo". The catalogue has "we are". Rendered text used.
      quote:
        "Every plate tasted like the island — we ate callaloo, breadfruit and soursop we had never heard of, and loved all of it.",
      outletId: "the-cascade",
      guest: "Marisol R.",
      from: "New York",
    },
    {
      id: "jonas-m-copenhagen",
      quote:
        "The freshest fruit I have had in years, served on a table in the sand with the sea at our ankles.",
      outletId: "firefly-beach-kitchen",
      guest: "Jonas M.",
      from: "Copenhagen",
    },
  ],

  // The "guest from Kingston" quote on the About section. Unnamed and unverified.
  // "Verified after departure" label dropped: the method is not stated (WI-11e).
  quoteFromKingston: {
    id: "guest-from-kingston-february",
    quote:
      "The quietest week we have had in years. We came for the spa and stayed an extra three days for the breakfast.",
    attribution: "A guest from Kingston, February",
  },

  faq: {
    lead: {
      kicker: "Before you arrive",
      heading: "The questions guests ask most",
      // "the concierge is awake" refers to the AI chat widget "Wren" (WI-14). Its AI status is not disclosed on the page.
      footer: "Anything else, ask the front desk. It is open 24 hours.",
    },
    items: [
      {
        id: "check-in-and-check-out",
        question: "What time is check-in and check-out?",
        answer:
          "Check-in from 3:00 pm and check-out by 11:00 am. Early arrival and late departure can usually be arranged. Phone the front desk the day before you travel.",
        // "usually" is not a policy. No fee or condition is stated (WI-08).
      },
      {
        id: "airport-transfers",
        question: "Do you offer airport transfers?",
        answer:
          "Yes. We meet guests at Montego Bay (MBJ) and drive you to the Haven in about 90 minutes. Add a transfer to your reservation request, or ask the front desk.",
        // No transfer price, vehicle or booking option shown (WI-18).
      },
      {
        id: "spa-day-guests",
        question: "Is the spa open to guests who are not staying?",
        answer:
          "The Bath House welcomes day guests by appointment, subject to availability. Book at least a day ahead in holiday season.",
      },
      {
        id: "children",
        question: "Are children welcome?",
        answer:
          "Very. The Little Turtle programme runs every morning in holiday season, and family villas sleep up to five.",
        // Programme has no stated time or price (WI-06, WI-24).
      },
      {
        id: "cancellation-policy",
        question: "What is the cancellation policy?",
        answer:
          "Free cancellation up to seven days before arrival. Inside seven days, the first night is retained.",
        // Whether this applies to packages, spa, dining and experiences is not stated (WI-04, CX-03).
      },
      {
        id: "events-and-weddings",
        question: "Can I host a business function or a wedding?",
        answer:
          "Blue Mahoe House holds twenty for a boardroom day and sixty for a reception. For the events pack, phone the front desk on +1 (876) 899-5492 and we will send it to you. events@azurehaven.example is an example address in this demo.",
        // Event pricing not stated.
      },
      {
        id: "wifi-and-work",
        question: "Is there Wi-Fi and somewhere to work?",
        answer:
          "Fibre Wi-Fi throughout, a quiet library, and two desks in Blue Mahoe House for guests who need to take a call.",
      },
      {
        id: "what-to-pack",
        question: "What should I pack?",
        answer:
          "Linen, sandals and one collared shirt for dinner. We keep towels, reef-safe sunscreen and hats at the pool.",
      },
    ],
  },

  haven: {
    eyebrow: "The Haven",
    // Original heading: "A house that was always meant to be quiet".
    heading: "A house that was always meant to be quiet",
    body:
      "Azure Haven began as a family house on a stretch of Negril coast too rocky for the crowds. It is still run by the same family, now with thirty-one suites, a spa built into the old cistern, and a kitchen that buys from whichever boat comes in first.",
  },

  stats: [
    { value: "31", label: "Suites and villas" },
    // Corrected: "12 Spa rituals" is wrong. Six treatments, six treatment rooms. Never print 12.
    { value: "6", label: "Spa treatments, in six treatment rooms" },
    { value: "½ mile", label: "Of quiet coast" },
    // Travel time set by the owner on 2026-12-17, from published estimates (the original said 35 min).
    { value: "90 min", label: "From Montego Bay, roughly" },
  ],

  // Eight-stop day, from BRIEF.md. Sort minutes are used for ordering only.
  dayTimeline: [
    {
      timeLabel: "First light",
      sortMinutes: 330, // 5:30 am. Sort key only. The original publishes no time for first light.
      title: "First light",
      line: "The catamaran leaves for the reef, and the sound bath starts as the light comes up.",
      link: { label: "See the experiences", href: "#experiences" },
      // Sound bath is in the spa section and the catamaran in experiences. Link covers the catamaran.
      photo: "photo-01",
    },
    {
      timeLabel: "8 am",
      sortMinutes: 480,
      title: "The Bath House opens",
      line: "The spa opens at eight, and the cooking class goes to market with Chef Orville.",
      link: { label: "Visit the Bath House", href: "#spa" },
      photo: "photo-07",
    },
    {
      timeLabel: "11 am",
      sortMinutes: 660,
      title: "Check-out, and the class cooks",
      line: "Check-out is by 11:00 am. The cooking class is at the stove.",
      link: { label: "See the cooking class", href: "#experiences" },
      photo: "verandah",
    },
    {
      timeLabel: "1 pm",
      sortMinutes: 780,
      title: "Lunch at Firefly",
      line: "The class sits down to eat, and Firefly Beach Kitchen serves lunch on the sand.",
      // No lunch hours published for Firefly (WI-06).
      link: { label: "See the dining", href: "#dining" },
      photo: "photo-05",
    },
    {
      timeLabel: "3 pm",
      sortMinutes: 900,
      title: "Check-in",
      line: "Check-in from 3:00 pm.",
      link: { label: "See the suites", href: "#rooms" },
      photo: "photo-12",
    },
    {
      timeLabel: "6 pm",
      sortMinutes: 1080,
      title: "The Cascade opens",
      line: "Seven courses, served from 6:00 pm to 10:30 pm.",
      link: { label: "See The Cascade", href: "#outlet-the-cascade" },
      photo: "cascade-plate",
    },
    {
      timeLabel: "8 pm",
      sortMinutes: 1200,
      title: "The Bath House closes",
      line: "The Bath House closes at 8:00 pm.",
      link: { label: "See the treatments", href: "#spa" },
      photo: "photo-08",
    },
    {
      timeLabel: "Night",
      sortMinutes: 1380, // 11 pm. Sort key only. The original says only "open 24 hours".
      title: "Night",
      line: "The front desk is open 24 hours.",
      link: { label: "Contact the front desk", href: "#contact" },
      photo: "photo-09",
    },
  ],

  policies: {
    checkIn: "3:00 pm", // "Check-in from 3:00 pm" (FAQ)
    checkOut: "11:00 am", // "check-out by 11:00 am" (FAQ)
    frontDesk: "Open 24 hours",
    earlyArrival:
      "Early arrival and late departure can usually be arranged. Phone the front desk the day before you travel.",
    cancellation:
      "Free cancellation up to seven days before arrival. Inside seven days, the first night is retained.",
    // Scope unknown. The original does not say whether this applies to packages, treatments, dining or experiences.
    cancellationScope: null,
    // The one sentence every page uses about packages, treatments, tables and experiences. Shared, so the wording cannot drift.
    cancellationScopeNote: "Our cancellation policy covers stays only. Ask the front desk about packages, treatments, tables and experiences.",
    packagesPeriod: "Packages run from 12 December to 6 January.",
    packagesRates: "Rates are for two unless the package says otherwise.",
    packagesInclude: "Every package includes breakfast on the terrace.",
    // Reservation request is the one booking route everywhere. Original Reserve buttons point to #contact.
    reservation: {
      route: "reservation request",
      heading: "Tell us when you would like to come",
      // One text per build target: on the connected build the request and the guest's note are sent too (src/lib/demo-notice.mjs).
      body: {
        public: "We ask for a name, an email and a phone number, and nothing more.",
        connected: "We ask for a name, an email and a phone number, with your request and a note if you want to add one.",
      },
      requestFields: ["Name", "Email", "Phone number"],
      // Original dialog ("Sign in to confirm", guest account) dropped: this site has no accounts; one route only.
    },
    // Currency decided by the owner 2026-12-17: USD.
    currency: { symbol: "US$", code: "USD", notice: "Prices are in US dollars (USD)." },
    // No taxes, service charge, deposit, payment method, pet, child-age or ID policy is published.
    taxesAndFees: null,
    deposit: null,
    paymentMethods: null,
  },

  nav: {
    items: [
      { label: "Holiday Offers", href: "#offers" },
      { label: "Rooms & Suites", href: "#rooms" },
      { label: "Spa & Wellness", href: "#spa" },
      { label: "Dining", href: "#dining" },
      { label: "Guest FAQ", href: "#faq" },
      { label: "Contact", href: "#contact" },
    ],
    // Original targets #contact. Brief makes the reservation request flow the one booking route.
    // "#reserve" is a placeholder for the page builder to confirm.
    reserve: { label: "Reserve", href: "#reserve" },
    // Omitted by design: "My stays" and "Sign in" (account area not part of this site),
    // "Accessibility" (links to contact; no statement exists), "Cancellation policy" (links to FAQ).
  },
};

export default deepFreeze(siteData);
