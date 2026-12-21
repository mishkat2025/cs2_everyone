// Wraps the dynamic programming pack's steps in the shared trace shape (engine/trace.ts). Nothing is
// recomputed: each page's own `run` function stays the only place where its steps are made. The picture of a
// step is the step itself (the table so far, the cell being worked out, the cells it read, the walk back),
// which is all the page reads to draw it. The sentences come from the steps' own notes.
//
// The counters are running totals counted from the steps in order, the same way the pages count them
// (cells worked out, cells read, coins tried, comparisons, steps of the walk back). Three notes point at the
// drawing ("the faint tree", "lit in both words", "noted under each amount"); the text version says the same thing
// without it.

import type { Trace, TraceStep } from '../../engine/trace';
import { coinsWord, type CoinStep, type CoinTrace } from './coinChange';
import { describeEdit, type EditStep, type EditTrace } from './editDistance';
import type { FibMethod, FibStep, FibTrace } from './fibonacci';
import { list, type KnapsackStep, type KnapsackTrace } from './knapsack';
import type { LcsStep, LcsTrace } from './lcs';
import type { LisStep, LisTrace } from './lis';
import { emptyGrid, type Cell } from './table';

/** Notes that point at the drawing, said in words for the text version. */
const IN_WORDS: [RegExp, string][] = [
  [/ The calls below it in the faint tree are never made\./g, ' None of the calls plain recursion would make under it are made.'],
  [/ Its letters are lit in both words\./g, ''],
  [/follow the last coin noted under each amount/g, 'follow the last coin recorded for each amount'],
];
const inWords = (note: string) => IN_WORDS.reduce((text, [pattern, words]) => text.replace(pattern, words), note);

/** Running count of the steps so far for which `test` holds. */
function tally<S>(steps: S[], test: (step: S, i: number) => boolean): number[] {
  let count = 0;
  return steps.map((step, i) => (test(step, i) ? ++count : count));
}

/** Running sum of a number taken from each step. */
function runningSum<S>(steps: S[], amount: (step: S) => number): number[] {
  let total = 0;
  return steps.map((step) => (total += amount(step)));
}

/** Wraps a list of steps: one sentence per step from its note, with an optional lead-in that names where it is. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S, i: number) => E,
  counters: (step: S, i: number) => Record<string, number>,
  lead: (step: S, i: number) => string,
  phase: (step: S) => string,
): TraceStep<S, E>[] {
  return steps.map((step, i) => {
    const words = inWords(step.note);
    return {
      index: i + 1,
      event: event(step, i),
      change: step,
      counters: counters(step, i),
      explain: { what: words },
      a11y: lead(step, i) + words,
      phase: phase(step),
    };
  });
}

/** "Cell (i, j): " for a step that works on one cell of a table, so the sentence says where it is. */
const cellLead = (cells: readonly Cell[]) => (cells.length === 1 ? `Cell (${cells[0][0]}, ${cells[0][1]}): ` : '');
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

// ---------------------------------------------------------------- Fibonacci three ways

export type FibEvent = { type: 'call' | 'base' | 'return' | 'memo-hit' | 'start' | 'fill' | 'answer'; method: FibMethod; line: number };
export type FibLog = Trace<{ n: number; method: FibMethod }, FibStep, FibEvent>;

const METHOD_NAME: Record<FibMethod, string> = { recursion: 'Plain recursion', memo: 'Recursion with a memo', table: 'The bottom-up table' };

export function fibTrace(run: FibTrace): FibLog {
  const { method, n } = run;
  const stored = (step: FibStep) => step.cells.filter((value) => value !== null).length;
  const steps = wrap<FibStep, FibEvent>(
    run.steps,
    (step, i) => {
      const called = step.calls > (i === 0 ? 0 : run.steps[i - 1].calls);
      let type: FibEvent['type'];
      if (method === 'table') type = step.line === 0 ? 'start' : step.line === 2 ? 'fill' : 'answer';
      else if (method === 'memo' && step.line === 1) type = 'memo-hit';
      else if (!called) type = 'return';
      else if (method === 'recursion') type = step.line === 1 ? 'base' : 'call';
      else type = step.line === 4 ? 'base' : 'call';
      return { type, method, line: step.line };
    },
    (step) => ({
      calls: step.calls,
      additions: step.additions,
      ...(method === 'memo' ? { memoHits: step.hits } : {}),
      ...(method === 'recursion' ? {} : { stored: stored(step) }),
    }),
    () => '',
    (step) => (method === 'table' ? 'table' : step.calls > 0 ? 'calls' : 'start'),
  );
  const last = run.steps.at(-1)!;
  const work =
    method === 'table'
      ? `took ${plural(last.additions, 'addition')} and no calls`
      : `took ${plural(last.calls, 'call')} and ${plural(last.additions, 'addition')}` +
        (method === 'memo' ? `, ${last.hits} of the calls answered from the memo` : '');
  return {
    id: 'fibonacci',
    version: 1,
    input: { n, method },
    initial: {
      note: '',
      line: -1,
      status: method === 'table' ? [] : run.tree.map(() => 'ghost' as const),
      returned: method === 'table' ? [] : run.tree.map(() => null),
      callsFor: Array<number>(n + 1).fill(0),
      cells: Array<number | null>(n + 1).fill(null),
      cellCurrent: [],
      cellReads: [],
      cellDone: [],
      calls: 0,
      additions: 0,
      hits: 0,
    },
    steps,
    result: { summary: `fib(${n}) = ${run.answer}. ${METHOD_NAME[method]} ${work}.`, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Longest common subsequence

export type LcsEvent = { type: 'start' | 'match' | 'differ' | 'walk-start' | 'walk' | 'done'; cell?: Cell };
export type LcsLog = Trace<{ a: string; b: string }, LcsStep, LcsEvent>;

const lcsType = (line: number): LcsEvent['type'] =>
  line === 0 ? 'start' : line === 4 ? 'match' : line === 6 ? 'differ' : line === 7 ? 'walk-start' : line === 12 ? 'done' : 'walk';

export function lcsTrace(run: LcsTrace): LcsLog {
  const filled = tally(run.steps, (step) => step.line === 4 || step.line === 6);
  const lookups = runningSum(run.steps, (step) => step.reads.length);
  const walked = tally(run.steps, (step) => step.line >= 9 && step.line <= 11);
  const steps = wrap<LcsStep, LcsEvent>(
    run.steps,
    (step) => (step.current.length === 1 ? { type: lcsType(step.line), cell: step.current[0] } : { type: lcsType(step.line) }),
    (_, i) => ({ cellsWorkedOut: filled[i], lookups: lookups[i], walkBack: walked[i] }),
    (step) => cellLead(step.current),
    (step) => (step.line >= 7 ? 'walk back' : 'fill'),
  );
  const { a, b, length, answer } = run;
  return {
    id: 'longest-common-subsequence',
    version: 1,
    input: { a, b },
    initial: { note: '', line: -1, table: emptyGrid(a.length + 1, b.length + 1), current: [], reads: [], path: [], found: '', usedRows: [], usedCols: [] },
    steps,
    result: {
      summary:
        length === 0
          ? `${a} and ${b} have no letter in common, so the longest common subsequence is empty: length 0.`
          : `The longest common subsequence of ${a} and ${b} is "${answer}", ${plural(length, 'letter')} long.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Edit distance

export type EditEvent = { type: 'first-column' | 'first-row' | 'fill' | 'walk-start' | 'keep' | 'replace' | 'delete' | 'insert' | 'done'; cell?: Cell };
export type EditLog = Trace<{ a: string; b: string }, EditStep, EditEvent>;

export function editTrace(run: EditTrace): EditLog {
  const filled = tally(run.steps, (step) => step.line === 5);
  const lookups = runningSum(run.steps, (step) => step.reads.length);
  const walked = tally(run.steps, (step) => step.line >= 8 && step.line <= 10);
  const steps = wrap<EditStep, EditEvent>(
    run.steps,
    (step) => {
      let type: EditEvent['type'];
      if (step.line === 0) type = 'first-column';
      else if (step.line === 1) type = 'first-row';
      else if (step.line === 5) type = 'fill';
      else if (step.line === 6) type = 'walk-start';
      else if (step.line === 11) type = 'done';
      else type = step.edits[0].kind; // The walk puts each edit it finds at the front.
      return step.current.length === 1 ? { type, cell: step.current[0] } : { type };
    },
    (step, i) => ({ cellsWorkedOut: filled[i], lookups: lookups[i], walkBack: walked[i], editsFound: step.edits.filter((edit) => edit.kind !== 'keep').length }),
    // Column 0 and row 0 are whole lines, said as such by the note.
    (step) => (step.line <= 1 ? '' : cellLead(step.current)),
    (step) => (step.line >= 6 ? 'walk back' : 'fill'),
  );
  const { a, b, distance } = run;
  const real = run.edits.filter((edit) => edit.kind !== 'keep').map(describeEdit);
  return {
    id: 'edit-distance',
    version: 1,
    input: { a, b },
    initial: { note: '', line: -1, table: emptyGrid(a.length + 1, b.length + 1), current: [], reads: [], path: [], edits: [] },
    steps,
    result: {
      summary:
        distance === 0
          ? `${a} and ${b} are the same word, so the edit distance is 0.`
          : `Turning ${a} into ${b} takes ${plural(distance, 'edit')}: ${real.join(', ')}. One edit at a time, the word goes ${run.words.join(', ')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- 0/1 knapsack

export type KnapsackEvent = { type: 'start' | 'too-heavy' | 'skip' | 'take' | 'walk-start' | 'walk-take' | 'walk-skip' | 'done'; cell?: Cell };
export type KnapsackLog = Trace<{ items: { name: string; weight: number; value: number }[]; capacity: number }, KnapsackStep, KnapsackEvent>;

export function knapsackTrace(run: KnapsackTrace): KnapsackLog {
  const filled = tally(run.steps, (step) => step.line === 3 || step.line === 5);
  const lookups = runningSum(run.steps, (step) => step.reads.length);
  const walked = tally(run.steps, (step) => step.line === 7);
  const weight = (chosen: number[]) => chosen.reduce((sum, k) => sum + run.items[k].weight, 0);
  const steps = wrap<KnapsackStep, KnapsackEvent>(
    run.steps,
    (step, i) => {
      let type: KnapsackEvent['type'];
      if (step.line === 0) type = 'start';
      else if (step.line === 5) type = 'take';
      else if (step.line === 3) type = step.reads.length === 1 ? 'too-heavy' : 'skip';
      else if (step.line === 6) type = 'walk-start';
      else if (step.line === 8) type = 'done';
      else type = step.chosen.length > run.steps[i - 1].chosen.length ? 'walk-take' : 'walk-skip';
      return step.current.length === 1 ? { type, cell: step.current[0] } : { type };
    },
    (step, i) => ({ cellsWorkedOut: filled[i], lookups: lookups[i], walkBack: walked[i], itemsTaken: step.chosen.length, weightInBag: weight(step.chosen) }),
    (step) => cellLead(step.current),
    (step) => (step.line >= 6 ? 'walk back' : 'fill'),
  );
  const { items, capacity, best, chosen } = run;
  return {
    id: 'knapsack',
    version: 1,
    input: { items, capacity },
    initial: { note: '', line: -1, table: emptyGrid(items.length + 1, capacity + 1), current: [], reads: [], path: [], links: [], chosen: [] },
    steps,
    result: {
      summary:
        chosen.length === 0
          ? `No item fits in a bag of capacity ${capacity}, so the best value is 0.`
          : `The best value for a bag of capacity ${capacity} is ${best}: take ${list(chosen.map((k) => items[k].name))}, weight ${weight(chosen)} of ${capacity}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Coin change

export type CoinEvent = { type: 'start' | 'unknown' | 'nothing-fits' | 'try' | 'improve' | 'cannot' | 'walk'; amount?: number; coin?: number };
export type CoinLog = Trace<{ coins: number[]; amount: number }, CoinStep, CoinEvent>;

const coinType = (line: number): CoinEvent['type'] =>
  line === 0 ? 'start' : line === 1 ? 'unknown' : line === 3 ? 'nothing-fits' : line === 4 ? 'try' : line === 5 ? 'improve' : line === 6 ? 'cannot' : 'walk';

export function coinTrace(run: CoinTrace): CoinLog {
  const tried = tally(run.steps, (step) => step.coin !== undefined);
  const steps = wrap<CoinStep, CoinEvent>(
    run.steps,
    (step) => ({
      type: coinType(step.line),
      ...(step.amount === undefined ? {} : { amount: step.amount }),
      ...(step.coin === undefined ? {} : { coin: step.coin }),
    }),
    (step, i) => ({ coinsTried: tried[i], amountsFinished: step.settled, coinsReadBack: step.picked.length }),
    () => '',
    (step) => (step.line >= 6 ? 'read back' : 'fill'),
  );
  const { coins, amount, answer } = run;
  return {
    id: 'coin-change',
    version: 1,
    input: { coins, amount },
    initial: {
      note: '',
      line: -1,
      table: [Array<null>(amount + 1).fill(null)],
      current: [],
      reads: [],
      path: [],
      tries: coins.map(() => null),
      links: [],
      settled: 0,
      picked: [],
    },
    steps,
    result: {
      summary:
        answer === null
          ? `No mix of the coins ${coins.join(', ')} adds up to ${amount}, so it cannot be made.`
          : `The fewest coins that make ${amount} with the coins ${coins.join(', ')} is ${coinsWord(answer.length)}: ${answer.join(' + ')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Longest increasing subsequence

export type LisEvent = { type: 'start' | 'not-smaller' | 'no-better' | 'longer' | 'walk-start' | 'walk' | 'done'; i?: number; j?: number };
export type LisLog = Trace<{ values: number[] }, LisStep, LisEvent>;

export function lisTrace(run: LisTrace): LisLog {
  const a = run.values;
  const compared = tally(run.steps, (step) => step.j !== undefined);
  const longer = tally(run.steps, (step) => step.improved === true);
  const walked = tally(run.steps, (step) => step.line === 6);
  const steps = wrap<LisStep, LisEvent>(
    run.steps,
    (step) => {
      let type: LisEvent['type'];
      if (step.line === 0) type = 'start';
      else if (step.line === 5) type = 'walk-start';
      else if (step.line === 6) type = 'walk';
      else if (step.line === 7) type = 'done';
      else type = !step.smaller ? 'not-smaller' : step.improved ? 'longer' : 'no-better';
      return { type, ...(step.i === undefined ? {} : { i: step.i }), ...(step.j === undefined ? {} : { j: step.j }) };
    },
    (step, i) => ({
      comparisons: compared[i],
      longerRuns: longer[i],
      longestSoFar: Math.max(...step.len.map((value) => value ?? 0)),
      walkBack: walked[i],
    }),
    (step) =>
      step.i !== undefined && step.j !== undefined ? `Position ${step.i} (value ${a[step.i]}) looks back at position ${step.j} (value ${a[step.j]}): ` : '',
    (step) => (step.line >= 5 ? 'walk back' : 'compare'),
  );
  const positions = run.positions;
  return {
    id: 'longest-increasing-subsequence',
    version: 1,
    input: { values: a },
    initial: { note: '', line: -1, len: a.map(() => null), prev: a.map(() => null), chain: [] },
    steps,
    result: {
      summary: `The longest increasing subsequence of ${a.join(', ')} is ${positions.map((k) => a[k]).join(', ')}: ${plural(positions.length, 'value')}, at position${positions.length === 1 ? '' : 's'} ${positions.join(', ')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
