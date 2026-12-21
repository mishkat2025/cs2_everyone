// The Fibonacci page. Plain recursion and the memo version are drawn on the
// same tree of calls, so the branches the memo cuts off stay visible as faint
// outlines. The bottom-up version is drawn as a one-row table.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  Field,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { DpTable } from './DpTable';
import { MAX_FIB, fibPseudocode, memoCalls, recursionCalls, runFib, tableAdditions, type CallNode, type CallStatus, type FibMethod, type FibStep } from './fibonacci';
import { fibSources } from './fibonacciCode';
import { parseWhole } from './parse';
import { Board, Box, PresetRow, TableLegend } from './parts';
import { fibTrace } from './trace';

export const FIB_SUMMARY =
  'Work out Fibonacci numbers by plain recursion, by recursion with a memo, and by filling a table. The same answer, but the call counts differ enormously.';

const METHODS: { id: FibMethod; label: string }[] = [
  { id: 'recursion', label: 'Plain recursion' },
  { id: 'memo', label: 'With a memo' },
  { id: 'table', label: 'Bottom-up table' },
];

const PRESETS: { label: string; n: string; method: FibMethod }[] = [
  { label: 'Recursion, n = 6: lots of repeats', n: '6', method: 'recursion' },
  { label: 'Memo, n = 6: branches cut off', n: '6', method: 'memo' },
  { label: 'Table, n = 7: no calls at all', n: '7', method: 'table' },
  { label: 'Recursion, n = 7: 41 calls', n: '7', method: 'recursion' },
  { label: 'n = 1: a base case', n: '1', method: 'recursion' },
];

const NO_STEPS: FibStep[] = [];

// Sizes in the drawing's own units.
const LEAF = 52;
const LEVEL = 78;
const R = 20;
const PAD = 30;

const nodeFill: Record<CallStatus, string> = {
  ghost: 'none',
  waiting: 'var(--raised)',
  current: 'var(--compare)',
  done: 'var(--done)',
  repeat: 'var(--swap)',
  hit: 'var(--plain)',
};

/** The tree of calls. Calls not made (yet) are faint dashed outlines. */
export function CallTree({ tree, leaves, step, label }: { tree: CallNode[]; leaves: number; step?: FibStep; label: string }) {
  const depth = Math.max(...tree.map((node) => node.depth));
  const width = leaves * LEAF + PAD * 2;
  const height = PAD + depth * LEVEL + R + 34;
  const x = (node: CallNode) => PAD + node.x * LEAF + LEAF / 2;
  const y = (node: CallNode) => PAD + node.depth * LEVEL;
  const status = (id: number): CallStatus => step?.status[id] ?? 'ghost';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto block w-full"
      // Never smaller than 0.8 of its natural size, so the 15px values stay at least 12px; wider than the board, it scrolls.
      style={{ maxWidth: width * 1.3, minWidth: width * 0.8 }}
      role="img"
      aria-label={label}
    >
      {tree.map((node) => {
        if (node.parent === null) return null;
        const parent = tree[node.parent];
        const made = status(node.id) !== 'ghost';
        return (
          <line
            key={`edge-${node.id}`}
            x1={x(parent)}
            y1={y(parent)}
            x2={x(node)}
            y2={y(node)}
            stroke="var(--line-strong)"
            strokeWidth={made ? 2.5 : 1.5}
            strokeDasharray={made ? undefined : '4 5'}
            opacity={made ? 1 : 0.6}
          />
        );
      })}
      {tree.map((node) => {
        const s = status(node.id);
        const cx = x(node);
        const cy = y(node);
        const value = step?.returned[node.id];
        const strong = s === 'current' || s === 'done' || s === 'repeat' || s === 'hit';
        return (
          <g key={`node-${node.id}`} opacity={s === 'ghost' ? 0.55 : 1}>
            {/* Repeated work gets an extra ring, so it is not shown by colour alone. */}
            {s === 'repeat' && <circle cx={cx} cy={cy} r={R + 5} fill="none" stroke="var(--swap)" strokeWidth={2} />}
            {s === 'hit' ? (
              // An answer from the memo is drawn as a square: nothing below it is called.
              <rect x={cx - R} y={cy - R} width={R * 2} height={R * 2} rx={4} fill={nodeFill.hit} style={{ transition: 'fill 0.2s' }} />
            ) : (
              <circle
                cx={cx}
                cy={cy}
                r={R}
                fill={nodeFill[s]}
                stroke={s === 'waiting' ? 'var(--compare)' : s === 'ghost' ? 'var(--line-strong)' : nodeFill[s]}
                strokeWidth={s === 'waiting' ? 3.5 : 1.5}
                strokeDasharray={s === 'ghost' ? '4 4' : undefined}
                style={{ transition: 'fill 0.2s, stroke 0.2s' }}
              />
            )}
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-mono)"
              fontSize={18}
              fontWeight={700}
              fill={strong ? 'var(--on-signal)' : s === 'ghost' ? 'var(--muted)' : 'var(--ink)'}
            >
              {node.n}
            </text>
            {value !== null && value !== undefined && (
              <g>
                {/* A patch of board behind the value, so the edges to the children pass under it. */}
                <rect x={cx - 17} y={cy + R + 7} width={34} height={20} rx={3} fill="var(--sunken)" />
                <text x={cx} y={cy + R + 17} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={15} fill="var(--ink-2)">
                  ={value}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The memo or the table: one row of cells, one per k. */
function FibRow({ n, step, name }: { n: number; step?: FibStep; name: string }) {
  const cells = step?.cells ?? Array<number | null>(n + 1).fill(null);
  return (
    <DpTable
      label={`The ${name}: ${cells.map((value, k) => `${k}: ${value ?? 'empty'}`).join(', ')}`}
      rowHeads={[{ text: name }]}
      headWidth={name.length > 4 ? 2 : 1.5}
      colHeads={cells.map((_, k) => ({ text: String(k) }))}
      values={[cells.map((value) => (value === null ? null : String(value)))]}
      current={step?.cellCurrent.map((k) => [0, k] as const)}
      reads={step?.cellReads.map((k) => [0, k] as const)}
      path={step?.cellDone.map((k) => [0, k] as const)}
    />
  );
}

export function FibonacciPage() {
  const [nText, setNText] = useState('6');
  const [method, setMethod] = useState<FibMethod>('recursion');

  const parsed = useMemo(() => parseWhole(nText, 'n', 1, MAX_FIB), [nText]);
  const trace = useMemo(() => (parsed.value === undefined ? undefined : runFib(parsed.value, method)), [parsed.value, method]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  // The text version of the same steps the player plays.
  const log = useMemo(() => (trace ? fibTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = trace?.n ?? 0;
  const currentCall = current && trace ? trace.tree[current.status.indexOf('current')]?.n : undefined;

  const intro =
    method === 'table'
      ? `Press play to fill the table from fib(0) up to fib(${n}).`
      : `The faint tree is every call that plain recursion makes for fib(${n}). Press play to watch the calls ${method === 'memo' ? 'with a memo' : 'happen'}.`;

  const treeLabel = current
    ? `The tree of calls for fib(${n}). ${current.calls} calls made so far.`
    : `The tree of calls for fib(${n}). No calls made yet.`;

  const comparison = [...new Set([n, 10, 20, 30, 40])].filter((k) => k > 0).sort((a, b) => a - b);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Dynamic programming']}
        title="Fibonacci three ways"
        summary={FIB_SUMMARY}
        stats={[
          { label: 'Plain recursion', value: 'O(1.6ⁿ) calls' },
          { label: 'With a memo', value: 'O(n)' },
          { label: 'Bottom-up table', value: 'O(n)' },
          { label: 'fib(n)', value: 'fib(n−1) + fib(n−2)' },
          { label: 'Best, average, worst', value: 'the same for a given n' },
          { label: 'Extra memory', value: 'O(n) each way' },
          { label: 'Assumes', value: 'one addition is O(1)' },
        ]}
      />

      <Card title="Which number, and which way">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Field label="n" help={`A whole number from 1 to ${MAX_FIB}, so the tree of calls fits.`} className="max-w-64">
            <input type="number" value={nText} onChange={(event) => setNText(event.target.value)} className={cx(inputClass, 'w-28')} />
          </Field>
          <div className="min-w-0 max-w-full">
            <span className="mb-1.5 block text-sm font-medium text-ink">Way</span>
            {/* The three choices do not fit side by side on a phone, so they scroll inside their own box. */}
            <div className="scroll-thin max-w-full overflow-x-auto">
              <div className="w-max">
                <Segmented label="Way to work it out" options={METHODS} current={method} onChange={setMethod} />
              </div>
            </div>
          </div>
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setNText(preset.n);
              setMethod(preset.method);
            }}
          />
        </div>
        {parsed.error && <ErrorNote>{parsed.error} Larger values are compared in the table further down.</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            {method === 'table' ? (
              <TableLegend pathLabel="The answer" />
            ) : (
              <>
                <Swatch className="bg-compare">Running now</Swatch>
                <Swatch className="border-2 border-compare bg-raised">Waiting for its calls</Swatch>
                <Swatch className="bg-done">Worked out</Swatch>
                {method === 'recursion' ? <Swatch className="bg-swap">Worked out again</Swatch> : <Swatch className="bg-plain">Answered from the memo</Swatch>}
                <Swatch className="border border-dashed border-line-strong">Not called</Swatch>
              </>
            )}
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Fibonacci three ways, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={fibSources[method]} pseudocode={fibPseudocode[method]} line={current ? current.line : -1} />}>
              {method === 'table' ? (
                <Board caption="Each cell holds one Fibonacci number. A cell only needs the two cells to its left, which are always filled already.">
                  <FibRow n={n} step={current} name="table" />
                </Board>
              ) : (
                <Board
                  caption={
                    method === 'memo'
                      ? 'Each circle is one call fib(n), with n written inside. The number under it is what the call returned. A square is a call answered from the memo: nothing below it is called.'
                      : 'Each circle is one call fib(n), with n written inside. The number under it is what the call returned. A ring marks a value worked out again.'
                  }
                >
                  <CallTree tree={trace.tree} leaves={trace.leaves} step={current} label={treeLabel} />
                </Board>
              )}

              <StepNote>{current ? current.note : intro}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Calls" value={current?.calls ?? 0} />
                <Counter label="Additions" value={current?.additions ?? 0} />
                {method === 'memo' && <Counter label="Answered from the memo" value={current?.hits ?? 0} />}
                <Counter label={`fib(${n})`} value={player.step === steps.length && steps.length > 0 ? trace.answer : '?'} />
              </CounterRow>

              {method === 'recursion' && (
                <Panel title="Calls for each value" hint="more than one means repeated work">
                  <div className="flex flex-wrap gap-2">
                    {Array.from({ length: n + 1 }, (_, i) => n - i).map((k) => {
                      const count = current?.callsFor[k] ?? 0;
                      return (
                        <Box key={k} tone={currentCall === k ? 'current' : count > 1 ? 'danger' : count === 1 ? 'idle' : 'empty'} sub={`fib(${k})`} wide>
                          {count}
                        </Box>
                      );
                    })}
                  </div>
                </Panel>
              )}
              {method === 'memo' && (
                <Panel title="The memo" hint="each value is stored the first time it is worked out">
                  <div className="scroll-thin overflow-x-auto">
                    <FibRow n={n} step={current} name="memo" />
                  </div>
                </Panel>
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix n above to see the steps.</p>
        )}
      </Card>

      <Card title="The three ways compared" subtitle="Plain recursion's calls grow about 1.6 times with every step up in n. The other two grow by a fixed amount.">
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-line-strong text-sm text-muted">
                <th className="py-2 pr-6 font-medium">n</th>
                <th className="py-2 pr-6 font-medium">Plain recursion: calls</th>
                <th className="py-2 pr-6 font-medium">With a memo: calls</th>
                <th className="py-2 font-medium">Bottom-up table: additions</th>
              </tr>
            </thead>
            <tbody className="font-mono text-base text-ink tabular-nums">
              {comparison.map((k) => (
                <tr key={k} className={cx('border-b border-line', k === n && 'bg-accent-soft')}>
                  <td className="py-2 pr-6">{k}</td>
                  <td className="py-2 pr-6">{recursionCalls(k).toLocaleString('en-GB')}</td>
                  <td className="py-2 pr-6">{memoCalls(k).toLocaleString('en-GB')}</td>
                  <td className="py-2">{tableAdditions(k).toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'The Fibonacci numbers start 0, 1, and each one after that is the sum of the two before it: 0, 1, 1, 2, 3, 5, 8, 13 ...',
          'Plain recursion follows that rule directly: fib(n) calls fib(n − 1) and fib(n − 2). The trouble is that those two calls ask for many of the same values again.',
          'The calls form a tree, and the same branches appear over and over. For fib(30) the tree has more than 2.6 million calls.',
          'A memo is a small table of answers already worked out. Before doing any work, a call checks the memo; after doing it, the call stores its answer there.',
          'With a memo every value is worked out once, so the number of calls grows in step with n instead of exploding.',
          'The bottom-up table turns the idea around: fill in fib(0), fib(1), fib(2) ... in order, so each value is ready before anything needs it. No calls are needed at all.',
          'This is dynamic programming: split a problem into smaller ones that overlap, solve each smaller problem once, and keep the answers.',
        ]}
      />
    </>
  );
}
