// Trace adapters of the data structure pages (S7): each trace says the same as the structure's own steps (the
// shared contract), its result is the structure's own answer, and after every operation the picture is checked
// against a reference model kept here with plain arrays and sets, by checkers written in this file.

import { describe, expect, it } from 'vitest';
import { expectTraceContract, fingerprint } from '../engine/contract';
import { structures } from './index';
import { structureTrace } from './trace';
import { parseOps, type Op, type Step, type Structure } from './types';

const find = (id: string) => structures.find((structure) => structure.id === id)!;

function play(structure: Structure, text: string) {
  const { ops, error } = parseOps(text, structure.operations);
  if (!ops) throw new Error(error);
  return { ops, steps: structure.run(ops) };
}

/** The picture after each operation (its last step), and that operation's result, if it gave one. */
function afterEachOp<S>(ops: Op[], steps: Step<unknown>[]) {
  return ops.map((op, i) => {
    const own = steps.filter((step) => step.op === i);
    expect(own.length, `operation ${i} has steps`).toBeGreaterThan(0);
    return { op, state: own.at(-1)!.state as S, result: own.at(-1)!.result, error: own.some((step) => step.error) };
  });
}

/** A small seeded random number source, so the random runs are the same every time. */
function random(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function randomOps(names: string[], valued: string[], count: number, seed: number, maxValue = 30) {
  const next = random(seed);
  return Array.from({ length: count }, () => {
    const name = names[Math.floor(next() * names.length)];
    return valued.includes(name) ? `${name} ${1 + Math.floor(next() * maxValue)}` : name;
  }).join(', ');
}

/** The contract, the unchanged steps and the final answer, for one structure and one list of operations. */
function expectAdapter(structure: Structure, text: string) {
  const { ops, steps } = play(structure, text);
  const before = fingerprint(steps);
  const trace = structureTrace(structure, ops, steps);
  expectTraceContract(trace, structure.id, steps.map((step) => step.state));
  expect(fingerprint(steps)).toBe(before);
  expect(fingerprint(steps)).toBe(fingerprint(structure.run(ops)));
  return { ops, steps, trace };
}

/** The trace's last step and result are the structure's own final picture and answers. */
function expectFinalAnswer(structure: Structure, text: string) {
  const { ops, steps, trace } = expectAdapter(structure, text);
  expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
  expect(trace.result.stats.operations).toBe(ops.length);
  expect(trace.result.stats.failures).toBe(steps.filter((step) => step.error).length);
  const latest = new Map<number, string>();
  for (const step of steps) if (step.result) latest.set(step.op, step.result);
  for (const result of latest.values()) expect(trace.result.summary).toContain(result);
  const lastResult = steps.at(-1)!.result;
  if (lastResult) expect(trace.steps.at(-1)!.a11y).toMatch(/Result: .+\.$/);
}

// ---------------------------------------------------------------- stack

interface StackCell {
  value: number;
  state: string;
}
interface StackPicture {
  slots: (StackCell | undefined)[];
  top: number;
}

/** The stack's values bottom first, after checking that slots 0..top hold values and nothing above top is live. */
function readStack(picture: StackPicture) {
  expect(picture.top).toBeGreaterThanOrEqual(-1);
  expect(picture.top).toBeLessThan(picture.slots.length);
  const live = picture.slots.slice(0, picture.top + 1);
  for (const cell of live) {
    expect(cell).toBeDefined();
    expect(cell!.state).not.toBe('removed');
  }
  // Above top there is nothing, or the value just popped, drawn as removed.
  for (const cell of picture.slots.slice(picture.top + 1)) if (cell) expect(cell.state).toBe('removed');
  return live.map((cell) => cell!.value);
}

/** LIFO: after every operation the stack holds what a plain array used as a stack holds, and gives back the same. */
function checkStack(text: string) {
  const { ops, steps } = play(find('stack'), text);
  const reference: number[] = [];
  for (const { op, state, result, error } of afterEachOp<StackPicture>(ops, steps)) {
    if (op.name === 'push') {
      if (reference.length === 8) expect(error).toBe(true);
      else reference.push(op.value!);
    } else if (op.name === 'pop') {
      if (reference.length === 0) expect(error).toBe(true);
      else expect(result).toBe(`pop returns ${reference.pop()}`);
    } else {
      if (reference.length === 0) expect(error).toBe(true);
      else expect(result).toBe(`peek returns ${reference.at(-1)}`);
    }
    expect(readStack(state)).toEqual(reference);
  }
}

describe('stack trace (topic stack)', () => {
  const stack = find('stack');

  it.each([
    ['default', stack.defaultOps],
    ['overflow and underflow', `${Array(9).fill('push 4').join(', ')}, ${Array(9).fill('pop').join(', ')}`],
  ])('keeps the contract: %s', (_, text) => {
    expectAdapter(stack, text);
  });

  it('is LIFO against a reference array after every operation, for every preset', () => {
    for (const preset of stack.presets) checkStack(preset.ops);
  });

  it('is LIFO on the edges: empty pop and peek, fill to overflow, pop back to underflow', () => {
    checkStack(`pop, peek, ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => `push ${v}`).join(', ')}, peek, ${Array(9).fill('pop').join(', ')}`);
  });

  it('is LIFO against a reference array after every operation, on random operations', () => {
    for (let seed = 1; seed <= 25; seed++) checkStack(randomOps(['push', 'push', 'pop', 'peek'], ['push'], 24, seed));
  });

  it("the trace's result is the stack's own final answer", () => {
    expectFinalAnswer(stack, stack.defaultOps);
    const { trace } = expectAdapter(stack, 'push 7, pop, pop');
    expect(trace.result.stats).toEqual({ operations: 3, failures: 1 });
    expect(trace.result.summary).toBe('3 operations carried out in 4 steps. Results: pop returns 7.');
  });
});

// ---------------------------------------------------------------- queue

interface QueuePicture {
  slots: ({ value: number; state: string } | undefined)[];
  front: number;
  rear: number;
  size: number;
}

/** The queue's values oldest first, after checking front, rear and size agree and slots outside them are not live. */
function readQueue(picture: QueuePicture) {
  const capacity = picture.slots.length;
  expect(picture.size).toBeGreaterThanOrEqual(0);
  expect(picture.size).toBeLessThanOrEqual(capacity);
  expect(picture.rear).toBe((picture.front + picture.size) % capacity);
  const live = new Set<number>();
  const values: number[] = [];
  for (let k = 0; k < picture.size; k++) {
    const slot = (picture.front + k) % capacity;
    live.add(slot);
    const cell = picture.slots[slot];
    expect(cell).toBeDefined();
    expect(cell!.state).not.toBe('removed');
    values.push(cell!.value);
  }
  picture.slots.forEach((cell, slot) => {
    if (!live.has(slot) && cell) expect(cell.state).toBe('removed');
  });
  return values;
}

/** FIFO: after every operation the queue holds what a plain array used as a queue holds, and gives back the same. */
function checkQueue(text: string) {
  const { ops, steps } = play(find('queue'), text);
  const reference: number[] = [];
  for (const { op, state, result, error } of afterEachOp<QueuePicture>(ops, steps)) {
    if (op.name === 'enqueue') {
      if (reference.length === 8) expect(error).toBe(true);
      else reference.push(op.value!);
    } else if (op.name === 'dequeue') {
      if (reference.length === 0) expect(error).toBe(true);
      else expect(result).toBe(`dequeue returns ${reference.shift()}`);
    } else {
      if (reference.length === 0) expect(error).toBe(true);
      else expect(result).toBe(`peek returns ${reference[0]}`);
    }
    expect(readQueue(state)).toEqual(reference);
  }
}

describe('queue trace (topic queue)', () => {
  const queue = find('queue');

  it.each([
    ['default', queue.defaultOps],
    ['wrap around', queue.presets.find((preset) => preset.label === 'Wrap around')!.ops],
  ])('keeps the contract: %s', (_, text) => {
    expectAdapter(queue, text);
  });

  it('is FIFO against a reference array after every operation, for every preset', () => {
    for (const preset of queue.presets) checkQueue(preset.ops);
  });

  it('is FIFO on the edges: empty dequeue, fill to full, wrap round, empty again', () => {
    checkQueue(
      'dequeue, enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, enqueue 6, enqueue 7, enqueue 8, enqueue 9, dequeue, dequeue, dequeue, ' +
        'enqueue 10, enqueue 11, enqueue 12, peek, dequeue, dequeue, dequeue, dequeue, dequeue, dequeue, dequeue',
    );
  });

  it('is FIFO against a reference array after every operation, on random operations', () => {
    for (let seed = 1; seed <= 25; seed++) checkQueue(randomOps(['enqueue', 'enqueue', 'dequeue', 'peek'], ['enqueue'], 24, seed));
  });

  it("the trace's result is the queue's own final answer", () => {
    expectFinalAnswer(queue, queue.defaultOps);
    const { trace } = expectAdapter(queue, 'enqueue 7, dequeue, dequeue');
    expect(trace.result.stats).toEqual({ operations: 3, failures: 1 });
  });
});

// ---------------------------------------------------------------- linked list

interface ListPicture {
  nodes: { id: number; value: number; state: string }[];
  cur?: number;
}

/**
 * Pointer integrity. The picture draws the nodes in link order, head first, and keeps a node that was just
 * unlinked for one step, marked 'removed'. From that the links are rebuilt as a next table and then followed
 * from head: every next is an existing node or null, the walk visits every live node exactly once, there is no
 * cycle, and the length is the reference length. Returns the values in link order.
 */
function readList(picture: ListPicture) {
  const live = picture.nodes.filter((node) => node.state !== 'removed');
  const ids = new Set(live.map((node) => node.id));
  expect(ids.size, 'node ids are unique').toBe(live.length);
  const next = new Map<number, number | null>();
  live.forEach((node, i) => next.set(node.id, live[i + 1]?.id ?? null));
  for (const to of next.values()) if (to !== null) expect(ids.has(to)).toBe(true);
  const head = live[0]?.id ?? null;
  const seen = new Set<number>();
  const values: number[] = [];
  const byId = new Map(live.map((node) => [node.id, node]));
  for (let at = head; at !== null; at = next.get(at)!) {
    expect(seen.has(at), 'no cycle').toBe(false);
    seen.add(at);
    values.push(byId.get(at)!.value);
  }
  expect(seen.size, 'every node is reached from head').toBe(live.length);
  // The cur pointer, when shown, is on a node of the list.
  if (picture.cur !== undefined) expect(picture.nodes.some((node) => node.id === picture.cur)).toBe(true);
  return values;
}

function checkList(text: string) {
  const { ops, steps } = play(find('linked-list'), text);
  const reference: number[] = [];
  for (const { op, state, result } of afterEachOp<ListPicture>(ops, steps)) {
    const x = op.value!;
    if (op.name === 'addFirst') reference.unshift(x);
    else if (op.name === 'addLast') reference.push(x);
    else if (op.name === 'search') expect(result).toBe(`search ${x}: ${reference.includes(x) ? 'found' : 'not found'}`);
    else {
      const at = reference.indexOf(x);
      expect(result).toBe(`remove ${x}: ${at >= 0 ? 'removed' : 'not found'}`);
      if (at >= 0) reference.splice(at, 1);
    }
    expect(readList(state)).toEqual(reference);
  }
  // Every step, not only the last of each operation, keeps the links whole.
  for (const step of steps) readList(step.state as ListPicture);
}

describe('linked list trace (topic linked-list)', () => {
  const list = find('linked-list');

  it.each([
    ['default', list.defaultOps],
    ['value not there', list.presets.find((preset) => preset.label === 'Value not there')!.ops],
  ])('keeps the contract: %s', (_, text) => {
    expectAdapter(list, text);
  });

  it('keeps pointer integrity and the reference order after every operation, for every preset', () => {
    for (const preset of list.presets) checkList(preset.ops);
  });

  it('keeps pointer integrity and the reference order on the edges: duplicates, removing down to empty and past it', () => {
    checkList('remove 5, search 5, addLast 5, addLast 5, addFirst 5, addLast 7, remove 5, remove 7, remove 5, remove 5, remove 5, search 5');
  });

  it('names which node it means in the text version when two nodes hold the same value', () => {
    const { trace } = expectAdapter(list, 'addLast 5, addLast 5, addFirst 5, remove 5, remove 5, remove 5');
    // The last step of the n-th operation (counted from 1).
    const lastOf = (n: number) => trace.steps.filter((step) => step.counters.operations === n).at(-1)!.a11y;
    expect(lastOf(2)).toContain('Links changed: 5 (1st node).next from null to 5 (new node); 5 (new node).next set to null.');
    expect(lastOf(3)).toContain('Links changed: head from 5 (1st node) to 5 (new node); 5 (new node).next set to 5 (1st node).');
    expect(lastOf(4)).toContain('Links changed: head from 5 (1st node) to 5 (2nd node).');
    // Only one node holds 5 now, so its value alone names it.
    expect(lastOf(6)).toContain('Links changed: head from 5 to null.');
  });

  it('keeps pointer integrity and the reference order after every operation, on random operations', () => {
    for (let seed = 1; seed <= 25; seed++) {
      checkList(randomOps(['addFirst', 'addLast', 'search', 'remove'], ['addFirst', 'addLast', 'search', 'remove'], 24, seed, 9));
    }
  });

  it('says which links change, old and new, in the text version', () => {
    const { trace } = expectAdapter(list, 'addFirst 12, addFirst 5, addLast 8, search 8, remove 12, remove 5');
    const said = trace.steps.map((step) => step.a11y);
    expect(said[0]).toContain('Links changed: head from null to 12; 12.next set to null.');
    expect(said[1]).toContain('Links changed: head from 12 to 5; 5.next set to 12.');
    const addLast = trace.steps.filter((step) => step.phase === 'addLast 8').at(-1)!;
    expect(addLast.a11y).toContain('Links changed: 12.next from null to 8; 8.next set to null.');
    // A walk changes no link.
    for (const step of trace.steps.filter((s) => s.phase === 'search 8')) expect(step.a11y).not.toContain('Links changed');
    const remove12 = trace.steps.filter((step) => step.phase === 'remove 12').at(-1)!;
    expect(remove12.a11y).toContain('Links changed: 5.next from 12 to 8.');
    const remove5 = trace.steps.filter((step) => step.phase === 'remove 5').at(-1)!;
    expect(remove5.a11y).toContain('Links changed: head from 5 to 8.');
  });

  it("the trace's result is the list's own final answer", () => {
    expectFinalAnswer(list, list.defaultOps);
  });
});

// ---------------------------------------------------------------- binary search tree

interface TreePicture {
  nodes: { id: number; value: number; left?: number; right?: number; state: string }[];
  root?: number;
}

/**
 * BST ordering: every node lies strictly between the bounds its ancestors set (the page keeps each value once),
 * every child is an existing node, every node is reached from root exactly once. Returns the in-order values.
 */
function readTree(picture: TreePicture) {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  expect(byId.size).toBe(picture.nodes.length);
  const seen = new Set<number>();
  const inOrder: number[] = [];
  const walk = (id: number | undefined, low: number, high: number) => {
    if (id === undefined) return;
    const node = byId.get(id);
    expect(node, `child ${id} exists`).toBeDefined();
    expect(seen.has(id), 'no node is reached twice').toBe(false);
    seen.add(id);
    expect(node!.value).toBeGreaterThan(low);
    expect(node!.value).toBeLessThan(high);
    walk(node!.left, low, node!.value);
    inOrder.push(node!.value);
    walk(node!.right, node!.value, high);
  };
  walk(picture.root, -Infinity, Infinity);
  expect(seen.size, 'every node is reached from root').toBe(picture.nodes.length);
  for (let i = 1; i < inOrder.length; i++) expect(inOrder[i]).toBeGreaterThan(inOrder[i - 1]);
  return inOrder;
}

function checkTree(text: string) {
  const { ops, steps } = play(find('binary-search-tree'), text);
  const reference = new Set<number>();
  for (const { op, state, result } of afterEachOp<TreePicture>(ops, steps)) {
    const x = op.value!;
    if (op.name === 'insert') reference.add(x);
    else if (op.name === 'search') expect(result).toBe(`search ${x}: ${reference.has(x) ? 'found' : 'not found'}`);
    else {
      const sorted = [...reference].sort((a, b) => a - b);
      expect(result).toBe(`inorder: ${sorted.length ? sorted.join(' ') : '(nothing)'}`);
    }
    expect(readTree(state)).toEqual([...reference].sort((a, b) => a - b));
  }
}

describe('binary search tree trace (topic binary-search-tree)', () => {
  const bst = find('binary-search-tree');

  it.each([
    ['default', bst.defaultOps],
    ['a preset', bst.presets.at(-1)!.ops],
  ])('keeps the contract: %s', (_, text) => {
    expectAdapter(bst, text);
  });

  it('keeps BST ordering and bounds after every operation, and searches match a reference set, for every preset', () => {
    for (const preset of bst.presets) checkTree(preset.ops);
  });

  it('keeps BST ordering and bounds on the edges: empty search and walk, duplicate inserts, misses', () => {
    checkTree('search 5, inorder, insert 5, insert 5, search 5, insert 3, insert 9, insert 4, insert 3, search 4, search 8, inorder');
  });

  it('keeps BST ordering and bounds after every operation, and searches match a reference set, on random operations', () => {
    for (let seed = 1; seed <= 25; seed++) checkTree(randomOps(['insert', 'insert', 'insert', 'search', 'inorder'], ['insert', 'search'], 24, seed));
  });

  it('gives the comparison path of a search and an insertion in the text version', () => {
    const { trace } = expectAdapter(bst, 'insert 50, insert 30, insert 70, insert 40, search 40, search 45, inorder');
    const lastOf = (phase: string) => trace.steps.filter((step) => step.phase === phase).at(-1)!;
    expect(trace.steps[0].a11y).not.toContain('Comparison path');
    expect(lastOf('insert 40').a11y).toContain('Comparison path so far: 50, 30.');
    expect(lastOf('search 40').a11y).toContain('Comparison path so far: 50, 30, 40. Result: found.');
    expect(lastOf('search 45').a11y).toContain('Comparison path so far: 50, 30, 40. Result: not found.');
    for (const step of trace.steps.filter((s) => s.phase === 'inorder')) expect(step.a11y).not.toContain('Comparison path');
  });

  it("the trace's result is the tree's own final answer", () => {
    expectFinalAnswer(bst, bst.defaultOps);
  });
});

// ---------------------------------------------------------------- min-heap

interface HeapPicture {
  items: { value: number; state: string }[];
}

/** The heap property, parent <= children, for every index. Returns the values sorted, to compare as a multiset. */
function readHeap(picture: HeapPicture) {
  const a = picture.items.map((item) => item.value);
  for (let i = 1; i < a.length; i++) expect(a[Math.floor((i - 1) / 2)], `parent of index ${i}`).toBeLessThanOrEqual(a[i]);
  return [...a].sort((x, y) => x - y);
}

function checkHeap(text: string) {
  const { ops, steps } = play(find('min-heap'), text);
  const reference: number[] = [];
  for (const { op, state, result, error } of afterEachOp<HeapPicture>(ops, steps)) {
    if (op.name === 'insert') reference.push(op.value!);
    else if (reference.length === 0) expect(error).toBe(true);
    else {
      const min = Math.min(...reference);
      if (op.name === 'extractMin') {
        expect(result).toBe(`extractMin returns ${min}`);
        reference.splice(reference.indexOf(min), 1);
      } else expect(result).toBe(`peek returns ${min}`);
    }
    expect(readHeap(state)).toEqual([...reference].sort((x, y) => x - y));
  }
}

describe('min-heap trace (topic min-heap)', () => {
  const heap = find('min-heap');

  it.each([
    ['default', heap.defaultOps],
    ['a preset', heap.presets.at(-1)!.ops],
  ])('keeps the contract: %s', (_, text) => {
    expectAdapter(heap, text);
  });

  it('keeps the heap property and the reference multiset after every operation, for every preset', () => {
    for (const preset of heap.presets) checkHeap(preset.ops);
  });

  it('keeps the heap property and the reference multiset on the edges: empty extract and peek, duplicates, extract to empty', () => {
    checkHeap(`extractMin, peek, insert 3, insert 3, insert 1, insert 3, insert 2, ${Array(6).fill('extractMin').join(', ')}, peek`);
  });

  it('keeps the heap property and the reference multiset after every operation, on random operations', () => {
    for (let seed = 1; seed <= 25; seed++) checkHeap(randomOps(['insert', 'insert', 'extractMin', 'peek'], ['insert'], 24, seed, 12));
  });

  it("the trace's result is the heap's own final answer", () => {
    expectFinalAnswer(heap, heap.defaultOps);
  });
});

// ---------------------------------------------------------------- input

describe('structure input (all five topics)', () => {
  it('empty or invalid operations give a message and no steps', () => {
    for (const structure of structures) {
      for (const bad of ['', '   ', 'jump 5', `${structure.operations[0].name} 500`]) {
        const parsed = parseOps(bad, structure.operations);
        expect(parsed.error, `${structure.id}: "${bad}"`).toBeTruthy();
        expect(parsed.ops).toBeUndefined();
      }
    }
  });
});
