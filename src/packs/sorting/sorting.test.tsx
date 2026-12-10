// Tests for the sorting pack. Every sort must agree with a plain numeric
// sort, its counters must match the steps it recorded, and the counts for
// fixed inputs must match numbers worked out separately in Python.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseCode } from '../../dsa/code';
import type { Algorithm, ArrayStep } from '../../dsa/types';
import { bucketSort, bucketWidth, fullestBucket } from './bucketSort';
import { cocktailSort } from './cocktailSort';
import { combSort, shrink } from './combSort';
import { countingSort } from './countingSort';
import { parseValues, type DistStep, type DistributionSort } from './distribution';
import { topics } from './index';
import { joinPointers } from './pointers';
import { digitCount, passCount, radixSort } from './radixSort';
import { shellSort } from './shellSort';

/** A small random number generator with a seed, so a failing test fails the same way every time. */
function seeded(seed: number) {
  let state = seed;
  return (low: number, high: number) => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return low + Math.floor((state / 4294967296) * (high - low + 1));
  };
}

const numeric = (values: number[]) => [...values].sort((x, y) => x - y);
const last = <T,>(list: T[]) => list[list.length - 1];

/** Many inputs of every length the page accepts, including the awkward ones. */
function inputs(low: number, high: number, longest: number, seed: number): number[][] {
  const random = seeded(seed);
  const list: number[][] = [[low], [high], [high, low], [low, low, low]];
  list.push(Array.from({ length: longest }, (_, i) => Math.min(high, low + i)));
  list.push(Array.from({ length: longest }, (_, i) => Math.max(low, high - i)));
  for (let i = 0; i < 300; i++) list.push(Array.from({ length: random(1, longest) }, () => random(low, high)));
  // A narrow range gives many equal values.
  for (let i = 0; i < 100; i++) list.push(Array.from({ length: random(2, longest) }, () => random(low, Math.min(high, low + 3))));
  return list;
}

// ---------------------------------------------------------------------------
// The three sorts drawn as bars
// ---------------------------------------------------------------------------

const barSorts: Algorithm[] = [shellSort, cocktailSort, combSort];

describe.each(barSorts.map((algorithm) => [algorithm.name, algorithm] as const))('%s', (_name, algorithm) => {
  const cases = inputs(1, 99, 16, 11);

  it('returns the same as a plain numeric sort', () => {
    for (const values of cases) {
      const steps = algorithm.run(values);
      expect(steps.length, values.join()).toBeGreaterThan(0);
      expect(last(steps).array, values.join()).toEqual(numeric(values));
    }
  });

  it('does not change the input it was given', () => {
    const values = [5, 3, 9, 1];
    algorithm.run(values);
    expect(values).toEqual([5, 3, 9, 1]);
  });

  it('ends with every position marked final', () => {
    for (const values of cases) {
      const end = last(algorithm.run(values));
      expect([...end.sorted].sort((x, y) => x - y)).toEqual(values.map((_, i) => i));
      expect(end.compare).toEqual([]);
      expect(end.moved).toEqual([]);
    }
  });

  it('keeps every value on every step, and the ids follow the values', () => {
    for (const values of cases) {
      for (const step of algorithm.run(values)) {
        expect(numeric(step.array)).toEqual(numeric(values));
        expect(step.ids.map((id) => values[id])).toEqual(step.array);
      }
    }
  });

  it('has counters that match the steps: one comparison per comparing step, one move per swapping step', () => {
    for (const values of cases) {
      let comparisons = 0;
      let moves = 0;
      let before: ArrayStep | undefined;
      for (const step of algorithm.run(values)) {
        if (step.compare.length > 0) {
          comparisons++;
          expect(step.compare).toHaveLength(2);
          // A comparing step never changes the array.
          if (before) expect(step.array).toEqual(before.array);
        }
        if (step.moved.length > 0) {
          moves++;
          // A swap exchanges exactly the two marked positions.
          const [i, j] = step.moved;
          const swapped = [...before!.array];
          [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
          expect(step.array).toEqual(swapped);
        }
        if (step.compare.length === 0 && step.moved.length === 0 && before) expect(step.array).toEqual(before.array);
        expect(step.comparisons).toBe(comparisons);
        expect(step.moves).toBe(moves);
        before = step;
      }
    }
  });

  it('gives every step a note and a line of the pseudocode, and keeps pointers inside the array', () => {
    for (const values of cases.slice(0, 80)) {
      for (const step of algorithm.run(values)) {
        expect(step.note.length).toBeGreaterThan(10);
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(algorithm.pseudocode.length);
        for (const position of [...Object.values(step.pointers), ...step.compare, ...step.moved]) {
          expect(position).toBeGreaterThanOrEqual(0);
          expect(position).toBeLessThan(values.length);
        }
        for (const row of step.aux ?? []) expect(row.cells).toHaveLength(values.length);
      }
    }
  });

  it('never puts two pointer labels on one bar, so the labels under the bars never grow taller', () => {
    for (const values of cases.slice(0, 80)) {
      for (const step of algorithm.run(values)) {
        const positions = Object.values(step.pointers);
        expect(new Set(positions).size).toBe(positions.length);
      }
    }
  });

  it('opens on a run of a sensible length', () => {
    const values = algorithm.defaultValues!.split(',').map(Number);
    const steps = algorithm.run(values);
    expect(steps.length).toBeGreaterThanOrEqual(10);
    expect(steps.length).toBeLessThanOrEqual(120);
  });

  it('has presets the shared page accepts: up to 16 whole numbers from 1 to 99', () => {
    expect(algorithm.presets?.length).toBeGreaterThan(0);
    for (const preset of [{ label: 'default', values: algorithm.defaultValues! }, ...(algorithm.presets ?? [])]) {
      const values = preset.values.split(',').map(Number);
      expect(values.length, preset.label).toBeLessThanOrEqual(16);
      for (const value of values) expect(Number.isInteger(value) && value >= 1 && value <= 99, preset.label).toBe(true);
      expect(last(algorithm.run(values)).array).toEqual(numeric(values));
    }
  });
});

/** The comparisons and swaps a sort ended with. */
const totals = (algorithm: Algorithm, values: number[]) => {
  const end = last(algorithm.run(values));
  return [end.comparisons, end.moves];
};

describe('counts worked out separately in Python', () => {
  const reversed = [9, 8, 7, 6, 5, 4, 3, 2, 1];
  const sorted = [1, 2, 3, 4, 5, 6, 7, 8];

  it('shell sort', () => {
    expect(totals(shellSort, [62, 83, 18, 53, 7, 17, 95, 86, 47, 69, 25, 28])).toEqual([47, 25]);
    expect(totals(shellSort, reversed)).toEqual([22, 8]);
    // Sorted input: every pass only checks, which is the n log n best case.
    expect(totals(shellSort, sorted)).toEqual([17, 0]);
  });

  it('shell sort halves the gap: 6, 3, 1 for twelve values', () => {
    const steps = shellSort.run([62, 83, 18, 53, 7, 17, 95, 86, 47, 69, 25, 28]);
    const gaps = steps.filter((step) => step.line === 1 && step.sorted.length === 0).map((step) => Number(step.aux![0].label.match(/Gap (\d+)/)![1]));
    expect(gaps).toEqual([6, 3, 1]);
  });

  it('shell sort compares values exactly one gap apart, inside one sub-list', () => {
    const steps = shellSort.run([62, 83, 18, 53, 7, 17, 95, 86, 47, 69, 25, 28]);
    for (const step of steps) {
      if (step.compare.length === 0) continue;
      const gap = Number(step.aux![0].label.match(/Gap (\d+)/)![1]);
      expect(step.compare[1] - step.compare[0]).toBe(gap);
      const letters = step.compare.map((position) => step.aux![0].cells[position].sub);
      expect(letters[0]).toBe(letters[1]);
    }
  });

  it('cocktail shaker sort', () => {
    expect(totals(cocktailSort, [34, 67, 12, 91, 56, 23, 78, 45, 5])).toEqual([33, 21]);
    // Reversed input is the worst case: n(n − 1) / 2 comparisons and as many swaps.
    expect(totals(cocktailSort, reversed)).toEqual([36, 36]);
    // Sorted input: one sweep of n − 1 comparisons, then stop.
    expect(totals(cocktailSort, sorted)).toEqual([7, 0]);
  });

  it('cocktail shaker sort carries a small value at the end home in one sweep to the left', () => {
    // Bubble sort would need 7 passes for this. Two sweeps settle it here, and the third finds nothing to do.
    expect(totals(cocktailSort, [2, 3, 4, 5, 6, 7, 8, 1])).toEqual([7 + 6 + 5, 7]);
  });

  it('comb sort', () => {
    expect(totals(combSort, [71, 34, 56, 8, 45, 67, 23, 91, 12, 5])).toEqual([41, 11]);
    expect(totals(combSort, reversed)).toEqual([29, 6]);
    expect(totals(combSort, sorted)).toEqual([24, 0]);
  });

  it('comb sort shrinks the gap by 1.3: 7, 5, 3, 2, 1 for ten values', () => {
    const gaps: number[] = [];
    for (let gap = 10; gap > 1; ) gaps.push((gap = shrink(gap)));
    expect(gaps).toEqual([7, 5, 3, 2, 1]);
    expect(shrink(1)).toBe(1);
    expect(shrink(13)).toBe(10);
    // The trace uses the same gaps: every comparing step is one gap wide.
    const widths = combSort.run([71, 34, 56, 8, 45, 67, 23, 91, 12, 5]).filter((step) => step.compare.length > 0).map((step) => step.compare[1] - step.compare[0]);
    expect([...new Set(widths)]).toEqual([7, 5, 3, 2, 1]);
  });

  it('the presets of the bar sorts', () => {
    expect(totals(cocktailSort, [12, 23, 34, 45, 56, 67, 78, 89, 5])).toEqual([21, 8]);
    expect(totals(shellSort, [50, 10, 60, 20, 70, 30, 80, 40])).toEqual([26, 10]);
    expect(totals(shellSort, [83, 95, 62, 86, 71, 69, 53, 90, 7, 3, 5, 1])).toEqual([40, 24]);
    expect(totals(combSort, [45, 56, 67, 78, 89, 95, 99, 8, 5, 2])).toEqual([41, 12]);
  });

  it('shell sort: where halving fails, the gaps 4 and 2 swap nothing and the last pass does all the work', () => {
    const steps = shellSort.run([50, 10, 60, 20, 70, 30, 80, 40]);
    const gapOf = (step: ArrayStep) => Number(step.aux![0].label.match(/Gap (\d+)/)![1]);
    const swaps = steps.filter((step) => step.moved.length > 0);
    expect(swaps).toHaveLength(10);
    expect(swaps.every((step) => gapOf(step) === 1)).toBe(true);
  });

  it('bucket sort', () => {
    const values = [42, 7, 93, 61, 28, 55, 19, 84, 47, 70, 33, 12];
    const count = (buckets: number) => {
      const end = last(bucketSort.run(values, buckets));
      // Every value is moved into a bucket and back out, on top of the swaps inside the buckets.
      return [end.comparisons, end.moves - 2 * values.length];
    };
    expect(count(5)).toEqual([9, 3]);
    expect(count(1)).toEqual([46, 36]);
    expect(count(3)).toEqual([17, 10]);
    expect(count(8)).toEqual([4, 1]);
    expect(fullestBucket(values, 5)).toBe(3);
    expect(fullestBucket(values, 1)).toBe(12);
    expect(fullestBucket([41, 44, 40, 43, 42, 44, 40], 5)).toBe(7);
  });
});

// ---------------------------------------------------------------------------
// The three sorts drawn as cards
// ---------------------------------------------------------------------------

/** Every card on the picture at one step: in the array, in the output or in a bucket. */
function cardsOf(step: DistStep) {
  return [
    ...step.array.filter((card) => card !== undefined),
    ...(step.output ?? []).filter((card) => card !== undefined),
    ...(step.buckets ?? []).flatMap((bucket) => bucket.cards),
  ];
}

const cardSorts: [DistributionSort, number[]][] = [
  [countingSort, [0]],
  [radixSort, [0]],
  [bucketSort, [1, 2, 3, 4, 5, 6, 7, 8]],
];

describe.each(cardSorts.map(([sort, options]) => [sort.name, sort, options] as const))('%s', (_name, sort, options) => {
  const cases = inputs(0, sort.limits.max, sort.limits.count, 23);

  it('returns the same as a plain numeric sort', () => {
    cases.forEach((values, index) => {
      const steps = sort.run(values, options[index % options.length]);
      expect(steps.length, values.join()).toBeGreaterThan(0);
      const end = last(steps);
      expect(end.values, values.join()).toEqual(numeric(values));
      // The picture agrees with the program: every card is back in the array, in order.
      expect(end.array.map((card) => card?.value)).toEqual(numeric(values));
      expect(end.array.every((card) => card?.mark === 'done')).toBe(true);
    });
  });

  it('is stable: equal values end in the order they started in', () => {
    cases.forEach((values, index) => {
      const end = last(sort.run(values, options[index % options.length])).array;
      for (let i = 1; i < end.length; i++) {
        if (end[i]!.value === end[i - 1]!.value) expect(end[i]!.id).toBeGreaterThan(end[i - 1]!.id);
      }
    });
  });

  it('shows every card exactly once on every step', () => {
    cases.forEach((values, index) => {
      for (const step of sort.run(values, options[index % options.length])) {
        const cards = cardsOf(step);
        expect(cards.map((card) => card.id).sort((x, y) => x - y)).toEqual(values.map((_, i) => i));
        for (const card of cards) expect(card.value).toBe(values[card.id]);
        expect(step.array).toHaveLength(values.length);
        expect(step.values).toHaveLength(values.length);
        // A card drawn in the array sits where the program holds its value.
        step.array.forEach((card, position) => {
          if (card) expect(step.values[position]).toBe(card.value);
        });
      }
    });
  });

  it('has counters that only go up, and counts a move for every card that changes place', () => {
    cases.forEach((values, index) => {
      const where = (step: DistStep) => {
        const places = new Map<number, string>();
        step.array.forEach((card, i) => card && places.set(card.id, `a${i}`));
        step.output?.forEach((card, i) => card && places.set(card.id, `o${i}`));
        step.buckets?.forEach((bucket, b) => bucket.cards.forEach((card, i) => places.set(card.id, `b${b}.${i}`)));
        return places;
      };
      let before: DistStep | undefined;
      for (const step of sort.run(values, options[index % options.length])) {
        if (before) {
          const old = where(before);
          const changed = [...where(step)].filter(([id, place]) => old.get(id) !== place).length;
          expect(step.comparisons).toBeGreaterThanOrEqual(before.comparisons);
          const moved = step.moves - before.moves;
          // A swap inside a bucket changes two cards and counts once. Anything else counts once per card.
          const swap = changed === 2 && moved === 1;
          if (!swap) expect(moved).toBe(changed);
        } else {
          expect(step.moves).toBe(0);
          expect(step.comparisons).toBe(0);
        }
        before = step;
      }
    });
  });

  it('gives every step a note and a line of the pseudocode, and keeps pointers inside the arrays', () => {
    cases.slice(0, 120).forEach((values, index) => {
      for (const step of sort.run(values, options[index % options.length])) {
        expect(step.note.length).toBeGreaterThan(10);
        expect(step.note).not.toMatch(/undefined|NaN/);
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(sort.pseudocode.length);
        for (const position of [...Object.values(step.pointers), ...Object.values(step.outputPointers ?? {})]) {
          expect(position).toBeGreaterThanOrEqual(0);
          expect(position).toBeLessThan(values.length);
        }
      }
    });
  });

  it('opens on a run of a sensible length', () => {
    const values = sort.defaultValues.split(',').map(Number);
    const steps = sort.run(values, sort.option?.initial);
    expect(steps.length).toBeGreaterThanOrEqual(10);
    expect(steps.length).toBeLessThanOrEqual(120);
  });

  it('makes presets the page accepts', () => {
    for (const preset of sort.presets) {
      for (let i = 0; i < 30; i++) {
        const parsed = parseValues(preset.make().join(', '), sort.limits);
        expect(parsed.error, preset.label).toBeUndefined();
        expect(last(sort.run(parsed.values!, sort.option?.initial)).values).toEqual(numeric(parsed.values!));
      }
    }
  });
});

describe('counting sort', () => {
  // The worked example in CLRS, Introduction to Algorithms, figure 8.2.
  const clrs = [2, 5, 3, 0, 2, 3, 0, 3];
  const steps = countingSort.run(clrs);
  const counts = (step: DistStep) => step.counts!.cells.map((cell) => cell.value);

  it('counts each value, then turns the counts into running totals (CLRS figure 8.2)', () => {
    const tally = steps.filter((step) => step.line === 2);
    expect(counts(last(tally))).toEqual([2, 0, 2, 3, 0, 1]);
    const totals = steps.filter((step) => step.line === 4);
    expect(counts(last(totals))).toEqual([2, 2, 4, 7, 7, 8]);
  });

  it('places the last value first, as in the book: the final 3 goes to position 6', () => {
    const firstPlaced = steps.find((step) => step.line === 7)!;
    expect(firstPlaced.output!.map((card) => card?.value)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, 3, undefined]);
    expect(counts(firstPlaced)).toEqual([2, 2, 4, 6, 7, 8]);
    expect(firstPlaced.outputPointers).toEqual({ 'count[3]': 6 });
    expect(last(steps).values).toEqual([0, 0, 2, 2, 3, 3, 3, 5]);
  });

  it('never compares two values, and moves each value twice: into the output and back', () => {
    for (const values of inputs(0, 15, 12, 5)) {
      const end = last(countingSort.run(values));
      expect(end.comparisons).toBe(0);
      expect(end.moves).toBe(2 * values.length);
    }
  });

  it('takes exactly 3n + k + 3 steps', () => {
    for (const values of inputs(0, 15, 12, 6)) {
      const k = Math.max(...values);
      expect(countingSort.run(values)).toHaveLength(3 * values.length + k + 3);
    }
  });

  it('leaves the array untouched until the output is copied back', () => {
    for (const step of steps.slice(0, -2)) expect(step.values).toEqual(clrs);
  });

  it('sizes the count array to the largest value', () => {
    expect(countingSort.fact([2, 0, 1, 15], 0)).toEqual({ label: 'Count cells (k + 1)', value: 16 });
    expect(countingSort.run([2, 0, 1, 15])[0].counts!.cells).toHaveLength(16);
    expect(countingSort.run([0, 0])[0].counts!.cells).toHaveLength(1);
  });
});

describe('radix sort', () => {
  // The example used on the Wikipedia page for radix sort.
  const example = [170, 45, 75, 90, 802, 24, 2, 66];
  const steps = radixSort.run(example);

  it('gives the published order after each pass', () => {
    const afterPass = steps.filter((step) => step.line === 6).map((step) => step.values);
    expect(afterPass).toEqual([
      [170, 90, 802, 2, 24, 45, 75, 66],
      [802, 2, 24, 45, 66, 170, 75, 90],
      [2, 24, 45, 66, 75, 90, 170, 802],
    ]);
  });

  it('deals by the right digit', () => {
    const dealt = steps.filter((step) => step.line === 3);
    expect(dealt).toHaveLength(3 * example.length);
    // After the first eight deals every value sits in the bucket of its ones digit.
    const buckets = dealt[7].buckets!.map((bucket) => bucket.cards.map((card) => card.value));
    expect(buckets).toEqual([[170, 90], [], [802, 2], [], [24], [45, 75], [66], [], [], []]);
    expect(dealt[7].place).toBe(1);
    expect(dealt[8].place).toBe(10);
    expect(dealt[16].place).toBe(100);
  });

  it('never compares two values, and moves each value twice per pass', () => {
    for (const values of inputs(0, 999, 10, 9)) {
      const end = last(radixSort.run(values));
      expect(end.comparisons).toBe(0);
      expect(end.moves).toBe(2 * values.length * passCount(values));
    }
  });

  it('makes one pass per digit of the largest value', () => {
    expect(passCount([5, 3])).toBe(1);
    expect(passCount([5, 10])).toBe(2);
    expect(passCount([999, 1])).toBe(3);
    expect(passCount([0, 0])).toBe(0);
    expect(digitCount([0, 0])).toBe(1);
    expect(radixSort.run([0, 0, 0])).toHaveLength(2);
    expect(radixSort.run([100, 99]).filter((step) => step.line === 6)).toHaveLength(3);
  });
});

describe('bucket sort', () => {
  it('cuts 0 to 99 into equal ranges', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(bucketWidth)).toEqual([100, 50, 34, 25, 20, 17, 15, 13]);
    const buckets = bucketSort.run([0, 99], 3)[0].buckets!;
    expect(buckets.map((bucket) => bucket.range)).toEqual(['0 to 33', '34 to 67', '68 to 99']);
  });

  it('puts every value into the bucket whose range holds it', () => {
    for (const count of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const all = Array.from({ length: 12 }, (_, i) => (i * 9 + count) % 100);
      for (const step of bucketSort.run(all, count)) {
        for (const bucket of step.buckets!) {
          const [low, high] = bucket.range!.split(' to ').map(Number);
          for (const card of bucket.cards) {
            expect(card.value).toBeGreaterThanOrEqual(low);
            expect(card.value).toBeLessThanOrEqual(high);
          }
        }
      }
    }
    // The two ends of the range land in the first and the last bucket.
    for (const count of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const scattered = bucketSort.run([99, 0], count).filter((step) => step.line === 2);
      expect(last(scattered).buckets![0].cards.map((card) => card.value)).toContain(0);
      expect(last(scattered).buckets![count - 1].cards.map((card) => card.value)).toContain(99);
    }
  });

  it('does all its comparing in one bucket when the values crowd together', () => {
    const crowded = [44, 43, 42, 41, 40];
    const end = last(bucketSort.run(crowded, 5));
    // Five reversed values in one bucket: insertion sort needs 4 + 3 + 2 + 1 comparisons.
    expect(end.comparisons).toBe(10);
    // The same values spread over five buckets need none.
    expect(last(bucketSort.run([84, 63, 42, 21, 0], 5)).comparisons).toBe(0);
  });

  it('refuses a number of buckets that makes no sense', () => {
    expect(bucketSort.run([3, 1, 2], 0)).toEqual([]);
    expect(bucketSort.run([3, 1, 2], 2.5)).toEqual([]);
  });
});

describe('pointer labels', () => {
  it('joins names that point at the same position', () => {
    expect(joinPointers({ i: 3, j: 3, 'j − gap': 0 })).toEqual({ 'i, j': 3, 'j − gap': 0 });
    expect(joinPointers({ lo: 2, hi: 2 })).toEqual({ 'lo, hi': 2 });
    expect(joinPointers({ lo: 0, hi: 5 })).toEqual({ lo: 0, hi: 5 });
  });

  it('shell sort shows i and j together while j has not moved yet', () => {
    const first = shellSort.run([62, 83, 18, 53, 7, 17, 95, 86, 47, 69, 25, 28]).find((step) => step.compare.length > 0)!;
    expect(first.pointers).toEqual({ 'i, j': 6, 'j − gap': 0 });
  });
});

describe('notes say what the picture shows', () => {
  it('radix sort: 0 has a ones digit, and only short values lack a tens digit', () => {
    const notes = radixSort.run([0, 5, 10]).map((step) => step.note);
    expect(notes).toContain('The ones digit of 0 is 0. It joins the back of bucket 0.');
    expect(notes.some((note) => /no ones digit/.test(note))).toBe(false);
    expect(notes).toContain('5 has no tens digit, which counts as 0. It joins the back of bucket 0.');
    expect(notes).toContain('The tens digit of 10 is 1. It joins the back of bucket 1.');
  });

  it('radix and bucket sort name repeated values by their letter, as the cards do', () => {
    expect(radixSort.run([7, 7]).map((step) => step.note)).toContain('Bucket 7 holds 7a and 7b, in the order they arrived. Move them back to positions 0 and 1 in that order.');
    const bucket = bucketSort.run([41, 40, 41], 5).map((step) => step.note);
    expect(bucket).toContain('Insertion sort in bucket 2: 41a is not larger than 41b, so 41b stays where it is.');
  });

  it('shell sort only mentions earlier passes when there were some', () => {
    const gapOne = (values: number[]) => shellSort.run(values).find((step) => step.line === 1 && step.note.startsWith('Gap 1'))!.note;
    expect(gapOne([3, 2, 1])).not.toMatch(/earlier passes/);
    expect(gapOne([4, 3, 2, 1])).toMatch(/earlier passes/);
    // At gap 1 there are no sub-lists to speak of.
    expect(shellSort.run([1, 2]).some((step) => /sub-list/.test(step.note))).toBe(false);
  });

  it('counting sort says how many equal values are still to come', () => {
    const placing = countingSort.run([2, 1, 2, 2]).filter((step) => step.line === 7).map((step) => step.note);
    expect(placing).toEqual([
      'Put 2c at position 3 of the output. The 2 other 2s, further left in the array, will land just before it, so equal values keep their order.',
      'Put 2b at position 2 of the output. The other 2, further left in the array, will land just before it, so equal values keep their order.',
      'Put 1 at position 0 of the output.',
      'Put 2a at position 1 of the output.',
    ]);
  });

  it('bucket sort does not promise later buckets once the array is full', () => {
    const gathers = bucketSort.run([41, 40, 90], 5).filter((step) => step.line === 6).map((step) => step.note);
    expect(gathers[0]).toMatch(/every later bucket holds larger values/);
    expect(last(gathers)).toBe('Bucket 4 is sorted. Copy 90 back to position 2. That position is final, and the array is full again.');
  });
});

describe('reading the input box', () => {
  const limits = { count: 4, max: 15 };

  it('reads commas and spaces', () => {
    expect(parseValues('3, 1,4  1', limits)).toEqual({ values: [3, 1, 4, 1] });
    expect(parseValues('0', limits)).toEqual({ values: [0] });
  });

  it('explains what is wrong instead of throwing', () => {
    expect(parseValues('', limits).error).toMatch(/Enter some numbers/);
    expect(parseValues('  ,, ', limits).error).toMatch(/Enter some numbers/);
    expect(parseValues('1, 2, 3, 4, 5', limits).error).toMatch(/at most 4/);
    expect(parseValues('1, 16', limits).error).toMatch(/"16" is not a whole number from 0 to 15/);
    expect(parseValues('1, -2', limits).error).toMatch(/"-2"/);
    expect(parseValues('1, 2.5', limits).error).toMatch(/"2.5"/);
    expect(parseValues('1, abc', limits).error).toMatch(/"abc"/);
    expect(parseValues('1e1', limits).error).toMatch(/"1e1"/);
    expect(parseValues('99999999999999999999', limits).error).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Code samples and pages
// ---------------------------------------------------------------------------

describe('code samples', () => {
  const all = [...barSorts, ...cardSorts.map(([sort]) => sort)];

  it.each(all.map((sort) => [sort.name, sort] as const))('%s: every language marks the same pseudocode lines', (_name, sort) => {
    const lines = (source: string) => [...new Set(parseCode(source).flatMap((line) => (line.step === undefined ? [] : [line.step])))].sort((x, y) => x - y);
    const python = lines(sort.sources!.python);
    for (const step of python) expect(step).toBeLessThan(sort.pseudocode.length);
    // Every line of the pseudocode has code behind it.
    expect(python).toEqual(sort.pseudocode.map((_, i) => i));
    expect(lines(sort.sources!.java)).toEqual(python);
    expect(lines(sort.sources!.cpp)).toEqual(python);
    expect(lines(sort.sources!.c)).toEqual(python);
    for (const source of Object.values(sort.sources!)) expect(source.split('\n').length).toBeLessThanOrEqual(62);
  });
});

describe('the pack', () => {
  it('lists the six sorts under Sorting', () => {
    expect(topics.map((topic) => topic.id).sort()).toEqual(['bucket-sort', 'cocktail-sort', 'comb-sort', 'counting-sort', 'radix-sort', 'shell-sort']);
    for (const topic of topics) {
      expect(topic.group).toBe('Sorting');
      expect(topic.summary.length).toBeGreaterThan(20);
      expect(topic.summary.length).toBeLessThanOrEqual(190);
    }
  });

  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws', (_id, topic) => {
    const html = renderToString(topic.render());
    expect(html.length).toBeGreaterThan(200);
    expect(html).toContain(topic.name);
  });
});
