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
