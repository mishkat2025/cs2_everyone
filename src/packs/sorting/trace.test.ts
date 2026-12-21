// Traces of the sorting pack: each trace says the same as the page's own steps (the shared contract), its result
// is the generator's own final answer, its counters only go up and equal the events counted from the steps, and
// the sorted output, the counts and the stability are checked against reference code written here, not against
// the pack's own helpers.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseValues as parseBars } from '../../dsa/AlgorithmPage';
import { arrayTrace } from '../../dsa/trace';
import type { Algorithm, ArrayStep } from '../../dsa/types';
import { expectTraceContract } from '../../engine/contract';
import { stateAt } from '../../engine/trace';
import { bucketSort } from './bucketSort';
import { cocktailSort } from './cocktailSort';
import { combSort } from './combSort';
import { countingSort } from './countingSort';
import { parseValues, type DistStep, type DistributionSort } from './distribution';
import { topics } from './index';
import { radixSort } from './radixSort';
import { shellSort } from './shellSort';
import { distributionTrace } from './trace';

const numeric = (values: number[]) => [...values].sort((x, y) => x - y);
const nums = (text: string) => text.split(',').map((part) => Number(part.trim()));

/** A small repeatable random number source: random(low, high) gives a whole number from low to high. */
function seeded(seed: number) {
  let state = seed;
  return (low: number, high: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return low + (state % (high - low + 1));
  };
}

function randomInputs(seed: number, runs: number, low: number, high: number, longest: number) {
  const random = seeded(seed);
  return Array.from({ length: runs }, () => Array.from({ length: random(1, longest) }, () => random(low, high)));
}

/** True when `out` holds exactly the values of `input`, as many times each. */
function isPermutation(input: number[], out: number[]) {
  const tally = new Map<number, number>();
  for (const v of input) tally.set(v, (tally.get(v) ?? 0) + 1);
  for (const v of out) tally.set(v, (tally.get(v) ?? 0) - 1);
  return out.length === input.length && [...tally.values()].every((n) => n === 0);
}

const nonDecreasing = (list: number[]) => list.every((v, i) => i === 0 || list[i - 1] <= v);

function expectCountersNeverGoDown(trace: { steps: { counters: Record<string, number> }[] }) {
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    for (const [name, value] of Object.entries(step.counters)) expect(value, name).toBeGreaterThanOrEqual(before[name] ?? 0);
    before = step.counters;
  }
}

// ---------------------------------------------------------------- reference sorts for the bar sorts

/** Shell sort with halving gaps, counting each `a[j - gap] > a[j]` test and each swap. */
function shellReference(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let swaps = 0;
  for (let gap = Math.floor(a.length / 2); gap >= 1; gap = Math.floor(gap / 2)) {
    for (let i = gap; i < a.length; i++) {
      for (let j = i; j >= gap; j -= gap) {
        comparisons++;
        if (!(a[j - gap] > a[j])) break;
        [a[j - gap], a[j]] = [a[j], a[j - gap]];
        swaps++;
      }
    }
  }
  return { sorted: a, comparisons, swaps };
}

/** Cocktail shaker sort that stops after the first sweep with no swaps. */
function cocktailReference(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let swaps = 0;
  let lo = 0;
  let hi = a.length - 1;
  while (lo < hi) {
    let swapped = false;
    for (let j = lo; j < hi; j++) {
      comparisons++;
      if (a[j] > a[j + 1]) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        swaps++;
        swapped = true;
      }
    }
    hi--;
    if (!swapped || lo >= hi) break;
    swapped = false;
    for (let j = hi; j > lo; j--) {
      comparisons++;
      if (a[j - 1] > a[j]) {
        [a[j - 1], a[j]] = [a[j], a[j - 1]];
        swaps++;
        swapped = true;
      }
    }
    lo++;
    if (!swapped) break;
  }
  return { sorted: a, comparisons, swaps };
}

/** Comb sort: the gap is divided by 1.3 (as gap * 10 / 13, rounded down, at least 1) until a gap-1 pass swaps nothing. */
function combReference(input: number[]) {
  const a = [...input];
  let comparisons = 0;
  let swaps = 0;
  if (a.length < 2) return { sorted: a, comparisons, swaps };
  let gap = a.length;
  let done = false;
  while (!done) {
    gap = Math.max(1, Math.trunc((gap * 10) / 13));
    done = gap === 1;
    for (let i = 0; i + gap < a.length; i++) {
      comparisons++;
      if (a[i] > a[i + gap]) {
        [a[i], a[i + gap]] = [a[i + gap], a[i]];
        swaps++;
        done = false;
      }
    }
  }
  return { sorted: a, comparisons, swaps };
}

const barSorts: [Algorithm, (input: number[]) => { sorted: number[]; comparisons: number; swaps: number }, string][] = [
  [shellSort, shellReference, '50, 10, 60, 20, 70, 30, 80, 40'],
  [cocktailSort, cocktailReference, '12, 23, 34, 45, 56, 67, 78, 89, 5'],
  [combSort, combReference, '45, 56, 67, 78, 89, 95, 99, 8, 5, 2'],
];

// The comparison sorts are drawn by the shared array page, which wraps their steps with the shared adapter
// arrayTrace (src/dsa/trace.ts). These tests check that adapter against these three sorts.
describe.each(barSorts.map(([algorithm, reference, other]) => [algorithm.id, algorithm, reference, other] as const))(
  '%s trace',
  (id, algorithm, reference, other) => {
    const cases = [nums(algorithm.defaultValues!), nums(other), [7], [2, 1], [1, 2, 3, 4, 5], [5, 5, 5], [3, 1, 3, 1, 3, 1], [9, 8, 7, 6, 5, 4, 3, 2, 1], ...randomInputs(id.length * 7, 150, 1, 99, 16)];

    it.each([
      ['default', algorithm.defaultValues!],
      ['second', other],
    ])('keeps the trace contract on the %s input', (_label, text) => {
      const values = nums(text);
      const steps = algorithm.run(values);
      expectTraceContract(arrayTrace(algorithm, values, steps), id, steps);
    });

    it('ends with a non-decreasing permutation of the input, equal to a numeric sort', () => {
      for (const values of cases) {
        const end = algorithm.run(values).at(-1)!.array;
        expect(isPermutation(values, end), values.join()).toBe(true);
        expect(nonDecreasing(end), values.join()).toBe(true);
        expect(end, values.join()).toEqual(numeric(values));
      }
    });

    it('takes as many comparisons and swaps as a reference written in the test, and ends with the same array', () => {
      for (const values of cases) {
        const end = algorithm.run(values).at(-1)!;
        const ref = reference(values);
        expect(end.array, values.join()).toEqual(ref.sorted);
        expect(end.comparisons, values.join()).toBe(ref.comparisons);
        expect(end.moves, values.join()).toBe(ref.swaps);
      }
    });

    it('has counters equal to the compare and move events counted from the steps, which never go down', () => {
      for (const values of cases) {
        const steps = algorithm.run(values);
        const trace = arrayTrace(algorithm, values, steps);
        let compares = 0;
        let moves = 0;
        trace.steps.forEach((step, i) => {
          if (step.event.type === 'compare') compares++;
          if (step.event.type === 'move') moves++;
          // Recounted again from the step data itself: a comparing step marks two bars, a swapping step moves two.
          expect(steps.slice(0, i + 1).filter((s) => s.compare.length === 2).length).toBe(compares);
          expect(steps.slice(0, i + 1).filter((s) => s.moved.length === 2).length).toBe(moves);
          expect(step.counters).toEqual({ comparisons: compares, moves });
        });
        expectCountersNeverGoDown(trace);
      }
    });

    it("ends on the generator's own final answer", () => {
      for (const values of [nums(algorithm.defaultValues!), nums(other), [42]]) {
        const steps = algorithm.run(values);
        const trace = arrayTrace(algorithm, values, steps);
        const end = steps.at(-1)!;
        expect(stateAt(trace, trace.steps.length)).toBe(end);
        expect(trace.result.stats).toEqual({ comparisons: end.comparisons, moves: end.moves });
        expect(trace.result.summary).toContain(`Sorted: ${numeric(values).join(', ')}.`);
        expect(trace.initial.array).toEqual(values);
      }
    });

    if (algorithm.stable) {
      it('is stable: equal values keep their input order (the steps carry ids)', () => {
        for (const values of [[3, 1, 3, 2, 1, 3], [5, 5, 5, 5], ...randomInputs(91, 200, 1, 4, 16)]) {
          const end = algorithm.run(values).at(-1)!;
          for (let i = 1; i < end.array.length; i++) {
            if (end.array[i] === end.array[i - 1]) expect(end.ids[i], values.join()).toBeGreaterThan(end.ids[i - 1]);
          }
          // The ids are the input positions, so they also say where each value came from.
          expect(end.ids.map((index) => values[index])).toEqual(end.array);
        }
      });
    } else {
      it('says it is not stable, and an input with equal values shows why', () => {
        const flips = (values: number[]) => {
          const end = algorithm.run(values).at(-1)! as ArrayStep;
          return end.array.some((v, i) => i > 0 && v === end.array[i - 1] && end.ids[i] < end.ids[i - 1]);
        };
        expect(randomInputs(17, 400, 1, 3, 8).some(flips)).toBe(true);
      });
    }
  },
);

// ---------------------------------------------------------------- counting, radix and bucket sort

const option = (sort: DistributionSort) => sort.option?.initial;
const run = (sort: DistributionSort, values: number[], opt = option(sort)) => sort.run(values, opt);

const distSorts: [DistributionSort, string, number | undefined][] = [
  [countingSort, '2, 5, 3, 0, 2, 3, 0, 3', undefined],
  [radixSort, '170, 45, 75, 90, 802, 24, 2, 66', undefined],
  [bucketSort, '78, 17, 39, 26, 72, 94, 21, 12, 23, 68', 3],
];

describe.each(distSorts.map(([sort, other, otherOption]) => [sort.id, sort, other, otherOption] as const))(
  '%s trace',
  (id, sort, other, otherOption) => {
    const limits = sort.limits;
    const cases = [nums(sort.defaultValues), nums(other), [0], [limits.max], [4, 4, 4], [limits.max, 0, limits.max, 0], [0, 0, 0], ...randomInputs(id.length * 13, 150, 0, limits.max, limits.count)];

    it.each([
      ['default', sort.defaultValues, option(sort)],
      ['second', other, otherOption ?? option(sort)],
    ])('keeps the trace contract on the %s input', (_label, text, opt) => {
      const values = nums(text);
      const steps = run(sort, values, opt);
      expectTraceContract(distributionTrace(sort, values, steps, opt), id, steps);
    });

    it('ends with a non-decreasing permutation of the input, equal to a numeric sort', () => {
      for (const values of cases) {
        const end = run(sort, values).at(-1)!;
        expect(isPermutation(values, end.values), values.join()).toBe(true);
        expect(nonDecreasing(end.values), values.join()).toBe(true);
        expect(end.values, values.join()).toEqual(numeric(values));
      }
    });

    it('is stable, as the page says: tagged equal values keep their input order', () => {
      expect(sort.stable).toBe(true);
      for (const values of [[3, 1, 3, 2, 1, 3], ...randomInputs(id.length * 5, 200, 0, Math.min(limits.max, 4), limits.count), ...cases]) {
        const end = run(sort, values).at(-1)!.array.map((card) => card!);
        // Card ids are input positions, and the letters a, b, c are given to repeated values in input order.
        expect(end.map((card) => values[card.id])).toEqual(end.map((card) => card.value));
        for (let i = 1; i < end.length; i++) {
          if (end[i].value === end[i - 1].value) {
            expect(end[i].id, values.join()).toBeGreaterThan(end[i - 1].id);
            expect(end[i].tag! > end[i - 1].tag!).toBe(true);
          }
        }
      }
    });

    it('has counters that never go down and equal the events counted from the steps', () => {
      for (const values of cases) {
        const steps = run(sort, values);
        const trace = distributionTrace(sort, values, steps, option(sort));
        expectCountersNeverGoDown(trace);
        let compares = 0;
        let moved = 0;
        let countChanges = 0;
        trace.steps.forEach((step, i) => {
          if (step.event.type === 'compare') compares++;
          if (step.event.type === 'move') moved += step.event.values;
          if (step.event.type === 'count') countChanges++;
          // The page shows these same two numbers under the picture.
          expect(step.counters.comparisons).toBe(compares);
          expect(step.counters.moves).toBe(moved);
          expect(step.counters.comparisons).toBe(steps[i].comparisons);
          expect(step.counters.moves).toBe(steps[i].moves);
          if (id === 'counting-sort') expect(step.counters.countUpdates).toBe(countChanges);
        });
      }
    });

    it("ends on the generator's own final answer", () => {
      for (const values of [nums(sort.defaultValues), nums(other), [7]]) {
        const steps = run(sort, values);
        const trace = distributionTrace(sort, values, steps, option(sort));
        const end = steps.at(-1)!;
        expect(stateAt(trace, trace.steps.length)).toBe(end);
        expect(trace.result.summary).toContain(`Sorted: ${end.values.join(', ')}.`);
        expect(trace.result.stats.comparisons).toBe(end.comparisons);
        expect(trace.result.stats.moves).toBe(end.moves);
        expect(trace.initial.array.map((card) => card?.value)).toEqual(values);
        expect(trace.initial.moves).toBe(0);
      }
    });
  },
);

describe('counting-sort oracles', () => {
  const cases = [nums(countingSort.defaultValues), [2, 5, 3, 0, 2, 3, 0, 3], [0], [0, 0], [15, 0, 15], ...randomInputs(5, 150, 0, 15, 12)];

  it('the count array equals an independent tally after the first pass, and running totals after the second', () => {
    for (const values of cases) {
      const steps = run(countingSort, values);
      const k = Math.max(...values);
      const tally = new Array<number>(k + 1).fill(0);
      for (const v of values) tally[v]++;
      const totals = tally.map((_, v) => tally.slice(0, v + 1).reduce((x, y) => x + y, 0));
      const cells = (step: DistStep) => step.counts!.cells.map((cell) => cell.value);
      expect(cells(steps.filter((step) => step.line === 2).at(-1)!), values.join()).toEqual(tally);
      const afterTotals = steps.filter((step) => step.line === 4).at(-1) ?? steps.filter((step) => step.line === 2).at(-1)!;
      expect(cells(afterTotals), values.join()).toEqual(totals);
    }
  });

  it('never compares two values and moves each value twice (into the output and back)', () => {
    for (const values of cases) {
      const end = run(countingSort, values).at(-1)!;
      expect(end.comparisons).toBe(0);
      expect(end.moves).toBe(2 * values.length);
    }
  });

  it('updates a count cell 2n + k times: n tallies, k running totals (even when adding 0) and n places', () => {
    for (const values of cases) {
      const trace = distributionTrace(countingSort, values, run(countingSort, values));
      expect(trace.result.stats.countUpdates, values.join()).toBe(2 * values.length + Math.max(...values));
    }
  });

  it('the text version reads out the count array whenever it changes', () => {
    const values = nums(countingSort.defaultValues);
    const trace = distributionTrace(countingSort, values, run(countingSort, values));
    const first = trace.steps.find((step) => step.event.type === 'count')!;
    expect(first.a11y).toMatch(/count now holds 0, 0, 0, 1(, 0)+ for the values 0 to 5\.$/);
  });
});

describe('radix-sort oracles', () => {
  const cases = [nums(radixSort.defaultValues), [170, 45, 75, 90, 802, 24, 2, 66], [321, 123, 312, 213, 132, 231], [0, 0], [7], ...randomInputs(3, 150, 0, radixSort.limits.max, radixSort.limits.count)];

  it('after each digit pass the array is sorted by the digits so far, stably (by input position)', () => {
    for (const values of cases) {
      const steps = run(radixSort, values);
      const largest = Math.max(...values);
      const passes = steps.filter((step) => step.line === 6);
      const expectedPasses = largest === 0 ? 0 : String(largest).length;
      expect(passes.length, values.join()).toBe(expectedPasses);
      passes.forEach((step, p) => {
        const modulus = 10 ** (p + 1);
        // Reference: a stable sort of the input positions by the last p + 1 digits.
        const order = values.map((_, i) => i).sort((x, y) => values[x] % modulus - values[y] % modulus || x - y);
        expect(step.array.map((card) => card!.id), `${values.join()} pass ${p + 1}`).toEqual(order);
        expect(step.values).toEqual(order.map((i) => values[i]));
      });
    }
  });

  it('the published example gives the published order after each pass', () => {
    const steps = run(radixSort, [170, 45, 75, 90, 802, 24, 2, 66]);
    expect(steps.filter((step) => step.line === 6).map((step) => step.values)).toEqual([
      [170, 90, 802, 2, 24, 45, 75, 66],
      [802, 2, 24, 45, 66, 170, 75, 90],
      [2, 24, 45, 66, 75, 90, 170, 802],
    ]);
  });

  it('never compares two values and moves each value twice per pass', () => {
    for (const values of cases) {
      const end = run(radixSort, values).at(-1)!;
      const largest = Math.max(...values);
      expect(end.comparisons).toBe(0);
      expect(end.moves).toBe(2 * values.length * (largest === 0 ? 0 : String(largest).length));
    }
  });
});

describe('radix-sort text', () => {
  it('names only the filled array slots while values are away in the buckets', () => {
    const values = nums(radixSort.defaultValues);
    const trace = distributionTrace(radixSort, values, run(radixSort, values));
    expect(trace.steps[10].a11y).toBe(
      'Bucket 0 holds 170 and 90, in the order they arrived. Move them back to positions 0 and 1 in that order. Positions 0 and 1 of the array now hold 170 and 90, and 6 positions are still empty.',
    );
    expect(trace.steps[14].a11y).toMatch(/The array now holds 170, 90, 802, 2, 24, 45, 75, 66\.$/);
  });

  it('does not point at the picture', () => {
    const values = nums(radixSort.defaultValues);
    const trace = distributionTrace(radixSort, values, run(radixSort, values));
    expect(trace.steps[1].a11y).toBe('Pass 1: 802 is at least 1, so deal the values into the buckets by their ones digit.');
    expect(trace.steps[1].explain.what).toBe(run(radixSort, values)[1].note);
  });
});

describe('counting-sort, radix-sort and bucket-sort text', () => {
  it('every sentence that lists the array names exactly the cards in its filled slots, in order', () => {
    let fulls = 0;
    let parts = 0;
    for (const [sort, opt] of [[countingSort, undefined], [radixSort, undefined], [bucketSort, 5], [bucketSort, 1], [bucketSort, 8]] as const) {
      for (const values of [nums(sort.defaultValues), [3, 3, 1, 3], ...randomInputs(opt ?? 2, 40, 0, sort.limits.max, sort.limits.count)]) {
        const steps = sort.run(values, opt);
        const trace = distributionTrace(sort, values, steps, opt);
        trace.steps.forEach((step, i) => {
          expect(step.a11y).not.toMatch(/underlined|highlight|colou?r|arrow/i);
          const label = (card: { value: number; tag?: string }) => `${card.value}${card.tag ?? ''}`;
          const full = /The array now holds ([^.]*)\.$/.exec(step.a11y);
          if (full && !/still empty/.test(step.a11y)) fulls++;
          if (full && !/still empty/.test(step.a11y)) expect(full[1], `${sort.id} ${values.join()} step ${i + 1}`).toBe(steps[i].array.map((card) => label(card!)).join(', '));
          const part = /of the array now holds? (.*), and \d+ positions? (is|are) still empty\.$/.exec(step.a11y);
          if (part) {
            parts++;
            const shown = steps[i].array.filter((card) => card).map((card) => label(card!));
            expect(part[1].replace(' and ', ', ').split(', '), `${sort.id} ${values.join()} step ${i + 1}`).toEqual(shown);
          }
        });
      }
    }
    expect(fulls).toBeGreaterThan(0);
    expect(parts).toBeGreaterThan(0);
  });
});

describe('bucket-sort oracles', () => {
  /** Scatter by value / ceil(100 / buckets), insertion sort each bucket, gather: comparisons and moves. */
  function bucketReference(values: number[], buckets: number) {
    const width = Math.ceil(100 / buckets);
    const held: number[][] = Array.from({ length: buckets }, () => []);
    for (const v of values) held[Math.floor(v / width)].push(v);
    let comparisons = 0;
    let swaps = 0;
    for (const list of held) {
      for (let i = 1; i < list.length; i++) {
        for (let j = i; j > 0; j--) {
          comparisons++;
          if (!(list[j - 1] > list[j])) break;
          [list[j - 1], list[j]] = [list[j], list[j - 1]];
          swaps++;
        }
      }
    }
    return { sorted: held.flat(), comparisons, moves: 2 * values.length + swaps };
  }

  it('matches a reference for every number of buckets the page accepts', () => {
    for (let buckets = 1; buckets <= 8; buckets++) {
      for (const values of [nums(bucketSort.defaultValues), [99, 0, 50], [42, 42, 41, 40], [99, 0, 99, 50, 0], [7, 7, 7, 7], ...randomInputs(buckets, 60, 0, 99, 12)]) {
        const end = bucketSort.run(values, buckets).at(-1)!;
        const ref = bucketReference(values, buckets);
        expect(end.values, `${values.join()} / ${buckets}`).toEqual(ref.sorted);
        expect(end.comparisons, `${values.join()} / ${buckets}`).toBe(ref.comparisons);
        expect(end.moves, `${values.join()} / ${buckets}`).toBe(ref.moves);
      }
    }
  });

  it('the text version says what a bucket holds after a value joins it', () => {
    const values = nums(bucketSort.defaultValues);
    const trace = distributionTrace(bucketSort, values, run(bucketSort, values), 5);
    expect(trace.steps[1].a11y).toBe('42 / 20 is 2 when rounded down, so 42 goes into bucket 2, which holds 40 to 59. Bucket 2 now holds 42.');
  });
});

// ---------------------------------------------------------------- input and pages

describe('sorting pack input', () => {
  it('the card sorts refuse empty and invalid input with a readable message and no values', () => {
    for (const sort of [countingSort, radixSort, bucketSort]) {
      for (const text of ['', '   ', ',,', '3, x', '-1', '2.5', String(sort.limits.max + 1), Array(sort.limits.count + 1).fill('1').join(', ')]) {
        const parsed = parseValues(text, sort.limits);
        expect(parsed.values, `${sort.id}: "${text}"`).toBeUndefined();
        expect(parsed.error, `${sort.id}: "${text}"`).toMatch(/\.$/);
      }
    }
  });

  it('the bar sorts refuse empty and invalid input with a readable message and no values', () => {
    for (const text of ['', '   ', ',,', '3, x', '0', '100', '2.5', '-4', Array(17).fill('5').join(', ')]) {
      const parsed = parseBars(text);
      expect(parsed.values, `"${text}"`).toBeUndefined();
      expect(parsed.error, `"${text}"`).toMatch(/\.$/);
    }
    expect(parseBars('5, 3, 9').values).toEqual([5, 3, 9]);
  });

  it('a single value gives a short run that ends sorted', () => {
    for (const algorithm of [shellSort, cocktailSort, combSort]) {
      const steps = algorithm.run([5]);
      expect(steps.length).toBeGreaterThan(0);
      expect(arrayTrace(algorithm, [5], steps).result.summary).toContain('Sorted: 5.');
    }
    for (const sort of [countingSort, radixSort, bucketSort]) {
      const steps = run(sort, [5]);
      expect(distributionTrace(sort, [5], steps, option(sort)).result.summary).toContain('Sorted: 5.');
    }
  });
});

describe('sorting pack pages', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s shows its steps as text inside the step-by-step region', (id, topic) => {
    const html = renderToString(topic.render());
    expect(html).toContain('role="region"');
    expect(html).toContain(`, step by step"`);
    const bar = [shellSort, cocktailSort, combSort].find((algorithm) => algorithm.id === id);
    const card = [countingSort, radixSort, bucketSort].find((sort) => sort.id === id);
    const steps = bar ? bar.run(nums(bar.defaultValues!)) : run(card!, nums(card!.defaultValues));
    // React puts a marker between the text and the number when it renders to a string.
    expect(html.replace(/<!-- -->/g, '')).toContain(`All ${steps.length} steps as text`);
  });

  it('every sorting page says what n stands for', () => {
    for (const topic of topics) expect(renderToString(topic.render()), topic.id).toContain('number of values');
  });

  it('the card sorts say what the letters in their running times mean', () => {
    expect(renderToString(topics.find((topic) => topic.id === 'counting-sort')!.render())).toContain('k = largest value');
    expect(renderToString(topics.find((topic) => topic.id === 'radix-sort')!.render())).toContain('d = digits of largest');
    expect(renderToString(topics.find((topic) => topic.id === 'bucket-sort')!.render())).toContain('k = buckets');
  });
});
