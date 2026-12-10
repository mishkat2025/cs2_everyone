// Tests for the array pack. The searches are checked against indexOf and the
// array techniques against brute force, on textbook examples and on many
// random inputs. Each page is also drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseCode, type Sources } from '../../dsa/code';
import type { Algorithm, ArrayStep } from '../../dsa/types';
import { topics } from './index';
import { kadanePseudocode, kadaneSources, runKadane } from './kadane';
import { parseRanges, parseSigned, show } from './parse';
import { prefixPseudocode, prefixSources, runPrefixSums } from './prefixSums';
import { exponentialSearch, interpolationSearch, jumpSearch, searches, ternarySearch } from './searches';
import { slidingWindow, twoPointers } from './windows';

// The pages are drawn without a browser, so nothing can press "next". This
// stand-in for the step player lets a test choose the step to draw.
const stage = vi.hoisted(() => ({ step: 0, total: 0 }));
vi.mock('../../hooks/usePlayer', () => ({
  usePlayer: (total: number) => {
    stage.total = total;
    const nothing = () => {};
    return { step: Math.min(stage.step, total), total, playing: false, speed: 1, setSpeed: nothing, goTo: nothing, next: nothing, previous: nothing, toggle: nothing };
  },
  usePlayerKeys: () => {},
}));

/** A small seeded random number generator (mulberry32), so a failing case can be repeated. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = seeded(2024);
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
const randomArray = (length: number, low: number, high: number) => Array.from({ length }, () => between(low, high));
const ascending = (values: number[]) => [...values].sort((x, y) => x - y);
const last = <T,>(list: T[]) => list[list.length - 1];

/** Where a search says the target is: the `found` of its closing step, or -1. */
const foundAt = (steps: ArrayStep[]) => last(steps).found ?? -1;

/** Every step must be drawable: positions inside the array, a real line of pseudocode, a readable note. */
function expectDrawable(algorithm: Algorithm, steps: ArrayStep[], length: number) {
  expect(steps.length).toBeGreaterThan(0);
  for (const step of steps) {
    for (const position of [...step.compare, ...step.sorted, ...Object.values(step.pointers)]) {
      expect(position).toBeGreaterThanOrEqual(0);
      expect(position).toBeLessThan(length);
    }
    expect(algorithm.pseudocode[step.line]).toBeDefined();
    expect(step.note.length).toBeGreaterThan(10);
    expect(step.note).not.toMatch(/NaN|Infinity|undefined/);
  }
}

describe.each(searches.map((search) => [search.name, search] as const))('%s', (_name, search) => {
  it('agrees with indexOf on 300 random sorted arrays, for values that are there and values that are not', () => {
    for (let round = 0; round < 300; round++) {
      const values = ascending(randomArray(between(1, 16), 1, 99));
      const targets = [...values, 0, 100, between(1, 99), between(1, 99), values[0] - 1, last(values) + 1];
      for (const target of targets) {
        const steps = search.run(values, target);
        const found = foundAt(steps);
        const label = `${search.id} on [${values}] looking for ${target}`;
        if (values.indexOf(target) === -1) expect(found, label).toBe(-1);
        else expect(values[found], label).toBe(target);
        expectDrawable(search, steps, values.length);
      }
    }
  });

  it('copes with one value, equal values and an empty array', () => {
    expect(foundAt(search.run([7], 7))).toBe(0);
    expect(foundAt(search.run([7], 3))).toBe(-1);
    expect(foundAt(search.run([7], 9))).toBe(-1);
    expect(foundAt(search.run([5, 5, 5, 5, 5], 6))).toBe(-1);
    expect(foundAt(search.run([5, 5, 5, 5, 5], 4))).toBe(-1);
    expect([0, 1, 2, 3, 4]).toContain(foundAt(search.run([5, 5, 5, 5, 5], 5)));
    expect(foundAt(search.run([], 5))).toBe(-1);
  });

  it('does not change the input array', () => {
    const values = [2, 4, 6, 8];
    search.run(values, 6);
    expect(values).toEqual([2, 4, 6, 8]);
  });

  it('opens on a run that finds its target in a handful of steps', () => {
    const values = ascending(search.defaultValues!.split(',').map(Number));
    const steps = search.run(values, Number(search.defaultTarget));
    expect(foundAt(steps)).toBe(values.indexOf(Number(search.defaultTarget)));
    expect(steps.length).toBeGreaterThanOrEqual(4);
    expect(steps.length).toBeLessThanOrEqual(40);
  });
});

describe('searches on textbook examples', () => {
  const fibonacci = [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610];

  it('jump search finds 55 at position 10 of the Fibonacci numbers, with blocks of 4', () => {
    const steps = jumpSearch.run(fibonacci, 55);
    expect(foundAt(steps)).toBe(10);
    // Blocks end at positions 3, 7 and 11; then positions 8, 9 and 10 are walked.
    expect(steps.flatMap((step) => step.compare)).toEqual([3, 7, 11, 8, 9, 10]);
    expect(last(steps).comparisons).toBe(6);
  });

  it('jump search always returns the first of several equal values', () => {
    for (let round = 0; round < 200; round++) {
      const values = ascending(randomArray(between(1, 16), 1, 9));
      const target = between(0, 10);
      expect(foundAt(jumpSearch.run(values, target))).toBe(values.indexOf(target));
    }
  });

  it('jump search never looks at more than about 2 × √n values', () => {
    for (let n = 1; n <= 16; n++) {
      const values = Array.from({ length: n }, (_, i) => 2 * i + 1);
      for (let target = 0; target <= 2 * n + 1; target++) {
        expect(last(jumpSearch.run(values, target)).comparisons).toBeLessThanOrEqual(2 * Math.ceil(Math.sqrt(n)) + 1);
      }
    }
  });

  it('interpolation search finds 18 at position 4 with its first guess', () => {
    const values = [10, 12, 13, 16, 18, 19, 20, 21, 22, 23, 24, 33, 35, 42, 47];
    const steps = interpolationSearch.run(values, 18);
    expect(foundAt(steps)).toBe(4);
    // 0 + (18 − 10) × (14 − 0) / (47 − 10) = 112 / 37 = 3.03, rounded down to 3; then 4.
    expect(steps.find((step) => step.line === 3)!.note).toContain('= 0 + 112 / 37 = 3.03, rounded down to 3');
    expect(last(steps).comparisons).toBe(2);
  });

  it('interpolation search lands on evenly spaced values in one look', () => {
    const values = Array.from({ length: 16 }, (_, i) => 10 + 5 * i);
    for (const [position, value] of values.entries()) {
      const steps = interpolationSearch.run(values, value);
      expect(foundAt(steps)).toBe(position);
      expect(last(steps).comparisons).toBe(1);
    }
  });

  it('interpolation search does not divide by zero when both ends are equal', () => {
    const steps = interpolationSearch.run([7, 7, 7, 7], 7);
    expect(foundAt(steps)).toBe(0);
    expect(steps.some((step) => step.line === 2)).toBe(true);
    expect(steps.every((step) => !/NaN|Infinity/.test(step.note))).toBe(true);
  });

  it('exponential search doubles the bound 1, 2, 4, then binary searches positions 2 to 4', () => {
    const steps = exponentialSearch.run([2, 3, 4, 10, 40], 10);
    expect(foundAt(steps)).toBe(3);
    expect(steps.filter((step) => step.line === 3).map((step) => step.pointers.bound)).toEqual([1, 2]);
    expect(steps.find((step) => step.line === 4)!.range).toEqual([2, 4]);
  });

  it('exponential search finds a target near the front in few looks, however long the array', () => {
    const values = Array.from({ length: 16 }, (_, i) => 3 * i + 1);
    expect(last(exponentialSearch.run(values, values[1])).comparisons).toBeLessThanOrEqual(4);
    expect(foundAt(exponentialSearch.run(values, values[15]))).toBe(15);
  });

  it('ternary search finds 5 in the numbers 1 to 10', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const steps = ternarySearch.run(values, 5);
    expect(foundAt(steps)).toBe(4);
    // First round: m1 = 0 + 3 and m2 = 9 − 3, and 5 is between the values there.
    expect(steps[1].pointers).toEqual({ low: 0, m1: 3, m2: 6, high: 9 });
    expect(steps[2].line).toBe(7);
  });

  it('ternary search shows how m1 and m2 are worked out, with the numbers', () => {
    const notes = ternarySearch.run([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 13).filter((step) => step.line === 2).map((step) => step.note);
    expect(notes[0]).toBe('(15 − 0) / 3 = 5. So m1 = 0 + 5 = 5 and m2 = 15 − 5 = 10.');
    // 11 to 15: (15 − 11) / 3 is 1.33, rounded down to 1.
    expect(notes[1]).toBe('(15 − 11) / 3 = 1, rounded down. So m1 = 11 + 1 = 12 and m2 = 15 − 1 = 14.');
    expect(ternarySearch.run([5, 10, 15], 10).find((step) => step.line === 2)!.note).toContain('(2 − 0) / 3 = 0, rounded down');
    expect(ternarySearch.run([5, 10, 15], 12).filter((step) => step.line === 2)[1].note).toBe('Only position 1 is left, so m1 and m2 both land on it.');
  });

  it('interpolation search creeps along bunched-up values one position at a time', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 99];
    const steps = interpolationSearch.run(values, 15);
    expect(foundAt(steps)).toBe(14);
    // Guesses land on 2, 4, 5, 6 ... 14: twelve looks where evenly spread values need one.
    expect(steps.filter((step) => step.pointers.pos !== undefined).map((step) => step.pointers.pos)).toEqual([2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(last(steps).comparisons).toBe(12);
  });

  it('ternary search keeps at most about a third of the range each round', () => {
    const values = Array.from({ length: 16 }, (_, i) => 2 * i + 2);
    for (let target = 0; target <= 34; target++) {
      const sizes = ternarySearch
        .run(values, target)
        .filter((step) => step.line === 2)
        .map((step) => step.range![1] - step.range![0] + 1);
      for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThanOrEqual(Math.ceil(sizes[i - 1] / 3));
    }
  });
});

describe('the ready-made inputs on the bars pages', () => {
  const onBars = [...searches, twoPointers, slidingWindow];
  /** What the bars page does with a preset: read the values (1 to 99, at most 16), sort them if needed, run. */
  const play = (algorithm: Algorithm, preset: { values: string; target?: string }) => {
    const parsed = preset.values.split(',').map((part) => Number(part.trim()));
    const values = algorithm.needsSorted ? ascending(parsed) : parsed;
    const target = Number(preset.target ?? algorithm.defaultTarget);
    return { values, target, parsed };
  };

  it.each(onBars.map((algorithm) => [algorithm.id, algorithm] as const))('%s has its own presets, each with a target that fits', (_id, algorithm) => {
    const presets = algorithm.presets ?? [];
    expect(presets.length).toBeGreaterThanOrEqual(3);
    expect(new Set(presets.map((preset) => preset.label)).size).toBe(presets.length);
    // The default input is one of the presets, so the visitor can get back to it.
    expect(presets.some((preset) => preset.values === algorithm.defaultValues && preset.target === algorithm.defaultTarget)).toBe(true);
    for (const preset of presets) {
      const { values, target, parsed } = play(algorithm, preset);
      expect(preset.target, preset.label).toMatch(/^\d+$/);
      expect(parsed.length, preset.label).toBeLessThanOrEqual(16);
      for (const value of parsed) {
        expect(Number.isInteger(value) && value >= 1 && value <= 99, `${preset.label}: ${value}`).toBe(true);
      }
      expect(algorithm.checkTarget?.(target, values), preset.label).toBeUndefined();
      const steps = algorithm.run(values, target);
      expect(steps.length, preset.label).toBeGreaterThan(0);
      expect(steps.length, preset.label).toBeLessThanOrEqual(120);
      expectDrawable(algorithm, steps, values.length);
    }
  });

  it('each search preset finds the target, or shows it missing, as its label says', () => {
    for (const search of searches) {
      for (const preset of search.presets!) {
        const { values, target } = play(search, preset);
        const missing = /Not in the array|Larger than every value/.test(preset.label);
        expect(foundAt(search.run(values, target)), `${search.id}: ${preset.label}`).toBe(missing ? -1 : values.indexOf(target));
      }
    }
  });

  it('the two pointers presets find a pair, except the one that says none adds up', () => {
    for (const preset of twoPointers.presets!) {
      const { values, target } = play(twoPointers, preset);
      expect(last(twoPointers.run(values, target)).sorted.length, preset.label).toBe(preset.label === 'No pair adds up' ? 0 : 2);
    }
  });

  it('opens each search on a run that shows more than one kind of step', () => {
    for (const search of searches) {
      const { values, target } = play(search, { values: search.defaultValues!, target: search.defaultTarget });
      const lines = new Set(search.run(values, target).map((step) => step.line));
      expect(lines.size, search.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('two pointers and the sliding window say what green means', () => {
    expect(twoPointers.doneLabel).toBe('Pair found');
    expect(slidingWindow.doneLabel).toBe('Best window');
    expect(twoPointers.checkTarget!(10, [5])).toMatch(/at least two values/);
    expect(twoPointers.checkTarget!(10, [5, 5])).toBeUndefined();
  });
});

describe('two pointers', () => {
  /** Whether any two different positions hold values that add up to the target. */
  const pairExists = (values: number[], target: number) =>
    values.some((x, i) => values.some((y, j) => i < j && x + y === target));

  it('finds 6 + 10 = 16 in the textbook example', () => {
    const values = ascending([1, 4, 45, 6, 10, -8]);
    const steps = twoPointers.run(values, 16);
    expect(last(steps).sorted).toEqual([3, 4]);
    expect(last(steps).note).toContain('6 + 10 = 16');
  });

  it('agrees with trying every pair on 500 random sorted arrays', () => {
    for (let round = 0; round < 500; round++) {
      const values = ascending(randomArray(between(1, 16), 1, 40));
      const target = between(0, 85);
      const steps = twoPointers.run(values, target);
      const pair = last(steps).sorted;
      const label = `[${values}] with target ${target}`;
      if (pairExists(values, target)) {
        expect(pair.length, label).toBe(2);
        expect(pair[0], label).toBeLessThan(pair[1]);
        expect(values[pair[0]] + values[pair[1]], label).toBe(target);
      } else {
        expect(pair, label).toEqual([]);
      }
      expectDrawable(twoPointers, steps, values.length);
      // Each step moves one pointer, so there are never more than n + 1 steps.
      expect(steps.length).toBeLessThanOrEqual(values.length + 1);
    }
  });

  it('shows the sum boxes on every step, so they keep their place while the run plays', () => {
    for (const target of [81, 62, 30, 10]) {
      const steps = twoPointers.run([4, 9, 13, 18, 22, 27, 31, 36, 40, 45, 52, 58], target);
      for (const step of steps) expect(step.aux?.[0].cells.length).toBe(4);
    }
    const before = twoPointers.run([4, 9, 13], 13)[0].aux![0].cells;
    expect(before.map((cell) => cell.value)).toEqual([4, 13, '?', 13]);
    const met = last(twoPointers.run([4, 9, 13], 100)).aux![0].cells;
    expect(met[2].value).toBe('no pair');
  });

  it('turns the two values green, in the bars and in the boxes, when they add up', () => {
    const final = last(twoPointers.run([2, 7, 11, 15], 9));
    expect(final.sorted).toEqual([0, 1]);
    expect(final.aux![0].cells.map((cell) => cell.state)).toEqual(['done', 'done', 'done', 'dim']);
  });

  it('never pairs a value with itself', () => {
    expect(last(twoPointers.run([5], 10)).sorted).toEqual([]);
    expect(last(twoPointers.run([3, 5, 8], 10)).sorted).toEqual([]);
    expect(last(twoPointers.run([5, 5], 10)).sorted).toEqual([0, 1]);
    expect(last(twoPointers.run([], 10)).sorted).toEqual([]);
  });
});

describe('sliding window', () => {
  const bruteForce = (values: number[], k: number) => {
    let best = -Infinity;
    for (let start = 0; start + k <= values.length; start++) {
      best = Math.max(best, values.slice(start, start + k).reduce((sum, value) => sum + value, 0));
    }
    return best;
  };
  /** The answer a run arrives at: the "best" box of its closing step. */
  const bestOf = (steps: ArrayStep[]) => last(steps).aux![0].cells.find((cell) => cell.sub === 'best')!.value;

  it('gets the textbook answers', () => {
    expect(bestOf(slidingWindow.run([100, 200, 300, 400], 2))).toBe(700);
    expect(bestOf(slidingWindow.run([1, 4, 2, 10, 23, 3, 1, 0, 20], 4))).toBe(39);
    expect(bestOf(slidingWindow.run([1, 4, 2, 10, 2, 3, 1, 0, 20], 3))).toBe(21);
  });

  it('agrees with adding up every window on 500 random arrays', () => {
    for (let round = 0; round < 500; round++) {
      const values = randomArray(between(1, 16), -30, 99);
      const k = between(1, values.length);
      const steps = slidingWindow.run(values, k);
      const best = bruteForce(values, k);
      expect(bestOf(steps), `[${values}] with k = ${k}`).toBe(best);
      // The closing step marks a window of k positions that really has that sum.
      const marked = ascending(last(steps).sorted);
      expect(marked.length).toBe(k);
      expect(marked[k - 1] - marked[0]).toBe(k - 1);
      expect(marked.reduce((sum, position) => sum + values[position], 0)).toBe(best);
      expectDrawable(slidingWindow, steps, values.length);
    }
  });

  it('shows the window as the range of every sliding step', () => {
    const steps = slidingWindow.run([12, 45, 7, 23, 56, 89, 34, 18], 3);
    for (const step of steps.filter((s) => s.line === 3)) {
      expect(step.range![1] - step.range![0]).toBe(2);
      expect(step.pointers.in).toBe(step.range![1]);
      expect(step.pointers.out).toBe(step.range![0] - 1);
    }
  });

  it('explains a window size that does not fit instead of failing', () => {
    for (const k of [0, -2, 9, 2.5, Number.NaN]) {
      const steps = slidingWindow.run([4, 8, 15, 16, 23, 42], k);
      expect(steps.length).toBe(1);
      expect(steps[0].note).toContain('from 1 to 6');
      // The page asks first, and shows the same words as an error above the picture.
      expect(slidingWindow.checkTarget!(k, [4, 8, 15, 16, 23, 42])).toContain('from 1 to 6');
    }
    for (let k = 1; k <= 6; k++) expect(slidingWindow.checkTarget!(k, [4, 8, 15, 16, 23, 42])).toBeUndefined();
  });

  it('keeps the first of several windows with the same sum', () => {
    const steps = slidingWindow.run([20, 10, 20, 10, 20, 10, 20], 2);
    expect(ascending(last(steps).sorted)).toEqual([0, 1]);
    expect(steps.filter((step) => step.line === 4).every((step) => step.note.includes('does not beat'))).toBe(true);
  });
});

describe("Kadane's algorithm", () => {
  /** The largest sum of any run, by adding up every run. */
  const bruteForce = (values: number[]) => {
    let best = -Infinity;
    for (let start = 0; start < values.length; start++) {
      let sum = 0;
      for (let end = start; end < values.length; end++) {
        sum += values[end];
        best = Math.max(best, sum);
      }
    }
    return best;
  };

  it('gets the textbook answers', () => {
    const classic = runKadane([-2, 1, -3, 4, -1, 2, 1, -5, 4]);
    expect([classic.best, classic.bestStart, classic.bestEnd]).toEqual([6, 3, 6]);
    expect(runKadane([-2, -3, 4, -1, -2, 1, 5, -3]).best).toBe(7);
    expect(runKadane([5, 4, -1, 7, 8]).best).toBe(23);
    expect(runKadane([1]).best).toBe(1);
  });

  it('picks the single largest value when every value is negative', () => {
    const trace = runKadane([-7, -3, -9, -2, -8, -5]);
    expect([trace.best, trace.bestStart, trace.bestEnd]).toEqual([-2, 3, 3]);
  });

  it('agrees with adding up every run on 1000 random arrays', () => {
    for (let round = 0; round < 1000; round++) {
      const values = randomArray(between(1, 16), -20, 20);
      const trace = runKadane(values);
      const label = `[${values}]`;
      expect(trace.best, label).toBe(bruteForce(values));
      // The run it reports really adds up to the answer.
      const run = values.slice(trace.bestStart, trace.bestEnd + 1);
      expect(run.reduce((sum, value) => sum + value, 0), label).toBe(trace.best);
      // Two steps for every value after the first, plus the opening and closing steps.
      expect(trace.steps.length).toBe(2 * values.length);
    }
  });

  it('keeps, at every position, the largest sum of a run ending there', () => {
    const values = [-2, 1, -3, 4, -1, 2, 1, -5, 4, 3, -6, 2];
    const { steps } = runKadane(values);
    expect(last(steps).ending).toEqual([-2, 1, -2, 4, 3, 5, 6, 1, 5, 8, 2, 4]);
    for (const step of steps) {
      expect(kadanePseudocode[step.line]).toBeDefined();
      expect(step.current).toBe(values.slice(step.runStart, step.i + 1).reduce((sum, value) => sum + value, 0));
      // The best is brought up to date by the second step at each position.
      const seen = step.kind === 'restart' || step.kind === 'extend' ? step.i : step.i + 1;
      expect(step.best).toBe(bruteForce(values.slice(0, seen)));
      expect(step.note).not.toMatch(/NaN|undefined/);
    }
  });

  it('marks the run it drops when it starts again', () => {
    const { steps } = runKadane([5, 4, -20, 6, 2]);
    const restart = steps.find((step) => step.kind === 'restart')!;
    expect(restart.i).toBe(3);
    expect(restart.dropped).toEqual([0, 2]);
    expect(restart.runStart).toBe(3);
  });

  it('returns no steps for an empty array', () => {
    expect(runKadane([]).steps).toEqual([]);
  });
});

describe('prefix sums', () => {
  const sumOf = (values: number[], low: number, high: number) => values.slice(low, high + 1).reduce((sum, value) => sum + value, 0);

  it('builds the running totals', () => {
    expect(runPrefixSums([3, 1, 4, 1, 5, 9, 2, 6], []).prefix).toEqual([0, 3, 4, 8, 9, 14, 23, 25, 31]);
  });

  it('answers the textbook range questions', () => {
    const trace = runPrefixSums([-2, 0, 3, -5, 2, -1], [
      { low: 0, high: 2 },
      { low: 2, high: 5 },
      { low: 0, high: 5 },
    ]);
    expect(trace.answers.map((answer) => answer.sum)).toEqual([1, -1, -3]);
  });

  it('agrees with adding the values directly on 500 random arrays', () => {
    for (let round = 0; round < 500; round++) {
      const values = randomArray(between(1, 12), -99, 99);
      const ranges = Array.from({ length: between(0, 4) }, () => {
        const low = between(0, values.length - 1);
        return { low, high: between(low, values.length - 1) };
      });
      const trace = runPrefixSums(values, ranges);
      trace.prefix.forEach((total, i) => expect(total).toBe(sumOf(values, 0, i - 1)));
      expect(trace.answers.map((answer) => answer.sum)).toEqual(ranges.map(({ low, high }) => sumOf(values, low, high)));
      for (const answer of trace.answers) expect(trace.prefix[answer.upper] - trace.prefix[answer.lower]).toBe(answer.sum);
      // One step for prefix[0], one per value, three per question.
      expect(trace.steps.length).toBe(1 + values.length + 3 * ranges.length);
      for (const step of trace.steps) {
        expect(prefixPseudocode[step.line]).toBeDefined();
        expect(step.note).not.toMatch(/NaN|undefined/);
      }
    }
  });

  it('fills the table one cell per step, then counts the answers', () => {
    const { steps } = runPrefixSums([5, 2, 8], [{ low: 1, high: 2 }]);
    expect(steps.map((step) => step.filled)).toEqual([1, 2, 3, 4, 4, 4, 4]);
    expect(steps.map((step) => step.answered)).toEqual([0, 0, 0, 0, 0, 0, 1]);
    expect(steps.map((step) => step.stage)).toEqual([undefined, undefined, undefined, undefined, 'ask', 'whole', 'answer']);
  });

  it('skips a range that does not fit rather than reading outside the table', () => {
    const trace = runPrefixSums([1, 2, 3], [
      { low: 2, high: 5 },
      { low: -1, high: 1 },
      { low: 2, high: 1 },
      { low: 0, high: 2 },
    ]);
    expect(trace.answers).toEqual([{ low: 0, high: 2, sum: 6, upper: 3, lower: 0 }]);
  });
});

describe('reading the input', () => {
  it('reads signed whole numbers', () => {
    expect(parseSigned('4, -1, 2', 16).values).toEqual([4, -1, 2]);
    expect(parseSigned(' 7  -3,+5 ', 16).values).toEqual([7, -3, 5]);
    expect(parseSigned('−4, 0, -0', 16).values).toEqual([-4, 0, 0]);
  });

  it('explains what is wrong with a bad list', () => {
    expect(parseSigned('', 16).error).toMatch(/Enter some whole numbers/);
    expect(parseSigned('1, two, 3', 16).error).toContain('"two"');
    expect(parseSigned('1.5', 16).error).toContain('"1.5"');
    expect(parseSigned('100', 16).error).toContain('"100"');
    expect(parseSigned('1e1', 16).error).toContain('"1e1"');
    expect(parseSigned(Array(17).fill('1').join(','), 16).error).toMatch(/at most 16/);
  });

  it('reads ranges in several spellings', () => {
    expect(parseRanges('2-5, 0..9; 4, 1 to 3', 10, 4).ranges).toEqual([
      { low: 2, high: 5 },
      { low: 0, high: 9 },
      { low: 4, high: 4 },
      { low: 1, high: 3 },
    ]);
  });

  it('explains what is wrong with a bad range', () => {
    expect(parseRanges('', 10, 4).error).toMatch(/at least one range/);
    expect(parseRanges('5-2', 10, 4).error).toMatch(/smaller one first/);
    expect(parseRanges('2-10', 10, 4).error).toMatch(/last position is 9/);
    expect(parseRanges('a-b', 10, 4).error).toContain('"a-b"');
    expect(parseRanges('1-2, 1-2, 1-2, 1-2, 1-2', 10, 4).error).toMatch(/at most 4/);
  });

  it('writes negative numbers with a real minus sign', () => {
    expect(show(-5)).toBe('−5');
    expect(show(5)).toBe('5');
    expect(show(0)).toBe('0');
  });
});

describe('the code in four languages', () => {
  const samples: [string, Sources, string[]][] = [
    ...[...searches, twoPointers, slidingWindow].map((a): [string, Sources, string[]] => [a.id, a.sources!, a.pseudocode]),
    ['kadane', kadaneSources, kadanePseudocode],
    ['prefix-sums', prefixSources, prefixPseudocode],
  ];

  it.each(samples)('%s marks every line of pseudocode in every language, and no line that does not exist', (_id, sources, pseudocode) => {
    for (const language of ['python', 'java', 'cpp', 'c'] as const) {
      const marked = new Set(parseCode(sources[language]).flatMap((line) => (line.step === undefined ? [] : [line.step])));
      expect([...marked].sort((x, y) => x - y), language).toEqual(pseudocode.map((_, i) => i));
    }
  });
});

describe('the pages', () => {
  it('lists the eight topics under their ids and groups', () => {
    expect(topics.map((topic) => [topic.id, topic.name, topic.group])).toEqual([
      ['jump-search', 'Jump search', 'Searching'],
      ['interpolation-search', 'Interpolation search', 'Searching'],
      ['exponential-search', 'Exponential search', 'Searching'],
      ['ternary-search', 'Ternary search', 'Searching'],
      ['two-pointers', 'Two pointers', 'Arrays'],
      ['sliding-window', 'Sliding window', 'Arrays'],
      ['kadane', "Kadane's algorithm", 'Arrays'],
      ['prefix-sums', 'Prefix sums', 'Arrays'],
    ]);
    for (const topic of topics) {
      expect(topic.summary.length, topic.id).toBeGreaterThan(40);
      expect(topic.summary.length, topic.id).toBeLessThanOrEqual(180);
    }
  });

  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws', (_id, topic) => {
    stage.step = 0;
    const html = renderToString(topic.render());
    expect(html.length).toBeGreaterThan(200);
    expect(html).toContain(topic.name.replace("'", '&#x27;'));
    expect(html).toContain('Step by step');
    expect(html).toContain('How it works');
  });

  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws every step of its opening run', (_id, topic) => {
    stage.step = 0;
    const opening = renderToString(topic.render());
    const total = stage.total;
    // The default input should give a run worth watching.
    expect(total).toBeGreaterThanOrEqual(5);
    expect(total).toBeLessThanOrEqual(120);
    const seen = new Set([opening]);
    for (stage.step = 1; stage.step <= total; stage.step++) {
      const html = renderToString(topic.render());
      expect(html.length).toBeGreaterThan(200);
      expect(html).not.toMatch(/NaN|undefined|\[object Object\]/);
      seen.add(html);
    }
    stage.step = 0;
    // Every step changes the page: no two steps draw the same thing.
    expect(seen.size).toBe(total + 1);
  });

  it('offers the presets of each bars page and says what green means', () => {
    stage.step = 0;
    const page = (id: string) => renderToString(topics.find((topic) => topic.id === id)!.render());
    expect(page('two-pointers')).toContain('Pair in the middle');
    expect(page('two-pointers')).toContain('Pair found');
    expect(page('sliding-window')).toContain('Best window');
    expect(page('interpolation-search')).toContain('Bunched up');
  });

  it('shows the answers of the opening runs on their last step', () => {
    const lastStepOf = (id: string) => {
      stage.step = 1000;
      const html = renderToString(topics.find((topic) => topic.id === id)!.render());
      stage.step = 0;
      return html;
    };
    expect(lastStepOf('jump-search')).toContain('85 is the target. Found at position 14.');
    expect(lastStepOf('interpolation-search')).toContain('Position 9 holds 47, the target. Found.');
    expect(lastStepOf('exponential-search')).toContain('The middle value 85 is the target. Found at position 14.');
    expect(lastStepOf('ternary-search')).toContain('m1 holds 77, the target. Found at position 13.');
    expect(lastStepOf('two-pointers')).toContain('36 + 45 = 81, the target. The pair is at positions 7 and 9.');
    expect(lastStepOf('sliding-window')).toContain('The largest sum of 4 neighbours is 274, at positions 3 to 6.');
    expect(lastStepOf('kadane')).toContain('The largest sum of any run is 8, from positions 3 to 9.');
    expect(lastStepOf('prefix-sums')).toContain('prefix[7] − prefix[6] = 38 − 31 = 7');
  });
});
