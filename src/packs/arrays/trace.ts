// Wraps the array pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// topic's own `run` stays the only place where its steps are made, and the picture of a step is the step
// itself, which is all the page reads to draw it. The sentences are the steps' own notes; where a note does not
// say where the current run is (Kadane) or what the finished table holds (prefix sums), one sentence is added,
// read straight from the step's own fields.
//
// The six topics drawn on the bars have their own adapter here rather than the shared one in dsa/trace.ts:
// their events are looks, sums and slides rather than swaps, and a search has no moves to count.

import { initialStep } from '../../dsa/trace';
import type { ArrayStep } from '../../dsa/types';
import type { Trace, TraceStep } from '../../engine/trace';
import type { KadaneStep, KadaneTrace } from './kadane';
import { show } from './parse';
import type { PrefixStep, PrefixTrace } from './prefixSums';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const span = (start: number, end: number) => (start === end ? `position ${start}` : `positions ${start} to ${end}`);

export type BarsTrace<E> = Trace<{ values: number[]; target?: number }, ArrayStep, E>;

/** The number in the box under the bars whose small label is `sub` ("sum", "best" ...), if the step has one. */
function boxValue(step: ArrayStep, sub: string): number | undefined {
  const cell = step.aux?.flatMap((row) => row.cells).find((box) => box.sub === sub);
  return typeof cell?.value === 'number' ? cell.value : undefined;
}

function barsTrace<E>(
  id: string,
  values: number[],
  steps: ArrayStep[],
  target: number | undefined,
  how: { event: (step: ArrayStep, i: number) => E; counters: (step: ArrayStep, i: number) => Record<string, number>; summary: string },
): BarsTrace<E> {
  const traceSteps = steps.map(
    (step, i): TraceStep<ArrayStep, E> => ({
      index: i + 1,
      event: how.event(step, i),
      change: step,
      counters: how.counters(step, i),
      explain: { what: step.note },
      a11y: step.note,
    }),
  );
  return {
    id,
    version: 1,
    input: { values, target },
    initial: initialStep(values, steps),
    steps: traceSteps,
    result: { summary: how.summary, stats: traceSteps[traceSteps.length - 1]?.counters ?? {} },
  };
}

// ---------------------------------------------------------------- Jump, interpolation, exponential, ternary search

export type SearchEvent =
  | { type: 'look'; positions: number[]; line: number }
  | { type: 'found'; position: number; line: number }
  | { type: 'note'; line: number };

/** A search on the bars: every step's looks, and the comparisons the search itself counted. */
export function searchTrace(id: string, values: number[], steps: ArrayStep[], target = 0): BarsTrace<SearchEvent> {
  const last = steps[steps.length - 1];
  const comparisons = last ? count(last.comparisons, 'comparison') : '';
  const summary = !last
    ? 'There is nothing to do.'
    : last.found !== undefined
      ? `Found ${target} at position ${last.found}. It took ${comparisons}.`
      : values.length === 0
        ? last.note
        : `${target} is not in the array. It took ${comparisons}.`;
  return barsTrace(id, values, steps, target, {
    event: (step) =>
      step.found !== undefined
        ? { type: 'found', position: step.found, line: step.line }
        : step.compare.length > 0
          ? { type: 'look', positions: step.compare, line: step.line }
          : { type: 'note', line: step.line },
    counters: (step) => ({ comparisons: step.comparisons }),
    summary,
  });
}

// ---------------------------------------------------------------- Two pointers

export type PairEvent =
  | { type: 'start'; left: number; right: number }
  | { type: 'sum'; left: number; right: number; sum: number; move: 'left' | 'right' }
  | { type: 'pair'; left: number; right: number; sum: number }
  | { type: 'none' };

export function twoPointersTrace(values: number[], steps: ArrayStep[], target = 0): BarsTrace<PairEvent> {
  // A pointer move shows on the first step whose pointers differ from the step before.
  let moves = 0;
  const pointerMoves = steps.map((step, i) => {
    const before = steps[i - 1]?.pointers;
    if (before && before.left !== undefined && step.pointers.left !== undefined) {
      if (before.left !== step.pointers.left) moves++;
      if (before.right !== step.pointers.right) moves++;
    }
    return moves;
  });
  const last = steps[steps.length - 1];
  const sums = last ? count(last.comparisons, 'sum') : '';
  let summary = last?.note ?? 'There is nothing to do.';
  if (last?.line === 3) {
    const { left, right } = last.pointers;
    summary = `${last.array[left]} + ${last.array[right]} = ${target}: the pair is at positions ${left} and ${right}. It took ${sums} and ${count(pointerMoves[pointerMoves.length - 1], 'pointer move')}.`;
  } else if (last?.line === 6 && last.pointers.left !== undefined) {
    summary = `No two values add up to ${target}. It took ${sums} and ${count(pointerMoves[pointerMoves.length - 1], 'pointer move')}.`;
  }
  return barsTrace('two-pointers', values, steps, target, {
    event: (step) => {
      const { left, right } = step.pointers;
      const sum = boxValue(step, 'sum') ?? 0;
      if (step.line === 0) return { type: 'start', left, right };
      if (step.line === 3) return { type: 'pair', left, right, sum };
      if (step.line === 4 || step.line === 5) return { type: 'sum', left, right, sum, move: step.line === 4 ? 'left' : 'right' };
      return { type: 'none' };
    },
    counters: (step, i) => ({ sums: step.comparisons, pointerMoves: pointerMoves[i] }),
    summary,
  });
}

// ---------------------------------------------------------------- Sliding window

export type WindowEvent =
  | { type: 'add'; position: number }
  | { type: 'first'; sum: number }
  | { type: 'slide'; out: number; in: number; sum: number }
  | { type: 'compare'; sum: number; best: number; better: boolean }
  | { type: 'done'; best: number; range: [number, number] }
  | { type: 'problem' };

export function slidingWindowTrace(values: number[], steps: ArrayStep[], k = 1): BarsTrace<WindowEvent> {
  let slides = 0;
  const slideCount = steps.map((step) => (step.line === 3 ? ++slides : slides));
  const last = steps[steps.length - 1];
  let summary = last?.note ?? 'There is nothing to do.';
  if (last?.line === 5 && last.range) {
    const best = boxValue(last, 'best');
    summary = `The largest sum of ${count(k, 'neighbour')} is ${best}, at ${span(last.range[0], last.range[1])}. It took ${count(slides, 'slide')} and ${count(last.comparisons, 'comparison')}.`;
  }
  return barsTrace('sliding-window', values, steps, k, {
    event: (step, i) => {
      const sum = boxValue(step, 'sum') ?? 0;
      const best = boxValue(step, 'best') ?? 0;
      if (step.line === 0) return { type: 'add', position: step.compare[0] };
      if (step.line === 1) return { type: 'first', sum };
      if (step.line === 3) return { type: 'slide', out: step.pointers.out, in: step.pointers.in, sum };
      if (step.line === 4) return { type: 'compare', sum, best, better: best !== (boxValue(steps[i - 1], 'best') ?? best) };
      if (step.line === 5 && step.range) return { type: 'done', best, range: step.range };
      return { type: 'problem' };
    },
    counters: (step, i) => ({ slides: slideCount[i], comparisons: step.comparisons }),
    summary,
  });
}

// ---------------------------------------------------------------- Kadane's algorithm

export type KadaneEvent = { type: KadaneStep['kind']; position: number };
/** Before the first step nothing has been looked at, which the page draws from no step at all. */
export type KadaneArrayTrace = Trace<{ values: number[] }, KadaneStep | null, KadaneEvent>;

export function kadaneTrace(run: KadaneTrace): KadaneArrayTrace {
  let restarts = 0;
  let newBest = 0;
  const traceSteps = run.steps.map((step, i): TraceStep<KadaneStep | null, KadaneEvent> => {
    if (step.kind === 'restart') restarts++;
    if (step.kind === 'best') newBest++;
    // After the run changes, say where it now is: the note gives its sum but not its positions.
    const where =
      step.kind === 'restart' || step.kind === 'extend'
        ? ` The current run is ${span(step.runStart, step.i)}, with sum ${show(step.current)}.`
        : '';
    return {
      index: i + 1,
      event: { type: step.kind, position: step.i },
      change: step,
      counters: { valuesSeen: step.i + 1, restarts, newBest },
      explain: { what: step.note },
      a11y: step.note + where,
    };
  });
  const n = run.values.length;
  return {
    id: 'kadane',
    version: 1,
    input: { values: run.values },
    initial: null,
    steps: traceSteps,
    result: {
      summary:
        n === 0
          ? 'The array is empty.'
          : `The largest sum of any run is ${show(run.best)}, from ${span(run.bestStart, run.bestEnd)}. Each of the ${count(n, 'value')} was looked at once, and the run started again ${count(restarts, 'time')}.`,
      stats: traceSteps[traceSteps.length - 1]?.counters ?? {},
    },
  };
}

// ---------------------------------------------------------------- Prefix sums

export type PrefixEvent =
  | { type: 'build'; cell: number }
  | { type: 'query'; question: number; stage: NonNullable<PrefixStep['stage']> };
/** Before the first step the table is empty, which the page draws from no step at all. */
export type PrefixArrayTrace = Trace<{ values: number[]; questions: { low: number; high: number }[] }, PrefixStep | null, PrefixEvent>;

export function prefixTrace(run: PrefixTrace): PrefixArrayTrace {
  const n = run.values.length;
  let additions = 0;
  const traceSteps = run.steps.map((step, i): TraceStep<PrefixStep | null, PrefixEvent> => {
    // prefix[0] is written without adding anything; every later cell is one addition.
    if (step.phase === 'build' && (step.writing ?? 0) > 0) additions++;
    const finished = step.phase === 'build' && step.writing === n ? ` The table is now ${run.prefix.map(show).join(', ')}.` : '';
    return {
      index: i + 1,
      event: step.phase === 'build' ? { type: 'build', cell: step.writing ?? 0 } : { type: 'query', question: step.query ?? 0, stage: step.stage ?? 'ask' },
      change: step,
      counters: { cellsFilled: step.filled, additions, subtractions: step.answered },
      explain: { what: step.note },
      a11y: step.note + finished,
    };
  });
  const answers = run.answers.map(({ low, high, sum }) => `the sum of ${span(low, high)} is ${show(sum)}`);
  return {
    id: 'prefix-sums',
    version: 1,
    input: { values: run.values, questions: run.answers.map(({ low, high }) => ({ low, high })) },
    initial: null,
    steps: traceSteps,
    result: {
      summary:
        `The prefix table is ${run.prefix.map(show).join(', ')}.` +
        (answers.length > 0 ? ` From it, ${answers.join('; ')}.` : ' No questions were asked.'),
      stats: traceSteps[traceSteps.length - 1]?.counters ?? {},
    },
  };
}

// ---------------------------------------------------------------- The bars pages

/** The adapter for each topic drawn on the shared bars page, as AlgorithmPage's makeTrace takes it. */
export const barsTraces: Record<string, (values: number[], steps: ArrayStep[], target?: number) => BarsTrace<unknown>> = {
  'jump-search': (values, steps, target) => searchTrace('jump-search', values, steps, target),
  'interpolation-search': (values, steps, target) => searchTrace('interpolation-search', values, steps, target),
  'exponential-search': (values, steps, target) => searchTrace('exponential-search', values, steps, target),
  'ternary-search': (values, steps, target) => searchTrace('ternary-search', values, steps, target),
  'two-pointers': twoPointersTrace,
  'sliding-window': slidingWindowTrace,
};
