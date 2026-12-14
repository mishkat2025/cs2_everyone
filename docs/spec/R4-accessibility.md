# R4 — Accessibility specification

Target WCAG 2.2 AA.

- **Controls:** a labeled button group (Play/Pause, Previous, Next, Reset, Speed). Minimum target size 44 px.
  Visible focus ring on every control.
- **Keyboard (active when focus is inside a simulation):** `Space` play/pause, `←` / `→` step back and forward,
  `Home` reset, `-` / `+` speed. Prevent default only inside the simulation region so page scrolling and the
  global `Ctrl+K` search are unaffected.
- **Screen readers:** the visualization is a labeled region. Provide a text alternative: the current step's
  `a11y` sentence, and a step log or table that can be expanded. A polite live region announces the current step
  when the user steps or pauses. During continuous playback, do not announce every step (announce on pause,
  completion, and errors).
- **State is never color-only:** compared, swapped, sorted, visited and error states also differ by shape,
  pattern, label or icon. Text contrast 4.5:1; non-text contrast 3:1.
- **Motion Off equivalence:** all information shown by animation is available through the step explanation and
  the step controls.
- **Touch:** no essential function depends on hover.
