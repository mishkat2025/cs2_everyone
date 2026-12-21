// The 0/1 knapsack page: items with weights and values, a bag with a weight
// limit, and the table of best values filled row by row. Each cell shows
// whether it took its item, and the walk back up reads out the bag.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, Field, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, TextField, cx, inputClass } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { DpTable, type HeadMark } from './DpTable';
import {
  MAX_CAPACITY,
  MAX_ITEMS,
  MAX_ITEM_VALUE,
  MAX_WEIGHT,
  greedyByRatio,
  knapsackPseudocode,
  list,
  nameItems,
  runKnapsack,
  type Item,
  type KnapsackStep,
} from './knapsack';
import { knapsackSources } from './knapsackCode';
import { parseNumbers, parseWhole } from './parse';
import { Board, Box, PresetRow, TableLegend } from './parts';
import { knapsackTrace } from './trace';

export const KNAPSACK_SUMMARY =
  'Choose items to fill a bag that holds a limited weight, so their total value is as large as possible. Each item goes in whole or not at all.';

const PRESETS = [
  { label: 'Textbook: four items', weights: '1, 3, 4, 5', values: '1, 4, 5, 7', capacity: '7' },
  { label: 'Greedy by value per weight is wrong', weights: '1, 2, 3', values: '6, 10, 12', capacity: '5' },
  { label: 'Six items', weights: '3, 4, 5, 2, 6, 1', values: '30, 50, 60, 15, 70, 8', capacity: '10' },
  { label: 'Everything fits', weights: '2, 3, 1', values: '3, 4, 2', capacity: '8' },
  { label: 'Nothing fits', weights: '9, 10', values: '50, 60', capacity: '5' },
];

const NO_STEPS: KnapsackStep[] = [];

const totals = (items: Item[], chosen: number[]) => ({
  weight: chosen.reduce((sum, k) => sum + items[k].weight, 0),
  value: chosen.reduce((sum, k) => sum + items[k].value, 0),
});

/** A row of item boxes: the items in a bag, with their weight and value under each. */
function Bag({ items, chosen, empty }: { items: Item[]; chosen: number[]; empty: string }) {
  if (chosen.length === 0) return <p className="m-0 py-1 text-sm text-muted">{empty}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {chosen.map((k) => (
        <Box key={k} tone="done" sub={`w${items[k].weight} v${items[k].value}`} wide>
          {items[k].name}
        </Box>
      ))}
    </div>
  );
}

export function KnapsackPage() {
  const [weightsText, setWeightsText] = useState(PRESETS[0].weights);
  const [valuesText, setValuesText] = useState(PRESETS[0].values);
  const [capacityText, setCapacityText] = useState(PRESETS[0].capacity);

  const weights = useMemo(() => parseNumbers(weightsText, 'weights', { min: 1, max: MAX_WEIGHT, most: MAX_ITEMS }), [weightsText]);
  const values = useMemo(() => parseNumbers(valuesText, 'values', { min: 1, max: MAX_ITEM_VALUE, most: MAX_ITEMS }), [valuesText]);
  const capacity = useMemo(() => parseWhole(capacityText, 'capacity', 1, MAX_CAPACITY), [capacityText]);
  const mismatch =
    weights.value && values.value && weights.value.length !== values.value.length
      ? `There are ${weights.value.length} weights but ${values.value.length} values. Give every item one of each.`
      : undefined;
  const error = weights.error ?? values.error ?? mismatch ?? capacity.error;

  const items = useMemo(() => (weights.value && values.value && !mismatch ? nameItems(weights.value, values.value) : undefined), [weights.value, values.value, mismatch]);
  const trace = useMemo(() => (items && capacity.value !== undefined ? runKnapsack(items, capacity.value) : undefined), [items, capacity.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  // The text version of the same steps the player plays.
  const log = useMemo(() => (trace ? knapsackTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const walking = current !== undefined && current.line >= 6;
  const cellCount = trace ? trace.items.length * (trace.capacity + 1) : 0;

  const rowMarks: (HeadMark | undefined)[] = trace
    ? Array.from({ length: trace.items.length + 1 }, (_, i) => (i === current?.row ? 'current' : current?.chosen.includes(i - 1) ? 'done' : undefined))
    : [];
  const greedy = trace ? greedyByRatio(trace.items, trace.capacity) : [];
  const greedyTotals = trace ? totals(trace.items, greedy) : { weight: 0, value: 0 };
  const tableTotals = trace ? totals(trace.items, trace.chosen) : { weight: 0, value: 0 };
  const inBag = trace && current ? totals(trace.items, current.chosen) : { weight: 0, value: 0 };
  // The table's answer in the comparison stays hidden until the run reaches it.
  const finished = steps.length > 0 && player.step === steps.length;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Dynamic programming']}
        title="0/1 knapsack"
        aka="knapsack problem"
        summary={KNAPSACK_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n × W)' },
          { label: 'Best, average, worst', value: 'all O(n × W)' },
          { label: 'n, W', value: 'items, capacity' },
          { label: 'Table', value: '(n+1) × (W+1)' },
          { label: 'Trying every choice', value: 'O(2ⁿ)' },
          { label: 'Each item', value: 'take or skip' },
        ]}
      />

      <Card title="Items and bag">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Weights"
            value={weightsText}
            onChange={setWeightsText}
            tone="plain"
            className="flex-1 basis-56"
            help={`One per item, 1 to ${MAX_WEIGHT}. Up to ${MAX_ITEMS} items, named A, B, C ...`}
          />
          <TextField label="Values" value={valuesText} onChange={setValuesText} tone="plain" className="flex-1 basis-56" help={`One per item, in the same order, 1 to ${MAX_ITEM_VALUE}.`} />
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
            <TableLegend />
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="0/1 knapsack, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={knapsackSources} pseudocode={knapsackPseudocode} line={current ? current.line : -1} />}>
              <Board caption="Row i allows only the first i items; column c is the weight the bag can hold. Each cell is the best total value possible. A small up arrow means the row's item was skipped and the value copied from above; take means the item was taken, on top of the best for the weight left over.">
                <DpTable
                  label={`The knapsack table: ${trace.items.length + 1} rows by ${trace.capacity + 1} columns. ${current ? current.note : 'Nothing filled yet.'}`}
                  headWidth={2}
                  rowHeads={[{ text: 'none' }, ...trace.items.map((item) => ({ text: item.name, sub: `w${item.weight} v${item.value}` }))]}
                  colHeads={Array.from({ length: trace.capacity + 1 }, (_, c) => ({ text: String(c) }))}
                  values={(current?.table ?? trace.table.map((row) => row.map(() => null))).map((row) => row.map((v) => (v === null ? null : String(v))))}
                  current={current?.current}
                  reads={current?.reads}
                  path={current?.path}
                  links={current?.links}
                  notes={trace.took.map((row) => row.map((took) => (took ? 'take' : undefined)))}
                  dirs={trace.took.map((row, i) => row.map((took) => (i === 0 || took ? undefined : ['up' as const])))}
                  rowMarks={rowMarks}
                />
              </Board>

              <StepNote>{current ? current.note : 'Press play to fill the table row by row: first with item A alone, then A and B, and so on.'}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Cells worked out" value={`${Math.max(0, Math.min(player.step - 1, cellCount))} of ${cellCount}`} />
                <Counter label="Best value" value={walking ? trace.best : '?'} />
                <Counter label="Weight in the bag" value={walking ? `${inBag.weight} of ${trace.capacity}` : '?'} />
              </CounterRow>

              <Panel title="In the bag" hint={walking ? `value ${inBag.value}` : undefined}>
                {walking ? (
                  <Bag items={trace.items} chosen={current.chosen} empty={player.step === steps.length ? 'Nothing: no item fits.' : 'Nothing yet.'} />
                ) : (
                  <p className="m-0 py-1 text-sm text-muted">The walk back starts once the table is full.</p>
                )}
              </Panel>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the items above to see the steps.</p>
        )}
      </Card>

      {trace && (
        <Card title="A greedy shortcut, for comparison" subtitle="Take the items with the most value per unit of weight first, while they fit.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Greedy by value per weight" hint={`value ${greedyTotals.value}, weight ${greedyTotals.weight}`}>
              <Bag items={trace.items} chosen={greedy} empty="Nothing fits." />
            </Panel>
            <Panel title="The table" hint={finished ? `value ${tableTotals.value}, weight ${tableTotals.weight}` : undefined}>
              {finished ? (
                <Bag items={trace.items} chosen={trace.chosen} empty="Nothing fits." />
              ) : (
                <p className="m-0 py-1 text-sm text-muted">Play the steps above to the end to see what the table finds.</p>
              )}
            </Panel>
          </div>
          <p className="m-0 mt-4 max-w-[72ch] text-base text-ink-2">
            {!finished
              ? `The shortcut gets a value of ${greedyTotals.value}. Is that the best? The table will tell.`
              : greedyTotals.value === tableTotals.value
              ? `Here the shortcut happens to find the best value too (${tableTotals.value}). It is not always so lucky: try the preset "Greedy by value per weight is wrong".`
              : `The shortcut gets only ${greedyTotals.value}: it fills the bag with ${list(greedy.map((k) => trace.items[k].name))} and leaves no room for a better mix. The table finds ${tableTotals.value}, because it weighs up every capacity before deciding.`}
          </p>
        </Card>
      )}

      <HowItWorks
        steps={[
          'Trying every choice of items means 2 × 2 × 2 ... possibilities, one doubling for each item. The table avoids that by building on smaller answers.',
          'Cell (i, c) is the best value using only the first i items in a bag that holds c. Row 0, with no items, is all zeros.',
          'For each item there are two choices. Skip it, and the best is the cell straight above. Take it, and the best is its value plus the cell above for the weight that is left, c minus its weight.',
          'The cell keeps the larger of the two. If the item is heavier than c, only skipping is possible.',
          'The bottom-right cell is the best value for all the items and the whole bag.',
          'To find the items, walk back up: where a cell differs from the one above, its item was taken, so jump left by its weight. Where they are equal, the item was skipped.',
        ]}
      />
    </>
  );
}
