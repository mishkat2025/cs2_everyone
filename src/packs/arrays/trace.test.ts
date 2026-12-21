// Trace adapters of the array pack: each trace says the same as the topic's own steps (the shared contract),
// its result is the generator's own final answer, its counters never go down and agree with a count made here
// from the step events, and every answer is checked against reference code written in this file (indexOf,
// trying every pair, every window and every run, adding up directly), never against the pack's own helpers.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AlgorithmPage } from '../../dsa/AlgorithmPage';
import type { Algorithm, ArrayStep } from '../../dsa/types';
import { expectTraceContract } from '../../engine/contract';
import type { Trace } from '../../engine/trace';
import { runKadane } from './kadane';
import { parseRanges, parseSigned, type Range } from './parse';
import { runPrefixSums } from './prefixSums';
import { exponentialSearch, interpolationSearch, jumpSearch, ternarySearch } from './searches';
import { barsTraces, kadaneTrace, prefixTrace, searchTrace, slidingWindowTrace, twoPointersTrace } from './trace';
import { slidingWindow, twoPointers } from './windows';

/** A small seeded random number source (mulberry32), so a failing case can be repeated. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = seeded(8008);
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
const randomArray = (length: number, low: number, high: number) => Array.from({ length }, () => between(low, high));
const numbers = (text: string) => text.split(',').map((part) => Number(part.trim()));
const ascending = (values: number[]) => [...values].sort((x, y) => x - y);

/** Counters never go down from one step to the next, and the last ones are the result's. */
function expectCountersRise(trace: Trace<unknown, unknown, unknown>) {
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    for (const [name, value] of Object.entries(step.counters)) expect(value, name).toBeGreaterThanOrEqual(before[name] ?? 0);
    before = step.counters;
  }
  expect(trace.result.stats).toEqual(before);
}

/** What the page does before running a bars algorithm: sort first when the algorithm needs it. */
const pageValues = (algorithm: Algorithm, values: number[]) => (algorithm.needsSorted ? ascending(values) : values);
function runBars(algorithm: Algorithm, values: number[], target: number) {
  const input = pageValues(algorithm, values);
  const steps = algorithm.run(input, target);
  return { input, steps, trace: barsTraces[algorithm.id](input, steps, target) };
}

/** The page refuses empty and invalid input with a readable message and draws no player. */
function expectRefused(algorithm: Algorithm, values: string, message: RegExp) {
  const html = renderToString(createElement(AlgorithmPage, { algorithm: { ...algorithm, defaultValues: values }, makeTrace: barsTraces[algorithm.id] }));
  expect(html).toMatch(message);
  expect(html).toContain('Fix the input above to see the steps.');
  expect(html).not.toContain('step by step"');
}

// ---------------------------------------------------------------- Searches

/** Independent count of the comparisons each search makes, from the step events in order. */
const searchComparisons: Record<string, (steps: ArrayStep[]) => number> = {
  // Every jump and every walk step looks at exactly one value.
  'jump-search': (steps) => steps.filter((step) => step.compare.length > 0).length,
  // The guess steps (lines 2 and 3) only work out a position; lines 4 to 6 compare its value with the target.
  'interpolation-search': (steps) => steps.filter((step) => [4, 5, 6].includes(step.line)).length,
  // Position 0, each doubling, the stop and each binary search step look at one value.
  'exponential-search': (steps) => steps.filter((step) => step.compare.length > 0).length,
  // Each round (line 2) looks at m1, then at m2 unless m1 was the target or both are the same position.
  'ternary-search': (steps) =>
    steps.reduce((total, step, i) => {
      if (step.line !== 2) return total;
      const { m1, m2 } = step.pointers;
      return total + (steps[i + 1]?.line === 3 || m1 === m2 ? 1 : 2);
    }, 0),
};

describe.each([
  ['jump-search', jumpSearch],
  ['interpolation-search', interpolationSearch],
  ['exponential-search', exponentialSearch],
  ['ternary-search', ternarySearch],
] as const)('%s trace', (id, search) => {
  const defaults = numbers(search.defaultValues!);
  const defaultTarget = Number(search.defaultTarget);

  it.each([
    ['default', defaults, defaultTarget],
    ['not in the array', defaults, 50],
    ['duplicates of the target', [4, 9, 9, 9, 9, 15, 22], 9],
  ])('keeps the contract: %s', (_, values, target) => {
    const { steps, trace } = runBars(search, values, target);
    expectTraceContract(trace, id, steps);
    expectCountersRise(trace);
  });

  /** The reference: the answer agrees with indexOf, the comparisons with a count from the step events. */
  function check(values: number[], target: number) {
    const { input, steps, trace } = runBars(search, values, target);
    const found = steps.at(-1)!.found;
    if (input.includes(target)) {
      expect(found, `${target} in ${input}`).toBeDefined();
      expect(input[found!]).toBe(target);
      // Jump search walks forwards through one block, so it always stops at the first of several equal values.
      if (id === 'jump-search') expect(found).toBe(input.indexOf(target));
      expect(trace.result.summary).toBe(`Found ${target} at position ${found}. It took ${steps.at(-1)!.comparisons} comparison${steps.at(-1)!.comparisons === 1 ? '' : 's'}.`);
    } else {
      expect(found, `${target} not in ${input}`).toBeUndefined();
      expect(trace.result.summary).toMatch(new RegExp(`^${target} is not in the array\\.`));
    }
    expect(trace.steps.filter((step) => step.event && (step.event as { type: string }).type === 'found').length).toBe(found === undefined ? 0 : 1);
    expect(trace.result.stats.comparisons).toBe(searchComparisons[id](steps));
    expectCountersRise(trace);
  }

  it('agrees with indexOf on the named edge cases', () => {
    check([42], 42); // a single value, found
    check([42], 7); // a single value, missing
    check(defaults, 1); // smaller than every value
    check(defaults, 99); // larger than every value
    check(defaults, defaults[0]); // the first value
    check(defaults, defaults.at(-1)!); // the last value
    check([5, 5, 5, 5, 5, 5], 5); // every value is the target
    check([3, 7, 7, 7, 12, 12, 30], 12); // duplicates of the target
    check([3, 7, 7, 7, 12, 12, 30], 8); // missing, between duplicates
  });

  it('agrees with indexOf on 300 random arrays, for values that are there and values that are not', () => {
    for (let run = 0; run < 300; run++) {
      const values = randomArray(between(1, 16), 1, 99);
      check(values, values[between(0, values.length - 1)]);
      check(values, between(1, 99));
    }
  });

  it('ends on the generator’s own answer', () => {
    const { steps, trace } = runBars(search, defaults, defaultTarget);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1));
    expect(trace.steps.at(-1)!.a11y).toBe(steps.at(-1)!.note);
    expect(trace.result.summary).toContain(`position ${steps.at(-1)!.found}`);
  });

  it('refuses empty and invalid input on the page', () => {
    expectRefused(search, '', /Enter some numbers/);
    expectRefused(search, '4, x, 9', /is not a whole number/);
  });
});

describe('searchTrace on an empty array', () => {
  it('says there is nothing to find, as the generator does', () => {
    const steps = jumpSearch.run([], 5);
    const trace = searchTrace('jump-search', [], steps, 5);
    expect(trace.result.summary).toBe(steps[0].note);
  });
});

// ---------------------------------------------------------------- Two pointers

/** The reference: try every pair i < j. */
function anyPair(values: number[], target: number) {
  for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) if (values[i] + values[j] === target) return true;
  return false;
}

describe('two-pointers trace', () => {
  const defaults = numbers(twoPointers.defaultValues!);

  it.each([
    ['default', defaults, Number(twoPointers.defaultTarget)],
    ['no pair adds up', defaults, 30],
    ['two equal values', [5, 5, 12, 20, 31], 10],
  ])('keeps the contract: %s', (_, values, target) => {
    const { steps, trace } = runBars(twoPointers, values, target);
    expectTraceContract(trace, 'two-pointers', steps);
    expectCountersRise(trace);
  });

  function check(values: number[], target: number) {
    const { input, steps, trace } = runBars(twoPointers, values, target);
    const last = steps.at(-1)!;
    const expected = anyPair(input, target);
    expect(last.line === 3, `${input} target ${target}`).toBe(expected);
    if (expected) {
      const { left, right } = last.pointers;
      expect(left).toBeLessThan(right);
      expect(input[left] + input[right]).toBe(target);
      expect(trace.result.summary).toContain(`the pair is at positions ${left} and ${right}`);
    } else {
      expect(trace.result.summary).toMatch(new RegExp(`^No two values add up to ${target}\\.`));
    }
    // Sums: one for every step that compares a sum with the target (lines 3, 4, 5).
    expect(trace.result.stats.sums).toBe(steps.filter((step) => [3, 4, 5].includes(step.line)).length);
    // Pointer moves: one for every "too small" or "too big" step (each moves exactly one pointer).
    expect(trace.result.stats.pointerMoves).toBe(steps.filter((step) => step.line === 4 || step.line === 5).length);
    expectCountersRise(trace);
  }

  it('agrees with trying every pair on the named cases and 500 random arrays', () => {
    check([4, 9], 13);
    check([4, 9], 14);
    check([5, 5, 12, 20, 31], 10);
    check(defaults, 62); // the pair at the two ends
    check(defaults, 1); // smaller than any pair
    check(defaults, 200); // larger than any pair
    for (let run = 0; run < 500; run++) {
      const values = randomArray(between(2, 16), 1, 99);
      check(values, between(2, 198));
      const i = between(0, values.length - 2);
      check(values, ascending(values)[i] + ascending(values)[i + 1]);
    }
  });

  it('ends on the generator’s own answer, with the event that says a pair was found', () => {
    const { steps, trace } = runBars(twoPointers, defaults, 81);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1));
    expect(trace.steps.at(-1)!.event).toEqual({ type: 'pair', left: 7, right: 9, sum: 81 });
    expect(trace.result.summary).toBe('36 + 45 = 81: the pair is at positions 7 and 9. It took 10 sums and 9 pointer moves.');
  });

  it('refuses fewer than two values and invalid input on the page', () => {
    expectRefused(twoPointers, '', /Enter some numbers/);
    expectRefused(twoPointers, '12', /A pair needs at least two values/);
  });

  it('wraps the single explanation step the generator gives for fewer than two values', () => {
    const steps = twoPointers.run([7], 7);
    const trace = twoPointersTrace([7], steps, 7);
    expectTraceContract(trace, 'two-pointers', steps);
    expect(trace.result.summary).toBe(steps[0].note);
  });
});

// ---------------------------------------------------------------- Sliding window

/** The reference: add up every window of k from scratch; the first of several equal sums wins. */
function bestWindow(values: number[], k: number) {
  let best = -Infinity;
  let start = -1;
  for (let i = 0; i + k <= values.length; i++) {
    const sum = values.slice(i, i + k).reduce((total, value) => total + value, 0);
    if (sum > best) [best, start] = [sum, i];
  }
  return { best, start };
}

describe('sliding-window trace', () => {
  const defaults = numbers(slidingWindow.defaultValues!);

  it.each([
    ['default', defaults, Number(slidingWindow.defaultTarget)],
    ['a tie keeps the first', [20, 10, 20, 10, 20, 10, 20], 2],
    ['window as wide as the array', [12, 30, 7, 25, 18, 9], 6],
  ])('keeps the contract: %s', (_, values, k) => {
    const { steps, trace } = runBars(slidingWindow, values, k);
    expectTraceContract(trace, 'sliding-window', steps);
    expectCountersRise(trace);
  });

  function check(values: number[], k: number) {
    const { steps, trace } = runBars(slidingWindow, values, k);
    const { best, start } = bestWindow(values, k);
    const last = steps.at(-1)!;
    expect(last.range, `${values} k ${k}`).toEqual([start, start + k - 1]);
    expect(trace.steps.at(-1)!.event).toEqual({ type: 'done', best, range: [start, start + k - 1] });
    expect(trace.result.summary).toContain(` is ${best}, at `);
    // Slides: one for each window after the first. Comparisons: one with the best after each slide.
    expect(trace.result.stats.slides).toBe(values.length - k);
    expect(trace.result.stats.comparisons).toBe(steps.filter((step) => step.line === 4).length);
    expect(trace.result.stats.comparisons).toBe(values.length - k);
    expectCountersRise(trace);
  }

  it('agrees with adding up every window on the named cases and 500 random arrays', () => {
    check([42], 1);
    check([20, 10, 20, 10, 20, 10, 20], 2);
    check(defaults, 1);
    check(defaults, defaults.length);
    for (let run = 0; run < 500; run++) {
      const values = randomArray(between(1, 16), 1, 99);
      check(values, between(1, values.length));
    }
  });

  it('marks only the slides that beat the best as better', () => {
    const { trace } = runBars(slidingWindow, defaults, 4);
    const better = trace.steps.filter((step) => (step.event as { type: string; better?: boolean }).better).map((step) => step.change.note);
    expect(better.length).toBeGreaterThan(0);
    for (const note of better) expect(note).toMatch(/beats the best so far/);
  });

  it('ends on the generator’s own answer', () => {
    const { steps, trace } = runBars(slidingWindow, defaults, 4);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1));
    expect(trace.result.summary).toBe('The largest sum of 4 neighbours is 274, at positions 3 to 6. It took 8 slides and 8 comparisons.');
  });

  it('refuses empty input and a window that does not fit on the page', () => {
    expectRefused(slidingWindow, '', /Enter some numbers/);
    const html = renderToString(createElement(AlgorithmPage, { algorithm: { ...slidingWindow, defaultValues: '4, 8', defaultTarget: '5' }, makeTrace: barsTraces['sliding-window'] }));
    expect(html).toMatch(/The window size must be a whole number from 1 to 2/);
    expect(html).toContain('Fix the input above to see the steps.');
  });

  it('wraps the single explanation step the generator gives for a window that does not fit', () => {
    const steps = slidingWindow.run([4, 8], 5);
    const trace = slidingWindowTrace([4, 8], steps, 5);
    expectTraceContract(trace, 'sliding-window', steps);
    expect(trace.result.summary).toBe(steps[0].note);
  });
});

// ---------------------------------------------------------------- Kadane

/** The reference: add up every run i ≤ j; the first of several equal sums (by start, then end) wins. */
function bestRun(values: number[]) {
  let best = -Infinity;
  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    for (let j = i; j < values.length; j++) {
      sum += values[j];
      best = Math.max(best, sum);
    }
  }
  return best;
}
const sumOf = (values: number[], low: number, high: number) => values.slice(low, high + 1).reduce((total, value) => total + value, 0);

describe('kadane trace', () => {
  const DEFAULT = [-2, 1, -3, 4, -1, 2, 1, -5, 4, 3, -6, 2];

  it.each([
    ['default', DEFAULT],
    ['all negative', [-7, -3, -9, -2, -8, -5]],
    ['a single value', [-4]],
  ])('keeps the contract: %s', (_, values) => {
    const run = runKadane(values);
    const trace = kadaneTrace(run);
    expectTraceContract(trace, 'kadane', run.steps);
    expect(trace.initial).toBeNull();
    expectCountersRise(trace);
  });

  function check(values: number[]) {
    const run = runKadane(values);
    const trace = kadaneTrace(run);
    const best = bestRun(values);
    expect(run.best, `${values}`).toBe(best);
    // The range shown is a real run with that sum.
    expect(run.bestStart).toBeLessThanOrEqual(run.bestEnd);
    expect(sumOf(values, run.bestStart, run.bestEnd)).toBe(best);
    expect(trace.result.summary).toMatch(/^The largest sum of any run is /);
    // Counters from the step events: every value looked at, one restart per restart step, one per new best.
    expect(trace.result.stats).toEqual({
      valuesSeen: values.length,
      restarts: run.steps.filter((step) => step.kind === 'restart').length,
      newBest: run.steps.filter((step) => step.kind === 'best').length,
    });
    expectCountersRise(trace);
  }

  it('agrees with adding up every run on the named cases and 1000 random arrays', () => {
    check(DEFAULT);
    check([-7, -3, -9, -2, -8, -5]); // all negative: the single largest value
    check([3, 8, 2, 6, 4, 7]); // all positive: the whole array
    check([0, 0, 0]);
    check([5]);
    check([-5]);
    for (let run = 0; run < 1000; run++) check(randomArray(between(1, 16), -99, 99));
  });

  it('picks the single largest value when every value is negative', () => {
    const run = runKadane([-7, -3, -9, -2, -8, -5]);
    expect([run.best, run.bestStart, run.bestEnd]).toEqual([-2, 3, 3]);
    expect(kadaneTrace(run).result.summary).toContain('is −2, from position 3.');
  });

  it('ends on the generator’s own answer and says where the run is after it changes', () => {
    const run = runKadane(DEFAULT);
    const trace = kadaneTrace(run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toBe(
      'The largest sum of any run is 8, from positions 3 to 9. Each of the 12 values was looked at once, and the run started again 2 times.',
    );
    const restart = trace.steps.find((step) => step.event.type === 'restart')!;
    expect(restart.a11y).toMatch(/The current run is position \d+, with sum /);
  });

  it('refuses empty and invalid input before any step is made', () => {
    expect(parseSigned('', 16).error).toMatch(/Enter some whole numbers/);
    expect(parseSigned('4, x', 16).error).toMatch(/is not a whole number/);
    expect(parseSigned('4, 100', 16).error).toMatch(/is not a whole number from/);
  });
});

// ---------------------------------------------------------------- Prefix sums

describe('prefix-sums trace', () => {
  const DEFAULT = [5, 2, 8, 3, 9, 4, 7, 1, 6, 3];
  const ranges = (text: string, n: number) => parseRanges(text, n, 4).ranges!;

  it.each([
    ['default', DEFAULT, '2-5, 0-9, 6-6'],
    ['negative values', [-4, 7, -2, -9, 3], '0-4, 1-3'],
    ['a single value', [6], '0-0'],
  ])('keeps the contract: %s', (_, values, text) => {
    const run = runPrefixSums(values, ranges(text, values.length));
    const trace = prefixTrace(run);
    expectTraceContract(trace, 'prefix-sums', run.steps);
    expect(trace.initial).toBeNull();
    expectCountersRise(trace);
  });

  function check(values: number[], questions: Range[]) {
    const run = runPrefixSums(values, questions);
    const trace = prefixTrace(run);
    // Every prefix against direct summation.
    expect(run.prefix.length).toBe(values.length + 1);
    run.prefix.forEach((cell, i) => expect(cell, `prefix[${i}] of ${values}`).toBe(sumOf(values, 0, i - 1)));
    // Every range question against direct summation.
    expect(run.answers.map(({ low, high, sum }) => [low, high, sum])).toEqual(questions.map(({ low, high }) => [low, high, sumOf(values, low, high)]));
    // Counters from the step events: n + 1 cells, n additions, one subtraction per question.
    expect(trace.result.stats).toEqual({ cellsFilled: values.length + 1, additions: values.length, subtractions: questions.length });
    expect(trace.result.stats.additions).toBe(run.steps.filter((step) => step.phase === 'build' && step.line === 2).length);
    expect(trace.result.stats.subtractions).toBe(run.steps.filter((step) => step.stage === 'answer').length);
    expectCountersRise(trace);
  }

  it('agrees with adding up directly on the named cases and 500 random arrays', () => {
    check(DEFAULT, ranges('2-5, 0-9, 6-6', 10));
    check([-4, 7, -2, -9, 3], ranges('0-4, 1-3, 4-4, 0-0', 5));
    check([0], ranges('0-0', 1));
    for (let run = 0; run < 500; run++) {
      const values = randomArray(between(1, 12), -99, 99);
      const questions = Array.from({ length: between(1, 4) }, () => {
        const low = between(0, values.length - 1);
        return { low, high: between(low, values.length - 1) };
      });
      check(values, questions);
    }
  });

  it('ends on the generator’s own answer and says the whole table once it is built', () => {
    const run = runPrefixSums(DEFAULT, ranges('2-5, 0-9, 6-6', 10));
    const trace = prefixTrace(run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toBe(
      'The prefix table is 0, 5, 7, 15, 18, 27, 31, 38, 39, 45, 48. From it, the sum of positions 2 to 5 is 24; the sum of positions 0 to 9 is 48; the sum of position 6 is 7.',
    );
    expect(trace.steps[DEFAULT.length].a11y).toMatch(/The table is now 0, 5, 7, 15, 18, 27, 31, 38, 39, 45, 48\.$/);
  });

  it('refuses empty and invalid input before any step is made', () => {
    expect(parseSigned('', 12).error).toMatch(/Enter some whole numbers/);
    expect(parseRanges('', 10, 4).error).toMatch(/Enter at least one range/);
    expect(parseRanges('5-2', 10, 4).error).toMatch(/first position is after the second/);
    expect(parseRanges('3-10', 10, 4).error).toMatch(/goes past the end/);
  });
});

// ---------------------------------------------------------------- Checker's extra cases

describe('array pack traces on adversarial inputs (checker)', () => {
  /** The reference for a search: found means a[found] is the target, not found means the target is absent. */
  function expectSearch(search: Algorithm, values: number[], target: number) {
    const { input, steps, trace } = runBars(search, values, target);
    expectTraceContract(trace, search.id, steps);
    const found = steps.at(-1)!.found;
    if (input.some((value) => value === target)) expect(input[found!], `${search.id} ${input} ${target}`).toBe(target);
    else expect(found, `${search.id} ${input} ${target}`).toBeUndefined();
    return found;
  }

  it('jump-search, interpolation-search, exponential-search, ternary-search: bunched values, repeated runs, a target past both ends', () => {
    for (const search of [jumpSearch, interpolationSearch, exponentialSearch, ternarySearch]) {
      expectSearch(search, [1, 2, 3, 4, 99], 99);
      expectSearch(search, [1, 2, 3, 4, 99], 50);
      expectSearch(search, [1, 1, 2, 2, 2, 3], 2);
      expectSearch(search, [1, 1, 2, 2, 2, 3], 0);
      expectSearch(search, [1, 1, 2, 2, 2, 3], 4);
      expectSearch(search, [99, 1], 1); // the page sorts first
    }
    // Jump search walks forwards through one block, so it stops at the first 2.
    expect(expectSearch(jumpSearch, [1, 1, 2, 2, 2, 3], 2)).toBe(2);
  });

  it('two-pointers: all values equal, with and without a pair', () => {
    for (const [target, pair] of [[2, true], [3, false]] as const) {
      const { input, steps, trace } = runBars(twoPointers, [1, 1, 1, 1], target);
      expectTraceContract(trace, 'two-pointers', steps);
      expect(steps.at(-1)!.line === 3).toBe(pair);
      if (pair) expect(input[steps.at(-1)!.pointers.left] + input[steps.at(-1)!.pointers.right]).toBe(target);
    }
  });

  it('sliding-window: every window has the same sum, so the first one is kept', () => {
    const { steps, trace } = runBars(slidingWindow, [7, 7, 7, 7, 7], 2);
    expectTraceContract(trace, 'sliding-window', steps);
    expect(trace.steps.at(-1)!.event).toEqual({ type: 'done', best: 14, range: [0, 1] });
    expect(trace.steps.some((step) => (step.event as { better?: boolean }).better)).toBe(false);
  });

  it('kadane: ties and zeros', () => {
    for (const [values, best] of [
      [[2, -2, 2], 2],
      [[0, -1, 0], 0],
      [[-1, 0, -1], 0],
      [[1, -1, 1, -1, 1], 1],
    ] as const) {
      const run = runKadane([...values]);
      const trace = kadaneTrace(run);
      expectTraceContract(trace, 'kadane', run.steps);
      expect(run.best).toBe(best);
      expect(sumOf([...values], run.bestStart, run.bestEnd)).toBe(best);
    }
  });

  it('prefix-sums: all zeros and overlapping questions', () => {
    const values = [0, 0, 0, 0];
    const run = runPrefixSums(values, [{ low: 0, high: 3 }, { low: 1, high: 2 }, { low: 1, high: 3 }]);
    expectTraceContract(prefixTrace(run), 'prefix-sums', run.steps);
    expect(run.prefix).toEqual([0, 0, 0, 0, 0]);
    expect(run.answers.map(({ sum }) => sum)).toEqual([0, 0, 0]);
  });
});

describe('array pack pages show the steps as text inside the step-by-step region (checker)', () => {
  it.each([
    ['jump-search', 'Jump search'],
    ['interpolation-search', 'Interpolation search'],
    ['exponential-search', 'Exponential search'],
    ['ternary-search', 'Ternary search'],
    ['two-pointers', 'Two pointers'],
    ['sliding-window', 'Sliding window'],
    ['kadane', 'Kadane&#x27;s algorithm'],
    ['prefix-sums', 'Prefix sums'],
  ])('%s', async (id, name) => {
    const { topics } = await import('./index');
    const html = renderToString(topics.find((topic) => topic.id === id)!.render());
    const region = html.indexOf(`role="region" aria-label="${name}, step by step"`);
    expect(region).toBeGreaterThan(-1);
    expect(html.indexOf('steps as text')).toBeGreaterThan(region);
  });
});

describe('array pack bars pages say what n means (checker)', () => {
  it.each([
    ['jump-search', 'the number of values, already sorted'],
    ['interpolation-search', 'the average needs evenly spread values'],
    ['exponential-search', 'i is the position of the target'],
    ['ternary-search', 'the number of values, already sorted'],
    ['two-pointers', 'sorting them first takes O(n log n)'],
    ['sliding-window', 'k, the window size, does not change it'],
  ])('%s', async (id, text) => {
    const { topics } = await import('./index');
    const html = renderToString(topics.find((topic) => topic.id === id)!.render());
    expect(html).toContain(text);
  });
});
