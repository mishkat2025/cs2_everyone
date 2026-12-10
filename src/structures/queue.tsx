// A queue kept in a fixed-size array used as a circle: when `rear` or `front`
// reaches the end of the array it wraps round to slot 0.

import { Counter, CounterRow } from '../components/ui';
import { Stage, Tag, ValueBox } from './parts';
import { defineStructure, type Cell, type CellState, type Step } from './types';

const CAPACITY = 8;

interface QueueState {
  slots: (Cell | undefined)[];
  /** Index of the oldest value: the next one to leave. */
  front: number;
  /** Index where the next value will be stored. */
  rear: number;
  size: number;
}

const empty: QueueState = { slots: Array(CAPACITY).fill(undefined), front: 0, rear: 0, size: 0 };

/** The space between two slots, in pixels (gap-1). The line that shows the wrap-round is measured from it. */
const SLOT_GAP = 4;

function QueueView({ state }: { state: QueueState }) {
  return (
    <Stage
      caption={`An array of ${CAPACITY} slots used as a circle: after slot ${CAPACITY - 1} comes slot 0 again. Values join at rear and leave from front.`}
    >
      <div className="scroll-thin overflow-x-auto pb-1">
        {/* The slots share the width of the board. On a narrow screen they keep a least width and the strip scrolls. */}
        <div className="mx-auto max-w-5xl min-w-84">
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${CAPACITY}, minmax(0, 1fr))` }}>
            {state.slots.map((cell, index) => (
              <div key={index} className="flex min-w-0 flex-col items-center gap-1.5">
                {/* The pointers sit over the slot they point at. Both can be on the same slot. */}
                <span className="flex min-h-12 flex-col items-center justify-end gap-1">
                  {index === state.front && <Tag>front</Tag>}
                  {index === state.rear && <Tag>rear</Tag>}
                </span>
                {/* The ! makes these sizes win over the ones ValueBox sets itself. */}
                <ValueBox value={cell?.value} state={cell?.state} className="h-14! w-full min-w-0! px-0! text-xl!" />
                <span className="font-mono text-sm text-muted tabular-nums">{index}</span>
              </div>
            ))}
          </div>
          {/* The way round: a line from under the last slot back to the first, ending in an arrowhead. */}
          <div
            aria-hidden="true"
            className="relative mt-2 h-4 rounded-b-md border-x-2 border-b-2 border-line-strong"
            style={{ marginInline: `calc((100% - ${(CAPACITY - 1) * SLOT_GAP}px) / ${CAPACITY * 2} - 1px)` }}
          >
            <svg width="12" height="8" viewBox="0 0 12 8" className="absolute" style={{ left: -7, top: -6 }}>
              <path d="M6 0l6 8H0z" fill="var(--line-strong)" />
            </svg>
          </div>
        </div>
      </div>
      <div className="mt-5">
        <CounterRow>
          <Counter label="Front" value={state.front} />
          <Counter label="Rear" value={state.rear} />
          <Counter label="Size" value={`${state.size} of ${CAPACITY}`} />
        </CounterRow>
      </div>
    </Stage>
  );
}

export const queue = defineStructure<QueueState>({
  id: 'queue',
  name: 'Queue',
  summary:
    'A queue is a line: the first value to join is the first to leave (first in, first out). Printers, message buffers and breadth-first search all run on a queue.',
  stats: [
    { label: 'Enqueue', value: 'O(1)' },
    { label: 'Dequeue', value: 'O(1)' },
    { label: 'Peek', value: 'O(1)' },
    { label: 'Search', value: 'O(n)' },
  ],
  howItWorks: [
    'Two indexes are kept: "front" is the oldest value and "rear" is the next free slot.',
    'Enqueue stores the value at rear and moves rear forward by one.',
    'Dequeue reads the value at front and moves front forward by one.',
    'When an index passes the last slot it wraps round to 0 ("mod capacity"), so the slots freed at the start are used again. This is a circular queue.',
    'Because front and rear can be equal for both an empty and a full queue, a separate size counter tells the two apart.',
  ],
  pseudocode: [
    'enqueue(x):',
    '  if size = capacity: error "queue is full"',
    '  data[rear] ← x',
    '  rear ← (rear + 1) mod capacity',
    '  size ← size + 1',
    'dequeue():',
    '  if size = 0: error "queue is empty"',
    '  x ← data[front]',
    '  front ← (front + 1) mod capacity',
    '  size ← size − 1',
    '  return x',
    'peek():',
    '  if size = 0: error "queue is empty"',
    '  return data[front]',
  ],
  operations: [
    { name: 'enqueue', takesValue: true },
    { name: 'dequeue', takesValue: false },
    { name: 'peek', takesValue: false },
  ],
  defaultOps: 'enqueue 5, enqueue 12, enqueue 8, peek, dequeue, enqueue 3, dequeue, dequeue',
  presets: [
    { label: 'Join and leave', ops: 'enqueue 5, enqueue 12, enqueue 8, peek, dequeue, enqueue 3, dequeue, dequeue' },
    {
      label: 'Wrap around',
      ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, enqueue 6, dequeue, dequeue, dequeue, enqueue 7, enqueue 8, enqueue 9, enqueue 10',
    },
    { label: 'Empty queue', ops: 'enqueue 7, dequeue, dequeue' },
    {
      label: 'Full queue',
      ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, enqueue 6, enqueue 7, enqueue 8, enqueue 9',
    },
  ],
  empty,

  run(ops) {
    const steps: Step<QueueState>[] = [];
    const data: ({ id: number; value: number } | undefined)[] = Array(CAPACITY).fill(undefined);
    let front = 0;
    let rear = 0;
    let size = 0;
    let nextId = 0;

    ops.forEach((op, index) => {
      // `ghost` shows a value that just left, in the slot it left from.
      const snap = (
        line: number,
        note: string,
        marks: Record<number, CellState> = {},
        extra: { result?: string; error?: boolean; ghost?: { slot: number; id: number; value: number } } = {},
      ) => {
        const slots = data.map((cell): Cell | undefined => cell && { ...cell, state: marks[cell.id] ?? 'idle' });
        if (extra.ghost) slots[extra.ghost.slot] = { id: extra.ghost.id, value: extra.ghost.value, state: 'removed' };
        steps.push({ op: index, line, note, result: extra.result, error: extra.error, state: { slots, front, rear, size } });
      };

      if (op.name === 'enqueue') {
        if (size === CAPACITY) {
          snap(1, `All ${CAPACITY} slots are in use, so ${op.value} cannot join. The queue is full.`, {}, { error: true });
          return;
        }
        const cell = { id: nextId++, value: op.value! };
        data[rear] = cell;
        snap(2, `${op.value} is stored at rear, slot ${rear}.`, { [cell.id]: 'new' });
        const before = rear;
        rear = (rear + 1) % CAPACITY;
        size++;
        snap(
          3,
          rear === 0
            ? `rear moves on from slot ${before}. That was the last slot, so it wraps round to slot 0.`
            : `rear moves on to slot ${rear}, the next free slot.`,
        );
      } else if (op.name === 'dequeue') {
        const cell = data[front];
        if (size === 0 || !cell) {
          snap(6, 'The queue is empty, so there is nothing to take out.', {}, { error: true });
          return;
        }
        snap(7, `The value at front, slot ${front}, is ${cell.value}. It has waited the longest.`, { [cell.id]: 'active' });
        const before = front;
        data[front] = undefined;
        front = (front + 1) % CAPACITY;
        size--;
        snap(
          8,
          front === 0
            ? `front moves on from slot ${before} and wraps round to slot 0. ${cell.value} has left the queue.`
            : `front moves on to slot ${front}. ${cell.value} has left the queue.`,
          {},
          { result: `dequeue returns ${cell.value}`, ghost: { slot: before, ...cell } },
        );
      } else {
        const cell = data[front];
        if (size === 0 || !cell) {
          snap(12, 'The queue is empty, so there is nothing to look at.', {}, { error: true });
          return;
        }
        snap(13, `The front value is ${cell.value}. Peek looks at it without removing it.`, { [cell.id]: 'found' }, {
          result: `peek returns ${cell.value}`,
        });
      }
    });
    return steps;
  },

  View: QueueView,

  sources: {
    python: `
class Queue:
    def __init__(self, capacity=8):
        self.data = [None] * capacity
        self.front = 0
        self.rear = 0
        self.size = 0

    def enqueue(self, x):  @@0
        if self.size == len(self.data):  @@1
            raise OverflowError("queue is full")  @@1
        self.data[self.rear] = x  @@2
        self.rear = (self.rear + 1) % len(self.data)  @@3
        self.size += 1  @@4

    def dequeue(self):  @@5
        if self.size == 0:  @@6
            raise IndexError("queue is empty")  @@6
        x = self.data[self.front]  @@7
        self.front = (self.front + 1) % len(self.data)  @@8
        self.size -= 1  @@9
        return x  @@10

    def peek(self):  @@11
        if self.size == 0:  @@12
            raise IndexError("queue is empty")  @@12
        return self.data[self.front]  @@13`,
    java: `
class Queue {
    int[] data = new int[8];
    int front = 0, rear = 0, size = 0;

    void enqueue(int x) {  @@0
        if (size == data.length)  @@1
            throw new RuntimeException("queue is full");  @@1
        data[rear] = x;  @@2
        rear = (rear + 1) % data.length;  @@3
        size++;  @@4
    }

    int dequeue() {  @@5
        if (size == 0)  @@6
            throw new RuntimeException("queue is empty");  @@6
        int x = data[front];  @@7
        front = (front + 1) % data.length;  @@8
        size--;  @@9
        return x;  @@10
    }

    int peek() {  @@11
        if (size == 0)  @@12
            throw new RuntimeException("queue is empty");  @@12
        return data[front];  @@13
    }
}`,
    cpp: `
struct Queue {
    static const int CAPACITY = 8;
    int data[CAPACITY];
    int front = 0, rear = 0, size = 0;

    void enqueue(int x) {  @@0
        if (size == CAPACITY)  @@1
            throw overflow_error("queue is full");  @@1
        data[rear] = x;  @@2
        rear = (rear + 1) % CAPACITY;  @@3
        size++;  @@4
    }

    int dequeue() {  @@5
        if (size == 0)  @@6
            throw underflow_error("queue is empty");  @@6
        int x = data[front];  @@7
        front = (front + 1) % CAPACITY;  @@8
        size--;  @@9
        return x;  @@10
    }

    int peek() {  @@11
        if (size == 0)  @@12
            throw underflow_error("queue is empty");  @@12
        return data[front];  @@13
    }
};`,
    c: `
#define CAPACITY 8

int data[CAPACITY];
int front = 0, rear = 0, size = 0;

// Each function returns 1 if it worked and 0 if it could not be done.
int enqueue(int x) {  @@0
    if (size == CAPACITY) return 0;  @@1
    data[rear] = x;  @@2
    rear = (rear + 1) % CAPACITY;  @@3
    size++;  @@4
    return 1;
}

int dequeue(int *x) {  @@5
    if (size == 0) return 0;  @@6
    *x = data[front];  @@7
    front = (front + 1) % CAPACITY;  @@8
    size--;  @@9
    return 1;  @@10
}

int peek(int *x) {  @@11
    if (size == 0) return 0;  @@12
    *x = data[front];  @@13
    return 1;
}`,
  },
});
