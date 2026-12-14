# R3 — Motion tokens and rules

| Token | Value | Use |
|---|---|---|
| `duration-instant` | 100 ms | Button press feedback |
| `duration-fast` | 160 ms | Hover, border and color transitions |
| `duration-base` | 220 ms | Sidebar indicator, card transitions, expand/collapse |
| `duration-slow` | 320 ms | Section reveals, panel changes |
| `duration-enter` | 500 ms (max 700 ms) | Hero entrance |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Most transitions |
| `ease-enter` | `cubic-bezier(0.05, 0.7, 0.1, 1)` | Elements appearing |
| `ease-exit` | `cubic-bezier(0.3, 0, 0.8, 0.15)` | Elements leaving |
| `distance-card` / `distance-section` | 8 px / 16 px | Entrance travel |
| `stagger` | 30 ms per item, total capped at 400 ms | Lists and chart bars |
| Simulation step transition | `min(0.6 × stepInterval, 400 ms)` | Tied to playback speed |

These are starting values; adjust after review, but only in the token file.

## Rules

- Animate only `transform` and `opacity`. Do not animate layout properties.
- Every motion is tied to a purpose: relationship, state change, feedback, continuity or comprehension.
- Three preferences: **Full**, **Reduced** (short fades, no travel), **Off** (final states shown instantly, step
  controls still work). Default follows `prefers-reduced-motion`.
- No content flashes more than three times per second (WCAG 2.3.1).
- Anything that moves automatically for more than five seconds needs a visible pause control (WCAG 2.2.2).
- Nothing animates off-screen or in a hidden tab (`IntersectionObserver` and `visibilitychange`).
