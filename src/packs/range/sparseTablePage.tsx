// The sparse table page: the array, then the table row by row with each cell
// under the position its stretch starts at, and two coloured bars showing the
// stretches being combined, either the two halves of a new cell or the two
// overlapping stretches that answer a query. The steps come from
// sparseTable.ts.

import { Counter, CounterRow, cx } from '../../components/ui';
import { Tag } from '../../structures/parts';
import { show, type CommandDef } from './input';
import { LabPage, type LabConfig } from './LabPage';
import { MAX_SPARSE_VALUES, runSparseTable, sparsePseudocode, type SparseState, type SparseTone } from './sparseTable';
import { sparseSources } from './sparseTableCode';
import { sparseTrace } from './trace';

export const SPARSE_SUMMARY =
  'Precompute the minimum of every stretch whose length is a power of two. Then the minimum of any range comes from two overlapping stretches in O(1).';

// Written out in full so Tailwind can see the class names.
const cellClass: Record<SparseTone, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  waiting: 'border-plain bg-plain-soft text-ink',
  look: 'border-compare bg-compare text-on-signal',
  changed: 'border-swap bg-swap text-on-signal',
  done: 'border-done bg-done text-on-signal',
  first: 'border-violet bg-violet-soft text-ink',
  second: 'border-cyan bg-cyan-soft text-ink',
};
const barClass = { first: 'bg-violet', second: 'bg-cyan' };

function RowLabel({ row, children }: { row: number; children: string }) {
  return (
    <span style={{ gridRow: row, gridColumn: 1 }} className="flex items-center pr-3 text-sm whitespace-nowrap text-muted">
      {children}
    </span>
  );
}

const box = 'mx-0.5 flex h-11 items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200';

export function SparseView({ state }: { state: SparseState }) {
  const n = state.values.length;
  const levels = state.rows.length;
  // Rows: 1 array, 2 positions, 3 and 4 the two stretch bars, then one row per table row.
  const label = `A sparse table over ${n} values, ${levels} rows.${state.query ? ` The query asks for the minimum of positions ${state.query.l} to ${state.query.r}.` : ''}`;

  return (
    <div className="scroll-thin stage-grid overflow-x-auto rounded-xl border border-line px-4 py-5" role="img" aria-label={label}>
      <div
        className="mx-auto grid w-full min-w-max gap-y-1.5"
        style={{ gridTemplateColumns: `max-content repeat(${n}, minmax(2.75rem, 1fr))`, maxWidth: `${n * 5 + 10}rem` }}
      >
        <RowLabel row={1}>array a</RowLabel>
        {state.values.map((value, i) => (
          <span key={`cell-${i}`} style={{ gridRow: 1, gridColumn: i + 2 }} className={cx(box, cellClass[state.cells[i]])}>
            {show(value)}
          </span>
        ))}
        <RowLabel row={2}>position</RowLabel>
        {state.values.map((_, i) => (
          <span key={`pos-${i}`} style={{ gridRow: 2, gridColumn: i + 2 }} className="flex min-h-11 flex-col items-center gap-0.5 font-mono text-xs text-muted">
            {i}
            {state.query?.l === i && <Tag>{state.query.l === state.query.r ? 'l = r' : 'l'}</Tag>}
            {state.query?.r === i && state.query.l !== i && <Tag>r</Tag>}
          </span>
        ))}

        <RowLabel row={3}>stretch 1</RowLabel>
        <RowLabel row={4}>stretch 2</RowLabel>
        <span style={{ gridRow: 3, gridColumn: 2 }} className="h-7" />
        <span style={{ gridRow: 4, gridColumn: 2 }} className="h-7" />
        {state.stretches.map((stretch) => (
          <div
            key={stretch.which}
            style={{ gridRow: stretch.which === 'first' ? 3 : 4, gridColumn: `${stretch.from + 2} / ${stretch.to + 3}` }}
            className={cx(
              'mx-0.5 flex h-7 items-center justify-center rounded-sm font-mono text-xs font-semibold text-on-signal tabular-nums',
              barClass[stretch.which],
            )}
          >
            min {show(stretch.min)}
          </div>
        ))}

        {state.rows.map((_, k) => (
          <RowLabel key={`label-${k}`} row={k + 5}>
            {`k = ${k}, length ${2 ** k}`}
          </RowLabel>
        ))}
        {state.rows.map((row, k) =>
          row.map((value, i) => (
            <span
              key={`st-${k}-${i}`}
              style={{ gridRow: k + 5, gridColumn: i + 2 }}
              className={cx(box, k === 0 && 'mt-3', value === undefined ? 'border-dashed border-line-strong text-muted' : cellClass[state.tones[k][i]])}
            >
              {value === undefined ? '' : show(value)}
            </span>
          )),
        )}
      </div>
      <p className="m-0 mt-4 text-sm text-muted">Each table cell sits under the position its stretch starts at: st[k][i] is the minimum of the 2^k values from a[i].</p>
    </div>
  );
}

function SparseCounters({ state }: { state: SparseState }) {
  const filled = state.rows.reduce((total, row) => total + row.filter((value) => value !== undefined).length, 0);
  const size = state.rows.reduce((total, row) => total + row.length, 0);
  return (
    <CounterRow>
      <Counter label="Table cells filled" value={`${filled} of ${size}`} />
      {state.query && <Counter label="Cells read for this query" value={state.looked} />}
      {state.query && <Counter label="Values in the range" value={state.query.r - state.query.l + 1} />}
    </CounterRow>
  );
}

const commands: CommandDef[] = [
  {
    name: 'min',
    args: [
      { name: 'the first position', min: () => 0, max: (n) => n - 1 },
      { name: 'the last position', min: () => 0, max: (n) => n - 1 },
    ],
    check: ([l, r]) => (l > r ? 'the first position is after the last. Write the smaller one first.' : undefined),
  },
];

const config: LabConfig<SparseState> = {
  name: 'Sparse table',
  group: 'Range queries',
  aka: 'range minimum query table, RMQ',
  summary: SPARSE_SUMMARY,
  stats: [
    { label: 'Build', value: 'O(n log n)' },
    { label: 'Range minimum', value: 'O(1)' },
    { label: 'Memory', value: 'O(n log n)' },
    { label: 'Changing a value', value: 'not supported' },
  ],
  values: {
    label: 'Array',
    help: `Between 2 and ${MAX_SPARSE_VALUES} whole numbers from −99 to 99. Positions start at 0.`,
    min: -99,
    max: 99,
    minCount: 2,
    maxCount: MAX_SPARSE_VALUES,
    default: '7, 2, 9, 4, 8, 1, 6, 5, 3, 10, 12, 0',
  },
  commands,
  commandsHelp: 'min l r finds the smallest value from position l to r.',
  defaultCommands: 'min 2 7, min 0 3, min 6 11',
  buildLabel: 'build',
  presets: [
    { label: 'Three queries', values: '7, 2, 9, 4, 8, 1, 6, 5, 3, 10, 12, 0', commands: 'min 2 7, min 0 3, min 6 11' },
    { label: 'Exactly a power of two', values: '7, 2, 9, 4, 8, 1, 6, 5', commands: 'min 0 7, min 4 7, min 3 3' },
    { label: 'Big overlap', values: '15, 3, 11, 8, 14, 6, 9, 12, 5, 13, 7, 10, 4, 16, 2, 1', commands: 'min 1 15, min 3 13' },
    { label: 'Negative numbers', values: '4, -6, 3, -2, 8, -9, 5, 0, 1', commands: 'min 0 4, min 2 8, min 6 8' },
  ],
  run: runSparseTable,
  toTrace: sparseTrace,
  legend: [
    { className: 'bg-plain', label: 'Array value' },
    { className: 'bg-compare', label: 'In the range' },
    { className: 'bg-violet', label: 'Stretch 1' },
    { className: 'bg-cyan', label: 'Stretch 2' },
    { className: 'bg-swap', label: 'Just written' },
    { className: 'bg-done', label: 'Answer' },
  ],
  View: SparseView,
  Extra: SparseCounters,
  pseudocode: sparsePseudocode,
  sources: sparseSources,
  howItWorks: [
    'Row k of the table holds the minimum of every stretch of 2^k values: row 0 is the array itself, row 1 covers pairs, row 2 fours, row 3 eights.',
    'Each cell is built from two cells of the row above: a stretch of 2^k values is two stretches of 2^(k − 1) side by side. So every cell costs one comparison, and the whole table about n log n.',
    'To answer a query from l to r, find the largest power of two 2^k that fits in the range. One stretch of that length starts at l and another ends at r.',
    'The two stretches always cover the whole range, and they usually overlap. Overlap does not matter for a minimum: a value counted twice is still the same minimum. So the answer is the smaller of two table cells, in O(1).',
    'The same trick works for the maximum and the greatest common divisor, but not for sums, where counting the overlap twice gives the wrong answer. Sums need a segment tree or a Fenwick tree.',
    'The table cannot be changed cheaply: a changed value sits inside up to 2^k cells of row k, so about n cells may need rewriting. It suits data that is built once and asked many questions.',
  ],
};

export function SparseTablePage() {
  return <LabPage config={config} />;
}
