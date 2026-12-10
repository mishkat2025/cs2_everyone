// A Sudoku solver by plain backtracking. Take the first empty cell in reading
// order, try the digits 1 to 9, skip any digit already in its row, column or
// box, and move on. When a cell runs out of digits, go back and change the
// cell before it. The trace records every digit tried, the cell that rules it
// out, and every undo.

/** Most puzzles finish well inside this; a puzzle built to defeat this method does not. */
export const MAX_TRIES = 50_000;

export type SudokuKind = 'place' | 'reject' | 'undo' | 'solved' | 'impossible' | 'gave-up';
export type Unit = 'row' | 'column' | 'box';

export interface SudokuStep {
  kind: SudokuKind;
  note: string;
  line: number;
  /** The 81 cells in reading order, 0 for empty. */
  grid: Uint8Array;
  /** The cell the step is about (the one being filled), or -1. */
  cell: number;
  /** The digit tried in this step. */
  digit: number;
  /** For a rejected digit: the cell that already holds it, and which unit they share. */
  conflict?: { cell: number; unit: Unit };
  /** For an undo: the cell that ran out of digits, and the cell cleared. */
  stuck?: number;
  cleared?: number;
  tries: number;
  placements: number;
  undos: number;
  /** How many of the puzzle's empty cells are still empty. */
  empty: number;
}

export interface SudokuTrace {
  puzzle: Uint8Array;
  steps: SudokuStep[];
  /** The finished grid, or undefined if there is no solution or the solver gave up. */
  solution?: Uint8Array;
  outcome: 'solved' | 'impossible' | 'gave-up';
}

export const sudokuPseudocode = [
  'solve(board):',
  '  find the first empty cell; if there is none: return true',
  '  for digit from 1 to 9:',
  "    if digit is already in the cell's row, column or box: try the next digit",
  '    write digit in the cell',
  '    if solve(board): return true',
  '    clear the cell',
  '  return false',
];

/** "row 3, column 5", counting from 1 as people do. */
export const cellName = (cell: number) => `row ${Math.floor(cell / 9) + 1}, column ${(cell % 9) + 1}`;

/** The first cell in the same row, column or box that already holds `digit`, or undefined. */
export function conflictFor(grid: Uint8Array, cell: number, digit: number): { cell: number; unit: Unit } | undefined {
  const r = Math.floor(cell / 9);
  const c = cell % 9;
  for (let i = 0; i < 9; i++) if (grid[r * 9 + i] === digit && r * 9 + i !== cell) return { cell: r * 9 + i, unit: 'row' };
  for (let i = 0; i < 9; i++) if (grid[i * 9 + c] === digit && i * 9 + c !== cell) return { cell: i * 9 + c, unit: 'column' };
  const br = r - (r % 3);
  const bc = c - (c % 3);
  for (let i = br; i < br + 3; i++) {
    for (let j = bc; j < bc + 3; j++) if (grid[i * 9 + j] === digit && i * 9 + j !== cell) return { cell: i * 9 + j, unit: 'box' };
  }
  return undefined;
}

export type ParsedPuzzle = { value: Uint8Array; error?: undefined } | { value?: undefined; error: string };

/**
 * Reads a puzzle typed as 81 characters: digits 1 to 9 for the given cells and
 * "." or 0 for the empty ones. Spaces, line breaks and "|" or "-" are ignored,
 * so a grid copied in rows also works.
 */
export function parsePuzzle(text: string): ParsedPuzzle {
  const chars = text.replace(/[\s|+-]/g, '');
  if (chars.length === 0) return { error: 'Type a puzzle: 81 characters, digits 1 to 9 for the given cells and a dot for each empty cell.' };
  const bad = [...chars].find((ch) => !/[0-9.]/.test(ch));
  if (bad !== undefined) return { error: `"${bad}" is not allowed. Use the digits 1 to 9 for given cells and a dot or 0 for empty cells.` };
  if (chars.length !== 81) return { error: `A puzzle has 81 cells, but there are ${chars.length} characters. Use one character per cell, row by row.` };
  const grid = Uint8Array.from([...chars].map((ch) => (ch === '.' ? 0 : Number(ch))));
  for (let cell = 0; cell < 81; cell++) {
    if (grid[cell] === 0) continue;
    const clash = conflictFor(grid, cell, grid[cell]);
    if (clash) return { error: `The ${grid[cell]} at ${cellName(cell)} and the ${grid[cell]} at ${cellName(clash.cell)} share a ${clash.unit}, so the puzzle breaks the rules before it starts.` };
  }
  if (!grid.includes(0)) return { error: 'Every cell is already filled in, so there is nothing to solve. Put a dot in some of the cells.' };
  return { value: grid };
}

/** Solves the puzzle by backtracking and records every digit tried. */
export function runSudoku(puzzle: Uint8Array, maxTries = MAX_TRIES): SudokuTrace {
  const grid = Uint8Array.from(puzzle);
  const empties: number[] = [];
  grid.forEach((value, cell) => value === 0 && empties.push(cell));
  const steps: SudokuStep[] = [];
  let tries = 0;
  let placements = 0;
  let undos = 0;
  let empty = empties.length;
  let gaveUp = false;

  const snap = (kind: SudokuKind, line: number, note: string, cell: number, digit: number, extra: Partial<SudokuStep> = {}) =>
    steps.push({ kind, line, note, cell, digit, grid: Uint8Array.from(grid), tries, placements, undos, empty, ...extra });

  // k counts the empty cells filled so far, so empties[k] is the first empty cell.
  const solve = (k: number): boolean => {
    if (k === empties.length) return true;
    const cell = empties[k];
    for (let digit = 1; digit <= 9; digit++) {
      if (tries >= maxTries) {
        gaveUp = true;
        return false;
      }
      tries++;
      const conflict = conflictFor(grid, cell, digit);
      if (conflict) {
        snap('reject', 3, `Try ${digit} at ${cellName(cell)}: its ${conflict.unit} already has ${digit === 8 ? 'an' : 'a'} ${digit}, at ${cellName(conflict.cell)}. Try the next digit.`, cell, digit, { conflict });
        continue;
      }
      grid[cell] = digit;
      placements++;
      empty--;
      snap(
        'place',
        4,
        k === empties.length - 1
          ? `Try ${digit} at ${cellName(cell)}: no ${digit} in its row, column or box. Write it in. That was the last empty cell.`
          : `Try ${digit} at ${cellName(cell)}: no ${digit} in its row, column or box. Write it in and move to the next empty cell.`,
        cell,
        digit,
      );
      if (solve(k + 1)) return true;
      if (gaveUp) return false;
      grid[cell] = 0;
      undos++;
      empty++;
      const stuck = empties[k + 1];
      snap(
        'undo',
        6,
        digit === 9
          ? `${capital(cellName(stuck))} has run out of digits to try, so that call gives up. Back at ${cellName(cell)}: clear its 9. There is no digit after 9, so this cell is stuck too.`
          : `${capital(cellName(stuck))} has run out of digits to try, so that call gives up. Back at ${cellName(cell)}: clear its ${digit} and try ${digit + 1}.`,
        cell,
        digit,
        { stuck, cleared: cell },
      );
    }
    return false;
  };

  const solved = solve(0);
  if (solved) {
    snap('solved', 1, `No empty cell is left, so the puzzle is solved: ${tries.toLocaleString('en-GB')} digits tried, ${undos.toLocaleString('en-GB')} undone.`, -1, 0);
    return { puzzle, steps, solution: Uint8Array.from(grid), outcome: 'solved' };
  }
  if (gaveUp) {
    snap(
      'gave-up',
      2,
      `The solver stops here after ${maxTries.toLocaleString('en-GB')} digits tried. On some puzzles, trying digits in order from the top-left cell needs millions of tries. A smarter solver fills the cell with the fewest choices first.`,
      -1,
      0,
    );
    return { puzzle, steps, outcome: 'gave-up' };
  }
  snap('impossible', 7, `The first empty cell, ${cellName(empties[0])}, has run out of digits, so every possibility has been tried: this puzzle has no solution.`, -1, 0);
  return { puzzle, steps, outcome: 'impossible' };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** True when every row, column and box holds 1 to 9 exactly once. */
export function isValidSolution(grid: Uint8Array): boolean {
  const ok = (cells: number[]) => cells.map((c) => grid[c]).sort().join('') === '123456789';
  for (let i = 0; i < 9; i++) {
    const row = Array.from({ length: 9 }, (_, j) => i * 9 + j);
    const col = Array.from({ length: 9 }, (_, j) => j * 9 + i);
    const br = Math.floor(i / 3) * 3;
    const bc = (i % 3) * 3;
    const box = Array.from({ length: 9 }, (_, j) => (br + Math.floor(j / 3)) * 9 + bc + (j % 3));
    if (!ok(row) || !ok(col) || !ok(box)) return false;
  }
  return true;
}
