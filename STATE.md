# STATE

Checkpoint file for the motion, engine and coverage program (see `CLAUDE.md`, format in
`docs/spec/R10-reports-gates.md`).

## Current session and phase

- **Session:** S0 — Audit (read-only). **Phase:** deliverables written; waiting at the exit gate for owner
  review.
- **Date:** 2026-12-12.

## Branch and last commit

- **Branch:** `motion-program`, created from `main`.
- **Last commit:** `912c1f3` "Finish the greedy, numbers and backtracking packs, update the README".
- **Uncommitted:** `CLAUDE.md`, `STATE.md` and everything under `docs/`. Nothing under `src/` was changed.
- **Restore tag `pre-motion-baseline`:** not created yet (the brief creates it at the start of S1).
- Production (https://cs2-everyone.sbmishkat10.workers.dev/) serves the build of `912c1f3`.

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

- Build: passing. Tests: 1,631 of 1,631 passing.
- Lint: no linter exists (**NOT RUN**).
- Lighthouse accessibility, mobile: `button-name` fails on the top-bar search button (`src/App.tsx:138-146`).
- Lighthouse SEO: `robots-txt` fails (no `robots.txt`).
- Pre-existing, not introduced by this program. Neither was fixed (S0 is read-only).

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

## First action for the next session (S1)

Do not start S1 until questions 1, 2, 3, 5 and 6 are answered. Then: commit the S0 deliverables, create the tag
`pre-motion-baseline` on `912c1f3`, and re-measure mobile load with applied throttling before fixing the R6
numbers.
