// Tests for the dynamic programming pack. Every answer is checked against
// textbook examples and against a brute-force or plain recursive solution on
// many random small inputs. Every page is drawn at every step of its opening run.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseCode, type Sources } from '../../dsa/code';
import { callTree, fibPseudocode, fibValue, memoCalls, recursionCalls, runFib, tableAdditions, type FibMethod } from './fibonacci';
import { fibSources } from './fibonacciCode';
import { topics } from './index';
import { coinPseudocode, greedyCoins, runCoinChange } from './coinChange';
import { coinSources } from './coinChangeCode';
import { applyEdits, describeEdit, editPseudocode, runEditDistance } from './editDistance';
import { editSources } from './editDistanceCode';
import { greedyByRatio, knapsackPseudocode, nameItems, runKnapsack, type Item } from './knapsack';
import { knapsackSources } from './knapsackCode';
import { lcsPseudocode, runLcs } from './lcs';
import { lisPseudocode, runLis } from './lis';
import { lisSources } from './lisCode';
import { lcsSources } from './lcsCode';
import { parseNumbers, parseWhole, parseWord } from './parse';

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
const random = seeded(1957);
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));

describe('reading the input', () => {
  it('reads words, numbers and lists, and explains what is wrong', () => {
    expect(parseWord(' Kitten ', 'the first word', 10)).toEqual({ value: 'KITTEN' });
    expect(parseWord('', 'the first word', 10).error).toMatch(/Type a word/);
    expect(parseWord('ab cd', 'the first word', 10).error).toMatch(/a space/);
    expect(parseWord('abc1', 'the first word', 10).error).toMatch(/"1"/);
    expect(parseWord('abcdefghijk', 'the first word', 10).error).toMatch(/at most 10/);
    expect(parseNumbers('1, 3 4', 'coins', { min: 1, max: 20, most: 5 })).toEqual({ value: [1, 3, 4] });
    expect(parseNumbers('', 'coins', { min: 1, max: 20, most: 5 }).error).toBeDefined();
    expect(parseNumbers('1, x', 'coins', { min: 1, max: 20, most: 5 }).error).toMatch(/"x"/);
    expect(parseNumbers('1, 2.5', 'coins', { min: 1, max: 20, most: 5 }).error).toMatch(/"2.5"/);
    expect(parseNumbers('1,2,3,4,5,6', 'coins', { min: 1, max: 20, most: 5 }).error).toMatch(/at most 5/);
    expect(parseWhole('7', 'n', 1, 7)).toEqual({ value: 7 });
    expect(parseWhole('8', 'n', 1, 7).error).toBe('n must be a whole number from 1 to 7.');
    expect(parseWhole('', 'capacity', 1, 12).error).toBe('Capacity must be a whole number from 1 to 12.');
  });
});

describe('Fibonacci three ways', () => {
  const methods: FibMethod[] = ['recursion', 'memo', 'table'];

  it('knows the first Fibonacci numbers', () => {
    expect(Array.from({ length: 13 }, (_, n) => fibValue(n))).toEqual([0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144]);
    expect(fibValue(30)).toBe(832040);
  });

  it('gets the same answer every way, for every n the page accepts', () => {
    for (let n = 1; n <= 7; n++) {
      for (const method of methods) expect(runFib(n, method).answer, `${method} ${n}`).toBe(fibValue(n));
    }
  });

  it('counts calls the way a real recursive program does', () => {
    // A plain recursive program, counting its own calls.
    const count = (n: number, memo?: Map<number, number>): [value: number, calls: number] => {
      if (memo?.has(n)) return [memo.get(n)!, 1];
      if (n < 2) {
        memo?.set(n, n);
        return [n, 1];
      }
      const [a, ca] = count(n - 1, memo);
      const [b, cb] = count(n - 2, memo);
      memo?.set(n, a + b);
      return [a + b, ca + cb + 1];
    };
    for (let n = 1; n <= 7; n++) {
      const plain = runFib(n, 'recursion');
      const memo = runFib(n, 'memo');
      const table = runFib(n, 'table');
      expect(plain.steps.at(-1)!.calls).toBe(count(n)[1]);
      expect(plain.steps.at(-1)!.calls).toBe(recursionCalls(n));
      expect(memo.steps.at(-1)!.calls).toBe(count(n, new Map())[1]);
      expect(memo.steps.at(-1)!.calls).toBe(memoCalls(n));
      expect(table.steps.at(-1)!.calls).toBe(0);
      expect(table.steps.at(-1)!.additions).toBe(tableAdditions(n));
      expect(plain.steps.at(-1)!.additions).toBe(fibValue(n + 1) - 1);
    }
    expect(recursionCalls(6)).toBe(25);
    expect(recursionCalls(30)).toBe(2692537);
    expect(memoCalls(30)).toBe(59);
  });

  it('builds the full tree of calls, laid out left to right', () => {
    const { nodes, leaves } = callTree(5);
    expect(nodes).toHaveLength(15);
    expect(leaves).toBe(8);
    expect(nodes.filter((node) => node.n === 2)).toHaveLength(3);
    // Leaves in order of their position spell out the base cases met left to right.
    expect(nodes.filter((node) => node.children.length === 0).map((node) => node.x)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const node of nodes) {
      if (node.children.length) expect(node.x).toBe((nodes[node.children[0]].x + nodes[node.children[1]].x) / 2);
    }
  });

  it('marks repeated work in plain recursion and memo answers in the memo version', () => {
    const plain = runFib(6, 'recursion');
    const last = plain.steps.at(-1)!;
    expect(last.callsFor).toEqual([5, 8, 5, 3, 2, 1, 1]);
    // After the root returns, every call is finished: once as "done" per value, the rest as "repeat".
    const finalStatus = plain.steps.at(-1)!.status.map((s, id) => (id === 0 ? 'done' : s));
    expect(finalStatus.filter((s) => s === 'done')).toHaveLength(7);
    expect(finalStatus.filter((s) => s === 'repeat')).toHaveLength(25 - 7);

    const memo = runFib(6, 'memo');
    const end = memo.steps.at(-1)!;
    expect(end.cells).toEqual([0, 1, 1, 2, 3, 5, 8]);
    expect(end.hits).toBe(4);
    expect(end.status.filter((s) => s === 'hit')).toHaveLength(4);
    // The calls that were never made stay as faint outlines.
    expect(end.status.filter((s) => s === 'ghost')).toHaveLength(25 - 11);
  });

  it('fills the table from the left, reading the two cells before', () => {
    const table = runFib(7, 'table');
    expect(table.steps).toHaveLength(8);
    expect(table.steps[0].cells).toEqual([0, 1, null, null, null, null, null, null]);
    expect(table.steps[3].cellReads).toEqual([3, 2]);
    expect(table.steps.at(-1)!.cells).toEqual([0, 1, 1, 2, 3, 5, 8, 13]);
  });

  it('gives every step a note and a line of the pseudocode', () => {
    for (const method of methods) {
      for (const step of runFib(7, method).steps) {
        expect(step.note.length).toBeGreaterThan(20);
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(fibPseudocode[method].length);
      }
    }
  });
});

/** Every way to keep some of the letters of a word, in order. */
function subsequences(word: string): string[] {
  const all: string[] = [];
  for (let mask = 0; mask < 1 << word.length; mask++) all.push([...word].filter((_, i) => mask & (1 << i)).join(''));
  return all;
}
const isSubsequence = (small: string, big: string) => {
  let at = 0;
  for (const ch of big) if (at < small.length && small[at] === ch) at++;
  return at === small.length;
};
const randomWord = (most: number, letters = 'ABCD') => Array.from({ length: between(0, most) }, () => letters[between(0, letters.length - 1)]).join('');

describe('Longest common subsequence', () => {
  it('gets the textbook answers', () => {
    // ABCBDAB and BDCABA is the example in Cormen, Leiserson, Rivest and Stein; AGGTAB and GXTXAYB a common exercise.
    expect(runLcs('ABCBDAB', 'BDCABA').answer).toBe('BCBA');
    expect(runLcs('AGGTAB', 'GXTXAYB').answer).toBe('GTAB');
    expect(runLcs('STONE', 'LONGEST').answer).toBe('ONE');
    expect(runLcs('SUNDAY', 'SATURDAY').answer).toBe('SUDAY');
    expect(runLcs('CAT', 'DOG').answer).toBe('');
    expect(runLcs('ACE', 'ABCDE').answer).toBe('ACE');
    expect(runLcs('ABCBDAB', 'BDCABA').table).toEqual([
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 1],
      [0, 1, 1, 1, 1, 2, 2],
      [0, 1, 1, 2, 2, 2, 2],
      [0, 1, 1, 2, 2, 3, 3],
      [0, 1, 2, 2, 2, 3, 3],
      [0, 1, 2, 2, 3, 3, 4],
      [0, 1, 2, 2, 3, 4, 4],
    ]);
  });

  it('matches trying every subsequence, on many random pairs of words', () => {
    for (let round = 0; round < 400; round++) {
      const [a, b] = [randomWord(7), randomWord(7)];
      const trace = runLcs(a, b);
      const best = Math.max(...subsequences(a).filter((s) => isSubsequence(s, b)).map((s) => s.length));
      expect(trace.length, `${a} ${b}`).toBe(best);
      expect(trace.answer).toHaveLength(best);
      expect(isSubsequence(trace.answer, a) && isSubsequence(trace.answer, b), `${a} ${b}`).toBe(true);
    }
  });

  it('fills one cell per step, then walks back along cells it can explain', () => {
    const trace = runLcs('ABCBDAB', 'BDCABA');
    expect(trace.steps).toHaveLength(1 + 7 * 6 + 1 + 8 + 1);
    expect(trace.steps[1].current).toEqual([[1, 1]]);
    expect(trace.steps[42].current).toEqual([[7, 6]]);
    const walk = trace.steps.at(-1)!.path;
    expect(walk[0]).toEqual([7, 6]);
    for (let k = 1; k < walk.length; k++) {
      const [[i, j], [pi, pj]] = [walk[k - 1], walk[k]];
      expect(i - pi + (j - pj)).toBeGreaterThanOrEqual(1);
      expect(i - pi).toBeLessThanOrEqual(1);
      expect(j - pj).toBeLessThanOrEqual(1);
    }
    // Each arrow points at a neighbour that really gave the value.
    for (let i = 1; i <= 7; i++) {
      for (let j = 1; j <= 6; j++) {
        for (const dir of trace.dirs[i][j]) {
          const t = trace.table;
          if (dir === 'diag') expect(t[i][j]).toBe(t[i - 1][j - 1] + 1);
          if (dir === 'up') expect(t[i][j]).toBe(t[i - 1][j]);
          if (dir === 'left') expect(t[i][j]).toBe(t[i][j - 1]);
        }
      }
    }
    expect(trace.steps.at(-1)!.usedRows.sort()).toEqual([2, 3, 4, 6]);
  });

  it('copes with an empty word', () => {
    expect(runLcs('', 'ABC').answer).toBe('');
    expect(runLcs('ABC', '').steps.at(-1)!.note).toMatch(/no letter in common/);
  });
});

describe('Edit distance', () => {
  /** Levenshtein distance straight from its definition, by recursion with a memo. */
  function levenshtein(a: string, b: string): number {
    const memo = new Map<string, number>();
    const d = (i: number, j: number): number => {
      if (i === 0) return j;
      if (j === 0) return i;
      const key = `${i},${j}`;
      if (!memo.has(key)) {
        memo.set(key, Math.min(d(i - 1, j) + 1, d(i, j - 1) + 1, d(i - 1, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1)));
      }
      return memo.get(key)!;
    };
    return d(a.length, b.length);
  }

  it('gets the textbook answers', () => {
    expect(runEditDistance('KITTEN', 'SITTING').distance).toBe(3);
    expect(runEditDistance('SUNDAY', 'SATURDAY').distance).toBe(3);
    expect(runEditDistance('FLAW', 'LAWN').distance).toBe(2);
    // The example in Jurafsky and Martin, with every edit costing 1.
    expect(runEditDistance('INTENTION', 'EXECUTION').distance).toBe(5);
    expect(runEditDistance('LEVEL', 'LEVEL').distance).toBe(0);
    expect(runEditDistance('CAT', 'DOG').distance).toBe(3);
    expect(runEditDistance('', 'ABC').distance).toBe(3);
    const kitten = runEditDistance('KITTEN', 'SITTING');
    expect(kitten.edits.map(describeEdit)).toEqual(['replace K with S', 'keep I', 'keep T', 'keep T', 'replace E with I', 'keep N', 'insert G']);
    expect(kitten.words).toEqual(['KITTEN', 'SITTEN', 'SITTIN', 'SITTING']);
    expect(kitten.table[6]).toEqual([6, 6, 5, 4, 3, 3, 2, 3]);
  });

  it('matches the recursive definition, and its edits really turn one word into the other', () => {
    for (let round = 0; round < 400; round++) {
      const [a, b] = [randomWord(7, 'ABC'), randomWord(7, 'ABC')];
      const trace = runEditDistance(a, b);
      expect(trace.distance, `${a} ${b}`).toBe(levenshtein(a, b));
      expect(trace.edits.filter((edit) => edit.kind !== 'keep')).toHaveLength(trace.distance);
      expect(trace.edits.map((edit) => edit.from ?? '').join('')).toBe(a);
      expect(trace.edits.map((edit) => edit.to ?? '').join('')).toBe(b);
      for (const edit of trace.edits) {
        if (edit.kind === 'keep') expect(edit.from).toBe(edit.to);
        if (edit.kind === 'replace') expect(edit.from).not.toBe(edit.to);
      }
      const words = applyEdits(a, trace.edits);
      expect(words.at(-1)).toBe(b);
      expect(words).toHaveLength(trace.distance + 1);
      // Each word along the way is one edit from the one before.
      for (let k = 1; k < words.length; k++) expect(levenshtein(words[k - 1], words[k])).toBe(1);
    }
  });

  it('records one step per cell and a walk that ends in the corner', () => {
    const trace = runEditDistance('KITTEN', 'SITTING');
    expect(trace.steps).toHaveLength(2 + 6 * 7 + 1 + 7 + 1);
    expect(trace.steps.at(-1)!.path.at(-1)).toEqual([0, 0]);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeLessThan(editPseudocode.length);
    }
  });
});

describe('0/1 knapsack', () => {
  /** The best value by trying every choice of items. */
  function bruteForce(items: Item[], capacity: number): number {
    let best = 0;
    for (let mask = 0; mask < 1 << items.length; mask++) {
      const picked = items.filter((_, k) => mask & (1 << k));
      const weight = picked.reduce((sum, item) => sum + item.weight, 0);
      if (weight <= capacity) best = Math.max(best, picked.reduce((sum, item) => sum + item.value, 0));
    }
    return best;
  }

  it('gets the textbook answers', () => {
    const textbook = runKnapsack(nameItems([1, 3, 4, 5], [1, 4, 5, 7]), 7);
    expect(textbook.best).toBe(9);
    expect(textbook.chosen).toEqual([1, 2]);
    expect(textbook.table).toEqual([
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 1, 1, 1, 1, 1, 1, 1],
      [0, 1, 1, 4, 5, 5, 5, 5],
      [0, 1, 1, 4, 5, 6, 6, 9],
      [0, 1, 1, 4, 5, 7, 8, 9],
    ]);
    // The classic weights 10, 20, 30 and values 60, 100, 120 with capacity 50, scaled down by 10.
    const classic = runKnapsack(nameItems([1, 2, 3], [6, 10, 12]), 5);
    expect(classic.best).toBe(22);
    expect(classic.chosen).toEqual([1, 2]);
    expect(greedyByRatio(classic.items, 5)).toEqual([0, 1]);
    expect(runKnapsack(nameItems([9, 10], [50, 60]), 5).best).toBe(0);
    expect(runKnapsack(nameItems([2, 3, 1], [3, 4, 2]), 8).chosen).toEqual([0, 1, 2]);
  });

  it('matches trying every choice, on many random sets of items', () => {
    for (let round = 0; round < 400; round++) {
      const count = between(1, 6);
      const items = nameItems(
        Array.from({ length: count }, () => between(1, 12)),
        Array.from({ length: count }, () => between(1, 99)),
      );
      const capacity = between(1, 12);
      const trace = runKnapsack(items, capacity);
      expect(trace.best).toBe(bruteForce(items, capacity));
      const weight = trace.chosen.reduce((sum, k) => sum + items[k].weight, 0);
      const value = trace.chosen.reduce((sum, k) => sum + items[k].value, 0);
      expect(weight).toBeLessThanOrEqual(capacity);
      expect(value).toBe(trace.best);
      expect(trace.steps).toHaveLength(1 + count * (capacity + 1) + 1 + count + 1);
    }
  });

  it('reads the two cells it needs, and the walk follows its arrows', () => {
    const trace = runKnapsack(nameItems([1, 3, 4, 5], [1, 4, 5, 7]), 7);
    // Item B at capacity 5: reads the cell above and the cell for 5 - 3 = 2.
    const step = trace.steps.find((s) => s.current[0]?.[0] === 2 && s.current[0]?.[1] === 5 && s.line !== 7)!;
    expect(step.reads).toEqual([
      [1, 5],
      [1, 2],
    ]);
    expect(step.line).toBe(5);
    expect(trace.took[2][5]).toBe(true);
    expect(trace.steps.at(-1)!.path).toEqual([
      [4, 7],
      [3, 7],
      [2, 3],
      [1, 0],
      [0, 0],
    ]);
  });
});

describe('Coin change', () => {
  /** The fewest coins by breadth-first search: amounts reachable with 1 coin, then 2, and so on. */
  function fewest(coins: number[], amount: number): number | null {
    let reached = new Set([0]);
    for (let count = 0; count <= amount; count++) {
      if (reached.has(amount)) return count;
      reached = new Set([...reached].flatMap((a) => coins.map((c) => a + c)).filter((a) => a <= amount));
    }
    return null;
  }

  it('gets the textbook answers, and shows where greedy goes wrong', () => {
    expect(runCoinChange([1, 3, 4], 6).answer?.sort()).toEqual([3, 3]);
    expect(greedyCoins([1, 3, 4], 6)).toEqual({ coins: [4, 1, 1], complete: true });
    expect(runCoinChange([1, 5, 6, 9], 11).answer?.sort((x, y) => x - y)).toEqual([5, 6]);
    expect(greedyCoins([1, 5, 6, 9], 11).coins).toEqual([9, 1, 1]);
    expect(runCoinChange([3, 4], 6).answer).toEqual([3, 3]);
    expect(greedyCoins([3, 4], 6)).toEqual({ coins: [4], complete: false });
    expect(runCoinChange([1, 2, 5, 10], 13).answer?.sort((x, y) => x - y)).toEqual([1, 2, 10]);
    expect(runCoinChange([4, 6], 9).answer).toBeNull();
    expect(runCoinChange([4, 6], 9).steps.at(-1)!.line).toBe(6);
    expect(runCoinChange([1, 3, 4], 6).best).toEqual([0, 1, 2, 1, 1, 2, 2]);
  });

  it('matches a breadth-first search, on many random coins and amounts', () => {
    for (let round = 0; round < 400; round++) {
      const coins = Array.from({ length: between(1, 5) }, () => between(1, 15));
      const amount = between(1, 15);
      const trace = runCoinChange(coins, amount);
      const expected = fewest(coins, amount);
      if (expected === null) {
        expect(trace.answer, `${coins} ${amount}`).toBeNull();
        expect(trace.best[amount]).toBe(Infinity);
      } else {
        expect(trace.answer, `${coins} ${amount}`).not.toBeNull();
        expect(trace.answer!).toHaveLength(expected);
        expect(trace.answer!.reduce((sum, c) => sum + c, 0)).toBe(amount);
        for (const c of trace.answer!) expect(coins).toContain(c);
      }
      for (let a = 0; a <= amount; a++) expect(trace.best[a]).toBe(fewest(coins, a) ?? Infinity);
    }
  });

  it('tries every coin that fits, once per amount, with an arc to the amount left over', () => {
    const trace = runCoinChange([1, 5, 6, 9], 11);
    const tries = trace.steps.filter((step) => step.coin !== undefined);
    expect(tries).toHaveLength(4 + 2 + 3 * 3 + 4 * 3);
    for (const step of tries) {
      expect(step.links).toEqual([{ from: [0, step.amount! - step.coin!], to: [0, step.amount!], tone: 'read' }]);
      expect(step.note.length).toBeGreaterThan(20);
    }
    expect(trace.steps.length).toBeLessThanOrEqual(120);
    for (const step of trace.steps) expect(step.line).toBeLessThan(coinPseudocode.length);
  });
});

describe('Longest increasing subsequence', () => {
  /** The longest strictly rising subsequence length, by trying every subset of positions. */
  function bruteForce(values: number[]): number {
    let best = 0;
    for (let mask = 1; mask < 1 << values.length; mask++) {
      const picked = values.filter((_, k) => mask & (1 << k));
      if (picked.every((v, k) => k === 0 || picked[k - 1] < v)) best = Math.max(best, picked.length);
    }
    return best;
  }

  it('gets the textbook answers', () => {
    // The LeetCode example 10, 9, 2, 5, 3, 7, 101, 18 has length 4 (101 is 99 here, to keep values under 100).
    expect(runLis([10, 9, 2, 5, 3, 7, 99, 18]).positions.map((k) => [10, 9, 2, 5, 3, 7, 99, 18][k])).toEqual([2, 5, 7, 99]);
    const mixed = runLis([3, 1, 8, 2, 5, 9, 4, 6, 10, 7]);
    expect(mixed.len).toEqual([1, 1, 2, 2, 3, 4, 3, 4, 5, 5]);
    expect(mixed.positions.map((k) => mixed.values[k])).toEqual([1, 2, 5, 9, 10]);
    expect(runLis([2, 4, 6, 8, 10, 12]).positions).toEqual([0, 1, 2, 3, 4, 5]);
    expect(runLis([9, 7, 5, 3, 1]).positions).toEqual([0]);
    expect(runLis([5, 5, 5, 6, 6, 7]).positions).toHaveLength(3);
    expect(runLis([42]).positions).toEqual([0]);
  });

  it('matches trying every subsequence, on many random lists', () => {
    for (let round = 0; round < 400; round++) {
      const values = Array.from({ length: between(1, 10) }, () => between(1, 20));
      const trace = runLis(values);
      expect(trace.positions, values.join(',')).toHaveLength(bruteForce(values));
      for (let k = 1; k < trace.positions.length; k++) {
        expect(trace.positions[k - 1]).toBeLessThan(trace.positions[k]);
        expect(values[trace.positions[k - 1]]).toBeLessThan(values[trace.positions[k]]);
      }
      // Each length really is the longest rising run ending there.
      trace.len.forEach((length, k) => expect(length).toBe(bruteForceEndingAt(values, k)));
    }
  });

  /** The longest rising run that ends exactly at position k, by trying every subset that ends there. */
  function bruteForceEndingAt(values: number[], k: number): number {
    let best = 1;
    for (let mask = 0; mask < 1 << k; mask++) {
      const picked = [...values.slice(0, k).filter((_, at) => mask & (1 << at)), values[k]];
      if (picked.every((v, at) => at === 0 || picked[at - 1] < v)) best = Math.max(best, picked.length);
    }
    return best;
  }

  it('compares every pair once, then walks back along the links', () => {
    const trace = runLis([3, 1, 8, 2, 5, 9, 4, 6, 10, 7]);
    expect(trace.steps.filter((step) => step.j !== undefined)).toHaveLength(45);
    expect(trace.steps).toHaveLength(1 + 45 + 1 + 5 + 1);
    expect(trace.steps.at(-1)!.chain).toEqual(trace.positions);
    for (const step of trace.steps) expect(step.line).toBeLessThan(lisPseudocode.length);
  });
});

describe('the steps never show work that has not been done yet', () => {
  /** Checks a table fill: at each step, every cell up to the current one (row by row) has its final value and every later cell is empty. */
  function checkFill(steps: { current: readonly (readonly [number, number])[]; table: (number | null)[][]; line: number }[], final: number[][], fillLines: number[], firstCell: [number, number]) {
    const cols = final[0].length;
    const order = (r: number, c: number) => r * cols + c;
    let seen = 0;
    for (const step of steps) {
      if (!fillLines.includes(step.line) || step.current.length !== 1) continue;
      const [r, c] = step.current[0];
      if (order(r, c) < order(...firstCell)) continue;
      seen++;
      step.table.forEach((row, i) =>
        row.forEach((value, j) => {
          if (i === 0 || j === 0) return; // the edges are filled first, all at once
          if (order(i, j) <= order(r, c)) expect(value, `cell ${i},${j} at ${r},${c}`).toBe(final[i][j]);
          else expect(value, `cell ${i},${j} at ${r},${c}`).toBeNull();
        }),
      );
    }
    return seen;
  }

  it('longest common subsequence and edit distance fill the table one cell at a time', () => {
    for (const [a, b] of [['ABCBDAB', 'BDCABA'], ['STONE', 'LONGEST'], ['CAT', 'DOG']]) {
      const lcs = runLcs(a, b);
      expect(checkFill(lcs.steps, lcs.table, [4, 6], [1, 1])).toBe(a.length * b.length);
      const edit = runEditDistance(a, b);
      expect(checkFill(edit.steps, edit.table, [5], [1, 1])).toBe(a.length * b.length);
    }
  });

  it('knapsack fills its table row by row and the note quotes the cells it read', () => {
    const trace = runKnapsack(nameItems([1, 3, 4, 5], [1, 4, 5, 7]), 7);
    const fills = trace.steps.filter((step) => step.line === 3 || step.line === 5).filter((step) => step.current.length === 1 && step.current[0][0] > 0 && step.path.length === 0);
    expect(fills).toHaveLength(4 * 8);
    for (const step of fills) {
      const [i, c] = step.current[0];
      expect(step.table[i][c]).toBe(trace.table[i][c]);
      if (i < 4) expect(step.table[i + 1].every((v) => v === null)).toBe(true);
      expect(step.note).toContain(`capacity ${c}`);
      for (const [ri, rc] of step.reads) expect(step.note).toContain(String(trace.table[ri][rc]));
    }
  });

  it('coin change keeps every later amount at infinity until it is reached', () => {
    const trace = runCoinChange([1, 5, 6, 9], 11);
    for (const step of trace.steps) {
      if (step.amount === undefined) continue;
      step.table[0].forEach((value, a) => {
        if (a < step.amount!) expect(value).toBe(trace.best[a]);
        if (a > step.amount!) expect(value).toBe(Infinity);
      });
      for (let a = 1; a <= step.settled; a++) expect(step.table[0][a]).toBe(trace.best[a]);
    }
    expect(runCoinChange([1, 3, 4], 6).steps[2].note).toMatch(/No other coin fits/);
  });

  it('Fibonacci counters add up at every step', () => {
    for (const method of ['recursion', 'memo'] as const) {
      for (const step of runFib(6, method).steps) {
        expect(step.callsFor.reduce((sum, count) => sum + count, 0)).toBe(step.calls);
        expect(step.status.filter((s) => s !== 'ghost')).toHaveLength(step.calls);
        // One call is running, except when a call is answered straight from the memo.
        expect(step.status.filter((s) => s === 'current')).toHaveLength(step.note.includes('already in the memo') ? 0 : 1);
        expect(step.status.filter((s) => s === 'hit')).toHaveLength(step.hits);
      }
    }
    // A memo answer for a base case has no branch to skip, so the note does not claim one.
    const leafHit = runFib(5, 'memo').steps.find((step) => step.note.startsWith('Call fib(1). It is already in the memo'))!;
    expect(leafHit.note).not.toMatch(/never made/);
  });

  it('longest increasing subsequence only changes the position being worked out', () => {
    const trace = runLis([3, 1, 8, 2, 5, 9, 4, 6, 10, 7]);
    for (let k = 1; k < trace.steps.length; k++) {
      const [before, step] = [trace.steps[k - 1], trace.steps[k]];
      step.len.forEach((value, at) => {
        if (at !== step.i) expect(value).toBe(before.len[at]);
      });
      if (step.improved) expect(step.len[step.i!]).toBe(before.len[step.j!]! + 1);
    }
  });
});

describe('the code in four languages', () => {
  const samples: [string, Sources, string[]][] = [
    ['fibonacci recursion', fibSources.recursion, fibPseudocode.recursion],
    ['fibonacci memo', fibSources.memo, fibPseudocode.memo],
    ['fibonacci table', fibSources.table, fibPseudocode.table],
    ['longest common subsequence', lcsSources, lcsPseudocode],
    ['edit distance', editSources, editPseudocode],
    ['knapsack', knapsackSources, knapsackPseudocode],
    ['coin change', coinSources, coinPseudocode],
    ['longest increasing subsequence', lisSources, lisPseudocode],
  ];

  it.each(samples)('%s marks every line of pseudocode in every language, and no line that does not exist', (_id, sources, pseudocode) => {
    for (const language of ['python', 'java', 'cpp', 'c'] as const) {
      const marked = new Set(parseCode(sources[language]).flatMap((line) => (line.step === undefined ? [] : [line.step])));
      expect([...marked].sort((x, y) => x - y), language).toEqual(pseudocode.map((_, i) => i));
    }
  });
});

describe('the pages', () => {
  it('lists the topics under their ids and groups', () => {
    for (const topic of topics) {
      expect(topic.group).toBe('Dynamic programming');
      expect(topic.summary.length, topic.id).toBeGreaterThan(40);
      expect(topic.summary.length, topic.id).toBeLessThanOrEqual(180);
    }
  });

  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws', (_id, topic) => {
    stage.step = 0;
    const html = renderToString(topic.render());
    expect(html.length).toBeGreaterThan(200);
    expect(html).toContain('Step by step');
    expect(html).toContain('How it works');
  });

  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws every step of its opening run', (_id, topic) => {
    stage.step = 0;
    renderToString(topic.render());
    const total = stage.total;
    // The default input should give a run worth watching.
    expect(total).toBeGreaterThanOrEqual(10);
    expect(total).toBeLessThanOrEqual(120);
    for (let step = 1; step <= total; step++) {
      stage.step = step;
      expect(renderToString(topic.render()).length).toBeGreaterThan(200);
    }
    stage.step = 0;
  });
});
