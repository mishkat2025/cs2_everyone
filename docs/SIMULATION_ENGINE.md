# The simulation engine

How a simulation on this site is put together, and how to add one. One page.

## The parts

Data flows one way: **input → generator → steps → player → picture and explanation.**

| Part | File | What it does |
|---|---|---|
| Generator | each topic's own `run` function | Pure code. Takes the input, returns every step as data. Never touches the page. |
| Player | `src/engine/player.ts` | Holds the step number and the play timer. Knows nothing about React. |
| Hook | `src/hooks/usePlayer.ts` | Gives a page its own player: `usePlayer(steps.length, steps)`. |
| Controls | `src/components/PlayerControls.tsx` | Start, previous, play/pause, next, end, slider, speed. |
| Explanation | `StepNote` in `src/components/ui.tsx` | The sentence for the current step. Read out by screen readers, but not during autoplay. |
| Trace | `src/engine/trace.ts` | The common shape of steps (R1). Adapters wrap a topic's steps in it. |
| Text version | `src/components/StepLog.tsx` | Every step as a sentence, in a list that opens on request. |

**The step number is the only source of truth.** `player.step` counts completed steps: 0 is the start,
`player.total` is the end. The picture for step *n* is `steps[n - 1]`. Never keep a second copy of "where we
are", and never start a timer in a page.

## Add a topic

1. **Write the generator.** A pure function that returns an array of steps. Each step is a full snapshot of
   what to draw, plus a plain sentence (`note`) and any running counts. Counts are worked out here, never in
   the page. No randomness inside: take random input from the page.
2. **Test it first.** Check the final answer against an independent calculation (the oracles in
   `docs/spec/R8-oracles.md`), and check the property that must hold after every step.
3. **Draw it.** In the page: `const player = usePlayer(steps.length, steps); usePlayerKeys(player);` then
   render `<PlayerControls player={player} />`, a picture that is a pure function of
   `steps[player.step - 1]`, and `<StepNote>` with the step's sentence. Wrap them in an element with
   `role="region"` and an `aria-label`.
4. **Add the trace adapter** (about 30 lines, see `src/dsa/trace.ts`): map each step to
   `{ index, event, change, counters, explain, a11y }` and give the trace a `result`. Do not recompute
   anything. Then render `<StepLog trace={trace} player={player} />`.
5. **Add it to the contract test** in `src/engine/pilots.test.ts` (one line in the `traces` table).

## Keys

Anywhere on the page: `Space` play or pause, `←` `→` step, `-` `+` speed. With the focus on a control:
`Home` goes back to the start. Keys are ignored while typing in a box.

## Rules the tests hold the player to

`src/engine/player.test.ts`: reset returns the start; *k* × next then *k* × previous returns the same state;
seeking to *n* equals *n* × next; speed changes timing only; rapid presses never skip or repeat a step and
there is never more than one timer; dispose leaves no timer or listener.

## Not built (and why)

- **Patches and checkpoints** (R1 rule 3): every topic's steps are small snapshots (the longest default run
  is a few hundred steps), so patches would add code without a benefit.
- **An `error` status:** pages already show input problems beside the input and render no player then.
- **Seeded "randomize":** random inputs are made by the page and typed into the input box, so any run can be
  repeated from the text in the box.
