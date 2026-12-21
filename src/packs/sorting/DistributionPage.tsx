// The page for counting, radix and bucket sort. The picture is a set of
// cards: each value sits in a slot of the array, in a bucket or in a slot of
// the output, and slides to its new place when a step moves it.

import { useMemo, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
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
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { parseValues, startOf, type BucketView, type CardView, type CountView, type DistStep, type DistributionSort, type Mark } from './distribution';
import { distributionTrace } from './trace';

export function DistributionPage({ sort }: { sort: DistributionSort }) {
  const [text, setText] = useState(sort.defaultValues);
  const [optionText, setOptionText] = useState(String(sort.option?.initial ?? 0));

  const parsed = useMemo(() => parseValues(text, sort.limits), [text, sort]);
  const option = Number(optionText);
  const optionError =
    sort.option && (!/^\d+$/.test(optionText.trim()) || option < sort.option.min || option > sort.option.max)
      ? `${sort.option.label} must be a whole number from ${sort.option.min} to ${sort.option.max}.`
      : undefined;
  const error = parsed.error ?? optionError;
  const values = error ? undefined : parsed.values;

  const steps = useMemo(() => (values ? sort.run(values, option) : []), [sort, values, option]);
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const shown = current ?? (steps.length > 0 ? startOf(steps[0]) : undefined);
  // The same steps in the shared trace shape, for the text version of the steps.
  const trace = useMemo(() => (values && steps.length > 0 ? distributionTrace(sort, values, steps, option) : undefined), [sort, values, steps, option]);
  // The buckets are drawn tall enough for the fullest moment of the whole run, so the picture never jumps.
  const deepest = useMemo(() => Math.max(0, ...steps.flatMap((step) => (step.buckets ?? []).map((bucket) => bucket.cards.length))), [steps]);

  const stats = [
    { label: 'Best', value: sort.complexity.best },
    { label: 'Average', value: sort.complexity.average },
    { label: 'Worst', value: sort.complexity.worst },
    { label: 'Extra memory', value: sort.complexity.space },
    ...(sort.complexity.n === undefined ? [] : [{ label: 'n', value: sort.complexity.n }]),
    { label: 'Stable', value: sort.stable ? 'Yes' : 'No' },
    ...(sort.where ? [{ label: 'Where', value: sort.where }] : []),
  ];
  const fact = values ? sort.fact(values, option) : undefined;

  return (
    <>
      <PageHeader tags={['Algorithms', sort.group]} title={sort.name} aka={sort.aka} summary={sort.summary} stats={stats} />

      <Card title="Array">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Field
            label="Values"
            help={`Up to ${sort.limits.count} whole numbers from 0 to ${sort.limits.max}, separated by commas.`}
            className="flex-1 basis-72"
          >
            <input
              type="text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              className={cx(inputClass, 'w-full min-w-0')}
            />
          </Field>
          {sort.option && (
            <Field label={sort.option.label} help={sort.option.help}>
              <input
                type="number"
                min={sort.option.min}
                max={sort.option.max}
                value={optionText}
                onChange={(event) => setOptionText(event.target.value)}
                className={cx(inputClass, 'w-24')}
              />
            </Field>
          )}
          <div className="min-w-0 basis-full xl:basis-auto">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try an input</span>
            <div className="flex flex-wrap gap-2 xl:min-h-10 xl:items-center">
              {sort.presets.map((preset) => (
                <PresetButton key={preset.label} onClick={() => setText(preset.make().join(', '))}>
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
            {sort.legend.map((entry) => (
              <Swatch key={entry.label} className={entry.className}>
                {entry.label}
              </Swatch>
            ))}
          </Legend>
        }
      >
        {values && shown ? (
          <div role="region" aria-label={`${sort.name}, step by step`} className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={sort.sources} pseudocode={sort.pseudocode} line={current ? current.line : -1} />}>
              <Picture step={shown} sort={sort} deepest={deepest} />
              <StepNote>{current ? current.note : 'Press play, or step forward, to watch every value find its place.'}</StepNote>
              {trace && <StepLog trace={trace} player={player} />}
              <CounterRow>
                <Counter label="Comparisons" value={shown.comparisons} />
                <Counter label="Values moved" value={shown.moves} />
                <Counter label="Values" value={values.length} />
                {fact && <Counter label={fact.label} value={fact.value} />}
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the input above to see the steps.</p>
        )}
      </Card>

      <HowItWorks steps={sort.howItWorks} />
    </>
  );
}

// Written out in full so Tailwind can see the class names.
const boxClass: Record<Mark, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  look: 'border-compare bg-compare text-on-signal',
  moved: 'border-swap bg-swap text-on-signal',
  done: 'border-done bg-done text-on-signal',
};
const barClass: Record<Mark, string> = {
  idle: 'bg-bar',
  look: 'bg-compare',
  moved: 'bg-swap',
  done: 'bg-done',
};
/** What a colour means, in a word, for readers who cannot tell the colours apart. */
const markWord: Record<Mark, string> = { idle: '', look: ', being looked at', moved: ', just moved', done: ', in its final place' };

/** How a picture is sized: three-digit cards need wider boxes. */
interface Sizing {
  /** The sort's id. Card layout ids start with it, so cards never fly over from another sort's page. */
  scope: string;
  wide: boolean;
  /** Radix sort: the digit being read, and how many digits every card is padded to. */
  place?: number;
  digits?: number;
}

/** Everything the sort is holding at this step: the array, then whatever else it uses. */
function Picture({ step, sort, deepest }: { step: DistStep; sort: DistributionSort; deepest: number }) {
  const sizing: Sizing = { scope: sort.id, wide: step.digits !== undefined && step.digits > 2, place: step.place, digits: step.digits };
  const away = step.array.some((card) => !card);

  return (
    // layoutScroll lets the cards slide to the right place even when this box has been scrolled sideways.
    // The box is also a container, so the hints below can be exactly as wide as the visible part of it.
    <motion.div layoutScroll className="stage-grid scroll-thin @container overflow-x-auto rounded-xl border border-line">
      {/* One scrolling box for the whole picture, so a card is never clipped on its way from one row to another. */}
      <div className="flex w-full min-w-max flex-col gap-6 px-4 py-5 sm:px-5" role="group" aria-label={`${sort.name}: the array and its helpers at this step`}>
        <Row
          title="Array a"
          hint="A faint number is a value whose card has moved on. The array still holds it until something is written over it."
          showHint={away}
        >
          <Slots cards={step.array} ghosts={step.values} pointers={step.pointers} sizing={sizing} />
        </Row>

        {step.counts && (
          <Row title={step.counts.title} hint="The number under each cell is the value it counts.">
            <Counts view={step.counts} />
          </Row>
        )}

        {step.output && (
          <Row title="Output array out">
            <Slots cards={step.output} pointers={step.outputPointers ?? {}} sizing={sizing} />
          </Row>
        )}

        {step.buckets && (
          <Row
            title={step.digits === undefined ? 'Buckets, one for each range of values' : 'Buckets, one for each digit'}
            hint="The front of a bucket is at the top. New values join at the bottom."
          >
            <div className="flex items-start gap-2">
              {step.buckets.map((bucket) => (
                <Bucket key={bucket.label} bucket={bucket} sizing={sizing} rows={Math.max(3, deepest)} />
              ))}
            </div>
          </Row>
        )}
      </div>
    </motion.div>
  );
}

function Row({ title, hint, showHint = true, children }: { title: string; hint?: string; showHint?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="m-0 mb-2.5 text-sm font-semibold text-ink-2">{title}</h3>
      {children}
      {/*
        The hint is as wide as the visible part of the picture (100cqw less the padding), so a long hint
        wraps instead of making the picture scroll. A hidden hint keeps its space, so nothing below jumps.
      */}
      <p
        className={cx(
          'm-0 mt-2 min-h-5 w-[calc(100cqw-2rem)] max-w-[72ch] text-sm text-muted sm:w-[calc(100cqw-2.5rem)]',
          !showHint && 'invisible',
        )}
      >
        {hint}
      </p>
    </div>
  );
}

/** One value on a card. The layoutId makes it slide from wherever it was drawn in the step before. */
function CardBox({ card, sizing }: { card: CardView; sizing: Sizing }) {
  return (
    <motion.div
      layoutId={`${sizing.scope}-card-${card.id}`}
      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
      className={cx(
        'flex h-11 items-center justify-center rounded-lg border font-mono text-base font-semibold tabular-nums transition-colors duration-200',
        sizing.wide ? 'w-16' : 'w-12',
        boxClass[card.mark],
      )}
    >
      {sizing.digits === undefined ? card.value : <Digits value={card.value} sizing={sizing} />}
      {card.tag && <span className="ml-0.5 text-xs font-medium">{card.tag}</span>}
      <span className="sr-only">{markWord[card.mark]}</span>
    </motion.div>
  );
}

/** A value padded with zeros to the same length as the largest, with the digit being read underlined. */
function Digits({ value, sizing }: { value: number; sizing: Sizing }) {
  const digits = sizing.digits ?? 1;
  const text = String(value).padStart(digits, '0');
  const padding = digits - String(value).length;
  // Place 1 is the last character, place 10 the one before it ...
  const reading = sizing.place === undefined ? -1 : digits - 1 - Math.round(Math.log10(sizing.place));
  return (
    <span>
      {[...text].map((digit, index) => (
        <span
          key={index}
          className={cx(
            index === reading && 'font-extrabold underline decoration-2 underline-offset-4',
            // Zeros that are only padding are drawn faint: they are not part of the number.
            index < padding && index !== reading && 'opacity-45',
          )}
        >
          {digit}
        </span>
      ))}
    </span>
  );
}

/** A row of numbered slots, each holding a card or standing empty. */
function Slots({
  cards,
  ghosts,
  pointers,
  sizing,
}: {
  cards: (CardView | undefined)[];
  /** What to write faintly in a slot whose card is away. */
  ghosts?: number[];
  pointers: Record<string, number>;
  sizing: Sizing;
}) {
  // Group the pointer names by position: { 3: ['i'] }
  const labels: Record<number, string[]> = {};
  for (const [name, position] of Object.entries(pointers)) (labels[position] ??= []).push(name);

  return (
    <div className="flex gap-1.5">
      {cards.map((card, position) => (
        // A fixed width: a long label such as count[12] hangs over the edges instead of widening
        // this slot, which would push the slots beside it along every time the label moves.
        <div key={position} className={cx('flex flex-col items-center gap-1', sizing.wide ? 'w-16' : 'w-12')}>
          <div className={cx('relative h-11', sizing.wide ? 'w-16' : 'w-12')}>
            <span className="absolute inset-0 flex items-center justify-center rounded-lg border border-dashed border-line-strong font-mono text-sm text-muted tabular-nums">
              {card || !ghosts ? '' : ghosts[position]}
            </span>
            {card && (
              <div className="absolute inset-0">
                <CardBox key={card.id} card={card} sizing={sizing} />
              </div>
            )}
          </div>
          <span className="font-mono text-xs text-muted tabular-nums">{position}</span>
          <span className="flex min-h-5 flex-col items-center gap-0.5">
            {(labels[position] ?? []).map((name) => (
              <Tag key={name}>{name}</Tag>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

/** The count array: a number in a box, with a bar above it so the totals can be seen as a staircase. */
function Counts({ view }: { view: CountView }) {
  return (
    <div className="flex gap-1.5">
      {view.cells.map((cell, value) => {
        const mark = view.blank ? 'idle' : cell.mark;
        const height = view.blank ? 0 : (cell.value / Math.max(1, view.scale)) * 100;
        return (
          <div key={value} className="flex w-12 flex-col items-center gap-1">
            <div className="flex h-16 w-full items-end border-b border-line-strong px-1">
              <div className={cx('w-full rounded-t-sm transition-[height,background-color] duration-200', barClass[mark])} style={{ height: `${height}%` }} />
            </div>
            <span
              className={cx(
                'flex h-9 w-full items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200',
                view.blank ? 'border-dashed border-line-strong text-muted' : boxClass[mark],
              )}
            >
              {view.blank ? '' : cell.value}
            </span>
            <span className="font-mono text-xs text-muted tabular-nums">{value}</span>
          </div>
        );
      })}
    </div>
  );
}

/** One bucket: a column of cards, front at the top, with its name and range underneath. */
function Bucket({ bucket, sizing, rows }: { bucket: BucketView; sizing: Sizing; rows: number }) {
  return (
    <div className={cx('flex flex-1 flex-col items-center gap-1', sizing.wide ? 'min-w-[4.75rem]' : 'min-w-[4.25rem]', 'max-w-36')}>
      <div
        className={cx(
          'flex w-full flex-col items-center gap-1.5 rounded-lg border px-1 py-1.5 transition-colors duration-200',
          bucket.mark === 'look' ? 'border-compare bg-compare/15' : 'border-line-strong bg-surface',
        )}
        // Each card is 44px with 6px between cards, plus 12px of padding and 2px of border: 50 per card + 8.
        // Sized for the fullest bucket of the run, so a bucket never grows while the steps play.
        style={{ minHeight: rows * 50 + 8 }}
      >
        {bucket.cards.map((card) => (
          <CardBox key={card.id} card={card} sizing={sizing} />
        ))}
      </div>
      <span className="font-mono text-sm font-semibold whitespace-nowrap text-ink">{bucket.label}</span>
      {bucket.range && <span className="font-mono text-xs whitespace-nowrap text-muted">{bucket.range}</span>}
    </div>
  );
}
