// Wraps the recursion and backtracking pack's steps in the shared trace shape (engine/trace.ts). Nothing is
// recomputed: each page's own `run` function stays the only place where its steps are made. The picture of a
// step is the step itself (it holds the stack, the pegs, the board or the grid the page draws), and the
// sentences come from the steps' own notes. The counters are the running totals the steps already hold, plus
// the deepest the call stack has been so far, worked out here from the steps in order.

import type { Trace, TraceStep } from '../../engine/trace';
import { PEG_NAMES, type HanoiKind, type HanoiStep, type HanoiTrace } from './hanoi';
import type { QueensKind, QueensStep, QueensTrace } from './queens';
import type { RecursionKind, RecursionStep, RecursionTrace } from './recursion';
import { showResult, type ChoiceKind, type ChoiceStep, type ChoiceTrace } from './subsets';
import { cellName, type SudokuKind, type SudokuStep, type SudokuTrace } from './sudoku';

const count = (value: number) => value.toLocaleString('en-GB');
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/**
 * Wraps a list of steps. Each step reads "Step i of N: <note>"; `extra` may add one more sentence from the
 * step's own fields, for the text version only.
 */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S) => E,
  counters: (step: S, i: number) => Record<string, number>,
  extra: (step: S, i: number) => string = () => '',
  prefix: (step: S, i: number) => string = () => '',
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const more = extra(step, i);
    const what = more ? `${step.note} ${more}` : step.note;
    return {
      index: i + 1,
      event: event(step),
      change: step,
      counters: counters(step, i),
      explain: { what },
      a11y: `Step ${count(i + 1)} of ${count(total)}${prefix(step, i)}: ${what}`,
    };
  });
}

/** The running maximum of a list of numbers. */
function runningMax(values: number[]): number[] {
  let most = 0;
  return values.map((value) => (most = Math.max(most, value)));
}

/** Running count of the steps so far that are of one of the given kinds. */
function tally<S extends { kind: string }>(steps: S[], kinds: string[]): number[] {
  let n = 0;
  return steps.map((step) => (kinds.includes(step.kind) ? ++n : n));
}

// ---------------------------------------------------------------- Recursion and the call stack

export type RecursionEvent = { type: RecursionKind; depth: number };
export type RecursionTopicTrace = Trace<{ mode: RecursionTrace['mode']; n: number; list: number[] }, RecursionStep, RecursionEvent>;

export function recursionTrace(run: RecursionTrace): RecursionTopicTrace {
  const deepest = runningMax(run.steps.map((step) => step.depth));
  const returns = tally(run.steps, ['return']);
  const steps = wrap(
    run.steps,
    (step) => ({ type: step.kind, depth: step.depth }),
    (step, i) => ({ calls: step.calls, returns: returns[i], deepest: deepest[i] }),
  );
  const first = run.rows[0].name;
  const calls = plural(run.rows.length, 'call', 'calls');
  const summary =
    run.mode === 'factorial'
      ? `${first} = ${count(run.answer)}. It took ${calls}, and the call stack was ${count(deepest.at(-1)!)} deep at most.`
      : `The sum of [${run.list.join(', ')}] is ${run.answer}. It took ${calls}, and the call stack was ${count(deepest.at(-1)!)} deep at most.`;
  // factorial(n) is the first call, so its n is the number in its name.
  const n = run.mode === 'factorial' ? Number(/\((\d+)\)/.exec(first)![1]) : run.list.length;
  return {
    id: 'recursion',
    version: 1,
    input: { mode: run.mode, n, list: run.list },
    initial: { kind: 'call', note: '', line: -1, depth: 0, returned: run.rows.map(() => null), calls: 0 },
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Tower of Hanoi

export type HanoiEvent = { type: HanoiKind; disc?: number; from?: number; to?: number };
export type HanoiTopicTrace = Trace<{ n: number }, HanoiStep, HanoiEvent>;

const pegText = (discs: number[]) => (discs.length === 0 ? 'nothing' : `${discs.length === 1 ? 'disc' : 'discs'} ${discs.join(', ')}`);

/** Where every disc is, bottom up, for the text version of a move. */
const pegsNow = (pegs: number[][]) => `Now peg A holds ${pegText(pegs[0])}, peg B holds ${pegText(pegs[1])} and peg C holds ${pegText(pegs[2])}, from the bottom up.`;

export function hanoiTrace(run: HanoiTrace): HanoiTopicTrace {
  const deepest = runningMax(run.steps.map((step) => step.frames.length));
  const steps = wrap(
    run.steps,
    (step) => (step.moved ? { type: step.kind, disc: step.moved.disc, from: step.moved.from, to: step.moved.to } : { type: step.kind }),
    (step, i) => ({ moves: step.moves, calls: step.calls, deepest: deepest[i] }),
    (step) => (step.kind === 'move' ? pegsNow(step.pegs) : ''),
  );
  const last = run.steps.at(-1)!;
  return {
    id: 'tower-of-hanoi',
    version: 1,
    input: { n: run.n },
    initial: { kind: 'call', note: '', line: -1, pegs: [Array.from({ length: run.n }, (_, i) => run.n - i), [], []], frames: [], moves: 0, calls: 0 },
    steps,
    result: {
      summary: `All ${run.n} discs moved from peg ${PEG_NAMES[0]} to peg ${PEG_NAMES[2]} in ${count(last.moves)} moves and ${count(last.calls)} calls, with the call stack ${count(deepest.at(-1)!)} deep at most.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Subsets and permutations

export type ChoiceEvent = { type: ChoiceKind; node: number };
export type ChoiceTopicTrace = Trace<{ mode: ChoiceTrace['mode']; items: string[] }, ChoiceStep, ChoiceEvent>;

export function choicesTrace(run: ChoiceTrace): ChoiceTopicTrace {
  const backs = tally(run.steps, ['up']);
  const steps = wrap(
    run.steps,
    (step) => ({ type: step.kind, node: step.node }),
    (step, i) => ({ calls: step.calls, results: step.results, backtracks: backs[i] }),
  );
  const what = run.mode === 'subsets' ? 'subsets' : 'orderings';
  const listed = run.results.map((result) => showResult(run.mode, result.items)).join(', ');
  return {
    id: 'permutations',
    version: 1,
    input: { mode: run.mode, items: run.items },
    initial: { kind: 'down', note: '', line: -1, node: 0, reached: 0, results: 0, calls: 1 },
    steps,
    result: {
      summary: `The ${count(run.results.length)} ${what} of ${run.items.join(', ')}, in the order they were recorded: ${listed}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- N-Queens

export type QueensEvent = { type: QueensKind; row: number; col?: number };
export type QueensTopicTrace = Trace<{ n: number; mode: QueensTrace['mode'] }, QueensStep, QueensEvent>;

/** How many solutions the summary lists by name before it only counts them. */
const LISTED = 10;
const columns = (cols: number[]) => `columns ${cols.join(', ')}`;

/**
 * `played` is the list of steps the player actually plays: the whole run, or every 10th or 100th step and the
 * last one when the page plays a long run in bigger jumps. Each text line then also says where it is in the run.
 */
export function queensTrace(run: QueensTrace, played: QueensStep[] = run.steps): QueensTopicTrace {
  const jumps = played.length !== run.steps.length;
  const place = new Map(run.steps.map((step, i) => [step, i + 1]));
  const steps = wrap(
    played,
    (step) => {
      const col = step.tried?.col ?? step.removed?.col;
      return col === undefined ? { type: step.kind, row: step.row } : { type: step.kind, row: step.row, col };
    },
    (step) => ({ tries: step.tries, placements: step.placements, backtracks: step.backtracks, solutions: step.solutions }),
    // A solution's note does not say where the queens are, so the text version adds it from the step's board.
    (step) => (step.kind === 'solution' ? `The queens are in ${columns(step.queens)}, row 0 first.` : ''),
    (step) => (jumps ? ` (step ${count(place.get(step) ?? 0)} of the whole run)` : ''),
  );
  const found = run.solutions;
  const shown = found
    .slice(0, LISTED)
    .map((cols, i) => `${i + 1}: ${columns(cols)}`)
    .join('; ');
  const more = found.length > LISTED ? `; and ${found.length - LISTED} more` : '';
  const last = played.at(-1)!;
  const work = `${count(last.tries)} squares tried, ${count(last.backtracks)} backtracks`;
  const summary =
    found.length === 0
      ? `There is no way to place ${run.n} queens on a ${run.n} by ${run.n} board (${work}).`
      : run.mode === 'first'
        ? `The first solution puts the queens, row 0 first, in ${columns(found[0])} (${work}).`
        : `${run.n} queens can be placed in ${found.length} different ways (${work}). Each lists the queen's column in rows 0 to ${run.n - 1}: ${shown}${more}.`;
  return {
    id: 'n-queens',
    version: 1,
    input: { n: run.n, mode: run.mode },
    initial: { kind: 'place', note: '', line: -1, queens: [], row: 0, tries: 0, placements: 0, backtracks: 0, solutions: 0 },
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Sudoku solver

export type SudokuEvent = { type: SudokuKind; cell: number; digit: number };
export type SudokuTopicTrace = Trace<{ puzzle: string }, SudokuStep, SudokuEvent>;

const rowsOf = (grid: Uint8Array) => Array.from({ length: 9 }, (_, r) => Array.from(grid.slice(r * 9, r * 9 + 9)).join('')).join(', ');

/** `played` is as for N-Queens: the whole run, or the steps kept when the page plays in bigger jumps. */
export function sudokuTrace(run: SudokuTrace, played: SudokuStep[] = run.steps): SudokuTopicTrace {
  const jumps = played.length !== run.steps.length;
  const place = new Map(run.steps.map((step, i) => [step, i + 1]));
  const steps = wrap(
    played,
    (step) => ({ type: step.kind, cell: step.cell, digit: step.digit }),
    (step) => ({ tries: step.tries, placements: step.placements, undos: step.undos }),
    // The solved step's note does not list the digits, so the text version adds the finished rows from its grid.
    (step) => (step.kind === 'solved' ? `The finished rows, top to bottom: ${rowsOf(step.grid)}.` : ''),
    (step) => (jumps ? ` (step ${count(place.get(step) ?? 0)} of the whole run)` : ''),
  );
  const last = run.steps.at(-1)!;
  const work = `${count(last.tries)} digits tried, ${count(last.placements)} written and ${count(last.undos)} rubbed out`;
  const empties = Array.from(run.puzzle).filter((v) => v === 0).length;
  const summary =
    run.outcome === 'solved'
      ? `The puzzle is solved after ${work}. The finished rows, top to bottom: ${rowsOf(run.solution!)}.`
      : run.outcome === 'impossible'
        ? `This puzzle has no solution: every digit was tried at the first empty cell, ${cellName(run.puzzle.indexOf(0))}, after ${work}.`
        : `The solver gave up after ${work}, before the puzzle was solved. Trying digits in order from the top-left cell is too slow for this puzzle.`;
  return {
    id: 'sudoku',
    version: 1,
    input: { puzzle: Array.from(run.puzzle, (v) => (v === 0 ? '.' : String(v))).join('') },
    initial: { kind: 'place', note: '', line: -1, grid: run.puzzle, cell: -1, digit: 0, tries: 0, placements: 0, undos: 0, empty: empties },
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}
