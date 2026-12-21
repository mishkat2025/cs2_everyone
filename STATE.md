# STATE

Checkpoint file for the motion, engine and coverage program (see `CLAUDE.md`, format in
`docs/spec/R10-reports-gates.md`).

## Current session and phase

- **Session:** S11 — Release. **Phase:** documentation freeze; **ready for owner review, not complete.**
  Release gates in `docs/RELEASE_GATES.md`: A, C, E, H pass; B, D, F need the owner; G fails (start-up long
  task). Eight exceptions await the owner's acceptance. Nothing merged to `main`. Decisions in ADR-016.
- S10 (hardening): audits done, ten fixes, pushed on 2026-12-21 (`docs/HARDENING.md`, ADR-015).
- S8 (algorithms): pushed on 2026-12-21.
- S9 (remaining categories): nothing to do. The S0 audit found only the four existing areas (cryptography,
  security, data structures, algorithms), and S9 runs only for categories beyond those.
- S7 (data structures): pushed on 2026-12-21.
- S6 (security): pushed on 2026-12-21.
- S5 (cryptography): pushed on 2026-12-21 at the owner's word ("yes, push").
- S4 (card previews, all 149): the owner said "yes, go on" on 2026-12-21.
- S4 first part (18 previews): the owner said "yes, do the rest" on 2026-12-15.
- S3 (player and pilots): the owner said "looks good, go on" on 2026-12-15.
- S2 (interface motion): the owner said "looks good, go on" on 2026-12-15.
- **Date:** 2026-12-21.

## Branch and last commit

- **Branch:** `motion-program`, pushed to GitHub. Nothing has been merged to `main`, so the live site is
  unchanged (still the build of `912c1f3`).
- **Last commit:** see `git log`; the S1 commits follow `6b2dc51`.
- **Restore tag `pre-motion-baseline`:** created locally on `912c1f3` (not pushed).

## Release gates (S11, detail and evidence in `docs/RELEASE_GATES.md`)

| Gate | Result | Why |
|---|---|---|
| A Structure | pass | 149 = 149 topics, 0 differences from the S0 record; every route opens; on-demand loading approved (ADR-001) |
| B Visual | needs-owner | compared by eye and by text on ten pages; no pixel comparison |
| C Function | pass | 4,157 tests; all 149 players step and reset in a browser with no console errors |
| D Education | needs-owner | every topic has oracle tests, but no human has reviewed the explanations; open wording list |
| E Technical | pass | player and trace contracts for every topic; no timer or listener build-up; readable input errors |
| F Accessibility | needs-owner | keyboard, Motion Off, reduced motion, contrast pass; screen reader NOT RUN; older controls under 44 px |
| G Performance | fail | start-up long task 69 ms desktop, up to 338 ms slowed phone (budget 50 ms); INP NOT RUN |
| H Production | pass | clean build passes; no deployment file changed; `dist` layout and `index.html` entry match a build of `main`; wrangler dry run NOT RUN (not installed) |

Exceptions the owner must accept or reject (end of `docs/RELEASE_GATES.md`): (1) education review, (2) no
screen reader, (3) older controls under 44 px, (4) start-up long task, (5) INP not measured, (6) Chromium only,
(7) no pixel comparison, (8) no wrangler dry run, first Cloudflare build is the merge.

## Registry counts (`docs/TOPIC_INVENTORY.json`)

| By status | Topics |
|---|---|
| tested | 149 (all 34 cryptography, 26 security, 25 data-structure and 64 algorithm topics) |
| not-started, planned, in-development, implemented, verified | 0 |

| By level | Existing | Target |
|---|---|---|
| L3 | 149 | 149 |
| L0, L1, L2 | 0 | 0 |

Coverage (R5, from `node scripts/coverage-report.mjs`, report in `docs/COVERAGE_REPORT.md`): catalog 149 / 149,
tested 149 / 149, verified 0 / 149. All 149 existing experiences are **Retained** and all have characterization
tests named in the registry. By area: cryptography 34, security 26, data structures 25, algorithms 64.

Adapter feasibility: easy 129, moderate 20, rewrite 0. Family fit: clean 136, partial 13.

## In-progress topic and exact next file

None in progress. All 149 topics are at **tested**; they need the owner's review and a screen-reader check to reach
**verified**.

## Known failing checks

- Build: passing from a clean `dist` (S11). Tests: 4,157 of 4,157 passing (94 files, S11). First load 145.3 KB of 170 KB, CSS 14.3 of 20 KB, largest on-demand file 34.8 of 48 KB (S11). The test that failed once at the start of S3 was a
  time limit in `src/packs/passwords/steps.test.tsx` (5.3 s against 5 s on a busy machine); its limit is now 20 s. Size check (`npm run check:size`): within budget.
- Lint: no linter exists (**NOT RUN**, owner decision, ADR-004).
- Lighthouse accessibility `button-name` on the search button: fixed in S2 (aria-label added); Lighthouse
  not re-run.
- Lighthouse SEO: `robots-txt` fails (no `robots.txt`). Pre-existing, not fixed yet.
- R6 long tasks (S10): one start-up task while the main file runs, 69 ms on a desktop and up to 338 ms on a
  phone with the CPU slowed 4× (budget: none above 50 ms). Left for the owner (ADR-015).

## What S11 changed (detail in `docs/RELEASE_GATES.md` and ADR-016)

- No site code changed. New documents: `docs/COVERAGE_REPORT.md` (built by the new `scripts/coverage-report.mjs`,
  which fails if counts do not add up to 149), `docs/KNOWN_LIMITATIONS.md`, `CHANGELOG.md` (plain language, by
  what a visitor notices), `docs/RELEASE_GATES.md`, ADR-016.
- Deployment check, without deploying: `git diff main..motion-program` touches no deployment file (none exists in
  the repository on either branch; `build` script unchanged; `package-lock.json` unchanged). A temporary worktree
  of `main` was built and removed: both `dist` folders hold `assets/`, `favicon.svg`, `index.html`, and both
  `index.html` files load one `/assets/index-HASH.js` module and one CSS file; the branch adds two preloads and
  the motion lines.
- **NOT RUN:** `npx wrangler deploy --dry-run` (wrangler not installed; nothing installed), a real deploy (on
  purpose), a screen reader, INP, Firefox and Safari, a real phone, the owner's review, lint.

## What S10 changed (detail in `docs/HARDENING.md` and ADR-015)

- Audited: names, labels, headings and ids on all 153 routes; keyboard (search box, player keys, focus ring);
  Motion Off and reduced; contrast from the theme tokens in both themes; `aria-current` in the step lists; touch
  targets, sideways scroll and console errors on all 154 routes at 375×812 and 812×375; LCP, CLS and long tasks
  on the home page and eight heavy topics; previews at once; timers, listeners and heap over 300 topic visits;
  the catalog against the S0 sitemap; unknown addresses; the local build against the live site.
- Fixed (one commit each): step-list current number contrast; Hill cipher sideways scroll; area-page heading
  order; search box focus trap, focus return and combobox; arrow keys on the playback buttons; home page quick
  sort note shift (CLS 0.055 → 0.006); topic loading placeholder shift (CLS ≈ 0.072 → ≤ 0.0014); 44 px top-bar
  and home pause buttons on touch screens; motion button's words only from 1,536 px.
- Measured after: LCP 1.1 to 2.2 s on a slowed phone; previews never above 4 at once; no timer or listener
  build-up; heap levels off at about 15.5 MB; no sideways scroll on any route; no console errors.
- Measured in headless Microsoft Edge (installed, no package added) because the in-app browser pane was hidden
  and drew no frames (ADR-015).
- **NOT RUN:** a screen reader, INP, Firefox and Safari, a real phone, lint.

## What S1 changed (detail in `docs/DECISIONS.md` and `docs/BASELINE.md`)

- Pages load on demand from a generated catalog (ADR-001). First-load JavaScript 820 KiB → 140.8 KB gzipped.
- Motion tokens in `src/index.css` and `src/motion.ts` (ADR-002). Existing timings untouched.
- Motion preference full / reduced / off, with a button in the top bar (ADR-003).
- Checks: `npm run catalog`, `npm run check:size`, catalog-drift tests, motion token tests.
- Not done in S1: engine contract tests (they belong with the engine work in S3); automated accessibility
  scan and browser smoke test (no tooling, ADR-004; done by hand instead).

## What S3 changed (detail in ADR-007 to ADR-009 and `docs/SIMULATION_ENGINE.md`)

- `src/engine/player.ts`: the player core, under the unchanged `usePlayer` hook. Contract tests in
  `src/engine/player.test.ts`.
- `src/engine/trace.ts` and one adapter per pilot family; `src/components/StepLog.tsx` (all steps as text),
  shown on the three pilots only.
- Shared controls, on every page: `-` / `+` speed, `Home` to the start, 44 px on touch screens, screen
  readers no longer hear every step during autoplay.
- `src/engine/pilots.test.ts`: characterization, oracles and the trace contract for the pilots.
- Browser check on the built site: all 149 pages step forward and reset with the new player, no console
  errors; the pilots were also checked at phone size (controls 44 px, no sideways scroll).
- Known and left: on the one page with two players (elliptic curves), a manual step in one is announced to
  screen readers only after the other stops playing.
- **NOT RUN:** screen reader, other browsers, Lighthouse, lint (no linter).
- Decided by the owner on 2026-12-15: the Caesar cipher keeps dropping spaces and punctuation (ADR-009).

## What S4 changed (detail in ADR-010)

- `src/previews/`: which topics have a preview, the four-at-once rule, and three kinds of picture (bars,
  letters, tree), each fetched on demand. `src/components/TopicPreview.tsx` is the box in a row.
- All 149 topics have a preview: the first three kits (18 topics) and 28 more in `src/previews/kits/`, one
  per topic pack, sharing the drawing pieces in `src/previews/parts.tsx`. Each draws frames from the topic's
  own step function on a small fixed input; each kit was built and then checked by a separate reviewer.
- Tests: `src/previews/previews.test.tsx` (every topic has a preview, the list matches the kits, 3 to 9
  frames, a 2 to 4 second loop) and one `kits/NAME.test.tsx` per kit, each comparing the last picture with
  the step function's own answer.
- Size: first load 145.1 KB gz (3.8 KB above the S1 split, budget 15 KB added). A kit with the step code it
  needs is 5 to 19 KB gz, fetched when its first row comes into view; scrolling a whole area fetches the
  kits for that area only. Preparing a preview takes at most about 10 ms (birthday attack).
- Browser (built site): every row that stays on screen shows its picture, no console errors, no long tasks,
  no sideways scroll at desktop or phone size; all 131 new pictures looked at in both themes.
- Rows narrower than 16rem (two columns beside the sidebar, around 1024 px wide) put the picture above the
  text instead of beside it, so the text keeps its width (`src/components/HomePage.tsx`, container query).
- The structures and tree kits import the step functions from `src/structures/*.tsx`, which also hold the
  pages' views, so those two kits fetch about 9.5 KB gz of page code they do not draw with. Within budget;
  moving those step functions into logic-only files would remove it.
- Small things left as they are: some first frames are sparse because the run starts empty (RSA, birthday
  attack, man in the middle); check digits shows the parity half only; the trie draws nodes at their final
  places from the start; grid search draws start and goal in one colour.
- **NOT RUN:** a real phone, other browsers, Lighthouse with the page fully scrolled (R6 gate), lint.

## What S5 changed (detail in ADR-011)

- Every cryptography page (34) has "All N steps as text", from one adapter per pack, checked by the shared
  `src/engine/contract.ts`. Tests: `src/ciphers/trace.test.ts`, `src/labs/trace.test.ts` and
  `src/packs/{classical,stream,block,publickey,integrity}/trace.test.ts` (181 tests).
- Known-answer tests for RSA, Diffie-Hellman, SHA-256, AES-128, HMAC, ChaCha20, RC4 and the classical ciphers,
  cross-checked with Node's crypto module or an independent calculation. None disagreed with the site.
- 22 pages say what they simplify (`PageHeader` `simplified`), for example toy primes are not secure.
- RSA and Diffie-Hellman: step titles, notes and board data moved to `src/labs/steps.ts`; the pages draw the
  same at every step (checked by a one-off comparison of old and new).
- Browser (built site): all 34 pages show the step list, step forward and open the list with no console
  errors.
- Existing wording that may overclaim or confuse, listed in ADR-011, is left for the owner to decide.
- **NOT RUN:** a screen reader, a real phone, other browsers, the owner's review of the explanations (S5 exit
  gate), lint (no linter).

## What S6 changed (detail in ADR-012)

- Every security page (26) has "All N steps as text" and tests in `src/packs/{passwords,auth,web,network,
  channels,encoding}/trace.test.ts` (257 tests), with known answers from the RFCs and Node's crypto. None
  disagreed with the site.
- 22 pages say what they simplify; protocol pages name what they leave out.
- Every attack page covers weakness, attack, risk and defence, with the defence given its own switch or card.
  Two thinner spots (Base64, check digits) and some existing wording are listed in ADR-012 for the owner.
- Browser (built site): all 26 pages show the step list and step forward with no console errors; phone size
  has no sideways scroll.
- **NOT RUN:** a screen reader, a real phone, other browsers, the owner's review (S6 exit gate), lint.

## What S7 changed (detail in ADR-013)

- Every data-structure page (25) has "All N steps as text", from one adapter per pack; `StructurePage` takes
  an optional `makeTrace` prop so pack topics drawn by the shared page use their own adapter. Tests in
  `src/structures/trace.test.ts` and `src/packs/{linear,hashing,range,balanced}/trace.test.ts` (210 tests):
  the contract, the generator's own answer, and invariants checked by independent code after every operation.
  No invariant failed on the site's own steps.
- Pointer changes and comparison paths: added to the text version where the steps hold them (linked list,
  chaining, hash set, BST, AVL, red-black, B-tree, probing). Keeping the whole path highlighted in the BST,
  AVL, red-black and B-tree pictures is left for the owner (it changes what existing steps show).
- Browser (built site): all 25 pages show the step list inside the simulation box, Next moves it, no console
  errors; the doubly linked list at 375 px has no sideways scroll and 44 px controls.
- **NOT RUN:** a screen reader, a real phone, other browsers, the owner's review (S7 exit gate), lint.

## What S8 changed (detail in ADR-014)

- Every algorithm page (64) has "All N steps as text", from one adapter per pack (`src/dsa/trace.ts`,
  `src/graphs/trace.ts`, `src/packs/{arrays,sorting,graphs,grid,backtracking,dp,strings,greedy,numbers}/trace.ts`).
  `AlgorithmPage` no longer has the pilot gate and takes an optional `makeTrace` prop (used by the array pack).
- Tests in 11 new `trace.test.ts` files (1,195 tests): the contract, the generator's own answer, counters that
  never go down and equal the step events, and oracles written in the tests (sorts against the platform sort and
  tagged duplicates for stability; searches against `indexOf`; Dijkstra against Bellman-Ford; Prim against
  Kruskal; BFS levels against distances; DP against brute force; string search against all occurrences;
  numbers against BigInt). No oracle disagreed with the site; no algorithm was changed.
- One adapter fix: quick sort's "place the pivot" step, when the pivot is already in place, is no longer read as
  a move. One stats fix: quick sort's extra memory is "O(log n), worst O(n)".
- Complexity: every page now states best, average and worst case with what n (or V, E, m, W...) means, plus
  extra memory and stability where they apply (added as `PageHeader` stats in the existing style).
- Graph checks already existed and are now tested: input validation, disconnected graphs, unreachable nodes,
  Dijkstra refusing negative weights, Bellman-Ford and Floyd-Warshall detecting negative cycles.
- Browser (built site): all 64 pages show the step list inside the simulation box, Next moves the player and
  the list marks the current step, no console errors; Dijkstra at 375 px has no sideways scroll and 44 px
  controls.
- Size: first load 145.2 KB of 170 KB; largest on-demand file 34.8 KB of 48 KB.
- **NOT RUN:** a screen reader, a real phone, other browsers, the owner's review (S8 exit gate), lint.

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

## What S2 changed

- Home page: the heading, intro, area links and chart rise in once when the page opens; each area heading
  and each group of topics fades up once when scrolled to; the coloured rule under an area heading is drawn
  from the left. The quick-sort loop rests while off screen or in a background tab.
- Sidebar: a marker slides from the old topic to the new one; the phone menu and its backdrop use the tokens.
- Controls: buttons dip slightly when pressed; topic links and next/previous links react to keyboard focus
  the same way as to the pointer; the search button has a name on phones (fixes Lighthouse `button-name`).
- All of it follows the motion choice (rules in `src/index.css` under "Interface motion").
- Not done in S2: 44 px control size and the R4 keyboard map (they change the player on all 149 pages, so
  they go with the engine work in S3/S4); `robots.txt`.
- **NOT RUN:** watching the animations at full speed (the preview pane was in the background, so frames were
  throttled; computed styles and logic were checked instead), Lighthouse, other browsers, a screen reader.

## Owner requests done on 2026-12-15 (outside the session plan)

- **AES:** changed values settle in, pictures fade when they replace each other, and the key-expansion word
  chain stays in place so the round keys no longer jump (`src/packs/block/AesPage.tsx`).
- **SHA-256:** new five-step overview, new message-schedule card, plain-language rounds intro, and T1 and T2
  worked out term by term (`src/labs/HashLab.tsx`; four fields added to the trace in `src/labs/sha256.ts`).
  Wording was checked against FIPS 180-4 by an independent review.
- **Cipher message table:** the yellow tint of the current letter is one band that glides
  through the shared `src/components/GlideBand.tsx`. Also applied to: Playfair and the transposition ciphers
  (block lists), the Vigenère attack (stage strip, repeats), firewall rules, number bases, fast
  exponentiation, binary search on the answer and SQL injection. Left as colour fades, because several items
  are lit at once or the tint is a state, not a moving marker: hash tables, the shared structure cells, the
  circular queue, ChaCha20, password storage, certificates, Euclid. Bucket sort was tried and undone: a
  positioned box around the buckets made flying cards pass under them.
- These are observable changes to existing simulations, made at the owner's request. The S0 record
  `docs/audit/raw-catalog.json` was not regenerated.

## Owner's next steps (the program is ready for owner review, not complete)

1. **Review the explanations** (S5 to S8 exit gates, gate D): the wording list in `docs/KNOWN_LIMITATIONS.md`
   section 5 and the slower-than-stated pages in section 4. Say which wording to change, or to leave.
2. **Accept or reject each of the eight exceptions** at the end of `docs/RELEASE_GATES.md` (gates B, D, F, G, H).
   Each accepted one is recorded in `docs/DECISIONS.md`. A rejected one becomes work for a later session (for
   example a screen-reader pass, or splitting the main file for the long task).
3. **Approve the merge to `main`.** Merging `motion-program` into `main` and pushing puts the site live through
   Cloudflare. To undo, revert the merge on `main` (restore point `912c1f3`, local tag `pre-motion-baseline`).

## First action for the next session

Wait for the owner's answers to the three steps above. Then record each accepted exception (or schedule the work
for a rejected one), move reviewed topics to `verified` in `docs/TOPIC_INVENTORY.json`, run
`node scripts/coverage-report.mjs` again, and update `docs/RELEASE_GATES.md`. Merge to `main` only on the owner's
explicit word.
