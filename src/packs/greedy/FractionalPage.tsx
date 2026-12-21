// The fractional knapsack page: the items as bars as long as their weight,
// sorted by value per weight, and the bag beside them filling up as a stack
// of blocks, the last one cut to fit. A second card shows the whole-items
// version, where the same greedy order can miss the best answer.

import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, Field, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, TextField, cx, inputClass } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import {
  MAX_CAPACITY,
  MAX_ITEMS,
  MAX_VALUE,
  MAX_WEIGHT,
  bestWhole,
  fractionalPseudocode,
  greedyWhole,
  nameItems,
  num,
  ratioText,
  runFractional,
  type FractionalStep,
  type FractionalTrace,
  type Item,
} from './fractional';
import { fractionalSources } from './fractionalCode';
import { parseNumbers, parseWhole } from './parse';
import { Board, Box, PresetRow, list } from './parts';
import { fractionalTrace } from './trace';

export const FRACTIONAL_SUMMARY =
  'Fill a bag with the most value when items can be cut: take them in order of value per unit of weight and cut the last one to fit. Greedy is best here, unlike the 0/1 version.';

export const PRESETS = [
  { label: 'Five items', weights: '10, 20, 30, 5, 15', values: '60, 100, 120, 40, 45', capacity: '45' },
  { label: 'Textbook: three items', weights: '10, 20, 30', values: '60, 100, 120', capacity: '50' },
  { label: 'Everything fits', weights: '4, 6, 3', values: '12, 18, 6', capacity: '20' },
  { label: 'Heavy but precious', weights: '1, 40, 8', values: '2, 120, 8', capacity: '30' },
  { label: 'Same value per weight', weights: '2, 4, 6', values: '6, 12, 18', capacity: '9' },
];

const NO_STEPS: FractionalStep[] = [];
const GLIDE = { duration: 0.45, ease: 'easeInOut' } as const;

const WIDTH = 920;
const ROW = 50;
const TOP = 30;
const NAME = 40;
const BAR_LEFT = 52;
const BAR_MAX = 360;
const BAG_X = 700;
const BAG_W = 170;
const BAG_H = 360;

/** The items as rows on the left and the bag as a column on the right. */
function Picture({ trace, step }: { trace: FractionalTrace; step: FractionalStep | undefined }) {
  const { items, capacity } = trace;
  const order = step?.order ?? items.map((_, i) => i);
  const taken = step?.taken ?? items.map(() => 0);
  const rated = step?.rated ?? 0;
  const unit = BAR_MAX / Math.max(...items.map((item) => item.weight));
  const height = Math.max(TOP + items.length * ROW + 10, BAG_H + TOP + 50);
  const bagTop = TOP + 14;
  const bagUnit = BAG_H / capacity;

  // The blocks in the bag, bottom up, in the order they went in.
  let filled = 0;
  const blocks = order
    .filter((i) => taken[i] > 0)
    .map((i) => {
      const block = { i, from: filled, amount: taken[i] };
      filled += taken[i];
      return block;
    });
  const label = `${items.length} items and a bag that holds ${capacity}. In the bag so far: ${blocks.length ? list(blocks.map((b) => `${b.amount === items[b.i].weight ? 'all of' : `${b.amount} of`} ${items[b.i].name}`)) : 'nothing'}.`;

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="block w-full min-w-[40rem]" role="img" aria-label={label}>
      <text x={BAR_LEFT} y={TOP - 10} fontFamily="var(--font-sans)" fontSize={14} fill="var(--muted)">
        Items, each bar as long as its weight
      </text>
      {items.map((item, i) => {
        const row = order.indexOf(i);
        const now = step?.current === i;
        const part = taken[i];
        const left = step?.finished && part < item.weight;
        return (
          <motion.g key={item.name} initial={false} animate={{ y: TOP + row * ROW }} transition={GLIDE}>
            <text x={NAME - 14} y={ROW / 2 - 2} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill="var(--ink)">
              {item.name}
            </text>
            <rect
              x={BAR_LEFT}
              y={6}
              width={item.weight * unit}
              height={ROW - 16}
              rx={4}
              fill={left ? 'var(--bar)' : 'var(--plain)'}
              fillOpacity={left ? 0.6 : 0.3}
              stroke={now ? 'var(--compare)' : left ? 'var(--line-strong)' : 'var(--plain)'}
              strokeWidth={now ? 4 : 1.5}
              style={{ transition: 'stroke 0.2s, fill 0.2s' }}
            />
            {part > 0 && (
              <rect x={BAR_LEFT} y={6} width={part * unit} height={ROW - 16} rx={4} fill="var(--done)" style={{ transition: 'width 0.3s' }} />
            )}
            <text x={BAR_LEFT + 8} y={ROW / 2 - 2} dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fontWeight={600} fill={part * unit >= 56 ? 'var(--on-signal)' : 'var(--ink)'}>
              {`w ${item.weight}`}
            </text>
            <text x={BAR_LEFT + item.weight * unit + 10} y={ROW / 2 - 2} dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fill="var(--ink-2)">
              {`v ${item.value}${i < rated ? `, ${ratioText(item)} per unit` : ''}`}
            </text>
          </motion.g>
        );
      })}

      {/* The bag: a box as tall as its capacity, filling from the bottom. */}
      <text x={BAG_X + BAG_W / 2} y={TOP - 10} textAnchor="middle" fontFamily="var(--font-sans)" fontSize={14} fill="var(--muted)">
        {`Bag, holds ${capacity}`}
      </text>
      <rect x={BAG_X} y={bagTop} width={BAG_W} height={BAG_H} rx={4} fill="var(--surface)" stroke="var(--line-strong)" strokeWidth={2} />
      {blocks.map((block) => {
        const item = items[block.i];
        const h = block.amount * bagUnit;
        const y = bagTop + BAG_H - (block.from + block.amount) * bagUnit;
        const cut = block.amount < item.weight;
        const now = step?.current === block.i;
        return (
          <g key={item.name}>
            <rect
              x={BAG_X + 4}
              y={y + 1}
              width={BAG_W - 8}
              height={Math.max(1, h - 2)}
              rx={3}
              fill="var(--done)"
              stroke={now ? 'var(--compare)' : 'var(--surface)'}
              strokeWidth={now ? 4 : 1}
              strokeDasharray={cut ? '6 4' : undefined}
            />
            {h >= 18 && (
              <text x={BAG_X + BAG_W / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fontWeight={700} fill="var(--on-signal)">
                {cut ? `${item.name}: ${block.amount}/${item.weight}` : `${item.name}: ${block.amount}`}
              </text>
            )}
          </g>
        );
      })}
      {step?.room !== undefined && step.room > 0 && (
        <text x={BAG_X + BAG_W / 2} y={bagTop + (step.room * bagUnit) / 2} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={14} fill="var(--muted)">
          {`room ${step.room}`}
        </text>
      )}
      {[0, capacity].map((t) => (
        <text key={t} x={BAG_X - 8} y={bagTop + BAG_H - t * bagUnit} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
          {t}
        </text>
      ))}
    </svg>
  );
}

const sum = (items: Item[], chosen: number[], key: 'weight' | 'value') => chosen.reduce((total, i) => total + items[i][key], 0);

function WholeBag({ items, chosen }: { items: Item[]; chosen: number[] }) {
  if (chosen.length === 0) return <p className="m-0 py-1 text-sm text-muted">Nothing fits.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {chosen.map((i) => (
        <Box key={i} tone="done" sub={`w${items[i].weight} v${items[i].value}`} wide>
          {items[i].name}
        </Box>
      ))}
    </div>
  );
}

export function FractionalPage() {
  const [weightsText, setWeightsText] = useState(PRESETS[0].weights);
  const [valuesText, setValuesText] = useState(PRESETS[0].values);
  const [capacityText, setCapacityText] = useState(PRESETS[0].capacity);

  const weights = useMemo(() => parseNumbers(weightsText, 'weights', { min: 1, max: MAX_WEIGHT, most: MAX_ITEMS }), [weightsText]);
  const values = useMemo(() => parseNumbers(valuesText, 'values', { min: 1, max: MAX_VALUE, most: MAX_ITEMS }), [valuesText]);
  const capacity = useMemo(() => parseWhole(capacityText, 'capacity', 1, MAX_CAPACITY), [capacityText]);
  const mismatch =
    weights.value && values.value && weights.value.length !== values.value.length
      ? `There are ${weights.value.length} weights but ${values.value.length} values. Give every item one of each.`
      : undefined;
  const error = weights.error ?? values.error ?? mismatch ?? capacity.error;
  const items = useMemo(() => (weights.value && values.value && !mismatch ? nameItems(weights.value, values.value) : undefined), [weights.value, values.value, mismatch]);
  const trace = useMemo(() => (items && capacity.value !== undefined ? runFractional(items, capacity.value) : undefined), [items, capacity.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? fractionalTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const inBag = current ? current.taken.reduce((total, w) => total + w, 0) : 0;
  const whole = trace ? greedyWhole(trace.items, trace.capacity) : [];
  const best = trace ? bestWhole(trace.items, trace.capacity) : [];
  const wholeValue = trace ? sum(trace.items, whole, 'value') : 0;
  const bestValue = trace ? sum(trace.items, best, 'value') : 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Greedy']}
        title="Fractional knapsack"
        aka="continuous knapsack"
        summary={FRACTIONAL_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n log n)' },
          { label: 'Greedy choice', value: 'value ÷ weight' },
          { label: 'Items cut', value: 'at most one' },
          { label: 'Whole items only', value: 'greedy can fail' },
          { label: 'Best = average = worst (n items)', value: 'O(n log n)' },
          { label: 'Extra space', value: 'O(n)' },
        ]}
      />

      <Card title="Items and bag">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField label="Weights" value={weightsText} onChange={setWeightsText} tone="plain" className="flex-1 basis-56" help={`One per item, 1 to ${MAX_WEIGHT}. Up to ${MAX_ITEMS} items, named A, B, C ...`} />
          <TextField label="Values" value={valuesText} onChange={setValuesText} tone="plain" className="flex-1 basis-56" help={`One per item, in the same order, 1 to ${MAX_VALUE}.`} />
          <Field label="Capacity of the bag" help={`1 to ${MAX_CAPACITY}.`} className="max-w-56">
            <input type="number" value={capacityText} onChange={(event) => setCapacityText(event.target.value)} className={cx(inputClass, 'w-28')} />
          </Field>
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setWeightsText(preset.weights);
              setValuesText(preset.values);
              setCapacityText(preset.capacity);
            }}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="border border-plain bg-plain-soft">Not taken yet</Swatch>
            <Swatch className="bg-compare">Deciding now</Swatch>
            <Swatch className="bg-done">In the bag</Swatch>
            <Swatch className="bg-bar">Left out</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Fractional knapsack, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={fractionalSources} pseudocode={fractionalPseudocode} line={current ? current.line : -1} />}>
              <Board caption="The green part of each bar is how much of that item is in the bag. In the bag, each block is as tall as the weight it holds; a dashed block is a cut item.">
                <Picture trace={trace} step={current} />
              </Board>
              <StepNote>{current ? current.note : 'Press play to rate each item by its value per unit of weight, then fill the bag from the best item down.'}</StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Weight in the bag" value={`${inBag} of ${trace.capacity}`} />
                <Counter label="Value in the bag" value={current ? num(current.value) : 0} />
                <Counter label="Room left" value={current?.room ?? trace.capacity} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the items above to see the steps.</p>
        )}
      </Card>

      {trace && (
        <Card title="When items cannot be cut" subtitle="The 0/1 knapsack: every item goes in whole or not at all.">
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Cutting allowed (this page)" hint={`value ${num(trace.value)}`}>
              <p className="m-0 py-1 text-sm text-muted">Greedy by value per weight, cutting the last item. Always the best.</p>
            </Panel>
            <Panel title="Greedy, whole items" hint={`value ${wholeValue}, weight ${sum(trace.items, whole, 'weight')}`}>
              <WholeBag items={trace.items} chosen={whole} />
            </Panel>
            <Panel title="Best whole items" hint={`value ${bestValue}, weight ${sum(trace.items, best, 'weight')}`}>
              <WholeBag items={trace.items} chosen={best} />
            </Panel>
          </div>
          <p className="m-0 mt-4 max-w-[72ch] text-base text-ink-2">
            {wholeValue < bestValue
              ? `With whole items, the same greedy order gets only ${wholeValue}: after taking ${list(whole.map((i) => trace.items[i].name))} it has room it cannot use. The best mix, ${list(best.map((i) => trace.items[i].name))}, is worth ${bestValue}. `
              : `Here greedy with whole items happens to find the best mix too (${bestValue}). Try "Textbook: three items" to see it fail. `}
            Finding the best whole-item mix needs a table of smaller answers: see the dynamic programming page{' '}
            <a href="#knapsack" className="font-semibold text-accent-ink underline">
              0/1 knapsack
            </a>
            . Cutting can only help, so the fractional value is always at least the whole-item best.
          </p>
        </Card>
      )}

      <HowItWorks
        steps={[
          'A bag holds a limited weight. Each item has a weight and a value, and any part of an item can be taken, like flour or gold dust.',
          "Work out each item's value per unit of weight: its value divided by its weight.",
          'Sort the items by that number, best first.',
          'Take the items in that order, each one whole, while it fits.',
          'When the next item does not fit, take just the part that fills the bag. Only this last item is ever cut.',
          'Why it works: every unit of room ends up holding the best value per weight still available, so no swap could raise the total.',
          'This fails when items cannot be cut: a full bag of whole items may need a worse item that fits the leftover room exactly.',
        ]}
      />
    </>
  );
}
