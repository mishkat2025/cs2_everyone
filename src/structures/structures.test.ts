import { describe, expect, it } from 'vitest';
import { LANGUAGES, parseCode, type Language } from '../dsa/code';
import { structures } from './index';
import { parseOps, type Cell, type Structure } from './types';

const find = (id: string) => structures.find((structure) => structure.id === id)!;

/** Carries out the operations and returns the steps. */
function play(structure: Structure, text: string) {
  const { ops, error } = parseOps(text, structure.operations);
  if (!ops) throw new Error(error);
  return structure.run(ops);
}

/** What the operations gave back, one entry per operation that returned something. */
function results(structure: Structure, text: string) {
  const latest = new Map<number, string>();
  for (const step of play(structure, text)) if (step.result) latest.set(step.op, step.result);
  return [...latest.values()];
}

const lastState = <S>(structure: Structure, text: string) => play(structure, text).at(-1)!.state as S;

describe('reading operations', () => {
  const { operations } = find('stack');

  it('accepts "push 5", "push(5)" and any letter case', () => {
    expect(parseOps('push 5, PUSH(7), pop', operations).ops).toEqual([
      { name: 'push', value: 5 },
      { name: 'push', value: 7 },
      { name: 'pop' },
    ]);
  });

  it('explains what is wrong', () => {
    expect(parseOps('', operations).error).toMatch(/Enter some operations/);
    expect(parseOps('shove 5', operations).error).toMatch(/not an operation/);
    expect(parseOps('push', operations).error).toMatch(/needs a whole number/);
    expect(parseOps('push 500', operations).error).toMatch(/needs a whole number/);
    expect(parseOps('pop 3', operations).error).toMatch(/does not take a value/);
  });
});

describe('stack', () => {
  const stack = find('stack');

  it('gives values back newest first', () => {
    expect(results(stack, 'push 1, push 2, push 3, pop, pop, peek, pop')).toEqual([
      'pop returns 3',
      'pop returns 2',
      'peek returns 1',
      'pop returns 1',
    ]);
  });

  it('reports underflow and overflow', () => {
    expect(play(stack, 'pop').at(-1)!.error).toBe(true);
    expect(play(stack, 'peek').at(-1)!.error).toBe(true);
    expect(play(stack, Array(9).fill('push 1').join(',')).at(-1)!.error).toBe(true);
  });
});

describe('queue', () => {
  const queue = find('queue');

  it('gives values back oldest first', () => {
    expect(results(queue, 'enqueue 1, enqueue 2, enqueue 3, dequeue, peek, dequeue, dequeue')).toEqual([
      'dequeue returns 1',
      'peek returns 2',
      'dequeue returns 2',
      'dequeue returns 3',
    ]);
  });

  it('wraps round the end of the array', () => {
    const fill = Array.from({ length: 8 }, (_, i) => `enqueue ${i + 1}`).join(',');
    const state = lastState<{ front: number; rear: number; size: number }>(queue, `${fill}, dequeue, dequeue, enqueue 9`);
    expect(state).toMatchObject({ front: 2, rear: 1, size: 7 });
    expect(results(queue, `${fill}, dequeue, dequeue, enqueue 9, enqueue 10, dequeue`).at(-1)).toBe('dequeue returns 3');
  });

  it('reports an empty and a full queue', () => {
    expect(play(queue, 'dequeue').at(-1)!.error).toBe(true);
    expect(play(queue, Array(9).fill('enqueue 1').join(',')).at(-1)!.error).toBe(true);
  });
});

describe('linked list', () => {
  const list = find('linked-list');
  const values = (text: string) =>
    lastState<{ nodes: Cell[] }>(list, text)
      .nodes.filter((node) => node.state !== 'removed')
      .map((node) => node.value);

  it('adds at both ends', () => {
    expect(values('addFirst 2, addFirst 1, addLast 3, addLast 4')).toEqual([1, 2, 3, 4]);
  });

  it('removes the head, a middle node and the last node', () => {
    expect(values('addLast 1, addLast 2, addLast 3, addLast 4, remove 1')).toEqual([2, 3, 4]);
    expect(values('addLast 1, addLast 2, addLast 3, addLast 4, remove 3')).toEqual([1, 2, 4]);
    expect(values('addLast 1, addLast 2, addLast 3, addLast 4, remove 4')).toEqual([1, 2, 3]);
    expect(values('addLast 1, addLast 2, remove 9')).toEqual([1, 2]);
  });

  it('searches', () => {
    expect(results(list, 'addLast 4, addLast 9, search 9, search 7, remove 4, search 4')).toEqual([
      'search 9: found',
      'search 7: not found',
      'remove 4: removed',
      'search 4: not found',
    ]);
  });
});

describe('binary search tree', () => {
  const bst = find('binary-search-tree');

  it('reads its values in sorted order', () => {
    expect(results(bst, 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, inorder')).toEqual([
      'inorder: 20 30 40 50 60 70 80',
    ]);
  });

  it('keeps each value once', () => {
    expect(results(bst, 'insert 8, insert 3, insert 8, insert 3, inorder')).toEqual(['inorder: 3 8']);
  });

  it('searches', () => {
    expect(results(bst, 'insert 50, insert 30, insert 70, search 70, search 45')).toEqual(['search 70: found', 'search 45: not found']);
    expect(results(bst, 'search 1')).toEqual(['search 1: not found']);
  });
});

describe('min-heap', () => {
  const heap = find('min-heap');

  it('gives values back smallest first', () => {
    const text = 'insert 7, insert 3, insert 9, insert 1, insert 5, insert 3' + ', extractMin'.repeat(6);
    expect(results(heap, text)).toEqual([1, 3, 3, 5, 7, 9].map((value) => `extractMin returns ${value}`));
  });

  it('keeps every parent no larger than its children after each operation', () => {
    const steps = play(heap, 'insert 40, insert 25, insert 60, insert 10, insert 35, insert 5, extractMin, insert 1, extractMin');
    steps.forEach((step, index) => {
      // Only check where an operation has finished: in between, the heap is being repaired.
      if (steps[index + 1]?.op === step.op) return;
      const items = (step.state as { items: Cell[] }).items.map((cell) => cell.value);
      for (let i = 1; i < items.length; i++) expect(items[Math.floor((i - 1) / 2)]).toBeLessThanOrEqual(items[i]);
    });
  });

  it('reports an empty heap', () => {
    expect(play(heap, 'extractMin').at(-1)!.error).toBe(true);
  });
});

describe.each(structures.map((structure) => [structure.name, structure] as const))('%s code', (_name, structure) => {
  // Every pseudocode line a step can point at, across the examples on the page.
  const usedLines = new Set(
    [structure.defaultOps, ...structure.presets.map((preset) => preset.ops)].flatMap((text) => play(structure, text).map((step) => step.line)),
  );

  it('points every step at a real line of pseudocode', () => {
    for (const line of usedLines) {
      expect(line).toBeGreaterThanOrEqual(0);
      expect(line).toBeLessThan(structure.pseudocode.length);
    }
  });

  it.each(LANGUAGES.filter((language) => language.id !== 'pseudocode'))('has $label code that marks every step', ({ id }) => {
    const lines = parseCode(structure.sources[id as Exclude<Language, 'pseudocode'>]);
    const marked = new Set(lines.flatMap((line) => (line.step === undefined ? [] : [line.step])));
    for (const step of marked) expect(step).toBeLessThan(structure.pseudocode.length);
    for (const line of usedLines) expect(marked, `pseudocode line ${line}`).toContain(line);
    expect(lines.some((line) => line.text.includes('@@'))).toBe(false);
  });
});
