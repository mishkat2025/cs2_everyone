# Hardening (S10)

Session S10 of the motion program, 2026-12-21, on branch `motion-program`. Each audit below gives what was run,
the measured numbers, pass or fail, and what was fixed. Decisions are in ADR-015 (`docs/DECISIONS.md`).

## How the browser checks were run

- **Built site:** `npx vite build`, served by `npm run preview` (`.claude/launch.json`, `cs2-preview`; it came up
  on port 4174 because 4173 was taken). Rebuilt after every fix before checking again.
- **In-app browser:** used for the first pass over all 153 routes (names, labels, headings, ids, overflow, Next
  and reset, console errors) and for keyboard checks with real key presses. Its pane was hidden for the whole
  session (no window showed this session), so the page rendered **no frames**: no paint or LCP entries, no
  `requestAnimationFrame`, and IntersectionObserver never fired, so previews never started. Frame-dependent
  measurements could not be made there.
- **Headless Microsoft Edge** (already installed; driven from Node over the DevTools protocol with a small
  script, no package added; ADR-015 item 1) for everything that needs frames: LCP, CLS, long tasks, previews,
  memory, phone sizes, screenshots and the comparison with the live site. Same engine family as the in-app
  browser (Chromium).
- **Phone profile** where stated: 412×823 at 2×, touch, CPU slowed 4×, network 1.6 Mbit/s down, 150 ms latency,
  cache off.

## 1. Regression suite

| Check | Command | Result |
|---|---|---|
| Types | `npx tsc --noEmit` | exit 0, before and after the fixes |
| Unit tests | `npm test` | 94 files, **4,157 passed**, 0 failed (start of session and end, see section 10) |
| Build | `npm run build` | passes |
| Size | `npm run check:size` | first load **145.2 KB of 170 KB** gz at the start, **145.3 KB** after the fixes; CSS 14.2 of 20 KB; 105 on-demand files, largest 34.8 KB of 48 KB; "Within budget." |
| All pages | in-app browser, 153 routes (149 topics, 4 areas) | 0 console errors or warnings; all 149 players step to 1, the step list marks row 1, Back to the start returns to step 0 |
| All pages again, after the fixes | headless Edge, 1280×900 | 153 routes, 149 players step to 1 (step list marks row 1) and reset to 0, **0 problems**: no console errors or warnings, no sideways scroll |
| Lint | none | **NOT RUN**: no linter exists (owner decision, ADR-004) |

## 2. Accessibility (R4, WCAG 2.2 AA)

### Names, labels, headings, ids (all 153 routes, in-app browser, script in the page)

| Check | Result |
|---|---|
| Buttons, links, summaries without a name | 0 on every route |
| Inputs, selects, text areas without a label | 0 on every route |
| Exactly one `h1` | every route |
| Heading levels skipped in `main` | 0 on the 149 topic pages and the home page. **Fail, fixed:** the 4 area pages went h1 → h3 (pre-existing, also on the live site) |
| Duplicate ids | 0 |
| Images without `alt` | 0 |

### Keyboard (real key presses in the in-app browser)

| Check | Result |
|---|---|
| Search box: opens from the search button and Ctrl K (Ctrl K checked by a dispatched key: the pane takes the real one), focus in the text box, arrows move the pick, Enter opens, Escape closes | pass |
| Search box: focus stays inside while open | **Fail, fixed.** Tab moved focus to the page behind the open box (`aria-modal` dialog), after which Escape no longer closed it; closing left focus on the page body. Pre-existing since the original. Now Tab stays in the text box, closing gives focus back to what had it (checked: back on "Find a topic"), and the text box is a combobox whose `aria-activedescendant` names the picked result (checked: moves with the arrow keys) |
| Player keys away from the controls: ← → step, Space plays and pauses | pass (Dijkstra) |
| Player keys with focus on a playback button | **Fail, fixed.** ← and → did nothing (the page-wide handler skips buttons), against R4. The controls now handle the arrows for their own player (checked on Dijkstra: 3 × → and 1 × ← from the Next button gave step 2; Home gave step 0) |
| `+` and `-` change the speed | pass by dispatched key (speed 1 → 2); the test tool sends a blank key for `+` and `-`, so not checked with a real press |
| Visible focus | pass: `:focus-visible` draws a 2 px outline in `--accent-ink`, at least 6.5:1 against every background (table below) |
| Sidebar | links in a labelled `nav` ("Topics"), reached by Tab; the current topic is marked |

### Motion Off and reduced motion

| Check | Result |
|---|---|
| `<html data-motion>` cycles full → reduced → off from the top-bar button | pass |
| Motion Off, home page scrolled through: animations still running | 0 that move. Left: 41 opacity transitions of 0.01 ms (stalled only because the hidden pane drew no frames) and 6 colour fades of 160 ms (colour, not movement; allowed by the "Interface motion" rules in `src/index.css`) |
| Previews with reduced or off | do not play (`TopicPreview.tsx`: plays only when motion is full) |
| Step list with Motion Off (bubble sort, headless) | opens, 78 rows, Next moves it, clicking row 10 makes it current; 0 running animations |

### Contrast, computed from the theme tokens in `src/index.css` (WCAG relative luminance)

`--color-accent-soft` is `color-mix(in srgb, accent 20%, surface)`: #242141 dark, #dedbfb light.

| Pair | Dark | Light | Needs |
|---|---|---|---|
| "Simplified for learning" body: ink-2 on sunken | 10.32 | 9.48 | 4.5 |
| "Simplified for learning" label: ink on sunken | 18.22 | 17.09 | 4.5 |
| Simplified note bar: compare on sunken (decorative, the label carries the meaning) | 12.67 | **1.61** | 3 if it were needed |
| Step list summary and rows: ink-2 on surface | 9.63 | 10.67 | 4.5 |
| Step row on hover: ink-2 on sunken | 10.32 | 9.48 | 4.5 |
| Step number: muted on surface | 5.18 | 5.22 | 4.5 |
| Step number on hover: muted on sunken | 5.55 | 4.64 | 4.5 |
| Current step text: ink on accent-soft | 13.98 | 14.32 | 4.5 |
| Current step number: muted on accent-soft (before) | **4.26** | **3.89** | 4.5 |
| Current step number: ink-2 on accent-soft (after the fix) | 7.92 | 7.94 | 4.5 |
| Current step bar: accent on surface | 3.84 | 5.77 | 3 |
| Focus ring: accent-ink on page / surface / sunken | 8.67 / 8.24 / 8.83 | 6.79 / 7.32 / 6.51 | 3 |
| Muted text on page | 5.45 | 4.84 | 4.5 |

**Fail, fixed:** the current step's number. **Left:** the light theme's yellow bar beside the simplified note is
1.61:1, but it is decoration; the bold "Simplified for learning." label says what the note is, so 1.4.11 does not
require it.

### `aria-current` in the step lists

Pass. After Next the row for step 1 has `aria-current="step"` and a hidden "Current step." prefix, on all 149
pages. At step 0 no row is marked: the list starts at step 1 and step 0 is the starting picture, before any step.

### Touch targets at phone size (154 routes × portrait and landscape, headless, touch)

| Control | Size on a touch phone | Result |
|---|---|---|
| Player buttons, speed buttons, step-list rows, "All N steps as text" (this program's) | 44 px or more | pass on every page |
| Top bar: menu, search, motion, theme | 42 × 36 | **Fail against R4's 44 px, fixed:** 44 × 44 on touch screens, unchanged with a mouse |
| Home page quick sort's pause button | 32 × 32 | **Fixed:** 44 × 44 on touch screens |
| Pre-existing page controls: text and number boxes (40 px tall), example and mode buttons (32 to 34 px), code-language tabs (43 px), "Copy the code" (28 px), bit buttons (36 px) | 28 to 43 px | **Left.** All meet WCAG 2.2 AA 2.5.8 (24 px); checkboxes on Shamir and LFSR sit inside 36 to 40 px labels. R4's 44 px is for the simulation controls, which pass. Raising every page's own controls would touch dozens of existing pages: listed for the owner |

### Screen reader

**NOT RUN.** No screen reader is available to this session. Names, roles, live regions and `aria-current` were
checked in the markup only.

## 3. Performance (R6)

### First-load size

`npm run check:size`: 145.2 KB of 170 KB gz first load; largest on-demand file 34.8 KB of 48 KB. Pass.

### Home page

| Measure | Desktop 1280×900, no slowdown | Phone profile | Budget |
|---|---|---|---|
| First contentful paint | 508 ms | 836 to 1,672 ms | — |
| LCP | 1,244 ms | 1,144 to 2,068 ms (three runs) | 2,500 ms: pass |
| CLS on load | 0 | 0 to 0.0001 | 0.05: pass |
| CLS after scrolling through every area | 0 | **0.037 to 0.055 before; 0.006 after the fix** | 0.05 |
| Long tasks on start-up | one of 69 ms | 74 to 338 ms (CPU slowed 4×) | none above 50 ms: **fail, left** |
| Long tasks while scrolling all areas | none | one of 52 to 53 ms | |

The scrolling CLS came from the home page's live quick sort: its step notes take two to four lines in turn on
narrow screens and each change moved everything below. **Fixed** by giving the note room for its longest line
count below the wide layout. The start-up long task is the main file (138.7 KB gz) being parsed and run; it is
the same file that S1 cut from 820 KiB, and it is left for the owner (section 9).

### Heavy topic pages (phone profile, opened cold)

| Topic | LCP | CLS before → after the fix | Long tasks on load | Long tasks while playing 4 s |
|---|---|---|---|---|
| AES | 2,084 ms | 0.0725 → 0.0008 | 80, 90 | none |
| SHA-256 | 2,184 ms | 0.0717 → — | 76, 98 | none |
| RSA | 2,064 ms | 0.0717 → — | 70, 84, 155 | none |
| Sudoku | 1,420 ms | 0.0717 → 0 | 68, 99, 62 | none |
| Maze generation | 1,412 ms | 0.0721 → — | 76, 89 | none |
| Closest pair | 1,436 ms | 0.0718 → — | 75, 97 | none |
| Red-black tree | 1,412 ms | 0.0719 → — | 81, 84 | none |
| Floyd-Warshall | 2,076 ms | 0.0728 → — | 77, 90 | none |
| Dijkstra, stack (after only) | — | → 0.0014, 0.0003 | — | — |

"—" after the arrow: not re-measured; the cause was shared by every topic page. The CLS came from this program's
on-demand loading (S1): the loading placeholder was 70% of the screen tall, so on a phone the Previous and Next
links under it showed and were pushed away when the page arrived (0.081 per shift; the live site, which loads
everything at once, measured 0 on the same pages). **Fixed** by making the placeholder a screen tall. What is
left (0.0003 to 0.0014) is the web font arriving, the same on the live site.

### Previews

| Check | Result | Budget |
|---|---|---|
| Most previews with a frame timer pending at once, scrolling the whole home page as a touch phone (counted by wrapping `setTimeout` for the previews' 320 ms and 1,400 ms timers) | **4** (reached at almost every scroll position, never above) | 4: pass |
| Pointing at 9 rows in turn with a mouse | 1 at a time | pass |
| Unit tests of the rule | `src/previews/previews.test.tsx` (`takeTurn`, `endTurn`, `whenFree`) pass | |

### INP

**NOT RUN.** It needs real interactions measured over a visit; the headless runs clicked through script calls,
which do not produce Event Timing entries in a meaningful way.

## 4. Memory and cleanup

Headless Edge, desktop size. Before the site's own code ran, `setInterval`, `setTimeout`, `requestAnimationFrame`,
`addEventListener` (window, document, media queries), and the three observers were wrapped to count what is live.
Each round opens 25 topics spread over all four areas, presses Play on each, leaves while the last one is still
playing, and goes home; the heap is read after a forced garbage collection.

| After | Intervals | Timeouts | Animation frames | Live observers | Window/document listeners | Heap |
|---|---|---|---|---|---|---|
| Home, start | 0 | 2 | 1 | 1 | same set | 9.7 MB |
| Round 1 | 0 | 2 | 1 | 1 | same set | 13.0 MB |
| Round 5 | 0 | 2 | 1 | 1 | same set | 15.0 MB |
| Round 10 | 0 | 2 | 1 | 1 | same set | 15.4 MB |
| Round 12 | 0 | 2 | 1 | 1 | same set | 15.5 MB |

- **Timers and listeners do not accumulate:** the counts are identical after every round (300 topic visits).
- **A playing simulation stops its timer when its page is left:** just before leaving, the last topic was playing
  with 1 interval; on the home page the count is 0.
- **Heap:** grows over the first rounds as page code is compiled and warmed, then levels off (15.4 → 15.5 MB over
  the last three rounds). An idle home page stays flat (9.5 → 10.1 MB over 90 s) while the remaining topic files
  are fetched in the background. Pass ("stable after navigating through 20 topics").
- Noted, not a leak: the home page holds about 149 `wheel`, `touchmove` and `visibilitychange` listeners on
  `window` and `document`, one set per preview, removed after the first scroll and stable across rounds.
- `performance.memory` exists in this engine and is what the heap figures use.

## 5. Phone portrait and landscape

Headless, touch, all 154 routes (home, 4 areas, 149 topics) at 375×812 and at 812×375:

| Check | Portrait | Landscape |
|---|---|---|
| Sideways scroll | 0 routes | 0 routes |
| Console errors or warnings | 0 | 0 |
| Controls under 44 px | see the touch-target table in section 2 | same |

At desktop width the Hill cipher page scrolled sideways by 172 px (the row of determinants 0 to 25 stretched its
column; pre-existing, also on the live site). **Fixed;** 0 after.

## 6. Links and routes against the S0 sitemap

| Check | Result |
|---|---|
| `src/catalog.ts` against `docs/audit/raw-catalog.json` (Node script) | 149 = 149 topics, same ids in the same order, **0 differences** in name, summary, group or area, no extra topics |
| Every topic route resolves | 149 of 149 open their own page with the right `h1` (in-app sweep and headless sweep) |
| Area pages | `#crypto`, `#security`, `#structures`, `#algorithms` open with their topics; heading order fixed (section 2) |
| Unknown addresses: `#no-such-topic`, `#`, `#/additive`, `#ADDITIVE` | each shows the home page with the home title; no error |

## 7. Visual comparison of unchanged areas

Headless Edge at 1280×900, reduced motion, the live site (the pre-program build of `912c1f3`) against the local
build, on the home page, `#crypto`, `#additive`, `#aes`, `#sql-injection`, `#stack`, `#binary-search-tree`,
`#bubble-sort`, `#dijkstra`, `#knapsack`. Screenshots looked at in pairs (home, bubble sort) and the visible text
of `main` compared line by line on all ten.

- **Text missing from the local build: none on any of the ten pages.**
- **Intended differences:** preview pictures on the home and area pages; "Simplified for learning" notes (AES,
  SQL injection); "All N steps as text" on every topic; the S8 complexity figures (Dijkstra, knapsack); the
  motion button in the top bar.
- **Unintended difference, fixed:** at 1280 px with motion set to reduced or off, the motion button's words
  squeezed the area tabs, so "Algorithms" was cut off and a scrollbar pushed the whole page 5 px down. The words
  now show from 1,536 px; the tabs fit at 1,280, 1,440, 1,536 and 1,920 px, as on the live site. Between 1,024
  and 1,279 px both sites already scroll the tabs; the motion icon adds 50 px to that.
- Not compared pixel by pixel: no image-diff tool without adding a dependency.

## 8. Other browsers

**NOT RUN** for Firefox and Safari: neither is available to this session (Windows, no Firefox install, no Safari
build). Every check here ran in Chromium engines only (the in-app browser and headless Microsoft Edge). Chrome is
also installed but is the same engine, so it would add nothing.

## 9. Open after S10 (for the owner, not fixed here)

1. **Start-up long task:** one task of 69 ms on a desktop and up to 338 ms on the phone profile while the main
   file is parsed and run (R6: none above 50 ms). Splitting the main file further (sidebar, search, home page)
   is a structural change beyond hardening.
2. **Pre-existing controls under 44 px on touch screens** (text boxes 40 px, example buttons 32 to 34 px, code
   tabs 43 px, copy button 28 px). They meet WCAG 2.2 AA (24 px).
3. **Light theme yellow bar** beside the simplified note is 1.61:1 (decorative).
4. **NOT RUN:** a screen reader, INP, other browsers, a real phone.

## 10. Fixes made (one commit each)

| Commit | Fix | Found by |
|---|---|---|
| `f61b0a9` | Current step's number in the step list: muted → ink-2 (4.26 / 3.89 → 7.92 / 7.94 :1) | contrast |
| `d514892` | Hill cipher page no longer 172 px wider than the window | overflow |
| `bf7a5c7` | Area pages' group headings h3 → h2 (look the same) | heading order |
| `55fab93` | Search box keeps focus inside, gives it back on close, combobox semantics | keyboard |
| `3331ce7` | Arrow keys step from the playback buttons, for their own player | keyboard (R4) |
| `bf07c70` | Home page quick sort note keeps its height below the wide layout (CLS 0.055 → 0.006) | CLS |
| `4d8df28` | Home page pause button 44 px on touch screens | touch targets |
| `f56ec86` | Top-bar buttons 44 px on touch screens | touch targets |
| `b29e30d` | Motion button's words only from 1,536 px | visual comparison |
| `945aec9` | Topic loading placeholder a screen tall (CLS ≈ 0.072 → ≤ 0.0014) | CLS |

None changes what a simulation does or teaches.

**End of session, after all fixes:** `npx tsc --noEmit` exit 0; `npm test` 94 files, 4,157 passed; `npm run
check:size` first load 145.3 KB of 170 KB, CSS 14.3 of 20 KB, largest on-demand file 34.8 KB, "Within budget.";
headless sweep of all 153 routes with 0 problems.
