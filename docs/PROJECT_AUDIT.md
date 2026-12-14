# Project audit (S0)

Audited on 2026-12-12 at commit `912c1f3`, branch `motion-program`. Read-only: no file under `src/` was
changed. Numbers and health checks are in `docs/BASELINE.md`, tokens in `docs/DESIGN_TOKENS_OBSERVED.md`, the
per-topic record in `docs/TOPIC_INVENTORY.json`.

## Headline findings

1. **The catalog is 149 topics, and the live site says 149.** The count is computed from `src/topics.tsx`; the
   homepage prints `topics.length`. The live site serves this exact commit (same asset hashes).
2. **All 149 topics are already interactive simulations (L3).** Every page was drawn and inspected: each has
   play, pause, previous, next, back to start, skip to end, a scrub slider, a speed menu, at least one user
   input, and a live region for the step note. No topic is text-only, static or merely animated.
3. **There is already one playback engine.** All 149 pages use the same hook, `usePlayer`
   (`src/hooks/usePlayer.ts`, 83 lines), and the same controls, `PlayerControls`
   (`src/components/PlayerControls.tsx`, 64 lines). The only timer in the simulations is the one in that hook.
   The brief's flow (input → generator → trace → player → renderer) is how the site is built today.
4. **So the program is smaller and different from what the brief assumed.** The work is not "bring topics up
   to L3". It is: bring the existing player up to the R1 and R4 contract, add the fields R1 wants to existing
   steps, add motion tokens and the three-way motion preference, add card previews, add the registry, and
   decide whether to split the 2.9 MB bundle.
5. **No adapter needs a rewrite.** 129 topics are easy to wrap, 20 are moderate, none is entangled.
6. **Deployment to Cloudflare Workers is not in the repository.** There is no `wrangler` file, no CI workflow
   and no deploy script. The README describes Vercel and Netlify only. The owner must say how the site is
   deployed before S1.

## 1. Architecture

| Aspect | Finding | Evidence |
|---|---|---|
| Framework | React 19 with TypeScript 7 (strict), built by Vite 8 | `package.json` |
| Styling | Tailwind CSS 4 through `@tailwindcss/vite`; one stylesheet with CSS custom properties | `src/index.css`, `vite.config.ts` |
| Animation | `motion` 13 (`motion/react`), used by 26 files for layout glides in pictures; CSS transitions elsewhere | `grep "from 'motion"` |
| Fonts | Atkinson Hyperlegible Next and Mono, self-hosted via `@fontsource-variable` | `src/main.tsx:4-6` |
| Entry points | `index.html` → `src/main.tsx` → `src/App.tsx` | |
| Routing | Hash routing, hand-written. `#<topic-id>` shows a topic, `#<area-id>` an area overview, anything else the homepage. No router library | `src/App.tsx:18-42` |
| State | Local React state only (`useState`, `useMemo`). No store, no context apart from `MotionConfig` | |
| Persistence | `localStorage`: `theme` and `code-language`. Nothing else is stored | `src/App.tsx:103`, `src/dsa/CodePanel.tsx:56,94` |
| Network | None. No `fetch`, `XMLHttpRequest`, `WebSocket` or WebCrypto calls in `src/` | `grep` |
| Unsafe DOM | None. No `innerHTML`, `dangerouslySetInnerHTML`, `eval` or `new Function` in `src/` | `grep` |
| Assets | `public/favicon.svg` only. No images | |
| Build | `npm run build` = `tsc --noEmit && vite build` → `dist/`. One JS file, one CSS file, no code splitting | `docs/BASELINE.md` |
| Tests | Vitest 5, 33 files, 1,631 tests, about 13,100 lines. Logic against worked examples and official vectors, plus a render check of every page | `npm test` |
| Lint | None configured | |
| Deploy | Not in the repository (see finding 6) | |
| Docs | `README.md` (accurate and detailed). No other documentation before this audit | |
| Size | 478 source files, about 107,000 lines, excluding tests | `git ls-files` |

### Layout of `src/`

| Path | Contents | Topics |
|---|---|---|
| `src/topics.tsx`, `src/topic.ts` | The single topic list: 4 areas, 37 groups, 149 topics | all |
| `src/ciphers/` + `src/components/CipherPage.tsx`, `views/` | The ten original classical ciphers; one shared page, four views | 10 |
| `src/labs/` | RSA, Diffie-Hellman, SHA-256, each with its own page | 3 |
| `src/structures/` | Stack, queue, linked list, BST, min-heap on one shared operations page | 5 |
| `src/dsa/` | Shared array-algorithm page (bars, call stack, heap tree, code panel) and the original sorts and searches | 8 |
| `src/graphs/` | BFS and DFS on a shared graph page | 2 |
| `src/packs/<pack>/` | 24 packs, each with `index.tsx` (topic list), `<topic>.ts` (pure logic), `<topic>Code.ts` (code samples), `<Topic>Page.tsx`, `parts.tsx` (shared pictures), one test file | 121 |
| `src/hooks/usePlayer.ts` | The player: current step, play timer, speed, keyboard shortcuts | all |
| `src/components/` | Shell (sidebar, search palette, homepage), design kit (`ui.tsx`), player controls, error boundary | |

## 2. Topic catalog

Extracted by `docs/audit/extract-catalog.test.tsx`, which imports `src/topics.tsx` and draws every topic.

| Area (id) | Topics | Groups |
|---|---|---|
| Cryptography (`crypto`) | 34 | Monoalphabetic substitution 5, Polyalphabetic substitution 4, Transposition 3, Rotor machines 1, Stream ciphers 4, Block ciphers 3, Public-key cryptography 5, Number theory 2, Secret sharing 1, Hashes and integrity 3, Breaking ciphers 3 |
| Security (`security`) | 26 | Passwords 4, Authentication 4, Web attacks 3, Memory safety 1, Networks 5, Secure channels 4, Encoding and hiding 2, Error detection 3 |
| Data structures (`structures`) | 25 | Linear 9, Hashing and sets 5, Trees 5, Balanced trees 3, Range queries 3 |
| Algorithms (`algorithms`) | 64 | Searching 6, Sorting 12, Arrays 4, Graphs 4, Shortest paths 3, Spanning trees 2, Grids and mazes 4, Recursion and backtracking 5, Dynamic programming 6, Strings 6, Greedy 4, Numbers 6, Geometry 2 |
| **Total** | **149** | 37 groups |

Live site: the homepage reads "149 simulations you can play, pause and rewind" (checked in the browser on the
built site, which is byte-identical to production). **Catalog 149 = advertised 149.**

There are exactly four categories, the four the brief names. **S9 (remaining categories) has nothing to do.**

Routes are `/#<id>`. Topic ids, names, groups and descriptions are recorded verbatim in the inventory.

## 3. Existing experience

Method: each topic's page was rendered and its HTML inspected for the player's controls and for inputs; a mock
around `usePlayer` recorded whether the page used the shared player and how many steps its default run has.

| Check | Topics passing |
|---|---|
| Uses the shared `usePlayer` hook | 149 of 149 |
| Play / pause, previous, next, back to start, skip to end | 149 of 149 |
| Scrub slider ("Step n of N") | 149 of 149 |
| Speed menu (0.5×, 1×, 2×, 4×, 8×) | 149 of 149 |
| At least one user input (text, number, list of operations, switches) | 149 of 149 |
| A polite live region for the step note | 149 of 149 |
| Code beside the steps | 142 of 149: 129 through `CodePanel` (pseudocode, Python, Java, C++, C, lit by the current step), 13 through the older `CodeCard` (the ten original ciphers and the three labs) |

The seven pages that use neither code component are network and channel pages: `replay-attack`,
`tcp-handshake`, `port-scanning`, `arp-spoofing`, `dns-poisoning`, `tls-handshake`, `man-in-the-middle`.

Classification: **interactive-simulation: 149. Animated: 0. Static: 0. None: 0.**

Default runs range from 4 steps (binary search) to 234 (Sudoku). Nothing approaches R1's 20,000-step cap.

Limits of this method: it reads the first render of each page. It does not prove that every control works
when clicked, and it does not look inside tabs that are closed on first render.

## 4. Where the logic lives, and adapter feasibility

The common shape, seen in every pack sampled (`src/packs/dp/LcsPage.tsx` read in full; `StructurePage`,
`AlgorithmPage`, `CipherPage`, `SqlInjectionPage`, `TcpPage`, `HashLab` read at their player wiring):

```
parse input → run(input) in a plain .ts module → steps[] (each a full snapshot + note + code line)
           → usePlayer(steps.length, steps) → current = steps[player.step - 1] → picture, note, counters
```

- No step generator in a `.ts` module touches `document` or `window` (the three `grep` hits are the English
  word "window" and a string literal). Two non-logic `.ts` files import from React: `src/structures/types.ts`
  (`createElement`, inside `defineStructure`) and `src/labs/index.ts` (a type only).
- `player.step` counts completed steps: 0 is "before the first step", N is "done". That matches R1's index.

| Feasibility | Topics | Which |
|---|---|---|
| Easy | 129 | Pure generator in its own module, one player, the page reads one step |
| Moderate | 20 | Ten original ciphers (a step holds one letter and the views draw all steps so far; a second "Break it" tab); `rsa`, `diffie-hellman` (large single-file pages); `sha-256` (no step list: the step number is mapped onto blocks × 64 rounds); `stack`, `queue`, `linked-list`, `binary-search-tree`, `min-heap` (pure generator, but in the same `.tsx` file as its picture); `elliptic-curves`, `check-digits` (two players on one page) |
| Rewrite | 0 | None found |

### Gaps between today's steps and R1 (these affect every topic, including the easy ones)

| R1 asks for | Today | Consequence |
|---|---|---|
| `explain: { what, why?, next? }` | One `note` sentence per step | `what` maps from `note`. `why` and `next` do not exist: writing them for 149 topics is new teaching text, which the brief says needs pedagogy review |
| `a11y` sentence | The `note` is already read out through `aria-live="polite"` | Can reuse `note`; but it is announced on every tick during playback, which R4 says not to do |
| `counters` derived in the generator | Sorting steps carry running totals; many pages compute counters in the component from the steps so far (about 20 pages use `steps.slice(0, player.step)`) | Counters must move into generators or the adapter |
| `event` | Steps carry highlight fields (`compare`, `moved`, …), not typed events | Adapter can derive events for the array family; elsewhere it is new work |
| Seeded "randomize" | Random buttons use `Math.random()` to make an input (`AlgorithmPage`, `StructurePage`, Kadane, prefix sums, Bloom, ElGamal's k, Miller-Rabin witnesses, stream bytes). Only the maze page is seeded | The run after the input is deterministic, but a random input cannot be reproduced. Needs a seed |
| `Engine` object with `load / seek / subscribe / dispose`, statuses, error state | A React hook with `next / previous / goTo / toggle / setSpeed`; errors are shown by each page, not by the player | Either extend the hook or wrap it. Hard rule 6 (one engine) means the new engine must replace `usePlayer`, not sit beside it |
| Single scheduler, no skipped steps | `setInterval` re-created when speed changes; functional state updates | Likely already correct; no contract tests exist to prove it |

### Gaps against R4

| R4 asks for | Today |
|---|---|
| Shortcuts active only when focus is inside the simulation | `usePlayerKeys` listens on `window` and ignores keys typed in inputs and buttons (`src/hooks/usePlayer.ts:66-82`). Space and arrows act anywhere on the page |
| `Home` resets, `-` / `+` change speed | Not implemented. Space, left and right only |
| 44 px targets | Buttons and speed select are 36 px; inputs 40 px |
| Do not announce every step while playing | The step note announces on every change |
| Text alternative and expandable step log | The step note only; no step log. 108 files carry `aria-label`s; 127 `role="img"` pictures exist |
| State never colour-only | **NOT CHECKED** per topic |
| Accessible name on every control | One failure: the search button has no name on phones (`src/App.tsx:138-146`, Lighthouse `button-name`) |

Changing the keyboard scope and the announcement behaviour are **observable behaviour changes** to existing
simulations, which the standing brief says need the owner's approval.

## 5. Renderer families

Assigned from each page's own header comment and the shared picture components it uses. Counts are from
`docs/TOPIC_INVENTORY.json`.

| # | Family | Topics | Existing shared picture |
|---|---|---|---|
| 1 | Array bars and linear scan | 23 | `src/dsa/ArrayBars.tsx` + `AlgorithmPage` (17 topics); `DistributionPage` (3); own pages (3) |
| 2 | Grid and table | 12 | `src/packs/dp/DpTable.tsx`, `src/packs/grid/GridBoard.tsx`; SVG boards for N-Queens and Sudoku |
| 3 | Graph | 9 | `src/packs/graphs/GraphPicture.tsx` (7); `src/graphs/GraphPage.tsx` (2) |
| 4 | Tree | 13 | `TreeSvg` (structures), `CircleTree` (range), `BinaryTreeSvg` (balanced): three tree drawers |
| 5 | Pointer structures | 9 | `src/structures/parts.tsx`, `src/packs/linear/parts.tsx` |
| 6 | Hash structures | 4 | `src/packs/hashing/parts.tsx` |
| 7 | Call stack and recursion tree | 4 | `src/dsa/CallStack.tsx` |
| 8 | String processing | 6 | `src/packs/strings/Strip.tsx` |
| 9 | Text-transform ciphers | 14 | `StripView`, `PlayfairView`, `GridView`, `PermutationView` |
| 10 | Bit, block and state | 19 | Per-pack parts (`stream`, `block`, `integrity`, `encoding`); no single shared picture |
| 11 | Number theory | 11 | `src/packs/publickey/shared.tsx`, `src/packs/numbers/parts.tsx` |
| 12 | Protocol sequence | 7 | `SequenceDiagram` in `src/packs/network/parts.tsx` |
| 13 | Attack and defense panel | 8 | Per-pack parts (`passwords`, `auth`, `web`) |
| 14 | Packet and network flow | 4 | `NetDiagram` in `src/packs/network/parts.tsx` |
| 15 | Memory layout | 1 | `src/packs/web/OverflowPage.tsx` |
| 16 | Computational geometry | 2 | `src/packs/greedy/plane.tsx` |
| 17 | Interval timeline (**proposed**, not in R2) | 3 | None shared |
| | **Total** | **149** | |

136 topics fit their family cleanly. 13 are a partial fit (closest family, but a one-off picture): `enigma`,
`elliptic-curves`, `chinese-remainder`, `secret-sharing`, `vigenere-attack`, `birthday-attack`,
`password-strength`, `certificate-chain`, `forward-secrecy`, `steganography`, `fenwick-tree`,
`fractional-knapsack`, `binary-search-answer`.

### Corrections to the R2 hypothesis

R2's sixteen families hold up. Nineteen topics sit somewhere other than R2 guessed, or were not listed:

| Topic | R2 said | Audit found |
|---|---|---|
| `merkle-tree` | Bit, block and state | Tree (a tree of hashes) |
| `totp` | Protocol sequence | Bit, block and state (bytes of each stage) |
| `jwt` | Protocol sequence | Attack and defense panel (token, server checks, attack presets) |
| `replay-attack`, `csrf` | Attack and defense panel | Protocol sequence (both use `SequenceDiagram`) |
| `arp-spoofing`, `dns-poisoning` | Protocol sequence | Packet and network flow (both use `NetDiagram`) |
| `a-star` | Graph | Grid and table (runs on a grid of squares) |
| `huffman-coding` | String processing | Tree (a forest joining into a code tree) |
| `sieve-of-eratosthenes` | Number theory | Grid and table (a grid of numbers) |
| `union-find`, `sparse-table`, `longest-increasing-subsequence`, `number-bases`, `twos-complement`, `binary-search-answer` | Not listed | Tree, grid, array bars, bit/block, bit/block, number theory (partial) |
| `activity-selection`, `job-scheduling`, `fractional-knapsack` | Not listed | No R2 family fits: bars on a timeline. Proposed family 17 |

Topics R2 names that **do not exist** in the catalog and must not be added: Caesar under that name (it is the
"Additive cipher", id `additive`), XOR as its own topic, full DES (the topic is "Simplified DES", so R8's DES
vector does not apply), circular linked list, stack frames as their own topic, TCP/IP flows as their own topic.
S3 names "Caesar cipher" as a pilot: the pilot would be `additive`.

**The real leverage is different from R2's assumption.** R2 expects one renderer per family to be built. The
pictures already exist, per pack. Replacing them with new family renderers would be a rewrite of working
simulations, against hard rule 3. The audit recommends keeping every existing picture and unifying only what
is under and around it: the player, the controls, the step contract, tokens and accessibility.

## 6. Design tokens

See `docs/DESIGN_TOKENS_OBSERVED.md`. In short: colours, fonts and radii are centralized in `src/index.css`;
type scale, spacing and breakpoints are Tailwind defaults used in class names; motion timings are scattered
literals (CSS 150 ms and 200 ms, glides of 350–450 ms defined six times, five spring settings).

## 7. Baseline health

See `docs/BASELINE.md`. Build passes. 1,631 of 1,631 tests pass. No linter exists. No console messages on the
homepage and six topic pages. JavaScript is one 2,976 KB file (820 KiB gzipped). Lighthouse on the live site:
performance 100 on mobile and desktop, accessibility 94–96 mobile and 100 desktop, SEO 91; the mobile timings
look optimistic and should be re-measured.

## 8. Risks and open questions

### Risks

| # | Risk | Why it matters |
|---|---|---|
| 1 | The brief's scope assumes missing or weak simulations; all 149 exist at L3 | Following S5–S8 literally ("build the family component, migrate its topics") would rewrite working pages. Recommend re-scoping those sessions to harmonization |
| 2 | A second engine beside `usePlayer` | Breaks hard rule 6. The engine must be an evolution or a replacement of the one hook, migrated family by family behind characterization tests |
| 3 | 107,000 lines across 478 files, 149 pages to touch | Even "easy" adapters times 149 is large. Family order and the pilots matter |
| 4 | `why` / `next` explanations and typed events do not exist | New teaching text for every step of every topic. Needs a reviewer and a decision on whether `why` and `next` stay optional |
| 5 | Bundle is one 2.9 MB file | R6 "no simulation modules on first load" needs code splitting, a build-output change. Card previews (S4) would otherwise add to an already heavy first load |
| 6 | Deployment is undocumented in the repo | "Verify the existing Cloudflare deployment still works unchanged" cannot be checked until the owner describes it |
| 7 | No linter | The session ritual "run build, tests and lint" has no lint step. Adding one is a new dev dependency |
| 8 | No browser test layer | R8's smoke test, accessibility scan and screenshot comparison all need a browser runner (for example Playwright), a new dev dependency over 20 KB that needs approval |
| 9 | R3 values differ from today's motion | "Reproduce current values exactly" (S1) against "adopt R3 tokens" changes how existing pages feel |
| 10 | R4 keyboard scope and announcements change existing behaviour | Needs owner approval per the standing brief |
| 11 | Homepage hero autoplays quick sort and imports `src/dsa` | S2 says the hero chart must not load the simulation engine, and the non-goals forbid autoplaying complex simulations. Today's hero does both, with a pause button and a reduced-motion check |
| 12 | Three tree drawers, several box/arrow kits | Visual consistency across packs is uneven; unifying them is optional polish, not required for the engine |

### Open questions for the owner

1. How is the site deployed to Cloudflare Workers (command, dashboard Git integration, or other), and from
   which branch?
2. Given finding 2, do you accept re-scoping S5–S8 from "build and migrate" to "harmonize what exists"
   (engine contract, a11y, tokens, previews), keeping every existing picture?
3. Should the new engine replace `usePlayer` in place (same hook name, wider contract), or be a new module that
   pages move to one family at a time?
4. Are `why` and `next` required on every step, or optional where a single sentence already says it? Who
   reviews new explanation text?
5. May the bundle be code-split by topic or pack (changes build output, not behaviour)?
6. May dev dependencies be added for lint and for browser tests? Which ones?
7. R3 token values or today's values for existing transitions?
8. Keyboard: move shortcuts to "focus inside the simulation" as R4 says, or keep today's page-wide shortcuts
   and add `Home` and `-` / `+`?
9. Hero: keep the live quick sort as it is, or change it to meet S2's rule?
10. S3 pilots: confirm `bubble-sort`, `additive` (the catalog's Caesar) and `binary-search-tree`.
11. Is family 17 (interval timeline) accepted, or should its three topics stay as one-off pictures?
12. The remaining owner-checklist items: pedagogy reviewer, target browsers and devices, where the motion
    preference control goes (the top bar already holds the theme switch; the sidebar holds only the filter).
