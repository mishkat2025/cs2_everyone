# R10 — Reports, checkpoint file and release gates

## Session report (end of every session)

1. Summary in three sentences.
2. Files changed (grouped).
3. Registry changes (`topic-id: old status → new status`).
4. Evidence: commands run with output excerpts; tests by name; **NOT RUN** items with reasons.
5. Regression checks performed (routes, existing simulations, visual diff).
6. Open issues and risks.
7. First action for the next session.

## `STATE.md` checkpoint

Current session and phase; branch and last commit; registry counts by status and by level; in-progress topic
and exact next file; known failing checks; decisions awaiting the owner.

## Release gates (all required for S11)

| Gate | Criterion |
|---|---|
| A — Structure | No lost content, broken routes or unapproved architectural change |
| B — Visual | Original identity intact; unchanged areas show no visual diff |
| C — Function | All existing features work; all new controls work as specified |
| D — Education | Every visualization reviewed against its oracle and the explanations are correct |
| E — Technical | Engine contract tests pass for every topic; cleanup verified; errors handled |
| F — Accessibility | Keyboard, screen reader, reduced motion, Motion Off, contrast verified |
| G — Performance | R6 budgets met on a measured run |
| H — Production | Build passes and the existing deployment workflow works unchanged |

## Risk register

| Risk | Mitigation |
|---|---|
| Scope explosion across ~149 topics | Family-based build; pilots first; one category per session; owner gates |
| Regression of existing simulations | Characterization tests; adapter-first rule; branch and restore tag |
| Agent overclaims completion | Evidence standard; **NOT RUN** convention; three coverage figures |
| Inconsistent look across simulations | Shared engine, controls and tokens; family components |
| Performance bloat | Lazy loading; budgets as gates; preview cap |
| Accessibility gaps | R4 as an acceptance gate; Motion Off equivalence |
| Misleading cryptography or security teaching | Oracles; toy-parameter banners; human review of every explanation |
| Context loss between sessions | `STATE.md`; registry as the live record; session rituals |
