// A circular queue (ring buffer) with no size counter. `front` is the slot of
// the oldest value and `rear` the slot the next value goes into. Empty and
// full are told apart by always keeping one slot free: the queue is empty
// when front = rear, and full when one more value would make them equal.
// This file works out the steps; the picture is drawn by ../circularQueue.tsx.

import type { Cell, CellState, Op, Step } from '../../../structures/types';

export const RING_SLOTS = 8;

export interface RingState {
  slots: (Cell | undefined)[];
  front: number;
  rear: number;
  /**
   * How many times each pointer has moved on since the start. The picture
   * turns its hand by this much, so a pointer going from the last slot to
   * slot 0 keeps turning the same way instead of spinning back.
   */
  frontMoves: number;
  rearMoves: number;
  /** The test this step makes. */
  checking?: 'empty' | 'full';
}

export const emptyRing: RingState = {
  slots: Array(RING_SLOTS).fill(undefined),
  front: 0,
  rear: 0,
  frontMoves: 0,
  rearMoves: 0,
};

/** How many values are in the queue, worked out from the two pointers alone. */
export const ringCount = (state: { front: number; rear: number }) => (state.rear - state.front + RING_SLOTS) % RING_SLOTS;
export const ringIsEmpty = (state: { front: number; rear: number }) => state.front === state.rear;
export const ringIsFull = (state: { front: number; rear: number }) => (state.rear + 1) % RING_SLOTS === state.front;

/** The values from front to rear, oldest first. */
export function ringValues(state: RingState): number[] {
  const out: number[] = [];
  for (let i = state.front; i !== state.rear; i = (i + 1) % RING_SLOTS) out.push(state.slots[i]!.value);
  return out;
}

export function runCircularQueue(ops: Op[]): Step<RingState>[] {
  const steps: Step<RingState>[] = [];
  const N = RING_SLOTS;
  const data: ({ id: number; value: number } | undefined)[] = Array(N).fill(undefined);
  let front = 0;
  let rear = 0;
  let frontMoves = 0;
  let rearMoves = 0;
  let nextId = 0;

  ops.forEach((op, index) => {
    const snap = (
      line: number,
      note: string,
      extra: {
        marks?: Record<number, CellState>;
        checking?: RingState['checking'];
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
        state: { slots, front, rear, frontMoves, rearMoves, checking: extra.checking },
      });
    };

    /** The empty test, as a step. Returns true when the queue is empty. */
    const checkEmpty = (line: number, what: string): boolean => {
      if (front === rear) {
        snap(line, `front = rear = ${front}, so the queue is empty: there is nothing to ${what}.`, { checking: 'empty', error: true });
        return true;
      }
      snap(line, `front is ${front} and rear is ${rear}. They differ, so the queue is not empty.`, { checking: 'empty' });
      return false;
    };

    if (op.name === 'enqueue') {
      const x = op.value!;
      const after = (rear + 1) % N;
      if (after === front) {
        snap(
          1,
          `(rear + 1) mod ${N} = ${after}, which is front. Storing ${x} and moving rear on would make front = rear, which is how an empty queue looks, so the queue counts as full with ${N - 1} values.`,
          { checking: 'full', error: true },
        );
        return;
      }
      snap(1, `(rear + 1) mod ${N} = ${after}, and front is ${front}. They differ, so there is room for ${x}.`, { checking: 'full' });
      const cell = { id: nextId++, value: x };
      data[rear] = cell;
      snap(2, `${x} is stored at rear, slot ${rear}.`, { marks: { [cell.id]: 'new' } });
      const before = rear;
      rear = after;
      rearMoves++;
      snap(
        3,
        rear === 0
          ? `rear moves on from slot ${before}. That was the last slot, so it wraps round to slot 0.`
          : `rear moves on to slot ${rear}, where the next value will go.`,
      );
    } else if (op.name === 'dequeue') {
      if (checkEmpty(5, 'take out')) return;
      const cell = data[front]!;
      snap(6, `The value at front, slot ${front}, is ${cell.value}. It has waited the longest.`, { marks: { [cell.id]: 'active' } });
      const before = front;
      data[front] = undefined;
      front = (front + 1) % N;
      frontMoves++;
      snap(
        7,
        front === 0
          ? `front moves on from slot ${before} and wraps round to slot 0. ${cell.value} has left the queue.`
          : `front moves on to slot ${front}. ${cell.value} has left the queue.`,
        { ghost: { slot: before, ...cell }, result: `dequeue returns ${cell.value}` },
      );
    } else {
      if (checkEmpty(10, 'look at')) return;
      const cell = data[front]!;
      snap(11, `The value at front, slot ${front}, is ${cell.value}. Peek looks at it without taking it out.`, {
        marks: { [cell.id]: 'found' },
        result: `peek returns ${cell.value}`,
      });
    }
  });
  return steps;
}
