# Decision log

Format in `docs/spec/R9-decision-log.md`.

> **ADR-001 — Load each topic's page on demand, from a generated catalog** · 2026-12-15 · accepted (owner
> approved splitting the download on 2026-12-15)
> **Context:** the site shipped as one 2,976 KB JavaScript file (820 KiB gzipped). Every visitor downloaded all
> 149 simulations to see one page. The owner wants the site to load fairly on slow connections.
> **Options considered:** (a) Leave one file: no work, but the first load stays heavy and grows with every
> topic. (b) Split by hand-written `React.lazy` per page: smallest files, but 100+ page imports to rewrite
> inside the packs. (c) Split per pack, with the list of topics moved to a generated file
> (`src/catalog.ts`) so the sidebar, home page and search need no page code: no pack is edited.
> **Decision and reason.** (c). It touches no simulation, keeps the one list of topics as the single source,
> and brings first-load JavaScript from 820 KiB to 140.8 KB gzipped.
> **Consequences:** adding or rewording a topic now needs `npm run catalog`; `src/topics.test.tsx` fails with a
> clear message if that is forgotten. A page shows a short "Loading the simulation…" state the first time its
> pack is fetched. Links are prefetched on hover and focus. The largest on-demand file is 42.3 KB gzipped
> (public-key pack), a little over R6's 40 KB target; splitting packs further is possible later. A tab that
> loaded the site and then lost its connection can no longer open topics it has not fetched; if a fetch fails
> twice the page offers to reload the site (which also covers a site update while the tab was open).

> **ADR-002 — Motion tokens apply to new motion; existing timings are left as they are** · 2026-12-15 ·
> accepted (agent decision; owner may revisit)
> **Context:** S1 asks to centralize motion tokens and also to leave the site visually identical. R3's values
> (160 ms, 220 ms …) differ from today's (150 ms and 200 ms CSS, 350–450 ms glides in pictures).
> **Options considered:** (a) Re-time every existing transition to R3 now: consistent, but changes how 149
> working pages feel with no review. (b) Add the R3 tokens (`src/index.css`, `src/motion.ts`) and use them
> for new motion from S2 on; migrate existing timings family by family when each is harmonized.
> **Decision and reason.** (b), because priority 1 is not to change existing behaviour.
> **Consequences:** two sets of timings coexist until the family sessions. `src/motion.test.ts` keeps the CSS
> and TypeScript tokens equal.

> **ADR-003 — Motion preference: three levels, stored on the device, control in the top bar** · 2026-12-15 ·
> proposed (placement awaits the owner)
> **Context:** S1 asks for Full / Reduced / Off, defaulting from the device setting. The owner checklist asks
> where the control goes; it has not been answered.
> **Options considered:** (a) Sidebar: hidden behind the menu button on phones. (b) Top bar beside the theme
> switch: always visible, one more button. (c) No control yet: the system would exist with no way to use it.
> **Decision and reason.** (b) for now: it sits with the other display setting and is reachable on phones.
> **Consequences:** one new button in the top bar (a visible change). "Reduced" behaves exactly as the site
> already did for devices that ask for less motion; "Off" also ends the pictures' animations at once. A saved
> choice now wins over the device setting, so someone can choose Full on a device set to reduce motion.
> The motion library reads the setting only when a picture is first drawn, so switching between full and less
> redraws the open page from its first step. Scripted smooth scrolling now follows the choice too.

> **ADR-004 — No linter and no browser test runner** · 2026-12-15 · accepted (owner decision)
> **Context:** the brief's test layers (R8) include a browser smoke test, an accessibility scan and screenshot
> comparison, and the session ritual includes lint. None of the tools exist and the owner declined to add them.
> **Options considered:** (a) Add ESLint and Playwright. (b) Use what exists: `tsc`, Vitest, a size check
> script, and checks done by hand in the browser.
> **Decision and reason.** (b), as the owner decided.
> **Consequences:** lint is reported as NOT RUN in every session. Browser checks are manual and are recorded
> in session reports with what was and was not covered. Automated accessibility scans and screenshot diffs
> are not available; Lighthouse through `npx` remains possible for spot checks.

> **ADR-005 — Fetch the remaining topics in the background** · 2026-12-15 · accepted (owner decision)
> **Context:** after ADR-001 a tab that lost its connection could not open topics it had not fetched yet.
> Before, a loaded tab could open all 149.
> **Options considered:** (a) Leave it: lightest on data, but topics fail offline. (b) Fetch the rest in the
> background once the first page has settled: every topic works offline again, at the cost of about 735 KB
> more gzipped download per visit, none of it delaying the first page. (c) A service worker: also survives a
> reload offline, but adds caching behaviour that is harder to reason about and touches deployment.
> **Decision and reason.** (b), chosen by the owner.
> **Consequences:** first-load size is unchanged (141 KB). The rest starts three seconds after opening, one
> file at a time while the browser is idle; measured on the local build, all 40 files arrived within about
> 30 seconds. It is skipped when the browser's data-saver is on, and resumes when a lost connection returns.

> **ADR-006 — Interface motion is written in CSS, keyed on the motion choice** · 2026-12-15 · accepted
> (agent decision)
> **Context:** S2 adds entrances, a sidebar marker and control feedback. They must cost nothing on first
> load, never shift the layout, and never leave content hidden.
> **Options considered:** (a) The motion library for every entrance: flexible, but more JavaScript on the home
> page and content is hidden until scripts run. (b) CSS keyframes selected by `data-motion`, with one small
> hook that marks an element when it first scrolls into view.
> **Decision and reason.** (b). Rules exist only for `full` and `reduced`; with `off`, or if the attribute
> was never set, no rule applies and everything is simply visible. Only transform and opacity move.
> **Consequences:** home-page JavaScript grew by 0.3 KB gzipped and CSS by 0.6 KB. The hero keeps today's
> quick-sort loop (owner question 9 is still open); it now imports quick sort alone. The sidebar marker uses
> the browser's Web Animations API and is skipped where that is missing. The shared button's press feedback
> appears on all 149 pages.

> **ADR-007 — The player is a small core under the existing hook** · 2026-12-15 · accepted (agent decision,
> within the owner's "improve usePlayer in place")
> **Context:** R1 asks for an engine with a single scheduler and contract tests. The hook kept its state in
> React, so it could not be tested without a browser test tool, which the owner declined (ADR-004).
> **Options considered:** (a) Leave the logic in the hook and test nothing. (b) Move the logic into a plain
> module (`src/engine/player.ts`) that the hook wraps, keeping the hook's name, arguments and return values.
> **Decision and reason.** (b). All 115 pages call the same hook as before and needed no edit. The core has
> one timer, and stepping, seeking and resetting stop it first.
> **Consequences:** the seven engine contract tests (R8) now run. Not built: patches and checkpoints, an
> `error` status, seeded randomize (reasons in `docs/SIMULATION_ENGINE.md`). One edge differs from before:
> if a page's step count shrank without its steps changing, the old hook remembered the higher step and
> returned to it when the count grew again; no page does this.

> **ADR-008 — Changes every simulation gets from the shared controls** · 2026-12-15 · accepted (agent
> decision, from R4)
> **Context:** the controls and the step explanation are shared, so improving them for the pilots changes
> all pages.
> **Decision and reason.** Kept to additions that cannot remove anything: (1) `-` and `+` change the speed,
> `Home` on a control goes back to the start; (2) on touch screens the controls are 44 px, with a mouse
> they keep their size; (3) screen readers hear the explanation when stepping, pausing and at the end, and no
> longer hear every step during autoplay.
> **Not done, on purpose:** R4 says keys should work only with the focus inside the simulation. Today the
> arrow keys and space work anywhere on the page; taking that away would break what visitors are used to
> (priority 1), so it stays.
> **Consequences:** screen-reader behaviour was checked by reading the page's markup, not with a screen
> reader (**NOT RUN**).

> **ADR-009 — The additive cipher leaves non-letters out** · 2026-12-15 · accepted (owner decision)
> **Context:** R8 expects the Caesar cipher to keep spaces and punctuation. This site has always worked on
> letters only (with key 3, "Attack at 9, now!" becomes "DWWDFNDWQRZ": the spaces, the digit and the marks are gone), as the textbook it
> follows does.
> **Decision and reason.** Left as it is and written down as a test, because changing it alters what every
> cipher page shows. The owner confirmed on 2026-12-15: keep dropping them.

> **ADR-010 — Topic previews are a small picture in each row** · 2026-12-15 · accepted (owner decision)
> **Context:** S4 asks for a short live preview on every topic card. The home page lists topics as text rows.
> **Options considered:** (a) A small picture inside each row: works on phones, changes how rows look, and
> rows without a preview stay text-only until their kind is built. (b) A floating panel on hover: rows
> unchanged, but nothing on phones.
> **Decision and reason.** (a), chosen by the owner.
> **How it works:** a preview is a run of the topic's own steps on a small fixed input, cut to at most nine
> frames (`src/previews`). Still at rest; plays while the row is pointed at or focused; on a touch screen
> plays once when scrolled into view, and only after the visitor has moved the page. Never on page load, never
> with motion reduced or off. At most four at once. The drawing code is fetched when a row is first seen.
> **Consequences:** 18 of 149 topics have a preview: 11 sorts and searches, 6 letter-by-letter ciphers, the
> binary search tree. The other 131 rows are text-only. A row with a picture has less room for text, so its
> summary can wrap to more lines.
> **Update 2026-12-21:** the owner asked for the rest ("yes, do the rest"). All 149 topics now have a preview:
> one kit per topic pack in `src/previews/kits/`, drawn with the shared pieces in `src/previews/parts.tsx`, and
> the list of which kit draws which topic in `src/previews/index.ts`. A kit fetches the step code it needs
> (5 to 19 KB gz each) only when its first row comes into view.

> **ADR-011 — Cryptography stage: steps as text, oracle tests and a "simplified" note** · 2026-12-21 ·
> accepted (agent decision; the owner said "yes, go on" to S5)
> **Context:** S5 asks every cryptography topic to reach its target level, with known-answer tests and an
> honest statement of what each toy demonstration simplifies. All 34 topics were already interactive (L3).
> **Decision:** (1) Every cryptography page shows "All N steps as text" under its explanation, from one adapter
> per pack (`src/ciphers/trace.ts`, `src/packs/*/trace.ts`, `src/labs/trace.ts`) that wraps the steps the page
> already plays, checked by the shared `src/engine/contract.ts`. Cards that are sliders or charts, not step
> lists, get none. (2) `PageHeader` has an optional `simplified` sentence, shown as "Simplified for learning."
> under the summary; 22 pages use it (toy primes, small registers, cut-down hashes, one block only, and so on).
> Pages that run the real method at full size have none: the classical ciphers, Enigma, SHA-256, Merkle tree.
> (3) Known-answer tests from R8 (RSA, Diffie-Hellman, SHA-256, AES-128 FIPS-197, HMAC RFC 4231) plus published
> vectors where they exist (ChaCha20 RFC 8439, RC4 RFC 6229, Enigma, Vigenère, Playfair, rail fence, affine),
> cross-checked with Node's crypto module or an independent calculation written in the test. No vector
> disagreed with the site.
> **Adapter path, not a rewrite:** the RSA and Diffie-Hellman pages built their steps as JSX inside the page.
> Their titles, notes and board data moved to `src/labs/steps.ts` so the text version can read them; the pages
> still draw the same. A one-off test rendered the old and new boards, workings and stage rails at every step
> for three inputs each and found them identical.
> **Consequences:** 33 more topics at `tested` (36 of 149). Not changed, for the owner to decide (existing
> educational text): ChaCha20 "leaks nothing through timing" and "the addition makes that impossible" (both
> overclaim); SHA-256 header "cannot be run backwards" (the page body says "no practical way"); the length
> extension summary says "sign" for a keyed hash; the signature verdict says the signature "unlocks" the digest;
> birthday and length-extension attacks sit in the group "Breaking ciphers" though they attack hashes; the block
> modes CBC note calls the IV random while the page default is fixed; on the cipher pages a message error says
> "Fix the key above"; on RSA and Diffie-Hellman an empty field is read as 0.

> **ADR-012 — Security stage: steps as text, oracle tests and the defence check** · 2026-12-21 · accepted
> (agent decision; the owner said "go on to the security stage")
> **Decision:** the same pattern as ADR-011 for the 26 security topics: one adapter per pack
> (`src/packs/{passwords,auth,web,network,channels,encoding}/trace.ts`), "All N steps as text" on every stepped
> player, tests in each pack's `trace.test.ts`, and the "Simplified for learning" note on the 22 pages that
> simplify (pretend servers, toy key sizes, protocols with fields left out). Real algorithms at full size have
> no note: TOTP, Base64, check digits, Hamming code. Known answers: TOTP and HOTP (RFC 6238, RFC 4226),
> PBKDF2-HMAC-SHA256 (RFC 7914), JWT HS256 and every SHA-256 value against Node's crypto, Base64 (RFC 4648),
> TCP numbers (RFC 9293), plus independent checks for the attack outcomes with and without each defence. No
> value disagreed with the site. No page gained raw HTML, `eval`, `new Function` or a network call (R7).
> **Vulnerability, attack, risk, defence:** every attack page has all four, and the defence has its own
> switch, preset or card. Two thinner spots, left for the owner because they mean new teaching text: on Base64
> the fix panel is smaller than the decode demo; check digits says "accidents, not attackers" but, unlike CRC,
> names no keyed check for deliberate tampering.
> **Left for the owner (existing text):** TOTP calls HMAC "a hash" and says the counter is "signed"; JWT's
> verdict runs authentication and authorization together ("coming from alice with the role admin"); the XSS
> closing note, with the policy on, says the page "would have accepted a script" though the policy would still
> block it; RFC 6238 says a code must not be accepted twice, and the TOTP page does not say whether its server
> does this. The port-scanning page has no empty-steps guard, but its controls cannot reach that state.

> **ADR-013 — Data structures stage: steps as text, invariant tests, pointers and paths** · 2026-12-21 ·
> accepted (agent decision; S7 of the session plan)
> **Context:** S7 asks every data-structure topic for the same treatment as cryptography and security, plus
> invariants checked after every operation, pointer changes shown for list operations and the comparison path
> shown for tree search and insertion. All 25 topics were already interactive (L3).
> **Decision:** (1) One adapter per pack (`src/structures/trace.ts`, `src/packs/{linear,hashing,range,balanced}/
> trace.ts`) wraps the steps the page already plays; "All N steps as text" sits under the step explanation in
> every page's `role="region"` box. Counters are running totals the steps already hold (operations, failures,
> comparisons, probes, rotations, hops and so on). (2) `StructurePage` drops the pilot gate, so every structure
> gets a text version, and takes an optional `makeTrace` prop so the 14 pack topics drawn by the shared page use
> their pack's own adapter (`linearTraces`, `balancedTraces`, and the chaining, probing, union-find, trie and
> traversal adapters, passed from each pack's `index.tsx`). (3) Tests in each `trace.test.ts` (210 tests):
> the trace contract on the default and a second input, the result equals the generator's own answer, and
> invariants checked by independent code written in the tests after every operation on every preset, seeded
> random runs and named edge cases (BST order; AVL balance from recomputed heights; red-black colour and
> black-height rules; B-tree key counts, order and leaf depth; min- and max-heap property; list pointer
> integrity; hash placement, load factor and contents against a Map; probe reachability; Bloom bits and no
> false negatives; union-find forest, rank and connectivity against a breadth-first reference; trie prefixes;
> traversals against recursion; segment, Fenwick and sparse tables against brute force; LRU order against a
> reference Map). No invariant failed on the site's own steps; no algorithm was changed. No "simplified" note:
> these pages run the real method.
> **Pointers and paths, what the pages already did and what was added (text version only, from step data):**
> doubly linked list, LRU cache, union-find and skip list already show each pointer write as its own step with
> old and new; the linked list draws the cut link and the new link over the removed node, and its text now
> adds "Links changed: head from 12 to 5; 5.next set to 12."; chaining and hash set add a "Links:" sentence.
> Trie, tree traversals, skip list and segment tree already highlight the whole path. The BST, AVL, red-black
> and B-tree pictures highlight only the node being compared; their text now adds "Comparison path so far:
> 50, 30, 40." (B-tree by node keys), and probing adds "Slots probed so far". Keeping the whole path
> highlighted in those four pictures would change what existing steps show (a new mark and legend colour), so
> it is left for the owner.
> **Input:** every page shows a readable message and no player for empty or invalid input; no gaps found.
> **Left for the owner:** the whole comparison path in the BST, AVL, red-black and B-tree pictures (above); the
> doubly linked list's search could keep passed nodes outlined (`SvgBox` has an `outlined` option); red-black
> and B-tree pages have no delete, so delete is not covered there; the probing preset "Without tombstones"
> breaks reachability on purpose (it teaches why tombstones exist) and is left out of that invariant, with a
> test that the checker catches it; existing text: the hash set's final note says "1 values in" for one value
> (`src/packs/hashing/hashSet.ts:128`), and popping a stack's last value says "top moves down to index -1"
> (correct, may read oddly). The singly linked list's picture stores nodes in link order, so a cycle cannot be
> drawn or tested there. The dynamic array's 32-slot refusal cannot be reached within 24 operations.

> **ADR-014 — Algorithms stage: steps as text, oracle tests, counters and the S8 extras** · 2026-12-21 ·
> accepted (agent decision; S8 of the session plan; the owner said to take the recommended choice on any
> approval and record it here)
> **Context:** S8 asks every algorithm topic for the same treatment as S5 to S7, plus a test against a
> reference (R8) for each, counters taken from the trace, complexity as best, average and worst case with its
> assumptions, and input checks on the graph tools (disconnected graphs, unreachable targets, Dijkstra with
> negative weights, Bellman-Ford negative cycles). All 64 topics were already interactive (L3); bubble sort was
> the S3 pilot and is unchanged.
> **Decision:** (1) One adapter per pack wraps the steps the page already plays: `src/dsa/trace.ts` (extended),
> `src/graphs/trace.ts`, and `src/packs/{arrays,sorting,graphs,grid,backtracking,dp,strings,greedy,numbers}/
> trace.ts`. No step was changed. Counters are running totals the steps hold or counted from the step events
> (comparisons, swaps and moves, visits, edges looked at, relaxations, cells filled, calls, placements), and
> tests check they never go down and equal the events. (2) `AlgorithmPage` drops the pilot gate, so all 17
> topics it draws get "All N steps as text"; it takes an optional `makeTrace` prop (the S7 `StructurePage`
> idea), which the array pack uses for its six bar topics (`barsTraces`); the sorting pack's three bar topics
> use the shared `arrayTrace`. `PILOTS` stays for `src/engine/pilots.test.ts`. On `AlgorithmPage` the list keeps
> the pilot's place approved in S3 (inside the region, below the counters and call stack); every other page has
> it directly under the step explanation. The grid, graph and backtracking packs' shared `StepCard` now takes the
> region's name and adds `role="region"` itself. (3) `arrayTrace` calls a step a move only when the move counter
> rose. This fixes one case: quick sort's "place the pivot" step when the pivot is already in place (no swap,
> counter unchanged) was read as a move. A seeded check of 300 inputs on all 17 algorithms showed no other
> change, and bubble sort's trace is identical. (4) Tests in 11 new `trace.test.ts` files (1,195 tests):
> the contract on the default and a second input, the result equals the generator's own answer, and oracles
> written independently in the tests: sorts are permutations, non-decreasing and equal the platform sort, with
> stability checked on tagged duplicates against each page's "Stable" flag; searches against `indexOf` with
> not found, single, duplicates and out-of-range targets; BFS levels equal unweighted distances, DFS against an
> independent DFS; Dijkstra against Bellman-Ford; Bellman-Ford's reported negative cycle is real and sums below
> 0; Floyd-Warshall against repeated single-source runs; Prim and Kruskal give the same total as an independent
> Kruskal; topological order respects every arrow; SCC against an independent Tarjan; grid paths against BFS
> or Dijkstra, flood fill against BFS, mazes are perfect; Hanoi 2ⁿ − 1 legal moves, n-queens counts, Sudoku
> validity; DP tables against brute force; string search against an all-occurrences brute force and
> `indexOf`; Huffman cost, activity count, knapsack and job profit against brute force; hull against monotone
> chain; closest pair against O(n²); numbers against BigInt or direct computation. **No oracle disagreed with
> the site's own steps; no algorithm was changed.**
> **S8 extras, what existed and what was added:** (a) The 17 bar pages already stated best, average, worst,
> extra memory and stability; they now say what n is (`Complexity.n`, shown as "n"). One factual fix to a stats
> value: quick sort's extra memory "O(log n)" became "O(log n), worst O(n)" (it recurses into both sides, so
> sorted input makes the stack n deep, as its own How it works says). The distribution sorts gained "n" and
> "Where" (k, d, buckets). The pack pages had a time figure but often no best/average/worst split, space or
> assumptions; each now has them as extra `PageHeader` stats in the existing style (Kadane, prefix sums, all
> graph, grid, backtracking, DP, string, greedy and number pages). BFS and DFS name V and E and the cost of the
> adjacency-matrix C sample in How it works. (b) Graph input was already validated with readable messages
> (empty, bad syntax, self loops, missing or out-of-range weights, duplicate pairs, arrows where a page needs
> two-way edges); disconnected graphs and unreachable nodes were already handled and named: BFS/DFS name the
> nodes never reached, Dijkstra and Bellman-Ford leave them at ∞ and say so, Prim spans the start's part and
> names the rest, Kruskal builds a forest and says how many parts, the grid tools end with "There is no path".
> Now tested. (c) Dijkstra already refuses negative weights with a readable message (`dijkstra.ts:13`, applied in
> `graph.ts`); Bellman-Ford already detects negative cycles in its checking pass and Floyd-Warshall from the
> diagonal. No change was needed. **Input:** every page shows a readable message and no player for empty or
> invalid input; no gaps found.
> **Left for the owner:** stated times are the textbook bounds, but a few programs as written are slower:
> Dijkstra and Prim re-sort an array on every take, grid pathfinding and A* scan their open list (O(n²)),
> maze Prim uses `splice` (O(cells²)), and merge sort's picture merges in place by sliding (the header
> describes the spare-array merge, which How it works explains). Existing wording: quick sort colours an
> unmoved pivot "Just moved"; the grid note "Every open square next to it has been seen already" when a start
> has no open neighbours; recursion's "factorial(n): n calls deep" is out by one at n = 0; Sudoku's "Best
> case, no undos: at most 9e tries" reads oddly; run-length encoding's best and worst stats are about output
> size; Huffman's older "Time O(n log n)" does not say what n is; coin change's summary says "the coins 2" for
> one value; SCC's counter `arrowsFollowed` also counts arrows to visited nodes; LCS, edit distance and
> knapsack notes name cells as "above" or "diagonal" (the text version prefixes each with its cell). Static
> cards (comparison tables, finished boards) have no step list, as before.

> **ADR-015 — Hardening: how it was measured and what was fixed** · 2026-12-21 · accepted (agent decisions;
> the owner asked for the recommended choice while away)
> **Context:** S10 audits accessibility (R4), performance (R6), cleanup, phone sizes, routes and the look of
> unchanged areas, and fixes what it finds within the owner rules (no dependencies, no deployment changes, no
> change to what a simulation teaches). Full record in `docs/HARDENING.md`.
> **Decisions and reasons.**
> (1) *Measuring in headless Microsoft Edge.* The in-app browser pane stayed hidden all session, so the page drew
> no frames: no LCP, no animation frames, and previews never started. The already-installed Edge was driven from
> Node over the DevTools protocol (a throwaway script outside the repository, no package added) for every
> frame-dependent check. It is Chromium, like the in-app browser, so it is not counted as a second browser.
> (2) *Pre-existing defects fixed although they predate the program,* because they fail R4, R6 or WCAG and the
> fixes change no simulation's behaviour or text: the search box's focus (Tab escaped the modal box, Escape then
> stopped working, focus was lost on close), the area pages' heading order (h1 → h3), the Hill cipher page's
> 172 px sideways scroll, and the home page quick sort's note shifting the page on phones (CLS up to 0.055).
> Each is one small commit and looks the same on a desktop.
> (3) *Program-made defects fixed:* the current step's number in the step list (contrast 3.89:1 in the light
> theme), the topic loading placeholder (CLS ≈ 0.072 on every topic opened cold on a phone, from S1's on-demand
> loading), the motion button's words squeezing the area tabs at 1280 px (S1), and arrow keys doing nothing with
> focus on a playback button (S3 shared controls; now handled in `PlayerControls` for its own player, so the
> elliptic-curves page with two players steps only the focused one).
> (4) *44 px on touch screens* for the top-bar buttons and the home page's pause button, through the
> `pointer-coarse:` variant already used by the player, so mouse users see no change.
> **Not done, on purpose:** raising every existing page's own controls (text boxes, example buttons, code tabs,
> copy button) to 44 px: they meet WCAG 2.2 AA (24 px), R4's 44 px names the simulation controls, and it would
> touch dozens of pages. The start-up long task (69 ms desktop, up to 338 ms on a 4× slowed phone) needs the
> main file split further: a structural change for the owner. The light theme's decorative yellow bar beside the
> simplified note (1.61:1) is left, because the bold label carries the meaning.
> **Consequences:** R6's CLS budget is met on the measured runs (home 0.006 after scrolling, topics ≤ 0.0014);
> previews never exceeded 4 at once; timers and listeners do not accumulate over 300 topic visits and the heap
> levels off at about 15.5 MB. **NOT RUN:** a screen reader, INP, Firefox and Safari, a real phone.

> **ADR-016 — Release: how the gates were judged and how the deployment was checked** · 2026-12-21 · accepted
> (agent decisions; the owner asked for the recommended choice on routine approvals while away; the merge to
> `main` is left for the owner)
> **Context:** S11 asks for a production build, a check that the Cloudflare deployment works unchanged without
> deploying, a coverage report, known limitations, a changelog and the R10 release gates. Full record in
> `docs/RELEASE_GATES.md`.
> **Decisions and reasons.**
> (1) *Gate results are strict.* A gate passes only when every part of its criterion has evidence. B is
> needs-owner (no pixel comparison), D needs-owner (no human review of the explanations), F needs-owner (no
> screen reader) and G fails (the start-up long task is measured above 50 ms; INP not measured). Priority 1.4
> rule 8 (honesty) outranks finishing the program.
> (2) *Gate H passes without a wrangler dry run.* Wrangler is not installed and installing it was not allowed;
> no deployment file exists in the repository on either branch, so H was judged on what the repository
> controls: the build command, the output folder and its layout, compared with a build of `main` in a
> temporary worktree. The worktree used a junction to the project's `node_modules`, which is valid because
> `package-lock.json` is unchanged; the junction and the worktree were removed afterwards. The dashboard
> settings could not be read and are named as a caveat.
> (3) *The R6 "engine plus controls" figure is an estimate* from gzipping the five source files one by one
> (≈ 6.7 KB, before minifying), because the build bundles them with other code and no per-module size tool exists
> without a dependency. It overstates the real size, so a pass on it is safe.
> (4) *The coverage report is generated, not written.* `scripts/coverage-report.mjs` counts everything from
> `docs/TOPIC_INVENTORY.json`, fails if any count does not add up to the number of topics or an evidence file is
> missing, and is kept so the report can be rebuilt after the owner's review moves topics to `verified`.
> **Consequences:** the program is "ready for owner review", not complete. Eight exceptions are listed at the end
> of `docs/RELEASE_GATES.md` for the owner to accept or reject before merging to `main`.

## ADR-017: Release approved by the owner

- **Date:** 2026-12-21
- **Decision:** The owner approved the merge of `motion-program` into `main` ("Merge and go live") after reading
  the gate summary. That approval is taken as accepting the eight exceptions in `docs/RELEASE_GATES.md`.
- **Not implied:** the explanation review (gate D) and a screen-reader check are still not done, so no topic is
  `verified`. They stay open in `docs/KNOWN_LIMITATIONS.md`.
- **Rollback:** reverting the merge on `main` returns the site to `912c1f3` (tag `pre-motion-baseline`).
