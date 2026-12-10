// Longest common subsequence: the longest run of letters that appears in both
// words in the same order, though not necessarily side by side. The table is
// filled cell by cell, then walked back from the bottom-right corner to read
// out the letters.

import { copyGrid, emptyGrid, type Cell, type Dir, type Grid, type TableStep } from './table';

export const MAX_LCS = 9;

export interface LcsStep extends TableStep {
  /** The letters being compared: row i of the table is letter i of the first word (1-based). */
  row?: number;
  col?: number;
  /** Letters found by the walk back so far, in the order they appear in the answer. */
  found: string;
  /** Rows and columns whose letters are in the answer, lit green in the headers. */
  usedRows: number[];
  usedCols: number[];
}

export interface LcsTrace {
  a: string;
  b: string;
  table: number[][];
  /** For each cell, the neighbours whose value it took. */
  dirs: Dir[][][];
  length: number;
  answer: string;
  steps: LcsStep[];
}

export const lcsPseudocode = [
  'L[i][0] = 0 and L[0][j] = 0 for every i and j',
  'for i from 1 to m:',
  '  for j from 1 to n:',
  '    if a[i] == b[j]:',
  '      L[i][j] = L[i-1][j-1] + 1',
  '    else:',
  '      L[i][j] = max(L[i-1][j], L[i][j-1])',
  'i, j = m, n;  answer = ""',
  'while i > 0 and j > 0:',
  '  if a[i] == b[j]: put a[i] in front of answer; i, j = i-1, j-1',
  '  else if L[i-1][j] >= L[i][j-1]: i = i - 1',
  '  else: j = j - 1',
  'return answer',
];

/** Fills the table for words a and b and walks it back, recording every step. */
export function runLcs(a: string, b: string): LcsTrace {
  const m = a.length;
  const n = b.length;
  const grid: Grid = emptyGrid(m + 1, n + 1);
  const dirs: Dir[][][] = Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => [] as Dir[]));
  const steps: LcsStep[] = [];
  const L = (i: number, j: number) => grid[i][j]!;
  const blank = { found: '', usedRows: [] as number[], usedCols: [] as number[] };

  for (let i = 0; i <= m; i++) grid[i][0] = 0;
  for (let j = 0; j <= n; j++) grid[0][j] = 0;
  steps.push({
    ...blank,
    note: 'Fill row 0 and column 0 with 0. Row 0 stands for an empty first word and column 0 for an empty second word, and nothing is common to an empty word.',
    line: 0,
    table: copyGrid(grid),
    current: [],
    reads: [],
    path: [],
  });

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const [x, y] = [a[i - 1], b[j - 1]];
      if (x === y) {
        grid[i][j] = L(i - 1, j - 1) + 1;
        dirs[i][j] = ['diag'];
        steps.push({
          ...blank,
          note: `${x} = ${y}: the letters match. Take the best for the two words without them, ${L(i - 1, j - 1)} (up and to the left), and add 1 for this letter: ${L(i, j)}.`,
          line: 4,
          table: copyGrid(grid),
          current: [[i, j]],
          reads: [[i - 1, j - 1]],
          path: [],
          row: i,
          col: j,
        });
      } else {
        const [up, left] = [L(i - 1, j), L(i, j - 1)];
        grid[i][j] = Math.max(up, left);
        dirs[i][j] = [...(up === grid[i][j] ? ['up' as const] : []), ...(left === grid[i][j] ? ['left' as const] : [])];
        const from = up === left ? `both are ${up}` : up > left ? `the one above is bigger` : `the one on the left is bigger`;
        steps.push({
          ...blank,
          note: `${x} ≠ ${y}. One of the two letters is not used, so keep the better of dropping ${x} (above: ${up}) or dropping ${y} (left: ${left}). ${capital(from)}, so ${L(i, j)}.`,
          line: 6,
          table: copyGrid(grid),
          current: [[i, j]],
          reads: [
            [i - 1, j],
            [i, j - 1],
          ],
          path: [],
          row: i,
          col: j,
        });
      }
    }
  }

  // The walk back from the bottom-right corner.
  const table = grid.map((row) => row.map((value) => value!));
  const length = table[m][n];
  let [i, j] = [m, n];
  let found = '';
  const path: Cell[] = [[i, j]];
  const usedRows: number[] = [];
  const usedCols: number[] = [];
  steps.push({
    note: `The table is full. The bottom-right cell says the longest common subsequence has ${length} letter${length === 1 ? '' : 's'}. Now walk back from there to find which letters they are.`,
    line: 7,
    table: copyGrid(grid),
    current: [[i, j]],
    reads: [],
    path: [],
    found,
    usedRows: [],
    usedCols: [],
  });

  while (i > 0 && j > 0) {
    const [x, y] = [a[i - 1], b[j - 1]];
    const at: Cell = [i, j];
    let note: string;
    let line: number;
    if (x === y) {
      found = x + found;
      usedRows.push(i);
      usedCols.push(j);
      note = `${x} = ${y}, so this cell came from the diagonal and ${x} is in the answer. Put it in front of what we have: "${found}". Move up and to the left.`;
      line = 9;
      [i, j] = [i - 1, j - 1];
    } else if (table[i - 1][j] >= table[i][j - 1]) {
      note = `${x} ≠ ${y}. The value came from above (${table[i - 1][j]} ≥ ${table[i][j - 1]}), so ${x} is not needed here. Move up.`;
      line = 10;
      i -= 1;
    } else {
      note = `${x} ≠ ${y}. The value came from the left (${table[i][j - 1]} > ${table[i - 1][j]}), so ${y} is not needed here. Move left.`;
      line = 11;
      j -= 1;
    }
    path.push([i, j]);
    steps.push({
      note,
      line,
      table: copyGrid(grid),
      current: [at],
      reads: [],
      path: [...path],
      row: at[0],
      col: at[1],
      found,
      usedRows: [...usedRows],
      usedCols: [...usedCols],
    });
  }

  steps.push({
    note:
      length === 0
        ? `The walk reached the edge of the table without a match: the two words have no letter in common.`
        : `The walk reached the edge of the table. The longest common subsequence is "${found}", ${length} letter${length === 1 ? '' : 's'} long. Its letters are lit in both words.`,
    line: 12,
    table: copyGrid(grid),
    current: [],
    reads: [],
    path: [...path],
    found,
    usedRows: [...usedRows],
    usedCols: [...usedCols],
  });

  return { a, b, table, dirs, length, answer: found, steps };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
