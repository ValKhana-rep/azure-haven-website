# Agent instructions

This repository follows the ValKhana development workflow. Load the `valkhana-workflow` skill for roles, lifecycle and
tooling. The rules below are mandatory here even if that skill is unavailable.

## Project

- Azure Haven is a fictional boutique coastal wellness retreat in Negril, Jamaica, made for a coursework demonstration.
  Use synthetic data only. The phone number was supplied by the owner; the `.example` addresses are placeholders.
- Plain HTML, CSS and JavaScript. `tools/build.mjs` generates the pages from `src/` and `content/site-data.mjs`.
- Facts and rules live in: `content/site-data.mjs` (every fact on the site), `content/images.json` (photographs),
  `BRIEF.md` (facts, copy and technical contract), `CONTRACT.md` (build contract and the connected build), `DESIGN.md`
  (design record), `README.md` (layout and deploy) and `docs/hosting.md`. Read those for detail; do not copy them here.
- Prices are US dollars (USD). Keep the original numbers; never convert them.
- Generated and committed: `site/*.html` and `site/assets/css/site.css`. Never hand-edit those. After changing `src/`,
  `content/` or `tools/`, regenerate them and commit every change under `site/`.
- Hand-written sources, edited in place: `site/assets/js/`, `site/assets/img/` and `site/assets/fonts/`. The connected
  build copies from them.
- The public build never links to the Hub. The connected build (`dist-connected/`) is never committed.
- `STATUS.md` is historical (a snapshot from 2026-12-16). Read it for context only; it is not a task list.

## Build and test

CI is the check. `.github/workflows/ci.yml` runs on pull requests, pushes to `main`, manual runs
and the merge queue. Its commands, in order:

- `npm ci`, then `npx playwright-core install --with-deps chromium`
- `node tools/build.mjs --strict`, then `node tools/qa/guard.mjs public site`
- `node tools/build.mjs --target=connected --strict`, then `node tools/qa/guard.mjs connected dist-connected`
- `node tools/qa/wren-ai.e2e.mjs`
- `node tools/qa/a11y.mjs --page=index,reserve,my-stays --fail-on=serious,critical`
- the `site/` freshness check (fails on any change under `site/`)
- `node --test "tools/tests/*.test.mjs"`, `node tools/qa/facts.mjs`, `node tools/qa/booking.e2e.mjs`

The required check is `ci`. The `quality` job (full accessibility and layout reports) is informational and never blocks.

By default no code runs on the owner's laptop: no `node`, `npm`, `npx`, Python, builds, lint or tests, not even a one-line
script. If this project's design needs code to run there, the coordinator asks the owner once for the project. The owner
approves or rejects it, and an approval is recorded in the project profile below. No approval is recorded today.

## Project profile

| Value | Entry |
|---|---|
| Fast check and required check | No separate fast check. Required check: `ci`. |
| Pre-PR command | None yet. A per-project check on the pre-PR machine is planned; CI is the check until then. |
| Where lint, tests and builds must not run | The owner's laptop, including `node --test`, `node tools/build.mjs` and one-line node scripts. |
| Code approved to run on the owner's laptop | none |
| Jobs in one PR run, runners available, PRs in CI at once | 2 CI jobs (`ci` and `quality`) plus code scanning (2 or more jobs); about 20 runners shared with the other repositories; 2 PRs at once. `quality` is skipped in the merge queue. |
| Security files (clearance needed) | Sign-in and requests: `src/connected/assets/js/reserve-ticket.js`. Call panel and call-token request: `src/connected/assets/js/wren-call.js`, `wren-ai.js`, `vendor/`, `src/lib/call-vendor.mjs`. What reaches the assistant: `src/connected/assets/js/wren-ai.js`, `src/lib/connected-concierge.mjs`, `src/lib/wren-knowledge.mjs`. Headers, script loading and guards: `src/lib/connected-csp.mjs`, `src/layout.mjs`, `tools/build.mjs`, `tools/qa/guard.mjs`. Visitor details: `site/assets/js/booking-core.js`, `reserve.js`, `my-stays.js`, `concierge.js`. |
| Full Stop paths | `.github/`, `tools/deploy/`, `AGENTS.md`, `CLAUDE.md`, credentials. |
| Sensitive areas (coordinator clearance) | Reservation requests, sign-in, the help and call assistant, links to the Hub. |
| Environments | Public site on GitHub Pages, deployed automatically on merge to `main`. Connected copy on the Hub: Preview, then Demo, deployed from the CI artifact in a recorded window by the coordinator. |
| Deployment mode | Public site: each merge to `main` deploys it. It has no Preview; the browser tests in `ci` on the built site are the check before merge, and the live page is checked after it. Connected copy: window for the work finished by 2026-12-22 (owner approved deploying the finished fixes together in one Hub window, 2026-12-22). Later connected changes need Preview and Demo evidence per PR, unless the owner approves another window. |
| Who may dismiss code-scanning alerts | The owner only. Agents never dismiss alerts. |
| Spend rules | No spend of any kind without the owner's explicit approval of that item. The project is zero-cost. |
| Parked by the owner | Live test calls, the public phone number service, legal and data-protection registration. |

## Pull requests

- One independent Opus review of the exact current head must return PASS before merge. The implementer never reviews its
  own change.
- A new commit makes an earlier PASS stale. Get a new review for the new head.
- No reviewer substitution. If the Opus review cannot be completed, the PR is not ready: report it.
- Security files need the coordinator's `SOL CLEAR #<n> at <full sha>` for the exact head. For sensitive areas, review
  starts after the coordinator's `SOL CLEAR`; only a serious finding the coordinator has confirmed in the code holds the PR.
- Full Stop paths need `FULL STOP OK #<n> at <full sha>` for the exact head, quoting the owner's approval.
- Clearances never carry over to a new head.
- Keep a PR to about 400 changed lines, excluding the generated files under `site/` (the HTML pages and `site.css`).
- When templates, content or tools change, commit the regenerated files under `site/`. Build them on the pre-PR machine with
  `node tools/build.mjs --strict`, never on the laptop.
- Review verdict comments use this format: `PASS <sha> round N — <reason>` or `FAIL <sha> round N — <reason>`, with the full SHA.
- Merge through the merge queue with squash, using the full SHA from git or `gh` output:
  `gh pr merge <N> --squash --match-head-commit <SHA>`.
- BEHIND is not a reason to rebase. Only merge conflicts are.
- Never use `--admin`. Never bypass rulesets or change repository settings.

## Merge policy

Conditional full-send: an agent may merge only when every rule above is met for the exact head (one Opus PASS, green `ci`,
and any clearance the PR needs). A Full Stop path without a valid `FULL STOP OK` for the exact head is full-stop: prepare the
PR and the owner decides. With it, the normal conditions apply. Anything else that misses a condition is full-stop too.

## Public communication

This repository is public. Never post outside it (issues, comments, upstream PRs, messages) without the owner's approval of
the final text. Never put private paths, hostnames, IP addresses, ports, email addresses, tokens or the owner's name in
any file, commit, PR or comment. Write "the owner's laptop", "the pre-PR machine" and "the Hub".
