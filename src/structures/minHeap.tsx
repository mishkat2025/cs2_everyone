// A min-heap (priority queue): a binary tree stored in an array, where every
// parent is smaller than or equal to its children. The smallest value is
// always at the root, a[0].

import { Panel } from '../components/ui';
import { Stage, Tag, TreeSvg, ValueBox, type TreeNode } from './parts';
import { defineStructure, type Cell, type CellState, type Step } from './types';

interface HeapState {
  items: Cell[];
}

function HeapView({ state }: { state: HeapState }) {
  const { items } = state;
  const levels = items.length === 0 ? 0 : Math.floor(Math.log2(items.length));
  // The bottom level decides how wide the drawing is.
  const columns = Math.max(4, 2 ** levels);
  const nodes: TreeNode[] = items.map((cell, i) => {
    const level = Math.floor(Math.log2(i + 1));
    const across = i - (2 ** level - 1);
    return {
      key: i,
      value: cell.value,
      state: cell.state,
      level,
      column: ((across + 0.5) * columns) / 2 ** level - 0.5,
      sub: String(i),
      parent: i === 0 ? undefined : Math.floor((i - 1) / 2),
    };
  });

  return (
    <Stage caption="The tree and the array are the same data: the children of index i are at 2i + 1 and 2i + 2.">
      {items.length === 0 ? (
        <p className="m-0 py-8 text-center text-base text-muted">The heap is empty.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="scroll-thin overflow-x-auto">
            {/*
              TreeSvg keeps itself narrow. The last class lifts that limit, so the tree fills this box and its
              nodes grow with the board. On a narrow screen the box keeps a least width and scrolls.
            */}
            <div className="mx-auto max-w-4xl min-w-120 [&>svg]:max-w-none">
              <TreeSvg nodes={nodes} columns={columns} label="The heap drawn as a tree" />
            </div>
          </div>
          <Panel title="The same values in the array" hint="index under each value">
            <div className="scroll-thin overflow-x-auto pb-1">
              {/* The boxes share the width, up to a largest size. When there are too many to fit, the strip scrolls. */}
              <div className="flex gap-1">
                {items.map((cell, i) => (
                  <div key={i} className="flex max-w-20 min-w-12 flex-1 flex-col items-center gap-1">
                    {/* The ! makes these sizes win over the ones ValueBox sets itself. */}
                    <ValueBox value={cell.value} state={cell.state} className="h-12! w-full text-lg!" />
                    <span className="font-mono text-sm text-muted tabular-nums">{i}</span>
                    <span className="flex h-5 items-center">{i === 0 && <Tag>min</Tag>}</span>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>
      )}
    </Stage>
  );
}

export const minHeap = defineStructure<HeapState>({
  id: 'min-heap',
  name: 'Min-heap (priority queue)',
  summary:
    'A heap always knows its smallest value. It is how a priority queue works: put values in in any order, and take them out smallest first. Dijkstra, Prim and task schedulers all rely on it.',
  stats: [
    { label: 'Insert', value: 'O(log n)' },
    { label: 'Extract min', value: 'O(log n)' },
    { label: 'Peek', value: 'O(1)' },
    { label: 'Search', value: 'O(n)' },
  ],
  howItWorks: [
    'The heap is a complete binary tree stored in an array, level by level. No links are needed: the parent of index i is at (i − 1) / 2, rounded down.',
    'The one rule: a parent is never larger than its children. So the smallest value is always the root.',
    'Insert puts the value at the end, then swaps it upwards while it is smaller than its parent ("sift up").',
    'Extract-min takes the root, moves the last value into its place, then swaps it downwards with its smaller child until the rule holds again ("sift down").',
    'A value travels at most the height of the tree, which is about log n. The rest of the heap is only partly ordered, and that is all a priority queue needs.',
  ],
  pseudocode: [
    'insert(x):',
    '  put x at the end of the array',
    '  while x is smaller than its parent: swap them',
    'extractMin():',
    '  if the heap is empty: error "heap is empty"',
    '  min ← a[0]',
    '  move the last value to the root',
    '  while it is larger than its smaller child: swap them',
    '  return min',
    'peek():',
    '  if the heap is empty: error "heap is empty"',
    '  return a[0]',
  ],
  operations: [
    { name: 'insert', takesValue: true },
    { name: 'extractMin', takesValue: false },
    { name: 'peek', takesValue: false },
  ],
  defaultOps: 'insert 40, insert 25, insert 60, insert 10, insert 35, insert 5, peek, extractMin, extractMin',
  presets: [
    { label: 'Insert and extract', ops: 'insert 40, insert 25, insert 60, insert 10, insert 35, insert 5, peek, extractMin, extractMin' },
    { label: 'Sort with a heap', ops: 'insert 7, insert 3, insert 9, insert 1, insert 5, extractMin, extractMin, extractMin, extractMin, extractMin' },
    { label: 'Falling values', ops: 'insert 60, insert 50, insert 40, insert 30, insert 20, insert 10' },
    { label: 'Empty heap', ops: 'insert 4, extractMin, extractMin' },
  ],
  empty: { items: [] },

  run(ops) {
    const steps: Step<HeapState>[] = [];
    const a: { id: number; value: number }[] = [];
    let nextId = 0;

    ops.forEach((op, index) => {
      const snap = (line: number, note: string, marks: Record<number, CellState> = {}, extra: { result?: string; error?: boolean } = {}) => {
        const items = a.map((cell): Cell => ({ ...cell, state: marks[cell.id] ?? 'idle' }));
        steps.push({ op: index, line, note, ...extra, state: { items } });
      };
      const swap = (i: number, j: number) => ([a[i], a[j]] = [a[j], a[i]]);

      if (op.name === 'insert') {
        const cell = { id: nextId++, value: op.value! };
        a.push(cell);
        let i = a.length - 1;
        snap(1, i === 0 ? `The heap is empty, so ${cell.value} becomes the root.` : `${cell.value} goes at the end of the array, index ${i}.`, {
          [cell.id]: 'new',
        });
        while (i > 0) {
          const parent = Math.floor((i - 1) / 2);
          const smaller = a[i].value < a[parent].value;
          snap(
            2,
            smaller
              ? `${a[i].value} is smaller than its parent ${a[parent].value}, so they must swap.`
              : `${a[i].value} is not smaller than its parent ${a[parent].value}, so it stays here.`,
            { [a[i].id]: 'active', [a[parent].id]: 'active' },
          );
          if (!smaller) break;
          swap(i, parent);
          i = parent;
          snap(2, i === 0 ? `${cell.value} moves up and is now the root.` : `${cell.value} moves up to index ${i}.`, { [cell.id]: 'new' });
        }
      } else if (op.name === 'extractMin') {
        if (a.length === 0) {
          snap(4, 'The heap is empty, so there is nothing to take out.', {}, { error: true });
          return;
        }
        const min = a[0];
        snap(5, `The smallest value is always the root: ${min.value}.`, { [min.id]: 'active' });
        const last = a.pop()!;
        const result = `extractMin returns ${min.value}`;
        if (a.length === 0) {
          snap(8, `${min.value} was the only value, so the heap is now empty.`, {}, { result });
          return;
        }
        a[0] = last;
        snap(6, `The last value, ${last.value}, moves to the root to fill the gap.`, { [last.id]: 'new' });
        let i = 0;
        for (;;) {
          const left = 2 * i + 1;
          if (left >= a.length) break;
          const child = left + 1 < a.length && a[left + 1].value < a[left].value ? left + 1 : left;
          const larger = a[i].value > a[child].value;
          snap(
            7,
            larger
              ? `${a[i].value} is larger than its smaller child ${a[child].value}, so they must swap.`
              : `${a[i].value} is not larger than its smaller child ${a[child].value}, so it stays here.`,
            { [a[i].id]: 'active', [a[child].id]: 'active' },
          );
          if (!larger) break;
          swap(i, child);
          i = child;
          snap(7, `${last.value} moves down to index ${i}.`, { [last.id]: 'new' });
        }
        snap(8, `Every parent is again no larger than its children. The new smallest value is ${a[0].value}.`, {}, { result });
      } else {
        if (a.length === 0) {
          snap(10, 'The heap is empty, so there is nothing to look at.', {}, { error: true });
          return;
        }
        snap(11, `The smallest value is the root, ${a[0].value}. Peek looks at it without removing it.`, { [a[0].id]: 'found' }, {
          result: `peek returns ${a[0].value}`,
        });
      }
    });
    return steps;
  },

  View: HeapView,

  sources: {
    python: `
class MinHeap:
    def __init__(self):
        self.a = []

    def insert(self, x):  @@0
        self.a.append(x)  @@1
        i = len(self.a) - 1
        while i > 0 and self.a[i] < self.a[(i - 1) // 2]:  @@2
            parent = (i - 1) // 2
            self.a[i], self.a[parent] = self.a[parent], self.a[i]  @@2
            i = parent

    def extract_min(self):  @@3
        if not self.a:  @@4
            raise IndexError("heap is empty")  @@4
        smallest = self.a[0]  @@5
        last = self.a.pop()
        if self.a:
            self.a[0] = last  @@6
            self.sift_down(0)  @@7
        return smallest  @@8

    def sift_down(self, i):
        n = len(self.a)
        while 2 * i + 1 < n:
            child = 2 * i + 1
            if child + 1 < n and self.a[child + 1] < self.a[child]:  @@7
                child += 1
            if self.a[child] >= self.a[i]:  @@7
                return
            self.a[i], self.a[child] = self.a[child], self.a[i]  @@7
            i = child

    def peek(self):  @@9
        if not self.a:  @@10
            raise IndexError("heap is empty")  @@10
        return self.a[0]  @@11`,
    java: `
class MinHeap {
    int[] a = new int[64];
    int size = 0;

    void insert(int x) {  @@0
        a[size++] = x;  @@1
        int i = size - 1;
        while (i > 0 && a[i] < a[(i - 1) / 2]) {  @@2
            int parent = (i - 1) / 2;
            int t = a[i]; a[i] = a[parent]; a[parent] = t;  @@2
            i = parent;
        }
    }

    int extractMin() {  @@3
        if (size == 0)  @@4
            throw new RuntimeException("heap is empty");  @@4
        int min = a[0];  @@5
        a[0] = a[--size];  @@6
        siftDown(0);  @@7
        return min;  @@8
    }

    void siftDown(int i) {
        while (2 * i + 1 < size) {
            int child = 2 * i + 1;
            if (child + 1 < size && a[child + 1] < a[child]) child++;  @@7
            if (a[child] >= a[i]) return;  @@7
            int t = a[i]; a[i] = a[child]; a[child] = t;  @@7
            i = child;
        }
    }

    int peek() {  @@9
        if (size == 0)  @@10
            throw new RuntimeException("heap is empty");  @@10
        return a[0];  @@11
    }
}`,
    cpp: `
struct MinHeap {
    vector<int> a;

    void insert(int x) {  @@0
        a.push_back(x);  @@1
        int i = a.size() - 1;
        while (i > 0 && a[i] < a[(i - 1) / 2]) {  @@2
            int parent = (i - 1) / 2;
            swap(a[i], a[parent]);  @@2
            i = parent;
        }
    }

    int extractMin() {  @@3
        if (a.empty())  @@4
            throw underflow_error("heap is empty");  @@4
        int min = a[0];  @@5
        a[0] = a.back();  @@6
        a.pop_back();  @@6
        siftDown(0);  @@7
        return min;  @@8
    }

    void siftDown(int i) {
        int n = a.size();
        while (2 * i + 1 < n) {
            int child = 2 * i + 1;
            if (child + 1 < n && a[child + 1] < a[child]) child++;  @@7
            if (a[child] >= a[i]) return;  @@7
            swap(a[i], a[child]);  @@7
            i = child;
        }
    }

    int peek() {  @@9
        if (a.empty())  @@10
            throw underflow_error("heap is empty");  @@10
        return a[0];  @@11
    }
};`,
    c: `
int a[64];
int size = 0;

void insert(int x) {  @@0
    a[size++] = x;  @@1
    int i = size - 1;
    while (i > 0 && a[i] < a[(i - 1) / 2]) {  @@2
        int parent = (i - 1) / 2;
        int t = a[i]; a[i] = a[parent]; a[parent] = t;  @@2
        i = parent;
    }
}

void sift_down(int i) {
    while (2 * i + 1 < size) {
        int child = 2 * i + 1;
        if (child + 1 < size && a[child + 1] < a[child]) child++;  @@7
        if (a[child] >= a[i]) return;  @@7
        int t = a[i]; a[i] = a[child]; a[child] = t;  @@7
        i = child;
    }
}

// Returns 1 and stores the smallest value in *min, or returns 0 if the heap is empty.
int extract_min(int *min) {  @@3
    if (size == 0) return 0;  @@4
    *min = a[0];  @@5
    a[0] = a[--size];  @@6
    sift_down(0);  @@7
    return 1;  @@8
}

int peek(int *min) {  @@9
    if (size == 0) return 0;  @@10
    *min = a[0];  @@11
    return 1;
}`,
  },
});
