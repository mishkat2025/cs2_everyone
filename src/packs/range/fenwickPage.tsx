// The Fenwick tree page. Above the array, each tree cell is drawn as a bar
// over the stretch of positions it adds up, one row for each stretch length
// (1, 2, 4, 8 ...), with the cell's value at the bar's right end, over its own
// position. Under the array, every position is also written in binary, and a
// panel lists the jumps i − (i & −i) or i + (i & −i). The steps come from
// fenwick.ts.

import { Counter, CounterRow, Panel, cx } from '../../components/ui';
import { Tag } from '../../structures/parts';
import { MAX_FENWICK_VALUES, bitsFor, fenwickPseudocode, lowbit, runFenwick, type FenState } from './fenwick';
import { fenwickSources } from './fenwickCode';
import { show, type CommandDef } from './input';
import { LabPage, type LabConfig } from './LabPage';
import { binary, boxTone } from './parts';
import { fenwickTrace } from './trace';

export const FENWICK_SUMMARY =
  'One array where cell i holds the sum of the last (i & −i) values up to i. Prefix sums and changes both take O(log n) jumps, found by flipping bits.';

function RowLabel({ row, children }: { row: number; children: string }) {
  return (
    <span style={{ gridRow: row, gridColumn: 1 }} className="flex items-center pr-3 text-sm whitespace-nowrap text-muted">
      {children}
    </span>
  );
}

export function FenwickView({ state }: { state: FenState }) {
  const n = state.values.length;
  const bits = bitsFor(n);
  const top = bits - 1;
  // Rows 1 .. bits are the bars, longest stretch first; then the array, then the positions.
  const arrayRow = bits + 1;
  const indexRow = bits + 2;
  const label = `A Fenwick tree over ${n} values. Tree cells: ${state.tree
    .slice(1)
    .map((value, i) => `tree[${i + 1}] = ${value === undefined ? 'empty' : show(value)}`)
    .join(', ')}.`;

  return (
    <div className="flex flex-col gap-4">
      <div className="scroll-thin stage-grid overflow-x-auto rounded-xl border border-line px-4 py-5" role="img" aria-label={label}>
        <div
          className="mx-auto grid w-full min-w-max gap-y-1.5"
          style={{ gridTemplateColumns: `max-content repeat(${n}, minmax(3.5rem, 1fr))`, maxWidth: `${n * 6 + 8}rem` }}
        >
          {Array.from({ length: bits }, (_, r) => {
            const k = top - r;
            return (
              <RowLabel key={`label-${k}`} row={r + 1}>
                {`covers ${2 ** k}`}
              </RowLabel>
            );
          })}
          {state.tree.slice(1).map((value, index) => {
            const i = index + 1;
            const low = lowbit(i);
            const k = Math.log2(low);
            const tone = state.bars[i];
            return (
              <div
                key={`bar-${i}`}
                style={{ gridRow: top - k + 1, gridColumn: `${i - low + 2} / ${i + 2}` }}
                className={cx(
                  'mx-0.5 flex h-12 flex-col items-end justify-center rounded-md border px-2 font-mono leading-tight tabular-nums transition-colors duration-200',
                  value === undefined ? 'border-dashed border-line-strong text-muted' : boxTone[tone],
                )}
              >
                {/* A bar one position wide sits right over its own index, so it needs no name. */}
                {low > 1 && <span className="text-xs">tree[{i}]</span>}
                <span className="text-sm font-semibold">{value === undefined ? '' : show(value)}</span>
              </div>
            );
          })}

          <RowLabel row={arrayRow}>array a</RowLabel>
          {state.values.map((value, index) => (
            <span
              key={`cell-${index}`}
              style={{ gridRow: arrayRow, gridColumn: index + 2 }}
              className={cx(
                'mx-0.5 mt-2 flex h-11 items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200',
                boxTone[state.cells[index]],
              )}
            >
              {show(value)}
            </span>
          ))}

          <RowLabel row={indexRow}>i in binary</RowLabel>
          {state.values.map((_, index) => {
            const i = index + 1;
            return (
              <span
                key={`index-${i}`}
                style={{ gridRow: indexRow, gridColumn: index + 2 }}
                className="flex min-h-16 flex-col items-center gap-0.5 font-mono text-xs text-muted tabular-nums"
              >
                <span className="text-sm text-ink-2">{i}</span>
                <span>{binary(i, bits)}</span>
                {state.at === i && <Tag>i</Tag>}
              </span>
            );
          })}
        </div>
        <p className="m-0 mt-4 text-sm text-muted">
          Each bar is one tree cell. It adds up the array values under it, and it ends over its own position i.
        </p>
      </div>

      <Panel title="Jumps" hint={state.jumps.length === 0 ? undefined : state.jumps[0].dir === 'down' ? 'i − (i & −i): clear the lowest 1 bit' : 'i + (i & −i): add the lowest 1 bit'}>
        {state.jumps.length === 0 ? (
          <p className="m-0 text-sm text-muted">No jumps yet in this operation.</p>
        ) : (
          <ol className="m-0 grid list-none gap-1 p-0 font-mono text-sm text-ink tabular-nums">
            {state.jumps.map((jump, k) => (
              <li key={k} className="flex flex-wrap gap-x-3">
                <span className="w-10 text-right">{jump.from}</span>
                <span className="text-ink-2">
                  {binary(jump.from, bits + 1)} {jump.dir === 'down' ? '−' : '+'} {binary(lowbit(jump.from), bits + 1)} = {binary(jump.to, bits + 1)}
                </span>
                <span>to {jump.to}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}

function FenwickCounters({ state }: { state: FenState }) {
  return (
    <CounterRow>
      <Counter label="Values" value={state.values.length} />
      <Counter label="Jumps in this operation" value={state.hops} />
      {state.sum !== undefined && <Counter label="Sum so far" value={show(state.sum)} />}
      {state.range && <Counter label="Values in the range" value={state.range.r - state.range.l + 1} />}
    </CounterRow>
  );
}

const position = (name: string) => ({ name, min: () => 1, max: (n: number) => n });

const commands: CommandDef[] = [
  { name: 'prefix', args: [position('the last position')] },
  {
    name: 'range',
    args: [position('the first position'), position('the last position')],
    check: ([l, r]) => (l > r ? 'the first position is after the last. Write the smaller one first.' : undefined),
  },
  { name: 'add', args: [position('the position'), { name: 'the amount', min: () => -99, max: () => 99 }] },
];

const config: LabConfig<FenState> = {
  name: 'Fenwick tree',
  group: 'Range queries',
  aka: 'binary indexed tree, BIT',
  summary: FENWICK_SUMMARY,
  stats: [
    { label: 'Build', value: 'O(n)' },
    { label: 'Prefix sum', value: 'O(log n)' },
    { label: 'Add to a value', value: 'O(log n)' },
    { label: 'Memory', value: 'n numbers' },
    { label: 'Published', value: '1994' },
  ],
  values: {
    label: 'Array',
    help: `Between 2 and ${MAX_FENWICK_VALUES} whole numbers from −99 to 99. Positions start at 1 here.`,
    min: -99,
    max: 99,
    minCount: 2,
    maxCount: MAX_FENWICK_VALUES,
    default: '3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3, 1',
  },
  commands,
  commandsHelp: 'prefix i adds up positions 1 to i; range l r adds up l to r; add i v adds v to position i.',
  defaultCommands: 'prefix 11, add 5 3, range 3 9',
  buildLabel: 'build',
  presets: [
    { label: 'Prefix, add, range', values: '3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3, 1', commands: 'prefix 11, add 5 3, range 3 9' },
    { label: 'Longest jump chain', values: '1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1', commands: 'prefix 15, add 1 5, prefix 16' },
    { label: 'Powers of two: one jump', values: '4, 8, 15, 16, 23, 42, 7, 9', commands: 'prefix 8, prefix 4, prefix 2' },
    { label: 'A range from 1', values: '5, -2, 9, 1, -7, 3, 8', commands: 'range 1 6, range 4 4, add 4 -10, range 3 5' },
  ],
  run: runFenwick,
  toTrace: fenwickTrace,
  legend: [
    { className: 'bg-plain', label: 'Array value' },
    { className: 'bg-compare', label: 'Looking at' },
    { className: 'bg-done', label: 'Added to the sum' },
    { className: 'bg-swap', label: 'Changed, or taken away' },
  ],
  View: FenwickView,
  Extra: FenwickCounters,
  pseudocode: fenwickPseudocode,
  sources: fenwickSources,
  howItWorks: [
    'Positions run from 1 to n. i & −i keeps only the lowest 1 bit of i: 12 = 1100 gives 4 = 0100. Cell tree[i] holds the sum of that many values, ending at position i: tree[12] adds up a[9] to a[12].',
    'So odd positions cover one value, positions like 2, 6 and 10 cover two, 4 and 12 cover four, 8 covers eight. The bars above the array show exactly this.',
    'A prefix sum starts at i, adds tree[i], then jumps to i − (i & −i): clearing the lowest 1 bit skips exactly the stretch just added. Each jump removes a 1 bit, so the loop adds at most log₂ n + 1 cells.',
    'Adding v to a[i] goes the other way: add v to tree[i], then jump to i + (i & −i), the next cell whose stretch also holds position i. Again at most log₂ n + 1 cells change.',
    'A range sum from l to r is prefix(r) − prefix(l − 1), two short loops.',
    'The build here copies the array, then passes each cell’s total up to its parent i + (i & −i) once, so it takes O(n) rather than n separate adds.',
    'A Fenwick tree does the same job as a segment tree for sums and single changes, with shorter code and a single array of n numbers.',
  ],
};

export function FenwickPage() {
  return <LabPage config={config} />;
}
