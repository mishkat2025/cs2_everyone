// The longest increasing subsequence page. The values stand as bars above a
// two-row table: the length of the best rising run ending at each position,
// and the position it comes after. Lines between bar tops show those links,
// and at the end the answer is lit as one rising line.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, TextField } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { DpTable, type Geometry, type HeadMark } from './DpTable';
import { MAX_LIS, MAX_LIS_VALUE, lisPseudocode, runLis, type LisStep } from './lis';
import { lisSources } from './lisCode';
import { parseNumbers } from './parse';
import { Board, Box, PresetRow, TableLegend } from './parts';
import type { Cell } from './table';
import { lisTrace } from './trace';

export const LIS_SUMMARY =
  'Find the longest run of values that keep rising, picked from a list in order but not necessarily side by side. Each position learns from every earlier one.';

const PRESETS = [
  { label: 'Mixed: 3, 1, 8, 2 ...', values: '3, 1, 8, 2, 5, 9, 4, 6, 10, 7' },
  { label: 'Textbook: 10, 9, 2, 5 ...', values: '10, 9, 2, 5, 3, 7, 99, 18' },
  { label: 'Zigzag', values: '1, 9, 2, 8, 3, 7, 4, 6, 5' },
  { label: 'Already rising', values: '2, 4, 6, 8, 10, 12' },
  { label: 'Falling', values: '9, 7, 5, 3, 1' },
  { label: 'Repeated values', values: '5, 5, 5, 6, 6, 7' },
];

const NO_STEPS: LisStep[] = [];

const BARS = 210;
const LABEL_ROOM = 34;

/** The bars, with lines from each value to the value its best run comes after. */
function Bars({ g, values, step }: { g: Geometry; values: number[]; step?: LisStep }) {
  const max = Math.max(...values);
  const bottom = g.top + g.height - 6;
  const tall = (v: number) => Math.max(6, (v / max) * (g.height - LABEL_ROOM - 6));
  const left = (k: number) => g.colX(k) + 12;
  const right = (k: number) => g.colX(k) + g.cell - 12;
  const top = (k: number) => bottom - tall(values[k]);
  const finished = step?.line === 7;
  const fill = (k: number) => {
    if (step?.chain.includes(k)) return 'var(--done)';
    if (!finished && step?.i === k) return 'var(--compare)';
    if (!finished && step?.j === k) return 'var(--plain)';
    return 'var(--bar)';
  };
  const onFill = (k: number) => fill(k) !== 'var(--bar)';
  const prev = step?.prev ?? [];
  const inChain = (k: number) => !!step?.chain.includes(k);

  return (
    <g>
      <text x={g.headX + g.headWidth / 2} y={bottom - 12} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={16} fontWeight={700} fill="var(--ink-2)">
        value
      </text>
      <line x1={g.colX(0)} y1={bottom} x2={g.colX(values.length)} y2={bottom} stroke="var(--line-strong)" strokeWidth={1.5} />
      {values.map((value, k) => (
        <g key={k}>
          <rect x={left(k)} y={top(k)} width={right(k) - left(k)} height={tall(value)} rx={3} fill={fill(k)} style={{ transition: 'fill 0.2s' }} />
          <text
            x={(left(k) + right(k)) / 2}
            y={top(k) - 12}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-mono)"
            fontSize={18}
            fontWeight={700}
            fill={onFill(k) ? 'var(--ink)' : 'var(--ink-2)'}
          >
            {value}
          </text>
        </g>
      ))}
      {/* Each value's best predecessor, as a line from the top of one bar to the top of the next. */}
      {prev.map((p, k) =>
        p === null || p < 0 ? null : (
          <line
            key={`prev-${k}`}
            x1={right(p)}
            y1={top(p)}
            x2={left(k)}
            y2={top(k)}
            stroke={inChain(k) && inChain(p) ? 'var(--done)' : 'var(--line-strong)'}
            strokeWidth={inChain(k) && inChain(p) ? 4 : 2}
            strokeLinecap="round"
          />
        ),
      )}
      {/* The comparison being made: blue if the earlier value is smaller, dashed red if it is not. */}
      {step && step.i !== undefined && step.j !== undefined && (
        <line
          x1={right(step.j)}
          y1={top(step.j)}
          x2={left(step.i)}
          y2={top(step.i)}
          stroke={step.smaller ? 'var(--plain)' : 'var(--danger)'}
          strokeWidth={3}
          strokeDasharray={step.smaller ? undefined : '6 5'}
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

export function LisPage() {
  const [text, setText] = useState(PRESETS[0].values);
  const parsed = useMemo(() => parseNumbers(text, 'values', { min: 1, max: MAX_LIS_VALUE, most: MAX_LIS }), [text]);
  const trace = useMemo(() => (parsed.value ? runLis(parsed.value) : undefined), [parsed.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  // The text version of the same steps the player plays.
  const log = useMemo(() => (trace ? lisTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = trace?.values.length ?? 0;
  const longest = trace ? Math.max(...trace.len) : 0;
  const finished = current?.line === 7;
  const walking = current !== undefined && current.line >= 5;

  const both = (k: number | undefined): Cell[] => (k === undefined || finished ? [] : [
    [0, k],
    [1, k],
  ]);
  const colMarks: (HeadMark | undefined)[] = Array.from({ length: n }, (_, k) =>
    current?.chain.includes(k) ? 'done' : !finished && current?.i === k ? 'current' : undefined,
  );
  const comparisons = current ? steps.slice(0, player.step).filter((step) => step.j !== undefined).length : 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Dynamic programming']}
        title="Longest increasing subsequence"
        aka="LIS"
        summary={LIS_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n²)' },
          { label: 'Best, average, worst', value: 'all O(n²)' },
          { label: 'n', value: 'values in the list' },
          { label: 'Extra memory', value: 'O(n)' },
          { label: 'Faster way', value: 'O(n log n)' },
          { label: 'Rising', value: 'strictly' },
        ]}
      />

      <Card title="Values">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Values, in order"
            value={text}
            onChange={setText}
            tone="plain"
            className="flex-1 basis-72"
            help={`Up to ${MAX_LIS} whole numbers from 1 to ${MAX_LIS_VALUE}, separated by commas.`}
          />
          <PresetRow presets={PRESETS} onPick={(preset) => setText(preset.values)} />
        </div>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <TableLegend readLabel="Earlier value compared" pathLabel="In the answer" />
            <Swatch className="bg-bar">Value not being looked at</Swatch>
            <Swatch className="bg-danger">Not smaller, cannot come before</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Longest increasing subsequence, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={lisSources} pseudocode={lisPseudocode} line={current ? current.line : -1} />}>
              <Board caption="Under each bar, length is the longest rising run that ends with that value, and after is the position of the value before it in that run. The grey lines join each value to the one it comes after.">
                <DpTable
                  label={`Bars for ${n} values with the length and predecessor tables. ${current ? current.note : 'Nothing worked out yet.'}`}
                  headWidth={1.75}
                  rowHeads={[{ text: 'length' }, { text: 'after' }]}
                  colHeads={trace.values.map((_, k) => ({ text: String(k) }))}
                  values={[
                    (current?.len ?? trace.values.map(() => null)).map((v) => (v === null ? null : String(v))),
                    (current?.prev ?? trace.values.map(() => null)).map((v) => (v === null ? null : v < 0 ? '–' : String(v))),
                  ]}
                  current={both(current?.i)}
                  reads={current?.line === 3 || current?.line === 4 ? both(current.j) : []}
                  path={current?.chain.flatMap((k): Cell[] => [
                    [0, k],
                    [1, k],
                  ])}
                  colMarks={colMarks}
                  above={{ height: BARS, draw: (g) => <Bars g={g} values={trace.values} step={current} /> }}
                />
              </Board>

              <StepNote>{current ? current.note : 'Press play. Each position looks back at every earlier one to find the longest rising run it can end.'}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Comparisons" value={`${comparisons} of ${(n * (n - 1)) / 2}`} />
                <Counter label="Longest so far" value={current ? Math.max(...current.len.map((v) => v ?? 0)) : 0} />
                <Counter label="Answer" value={walking ? `${longest} value${longest === 1 ? '' : 's'}` : '?'} />
              </CounterRow>

              <Panel title="The answer, read back through the links" hint={walking ? `${current.chain.length} of ${longest}` : undefined}>
                {walking ? (
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: longest }, (_, k) => {
                      // Found from the end, so the answer fills in from the right.
                      const at = k - (longest - current.chain.length);
                      return (
                        <Box key={k} tone={at >= 0 ? 'done' : 'empty'} sub={at >= 0 ? `position ${current.chain[at]}` : ' '} wide>
                          {at >= 0 ? trace.values[current.chain[at]] : ''}
                        </Box>
                      );
                    })}
                  </div>
                ) : (
                  <p className="m-0 py-1 text-sm text-muted">The walk back starts once every position is worked out.</p>
                )}
              </Panel>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the values above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A subsequence keeps some of the values in their order and drops the rest. It is increasing if every value is bigger than the one before it.',
          'Trying every subsequence of n values means 2 × 2 × 2 ... possibilities. Instead, ask a smaller question at each position: how long is the longest rising run that ends exactly here?',
          'Every value on its own is a run of length 1, so every length starts at 1.',
          'For position i, look at each earlier position j. If a[j] is smaller than a[i], the best run ending at j can be extended by a[i], giving length len[j] + 1. Keep the longest, and note j as the predecessor.',
          'When every position is done, the largest length is the answer. Its position is where the longest run ends.',
          'Follow the predecessor links back from there to read the run, from last value to first. A cleverer method with binary search finds the length in O(n log n).',
        ]}
      />
    </>
  );
}
