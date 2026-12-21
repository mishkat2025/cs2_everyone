// Trace adapters of the linear pack: each trace says the same as the page's own steps (the shared contract),
// its result is the generator's own final answer, and after every operation the structure is checked against
// an independent model written here (a plain array, a JavaScript Map, a sorted set), not the pack's own helpers.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { parseOps, type Op, type Step, type Structure } from '../../structures/types';
import { structures } from './index';
import type { RingState } from './logic/circularQueue';
import type { DequeState } from './logic/deque';
import type { DllState } from './logic/dll';
import type { ArrayState } from './logic/dynamicArray';
import type { LruState } from './logic/lru';
import type { SkipState } from './logic/skipList';
import { circularQueueTrace, dequeTrace, dllTrace, dynamicArrayTrace, linearTraces, lruTrace, skipListTrace } from './trace';

const find = (id: string) => structures.find((structure) => structure.id === id)!;

function play<S>(id: string, text: string): { ops: Op[]; steps: Step<S>[] } {
  const { ops, error } = parseOps(text, find(id).operations);
  if (!ops) throw new Error(error);
  return { ops, steps: find(id).run(ops) as Step<S>[] };
}

/** For each operation: its last step's state, whether it was refused, and its latest result. */
function afterEach<S>(steps: Step<S>[], count: number) {
  const out: { state: S; refused: boolean; result?: string }[] = [];
  for (let op = 0; op < count; op++) {
    const own = steps.filter((step) => step.op === op);
    expect(own.length, `operation ${op} has steps`).toBeGreaterThan(0);
    out.push({ state: own.at(-1)!.state, refused: own.some((step) => step.error), result: own.filter((step) => step.result).at(-1)?.result });
  }
  return out;
}

/** A small repeatable random number source: random(n) gives 0 to n - 1. */
function seeded(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s % n;
  };
}

/** Random operation lists for one structure, each within the page's limit of 24. */
function randomRuns(seed: number, runs: number, make: (random: (n: number) => number) => string) {
  const random = seeded(seed);
  return Array.from({ length: runs }, () => Array.from({ length: 24 }, () => make(random)).join(', '));
}

const defaults = (id: string) => [find(id).defaultOps, ...find(id).presets.map((preset) => preset.ops)];

// ---------------------------------------------------------------- dynamic array

describe('dynamic-array (dynamic array) trace', () => {
  const ID = 'dynamic-array';

  it.each([
    ['default', find(ID).defaultOps],
    ['seventeen appends', Array.from({ length: 17 }, (_, i) => `append ${i + 1}`).join(', ')],
    ['out of range', 'append 4, append 6, get 2, insert 5 9, pop, pop, pop'],
  ])('keeps the contract: %s', (_, text) => {
    const { ops, steps } = play<ArrayState>(ID, text);
    expectTraceContract(dynamicArrayTrace(ops, steps), ID, steps.map((step) => step.state));
  });

  /** Independent check after every operation: size <= capacity, capacity doubles from 2 up to 32, contents. */
  function check(text: string) {
    const { ops, steps } = play<ArrayState>(ID, text);
    const ref: number[] = [];
    let capacity = 2;
    afterEach(steps, ops.length).forEach(({ state, refused, result }, i) => {
      const op = ops[i];
      let expectRefused = false;
      let expectResult: string | undefined;
      if (op.name === 'append' || op.name === 'insert') {
        const at = op.name === 'append' ? ref.length : op.value!;
        const value = op.name === 'append' ? op.value! : op.value2!;
        if (at > ref.length || (ref.length === capacity && capacity === 32)) expectRefused = true;
        else {
          if (ref.length === capacity) capacity *= 2;
          if (op.name === 'insert') expectResult = `insert ${at} ${value}: ${ref.length - at} moved`;
          ref.splice(at, 0, value);
        }
      } else if (op.name === 'pop') {
        if (ref.length === 0) expectRefused = true;
        else expectResult = `pop returns ${ref.pop()}`;
      } else {
        if (op.value! >= ref.length) expectRefused = true;
        else expectResult = `get ${op.value} returns ${ref[op.value!]}`;
      }
      expect(refused, `refused after ${i}`).toBe(expectRefused);
      expect(result).toBe(expectResult);
      expect(state.size).toBeLessThanOrEqual(state.slots.length);
      expect(state.slots.length).toBe(capacity);
      expect([2, 4, 8, 16, 32]).toContain(state.slots.length);
      expect(state.size).toBe(ref.length);
      expect(state.slots.slice(0, state.size).map((slot) => slot?.value)).toEqual(ref);
      // A popped slot keeps its value for its own step, drawn as removed.
      expect(state.slots.slice(state.size).every((slot) => slot === undefined || slot.state === 'removed')).toBe(true);
      expect(state.old === undefined || state.old.freed).toBe(true);
    });
    return { ops, steps, ref, capacity };
  }

  it.each([
    ["the array is full when insert 0 comes (grow, then shift), popped to empty and once more", "append 1, append 2, insert 0 9, pop, pop, pop, pop"],
    ["grows from 16 to 32 slots, then pops, gets and inserts at the edges", "append 1, append 2, append 3, append 4, append 5, append 6, append 7, append 8, append 9, append 10, append 11, append 12, append 13, append 14, append 15, append 16, append 17, get 16, get 17, insert 17 5, insert 19 5, pop, get 16"],
  ])('after every operation, edge case: %s', (_, text) => {
    check(text);
  });

  it('after every operation: size <= capacity, capacity doubles from 2, contents match a plain array', () => {
    for (const text of defaults(ID)) check(text);
    const runs = randomRuns(11, 150, (random) => {
      const pick = random(5);
      if (pick < 2) return `append ${1 + random(99)}`;
      if (pick === 2) return 'pop';
      if (pick === 3) return `get ${random(8)}`;
      return `insert ${random(8)} ${1 + random(99)}`;
    });
    for (const text of runs) check(text);
  });

  it("the result is the generator's own final answer", () => {
    for (const text of defaults(ID)) {
      const { ops, steps, ref, capacity } = check(text);
      const trace = dynamicArrayTrace(ops, steps);
      expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
      expect(trace.result.summary).toContain(ref.length ? `holds ${ref.join(', ')}: size ${ref.length}, capacity ${capacity}.` : `empty, with capacity ${capacity}.`);
      expect(trace.result.stats.copies).toBe(steps.at(-1)!.state.copies);
      expect(trace.result.stats.operations).toBe(ops.length);
    }
  });
});

// ---------------------------------------------------------------- doubly linked list

describe('doubly-linked-list (doubly linked list) trace', () => {
  const ID = 'doubly-linked-list';

  it.each([
    ['default', find(ID).defaultOps],
    ['remove from the middle', 'addLast 1, addLast 2, addLast 3, addLast 4, addLast 5, remove 3, remove 4'],
    ['value not there', 'addFirst 4, addFirst 9, addFirst 6, search 7, remove 7'],
  ])('keeps the contract: %s', (_, text) => {
    const { ops, steps } = play<DllState>(ID, text);
    expectTraceContract(dllTrace(ops, steps), ID, steps.map((step) => step.state));
  });

  /** Checks the pointers of one state and returns the values from head to tail. */
  function pointers(state: DllState): number[] {
    const byId = new Map(state.nodes.map((node) => [node.id, node]));
    const forwards: number[] = [];
    const seen = new Set<number>();
    let last: number | null = null;
    for (let id = state.head; id !== null; ) {
      expect(seen.has(id), 'no cycle').toBe(false);
      seen.add(id);
      const a = byId.get(id)!;
      expect(a, 'every pointer leads to a drawn node').toBeDefined();
      // a.prev is the node walked from, so b.prev.next === b for every b; and a.next.prev === a below.
      expect(a.prev).toBe(last);
      if (a.next !== null) expect(byId.get(a.next)!.prev).toBe(a.id);
      forwards.push(a.value);
      last = id;
      id = a.next;
    }
    expect(state.tail).toBe(last);
    if (state.head !== null) expect(byId.get(state.head)!.prev).toBeNull();
    if (state.tail !== null) expect(byId.get(state.tail)!.next).toBeNull();
    const backwards: number[] = [];
    const back = new Set<number>();
    for (let id = state.tail; id !== null; id = byId.get(id)!.prev) {
      expect(back.has(id), 'no cycle backwards').toBe(false);
      back.add(id);
      backwards.push(byId.get(id)!.value);
    }
    expect(backwards).toEqual([...forwards].reverse());
    return forwards;
  }

  function check(text: string) {
    const { ops, steps } = play<DllState>(ID, text);
    const ref: number[] = [];
    afterEach(steps, ops.length).forEach(({ state, refused, result }, i) => {
      const op = ops[i];
      const x = op.value!;
      let expectRefused = false;
      let expectResult: string | undefined;
      if (op.name === 'addFirst' || op.name === 'addLast') {
        if (ref.length === 7) expectRefused = true;
        else if (op.name === 'addFirst') ref.unshift(x);
        else ref.push(x);
      } else if (op.name === 'removeFirst' || op.name === 'removeLast') {
        if (ref.length === 0) expectRefused = true;
        else expectResult = `${op.name} returns ${op.name === 'removeFirst' ? ref.shift() : ref.pop()}`;
      } else if (op.name === 'search') {
        expectResult = `search ${x}: ${ref.includes(x) ? 'found' : 'not found'}`;
      } else {
        const at = ref.indexOf(x);
        if (at !== -1) ref.splice(at, 1);
        expectResult = `remove ${x}: ${at === -1 ? 'not found' : 'removed'}`;
      }
      expect(refused, `refused after ${i}`).toBe(expectRefused);
      expect(result).toBe(expectResult);
      expect(pointers(state)).toEqual(ref);
    });
    return { ops, steps, ref };
  }

  it.each([
    ["duplicates, the first match removed, emptied from both ends and once more", "addLast 5, addLast 5, addFirst 5, remove 5, removeLast, removeFirst, removeFirst, remove 5, search 5"],
    ["an eighth node is refused, then the middle and both ends are removed", "addLast 1, addLast 2, addLast 3, addLast 4, addLast 5, addLast 6, addLast 7, addFirst 8, remove 4, removeFirst, removeLast, search 4, search 6"],
  ])('after every operation, edge case: %s', (_, text) => {
    check(text);
  });

  it('after every operation: next and prev agree, the ends are null, both walks agree, no cycle, contents match', () => {
    for (const text of defaults(ID)) check(text);
    const runs = randomRuns(23, 150, (random) => {
      const names = ['addFirst', 'addLast', 'addLast', 'removeFirst', 'removeLast', 'remove', 'search'];
      const name = names[random(names.length)];
      return name.startsWith('add') || name === 'remove' || name === 'search' ? `${name} ${1 + random(9)}` : name;
    });
    for (const text of runs) check(text);
  });

  it('the text version names every pointer that changes, old to new', () => {
    const { ops, steps } = play<DllState>(ID, 'addLast 12, addLast 8, addLast 3, remove 8');
    const sentences = dllTrace(ops, steps).steps.map((step) => step.a11y);
    expect(sentences.some((s) => s.includes("12's next 8 → 3"))).toBe(true);
    expect(sentences.some((s) => s.includes("3's prev 8 → 12"))).toBe(true);
    expect(sentences.some((s) => s.includes('tail 8 → 3'))).toBe(true);
    // The same value twice: head moving from one 5 to the other is not said as "5 → 5".
    const twice = play<DllState>(ID, 'addLast 5, addFirst 5');
    const said = dllTrace(twice.ops, twice.steps).steps.map((step) => step.a11y);
    expect(said.some((s) => s.includes('head from one 5 to another 5'))).toBe(true);
    expect(said.some((s) => /(head|tail) 5 → 5/.test(s))).toBe(false);
  });

  it("the result is the generator's own final answer", () => {
    for (const text of defaults(ID)) {
      const { ops, steps, ref } = check(text);
      const trace = dllTrace(ops, steps);
      expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
      expect(trace.result.summary).toContain(ref.length ? `reads ${ref.join(', ')}.` : 'The list is empty');
    }
  });
});

// ---------------------------------------------------------------- deque

describe('deque trace', () => {
  const ID = 'deque';

  it.each([
    ['default', find(ID).defaultOps],
    ['wrap round the front', 'pushFront 1, pushFront 2, pushFront 3, pushFront 4, popBack, popBack, popBack, popBack'],
  ])('keeps the contract: %s', (_, text) => {
    const { ops, steps } = play<DequeState>(ID, text);
    expectTraceContract(dequeTrace(ops, steps), ID, steps.map((step) => step.state));
  });

  const read = (state: DequeState) => Array.from({ length: state.size }, (_, i) => state.slots[(state.front + i) % 8]?.value);

  function check(text: string) {
    const { ops, steps } = play<DequeState>(ID, text);
    const ref: number[] = [];
    afterEach(steps, ops.length).forEach(({ state, refused, result }, i) => {
      const op = ops[i];
      let expectRefused = false;
      let expectResult: string | undefined;
      if (op.name.startsWith('push')) {
        if (ref.length === 8) expectRefused = true;
        else if (op.name === 'pushFront') ref.unshift(op.value!);
        else ref.push(op.value!);
      } else if (ref.length === 0) expectRefused = true;
      else expectResult = `${op.name} returns ${op.name === 'popFront' ? ref.shift() : ref.pop()}`;
      expect(refused, `refused after ${i}`).toBe(expectRefused);
      expect(result).toBe(expectResult);
      expect(state.size).toBe(ref.length);
      expect(read(state)).toEqual(ref);
      expect(state.back).toBe((state.front + state.size) % 8);
    });
    return { ops, steps, ref };
  }

  it.each([
    ["filled to 8 from both ends, a ninth refused, emptied from alternate ends and once more", "pushFront 1, pushBack 2, pushFront 3, pushBack 4, pushFront 5, pushBack 6, pushFront 7, pushBack 8, pushBack 9, popFront, popBack, popFront, popBack, popFront, popBack, popFront, popBack, popFront, popBack"],
    ["both pointers wrap round more than once", "pushBack 1, pushBack 2, pushBack 3, pushBack 4, pushBack 5, pushBack 6, popFront, popFront, popFront, popFront, popFront, pushBack 7, pushBack 8, pushBack 9, pushBack 10, popFront, popFront, popFront, popFront, popBack, popBack"],
  ])('after every operation, edge case: %s', (_, text) => {
    check(text);
  });

  it('after every operation: contents match a plain array pushed and popped at both ends', () => {
    for (const text of defaults(ID)) check(text);
    const names = ['pushFront', 'pushBack', 'popFront', 'popBack'];
    for (const text of randomRuns(31, 150, (random) => {
      const name = names[random(4)];
      return name.startsWith('push') ? `${name} ${1 + random(99)}` : name;
    }))
      check(text);
  });

  it("the result is the generator's own final answer", () => {
    for (const text of defaults(ID)) {
      const { ops, steps, ref } = check(text);
      const trace = dequeTrace(ops, steps);
      expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
      expect(trace.result.summary).toContain(ref.length ? `holds ${ref.join(', ')}:` : 'The deque is empty');
    }
  });
});

// ---------------------------------------------------------------- circular queue

describe('circular-queue (circular queue) trace', () => {
  const ID = 'circular-queue';

  it.each([
    ['default', find(ID).defaultOps],
    ['wrap round', 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, dequeue, dequeue, dequeue, dequeue, enqueue 6, enqueue 7, enqueue 8, enqueue 9, dequeue, dequeue'],
  ])('keeps the contract: %s', (_, text) => {
    const { ops, steps } = play<RingState>(ID, text);
    expectTraceContract(circularQueueTrace(ops, steps), ID, steps.map((step) => step.state));
  });

  function check(text: string) {
    const { ops, steps } = play<RingState>(ID, text);
    const ref: number[] = [];
    afterEach(steps, ops.length).forEach(({ state, refused, result }, i) => {
      const op = ops[i];
      let expectRefused = false;
      let expectResult: string | undefined;
      // Eight slots, one always kept free: at most 7 values.
      if (op.name === 'enqueue') {
        if (ref.length === 7) expectRefused = true;
        else ref.push(op.value!);
      } else if (ref.length === 0) expectRefused = true;
      else expectResult = op.name === 'dequeue' ? `dequeue returns ${ref.shift()}` : `peek returns ${ref[0]}`;
      expect(refused, `refused after ${i}`).toBe(expectRefused);
      expect(result).toBe(expectResult);
      expect(state.slots.length).toBe(8);
      for (const index of [state.front, state.rear]) {
        expect(Number.isInteger(index) && index >= 0 && index < 8).toBe(true);
      }
      const count = (((state.rear - state.front) % 8) + 8) % 8;
      expect(count).toBeLessThanOrEqual(7);
      expect(count).toBe(ref.length);
      // The pointers have moved on once per value in and once per value out.
      expect(state.rearMoves % 8).toBe(state.rear);
      expect(state.frontMoves % 8).toBe(state.front);
      expect(state.rearMoves - state.frontMoves).toBe(ref.length);
      const inside = Array.from({ length: count }, (_, k) => (state.front + k) % 8);
      expect(inside.map((slot) => state.slots[slot]?.value)).toEqual(ref);
      // Every other slot is empty, or holds the value just taken out, drawn as removed.
      state.slots.forEach((cell, slot) => {
        if (!inside.includes(slot)) expect(cell === undefined || cell.state === 'removed').toBe(true);
      });
    });
    return { ops, steps, ref };
  }

  it.each([
    ["filled to 7, an eighth refused, then a dequeue and a peek", "enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, enqueue 6, enqueue 7, enqueue 8, dequeue, peek"],
    ["full again after wrapping round, emptied, then refusals", "enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, dequeue, dequeue, dequeue, dequeue, enqueue 6, enqueue 7, enqueue 8, enqueue 9, enqueue 10, enqueue 11, enqueue 12, dequeue, dequeue, dequeue, dequeue, dequeue, dequeue, dequeue, peek"],
  ])('after every operation, edge case: %s', (_, text) => {
    check(text);
  });

  it('after every operation: front, rear and count agree with 8 slots, contents and refusals match a plain array', () => {
    for (const text of defaults(ID)) check(text);
    for (const text of randomRuns(47, 150, (random) => (random(2) ? `enqueue ${1 + random(99)}` : random(3) ? 'dequeue' : 'peek'))) check(text);
  });

  it("the result is the generator's own final answer", () => {
    for (const text of defaults(ID)) {
      const { ops, steps, ref } = check(text);
      const trace = circularQueueTrace(ops, steps);
      expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
      expect(trace.result.summary).toContain(ref.length ? `holds ${ref.join(', ')}:` : 'The queue is empty');
    }
  });
});

// ---------------------------------------------------------------- LRU cache

describe('lru-cache (LRU cache) trace', () => {
  const ID = 'lru-cache';

  it.each([
    ['default', find(ID).defaultOps],
    ['change a value', 'put 1 10, put 2 20, put 1 11, get 1, put 2 22, get 2'],
  ])('keeps the contract: %s', (_, text) => {
    const { ops, steps } = play<LruState>(ID, text);
    expectTraceContract(lruTrace(ops, steps), ID, steps.map((step) => step.state));
  });

  function check(text: string) {
    const { ops, steps } = play<LruState>(ID, text);
    // A Map keeps keys in insertion order: re-inserting on use moves a key to the newest end.
    const ref = new Map<number, number>();
    let hits = 0;
    let misses = 0;
    let evictions = 0;
    afterEach(steps, ops.length).forEach(({ state, refused, result }, i) => {
      const op = ops[i];
      const key = op.value!;
      if (op.name === 'get') {
        if (ref.has(key)) {
          hits++;
          const value = ref.get(key)!;
          ref.delete(key);
          ref.set(key, value);
          expect(result).toBe(`get ${key} returns ${value}`);
        } else {
          misses++;
          expect(result).toBe(`get ${key} returns −1`);
        }
      } else if (ref.has(key)) {
        ref.delete(key);
        ref.set(key, op.value2!);
      } else {
        if (ref.size === 4) {
          ref.delete(ref.keys().next().value!);
          evictions++;
        }
        ref.set(key, op.value2!);
      }
      expect(refused).toBe(false);
      const newestFirst = [...ref.entries()].reverse();
      expect(state.order.map((node) => [node.key, node.value])).toEqual(newestFirst);
      expect(state.order.length).toBeLessThanOrEqual(state.capacity);
      expect(state.entries.map((entry) => entry.key)).toEqual([...ref.keys()].sort((a, b) => a - b));
      expect({ hits: state.hits, misses: state.misses, evictions: state.evictions }).toEqual({ hits, misses, evictions });
    });
    return { ops, steps, ref };
  }

  it.each([
    ["the least recently used key is used just before an eviction, a key is updated, an evicted key is missed", "put 1 1, put 2 2, put 3 3, put 4 4, get 1, put 5 5, put 3 33, get 2, get 1"],
    ["the front key is put and got again, evictions in a row", "put 1 1, put 1 2, get 1, get 1, put 2 2, put 3 3, put 4 4, put 5 5, put 6 6, put 7 7, get 1, get 2, get 3, get 4"],
  ])('after every operation, edge case: %s', (_, text) => {
    check(text);
  });

  it('after every operation: recency order, contents, hits, misses and evictions match a Map re-inserted on use', () => {
    for (const text of defaults(ID)) check(text);
    for (const text of randomRuns(59, 150, (random) => (random(2) ? `get ${1 + random(7)}` : `put ${1 + random(7)} ${1 + random(99)}`))) check(text);
  });

  it("the result is the generator's own final answer", () => {
    for (const text of defaults(ID)) {
      const { ops, steps, ref } = check(text);
      const trace = lruTrace(ops, steps);
      const last = steps.at(-1)!.state;
      expect(trace.steps.at(-1)!.change).toBe(last);
      expect(trace.result.stats).toMatchObject({ hits: last.hits, misses: last.misses, evictions: last.evictions });
      const newestFirst = [...ref.entries()].reverse().map(([key, value]) => `${key}: ${value}`);
      expect(trace.result.summary).toContain(`holds ${newestFirst.join(', ')}, ${ref.size} of 4.`);
    }
  });
});

// ---------------------------------------------------------------- skip list

describe('skip-list (skip list) trace', () => {
  const ID = 'skip-list';

  it.each([
    ['default', find(ID).defaultOps],
    ['build, search, delete', 'insert 12, insert 5, insert 20, insert 9, insert 16, search 16, delete 12'],
    ['insert twice', 'insert 8, insert 3, insert 8, delete 8, delete 8'],
  ])('keeps the contract: %s', (_, text) => {
    const { ops, steps } = play<SkipState>(ID, text);
    expectTraceContract(skipListTrace(ops, steps), ID, steps.map((step) => step.state));
  });

  /** One level read by following its pointers from head, written here rather than taken from the pack. */
  function level(state: SkipState, n: number): number[] {
    const out: number[] = [];
    let at: SkipState['links'][number]['from'] = 'head';
    for (let guard = 0; guard <= state.towers.length; guard++) {
      const link = state.links.find((l) => l.from === at && l.level === n);
      expect(link, `pointer ${String(at)} on level ${n}`).toBeDefined();
      if (link!.to === null) return out;
      const tower = state.towers.find((t) => t.id === link!.to);
      expect(tower!.height).toBeGreaterThan(n);
      out.push(tower!.value);
      at = link!.to;
    }
    throw new Error(`level ${n} has a cycle`);
  }

  const isSubsequence = (small: number[], big: number[]) => {
    let j = 0;
    for (const value of big) if (value === small[j]) j++;
    return j === small.length;
  };

  function check(text: string) {
    const { ops, steps } = play<SkipState>(ID, text);
    const ref = new Set<number>();
    afterEach(steps, ops.length).forEach(({ state, refused, result }, i) => {
      const op = ops[i];
      const x = op.value!;
      let expectRefused = false;
      if (op.name === 'search') expect(result).toBe(`search ${x}: ${ref.has(x) ? 'found' : 'not found'}`);
      else if (op.name === 'insert') {
        if (ref.has(x)) expect(result).toBe(`insert ${x}: already there`);
        else if (ref.size === 12) expectRefused = true;
        else {
          ref.add(x);
          expect(result).toMatch(new RegExp(`^insert ${x}: height [1-4]$`));
        }
      } else {
        expect(result).toBe(`delete ${x}: ${ref.has(x) ? 'deleted' : 'not found'}`);
        ref.delete(x);
      }
      expect(refused, `refused after ${i}`).toBe(expectRefused);
      const levels = [0, 1, 2, 3].map((n) => level(state, n));
      for (const values of levels) expect(values).toEqual([...values].sort((a, b) => a - b).filter((v, k, all) => k === 0 || all[k - 1] !== v));
      for (let n = 1; n < 4; n++) expect(isSubsequence(levels[n], levels[n - 1]), `level ${n} inside level ${n - 1}`).toBe(true);
      expect(levels[0]).toEqual([...ref].sort((a, b) => a - b));
    });
    return { ops, steps, ref };
  }

  it.each([
    ["twelve values, a thirteenth refused, a value already there accepted, then deleted down to empty", "insert 1, insert 8, insert 3, insert 10, insert 5, insert 12, insert 7, insert 2, insert 9, insert 4, insert 11, insert 6, insert 13, insert 5, delete 1, delete 2, delete 3, delete 4, delete 5, delete 6, delete 7, delete 8, delete 9, delete 10"],
    ["deleted to empty, deleted again, and built again", "insert 5, insert 3, delete 5, delete 3, delete 3, search 3, insert 3, insert 4, search 4, delete 4, search 4"],
  ])('after every operation, edge case: %s', (_, text) => {
    check(text);
  });

  it('after every operation: every level is sorted and inside the one below, level 0 is the set, searches match', () => {
    for (const text of defaults(ID)) check(text);
    for (const text of randomRuns(67, 150, (random) => `${['insert', 'insert', 'search', 'delete'][random(4)]} ${1 + random(30)}`)) check(text);
  });

  it('the text version names every pointer that changes, old to new', () => {
    const { ops, steps } = play<SkipState>(ID, 'insert 10, insert 20, delete 10');
    const sentences = skipListTrace(ops, steps).steps.map((step) => step.a11y);
    expect(sentences.some((s) => s.includes("head's level-0 pointer null → 10"))).toBe(true);
    expect(sentences.some((s) => s.includes("head's level-0 pointer 10 → 20"))).toBe(true);
  });

  it("the result is the generator's own final answer", () => {
    for (const text of defaults(ID)) {
      const { ops, steps, ref } = check(text);
      const trace = skipListTrace(ops, steps);
      expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
      const sorted = [...ref].sort((a, b) => a - b);
      expect(trace.result.summary).toContain(sorted.length ? `Level 0 holds ${sorted.join(', ')};` : 'The list is empty');
      // The pointers checked in total are the sum of each operation's own count.
      const perOp = afterEach(steps, ops.length);
      const lastChecks = ops.map((_, op) => steps.filter((step) => step.op === op).at(-1)!.state.checks);
      expect(perOp.length).toBe(ops.length);
      expect(trace.result.stats.pointersChecked).toBe(lastChecks.reduce((a, b) => a + b, 0));
    }
  });
});

// ---------------------------------------------------------------- every topic

describe('linear pack traces: every topic, every example, and input', () => {
  it('has an adapter for every topic in the pack, and each keeps the contract on every example', () => {
    expect(Object.keys(linearTraces).sort()).toEqual(structures.map((s: Structure) => s.id).sort());
    for (const structure of structures) {
      for (const text of defaults(structure.id)) {
        const { ops, steps } = play<unknown>(structure.id, text);
        expectTraceContract(linearTraces[structure.id](ops, steps), structure.id, steps.map((step) => step.state));
      }
    }
  });

  it('empty and invalid operations give a readable message and no operations to play', () => {
    for (const structure of structures) {
      for (const text of ['', '   ', 'fly 5', `${structure.operations[0].name} 1000`, `${structure.operations[0].name} x y z`]) {
        const parsed = parseOps(text, structure.operations);
        expect(parsed.ops, `${structure.id}: "${text}"`).toBeUndefined();
        expect(parsed.error!.length).toBeGreaterThan(10);
      }
    }
  });
});
