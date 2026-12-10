// Edit distance (Levenshtein distance): the fewest single-letter edits that
// turn one word into another, where an edit inserts, deletes or replaces one
// letter. The table is filled cell by cell, then walked back from the corner
// to list the edits.

import { copyGrid, emptyGrid, type Cell, type Dir, type Grid, type TableStep } from './table';

export const MAX_EDIT = 9;

export type EditKind = 'keep' | 'replace' | 'delete' | 'insert';

/** One column of the line-up of the two words: a letter of each (or a gap) and what happens to it. */
export interface Edit {
  kind: EditKind;
  /** The letter of the first word, or null for an insert. */
  from: string | null;
  /** The letter of the second word, or null for a delete. */
  to: string | null;
}

export interface EditStep extends TableStep {
  /** The letters being compared: row i is letter i of the first word (1-based). */
  row?: number;
  col?: number;
  /** Edits found by the walk back so far, in the order they are applied. */
  edits: Edit[];
}

export interface EditTrace {
  a: string;
  b: string;
  table: number[][];
  dirs: Dir[][][];
  distance: number;
  edits: Edit[];
  /** The word after each real edit (not the keeps), from the first word to the second. */
  words: string[];
  steps: EditStep[];
}

export const editPseudocode = [
  'for i from 0 to m: D[i][0] = i',
  'for j from 0 to n: D[0][j] = j',
  'for i from 1 to m:',
  '  for j from 1 to n:',
  '    cost = 0 if a[i] == b[j] else 1',
  '    D[i][j] = min(D[i-1][j] + 1, D[i][j-1] + 1, D[i-1][j-1] + cost)',
  'i, j = m, n',
  'while i > 0 or j > 0:',
  '  if D[i][j] == D[i-1][j-1] + cost: keep or replace a[i]; i, j = i-1, j-1',
  '  else if D[i][j] == D[i-1][j] + 1: delete a[i]; i = i-1',
  '  else: insert b[j]; j = j-1',
  'return D[m][n]',
];

/** Says an edit in words, the way the code samples print it. */
export function describeEdit(edit: Edit): string {
  if (edit.kind === 'keep') return `keep ${edit.from}`;
  if (edit.kind === 'replace') return `replace ${edit.from} with ${edit.to}`;
  if (edit.kind === 'delete') return `delete ${edit.from}`;
  return `insert ${edit.to}`;
}

/** The word after each real edit, applying the edits from left to right. */
export function applyEdits(a: string, edits: Edit[]): string[] {
  const words = [a];
  let done = '';
  let rest = a;
  for (const edit of edits) {
    if (edit.kind !== 'insert') rest = rest.slice(1);
    if (edit.to !== null) done += edit.to;
    if (edit.kind !== 'keep') words.push(done + rest);
  }
  return words;
}

/** Fills the table that turns word a into word b and walks it back, recording every step. */
export function runEditDistance(a: string, b: string): EditTrace {
  const m = a.length;
  const n = b.length;
  const grid: Grid = emptyGrid(m + 1, n + 1);
  const dirs: Dir[][][] = Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => [] as Dir[]));
  const steps: EditStep[] = [];
  const D = (i: number, j: number) => grid[i][j]!;
  const quiet = { reads: [] as Cell[], path: [] as Cell[], edits: [] as Edit[] };

  for (let i = 0; i <= m; i++) {
    grid[i][0] = i;
    if (i > 0) dirs[i][0] = ['up'];
  }
  steps.push({
    ...quiet,
    note: `Column 0: turning the first i letters of ${a} into an empty word takes i deletes, so the column counts 0, 1, 2 ... ${m}.`,
    line: 0,
    table: copyGrid(grid),
    current: Array.from({ length: m + 1 }, (_, i): Cell => [i, 0]),
  });
  for (let j = 1; j <= n; j++) {
    grid[0][j] = j;
    dirs[0][j] = ['left'];
  }
  steps.push({
    ...quiet,
    note: `Row 0: building the first j letters of ${b} from an empty word takes j inserts, so the row counts 0, 1, 2 ... ${n}.`,
    line: 1,
    table: copyGrid(grid),
    current: Array.from({ length: n }, (_, j): Cell => [0, j + 1]),
  });

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const [x, y] = [a[i - 1], b[j - 1]];
      const cost = x === y ? 0 : 1;
      const del = D(i - 1, j) + 1;
      const ins = D(i, j - 1) + 1;
      const diag = D(i - 1, j - 1) + cost;
      const best = Math.min(del, ins, diag);
      grid[i][j] = best;
      dirs[i][j] = [...(diag === best ? ['diag' as const] : []), ...(del === best ? ['up' as const] : []), ...(ins === best ? ['left' as const] : [])];
      const diagName = cost === 0 ? 'keep' : 'replace';
      const winners = [diag === best && diagName, del === best && 'delete', ins === best && 'insert'].filter(Boolean).join(' or ');
      steps.push({
        ...quiet,
        note:
          `${x} ${cost === 0 ? `= ${y}, so keeping it is free` : `≠ ${y}, so replacing costs 1`}. ` +
          `Delete ${x}: ${D(i - 1, j)} + 1 = ${del}. Insert ${y}: ${D(i, j - 1)} + 1 = ${ins}. ${capital(diagName)}: ${D(i - 1, j - 1)} + ${cost} = ${diag}. ` +
          `The smallest is ${best}, by ${winners}.`,
        line: 5,
        table: copyGrid(grid),
        current: [[i, j]],
        reads: [
          [i - 1, j],
          [i, j - 1],
          [i - 1, j - 1],
        ],
        row: i,
        col: j,
      });
    }
  }

  // The walk back from the bottom-right corner.
  const table = grid.map((row) => row.map((value) => value!));
  const distance = table[m][n];
  let [i, j] = [m, n];
  const edits: Edit[] = [];
  const path: Cell[] = [[i, j]];
  steps.push({
    note: `The table is full. Turning ${a} into ${b} takes ${distance} edit${distance === 1 ? '' : 's'}: the number in the bottom-right corner. Now walk back to find which edits.`,
    line: 6,
    table: copyGrid(grid),
    current: [[i, j]],
    reads: [],
    path: [],
    edits: [],
  });

  while (i > 0 || j > 0) {
    const at: Cell = [i, j];
    const cost = i > 0 && j > 0 && a[i - 1] === b[j - 1] ? 0 : 1;
    let note: string;
    let line: number;
    if (i > 0 && j > 0 && table[i][j] === table[i - 1][j - 1] + cost) {
      const edit: Edit = { kind: cost === 0 ? 'keep' : 'replace', from: a[i - 1], to: b[j - 1] };
      edits.unshift(edit);
      note =
        cost === 0
          ? `${a[i - 1]} = ${b[j - 1]} and the ${table[i][j]} came from the diagonal at no cost: keep ${a[i - 1]}. Move up and to the left.`
          : `The ${table[i][j]} came from the diagonal plus 1: replace ${a[i - 1]} with ${b[j - 1]}. Move up and to the left.`;
      line = 8;
      [i, j] = [i - 1, j - 1];
    } else if (i > 0 && table[i][j] === table[i - 1][j] + 1) {
      edits.unshift({ kind: 'delete', from: a[i - 1], to: null });
      note = `The ${table[i][j]} came from the cell above plus 1: delete ${a[i - 1]}. Move up.`;
      line = 9;
      i -= 1;
    } else {
      edits.unshift({ kind: 'insert', from: null, to: b[j - 1] });
      note = `The ${table[i][j]} came from the cell on the left plus 1: insert ${b[j - 1]}. Move left.`;
      line = 10;
      j -= 1;
    }
    path.push([i, j]);
    steps.push({ note, line, table: copyGrid(grid), current: [at], reads: [], path: [...path], row: at[0], col: at[1], edits: [...edits] });
  }

  const words = applyEdits(a, edits);
  steps.push({
    note:
      distance === 0
        ? `The walk reached the top-left corner. The two words are the same, so no edits are needed.`
        : `The walk reached the top-left corner. Read from first to last, the ${distance} edit${distance === 1 ? '' : 's'} turn ${a} into ${b}: ${words.join(', ')}.`,
    line: 11,
    table: copyGrid(grid),
    current: [],
    reads: [],
    path: [...path],
    edits: [...edits],
  });

  return { a, b, table, dirs, distance, edits, words, steps };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
