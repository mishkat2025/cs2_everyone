// The page for Kadane's algorithm. The bars grow up from a zero line for
// positive values and hang down from it for negative ones. Under them, two
// stripes mark the run being built and the best run found so far.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { kadanePseudocode, kadaneSources, runKadane, type KadaneStep } from './kadane';
import { MAX_VALUE, MIN_VALUE, parseSigned, show } from './parse';
import { kadaneTrace } from './trace';

const MAX_VALUES = 16;
const DEFAULT_VALUES = '-2, 1, -3, 4, -1, 2, 1, -5, 4, 3, -6, 2';

export const KADANE_SUMMARY =
  'Find the run of neighbouring values with the largest sum, even when some values are negative. One pass is enough: at each value, either extend the run or start again.';

// One empty list for every render, so the player is not reset while the input is wrong.
const NO_STEPS: KadaneStep[] = [];

const randomInt = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

/** Ready-made inputs. Each one makes the algorithm behave differently. */
const PRESETS: { label: string; make: () => string }[] = [
  { label: 'Ups and downs', make: () => DEFAULT_VALUES },
  { label: 'A dip worth crossing', make: () => '5, 4, -3, 6, 2, -9, 1' },
  { label: 'A dip too deep', make: () => '5, 4, -20, 6, 2, 3, -1' },
  { label: 'All negative', make: () => '-7, -3, -9, -2, -8, -5' },
  { label: 'All positive', make: () => '3, 8, 2, 6, 4, 7' },
  { label: 'Random', make: () => Array.from({ length: 12 }, () => randomInt(-9, 9)).join(', ') },
];

type BarKind = 'idle' | 'look' | 'run' | 'dropped' | 'best';

// Written out in full so Tailwind can see the class names.
const barFill: Record<BarKind, string> = {
  idle: 'bg-bar',
  look: 'bg-compare',
  run: 'bg-violet',
  dropped: 'bg-swap',
  best: 'bg-done',
};

type BoxKind = 'empty' | 'idle' | 'look' | 'best';

const boxClass: Record<BoxKind, string> = {
  empty: 'border-dashed border-line-strong text-muted',
  idle: 'border-line-strong bg-raised text-ink',
  look: 'border-compare bg-compare text-on-signal',
  best: 'border-done bg-done text-on-signal',
};

const inside = (position: number, start: number, end: number) => position >= start && position <= end;

/** How one bar is coloured in this step. The most specific state wins. */
function barKind(step: KadaneStep | undefined, position: number): BarKind {
  if (!step) return 'idle';
  if (step.kind === 'done') return inside(position, step.bestStart, step.bestEnd) ? 'best' : 'idle';
  if (position === step.i) return 'look';
  if (step.dropped && inside(position, step.dropped[0], step.dropped[1])) return 'dropped';
  if (inside(position, step.runStart, step.i)) return 'run';
  return 'idle';
}

/** A coloured stripe lying under the bars from one position to another, with a sum written on it. */
function Stripe({ row, start, end, className, label, title }: { row: number; start: number; end: number; className: string; label: string; title: string }) {
  return (
    <div
      title={title}
      // Column 1 is the row labels, so position p sits in column p + 2.
      style={{ gridRow: row, gridColumn: `${start + 2} / ${end + 3}` }}
      className={cx('mx-0.5 flex h-7 items-center justify-center overflow-hidden rounded-sm font-mono text-xs font-semibold text-on-signal tabular-nums', className)}
    >
      {label}
    </div>
  );
}

function RowLabel({ row, children }: { row: number; children: string }) {
  return (
    <span style={{ gridRow: row, gridColumn: 1 }} className="flex items-center pr-3 text-sm whitespace-nowrap text-muted">
      {children}
    </span>
  );
}

const PLOT_HEIGHT = 190;
const LABEL_ROOM = 26;

/** The picture: bars above and below zero, the two runs as stripes, and the best sum ending at each position. */
function RunBars({ values, step }: { values: number[]; step?: KadaneStep }) {
  const n = values.length;
  // One scale for both directions, so a bar of 4 is as tall as a bar of −4 is deep.
  const highest = Math.max(0, ...values);
  const lowest = Math.max(0, ...values.map((value) => -value));
  const unit = PLOT_HEIGHT / Math.max(1, highest + lowest);
  const above = highest * unit + LABEL_ROOM;
  const below = lowest * unit + LABEL_ROOM;
  const finished = step?.kind === 'done';

  const summary = step
    ? `Bars for ${n} values. Looking at position ${step.i}. The current run adds up to ${show(step.current)} and the best run adds up to ${show(step.best)}.`
    : `Bars for ${n} values, above the zero line when positive and below it when negative. Nothing has been looked at yet.`;

  return (
    <div className="scroll-thin stage-grid overflow-x-auto rounded-xl border border-line px-4 py-5" role="img" aria-label={summary}>
      {/* min-w-max: on a narrow screen the grid keeps its columns and the box scrolls, instead of squashing them. */}
      <div
        className="mx-auto grid w-full min-w-max items-stretch gap-y-1.5"
        style={{ gridTemplateColumns: `max-content repeat(${n}, minmax(2.5rem, 1fr))`, maxWidth: `${n * 5 + 9}rem` }}
      >
        {/* Row 1: the bars. The label column marks where zero is. */}
        <span style={{ gridRow: 1, gridColumn: 1 }} className="relative pr-3 text-sm whitespace-nowrap text-muted">
          Values
          <span className="absolute right-2 font-mono text-xs leading-none" style={{ top: above - 6 }}>
            0
          </span>
        </span>
        {values.map((value, position) => {
          const kind = barKind(step, position);
          const strong = kind !== 'idle';
          const label = (
            <span className={cx('font-mono text-sm leading-6 tabular-nums transition-colors', strong ? 'font-bold text-ink' : 'text-ink-2')}>
              {show(value)}
            </span>
          );
          return (
            <div key={position} style={{ gridRow: 1, gridColumn: position + 2 }} className="flex min-w-0 flex-col">
              <div className="flex flex-col items-center justify-end px-1" style={{ height: above }}>
                {value >= 0 && label}
                {value > 0 && (
                  <div
                    className={cx('w-full rounded-t-sm transition-colors duration-200', barFill[kind])}
                    style={{ height: Math.max(3, value * unit) }}
                  />
                )}
              </div>
              {/* The zero line. The columns touch, so the pieces join into one line. */}
              <div className="h-px bg-line-strong" />
              <div className="flex flex-col items-center px-1" style={{ height: below }}>
                {value < 0 && (
                  <div
                    className={cx('w-full rounded-b-sm transition-colors duration-200', barFill[kind])}
                    style={{ height: Math.max(3, -value * unit) }}
                  />
                )}
                {value < 0 && label}
              </div>
            </div>
          );
        })}

        {/* Row 2: positions, with a tag under the one being looked at. */}
        <RowLabel row={2}>Position</RowLabel>
        {values.map((_, position) => (
          <span
            key={position}
            style={{ gridRow: 2, gridColumn: position + 2 }}
            className="flex min-h-12 flex-col items-center gap-1 border-t border-line-strong pt-1 font-mono text-xs text-muted tabular-nums"
          >
            {position}
            {step && !finished && step.i === position && <Tag>i</Tag>}
          </span>
        ))}

        {/* Row 3: the run that ends at i, and on a restart the run that was just dropped. */}
        <RowLabel row={3}>Current run</RowLabel>
        <span style={{ gridRow: 3, gridColumn: 2 }} className="h-7" />
        {step?.dropped && (
          <Stripe
            row={3}
            start={step.dropped[0]}
            end={step.dropped[1]}
            className="bg-swap"
            // The sum the dropped run had: the value worked out one position back.
            label={show(step.ending[step.i - 1])}
            title={`Dropped run: positions ${step.dropped[0]} to ${step.dropped[1]}, sum ${show(step.ending[step.i - 1])}`}
          />
        )}
        {step && !finished && (
          <Stripe
            row={3}
            start={step.runStart}
            end={step.i}
            className="bg-violet"
            label={show(step.current)}
            title={`Current run: positions ${step.runStart} to ${step.i}, sum ${show(step.current)}`}
          />
        )}

        {/* Row 4: the best run so far. */}
        <RowLabel row={4}>Best run</RowLabel>
        <span style={{ gridRow: 4, gridColumn: 2 }} className="h-7" />
        {step && (
          <Stripe
            row={4}
            start={step.bestStart}
            end={step.bestEnd}
            className="bg-done"
            label={show(step.best)}
            title={`Best run: positions ${step.bestStart} to ${step.bestEnd}, sum ${show(step.best)}`}
          />
        )}

        {/* Row 5: the largest sum of a run ending at each position. The answer is the biggest box. */}
        <RowLabel row={5}>Sum ending here</RowLabel>
        {values.map((_, position) => {
          const known = step !== undefined && position < step.ending.length;
          let kind: BoxKind = 'empty';
          if (known) kind = position === step.bestEnd ? 'best' : position === step.i && !finished ? 'look' : 'idle';
          return (
            <span
              key={position}
              style={{ gridRow: 5, gridColumn: position + 2 }}
              className={cx(
                'mx-0.5 flex h-9 items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200',
                boxClass[kind],
              )}
            >
              {known ? show(step.ending[position]) : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function KadanePage() {
  const [text, setText] = useState(DEFAULT_VALUES);
  const parsed = useMemo(() => parseSigned(text, MAX_VALUES), [text]);
  const trace = useMemo(() => (parsed.values ? runKadane(parsed.values) : undefined), [parsed.values]);
  const steps = trace?.steps ?? NO_STEPS;
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => (trace && trace.steps.length > 0 ? kadaneTrace(trace) : undefined), [trace]);
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = trace?.values.length ?? 0;
  const span = current && (current.bestStart === current.bestEnd ? `${current.bestStart}` : `${current.bestStart} to ${current.bestEnd}`);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Arrays']}
        title="Kadane's algorithm"
        aka="maximum subarray sum"
        summary={KADANE_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n)' },
          { label: 'Best, average, worst', value: 'O(n) each, n = number of values' },
          { label: 'Extra memory', value: 'O(1)' },
          { label: 'Trying every run', value: 'O(n²)' },
          { label: 'Problem posed', value: '1977' },
        ]}
      />

      <Card title="Array">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Values"
            value={text}
            onChange={setText}
            className="flex-1 basis-72"
            help={`Up to ${MAX_VALUES} whole numbers from ${MIN_VALUE} to ${MAX_VALUE}, separated by commas. Mix in some negative ones.`}
          />
          <div className="min-w-0 basis-full xl:basis-auto">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try an input</span>
            <div className="flex flex-wrap gap-2 xl:min-h-10 xl:items-center">
              {PRESETS.map((preset) => (
                <PresetButton key={preset.label} onClick={() => setText(preset.make())}>
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">Looking at</Swatch>
            <Swatch className="bg-violet">Current run</Swatch>
            <Swatch className="bg-swap">Run just dropped</Swatch>
            <Swatch className="bg-done">Best run</Swatch>
            <Swatch className="bg-bar">Not in the run</Swatch>
          </Legend>
        }
      >
        {trace && steps.length > 0 ? (
          <div role="region" aria-label="Kadane's algorithm, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={kadaneSources} pseudocode={kadanePseudocode} line={current ? current.line : -1} />}>
              <RunBars values={trace.values} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : 'Press play, or step forward, to walk along the array once and watch the best run appear.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Current run sum" value={current ? show(current.current) : 'none'} />
                <Counter label="Best sum so far" value={current ? show(current.best) : 'none'} />
                <Counter label="Best run, positions" value={span ?? 'none'} />
                <Counter label="Values looked at" value={`${current ? current.i + 1 : 0} of ${n}`} />
                <Counter label="Runs to try the slow way" value={(n * (n + 1)) / 2} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the input above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A run is a stretch of neighbouring values. An array of n values has n × (n + 1) / 2 runs, too many to add up one by one when n is large.',
          'Walk along the array once. At every position, keep the largest sum of a run that ends exactly there. Call it current.',
          'To move one position right there are only two choices: extend the run so far with the new value, or drop it and start a new run at the new value.',
          'The rule is simple. If the run so far adds up to less than zero, it can only make things worse, so drop it. Otherwise it helps, so extend it.',
          'A negative value does not end a run by itself. The run survives a dip as long as its sum stays at zero or above.',
          'The answer is the largest value current ever had. Remember it as best, together with where that run started and ended.',
          'If every value is negative, the best run is the single largest value on its own.',
        ]}
      />
    </>
  );
}
