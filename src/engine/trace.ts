// The common shape of a simulation's steps (docs/spec/R1-engine.md).
//
// Every simulation already produces its own list of steps. An adapter (dsa/trace.ts, ciphers/trace.ts,
// structures/trace.ts) wraps that list in this shape without changing it, so the shared parts of the site
// (the text version of the steps, the tests) can read any simulation the same way.

export interface TraceStep<State, Event> {
  /** 1 for the first step. Step 0 is the trace's `initial` state. */
  index: number;
  /** What happened, as data: for example { type: 'compare', i: 2, j: 3 }. */
  event: Event;
  /** The whole picture after this step. */
  change: State;
  /** Running totals, worked out when the trace is made and never in the page. */
  counters: Record<string, number>;
  explain: { what: string; why?: string; next?: string };
  /** One plain sentence that says what this step did, for people who cannot see the picture. */
  a11y: string;
  phase?: string;
}

export interface Trace<Input, State, Event> {
  /** The topic's id in the catalog. */
  id: string;
  version: 1;
  input: Input;
  /** The picture before anything has happened. */
  initial: State;
  steps: TraceStep<State, Event>[];
  result: { summary: string; stats: Record<string, number> };
}

/** The picture after `step` steps. Step 0 is the start. */
export const stateAt = <State>(trace: Trace<unknown, State, unknown>, step: number): State =>
  step <= 0 ? trace.initial : trace.steps[Math.min(step, trace.steps.length) - 1].change;

/** The topics that use the trace shape so far. More follow once the owner has approved these three. */
export const PILOTS = ['bubble-sort', 'additive', 'binary-search-tree'];
