// Trace adapters of the recursion and backtracking pack: each trace says the same as the topic's own steps (the
// shared contract), its result is the generator's own answer, its counters never go down, and the answers are
// checked against independent reference code written here (a BigInt factorial, a recursive Hanoi generator,
// bitmask and swap enumerations, a brute-force queens count and a separate Sudoku solver), never against the
// pack's own helpers.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import type { Trace } from '../../engine/trace';
import { runHanoi } from './hanoi';
import { topics } from './index';
import { parseItems, parseNumbers, parseWhole } from './parse';
import { strideSteps } from './parts';
import { runQueens } from './queens';
import { runRecursion } from './recursion';
import { runChoices } from './subsets';
import { parsePuzzle, runSudoku } from './sudoku';
import { choicesTrace, hanoiTrace, queensTrace, recursionTrace, sudokuTrace } from './trace';

/** Every counter of every step is at least what it was on the step before. */
function expectCountersNeverGoDown(trace: Trace<unknown, unknown, unknown>) {
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    for (const [name, value] of Object.entries(step.counters)) expect(value, name).toBeGreaterThanOrEqual(before[name] ?? 0);
    before = step.counters;
  }
  expect(trace.result.stats).toEqual(trace.steps.at(-1)!.counters);
}

// ---------------------------------------------------------------- recursion

describe('recursion: trace of the call stack', () => {
  /** factorial the direct way, in BigInt, and the depth a plain recursive version reaches. */
  const factorial = (n: number) => {
    let f = 1n;
    for (let k = 2n; k <= BigInt(n); k++) f *= k;
    return f;
  };
  const refFactorialDepth = (n: number) => {
    let most = 0;
    const go = (k: number, depth: number): bigint => {
      most = Math.max(most, depth);
      return k <= 1 ? 1n : BigInt(k) * go(k - 1, depth + 1);
    };
    const value = go(n, 1);
    return { value, most };
  };
  const refSumDepth = (list: number[]) => {
    let most = 0;
    const go = (i: number, depth: number): number => {
      most = Math.max(most, depth);
      return i === list.length ? 0 : list[i] + go(i + 1, depth + 1);
    };
    return { value: go(0, 1), most };
  };

  it('keeps the contract on the default input (5!) and on a sum with negatives', () => {
    for (const run of [runRecursion('factorial', 5), runRecursion('sum', 0, [10, -4, 7, -2])]) {
      expectTraceContract(recursionTrace(run), 'recursion', run.steps);
    }
  });

  it.each([0, 1, 2, 5, 7, 10])('factorial(%i) equals a direct BigInt computation, and the stack depth matches', (n) => {
    const run = runRecursion('factorial', n);
    const trace = recursionTrace(run);
    expect(BigInt(run.answer)).toBe(factorial(n));
    const ref = refFactorialDepth(n);
    expect(BigInt(run.answer)).toBe(ref.value);
    expect(trace.result.stats.deepest).toBe(ref.most);
    expect(Math.max(...run.steps.map((s) => s.depth))).toBe(ref.most);
    // One call per frame pushed, one return per frame popped.
    expect(trace.result.stats.calls).toBe(ref.most);
    expect(trace.result.stats.returns).toBe(ref.most);
    expectCountersNeverGoDown(trace);
  });

  it.each([[[3, 1, 4, 1, 5]], [[]], [[10, -4, 7, -2]], [[999, -99, 0, 5, 5, 5, 5, 5]]])('sum of %j equals a direct sum, and the stack depth matches', (list) => {
    const run = runRecursion('sum', 0, list);
    const trace = recursionTrace(run);
    const ref = refSumDepth(list);
    expect(run.answer).toBe(list.reduce((t, v) => t + v, 0));
    expect(run.answer).toBe(ref.value);
    expect(trace.result.stats.deepest).toBe(list.length + 1);
    expect(trace.result.stats.deepest).toBe(ref.most);
    expectCountersNeverGoDown(trace);
  });

  it('a one-number list and factorial(0): the answer, the calls and the returns, counted from the events', () => {
    for (const [run, answer] of [
      [runRecursion('sum', 0, [-99]), -99],
      [runRecursion('factorial', 0), 1],
    ] as const) {
      const trace = recursionTrace(run);
      expectTraceContract(trace, 'recursion', run.steps);
      expect(run.answer).toBe(answer);
      trace.steps.forEach((step, i) => {
        const upTo = trace.steps.slice(0, i + 1);
        expect(step.counters.calls).toBe(upTo.filter((s) => s.event.type === 'call').length);
        expect(step.counters.returns).toBe(upTo.filter((s) => s.event.type === 'return').length);
      });
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runRecursion('factorial', 5);
    const trace = recursionTrace(run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toBe('factorial(5) = 120. It took 5 calls, and the call stack was 5 deep at most.');
    expect(trace.result.stats).toEqual({ calls: 5, returns: 5, deepest: 5 });
    const sum = runRecursion('sum', 0, [3, 1, 4, 1, 5]);
    expect(recursionTrace(sum).result.summary).toContain('The sum of [3, 1, 4, 1, 5] is 14.');
  });
});

// ---------------------------------------------------------------- tower-of-hanoi

describe('tower-of-hanoi: trace of the moves', () => {
  type Move = { disc: number; from: number; to: number };
  /** The textbook recursion, written again here. */
  const refMoves = (n: number): Move[] => {
    const out: Move[] = [];
    const go = (k: number, from: number, to: number, spare: number) => {
      if (k === 0) return;
      go(k - 1, from, spare, to);
      out.push({ disc: k, from, to });
      go(k - 1, spare, to, from);
    };
    go(n, 0, 2, 1);
    return out;
  };

  it('keeps the contract on the default input (4 discs) and on 2 discs', () => {
    for (const n of [4, 2]) {
      const run = runHanoi(n);
      expectTraceContract(hanoiTrace(run), 'tower-of-hanoi', run.steps);
    }
  });

  it.each([2, 3, 4, 5, 6, 7])('%i discs: 2^n - 1 legal moves, the same as an independent generator, ending with the whole tower on C', (n) => {
    const trace = hanoiTrace(runHanoi(n));
    // The moves as the trace's own events, in order.
    const moves = trace.steps.filter((s) => s.event.type === 'move').map((s) => ({ disc: s.event.disc!, from: s.event.from!, to: s.event.to! }));
    expect(moves.length).toBe(2 ** n - 1);
    expect(moves).toEqual(refMoves(n));
    // Replay them on our own pegs: never a larger disc on a smaller one, and only the top disc moves.
    const pegs: number[][] = [Array.from({ length: n }, (_, i) => n - i), [], []];
    for (const [i, move] of moves.entries()) {
      expect(pegs[move.from].at(-1)).toBe(move.disc);
      const under = pegs[move.to].at(-1);
      if (under !== undefined) expect(under).toBeGreaterThan(move.disc);
      pegs[move.to].push(pegs[move.from].pop()!);
      // The picture of the step that made this move shows the same pegs.
      const step = trace.steps.filter((s) => s.event.type === 'move')[i];
      expect(step.change.pegs).toEqual(pegs);
    }
    expect(pegs).toEqual([[], [], Array.from({ length: n }, (_, i) => n - i)]);
    expect(trace.result.stats.moves).toBe(2 ** n - 1);
    // 2^n - 1 calls (one per node of the recursion tree with k >= 1), and never deeper than n.
    expect(trace.result.stats.calls).toBe(2 ** n - 1);
    expect(trace.result.stats.deepest).toBe(n);
    expectCountersNeverGoDown(trace);
  });

  it('the moves and calls counters equal the move and call events counted in order (7 discs)', () => {
    const trace = hanoiTrace(runHanoi(7));
    let moves = 0;
    let calls = 0;
    for (const step of trace.steps) {
      if (step.event.type === 'move') moves++;
      if (step.event.type === 'call') calls++;
      expect(step.counters.moves).toBe(moves);
      expect(step.counters.calls).toBe(calls);
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runHanoi(3);
    const trace = hanoiTrace(run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toBe('All 3 discs moved from peg A to peg C in 7 moves and 7 calls, with the call stack 3 deep at most.');
    expect(trace.steps.find((s) => s.event.type === 'move')!.a11y).toContain('Now peg A holds discs 3, 2, peg B holds nothing and peg C holds disc 1, from the bottom up.');
  });
});

// ---------------------------------------------------------------- permutations (the page shows subsets and orderings)

describe('permutations: trace of subsets and orderings', () => {
  /** Every subset by bitmask, items kept in their given order. */
  const refSubsets = (items: string[]) =>
    Array.from({ length: 2 ** items.length }, (_, mask) => items.filter((_, i) => mask & (1 << i)).join(','));
  /** Every ordering by repeated insertion. */
  const refOrderings = (items: string[]): string[][] =>
    items.reduce<string[][]>((acc, item) => acc.flatMap((perm) => Array.from({ length: perm.length + 1 }, (_, i) => [...perm.slice(0, i), item, ...perm.slice(i)])), [[]]);
  const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

  it('keeps the contract on the default input (subsets of a b c) and on the orderings of a b c d', () => {
    const one = runChoices('subsets', ['a', 'b', 'c']);
    expectTraceContract(choicesTrace(one), 'permutations', one.steps);
    const two = runChoices('orderings', ['a', 'b', 'c', 'd']);
    expectTraceContract(choicesTrace(two), 'permutations', two.steps);
  });

  it.each([[['x']], [['a', 'b', 'c']], [['1', '2', '3', '4']], [['v', 'w', 'x', 'y', 'z']]])('subsets of %j: the same set as a bitmask enumeration, no duplicates, 2^n of them', (items) => {
    const run = runChoices('subsets', items);
    const trace = choicesTrace(run);
    // Results read from the trace: the node each "record" step is at.
    const found = trace.steps.filter((s) => s.event.type === 'record').map((s) => run.nodes[s.event.node].chosen.join(','));
    expect(found.length).toBe(2 ** items.length);
    expect(new Set(found).size).toBe(found.length);
    expect([...found].sort()).toEqual(refSubsets(items).sort());
    expect(trace.result.stats.results).toBe(2 ** items.length);
    expectCountersNeverGoDown(trace);
  });

  it.each([[['a']], [['a', 'b']], [['a', 'b', 'c']], [['a', 'b', 'c', 'd']]])('orderings of %j: the same set as an independent enumeration, no duplicates, n! of them', (items) => {
    const run = runChoices('orderings', items);
    const trace = choicesTrace(run);
    const found = trace.steps.filter((s) => s.event.type === 'record').map((s) => run.nodes[s.event.node].chosen.join(','));
    expect(found.length).toBe(factorial(items.length));
    expect(new Set(found).size).toBe(found.length);
    expect([...found].sort()).toEqual(refOrderings(items).map((p) => p.join(',')).sort());
    expectCountersNeverGoDown(trace);
  });

  it('two-character items (10, 1, a): orderings match the enumeration, and the counters equal the events counted in order', () => {
    const items = ['10', '1', 'a'];
    const run = runChoices('orderings', items);
    const trace = choicesTrace(run);
    expectTraceContract(trace, 'permutations', run.steps);
    const found = trace.steps.filter((s) => s.event.type === 'record').map((s) => run.nodes[s.event.node].chosen.join('|'));
    expect([...found].sort()).toEqual(refOrderings(items).map((p) => p.join('|')).sort());
    let calls = 1; // the first call, made before any step
    let results = 0;
    let backs = 0;
    for (const step of trace.steps) {
      if (step.event.type === 'down' || step.event.type === 'record') calls++;
      if (step.event.type === 'record') results++;
      if (step.event.type === 'up') backs++;
      expect(step.counters).toEqual({ calls, results, backtracks: backs });
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runChoices('subsets', ['a', 'b', 'c']);
    const trace = choicesTrace(run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toBe('The 8 subsets of a, b, c, in the order they were recorded: {a, b, c}, {a, b}, {a, c}, {a}, {b, c}, {b}, {c}, {}.');
    expect(trace.result.stats.results).toBe(run.results.length);
    expect(trace.result.stats.calls).toBe(run.nodes.length);
  });
});

// ---------------------------------------------------------------- n-queens

describe('n-queens: trace of the search', () => {
  /** Valid when no two queens share a row (one per row by construction), a column or a diagonal. */
  const valid = (cols: number[], n: number) => {
    if (cols.length !== n) return false;
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        if (cols[a] === cols[b] || Math.abs(cols[a] - cols[b]) === b - a) return false;
      }
    }
    return true;
  };
  /** Brute force: every arrangement of one queen per row and column, kept if no diagonal is shared. */
  const bruteForce = (n: number) => {
    const out: string[] = [];
    const perm = (prefix: number[], rest: number[]) => {
      if (rest.length === 0) {
        if (valid(prefix, n)) out.push(prefix.join(''));
        return;
      }
      rest.forEach((c, i) => perm([...prefix, c], [...rest.slice(0, i), ...rest.slice(i + 1)]));
    };
    perm([], Array.from({ length: n }, (_, i) => i));
    return out;
  };
  const KNOWN: Record<number, number> = { 4: 2, 5: 10, 6: 4, 7: 40, 8: 92 };

  it('keeps the contract on the default input (4 queens, every solution) and on 6 queens, first solution', () => {
    const one = runQueens(4, 'all');
    expectTraceContract(queensTrace(one), 'n-queens', one.steps);
    const two = runQueens(6, 'first');
    expectTraceContract(queensTrace(two), 'n-queens', two.steps);
  });

  it('keeps the contract when the page plays a long run 10 or 100 steps at a time', () => {
    const run = runQueens(8, 'all');
    for (const stride of ['10', '100'] as const) {
      const played = strideSteps(run.steps, stride);
      const trace = queensTrace(run, played);
      expectTraceContract(trace, 'n-queens', played);
      expect(trace.result.stats.solutions).toBe(92);
      expect(trace.steps[0].a11y).toMatch(/^Step 1 of [\d,]+ \(step [\d,]+ of the whole run\): /);
    }
  });

  it.each([4, 5, 6, 7, 8])('%i queens: every solution is valid, the count is the known one, and the set equals a brute force', (n) => {
    const run = runQueens(n, 'all');
    const trace = queensTrace(run);
    // The solutions as the trace shows them: the queens on the board at each "solution" step.
    const found = trace.steps.filter((s) => s.event.type === 'solution').map((s) => s.change.queens);
    for (const cols of found) expect(valid(cols, n)).toBe(true);
    expect(found.length).toBe(KNOWN[n]);
    expect(trace.result.stats.solutions).toBe(KNOWN[n]);
    expect(found.map((c) => c.join('')).sort()).toEqual(bruteForce(n).sort());
    expectCountersNeverGoDown(trace);
  });

  it.each([4, 5, 6, 7, 8])('%i queens, first solution: it is valid and is the first one the full search finds', (n) => {
    const first = runQueens(n, 'first');
    const trace = queensTrace(first);
    const shown = trace.steps.at(-1)!.change;
    expect(shown.kind).toBe('solution');
    expect(valid(shown.queens, n)).toBe(true);
    expect(shown.queens).toEqual(runQueens(n, 'all').solutions[0]);
  });

  it('every placed queen is on a square no earlier queen attacks, checked independently', () => {
    const trace = queensTrace(runQueens(6, 'all'));
    for (const step of trace.steps) expect(valid(step.change.queens, step.change.queens.length)).toBe(true);
  });

  it('8 queens: the counters equal the events counted in order, and 15,720 squares are tried as the page says', () => {
    const trace = queensTrace(runQueens(8, 'all'));
    let tries = 0;
    let placements = 0;
    let backtracks = 0;
    let solutions = 0;
    for (const step of trace.steps) {
      const kind = step.event.type;
      if (kind === 'place' || kind === 'reject') tries++;
      if (kind === 'place') placements++;
      if (kind === 'backtrack') backtracks++;
      if (kind === 'solution') solutions++;
      expect(step.counters).toEqual({ tries, placements, backtracks, solutions });
    }
    expect(tries).toBe(15720);
  });

  it('a solution step says where the queens are, in text', () => {
    const trace = queensTrace(runQueens(4, 'all'));
    const lines = trace.steps.filter((s) => s.event.type === 'solution').map((s) => s.a11y);
    expect(lines[0]).toContain('The queens are in columns 1, 3, 0, 2, row 0 first.');
    expect(lines[1]).toContain('The queens are in columns 2, 0, 3, 1, row 0 first.');
  });

  it("the result is the generator's own answer", () => {
    const run = runQueens(4, 'all');
    const trace = queensTrace(run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toContain('4 queens can be placed in 2 different ways');
    expect(trace.result.summary).toContain('1: columns 1, 3, 0, 2; 2: columns 2, 0, 3, 1.');
    const first = queensTrace(runQueens(5, 'first'));
    expect(first.result.summary).toContain('The first solution puts the queens, row 0 first, in columns 0, 2, 4, 1, 3');
    expect(first.result.stats.backtracks).toBe(0);
  });
});

// ---------------------------------------------------------------- sudoku

describe('sudoku: trace of the solver', () => {
  const NEARLY = '534..8....7..9.3481.8342567.59.6142...68..7917.392.8..9.15.7.842.74..6.5.45.86179';
  const FORTY = '534....1267...5.4....34..67...7.14....6.537...1.9...5.961537284287......3..2.6179';
  const IMPOSSIBLE = '534..8....7..9.3481.8342567.59.6142...68..7917.392.8..9.15.3.842.74..6.5.45.86179';
  const CLASSIC = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
  const HARD = '..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9';
  const grid = (text: string) => Uint8Array.from([...text].map((ch) => (ch === '.' ? 0 : Number(ch))));

  /** Each row, column and box holds 1 to 9 exactly once. */
  const solvedOk = (g: ArrayLike<number>) => {
    const units: number[][] = [];
    for (let i = 0; i < 9; i++) {
      units.push(Array.from({ length: 9 }, (_, j) => i * 9 + j));
      units.push(Array.from({ length: 9 }, (_, j) => j * 9 + i));
      units.push(Array.from({ length: 9 }, (_, j) => (3 * Math.floor(i / 3) + Math.floor(j / 3)) * 9 + 3 * (i % 3) + (j % 3)));
    }
    return units.every((u) => new Set(u.map((c) => g[c])).size === 9 && u.every((c) => g[c] >= 1 && g[c] <= 9));
  };
  /** A separate solver: fills the cell with the fewest candidates first, counting solutions up to 2. */
  const refSolve = (text: string) => {
    const g = [...grid(text)];
    let first: number[] | undefined;
    let found = 0;
    const fits = (cell: number, d: number) => {
      const r = Math.floor(cell / 9);
      const c = cell % 9;
      for (let i = 0; i < 9; i++) if (g[r * 9 + i] === d || g[i * 9 + c] === d) return false;
      const br = r - (r % 3);
      const bc = c - (c % 3);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (g[(br + i) * 9 + bc + j] === d) return false;
      return true;
    };
    const go = (): void => {
      if (found >= 2) return;
      let best = -1;
      let options: number[] = [];
      for (let cell = 0; cell < 81; cell++) {
        if (g[cell] !== 0) continue;
        const here = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => fits(cell, d));
        if (best === -1 || here.length < options.length) [best, options] = [cell, here];
        if (here.length === 0) return;
      }
      if (best === -1) {
        found++;
        first ??= [...g];
        return;
      }
      for (const d of options) {
        g[best] = d;
        go();
        g[best] = 0;
      }
    };
    go();
    return { solution: first, count: found };
  };

  it('keeps the contract on the default input (the nearly finished preset) and on the puzzle with no solution', () => {
    for (const text of [NEARLY, IMPOSSIBLE]) {
      const run = runSudoku(grid(text));
      expectTraceContract(sudokuTrace(run), 'sudoku', run.steps);
    }
  });

  it('keeps the contract when the page plays a long run 10 or 100 steps at a time', () => {
    const run = runSudoku(grid(CLASSIC));
    for (const stride of ['10', '100'] as const) {
      const played = strideSteps(run.steps, stride);
      const trace = sudokuTrace(run, played);
      expectTraceContract(trace, 'sudoku', played);
      expect(trace.result.stats.tries).toBe(run.steps.at(-1)!.tries);
    }
  });

  it.each([
    ['nearly finished', NEARLY],
    ['forty empty cells', FORTY],
    ['the classic puzzle', CLASSIC],
  ])('%s: the solution is valid, keeps every given and equals an independent solver', (_, text) => {
    const run = runSudoku(grid(text));
    const trace = sudokuTrace(run);
    const shown = trace.steps.at(-1)!.change;
    expect(shown.kind).toBe('solved');
    expect(solvedOk(shown.grid)).toBe(true);
    [...text].forEach((ch, cell) => ch !== '.' && expect(shown.grid[cell]).toBe(Number(ch)));
    const ref = refSolve(text);
    expect(ref.count).toBe(1);
    expect(Array.from(shown.grid)).toEqual(ref.solution);
    expectCountersNeverGoDown(trace);
  });

  it('the puzzle with no solution is reported as impossible, and an independent solver agrees', () => {
    const run = runSudoku(grid(IMPOSSIBLE));
    const trace = sudokuTrace(run);
    expect(trace.steps.at(-1)!.change.kind).toBe('impossible');
    expect(trace.result.summary).toMatch(/^This puzzle has no solution/);
    expect(refSolve(IMPOSSIBLE).count).toBe(0);
  });

  it('the puzzle built to defeat the method is reported as given up, not as wrong or impossible; it does have a solution', () => {
    const run = runSudoku(grid(HARD));
    const trace = sudokuTrace(run, strideSteps(run.steps, '100'));
    expect(trace.steps.at(-1)!.change.kind).toBe('gave-up');
    expect(trace.result.summary).toMatch(/^The solver gave up after 50,000 digits tried/);
    const ref = refSolve(HARD);
    expect(ref.count).toBeGreaterThanOrEqual(1);
    expect(solvedOk(ref.solution!)).toBe(true);
  });

  it('a first empty cell with no digit left is reported as impossible after 9 tries, and an independent solver agrees', () => {
    // Row 1 holds 1 to 8 and column 1 holds a 9, so the top-left cell can take nothing.
    const text = '.12345678' + '9........' + '.'.repeat(63);
    const parsed = parsePuzzle(text);
    expect(parsed.error).toBeUndefined();
    const run = runSudoku(parsed.value!);
    const trace = sudokuTrace(run);
    expectTraceContract(trace, 'sudoku', run.steps);
    expect(run.outcome).toBe('impossible');
    expect(trace.result.stats).toEqual({ tries: 9, placements: 0, undos: 0 });
    expect(refSolve(text).count).toBe(0);
  });

  it('a puzzle with many answers (only row 1 given) ends on a valid grid that keeps every given', () => {
    const text = '123456789' + '.'.repeat(72);
    const run = runSudoku(grid(text));
    const shown = sudokuTrace(run).steps.at(-1)!.change;
    expect(shown.kind).toBe('solved');
    expect(solvedOk(shown.grid)).toBe(true);
    [...text].forEach((ch, cell) => ch !== '.' && expect(shown.grid[cell]).toBe(Number(ch)));
    expect(refSolve(text).count).toBe(2); // the reference stops counting at 2
  });

  it('the counters equal the events counted in order (the classic puzzle), and the solved step lists the rows', () => {
    const run = runSudoku(grid(CLASSIC));
    const trace = sudokuTrace(run);
    let tries = 0;
    let placements = 0;
    let undos = 0;
    for (const step of trace.steps) {
      const kind = step.event.type;
      if (kind === 'place' || kind === 'reject') tries++;
      if (kind === 'place') placements++;
      if (kind === 'undo') undos++;
      expect(step.counters).toEqual({ tries, placements, undos });
    }
    expect(trace.steps.at(-1)!.a11y).toContain('The finished rows, top to bottom: 534678912, 672195348, ');
  });

  it("the result is the generator's own answer", () => {
    const run = runSudoku(grid(NEARLY));
    const trace = sudokuTrace(run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toContain(`The finished rows, top to bottom: ${Array.from({ length: 9 }, (_, r) => Array.from(run.solution!.slice(r * 9, r * 9 + 9)).join('')).join(', ')}.`);
    expect(trace.result.stats).toEqual({ tries: run.steps.at(-1)!.tries, placements: run.steps.at(-1)!.placements, undos: run.steps.at(-1)!.undos });
  });
});

// ---------------------------------------------------------------- the pages

describe('backtracking pages: steps as text and input checks (recursion, tower-of-hanoi, permutations, n-queens, sudoku)', () => {
  it.each(['recursion', 'tower-of-hanoi', 'permutations', 'n-queens', 'sudoku'])('the %s page shows its steps as text inside the step-by-step region', (id) => {
    const html = renderToString(createElement(() => topics.find((t) => t.id === id)!.render()));
    expect(html).toMatch(/role="region" aria-label="[^"]+, step by step"/);
    expect(html).toMatch(/All (<!-- -->)?\d+(<!-- -->)? steps as text/);
  });

  it('empty and invalid input give a readable message (the page then shows no player)', () => {
    expect(parseWhole('', 'n', 0, 10).error).toMatch(/whole number from 0 to 10/);
    expect(parseWhole('2.5', 'the number of discs', 2, 7).error).toMatch(/The number of discs must be a whole number from 2 to 7/);
    expect(parseWhole('9', 'the board size', 4, 8).error).toMatch(/from 4 to 8/);
    expect(parseNumbers('1, x', 'numbers', { min: -99, max: 999, most: 8, least: 0 }).error).toMatch(/"x" in the numbers/);
    // An empty list is allowed for the sum: its answer is 0, from the base case.
    expect(parseNumbers('', 'numbers', { min: -99, max: 999, most: 8, least: 0 })).toEqual({ value: [] });
    expect(parseItems('', 4).error).toMatch(/Type a few items/);
    expect(parseItems('a a', 4).error).toMatch(/appears twice/);
    expect(parsePuzzle('').error).toMatch(/Type a puzzle/);
    expect(parsePuzzle('12x').error).toMatch(/"x" is not allowed/);
    expect(parsePuzzle('123').error).toMatch(/81 cells/);
  });
});
