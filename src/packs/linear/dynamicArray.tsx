// The dynamic array page: the picture of the array (and of the old array
// while it grows), the cost of every append as a bar, and the structure's
// description. The steps come from logic/dynamicArray.ts.

import { Counter, CounterRow, cx } from '../../components/ui';
import { Stage, Tag, ValueBox } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/dynamicArray';
import { amortisedCost, emptyArray, runDynamicArray, type ArrayState, type Slot } from './logic/dynamicArray';

/**
 * The columns of an array's grid, by capacity (always 2, 4, 8, 16 or 32). A
 * long array wraps onto more rows: 4 slots to a row on a phone, 8 beside the
 * code, 16 on a board at least 50rem wide. The old and the new array follow
 * the same rule, so slot i of the old one always sits under slot i of the new.
 * Written out in full so Tailwind can see the class names.
 */
const columnsClass: Record<number, string> = {
  2: 'grid-cols-[repeat(2,2.75rem)]',
  4: 'grid-cols-[repeat(4,2.75rem)]',
  8: 'grid-cols-[repeat(4,2.75rem)] @min-[26rem]:grid-cols-[repeat(8,2.75rem)]',
  16: 'grid-cols-[repeat(4,2.75rem)] @min-[26rem]:grid-cols-[repeat(8,2.75rem)] @min-[50rem]:grid-cols-[repeat(16,2.75rem)]',
  32: 'grid-cols-[repeat(4,2.75rem)] @min-[26rem]:grid-cols-[repeat(8,2.75rem)] @min-[50rem]:grid-cols-[repeat(16,2.75rem)]',
};

/** A small arrow pointing up, from an old slot to the new slot above it. */
function UpArrow() {
  return (
    <svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 16V3M2.5 7.5L7 3l4.5 4.5" />
    </svg>
  );
}

function ArrayRow({ label, slots, size, copyFrom }: { label: string; slots: Slot[]; size?: number; copyFrom?: boolean }) {
  return (
    <div>
      <p className="m-0 mb-2 text-sm text-ink-2">{label}</p>
      <div className={cx('grid gap-x-1.5 gap-y-2', columnsClass[slots.length] ?? columnsClass[32])}>
        {slots.map((slot, index) => (
          <div key={index} className="flex flex-col items-center gap-1">
            {/* In the old array, the value being copied gets an arrow to the slot above it. */}
            {copyFrom && <span className="flex h-5 items-center">{slot?.state === 'active' && <UpArrow />}</span>}
            <ValueBox value={slot?.value} state={slot?.state} className="w-full" />
            <span className="font-mono text-xs text-muted tabular-nums">{index}</span>
            {size !== undefined && <span className="flex h-5 items-center">{index === size && <Tag>size</Tag>}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** One bar per append: its height is what that append cost. */
function CostBars({ costs, average, runTallest }: { costs: number[]; average: number | undefined; runTallest: number }) {
  const UNIT = 6; // pixels per unit of cost
  // Tall enough for the dearest append of the whole run, so the chart does not grow while it plays.
  const tallest = Math.max(5, runTallest, ...costs);
  return (
    <div>
      <p className="m-0 mb-2 text-sm text-ink-2">
        Cost of each append: 1 for the write, plus 1 for every value copied.
        {average !== undefined && ` The line is the average so far, ${average.toFixed(2)}.`}
      </p>
      <div className="scroll-thin overflow-x-auto">
        <div className="relative flex w-max min-w-full items-end gap-1 border-b border-line-strong" style={{ height: tallest * UNIT + 22 }}>
          {costs.length === 0 && <span className="pb-1 text-sm text-muted">No appends yet.</span>}
          {costs.map((cost, index) => (
            <div key={index} className="flex w-6 flex-col items-center">
              <span className="font-mono text-xs text-ink-2 tabular-nums">{cost}</span>
              <span
                className={cx('w-full rounded-t-sm transition-colors duration-200', index === costs.length - 1 ? 'bg-compare' : 'bg-bar')}
                style={{ height: cost * UNIT }}
              />
            </div>
          ))}
          {average !== undefined && (
            <span aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-ink-2" style={{ bottom: average * UNIT }} />
          )}
        </div>
      </div>
    </div>
  );
}

function DynamicArrayView({ state }: { state: ArrayState }) {
  const capacity = state.slots.length;
  const average = amortisedCost(state);
  return (
    <Stage caption="The array keeps spare slots at the end, so most appends only write one value.">
      <div className="flex flex-col gap-6">
        {/* A container, so the rows of slots can be as long as the board is wide (the @min classes above). */}
        <div className="@container scroll-thin overflow-x-auto pb-1">
          <div className="mx-auto flex w-max flex-col gap-4">
            <ArrayRow
              label={state.old ? `New array: ${capacity} slots` : `data: ${capacity} slots, ${state.size} in use`}
              slots={state.slots}
              size={state.size}
            />
            {/* The old array only exists while the values are being moved. Its place is kept so the page does not jump. */}
            <div className="min-h-28">
              {state.old ? (
                <ArrayRow
                  label={state.old.freed ? `Old array: ${state.old.slots.length} slots, thrown away` : `Old array: ${state.old.slots.length} slots, full`}
                  slots={state.old.slots}
                  copyFrom
                />
              ) : (
                <p className="m-0 max-w-[44ch] text-sm text-muted">When the array is full, the old array is shown here while its values are copied to a bigger one.</p>
              )}
            </div>
          </div>
        </div>

        <CostBars costs={state.costs} average={average} runTallest={state.tallest} />

        <CounterRow>
          <Counter label="Size" value={state.size} />
          <Counter label="Capacity" value={capacity} />
          <Counter label="Values copied by resizes" value={state.copies} />
          <Counter label="Values shifted by inserts" value={state.shifts} />
          <Counter label="Average cost of an append" value={average === undefined ? '0' : average.toFixed(2)} />
        </CounterRow>
      </div>
    </Stage>
  );
}

export const dynamicArray = defineStructure<ArrayState>({
  id: 'dynamic-array',
  name: 'Dynamic array',
  aka: 'growable array, resizable array, array list, vector',
  summary:
    'An array that grows: it keeps spare room at the end, and when that runs out it copies everything into a bigger array. Python lists, Java\'s ArrayList and C++ vectors work like this.',
  stats: [
    { label: 'Get', value: 'O(1)' },
    { label: 'Append', value: 'O(1) on average' },
    { label: 'Append, worst case', value: 'O(n)' },
    { label: 'Insert', value: 'O(n)' },
    { label: 'Growth', value: '× 2' },
  ],
  howItWorks: [
    'A plain array has a fixed number of slots. A dynamic array keeps two numbers: "capacity" is how many slots it has, and "size" is how many of them hold values.',
    'Append writes the value into the slot at index size and adds 1 to size. While there is a spare slot, that is all it does.',
    'When size reaches capacity the array is full. A new array with twice the capacity is made, every value is copied across one at a time, and the old array is thrown away.',
    'A resize is slow, but doubling makes resizes rare: after one, the array has as many free slots as it has values. The cost of the copies, shared out over all the appends, is never more than 2 extra steps each. This average is called the amortised cost.',
    'Get reads slot i directly, because every slot is the same size and sits at a known place. That is what a linked list cannot do.',
    'Insert in the middle has to move every later value one slot to the right first, so it takes longer the nearer the front it is.',
    'Pop only lowers size; the capacity stays. Real libraries pick their own growth factor: GCC\'s C++ vector doubles, Java\'s ArrayList grows by half and Python\'s list by about an eighth. Any fixed factor above 1 keeps the average cost of an append constant.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'append', takesValue: true },
    { name: 'pop', takesValue: false },
    { name: 'get', takesValue: true, min: 0, max: 31 },
    { name: 'insert', takesValue: true, kind: 'pair', min: 0, max: 99 },
  ],
  defaultOps: 'append 7, append 3, append 9, append 4, append 8, get 2, insert 1 5, pop, append 6, append 2',
  presets: [
    { label: 'Grow, read, insert', ops: 'append 7, append 3, append 9, append 4, append 8, get 2, insert 1 5, pop, append 6, append 2' },
    {
      label: 'Seventeen appends',
      ops: Array.from({ length: 17 }, (_, i) => `append ${i + 1}`).join(', '),
    },
    { label: 'Insert at the front', ops: 'append 10, append 20, append 30, append 40, insert 0 5, insert 0 1, get 0' },
    { label: 'Out of range', ops: 'append 4, append 6, get 2, insert 5 9, pop, pop, pop' },
  ],
  empty: emptyArray,
  run: runDynamicArray,
  View: DynamicArrayView,
});
