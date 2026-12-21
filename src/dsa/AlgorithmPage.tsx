// The page for one sorting or searching algorithm: the array to work on, the
// animated bars, a description of each step, and the code in five forms.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../components/PlayerControls';
import { StepLog } from '../components/StepLog';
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
  cx,
  inputClass,
} from '../components/ui';
import type { Trace } from '../engine/trace';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import { ArrayBars } from './ArrayBars';
import { CallStack } from './CallStack';
import { code } from './code';
import { CodePanel } from './CodePanel';
import { HeapTree } from './HeapTree';
import { SearchTree } from './SearchTree';
import { arrayTrace, initialStep } from './trace';
import type { Algorithm, ArrayStep, AuxCell, AuxRow } from './types';

const MAX_VALUES = 16;
const MAX_VALUE = 99;
const DEFAULT_VALUES = '34, 12, 78, 5, 56, 91, 23, 67, 45, 8';

const randomInt = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));
const randomValues = (count = 10) => Array.from({ length: count }, () => randomInt(1, MAX_VALUE));

/** Presets that only change the order of the values, which means nothing once they are sorted. */
const SORTED_ONLY_NOOP = ['Nearly sorted', 'Reversed'];

/** Ready-made inputs. Each one shows a different side of an algorithm. */
const PRESETS: { label: string; make: () => number[] }[] = [
  { label: 'Random', make: () => randomValues() },
  {
    label: 'Nearly sorted',
    make: () => {
      const values = randomValues().sort((x, y) => x - y);
      const i = randomInt(0, values.length - 2);
      [values[i], values[i + 1]] = [values[i + 1], values[i]];
      return values;
    },
  },
  { label: 'Reversed', make: () => randomValues().sort((x, y) => y - x) },
  { label: 'Few different values', make: () => Array.from({ length: 10 }, () => randomInt(1, 4) * 20) },
];

/** Reads "5, 3, 8" into numbers, or explains what is wrong with it. */
export function parseValues(text: string): { values?: number[]; error?: string } {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { error: 'Enter some numbers, separated by commas.' };
  if (parts.length > MAX_VALUES) return { error: `Use at most ${MAX_VALUES} numbers so every bar fits.` };
  const values = parts.map(Number);
  const bad = parts.find((_, i) => !Number.isInteger(values[i]) || values[i] < 1 || values[i] > MAX_VALUE);
  if (bad !== undefined) return { error: `"${bad}" is not a whole number from 1 to ${MAX_VALUE}.` };
  return { values };
}

export function AlgorithmPage({
  algorithm,
  makeTrace,
}: {
  algorithm: Algorithm;
  /** A pack's own adapter for the text version of the steps; the shared array adapter when left out. */
  makeTrace?: (values: number[], steps: ArrayStep[], target?: number) => Trace<unknown, unknown, unknown>;
}) {
  const [text, setText] = useState(algorithm.defaultValues ?? DEFAULT_VALUES);
  const [targetText, setTargetText] = useState(algorithm.defaultTarget ?? '56');
  const targetLabel = algorithm.targetLabel ?? 'Target';

  const parsed = useMemo(() => parseValues(text), [text]);
  const target = Number(targetText);
  const targetError =
    algorithm.needsTarget && (!Number.isInteger(target) || targetText.trim() === '')
      ? `${targetLabel} must be a whole number.`
      : undefined;
  const error = parsed.error ?? targetError;
  // A second number that is whole but does not suit these values, for example a window wider than the array.
  const targetProblem =
    algorithm.needsTarget && !error && parsed.values ? algorithm.checkTarget?.(target, parsed.values) : undefined;

  // Binary search only works on sorted input, so sort the values for it first.
  const values = useMemo(() => {
    if (!parsed.values) return undefined;
    return algorithm.needsSorted ? [...parsed.values].sort((x, y) => x - y) : parsed.values;
  }, [parsed.values, algorithm]);

  const steps = useMemo(
    () => (values && !targetError && !targetProblem ? algorithm.run(values, target) : []),
    [algorithm, values, target, targetError, targetProblem],
  );
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);

  // Before the first step, show the untouched input.
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const shown = current ?? initialStep(values ?? [], steps);
  // The same steps in the shared trace shape, for the text version of the steps.
  const trace = useMemo(
    () =>
      values && steps.length > 0
        ? (makeTrace ? makeTrace(values, steps, target) : arrayTrace(algorithm, values, steps, target))
        : undefined,
    [algorithm, values, steps, target, makeTrace],
  );
  const isSort = algorithm.sorts ?? algorithm.group === 'Sorting';
  const sources = algorithm.sources ?? code[algorithm.id];

  const stats = [
    { label: 'Best', value: algorithm.complexity.best },
    { label: 'Average', value: algorithm.complexity.average },
    { label: 'Worst', value: algorithm.complexity.worst },
    { label: 'Extra memory', value: algorithm.complexity.space },
    ...(algorithm.complexity.n === undefined ? [] : [{ label: 'n', value: algorithm.complexity.n }]),
    ...(algorithm.stable === undefined ? [] : [{ label: 'Stable', value: algorithm.stable ? 'Yes' : 'No' }]),
  ];

  return (
    <>
      <PageHeader tags={['Algorithms', algorithm.group]} title={algorithm.name} aka={algorithm.aka} summary={algorithm.summary} stats={stats} />

      <Card title={algorithm.needsTarget ? `Array and ${targetLabel.toLowerCase()}` : 'Array'}>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <label className="min-w-0 flex-1 basis-72">
            <span className="mb-1.5 block text-sm font-medium text-ink">Values</span>
            <input
              type="text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              className={cx(inputClass, 'w-full min-w-0')}
            />
            <span className="mt-1.5 block text-sm text-muted">
              Up to {MAX_VALUES} whole numbers from 1 to {MAX_VALUE}, separated by commas.
              {algorithm.needsSorted && ' They are sorted first, because this algorithm needs sorted input.'}
            </span>
          </label>
          {algorithm.needsTarget && (
            <label>
              <span className="mb-1.5 block text-sm font-medium text-ink">{targetLabel}</span>
              <input
                type="number"
                value={targetText}
                onChange={(event) => setTargetText(event.target.value)}
                className={cx(inputClass, 'w-24')}
              />
            </label>
          )}
          <div className="min-w-0 basis-full xl:basis-auto">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try an input</span>
            <div className="flex flex-wrap gap-2 xl:h-10 xl:items-center">
              {algorithm.presets?.map((preset) => (
                <PresetButton
                  key={preset.label}
                  onClick={() => {
                    setText(preset.values);
                    if (preset.target !== undefined) setTargetText(preset.target);
                  }}
                >
                  {preset.label}
                </PresetButton>
              ))}
              {/* On sorted input "Nearly sorted" and "Reversed" would give the same array as "Random". */}
              {PRESETS.filter((preset) => !algorithm.needsSorted || !SORTED_ONLY_NOOP.includes(preset.label)).map((preset) => (
                <PresetButton key={preset.label} onClick={() => setText(preset.make().join(', '))}>
                  {preset.label}
                </PresetButton>
              ))}
              {algorithm.needsTarget && !algorithm.targetLabel && values && values.length > 0 && (
                <PresetButton onClick={() => setTargetText(String(values[randomInt(0, values.length - 1)]))}>
                  Pick a target from the array
                </PresetButton>
              )}
            </div>
          </div>
        </div>
        {(error ?? targetProblem) && <ErrorNote>{error ?? targetProblem}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">Looking at</Swatch>
            {isSort && <Swatch className="bg-swap">Just moved</Swatch>}
            <Swatch className="bg-done">{algorithm.doneLabel ?? (isSort ? 'In final place' : 'Found')}</Swatch>
            {isSort && <Swatch className="bg-bar">Not sorted yet</Swatch>}
          </Legend>
        }
      >
        {values && steps.length > 0 ? (
          <div role="region" aria-label={`${algorithm.name}, step by step`} className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={sources} pseudocode={algorithm.pseudocode} line={current ? shown.line : -1} />}>
              <ArrayBars step={shown} max={Math.max(...values)} />
              {shown.aux?.map((row) => <AuxBoxes key={row.label} row={row} />)}
              {algorithm.showHeapTree && <HeapTree step={shown} />}
              {algorithm.showSearchTree && <SearchTree step={shown} />}
              <StepNote>{current ? current.note : 'Press play, or step forward, to watch the algorithm work.'}</StepNote>
              <CounterRow>
                <Counter label="Comparisons" value={shown.comparisons} />
                {isSort ? <Counter label="Swaps and moves" value={shown.moves} /> : <Counter label="Step" value={player.step} />}
                <Counter label="Values" value={values.length} />
              </CounterRow>
              {/* Last in the column: it grows and shrinks, and nothing below it has to move. */}
              {algorithm.showCallStack && <CallStack frames={shown.stack} />}
            </SimLayout>
            {trace && <StepLog trace={trace} player={player} />}
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the input above to see the steps.</p>
        )}
      </Card>

      <HowItWorks steps={algorithm.howItWorks} />
    </>
  );
}

// Written out in full so Tailwind can see the class names.
const auxClass: Record<NonNullable<AuxCell['state']>, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  active: 'border-compare bg-compare text-on-signal',
  done: 'border-done bg-done text-on-signal',
  dim: 'border-dashed border-line-strong text-muted',
};

/** An extra row of boxes under the bars: the counts of a counting sort, the buckets of a radix sort ... */
function AuxBoxes({ row }: { row: AuxRow }) {
  return (
    <div className="scroll-thin overflow-x-auto rounded-xl border border-line bg-sunken px-4 py-3">
      <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">{row.label}</h3>
      <div className="flex gap-1.5">
        {row.cells.map((cell, index) => (
          <div key={index} className="flex flex-col items-center gap-1">
            <span
              className={cx(
                'flex h-9 min-w-9 items-center justify-center rounded-md border px-1.5 font-mono text-sm font-semibold tabular-nums transition-colors duration-200',
                auxClass[cell.state ?? 'idle'],
              )}
            >
              {cell.value}
            </span>
            {cell.sub !== undefined && <span className="font-mono text-xs text-muted">{cell.sub}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
