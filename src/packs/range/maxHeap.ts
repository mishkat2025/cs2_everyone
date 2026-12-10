// A max-heap built bottom-up from an unsorted array (Floyd's heapify), then
// insert and extractMax. The heap is a complete binary tree kept in an array:
// the children of index i are 2i + 1 and 2i + 2, and every parent is at least
// as large as its children. No React here: runHeap() returns the steps.

import type { Command } from './input';
import type { LabStep, LabTrace } from './LabPage';
import type { Tone } from './parts';

export interface HeapItem {
  /** Stays with the value while it moves, so the drawing can glide it. */
  id: number;
  value: number;
  tone: Tone;
}

export interface HeapState {
  items: HeapItem[];
  /** Pointer names under array positions, for example { 3: 'i' }. */
  tags: Record<number, string>;
  /** Room to keep: the deepest level of the run (the root is level 0). */
  levels: number;
  comparisons: number;
  swaps: number;
  /** Swaps made while building, and the most the build can ever need (n − 1). */
  buildSwaps: number;
  buildLimit: number;
}

export const heapPseudocode = [
  'buildHeap(a):',
  '  for i from n/2 − 1 down to 0:',
  '    siftDown(i)',
  'siftDown(i):',
  '  while i has a child:',
  '    c ← the larger child of i',
  '    if a[i] ≥ a[c]: stop',
  '    swap a[i] and a[c]; i ← c',
  'insert(x):',
  '  put x at the end of the array',
  '  while x is larger than its parent: swap them',
  'extractMax():',
  '  if the heap is empty: error "heap is empty"',
  '  max ← a[0]; move the last value to the root',
  '  siftDown(0)',
  '  return max',
];

export const MAX_HEAP_VALUES = 15;

/** Builds a max-heap from the values, then carries out the commands, recording every step. */
export function runHeap(values: number[], commands: Command[]): LabTrace<HeapState> {
  let nextId = 0;
  const a = values.map((value) => ({ id: nextId++, value }));
  const steps: LabStep<HeapState>[] = [];
  let comparisons = 0;
  let swaps = 0;
  let buildSwaps = 0;
  const buildLimit = Math.max(0, values.length - 1);
  // While building, positions up to `waitingTo` have not been sifted yet: they are drawn as waiting input.
  let waitingTo = -1;
  let op = -1;

  const picture = (tones: Record<number, Tone> = {}, tags: Record<number, string> = {}): HeapState => ({
    items: a.map((cell, i) => ({ ...cell, tone: tones[i] ?? (i <= waitingTo ? 'waiting' : 'idle') })),
    tags: { ...tags },
    levels: 0,
    comparisons,
    swaps,
    buildSwaps,
    buildLimit,
  });
  const snap = (line: number, note: string, tones: Record<number, Tone> = {}, tags: Record<number, string> = {}, extra: { result?: string; error?: boolean } = {}) =>
    steps.push({ op, line, note, ...extra, state: picture(tones, tags) });
  const swap = (i: number, j: number) => {
    [a[i], a[j]] = [a[j], a[i]];
    swaps++;
    if (op === -1) buildSwaps++;
  };

  /** Moves the value at i down until it is no smaller than its children. */
  const siftDown = (start: number) => {
    let i = start;
    for (;;) {
      const left = 2 * i + 1;
      const right = left + 1;
      if (left >= a.length) {
        snap(4, `${a[i].value} at index ${i} has no children, so it has gone as far down as it can.`, { [i]: 'done' }, { [i]: 'i' });
        return;
      }
      let c = left;
      if (right < a.length) {
        comparisons++;
        if (a[right].value > a[left].value) c = right;
      }
      snap(
        5,
        right < a.length
          ? `${a[i].value} has two children, ${a[left].value} and ${a[right].value}. The larger is ${a[c].value}, at index ${c}.`
          : `${a[i].value} has one child, ${a[left].value}, at index ${left}.`,
        { [i]: 'look', [c]: 'look' },
        { [i]: 'i', [c]: 'c' },
      );
      comparisons++;
      if (a[i].value >= a[c].value) {
        snap(6, `${a[i].value} is at least as large as ${a[c].value}, so the heap rule holds here. Stop.`, { [i]: 'done' }, { [i]: 'i' });
        return;
      }
      swap(i, c);
      snap(7, `${a[c].value} is smaller than its child ${a[i].value}, so they swap. Carry on from index ${c}.`, { [i]: 'changed', [c]: 'changed' }, { [c]: 'i' });
      i = c;
    }
  };

  const start = picture();
  const n = a.length;
  waitingTo = Math.floor(n / 2) - 1;
  const lastParent = waitingTo;
  if (lastParent < 0) {
    snap(1, `With ${n} value there are no parents to fix: a single value is already a heap.`);
  } else {
    snap(
      1,
      `The ${n} values are an unsorted array, drawn as a tree. ${
        lastParent + 1 === n - 1 ? `Position ${n - 1} is a leaf: on its own it is` : `Positions ${lastParent + 1} to ${n - 1} are leaves: on their own they are`
      } already a heap. Start at the last parent, index ${lastParent}.`,
      {},
      { [lastParent]: 'i' },
    );
    for (let i = lastParent; i >= 0; i--) {
      waitingTo = i - 1;
      snap(2, `Sift down ${a[i].value} at index ${i}. Both subtrees below it are heaps already, so only this value can be out of place.`, { [i]: 'look' }, { [i]: 'i' });
      siftDown(i);
    }
    snap(
      1,
      `Every parent has been sifted, so the array is a max-heap: ${a[0].value} is at the root. The build made ${buildSwaps} swap${buildSwaps === 1 ? '' : 's'}, and it never needs more than n − 1 = ${buildLimit}.`,
      { 0: 'done' },
      { 0: 'max' },
    );
  }

  commands.forEach((command, index) => {
    op = index;
    if (command.name === 'insert') {
      const x = command.args[0];
      if (a.length >= MAX_HEAP_VALUES + 12) {
        snap(9, `The heap is full for this picture, so ${x} is not added.`, {}, {}, { error: true });
        return;
      }
      a.push({ id: nextId++, value: x });
      let i = a.length - 1;
      snap(9, `${x} goes at the end of the array, index ${i}: the next free place on the bottom level.`, { [i]: 'done' }, { [i]: 'new' });
      while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        comparisons++;
        if (a[i].value <= a[parent].value) {
          snap(10, `${x} is not larger than its parent ${a[parent].value}, so it stays at index ${i}.`, { [i]: 'done', [parent]: 'look' }, { [i]: 'new' });
          return;
        }
        swap(i, parent);
        snap(10, `${x} is larger than its parent ${a[i].value}, so they swap. ${x} moves up to index ${parent}.`, { [parent]: 'changed', [i]: 'changed' }, { [parent]: 'new' });
        i = parent;
      }
      snap(10, `${x} has reached the root: it is the new largest value.`, { 0: 'done' }, { 0: 'max' });
    } else {
      if (a.length === 0) {
        snap(12, 'The heap is empty, so there is nothing to take out.', {}, {}, { error: true, result: 'extractMax: heap is empty' });
        return;
      }
      const max = a[0].value;
      const result = `extractMax returns ${max}`;
      const last = a.pop()!;
      if (a.length === 0) {
        snap(13, `${max} was the only value. Taking it leaves the heap empty.`, {}, {}, { result });
        return;
      }
      a[0] = last;
      snap(13, `The largest value is always the root: take ${max}. The last value, ${last.value}, moves into the gap at the root.`, { 0: 'changed' }, { 0: 'i' });
      if (a.length === 1) {
        snap(14, `${last.value} is now the only value, so it has no children to compare with: the heap rule holds.`, { 0: 'done' }, { 0: 'i' });
      } else {
        snap(14, `${last.value} came from the bottom, so it may be smaller than its new children. Sift it down.`, { 0: 'look' }, { 0: 'i' });
        siftDown(0);
      }
      snap(15, `The heap rule holds again. extractMax returns ${max}; the new largest value is ${a[0].value}.`, { 0: 'done' }, { 0: 'max' }, { result });
    }
  });

  // Every step keeps room for the deepest the heap gets.
  const most = Math.max(n, ...steps.map((step) => step.state.items.length));
  const levels = most <= 1 ? 0 : Math.floor(Math.log2(most));
  start.levels = levels;
  for (const step of steps) step.state.levels = levels;
  return { start, steps };
}

/** Whether every parent is at least as large as its children. */
export function isMaxHeap(values: number[]): boolean {
  return values.every((value, i) => i === 0 || values[Math.floor((i - 1) / 2)] >= value);
}
