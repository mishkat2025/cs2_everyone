# R6 — Performance budgets

Initial targets; recalibrate from the S0 baseline (`docs/BASELINE.md`), then treat as release gates.

| Metric | Target |
|---|---|
| Homepage JavaScript added by this program | ≤ 15 KB gzipped |
| Shared engine plus controls | ≤ 12 KB gzipped |
| Each simulation chunk (excluding shared engine) | ≤ 40 KB gzipped |
| Simulation modules on first load | None (lazy by topic or family) |
| Concurrent card previews | ≤ 4 |
| LCP / CLS / INP on a mid-range mobile profile | ≤ 2.5 s / ≤ 0.05 / ≤ 200 ms |
| Long main-thread tasks from rendering | None above 50 ms in normal use |
| Array-bar items | ≤ 64 in DOM/SVG; larger sizes use canvas |
| Memory | Stable after navigating through 20 topics (no growth trend) |
