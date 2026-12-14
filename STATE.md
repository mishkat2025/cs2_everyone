# STATE

Checkpoint file for the motion, engine and coverage program (see `CLAUDE.md`, format in
`docs/spec/R10-reports-gates.md`).

## Current session and phase

- **Session:** S1 — Foundation and harness. **Phase:** work done and checked; waiting at the exit gate for
  the owner (visual check of the side branch, and the questions below).
- **Date:** 2026-12-15.

## Branch and last commit

- **Branch:** `motion-program`, pushed to GitHub. Nothing has been merged to `main`, so the live site is
  unchanged (still the build of `912c1f3`).
- **Last commit:** see `git log`; the S1 commits follow `6b2dc51`.
- **Restore tag `pre-motion-baseline`:** created locally on `912c1f3` (not pushed).

## Registry counts (`docs/TOPIC_INVENTORY.json`)

| By status | Topics |
|---|---|
| not-started | 149 |
| planned, in-development, implemented, tested, verified | 0 |

| By level | Existing | Target |
|---|---|---|
| L3 | 149 | 149 |
| L0, L1, L2 | 0 | 0 |

Coverage (R5): catalog 0 / 149, tested 0 / 149, verified 0 / 149. All 149 existing experiences are candidates
for **Retained**; none counts until it has characterization tests.

Adapter feasibility: easy 129, moderate 20, rewrite 0. Family fit: clean 136, partial 13.

## In-progress topic and exact next file

None. No topic work has started.

## Known failing checks

- Build: passing. Tests: 1,671 of 1,671 passing (34 files). Size check (`npm run check:size`): within budget.
- Lint: no linter exists (**NOT RUN**, owner decision, ADR-004).
- Lighthouse accessibility, mobile: `button-name` fails on the top-bar search button (`src/App.tsx`).
  Pre-existing, not fixed yet.
- Lighthouse SEO: `robots-txt` fails (no `robots.txt`). Pre-existing, not fixed yet.

## What S1 changed (detail in `docs/DECISIONS.md` and `docs/BASELINE.md`)

- Pages load on demand from a generated catalog (ADR-001). First-load JavaScript 820 KiB → 140.8 KB gzipped.
- Motion tokens in `src/index.css` and `src/motion.ts` (ADR-002). Existing timings untouched.
- Motion preference full / reduced / off, with a button in the top bar (ADR-003).
- Checks: `npm run catalog`, `npm run check:size`, catalog-drift tests, motion token tests.
- Not done in S1: engine contract tests (they belong with the engine work in S3); automated accessibility
  scan and browser smoke test (no tooling, ADR-004; done by hand instead).

## Decisions awaiting the owner

The S0 exit gate needs the owner to review three things: the inventory count (149), the existing-experience
classification (all 149 interactive, L3), and the adapter feasibility (129 easy, 20 moderate, 0 rewrite).

### Decided by the owner on 2026-12-15

- **Scope (question 2):** keep and polish every existing simulation; build only what is found to be missing.
- **Engine (question 3):** improve the existing `usePlayer` in place; no second engine.
- **Bundle (question 5):** yes, split the download so each page loads only what it needs. The owner wants the
  site to load fairly for visitors on slow connections.
- **Dev dependencies (question 6):** no linter and no browser test runner. Checks stay with `tsc`, Vitest and
  manual checks in the browser.
- **Commits:** on `motion-program` only, pushed to GitHub, with no Claude authorship or attribution.

Questions, in the order they block work (detail in `docs/PROJECT_AUDIT.md` section 8):

1. **Deployment. ANSWERED 2026-12-15:** Cloudflare is connected to the GitHub `main` branch and deploys it
   automatically on every push. Work on `motion-program` does not go live until it is merged to `main`.
2. **Scope.** Every topic is already L3 on one shared player. Re-scope S5–S8 from "build and migrate" to
   "harmonize what exists"? (Owner checklist 7.)
3. **Engine.** Extend `usePlayer` in place, or a new engine module that replaces it family by family?
4. **Explanations.** Are `why` and `next` required on every step? Who reviews new text, and when? (Owner
   checklist 3.)
5. **Bundle.** May the 2.9 MB single file be code-split by topic or pack? Then recalibrate R6 (proposal in
   `docs/BASELINE.md`). (Owner checklist 5.)
6. **Dev dependencies.** A linter and a browser test runner are both missing. Approve which, if any.
7. **Motion tokens.** R3's values or today's values for existing transitions?
8. **Keyboard map.** R4's "focus inside the simulation" scope changes today's page-wide shortcuts. Approve or
   amend. (Owner checklist 5.)
9. **Hero.** Today's homepage autoplays quick sort from `src/dsa`. Keep, or change to meet S2?
10. **Pilots.** Confirm `bubble-sort`, `additive` (the catalog's Caesar cipher) and `binary-search-tree`.
11. **Family 17.** Accept "interval timeline" for three greedy topics, or leave them as one-off pictures?
12. **Still open from the owner checklist:** target browsers and devices (4), where the motion preference
    control goes (6), session cadence (8).

## Open after S1

- **Offline after loading: DECIDED 2026-12-15.** The owner chose the background download. Three seconds after
  the site opens, the remaining topic files are fetched one at a time while the browser is idle
  (`fetchTheRestQuietly` in `src/loadTopic.tsx`). Skipped when the browser's data-saver is on.
- **Motion button placement** (ADR-003) awaits the owner's approval.
- Switching the motion choice between full and less redraws the open page from its first step.

## First action for the next session (S2)

Owner checks the side branch in the browser. Then read `docs/spec/SESSIONS.md` S2 (hero, sidebar, cards,
controls) and answer question 9 (hero) before changing the hero.
