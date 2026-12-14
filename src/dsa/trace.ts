// Wraps an array algorithm's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// the algorithm's own `run` stays the only place where its steps are made.

import type { Trace, TraceStep } from '../engine/trace';
import type { Algorithm, ArrayStep } from './types';

export type ArrayEvent =
  | { type: 'compare'; positions: number[] }
  | { type: 'move'; positions: number[] }
  | { type: 'found'; position: number }
  | { type: 'note' };

export type ArrayTrace = Trace<{ values: number[]; target?: number }, ArrayStep, ArrayEvent>;

/** What the page shows before the first step: the untouched input. */
export function initialStep(values: number[], steps: ArrayStep[]): ArrayStep {
  return {
    array: values,
    ids: values.map((_, i) => i),
    compare: [],
    moved: [],
    sorted: [],
    stack: [],
    pointers: {},
    note: '',
    line: -1,
    comparisons: 0,
    moves: 0,
    // Extra rows keep their place from the start, so nothing below them jumps when play is pressed.
    aux: steps[0]?.aux?.map((row) => ({ ...row, cells: row.cells.map((cell) => ({ ...cell, state: 'idle' as const })) })),
  };
}

// Checked against the counters for bubble sort only (pilots.test.ts). Check it again before another array
// topic is added to the pilots.
const eventOf = (step: ArrayStep): ArrayEvent =>
  step.found !== undefined
    ? { type: 'found', position: step.found }
    : step.moved.length > 0
      ? { type: 'move', positions: step.moved }
      : step.compare.length > 0
        ? { type: 'compare', positions: step.compare }
        : { type: 'note' };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function arrayTrace(algorithm: Algorithm, values: number[], steps: ArrayStep[], target?: number): ArrayTrace {
  const sorts = algorithm.sorts ?? algorithm.group === 'Sorting';
  const traceSteps = steps.map((step, i): TraceStep<ArrayStep, ArrayEvent> => {
    const event = eventOf(step);
    return {
      index: i + 1,
      event,
      change: step,
      counters: { comparisons: step.comparisons, moves: step.moves },
      explain: { what: step.note },
      // After a move the picture has changed, so say what the array now holds.
      a11y: event.type === 'move' ? `${step.note} The array is now ${step.array.join(', ')}.` : step.note,
    };
  });
  const last = steps[steps.length - 1];
  return {
    id: algorithm.id,
    version: 1,
    input: { values, target },
    initial: initialStep(values, steps),
    steps: traceSteps,
    result: {
      summary: !last
        ? 'There is nothing to do.'
        : sorts
          ? `Sorted: ${last.array.join(', ')}. It took ${count(last.comparisons, 'comparison', 'comparisons')} and ${count(last.moves, 'swap or move', 'swaps and moves')}.`
          : `${last.note} It took ${count(last.comparisons, 'comparison', 'comparisons')}.`,
      stats: { comparisons: last?.comparisons ?? 0, moves: last?.moves ?? 0 },
    },
  };
}
