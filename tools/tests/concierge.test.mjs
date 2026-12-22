// Wren (site/assets/js/concierge.js): query -> expected published answer. Run: node tools/tests/concierge.test.mjs
import fs from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
// The root package.json is type:module, which would treat the classic script as ESM, so evaluate it as a classic script.
const sandbox = { module: { exports: {} } }
vm.runInNewContext(fs.readFileSync(path.join(root, 'site/assets/js/concierge.js'), 'utf8'), sandbox, { filename: 'concierge.js' })
const AH = sandbox.module.exports
const { dataForTarget } = await import(pathToFileURL(path.join(root, 'src/lib/demo-notice.mjs')).href)
const data = dataForTarget((await import(pathToFileURL(path.join(root, 'content/site-data.mjs')).href)).default, 'public')
const wren = AH.concierge.createEngine(data)

// [query, expected entry id or 'none', note]
const cases = [
  // FAQ phrasings
  ['What time is check-in?', 'check-in-and-check-out'],
  ['what time is checkout', 'check-in-and-check-out'],
  ['can I arrive early or leave late', 'check-in-and-check-out'],
  ['Do you offer airport transfers?', 'airport-transfers'],
  ['How do I get here from the airport?', 'airport-transfers'],
  ['is there a shuttle from MoBay', 'airport-transfers'],
  ['can someone pick me up from Montego Bay airport', 'airport-transfers'],
  ['Is the spa open to day guests?', 'spa-day-guests'],
  ['can I visit the bath house without staying at the hotel', 'spa-day-guests'],
  ['Are kids welcome?', 'children'],
  ['we are travelling with two small children, is that ok', 'children'],
  ['What is the cancellation policy?', 'cancellation-policy'],
  ['can I get a refund if I cancel', 'cancellation-policy'],
  ['I cancelled my stay, what happens to the first night', 'cancellation-policy'],
  ['I cancelled my trip, what happens to the first night', 'cancellation-policy'],
  ['Can I host a wedding?', 'events-and-weddings'],
  ['do you do corporate retreats and conferences', 'events-and-weddings'],
  ['Is there wifi?', 'wifi-and-work'],
  ['is there fibre internet and somewhere to work on my laptop', 'wifi-and-work'],
  ['what should I pack', 'what-to-pack'],
  ['what do I wear to dinner', 'what-to-pack'],
  // packages and spa
  ["What's included in the holiday packages?", 'offers'],
  ['how long is Twelve Days of Haven', 'twelve-days-of-haven'],
  ['tell me about the new years eve package', 'new-year-on-the-terrace'],
  ['what is the solstice wellness package', 'the-solstice-wellness-package'],
  ['festive family escape price', 'festive-family-escape'],
  ['how much is the bamboo deep tissue massage', 'bamboo-deep-tissue'],
  ['sea moss body wrap', 'sea-moss-body-wrap'],
  ['whats the couples massage', 'twilight-couples-massage'],
  ['what treatments does the spa have', 'spa'],
  ['sound bath at sunrise', 'sunrise-sound-bath'],
  // stays
  ['what rooms do you have', 'stay'],
  ['how much is a room per night', 'stay'],
  ['tell me about the Mango Walk villa', 'mango-walk-villa'],
  ['whats the cheapest place for one person', 'driftwood-studio'],
  ['Sea Grape Suite for a couple', 'sea-grape-suite'],
  ['do you have a boardroom house for our team', 'blue-mahoe-house'],
  // dining and experiences
  ['where can I eat', 'dining'],
  ['is there alcohol or a bar', 'dining'],
  ['are you vegan friendly', 'dining'],
  ['what time does The Cascade open', 'hours'],
  ['what are the opening hours', 'hours'],
  ['is the spa open at 9 pm', 'hours'],
  ['lunch on the beach', 'firefly-beach-kitchen'],
  ['sorrel and soursop juice', 'sorrel-and-sea-moss'],
  ['what is there to do', 'experiences'],
  ['sunrise catamaran trip', 'sunrise-catamaran'],
  ['cooking class with chef Orville', 'yard-cooking-class'],
  ['Blue Hole waterfall tour', 'blue-hole-and-falls'],
  // contact, location, currency, booking, identity
  ['what is your phone number', 'contact'],
  ['how can I reach the front desk', 'contact'],
  ['where is Azure Haven', 'location'],
  ['is there a pool or beach', 'grounds'],
  ['what currency are prices in', 'currency'],
  ['are your prices in USD', 'currency'],
  ['are prices in US$?', 'currency'],
  ['is that in $', 'currency'],
  ['USD?', 'currency'],
  ['how much in US dollars', 'currency'],
  ['are prices in U.S. dollars?', 'currency'],
  ['are your prices in dollars', 'currency'],
  ['are the prices in Jamaican money or US$', 'currency'],
  ['Are the prices in Jamaican dollars?', 'currency'],
  ['is that Jamaican currency', 'currency'],
  ['do you have a room under $500', 'stay'],
  ['is the Driftwood Studio $420 a night', 'driftwood-studio'],
  ['how much is the sound bath in USD', 'sunrise-sound-bath'],
  ['how do I reserve a room', 'reserve'],
  ['are you a real person or a robot', 'identity'],
  // spelling, typos
  ['airpot tranfer', 'airport-transfers'],
  ['cancelation polcy', 'cancellation-policy'],
  ['weding venue', 'events-and-weddings'],
  ['masage prices', 'spa'],
  ['resturant', 'dining'],
  ['colour of programme for the kids', 'children'],
  // more real phrasings
  ["what's the price of the spa", 'spa'],
  ['do you have breakfast', 'offers'],
  ['how many guests can the villa sleep', 'stay'],
  ['tell me about the family villa', 'mango-walk-villa'],
  ['early check in', 'check-in-and-check-out'],
  ['hours of the front desk', 'hours'],
  // honest no-answer: things the site does not publish
  ['do you allow pets', 'none'],
  ['is there a gym', 'none'],
  ['do you have a casino or nightclub', 'none'],
  ['what is the capital of France', 'none'],
  ['asdfgh qwerty', 'none'],
  ['can I pay with bitcoin', 'none'],
  ['do you have wheelchair access', 'none'],
  ['is there parking', 'none'],
  ['can I bring my dog', 'none'],
  ['is there air conditioning', 'none'],
  ['honeymoon', 'none'],
  ['do I need a visa', 'none'],
  // Wren's own guard topics: smoking and pets are not on the site, so the answer is "ask the front desk", never a menu item.
  ['Can I smoke?', 'none'],
  ['Is smoking allowed?', 'none'],
  ['pimento smoked snapper', 'the-cascade'],
  // Guest counts: the stays that sleep that many, not a package
  ['Room for 4 people', 'party-4'],
  ['I need a room for 2 people', 'party-2'],
  ['Do you have a family villa for 5?', 'party-5'],
  ['Do you have a package for 4 people?', 'festive-family-escape'],
  ["whats the cheapest place for one person", 'driftwood-studio'],
  // Plausible guest questions, each with a sane top answer
  ['What time does the cooking class start?', 'yard-cooking-class'],
  ['How much is the Sea Grape Suite?', 'sea-grape-suite'],
  ['Can I book a table at The Cascade for dinner?', 'the-cascade'],
  ['Tell me about the sunrise catamaran', 'sunrise-catamaran'],
  ['What is the Blue Hole experience?', 'blue-hole-and-falls'],
  ['Do you have a boardroom for a meeting?', 'events-and-weddings'],
  ['What is Firefly Beach Kitchen?', 'firefly-beach-kitchen'],
  ['Is there a pool?', 'grounds'],
  ['Is breakfast included in the packages?', 'offers'],
  ['Is the spa open on Sunday at 9 pm?', 'hours'],
  ['Can I book a table at Sorrel & Sea Moss for lunch?', 'sorrel-and-sea-moss'],
  ['How do I pay?', 'none'],
  ['Is parking available?', 'none'],
  // Realistic guest questions (round 2). Expected answers come from content/site-data.mjs; where the site has no fact, 'none'.
  // Meal times: dinner hours are published (The Cascade), lunch is Firefly (hours: ask the front desk), breakfast hours are not published, so
  // the answer is what the site does say about breakfast, then the front desk.
  ['When is breakfast?', 'meal-breakfast'],
  ['What time is breakfast?', 'meal-breakfast'],
  ['When is breakfast served?', 'meal-breakfast'],
  ['breakfast hours', 'meal-breakfast'],
  ['Where is breakfast?', 'meal-breakfast'],
  ['What time is brunch?', 'meal-brunch'],
  ['Where is brunch?', 'meal-brunch'],
  ['Do you serve brunch?', 'meal-brunch'],
  ['breakfast times', 'meal-breakfast'],
  ['Is breakfast included?', 'offers'],
  ['What time is lunch?', 'firefly-beach-kitchen'],
  ['Where can I get lunch?', 'firefly-beach-kitchen'],
  ['Is the restaurant open for lunch?', 'firefly-beach-kitchen'],
  ['What time is dinner?', 'the-cascade'],
  ['When does the restaurant open for dinner?', 'the-cascade'],
  ['Is there a restaurant?', 'dining'],
  // check-in and check-out
  ['When can we check in?', 'check-in-and-check-out'],
  ['What time do we have to check out?', 'check-in-and-check-out'],
  ['Can I get a late checkout?', 'check-in-and-check-out'],
  // spa and front desk hours
  ['What are the spa hours?', 'hours'],
  ['What time does the spa open?', 'hours'],
  ['When does the Bath House close?', 'hours'],
  ['What time does the front desk open?', 'hours'],
  // each stay by name
  ['Tell me about Driftwood Studio', 'driftwood-studio'],
  ['driftwood studio price', 'driftwood-studio'],
  ['How big is the Sea Grape Suite?', 'sea-grape-suite'],
  ['Does Mango Walk Villa have a pool?', 'mango-walk-villa'],
  ['Blue Mahoe House', 'blue-mahoe-house'],
  // pool
  ['Do you have a pool?', 'grounds'],
  ['Can I go swimming?', 'grounds'],
  // treatment prices
  ['How much is the Salt and Cedar Ritual?', 'salt-and-cedar-ritual'],
  ['price of the coffee scrub', 'blue-mountain-coffee-scrub'],
  ['How much is the couples massage?', 'twilight-couples-massage'],
  ['How much does a massage cost?', 'spa'],
  // holiday packages
  ['Do you have holiday packages?', 'offers'],
  ['What Christmas packages do you have?', 'offers'],
  ['When do the packages run?', 'offers'],
  // pets, smoking, parking, other unpublished facts
  ['Are pets allowed?', 'none'],
  ['Can I bring my cat?', 'none'],
  ['Can I smoke on the balcony?', 'none'],
  ['Do you have free parking?', 'none'],
  ['Do you have room service?', 'none'],
  ['Is there a laundry service?', 'none'],
  ['Is there a gym or fitness center?', 'none'],
  // airport transfer
  ['Do you pick up from the airport?', 'airport-transfers'],
  ['Can you arrange a taxi from MBJ?', 'airport-transfers'],
  ['How long is the drive from the airport?', 'airport-transfers'],
  // wifi
  ['Is the wifi free?', 'wifi-and-work'],
  ['Do the rooms have internet?', 'wifi-and-work'],
  // cancellation
  ['Can I cancel my reservation?', 'cancellation-policy'],
  ['What happens if I cancel within a week?', 'cancellation-policy'],
  ['Can I cancel my room?', 'cancellation-policy'],
  ['Can I get a refund on the Sea Grape Suite?', 'cancellation-policy'],
  // packages, treatments, tables, experiences and events: the same answer, which says that the rule is for stays
  ['Can I cancel a package?', 'cancellation-policy'],
  ['Can I cancel my holiday package?', 'cancellation-policy'],
  ['Are the packages refundable?', 'cancellation-policy'],
  ['Can I cancel Twelve Days of Haven?', 'cancellation-policy'],
  ['Can I cancel a treatment?', 'cancellation-policy'],
  ['What if I need to cancel my massage?', 'cancellation-policy'],
  ['Can I cancel the Bamboo Deep Tissue?', 'cancellation-policy'],
  ['cancel a dinner table', 'cancellation-policy'],
  ['Can I get a refund for the sunrise catamaran?', 'cancellation-policy'],
  // a stay named beside something else
  ...['Can I cancel the Family Escape stay package?', 'Can I cancel a spa treatment booked with my room?', 'Can I cancel my room package?',
    'Can I cancel my wedding at Blue Mahoe House?', 'Can I cancel my room and my massage?', 'What is the refund policy for rooms and packages?',
    'Can I cancel dinner at The Cascade during my stay?', 'Can I cancel the catamaran trip but keep my suite?', 'If I cancel my villa, is the cooking class refunded?',
    // short names, other words for cancelling, typos
    'Can I cancel the Family Escape?', 'Can I cancel my table at Sorrel?', 'Can I cancel Firefly?', 'Can I cancel my booking for the Blue Hole?',
    "Can I cancel my New Year's Eve booking?", 'Can I get my money back for the massage?', 'can I cancle my masage', 'Is the spa non-refundable?',
    'Can I cancel an activity?', 'Can I cancel my restaurant booking?', 'Can I cancel my airport transfer?',
  ].map((q) => [q, 'cancellation-policy']),
  // plain stay questions
  ['Can I cancel my stay?', 'cancellation-policy'],
  ['Can I cancel Mango Walk Villa?', 'cancellation-policy'],
  ['Do you offer refunds on rooms?', 'cancellation-policy'],
  ...['Can I cancel Sea Grape?', 'cancel my Sea Grape Suite booking', 'cancellation policy', 'refund policy', 'What is your cancellation policy for rooms?',
    'Is my reservation refundable?', 'Can I cancel two nights of my stay?', 'Can I cancel 5 days before arrival?', 'What if my plans change?', 'Can I cancel it?',
    'How late can I cancel my booking?', 'Can I get my money back for my villa?', 'can I cancle my resevation',
  ].map((q) => [q, 'cancellation-policy']),
  // events, seasons, dates and unknown nouns
  ...['Can I cancel my reception at Blue Mahoe House?', 'What is the cancellation policy for New Year\'s Eve?', 'cancel my party', 'cancel the Christmas dinner',
    'refund for the catamaran', 'cancellation for The Solstice Wellness Package', 'Can I cancel my room over New Year?', 'In the event of a storm, can I cancel my suite?',
    'Can I cancel Twelve Days?', 'cancel 12 days of haven', 'What is the cancellation policy for December?', 'Can I cancel my yoga retreat?', 'refund for my birthday cake',
    'Can a day guest cancel?', 'cancel my cooking', 'cancilation of my weding', 'change of plans for our wedding', 'cancel booking for 26 December', 'Can I cancel an offer?',
    'What does the cancellation policy cover?', 'Can I cancel my Bath House booking?', 'cancel something else',
  ].map((q) => [q, 'cancellation-policy']),
  // questions that earlier versions routed to the wrong one of two answers, changes, and words that lead elsewhere on their own
  ...['Can I get a refund for my day booking if I am not staying?', 'Can I change my reception at Blue Mahoe House?', 'What is the cancellation policy for my room next weekend?',
    'What happens if I miss my massage?', 'I missed my appointment', 'What if I cannot make it?', "What if I can't make it on Friday?", 'We will miss our check-in', 'What if I miss my check in?',
    'Can I back out of my stay?', 'Could you push my massage back an hour?', "Can I move Friday's reservation to Saturday?", 'Can we bring our arrival forward a day?',
    'Is the deposit refundable?', 'I need to change my booking and add a pet', 'Can I change my dates?', 'I need to make changes to my reservation', 'Can I reschedule my massage?',
    'Can we postpone our wedding?', 'Our plans have changed', 'Can I move my booking to Friday?', 'Can I modify my reservation?', 'Is it nonrefundable?', 'We want to call it off', 'refnd please',
    'Can I switch my dates?', 'Can we swap dates?', 'Can I shorten my stay?', 'Can I get my deposit back?', 'Is there a change fee?', 'Can I make a change?', 'Do you allow changes?',
    'How do I withdraw my request?', 'What if I do not show up?', 'What happens if I no longer want my booking?', 'void my reservation',
  ].map((q) => [q, 'cancellation-policy']),
  // contact, booking, location, children
  ['What is the phone number for the front desk?', 'contact'],
  ['How do I contact you?', 'contact'],
  ['What is your email address?', 'contact'],
  ['How do I book?', 'reserve'],
  ['How do I make a reservation?', 'reserve'],
  ['What is the address?', 'location'],
  ['Are there activities for kids?', 'children'],
  // "offer" and "include" never choose an answer by themselves: what is offered must be on the site
  ...['babysitting', 'snorkeling', 'kayaking', 'childcare', 'car rental', 'manicures', 'salsa dancing'].map((x) => [`Do you offer ${x}?`, 'none']),
  ['Is babysitting available?', 'none'],
  ['Do you have a babysitting service?', 'none'],
  ['Is snorkeling included?', 'none'],
  ['Can I rent a car?', 'none'],
  ['What services do you offer?', 'none'],
  ['Do you offer massages?', 'spa'],
  ['Do you offer cooking classes?', 'yard-cooking-class'],
  ['Do you offer late checkout?', 'check-in-and-check-out'],
  ['What does the spa offer?', 'spa'],
  ['Is wifi included?', 'wifi-and-work'],
  ['Do you offer wedding packages?', 'events-and-weddings'],
  ['Is the airport transfer included?', 'airport-transfers'],
  ['What is included in the Sea Grape Suite?', 'sea-grape-suite'],
  ['Do you have availability?', 'reserve'],
  // "offers" the noun is the packages
  ['Any offers?', 'offers'],
  ['What offers do you have?', 'offers'],
  // taxes, fees, service charges, tips and all-inclusive are not on the site
  ...['Are taxes included?', 'Is tax included in the price?', 'taxes', 'Are there any fees?', 'Is there a resort fee?', 'Are there service charges?', 'Is there a service charge?',
    'Is gratuity included?', 'Are gratuities included?', 'Should I tip?', 'Are tips included?', 'Any tips for the staff?', 'Are you all inclusive?', 'Is it all-inclusive?'].map((q) => [q, 'none']),
  ['Any tips for packing?', 'what-to-pack'],
  // words that are spelled right are never "repaired" into this site's words (start -> star -> review, service -> serve)
  ['What time does Little Turtle start?', 'children'],
  ['Little Turtle', 'children'],
  ['start', 'none'],
  ['service', 'none'],
  // "can't make it": cancelling only at the end of a clause, with a day, or for something booked
  ["We can't make it before midnight. Can we check in late?", 'check-in-and-check-out'],
  ["I can't make it to the front desk. What's your phone number?", 'contact'],
  ['I cannot make it for my spa appointment', 'cancellation-policy'],
  ...["What if I can't make it?", "We can't make it tomorrow", "I can't make it this weekend", "Sorry, we won't make it after all", "I can't make it to my massage", "We can't make it to dinner",
    'I am unable to make it on 26 December', "I can't make it and need to tell you", 'We cannot make it for our cooking class'].map((q) => [q, 'cancellation-policy']),
  // a named restaurant, treatment, experience or package comes before the number of guests
  ['Can I book the Cascade for four people?', 'the-cascade'],
  ['Twilight Couples Massage for two', 'twilight-couples-massage'],
  ['Twilight Couples Massage for two people', 'twilight-couples-massage'],
  ['Can 4 people go to Blue Hole?', 'blue-hole-and-falls'],
  ['Sorrel for 3 guests', 'sorrel-and-sea-moss'],
  ['Twelve Days of Haven for 2 people', 'twelve-days-of-haven'],
  ['A massage for 2 people', 'spa'],
  ['room for 4', 'party-4'],
  ['Can I book a room for 4 people near The Cascade?', 'party-4'],
  ['Do you have space for 4 people?', 'party-4'],
  // a demonstration site, and Wren says so
  ...['Is this real?', 'Is this a real hotel?', 'Is Azure Haven real?', 'Is this a demo?', 'Does Azure Haven exist?', 'Are you a real hotel?', 'Is this site legit?'].map((q) => [q, 'demo']),
  ['Are you a real person?', 'identity'],
  // the owner's figures of 2026-12-17
  ['How far is it from Montego Bay?', 'airport-transfers'],
  ['How long is the cooking class?', 'yard-cooking-class'],
  // S2-6: no published breakfast or brunch venue, so the front desk; no outlet is preselected
  ['Can I book breakfast?', 'meal-breakfast'],
  ['Can I reserve brunch?', 'meal-brunch'],
  ['Can I book a table for breakfast?', 'meal-breakfast'],
  ['Can I reserve brunch at Sorrel & Sea Moss?', 'sorrel-and-sea-moss'],
  // S2-6: a named outlet that does not serve the meal keeps its own answer; the outlet that does is offered, never switched to
  ['Can I book lunch at The Cascade?', 'the-cascade'],
  ['Can I book dinner at Firefly Beach Kitchen?', 'firefly-beach-kitchen'],
  ['Can I book dinner?', 'the-cascade'],
  ['Can I book lunch?', 'firefly-beach-kitchen'],
  ['Can I book a table for dinner?', 'the-cascade'],
  // S2-6 review: a meal the site does not publish at a named outlet keeps that outlet's answer, with no reservation link for it
  ['Can I reserve breakfast at Sorrel & Sea Moss?', 'sorrel-and-sea-moss'],
  ['Can I book brunch at Sorrel?', 'sorrel-and-sea-moss'],
  // S2-6 review: an allergy or diet question about a meal is the front desk's, never an outlet's reservation
  ['Can I book dinner if I have a nut allergy?', 'none'],
  ['Can I book dinner if I have a gluten allergy?', 'none'],
  ['Can I book breakfast if I have a nut allergy?', 'none'],
  ['Can I book lunch at Firefly Beach Kitchen with a gluten allergy?', 'none'],
  ['Can I book dinner at The Cascade with a nut allergy?', 'none'],
  // S2-6 review 3: a party size does not bypass the meal routing or the unpublished check
  ['Can I book lunch at The Cascade for 4 people?', 'the-cascade'],
  ['Can I book brunch at Sorrel for 2 people?', 'sorrel-and-sea-moss'],
  ['Can I book dinner at The Cascade for 4 people with a nut allergy?', 'none'],
  ['Can I book dinner for 4 people with a nut allergy?', 'none'],
  ['Can I book dinner if I am allergic to nuts?', 'none'],
  ['Can I book dinner if I have dietary restrictions?', 'none'],
  ['Can I book dinner if I have a dairy allergy?', 'none'],
  ['Can I book lunch if I have coeliac disease?', 'none'],
  ['Can I book dinner if I am lactose intolerant?', 'none'],
  ['Can I book dinner with a diet restriction?', 'none'],
  // vegan and vegetarian are not in UNPUBLISHED: the published copy calls the kitchen plant-forward, so 'are you vegan friendly' stays with dining
]

let failed = 0
for (const [q, want] of cases) {
  const r = wren.search(q)
  const got = r.type === 'answer' ? r.entry.id : r.type
  const pass = want === 'none' ? r.type === 'none' : got === want
  if (!pass) { failed++; console.log(`FAIL  "${q}"  expected ${want}  got ${got}${r.score ? ` (score ${r.score.toFixed(1)}, cov ${r.cov.toFixed(2)})` : ''}`) }
}
const total = cases.length

// Structural and honesty checks
const checks = []
const all0 = () => wren.entries.map((e) => e.lines.join(' ') + ' ' + e.links.map((l) => l.label).join(' ; ')).join('\n')
const check = (name, ok) => checks.push([name, !!ok])

check('at least 40 query cases', total >= 40)
check('missing out on views or a missed call is not a cancellation', ['Will I miss the sunset from the terrace?', 'I missed your call', 'Do not miss the sound bath', 'Do not miss the spa', 'We do not want to miss the catamaran', 'I cannot make it up the stairs, is there a ground floor room?', 'I cannot make it work on my phone', 'We will not make it by 3 pm, can we check in late?'].every((q) => { const r = wren.search(q); return !(r.type === 'answer' && r.entry.id === 'cancellation-policy') }))
check('a cooking demo is the cooking class, and a real-hotel question is the demonstration notice', (() => { const a = wren.search('Is there a cooking demo?'); const b = wren.search('Is this a real hotel?'); return !(a.type === 'answer' && a.entry.id === 'demo') && b.type === 'answer' && b.entry.id === 'demo' })())
check('the Cascade for four is the Cascade', ['Cascade for four', 'The Cascade for four', 'Can I book the Cascade for four people?'].every((x) => { const r = wren.search(x); return r.type === 'answer' && r.entry.id === 'the-cascade' }))
check('missing a meal is a change to a booking', ["I can't make it to breakfast", "I can't make it to lunch"].every((x) => { const r = wren.search(x); return r.type === 'answer' && r.entry.id === 'cancellation-policy' }))
check('existence questions get the demonstration notice', ['Does the Azure Haven resort actually exist?', 'Is Azure Haven real?', 'Does this hotel really exist?'].every((x) => { const r = wren.search(x); return r.type === 'answer' && r.entry.id === 'demo' }))
check('not able to make an appointment is a missed booking', ["I won't be able to make my appointment", 'We will not be able to make our dinner reservation'].every((x) => { const r = wren.search(x); return r.type === 'answer' && r.entry.id === 'cancellation-policy' }))
check('an event headcount is the events answer', ['Can you host a wedding for 50 guests?', 'wedding reception for 60 guests', 'boardroom day for 15 people', 'conference for 20 people', 'corporate retreat for 20 people', 'event for 40 people'].every((x) => { const r = wren.search(x); return r.type === 'answer' && r.entry.id === 'events-and-weddings' }))
check('a family counts adults and children', ['Do you have a room for 2 adults and 2 kids?', 'Villa for 2 adults and 3 children', 'room for a family of 4'].every((x) => { const r = wren.search(x); return r.type === 'answer' && !/^Stays for 2 guests|Sea Grape Suite sleeps 2/.test((r.entry.title || '') + ' ' + (r.entry.lines || []).join(' ')) }))
check('a taxi for 4 is not a room search', (() => { const r = wren.search('taxi from airport for 4 people'); return r.type === 'answer' && r.entry.id === 'airport-transfers' })())
check('Sol r2: an aside is not the demo, a late check-in is not a cancellation, a room for wedding guests is a room', (() => { const id = (q) => { const r = wren.search(q); return r.type === 'answer' ? r.entry.id : r.type }; return id('Is it real sea moss in the wrap?') !== 'demo' && id('Is it real?') === 'demo' && id('We cannot make our check-in before midnight. Can we arrive later?') !== 'cancellation-policy' && id('Do you have a room for four guests attending a wedding?') === 'party-4' && id('Can Blue Mahoe House host a wedding for 50 guests?') === 'events-and-weddings' })())
check('every child group is counted, and a transfer is not a room search', (() => { const id = (q) => { const r = wren.search(q); return r.type === 'answer' ? r.entry.id : r.type }; return id('A stay for 2 adults and 1 child and 1 infant') === 'party-4' && id('Room for 2 adults with 2 school-age children') === 'party-4' && id('room for 2 adults and a baby') === 'party-3' && id('room for 2 adults and kids') === 'party-2' && id('Can we get a ride for four people from our room to the airport?') === 'airport-transfers' })())
check('Hydrogen PR #21 review cases', [["Are you real or a robot?","identity"],["Do you have a shuttle for 2 adults and 2 kids?","airport-transfers"],["Taxi from airport for a family of 4","airport-transfers"],["Is reception open 24 hours for 2 guests?","party-2"],["wedding reception for 60 guests","events-and-weddings"],["I won't be able to make my stay","cancellation-policy"],["We won't be able to make our event","cancellation-policy"],["I won't be able to make my Bamboo Deep Tissue massage","cancellation-policy"],["Are there rooms for 2 adults and a 5 year old child?","party-3"],["Can our party book a room for 4 people?","party-4"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('Neon PR #21 review cases', [["I won't be able to make it","cancellation-policy"],["I won't be able to make it to dinner","cancellation-policy"],["I am unable to make the booking on this page","reserve"],["I can't make my reservation on Friday","cancellation-policy"],["Villa for 2 adults and 2 children and 2 teens","party-6"],["Suite for our party, 4 people","party-4"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('a family activity question is not a room search', (() => { const r = wren.search('What is there for a family of 4 to do?'); return r.type === 'answer' && !/^party-/.test(r.entry.id) })())
check('Hydrogen re-check: children at the spa stay unanswered, punctuation cannot reach the demo, children alone are counted, where is not what', (() => { const id = (x) => { const r = wren.search(x); return r.type === 'answer' ? r.entry.id : r.type }; return ['Is the spa open for 2 adults and 2 kids?', 'Can we book a spa day for 2 adults and 2 kids?', 'Is the bath house open for 2 adults and 2 kids?'].every((x) => id(x) === 'none') && id('Are you real, or a robot?') === 'identity' && id('room for 1 child and 1 infant') === 'party-2' && id('room for 4 with 2 kids') === 'party-4' && !/^party-/.test(id('Can I book a massage in our room for 2 people?')) && id('Can we get a ride for four from our room to the airport?') === 'airport-transfers' && id('Can we have a reception with 50 guests?') === 'events-and-weddings' && id('Picking up 4 people from the airport') === 'airport-transfers' })())
check('Sol final review cases', [["Do you have a room for 7 people including 2 adults and 2 kids?","party-7"],["Do you have a room for 4 people with airport pickup included?","party-4"],["Room for 2 adults and a six-month-old baby","party-3"],["room for 2 adults and a small child","party-3"],["room for 2 adults, is there a kids club?","party-2"],["Can you host a wedding reception for 50 guests during our stay?","events-and-weddings"],["Need a room and an airport transfer for 4 people","party-4"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && wren.search("I can't make our reservation, the form won't submit").entry?.id !== 'cancellation-policy')
check('Neon final review cases', [["Room for a couple and 2 kids","party-4"],["Room for a couple with a baby","party-3"],["Room for 2 parents and 2 kids","party-4"],["Room for 2 guests and 2 kids","party-4"],["Room for 2 adults and a newborn baby","party-3"],["Villa for 8 people with a family of 4","party-8"],["I can't make the booking on your website","reserve"],["I won't be able to make it to my Bamboo Deep Tissue massage","cancellation-policy"],["Can you pick us up? There are 4 of us.","airport-transfers"],["Do you have a room for 4 people with an airport transfer?","party-4"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && ['Can we stay with a baby?', 'Can we stay with 2 kids?', 'Can 2 kids stay in our room?', 'Do you have a room near a kids pool?'].every((q) => !/^party-[12]$/.test(wren.search(q).entry?.id || '')) && ['Can we book a Bamboo Deep Tissue massage for 2 adults and 2 kids?', 'Can we book the Sea Moss Wrap for 2 adults and 2 kids?'].every((q) => wren.search(q).type === 'none'))
check('Sol gate review cases', [["Room for 4 people with 2 kids included","party-4"],["We need a room for 2 adults and 2 kids. There are 6 of us in all.","party-6"],["Room for 2 adults and our baby","party-3"],["Room for 2 kids and a parent","party-3"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && wren.search("I can't make our booking. The payment keeps failing.").entry?.id !== 'cancellation-policy' && wren.search('Can my 12-year-old have a Bamboo Deep Tissue massage?').type === 'none')
check('Neon gate review cases', [["Room for 4 people with 2 kids","party-4"],["Room for 8 people with 2 kids","party-8"],["Room for 6 guests and 3 nights, we have 2 kids","party-6"],["Room for 2 adults and a 5-year-old","party-3"],["Room for 2 adults with a 6-month-old","party-3"],["Room for 2 of us and 2 kids","party-4"],["Room for 2 adults, 2 kids, 6 guests total","party-6"],["Can you pick them up? There are 4 people.","airport-transfers"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && ["I can't make the booking on mobile", "I can't make the reservation on my iPhone", "I can't make my booking, the site is down", "I can't make the booking, my card was declined"].every((q) => wren.search(q).entry?.id !== 'cancellation-policy') && ['Can we book the Sunrise Sound Bath for 2 adults and 2 kids?', 'Can minors use the spa?', 'Is the spa open to under 18s?', 'Can kids do sunrise sound bath?', 'Can a child do bamboo deep tissue?'].every((q) => wren.search(q).type === 'none'))
check('a room and an event keep the room answer', wren.search('We need a room for 4 guests and a wedding reception for 50 guests').entry?.id === 'party-4')
check('Sol gate 5c2317d cases', [["Which rooms sleep 4 guests and include airport transfers?","party-4"],["Can you pick them up from the airport for our wedding? There are 4 of us","airport-transfers"],["Can I have a room for 2 adults and my daughter near the spa?","party-3"],["Room for 2 adults and a couple of kids","party-4"],["Room for 2 adults and my 5-year-old","party-3"],["Room for 2 adults and two 5-year-old children","party-4"],["Room for 4 adults and our baby. Can our baby sleep in a crib?","party-5"],["I can't make my booking. It won't go through","reserve"],["I can't make my appointment because I'm ill. Please call my phone","cancellation-policy"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && ['Can my twelve-year-old have a Bamboo Deep Tissue massage?', 'Is there a minimum age for the Sunrise Sound Bath?'].every((q) => wren.search(q).type === 'none'))
check('Neon and Hydrogen gate 5c2317d cases', [["Room for 2 adults and a 5-year-old son","party-3"],["Room for 2 adults and a 6-year-old daughter","party-3"],["Room for 2 adults and 2 sons","party-4"],["Room for 2 adults and our 5-year-old","party-3"],["Room for 2 of us and our baby","party-3"],["Room for 2 adults and a newborn","party-3"],["Room for 2 guests and 2 kids, is breakfast included?","party-4"],["Room for 4 people with 2 kids included","party-4"],["I can't make the reservation on Safari","reserve"],["I can't make the booking on my Mac","reserve"],["I can't make the reservation on desktop","reserve"],["I can't make the booking, the page froze","reserve"],["I can't make my reservation, will I be charged?","cancellation-policy"],["I can't make my booking, do I still have to pay?","cancellation-policy"],["I can't make our dinner reservation, can you phone me?","cancellation-policy"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && ['Can a child do a sound-bath?', 'Is there an age limit for Bamboo Deep Tissue?', 'Can my five-year-old book Bamboo Deep Tissue?', 'Can my little boy get a massage?', 'Is it safe for a single parent and 2 kids?'].every((q) => wren.search(q).type === 'none'))
check('Sol c785f27 cases', wren.search('Can someone age 15 get a full body massage?').type === 'none' && wren.search('Can I get a villa for 5 people and our toddler is already on the reservation?').entry?.id === 'party-5' && wren.search("What's on the Cascade dinner menu for a wedding party of 8 guests?").entry?.id === 'the-cascade' && wren.search("I can't make my dinner reservation until I know when dinner starts.").entry?.id !== 'cancellation-policy')
check('Hydrogen c785f27: any question about ages at the spa is unanswered', ['What age do you have to be for the spa?', 'Is there an age requirement for the spa?', 'What are the ages for the bath house?', 'Do you have an age restriction on massages?', 'What age for a Bamboo Deep Tissue massage?', 'Is there an age policy for the spa?'].every((q) => wren.search(q).type === 'none'))
check('Neon c785f27: answers main gave are kept', [["We have 4 people in our party, can we book a table at The Cascade?","the-cascade"],["Our party has 4 people, can we book a massage?","spa"],["Can 4 people in our party do the yard cooking class?","yard-cooking-class"],["I can't make my stay reservation, how do I book?","reserve"],["I can't make my massage appointment, how do I book?","spa"],["I can't make my booking today, can I call tomorrow?","reserve"],["Can we arrive early for our stay? We are a family of 4.","check-in-and-check-out"],["Does Mango Walk Villa have a plunge pool? We are a family of 4.","mango-walk-villa"],["Is there wifi in Blue Mahoe House for a family of 6?","blue-mahoe-house"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('Sol 4f40df6: answers main gave are kept', [["Can I book Bamboo Deep Tissue for my parents and their friends? They are two couples.","bamboo-deep-tissue"],["I can't make my dinner reservation before I find out when dinner starts.","the-cascade"],["For a wedding party of 8 guests, what time do you serve dinner?","the-cascade"],["Can 4 guests fit in our room? We also need an airport transfer.","party-4"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('Hydrogen 3f07119: fitting on a boat or at a table is not a room search', [["does an airport transfer fit 4 people?","airport-transfers"],["does the catamaran fit 8 people?","sunrise-catamaran"],["can The Cascade fit 6 people?","the-cascade"],["does the cooking class fit 6 people?","yard-cooking-class"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && wren.search('we are 2 adults and 2 kids, is the spa fit for kids?').type === 'none')
// Sol r2: the five bypasses, with link-level checks. Precedence: guards, then room, then meal and outlet, then party size.
check('Sol r2 1: dairy-free is guarded, and the repair keeps the word (it is not read as "daily")', (() => {
  const dairy = wren.analyze('dairy')
  return dairy.length === 1 && dairy[0].t === 'dairy' && !dairy[0].known && wren.search('Can I book dinner at The Cascade for 4 people, dairy-free?').type === 'none' && wren.search('Can I book dinner if I am dairy-free?').type === 'none'
})())
check('Sol r2 2: a vegetarian dinner booking at The Cascade for 4 goes to the front desk, with no Cascade reservation link', (() => {
  const r = wren.search('Can I book a vegetarian dinner at The Cascade for 4 people?')
  const a = wren.noAnswer(r.topic)
  return r.type === 'none' && !r.entry && a.links.some((l) => l.href === data.contact.phoneHref) && !a.links.some((l) => /item=the-cascade/.test(l.href))
})())
check('Sol r2 3: safety at dinner outside after dark goes to the front desk', wren.search('Is it safe for 4 people to eat dinner outside after dark?').type === 'none')
check('Sol r2 4: a room for 4 near where lunch is served is the room answer, not a meal', (() => {
  const r = wren.search('Can I get a room for 4 people near where lunch is served?')
  return r.type === 'answer' && r.entry.id === 'party-4' && !r.entry.links.some((l) => /item=(firefly|the-cascade|sorrel)/.test(l.href))
})())
check('Sol r2 5: lunch for 4 at The Cascade, please, is served at Firefly, with no Cascade reservation link', (() => {
  const r = wren.search('Lunch for 4 people at The Cascade, please')
  return r.type === 'answer' && r.entry.links.some((l) => l.href === 'reserve.html?item=firefly-beach-kitchen') && !r.entry.links.some((l) => /item=the-cascade/.test(l.href) || /Request The Cascade/.test(l.label))
})())
check('Sol r2: dinner at Sorrel for 2 people is routed to the outlet that serves dinner, with no Sorrel reservation link', (() => {
  const r = wren.search('Dinner at Sorrel for 2 people')
  return r.type === 'answer' && r.entry.id === 'sorrel-and-sea-moss' && !r.entry.links.some((l) => /item=sorrel/.test(l.href)) && r.entry.links.some((l) => l.href === 'reserve.html?item=the-cascade')
})())

// Sol r2 matrix: every safety, diet and allergy word, with each of room, meal, outlet and party size, reaches the guard.
const MX = []
for (const ctx of ['a room for 4 people', 'dinner', 'at The Cascade', 'for 4 people']) {
  for (const w of ['safe', 'unsafe', 'dangerous']) MX.push(['Is it ' + w + ' to book ' + ctx + '?', 'safety ' + w + ' / ' + ctx])
  for (const w of ['vegan', 'vegetarian', 'plant-based', 'dairy-free', 'gluten-free']) MX.push(['Can I book ' + ctx + ' if I am ' + w + '?', 'diet ' + w + ' / ' + ctx])
  for (const w of ['a nut allergy', 'allergic to shellfish', 'an intolerance to lactose', 'celiac disease']) MX.push(['Can I book ' + ctx + ' if I have ' + w + '?', 'allergy ' + w + ' / ' + ctx])
}
MX.forEach(([q, name]) => check('Sol r2 matrix (reaches the guard): ' + name, (() => { const r = wren.search(q); return r.type === 'none' && !r.entry })()))

// Sol r2 adversarial: mixed intents, each routed as the precedence says. 'none' is the front desk; otherwise the entry id.
const ADV = [
  ['I want lunch and a room for 4 people', 'party-4'],
  ['Can I get a room for 4 people near where lunch is served?', 'party-4'],
  ['Is the room safe for 4 guests?', 'none'],
  ['Lunch for 4 people at Sorrel, dairy-free', 'none'],
  ['Dinner at Sorrel for 2 people', 'sorrel-and-sea-moss'],
  ['Lunch for four at The Cascade please', 'the-cascade'],
  ['Can I book a room for 4 people if I am dairy-free?', 'none'],
  ['Brunch for 6 people, we are vegetarian', 'none'],
  ['Can I book lunch at Firefly for 4 people, is it dangerous?', 'none'],
  ['I have a nut allergy, can I book a room for 2?', 'none'],
  ['Can a wedding party of 8 guests have lunch?', 'dining'],
  ['Can I book a plant-based lunch for 3 people?', 'none'],
  ['Can I get a vegan room for 4 people?', 'none'],
  ['What time is lunch at The Cascade for 4 people?', 'the-cascade'],
  ['Is there parking for 4 people for dinner?', 'none'],
  ['What is the dinner menu like for vegetarians?', 'dining'],
  ['Can I book a vegan massage for 2?', 'none'],
  ['Do you sell reef-safe sunscreen?', 'what-to-pack'],
  ['Are you vegan friendly?', 'dining'],
  ['Can I book a table for 2 at The Cascade, I am allergic to nuts?', 'none'],
]
ADV.forEach(([q, want]) => check('Sol r2 adversarial: ' + q, (() => {
  const r = wren.search(q)
  return want === 'none' ? r.type === 'none' && !r.entry : r.type === 'answer' && r.entry.id === want
})()))

// Hydrogen r3: headcounts, booking verbs, allergens, and the fuzzy repair. Each misroute class is one shared rule, not a phrase.
const R3 = [
  ['Lunch for 4', 'firefly-beach-kitchen'],
  ['Dinner for 4', 'the-cascade'],
  ['Dinner for two', 'the-cascade'],
  ['Breakfast for 2', 'meal-breakfast'],
  ['party of 6 for lunch', 'firefly-beach-kitchen'],
  ['6 of us for dinner', 'the-cascade'],
  ['table for 4 at lunch', 'firefly-beach-kitchen'],
  ['Save a table for breakfast', 'meal-breakfast'],
  ['Can we dine at Firefly for lunch?', 'firefly-beach-kitchen'],
  ['I would like to request dinner at The Cascade', 'the-cascade'],
  ['Can we have dinner at The Cascade?', 'the-cascade'],
  ['Can I get a table for lunch?', 'firefly-beach-kitchen'],
  ['Can I save a table for lunch for 4 at Firefly?', 'firefly-beach-kitchen'],
  ['Are there taxis?', 'airport-transfers'],
  ['What taxis cost?', 'airport-transfers'],
  ['Any tips for packing?', 'what-to-pack'],
  ['Any tips for packing for dinner?', 'what-to-pack'],
  ['What time is dinner', 'the-cascade'],
  ['What do vegans eat for dinner?', 'the-cascade'],
]
R3.forEach(([q, want]) => check('Hydrogen r3 routes: ' + q, (() => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want })()))
// Over-block: a plain menu or dining question with an allergen word is not the front desk.
;['Do you serve fish?', 'Is there egg on the breakfast menu?', 'do you have vegan options', 'Can a wedding party of 8 guests have lunch?'].forEach((q) =>
  check('Hydrogen r3 not blocked: ' + q, wren.search(q).type !== 'none'))
// Allergen rule: an allergen word is a guard with allergy, sensitivity, intolerance, avoid, -free, or a booking or headcount.
;['Can I book dinner with a fish allergy?', 'I am sensitive to nuts, what can I eat for lunch?', 'Do you have sesame-free dishes?', 'Can I book a table for 2, sesame-free please?', 'Do you serve fish at dinner for 4?', 'Dinner for 4, vegan', 'Lunch for 2 and do you have egg-free options?', 'I avoid shellfish, what is for lunch?', 'I have a mustard intolerance, is there a dinner menu?', 'Can I book lunch for 2 with a sulphite sensitivity?'].forEach((q) =>
  check('Hydrogen r3 guard: ' + q, wren.search(q).type === 'none' && !wren.search(q).entry))
// Fuzzy repair: a near-miss of a guard word is that guard word; a word the site knows in another form is not.
check('Hydrogen r3 repair: "day" stays day, so it is not pay', wren.analyze('day')[0].t === 'day')
check('Hydrogen r3 repair: "taxis" is not guarded', wren.analyze('taxis')[0].t !== 'taxes' && wren.search('Are there taxis?').type === 'answer')
check('Hydrogen r3 guard: a near-miss diet word still reaches the guard', wren.search('Can I book dinner if I am dairi-free?').type === 'none')

// Sol r2 adversarial round 2: 20 mixed intents, each routed by the precedence. 'none' is the front desk.
const ADV2 = [
  ['Can we get a table for 4 at The Cascade for dinner?', 'the-cascade'],
  ['Breakfast for 2 with a nut allergy', 'none'],
  ['Lunch for 6 people, one of us is a vegetarian', 'none'],
  ['What time does breakfast start for 2 guests?', 'meal-breakfast'],
  ['Is it safe to have lunch for 4 on the beach?', 'none'],
  ['Room for 4 near the restaurant, we are gluten-free', 'none'],
  ['Can I book the spa for 2 people?', 'spa-day-guests'],
  ['Dinner at Firefly for 2', 'firefly-beach-kitchen'],
  ['Breakfast at The Cascade for 2', 'the-cascade'],
  ['What do vegans eat for dinner?', 'the-cascade'],
  ['Do you serve fish at dinner for 4?', 'none'],
  ['I have a shellfish allergy, what is for lunch?', 'none'],
  ['Taxis for 4 people from the airport', 'airport-transfers'],
  ['Any tips for packing for dinner?', 'what-to-pack'],
  ['Can I book a sunrise catamaran for 4 people?', 'sunrise-catamaran'],
  ['My dairy-free friend wants lunch for 2', 'none'],
  ['Can I save a table for lunch for 4 at Firefly?', 'firefly-beach-kitchen'],
  ['Brunch for two at Sorrel, can I request it?', 'sorrel-and-sea-moss'],
  ['Is there parking for 2 for lunch?', 'none'],
  ['Lunch for 2 and do you have egg-free options?', 'none'],
]
ADV2.forEach(([q, want]) => check('Sol r2 adversarial round 2: ' + q, (() => {
  const r = wren.search(q)
  return want === 'none' ? r.type === 'none' && !r.entry : r.type === 'answer' && r.entry.id === want
})()))

// Hydrogen r3 exact phrases, with the expected route for each. 'none' is the front desk.
const HYDROGEN_R3 = [
  ['Lunch for 4', 'firefly-beach-kitchen'],
  ['Dinner for 4', 'the-cascade'],
  ['Breakfast for 2', 'meal-breakfast'],
  ['Dinner for two', 'the-cascade'],
  ['Dinner for 4, vegan', 'none'],
  ['Lunch for 2, vegetarian', 'none'],
  ['Can I request dinner tonight, I am vegan?', 'none'],
  ['Can I request dinner for 2, I am vegan?', 'none'],
  ['I would like to dine at The Cascade tonight, I am vegetarian', 'none'],
  ['I have a peanut sensitivity, can I book dinner?', 'none'],
  ['I have a shellfish sensitivity, can I book a table?', 'none'],
  ['Can I book a dairi-free dinner?', 'none'],
  ['what time is dinner', 'the-cascade'],
  ['do you have vegan options', 'dining'],
  ['what time is dinner and do you have vegan options?', 'the-cascade'],
  ['I am vegetarian, what time is breakfast?', 'meal-breakfast'],
  ['do you sell reef-safe sunscreen?', 'what-to-pack'],
  ['is there a kids club or children menu?', 'children'],
  ['Do you have a safe in the room?', 'none'],
]
HYDROGEN_R3.forEach(([q, want]) => check('Hydrogen r3 exact: ' + q, (() => {
  const r = wren.search(q)
  return want === 'none' ? r.type === 'none' && !r.entry : r.type === 'answer' && r.entry.id === want
})()))

// Hydrogen r4: a near-miss of a guard word stays as typed. The fuzzy mapping is gone, so 'spoke', 'prime', 'smoky', 'dancer',
// 'fairy', 'ranger', 'tales', 'safely' are never read as smoke, crime, danger, dairy, taxes or safety.
check('Hydrogen r4 repair: "dairi" and "alergy" stay as typed, and "dairi-free" still reaches the front desk', (() => {
  const d = wren.analyze('dairi')[0], a = wren.analyze('alergy')[0]
  return d.t === 'dairi' && !d.known && a.t === 'alergy' && !a.known && wren.search('Can I book a dairi-free dinner?').type === 'none'
})())
;['fairy', 'hairy', 'diary', 'ranger', 'grime', 'tales', 'tapes', 'safely', 'spoke', 'prime', 'smoky', 'dancer'].forEach((w) =>
  check('Hydrogen r4 repair: "' + w + '" is kept as typed, never a guard word', (() => { const t = wren.analyze(w)[0]; return t.t === w && !t.known })()))
const HYDROGEN_R4 = [
  ['I spoke to someone about airport transfers', 'airport-transfers'],
  ['what is the prime time for dinner', 'the-cascade'],
  ['do you have a smoky snapper dish at The Cascade', 'the-cascade'],
  ['can we hire a dancer for our wedding', 'events-and-weddings'],
  ['Can I book a dairi-free dinner?', 'none'],
  ['Dinner for twenty', 'the-cascade'],
  ['Can I book a wedding for 50 guests?', 'events-and-weddings'],
]
HYDROGEN_R4.forEach(([q, want]) => check('Hydrogen r4 exact: ' + q, (() => {
  const r = wren.search(q)
  return want === 'none' ? r.type === 'none' && !r.entry : r.type === 'answer' && r.entry.id === want
})()))

check('Sol 3f07119 (safety wins over dinner): a safety question about a meal goes to the front desk', wren.search('Where do you serve dinner? Is it safe to walk there after dark?').type === 'none')
check('Sol 3f07119: answers main gave are kept', [["We need a room for 5 guests: 3 adults, 2 kids (a 5-year-old and a 7-year-old).","party-5"],["Where can 6 of us spend the night after the wedding?","party-6"],["Will you have space for 6 of us overnight before our airport pickup?","party-6"],["I can't make my spa reservation over the phone. Is the spa open to day guests?","spa-day-guests"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && wren.search('Can my adult daughter and her child book a Bamboo Deep Tissue massage?').type === 'none' && wren.search('Will we get picked up at the hotel for the cooking class?').entry?.id !== 'airport-transfers')
check('Neon 3f07119: answers main gave are kept', [["Can we book massages for a wedding party of 6 people?","spa"],["Can a wedding party of 8 guests have lunch?","dining"],["Can our birthday party of 6 people book a catamaran tour?","sunrise-catamaran"],["What is included in Mango Walk Villa for a family of 4?","mango-walk-villa"],["I can't make my booking today, what time is check-in?","check-in-and-check-out"],["I can't make my dinner reservation yet, when is dinner?","the-cascade"],["Room for 8 people and 2 are kids","party-8"],["Villa for 5 people and one is a baby","party-5"],["Room for 4 adults and a 2-week-old newborn","party-5"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && wren.search('Do you have wheelchair accessible rooms for a family of 4?').type === 'none')
check('Council R3 (Sol): booking questions get the reserve page or what a saved request is', [["Can I book online?","reserve"],["Is my booking confirmed?","request-status"],["Where is my booking?","request-status"],["Has my reservation been received?","request-status"],["How do I reserve the cooking class?","yard-cooking-class"],["Can I book a massage?","spa"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('Hydrogen PR #22: specific booking questions keep their answers', [["How do I book a wedding?","events-and-weddings"],["How do I book Mango Walk Villa?","mango-walk-villa"],["How do I book a holiday package?","offers"],["How do I book a room for 4 people?","party-4"],["How do I request a reservation?","reserve"],["Can I book dinner online?","the-cascade"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('dinner table questions find The Cascade, not the all-day kitchen', ["Can I book a table for dinner?","Where can I eat dinner?","Can I book dinner online?"].every((q) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === 'the-cascade' && r.entry.links.some((l) => l.href === 'reserve.html?item=the-cascade') }) && wren.search('Can I book a table for lunch?').entry?.id === 'firefly-beach-kitchen')
check('Sol PR #22: a booking mentioned in passing keeps the real question', [["How do I book a room for 10 people?","party-10"],["I have my reservation confirmation. What time do we check out?","check-in-and-check-out"],["What details do I need to make a reservation request?","reserve"],["Can you confirm the price of a room?","stay"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('Hydrogen PR #22: only the whole question "can I book online?" is the reserve answer', wren.search('Can I book a room online for 4 people?').entry?.id === 'party-4' && wren.search('Can I book online with my dog?').type === 'none' && wren.search('Can I book a stay online and check in early?').entry?.id === 'check-in-and-check-out' && wren.search('Can I book a room online?').entry?.id === 'reserve')
check('Neon R3: a place to stay counts adults and children', wren.search('Where can 2 adults and 2 kids stay?').entry?.id === 'party-4' && wren.search('We are 2 adults and 2 kids looking for a place to stay').entry?.id === 'party-4')
check('Neon PR #22: a status asked in passing keeps the real question', [["Was my stay booked with airport transfer?","airport-transfers"],["My booking reference is AH-1234, what time is check-in?","check-in-and-check-out"],["What is the status of the pool?","grounds"],["Can I connect my device to wifi?","wifi-and-work"],["Is my booking confirmed yet?","request-status"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }) && wren.search('Does my booking confirmation include taxes?').type === 'none')
check('Sol R3 re-verdict: more booking phrasings', [["How do I book online?","reserve"],["Where do I find my booking?","request-status"],["Can you confirm my booking?","request-status"],["Where do I find the spa?","location"],["Can you confirm the price of a room?","stay"],["What time is check-in, and where do I find my booking?","check-in-and-check-out"],["Check-in time? Also can you confirm my booking?","check-in-and-check-out"],["Is my booking confirmed?","request-status"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('Sol R3 final: booking status phrasings', [["Can you please confirm my booking?","request-status"],["How do I find my booking?","request-status"],["Could you find my reservation?","request-status"],["Where do I find my booking?","request-status"],["Can you confirm my booking?","request-status"],["What time is check-in, and where do I find my booking?","check-in-and-check-out"],["Can you confirm the price of a room?","stay"],["Where do I find the spa?","location"],["How do I find the beach?","location"],["Do you allow pets, and can you confirm my booking?",null],["Do you send out a wedding brochure?","events-and-weddings"],["Can I host a wedding?","events-and-weddings"],["Can you send me information about airport transfers?","airport-transfers"],["Can you send me information on check in?","check-in-and-check-out"],["Can you send me a brochure with room types?","stay"]].every(([q, want]) => { const r = wren.search(q); return want === null ? r.type === 'none' : r.type === 'answer' && r.entry.id === want }) && wren.search('Can I host a wedding?').entry.links.every((l) => !l.href.startsWith('mailto:')))
check('a party of 4 is still a room search', (() => { const r = wren.search('Room for a party of 4 people'); return r.type === 'answer' && r.entry.id !== 'events-and-weddings' })())
check('a first-night price question is not the cancellation answer', ['What does the first night cost?', 'How much is the first night?'].every((q) => { const r = wren.search(q); return !(r.type === 'answer' && r.entry.id === 'cancellation-policy') }))
check('moving furniture or a shuttle leaving is not a cancellation', ['Can you bring a chair forward?', 'Can you push the chair back?', 'When does the shuttle pull out?', 'Can I move to Jamaica?'].every((q) => { const r = wren.search(q); return !(r.type === 'answer' && r.entry.id === 'cancellation-policy') }))
check('small talk is not an answer', wren.search('hello').type === 'hello' && wren.search('thank you').type === 'thanks')
check('the drive from Montego Bay is about 90 minutes, from every answer that gives it', ['airport-transfers', 'location'].every((id) => /about 90 minutes/.test(wren.byId[id].lines.join(' '))) && !/\b35\b|thirty-five/.test(wren.entries.map((e) => e.lines.join(' ')).join(' ')))
check('the cooking class takes 5 hours', /\b5 hours\b/.test(wren.byId['yard-cooking-class'].lines.join(' ')) && /\(5 hours, /.test(wren.byId.experiences.lines.join(' ')))
check('taxes, tips and all-inclusive: Wren says what the site does not say, with the front desk', [['Are taxes included?', /taxes, service charges or other fees/], ['Should I tip?', /tips are included/], ['Are you all inclusive?', /all-inclusive/]].every(([q, re]) => { const a = wren.noAnswer(wren.search(q).topic); return re.test(a.lines[0]) && /front desk/.test(a.lines[0]) && a.lines.join(' ').includes(data.contact.phone) }))
check('the demo answer is the notice with the phone number, and the emails are marked as examples', wren.byId.demo.lines[0] === data.demoNotice && data.demoNotice.includes(data.contact.phone) && all0().split(data.contact.email).slice(1).every((t) => t.startsWith(' (example address)')))
check('empty and too-long input are handled', wren.search('   ').type === 'empty' && wren.search('x'.repeat(501)).type === 'toolong')
// S2-6 structural checks
const preselects = (e) => e.links.filter((l) => /^reserve\.html\?item=/.test(l.href)).map((l) => l.href)
check('S2-6: breakfast and brunch name no outlet and preselect none', ['Can I book breakfast?', 'Can I reserve brunch?', 'Can I book a table for breakfast?'].every((q) => {
  const e = wren.search(q).entry
  return preselects(e).length === 0 && !/Sorrel|Cascade|Firefly/.test(e.lines.join(' ')) && /front desk is open 24 hours/.test(e.lines.join(' ')) && !/Sorrel|Cascade|Firefly/.test(e.links.map((l) => l.label).join(' '))
}))
check('S2-6: Sorrel & Sea Moss is found by its published all-day menu only', (() => {
  const words = (x) => wren.search(x).type === 'answer' && wren.search(x).entry.id === 'sorrel-and-sea-moss'
  return words('Can I book an all-day menu item at Sorrel?') && !wren.byId['sorrel-and-sea-moss'].keys.split(' ').some((w) => /^(breakfast|brunch)$/.test(w))
})())
check('S2-6: lunch at The Cascade gives its real evening hours and offers Firefly, with no silent switch', (() => {
  const e = wren.search('Can I book lunch at The Cascade?').entry
  const t = e.lines.join(' ')
  return e.id === 'the-cascade' && t.includes('6:00 pm – 10:30 pm') && /does not list lunch at The Cascade/.test(t) &&
    /Firefly Beach Kitchen serves lunch/.test(t) && preselects(e).includes('reserve.html?item=firefly-beach-kitchen')
})())
check('S2-6: dinner at Firefly gives its lunch-only answer and offers The Cascade for dinner', (() => {
  const e = wren.search('Can I book dinner at Firefly Beach Kitchen?').entry
  const t = e.lines.join(' ')
  return e.id === 'firefly-beach-kitchen' && /does not list dinner at Firefly Beach Kitchen/.test(t) && /The Cascade serves dinner: 6:00 pm – 10:30 pm/.test(t)
})())
check('S2-6 review: brunch or breakfast at Sorrel offers no Sorrel reservation link, only the front desk', ['Can I reserve brunch at Sorrel & Sea Moss?', 'Can I reserve breakfast at Sorrel & Sea Moss?', 'Can I book brunch at Sorrel?'].every((q) => {
  const e = wren.search(q).entry
  return e.id === 'sorrel-and-sea-moss' && preselects(e).length === 0 && !e.links.some((l) => /sorrel/i.test(l.href) || /Request Sorrel/.test(l.label)) &&
    /The site does not list (brunch|breakfast) at Sorrel/.test(e.lines.join(' ')) && /front desk is open 24 hours/.test(e.lines.join(' ')) &&
    e.links.some((l) => l.href === data.contact.phoneHref) && e.links.some((l) => l.href === 'contact.html')
}))
check('S2-6 review: lunch at The Cascade offers Firefly and the front desk, never The Cascade', (() => {
  const e = wren.search('Can I book lunch at The Cascade?').entry
  return e.id === 'the-cascade' && JSON.stringify(preselects(e)) === JSON.stringify(['reserve.html?item=firefly-beach-kitchen']) &&
    !e.links.some((l) => /the-cascade/.test(l.href) || /Request The Cascade/.test(l.label)) &&
    e.links[0].label !== 'Request The Cascade' && e.links.some((l) => l.href === data.contact.phoneHref) && e.links.some((l) => l.href === 'contact.html')
})())
check('S2-6 review: lunch at Firefly with a gluten allergy is a front desk answer, not a reservation', (() => {
  const r = wren.search('Can I book lunch at Firefly Beach Kitchen with a gluten allergy?')
  return r.type === 'none' && !r.entry
})())
check('S2-6 review 3: a party-size lunch at The Cascade links Firefly Beach Kitchen, not a Cascade reservation', (() => {
  const r = wren.search('Can I book lunch at The Cascade for 4 people?')
  return r.type === 'answer' && r.entry.links.some((l) => l.href === 'reserve.html?item=firefly-beach-kitchen') && !r.entry.links.some((l) => /item=the-cascade/.test(l.href) || /Request The Cascade/.test(l.label))
})())
check('S2-6 review 3: a party-size brunch at Sorrel says the site does not list brunch there, with no Sorrel reservation link', (() => {
  const r = wren.search('Can I book brunch at Sorrel for 2 people?')
  return r.type === 'answer' && r.entry.id === 'sorrel-and-sea-moss' && r.entry.lines.join(' ').includes('does not list brunch at') && !r.entry.links.some((l) => /item=sorrel-and-sea-moss/.test(l.href))
})())
check('S2-6 review 3: a party-size booking with an allergy at an outlet gets the front desk, with no outlet reservation link', (() => {
  const r = wren.search('Can I book dinner at The Cascade for 4 people with a nut allergy?')
  const a = wren.noAnswer(r.topic)
  return r.type === 'none' && !r.entry && a.lines.join(' ').includes(data.contact.phone) && !a.links.some((l) => /item=the-cascade/.test(l.href))
})())
check('S2-6 review: allergy and diet questions about meals reach the front desk, with its phone and email', ['Can I book dinner if I have a nut allergy?', 'Can I book dinner if I have a gluten allergy?', 'Can I book breakfast if I have a nut allergy?'].every((q) => {
  const r = wren.search(q)
  const a = wren.noAnswer(r.topic)
  return r.type === 'none' && a.lines.join(' ').includes(data.contact.phone) && a.lines.join(' ').includes(data.contact.email) && a.links.some((l) => l.href === data.contact.phoneHref)
}))
check('S2-6: the FAQ check-in answer gives the Stay page phone wording, in every copy of it', (() => {
  const t = wren.search('What time is check-in?').entry.lines.join(' ')
  const faq = data.faq.items.find((f) => f.id === 'check-in-and-check-out')
  return t.includes('Phone the front desk the day before you travel.') && !/write to the front desk/i.test(t) &&
    faq.answer.includes('Phone the front desk the day before you travel.') && !/write to/i.test(faq.answer) &&
    !wren.entries.some((e) => /write to the front desk the day before/i.test(e.lines.join(' ')))
})())
const none = wren.noAnswer()
const noneText = none.lines.join(' ') + none.links.map((l) => l.href).join(' ')
check('no-answer gives the front desk phone and email', noneText.includes(data.contact.phone) && noneText.includes(data.contact.email))
check('no-answer offers tel: and mailto: links', none.links.some((l) => l.href.startsWith('tel:')) && none.links.some((l) => l.href.startsWith('mailto:')))
check('identity answer says it is not a person and not an AI', /not a person/.test(wren.byId.identity.lines.join(' ')) && /not an AI/.test(wren.byId.identity.lines.join(' ')))
const all = wren.entries.map((e) => e.lines.join(' ')).join('\n')
check('no bare "$" price, no "USD 420" and no old currency anywhere', !/(?<!\bUS)\$\d/.test(all) && !/USD \d/.test(all) && !/\bjmd\b|\bj\$|jamaican dollar/i.test(all))
check('the currency answer says US dollars', /^Prices are in US dollars \(USD\)\./.test(wren.byId.currency.lines[0]))
check('every price is written US$', (all.match(/US\$[\d,]+/g) || []).length > 20)
check('no "concierge" and no "12 spa rituals"', !/concierge/i.test(all) && !/12 (spa )?rituals/i.test(all))
// One cancellation answer, from every path: the words of the question never choose between two answers.
const cancelText = wren.byId['cancellation-policy'].lines.join(' ')
const cancelCases = cases.filter((c) => c[1] === 'cancellation-policy')
const complete = (t) => t.includes('For stays: free cancellation up to seven days before arrival; inside seven days, the first night is retained.') &&
  t.includes(data.policies.cancellationScopeNote) && /\bevents\b/.test(t) && /open 24 hours/.test(t) && t.includes(data.contact.phone) && t.includes(data.contact.email)
check('the cancellation answer: the rule scoped to stays in its own sentence, the scope note, and the front desk contacts', complete(cancelText))
check('the rule is built from the data', (() => {
  const other = AH.concierge.createEngine({ ...data, policies: { ...data.policies, cancellation: 'Free cancellation up to nine days before arrival. Inside nine days, two nights are retained.' } })
  return other.search('Can I cancel?').entry.lines[0].startsWith('For stays: free cancellation up to nine days before arrival; inside nine days, two nights are retained. ')
})())
check('every cancellation question gets that one text', cancelCases.length > 90 && cancelCases.every(([q]) => wren.search(q).entry.lines.join(' ') === cancelText))
check('there is one cancellation entry, with front desk links', !wren.byId['cancellation-scope'] && wren.entries.filter((e) => /cancel/i.test(e.question)).length === 1 &&
  [data.contact.phoneHref, data.contact.emailHref, 'contact.html', 'policies.html'].every((h) => wren.byId['cancellation-policy'].links.some((l) => l.href === h)))
check('anything the site sells or a guest might plan: the same answer for every way of asking', (() => {
  const things = [...['stays', 'packages', 'treatments', 'outlets', 'experiences'].flatMap((k) => data[k].map((i) => i.name)), 'a wedding', 'my party', 'Christmas', "New Year's Eve", 'the gala', 'my dog', 'the deposit', 'a room for 4 people']
  const asks = ['Can I cancel X?', 'Refund X', 'X cancellation policy', 'Can I cancel X and my room?', 'Can I change my booking for X?', 'Can I reschedule X?', 'Can I get my money back for X next weekend?']
  return things.every((t) => asks.every((a) => wren.search(a.replace('X', () => t)).entry === wren.byId['cancellation-policy']))
})())
check('no answer and no chip beside one shows the rule without "For stays" and the front desk', (() => {
  const shown = []
  const see = (r) => { if (r.type === 'answer') shown.push(r.entry, ...wren.related(r.entry, r.alts)) }
  for (const [q] of cases) see(wren.search(q))
  for (const e of wren.entries) { shown.push(e); see(wren.search(e.question)); wren.related(e, []).forEach((x) => see(wren.search(x.question))) }
  for (const q of ['What is free within seven days?', 'Is the first night of my package retained?', 'What are the rules for a wedding?', 'What is your policy?']) see(wren.search(q))
  return shown.every((e) => { const t = e.lines.join(' '); return !/free cancellation|seven days|first night is/i.test(t) || t === cancelText })
})())
check('clicking the cancellation chip opens the same answer', wren.search('What is the cancellation policy?').entry === wren.byId['cancellation-policy'])
check('changing money or towels, or asking if prices change, is not a cancellation', ['Can I change money?', 'Where can I change my US dollars?', 'How often do you change the towels?', 'Do prices change at Christmas?', 'Where can I exchange currency?', 'Where is the changing room?'].every((q) => { const r = wren.search(q); return r.type !== 'answer' || r.entry.id !== 'cancellation-policy' }))
check('breakfast: what the site says, then the front desk', (() => {
  const t = wren.search('When is breakfast?').entry.lines.join(' ')
  return t.includes(data.policies.packagesInclude) && /Breakfast times are not listed on this site\. Ask the front desk\./.test(t)
})())
check('brunch: not listed, and no outlet or package is offered in its place', (() => {
  const t = wren.search('Where is brunch?').entry.lines.join(' ')
  return /^Brunch is not listed on this site\. Ask the front desk\./.test(t) && !/Sorrel|terrace|package/i.test(t)
})())
check('a meal with no hours gets the front desk: 24 hours, phone and email', ['When is breakfast?', 'Where is breakfast?', 'Where is brunch?', 'What time is lunch?'].every((q) => {
  const e = wren.search(q).entry
  const t = e.lines.join(' ')
  return /front desk is open 24 hours/.test(t) && t.includes(data.contact.phone) && t.includes(data.contact.email) && e.links.some((l) => l.href === data.contact.phoneHref)
}))
check('the "All day" menu label is never given as opening hours', [...wren.entries, ...['breakfast', 'brunch', 'lunch', 'dinner'].map((m) => wren.search('Where is ' + m + '?').entry)].every((e) => !/open all day|all day(?! menu)/i.test(e.lines.join(' '))))
check('no meal question ever becomes a "does not say whether" topic', ['breakfast', 'brunch', 'lunch', 'dinner', 'supper'].every((m) => ['When is ', 'What time is ', 'Where is ', 'When do you serve '].every((q) => { const r = wren.search(q + m + '?'); return r.type === 'answer' && !r.topic })))
check('Twelve Days of Haven shows its three nights', /3 nights/.test(wren.byId['twelve-days-of-haven'].title))
check('"1 guests" never appears', !/\b1 guests\b/.test(all))
check('Firefly and Sorrel hours send the guest to the front desk', /Ask the front desk for the hours at .*Firefly Beach Kitchen/.test(wren.byId.hours.lines.join(' ')))
check('Wren does not say "published" to guests, outside the treatment caveat owned by another change', !/published/i.test(wren.entries.filter((e) => e.kind !== 'treatment').map((e) => e.lines.join(' ')).join(' ')))
check('a party answer lists only stays that sleep the number, and never a package', (() => {
  const t = wren.search('Room for 4 people').entry.lines.join(' ')
  return /Mango Walk Villa/.test(t) && /Blue Mahoe House/.test(t) && !/Driftwood|Sea Grape|Festive|Twelve Days|Solstice|New Year/.test(t)
})())
check('the cooking class is one class, never three start times', !/Starts 8 am/.test(wren.byId['yard-cooking-class'].lines.join(' ')))
check('no smoking or pet question is answered by a menu item', ['Can I smoke?', 'Are dogs allowed?', 'Is smoking allowed?'].every((q) => wren.search(q).type === 'none'))
check('Wren says the site does not say when it has no answer on smoking', /does not say whether smoking is allowed/.test(wren.noAnswer('smoking is allowed').lines.join(' ')))
check('every answer has an attribution question and a link', wren.entries.every((e) => e.question && e.links.length))
check('every bookable item links to reserve.html?item=<id>', ['stays', 'packages', 'treatments', 'outlets', 'experiences'].every((k) => data[k].every((i) => wren.byId[i.id].links.some((l) => l.href === `reserve.html?item=${i.id}`))))
check('every FAQ answer links to faq.html#<id>', data.faq.items.every((f) => wren.byId[f.id].links.some((l) => l.href === `faq.html#${f.id}`)))
check('only a couples treatment with no stated unit gets the per couple or per person caveat', data.treatments.every((t) => { const line = wren.byId[t.id].lines.join(' '); return /couple/i.test(t.name) && !t.priceUnit ? /per couple or per person/.test(line) : !/per couple or per person/.test(line) }) && data.treatments.some((t) => /couple/i.test(t.name) && !t.priceUnit) && data.treatments.some((t) => !/couple/i.test(t.name) && !t.priceUnit))
check('every related id resolves', wren.entries.every((e) => e.related.every((id) => wren.byId[id])))
check('suggested questions each find an answer', wren.suggested.every((q) => wren.search(q).type === 'answer'))
check('P-40: a getting-there phrase is not an event being arranged', [["arrange airport transfers for our wedding","airport-transfers"],["organise our holiday party","events-and-weddings"],["can you arrange a wedding package for us","events-and-weddings"],["could you organise a wedding package","events-and-weddings"]].every(([q, want]) => { const r = wren.search(q); return r.type === 'answer' && r.entry.id === want }))
check('first three suggested questions are the published ones', wren.search(wren.suggested[0]).entry.id === 'offers' && wren.search(wren.suggested[1]).entry.id === 'airport-transfers' && wren.search(wren.suggested[2]).entry.id === 'spa-day-guests')

for (const [name, ok] of checks) if (!ok) { failed++; console.log('FAIL  ' + name) }
console.log(`${total + checks.length - failed}/${total + checks.length} passed (${total} query cases, ${checks.length} checks)`)
process.exit(failed ? 1 : 0)
