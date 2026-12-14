# Design tokens observed (S0)

Observed on 2026-12-12 at commit `912c1f3`. Nothing here was changed. Sources are cited as file and line.

## Where tokens live

Colour, font and radius tokens **are centralized** in one stylesheet, `src/index.css` (269 lines, the only CSS
file in the repository). They are CSS custom properties, exposed to Tailwind 4 through `@theme inline`
(`src/index.css:104-153`), so components use classes such as `bg-surface`, `text-ink-2`, `border-line`.

Type scale, spacing and breakpoints are **not** custom tokens: components use Tailwind's default scale directly
in class names. Motion timings are **not** tokens: they are literals spread across components (see "Motion").

No colour literals were found in component files (`grep` for hex and `rgb()` in `src/**/*.tsx` returns only the
computed pixel colours of the steganography picture). Two overlay classes use Tailwind's `black`: `bg-black/50`
(`src/components/Sidebar.tsx`) and `bg-black/55` (`src/components/SearchPalette.tsx:63`).

## Colour

Dark is the default (`:root`, `src/index.css:19-47`); light is `:root[data-theme='light']`
(`src/index.css:49-77`). The theme is set before first paint by an inline script in `index.html:12-22`
(saved choice in `localStorage['theme']`, else the device preference, else dark).

| Token | Dark | Light | Role |
|---|---|---|---|
| `--page` | `#0b0b10` | `#f6f6f9` | Page background |
| `--surface` | `#121218` | `#ffffff` | Cards, sidebar |
| `--sunken` | `#08080c` | `#f1f1f6` | Inputs, picture board |
| `--raised` | `#1a1a23` | `#ffffff` | Buttons, hover |
| `--ink` | `#f4f4f8` | `#0e0e14` | Main text |
| `--ink-2` | `#b9b9c8` | `#3d3d4b` | Secondary text |
| `--muted` | `#85859b` | `#6b6b7c` | Hints, captions |
| `--line` | `#23232e` | `#e3e3eb` | Borders |
| `--line-strong` | `#3a3a4a` | `#c6c6d3` | Control borders |
| `--accent` | `#6c5ce7` | `#5b4bea` | Current page, primary button, focus |
| `--accent-ink` | `#a8a2ff` | `#4a3ad6` | Accent as text, focus ring |
| `--on-accent` | `#ffffff` | `#ffffff` | Text on accent |
| `--on-signal` | `#0b0b10` | `#0b0b10` | Text on a signal fill |
| `--header` / `--on-header` | `#0b0b10` / `#f4f4f8` | `#f6f6f9` / `#0e0e14` | Top bar |
| `--plain` | `#4da3ff` | `#3b8cff` | Plaintext (blue) |
| `--cipher` | `#ff8a4c` | `#ff8336` | Ciphertext (orange) |
| `--key` | `#3dd68c` | `#25c07a` | Key (green) |
| `--danger` | `#ff5d73` | `#f4516a` | Errors |
| `--compare` | `#ffc53d` | `#f7b500` | Being compared |
| `--swap` | `#ff5d73` | `#f4516a` | Swapped or moved |
| `--done` | `#3dd68c` | `#25c07a` | Finished |
| `--bar` | `#3d3d4d` | `#cdcdd8` | Idle bar |
| `--violet` | `#c77dff` | `#b667f1` | Spare hue |
| `--cyan` | `#3ccbda` | `#1fb6c9` | Spare hue |
| `--grid` | `rgb(244 244 248 / 0.04)` | `rgb(14 14 20 / 0.05)` | Board grid lines |

**Category colours** (`src/index.css:83-101`): each area maps to a signal colour, applied through `data-area`.

| Area | Token | Resolves to |
|---|---|---|
| Cryptography | `--area-crypto` | `--plain` (blue) |
| Security | `--area-security` | `--swap` (red) |
| Data structures | `--area-structures` | `--key` (green) |
| Algorithms | `--area-algorithms` | `--cipher` (orange) |
| No area (home) | `--area` | `--accent` |

**Derived tints** (`src/index.css:120`, `132-137`): `accent-soft`, `plain-soft`, `cipher-soft`, `key-soft`,
`violet-soft`, `cyan-soft` are `color-mix(in srgb, <colour> 20%, var(--surface))`; `danger-soft` uses 18%.

**Code syntax colours** (`src/index.css:230-260`): `.tok-keyword` violet, `.tok-type` plain, `.tok-number`
cipher, `.tok-string` key, `.tok-comment` muted italic, `.tok-fn` accent-ink. Light theme overrides four of them
with literals: `#8a35c9`, `#1c62d1`, `#c2500a`, `#0f7d4d`.

## Typography

| Token | Value | Source |
|---|---|---|
| `--font-sans` | `'Atkinson Hyperlegible Next Variable', system-ui, -apple-system, 'Segoe UI', sans-serif` | `src/index.css:143` |
| `--font-mono` | `'Atkinson Hyperlegible Mono Variable', ui-monospace, 'Cascadia Code', Consolas, monospace` | `src/index.css:144` |

Fonts are self-hosted through `@fontsource-variable` (imported in `src/main.tsx:4-6`): six `woff2` files in the
build, two of them loaded on the homepage. Body size is `1rem` (`src/index.css:164`). Ligatures are off in code
(`src/index.css:176-181`). Headings use `text-wrap: balance`.

Type scale in use (Tailwind defaults; count of occurrences across non-test `.tsx` files):

| Class | Uses | Typical role |
|---|---|---|
| `text-xs` | 101 | Small labels inside pictures |
| `text-sm` | 808 | Controls, hints, labels |
| `text-base` | 311 | Body, step note, card titles |
| `text-lg` | 48 | Page summary, group headings |
| `text-xl` | 24 | Hero paragraph, large chips |
| `text-2xl` | 10 | Counters |
| `text-3xl` / `4xl` | 2 / 3 | Section and page titles |
| `text-5xl` / `6xl` / `7xl` | 3 / 2 / 1 | Page title, hero |
| Arbitrary | 3 | `text-[0.95rem]` (sidebar links), `text-[0.8125rem]`, `text-[0.65em]` |

Weights: `font-medium` 134, `font-semibold` 332, `font-bold` 44, `font-extrabold` 9 (hero, area and page
titles), `font-normal` 13. `font-mono` appears 659 times.

## Radius

Overridden to near-square corners (`src/index.css:147-152`):

| Token | Value | Uses of the class |
|---|---|---|
| `--radius-sm` | `0.1875rem` (3 px) | `rounded-sm` 118 |
| `--radius-md` | `0.25rem` (4 px) | `rounded-md` 148 |
| `--radius-lg` | `0.375rem` (6 px) | `rounded-lg` 119 |
| `--radius-xl` | `0.5rem` (8 px) | `rounded-xl` 99 |
| `--radius-2xl` | `0.625rem` (10 px) | `rounded-2xl` 6 (cards, hero board) |
| `--radius-3xl` | `0.75rem` (12 px) | not seen |

## Spacing

Tailwind's default 4 px scale. Most used: `gap-2` (222), `gap-5` (151), `gap-1` (150), `gap-1.5` (142), `gap-3`
(141), `gap-4` (136), `p-4` (63), `px-3` (70), `px-4` (59), `py-2` (64). Recurring layout values:

| Where | Value | Source |
|---|---|---|
| Sidebar width | `18.5rem` (max `88vw` on phones) | `src/App.tsx:62`, `src/components/Sidebar.tsx` |
| Main padding | `px-4 py-8`, `sm:px-8`, `2xl:px-12` | `src/App.tsx:69` |
| Main max width | `116rem` | `src/App.tsx:69` |
| Card padding | `p-5`, `sm:p-6`; header `px-5 py-3` | `src/components/ui.tsx` (`Card`) |
| Control height | `h-9` (36 px) buttons and speed select; `h-10` (40 px) inputs; `h-8` (32 px) segmented and hero pause | `src/components/ui.tsx`, `src/components/PlayerControls.tsx` |
| Board grid | 24 px squares | `src/index.css:221-227` (`.stage-grid`) |
| Scroll padding | `4.5rem` | `src/index.css:156` |
| Focus ring | `2px solid var(--accent-ink)`, offset 2 px | `src/index.css:190-193` |

## Breakpoints

Tailwind defaults, with usage counts: `sm:` 640 px (98), `md:` 768 px (24), `lg:` 1024 px (96), `xl:` 1280 px
(94), `2xl:` 1536 px (68). Arbitrary: `min-[1800px]:` (7), `min-[1850px]:` (2).

- Sidebar becomes a fixed column at `lg` (below it, it slides in over the page).
- The code panel sits beside the picture from `2xl`; below that it drops underneath (`SimLayout`,
  `src/components/ui.tsx`).

## Motion (observed, not yet tokens)

| What | Value | Where |
|---|---|---|
| CSS transitions | `transition-colors` 202, `transition` 145, `transition-all` 3, `transition-transform` 1, `transition-opacity` 1 | components |
| CSS durations | `duration-200` (182), `duration-300` (5); Tailwind default 150 ms elsewhere; inputs `0.15s` | components, `src/index.css:203` |
| Motion library | `motion/react` imported by 26 files; `layout` animation in 16 places, `layoutId` in 5, `AnimatePresence` 3 | pictures |
| Motion timings | `GLIDE` = 0.35 s, 0.4 s or 0.45 s `easeInOut`, defined six times in five packs; springs `stiffness 380 / damping 32` (5), `320 / 32` (2), `380 / 34`, `260 / 28`, `260 / 30`; plain durations 0.2 s, 0.25 s, 0.3 s, 0.45 s | `src/packs/{balanced,range,greedy}/…`, others |
| Player tick | `1000 / speed` ms, speeds 0.5×, 1×, 2×, 4×, 8× | `src/hooks/usePlayer.ts:25`, `src/components/PlayerControls.tsx:5` |
| Hero loop | 520 ms per step, 2,600 ms hold at the end | `src/components/HomePage.tsx:73-84` |
| Reduced motion | `MotionConfig reducedMotion="user"` plus a CSS rule that cuts all animation and transition durations to 0.01 ms | `src/main.tsx:13`, `src/index.css:262-269` |

For S1: R3's tokens (`duration-fast` 160 ms, `duration-base` 220 ms …) do not match today's values (150 ms and
200 ms CSS, 350–450 ms glides). "Reproducing current values exactly" and "adopt R3" pull in different
directions; this needs an owner decision (see `STATE.md`).
