# Status: RESUMED by the owner, 2026-12-16 (small batches, about 5 agents at a time, effort medium)

The earlier pause is lifted. Run agents in small batches so one burst does not use the 5-hour allowance.
Claude models only, effort medium, best model per task.

## In flight when paused
Workflow `azure-haven-design-system` (run wf_f41265a2-6fa), four agents, allowed to finish their own files:
system (DESIGN.md, src/styles/00-30, layout), artwork (src/lib/chart.mjs, day.js, 40-chart.css),
booking (reserve, my-stays, booking-core, e2e tests), tools (tools/qa, tools/check.mjs, images.json, chrome.js, concierge.js).

## Done
- 13 pages of structure and copy (src/pages), reviewed for facts and structure; generator tools/build.mjs; facts in content/site-data.mjs.
- Direction chosen: CHART (design/directions/chart), with horizon's dawn-to-night colour in the day section and larger photos.
- Unit tests: 62 pass at 17:26. Booking end-to-end at 17:28: 18 pass, 21 fail (being fixed by the booking agent).

## Next, only after the owner says continue
1. Check the four results: `node tools/build.mjs`, unit tests, `node tools/qa/booking.e2e.mjs`, look at screenshots of all pages.
2. Page designers, one per page (src/styles/50-<page>.css plus page markup).
3. Independent review on desktop and phone, fixes, then every check in tools/qa on the whole site.

## Currency
The owner changed the currency from JMD to USD on 2026-12-17. The numbers are the original ones, not converted; prices are written US$1,240.

## Open questions for the owner
- Blue Mahoe House boardroom: 20 (original FAQ, used now) or 12 (original hidden data)?

Repository: https://github.com/ValKhana-rep/azure-haven-website (public). Baseline 94fcc9f. Changes go through PRs (see the 2026-12-17 pipeline).
