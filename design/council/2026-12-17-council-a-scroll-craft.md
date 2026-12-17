# Council A: scroll-craft for the hero and the day chart

**Date:** 2026-12-17
**Decision:** NO (unanimous, 3 of 3)

## Question

Should the scroll-craft technique drive the home hero and the "A day at the Haven" chart, so that scrolling moves the scene from dawn to night?

## Constraints

- Existing photos only. No generated imagery: kie.ai and paid generators are banned.
- Windows desktop verification only.
- Must respect `prefers-reduced-motion`.
- Must not harm Core Web Vitals on a 390px phone.

## Votes

| Seat | Vote |
| --- | --- |
| Opus 5.5 | NO |
| Gemini 4 Hydrogen | NO |
| Gemini 4 Neon (in Sol's seat; Sol was unavailable) | NO |

## Reasons

1. **The photo library cannot carry one scene from dawn to night.** There is no true night photo. `photo-09`, used for Night, is a dusk pool shot. No two photos share a viewpoint, and there are no cut-out layers, so a scroll would read as a slideshow. Tinting a photo to fake the time of day would break DESIGN.md §5.
2. **The design rules forbid it.** DESIGN.md §7 and §9 ban scroll-driven motion, parallax and extra pinned elements. The day chart is finished artwork.
3. **The tab-driven chart already does the job.** It gives guests dawn to night at their own pace and opens at the current hour in Negril. Scroll control adds spectacle, not information, and pushes the rooms and rates further down the page.
4. **Accessibility.** It would conflict with the chart's tablist and with scroll state. Reduced motion would need a second version of the experience.
5. **Phone performance.** The image weight already has no slack, and a scroll engine adds about 84 KB of JavaScript.
6. **Browser support.** CSS scroll-driven animations only reached Baseline in October 2026.
7. **Late-stage risk.** This would be a regression risk at a stage when the site should be stabilising.

## What would change the vote

A real photo set shot from one fixed viewpoint at dawn, noon, dusk and night. Without that set, the answer stays NO.

## Follow-ups for the polish PR

These came out of the council and go to the polish PR, not this decision:

- The magenta hour marker renders 0px wide.
- There is a 16px gap between the sea and the horizon.
- On First light and Night, the description appears above the heading.
- All 9 hour photos load eagerly (about 2.34 MB at 390px). They should be lazy-loaded.
- The hero `sizes` attribute is too large on phones.
