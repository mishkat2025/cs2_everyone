# R1 — Simulation trace model and engine

```ts
interface Trace<Input, State, Event> {
  id: string;                    // topic id from the registry
  version: 1;
  input: Input;
  seed?: number;                 // for reproducible "randomize"
  initial: State;
  steps: Step<State, Event>[];
  result: { summary: string; stats: Record<string, number> };
}

interface Step<State, Event> {
  index: number;
  event: Event;                         // e.g. {type:'compare', i:2, j:3}
  change: Snapshot<State> | Patch;      // see storage rule below
  counters: Record<string, number>;     // derived in the generator, never in the UI
  explain: { what: string; why?: string; next?: string };
  a11y: string;                         // one plain sentence for screen readers
  phase?: string;                       // e.g. 'SubBytes', 'rotate-left'
  invariantsOk?: boolean;               // asserted in tests and in dev builds
}

type EngineStatus = 'idle' | 'ready' | 'playing' | 'paused' | 'done' | 'error';

interface Engine {
  load(trace: Trace<any, any, any>): void;
  play(): void; pause(): void;
  next(): void; prev(): void; seek(i: number): void;
  reset(): void; setSpeed(multiplier: number): void;
  subscribe(listener: (s: EngineState) => void): () => void;
  dispose(): void;
}
```

## Rules

1. The **step index is the single source of truth.** Playing is a timer that advances the index. The renderer is
   a pure function of the state at that index. Counters, progress, explanation and renderer cannot disagree
   because they all read the same step.
2. Generators are pure and deterministic. "Randomize" uses a seeded generator so a run can be reproduced and
   tested.
3. **Storage:** store snapshots for small states; for large states store reversible patches with a checkpoint
   snapshot every K steps (start with K = 50). Cap trace length (start at 20,000 steps) and show a clear message
   instead of hanging.
4. **Speed** changes timer interval and transition duration only; it never changes the trace.
5. Rapid clicking, play during seek, and reset during play must never skip or duplicate a step. Use a single
   scheduler.
6. Errors (invalid input, generator failure, renderer failure) move the engine to `error` with a readable
   message and a reset path. Never leave a permanent loading state.
7. `dispose()` stops timers, cancels animation frames, removes listeners and releases references.
