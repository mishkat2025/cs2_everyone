# Baseline (S0)

Measured on 2026-12-12 at commit `912c1f3` (branch `motion-program`, no source changes). Node v24.14.1, npm
11.11.0, Windows 11. Every figure below comes from a command that was run; anything not run is marked
**NOT RUN**.

## The live site is this commit

`curl https://cs2-everyone.sbmishkat10.workers.dev/` returns an `index.html` that loads
`/assets/index-ANZv-ljZ.js` and `/assets/index-BD8G6Bz6.css`. The local `npm run build` at `912c1f3` produces
files with the same content-hashed names (`dist/index.html`). Production is therefore serving this commit, and
the audit of the repository applies to the live site.

## Build

Command: `npm run build` (`tsc --noEmit && vite build`). Result: **pass**, exit code 0, 3.30 s.

```
vite v8.3.2 building client environment for production...
✓ 897 modules transformed.
dist/index.html                    1.27 kB │ gzip:   0.70 kB
dist/assets/index-BD8G6Bz6.css    75.76 kB │ gzip:  13.55 kB
dist/assets/index-ANZv-ljZ.js  2,976.05 kB │ gzip: 849.35 kB
(!) Some chunks are larger than 500 kB after minification.
✓ built in 3.30s
```

The type check (`tsc --noEmit`, strict, `noUnusedLocals`, `noUnusedParameters`) is part of the build and passed.

## Tests

Command: `npm test` (`vitest run`). Result: **pass**, exit code 0.

```
Test Files  33 passed (33)
     Tests  1631 passed (1631)
  Duration  12.75s
```

These include `src/topics.test.tsx`, which draws all 149 topics once with `renderToString` and checks ids are
unique and groups are listed. There are no browser tests and no engine contract tests yet.

## Lint

**NOT RUN: there is no linter.** No ESLint, Biome, Oxlint or Prettier configuration exists in the repository,
and `package.json` has no `lint` script. The only static check is the TypeScript compiler (above).

## Bundle sizes

One JavaScript file and one stylesheet; there is no code splitting (`grep` finds no `React.lazy` or dynamic
`import()` outside tests). Every page loads every simulation.

| File | Raw | Gzipped (`gzip -9`) |
|---|---|---|
| `dist/assets/index-ANZv-ljZ.js` | 2,976,056 B (2,906 KiB) | 839,449 B (820 KiB) |
| `dist/assets/index-BD8G6Bz6.css` | 75,769 B (74 KiB) | 13,276 B (13 KiB) |
| `dist/index.html` | 1,276 B | 714 B |
| Fonts: 6 `woff2` files | 139,356 B in total | (already compressed) |

Transfer measured by Lighthouse on the live site: 897 KiB in total, of which the script is 830 KiB, the
stylesheet 14 KiB and two fonts 52 KiB (the other four font files are not requested on these pages).
Lighthouse estimates 529–540 KiB of the script is unused on any one page.

## Console errors

Checked in the built site (`npm run preview`, http://localhost:4173) in the app's browser pane: the homepage,
then `#bubble-sort`, `#aes`, `#sql-injection`, `#binary-search-tree`, `#dijkstra` and `#additive`, each opened
in turn. Result: **no console messages of any level** on any of the seven pages.

Not covered: no page was played through to its last step in the browser, and the other 143 topic pages were
opened only by the server-side render test, not in a browser.

## Lighthouse

Lighthouse 13.8.0 through `npx lighthouse`, headless Chrome, against the **live site**, default mobile profile
(simulated slow 4G, 4× CPU slowdown, 412 × 823) and `--preset=desktop`. One run each.

| Page | Profile | Performance | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS | Speed index |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | mobile | 100 | 94 | 100 | 91 | 1.0 s | 1.0 s | 50 ms | 0 | 1.7 s |
| `/` | desktop | 100 | 100 | 100 | 91 | 0.3 s | 0.3 s | 0 ms | 0.005 | 0.6 s |
| `/#bubble-sort` | mobile | 100 | 96 | 100 | 91 | 0.9 s | 0.9 s | 50 ms | 0 | 1.4 s |
| `/#bubble-sort` | desktop | 100 | 100 | 100 | 91 | 0.3 s | 0.3 s | 0 ms | 0 | 0.6 s |

Findings from the reports:

- **Accessibility, mobile only:** `button-name` fails on one button. It is the search button in the top bar
  (`src/App.tsx:138-146`): its only text, "Find a topic", is hidden below `sm`, so on a phone the button has no
  accessible name.
- **SEO:** `robots-txt` fails ("robots.txt is not valid"). The site has no `robots.txt`; the request falls
  through to the app's HTML.
- Server response for the document: 290 ms.

**Treat the mobile timings with caution.** The simulated FCP (1,030 ms) is almost the same as the unthrottled
observed FCP (994 ms), although the page cannot paint until an 830 KiB script has arrived, and that download
alone would take about four seconds on the profile's 1.6 Mbit/s link. The scores are recorded as measured, but
they probably understate real slow-network load time. INP was **NOT RUN** (Lighthouse navigation mode does not
measure it). Re-measure in S1 with applied throttling (DevTools or `--throttling-method=devtools`) and a
field-style INP check before fixing R6.

## Other observations that bear on the budgets

- Player buttons are 36 px tall (`h-9`; measured 36 px on `#additive`), the speed select 36 px, text inputs 40
  px. R4 asks for 44 px targets.
- The homepage hero loads and runs quick sort from `src/dsa` on a loop (`LiveBoard` in `src/components/HomePage.tsx`).
  It starts on page load unless the device asks for reduced motion, and it has a pause button.
- Memory across 20 topic navigations: **NOT RUN.**
- Cross-browser and real-device checks: **NOT RUN** (Chrome only).

## Proposed recalibration of R6 (for owner approval)

R6 as written assumes simulations are loaded lazily. Today nothing is lazy, so several R6 lines cannot be met
without first splitting the bundle, which is a build-output change and an S1 decision for the owner.

| R6 metric | R6 target | Baseline today | Proposed |
|---|---|---|---|
| Homepage JS added by this program | ≤ 15 KB gz | 0 added; 820 KiB gz total | Keep ≤ 15 KB gz added. Also record the total, which should fall if splitting is approved |
| Shared engine plus controls | ≤ 12 KB gz | The existing player hook and controls are 147 lines of source | Keep |
| Each simulation chunk | ≤ 40 KB gz | No chunks exist | Keep, applies only if splitting is approved |
| Simulation modules on first load | None | All 149 | Cannot be met without code splitting. Owner decision |
| Concurrent card previews | ≤ 4 | 1 (the hero loop) | Keep |
| LCP / CLS / INP, mobile | ≤ 2.5 s / ≤ 0.05 / ≤ 200 ms | 1.0 s / 0 / NOT RUN (see caution above) | Keep; re-measure with applied throttling first |
| Long main-thread tasks | None above 50 ms | TBT 50 ms mobile, 0 ms desktop | Keep |
| Array-bar items | ≤ 64 in DOM/SVG | Not measured per topic | Keep |
| Memory | Stable over 20 topics | NOT RUN | Keep; measure in S1 |

## Audit tooling added under `docs/audit/`

| File | Purpose | Command |
|---|---|---|
| `docs/audit/extract-catalog.test.tsx` | Draws every topic and records its controls, inputs and pictures | `npx vitest run --config docs/audit/vitest.audit.config.ts` |
| `docs/audit/vitest.audit.config.ts` | Vitest config for that tool only; the site's own tests do not see it | |
| `docs/audit/raw-catalog.json` | Output of the tool | |
| `docs/audit/build-inventory.mjs` | Builds `docs/TOPIC_INVENTORY.json` from the raw catalog and the auditor's classification | `node docs/audit/build-inventory.mjs` |

Raw Lighthouse JSON reports were written to the session's temporary folder and are not kept in the repository.

## After S1 (2026-12-15, branch `motion-program`)

Measured with `npm run check:size` (gzip level 9, sizes in KB of 1,024 bytes).

| Measure | Before (`912c1f3`) | After S1 | Budget now enforced |
|---|---|---|---|
| JavaScript before anything shows | 819.8 (one file) | 141.0 (entry + 3 preloaded files) | 170 |
| CSS | 13.0 | 13.2 | 20 |
| Largest file fetched on demand | none | 42.3 (public-key pack) | 48 each |
| Files fetched on demand | 0 | 40 | |
| All JavaScript together | 819.8 | 875.8 | |
| Tests | 1,631 pass | 1,671 pass | |

- Opening one topic fetches its pack and the shared pieces it needs: for AES, 4 extra files.
- R6's 40 KB target per topic chunk is met by 39 of 40 files; the public-key pack is 42.3 KB.
- Evidence that pages are unchanged: `docs/audit/extract-catalog.test.tsx` redraws all 149 pages and its
  output `docs/audit/raw-catalog.json` is byte-identical to the S0 copy (`git diff` shows no change).
- Browser, built site on localhost:4173: all 149 topic addresses opened in turn, each showed its player, no
  errors; no console errors on home, a topic, or while cycling the motion button; no sideways scroll at 375 px.
- **NOT RUN after S1:** Lighthouse, INP, memory, other browsers, a failed-fetch test in a real browser.
- Background download (ADR-005): 4 JavaScript files 2 s after opening the home page, all 44 within about 30 s, no console errors.

## After S2 (2026-12-15)

- `npm run check:size`: first-load JavaScript 141.3 KB (budget 170), CSS 13.8 KB (budget 20), largest on-demand file 42.3 KB.
- Tests: 1,671 pass. Layout shift on the home page with the entrances: 0.0014 (budget 0.05), measured in the preview pane.
- Reduced and Off checked by computed style: reduced gives `fade-in` at 160 ms, off gives no animation and nothing hidden.
- NOT RUN: Lighthouse, full-speed visual check, other browsers.
