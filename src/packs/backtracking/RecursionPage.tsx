// The recursion page: factorial and the sum of a list. Every call of the run
// is drawn as a step of a staircase, one level deeper each time, showing what
// it is waiting for and, on the way back up, what it returned. The call stack
// beside it shows the same calls as frames piled on top of each other.

import { useMemo, useState, type CSSProperties } from 'react';
import { Card, Counter, CounterRow, ErrorNote, Field, HowItWorks, PageHeader, Segmented, StepNote, Swatch, TextField, cx, inputClass } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CallStack } from '../../dsa/CallStack';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { parseNumbers, parseWhole } from './parse';
import { Board, PresetRow, StepCard } from './parts';
import { MAX_FACTORIAL, MAX_SUM_ITEMS, recursionPseudocode, runRecursion, type RecursionMode, type RecursionStep, type RecursionTrace } from './recursion';
import { recursionSources } from './recursionCode';
import { recursionTrace } from './trace';

export const RECURSION_SUMMARY =
  'A function that calls itself on a smaller problem, until it reaches one it can answer at once. Watch the calls pile up on the stack, then return one by one.';

const MODES: { id: RecursionMode; label: string }[] = [
  { id: 'factorial', label: 'Factorial' },
  { id: 'sum', label: 'Sum of a list' },
];

const PRESETS: { label: string; mode: RecursionMode; n?: string; list?: string }[] = [
  { label: '5! = 120', mode: 'factorial', n: '5' },
  { label: 'Sum of 3, 1, 4, 1, 5', mode: 'sum', list: '3, 1, 4, 1, 5' },
  { label: '1!: the base case at once', mode: 'factorial', n: '1' },
  { label: 'Sum of an empty list', mode: 'sum', list: '' },
  { label: 'Sum with negatives', mode: 'sum', list: '10, -4, 7, -2' },
  { label: '10!: ten calls deep', mode: 'factorial', n: '10' },
];

const NO_STEPS: RecursionStep[] = [];

type RowState = 'ghost' | 'running' | 'waiting' | 'returned';

// Written out in full so Tailwind can see the class names.
const rowClass: Record<RowState, string> = {
  ghost: 'border-dashed border-line-strong text-muted',
  running: 'border-compare bg-surface text-ink',
  waiting: 'border-line-strong bg-raised text-ink',
  returned: 'border-done bg-key-soft text-ink',
};
const rowWord: Record<RowState, string> = {
  ghost: 'not called yet',
  running: 'running',
  waiting: 'waiting',
  returned: 'returned',
};

/** Every call of the run, one level deeper per row: what it waits for, then what it returned. */
function Staircase({ trace, step }: { trace: RecursionTrace; step?: RecursionStep }) {
  const depth = step?.depth ?? 0;
  const returned = step?.returned ?? trace.rows.map(() => null);
  const state = (k: number): RowState => {
    if (returned[k] !== null) return 'returned';
    if (k < depth - 1) return 'waiting';
    if (k === depth - 1) return 'running';
    return 'ghost';
  };

  return (
    <ol className="m-0 flex min-w-[16rem] list-none flex-col gap-2 p-0" aria-label="The calls of the run, one level deeper on each line">
      {trace.rows.map((row, k) => {
        const s = state(k);
        const value = returned[k];
        const below = returned[k + 1];
        const work = s === 'returned' ? (row.base ? row.waitsFor : `${row.combine(below ?? 0)} = ${value}`) : row.waitsFor;
        return (
          <li
            key={row.name}
            // One step of indent per level: narrower on a phone so ten levels still fit.
            className="ml-[calc(var(--level)*0.75rem)] sm:ml-[calc(var(--level)*1.25rem)]"
            style={{ '--level': Math.min(k, 10) } as CSSProperties}
          >
            <div className={cx('flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border-2 px-3 py-2 transition-colors duration-200', rowClass[s])}>
              <span className="font-mono text-base font-semibold">{row.name}</span>
              <span className={cx('min-w-0 flex-1 font-mono text-base', s === 'ghost' ? 'text-muted' : 'text-ink-2')}>{work}</span>
              {s === 'returned' ? <Tag>returns {value}</Tag> : <span className="text-sm text-muted">{rowWord[s]}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The list being added up, with the cell the running call looks at and the cells already added. */
function ListStrip({ trace, step }: { trace: RecursionTrace; step?: RecursionStep }) {
  const depth = step?.depth ?? 0;
  const returned = step?.returned ?? [];
  if (trace.list.length === 0) return <p className="m-0 mb-4 font-mono text-base text-ink-2">a = [ ] (empty)</p>;
  return (
    <div className="mb-5 flex flex-wrap items-end gap-1.5" role="img" aria-label={`The list a: ${trace.list.join(', ')}`}>
      <span className="mr-2 self-center font-mono text-base text-ink-2">a =</span>
      {trace.list.map((value, i) => {
        const added = returned[i] !== null && returned[i] !== undefined;
        const looking = !added && i === depth - 1;
        return (
          <span key={i} className="flex flex-col items-center gap-1">
            <span
              className={cx(
                'flex h-11 min-w-12 items-center justify-center rounded-md border-2 px-1.5 font-mono text-lg font-semibold tabular-nums transition-colors duration-200',
                added ? 'border-done bg-done text-on-signal' : looking ? 'border-compare bg-compare text-on-signal' : 'border-line-strong bg-raised text-ink',
              )}
            >
              {value}
            </span>
            <span className="font-mono text-xs text-muted">{i}</span>
          </span>
        );
      })}
    </div>
  );
}

export function RecursionPage() {
  const [mode, setMode] = useState<RecursionMode>('factorial');
  const [nText, setNText] = useState('5');
  const [listText, setListText] = useState('3, 1, 4, 1, 5');

  const parsedN = useMemo(() => parseWhole(nText, 'n', 0, MAX_FACTORIAL), [nText]);
  const parsedList = useMemo(() => parseNumbers(listText, 'numbers', { min: -99, max: 999, most: MAX_SUM_ITEMS, least: 0 }), [listText]);
  const error = mode === 'factorial' ? parsedN.error : parsedList.error;
  const trace = useMemo(() => {
    if (mode === 'factorial') return parsedN.value === undefined ? undefined : runRecursion('factorial', parsedN.value);
    return parsedList.value === undefined ? undefined : runRecursion('sum', 0, parsedList.value);
  }, [mode, parsedN.value, parsedList.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  const log = useMemo(() => (trace ? recursionTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const finished = steps.length > 0 && player.step === steps.length;
  const deepest = trace ? Math.max(0, ...steps.slice(0, player.step).map((s) => s.depth)) : 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Recursion and backtracking']}
        title="Recursion and the call stack"
        summary={RECURSION_SUMMARY}
        stats={[
          { label: 'factorial(n)', value: 'n calls deep' },
          { label: 'Time', value: 'O(n)' },
          { label: 'Stack space', value: 'O(n)' },
          { label: "Python's default limit", value: '1,000 calls' },
          { label: 'Best, average, worst', value: 'all O(n): n is the number, or the length of the list' },
        ]}
      />

      <Card title="What to work out">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Function</span>
            <Segmented label="Function" options={MODES} current={mode} onChange={setMode} />
          </div>
          {mode === 'factorial' ? (
            <Field label="n" tone="plain" help={`A whole number from 0 to ${MAX_FACTORIAL}. factorial(n) is 1 × 2 × ... × n.`} className="max-w-80">
              <input type="number" min={0} max={MAX_FACTORIAL} value={nText} onChange={(event) => setNText(event.target.value)} className={cx(inputClass, 'w-28')} />
            </Field>
          ) : (
            <TextField
              label="List of numbers"
              value={listText}
              onChange={setListText}
              tone="plain"
              help={`Up to ${MAX_SUM_ITEMS} whole numbers from −99 to 999, separated by commas. It may be empty.`}
              className="w-full max-w-md"
              maxLength={60}
            />
          )}
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setMode(preset.mode);
              if (preset.n !== undefined) setNText(preset.n);
              if (preset.list !== undefined) setListText(preset.list);
            }}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <StepCard
        ready={!!trace}
        player={player}
        region="Recursion and the call stack, step by step"
        legend={
          <>
            <Swatch className="border-2 border-compare">Running now</Swatch>
            <Swatch className="border border-line-strong bg-raised">Waiting for the call below</Swatch>
            <Swatch className="bg-done">Returned</Swatch>
            <Swatch className="border border-dashed border-line-strong">Not called yet</Swatch>
          </>
        }
        code={<CodePanel sources={recursionSources[mode]} pseudocode={recursionPseudocode[mode]} line={current ? current.line : -1} />}
      >
        {trace && (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
            <Board caption="Each line is one call, a level deeper than the one above it. On the way down every call waits; on the way back up each one uses the answer from the line below.">
              {trace.mode === 'sum' && <ListStrip trace={trace} step={current} />}
              <Staircase trace={trace} step={current} />
            </Board>
            <CallStack frames={current ? trace.rows.slice(0, current.depth).map((row) => row.name) : []} />
          </div>
        )}

        <StepNote>
          {current
            ? current.note
            : trace
              ? `Press play to call ${trace.rows[0].name}. Each call that is not the base case makes a smaller call and waits for it.`
              : ''}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}

        <CounterRow>
          <Counter label="Calls made" value={current?.calls ?? 0} />
          <Counter label="On the stack now" value={current?.depth ?? 0} />
          <Counter label="Deepest so far" value={deepest} />
          <Counter label="Answer" value={finished && trace ? trace.answer : '?'} />
        </CounterRow>
      </StepCard>

      <HowItWorks
        steps={[
          'A recursive function solves a problem by calling itself on a smaller version of it: factorial(5) is 5 × factorial(4), and the sum of a list is its first number plus the sum of the rest.',
          'Every recursive function needs a base case: a problem so small it can be answered without another call, such as factorial(1) = 1 or the sum of nothing = 0.',
          'Each call gets its own frame on the call stack, a pile of notes holding its own n or i. A call that is waiting keeps its frame while the call above it runs.',
          'On the way down nothing is worked out yet: the calls only pile up. The base case is the turning point.',
          'On the way back up, each call takes the answer of the call it made, finishes its own sum or product, and returns. Its frame comes off the stack.',
          'Without a base case the calls never stop, and the stack runs out of room. Python stops at 1,000 calls with a RecursionError; other languages crash with a stack overflow.',
        ]}
      />
    </>
  );
}
