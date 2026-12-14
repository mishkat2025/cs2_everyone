# Part 2 — Session Prompts

Each session prompt follows one format: **Goal, Read first, Tasks, Do not, Deliverables, Exit gate, Report.**
The standing brief (`CLAUDE.md`) always applies. Run one session at a time, in order. Do not start a session
until the previous gate has passed.

## S0 — Audit (read-only)

**Goal.** Establish the true baseline: architecture, catalog, existing experiences, design tokens, health.

**Read first.** Part 1; Reference R5 (registry schema).

**Tasks.**

1. Inspect the entire repository: framework, entry points, routing, components, styling approach, state
   handling, assets, build and deploy configuration (how it reaches Cloudflare Workers), tests, lint, existing
   documentation.
2. Extract the **complete topic catalog** programmatically from source, not from memory: every category,
   subcategory, topic, description and route. Count them and compare with the live site's advertised total.
3. For every topic, classify the **existing experience**: none, static, animated, or interactive-simulation, and
   list the controls it already has (play, pause, step, rewind, speed, input).
4. Identify where each existing simulation's logic lives and whether it is entangled with rendering (adapter
   feasibility: easy / moderate / rewrite).
5. Group topics into **renderer families** (R2). Report the family counts. Confirm or correct the hypothesis
   table in R2.
6. Extract design tokens (colors per category, surfaces, borders, type scale, spacing, breakpoints) from the
   real stylesheet. If tokens are not centralized, document observed values; do not alter them yet.
7. Record the baseline: build result, test result, lint result, console errors on the homepage and five sample
   topic pages, bundle sizes (raw and gzipped), and Lighthouse numbers on mobile and desktop profiles.
8. List risks and open questions.

**Do not.** Modify any source file. Create files outside `docs/`.

**Deliverables.** `docs/PROJECT_AUDIT.md`, `docs/TOPIC_INVENTORY.json` (schema R5, statuses all `not-started`,
existing-experience fields filled), `docs/DESIGN_TOKENS_OBSERVED.md`, `docs/BASELINE.md`, `STATE.md`.

**Exit gate.** Owner reviews the inventory count, the existing-experience classification and the adapter
feasibility. Budgets in R6 are recalibrated from the baseline.

## S1 — Foundation

**Goal.** Put the shared infrastructure in place without changing visible behavior.

**Tasks.**

1. Create the restore tag; set up the branch.
2. Centralize **motion tokens** (R3) and **design tokens** (reproducing current values exactly).
3. Implement the **motion preference** system: Full, Reduced, Off, defaulting from `prefers-reduced-motion`,
   persisted locally only (no backend).
4. Add the test harness: unit tests, engine contract tests (R8), a registry-driven smoke test, an accessibility
   check, and a bundle-size check against R6.
5. Convert `TOPIC_INVENTORY.json` into the live registry the code reads.

**Exit gate.** Build, tests and lint are green; the site is visually identical (screenshot comparison of
homepage and sample pages shows no diff outside intended areas).

## S2 — Interface motion

**Goal.** Consistent, purposeful interface motion on the existing pages.

**Tasks.** Hero heading and chart entrance; sidebar active indicator and expand/collapse; card hover, focus and
entrance; section heading accent reveal; control states (hover, focus, active, disabled, selected, error);
smooth scrolling that respects the preference.

**Rules.** Animate only `transform` and `opacity`. Entrances play once per view, not on every scroll. The hero
chart must not load the simulation engine. Every animation honors the motion preference.

**Exit gate.** Reduced and Off modes verified; no layout shift (CLS within budget); homepage JS delta within
budget; screenshot review.

## S3 — Simulation engine and pilots

**Goal.** Build the engine (R1) and prove it on three pilots from different families.

**Pilots.** Bubble sort (array bars), Caesar cipher (text transform), binary search tree (tree with structural
change).

**Tasks.**

1. Implement the engine, controls component, explanation panel and renderer contract per R1 and R4.
2. Implement the three pilots as **L3**, with oracles from R2/R8 and keyboard and screen-reader behavior from R4.
3. Pass all engine contract tests.
4. Write `docs/SIMULATION_ENGINE.md`: how to add a topic in under one page.

**Exit gate.** Owner reviews the three pilots in browser, on mobile, with Motion Off. **Nothing scales until
this gate passes.**

## S4 — Card previews

**Goal.** A short live preview on every topic card, addressing the text-only cards.

**Design.** A preview is a miniature run of the topic's own trace on a small fixed input, looped, 2 to 4
seconds. It plays on hover and keyboard focus, and on touch devices when the card is in view. It never
autoplays on page load.

**Rules.** At most four previews run at once (R6). Previews load lazily with the topic's family component.
Reduced motion shows a static frame. Previews are decorative and hidden from assistive technology; the card's
text already carries the meaning.

**Exit gate.** Previews exist for the pilot families; performance budget met with the homepage fully scrolled.

## S5 — Cryptography program

**Goal.** Every cryptography topic reaches its target level.

**Procedure.** For each renderer family in the category, in order of topic count: build the family component
once, migrate or build its topics, add oracle tests, update the registry. Then run the per-topic checklist (R5)
on each topic.

**Category requirements.**

- **Oracles:** known-answer vectors in R8. Displayed "real" outputs (hashes, standard ciphertexts) come from the
  platform's WebCrypto or an audited library; the educational step-by-step implementation must match it exactly
  in tests.
- **Honesty banners:** each toy demonstration states what is simplified. RSA examples use small numbers and are
  labeled not secure. Never present a toy parameter as safe.
- **Concept boundaries:** hashing is not encryption; encoding is not encryption; signatures give integrity and
  authenticity, not confidentiality.
- **AES:** state matrix, SubBytes, ShiftRows, MixColumns, AddRoundKey, key schedule, round progression.
- **Hashing:** avalanche demonstration, SHA-256 message schedule and compression stages.

**Exit gate.** All cryptography topics at their target level; oracle tests pass; human review of every
cryptographic explanation.

## S6 — Security program

Same procedure as S5, with these rules.

- Demonstrations follow **vulnerability → attack mechanism → risk → defense**, with the defense given equal
  prominence.
- Follow R7 strictly (inert data, no real network, no execution of user input, no downloadable payload lists).
- Distinguish authentication from authorization, and encryption from hashing from encoding.
- Protocol animations (TLS, TCP, certificate chains) label themselves as simplified and name what was omitted.

## S7 — Data structures program

Same procedure. Required invariants are asserted after every operation in tests: BST ordering, AVL balance
factor within ±1 plus BST ordering, heap property, linked-list pointer integrity (no cycles unless circular by
design), hash-table load factor and collision chain correctness, trie prefix consistency. Show pointer
reassignment explicitly for list operations, and highlight comparison paths for tree search and insertion.

## S8 — Algorithms program

Same procedure. Every algorithm is tested against a reference (R8). Each shows counters derived from the trace
(comparisons, swaps, visits, relaxations) and complexity stated as best, average and worst case with
assumptions, plus auxiliary space and stability where relevant. Graph tools validate input, handle disconnected
graphs, unreachable targets and negative weights (Dijkstra must warn or refuse; Bellman-Ford must detect
negative cycles).

## S9 — Remaining categories

Run only for categories that the audit found beyond the four above. Produce a short per-category plan for owner
approval first (families, levels, oracles), then implement. Do not invent categories.

## S10 — Hardening

Full accessibility audit (R4), performance audit against R6, memory and cleanup audit (timers, animation
frames, listeners, observers), cross-browser check, mobile portrait and landscape check, regression suite, link
and route check against the original sitemap, visual comparison of unchanged areas.

## S11 — Release

Production build; verify the existing Cloudflare deployment procedure still works unchanged; final coverage
report; known-limitations list; changelog; documentation freeze. Declare completion only if every gate in R10 is
satisfied or the exception is documented and accepted by the owner.
