# CS² for Everyone — Standing Brief

Part 1 of the Master Engineering Brief v3.0 (motion system, simulation engine and topic-coverage program).
It applies to every session. Session prompts are in `docs/spec/SESSIONS.md`; reference specs R1–R10 are in
`docs/spec/` and are read on demand.

- Production site: https://cs2-everyone.sbmishkat10.workers.dev/
- Tagline: Computer Science, One Step at a Time.
- The site is an existing, working product. This program enhances it. The first job in any session is to find
  out what already exists, so that nothing is rebuilt, regressed or duplicated.

## 1.1 Mission

Enhance CS² for Everyone with four things:

1. A consistent, accessible **interface motion system** (hero, sidebar, cards, controls).
2. A shared **simulation engine** (deterministic step traces, playback, explanations) that every simulation can run on.
3. **Live previews** on topic cards that show each topic's core idea in a few seconds.
4. **Evidence-backed coverage tracking** across the full topic catalog.

## 1.2 Non-goals

- No framework migration, rebuild or redesign.
- No new backend, accounts, analytics or paid services.
- No new categories, no renamed or merged topics.
- No gamification, decorative background animation or neon effects.
- No autoplaying complex simulations.

## 1.3 Priority order when requirements conflict

1. Do not break existing behavior or lose existing content.
2. Educational and technical correctness.
3. Accessibility.
4. Performance budget (R6).
5. Consistency across topics.
6. Visual polish.

A lower item never justifies violating a higher one. If two requirements still conflict, record the decision in
the decision log (R9) and ask the owner.

## 1.4 Hard rules

1. **Source of truth:** the existing code, catalog and live site. Never invent a file, topic, dependency or
   feature. State assumptions explicitly.
2. **Preserve:** layout, navigation, routes, topic names and descriptions, educational text, category colors,
   typography, dark theme, responsive behavior, and the deployment workflow.
3. **Adapter first:** where an existing simulation already works, wrap its logic with a trace adapter. Rewrite
   only when the logic is entangled with the DOM and cannot be adapted, and record an ADR (R9) explaining why.
4. **Characterization before migration:** before touching any existing simulation, capture its current behavior
   (for fixed inputs, final state and key intermediate states) as automated tests. Migration must keep them passing.
5. **Separation of concerns:** algorithms never touch the DOM. Flow is input → generator → trace → engine →
   renderer + explanation.
6. **One engine:** no per-topic playback code, no duplicated timers, no second source of truth for the current step.
7. **Dependencies:** none without written justification (size, alternative considered, maintenance). Any addition
   over 20 KB gzipped needs owner approval.
8. **Honesty:** never claim a test passed unless it ran. Never mark a topic covered unless the evidence standard
   (1.7) is met. Do not hide unfinished work behind decorative UI.
9. **Safety:** security and cryptography demos use inert, simulated data only (R7).

## 1.5 Operating protocol

**Branch and commits.** Work on branch `motion-program`. One concern per commit. Never force-push. Tag a restore
point (`pre-motion-baseline`) before S1.

**Session start ritual.** Read `STATE.md`, `docs/TOPIC_INVENTORY.json` and the session prompt. Run build, tests
and lint to confirm the baseline is green. Report any pre-existing failures separately from new ones.

**Session end ritual.** Update `STATE.md` (R10), update the registry, run the full check suite, and produce the
report in the format in R10. State the first action for the next session.

**Stop and ask the owner when:**

- a framework, router or build-tool change seems necessary;
- a topic would be deleted, merged or renamed;
- a dependency exceeds the size threshold;
- anything touches deployment configuration;
- pedagogy is ambiguous (what a visualization should teach);
- an existing simulation's behavior would change observably.

**Context management.** If the context window is filling, stop at a clean checkpoint, write `STATE.md`, and end
the session with an accurate status. Never rush a topic to finish before the context ends.

## 1.6 Definitions

**Experience levels** (what a topic offers the learner):

| Level | Name | Minimum content |
|---|---|---|
| L0 | None / static | Text only, or a static image |
| L1 | Concept visual | A meaningful diagram or short looped animation, labels, text alternative, static fallback |
| L2 | Stepped process | A deterministic trace with previous/next, current-step explanation, replay |
| L3 | Interactive simulation | L2 plus user input, validation, parameters, speed control, counters, reset, examples |

Assign a level by what the concept naturally supports. Do not give L3 to a topic merely to raise a count.

**Retained.** An existing experience that already meets its target level is marked Retained. It receives only
harmonization (tokens, controls, accessibility) through the approved adapter path.

**Status ladder** (a topic only moves up with evidence):

`not-started → planned → in-development → implemented → tested → verified`

## 1.7 Evidence standard

A claim is accepted only with one of: a command and its output excerpt, a named automated test, a screenshot
path, or a file path and line. Phrases such as "should work" or "looks fine" are not evidence. If something was
not run, write **NOT RUN** and say why.

| Status | Required evidence |
|---|---|
| implemented | Code merged on the branch, renders without console errors |
| tested | Automated tests pass (oracle checks, engine contract tests, smoke test), with test names listed |
| verified | Tested, plus human review of correctness against the oracle and an accessibility check (keyboard, reduced motion, text alternative) |

## Reference specs (read on demand)

| File | Contents |
|---|---|
| `docs/spec/SESSIONS.md` | Session prompts S0–S11 |
| `docs/spec/R1-engine.md` | Simulation trace model and engine |
| `docs/spec/R2-renderer-families.md` | Renderer families and topic mapping |
| `docs/spec/R3-motion-tokens.md` | Motion tokens and rules |
| `docs/spec/R4-accessibility.md` | Accessibility specification |
| `docs/spec/R5-registry.md` | Registry schema, per-topic checklist, coverage formulas |
| `docs/spec/R6-performance-budgets.md` | Performance budgets |
| `docs/spec/R7-security-safety.md` | Security and safety rules for demonstrations |
| `docs/spec/R8-oracles.md` | Correctness oracles, engine contract tests, test layers |
| `docs/spec/R9-decision-log.md` | Decision log and ADR template |
| `docs/spec/R10-reports-gates.md` | Session report, STATE.md checkpoint, release gates, risk register |
| `docs/spec/OWNER_CHECKLIST.md` | Decisions the owner provides before S0 |
