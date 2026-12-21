// Wraps the greedy pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each page's
// own `run` function stays the only place where its steps are made, and the picture of a step is the step
// itself, which is all the page reads to draw it. The sentences come from the steps' own notes; a few steps get
// one more sentence with state the picture shows (the stack of the hull scan, the slots of the job schedule),
// so the text version says it too. Counters are running totals counted from the steps in order.

import type { Trace, TraceStep } from '../../engine/trace';
import type { ActivityStep, ActivityTrace } from './activity';
import { root, closestName, type ClosestKind, type ClosestStep, type ClosestTrace, type Method } from './closest';
import { num, type FractionalStep, type FractionalTrace } from './fractional';
import type { HuffKind, HuffStep, HuffTrace } from './huffman';
import { pointName, type HullKind, type HullStep, type HullTrace } from './hull';
import type { JobStep, JobTrace } from './jobs';

/** "A, B and C". */
function list(names: string[]): string {
  if (names.length === 0) return 'nothing';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Wraps a list of steps: the note is the explanation, and the sentence read out is the note plus any extra. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S, i: number) => E,
  counters: (step: S, i: number) => Record<string, number>,
  extra: (step: S, i: number) => string = () => '',
): TraceStep<S, E>[] {
  return steps.map((step, i) => {
    const more = extra(step, i);
    return {
      index: i + 1,
      event: event(step, i),
      change: step,
      counters: counters(step, i),
      explain: { what: step.note },
      a11y: more ? `${step.note} ${more}` : step.note,
    };
  });
}

/** Running count of the steps so far for which `test` holds. */
function tally<S>(steps: S[], test: (step: S) => boolean): number[] {
  let count = 0;
  return steps.map((step) => (test(step) ? ++count : count));
}

const finish = <S, E>(steps: TraceStep<S, E>[]) => steps.at(-1)!.counters;

// ---------------------------------------------------------------- Huffman coding

export type HuffmanEvent = { type: HuffKind; letter?: string };
export type HuffmanTrace = Trace<{ message: string }, HuffStep, HuffmanEvent>;

export function huffmanTrace(run: HuffTrace): HuffmanTrace {
  const joins = tally(run.steps, (step) => step.fresh !== undefined);
  const steps = wrap(
    run.steps,
    (step) => {
      const letter = step.kind === 'count' ? run.symbols[step.counted - 1] : step.kind === 'code' ? run.symbols[step.coded - 1] : step.kind === 'decode' ? [...run.message][step.decoded - 1] : undefined;
      return letter === undefined ? { type: step.kind } : { type: step.kind, letter };
    },
    (step, i) => ({ lettersCounted: step.counted, joins: joins[i], codesRead: step.coded, lettersDecoded: step.decoded }),
  ).map((step) => ({ ...step, a11y: step.a11y.replace(/␣/g, '(space)') })); // The picture's space sign, said in words.
  const plain = [...run.message].length * 8;
  const named = (symbol: string) => (symbol === ' ' ? 'the space' : `"${symbol}"`);
  return {
    id: 'huffman-coding',
    version: 1,
    input: { message: run.message },
    initial: { kind: 'count', line: -1, note: '', counted: 0, marks: [], made: 0, queue: [], picked: [], path: [], coded: 0, encoded: false, decoded: 0 },
    steps,
    result: {
      summary: `The codes are ${list(run.symbols.map((symbol, i) => `${named(symbol)} ${run.codes[i]}`))}. The message takes ${run.bits.length} bits instead of ${plain} at 8 bits per letter, and decoding the bits gives "${run.message}" back.`,
      stats: finish(steps),
    },
  };
}

// ---------------------------------------------------------------- Activity selection

export type ActivityEvent = { type: 'sort' | 'start' | 'choose' | 'skip' | 'done'; activity?: string };
export type ActivitySelectionTrace = Trace<{ activities: string }, ActivityStep, ActivityEvent>;

const activityType = (line: number): ActivityEvent['type'] => (line === 0 ? 'sort' : line === 1 ? 'start' : line === 4 ? 'choose' : line === 5 ? 'skip' : 'done');

export function activityTrace(run: ActivityTrace): ActivitySelectionTrace {
  const { activities } = run;
  const steps = wrap(
    run.steps,
    (step) => (step.current === undefined ? { type: activityType(step.line) } : { type: activityType(step.line), activity: activities[step.current].name }),
    (step) => {
      const chosen = step.state.filter((s) => s === 'chosen').length;
      const skipped = step.state.filter((s) => s === 'skipped').length;
      return { decided: chosen + skipped, chosen, skipped };
    },
  );
  const names = run.chosen.map((i) => `${activities[i].name} (${activities[i].start} to ${activities[i].finish})`);
  return {
    id: 'activity-selection',
    version: 1,
    input: { activities: activities.map((a) => `${a.start}-${a.finish}`).join(', ') },
    initial: { line: -1, note: '', order: activities.map((_, i) => i), state: activities.map(() => 'wait') },
    steps,
    result: {
      summary: `${run.chosen.length} of ${activities.length} activit${activities.length === 1 ? 'y fits' : 'ies fit'} without overlapping: ${list(names)}.`,
      stats: finish(steps),
    },
  };
}

// ---------------------------------------------------------------- Fractional knapsack

export type FractionalEvent = { type: 'rate' | 'sort' | 'start' | 'full' | 'take' | 'cut' | 'done'; item?: string };
export type FractionalKnapsackTrace = Trace<{ capacity: number; items: string }, FractionalStep, FractionalEvent>;

const fractionalType: Record<number, FractionalEvent['type']> = { 0: 'rate', 1: 'sort', 2: 'start', 4: 'full', 5: 'take', 6: 'cut', 7: 'done' };

export function fractionalTrace(run: FractionalTrace): FractionalKnapsackTrace {
  const { items } = run;
  const steps = wrap(
    run.steps,
    (step) => (step.current === undefined ? { type: fractionalType[step.line] } : { type: fractionalType[step.line], item: items[step.current].name }),
    (step) => ({
      itemsRated: step.rated,
      itemsTaken: step.taken.filter((w) => w > 0).length,
      weightInBag: step.taken.reduce((sum, w) => sum + w, 0),
      valueInBag: step.value,
    }),
  );
  const parts = run.order
    .filter((i) => run.taken[i] > 0)
    .map((i) => (run.taken[i] === items[i].weight ? `all of ${items[i].name}` : `${run.taken[i]} of ${items[i].weight} of ${items[i].name}`));
  const weight = run.taken.reduce((sum, w) => sum + w, 0);
  return {
    id: 'fractional-knapsack',
    version: 1,
    input: { capacity: run.capacity, items: items.map((item) => `${item.name} w${item.weight} v${item.value}`).join(', ') },
    initial: { line: -1, note: '', rated: 0, order: items.map((_, i) => i), taken: items.map(() => 0), value: 0, finished: false },
    steps,
    result: {
      summary: `The bag holds ${list(parts)}: weight ${weight} of ${run.capacity}, total value ${num(run.value)}.`,
      stats: finish(steps),
    },
  };
}

// ---------------------------------------------------------------- Job scheduling with deadlines

export type JobEvent = { type: 'sort' | 'slots' | 'try' | 'place' | 'skip' | 'done'; job?: string; slot?: number };
export type JobSchedulingTrace = Trace<{ jobs: string }, JobStep, JobEvent>;

const jobType: Record<number, JobEvent['type']> = { 0: 'sort', 1: 'slots', 4: 'try', 5: 'place', 6: 'skip', 7: 'done' };

export function jobsTrace(run: JobTrace): JobSchedulingTrace {
  const { jobs } = run;
  const tried = tally(run.steps, (step) => step.looking !== undefined);
  const slotsText = (step: JobStep) =>
    step.slots
      .slice(1)
      .map((j, t) => (j === -1 ? `slot ${t + 1} free` : `${jobs[j].name} in slot ${t + 1}`))
      .join(', ');
  const steps = wrap(
    run.steps,
    (step) => {
      const event: JobEvent = { type: jobType[step.line] };
      if (step.current !== undefined) event.job = jobs[step.current].name;
      if (step.looking !== undefined) event.slot = step.looking;
      return event;
    },
    (step, i) => ({
      slotsTried: tried[i],
      placed: step.state.filter((s) => s === 'placed').length,
      skipped: step.state.filter((s) => s === 'skipped').length,
      profit: step.profit,
    }),
    // The slots after a job is placed, as the picture's top row shows them.
    (step) => (step.line === 5 ? `Slots now: ${slotsText(step)}.` : ''),
  );
  const placed = run.order.filter((i) => run.slots.includes(i));
  return {
    id: 'job-scheduling',
    version: 1,
    input: { jobs: jobs.map((job) => `${job.name} by ${job.deadline} pays ${job.profit}`).join(', ') },
    initial: { line: -1, note: '', order: run.order, slots: [], state: jobs.map(() => 'wait'), profit: 0 },
    steps,
    result: {
      summary: `${placed.length} of ${jobs.length} job${jobs.length === 1 ? ' is' : 's are'} done in time, ${list(
        run.slots.flatMap((j, t) => (t === 0 || j === -1 ? [] : [`${jobs[j].name} in slot ${t}`])),
      )}, for a total profit of ${run.profit}.`,
      stats: finish(steps),
    },
  };
}

// ---------------------------------------------------------------- Convex hull

export type HullEvent = { type: HullKind; point?: string };
export type ConvexHullTrace = Trace<{ points: string }, HullStep, HullEvent>;

export function hullTrace(run: HullTrace): ConvexHullTrace {
  const tests = tally(run.steps, (step) => step.turn !== undefined);
  const pushes = tally(run.steps, (step) => step.kind === 'push');
  const pops = tally(run.steps, (step) => step.kind === 'pop');
  const steps = wrap(
    run.steps,
    (step) => {
      const point = step.kind === 'pop' ? step.popped : step.kind === 'push' ? step.stack.at(-1) : step.kind === 'pivot' ? step.pivot : undefined;
      return point === undefined ? { type: step.kind } : { type: step.kind, point: pointName(point) };
    },
    (_, i) => ({ turnTests: tests[i], pushes: pushes[i], pops: pops[i] }),
    // The stack, as the panel beside the board shows it.
    (step) => (step.kind === 'start' || step.kind === 'push' || step.kind === 'pop' ? `Stack, bottom to top: ${step.stack.map(pointName).join(', ')}.` : ''),
  );
  const { points, hull } = run;
  const corners = hull.map((i) => `${pointName(i)} (${points[i].x}, ${points[i].y})`);
  return {
    id: 'convex-hull',
    version: 1,
    input: { points: points.map((p) => `${p.x},${p.y}`).join(' ') },
    initial: { kind: 'pivot', line: -1, note: '', order: [], stack: [] },
    steps,
    result: {
      summary:
        hull.length < 3
          ? `Every point lies on one straight line, so the hull is the segment from ${corners[0]} to ${corners[corners.length - 1]}.`
          : `The hull has ${hull.length} corners out of ${points.length} points, counter-clockwise from the pivot: ${corners.join(', ')}.`,
      stats: finish(steps),
    },
  };
}

// ---------------------------------------------------------------- Closest pair of points

export type ClosestEvent = { type: ClosestKind; pair?: string };
export type ClosestPairTrace = Trace<{ points: string; method: Method }, ClosestStep, ClosestEvent>;

const distances = (n: number) => `${n} distance${n === 1 ? '' : 's'}`;

export function closestTrace(run: ClosestTrace, method: Method): ClosestPairTrace {
  const better = tally(run.steps, (step) => step.kind === 'compare' && step.better === true);
  const splits = tally(run.steps, (step) => step.kind === 'split');
  const steps = wrap(
    run.steps,
    (step): ClosestEvent => (step.pair ? { type: step.kind, pair: `${closestName(step.pair[0])}${closestName(step.pair[1])}` } : { type: step.kind }),
    (step, i): Record<string, number> => (method === 'divide' ? { distances: step.checks, improvements: better[i], splits: splits[i] } : { distances: step.checks, improvements: better[i] }),
  );
  const [a, b] = run.pair;
  const all = (run.points.length * (run.points.length - 1)) / 2;
  return {
    id: 'closest-pair',
    version: 1,
    input: { points: run.points.map((p) => `${p.x},${p.y}`).join(' '), method },
    initial: { kind: 'sort', line: -1, note: '', calls: [], checks: 0 },
    steps,
    result: {
      summary: `The closest pair is ${closestName(a)} (${run.points[a].x}, ${run.points[a].y}) and ${closestName(b)} (${run.points[b].x}, ${run.points[b].y}), ${root(run.d2)} apart. ${
        method === 'divide' ? `Divide and conquer measured ${distances(run.checks)}; the brute force measures ${all === 1 ? 'the same one' : `all ${all}`}.` : `The brute force measured ${run.checks === 1 ? 'the only distance there is' : `all ${run.checks} distances`}.`
      }`,
      stats: finish(steps),
    },
  };
}
