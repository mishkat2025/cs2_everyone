// The max-heap page: the heap drawn as a tree and as the array it really is,
// values gliding as they swap, and counters that show the bottom-up build
// staying under n − 1 swaps. The steps come from maxHeap.ts.

import { Counter, CounterRow, Panel } from '../../components/ui';
import { Stage, Tag } from '../../structures/parts';
import type { CommandDef } from './input';
import { LabPage, type LabConfig } from './LabPage';
import { MAX_HEAP_VALUES, heapPseudocode, runHeap, type HeapState } from './maxHeap';
import { heapSources } from './maxHeapCode';
import { Box, CircleTree, type CircleNode } from './parts';
import { heapTrace } from './trace';

export const HEAP_SUMMARY =
  'A tree kept in an array where every parent is at least as large as its children. Sifting down from the last parent turns any array into a heap in O(n) time.';

export function HeapView({ state }: { state: HeapState }) {
  const { items, levels } = state;
  const columns = Math.max(4, 2 ** levels);
  const nodes: CircleNode[] = items.map((item, i) => {
    const level = Math.floor(Math.log2(i + 1));
    const across = i - (2 ** level - 1);
    return {
      id: item.id,
      column: ((across + 0.5) * columns) / 2 ** level - 0.5,
      level,
      label: String(item.value),
      tone: item.tone,
      sub: String(i),
      tag: state.tags[i],
      parent: i === 0 ? undefined : items[Math.floor((i - 1) / 2)].id,
    };
  });
  const label = items.length === 0 ? 'An empty heap.' : `A heap of ${items.length} values. In array order: ${items.map((item) => item.value).join(', ')}.`;

  return (
    <Stage caption="The tree and the array are the same data: the children of index i are at 2i + 1 and 2i + 2, its parent at (i − 1) / 2 rounded down. The small number under a node is its index.">
      <div className="flex flex-col gap-5">
        <CircleTree nodes={nodes} columns={columns} levels={levels} label={label} emptyText="The heap is empty." />
        <Panel title="The same values in the array" hint="index under each value">
          {items.length === 0 ? (
            <p className="m-0 min-h-24 text-sm text-muted">The array is empty.</p>
          ) : (
            <div className="scroll-thin overflow-x-auto pb-1">
              <div className="flex gap-1">
                {items.map((item, i) => (
                  <div key={i} className="flex max-w-20 min-w-12 flex-1 flex-col items-center gap-1">
                    <Box tone={item.tone} className="h-12! w-full text-lg!">
                      {item.value}
                    </Box>
                    <span className="font-mono text-sm text-muted tabular-nums">{i}</span>
                    <span className="flex h-5 items-center">{state.tags[i] && <Tag>{state.tags[i]}</Tag>}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>
    </Stage>
  );
}

function HeapCounters({ state }: { state: HeapState }) {
  return (
    <CounterRow>
      <Counter label="Values" value={state.items.length} />
      <Counter label="Comparisons" value={state.comparisons} />
      <Counter label="Swaps" value={state.swaps} />
      <Counter label="Swaps in the build" value={`${state.buildSwaps} of at most ${state.buildLimit}`} />
    </CounterRow>
  );
}

const commands: CommandDef[] = [
  { name: 'insert', args: [{ name: 'the value', min: () => 1, max: () => 99 }] },
  { name: 'extractMax', args: [] },
];

const config: LabConfig<HeapState> = {
  name: 'Max-heap and heapify',
  group: 'Trees',
  aka: 'binary heap, bottom-up heap construction, Floyd’s method',
  summary: HEAP_SUMMARY,
  stats: [
    { label: 'Build (heapify)', value: 'O(n)' },
    { label: 'Insert', value: 'O(log n)' },
    { label: 'Extract max', value: 'O(log n)' },
    { label: 'Peek at the max', value: 'O(1)' },
    { label: 'Build by Floyd', value: '1964' },
  ],
  values: {
    label: 'Unsorted array',
    help: `Between 1 and ${MAX_HEAP_VALUES} whole numbers from 1 to 99, in any order.`,
    min: 1,
    max: 99,
    minCount: 1,
    maxCount: MAX_HEAP_VALUES,
    default: '30, 15, 52, 8, 41, 27, 66, 12, 90, 47',
  },
  commands,
  commandsHelp: 'insert x adds a value; extractMax takes out the largest.',
  defaultCommands: 'insert 70, extractMax',
  buildLabel: 'build',
  presets: [
    { label: 'Build, insert and extract', values: '30, 15, 52, 8, 41, 27, 66, 12, 90, 47', commands: 'insert 70, extractMax' },
    { label: 'Sorted rising: the worst case', values: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15', commands: '' },
    { label: 'Already a heap: no swaps', values: '90, 70, 80, 30, 60, 50, 40, 10, 20', commands: '' },
    { label: 'Heap sort by extracting', values: '42, 7, 19, 88, 3, 56, 24', commands: 'extractMax, extractMax, extractMax, extractMax, extractMax' },
    { label: 'Empty it and keep going', values: '5, 9', commands: 'extractMax, extractMax, extractMax, insert 4' },
  ],
  run: runHeap,
  toTrace: heapTrace,
  legend: [
    { className: 'bg-plain', label: 'Not yet sifted' },
    { className: 'bg-compare', label: 'Comparing' },
    { className: 'bg-swap', label: 'Just swapped' },
    { className: 'bg-done', label: 'In place, or added' },
  ],
  View: HeapView,
  Extra: HeapCounters,
  pseudocode: heapPseudocode,
  sources: heapSources,
  howItWorks: [
    'A max-heap is a complete binary tree stored in an array, level by level, with one rule: no child is larger than its parent. So the largest value is always at index 0.',
    'To build a heap from any array, start at the last parent, index n/2 − 1. Every position after it is a leaf, and a single value is already a heap.',
    'Sift that parent down: swap it with its larger child until it is at least as large as both children. Then move one index to the left and do the same, all the way back to the root.',
    'When index i is sifted, both of its subtrees are heaps already, because they were done first. So each sift only has to fix one value.',
    'Why O(n) and not O(n log n): half of the values are leaves and never move, a quarter can move one level, an eighth two levels, and so on. The total is less than n swaps.',
    'Insert puts the value at the end and swaps it up past smaller parents. Extract-max takes the root, moves the last value into its place and sifts it down. Both take O(log n), the height of the tree.',
  ],
};

export function MaxHeapPage() {
  return <LabPage config={config} />;
}
