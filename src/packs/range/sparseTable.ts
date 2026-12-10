// A sparse table for range-minimum queries. Row k holds the minimum of every
// stretch of 2^k values: st[k][i] = min(a[i] ... a[i + 2^k − 1]). Any range is
// covered by two stretches of the same power-of-two length that may overlap,
// and since taking a minimum twice changes nothing, two lookups answer it.
// No React here.

import { show, type Command } from './input';
import type { LabStep, LabTrace } from './LabPage';

/** What a step is doing to a table cell or an array value. first and second are the two stretches. */
export type SparseTone = 'idle' | 'waiting' | 'look' | 'changed' | 'done' | 'first' | 'second';

export interface Stretch {
  from: number;
  to: number;
  which: 'first' | 'second';
  /** The minimum of the stretch, written on its bar. */
  min: number;
}

export interface SparseState {
  values: number[];
  cells: SparseTone[];
  /** st[k][i], or undefined before the build has written it. */
  rows: (number | undefined)[][];
  tones: SparseTone[][];
  query?: { l: number; r: number; k?: number };
  stretches: Stretch[];
  /** Table cells read by the current query. */
  looked: number;
}

export const sparsePseudocode = [
  'build(a):',
  '  for i from 0 to n − 1: st[0][i] ← a[i]',
  '  for k from 1 while 2^k ≤ n:',
  '    for i from 0 while i + 2^k ≤ n:',
  '      st[k][i] ← min(st[k − 1][i], st[k − 1][i + 2^(k − 1)])',
  'query(l, r):',
  '  k ← floor(log₂(r − l + 1))',
  '  return min(st[k][l], st[k][r − 2^k + 1])',
];

export const MAX_SPARSE_VALUES = 16;

/** The largest k with 2^k ≤ length. */
export const floorLog2 = (length: number) => Math.floor(Math.log2(length));

/** Builds a sparse table over the values and answers the queries, recording every step. */
export function runSparseTable(input: number[], commands: Command[]): LabTrace<SparseState> {
  const a = [...input];
  const n = a.length;
  const levels = floorLog2(n) + 1;
  const rows: (number | undefined)[][] = Array.from({ length: levels }, (_, k) => Array(n - 2 ** k + 1).fill(undefined));
  const steps: LabStep<SparseState>[] = [];
  let op = -1;
  let cells: SparseTone[] = a.map(() => 'waiting');
  let tones: SparseTone[][] = rows.map((row) => row.map((): SparseTone => 'idle'));
  let query: SparseState['query'];
  let stretches: Stretch[] = [];
  let looked = 0;
  const clearTones = () => (tones = rows.map((row) => row.map((): SparseTone => 'idle')));

  const picture = (): SparseState => ({
    values: [...a],
    cells: [...cells],
    rows: rows.map((row) => [...row]),
    tones: tones.map((row) => [...row]),
    query: query && { ...query },
    stretches: stretches.map((s) => ({ ...s })),
    looked,
  });
  const snap = (line: number, note: string, extra: { result?: string } = {}) => steps.push({ op, line, note, ...extra, state: picture() });
  const start = picture();

  for (let i = 0; i < n; i++) rows[0][i] = a[i];
  tones[0] = tones[0].map(() => 'changed');
  snap(1, `Row 0 holds stretches of length 1, so it is a copy of the array: st[0][i] = a[i].`);

  for (let k = 1; k < levels; k++) {
    const half = 2 ** (k - 1);
    const len = 2 ** k;
    for (let i = 0; i + len <= n; i++) {
      const left = rows[k - 1][i]!;
      const right = rows[k - 1][i + half]!;
      rows[k][i] = Math.min(left, right);
      clearTones();
      tones[k - 1][i] = 'first';
      tones[k - 1][i + half] = 'second';
      tones[k][i] = 'changed';
      cells = a.map((_, p) => (p >= i && p < i + len ? 'look' : 'waiting'));
      stretches = [
        { from: i, to: i + half - 1, which: 'first', min: left },
        { from: i + half, to: i + len - 1, which: 'second', min: right },
      ];
      snap(
        4,
        `${i === 0 ? `Row ${k} holds stretches of length ${len}. ` : ''}st[${k}][${i}] is the minimum of a[${i}] to a[${i + len - 1}]. Its two halves of length ${half} are already in row ${k - 1}: min(${show(left)}, ${show(right)}) = ${show(rows[k][i]!)}.`,
      );
    }
  }
  clearTones();
  cells = a.map(() => 'waiting');
  stretches = [];
  const size = rows.reduce((total, row) => total + row.length, 0);
  snap(2, `The table is built: ${levels} rows and ${size} cells, about n log n. From now on every query is two lookups.`);

  commands.forEach((command, index) => {
    op = index;
    const [l, r] = command.args;
    const length = r - l + 1;
    const k = floorLog2(length);
    const len = 2 ** k;
    const second = r - len + 1;
    clearTones();
    stretches = [];
    looked = 0;
    query = { l, r };
    cells = a.map((_, p) => (p >= l && p <= r ? 'look' : 'waiting'));
    query = { l, r, k };
    snap(
      6,
      `The range a[${l}] to a[${r}] holds ${length} value${length === 1 ? '' : 's'}. The longest power of two that fits is 2^${k} = ${len}, so use row ${k}.`,
    );
    const x = rows[k][l]!;
    const y = rows[k][second]!;
    tones[k][l] = 'first';
    tones[k][second] = second === l ? 'first' : 'second';
    looked = 2;
    stretches = [
      { from: l, to: l + len - 1, which: 'first', min: x },
      { from: second, to: r, which: 'second', min: y },
    ];
    snap(
      7,
      second === l
        ? `The range is exactly ${len} long, so one stretch covers it: st[${k}][${l}] = ${show(x)}. Reading it twice does no harm.`
        : `One stretch starts at l: st[${k}][${l}] covers a[${l}] to a[${l + len - 1}]. The other ends at r: st[${k}][${second}] covers a[${second}] to a[${r}]. Together they cover the range, overlapping on a[${second}] to a[${l + len - 1}], which is fine for a minimum.`,
    );
    const answer = Math.min(x, y);
    const winner = x <= y ? l : second;
    tones[k][winner] = 'done';
    cells = a.map((value, p) => (p >= l && p <= r ? (value === answer ? 'done' : 'look') : 'waiting'));
    snap(7, `min(${show(x)}, ${show(y)}) = ${show(answer)}. That is the smallest value from a[${l}] to a[${r}]${length > 2 ? `, found with 2 lookups instead of ${length - 1} comparisons` : ''}.`, {
      result: `min ${l} ${r} returns ${show(answer)}`,
    });
  });

  return { start, steps };
}
