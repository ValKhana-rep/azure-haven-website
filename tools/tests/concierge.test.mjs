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
const data = (await import(pathToFileURL(path.join(root, 'content/site-data.mjs')).href)).default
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
  ['I cancelled my trip, what happens to the first night', 'cancellation-scope'], // a trip may be the boat trip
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
  ['I need to change my booking and add a pet', 'none'],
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
  // the rule covers stays only: anything else gets the scope note and the front desk
  ['Can I cancel a package?', 'cancellation-scope'],
  ['Can I cancel my holiday package?', 'cancellation-scope'],
  ['Are the packages refundable?', 'cancellation-scope'],
  ['Can I cancel Twelve Days of Haven?', 'cancellation-scope'],
  ['Can I cancel a treatment?', 'cancellation-scope'],
  ['What if I need to cancel my massage?', 'cancellation-scope'],
  ['Can I cancel the Bamboo Deep Tissue?', 'cancellation-scope'],
  ['cancel a dinner table', 'cancellation-scope'],
  ['Can I get a refund for the sunrise catamaran?', 'cancellation-scope'],
  // a stay named beside something else is still about the something else
  ...['Can I cancel the Family Escape stay package?', 'Can I cancel a spa treatment booked with my room?', 'Can I cancel my room package?',
    'Can I cancel my wedding at Blue Mahoe House?', 'Can I cancel my room and my massage?', 'What is the refund policy for rooms and packages?',
    'Can I cancel dinner at The Cascade during my stay?', 'Can I cancel the catamaran trip but keep my suite?', 'If I cancel my villa, is the cooking class refunded?',
    // short names, other words for cancelling, typos
    'Can I cancel the Family Escape?', 'Can I cancel my table at Sorrel?', 'Can I cancel Firefly?', 'Can I cancel my booking for the Blue Hole?',
    "Can I cancel my New Year's Eve booking?", 'Can I get my money back for the massage?', 'can I cancle my masage', 'Is the spa non-refundable?',
    'Can I cancel an activity?', 'Can I cancel my restaurant booking?', 'Can I cancel my airport transfer?',
  ].map((q) => [q, 'cancellation-scope']),
  // plain stay questions keep the rule
  ['Can I cancel my stay?', 'cancellation-policy'],
  ['Can I cancel Mango Walk Villa?', 'cancellation-policy'],
  ['Do you offer refunds on rooms?', 'cancellation-policy'],
  ...['Can I cancel Sea Grape?', 'cancel my Sea Grape Suite booking', 'cancellation policy', 'refund policy', 'What is your cancellation policy for rooms?',
    'Is my reservation refundable?', 'Can I cancel two nights of my stay?', 'Can I cancel 5 days before arrival?', 'What if my plans change?', 'Can I cancel it?',
    'How late can I cancel my booking?', 'Can I get my money back for my villa?', 'can I cancle my resevation',
  ].map((q) => [q, 'cancellation-policy']),
  // an allow-list: any word that is not plain or about a stay gets the scope note, events, seasons and unknown nouns alike
  ...['Can I cancel my reception at Blue Mahoe House?', 'What is the cancellation policy for New Year\'s Eve?', 'cancel my party', 'cancel the Christmas dinner',
    'refund for the catamaran', 'cancellation for The Solstice Wellness Package', 'Can I cancel my room over New Year?', 'In the event of a storm, can I cancel my suite?',
    'Can I cancel Twelve Days?', 'cancel 12 days of haven', 'What is the cancellation policy for December?', 'Can I cancel my yoga retreat?', 'refund for my birthday cake',
    'Can a day guest cancel?', 'cancel my cooking', 'cancilation of my weding', 'change of plans for our wedding', 'cancel booking for 26 December', 'Can I cancel an offer?',
    'What does the cancellation policy cover?', 'Can I cancel my Bath House booking?', 'cancel something else',
  ].map((q) => [q, 'cancellation-scope']),
  ['Is the deposit refundable?', 'none'],
  // contact, booking, location, children
  ['What is the phone number for the front desk?', 'contact'],
  ['How do I contact you?', 'contact'],
  ['What is your email address?', 'contact'],
  ['How do I book?', 'reserve'],
  ['How do I make a reservation?', 'reserve'],
  ['What is the address?', 'location'],
  ['Are there activities for kids?', 'children'],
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
const check = (name, ok) => checks.push([name, !!ok])

check('at least 40 query cases', total >= 40)
check('small talk is not an answer', wren.search('hello').type === 'hello' && wren.search('thank you').type === 'thanks')
check('empty and too-long input are handled', wren.search('   ').type === 'empty' && wren.search('x'.repeat(501)).type === 'toolong')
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
check('cancellation stated in full', /seven days before arrival/.test(wren.byId['cancellation-policy'].lines.join(' ')) && /first night is retained/.test(wren.byId['cancellation-policy'].lines.join(' ')))
check('every cancellation answer carries the scope note', ['What is the cancellation policy?', 'Can I cancel my room?', 'Can I cancel a package?', 'Can I cancel a treatment?'].every((q) => wren.search(q).entry.lines.includes(data.policies.cancellationScopeNote)))
check('anything but a plain stay never gets the stay rule, and gets the scope note first, then the front desk', cases.filter((c) => c[1] === 'cancellation-scope').every(([q]) => {
  const e = wren.search(q).entry
  const t = e.lines.join(' ')
  return !/seven days|first night|free cancellation/i.test(t) && e.lines[0] === data.policies.cancellationScopeNote && t.includes(data.contact.phone) && t.includes(data.contact.email) && e.links.some((l) => l.href === 'contact.html')
}))
check('no other route leads to the stay rule: the matcher, its related answers and the chips on package, treatment, table and experience answers', (() => {
  const rule = 'cancellation-policy'
  const things = [...['packages', 'treatments', 'outlets', 'experiences'].flatMap((k) => data[k].map((i) => i.name)), 'a wedding', 'a party', 'Christmas', "New Year's Eve", 'the gala']
  const asks = ['What is the policy for X?', 'What are the rules for X?', 'Is X free within seven days?', 'Is the first night of X retained?', 'Can I cancel X?', 'Refund X', 'X cancellation policy', 'Can I cancel X and my room?']
  return things.every((t) => asks.every((a) => {
    const r = wren.search(a.replace('X', t))
    return r.type !== 'answer' || (r.entry.id !== rule && !wren.related(r.entry, r.alts).some((e) => e.id === rule) && !/seven days before|first night is/i.test(r.entry.lines.join(' ')))
  })) && wren.entries.filter((e) => ['package', 'treatment', 'outlet', 'experience'].includes(e.kind)).every((e) => !e.related.includes(rule))
})())
check('each cancellation chip opens the answer it names', ['cancellation-policy', 'cancellation-scope'].every((id) => wren.search(wren.byId[id].question).entry === wren.byId[id]))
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
check('first three suggested questions are the published ones', wren.search(wren.suggested[0]).entry.id === 'offers' && wren.search(wren.suggested[1]).entry.id === 'airport-transfers' && wren.search(wren.suggested[2]).entry.id === 'spa-day-guests')

for (const [name, ok] of checks) if (!ok) { failed++; console.log('FAIL  ' + name) }
console.log(`${total + checks.length - failed}/${total + checks.length} passed (${total} query cases, ${checks.length} checks)`)
process.exit(failed ? 1 : 0)
