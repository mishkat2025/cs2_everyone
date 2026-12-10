// A deque (double-ended queue) kept in a fixed-size array used as a circle.
// `front` is the index of the first value and `back` the index just after the
// last one, the way Java's ArrayDeque keeps them. Both can move either way and
// wrap round the ends of the array. This file works out the steps; the
// picture is drawn by ../deque.tsx.

import type { Cell, CellState, Op, Step } from '../../../structures/types';

export const DEQUE_CAPACITY = 8;

export interface DequeState {
  /** One entry per array slot. Empty slots are undefined. */
  slots: (Cell | undefined)[];
  /** Index of the first value. */
  front: number;
  /** Index just after the last value: where pushBack writes next. */
  back: number;
  size: number;
  /** The index sum the step worked out, for example "front ← (0 − 1 + 8) mod 8 = 7". */
  calc?: string;
  /** A pointer that has just moved, and the slot it came from. */
  moved?: { pointer: 'front' | 'back'; from: number; wrapped: boolean };
}

export const emptyDeque: DequeState = {
  slots: Array(DEQUE_CAPACITY).fill(undefined),
  front: 0,
  back: 0,
  size: 0,
};

/** The values from front to back: the deque as its user sees it. */
export function dequeValues(state: DequeState): Cell[] {
  const out: Cell[] = [];
  for (let i = 0; i < state.size; i++) {
    const cell = state.slots[(state.front + i) % DEQUE_CAPACITY];
    if (cell) out.push(cell);
  }
  return out;
}

export function runDeque(ops: Op[]): Step<DequeState>[] {
  const steps: Step<DequeState>[] = [];
  const C = DEQUE_CAPACITY;
  const data: ({ id: number; value: number } | undefined)[] = Array(C).fill(undefined);
  let front = 0;
  let back = 0;
  let size = 0;
  let nextId = 0;

  ops.forEach((op, index) => {
    const snap = (
      line: number,
      note: string,
      extra: {
        marks?: Record<number, CellState>;
        calc?: string;
        moved?: DequeState['moved'];
        ghost?: { slot: number; id: number; value: number };
        result?: string;
        error?: boolean;
      } = {},
    ) => {
      const slots = data.map((cell): Cell | undefined => cell && { ...cell, state: extra.marks?.[cell.id] ?? 'idle' });
      if (extra.ghost) slots[extra.ghost.slot] = { id: extra.ghost.id, value: extra.ghost.value, state: 'removed' };
      steps.push({
        op: index,
        line,
        note,
        result: extra.result,
        error: extra.error,
        state: { slots, front, back, size, calc: extra.calc, moved: extra.moved },
      });
    };

    if (op.name === 'pushFront' || op.name === 'pushBack') {
      const x = op.value!;
      const atFront = op.name === 'pushFront';
      if (size === C) {
        snap(atFront ? 1 : 5, `All ${C} slots are in use, so ${x} cannot go in. The deque is full.`, { error: true });
        return;
      }
      const cell = { id: nextId++, value: x };
      if (atFront) {
        // The front moves back one slot first, then the value goes there.
        const from = front;
        front = (front - 1 + C) % C;
        const why =
          size === 0
            ? 'The deque is empty, but pushFront still moves front back one slot before it writes.'
            : 'The new value goes before the first one, so front moves back one slot.';
        snap(
          2,
          from === 0
            ? `${why} front − 1 would be −1, off the start of the array, so it wraps round to slot ${front}.`
            : `${why} It goes from slot ${from} to slot ${front}.`,
          { calc: `front ← (${from} − 1 + ${C}) mod ${C} = ${front}`, moved: { pointer: 'front', from, wrapped: from === 0 } },
        );
        data[front] = cell;
        size++;
        snap(3, `${x} is stored at slot ${front}. It is now the first value, and size is ${size}.`, { marks: { [cell.id]: 'new' } });
      } else {
        // The value goes in the free slot at back, then back moves on.
        data[back] = cell;
        size++;
        const where = size === 1 ? 'where back points, as the deque was empty' : 'the free slot just after the last value';
        snap(6, `${x} is stored at slot ${back}, ${where}. size is now ${size}.`, {
          marks: { [cell.id]: 'new' },
        });
        const from = back;
        back = (back + 1) % C;
        snap(
          7,
          back === 0
            ? `back moves on from slot ${from}. That was the last slot, so it wraps round to slot 0.`
            : `back moves on to slot ${back}, ready for the next value at this end.`,
          { calc: `back ← (${from} + 1) mod ${C} = ${back}`, moved: { pointer: 'back', from, wrapped: back === 0 } },
        );
      }
    } else {
      const atFront = op.name === 'popFront';
      if (size === 0) {
        snap(atFront ? 9 : 14, 'The deque is empty, so there is nothing to take out.', { error: true });
        return;
      }
      if (atFront) {
        const cell = data[front]!;
        snap(10, `The first value is at front, slot ${front}: it is ${cell.value}.`, { marks: { [cell.id]: 'active' } });
        const from = front;
        data[front] = undefined;
        front = (front + 1) % C;
        size--;
        snap(
          11,
          front === 0
            ? `front moves on from slot ${from} and wraps round to slot 0. ${cell.value} has left the deque, and size is ${size}.`
            : `front moves on to slot ${front}. ${cell.value} has left the deque, and size is ${size}.`,
          {
            calc: `front ← (${from} + 1) mod ${C} = ${front}`,
            moved: { pointer: 'front', from, wrapped: front === 0 },
            ghost: { slot: from, ...cell },
            result: `popFront returns ${cell.value}`,
          },
        );
      } else {
        // back points past the last value, so it has to step back before the value can be read.
        const from = back;
        back = (back - 1 + C) % C;
        const cell = data[back]!;
        snap(
          15,
          from === 0
            ? `back points just past the last value. back − 1 would be −1, so it wraps round to slot ${back}, where the last value is.`
            : `back points just past the last value, so it steps back to slot ${back}, where the last value is.`,
          {
            marks: { [cell.id]: 'active' },
            calc: `back ← (${from} − 1 + ${C}) mod ${C} = ${back}`,
            moved: { pointer: 'back', from, wrapped: from === 0 },
          },
        );
        data[back] = undefined;
        size--;
        snap(16, `${cell.value} is read from slot ${back} and leaves the deque. size is now ${size}.`, {
          ghost: { slot: back, ...cell },
          result: `popBack returns ${cell.value}`,
        });
      }
    }
  });
  return steps;
}
