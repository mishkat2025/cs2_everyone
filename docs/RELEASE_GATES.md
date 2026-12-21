# Release gates A to H

Session S11 of the motion program, 2026-12-21, branch `motion-program` at the commit that adds this file.
Gates from `docs/spec/R10-reports-gates.md`: all are required for release. Each gate is **pass**, **fail** or
**needs-owner** (it cannot pass without the owner's review, or the owner's acceptance of a documented
exception). Evidence is a command and its output, a test name, or a file and line.

## Summary

| Gate | Criterion | Result |
|---|---|---|
| A — Structure | No lost content, broken routes or unapproved architectural change | **pass** |
| B — Visual | Original identity intact; unchanged areas show no visual diff | **needs-owner** |
| C — Function | All existing features work; all new controls work as specified | **pass** |
| D — Education | Every visualization reviewed against its oracle; explanations correct | **needs-owner** |
| E — Technical | Engine contract tests pass for every topic; cleanup verified; errors handled | **pass** |
| F — Accessibility | Keyboard, screen reader, reduced motion, Motion Off, contrast verified | **needs-owner** |
| G — Performance | R6 budgets met on a measured run | **fail** |
| H — Production | Build passes and the existing deployment workflow works unchanged | **pass** |

**Status: ready for owner review. The program is not complete.** Four gates pass. D, B and F need the owner,
and G fails one budget. Release needs the owner to accept, in writing, each exception listed at the end (or to
have the work done first). None has been accepted yet.

## Checks run in S11

| Command | Output (excerpt) |
|---|---|
| `npm test` | `Test Files  94 passed (94)`, `Tests  4157 passed (4157)` |
| `rm -rf dist && npm run build` | `tsc --noEmit` exit 0; `✓ built in 409ms` |
| `npm run check:size` | `First-load JavaScript (gzipped): 145.3 KB of 170.0 KB [3 file(s)]`; `CSS (gzipped): 14.3 KB of 20.0 KB`; `On-demand files: 105, largest 34.8 KB (assets/publickey-Boy2Mz8l.js), budget 48.0 KB each`; `Within budget.` |
| `node scripts/coverage-report.mjs` | `149 topics; catalog 149, tested 149, verified 0; status 149, level 149, area 149.` |
| `git diff main..motion-program --stat` | `322 files changed, 57889 insertions(+), 990 deletions(-)` (before the S11 files) |
| Lint | **NOT RUN**: no linter exists (owner decision, ADR-004) |

## A — Structure: pass

| Check | Evidence |
|---|---|
| Every topic kept, with the same id, name, summary, group and area | `docs/HARDENING.md:208`: `src/catalog.ts` against the S0 record `docs/audit/raw-catalog.json`, 149 = 149, 0 differences |
| Every route works | `docs/HARDENING.md:209`: 149 of 149 topic routes open their own page with the right heading; 4 area routes open (`:210`); unknown addresses show the home page with no error (`:211`) |
| Catalog cannot drift from the topic files | `src/topics.test.tsx:41` "the catalog matches the topic files" (passes in `npm test`) |
| Text kept on the pages | `docs/HARDENING.md:220`: no text missing from the local build on any of ten pages compared with the live site |
| Architectural changes approved | On-demand loading: owner approved 2026-12-15 (ADR-001, `docs/DECISIONS.md:5`). Player core under the existing hook, no second engine: owner decision (`STATE.md`, "Decided by the owner on 2026-12-15", engine). No framework, router or build-tool change: `git diff main..motion-program -- package.json` adds only the `catalog` and `check:size` scripts; `package-lock.json` unchanged (empty diff) |

## B — Visual: needs-owner

| Check | Evidence |
|---|---|
| Identity kept: layout, colours, typography, dark theme | Screenshots looked at in pairs against the live site (home, bubble sort) and visible text compared on ten pages (`docs/HARDENING.md:213`–`228`). The one unintended difference found (motion button squeezing the area tabs at 1,280 px) was fixed in `b29e30d` |
| Unchanged areas show no visual diff | **Not shown to the standard asked.** No pixel comparison was made: there is no image-diff tool without adding a dependency (`docs/HARDENING.md:228`) |
| Intended visual changes | Previews, "Simplified for learning" notes, "All N steps as text", complexity figures, the motion button (`docs/HARDENING.md:221`), and the AES, SHA-256 and glide changes the owner asked for on 2026-12-15 (`STATE.md`, "Owner requests done") |

Why needs-owner: the comparison was by eye and by text, not pixel by pixel. The owner should look at the branch
build (`npm run build` then `npm run preview`) beside the live site and accept it, or ask for a pixel diff.

## C — Function: pass

| Check | Evidence |
|---|---|
| All existing simulations work | `npm test`: 4,157 passed, including `src/topics.test.tsx:69` "every topic draws without an error" (149 tests) and the characterization tests in `src/engine/pilots.test.ts` |
| Every player steps and resets in a real browser | `docs/HARDENING.md` section 1, rows "All pages" and "All pages again, after the fixes": 153 routes, all 149 players step to 1 and back to 0, 0 console errors or warnings |
| New controls as specified | Step list opens, Next moves it, clicking a row jumps (`docs/HARDENING.md` section 2, Motion Off table); arrow keys from playback buttons, Home to the start, search box keys (`docs/HARDENING.md:47`–`57`); motion button cycles full → reduced → off (`:59`–`66`); previews never above 4 at once (section 3, previews) |
| Owner decision kept | Caesar cipher still drops non-letters (ADR-009) |

Caveat, not a failure: `+` and `-` were checked by a dispatched key only, because the test tool sends a blank key
for them (`docs/HARDENING.md`, keyboard table). Firefox, Safari and a real phone were **NOT RUN** (see F and the
exceptions).

## D — Education: needs-owner

| Check | Evidence |
|---|---|
| Every visualization checked against an oracle by tests | Every topic's registry entry names its oracle tests (`docs/COVERAGE_REPORT.md`, per-topic table); no oracle or known-answer vector disagreed with the site (ADR-011 to ADR-014) |
| Explanations reviewed by a human | **NOT RUN.** The owner's review is the S5 to S8 exit gate and has not happened. Verified coverage is 0 of 149 (`docs/COVERAGE_REPORT.md`) |
| Open wording questions | 30 or so items of existing text that may overclaim or confuse, listed in `docs/KNOWN_LIMITATIONS.md` section 5 (from ADR-011 `docs/DECISIONS.md:152`, ADR-012 `:174`, ADR-013 `:211`, ADR-014 `:270`) |
| Pages slower than their stated running time | Dijkstra, Prim, grid pathfinding, A*, maze generation, merge sort's picture (`docs/KNOWN_LIMITATIONS.md` section 4, ADR-014) |

Why needs-owner: R10 asks for every visualization to be **reviewed** and its explanations **correct**. Tests check
results, not wording; only the owner can review the teaching text.

## E — Technical: pass

| Check | Evidence |
|---|---|
| Engine contract for every topic | `src/engine/player.test.ts:37` "the player contract" (all 149 pages run on this one player); the trace contract `src/engine/contract.ts`, checked for every topic in its pack's `trace.test.ts` ("keeps the trace contract on the default input" and "on the second input"); evidence per topic in `docs/COVERAGE_REPORT.md` |
| One engine, no per-topic timers | Every page uses `usePlayer` over `src/engine/player.ts` (ADR-007) |
| Cleanup on leaving a page | `docs/HARDENING.md:181`: timers and listeners identical after 300 topic visits; a playing simulation's timer stops when its page is left; heap levels off at about 15.5 MB |
| Errors handled | Empty and invalid input give a readable message and no player on every page (ADR-013, ADR-014 "Input"; pack tests such as `src/packs/sorting/trace.test.ts` "the card sorts refuse empty and invalid input with a readable message and no values"); a failed topic download offers to reload (ADR-001); 0 console errors on 154 routes at desktop and phone sizes (`docs/HARDENING.md` sections 1 and 5) |
| Types | `tsc --noEmit` (strict) exit 0 inside `npm run build` |

## F — Accessibility: needs-owner

| Check | Result | Evidence |
|---|---|---|
| Keyboard | pass, after two S10 fixes | `docs/HARDENING.md:47`–`57` (search box focus, arrow keys from the playback buttons) |
| Screen reader | **NOT RUN** | `docs/HARDENING.md:106`–`109`: markup only (names, roles, live regions, `aria-current` on all 153 routes) |
| Reduced motion and Motion Off | pass | `docs/HARDENING.md:59`–`66`: nothing moves with Motion Off; previews do not play with reduced or off |
| Contrast | pass, after one S10 fix | `docs/HARDENING.md:68`–`93`, both themes, computed from the theme tokens; the one sub-3:1 item is a decorative bar |
| Touch targets | simulation controls pass; older page controls 28 to 43 px | `docs/HARDENING.md:97`–`104`; all meet WCAG 2.2 AA (24 px) |
| Headings, names, labels, ids | pass, after one S10 fix | `docs/HARDENING.md` section 2, first table |
| Other browsers and a real phone | **NOT RUN** | `docs/HARDENING.md:232` |

Why needs-owner: R10 requires a screen-reader check, and none was run. Also left by decision: keys work anywhere
on the page (ADR-008) and older controls under R4's 44 px (ADR-015).

## G — Performance: fail

| R6 budget | Measured | Result | Evidence |
|---|---|---|---|
| Homepage JavaScript added ≤ 15 KB gz | first load 140.8 KB after the S1 split → 145.3 KB now: 4.5 KB added (and 820 KiB → 145.3 KB overall) | pass | ADR-001; `npm run check:size` above |
| Shared engine plus controls ≤ 12 KB gz | source of `src/engine/player.ts`, `trace.ts`, `contract.ts`, `src/components/PlayerControls.tsx`, `StepLog.tsx` gzipped one by one: 2,060 + 855 + 1,311 + 1,457 + 1,158 bytes ≈ 6.7 KB, before minifying | pass (estimate from source) | `gzip -9c FILE \| wc -c` in S11 |
| Each simulation file ≤ 40 KB gz | largest on-demand file 34.8 KB | pass | `npm run check:size` above |
| No simulation on first load | topic pages load on demand | pass | ADR-001 |
| ≤ 4 previews at once | never above 4 | pass | `docs/HARDENING.md`, previews table |
| LCP ≤ 2.5 s on a phone profile | 1.1 to 2.2 s | pass | `docs/HARDENING.md:122` and heavy topic table |
| CLS ≤ 0.05 | home 0.006 after scrolling; topics ≤ 0.0014 | pass | `docs/HARDENING.md` section 3 |
| INP ≤ 200 ms | — | **NOT RUN** | `docs/HARDENING.md:163` |
| No long task above 50 ms in normal use | start-up task 69 ms desktop, 74 to 338 ms on a 4× slowed phone; 62 to 155 ms when a topic's pack first loads on the phone profile | **fail** | `docs/HARDENING.md:125` and heavy topic table |
| Array bars ≤ 64 items | bar inputs capped at 16 values | pass (by code) | `src/dsa/AlgorithmPage.tsx:33`, `src/packs/arrays/KadanePage.tsx:30` |
| Memory stable over 20 topics | levels off at about 15.5 MB over 300 visits | pass | `docs/HARDENING.md:181` |

Why fail: the long-task budget is measured and missed, and INP was not measured. A real phone was **NOT RUN**.

## H — Production: pass

| Check | Evidence |
|---|---|
| Build passes from a clean `dist` | `rm -rf dist && npm run build`: exit 0; `npm run check:size`: "Within budget." |
| Deployment configuration unchanged | `git diff main..motion-program --name-only` matched against `wrangler`, `.github/`, `_headers`, `_redirects`, `public/`, `dist/`, `package.json`, `package-lock.json`, `vite.config.ts`: only `package.json` and `vite.config.ts`. `package.json`: `build` is unchanged (`tsc --noEmit && vite build`); only `catalog` and `check:size` were added; there is no `deploy` script on either branch. `vite.config.ts`: two lines inside `test` (`css: true`), which the build does not read. No `wrangler.*`, `.github/`, `_headers` or `_redirects` exists on either branch (`git ls-files`); `public/` holds `favicon.svg` only, unchanged. `dist/` is not committed (`.gitignore`) |
| Build output layout matches `main` | A temporary `git worktree` of `main` (`912c1f3`) was built in the scratchpad with the same dependencies (lockfile unchanged) and removed afterwards. Top level of `dist/` on both: `assets/`, `favicon.svg`, `index.html`. `index.html` on both loads one `<script type="module" src="/assets/index-HASH.js">` and one `/assets/index-HASH.css`; the branch adds the motion-preference lines to the inline script and two `<link rel="modulepreload">` lines for `/assets/jsx-runtime-HASH.js` and `/assets/ui-HASH.js`. `assets/` holds 8 files on `main` (1 JS, 1 CSS, 6 fonts) and 115 on the branch (108 JS for on-demand loading, 1 CSS, 6 fonts). All paths are root-relative under `/assets/`, as before |
| Wrangler dry run | **NOT RUN**: wrangler is not installed in the project (`node_modules/.bin` has no `wrangler`), and installing it was not allowed |
| Real deploy | **NOT RUN, on purpose.** Cloudflare builds and deploys `main` on every push; nothing was pushed to `main` |

Caveat: the first Cloudflare build of this code will be the one triggered by the merge to `main`. The
deployment settings live in the Cloudflare dashboard, not in the repository, so they could not be checked here.
The build command and output folder they use are unchanged on this branch.

## Exceptions the owner must accept before merging

Each needs the owner's written word, recorded in `docs/DECISIONS.md`, or the work done first.

1. **D — Education review.** Either review the explanations (S5 to S8 exit gates) and decide each wording item
   in `docs/KNOWN_LIMITATIONS.md` section 5 and the slower-than-stated pages in section 4, or accept releasing
   with them reviewed later. Until reviewed, no topic is `verified`.
2. **F — Screen reader not run.** Run one (for example NVDA on Windows, free) over a few pages, or accept releasing
   with the markup-only check.
3. **F — Older page controls under 44 px on touch screens** (28 to 43 px; they meet WCAG 2.2 AA's 24 px).
4. **G — Start-up long task** above the 50 ms budget (69 ms desktop, up to 338 ms on a 4× slowed phone), and the
   62 to 155 ms tasks when a topic first loads on a slow phone. Fixing it means splitting the main file further.
5. **G — INP not measured.**
6. **B, C, F, G — Only Chromium tested.** Firefox, Safari and a real phone were not run.
7. **B — No pixel comparison** of unchanged areas; the owner looks at the build beside the live site.
8. **H — No wrangler dry run;** the first real Cloudflare build of this code is the merge itself. The restore
   point is `main` at `912c1f3` (local tag `pre-motion-baseline`), so a bad deploy can be undone by reverting the
   merge on `main`.

## Owner decision (2026-12-21)

After reading the gate summary, the owner replied "Merge and go live". This is recorded as accepting all eight
exceptions above so the release can go ahead. It does **not** record the explanation review (D) as done, so every
topic stays `tested`, not `verified`, until that review happens. `motion-program` was then merged into `main`.
