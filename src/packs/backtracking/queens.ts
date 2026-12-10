// N-Queens by backtracking. Queens go in one row at a time: in each row, try
// the columns from left to right, skip any square a queen above attacks, and
// when a row has no safe square left, go back up and move the queen above.
// The trace records every square tried, why it was rejected, and every undo.

export type QueensMode = 'first' | 'all';

export const MIN_QUEENS = 4;
export const MAX_QUEENS = 8;

/** A queen above that attacks the square being tried, and along which line. */
export interface Attack {
  row: number;
  col: number;
  along: 'column' | 'diagonal';
}

export type QueensKind = 'place' | 'reject' | 'backtrack' | 'solution' | 'end';

export interface QueensStep {
  kind: QueensKind;
  note: string;
  line: number;
  /** The column of the queen in each row that has one, top row first. */
  queens: number[];
  /** The row being filled. */
  row: number;
  /** The square tried in this step. */
  tried?: { row: number; col: number };
  attack?: Attack;
  /** The queen taken off the board in this step. */
  removed?: { row: number; col: number };
  tries: number;
  placements: number;
  backtracks: number;
  solutions: number;
}

export interface QueensTrace {
  n: number;
  mode: QueensMode;
  steps: QueensStep[];
  /** Every solution found, as the column of the queen in each row. */
  solutions: number[][];
}

export const queensPseudocode = [
  'solve(row):',
  '  if row == n: record the solution; return true',
  '  for col from 0 to n - 1:',
  '    if a queen above attacks (row, col): try the next col',
  '    place a queen at (row, col)',
  '    if solve(row + 1) and only one solution is wanted: return true',
  '    remove the queen from (row, col)',
  '  return false',
];

/** The first queen above `row` (top row first) that attacks the square, or undefined if it is safe. */
export function attacker(queens: number[], row: number, col: number): Attack | undefined {
  for (let r = 0; r < row; r++) {
    if (queens[r] === col) return { row: r, col, along: 'column' };
    if (Math.abs(queens[r] - col) === row - r) return { row: r, col: queens[r], along: 'diagonal' };
  }
  return undefined;
}

const square = (row: number, col: number) => `row ${row}, column ${col}`;

/** Places n queens by backtracking, stopping at the first solution or finding every one. */
export function runQueens(n: number, mode: QueensMode): QueensTrace {
  const queens: number[] = [];
  const steps: QueensStep[] = [];
  const solutions: number[][] = [];
  let tries = 0;
  let placements = 0;
  let backtracks = 0;

  const snap = (kind: QueensKind, line: number, note: string, row: number, extra: Partial<QueensStep> = {}) =>
    steps.push({ kind, line, note, row, queens: [...queens], tries, placements, backtracks, solutions: solutions.length, ...extra });

  const solve = (row: number): boolean => {
    if (row === n) {
      solutions.push([...queens]);
      const which = mode === 'first' ? 'This is the first solution, so the search stops.' : `That is solution ${solutions.length}. Keep looking for more.`;
      snap('solution', 1, `All ${n} rows have a queen and no two attack each other. ${which}`, row);
      return true;
    }
    for (let col = 0; col < n; col++) {
      tries++;
      const attack = attacker(queens, row, col);
      if (attack) {
        snap(
          'reject',
          3,
          `Try ${square(row, col)}: the queen at ${square(attack.row, attack.col)} attacks it along the ${attack.along}. Try the next column.`,
          row,
          { tried: { row, col }, attack },
        );
        continue;
      }
      queens.push(col);
      placements++;
      snap(
        'place',
        4,
        row === n - 1
          ? `Try ${square(row, col)}: no queen above attacks it. Place the last queen.`
          : `Try ${square(row, col)}: no queen above attacks it. Place a queen and move down to row ${row + 1}.`,
        row,
        { tried: { row, col } },
      );
      if (solve(row + 1) && mode === 'first') return true;
      queens.pop();
      backtracks++;
      const why =
        steps[steps.length - 1].kind === 'solution'
          ? 'The solution is recorded.'
          : `Row ${row + 1} has no safe square left, so solve(${row + 1}) gives up and returns.`;
      snap(
        'backtrack',
        6,
        col === n - 1
          ? `${why} Back in row ${row}: remove the queen from column ${col}. It was the last column, so row ${row} is out of choices too.`
          : `${why} Back in row ${row}: remove the queen from column ${col} and try column ${col + 1}.`,
        row,
        { removed: { row, col } },
      );
    }
    return false;
  };

  solve(0);
  if (mode === 'all' || solutions.length === 0) {
    snap(
      'end',
      7,
      solutions.length === 0
        ? `Row 0 has no columns left to try, so the search is over: there is no way to place ${n} queens.`
        : `Row 0 has no columns left to try, so the search is over. ${n} queens can be placed in ${solutions.length} different ways.`,
      0,
    );
  }
  return { n, mode, steps, solutions };
}
