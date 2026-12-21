// Trace adapter of the sorting and searching pages (src/dsa): each trace says the same as the page's own steps
// (the shared contract), its result is the algorithm's own final answer, and the answers and counters are
// checked against independent code written here, not the algorithms' own helpers (docs/spec/R8-oracles.md).
// Bubble sort is the S3 pilot and keeps its own tests in src/engine/pilots.test.ts.

import { describe, expect, it } from 'vitest';
import { expectTraceContract, fingerprint } from '../engine/contract';
import { parseValues } from './AlgorithmPage';
import { binarySearch, linearSearch } from './searching';
import { heapSort, insertionSort, mergeSort, quickSort, selectionSort } from './sorting';
import { arrayTrace } from './trace';
import type { Algorithm, ArrayStep } from './types';

/** The values in the box when a page opens (AlgorithmPage's own default), and its default target. */
const PAGE_DEFAULT = '34, 12, 78, 5, 56, 91, 23, 67, 45, 8';
const PAGE_TARGET = 56;

const ascending = (values: number[]) => [...values].sort((x, y) => x - y);

/** A small repeatable random number source: random(n) gives 0 to n - 1. */
function seeded(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s % n;
  };
}

const random = seeded(7);
const SORT_INPUTS: number[][] = [
  [5, 3, 8, 1, 9, 2, 7],
  [1, 2, 3, 4, 5, 6],
  [9, 7, 5, 3, 1],
  [4, 2, 4, 1, 2, 4, 1],
  [2, 1],
  [7],
  [5, 5, 5, 5],
  [34, 12, 78, 5, 56, 91, 23, 67, 45, 8],
  [12, 45, 7, 23, 56, 89, 34, 1, 67, 90, 21, 43, 65, 8, 99, 3],
  // Seeded random inputs of every length the page accepts, with few different values so keys repeat.
  ...Array.from({ length: 16 }, (_, i) => Array.from({ length: i + 1 }, () => 1 + random(i % 2 === 0 ? 99 : 4))),
];

/** The page's own path: read the box, sort first if the algorithm needs it, run, wrap. */
function play(algorithm: Algorithm, text: string, target?: number) {
  const parsed = parseValues(text);
  if (!parsed.values) throw new Error(parsed.error);
  const values = algorithm.needsSorted ? ascending(parsed.values) : parsed.values;
  const steps = algorithm.run(values, target);
  const before = fingerprint(steps);
  const trace = arrayTrace(algorithm, values, steps, target);
  // The adapter changes nothing in the steps it wraps.
  expect(fingerprint(steps)).toBe(before);
  return { values, steps, trace };
}

const countEvents = (trace: ReturnType<typeof arrayTrace>, type: string) => trace.steps.filter((step) => step.event.type === type).length;

function expectCountersFromSteps(steps: ArrayStep[], trace: ReturnType<typeof arrayTrace>) {
  // The page's counters (Comparisons, Swaps and moves) read the same fields as the trace counters.
  trace.steps.forEach((step, i) => expect(step.counters).toEqual({ comparisons: steps[i].comparisons, moves: steps[i].moves }));
  // They never go down.
  for (let i = 1; i < trace.steps.length; i++) {
    expect(trace.steps[i].counters.comparisons).toBeGreaterThanOrEqual(trace.steps[i - 1].counters.comparisons);
    expect(trace.steps[i].counters.moves).toBeGreaterThanOrEqual(trace.steps[i - 1].counters.moves);
  }
  expect(trace.result.stats).toEqual(trace.steps.at(-1)!.counters);
}

// ---------------------------------------------------------------------------------------------------------
// Independent reference sorts that count comparisons and swaps or moves the way each page describes them.

function refInsertion(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let moves = 0;
  for (let i = 1; i < a.length; i++) {
    for (let j = i; j > 0; j--) {
      comparisons++;
      if (a[j - 1] <= a[j]) break;
      [a[j - 1], a[j]] = [a[j], a[j - 1]];
      moves++;
    }
  }
  return { sorted: a, comparisons, moves };
}

function refSelection(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let moves = 0;
  for (let i = 0; i < a.length - 1; i++) {
    let min = i;
    for (let j = i + 1; j < a.length; j++) {
      comparisons++;
      if (a[j] < a[min]) min = j;
    }
    if (min !== i) {
      [a[i], a[min]] = [a[min], a[i]];
      moves++;
    }
  }
  return { sorted: a, comparisons, moves };
}

/** A textbook merge into a spare array. A "move" is a value taken from the right half while the left is not empty. */
function refMerge(input: number[]) {
  let comparisons = 0;
  let moves = 0;
  const sort = (a: number[]): number[] => {
    if (a.length <= 1) return a;
    const mid = Math.floor((a.length - 1) / 2) + 1;
    const left = sort(a.slice(0, mid));
    const right = sort(a.slice(mid));
    const out: number[] = [];
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
      comparisons++;
      if (right[j] < left[i]) {
        out.push(right[j++]);
        moves++;
      } else out.push(left[i++]);
    }
    return [...out, ...left.slice(i), ...right.slice(j)];
  };
  return { sorted: sort([...input]), comparisons, moves };
}

/** Lomuto partition, last value as pivot; a swap of a position with itself is not made. */
function refQuick(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let moves = 0;
  const sort = (lo: number, hi: number) => {
    if (lo >= hi) return;
    let i = lo;
    for (let j = lo; j < hi; j++) {
      comparisons++;
      if (a[j] < a[hi]) {
        if (i !== j) {
          [a[i], a[j]] = [a[j], a[i]];
          moves++;
        }
        i++;
      }
    }
    if (i !== hi) {
      [a[i], a[hi]] = [a[hi], a[i]];
      moves++;
    }
    sort(lo, i - 1);
    sort(i + 1, hi);
  };
  sort(0, a.length - 1);
  return { sorted: a, comparisons, moves };
}

function refHeap(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let moves = 0;
  const swap = (i: number, j: number) => {
    [a[i], a[j]] = [a[j], a[i]];
    moves++;
  };
  const sift = (start: number, size: number) => {
    let i = start;
    while (2 * i + 1 < size) {
      let child = 2 * i + 1;
      if (child + 1 < size) {
        comparisons++;
        if (a[child + 1] > a[child]) child++;
      }
      comparisons++;
      if (a[child] <= a[i]) return;
      swap(i, child);
      i = child;
    }
  };
  for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) sift(i, a.length);
  for (let end = a.length - 1; end >= 1; end--) {
    swap(0, end);
    sift(0, end);
  }
  return { sorted: a, comparisons, moves };
}

const SORTS: [Algorithm, (values: number[]) => { sorted: number[]; comparisons: number; moves: number }, string][] = [
  [selectionSort, refSelection, '9, 4, 4, 1, 7'],
  [insertionSort, refInsertion, '3, 1, 2, 1, 5, 4'],
  [mergeSort, refMerge, '8, 3, 3, 9, 1, 6, 2'],
  [quickSort, refQuick, '1, 2, 3, 4, 5, 6'],
  [heapSort, refHeap, '6, 2, 9, 2, 5, 1, 7'],
];

/** Every array of length 1 to 5 made of the values 1, 2 and 3: enough repeated keys to show instability. */
const SMALL_ARRAYS: number[][] = [];
for (let length = 1; length <= 5; length++) {
  for (let code = 0; code < 3 ** length; code++) {
    SMALL_ARRAYS.push(Array.from({ length }, (_, i) => 1 + (Math.floor(code / 3 ** i) % 3)));
  }
}

/** Whether equal values kept their input order. ids are the input positions, so among equals they must rise. */
const keepsOrderOfEquals = (last: ArrayStep) => last.array.every((value, i) => i === 0 || last.array[i - 1] !== value || last.ids[i - 1] < last.ids[i]);

describe.each(SORTS.map(([algorithm, ref, other]) => [algorithm.id, algorithm, ref, other] as const))('%s', (id, algorithm, ref, other) => {
  it('trace contract on the page default and on a second input', () => {
    for (const text of [PAGE_DEFAULT, other]) {
      const { steps, trace } = play(algorithm, text);
      expectTraceContract(trace, id, steps);
    }
  });

  it('the result is the algorithm\'s own final answer', () => {
    for (const text of [PAGE_DEFAULT, other]) {
      const { steps, trace } = play(algorithm, text);
      const last = steps.at(-1)!;
      expect(trace.steps.at(-1)!.change).toBe(last);
      expect(trace.result.summary).toContain(`Sorted: ${last.array.join(', ')}.`);
      expect(trace.result.stats).toEqual({ comparisons: last.comparisons, moves: last.moves });
    }
  });

  it.each(SORT_INPUTS.map((values) => [values.join(', ')]))('oracle: sorts %s like the platform sort, one permutation per step', (text) => {
    const { values, steps, trace } = play(algorithm, text);
    const want = [...values].sort((a, b) => a - b);
    expect(steps.at(-1)!.array).toEqual(want);
    for (const step of steps) {
      expect(ascending(step.array)).toEqual(want);
      // ids still point at the input value each bar started as.
      expect(step.ids.map((i) => values[i])).toEqual(step.array);
    }
    for (let i = 1; i < want.length; i++) expect(want[i]).toBeGreaterThanOrEqual(want[i - 1]);
    expectCountersFromSteps(steps, trace);
  });

  it('oracle: counters equal the compare and move events, and an independent count', () => {
    for (const values of SORT_INPUTS) {
      const { steps, trace } = play(algorithm, values.join(', '));
      expect(countEvents(trace, 'compare')).toBe(trace.result.stats.comparisons);
      expect(countEvents(trace, 'move')).toBe(trace.result.stats.moves);
      // A compare step adds exactly one comparison and a move step exactly one swap or move; other steps add none.
      trace.steps.forEach((step, i) => {
        const before = i === 0 ? { comparisons: 0, moves: 0 } : trace.steps[i - 1].counters;
        expect(step.counters.comparisons - before.comparisons).toBe(step.event.type === 'compare' ? 1 : 0);
        expect(step.counters.moves - before.moves).toBe(step.event.type === 'move' ? 1 : 0);
      });
      const want = ref(values);
      expect(steps.at(-1)!.array).toEqual(want.sorted);
      expect(trace.result.stats).toEqual({ comparisons: want.comparisons, moves: want.moves });
    }
  });

  it(`oracle: the page says stable: ${algorithm.stable}, and equal keys behave that way`, () => {
    const broken = SMALL_ARRAYS.filter((values) => !keepsOrderOfEquals(algorithm.run(values).at(-1)!));
    if (algorithm.stable) expect(broken).toEqual([]);
    else expect(broken.length).toBeGreaterThan(0);
  });
});

describe('the stability flags on the sorting pages', () => {
  it('insertion and merge sort are stable; selection, quick and heap sort are not', () => {
    expect([insertionSort, mergeSort].map((a) => a.stable)).toEqual([true, true]);
    expect([selectionSort, quickSort, heapSort].map((a) => a.stable)).toEqual([false, false, false]);
  });

  it('known examples of tagged duplicates (2a, 2b) changing order', () => {
    // [2a, 2b, 1]: selection sort swaps 2a with 1, past 2b.
    expect(selectionSort.run([2, 2, 1]).at(-1)!.ids).toEqual([2, 1, 0]);
    // [2a, 1, 2b]: quick sort's pivot 2b is swapped in front of 2a.
    expect(quickSort.run([2, 1, 2]).at(-1)!.ids).toEqual([1, 2, 0]);
    // [2a, 2b]: heap sort swaps the root with the last value.
    expect(heapSort.run([2, 2]).at(-1)!.ids).toEqual([1, 0]);
    expect(insertionSort.run([2, 2, 1]).at(-1)!.ids).toEqual([2, 0, 1]);
    expect(mergeSort.run([2, 2, 1]).at(-1)!.ids).toEqual([2, 0, 1]);
  });
});

describe('quick-sort: placing a pivot that is already in its place', () => {
  it('is not counted as a move, in the events or the counters', () => {
    const { steps, trace } = play(quickSort, '1, 2, 3, 4');
    const placed = steps.map((step, i) => [step, trace.steps[i]] as const).filter(([step]) => step.moved.length > 0);
    expect(placed.length).toBeGreaterThan(0);
    for (const [step, traceStep] of placed) {
      expect(step.note).toMatch(/^Put the pivot/);
      expect(traceStep.event.type).toBe('note');
    }
    expect(trace.result.stats.moves).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------------------
// Searches

/** Where the search ended: the position it found, or -1. */
const answer = (steps: ArrayStep[]) => steps.at(-1)!.found ?? -1;

const SEARCH_CASES: [string, string, number][] = [
  ['page default', PAGE_DEFAULT, PAGE_TARGET],
  ['not found', '34, 12, 78, 5', 40],
  ['a single value, found', '7', 7],
  ['a single value, not found', '7', 3],
  ['duplicates of the target', '4, 9, 4, 1, 4, 9', 4],
  ['target smaller than all', '30, 20, 50, 40', 1],
  ['target larger than all', '30, 20, 50, 40', 99],
  ['first value', '8, 3, 6', 8],
  ['last value', '8, 3, 6', 6],
  ['all values equal the target', '5, 5, 5, 5, 5', 5],
  ['sixteen values', '12, 45, 7, 23, 56, 89, 34, 1, 67, 90, 21, 43, 65, 8, 99, 3', 99],
];

describe.each([
  ['linear-search', linearSearch, '9, 4, 4, 1, 7', 4],
  ['binary-search', binarySearch, '3, 9, 14, 20, 27, 31, 40', 27],
] as const)('%s', (id, algorithm, otherText, otherTarget) => {
  it('trace contract on the page default and on a second input', () => {
    for (const [text, target] of [
      [PAGE_DEFAULT, PAGE_TARGET],
      [otherText, otherTarget],
      [otherText, 1000],
    ] as const) {
      const { steps, trace } = play(algorithm, text, target);
      expectTraceContract(trace, id, steps);
      expectCountersFromSteps(steps, trace);
    }
  });

  it.each(SEARCH_CASES)('oracle: %s', (_label, text, target) => {
    const { values, steps, trace } = play(algorithm, text, target);
    const found = answer(steps);
    if (id === 'linear-search') {
      // Linear search returns the first position holding the target.
      expect(found).toBe(values.indexOf(target));
      expect(trace.result.stats.comparisons).toBe(found === -1 ? values.length : found + 1);
    } else {
      // Binary search runs on the sorted values; with duplicates any position holding the target is right.
      expect(values).toEqual(ascending(values));
      if (values.includes(target)) expect(values[found]).toBe(target);
      else expect(found).toBe(-1);
      expect(trace.result.stats.comparisons).toBeLessThanOrEqual(Math.floor(Math.log2(values.length)) + 1);
    }
    // Every comparison is a compare step, or the step that finds the target. Nothing moves.
    expect(countEvents(trace, 'compare') + countEvents(trace, 'found')).toBe(trace.result.stats.comparisons);
    expect(countEvents(trace, 'found')).toBe(found === -1 ? 0 : 1);
    expect(trace.result.stats.moves).toBe(0);
    // The result is the algorithm's own last sentence.
    expect(trace.result.summary.startsWith(steps.at(-1)!.note)).toBe(true);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1));
    if (found === -1) expect(trace.result.summary).toMatch(/not in the array/);
    else expect(trace.result.summary).toMatch(new RegExp(`Found at position ${found}\\.`));
  });

  it('oracle: agrees with a reference on seeded random inputs', () => {
    const next = seeded(11);
    for (let run = 0; run < 200; run++) {
      const values = Array.from({ length: 1 + next(16) }, () => 1 + next(20));
      const target = 1 + next(22);
      const { values: used, steps } = play(algorithm, values.join(', '), target);
      const found = answer(steps);
      if (id === 'linear-search') expect(found).toBe(used.indexOf(target));
      else expect(found === -1 ? !used.includes(target) : used[found] === target).toBe(true);
    }
  });
});

describe('the input box on the sorting and searching pages', () => {
  it('refuses empty and invalid input with a readable message, so no player is drawn', () => {
    for (const text of ['', '   ', ', ,', 'five', '3, x, 4', '0', '100', '2.5', '-4', Array(17).fill('1').join(', ')]) {
      const parsed = parseValues(text);
      expect(parsed.values, text).toBeUndefined();
      expect(parsed.error!.length, text).toBeGreaterThan(10);
    }
    expect(parseValues('').error).toBe('Enter some numbers, separated by commas.');
    expect(parseValues('7').values).toEqual([7]);
  });
});
