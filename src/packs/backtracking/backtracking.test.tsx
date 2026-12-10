// Tests for the recursion and backtracking pack. Answers are checked against
// known counts (2ⁿ − 1 Hanoi moves, 92 solutions to eight queens, n! orderings,
// 2ⁿ subsets) and against simple independent checks written here. Every move,
// placement and filled cell is checked against the rules of its puzzle, and
// every page is drawn at several steps of its opening run.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseCode, type Sources } from '../../dsa/code';
import { fewestMoves, hanoiPseudocode, runHanoi } from './hanoi';
import { hanoiSources } from './hanoiCode';
import { topics } from './index';
import { parseItems, parseNumbers, parseWhole } from './parse';
import { strideSteps } from './parts';
import { recursionPseudocode, runRecursion } from './recursion';
import { recursionSources } from './recursionCode';
import { choicePseudocode, choiceTree, runChoices } from './subsets';
import { choiceSources } from './subsetsCode';
import { attacker, queensPseudocode, runQueens } from './queens';
import { queensSources } from './queensCode';
import { conflictFor, isValidSolution, parsePuzzle, runSudoku, sudokuPseudocode } from './sudoku';
import { sudokuSources } from './sudokuCode';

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

describe('reading the input', () => {
  it('reads numbers, lists and items, and explains what is wrong', () => {
    expect(parseWhole('4', 'n', 2, 7)).toEqual({ value: 4 });
    expect(parseWhole('8', 'n', 2, 7).error).toMatch(/from 2 to 7/);
    expect(parseWhole('', 'n', 2, 7).error).toBeDefined();
    expect(parseWhole('2.5', 'n', 2, 7).error).toBeDefined();
    expect(parseNumbers('3, 1 4', 'numbers', { min: -9, max: 99, most: 8, least: 0 })).toEqual({ value: [3, 1, 4] });
    expect(parseNumbers('', 'numbers', { min: -9, max: 99, most: 8, least: 0 })).toEqual({ value: [] });
    expect(parseNumbers('', 'numbers', { min: -9, max: 99, most: 8 }).error).toBeDefined();
    expect(parseNumbers('1, x', 'numbers', { min: -9, max: 99, most: 8 }).error).toMatch(/"x"/);
    expect(parseNumbers('1 2 3', 'numbers', { min: -9, max: 99, most: 2 }).error).toMatch(/at most 2/);
    expect(parseItems('a b, c', 4)).toEqual({ value: ['a', 'b', 'c'] });
    expect(parseItems('', 4).error).toBeDefined();
    expect(parseItems('a a', 4).error).toMatch(/twice/);
    expect(parseItems('abc', 4).error).toMatch(/short/);
    expect(parseItems('a b c d e', 4).error).toMatch(/at most 4/);
  });

  it('keeps every k-th step and the last one when playing in bigger jumps', () => {
    const steps = Array.from({ length: 25 }, (_, i) => i + 1);
    expect(strideSteps(steps, '1')).toBe(steps);
    expect(strideSteps(steps, '10')).toEqual([10, 20, 25]);
    expect(strideSteps(steps.slice(0, 20), '10')).toEqual([10, 20]);
    expect(strideSteps([], '100')).toEqual([]);
  });
});

describe('recursion and the call stack', () => {
  it.each([
    [0, 1],
    [1, 1],
    [5, 120],
    [10, 3628800],
  ])('works out factorial(%i) = %i', (n, answer) => {
    const trace = runRecursion('factorial', n);
    expect(trace.answer).toBe(answer);
    // One call per level down to factorial(1), or just factorial(0).
    const levels = Math.max(1, n);
    expect(trace.rows).toHaveLength(levels);
    expect(trace.steps).toHaveLength(2 * levels);
    expect(trace.steps.at(-1)!.returned).toEqual(Array.from({ length: levels }, (_, k) => [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800][n - k]));
  });

  it.each([
    [[3, 1, 4, 1, 5], 14],
    [[], 0],
    [[10, -4, 7, -2], 11],
    [[999, 999, 999, 999, 999, 999, 999, 999], 7992],
  ])('adds up %j to %i', (list, answer) => {
    const trace = runRecursion('sum', 0, list);
    expect(trace.answer).toBe(answer);
    expect(trace.rows).toHaveLength(list.length + 1);
    // Each call returns the sum of the list from its index on.
    const last = trace.steps.at(-1)!;
    last.returned.forEach((value, i) => expect(value).toBe(list.slice(i).reduce((a, b) => a + b, 0)));
  });

  it('pushes a frame on every call and pops one on every return', () => {
    const trace = runRecursion('factorial', 6);
    let depth = 0;
    for (const step of trace.steps) {
      expect(step.depth).toBe(step.kind === 'call' ? depth + 1 : depth - 1);
      depth = step.depth;
    }
    expect(depth).toBe(0);
    expect(trace.steps.filter((s) => s.kind === 'call').map((s) => s.line)).toEqual([0, 2, 2, 2, 2, 2]);
    expect(trace.steps.find((s) => s.kind === 'return')!.line).toBe(1);
  });
});

describe('Tower of Hanoi', () => {
  it.each([2, 3, 4, 5, 6, 7])('moves %i discs from A to C in 2^n - 1 legal moves', (n) => {
    const trace = runHanoi(n);
    expect(trace.moves).toHaveLength(fewestMoves(n));
    // Replay the moves on our own pegs and check every one against the rules.
    const pegs: number[][] = [Array.from({ length: n }, (_, i) => n - i), [], []];
    for (const { disc, from, to } of trace.moves) {
      expect(pegs[from].at(-1)).toBe(disc);
      const below = pegs[to].at(-1);
      expect(below === undefined || below > disc).toBe(true);
      pegs[to].push(pegs[from].pop()!);
    }
    expect(pegs).toEqual([[], [], Array.from({ length: n }, (_, i) => n - i)]);
    // Disc k moves 2^(n-k) times: the smallest disc moves on every other move.
    for (let k = 1; k <= n; k++) expect(trace.moves.filter((m) => m.disc === k)).toHaveLength(2 ** (n - k));
  });

  it('says "disc 1 ... is" and "the 2 discs ... are" in its notes', () => {
    const notes = runHanoi(3).steps.map((s) => s.note);
    expect(notes.some((note) => note.includes('disc 1, which was above disc 2, is now on'))).toBe(true);
    expect(notes.some((note) => note.includes('the 2 discs above disc 3 are now on'))).toBe(true);
    expect(notes.some((note) => /the 1 disc/.test(note))).toBe(false);
  });

  it('matches the textbook move list for three discs', () => {
    const names = 'ABC';
    const list = runHanoi(3).moves.map((m) => `${m.disc}${names[m.from]}${names[m.to]}`);
    expect(list).toEqual(['1AC', '2AB', '1CB', '3AC', '1BA', '2BC', '1AC']);
  });

  it('records one call, one move and one return for every call, and the stack never goes deeper than n', () => {
    const trace = runHanoi(5);
    const count = (kind: string) => trace.steps.filter((s) => s.kind === kind).length;
    expect(count('call')).toBe(31);
    expect(count('move')).toBe(31);
    expect(count('return')).toBe(31);
    expect(Math.max(...trace.steps.map((s) => s.frames.length))).toBe(5);
    expect(trace.steps.at(-1)!.frames).toEqual([]);
    // The pegs in each move step agree with the move list.
    const moveSteps = trace.steps.filter((s) => s.kind === 'move');
    moveSteps.forEach((s, i) => expect(s.moved).toEqual(trace.moves[i]));
    expect(trace.steps.every((s) => s.note.length > 10 && s.line >= 0 && s.line < hanoiPseudocode.length)).toBe(true);
  });
});

/** True when no two queens share a column or a diagonal (one queen per row by construction). */
const peaceful = (cols: number[]) =>
  cols.every((c, r) => cols.every((d, s) => s === r || (c !== d && Math.abs(c - d) !== Math.abs(r - s))));

/** Counts the solutions by trying every arrangement with one queen per row and column. */
function bruteForceQueens(n: number): number {
  let count = 0;
  const permute = (cols: number[], left: number[]) => {
    if (left.length === 0) {
      if (peaceful(cols)) count++;
      return;
    }
    left.forEach((c, i) => permute([...cols, c], [...left.slice(0, i), ...left.slice(i + 1)]));
  };
  permute([], Array.from({ length: n }, (_, i) => i));
  return count;
}

describe('N-Queens', () => {
  it.each([
    [4, 2],
    [5, 10],
    [6, 4],
    [7, 40],
    [8, 92],
  ])('finds every solution for %i queens: %i of them, all different and all valid', (n, count) => {
    const trace = runQueens(n, 'all');
    expect(trace.solutions).toHaveLength(count);
    expect(new Set(trace.solutions.map((s) => s.join(','))).size).toBe(count);
    for (const cols of trace.solutions) {
      expect(cols).toHaveLength(n);
      expect(peaceful(cols)).toBe(true);
    }
    if (n <= 7) expect(bruteForceQueens(n)).toBe(count);
  });

  it('stops at the first solution, which is the leftmost one', () => {
    expect(runQueens(4, 'first').solutions).toEqual([[1, 3, 0, 2]]);
    expect(runQueens(5, 'first').solutions).toEqual([[0, 2, 4, 1, 3]]);
    expect(runQueens(8, 'first').solutions).toEqual([[0, 4, 7, 5, 2, 6, 1, 3]]);
    // The leftmost solution is the first one the full search finds.
    for (const n of [4, 5, 6, 7, 8]) expect(runQueens(n, 'first').solutions[0]).toEqual(runQueens(n, 'all').solutions[0]);
  });

  it('counts tries, placements and backtracks the same way as an independent run', () => {
    // From a separate Python run of the same search: [tries, placements, backtracks].
    const expected: Record<string, number[]> = {
      '4 first': [26, 8, 4],
      '6 first': [171, 31, 25],
      '8 first': [876, 113, 105],
      '4 all': [60, 16, 16],
      '8 all': [15720, 2056, 2056],
    };
    for (const [key, [tries, placements, backtracks]] of Object.entries(expected)) {
      const [n, mode] = key.split(' ');
      const last = runQueens(Number(n), mode as 'first' | 'all').steps.at(-1)!;
      expect([last.tries, last.placements, last.backtracks], key).toEqual([tries, placements, backtracks]);
    }
  });

  it('needs no backtracking for the first solution of 5 queens, as its preset says', () => {
    const last = runQueens(5, 'first').steps.at(-1)!;
    expect(last.backtracks).toBe(0);
    expect(last.kind).toBe('solution');
  });

  it('only rejects attacked squares and only places queens on safe ones', () => {
    for (const step of runQueens(6, 'all').steps) {
      if (step.kind === 'reject') {
        const { attack, tried } = step;
        expect(attack && tried).toBeTruthy();
        const sameCol = attack!.col === tried!.col;
        const sameDiagonal = Math.abs(attack!.col - tried!.col) === tried!.row - attack!.row;
        expect(sameCol || sameDiagonal).toBe(true);
        expect(step.queens[attack!.row]).toBe(attack!.col);
      }
      if (step.kind === 'place') {
        expect(attacker(step.queens, step.tried!.row, step.tried!.col)).toBeUndefined();
        expect(step.queens[step.tried!.row]).toBe(step.tried!.col);
      }
      if (step.kind === 'backtrack') expect(step.queens).toHaveLength(step.removed!.row);
      expect(peaceful(step.queens)).toBe(true);
    }
  });
});

const CLASSIC = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
// The published solution of the classic puzzle above.
const CLASSIC_SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const EASY = '534..8....7..9.3481.8342567.59.6142...68..7917.392.8..9.15.7.842.74..6.5.45.86179';
const NO_SOLUTION = '534..8....7..9.3481.8342567.59.6142...68..7917.392.8..9.15.3.842.74..6.5.45.86179';
const puzzle = (text: string) => parsePuzzle(text).value!;

describe('Sudoku solver', () => {
  it('solves the classic puzzle to its published solution', () => {
    const trace = runSudoku(puzzle(CLASSIC));
    expect(trace.outcome).toBe('solved');
    expect(Array.from(trace.solution!).join('')).toBe(CLASSIC_SOLUTION);
    // From a separate Python run of the same search.
    expect(trace.steps.at(-1)!.tries).toBe(37652);
    expect(trace.steps.at(-1)!.undos).toBe(4157);
  });

  it('keeps the givens and fills a valid grid for every solvable preset', () => {
    for (const text of [EASY, CLASSIC, '534....1267...5.4....34..67...7.14....6.537...1.9...5.961537284287......3..2.6179']) {
      const p = puzzle(text);
      const trace = runSudoku(p);
      expect(trace.outcome).toBe('solved');
      expect(isValidSolution(trace.solution!)).toBe(true);
      p.forEach((v, i) => v !== 0 && expect(trace.solution![i]).toBe(v));
    }
  });

  it('keeps the opening run short enough to watch step by step', () => {
    const trace = runSudoku(puzzle(EASY));
    expect(trace.steps.length).toBeGreaterThan(100);
    expect(trace.steps.length).toBeLessThan(400);
    expect(trace.steps.some((s) => s.kind === 'undo')).toBe(true);
  });

  it('reports a puzzle with no solution, and gives up on one built to defeat it', () => {
    expect(runSudoku(puzzle(NO_SOLUTION)).outcome).toBe('impossible');
    const hard = runSudoku(puzzle('..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9'));
    expect(hard.outcome).toBe('gave-up');
    expect(hard.steps.at(-1)!.tries).toBe(50000);
  });

  it('only rejects digits that clash and only writes digits that fit', () => {
    const p = puzzle(EASY);
    for (const step of runSudoku(p).steps) {
      if (step.kind === 'reject') {
        const { cell, unit } = step.conflict!;
        expect(step.grid[cell]).toBe(step.digit);
        const [r1, c1, r2, c2] = [Math.floor(cell / 9), cell % 9, Math.floor(step.cell / 9), step.cell % 9];
        if (unit === 'row') expect(r1).toBe(r2);
        if (unit === 'column') expect(c1).toBe(c2);
        if (unit === 'box') expect([Math.floor(r1 / 3), Math.floor(c1 / 3)]).toEqual([Math.floor(r2 / 3), Math.floor(c2 / 3)]);
      }
      if (step.kind === 'place') {
        expect(step.grid[step.cell]).toBe(step.digit);
        const without = Uint8Array.from(step.grid);
        without[step.cell] = 0;
        expect(conflictFor(without, step.cell, step.digit)).toBeUndefined();
      }
      if (step.kind === 'undo') expect(step.grid[step.cleared!]).toBe(0);
      // Givens never change.
      p.forEach((v, i) => v !== 0 && expect(step.grid[i]).toBe(v));
    }
  });

  it('matches what the preset labels promise', () => {
    // From the independent Python run: 30 empty cells and 223 tries; 40 empty cells and 543 tries.
    const easy = runSudoku(puzzle(EASY));
    expect(puzzle(EASY).filter((v) => v === 0)).toHaveLength(30);
    expect(easy.steps.at(-1)!.tries).toBe(223);
    const forty = '534....1267...5.4....34..67...7.14....6.537...1.9...5.961537284287......3..2.6179';
    expect(puzzle(forty).filter((v) => v === 0)).toHaveLength(40);
    expect(runSudoku(puzzle(forty)).steps.at(-1)!.tries).toBe(543);
    expect(puzzle(CLASSIC).filter((v) => v === 0)).toHaveLength(51);
  });

  it('writes "an 8", not "a 8", in its notes', () => {
    const notes = runSudoku(puzzle(CLASSIC)).steps.map((s) => s.note);
    expect(notes.some((note) => / an 8,/.test(note))).toBe(true);
    expect(notes.some((note) => / a 8\b/.test(note))).toBe(false);
  });

  it('reads a typed puzzle and explains what is wrong with a bad one', () => {
    expect(parsePuzzle(CLASSIC).value).toHaveLength(81);
    expect(parsePuzzle(CLASSIC.replace(/\./g, '0')).value).toHaveLength(81);
    expect(parsePuzzle('53..7.... 6..195...|.98....6.\n' + CLASSIC.slice(27)).value).toHaveLength(81);
    expect(parsePuzzle('').error).toMatch(/81 characters/);
    expect(parsePuzzle(CLASSIC.slice(1)).error).toMatch(/80 characters/);
    expect(parsePuzzle(CLASSIC.replace('7', 'x')).error).toMatch(/"x"/);
    expect(parsePuzzle('55' + CLASSIC.slice(2)).error).toMatch(/share a row/);
    expect(parsePuzzle(CLASSIC_SOLUTION).error).toMatch(/already filled/);
  });
});

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

describe('subsets and permutations', () => {
  it.each([1, 2, 3, 4, 5])('lists all 2^n subsets of %i items, each once', (n) => {
    const items = ['a', 'b', 'c', 'd', 'e'].slice(0, n);
    const trace = runChoices('subsets', items);
    expect(trace.results).toHaveLength(2 ** n);
    // Compare with the subsets read off the bits of 0 ... 2^n - 1.
    const byBits = Array.from({ length: 2 ** n }, (_, mask) => items.filter((_, i) => mask & (1 << i)).join(''));
    expect(trace.results.map((r) => r.items.join('')).sort()).toEqual(byBits.sort());
    // The tree has 2^(n+1) - 1 calls and the walk goes down and back up every edge once.
    expect(trace.nodes).toHaveLength(2 ** (n + 1) - 1);
    expect(trace.steps).toHaveLength(2 * (trace.nodes.length - 1));
  });

  it.each([1, 2, 3, 4])('lists all n! orderings of %i items, each once', (n) => {
    const items = ['w', 'x', 'y', 'z'].slice(0, n);
    const trace = runChoices('orderings', items);
    expect(trace.results).toHaveLength(factorial(n));
    const joined = trace.results.map((r) => r.items.join(''));
    expect(new Set(joined).size).toBe(factorial(n));
    for (const r of trace.results) expect([...r.items].sort()).toEqual(items);
    // They come out in dictionary order, because items are tried in order.
    expect(joined).toEqual([...joined].sort());
  });

  it('takes an item before skipping it, so the full set comes first and the empty set last', () => {
    const results = runChoices('subsets', ['a', 'b', 'c']).results.map((r) => r.items.join(''));
    expect(results).toEqual(['abc', 'ab', 'ac', 'a', 'bc', 'b', 'c', '']);
  });

  it('lays the tree out with every parent over its children and the leaves in order', () => {
    const { nodes, leaves } = choiceTree('orderings', ['a', 'b', 'c']);
    expect(leaves).toBe(6);
    const leafXs = nodes.filter((nd) => nd.children.length === 0).map((nd) => nd.x);
    expect(leafXs).toEqual([0, 1, 2, 3, 4, 5]);
    for (const node of nodes) if (node.children.length) expect(node.x).toBeCloseTo((nodes[node.children[0]].x + nodes[node.children.at(-1)!].x) / 2);
  });

  it('keeps the steps consistent: the current node is always reached, and results only grow', () => {
    for (const mode of ['subsets', 'orderings'] as const) {
      const trace = runChoices(mode, ['1', '2', '3']);
      let results = 0;
      for (const step of trace.steps) {
        expect(step.node).toBeLessThanOrEqual(step.reached);
        expect(step.results).toBeGreaterThanOrEqual(results);
        results = step.results;
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(choicePseudocode[mode].length);
      }
      expect(trace.steps.at(-1)!.node).toBe(0);
    }
  });
});

describe('the code in four languages', () => {
  const samples: [string, Sources, string[]][] = [
    ['factorial', recursionSources.factorial, recursionPseudocode.factorial],
    ['sum of a list', recursionSources.sum, recursionPseudocode.sum],
    ['tower of hanoi', hanoiSources, hanoiPseudocode],
    ['n-queens', queensSources, queensPseudocode],
    ['sudoku', sudokuSources, sudokuPseudocode],
    ['subsets', choiceSources.subsets, choicePseudocode.subsets],
    ['orderings', choiceSources.orderings, choicePseudocode.orderings],
  ];

  it.each(samples)('%s marks every line of pseudocode in every language, and no line that does not exist', (_id, sources, pseudocode) => {
    for (const language of ['python', 'java', 'cpp', 'c'] as const) {
      const marked = new Set(parseCode(sources[language]).flatMap((line) => (line.step === undefined ? [] : [line.step])));
      expect([...marked].sort((x, y) => x - y), language).toEqual(pseudocode.map((_, i) => i));
    }
  });
});

describe('the pages', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws at the start, in the middle and at the end of its run', (_id, topic) => {
    stage.step = 0;
    const html = renderToString(topic.render());
    expect(html.length).toBeGreaterThan(200);
    const total = stage.total;
    expect(total).toBeGreaterThan(5);
    for (const step of [1, 2, Math.floor(total / 2), total - 1, total]) {
      stage.step = step;
      expect(renderToString(topic.render()).length).toBeGreaterThan(200);
    }
    stage.step = 0;
  });

  it('uses the ids and group the site expects', () => {
    expect(topics.map((t) => t.id)).toEqual(['recursion', 'tower-of-hanoi', 'permutations', 'n-queens', 'sudoku']);
    for (const topic of topics) {
      expect(topic.group).toBe('Recursion and backtracking');
      expect(topic.summary.length).toBeLessThan(190);
    }
  });
});
