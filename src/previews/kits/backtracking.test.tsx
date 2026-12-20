import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { fewestMoves, runHanoi } from '../../packs/backtracking/hanoi';
import { attacker, runQueens } from '../../packs/backtracking/queens';
import { runRecursion } from '../../packs/backtracking/recursion';
import { runChoices } from '../../packs/backtracking/subsets';
import { isValidSolution, parsePuzzle, runSudoku } from '../../packs/backtracking/sudoku';
import { MAX_FRAMES } from '../index';
import { DISCS, FACTORIAL_OF, ITEMS, PUZZLE, QUEENS, ids, kit, type BacktrackingFrame } from './backtracking';

const framesOf = <K extends BacktrackingFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as BacktrackingFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<BacktrackingFrame, { kind: K }>[];
};
/** The text a frame draws, without the tags around it. */
const textOf = (frame: unknown) => renderToString(<kit.Picture frame={frame} />).replace(/<[^>]*>/g, '');

describe('the backtracking kit', () => {
  it('draws the five topics and nothing else', () => {
    expect(ids).toEqual(['recursion', 'tower-of-hanoi', 'permutations', 'n-queens', 'sudoku']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textOf(frame).length).toBeLessThanOrEqual(16);
    }
  });
});

describe('the pictures come from the topics\' own traces', () => {
  it('recursion: the stack grows to four calls, empties again, and the first call returns factorial\'s own answer', () => {
    const frames = framesOf('recursion', 'recursion');
    const own = runRecursion('factorial', FACTORIAL_OF);
    expect(own.answer).toBe(24);
    // Every step of the run is shown: nothing is cut.
    expect(frames).toHaveLength(own.steps.length + 1);
    expect(frames[0]).toMatchObject({ made: 0, depth: 0, returned: [null, null, null, null] });
    expect(frames[0].args).toEqual([4, 3, 2, 1]);
    expect(Math.max(...frames.map((frame) => frame.depth))).toBe(own.rows.length);
    const last = frames[frames.length - 1];
    expect(last.depth).toBe(0);
    expect(last.returned[0]).toBe(own.answer);
    expect(last.returned).toEqual(own.steps[own.steps.length - 1].returned);
    // The answer is in the picture, and the picture before the first call has only empty slots: no numbers yet.
    expect(textOf(last)).toContain(String(own.answer));
    expect(textOf(last)).toBe('4' + '24' + '3' + '6' + '2' + '2' + '1' + '1');
    expect(textOf(frames[0])).toBe('');
    expect(renderToString(<kit.Picture frame={frames[0]} />).match(/<rect/g)).toHaveLength(2 * own.rows.length);
  });

  it('tower-of-hanoi: every move of the solver is shown, and the tower ends whole on the last peg', () => {
    const frames = framesOf('tower-of-hanoi', 'hanoi');
    const own = runHanoi(DISCS);
    expect(own.moves).toHaveLength(fewestMoves(DISCS));
    // The start, one frame for each move, and the finished tower.
    expect(frames).toHaveLength(own.moves.length + 2);
    expect(frames[0].pegs).toEqual([[3, 2, 1], [], []]);
    expect(frames[0].moved).toBeUndefined();
    own.moves.forEach((move, i) => {
      const frame = frames[i + 1];
      expect(frame.moved).toBe(move.disc);
      // The moved disc is on top of the peg it went to.
      expect(frame.pegs[move.to].at(-1)).toBe(move.disc);
    });
    const last = frames[frames.length - 1];
    expect(last.solved).toBe(true);
    expect(last.pegs).toEqual(own.steps[own.steps.length - 1].pegs);
    expect(last.pegs).toEqual([[], [], [3, 2, 1]]);
    // A bigger disc is never on a smaller one, in any frame.
    for (const frame of frames) for (const peg of frame.pegs) expect([...peg].sort((a, b) => b - a)).toEqual(peg);
    expect(frames.filter((frame) => frame.solved)).toHaveLength(1);
  });

  it('permutations: one frame for each ordering the search records, in the search\'s own order', () => {
    const frames = framesOf('permutations', 'choices');
    const own = runChoices('orderings', ITEMS);
    expect(own.results.map((result) => result.items.join(''))).toEqual(['abc', 'acb', 'bac', 'bca', 'cab', 'cba']);
    expect(frames).toHaveLength(own.results.length + 2);
    expect(frames[0].recorded).toEqual([]);
    expect(frames[0].node).toBe(0);
    own.results.forEach((result, i) => {
      const frame = frames[i + 1];
      expect(frame.node).toBe(result.leaf);
      expect(frame.nodes[frame.node].chosen).toEqual(result.items);
      expect(frame.recorded).toEqual(own.results.slice(0, i + 1).map((one) => one.leaf));
      // The letters are drawn in the order of the ordering.
      expect(textOf(frame)).toBe(ITEMS.join(''));
    });
    const last = frames[frames.length - 1];
    expect(last.recorded).toEqual(own.results.map((result) => result.leaf));
    expect(last.recorded).toHaveLength(own.leaves);
    expect(last.node).toBe(own.steps[own.steps.length - 1].node);
    expect(last.reached).toBe(own.nodes.length - 1);
  });

  it('n-queens: starts with an empty board and ends on the solver\'s own first solution', () => {
    const frames = framesOf('n-queens', 'queens');
    const own = runQueens(QUEENS, 'first');
    expect(own.solutions).toEqual([[1, 3, 0, 2]]);
    expect(frames[0].queens).toEqual([]);
    const last = frames[frames.length - 1];
    expect(last.solved).toBe(true);
    expect(last.queens).toEqual(own.solutions[0]);
    expect(frames.filter((frame) => frame.solved)).toHaveLength(1);
    // The search goes back at least once: some frame has fewer queens than the one before it.
    expect(frames.some((frame, i) => i > 0 && frame.queens.length < frames[i - 1].queens.length)).toBe(true);
    for (const frame of frames) {
      // No two queens on the board ever attack each other.
      frame.queens.forEach((col, row) => expect(attacker(frame.queens, row, col)).toBeUndefined());
      // A square shown in red really is attacked, by the queen shown in yellow.
      if (frame.rejected) expect(attacker(frame.queens, frame.rejected.row, frame.rejected.col)?.row).toBe(frame.rejected.by);
    }
    // Every frame is a step of the run.
    const steps = own.steps.map((step) => step.queens.join());
    for (const frame of frames.slice(1)) expect(steps).toContain(frame.queens.join());
  });

  it('sudoku: starts with the puzzle, undoes one wrong digit, and ends on the solver\'s own solution', () => {
    const frames = framesOf('sudoku', 'sudoku');
    const puzzle = parsePuzzle(PUZZLE).value!;
    const own = runSudoku(puzzle);
    expect(own.outcome).toBe('solved');
    expect(isValidSolution(own.solution!)).toBe(true);
    expect(frames[0].grid).toEqual(Array.from(puzzle));
    expect(frames[0].grid.filter((digit) => digit === 0)).toHaveLength(5);
    const last = frames[frames.length - 1];
    expect(last.grid).toEqual(Array.from(own.solution!));
    expect(last.rejected).toBeUndefined();
    expect(last.cleared).toBeUndefined();
    // The given cells never change.
    for (const frame of frames) frame.given.forEach((given, cell) => given && expect(frame.grid[cell]).toBe(puzzle[cell]));
    // The solver's undos are all shown, each after the refusal that caused it.
    const undos = own.steps.filter((step) => step.kind === 'undo');
    expect(undos).toHaveLength(1);
    const cleared = frames.filter((frame) => frame.cleared !== undefined);
    expect(cleared.map((frame) => frame.cleared)).toEqual(undos.map((step) => step.cleared));
    const before = frames[frames.indexOf(cleared[0]) - 1];
    expect(before.rejected?.cell).toBe(undos[0].stuck);
    // The digit that was undone is not the one the cell ends with.
    const wrong = frames[frames.indexOf(cleared[0]) - 2].grid[undos[0].cleared!];
    expect(wrong).not.toBe(0);
    expect(wrong).not.toBe(own.solution![undos[0].cleared!]);
    expect(cleared[0].grid[undos[0].cleared!]).toBe(0);
    // Every frame after the first is a grid the solver really had.
    const grids = own.steps.map((step) => step.grid.join(''));
    for (const frame of frames.slice(1)) expect(grids).toContain(frame.grid.join(''));
  });
});
