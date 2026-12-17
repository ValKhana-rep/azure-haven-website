# Council B: professional-quality audit

**Date:** 2026-12-17
**Run at:** commit `4eabfcd`
**Status:** Highs fixed or in flight. Re-run pending after `release/polish` merges; final sign-off pending.

## Purpose

A professional-quality audit of 13 pages plus the menu, Wren, the reserve bar and the booking flow.

## Method

- Widths 1440, 768, 390 and 360.
- Keyboard-only navigation.
- `prefers-reduced-motion`.
- A checklist of AI-template tells.
- Core Web Vitals on a 390px phone.

## Seats and verdicts

| Seat | Findings | Verdict |
| --- | --- | --- |
| Opus 5.5 | 33 (5 high, 14 medium, 14 low) | "Does not read as a template; words and trust details let it down." |
| Gemini 4 Hydrogen | AH-01..08 (1 high) | "Bespoke, not template." |
| Gemini 4 Neon (in Sol's seat; Sol was unavailable) | B-01..17 (3 high) | "Authored, high-craft." |

## Highs and where each was fixed

| Finding | Where fixed |
| --- | --- |
| H1 delete from browser | PR #10 (merged as `a8f7999`) |
| H2 cancellation scope | PR #10 |
| H3 internal price note shown to guests | PR #10 |
| H4 auditor voice in guest copy | PR #10 |
| H5 Wren wrong answers | PR #10 |
| B-01 Wren couples caveat on solo treatments | `fix/council-b`, being folded into `release/polish` |
| B-02 reserve bar covers the contact form | `fix/council-b`, being folded into `release/polish` |
| B-03 218 KB unminified CSS, no font preload | `fix/council-b`, being folded into `release/polish` |
| AH-01 haven opener `sizes` sent a 499 KB image to a 390px phone | swarm branch `img`, in `release/polish` |

The medium findings also go through `fix/council-b` into `release/polish`.

## Dismissed

- **AH-04:** long tasks of 50 to 65 ms. Marginal.
- **Minifying hand-written JS:** left unminified because it is source.

## Open question for the owner

Does the cancellation scope cover packages? `cancellationScope` in site-data is `null`. The copy currently says the policy covers stays only and asks guests to ask about the rest.

## Next

Re-run the audit after `release/polish` merges, then give final sign-off.
