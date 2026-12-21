// Trace adapters of the dynamic programming pack: each trace says the same as the page's own steps (the shared
// contract), its result is the generator's own answer, its counters are running totals that agree with the
// page's own counters, and every final table cell and answer is checked against brute force written here
// (BigInt iteration, every subsequence, plain recursion, every subset, every mix of coins), never against the
// pack's own helpers.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import type { Trace } from '../../engine/trace';
import { runCoinChange } from './coinChange';
import { runEditDistance } from './editDistance';
import { runFib, type FibMethod } from './fibonacci';
import { runKnapsack, type Item } from './knapsack';
import { runLcs } from './lcs';
import { runLis } from './lis';
import { parseNumbers, parseWhole, parseWord } from './parse';
import { coinTrace, editTrace, fibTrace, knapsackTrace, lcsTrace, lisTrace } from './trace';

type AnyTrace = Trace<unknown, unknown, unknown>;

/** Every counter of every step is at least what it was the step before. */
function expectCountersNeverDown(trace: AnyTrace) {
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    for (const [name, value] of Object.entries(step.counters)) expect(value, `${name} at step ${step.index}`).toBeGreaterThanOrEqual(before[name] ?? 0);
    expect(Object.keys(step.counters).sort()).toEqual(Object.keys(trace.steps[0].counters).sort());
    before = step.counters;
  }
}

/** Every subset of positions 0 ... n-1, as lists of positions in order. */
function subsets(n: number): number[][] {
  const all: number[][] = [];
  for (let mask = 0; mask < 1 << n; mask++) all.push([...Array(n).keys()].filter((k) => mask & (1 << k)));
  return all;
}

/** Whether `sub` can be read from `word` left to right, gaps allowed. */
function isSubsequence(sub: string, word: string) {
  let k = 0;
  for (const ch of word) if (k < sub.length && ch === sub[k]) k++;
  return k === sub.length;
}

// ---------------------------------------------------------------- Fibonacci three ways

/** Fibonacci numbers by BigInt iteration, so no rounding can hide a mistake. */
function bigFib(n: number): bigint {
  let [a, b] = [0n, 1n];
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

describe('fibonacci trace', () => {
  const methods: FibMethod[] = ['recursion', 'memo', 'table'];

  it.each([
    ['default: recursion, n = 6', 6, 'recursion'],
    ['memo, n = 6', 6, 'memo'],
    ['table, n = 7', 7, 'table'],
    ['recursion, n = 1', 1, 'recursion'],
    ['memo, n = 7', 7, 'memo'],
  ] as [string, number, FibMethod][])('keeps the contract: %s', (_, n, method) => {
    const run = runFib(n, method);
    expectTraceContract(fibTrace(run) as AnyTrace, 'fibonacci', run.steps);
  });

  it('every answer matches BigInt iteration, every way, for n = 1 to 7', () => {
    for (let n = 1; n <= 7; n++) {
      for (const method of methods) {
        const run = runFib(n, method);
        expect(BigInt(run.answer), `${method} n = ${n}`).toBe(bigFib(n));
        expect(fibTrace(run).result.summary).toContain(`fib(${n}) = ${bigFib(n)}.`);
      }
    }
  });

  it('every final cell of the memo and the table matches BigInt iteration', () => {
    for (let n = 1; n <= 7; n++) {
      for (const method of ['memo', 'table'] as const) {
        const last = fibTrace(runFib(n, method)).steps.at(-1)!.change;
        last.cells.forEach((value, k) => {
          // fib(1) with a memo is a base case at once: fib(0) is never called, so memo[0] stays empty.
          if (method === 'memo' && n === 1 && k === 0) expect(value).toBeNull();
          else expect(BigInt(value!), `${method} n = ${n} cell ${k}`).toBe(bigFib(k));
        });
      }
    }
  });

  it('the call counts match a counting recursion written here', () => {
    // Plain recursion: calls(n) = 1 + calls(n-1) + calls(n-2). With a memo every value is worked out once
    // and every second call of fib(k), k >= 2 ... is answered at once: 2n - 1 calls, n - 2 of them hits.
    const plain = (n: number): number => (n < 2 ? 1 : 1 + plain(n - 1) + plain(n - 2));
    for (let n = 1; n <= 7; n++) {
      expect(fibTrace(runFib(n, 'recursion')).result.stats).toEqual({ calls: plain(n), additions: (plain(n) - 1) / 2 });
      expect(fibTrace(runFib(n, 'memo')).result.stats).toEqual({ calls: 2 * n - 1, additions: n - 1, memoHits: Math.max(0, n - 2), stored: n === 1 ? 1 : n + 1 });
      expect(fibTrace(runFib(n, 'table')).result.stats).toEqual({ calls: 0, additions: n - 1, stored: n + 1 });
    }
  });

  it("the result is the generator's own answer, and the counters are the page's", () => {
    for (const method of methods) {
      const run = runFib(6, method);
      const trace = fibTrace(run);
      const last = run.steps.at(-1)!;
      expect(trace.result.summary).toContain(String(run.answer));
      expect(trace.result.stats.calls).toBe(last.calls);
      expect(trace.result.stats.additions).toBe(last.additions);
      // The page's counters read calls, additions and hits straight off the step.
      trace.steps.forEach((step) => {
        expect(step.counters.calls).toBe(step.change.calls);
        expect(step.counters.additions).toBe(step.change.additions);
        if (method === 'memo') expect(step.counters.memoHits).toBe(step.change.hits);
      });
    }
  });

  it('counters never go down', () => {
    for (let n = 1; n <= 7; n++) for (const method of methods) expectCountersNeverDown(fibTrace(runFib(n, method)) as AnyTrace);
  });

  it('the text version does not point at the drawing', () => {
    for (const step of fibTrace(runFib(6, 'memo')).steps) expect(step.a11y).not.toMatch(/faint tree/);
  });

  it('n outside 1 to 7, empty or not a number gives a message and no steps', () => {
    for (const bad of ['', '0', '8', '2.5', 'x', '-1']) {
      const parsed = parseWhole(bad, 'n', 1, 7);
      expect(parsed.error, bad).toMatch(/whole number from 1 to 7/);
      expect(parsed.value).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Longest common subsequence

/** The longest common subsequence length, by trying every subsequence of the first word. */
function bruteLcs(a: string, b: string): number {
  let best = 0;
  for (const keep of subsets(a.length)) {
    const sub = keep.map((k) => a[k]).join('');
    if (sub.length > best && isSubsequence(sub, b)) best = sub.length;
  }
  return best;
}

describe('longest-common-subsequence trace', () => {
  const pairs: [string, string][] = [
    ['ABCBDAB', 'BDCABA'],
    ['STONE', 'LONGEST'],
    ['SUNDAY', 'SATURDAY'],
    ['CAT', 'DOG'],
    ['ACE', 'ABCDE'],
    ['AAAA', 'AA'],
  ];

  it.each([
    ['default: ABCBDAB and BDCABA', 'ABCBDAB', 'BDCABA'],
    ['nothing in common: CAT and DOG', 'CAT', 'DOG'],
    ['STONE and LONGEST', 'STONE', 'LONGEST'],
  ])('keeps the contract: %s', (_, a, b) => {
    const run = runLcs(a, b);
    expectTraceContract(lcsTrace(run) as AnyTrace, 'longest-common-subsequence', run.steps);
  });

  it('every final cell matches brute force over subsequences of the prefixes', () => {
    for (const [a, b] of pairs) {
      const table = lcsTrace(runLcs(a, b)).steps.at(-1)!.change.table;
      for (let i = 0; i <= a.length; i++) {
        for (let j = 0; j <= b.length; j++) expect(table[i][j], `${a}/${b} cell (${i}, ${j})`).toBe(bruteLcs(a.slice(0, i), b.slice(0, j)));
      }
    }
  });

  it('the answer read back is a common subsequence of the brute-force length', () => {
    for (const [a, b] of pairs) {
      const run = runLcs(a, b);
      expect(run.length).toBe(bruteLcs(a, b));
      expect(run.answer.length).toBe(run.length);
      expect(isSubsequence(run.answer, a)).toBe(true);
      expect(isSubsequence(run.answer, b)).toBe(true);
    }
  });

  it("the result is the generator's own answer, and the counters are the page's", () => {
    for (const [a, b] of pairs) {
      const run = runLcs(a, b);
      const trace = lcsTrace(run);
      expect(trace.steps.at(-1)!.change.found).toBe(run.answer);
      expect(trace.result.summary).toContain(run.length === 0 ? 'length 0' : `"${run.answer}"`);
      expect(trace.result.stats.cellsWorkedOut).toBe(a.length * b.length);
      // Each cell reads one cell on a match and two otherwise.
      const matches = [...a].reduce((sum, x) => sum + [...b].filter((y) => y === x).length, 0);
      expect(trace.result.stats.lookups).toBe(matches + 2 * (a.length * b.length - matches));
      // The page shows "Cells worked out" as min(step - 1, m × n).
      trace.steps.forEach((step) => expect(step.counters.cellsWorkedOut).toBe(Math.min(step.index - 1, a.length * b.length)));
    }
  });

  it('counters never go down', () => {
    for (const [a, b] of pairs) expectCountersNeverDown(lcsTrace(runLcs(a, b)) as AnyTrace);
  });

  it('the text version names the cell and does not point at the drawing', () => {
    const trace = lcsTrace(runLcs('ABCBDAB', 'BDCABA'));
    expect(trace.steps[1].a11y).toMatch(/^Cell \(1, 1\): /);
    for (const step of trace.steps) expect(step.a11y).not.toMatch(/lit in both/);
  });

  it('an empty or invalid word gives a message and no steps', () => {
    expect(parseWord('', 'the first word', 9).error).toMatch(/Type a word/);
    expect(parseWord('AB C', 'the first word', 9).error).toMatch(/a space/);
    expect(parseWord('AB1', 'the first word', 9).error).toMatch(/not a letter/);
    expect(parseWord('ABCDEFGHIJ', 'the first word', 9).error).toMatch(/at most 9/);
  });
});

// ---------------------------------------------------------------- Edit distance

/** Edit distance straight from its recursive definition, with no table. */
function bruteEdit(a: string, b: string): number {
  if (a === '') return b.length;
  if (b === '') return a.length;
  const cost = a.at(-1) === b.at(-1) ? 0 : 1;
  return Math.min(bruteEdit(a.slice(0, -1), b) + 1, bruteEdit(a, b.slice(0, -1)) + 1, bruteEdit(a.slice(0, -1), b.slice(0, -1)) + cost);
}

describe('edit-distance trace', () => {
  const pairs: [string, string][] = [
    ['KITTEN', 'SITTING'],
    ['FLAW', 'LAWN'],
    ['LEVEL', 'LEVEL'],
    ['CAT', 'DOG'],
    ['A', 'ABC'],
    ['ABC', 'C'],
  ];

  it.each([
    ['default: KITTEN to SITTING', 'KITTEN', 'SITTING'],
    ['same word: LEVEL', 'LEVEL', 'LEVEL'],
    ['FLAW to LAWN', 'FLAW', 'LAWN'],
  ])('keeps the contract: %s', (_, a, b) => {
    const run = runEditDistance(a, b);
    expectTraceContract(editTrace(run) as AnyTrace, 'edit-distance', run.steps);
  });

  it('every final cell matches the recursive definition on the prefixes', () => {
    for (const [a, b] of pairs) {
      const table = editTrace(runEditDistance(a, b)).steps.at(-1)!.change.table;
      for (let i = 0; i <= a.length; i++) {
        for (let j = 0; j <= b.length; j++) expect(table[i][j], `${a}/${b} cell (${i}, ${j})`).toBe(bruteEdit(a.slice(0, i), b.slice(0, j)));
      }
    }
  });

  it('the edits found, replayed letter by letter, turn the first word into the second', () => {
    for (const [a, b] of pairs) {
      const run = runEditDistance(a, b);
      let from = '';
      let built = '';
      for (const edit of run.edits) {
        if (edit.kind === 'keep') expect(edit.from).toBe(edit.to);
        if (edit.kind === 'replace') expect(edit.from).not.toBe(edit.to);
        if (edit.kind !== 'insert') from += edit.from;
        if (edit.kind !== 'delete') built += edit.to;
      }
      expect(from).toBe(a);
      expect(built).toBe(b);
      expect(run.edits.filter((edit) => edit.kind !== 'keep').length).toBe(bruteEdit(a, b));
      expect(run.distance).toBe(bruteEdit(a, b));
    }
  });

  it("the result is the generator's own answer, and the counters are the page's", () => {
    for (const [a, b] of pairs) {
      const run = runEditDistance(a, b);
      const trace = editTrace(run);
      expect(trace.steps.at(-1)!.change.edits).toEqual(run.edits);
      expect(trace.result.summary).toContain(run.distance === 0 ? 'edit distance is 0' : `takes ${run.distance} edit`);
      expect(trace.result.stats.editsFound).toBe(run.distance);
      expect(trace.result.stats.cellsWorkedOut).toBe(a.length * b.length);
      expect(trace.result.stats.lookups).toBe(3 * a.length * b.length);
      // The page shows "Cells worked out" as max(0, min(step - 2, m × n)).
      trace.steps.forEach((step) => expect(step.counters.cellsWorkedOut).toBe(Math.max(0, Math.min(step.index - 2, a.length * b.length))));
    }
  });

  it('counters never go down', () => {
    for (const [a, b] of pairs) expectCountersNeverDown(editTrace(runEditDistance(a, b)) as AnyTrace);
  });

  it('an empty word gives a message and no steps', () => {
    expect(parseWord('  ', 'the second word', 9).error).toMatch(/Type a word for the second word/);
  });

  it('the text version names the cell of a fill step and not of a whole first row or column', () => {
    const trace = editTrace(runEditDistance('A', 'A'));
    expect(trace.steps[1].a11y).toMatch(/^Row 0: /);
    expect(trace.steps[2].a11y).toMatch(/^Cell \(1, 1\): /);
    expect(editTrace(runEditDistance('FLAW', 'LAWN')).result.summary).toContain('the word goes FLAW, LAW, LAWN.');
  });
});

// ---------------------------------------------------------------- 0/1 knapsack

const items = (weights: number[], values: number[]): Item[] => weights.map((weight, k) => ({ name: String.fromCharCode(65 + k), weight, value: values[k] }));

/** The best value of any subset of the first `count` items that fits in `capacity`, by trying every subset. */
function bruteKnapsack(all: Item[], count: number, capacity: number): number {
  let best = 0;
  for (const pick of subsets(count)) {
    const weight = pick.reduce((sum, k) => sum + all[k].weight, 0);
    const value = pick.reduce((sum, k) => sum + all[k].value, 0);
    if (weight <= capacity && value > best) best = value;
  }
  return best;
}

describe('knapsack trace', () => {
  // The page's presets (KnapsackPage.tsx PRESETS), plus a tie.
  const cases: [string, Item[], number][] = [
    ['default: textbook four items', items([1, 3, 4, 5], [1, 4, 5, 7]), 7],
    ['greedy by ratio is wrong', items([1, 2, 3], [6, 10, 12]), 5],
    ['six items', items([3, 4, 5, 2, 6, 1], [30, 50, 60, 15, 70, 8]), 10],
    ['everything fits', items([2, 3, 1], [3, 4, 2]), 8],
    ['nothing fits', items([9, 10], [50, 60]), 5],
    ['tie: two equal items, room for one', items([2, 2], [3, 3]), 3],
  ];

  it.each([cases[0], cases[4], cases[1]])('keeps the contract: %s', (_, list, capacity) => {
    const run = runKnapsack(list, capacity);
    expectTraceContract(knapsackTrace(run) as AnyTrace, 'knapsack', run.steps);
  });

  it.each(cases)('every final cell matches trying every subset: %s', (_, list, capacity) => {
    const table = knapsackTrace(runKnapsack(list, capacity)).steps.at(-1)!.change.table;
    for (let i = 0; i <= list.length; i++) {
      for (let c = 0; c <= capacity; c++) expect(table[i][c], `cell (${i}, ${c})`).toBe(bruteKnapsack(list, i, c));
    }
  });

  it.each(cases)('the bag read back fits and is worth the best value: %s', (_, list, capacity) => {
    const run = runKnapsack(list, capacity);
    const weight = run.chosen.reduce((sum, k) => sum + list[k].weight, 0);
    const value = run.chosen.reduce((sum, k) => sum + list[k].value, 0);
    expect(new Set(run.chosen).size).toBe(run.chosen.length);
    expect(weight).toBeLessThanOrEqual(capacity);
    expect(value).toBe(bruteKnapsack(list, list.length, capacity));
    expect(run.best).toBe(value);
  });

  it("the result is the generator's own answer, and the counters are the page's", () => {
    for (const [, list, capacity] of cases) {
      const run = runKnapsack(list, capacity);
      const trace = knapsackTrace(run);
      expect(trace.steps.at(-1)!.change.chosen).toEqual(run.chosen);
      expect(trace.result.summary).toContain(run.chosen.length === 0 ? 'best value is 0' : `is ${run.best}:`);
      expect(trace.result.stats.itemsTaken).toBe(run.chosen.length);
      expect(trace.result.stats.weightInBag).toBe(run.chosen.reduce((sum, k) => sum + list[k].weight, 0));
      const cells = list.length * (capacity + 1);
      expect(trace.result.stats.cellsWorkedOut).toBe(cells);
      expect(trace.result.stats.walkBack).toBe(list.length);
      // The page shows "Cells worked out" as max(0, min(step - 1, n × (W + 1))).
      trace.steps.forEach((step) => expect(step.counters.cellsWorkedOut).toBe(Math.max(0, Math.min(step.index - 1, cells))));
    }
  });

  it('counters never go down', () => {
    for (const [, list, capacity] of cases) expectCountersNeverDown(knapsackTrace(runKnapsack(list, capacity)) as AnyTrace);
  });

  it('empty, out-of-range and mismatched input give a message', () => {
    expect(parseNumbers('', 'weights', { min: 1, max: 12, most: 6 }).error).toMatch(/Type some weights/);
    expect(parseNumbers('1, 0', 'weights', { min: 1, max: 12, most: 6 }).error).toMatch(/not a whole number from 1 to 12/);
    expect(parseNumbers('1, -3', 'values', { min: 1, max: 99, most: 6 }).error).toMatch(/not a whole number from 1 to 99/);
    expect(parseWhole('0', 'capacity', 1, 12).error).toMatch(/from 1 to 12/);
  });
});

// ---------------------------------------------------------------- Coin change

/** The fewest coins that make `amount`, by trying every mix of counts of each coin (Infinity if none does). */
function bruteCoins(coins: number[], amount: number): number {
  let best = Infinity;
  const go = (k: number, left: number, used: number) => {
    if (left === 0) {
      best = Math.min(best, used);
      return;
    }
    if (k === coins.length) return;
    for (let count = 0; count * coins[k] <= left; count++) go(k + 1, left - count * coins[k], used + count);
  };
  go(0, amount, 0);
  return best;
}

describe('coin-change trace', () => {
  // The page's presets (CoinChangePage.tsx PRESETS), plus a duplicated coin and amounts that cannot be made.
  const cases: [string, number[], number][] = [
    ['default: 1, 5, 6, 9 for 11', [1, 5, 6, 9], 11],
    ['1, 3, 4 for 6', [1, 3, 4], 6],
    ['3, 4 for 6', [3, 4], 6],
    ['pence: 1, 2, 5, 10 for 13', [1, 2, 5, 10], 13],
    ['cannot be made: 4, 6 for 9', [4, 6], 9],
    ['every coin too big at first: 7 for 14', [7, 7], 14],
    ['amounts in the middle cannot be made: 3, 5 for 7', [3, 5], 7],
    ['nothing can be made: 2 for 1', [2], 1],
  ];

  it.each([cases[0], cases[4], cases[5]])('keeps the contract: %s', (_, coins, amount) => {
    const run = runCoinChange(coins, amount);
    expectTraceContract(coinTrace(run) as AnyTrace, 'coin-change', run.steps);
  });

  it.each(cases)('every final cell matches trying every mix of coins: %s', (_, coins, amount) => {
    const table = coinTrace(runCoinChange(coins, amount)).steps.at(-1)!.change.table[0];
    for (let a = 0; a <= amount; a++) expect(table[a], `amount ${a}`).toBe(bruteCoins(coins, a));
  });

  it.each(cases)('the coins read back make the amount with the fewest coins: %s', (_, coins, amount) => {
    const run = runCoinChange(coins, amount);
    const fewest = bruteCoins(coins, amount);
    if (fewest === Infinity) {
      expect(run.answer).toBeNull();
    } else {
      expect(run.answer!.reduce((sum, c) => sum + c, 0)).toBe(amount);
      expect(run.answer!.every((c) => coins.includes(c))).toBe(true);
      expect(run.answer!.length).toBe(fewest);
    }
  });

  it('an amount that cannot be made is reported as such', () => {
    const run = runCoinChange([4, 6], 9);
    const trace = coinTrace(run);
    expect(run.answer).toBeNull();
    expect(trace.steps.at(-1)!.event.type).toBe('cannot');
    expect(trace.result.summary).toBe('No mix of the coins 4, 6 adds up to 9, so it cannot be made.');
    expect(trace.result.stats.coinsReadBack).toBe(0);
  });

  it('the text version does not point at the drawing', () => {
    for (const [, coins, amount] of cases) for (const step of coinTrace(runCoinChange(coins, amount)).steps) expect(step.a11y).not.toMatch(/under each amount/);
  });

  it("the result is the generator's own answer, and the counters are the page's", () => {
    for (const [, coinList, amount] of cases) {
      const run = runCoinChange(coinList, amount);
      const trace = coinTrace(run);
      const coins = [...new Set(coinList)];
      expect(trace.steps.at(-1)!.change.picked).toEqual(run.answer ?? []);
      if (run.answer) expect(trace.result.summary).toContain(run.answer.join(' + '));
      // Every amount tries every coin that fits once.
      let fits = 0;
      for (let a = 1; a <= amount; a++) fits += coins.filter((c) => c <= a).length;
      expect(trace.result.stats.coinsTried).toBe(fits);
      expect(trace.result.stats.amountsFinished).toBe(amount);
      // The page counts "Coins tried" as the steps so far that try a coin, and shows "Amounts finished" from the step.
      trace.steps.forEach((step, i) => {
        expect(step.counters.coinsTried).toBe(run.steps.slice(0, i + 1).filter((s) => s.coin !== undefined).length);
        expect(step.counters.amountsFinished).toBe(step.change.settled);
      });
    }
  });

  it('counters never go down', () => {
    for (const [, coins, amount] of cases) expectCountersNeverDown(coinTrace(runCoinChange(coins, amount)) as AnyTrace);
  });

  it('empty or invalid coins and amounts give a message', () => {
    expect(parseNumbers('', 'coins', { min: 1, max: 15, most: 5 }).error).toMatch(/Type some coins/);
    expect(parseNumbers('0, 2', 'coins', { min: 1, max: 15, most: 5 }).error).toMatch(/not a whole number from 1 to 15/);
    expect(parseWhole('0', 'the amount', 1, 15).error).toMatch(/The amount must be a whole number from 1 to 15/);
    expect(parseWhole('', 'the amount', 1, 15).value).toBeUndefined();
  });
});

// ---------------------------------------------------------------- Longest increasing subsequence

/** The longest strictly increasing subsequence length, by trying every subset of positions. */
function bruteLis(values: number[]): number {
  let best = 0;
  for (const pick of subsets(values.length)) if (pick.every((k, x) => x === 0 || values[pick[x - 1]] < values[k])) best = Math.max(best, pick.length);
  return best;
}

describe('longest-increasing-subsequence trace', () => {
  // The page's presets (LisPage.tsx PRESETS), a single value, and all values equal.
  const lists: number[][] = [
    [3, 1, 8, 2, 5, 9, 4, 6, 10, 7],
    [10, 9, 2, 5, 3, 7, 99, 18],
    [1, 9, 2, 8, 3, 7, 4, 6, 5],
    [2, 4, 6, 8, 10, 12],
    [9, 7, 5, 3, 1],
    [5, 5, 5, 6, 6, 7],
    [42],
    [4, 4, 4],
  ];

  it.each([
    ['default: 3, 1, 8, 2 ...', lists[0]],
    ['repeated values', lists[5]],
    ['a single value', lists[6]],
  ])('keeps the contract: %s', (_, values) => {
    const run = runLis(values);
    expectTraceContract(lisTrace(run) as AnyTrace, 'longest-increasing-subsequence', run.steps);
  });

  it('every final length matches brute force over the runs that end at that position', () => {
    for (const values of lists) {
      const len = lisTrace(runLis(values)).steps.at(-1)!.change.len;
      values.forEach((_, i) => {
        // Brute force on the values up to i, keeping only runs that end with position i.
        let best = 0;
        for (const pick of subsets(i)) {
          const run = [...pick, i];
          if (run.every((k, x) => x === 0 || values[run[x - 1]] < values[k])) best = Math.max(best, run.length);
        }
        expect(len[i], `${values.join(',')} position ${i}`).toBe(best);
      });
    }
  });

  it('the answer read back is a strictly increasing subsequence of the brute-force length', () => {
    for (const values of lists) {
      const run = runLis(values);
      expect(run.positions.length).toBe(bruteLis(values));
      run.positions.forEach((k, x) => {
        if (x > 0) {
          expect(k).toBeGreaterThan(run.positions[x - 1]);
          expect(values[k]).toBeGreaterThan(values[run.positions[x - 1]]);
        }
      });
    }
  });

  it("the result is the generator's own answer, and the counters are the page's", () => {
    for (const values of lists) {
      const run = runLis(values);
      const trace = lisTrace(run);
      const n = values.length;
      expect(trace.steps.at(-1)!.change.chain).toEqual(run.positions);
      expect(trace.result.summary).toContain(`is ${run.positions.map((k) => values[k]).join(', ')}:`);
      expect(trace.result.stats.comparisons).toBe((n * (n - 1)) / 2);
      expect(trace.result.stats.longestSoFar).toBe(run.positions.length);
      expect(trace.result.stats.walkBack).toBe(run.positions.length);
      // The page counts comparisons as the steps so far with a j, and "Longest so far" as the largest len.
      trace.steps.forEach((step, i) => {
        expect(step.counters.comparisons).toBe(run.steps.slice(0, i + 1).filter((s) => s.j !== undefined).length);
        expect(step.counters.longestSoFar).toBe(Math.max(...step.change.len.map((v) => v ?? 0)));
      });
    }
  });

  it('counters never go down', () => {
    for (const values of lists) expectCountersNeverDown(lisTrace(runLis(values)) as AnyTrace);
  });

  it('empty or invalid values give a message', () => {
    expect(parseNumbers('', 'values', { min: 1, max: 99, most: 12 }).error).toMatch(/Type some values/);
    expect(parseNumbers('3, x', 'values', { min: 1, max: 99, most: 12 }).error).toMatch(/"x"/);
    expect(parseNumbers('1 2 3 4 5 6 7 8 9 10 11 12 13', 'values', { min: 1, max: 99, most: 12 }).error).toMatch(/at most 12/);
  });
});
