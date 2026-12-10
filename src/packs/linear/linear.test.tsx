// Tests for the linear pack. Each structure is checked against a published
// example or an independent model (a plain list, a set, a JavaScript Map),
// then every structure's code, steps and page are checked the same way.
// The code samples themselves were compiled and run outside the repository.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, parseCode, type Language } from '../../dsa/code';
import { parseOps, type Structure } from '../../structures/types';
import { structures, topics } from './index';
import { amortisedCost, type ArrayState } from './logic/dynamicArray';
import { readBothWays, type DllState } from './logic/dll';
import { dequeValues, type DequeState } from './logic/deque';
import { ringValues, type RingState } from './logic/circularQueue';
import { lruKeys, runLru, type LruState } from './logic/lru';
import { COIN_SEED, nextCoin, levelValues, type SkipState } from './logic/skipList';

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

const lastState = <S,>(structure: Structure, text: string) => play(structure, text).at(-1)!.state as S;

describe('dynamic array', () => {
  const array = find('dynamic-array');
  const values = (state: ArrayState) => state.slots.slice(0, state.size).map((slot) => slot!.value);
  const appends = (n: number) => Array.from({ length: n }, (_, i) => `append ${i + 1}`).join(', ');

  it('keeps the values in order', () => {
    const state = lastState<ArrayState>(array, 'append 7, append 3, append 9, insert 1 5, insert 0 2, insert 5 8, pop');
    expect(values(state)).toEqual([2, 7, 5, 3, 9]);
    expect(state.size).toBe(5);
  });

  it('doubles its capacity when full: 2, 4, 8, 16, 32', () => {
    const capacities = [1, 2, 3, 4, 5, 8, 9, 16, 17].map((n) => lastState<ArrayState>(array, appends(n)).slots.length);
    expect(capacities).toEqual([2, 2, 4, 4, 8, 8, 16, 16, 32]);
  });

  it('counts the copies: 2 + 4 + 8 + 16 = 30 for seventeen appends', () => {
    const state = lastState<ArrayState>(array, appends(17));
    expect(state.copies).toBe(30);
    expect(state.costs).toEqual([1, 1, 3, 1, 5, 1, 1, 1, 9, 1, 1, 1, 1, 1, 1, 1, 17]);
    // (17 writes + 30 copies) / 17 appends
    expect(amortisedCost(state)).toBeCloseTo(47 / 17);
  });

  it('never averages 3 or more steps per append', () => {
    for (let n = 1; n <= 24; n++) expect(amortisedCost(lastState<ArrayState>(array, appends(n)))).toBeLessThan(3);
  });

  it('reads, pops and reports bad indexes', () => {
    expect(results(array, 'append 4, append 6, get 1, get 0, pop, pop')).toEqual(['get 1 returns 6', 'get 0 returns 4', 'pop returns 6', 'pop returns 4']);
    expect(play(array, 'pop').at(-1)!.error).toBe(true);
    expect(play(array, 'append 1, get 1').at(-1)!.error).toBe(true);
    expect(play(array, 'append 1, insert 2 9').at(-1)!.error).toBe(true);
  });

  it('shows both arrays while it grows, and copies one value per step', () => {
    const steps = play(array, 'append 1, append 2, append 3');
    const growing = steps.filter((step) => (step.state as ArrayState).old);
    // Setting the new array aside, two copies, and throwing the old one away.
    expect(growing).toHaveLength(4);
    expect((growing[0].state as ArrayState).old!.slots).toHaveLength(2);
    expect((growing[0].state as ArrayState).slots).toHaveLength(4);
  });
});

describe('doubly linked list', () => {
  const list = find('doubly-linked-list');

  it('reads the same forwards and backwards after every step', () => {
    const text = 'addLast 12, addLast 8, addFirst 5, addLast 3, remove 8, removeFirst, addFirst 9, removeLast, remove 9, remove 12, addLast 1';
    const steps = play(list, text);
    steps.forEach((step, index) => {
      // Half-way through an operation the two directions disagree: that is the point of the picture.
      if (steps[index + 1]?.op === step.op) return;
      const { forwards, backwards } = readBothWays(step.state as DllState);
      expect(backwards).toEqual([...forwards].reverse());
    });
    expect(readBothWays(steps.at(-1)!.state as DllState).forwards).toEqual([1]);
  });

  it('adds and removes at both ends', () => {
    expect(readBothWays(lastState<DllState>(list, 'addFirst 2, addFirst 1, addLast 3, addLast 4')).forwards).toEqual([1, 2, 3, 4]);
    expect(results(list, 'addLast 1, addLast 2, addLast 3, removeFirst, removeLast, removeLast')).toEqual([
      'removeFirst returns 1',
      'removeLast returns 3',
      'removeLast returns 2',
    ]);
    const emptied = lastState<DllState>(list, 'addLast 1, removeLast');
    expect(emptied).toMatchObject({ head: null, tail: null });
  });

  it('removes the head, a middle node and the tail by value', () => {
    const after = (value: number) => readBothWays(lastState<DllState>(list, `addLast 1, addLast 2, addLast 3, addLast 4, remove ${value}`)).forwards;
    expect(after(1)).toEqual([2, 3, 4]);
    expect(after(3)).toEqual([1, 2, 4]);
    expect(after(4)).toEqual([1, 2, 3]);
    expect(after(9)).toEqual([1, 2, 3, 4]);
  });

  it('changes one pointer per step', () => {
    const steps = play(list, 'addLast 1, addLast 2, addLast 3, remove 2');
    const pointers = (state: DllState) => JSON.stringify([state.head, state.tail, state.nodes.map((node) => [node.id, node.next, node.prev])]);
    for (let i = 1; i < steps.length; i++) {
      if (steps[i].op !== steps[i - 1].op) continue;
      const before = JSON.parse(pointers(steps[i - 1].state as DllState)).flat(3);
      const after = JSON.parse(pointers(steps[i].state as DllState)).flat(3);
      if (before.length !== after.length) continue; // a node was made
      expect(after.filter((value: unknown, at: number) => value !== before[at]).length).toBeLessThanOrEqual(1);
    }
  });

  it('searches, and reports an empty list', () => {
    expect(results(list, 'addLast 4, addLast 9, search 9, search 7, remove 4, search 4')).toEqual([
      'search 9: found',
      'search 7: not found',
      'remove 4: removed',
      'search 4: not found',
    ]);
    expect(play(list, 'removeFirst').at(-1)!.error).toBe(true);
    expect(play(list, 'removeLast').at(-1)!.error).toBe(true);
  });
});

/** A small seeded random number generator, so the random tests repeat. */
function seeded(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return Math.floor((s / 2147483648) * n);
  };
}

describe('deque', () => {
  const dq = find('deque');
  const values = (state: DequeState) => dequeValues(state).map((cell) => cell.value);

  it('wraps front round to the last slot on the first pushFront', () => {
    const state = lastState<DequeState>(dq, 'pushFront 4');
    expect(state).toMatchObject({ front: 7, back: 0, size: 1 });
    expect(state.slots[7]?.value).toBe(4);
  });

  it('pops back from slot 0 by wrapping round to the last slot', () => {
    const steps = play(dq, 'pushFront 4, popBack');
    expect(steps.at(-2)!.state).toMatchObject({ back: 7, calc: 'back ← (0 − 1 + 8) mod 8 = 7' });
    expect(results(dq, 'pushFront 4, popBack')).toEqual(['popBack returns 4']);
  });

  it('agrees with a plain list on random runs, and keeps back = (front + size) mod 8', () => {
    const random = seeded(7);
    const names = ['pushFront', 'pushBack', 'popFront', 'popBack'];
    for (let run = 0; run < 200; run++) {
      const ops = Array.from({ length: 24 }, () => {
        const name = names[random(4)];
        return name.startsWith('push') ? `${name} ${1 + random(99)}` : name;
      });
      const model: number[] = [];
      const expected: string[] = [];
      for (const op of ops) {
        const [name, arg] = op.split(' ');
        if (name === 'pushFront' && model.length < 8) model.unshift(Number(arg));
        else if (name === 'pushBack' && model.length < 8) model.push(Number(arg));
        else if (name === 'popFront' && model.length) expected.push(`popFront returns ${model.shift()}`);
        else if (name === 'popBack' && model.length) expected.push(`popBack returns ${model.pop()}`);
      }
      const text = ops.join(', ');
      expect(results(dq, text)).toEqual(expected);
      const steps = play(dq, text);
      const end = steps.at(-1)!.state as DequeState;
      expect(values(end)).toEqual(model);
      for (const step of steps) {
        const state = step.state as DequeState;
        if (steps[steps.indexOf(step) + 1]?.op === step.op) continue;
        expect(state.back).toBe((state.front + state.size) % 8);
      }
    }
  });

  it('reports full and empty', () => {
    const fill = Array.from({ length: 8 }, (_, i) => `pushBack ${i + 1}`).join(', ');
    expect(play(dq, `${fill}, pushFront 9`).at(-1)).toMatchObject({ error: true });
    expect(lastState<DequeState>(dq, fill)).toMatchObject({ front: 0, back: 0, size: 8 });
    expect(play(dq, 'popFront').at(-1)!.error).toBe(true);
    expect(play(dq, 'popBack').at(-1)!.error).toBe(true);
  });
});

describe('circular queue', () => {
  const ring = find('circular-queue');

  it('holds 7 values in 8 slots and says why the 8th will not fit', () => {
    const seven = Array.from({ length: 7 }, (_, i) => `enqueue ${i + 1}`).join(', ');
    const full = lastState<RingState>(ring, seven);
    expect(full).toMatchObject({ front: 0, rear: 7 });
    expect(ringValues(full)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const last = play(ring, `${seven}, enqueue 8`).at(-1)!;
    expect(last.error).toBe(true);
    expect((last.state as RingState).checking).toBe('full');
  });

  it('tells empty apart with front = rear', () => {
    const last = play(ring, 'enqueue 7, dequeue, dequeue').at(-1)!;
    expect(last).toMatchObject({ error: true, state: { front: 1, rear: 1, checking: 'empty' } });
    expect(results(ring, 'enqueue 7, dequeue, dequeue, peek')).toEqual(['dequeue returns 7']);
  });

  it('wraps both pointers round and keeps turning the hands forwards', () => {
    const text = 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, dequeue, dequeue, dequeue, dequeue, enqueue 6, enqueue 7, enqueue 8, enqueue 9, dequeue, dequeue';
    const end = lastState<RingState>(ring, text);
    expect(end).toMatchObject({ front: 6, rear: 1, frontMoves: 6, rearMoves: 9 });
    expect(ringValues(end)).toEqual([7, 8, 9]);
  });

  it('agrees with a plain list of at most 7 values on random runs', () => {
    const random = seeded(11);
    for (let run = 0; run < 200; run++) {
      const ops = Array.from({ length: 24 }, () => {
        const r = random(5);
        return r < 3 ? `enqueue ${1 + random(99)}` : r === 3 ? 'dequeue' : 'peek';
      });
      const model: number[] = [];
      const expected: string[] = [];
      for (const op of ops) {
        const [name, arg] = op.split(' ');
        if (name === 'enqueue' && model.length < 7) model.push(Number(arg));
        else if (name === 'dequeue' && model.length) expected.push(`dequeue returns ${model.shift()}`);
        else if (name === 'peek' && model.length) expected.push(`peek returns ${model[0]}`);
      }
      const text = ops.join(', ');
      expect(results(ring, text)).toEqual(expected);
      const steps = play(ring, text);
      const end = steps.at(-1)!.state as RingState;
      expect(ringValues(end)).toEqual(model);
      expect(end.front).toBe(end.frontMoves % 8);
      expect(end.rear).toBe(end.rearMoves % 8);
    }
  });
});

describe('LRU cache', () => {
  const lru = find('lru-cache');
  const ops = (text: string) => parseOps(text, lru.operations).ops!;
  /** What each get returned, with the capacity given. */
  const gets = (text: string, capacity?: number) => {
    const latest = new Map<number, string>();
    for (const step of runLru(ops(text), capacity)) if (step.result?.startsWith('get')) latest.set(step.op, step.result);
    return [...latest.values()].map((result) => Number(result.split(' ').at(-1)!.replace('−', '-')));
  };

  it('matches the published LeetCode 146 example (capacity 2)', () => {
    // put(1,1) put(2,2) get(1) put(3,3) get(2) put(4,4) get(1) get(3) get(4)
    expect(gets('put 1 1, put 2 2, get 1, put 3 3, get 2, put 4 4, get 1, get 3, get 4', 2)).toEqual([1, -1, -1, 3, 4]);
  });

  it('keeps the most recently used first and throws out the oldest', () => {
    const end = lastState<LruState>(lru, 'put 1 10, put 2 20, put 3 30, get 1, put 4 40, put 5 50, get 2, get 3, put 1 15');
    expect(lruKeys(end)).toEqual([1, 3, 5, 4]);
    expect(end).toMatchObject({ hits: 2, misses: 1, evictions: 1 });
    expect(end.entries.map((entry) => entry.key)).toEqual([1, 3, 4, 5]);
    expect(end.order.find((node) => node.key === 1)!.value).toBe(15);
  });

  it('agrees with an independent model on random runs', () => {
    const random = seeded(5);
    for (let run = 0; run < 200; run++) {
      const text = Array.from({ length: 24 }, () => (random(2) ? `get ${1 + random(7)}` : `put ${1 + random(7)} ${1 + random(99)}`)).join(', ');
      // A JavaScript Map keeps keys in insertion order, so deleting and setting again moves a key to the end.
      const model = new Map<number, number>();
      const expected: number[] = [];
      for (const op of ops(text)) {
        const key = op.value!;
        if (op.name === 'get') {
          if (!model.has(key)) expected.push(-1);
          else {
            const value = model.get(key)!;
            model.delete(key);
            model.set(key, value);
            expected.push(value);
          }
        } else {
          model.delete(key);
          if (model.size === 4) model.delete(model.keys().next().value!);
          model.set(key, op.value2!);
        }
      }
      expect(gets(text)).toEqual(expected);
      const end = lastState<LruState>(lru, text);
      expect(lruKeys(end)).toEqual([...model.keys()].reverse());
      // Between operations nothing is left outside the list and no slot is left empty.
      expect(end.out).toBeUndefined();
      expect(end.order.map((node) => node.slot)).toEqual(end.order.map((_, i) => i + 1));
    }
  });

  it('lifts a node out and back in at the front, leaving its old slot empty meanwhile', () => {
    const steps = play(lru, 'put 1 10, put 2 20, put 3 30, get 1');
    const get = steps.filter((step) => step.op === 3).map((step) => step.state as LruState);
    expect(get.map((state) => state.out?.slot)).toEqual([undefined, 3, 0.5, undefined]);
    expect(get[1].order.map((node) => node.slot)).toEqual([1, 2]);
    expect(get[1].tailSlot).toBe(4);
    expect(lruKeys(get[3])).toEqual([1, 3, 2]);
  });
});

describe('skip list', () => {
  const skip = find('skip-list');
  const levels = (state: SkipState) => [0, 1, 2, 3].map((level) => levelValues(state, level));

  it('flips the coin computed independently in Python', () => {
    // s = (s * 75 + 74) % 65537 from seed 7, heads when odd.
    const flips: boolean[] = [];
    let seed = COIN_SEED;
    for (let i = 0; i < 12; i++) {
      const coin = nextCoin(seed);
      seed = coin.seed;
      flips.push(coin.heads);
    }
    expect(flips.map((heads) => (heads ? 'H' : 'T')).join('')).toBe('HHTHHTTTTHTT');
  });

  it('builds the towers the coin decides', () => {
    // Heights from the coin above: 3, 3, 1, 1, 1, 2.
    const end = lastState<SkipState>(skip, 'insert 12, insert 5, insert 20, insert 9, insert 30, insert 16');
    expect(end.towers.map((tower) => [tower.value, tower.height])).toEqual([[5, 3], [9, 1], [12, 3], [16, 2], [20, 1], [30, 1]]);
    expect(levels(end)).toEqual([[5, 9, 12, 16, 20, 30], [5, 12, 16], [5, 12], []]);
  });

  it('walks right while smaller and drops when not, then finds the value', () => {
    const steps = play(skip, 'insert 12, insert 5, insert 20, insert 9, insert 30, insert 16, search 16');
    const search = steps.filter((step) => step.op === 6);
    // Start; level 3 null; level 2: 5, 12, then null; level 1: 16 is not less; level 0: 16 is not less; found.
    expect(search.map((step) => step.line)).toEqual([1, 5, 4, 4, 5, 5, 5, 10]);
    expect(search.at(-1)!.result).toBe('search 16: found');
    expect((search.at(-1)!.state as SkipState).checks).toBe(6);
  });

  it('agrees with a sorted set on random runs, and every level stays a sorted sublist of the one below', () => {
    const random = seeded(3);
    for (let run = 0; run < 150; run++) {
      const names = ['insert', 'insert', 'search', 'delete'];
      const text = Array.from({ length: 24 }, () => `${names[random(4)]} ${1 + random(30)}`).join(', ');
      const model = new Set<number>();
      const expected: string[] = [];
      for (const part of text.split(', ')) {
        const [name, arg] = part.split(' ');
        const x = Number(arg);
        if (name === 'insert') {
          if (model.has(x)) expected.push(`insert ${x}: already there`);
          else if (model.size < 12) model.add(x);
        } else if (name === 'search') expected.push(`search ${x}: ${model.has(x) ? 'found' : 'not found'}`);
        else expected.push(`delete ${x}: ${model.delete(x) ? 'deleted' : 'not found'}`);
      }
      const steps = play(skip, text);
      const got = results(skip, text).filter((result) => !/height/.test(result));
      expect(got).toEqual(expected);
      const end = steps.at(-1)!.state as SkipState;
      const all = levels(end);
      expect(all[0]).toEqual([...model].sort((a, b) => a - b));
      for (let level = 1; level < 4; level++) {
        expect(all[level]).toEqual([...all[level]].sort((a, b) => a - b));
        for (const value of all[level]) expect(all[level - 1]).toContain(value);
      }
    }
  });

  it('refuses a thirteenth value', () => {
    const text = Array.from({ length: 13 }, (_, i) => `insert ${i + 1}`).join(', ');
    expect(play(skip, text).at(-1)!.error).toBe(true);
  });
});

// Checks on the steps themselves: what each step draws matches what its note says.
describe('steps match their notes', () => {
  it('dynamic array: each copy step copies one value into the same slot of the new array', () => {
    const steps = play(find('dynamic-array'), 'append 1, append 2, append 3, append 4, append 5').map((step) => step.state as ArrayState);
    let copies = 0;
    for (const [i, state] of steps.entries()) {
      if (!state.old || state.old.freed) continue;
      const slot = state.old.slots.findIndex((cell) => cell?.state === 'active');
      if (slot === -1) continue; // the step that sets the new array aside
      copies++;
      expect(state.slots[slot]).toEqual({ value: state.old.slots[slot]!.value, state: 'new' });
      expect(state.copies).toBe(steps[i - 1].copies + 1);
    }
    expect(copies).toBe(2 + 4);
  });

  it('dynamic array: the cost chart keeps one height for the whole run', () => {
    const steps = play(find('dynamic-array'), 'append 1, append 2, append 3, append 4, append 5, pop');
    expect(new Set(steps.map((step) => (step.state as ArrayState).tallest))).toEqual(new Set([5]));
    expect((find('dynamic-array').run([{ name: 'pop' }])[0].state as ArrayState).tallest).toBe(0);
  });

  it('dynamic array: inserting into an empty array does not talk about a last value', () => {
    const notes = play(find('dynamic-array'), 'insert 0 3').map((step) => step.note);
    expect(notes[0]).toMatch(/empty/);
    expect(notes.join(' ')).not.toMatch(/last value/);
  });

  it('doubly linked list: the picture keeps one size, room for the most nodes the run shows', () => {
    const steps = play(find('doubly-linked-list'), 'addLast 1, addLast 2, addLast 3, removeFirst, addFirst 4, addFirst 5');
    const most = Math.max(...steps.map((step) => (step.state as DllState).nodes.length));
    expect(most).toBe(4);
    for (const step of steps) expect((step.state as DllState).columns).toBe(most);
  });

  it('deque: pushes into an empty deque do not talk about a first or last value', () => {
    for (const text of ['pushFront 4', 'pushBack 4']) {
      const notes = play(find('deque'), text).map((step) => step.note).join(' ');
      expect(notes).toMatch(/empty/);
      expect(notes).not.toMatch(/first one|last value/);
    }
  });

  it('circular queue: the value count read from the pointers matches the filled slots after every operation', () => {
    const steps = play(find('circular-queue'), 'enqueue 1, enqueue 2, enqueue 3, dequeue, enqueue 4, enqueue 5, enqueue 6, enqueue 7, enqueue 8, enqueue 9, dequeue, dequeue');
    steps.forEach((step, index) => {
      if (steps[index + 1]?.op === step.op) return;
      const state = step.state as RingState;
      const filled = state.slots.filter((cell) => cell && cell.state !== 'removed').length;
      expect(ringValues(state)).toHaveLength(filled);
    });
  });

  it('LRU cache: every map entry points at a node that is drawn, in the list or under it', () => {
    const steps = play(find('lru-cache'), 'put 1 10, put 2 20, put 3 30, put 4 40, get 1, put 5 50, put 2 22, get 3, put 6 60');
    for (const step of steps) {
      const state = step.state as LruState;
      const drawn = new Set([...state.order.map((node) => node.id), ...(state.out ? [state.out.id] : [])]);
      for (const entry of state.entries) {
        if (entry.state === 'removed') expect(entry.node).toBeUndefined();
        else expect(drawn.has(entry.node!)).toBe(true);
      }
      // A node is never both in the list and lifted out of it.
      if (state.out) expect(state.order.some((node) => node.id === state.out!.id)).toBe(false);
    }
  });

  it('skip list: when a note says node moves right to a value, the node tag is on that value', () => {
    const steps = play(skip(), skip().defaultOps);
    let moves = 0;
    for (const step of steps) {
      const match = step.note.match(/node moves right to (\d+)/);
      if (!match) continue;
      moves++;
      const state = step.state as SkipState;
      const tower = state.towers.find((t) => t.id === state.cur!.at);
      expect(tower?.value).toBe(Number(match[1]));
    }
    expect(moves).toBeGreaterThan(5);
  });

  it('skip list: the default run builds towers of every height, 1 to 4', () => {
    const end = lastState<SkipState>(skip(), skip().defaultOps);
    expect(new Set(end.towers.map((tower) => tower.height))).toEqual(new Set([1, 2, 3, 4]));
    expect(levelValues(end, 3)).toEqual([28]);
    expect(levelValues(end, 0)).toEqual([4, 10, 17, 25, 28, 31, 38, 46]);
  });

  it('skip list: before any operation, head is drawn with all four pointers null', () => {
    const empty = renderToString(skip().render(undefined));
    // One slash (a null pointer) per level of head.
    expect(empty.match(/<line /g)).toHaveLength(4);
    expect(empty).toContain('The list is empty');
  });
});

function skip() {
  return find('skip-list');
}

describe.each(structures.map((structure) => [structure.name, structure] as const))('%s code', (_name, structure) => {
  const examples = [structure.defaultOps, ...structure.presets.map((preset) => preset.ops)];
  // Every pseudocode line a step can point at, across the examples on the page.
  const usedLines = new Set(examples.flatMap((text) => play(structure, text).map((step) => step.line)));

  it('opens on a run of a sensible length, and every example can be read', () => {
    const steps = play(structure, structure.defaultOps).length;
    expect(steps).toBeGreaterThanOrEqual(10);
    expect(steps).toBeLessThanOrEqual(120);
    for (const text of examples) expect(play(structure, text).length).toBeGreaterThan(0);
  });

  it('gives every step a note and a real line of pseudocode', () => {
    for (const text of examples) {
      for (const step of play(structure, text)) {
        expect(step.note.length).toBeGreaterThan(10);
        expect(step.note).not.toMatch(/undefined|NaN/);
      }
    }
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
    expect(lines.length).toBeLessThanOrEqual(75);
  });

  it('draws every step of every example', () => {
    for (const text of examples) {
      for (const step of play(structure, text)) expect(renderToString(structure.render(step.state)).length).toBeGreaterThan(200);
    }
    expect(renderToString(structure.render(undefined)).length).toBeGreaterThan(200);
  });
});

describe.each(topics.map((topic) => [topic.id, topic] as const))('page %s', (_id, topic) => {
  it('draws', () => {
    expect(renderToString(topic.render()).length).toBeGreaterThan(200);
  });

  it('has a short summary and sits under Linear', () => {
    expect(topic.group).toBe('Linear');
    expect(topic.summary.length).toBeLessThanOrEqual(180);
  });
});
