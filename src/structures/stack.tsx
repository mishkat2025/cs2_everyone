// A stack kept in a fixed-size array. `top` is the index of the newest value.

import { Counter, CounterRow } from '../components/ui';
import { Stage, Tag, ValueBox } from './parts';
import { defineStructure, type Cell, type CellState, type Step } from './types';

const CAPACITY = 8;

interface StackState {
  /** One entry per array slot, bottom first. Empty slots are undefined. */
  slots: (Cell | undefined)[];
  /** Index of the top value, or -1 when the stack is empty. */
  top: number;
}

const empty: StackState = { slots: Array(CAPACITY).fill(undefined), top: -1 };

function StackView({ state }: { state: StackState }) {
  return (
    <Stage caption={`An array of ${CAPACITY} slots. Values go in and come out at the top only.`}>
      {/* A container, so the counters go beside the stack when the board is wide enough (the @md classes). */}
      <div className="@container">
        <div className="mx-auto flex max-w-2xl flex-col gap-5 @md:flex-row @md:items-end @md:gap-8">
          {/* flex-col-reverse puts slot 0 at the bottom, the way a stack is usually drawn. */}
          <div className="flex min-w-0 flex-1 flex-col-reverse gap-1.5">
            {state.slots.map((cell, index) => (
              <div key={index} className="flex items-center gap-3">
                <span className="w-5 shrink-0 text-right font-mono text-sm text-muted tabular-nums">{index}</span>
                {/* The ! makes these sizes win over the ones ValueBox sets itself. */}
                <ValueBox value={cell?.value} state={cell?.state} className="h-12! flex-1 text-xl!" />
                <span className="flex w-10 shrink-0">{index === state.top && <Tag>top</Tag>}</span>
              </div>
            ))}
          </div>
          <div className="@md:w-32 @md:shrink-0">
            <CounterRow>
              <Counter label="Top index" value={state.top < 0 ? '−1' : state.top} />
              <Counter label="Values" value={`${state.top + 1} of ${CAPACITY}`} />
            </CounterRow>
          </div>
        </div>
      </div>
    </Stage>
  );
}

export const stack = defineStructure<StackState>({
  id: 'stack',
  name: 'Stack',
  summary:
    'A stack is a pile: the last value put on is the first one taken off (last in, first out). Function calls, undo buttons and depth-first search all run on a stack.',
  stats: [
    { label: 'Push', value: 'O(1)' },
    { label: 'Pop', value: 'O(1)' },
    { label: 'Peek', value: 'O(1)' },
    { label: 'Search', value: 'O(n)' },
  ],
  howItWorks: [
    'The values sit in an array, and "top" remembers the index of the newest one. An empty stack has top = −1.',
    'Push moves top up by one and stores the value there.',
    'Pop reads the value at top and moves top down by one. The old value is not erased; it is simply no longer part of the stack.',
    'Nothing ever has to shift along, which is why every operation takes the same time however full the stack is.',
    'Pushing onto a full stack is called overflow, and popping an empty one underflow. Both are errors.',
  ],
  pseudocode: [
    'push(x):',
    '  if top = capacity − 1: error "stack is full"',
    '  top ← top + 1',
    '  data[top] ← x',
    'pop():',
    '  if top = −1: error "stack is empty"',
    '  x ← data[top]',
    '  top ← top − 1',
    '  return x',
    'peek():',
    '  if top = −1: error "stack is empty"',
    '  return data[top]',
  ],
  operations: [
    { name: 'push', takesValue: true },
    { name: 'pop', takesValue: false },
    { name: 'peek', takesValue: false },
  ],
  defaultOps: 'push 5, push 12, push 8, peek, pop, push 3, pop, pop',
  presets: [
    { label: 'Push and pop', ops: 'push 5, push 12, push 8, peek, pop, push 3, pop, pop' },
    { label: 'Reverse 1 2 3 4', ops: 'push 1, push 2, push 3, push 4, pop, pop, pop, pop' },
    { label: 'Underflow', ops: 'push 7, pop, pop' },
    { label: 'Overflow', ops: 'push 1, push 2, push 3, push 4, push 5, push 6, push 7, push 8, push 9' },
  ],
  empty,

  run(ops) {
    const steps: Step<StackState>[] = [];
    const data: { id: number; value: number }[] = [];
    let nextId = 0;

    ops.forEach((op, index) => {
      // `marks` colours some values; `ghost` shows a value that was just popped, above the new top.
      const snap = (
        line: number,
        note: string,
        marks: Record<number, CellState> = {},
        extra: { result?: string; error?: boolean; ghost?: { id: number; value: number } } = {},
      ) => {
        const slots: (Cell | undefined)[] = Array(CAPACITY).fill(undefined);
        data.forEach((cell, i) => (slots[i] = { ...cell, state: marks[cell.id] ?? 'idle' }));
        if (extra.ghost) slots[data.length] = { ...extra.ghost, state: 'removed' };
        steps.push({ op: index, line, note, result: extra.result, error: extra.error, state: { slots, top: data.length - 1 } });
      };
      const top = data[data.length - 1];

      if (op.name === 'push') {
        if (data.length === CAPACITY) {
          snap(1, `The stack is full, so ${op.value} cannot be pushed. This is a stack overflow.`, {}, { error: true });
          return;
        }
        const cell = { id: nextId++, value: op.value! };
        data.push(cell);
        snap(3, `top moves up to index ${data.length - 1} and ${op.value} is stored there.`, { [cell.id]: 'new' });
      } else if (op.name === 'pop') {
        if (!top) {
          snap(5, 'The stack is empty, so there is nothing to pop. This is a stack underflow.', {}, { error: true });
          return;
        }
        snap(6, `The value at the top is ${top.value}.`, { [top.id]: 'active' });
        data.pop();
        snap(7, `top moves down to index ${data.length - 1}. ${top.value} is no longer part of the stack.`, {}, {
          result: `pop returns ${top.value}`,
          ghost: top,
        });
      } else {
        if (!top) {
          snap(10, 'The stack is empty, so there is nothing to look at.', {}, { error: true });
          return;
        }
        snap(11, `The top value is ${top.value}. Peek looks at it without removing it.`, { [top.id]: 'found' }, {
          result: `peek returns ${top.value}`,
        });
      }
    });
    return steps;
  },

  View: StackView,

  sources: {
    python: `
class Stack:
    def __init__(self, capacity=8):
        self.data = [None] * capacity
        self.top = -1

    def push(self, x):  @@0
        if self.top == len(self.data) - 1:  @@1
            raise OverflowError("stack is full")  @@1
        self.top += 1  @@2
        self.data[self.top] = x  @@3

    def pop(self):  @@4
        if self.top == -1:  @@5
            raise IndexError("stack is empty")  @@5
        x = self.data[self.top]  @@6
        self.top -= 1  @@7
        return x  @@8

    def peek(self):  @@9
        if self.top == -1:  @@10
            raise IndexError("stack is empty")  @@10
        return self.data[self.top]  @@11`,
    java: `
class Stack {
    int[] data = new int[8];
    int top = -1;

    void push(int x) {  @@0
        if (top == data.length - 1)  @@1
            throw new RuntimeException("stack is full");  @@1
        top++;  @@2
        data[top] = x;  @@3
    }

    int pop() {  @@4
        if (top == -1)  @@5
            throw new RuntimeException("stack is empty");  @@5
        int x = data[top];  @@6
        top--;  @@7
        return x;  @@8
    }

    int peek() {  @@9
        if (top == -1)  @@10
            throw new RuntimeException("stack is empty");  @@10
        return data[top];  @@11
    }
}`,
    cpp: `
struct Stack {
    static const int CAPACITY = 8;
    int data[CAPACITY];
    int top = -1;

    void push(int x) {  @@0
        if (top == CAPACITY - 1)  @@1
            throw overflow_error("stack is full");  @@1
        top++;  @@2
        data[top] = x;  @@3
    }

    int pop() {  @@4
        if (top == -1)  @@5
            throw underflow_error("stack is empty");  @@5
        int x = data[top];  @@6
        top--;  @@7
        return x;  @@8
    }

    int peek() {  @@9
        if (top == -1)  @@10
            throw underflow_error("stack is empty");  @@10
        return data[top];  @@11
    }
};`,
    c: `
#define CAPACITY 8

int data[CAPACITY];
int top = -1;

// Each function returns 1 if it worked and 0 if it could not be done.
int push(int x) {  @@0
    if (top == CAPACITY - 1) return 0;  @@1
    top++;  @@2
    data[top] = x;  @@3
    return 1;
}

int pop(int *x) {  @@4
    if (top == -1) return 0;  @@5
    *x = data[top];  @@6
    top--;  @@7
    return 1;  @@8
}

int peek(int *x) {  @@9
    if (top == -1) return 0;  @@10
    *x = data[top];  @@11
    return 1;
}`,
  },
});
