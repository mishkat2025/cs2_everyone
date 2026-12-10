// A dynamic array: an array that grows. Values are written into spare slots,
// and when there are none left a new array twice the size is made and every
// value is copied across. This file only works out the steps; the picture is
// drawn by ../dynamicArray.tsx.

import type { CellState, Op, Step } from '../../../structures/types';

export const START_CAPACITY = 2;
/** The page never needs more: 24 operations fit in 32 slots. */
export const MAX_CAPACITY = 32;

/** One slot of an array: a value and how to colour it, or undefined when nothing has been written there. */
export type Slot = { value: number; state: CellState } | undefined;

export interface ArrayState {
  /** The array in use, one entry per slot. Its length is the capacity. */
  slots: Slot[];
  /** How many slots hold values. Also the index the next append writes to. */
  size: number;
  /** The array being left behind, while a resize is going on. */
  old?: { slots: Slot[]; freed: boolean };
  /** How many appends have been done, and what each one cost: 1 write plus any copies. */
  costs: number[];
  /** Values copied from an old array to a new one, in total. */
  copies: number;
  /** The copies that were caused by an append (the rest were caused by an insert). */
  appendCopies: number;
  /** Values moved one slot right by insert, in total. */
  shifts: number;
  /** The dearest append of the whole run, so the cost chart keeps one height while it plays. */
  tallest: number;
}

export const emptyArray: ArrayState = {
  slots: Array(START_CAPACITY).fill(undefined),
  size: 0,
  costs: [],
  copies: 0,
  appendCopies: 0,
  shifts: 0,
  tallest: 0,
};

/** The average cost of an append so far: writes plus copies, shared out over the appends. */
export function amortisedCost(state: ArrayState): number | undefined {
  const appends = state.costs.length;
  return appends === 0 ? undefined : (appends + state.appendCopies) / appends;
}

type Marks = Record<number, CellState>;

export function runDynamicArray(ops: Op[]): Step<ArrayState>[] {
  const steps: Step<ArrayState>[] = [];
  let data: (number | undefined)[] = Array(START_CAPACITY).fill(undefined);
  let capacity = START_CAPACITY;
  let size = 0;
  let copies = 0;
  let appendCopies = 0;
  let shifts = 0;
  const costs: number[] = [];

  const paint = (values: (number | undefined)[], marks: Marks = {}): Slot[] =>
    values.map((value, i) => (value === undefined ? undefined : { value, state: marks[i] ?? 'idle' }));

  ops.forEach((op, index) => {
    const snap = (
      line: number,
      note: string,
      extra: {
        marks?: Marks;
        old?: { values: (number | undefined)[]; marks?: Marks; freed?: boolean };
        result?: string;
        error?: boolean;
      } = {},
    ) => {
      steps.push({
        op: index,
        line,
        note,
        result: extra.result,
        error: extra.error,
        state: {
          slots: paint(data, extra.marks),
          size,
          old: extra.old && { slots: paint(extra.old.values, extra.old.marks), freed: extra.old.freed ?? false },
          costs: [...costs],
          copies,
          appendCopies,
          shifts,
          tallest: 0,
        },
      });
    };

    /** Moves everything to an array twice the size. `check` is the line that found it full. Returns how many values were copied. */
    const grow = (check: number): number => {
      const before = data;
      const made = size;
      snap(check, `size = capacity = ${made}: every slot is used, so there is no room for another value. The array has to grow first.`);
      capacity *= 2;
      data = Array(capacity).fill(undefined);
      snap(5, `A new array with twice the room, ${capacity} slots, is set aside. For now the values are still in the old one.`, {
        old: { values: before },
      });
      for (let i = 0; i < made; i++) {
        data[i] = before[i];
        copies++;
        snap(6, `${before[i]} is copied from slot ${i} of the old array to slot ${i} of the new one. That is ${i + 1} of ${made}.`, {
          marks: { [i]: 'new' },
          old: { values: before, marks: { [i]: 'active' } },
        });
      }
      const oldMarks: Marks = {};
      for (let i = 0; i < made; i++) oldMarks[i] = 'removed';
      snap(7, `All ${made} values are across. "data" now names the new array, and the old one is thrown away.`, {
        old: { values: before, marks: oldMarks, freed: true },
      });
      return made;
    };

    const tooBig = () =>
      snap(1, `This page stops at ${MAX_CAPACITY} slots. A real dynamic array would double again and carry on.`, { error: true });

    if (op.name === 'append') {
      const x = op.value!;
      let made = 0;
      if (size === capacity) {
        if (capacity === MAX_CAPACITY) return tooBig();
        made = grow(1);
        appendCopies += made;
      }
      data[size] = x;
      size++;
      costs.push(1 + made);
      snap(
        2,
        made > 0
          ? `Now there is room. ${x} is written to slot ${size - 1} and size becomes ${size}. This append cost 1 write and ${made} ${made === 1 ? 'copy' : 'copies'}.`
          : `There is a spare slot, so nothing has to move. ${x} is written to slot ${size - 1} and size becomes ${size}. Cost: 1 write.`,
        { marks: { [size - 1]: 'new' } },
      );
    } else if (op.name === 'pop') {
      if (size === 0) {
        snap(9, 'The array is empty, so there is nothing to pop.', { error: true });
        return;
      }
      const x = data[size - 1]!;
      size--;
      // The slot keeps its value for this one step, drawn as removed.
      snap(10, `size drops to ${size}, so slot ${size} is no longer part of the array. Its value, ${x}, is returned. The capacity stays ${capacity}.`, {
        marks: { [size]: 'removed' },
        result: `pop returns ${x}`,
      });
      data[size] = undefined;
    } else if (op.name === 'get') {
      const i = op.value!;
      if (i >= size) {
        snap(13, size === 0 ? `Index ${i} is out of range: the array is empty.` : `Index ${i} is out of range: only indexes 0 to ${size - 1} hold values.`, {
          error: true,
        });
        return;
      }
      snap(14, `Slot ${i} is read directly: it holds ${data[i]}. No other slot is looked at, whatever the index.`, {
        marks: { [i]: 'found' },
        result: `get ${i} returns ${data[i]}`,
      });
    } else {
      // insert i x
      const i = op.value!;
      const x = op.value2!;
      if (i > size) {
        snap(16, `Index ${i} is out of range: a value can go in at index 0 to ${size}.`, { error: true });
        return;
      }
      if (size === capacity) {
        if (capacity === MAX_CAPACITY) return tooBig();
        grow(17);
      }
      const moved = size - i;
      if (moved === 0) {
        snap(
          18,
          size === 0
            ? 'The array is empty, so index 0 is where the first value goes. Nothing has to move.'
            : `Index ${i} is just past the last value, so nothing has to move. This is the same as an append.`,
        );
      }
      for (let j = size; j > i; j--) {
        data[j] = data[j - 1];
        shifts++;
        snap(18, `${data[j]} is copied one slot to the right, from slot ${j - 1} to slot ${j}, to make room.`, {
          marks: { [j]: 'new', [j - 1]: 'active' },
        });
      }
      data[i] = x;
      size++;
      snap(
        19,
        `${x} is written to slot ${i} and size becomes ${size}. ${moved === 0 ? 'No values' : moved === 1 ? '1 value' : `${moved} values`} had to move first.`,
        { marks: { [i]: 'new' }, result: `insert ${i} ${x}: ${moved} moved` },
      );
    }
  });

  const tallest = Math.max(0, ...costs);
  for (const step of steps) step.state.tallest = tallest;
  return steps;
}
