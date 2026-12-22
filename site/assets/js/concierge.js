/* Wren: searches the answers this site has published, in the browser. Not a person and not an AI.
   Classic deferred script, IIFE, shares only window.AH. No fetch(), no network, no styling opinions:
   it builds markup with class names and attributes only (see design/pages/concierge.md for the CSS it needs).
   Also loadable in Node for tests (module.exports guard): require() it and call AH.concierge.createEngine(data). */
(function () {
  'use strict'

  var HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined'
  var AH = HAS_DOM ? (window.AH = window.AH || {}) : {}

  /* ---------------------------------------------------------------- text analysis */

  var STOP = {}
  ;('a an the and or but if so then than that this these those it its is are was were be been being am do does did done have has had having ' +
    'i me my mine we us our ours you your yours he she they them their there here of to in on at for from by with as into onto about ' +
    'can could would should will shall may might must just also very really quite ' +
    'what whats which who whom whose how where why ' +
    'please pls thanks thank thx hi hello hey hiya good morning afternoon evening wren ' +
    'want wanna like love need looking look wonder wondering know tell say ask asking question questions info information detail details ' +
    'some any anything something someone anyone thing things lot lots bit little much many more most other another ' +
    'get got go going gonna let lets make makes see sure ok okay yes no not dont doesnt isnt arent cant cannot wont ' +
    'azure hotel resort place property website site page staff team ' +
    'am pm im ive id ill youre theres any one two same still yet ever always only really actually ' +
    'tonight today tomorrow small young traveling travel').split(' ').forEach(function (w) { if (w) STOP[w] = 1 })

  var WORD_MAP = {
    // British, American and Jamaican spellings and short forms
    taxes: 'tax', // stem() would give "taxe"
    colour: 'color', favourite: 'favorite', programme: 'program', centre: 'center', fibre: 'fiber', travelling: 'traveling',
    traveller: 'traveler', organise: 'organize', licence: 'license', enquire: 'inquire', enquiry: 'inquiry', grey: 'gray',
    cancelled: 'cancel', cancelling: 'cancel', canceled: 'cancel', canceling: 'cancel', cancelation: 'cancellation',
    yaad: 'yard', mobay: 'mbj', xmas: 'christmas', nite: 'night', nights: 'night', bathhouse: 'bathhouse',
    teen: 'child', teens: 'child', teenager: 'child', teenagers: 'child', youngsters: 'child', toddlers: 'child',
    wifi: 'wifi', hotspot: 'wifi', ensuite: 'room',
    // number words that appear in the published answers
    three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12',
    twenty: '20', thirty: '30', sixty: '60', eleven: '11'
  }

  // Common English words that are not this site's vocabulary. They are spelled right, so the typo repair leaves them alone:
  // "start" is not a typo of "star" (reviews), nor "service" of "serve".
  var COMMON = {}
  ;('along around battery begin beginning bench block brand brown burning cable carry certain channel chapter chicken ' +
    'cleaner connect contain content crown current dancing deliver diver diving feeling festival fight finger found ' +
    'fountain glass guess heating horse interest leather maintain mention mouse normal north paper personal plane police ' +
    'process reason receive remain remember remove right round server service serving session shake share sharp short sight ' +
    'singer smooth snorkel snorkeling speed spend stage stair stand start station steak steal stock stone store storm story ' +
    'strange stream street strong surprise teach tight timer toast towel tower trail train vending village waiter weather ' +
    'white reading theater babysitter babysitting childcare kayak kayaking manicure pedicure rental').split(' ').forEach(function (w) { COMMON[w] = 1 })

  // "Do you offer X?", "Is X included?": these words say nothing about X, so they never choose an answer by themselves.
  var FILLER = {}
  ;('provide provides provided providing offering offerings offered include includes included including inclusive inclusion inclusions ' +
    'comes covered supply supplies supplied feature features').split(' ').forEach(function (w) { FILLER[w] = 1 })
  // "offer" the verb ("do you offer", "the spa offers") is filler; the noun ("any offers", "a special offer") is the packages.
  var OFFER_VERB = /\b(you|we|they|it|he|she|hotel|resort|haven|property|spa|house|villa|suite|studio|restaurant|kitchen|bar|staff|team|to|also|still|even|currently|not|dont|doesnt) (offers?)\b/g

  // Phrase rewrites run on the lower-cased, accent-stripped text before it is split into words.
  var PHRASES = [
    [/\bwi[\s-]?fi\b/g, ' wifi '],
    [/\bcheck[\s-]?ins?\b/g, ' checkin '],
    [/\bcheck[\s-]?outs?\b/g, ' checkin '],
    [/\bcheckouts?\b/g, ' checkin '],
    [/\bbath[\s-]?houses?\b/g, ' bathhouse '],
    [/\b(pick|picking)[\s-]?ups?\b/g, ' transfer '],
    [/\bpick (me|us|you|them|him|her) up\b/g, ' transfer '],
    [/\bdrop[\s-]?offs?\b/g, ' transfer '],
    [/\bmontego bay\b/g, ' mbj '],
    [/\bmo bay\b/g, ' mbj '],
    [/\bsangster\b/g, ' mbj '],
    [/\bnew years?( eve)?\b/g, ' newyear '],
    [/\b(one person|by myself|on my own|just me|solo traveler|travell?ing alone)\b/g, ' solo '],
    [/\b(what('s| is)? there to do|what can (i|we) do|anything to do)\b/g, ' activity '],
    [/\bnye\b/g, ' newyear '],
    [/\bhow much\b/g, ' price '],
    [/\bhow many (guests?|people|persons|adults|children)\b/g, ' capacity '],
    [/\bhow far\b/g, ' distance '],
    [/\bhow (do|can|would) (i|we) get (there|here|to)\b/g, ' directions '],
    [/\bgetting (there|here|to)\b/g, ' directions '],
    [/\bwhere (is|are|s)\b/g, ' location '],
    [/\b(day|casual) (guests?|visitors?|visits?|pass(es)?)\b/g, ' dayguest '],
    [/\bnon[\s-]?(guests?|residents?)\b/g, ' dayguest '],
    [/\b(not|n t|isn t|aren t) staying\b/g, ' dayguest '],
    [/\bwithout staying\b/g, ' dayguest '],
    [/\bwalk[\s-]?ins?\b/g, ' dayguest '],
    [/\bsound[\s-]?bath\b/g, ' soundbath '],
    [/\bsea[\s-]?moss\b/g, ' seamoss '],
    [/\bfront desk\b/g, ' frontdesk '],
    [/\breception desk\b/g, ' frontdesk '],
    [/\bmoney back\b/g, ' refund '],
    [/\bthings to do\b/g, ' activity '],
    [/\bwhat to (wear|pack|bring)\b/g, ' pack '],
    [/\bnothing to do\b/g, ' activity '],
    [/\bu\.?s\.? dollars?\b/g, ' usd '],
    [/\bjamaican (dollars?|money|currency)\b/g, ' jmd '],
    [/\bj\$/g, ' jmd '],
    [/(\bu\.?s\.?\s?)?\$/g, ' usd '],
    [/\bsun[\s-]?screen\b/g, ' sunscreen '],
    [/\b(pets?|dogs?|cats?|puppy|puppies|kitten)\b/g, ' pet ']
  ]

  // Words that mean the same thing for this site. First word is the canonical token.
  var GROUPS = [
    ['transfer', 'airport', 'shuttle', 'taxi', 'mbj', 'driver', 'drive', 'ride', 'transport', 'transportation', 'pickup', 'car'],
    ['child', 'children', 'kid', 'baby', 'babies', 'infant', 'minor', 'juvenile'],
    ['price', 'cost', 'rate', 'fee', 'tariff', 'pricing', 'pricey', 'expensive', 'cheap', 'cheaper', 'cheapest', 'afford', 'affordable', 'budget'],
    ['room', 'suite', 'villa', 'accommodation', 'accommodations', 'lodging', 'bedroom', 'stay', 'sleep', 'sleeps', 'bed'],
    ['wifi', 'internet', 'wireless', 'broadband', 'online', 'connection', 'signal'],
    ['work', 'laptop', 'remote', 'workspace', 'office'],
    ['event', 'wedding', 'reception', 'conference', 'meeting', 'venue', 'function', 'corporate', 'offsite', 'party', 'celebration', 'marry', 'married'],
    ['cancel', 'cancellation', 'refund', 'reimburse'],
    ['pack', 'bring', 'wear', 'dress', 'clothes', 'clothing', 'luggage', 'attire', 'sandal', 'sunscreen', 'hat'],
    ['massage', 'treatment', 'scrub', 'wrap', 'ritual', 'therapy', 'therapist', 'bodywork', 'rubdown', 'pamper'],
    ['spa', 'bathhouse'],
    ['dine', 'dining', 'restaurant', 'eat', 'food', 'meal', 'cuisine', 'menu', 'eatery', 'hungry'],
    ['drink', 'beverage', 'juice', 'smoothie', 'refreshment'],
    ['alcohol', 'wine', 'beer', 'rum', 'liquor', 'cocktail', 'bar', 'spirits', 'booze', 'champagne'],
    ['plant', 'vegan', 'vegetarian', 'meatless'],
    ['tour', 'excursion', 'trip', 'activity', 'experience', 'adventure', 'outing', 'sightseeing'],
    ['boat', 'catamaran', 'sail', 'sailing', 'cruise'],
    ['fall', 'waterfall', 'cascade'],
    ['cook', 'class', 'lesson', 'chef', 'orville'],
    ['time', 'when', 'hour', 'schedule', 'clock', 'timing'],
    ['open', 'close', 'opening', 'closing'],
    ['phone', 'telephone', 'tel', 'ring', 'dial', 'call', 'number'],
    ['email', 'mail', 'message', 'write', 'contact'],
    ['location', 'address', 'directions', 'map', 'located', 'situated', 'find', 'negril', 'distance'],
    ['reserve', 'book', 'reservation', 'availability', 'available', 'vacancy'],
    ['checkin', 'arrive', 'depart', 'departure'],
    ['currency', 'dollar', 'jmd', 'usd', 'currencies'],
    ['family', 'families'],
    ['couple', 'couples'],
    ['solo', 'alone', 'single'],
    ['beach', 'sand', 'shore', 'seaside', 'coast'],
    ['pool', 'swim', 'swimming', 'plunge', 'soak'],
    ['review', 'rating', 'rated', 'stars', 'star', 'reviews'],
        ['policy', 'policies', 'rule', 'rules'],
    ['include', 'included', 'includes', 'inclusive', 'comes', 'covered'],
    ['christmas', 'festive', 'holiday', 'holidays'],
    ['early', 'earlier'],
    ['late', 'later']
  ]

  function foldAccents(s) {
    return s.normalize ? s.normalize('NFD').replace(/[̀-ͯ]/g, '') : s
  }

  function stem(w) {
    if (w.length <= 3 || /^\d/.test(w)) return w
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y'
    if (w.length > 5 && /ing$/.test(w)) return undouble(w.slice(0, -3))
    if (w.length > 4 && /ed$/.test(w)) return undouble(w.slice(0, -2))
    if (/(ss|us|is)$/.test(w)) return w
    if (/s$/.test(w)) return w.slice(0, -1)
    return w
  }
  function undouble(w) {
    return /([bdglmnprt])\1$/.test(w) ? w.slice(0, -1) : w
  }

  var CANON = {}
  GROUPS.forEach(function (g) {
    var head = stem(g[0])
    g.forEach(function (w) {
      var s = stem(WORD_MAP[w] || w)
      CANON[s] = head
      CANON[w] = head
    })
  })

  // Returns canonical, stemmed, de-stopped tokens (before typo repair).
  function rawTokens(text) {
    var s = foldAccents(String(text == null ? '' : text).toLowerCase())
    s = s.replace(/(\w)[‘’`'](\w)/g, '$1$2').replace(/[‘’`']/g, ' ').replace(/&/g, ' and ')
    s = s.replace(OFFER_VERB, '$1 provide')
    PHRASES.forEach(function (p) { s = s.replace(p[0], p[1]) })
    var words = s.replace(/[^a-z0-9$]+/g, ' ').trim().split(' ')
    var out = []
    words.forEach(function (w) {
      if (!w) return
      if (WORD_MAP[w]) w = WORD_MAP[w]
      if (STOP[w]) return
      out.push(w)
    })
    return out
  }

  function canon(w) {
    var s = stem(w)
    return CANON[w] || CANON[s] || s
  }

  // Optimal string alignment distance, bounded.
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1
    var prev2 = null
    var prev = []
    var i
    var j
    for (j = 0; j <= b.length; j++) prev[j] = j
    for (i = 1; i <= a.length; i++) {
      var cur = [i]
      var rowMin = i
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
        if (prev2 && i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) {
          v = Math.min(v, prev2[j - 2] + 1)
        }
        cur[j] = v
        if (v < rowMin) rowMin = v
      }
      if (rowMin > max) return max + 1
      prev2 = prev
      prev = cur
    }
    return prev[b.length]
  }

  /* ---------------------------------------------------------------- the published answers */

  function money(n) {
    return 'US$' + Number(n).toLocaleString('en-US')
  }

  function plain(s) {
    // The data still says "concierge" and "when you book" in places; the site has one route, the front desk and reserve page.
    return String(s || '')
      .replace(/\bthe concierge\b/gi, 'the front desk')
      .replace(/\bconcierge\b/gi, 'front desk')
      .replace(/\bwhen you book\b/gi, 'when you reserve')
  }

  function list(items) {
    if (items.length < 2) return items.join('')
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]
  }

  var NOTE_CURRENCY = 'Prices are in US dollars (USD).'

  /** An outlet's meal. Without hours in the data it is called a menu ("All-day menu"), so it cannot be read as hours. */
  function mealLabel(o) { return o.hours ? o.meal : o.meal.replace(/^all day$/i, 'All-day') + ' menu' }

  var MEAL_WORD_RE = /\b(breakfast|brunch|lunch|dinner|supper)\b/
  /** The meal words an outlet is found by: only the meals the site publishes for that outlet (its meal label, and a meal
      named in its own hours, such as "The Cascade (dinner)"). "Dinner" must find The Cascade, not the all-day kitchen, and no
      unpublished meal (breakfast or brunch at Sorrel & Sea Moss) is ever a keyword. */
  function outletMealWords(o, hours) {
    var words = [String(o.meal || '').toLowerCase()]
    ;(hours || []).forEach(function (h) {
      var place = String(h.place || '').toLowerCase()
      var m = place.indexOf(String(o.name).toLowerCase()) === 0 && MEAL_WORD_RE.exec(place)
      if (m) words.push(m[1])
    })
    return words.join(' ')
  }

  /** "8:00 am" -> "8 am". */
  function shortTime(t) { return String(t).replace(/:00\s*/, ' ') }
  /** ["8 am", "11 am", "1 pm"] -> "8 am, 11 am or 1 pm". */
  function orList(items) {
    if (items.length < 2) return items.join('')
    return items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1]
  }
  /** The unit of an item's price, or, when the data does not state it, what the guest is told (never a multiplied total). */
  function unitWords(item) {
    return item.priceUnit ? ' ' + item.priceUnit : ' (price per person or per group to be confirmed)'
  }
  /** Cooking-class style items: start times, read as start times, with the duration. */
  function startsLine(item) {
    if (!item.startTimes || !item.startTimes.length) return ''
    return 'Starts ' + orList(item.startTimes.map(shortTime)) + ' · takes ' + String(item.duration).toLowerCase() + '.'
  }

  /** The email address as it is printed: with its "(example address)" note. */
  function emailText(c) { return c.email + (c.emailNote ? ' ' + c.emailNote : '') }
  function frontDeskLine(contact) {
    var c = contact || {}
    return 'The front desk is open 24 hours' + (c.phone ? ': phone ' + c.phone : '') + (c.email ? (c.phone ? ' or' : ':') + ' email ' + emailText(c) : '') + '.'
  }
  function frontDeskLinks(contact) {
    var c = contact || {}
    var links = [{ label: 'Contact the front desk', href: 'contact.html' }]
    if (c.phoneHref) links.push({ label: 'Call ' + c.phone, href: c.phoneHref })
    if (c.emailHref) links.push({ label: 'Email ' + emailText(c), href: c.emailHref })
    return links
  }

  /** The one answer to every question about cancelling, refunds or changes. The rule is joined into a single sentence that
      starts "For stays:", so it is never read without its scope, and the front desk's contacts always follow. */
  function cancellationLines(rule, scopeNote, contact) {
    var parts = String(rule || '').trim().replace(/\.$/, '').split(/\.\s+/).filter(Boolean)
    var forStays = parts.map(function (p) { return p.charAt(0).toLowerCase() + p.slice(1) }).join('; ')
    return [(forStays ? 'For stays: ' + forStays + '. ' : '') + (scopeNote || ''),
      'For events and anything else, ask the front desk too. ' + frontDeskLine(contact)]
  }

  // Builds the list of published answers from the site data. Every fact comes from `data`.
  function buildEntries(data) {
    data = data || {}
    var contact = data.contact || {}
    var entries = []
    function add(e) {
      e.lines = (e.lines || []).filter(Boolean).map(plain)
      e.links = e.links || []
      e.keys = e.keys || ''
      e.related = e.related || []
      entries.push(e)
      return e
    }
    function reserveLink(id, label) {
      return { label: label, href: 'reserve.html?item=' + encodeURIComponent(id) }
    }

    // FAQ: the published answers themselves
    var faqExtra = {
      'check-in-and-check-out': { keys: 'early arrival late departure time checkin checkout', links: [{ label: 'Read the policies', href: 'policies.html' }], related: ['hours', 'contact'] },
      'airport-transfers': { keys: 'airport mbj montego bay pickup shuttle taxi drive transfer getting here', links: [{ label: 'Request a stay with a transfer', href: 'reserve.html' }], related: ['location', 'contact'] },
      'spa-day-guests': { keys: 'spa bathhouse dayguest visitor outside guest non guest appointment', links: [{ label: 'See the Bath House', href: 'spa.html' }], related: ['spa', 'hours'] },
      children: { keys: 'children kids family little turtle program villa age', links: [{ label: 'See the family villa', href: 'stay.html' }, reserveLink('mango-walk-villa', 'Request Mango Walk Villa')], related: ['mango-walk-villa', 'festive-family-escape'] },
      'cancellation-policy': { keys: 'cancel cancellation refund policy free seven days week within inside retained', links: [{ label: 'Read the policies', href: 'policies.html' }].concat(frontDeskLinks(contact)), related: ['reserve', 'contact'] },
      'events-and-weddings': { keys: 'event wedding reception conference meeting boardroom function corporate retreat offsite business capacity', links: frontDeskLinks(contact).filter(function (l) { return l.href.indexOf('mailto:') !== 0 }), related: ['blue-mahoe-house', 'contact'] },
      'wifi-and-work': { keys: 'wifi internet fiber work desk library laptop throughout rooms', links: [{ label: 'See Blue Mahoe House', href: 'stay.html' }], related: ['blue-mahoe-house'] },
      'what-to-pack': { keys: 'pack bring wear dress clothes sunscreen towel hat sandals linen shirt', links: [], related: ['check-in-and-check-out'] }
    }
    var faqItems = (data.faq && data.faq.items) || []
    faqItems.forEach(function (f) {
      var x = faqExtra[f.id] || { keys: '', links: [], related: [] }
      var links = [{ label: 'Read the full answer on the FAQ', href: 'faq.html#' + f.id }].concat(x.links.filter(function (l) { return l.href !== 'mailto:' }))
      var lines = [f.answer]
      if (f.id === 'cancellation-policy') {
        var pol = data.policies || {}
        lines = cancellationLines(pol.cancellation || f.answer, pol.cancellationScopeNote, contact)
      }
      add({ id: f.id, kind: 'faq', title: f.question, question: f.question, lines: lines, links: links, keys: x.keys, related: x.related })
    })

    // Hours
    var hours = data.hours || []
    if (hours.length) {
      var hl = hours.map(function (h) { return h.place + ': ' + h.display + '.' })
      var unpub = (data.outlets || []).filter(function (o) { return !o.hours })
      if (unpub.length) {
        hl.push('Ask the front desk for the hours at ' + list(unpub.map(function (o) { return o.name })) + '.')
      }
      if (data.policies && data.policies.checkIn) hl.push('Check-in is from ' + data.policies.checkIn + ' and check-out by ' + data.policies.checkOut + '.')
      add({
        id: 'hours', kind: 'hours', title: 'Opening hours', question: 'What are the opening hours?', lines: hl,
        keys: 'hours open close opening closing time when frontdesk spa bathhouse cascade night late',
        links: [{ label: 'Contact the front desk', href: 'contact.html' }], related: ['contact', 'spa', 'dining']
      })
    }

    // Contact, location
    if (contact.phone || contact.email) {
      add({
        id: 'contact', kind: 'contact', title: 'Contact the front desk', question: 'How do I contact the front desk?',
        lines: ['The front desk is ' + String(contact.frontDesk || 'open 24 hours').replace(/^Open/, 'open') + '.',
          contact.phone ? 'Phone ' + contact.phone + '.' : '', contact.email ? 'Email ' + emailText(contact) + '.' : '',
          contact.address ? 'Address: ' + contact.address + '.' : ''],
        keys: 'contact phone email address call write frontdesk reach speak talk person human staff',
        links: [{ label: 'Contact the front desk', href: 'contact.html' }, contact.phoneHref ? { label: 'Call ' + contact.phone, href: contact.phoneHref } : null,
          contact.emailHref ? { label: 'Email ' + emailText(contact), href: contact.emailHref } : null].filter(Boolean),
        related: ['hours', 'location']
      })
    }
    var statMbj = (data.stats || []).filter(function (s) { return /montego/i.test(s.label) })[0]
    var statCoast = (data.stats || []).filter(function (s) { return /coast/i.test(s.label) })[0]
    add({
      id: 'location', kind: 'location', title: 'Where Azure Haven is', question: 'Where is Azure Haven and how do I get there?',
      lines: ['Azure Haven is in ' + ((data.brand && data.brand.location) || 'Negril, Jamaica') + (contact.address ? ', at ' + contact.address : '') + '.',
        statMbj ? 'It is about ' + String(statMbj.value).replace(/\bmin\b/, 'minutes') + ' from Montego Bay by road.' : '',
        statCoast ? 'The property sits on ' + statCoast.value + ' ' + String(statCoast.label).toLowerCase() + '.' : '',
        'The front desk can arrange a transfer from Montego Bay (MBJ); see the transfers answer.'],
      keys: 'location address where directions map negril jamaica getting here find far distance coast near',
      links: [{ label: 'Contact the front desk', href: 'contact.html' }, { label: 'Read about transfers', href: 'faq.html#airport-transfers' }],
      related: ['airport-transfers', 'contact']
    })
    add({
      id: 'grounds', kind: 'grounds', title: 'Beach and pools', question: 'Is there a beach or a pool?',
      lines: ['Mango Walk Villa has a plunge pool and is steps from the family beach. The Bath House has an outdoor soaking pool. Firefly Beach Kitchen serves lunch on the sand.'],
      keys: 'beach pool swim plunge soak sand sea family beach swimming',
      links: [{ label: 'See the suites and villas', href: 'stay.html' }, { label: 'See the Bath House', href: 'spa.html' }], related: ['mango-walk-villa', 'spa']
    })

    // Stays
    var stays = data.stays || []
    if (stays.length) {
      add({
        id: 'stay', kind: 'overview', title: 'Suites and villas', question: 'What rooms do you have and what do they cost?',
        lines: stays.map(function (s) {
          return s.name + ' (' + String(s.category).toLowerCase() + '): sleeps ' + s.guests + ', ' + s.sizeM2 + ' m², ' + money(s.price) + ' ' + (s.priceUnit || 'per night') + '.'
        }).concat([NOTE_CURRENCY]),
        keys: 'rooms suites villas accommodation stay sleep bed price cost per night capacity how many people sleeps choose types',
        links: [{ label: 'See the suites and villas', href: 'stay.html' }, { label: 'Request a reservation', href: 'reserve.html' }],
        related: stays.slice(0, 3).map(function (s) { return s.id })
      })
      stays.forEach(function (s) {
        add({
          desc: s.description,
          id: s.id, kind: 'stay', title: s.name, question: 'Tell me about ' + s.name + '.',
          lines: [s.description, 'Sleeps ' + s.guests + ', ' + s.sizeM2 + ' m², ' + money(s.price) + ' ' + (s.priceUnit || 'per night') + '. ' + NOTE_CURRENCY,
            (s.amenities || []).length ? 'Includes: ' + list(s.amenities).toLowerCase() + '.' : ''],
          keys: String(s.category).toLowerCase() + ' ' + s.name + ' room suite villa night sleeps capacity',
          links: [{ label: 'See ' + s.name, href: 'stay.html' }, reserveLink(s.id, 'Request ' + s.name)], related: ['stay', 'cancellation-policy']
        })
      })
    }

    // Packages
    var packages = data.packages || []
    if (packages.length) {
      var pi = data.packagesIntro || {}
      add({
        id: 'offers', kind: 'overview', title: 'Holiday packages', question: "What’s included in the holiday packages?",
        lines: [pi.body || '', list(packages.map(function (p) { return p.name + ' (' + p.nights + ' nights)' })) + '.', 'Every package states its nights beside its name. ' + NOTE_CURRENCY],
        keys: 'holiday packages offers deals season december january christmas festive included includes breakfast terrace nights dates period special discount save',
        links: [{ label: 'See the holiday offers', href: 'offers.html' }, { label: 'Request a reservation', href: 'reserve.html' }],
        related: packages.map(function (p) { return p.id })
      })
      packages.forEach(function (p) {
        var unit = p.priceUnit ? ' ' + p.priceUnit : ''
        add({
          desc: p.description,
          id: p.id, kind: 'package', title: p.name + ' (' + p.nights + ' nights)', question: 'Tell me about ' + p.name + '.',
          lines: [p.description, p.nights + ' nights. ' + (p.priceLabel ? p.priceLabel + ' ' : '') + money(p.price) + unit + (p.priceUnit ? '' : ' (' + String(p.audience).toLowerCase() + ')') + '. ' + p.badge + '. ' + NOTE_CURRENCY],
          keys: p.name + ' package offer holiday nights ' + p.badge,
          links: [{ label: 'See the holiday offers', href: 'offers.html' }, reserveLink(p.id, 'Request ' + p.name)], related: ['offers', 'cancellation-policy']
        })
      })
    }

    // Spa
    var treatments = data.treatments || []
    if (treatments.length) {
      var spa = data.spa || {}
      add({
        id: 'spa', kind: 'overview', title: 'The Bath House', question: 'What treatments does the spa offer?',
        lines: [spa.body || '', treatments.length + ' treatments: ' + list(treatments.map(function (t) { return t.name + ', ' + t.durationMinutes + ' minutes, ' + money(t.price) })) + '. ' + NOTE_CURRENCY,
          spa.dayGuestNote || ''],
        keys: 'spa bathhouse treatments massage wellness ritual scrub wrap sauna soak relax menu price couples',
        links: [{ label: 'See the Bath House', href: 'spa.html' }], related: ['spa-day-guests', 'hours'].concat(treatments.slice(0, 2).map(function (t) { return t.id }))
      })
      treatments.forEach(function (t) {
        // only the couples massage has an unclear unit (the same test as booking-core isCouples)
        var unit = t.priceUnit ? ' ' + t.priceUnit : (/couple/i.test(t.name) ? ' (the published price does not say whether it is per couple or per person; the front desk can confirm)' : '')
        add({
          desc: t.description,
          id: t.id, kind: 'treatment', title: t.name, question: 'Tell me about ' + t.name + '.',
          lines: [t.description, t.durationMinutes + ' minutes, ' + money(t.price) + unit + '. ' + NOTE_CURRENCY],
          keys: t.name + ' spa treatment massage minutes price',
          links: [{ label: 'See the Bath House', href: 'spa.html' }, reserveLink(t.id, 'Request ' + t.name)], related: ['spa', 'hours']
        })
      })
    }

    // Dining
    var outlets = data.outlets || []
    if (outlets.length) {
      add({
        id: 'dining', kind: 'overview', title: 'Dining', question: 'Where can I eat and drink?',
        lines: [(data.dining && data.dining.body) || '', outlets.map(function (o) {
          return o.name + ' (' + mealLabel(o).toLowerCase() + (o.hours ? ', ' + o.hours : '') + ', ' + String(o.priceLabel || '').toLowerCase() + ' ' + money(o.price) + unitWords(o) + ')'
        }).join('; ') + '. ' + NOTE_CURRENCY],
        keys: 'dining restaurant eat food meal lunch dinner breakfast drinks menu alcohol free vegetarian vegan plant kitchen outlets',
        links: [{ label: 'See the dining', href: 'dining.html' }], related: outlets.map(function (o) { return o.id })
      })
      outlets.forEach(function (o) {
        add({
          desc: o.description,
          id: o.id, kind: 'outlet', title: o.name, question: 'Tell me about ' + o.name + '.',
          lines: [o.description, mealLabel(o) + (o.hours ? ': ' + o.hours : '') + '. ' + (o.hours ? '' : 'Ask the front desk for its hours. ') + 'Rated ' + o.rating.toFixed(1) + ' from ' + o.reviews + ' reviews. ' + String(o.priceLabel || '').trim() + ' ' + money(o.price) + unitWords(o) + '. ' + NOTE_CURRENCY],
          keys: o.name + ' dining table book reservation ' + outletMealWords(o, data.hours) + ' food rating review',
          links: [{ label: 'See the dining', href: 'dining.html' }, reserveLink(o.id, 'Request ' + o.name)], related: ['dining', 'hours']
        })
      })
    }

    // Experiences
    var exps = data.experiences || []
    if (exps.length) {
      add({
        id: 'experiences', kind: 'overview', title: 'Guest experiences', question: 'What is there to do?',
        lines: [list(exps.map(function (e) { return e.name + ' (' + String(e.duration).toLowerCase() + ', ' + money(e.price) + ')' })) + '. ' + NOTE_CURRENCY],
        keys: 'experiences activities tours excursions things to do trip boat catamaran falls cooking class guided',
        links: [{ label: 'See the experiences', href: 'experiences.html' }], related: exps.map(function (e) { return e.id })
      })
      exps.forEach(function (e) {
        add({
          desc: e.description,
          id: e.id, kind: 'experience', title: e.name, question: 'Tell me about ' + e.name + '.',
          lines: [e.description, startsLine(e) || String(e.duration) + '.', money(e.price) + unitWords(e) + '. ' + NOTE_CURRENCY],
          keys: e.name + ' experience activity tour duration',
          links: [{ label: 'See the experiences', href: 'experiences.html' }, reserveLink(e.id, 'Request ' + e.name)], related: ['experiences']
        })
      })
    }

    // Reserving, currency, the house
    add({
      id: 'reserve', kind: 'reserve', title: 'How to reserve', question: 'How do I reserve?',
      lines: ['Every booking is one thing: a reservation request on the reserve page. Choose what you want, then give a name, an email and a phone number.',
        'Wren cannot take a reservation or see availability.'],
      keys: 'reserve book booking reservation availability available how to make room stay',
      links: [{ label: 'Request a reservation', href: 'reserve.html' }], related: ['cancellation-policy', 'contact']
    })
    add({
      id: 'request-status', kind: 'reserve', title: 'Booking status', question: 'Is my booking confirmed?',
      routeOnly: true, // reached only by REQUEST_STATUS_RE
      lines: ['Nothing is booked until the front desk confirms it. What you save on the reserve page is listed on My stays, in this browser on this device.',
        'The front desk confirms availability. Wren cannot see what you have saved.'],
      keys: '',
      links: [{ label: 'See My stays', href: 'my-stays.html' }, { label: 'Request a reservation', href: 'reserve.html' }], related: ['reserve', 'contact']
    })
    add({
      id: 'currency', kind: 'currency', title: 'Currency', question: 'What currency are the prices in?',
      lines: [NOTE_CURRENCY + ' The prices on the site are the listed prices, for example ' + money(stays.length ? stays[0].price : 420) + '.'],
      keys: 'currency dollars jmd usd prices money us dollars',
      links: [{ label: 'See the suites and villas', href: 'stay.html' }], related: ['stay']
    })
    if (data.haven && data.haven.body) {
      add({
        id: 'haven', kind: 'about', title: 'About the Haven', question: 'Who runs Azure Haven?',
        lines: [data.haven.body], keys: 'about family history who runs owner story',
        links: [{ label: 'Read about the Haven', href: 'haven.html' }], related: ['stay']
      })
    }
    if (data.demoNotice) {
      add({
        id: 'demo', kind: 'about', title: 'About this site', question: 'Is Azure Haven a real hotel?',
        lines: [data.demoNotice], keys: 'demonstration fictional fake genuine',
        links: [contact.phoneHref ? { label: 'Call ' + contact.phone, href: contact.phoneHref } : { label: 'Contact', href: 'contact.html' }], related: ['contact']
      })
    }
    add({
      id: 'identity', kind: 'identity', title: 'About Wren', question: 'Are you a person?',
      lines: ["I’m Wren. I search the answers on this site, so I’m not a person and I’m not an AI. I cannot take a reservation or see availability."],
      keys: 'person human robot bot ai real who are you chatbot automated',
      links: [{ label: 'Contact the front desk', href: 'contact.html' }], related: ['contact']
    })
    return entries
  }

  /* ---------------------------------------------------------------- the matcher */

  function createEngine(data) {
    var entries = buildEntries(data)
    var byId = {}
    var df = {}
    var vocab = {}

    entries.forEach(function (e) {
      byId[e.id] = e
      e.w = {}
      if (e.routeOnly) return // reached by its own rule only; kept out of the ranking so no other answer moves
      function feed(text, weight) {
        rawTokens(text).forEach(function (t) {
          var c = canon(t)
          if (!c) return
          if (!e.w[c] || e.w[c] < weight) e.w[c] = weight
        })
      }
      feed(e.title, 3)
      feed(e.question, 3)
      feed(e.keys, 2.5)
      if (e.desc) feed(e.desc, 2)
      feed(e.lines.join(' '), 1)
      Object.keys(e.w).forEach(function (t) { df[t] = (df[t] || 0) + 1; vocab[t] = 1 })
    })
    var N = entries.filter(function (e) { return !e.routeOnly }).length || 1
    function idf(t) { return Math.log(1 + N / (df[t] || 1)) }
    var IDF_UNKNOWN = Math.log(1 + N) * 0.6
    var vocabList = Object.keys(vocab)
    var synList = Object.keys(CANON)

    function repair(word) {
      // Returns {t, known}. word is one raw token. A guard word (dairy, safe, allergic) is kept as it is: a repair must not
      // turn it into another word ('dairy' into 'daily') and so hide it from the guard.
      if (isGuardWord(word) && !vocab[word] && !CANON[word]) return { t: word, known: false }
      // A word the site knows, in any form ('taxi' and 'taxis', 'pack' and 'packing'), is not a near-miss of a guard word.
      var singular = word.replace(/s$/, '')
      if (!vocab[word] && !CANON[word] && !COMMON[word] && !vocab[stem(word)] && !CANON[stem(word)] && !vocab[singular] && !CANON[singular]) { if (nearGuard(word)) return { t: word, known: false } }
      var c = canon(word)
      if (vocab[c]) return { t: c, known: true }
      if (/^\d/.test(word) || word.length < 5 || COMMON[word] || COMMON[stem(word)]) return { t: c, known: false }
      var max = word.length >= 8 ? 2 : 1
      var best = null
      var bestD = max + 1
      var bestDf = -1
      function consider(candidate, mapped) {
        if (candidate.charAt(0) !== word.charAt(0) && candidate.charAt(1) !== word.charAt(1)) return
        var d = distance(word, candidate, max)
        if (d > max) return
        var dfv = df[mapped] || 0
        if (d < bestD || (d === bestD && dfv > bestDf)) { best = mapped; bestD = d; bestDf = dfv }
      }
      var i
      for (i = 0; i < vocabList.length; i++) consider(vocabList[i], vocabList[i])
      for (i = 0; i < synList.length; i++) if (vocab[CANON[synList[i]]]) consider(synList[i], CANON[synList[i]])
      return best ? { t: best, known: true, fixed: true } : { t: c, known: false }
    }

    function analyze(q) {
      var seen = {}
      var out = []
      rawTokens(q).forEach(function (w) {
        var r = repair(w)
        if (FILLER[w]) r = { t: r.t, known: r.known, filler: true }
        if (/^availab/.test(w)) r = { t: r.t, known: r.known, weak: true }
        if (seen[r.t]) return
        seen[r.t] = 1
        out.push(r)
      })
      return out
    }

    // Topics the site publishes nothing about. If the data ever gains one, it is in the vocabulary and this guard steps aside.
    var UNPUBLISHED = { pet: 1, park: 1, parking: 1, wheelchair: 1, accessible: 1, accessibility: 1, gym: 1, visa: 1, passport: 1, insurance: 1, smoking: 1, smoke: 1, laundry: 1, tax: 1, taxes: 1, deposit: 1, payment: 1, pay: 1, card: 1, disabled: 1, disability: 1, allergy: 1, allergies: 1, allergic: 1, intolerant: 1, intolerance: 1, diet: 1, dietary: 1, dairy: 1, celiac: 1, coeliac: 1, lactose: 1, gluten: 1, halal: 1, kosher: 1, casino: 1, nightclub: 1, conditioning: 1, aircon: 1, ac: 1 }

    // Topics with no published answer, and what to tell the guest about each.
    var UNKNOWN_TOPICS = [
      [/\b(smoke|smoking|smoker|smokers|vape|vaping|cigarettes?|cigars?)\b/, 'smoking is allowed'],
      [/\b(pets?|dogs?|cats?|puppy|puppies|kittens?)\b/, 'pets are welcome'],
      [/\broom[\s-]?service\b/, 'room service is offered'],
      [/\ball[\s\u2010-\u2015-]*inclusive\b/, 'stays are all-inclusive'],
      [/\b(tax(es|ed|ation)?|vat|gct|fees?|service[\s-]charges?|surcharges?)\b/, 'taxes, service charges or other fees are added to the listed prices'],
      // gratuities, not advice ("tips for packing") and not a place ("the western tip of Jamaica")
      [/\b(gratuit(y|ies)|tipping|tip(?! of\b)|tips(?! (for|on|about) (?!.*\b(staff|drivers?|servers?|waiters?|therapists?|guides?|housekeep\w*|service)\b)))\b/, 'tips are included or expected'],
      // a hired car is not the airport transfer ("car" alone finds it)
      [/\b(car|vehicle|jeep|scooter|bike|bicycle)s?[\s-](rentals?|hire)\b|\b(rent|hire|renting|hiring) (a |an |our |my |some )?(car|vehicle|jeep|scooter|bike|bicycle)s?\b/, 'car, scooter or bicycle hire is offered'],
    ]
    var DAY_WORDS = { monday: 1, tuesday: 1, wednesday: 1, thursday: 1, friday: 1, saturday: 1, sunday: 1 }
    // One headcount matcher for the meal and guard rules: 'for 4', 'for two', 'table for 4', 'party of 6', '4 of us', and the
    // 4 people or guests forms of PARTY_PEOPLE. 'for 2 nights' is a stay, not a headcount.
    var NUM_TO_20 = '(20|1[0-9]|[1-9]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)'
    var HEADCOUNT_RE = new RegExp('\\b(?:for|party of|table for)\\s+' + NUM_TO_20 + '\\b(?!\\s*(nights?|days?|minutes?|hours?|weeks?|years?|am|pm|%|usd|jmd|dollars?))|\\b' + NUM_TO_20 + '\\s+of us\\b')
    function headcount(s) { return PARTY_PEOPLE.test(s) || PARTY_FOR.test(s) || HEADCOUNT_RE.test(s) }
    var NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 }
    // "4 people", "4 guests", "4 of us" and "a room for 4" (but not "a stay for 3 nights").
    var PARTY_PEOPLE = new RegExp('\\b(' + NUM_TO_20 + '|\\d{1,3})\\s*(people|persons?|guests?|adults?|of us|pax|travell?ers)\\b')
    var PARTY_FOR = new RegExp('\\b(room|rooms|suite|suites|villa|villas|house|stay|stays|accommodation|sleep|sleeps)\\b.*\\bfor\\s+(' + NUM_TO_20 + '|\\d{1,3})\\b(?!\\s*(nights?|days?|minutes?|am|pm))')
    // A question about price ("cheapest place for one person") is answered by the price search, not the stays list.
    var PRICE_RE = /\b(cheap\w*|price\w*|cost\w*|how much|afford\w*|budget|expensive|rates?)\b/
    var PACKAGE_RE = /\b(packages?|offers?|deals?|holidays?|festive|christmas|new\s*year|nye|solstice|twelve days|family escape|special|discount|save)\b/
    // "What time is breakfast?" asks for that meal's hours: the outlet that serves it, or what the site does say about it and the front desk when the data names none.
    var MEAL_RE = /\b(breakfast|brunch|lunch|dinner|supper)\b/
    var MEAL_ASK_RE = /\b(what time|times?|when|hours?|opens?|closes?|served?|serving|where)\b/
    // A booking verb only (no 'eat' or 'order'): the diet guard reads a booking, so 'what do vegans eat for dinner' stays a dining question.
    var BOOKING_VERB_RE = /\b(book|booking|reserve|reservation|table|request(s|ing|ed)?|dine|dining[\s-]in|(can|could|shall|may|to|like to) (we |i |us )?have (a |an )?(dinner|lunch|breakfast|brunch|supper)|(get|save) (a |us a |me a )?table)\b/
    var MEAL_BOOK_RE = /\b(book|booking|reserve|reservation|table|eat|order|request(s|ing|ed)?|dine|dining[\s-]in|(can|could|shall|may|to|like to) (we |i |us )?have (a |an )?(dinner|lunch|breakfast|brunch|supper)|(get|save) (a |us a |me a )?table)\b/
    // A meal in the same question as a service: "a massage after dinner" is about the massage.
    var MEAL_OTHER_RE = /\b(massages?|spa|treatments?|tours?|class(es)?|catamaran|transfers?|taxis?|rituals?|wraps?|scrubs?|sessions?|trips?|excursions?|packages?)\b/
    function mealOutlet(meal) {
      var re = new RegExp('\\b' + (meal === 'supper' ? 'dinner' : meal) + '\\b', 'i')
      var hours = (data && data.hours) || []
      return ((data && data.outlets) || []).filter(function (o) {
        return re.test(o.meal) || hours.some(function (h) { return h.place.indexOf(o.name) === 0 && re.test(h.place) })
      })[0] || null
    }
    /** A meal the data gives no place or time for: whether packages include it, then the front desk. An outlet's "All day"
        is the name of its menu, not its hours, so it is never offered here. */
    function mealAnswer(meal) {
      var pol = (data && data.policies) || {}
      var name = meal.charAt(0).toUpperCase() + meal.slice(1)
      var included = new RegExp('\\b' + meal + '\\b', 'i').test(pol.packagesInclude || '') ? pol.packagesInclude : ''
      return {
        id: 'meal-' + meal, kind: 'overview', title: name, question: 'When and where is ' + meal + '?',
        lines: [included, name + (included ? ' times are' : ' is') + ' not listed on this site. Ask the front desk.', frontDeskLine(data && data.contact)].filter(Boolean).map(plain),
        keys: '', links: frontDeskLinks(data && data.contact), related: included ? ['offers', 'dining', 'hours'] : ['dining', 'hours'],
      }
    }
    /** The outlet that serves the meal. With no hours in the data, the front desk's contacts come with it. */
    function mealOutletAnswer(o) {
      var e = byId[o.id]
      if (o.hours) return e
      var copy = {}
      Object.keys(e).forEach(function (k) { copy[k] = e[k] })
      copy.lines = e.lines.concat(plain(frontDeskLine(data && data.contact)))
      copy.links = e.links.concat(frontDeskLinks(data && data.contact))
      return copy
    }
    /** A meal question. With no outlet named: the outlet that publishes the meal, or the front desk answer. With an outlet
        named: its own answer when it serves the meal; otherwise its own hours, then the outlet that does serve the meal
        (never a silent switch). A meal no outlet publishes gets the front desk, whichever outlet is named. */
    function mealRoute(meal, named) {
      var mo = mealOutlet(meal)
      if (!named) return mo && byId[mo.id] ? mealOutletAnswer(mo) : mealAnswer(meal)
      if (mo && mo.id === named.id) return mealOutletAnswer(mo)
      var e = byId[named.id]
      var copy = {}
      Object.keys(e).forEach(function (k) { copy[k] = e[k] })
      copy.lines = e.lines.concat('The site does not list ' + meal + ' at ' + e.title + '.')
      // The named outlet does not serve this meal, so its own reservation link is not offered (only its other links are kept).
      copy.links = e.links.filter(function (l) { return !/^reserve\.html\?item=/.test(l.href) })
      if (mo && byId[mo.id]) {
        copy.lines.push(mo.name + ' serves ' + meal + (mo.hours ? ': ' + mo.hours : ', and its hours are not published') + '.')
        copy.links.push({ label: 'Request ' + mo.name, href: 'reserve.html?item=' + encodeURIComponent(mo.id) })
        if (!mo.hours) {
          copy.lines.push(plain(frontDeskLine(data && data.contact)))
          copy.links = copy.links.concat(frontDeskLinks(data && data.contact))
        }
      } else {
        copy.lines.push('No published venue serves ' + meal + '.', plain(frontDeskLine(data && data.contact)))
        copy.links = copy.links.concat(frontDeskLinks(data && data.contact))
      }
      copy.lines = copy.lines.map(plain)
      return copy
    }
    // "I can't make it" is about cancelling only at the end of its clause, with a day, or for something booked. "Can't make it
    // before midnight" (a late check-in), "to the front desk" or "up the stairs" is about something else.
    // 'I won't be able to make my appointment': missing something already booked.
    var CANT_MAKE_BOOKING = /\b((cant|cannot|can not|wont|will not)( be able to)?|unable to|not able to|not be able to|be unable to) make (my|our) (\w+ ){0,3}?((dinner|table|spa|massage|restaurant) reservations?|stays?|weddings?|events?|appointments?|massages?|treatments?|sessions?|class(es)?|tours?|trips?|catamaran|excursions?)\b(?!\s+(reservations?|bookings?|appointments?|longer|shorter|any longer|deposits?|payments?|online|here|through|via|using|form|work|(on|in|with|from) (this|the|your|my|our) (page|site|website|web ?site|form|app|link|phone|mobile|computer|laptop|browser)))/
    var CANT_MAKE_IT = /\b(cant|cannot|can not|wont|will not|unable to|not able to)( be able to)? make it(?=\s*([.,;:!?)]|$)| (and|but|so|or|because|since|due|do|does|will|what|can|is|are)\b| (today|tonight|tomorrow|after all|any ?more|this (?!far|way)\w+|next \w+)\b| on (the )?(\d|mon|tues?|wed|thur?s?|fri|sat|sun|jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)| (to|for) (dinner|breakfast|brunch|lunch|(my|our|the) (\w+ ){0,3}?(reservations?|bookings?|stays?|appointments?|massages?|treatments?|sessions?|class(es)?|tours?|trips?|dinners?|breakfasts?|brunch(es)?|lunch(es)?|tables?|catamaran|excursions?|spa|weddings?|events?))\b)/
    // Cancelling, refunds and changes. Every such question gets the same answer (cancellationLines), whatever it names:
    // the words are never used to decide whether the stay rule applies, because the answer says so itself.
    var CANCEL_RE = /\b(cancel\w*|cancle\w*|cansel\w*|(non-?)?refund\w*|reimburse\w*|money back|call(ed|ing)? (it |this |that |everything )?off|reschedul\w*|postpon\w*|withdraw\w*|deposits? back|no longer (want|need)|no[- ]?shows?|not show(ing)? up|dont show up|(?<!\b(not|dont|never|to|wanna) )miss(ed|es|ing)? (my|our|the|this|that|a) (\w+ )?(reservations?|bookings?|stays?|arrival|check[- ]?in|appointments?|massages?|treatments?|sessions?|class(es)?|tours?|trips?|dinners?|tables?|catamaran|excursions?|spa)|back(ed|ing|s)? out|pull(ed|ing|s)? out of|push(ed|es|ing)? (my|our|the|this|that) (\w+ )?(reservations?|bookings?|stays?|rooms?|treatments?|massages?|tables?|dates?|arrival|check-?in|trip|visit|dinner) (\w+ ){0,2}back|bring(ing|s)? (my|our|the|this|that) (\w+ )?(reservations?|bookings?|stays?|rooms?|treatments?|massages?|tables?|dates?|arrival|check-?in|trip|visit|dinner) (\w+ ){0,2}forward|mov(e|ed|es|ing) (\w+ ){1,2}(reservations?|bookings?|stays?|rooms?|treatments?|massages?|tables?|dates?|arrival))\b/
    // A change to something the guest has or is planning, not a change of money, clothes or towels (nor a changing room).
    var CHANGE_RE = /\b(chang(e|es|ed|ing)|amend\w*|modif(y|ies|ied|ying|ications?)|mov(e|ed|ing)|switch(ed|ing)?|swap(ped|ping)?|alter(ed|ing)?|shorten(ed|ing)?|extend(ed|ing)?|void) (?!(\w+ ){0,2}(money|currency|cash|dollars?|clothes|clothing|towels?|sheets?|linens?|bedding|diapers?|nappy|nappies)\b)(to |of )?(a|an|my|our|your|the|this|that|it|these|those|dates?|days?|times?|plans?|names?|rooms?|suites?|villas?|stays?|bookings?|reservations?|orders?|packages?|treatments?|tables?)\b|\b(make|making|made|allow|allowed|accept|permit) (\w+ )?changes?\b|\bchange (fees?|charges?|polic(y|ies)|requests?)\b|\b(plans?|dates?|bookings?|reservations?) ((have|has|had|might|may|will|do|does|should|need|needs|must|can|could|be|been|to) )*(chang(e|es|ed|ing)|fall|falls|fell)\b/
    /** "cancilation", "canel", "refnd": a near spelling of the subject. */
    function nearCancel(w) {
      return w.length > 4 && w !== 'cancer' && (distance(w, 'cancel', 1) <= 1 || distance(w, 'cancellation', 2) <= 2 || distance(w, 'refund', 1) <= 1)
    }
    // 'I can't make our reservation, the form won't submit': trouble with the page, not a cancellation.
    var FORM_TROUBLE = /\b(forms?|submit\w*|buttons?|web ?page|this page|website|errors?|broken|not working|wont work|doesnt work|wont load|glitch\w*|payments? (failed|fails|failing|keeps failing|was declined|is declined|didnt work|doesnt work|wont work|error)|cards? (was |is |got |keeps getting |keeps being )?(declined|rejected|refused)|(cannot|cant|unable to) pay (online|by card|with my card)|checkout page|(on|using|with|from|via|in) (my |the |your |a |an )?(mobile|iphone|android|ipad|tablet|phone|app|browser|laptop|computer|safari|chrome|firefox|edge|mac|macbook|pc|desktop|windows)|froze|frozen|freez\w*|wont go through|didnt go through|doesnt go through|not going through|site is down|site was down|is down|crash\w*|loading)\b/
    var CANT_MAKE_MINE = /\b((cant|cannot|can not|wont|will not)( be able to)?|unable to|not able to|not be able to) make (my|our) (\w+ )?(reservations?|bookings?)\b/
    // 'my booking deposit', 'my stay longer', 'on your booking system' are not a missed booking
    var NOT_MISSED = /\b(yet|dont know|do not know|not sure|can (i|we) (reserve|book|phone|call|email|ring)|what time|what are|when is|when does|how much|how many|opening hours|over the phone|by phone|by email|by e-mail|until|unless|before (i|we) (know|find out|hear|see|check|decide)|without knowing|how (do|can|should) (i|we) (book|pay|reserve|make)|how to (book|pay|reserve)|on arrival|without a|can i call|can we call|do i have to call|(stay|spa|massage|tour|dinner|table) (reservations?|bookings?) how|longer|shorter|deposits?|payments?|systems?|online|website)\b/
    var CANCEL_CLUE = /\b(charged?|charges?|still (have to )?pay|pay anyway|paid|fees?|deposits?|lose|money|penalt\w*|on (the )?(\d|mon|tues?|wed|thur?s?|fri|sat|sun)\w*|today|tonight|tomorrow|after all|any ?more|next (week|month|\w+day)|this (week|weekend|month|\w+day))\b/
    function asksToCancel(q) {
      var lower = foldAccents(q.toLowerCase()).replace(/[‘’`']/g, '').replace(/\s+/g, ' ').replace(/\bchanging (rooms?|tables?)\b/g, ' ')
      return CANCEL_RE.test(lower) || (CANT_MAKE_IT.test(lower) && (!/\bbe able to make it\b/.test(lower) || !FORM_TROUBLE.test(lower))) || (CANT_MAKE_BOOKING.test(lower) && !FORM_TROUBLE.test(lower) && !NOT_MISSED.test(lower)) || (CANT_MAKE_MINE.test(lower) && CANCEL_CLUE.test(lower) && !FORM_TROUBLE.test(lower) && !NOT_MISSED.test(lower)) || CHANGE_RE.test(lower) || lower.split(/[^a-z]+/).some(nearCancel)
    }
    // "The Cascade for four people" names a table, not a room: the thing named is the answer. Stays keep the party answer, and
    // so does any question that also asks for a room.
    var EVENT_RE = /\b(weddings?|receptions?(?= (for|of|with) )|boardroom|meetings?|conferences?|(corporate|company|team|work|business) (retreat|offsite|day)|offsites?|functions?|events?|celebrations?|(birthday|private|engagement|anniversary|office|holiday|christmas|cocktail|garden|retirement|hen|stag|bachelor(ette)?) part(y|ies))\b/
    var ROOM_RE = /\b(rooms?|suites?|villas?|house|stays?|accommodations?|sleeps?|lodging)\b/
    var GETTING_THERE = /\b(pick (me|us|you|them|him|her) up|transfers?|taxis?|airport|shuttles?|rides?|pick(ing|s|ed)?[- ]?ups?|drop[- ]?offs?|cabs?)\b/
    var NOT_ROOM_RE = /\b(pick (me|us|you|them|him|her) up|(things )?to do|activit(y|ies)|massages?|treatments?|spa|bath ?house|rituals?|tables?|restaurants?|breakfast|brunch|lunch|dinner|supper|class(es)?|tours?|trips?|excursions?|catamaran|boat|experiences?|transfers?|taxis?|airport|shuttles?|rides?|pick(ing|s|ed)?[- ]?ups?)\b/
    function plainName(s) { return foldAccents(String(s).toLowerCase()).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '') }
    var named = []
    ;['outlets', 'treatments', 'experiences', 'packages'].forEach(function (k) {
      ;((data && data[k]) || []).forEach(function (i) {
        var name = plainName(i.name)
        named.push([name, i.id], [name.split(' ').slice(0, 2).join(' '), i.id])
        if (k === 'outlets') named.push([name.split(' ')[0], i.id])
      })
    })
    named.sort(function (a, b) { return b[0].length - a[0].length }) // the longest name wins
    /** The restaurant, treatment, experience or package that the question names, or null. */
    function namedEntry(q) {
      var text = ' ' + plainName(q) + ' '
      var hit = named.filter(function (n) { return text.indexOf(' ' + n[0] + ' ') >= 0 })[0]
      return hit ? byId[hit[1]] : null
    }
    var NUM = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)'
    var ADULTS_RE = new RegExp('\\b' + NUM + '\\s*(adults?|grown[- ]?ups?|parents?)\\b')
    // '2 guests and 2 kids': guests or people are the adults only when the children are named right after them
    var GUESTS_AND_RE = new RegExp('\\b' + NUM + '\\s*(guests?|people|persons?|of us),?\\s+(and|plus)\\s+(\\d|one|two|three|four|five|six|seven|eight|nine|ten|a|an|our|my)\\b(?=(?:\\s+(?!(?:is|are|was|were|of)\\b)[a-z0-9-]+){0,3}?\\s+(?:kids?|children|child|bab(?:y|ies)|infants?|toddlers?|teens?|teenagers?|sons?|daughters?|newborns?|[a-z0-9-]*-olds?)\\b)(?![^.?!;,]{0,40}\\b(included|including|among them|of whom)\\b)(?![^.?!]{0,60}\\b(already|counted|total|in all|altogether|another room|separate room|other room|are included|were included)\\b)')
    var AGE_KIDS_RE = new RegExp('\\b(' + NUM.slice(1, -1) + '|a|an)\\s+(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\\s-]+(?:years?|yrs?|months?|weeks?)[\\s-]+olds?\\b(?![\\s-]+(kids?|children|child|bab(y|ies)|infants?|toddlers?|teens?|teenagers?|sons?|daughters?|boys?|girls?|newborns?)\\b)', 'g')
    // A search for a room: 'a room for', 'need a villa', 'which suites', 'sleeps'; not 'does Mango Walk Villa have a pool'
    var ROOM_SEARCH = /\b(rooms?|suites?|villas?|stays?|accommodations?|somewhere|place) (for|that (fits?|sleeps?)|to (fit|sleep))\b|\b(need|want|looking for|book|have|any|which|what|recommend) (a |an |any |the )?(\w+ )?(rooms?|suites?|villas?|accommodations?)\b|\bsleeps?\b|\b(place|somewhere) to (stay|sleep)\b|\bwhere (can|could|should|do) [^?.!]{0,40}\b(stay|sleep)\b/
    var FIT_IN_ROOM = /\bfits? in(to)? (our|my|the|a|an|one) (\w+ )?(rooms?|suites?|villas?|house)\b/
    var TOTAL_RE = new RegExp('\\b' + NUM + '\\s*(?:of us|people|guests|persons)?\\s*(?:in total|in all|total|altogether)\\b|\\b(?:there are|there will be|we are|we will be|we re|were)\\s+' + NUM + '\\s+(?:of us|people|guests|adults|in (?:our|the) (?:group|party))\\b(?!\\s+(?:at|for|in the) (?:dinner|lunch|breakfast|wedding|party))')
    var PARENT_RE = /\b(a|one|single) (parent|adult|mum|mom|dad|grandparent)\b/
    var OUR_KID_RE = /\b(our|my) (baby|child|toddler|infant|newborn|son|daughter|kid|(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\s-]+(years?|months?)[\s-]+old)\b(?!\s+(menus?|clubs?|pools?))/g
    var COUPLE_RE = /\b(a|one) couple\b(?! of)|\b(my|our) (partner|wife|husband|spouse) and (i|me)\b|\b(me|i) and my (partner|wife|husband|spouse)\b/
    // '2 school-age children' or 'one small child': a number may come before up to two describing words; 'a'/'an' only right before the noun.
    var KID = '(kids?|children|child|babies|baby|infants?|toddlers?|teens?|teenagers?|sons?|daughters?|boys?|girls?|newborns?)\\b(?!\\s+(menus?|clubs?|pools?|areas?|activit\\w*|programs?|programmes?|polic\\w*|friendly))'
    var KIDS_RE = new RegExp('\\b(?:' + NUM + '\\s+(?:(?!(?:adults?|grown|and|with|plus|or|for|in|of|is|are|was|were|years?|yrs?|months?|old)\\b)(?:[a-z]+|\\d{1,2}-(?:years?|months?)-old)[\\s-]+){0,2}?|(a|an)\\s+(?:' + NUM + '[\\s-]+(?:years?|yrs?|weeks?|months?)[\\s-]+old\\s+|(?!(?:kids?|child)\\b)(?:small|little|young|newborn|new|toddler|teenage|older|younger)\\s+)?)' + KID, 'g')
    var FAMILY_RE = new RegExp('\\bfamily of\\s*' + NUM + '\\b')
    function count(v) { return /^\d+$/.test(v) ? parseInt(v, 10) : v === 'a' || v === 'an' ? 1 : NUMBER_WORDS[v] }
    /** The question without its headcount: '2 adults and 2 kids', 'a family of 4', '4 people'. */
    function withoutParty(s) {
      return s.replace(FAMILY_RE, ' family ').replace(new RegExp(ADULTS_RE.source, 'g'), ' ').replace(KIDS_RE, ' ').replace(PARTY_PEOPLE, ' ')
    }
    function partySize(lower, asksRoom) {
      // The headcount as main read it: the first number of people, or 'room for N'.
      var people = PARTY_PEOPLE.exec(lower)
      var forAny = people ? null : PARTY_FOR.exec(lower)
      var v = people ? people[1] : forAny ? forAny[2] : null
      var n = v ? count(v) || 0 : 0
      // Everything below only adds, and only when a room is asked for: a party is never made smaller than the number the
      // guest wrote, and 'what time is check-in for a family of 4' stays a check-in question.
      var namesStay = ((data && data.stays) || []).some(function (s) { return lower.indexOf(String(s.name).toLowerCase()) >= 0 })
      var feature = /\b(wheelchair|accessib\w*|disab\w*|parking|park|laundry|washing machine|ac|a\/c|air ?con\w*|pets?|dogs?|cats?|smok\w*|cribs?|cots?|kitchen\w*|elevator|lift|stairs|step[- ]free)\b/.test(lower)
      if (!asksRoom || !ROOM_SEARCH.test(lower) || namesStay || (!n && feature) || /\b(childcare|child care|babysit\w*|nanny|nannies)\b/.test(lower)) return n >= 1 ? n : null
      var ad = ADULTS_RE.exec(lower), fam = FAMILY_RE.exec(lower), kids = 0, km
      KIDS_RE.lastIndex = 0
      while ((km = KIDS_RE.exec(lower))) kids += count(km[1] || km[2]) || 0 // '1 child and 1 infant' is 2
      if (/\ba couple of (kids|children|little ones|babies|teens|teenagers)\b/.test(lower)) kids += 2
      AGE_KIDS_RE.lastIndex = 0
      var aged = 0
      while ((km = AGE_KIDS_RE.exec(lower))) aged += count(km[1]) || 0 // 'a 5-year-old'
      kids = Math.max(kids, aged) // '2 kids (a 5-year-old and a 7-year-old)' is 2
      if (!kids) { OUR_KID_RE.lastIndex = 0; var seenKid = {}; while ((km = OUR_KID_RE.exec(lower))) if (!seenKid[km[2]]) { seenKid[km[2]] = 1; kids += 1 } } // 'our baby'
      var tot = TOTAL_RE.exec(lower) // 'There are 6 of us in all'
      if (tot) n = Math.max(n, count(tot[1] || tot[2]) || 0)
      if (n && kids > n) n = kids // 'room for 1 with 2 kids': at least the children
      var ga = ad ? null : GUESTS_AND_RE.exec(lower)
      var adults = ad ? count(ad[1]) : ga ? count(ga[1]) : COUPLE_RE.test(lower) ? 2 : PARENT_RE.test(lower) ? 1 : 0
      if (adults && kids) n = Math.max(n, adults + kids) // '2 adults and 2 kids' is 4; '7 people including 2 adults and 2 kids' stays 7
      if (fam) n = Math.max(n, count(fam[1]) || 0)
      return n >= 1 ? n : null
    }
    /** The stays that sleep n or more, from the data. Packages are not added. */
    function partyAnswer(n, q) {
      var stays = (data && data.stays) || []
      var fits = stays.filter(function (s) { return s.guests >= n }).sort(function (a, b) { return a.guests - b.guests })
      var words = n === 1 ? 'guest' : 'guests'
      if (!fits.length) {
        var most = Math.max.apply(null, stays.map(function (s) { return s.guests }))
        return {
          id: 'party-' + n, kind: 'overview', title: 'Stays for ' + n + ' ' + words, question: 'Which stays sleep ' + n + '?',
          lines: ['No single stay sleeps ' + n + '. The largest sleeps ' + most + '. For a larger group, ask the front desk.'],
          keys: '', links: [{ label: 'Contact the front desk', href: 'contact.html' }], related: [],
        }
      }
      return {
        id: 'party-' + n, kind: 'overview', title: 'Stays for ' + n + ' ' + words, question: 'Which stays sleep ' + n + '?',
        lines: [list(fits.map(function (s) { return s.name + ' sleeps ' + s.guests + ', ' + money(s.price) + ' ' + (s.priceUnit || 'per night') })) + '.', NOTE_CURRENCY],
        keys: '', links: [{ label: 'See the suites and villas', href: 'stay.html' }, { label: 'Request a reservation', href: 'reserve.html' }],
        related: fits.map(function (s) { return s.id }),
      }
    }

    // "Is this real?", "Is Azure Haven a real hotel?" (not "are you a real person", which is about Wren)
    var REAL_RE = /\b(does|is|are) (the )?(azure haven|haven|this|it|that|your)( (hotel|resort|place|retreat|property|business|site|website))? (really |actually |truly )?(exist|exists|real)\s*[?.!]*\s*$|\b(demo|demonstration) (site|website|hotel|only|version)\b|\b(a|just a) (demo|demonstration)\b|\b(fictional|fictitious|scam|legit|legitimate)\b|\b(real|fake|genuine|exists?)\b.*\b(hotel|resort|website|site|business|property|company)\b|\b(is|does) (this|it|that|azure haven|the haven|the hotel|the resort|this (hotel|place|site|website|resort))( all| really| actually)?( an?)? (real|fake|genuine|exist)( (place|one))?\s*[?.!]*$/
    var REQUEST_STATUS_RE = /(?:^\s*(?:(?:where|how) (?:do|can|could|would) (?:i|we) (?:find|see|check|look (?:up|at)) (?:my|our) (?:bookings?|reservations?|requests?)|(?:can|could|would) you (?:please )?(?:confirm|check|look up|find) (?:my|our) (?:booking|reservation|request))|\b(?:(is|has|was) (my|our) (booking|reservation|request|stay) (been )?(confirmed|received|saved|sent|booked|through|gone through)|where (is|are|can i (see|find)) (my|our) (bookings?|reservations?|requests?)|what is (my|our|the) (booking|reservation|request) status|did (my|our) (booking|reservation|request) (go through|work|save)|(have|did) (you|i) (get|receive) (my|our) (booking|reservation|request)))\b(?=(?:\s+(?:yet|already|now|please))?\s*[?.!]*\s*$)/ // only as the whole question: a status asked in passing keeps the real question
    // Only the whole question 'can I book online?': anything more ('online for 4 people', 'online with my dog') is answered as before
    var HOW_TO_BOOK_RE = /^\s*(?:(?:(?:can|could|do) (?:i|we|you)|how (?:do|can|could|should) (?:i|we)) (?:book|reserve|make (?:a |the )?(?:booking|reservation))(?: (?:a|the) (?:room|stay|suite|villa))? (?:online|on (?:the|your) (?:web)?site|here|through (?:the|your) (?:web)?site)|(?:book|reserve)(?:ing)? online)\s*[?.!]*\s*$/
    var SMALLTALK = /^(hi|hello|hey|hiya|good (morning|afternoon|evening)|yo|greetings|howdy|wah gwaan|wagwan|irie)\b[\s!.,?]*(wren)?[\s!.?]*$/i
    var THANKS = /^(thanks?|thank you|thx|cheers|nice one|ta|appreciate it|great thanks|perfect|brilliant|cool)\b[^a-z]*(wren)?[\s!.]*$/i

    // Wren's router. Precedence, the first match wins:
    //   1. trivial turns (empty, too long, small talk, thanks), then cancellation, whose published policy answer comes first
    //   2. guards: safety questions, unpublished topics (allergy, diet, parking...), and a diet word with a booking or meal
    //      request all go to the front desk. Each is matched on the raw words and on the spelling-repaired words, and the
    //      repair never rewrites a guard word. Also kids at the spa and the topics the site does not publish.
    //   3. fixed answers: how to book, request status and the demo. They already exclude room, meal and named-entry terms.
    //   4. room: a question that asks for a room is answered by the room-capacity branch, even when a meal is mentioned.
    //   5. meal and outlet validation: a meal is routed by mealRoute, which checks a named outlet against the outlets that serve it.
    //   6. party size: a named entry with a bare number, events, getting there, then the stays that fit.
    //   7. everything else: keyword search over the published answers.
    // Guard words: the repair never rewrites one of them ('dairy' is not 'daily'), and the guard regexes below read them.
    var SAFETY_WORDS = { safe: 1, safety: 1, unsafe: 1, dangerous: 1, danger: 1, crime: 1, crimes: 1 }
    function isGuardWord(w) { return !!(UNPUBLISHED[w] || SAFETY_WORDS[w]) }
    // A near-miss of a guard word ('dairi', 'prime', 'ranger') is never repaired: it stays as typed, and is never mapped to a
    // guard word or to any other word. Only guard words of five or more letters, and words of
    // five or more letters, so short words ('day', 'get', 'at') are never read as 'pay', 'pet' or 'at'.
    function nearGuard(w) {
      if (w.length < 5) return null
      var all = Object.keys(UNPUBLISHED).concat(Object.keys(SAFETY_WORDS))
      for (var i = 0; i < all.length; i++) {
        var g = all[i]
        // a word that extends a guard word is a different word ('smoked' is not 'smoke', 'packing' is not 'parking' by stem)
        if (g.length >= 5 && w.indexOf(g) !== 0 && distance(w, g, 1) <= 1) return g
      }
      return null
    }
    var SAFETY_RE = /\b(safe|safety|unsafe|dangerous|danger|crime|crimes)\b/
    // A diet the kitchen would need to know: vegan, vegetarian, plant-based, pescatarian, or any food '-free' diet.
    // 'alcohol-free' is a fact about the bar, not a diet, so it is not here.
    var DIET_RE = /\b(vegans?|vegetarians?|pescatarians?|plant[\s-]based|sensitiv(e|ity|ities)|(gluten|dairy|nut|nuts|peanut|lactose|egg|eggs|soy|soya|wheat|sugar|meat|fish|pork|shellfish|seafood|fat|animal|sesame|mustard|sulph?ites?|tree[\s-]nuts?|vegan|vegetarian|plant)[\s-]free)\b/
    // Allergens: a bare allergen word is only a guard with an allergy, sensitivity, intolerance, avoid or can't-eat context,
    // a '-free' form, or a booking or headcount. 'Do you serve fish' and 'egg on the breakfast menu' are plain menu questions.
    var ALLERGEN_RE = /\b(peanuts?|nuts?|tree[\s-]nuts?|shellfish|sesame|soy|soya|eggs?|wheat|mustard|sulph?ites?|fish|seafood)\b/
    var ALLERGEN_CONTEXT_RE = /\b(allerg\w*|sensitiv\w*|intoleran\w*|intolerance|avoid\w*|(can|cant|cannot|wont|dont|do not) eat)\b/
    var ALLERGEN_FREE_RE = /\b(peanut|nut|tree[\s-]nut|shellfish|sesame|soy|soya|egg|wheat|mustard|sulph?ite|fish|seafood)[\s-]free\b/
    var FREE_DIETS = ['gluten', 'dairy', 'nut', 'nuts', 'peanut', 'peanuts', 'lactose', 'egg', 'eggs', 'soy', 'soya', 'wheat', 'sugar', 'meat', 'fish', 'pork', 'shellfish', 'seafood', 'fat', 'animal', 'sesame', 'mustard', 'sulphite', 'sulfite', 'vegan', 'vegetarian', 'plant']
    function freeDietNear(s) {
      var re = /\b([a-z]{3,})[\s-]free\b/g, m
      while ((m = re.exec(s))) {
        for (var i = 0; i < FREE_DIETS.length; i++) {
          var d = FREE_DIETS[i], w = m[1]
          if (w === d || (w.length >= 5 && d.length >= 5 && distance(w, d, 1) <= 1)) return true
        }
      }
      return false
    }
    function stripReef(s) { return s.replace(/\breef[\s-]?safe\b/g, ' ') }

    function search(q) {
      q = String(q == null ? '' : q).trim()
      if (!q) return { type: 'empty' }
      if (q.length > 500) return { type: 'toolong' }
      if (SMALLTALK.test(q)) return { type: 'hello' }
      if (THANKS.test(q)) return { type: 'thanks' }
      // First of all, so that no other word in the question (a pet, a date, a deposit) can lead anywhere else.
      if (byId['cancellation-policy'] && asksToCancel(q)) return { type: 'answer', entry: byId['cancellation-policy'], score: 99, cov: 1, alts: [], tokens: [] }
      var lower0 = q.toLowerCase()
      // Topics the site says nothing about are checked on the raw words before any stemmed matching: "smoke" must not
      // find "pimento-smoked snapper" (smoked is a different word, and the regex is whole-word).
      // 'our room', 'my villa', 'during our stay' says where, not what is asked for
      var whereless = lower0.replace(/\b(in|into|from|to|during|at|near|outside|inside|back to) (our|my) (rooms?|suites?|villas?|stays?|house)\b/g, ' ')
      var asksRoom = ROOM_RE.test(whereless.replace(/\bbath[\s-]?house\b/g, ' ')) || ROOM_SEARCH.test(whereless) || FIT_IN_ROOM.test(lower0) || /\b(overnight|spend the night|stay the night|place to (stay|sleep)|somewhere to (stay|sleep)|where (can|could|do|should) (we|i|\d+ of us|they) (stay|sleep))\b/.test(lower0) // 'can 4 guests fit in our room', 'where can 6 of us spend the night'
      // Children at the spa: the site publishes no rule, so no named treatment or headcount may say yes. A room asked for
      // in the same question keeps its answer, as before.
      var spaText = lower0.replace(/\b(adult|grown[- ]up) (child|children|sons?|daughters?|kids?)\b/g, ' ')
      var kidsAtSpa = /\b(kids?|child(ren)?|toddlers?|teens?|teenagers?|infants?|babies|baby|little (boys?|girls?|ones?)|minors?|under[\s-]?(1[0-8]s?|age)|(aged?|age of|(he|she|they|who)(\u2019s|'s| is| are)) ([1-9]|1[0-7]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)(?=\s*([.,;:!?)]|$|years?\b|yrs?\b|and\b|or\b|but\b))|ages?|age limits?|minimum age|how old|([1-9]|1[0-7]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[\s-]?(years?|yrs?)[\s-]?olds?)\b/.test(spaText)  && /\b(spa|bath[\s-]?house|treatments?|massages?|rituals?|scrubs?|body wraps?|sea moss wraps?|sound[\s-]?baths?|deep[\s-]?tissue|facials?)\b/.test(lower0)
      if (kidsAtSpa && !asksRoom) return { type: 'none', tokens: [] }
      for (var u = 0; u < UNKNOWN_TOPICS.length; u++) {
        if (UNKNOWN_TOPICS[u][0].test(lower0)) return { type: 'none', tokens: [], topic: UNKNOWN_TOPICS[u][1] }
      }
      // Guard tier, before any routing. Safety questions, unpublished topics (an allergy, a diet, parking) and a diet word with
      // a booking or meal request go to the front desk. Each is matched on the raw words and on the spelling-repaired words.
      var repaired = analyze(q)
      var repairedText = repaired.map(function (x) { return x.t }).join(' ')
      var guardTexts = [stripReef(lower0), stripReef(repairedText)]
      function guardHit(re) { return guardTexts.some(function (s) { return re.test(s) }) }
      if (guardHit(SAFETY_RE)) return { type: 'none', tokens: repaired }
      if (repaired.some(function (x) { return !x.known && UNPUBLISHED[x.t] })) return { type: 'none', tokens: repaired }
      var bookingOrMeal = BOOKING_VERB_RE.test(lower0) || headcount(lower0) || asksRoom
      if (bookingOrMeal && (guardHit(DIET_RE) || guardTexts.some(freeDietNear))) return { type: 'none', tokens: repaired }
      if (guardHit(ALLERGEN_RE) && (bookingOrMeal || ALLERGEN_CONTEXT_RE.test(lower0) || ALLERGEN_FREE_RE.test(lower0))) return { type: 'none', tokens: repaired }
      if (byId.demo && REAL_RE.test(lower0)) return { type: 'answer', entry: byId.demo, score: 99, cov: 1, alts: [], tokens: [] }
      // 'Is my booking confirmed?', 'where is my reservation?': what a saved request is. 'Can I book online?': how to reserve.
      if (byId['request-status'] && REQUEST_STATUS_RE.test(lower0)) return { type: 'answer', entry: byId['request-status'], score: 99, cov: 1, alts: [], tokens: [] }
      if (byId.reserve && HOW_TO_BOOK_RE.test(lower0)) {
        if (!namedEntry(q) && !NOT_ROOM_RE.test(lower0) && !EVENT_RE.test(lower0) && !PACKAGE_RE.test(lower0)) return { type: 'answer', entry: byId.reserve, score: 99, cov: 1, alts: [], tokens: [] }
        q = q.replace(/\b(online|on (the|your) (web)?site)\b/gi, ' ') // 'can I book dinner online' is about dinner
      }
      // Room intent wins: a room asked for is answered by the room-capacity branch below, even with a meal in the question.
      // Meal and outlet validation: a named outlet is resolved first (mealRoute), so a meal it does not serve is never silently
      // sent to another outlet. Any other named treatment, package or stay leaves the question to its own answer.
      var meal = MEAL_RE.exec(lower0)
      // 'save a table' is a booking, not the save-money packages
      if (meal && !asksRoom && !MEAL_OTHER_RE.test(lower0) && !PACKAGE_RE.test(lower0.replace(/\b(get|save) (a |us a |me a )?table\b/g, ' table ')) && !/\binclud/.test(lower0)) {
        var namedMeal = namedEntry(q)
        // A meal asked about (its times, where it is served), or booked, or a meal for a headcount ('lunch for 4 people') or at a
        // named outlet ('lunch at The Cascade'). A wedding or event is about the event, so only its meal times reach the meal.
        var mealWanted = MEAL_ASK_RE.test(lower0) || (!EVENT_RE.test(lower0) && (MEAL_BOOK_RE.test(lower0) || headcount(lower0) || (namedMeal && namedMeal.kind === 'outlet')))
        if (mealWanted && (!namedMeal || namedMeal.kind === 'outlet')) return { type: 'answer', entry: mealRoute(meal[1], namedMeal), score: 99, cov: 1, alts: [], tokens: [] }
      }
      // "Room for 4 people" asks for the stays that fit. Packages come only when the guest asks about them.
      // "The Cascade for four": a named restaurant, treatment, experience or package with a bare number is about that thing.
      var forN = /\bfor (\d+|two|three|four|five|six|seven|eight|nine|ten)\b/.test(lower0) && !ROOM_RE.test(lower0) && namedEntry(q)
      if (forN) return { type: 'answer', entry: forN, score: 99, cov: 1, alts: [], tokens: [] }
      var party = partySize(lower0, asksRoom)
      // 'A wedding for 50 guests', 'can Blue Mahoe House host a reception for 60': an event headcount, not a room search.
      if (party && byId['events-and-weddings'] && EVENT_RE.test(lower0) && !namedEntry(q) && !NOT_ROOM_RE.test(lower0) && !PACKAGE_RE.test(lower0) && !/\b(spa|day guests?|restaurants?|eat|meals?|lunch|dinner|breakfast|massages?)\b/.test(lower0) && !(MEAL_RE.test(lower0) && MEAL_ASK_RE.test(lower0)) && (!asksRoom || (/\b(host|hold)\b/.test(lower0) && !/\b(rooms?|suites?|villas?|stays?|accommodations?|lodging|sleeps?)\b/.test(whereless))) && !(!asksRoom && GETTING_THERE.test(lower0))) return { type: 'answer', entry: byId['events-and-weddings'], score: 99, cov: 1, alts: [], tokens: [] }
      // An event being arranged, with no headcount: 'can we hire a dancer for our wedding' is about weddings and events.
      if (byId['events-and-weddings'] && EVENT_RE.test(lower0) && /\b(hire|host|arrange|organi[sz]e|plan)\b/.test(lower0) && !asksRoom && !namedEntry(q) && !MEAL_RE.test(lower0) && !GETTING_THERE.test(lower0) && !/\bpackages?\b/.test(lower0)) return { type: 'answer', entry: byId['events-and-weddings'], score: 99, cov: 1, alts: [], tokens: [] }
      // 'a shuttle for four from the villa': the number is the party travelling, not a room or a package
      if (!asksRoom && !ROOM_SEARCH.test(lower0) && GETTING_THERE.test(lower0)) { party = null; q = withoutParty(lower0).replace(/\bfor (\d+|two|three|four|five|six|seven|eight|nine|ten)\b/g, ' ') }
      if (party && !asksRoom) {
        var thing = namedEntry(q)
        if (thing) return { type: 'answer', entry: thing, score: 99, cov: 1, alts: [], tokens: [] }
        if (NOT_ROOM_RE.test(lower0)) { party = null; q = withoutParty(lower0) } // the number is not what it is about
      }
      if (party && !PACKAGE_RE.test(lower0) && !PRICE_RE.test(lower0)) return { type: 'answer', entry: partyAnswer(party, q), score: 99, cov: 1, alts: [], tokens: [] }
      // Questions the site publishes no answer to, checked on the raw words so a near-spelling (weather -> whether) or an
      // unrelated mention (reef-safe sunscreen) cannot produce a confident but wrong answer.
      var lower = q.toLowerCase()
      if (/\b(weather|climate|forecast|hurricanes?|temperatures?|humidity|safe|safety|unsafe|dangerous|crime|sharks?|vaccin\w*|covid|medical|doctor|visas?)\b/.test(lower) && !/\breef[\s-]?safe\b/.test(lower)) return { type: 'none', tokens: [] }
      if (kidsAtSpa) return { type: 'none', tokens: [] }
      var toks = analyze(q)
      if (!toks.length) return { type: 'none', tokens: [] }
      if (toks.some(function (x) { return !x.known && UNPUBLISHED[x.t] })) return { type: 'none', tokens: toks }
      // What the question is about, without "offer" and "include": if the site has none of it, say so.
      var subjects = toks.filter(function (x) { return !x.filler })
      if (!subjects.some(function (x) { return x.known })) return { type: 'none', tokens: toks }
      // "Is babysitting available?" is about babysitting, not about how to reserve.
      if (!subjects.some(function (x) { return x.known && !x.weak }) &&
        subjects.some(function (x) { return !x.known && !DAY_WORDS[x.t] && !/^\d+$/.test(x.t) })) return { type: 'none', tokens: toks }
      // "USD?" or "is that in $": every price line names the currency, so the word alone scores too low to find its answer.
      if (toks.length === 1 && toks[0].t === 'currency') return { type: 'answer', entry: byId.currency, score: 99, cov: 1, alts: [], tokens: toks }
      // Day names and bare numbers ("Sunday", "9") do not count against coverage: the answers here do not name days.
      var total = 0
      subjects.forEach(function (x) {
        if (!x.known && (DAY_WORDS[x.t] || /^\d+$/.test(x.t))) return
        total += x.known ? idf(x.t) : IDF_UNKNOWN
      })
      var asksHours = toks.some(function (x) { return x.t === 'open' }) && !toks.some(function (x) { return x.t === 'dayguest' || x.t === 'checkin' })
      var scored = entries.map(function (e) {
        var score = 0
        var matched = 0
        subjects.forEach(function (x) {
          if (x.known && e.w[x.t]) { score += idf(x.t) * e.w[x.t]; matched += idf(x.t) }
        })
        // A filler word only adds a little, and only to an entry that already matched the subject ("included in the packages").
        if (matched) toks.forEach(function (x) { if (x.filler && x.known && e.w[x.t]) score += 0.25 * idf(x.t) * e.w[x.t] })
        // "Is the spa open at 9 pm" asks for hours; a plain open/close/time question prefers the hours answer.
        if (e.kind === 'hours' && asksHours) score *= 1.6
        return { entry: e, score: score, cov: total ? matched / total : 0 }
      }).filter(function (s) { return s.score > 0 })
        .sort(function (a, b) { return (b.score + b.cov * 4) - (a.score + a.cov * 4) })
      var top = scored[0]
      var min = subjects.length === 1 ? 0.5 : 0.4
      if (!top || top.score < 3.2 || top.cov < min) return { type: 'none', tokens: toks }
      var alts = scored.slice(1, 4).filter(function (s) { return s.score >= top.score * 0.55 && s.cov >= min }).map(function (s) { return s.entry })
      return { type: 'answer', entry: top.entry, score: top.score, cov: top.cov, alts: alts, tokens: toks }
    }

    function related(entry, alts) {
      var out = []
      function push(e) { if (e && e !== entry && out.indexOf(e) < 0 && e.kind !== 'identity') out.push(e) }
      ;(alts || []).forEach(push)
      entry.related.forEach(function (id) { push(byId[id]) })
      return out.slice(0, 3)
    }

    function noAnswer(topic) {
      var c = (data && data.contact) || {}
      var lines = [topic
        ? 'The site does not say whether ' + topic + '. Ask the front desk, which is open 24 hours.'
        : 'I could not find that on this site. The front desk can help, and it is open 24 hours.']
      var links = []
      if (c.phone) { lines.push('Phone ' + c.phone + '.'); if (c.phoneHref) links.push({ label: 'Call ' + c.phone, href: c.phoneHref }) }
      if (c.email) { lines.push('Email ' + emailText(c) + '.'); if (c.emailHref) links.push({ label: 'Email ' + emailText(c), href: c.emailHref }) }
      links.push({ label: 'Use the contact form', href: 'contact.html' })
      return { lines: lines, links: links }
    }

    var suggested = [
      "What’s included in the holiday packages?",
      'How do I get here from the airport?',
      'Is the spa open to day guests?',
      'What is the cancellation policy?',
      'What time is check-in?',
      'Is there Wi-Fi?'
    ]

    return { entries: entries, byId: byId, search: search, related: related, noAnswer: noAnswer, suggested: suggested, analyze: analyze }
  }

  /* ---------------------------------------------------------------- the panel */

  function readData() {
    try {
      if (AH.data) { var d = AH.data(); if (d) return d }
    } catch (e) { /* fall through to the inline JSON */ }
    var el = document.getElementById('ah-data')
    if (el) { try { return JSON.parse(el.textContent) } catch (e2) { /* ignore */ } }
    return null
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag)
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]) })
    if (text != null) n.textContent = text
    return n
  }

  function mount() {
    var data = readData()
    if (!data || document.getElementById('wren-panel')) return
    var engine = createEngine(data)

    var launcher = el('button', {
      type: 'button', class: 'wren__launcher', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'wren-panel',
      'aria-label': "Ask Wren, a search of this site’s answers", 'data-testid': 'wren-launcher'
    })
    // The name is a span so phones can hide it visually (the dot stays); aria-label keeps the full name.
    launcher.appendChild(el('span', { class: 'wren__launcher-label' }, 'Ask Wren'))

    var dlg = el('dialog', { class: 'wren', id: 'wren-panel', 'aria-labelledby': 'wren-title', 'aria-describedby': 'wren-sub', 'data-testid': 'wren-panel' })
    var head = el('div', { class: 'wren__head' })
    head.appendChild(el('h2', { class: 'wren__title', id: 'wren-title' }, 'Wren'))
    var closeBtn = el('button', { type: 'button', class: 'wren__close', 'aria-label': 'Close Wren', 'data-testid': 'wren-close' }, 'Close')
    head.appendChild(closeBtn)
    head.appendChild(el('p', { class: 'wren__sub', id: 'wren-sub' }, 'Searches the answers on this site. Not a person, not an AI.'))
    dlg.appendChild(head)

    var log = el('div', { class: 'wren__log', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions', 'aria-label': 'Conversation with Wren', tabindex: '0', 'data-testid': 'wren-log' })
    dlg.appendChild(log)

    var suggestWrap = el('div', { class: 'wren__suggest' })
    suggestWrap.appendChild(el('p', { class: 'wren__suggest-title', id: 'wren-suggest-title' }, 'Suggested questions'))
    var suggestList = el('ul', { class: 'wren__chips', 'aria-labelledby': 'wren-suggest-title' })
    suggestWrap.appendChild(suggestList)
    dlg.appendChild(suggestWrap)

    var form = el('form', { class: 'wren__form', novalidate: '', autocomplete: 'off' })
    form.appendChild(el('label', { class: 'wren__label', for: 'wren-input' }, 'Your question'))
    var input = el('input', { class: 'wren__input', id: 'wren-input', type: 'text', maxlength: '500', placeholder: 'Type a question', enterkeyhint: 'send', 'aria-describedby': 'wren-help', 'data-testid': 'wren-input' })
    form.appendChild(input)
    var send = el('button', { type: 'submit', class: 'wren__send', 'data-testid': 'wren-send' }, 'Ask')
    form.appendChild(send)
    form.appendChild(el('p', { class: 'wren__help', id: 'wren-help' }, 'Up to 500 characters.'))
    dlg.appendChild(form)

    var foot = el('p', { class: 'wren__note' })
    foot.appendChild(document.createTextNode('Wren cannot take a reservation or see availability. '))
    foot.appendChild(el('a', { class: 'wren__note-link', href: 'reserve.html' }, 'Request a reservation'))
    foot.appendChild(document.createTextNode(' on the reserve page. The front desk is open 24 hours.'))
    dlg.appendChild(foot)

    // In the header's last slot, so the header's container query can collapse its label (30-chrome.css).
    var host = document.querySelector('.site-header__inner') || document.body
    host.appendChild(launcher)
    document.body.appendChild(dlg)

    var opener = launcher
    var greeted = false

    function chip(q, container, onAsk) {
      var li = el('li', { class: 'wren__chip-item' })
      var b = el('button', { type: 'button', class: 'wren__chip', 'data-testid': 'wren-chip' }, q)
      b.addEventListener('click', function () { onAsk(q) })
      li.appendChild(b)
      container.appendChild(li)
    }

    engine.suggested.slice(0, 3).forEach(function (q) { chip(q, suggestList, ask) })

    function addMessage(who, build) {
      var m = el('article', { class: 'wren__msg wren__msg--' + (who === 'You' ? 'user' : 'wren') })
      m.appendChild(el('p', { class: 'wren__who' }, who))
      var body = el('div', { class: 'wren__body' })
      build(body, m)
      m.appendChild(body)
      log.appendChild(m)
      if (m.scrollIntoView) m.scrollIntoView({ block: 'nearest' })
      return m
    }

    function paragraphs(body, lines) {
      lines.forEach(function (l) { body.appendChild(el('p', { class: 'wren__p' }, l)) })
    }

    function linkList(body, links) {
      if (!links.length) return
      var ul = el('ul', { class: 'wren__links' })
      links.forEach(function (l) {
        var li = el('li', { class: 'wren__link-item' })
        li.appendChild(el('a', { class: 'wren__link', href: l.href }, l.label))
        ul.appendChild(li)
      })
      body.appendChild(ul)
    }

    function followUps(body, items) {
      if (!items.length) return
      body.appendChild(el('p', { class: 'wren__also' }, 'You could also ask'))
      var ul = el('ul', { class: 'wren__chips' })
      items.forEach(function (e) { chip(e.question, ul, ask) })
      body.appendChild(ul)
    }

    function say(result) {
      if (result.type === 'hello') {
        addMessage('Wren', function (b) { paragraphs(b, ['Good day. Ask about rooms, the Bath House, dining, transfers or the holiday packages.']) })
      } else if (result.type === 'thanks') {
        addMessage('Wren', function (b) { paragraphs(b, ['You are welcome. Ask another question any time, or request a reservation on the reserve page.']) })
      } else if (result.type === 'empty') {
        addMessage('Wren', function (b) { paragraphs(b, ['Nothing asked yet. Try one of the questions above, or write your own.']) })
      } else if (result.type === 'toolong') {
        addMessage('Wren', function (b) { paragraphs(b, ['That is over 500 characters. Shorten it and ask again.']) })
      } else if (result.type === 'answer') {
        var e = result.entry
        addMessage('Wren', function (b, m) {
          m.setAttribute('data-answer', e.id)
          b.appendChild(el('h3', { class: 'wren__answer-title' }, e.title))
          paragraphs(b, e.lines)
          b.appendChild(el('p', { class: 'wren__source' }, 'From this site: "' + e.question + '"'))
          linkList(b, e.links)
          followUps(b, engine.related(e, result.alts))
        })
      } else {
        var na = engine.noAnswer(result.topic)
        addMessage('Wren', function (b, m) {
          m.setAttribute('data-answer', 'none')
          paragraphs(b, na.lines)
          linkList(b, na.links)
        })
      }
    }

    function ask(q) {
      q = String(q || '').trim()
      if (!q) { say({ type: 'empty' }); return }
      if (!dlg.open) openPanel()
      addMessage('You', function (b) { paragraphs(b, [q]) })
      say(engine.search(q))
      suggestWrap.hidden = true
      input.value = ''
      input.focus()
    }

    // Keep the Reserve action uncovered: measure fixed or sticky links to the reserve page and leave room for them.
    function fixedAncestor(n) {
      for (; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
        var p = window.getComputedStyle(n).position
        if (p === 'fixed' || p === 'sticky') return n
      }
      return null
    }
    function clearReserve() {
      var top = 0
      var bottom = 0
      var vh = window.innerHeight
      var links = document.querySelectorAll('a[href^="reserve.html"], [data-reserve]')
      for (var i = 0; i < links.length; i++) {
        if (dlg.contains(links[i])) continue
        var host = fixedAncestor(links[i])
        if (!host) continue
        var r = host.getBoundingClientRect()
        if (!r.width || !r.height) continue
        if (r.top + r.height / 2 > vh / 2) bottom = Math.max(bottom, vh - r.top)
        else top = Math.max(top, r.bottom)
      }
      var root = document.documentElement.style
      root.setProperty('--wren-clear-top', Math.ceil(top) + 'px')
      root.setProperty('--wren-clear-bottom', Math.ceil(bottom) + 'px')
    }

    function openPanel(from) {
      if (dlg.open) return
      // The phone menu is a full-screen panel over the page: Wren opens only once the menu has closed.
      if (AH.menu && AH.menu.isOpen && AH.menu.isOpen()) AH.menu.close(false)
      opener = from || document.activeElement || launcher
      clearReserve()
      dlg.show()
      launcher.setAttribute('aria-expanded', 'true')
      dlg.setAttribute('data-state', 'open')
      if (!greeted) {
        greeted = true
        addMessage('Wren', function (b) {
          paragraphs(b, ["Good day. I’m Wren. I search the answers on this site, so I’m not a person and I’m not an AI. Ask about rooms, the Bath House, dining, transfers or the holiday packages."])
        })
      }
      input.focus()
    }

    // restoreFocus: false when another control is taking focus (the menu opening); the close event fires later, so the flag is read there.
    var restoreNext = true
    function closePanel(opts) {
      if (!dlg.open) return
      restoreNext = !(opts && opts.restoreFocus === false)
      dlg.close()
    }

    dlg.addEventListener('close', function () {
      launcher.setAttribute('aria-expanded', 'false')
      dlg.setAttribute('data-state', 'closed')
      var restore = restoreNext
      restoreNext = true
      var back = opener && document.contains(opener) ? opener : launcher
      if (restore && back && back.focus) back.focus()
    })
    // Wren is not modal, so focus may have moved elsewhere on the page: Escape still closes it, unless another control (the menu) already used the key.
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && dlg.open && !ev.defaultPrevented) { ev.preventDefault(); closePanel() }
    })
    closeBtn.addEventListener('click', closePanel)
    launcher.addEventListener('click', function () { if (dlg.open) closePanel(); else openPanel(launcher) })
    form.addEventListener('submit', function (ev) {
      ev.preventDefault()
      var q = input.value
      if (!q.trim()) { say({ type: 'empty' }); input.focus(); return }
      ask(q)
    })
    window.addEventListener('resize', function () { if (dlg.open) clearReserve() })

    // Any "Ask Wren" control on a page: <button data-wren-open data-wren-q="optional question">
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-wren-open]') : null
      if (!t) return
      ev.preventDefault()
      openPanel(t)
      var q = t.getAttribute('data-wren-q')
      if (q) ask(q)
    })

    AH.concierge.open = function () { openPanel(document.activeElement) }
    AH.concierge.close = closePanel
    AH.concierge.isOpen = function () { return dlg.open }
    AH.concierge.ask = ask
  }

  /* ---------------------------------------------------------------- exports */

  var api = { createEngine: createEngine, buildEntries: buildEntries, mount: mount }
  AH.concierge = api

  if (typeof module !== 'undefined' && module.exports) module.exports = AH

  if (HAS_DOM) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount)
    else mount()
  }
})()
