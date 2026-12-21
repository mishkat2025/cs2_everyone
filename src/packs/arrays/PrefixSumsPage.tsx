// The page for prefix sums. The prefix table is drawn half a cell to the
// left of the array, so prefix[i] sits on the boundary before a[i]: it is
// the sum of everything to the left of that boundary. Tapes under the two
// rows show the stretch each number stands for.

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
  Panel,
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
import { MAX_VALUE, MIN_VALUE, parseRanges, parseSigned, show, type Range } from './parse';
import { prefixPseudocode, prefixSources, runPrefixSums, type PrefixAnswer, type PrefixStep, type PrefixTrace } from './prefixSums';
import { prefixTrace } from './trace';

const MAX_VALUES = 12;
const MAX_QUESTIONS = 4;
const DEFAULT_VALUES = '5, 2, 8, 3, 9, 4, 7, 1, 6, 3';
const DEFAULT_RANGES = '2-5, 0-9, 6-6';

export const PREFIX_SUMMARY =
  'Add up the array once into a table of running totals. After that, the sum of any stretch of the array is a single subtraction, however long the stretch is.';

// One empty list for every render, so the player is not reset while the input is wrong.
const NO_STEPS: PrefixStep[] = [];

const randomInt = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

/** Ten random values and three random ranges inside them. */
function randomInput() {
  const values = Array.from({ length: 10 }, () => randomInt(1, 20));
  const ranges = Array.from({ length: 3 }, () => {
    const low = randomInt(0, 8);
    return `${low}-${randomInt(low, 9)}`;
  });
  return { values: values.join(', '), ranges: ranges.join(', ') };
}

/** Ready-made inputs. Each one shows a different side of the idea. */
const PRESETS: { label: string; make: () => { values: string; ranges: string } }[] = [
  { label: 'Three questions', make: () => ({ values: DEFAULT_VALUES, ranges: DEFAULT_RANGES }) },
  { label: 'With negative numbers', make: () => ({ values: '4, -2, 7, -5, 3, 6, -1, 2', ranges: '1-4, 3-3, 0-7' }) },
  { label: 'Ranges that start at 0', make: () => ({ values: '3, 1, 4, 1, 5, 9, 2, 6', ranges: '0-2, 0-5, 0-7' }) },
  { label: 'Overlapping ranges', make: () => ({ values: '10, 20, 30, 40, 50, 60', ranges: '1-3, 2-4, 3-5, 1-5' }) },
  { label: 'Random', make: randomInput },
];

type CellKind = 'input' | 'table' | 'look' | 'removed' | 'answer' | 'empty';

// Written out in full so Tailwind can see the class names.
const cellClass: Record<CellKind, string> = {
  input: 'border-plain bg-plain-soft text-ink',
  table: 'border-cipher bg-cipher-soft text-ink',
  look: 'border-compare bg-compare text-on-signal',
  removed: 'border-dashed border-swap bg-danger-soft text-ink-2',
  answer: 'border-done bg-done text-on-signal',
  empty: 'border-dashed border-line-strong text-muted',
};

type TapeKind = 'look' | 'removed' | 'answer';

const tapeClass: Record<TapeKind, string> = {
  look: 'bg-compare',
  removed: 'bg-swap',
  answer: 'bg-done',
};

/*
  The grid has one column of row labels and then 2n + 2 half-columns.
  An array cell is two half-columns wide and so is a prefix cell, but the
  prefix row starts half a cell earlier.
*/
const arrayColumns = (from: number, to: number) => `${2 * from + 3} / ${2 * to + 5}`;
const prefixColumns = (index: number) => `${2 * index + 2} / ${2 * index + 4}`;

function RowLabel({ row, children }: { row: number; children: string }) {
  return (
    <span style={{ gridRow: row, gridColumn: 1 }} className="flex items-center pr-3 text-sm whitespace-nowrap text-muted">
      {children}
    </span>
  );
}

/** A stripe under the array from one position to another, with the sum of that stretch written on it. */
function Tape({ row, from, to, kind, value, title }: { row: number; from: number; to: number; kind: TapeKind; value: number; title: string }) {
  return (
    <div
      title={title}
      style={{ gridRow: row, gridColumn: arrayColumns(from, to) }}
      className={cx(
        'mx-0.5 flex h-7 items-center justify-center overflow-hidden rounded-sm font-mono text-xs font-semibold text-on-signal tabular-nums',
        tapeClass[kind],
      )}
    >
      {show(value)}
    </div>
  );
}

/** How one array cell is coloured in this step. */
function arrayKind(step: PrefixStep | undefined, question: PrefixAnswer | undefined, position: number): CellKind {
  if (!step) return 'input';
  if (step.phase === 'build') return step.writing === position + 1 ? 'look' : 'input';
  if (!question) return 'input';
  const inRange = position >= question.low && position <= question.high;
  if (step.stage === 'answer') return inRange ? 'answer' : position < question.low ? 'removed' : 'input';
  return inRange ? 'look' : 'input';
}

/** How one cell of the prefix table is coloured in this step. */
function prefixKind(step: PrefixStep | undefined, question: PrefixAnswer | undefined, index: number): CellKind {
  if (!step || index >= step.filled) return 'empty';
  if (step.phase === 'build') return step.writing === index ? 'look' : 'table';
  if (!question || step.stage === 'ask') return 'table';
  if (index === question.upper) return 'look';
  if (index === question.lower && step.stage === 'answer') return 'removed';
  return 'table';
}

const boxBase =
  'mx-0.5 flex h-10 items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200';

/** The picture: the array, the prefix table half a cell to its left, and the tapes that explain the subtraction. */
function PrefixBoard({ trace, step }: { trace: PrefixTrace; step?: PrefixStep }) {
  const { values, prefix } = trace;
  const n = values.length;
  const question = step?.query === undefined ? undefined : trace.answers[step.query];
  const asking = step?.phase === 'query' && question !== undefined;
  const answered = asking && step.stage === 'answer';

  let summary = `An array of ${n} values above an empty prefix table of ${n + 1} cells.`;
  if (step?.phase === 'build') summary = `An array of ${n} values. ${step.filled} of the ${n + 1} prefix cells are filled in.`;
  if (asking) {
    summary = `The array and its full prefix table. The question is the sum of positions ${question.low} to ${question.high}${
      answered ? `, and the answer is ${show(question.sum)}` : ''
    }.`;
  }

  return (
    <div className="scroll-thin stage-grid overflow-x-auto rounded-xl border border-line px-4 py-5" role="img" aria-label={summary}>
      {/* min-w-max: on a narrow screen the grid keeps its columns and the box scrolls, instead of squashing them. */}
      <div
        className="mx-auto grid w-full min-w-max items-stretch gap-y-1.5"
        style={{ gridTemplateColumns: `max-content repeat(${2 * n + 2}, minmax(1.5rem, 1fr))`, maxWidth: `${(2 * n + 2) * 2.75 + 9}rem` }}
      >
        {/* Row 1: a bracket over the stretch the question asks about. */}
        <span style={{ gridRow: 1, gridColumn: 1 }} className="h-9" />
        {asking && (
          <div style={{ gridRow: 1, gridColumn: arrayColumns(question.low, question.high) }} className="mx-0.5 flex flex-col items-center justify-end gap-1">
            <Tag>{answered ? `= ${show(question.sum)}` : 'sum?'}</Tag>
            <span className={cx('h-2 w-full rounded-t-sm border-x-2 border-t-2', answered ? 'border-done' : 'border-compare')} />
          </div>
        )}

        {/* Rows 2 and 3: the array and its positions. */}
        <RowLabel row={2}>Array a</RowLabel>
        {values.map((value, position) => (
          <span
            key={position}
            style={{ gridRow: 2, gridColumn: arrayColumns(position, position) }}
            className={cx(boxBase, cellClass[arrayKind(step, question, position)])}
          >
            {show(value)}
          </span>
        ))}
        <RowLabel row={3}>Position</RowLabel>
        {values.map((_, position) => (
          <span
            key={position}
            style={{ gridRow: 3, gridColumn: arrayColumns(position, position) }}
            className="flex min-h-12 flex-col items-center gap-0.5 font-mono text-xs text-muted tabular-nums"
          >
            {position}
            {/* A question about one position gets one tag, so the row keeps its height. */}
            {asking && position === question.low && <Tag>{question.low === question.high ? 'low = high' : 'low'}</Tag>}
            {asking && position === question.high && question.low !== question.high && <Tag>high</Tag>}
          </span>
        ))}

        {/* Rows 4 and 5: the prefix table, shifted half a cell left so each cell sits on a boundary. */}
        <RowLabel row={4}>Prefix sums</RowLabel>
        {prefix.map((value, index) => {
          const kind = prefixKind(step, question, index);
          return (
            <span key={index} style={{ gridRow: 4, gridColumn: prefixColumns(index) }} className={cx(boxBase, cellClass[kind])}>
              {kind === 'empty' ? '' : show(value)}
            </span>
          );
        })}
        <RowLabel row={5}>Index</RowLabel>
        {prefix.map((_, index) => (
          <span
            key={index}
            style={{ gridRow: 5, gridColumn: prefixColumns(index) }}
            className="flex min-h-12 flex-col items-center gap-0.5 font-mono text-xs text-muted tabular-nums"
          >
            {index}
            {asking && step.stage !== 'ask' && index === question.upper && <Tag>high+1</Tag>}
            {answered && index === question.lower && <Tag>low</Tag>}
          </span>
        ))}

        {/* Row 6: the stretch that the prefix cell in use adds up. */}
        <RowLabel row={6}>Sum from the start</RowLabel>
        <span style={{ gridRow: 6, gridColumn: 2 }} className="h-7" />
        {step?.phase === 'build' && step.writing !== undefined && step.writing > 0 && (
          <Tape
            row={6}
            from={0}
            to={step.writing - 1}
            kind="look"
            value={prefix[step.writing]}
            title={`prefix[${step.writing}] is the sum of positions 0 to ${step.writing - 1}`}
          />
        )}
        {asking && step.stage !== 'ask' && (
          <Tape
            row={6}
            from={0}
            to={question.high}
            kind="look"
            value={prefix[question.upper]}
            title={`prefix[${question.upper}] is the sum of positions 0 to ${question.high}`}
          />
        )}

        {/* Row 7: the same stretch split into the part taken away and the part that is the answer. */}
        <RowLabel row={7}>Taken away, kept</RowLabel>
        <span style={{ gridRow: 7, gridColumn: 2 }} className="h-7" />
        {answered && question.low > 0 && (
          <Tape
            row={7}
            from={0}
            to={question.low - 1}
            kind="removed"
            value={prefix[question.lower]}
            title={`prefix[${question.lower}] is the sum of positions 0 to ${question.low - 1}, the part taken away`}
          />
        )}
        {answered && (
          <Tape
            row={7}
            from={question.low}
            to={question.high}
            kind="answer"
            value={question.sum}
            title={`The answer: the sum of positions ${question.low} to ${question.high}`}
          />
        )}
      </div>
    </div>
  );
}

type QuestionState = 'waiting' | 'now' | 'done';

const questionClass: Record<QuestionState, string> = {
  waiting: 'border-line-strong bg-raised text-ink-2',
  now: 'border-compare bg-accent-soft text-ink',
  done: 'border-done bg-key-soft text-ink',
};

const questionWord: Record<QuestionState, string> = { waiting: 'Waiting', now: 'Now', done: 'Answered' };

/** The questions as a list: each one shows its subtraction once it has been answered. */
function Questions({ trace, step }: { trace: PrefixTrace; step?: PrefixStep }) {
  const answered = step?.answered ?? 0;
  return (
    <Panel title="Questions" hint={`${answered} of ${trace.answers.length} answered`}>
      {/* One question per line: an answered one is a long sum, and it wraps rather than scrolling. */}
      <ul className="m-0 grid list-none gap-2 p-0">
        {trace.answers.map((question, index) => {
          const state: QuestionState = index < answered ? 'done' : step?.query === index ? 'now' : 'waiting';
          return (
            <li
              key={index}
              className={cx(
                'flex items-baseline gap-3 rounded-md border px-3 py-2 transition-colors duration-200',
                questionClass[state],
              )}
            >
              <span className="w-20 shrink-0 text-sm text-ink-2">{questionWord[state]}</span>
              <span className="min-w-0 font-mono text-sm tabular-nums">
                sum({question.low} to {question.high}) ={' '}
                {state === 'done'
                  ? `prefix[${question.upper}] − prefix[${question.lower}] = ${show(trace.prefix[question.upper])} − ${
                      trace.prefix[question.lower] < 0 ? `(${show(trace.prefix[question.lower])})` : show(trace.prefix[question.lower])
                    } = ${show(question.sum)}`
                  : '?'}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function PrefixSumsPage() {
  const [text, setText] = useState(DEFAULT_VALUES);
  const [rangeText, setRangeText] = useState(DEFAULT_RANGES);

  const parsed = useMemo(() => parseSigned(text, MAX_VALUES), [text]);
  const ranges = useMemo(
    (): { ranges?: Range[]; error?: string } => (parsed.values ? parseRanges(rangeText, parsed.values.length, MAX_QUESTIONS) : {}),
    [rangeText, parsed.values],
  );
  const trace = useMemo(
    () => (parsed.values && ranges.ranges ? runPrefixSums(parsed.values, ranges.ranges) : undefined),
    [parsed.values, ranges.ranges],
  );
  const steps = trace?.steps ?? NO_STEPS;
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => (trace && trace.steps.length > 0 ? prefixTrace(trace) : undefined), [trace]);
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = trace?.values.length ?? 0;
  const answered = current?.answered ?? 0;
  // What the answered questions would have cost by adding the values one by one.
  const slowAdditions = (trace?.answers ?? []).slice(0, answered).reduce((total, question) => total + question.high - question.low, 0);
  const error = parsed.error ?? ranges.error;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Arrays']}
        title="Prefix sums"
        aka="running totals, cumulative sums"
        summary={PREFIX_SUMMARY}
        stats={[
          { label: 'Build the table', value: 'O(n)' },
          { label: 'Each question', value: 'O(1)' },
          { label: 'Best, average, worst', value: 'The same in every case, n = number of values' },
          { label: 'Extra memory', value: 'O(n)' },
          { label: 'Change one value', value: 'O(n)' },
        ]}
      />

      <Card title="Array and questions">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Values"
            tone="plain"
            value={text}
            onChange={setText}
            className="flex-1 basis-72"
            help={`Up to ${MAX_VALUES} whole numbers from ${MIN_VALUE} to ${MAX_VALUE}, separated by commas.`}
          />
          <TextField
            label="Range questions"
            value={rangeText}
            onChange={setRangeText}
            className="flex-1 basis-56"
            help={`Up to ${MAX_QUESTIONS} ranges written low-high, separated by commas. Positions start at 0 and both ends are included.`}
          />
          <div className="min-w-0 basis-full">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try an input</span>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <PresetButton
                  key={preset.label}
                  onClick={() => {
                    const next = preset.make();
                    setText(next.values);
                    setRangeText(next.ranges);
                  }}
                >
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Array value</Swatch>
            <Swatch className="bg-cipher">Prefix sum</Swatch>
            <Swatch className="bg-compare">In use now</Swatch>
            <Swatch className="bg-swap">Taken away</Swatch>
            <Swatch className="bg-done">Answer</Swatch>
          </Legend>
        }
      >
        {trace && steps.length > 0 ? (
          <div role="region" aria-label="Prefix sums, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={prefixSources} pseudocode={prefixPseudocode} line={current ? current.line : -1} />}>
              <PrefixBoard trace={trace} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : 'Press play, or step forward, to fill in the table of running totals and then answer the questions from it.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <Questions trace={trace} step={current} />
              <CounterRow>
                <Counter label="Table cells filled" value={`${current?.filled ?? 0} of ${n + 1}`} />
                <Counter label="Subtractions used" value={answered} />
                <Counter label="Additions the slow way" value={slowAdditions} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the input above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'prefix[i] is the sum of the first i values of the array. prefix[0] is 0, the sum of no values.',
          'Each cell is the cell before it plus one more value from the array, so the whole table is built in one pass with n additions.',
          'The table is drawn half a cell to the left of the array on purpose. Every prefix cell sits on a boundary and holds the sum of everything to the left of that boundary.',
          'The sum of positions low to high is everything up to high, minus everything before low.',
          'Both amounts are already in the table, as prefix[high + 1] and prefix[low]. One subtraction gives the answer.',
          'Without the table a question about a long range costs up to n additions. With it, a million questions cost a million subtractions.',
          'The catch: change one value of the array and every prefix cell after it is out of date. For arrays that keep changing there are cleverer tables, such as the Fenwick tree, that handle a change and a question in about log n steps each.',
        ]}
      />
    </>
  );
}
