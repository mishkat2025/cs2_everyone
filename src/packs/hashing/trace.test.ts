// Trace adapters of the hashing pack: each trace says the same as the topic's own steps (the shared contract),
// its result is the generator's own answer, and the structure's invariants hold after every operation. The
// invariants are checked with independent models written here (a Map or Set of keys, the page's own hash formula
// written again, a breadth-first search over the union edges), never with the pack's own helpers.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { structureTrace } from '../../structures/trace';
import { parseOps, type Op, type Step } from '../../structures/types';
import { parseBloomOps, runBloom, type BloomOp } from './bloom';
import { runChaining, type ChainState } from './chaining';
import { chaining } from './chainingPage';
import { parseItems, runDedupe } from './hashSet';
import { runProbing, type ProbeState } from './probing';
import { probing } from './probingPage';
import { bloomTrace, chainingTrace, hashSetTrace, linkChange, pointerChanges, probingTrace, unionFindTrace } from './trace';
import { runUnionFind, type UfState } from './unionFind';
import { unionFind } from './unionFindPage';

const opsOf = (text: string, structure: { operations: Parameters<typeof parseOps>[1] }): Op[] => {
  const { ops, error } = parseOps(text, structure.operations);
  if (!ops) throw new Error(error);
  return ops;
};

/** The last step of each operation: the state once that operation is done. */
function afterEachOp<S>(steps: Step<S>[]): { op: number; step: Step<S> }[] {
  return steps.flatMap((step, i) => (steps[i + 1]?.op === step.op ? [] : [{ op: step.op, step }]));
}

// ---------------------------------------------------------------- Hash table: chaining

describe('hash-table-chaining trace (Hash table: chaining)', () => {
  const presets = [
    ...chaining.presets.map((preset) => [preset.label, preset.ops] as const),
    // Extra inputs: the 24th key passes load 1 at the 23-bucket cap (no third resize); deletes down to empty.
    ['24 keys: the table stops at 23 buckets', Array.from({ length: 24 }, (_, i) => `insert ${i}`).join(', ')],
    ['delete down to empty, then again', 'insert 3, delete 3, delete 3, search 3, insert 3, insert 8, delete 8, delete 3'],
    ['repeats and re-insert after delete', 'insert 1, insert 1, insert 6, insert 11, delete 6, insert 6, insert 16, insert 21, insert 26'],
  ] as const;

  it.each([
    ['default', chaining.defaultOps],
    ['everything in one bucket', 'insert 5, insert 10, insert 15, insert 20, search 5, search 25'],
    ['24 keys: the table stops at 23 buckets', Array.from({ length: 24 }, (_, i) => `insert ${i}`).join(', ')],
  ])('keeps the contract: %s', (_, text) => {
    const ops = opsOf(text, chaining);
    const steps = runChaining(ops);
    expectTraceContract(chainingTrace(ops, steps), 'hash-table-chaining', steps.map((step) => step.state));
  });

  it('the generic structure trace the page renders also keeps the contract', () => {
    const ops = opsOf(chaining.defaultOps, chaining);
    const steps = chaining.run(ops);
    expectTraceContract(structureTrace(chaining, ops, steps), 'hash-table-chaining', steps.map((step) => step.state));
  });

  it.each(presets)('invariants hold after every operation: %s', (_, text) => {
    const ops = opsOf(text, chaining);
    const steps = runChaining(ops);
    // Independent model: the set of keys, and the table size as the page defines growth (load > 1 -> 2m + 1, at most 23).
    const model = new Set<number>();
    let size = 5;
    const byOp = afterEachOp(steps);
    for (const { op, step } of byOp) {
      const { name, value } = ops[op];
      const key = value!;
      if (name === 'insert' && !model.has(key)) {
        model.add(key);
        if (model.size / size > 1 && size < 23) size = 2 * size + 1;
      }
      if (name === 'delete') model.delete(key);
      const state: ChainState = step.state;
      const live = state.buckets.map((chain) => chain.filter((node) => node.state !== 'removed').map((node) => node.key));
      expect(state.buckets.length, `size after ${op}`).toBe(size);
      // Every key is in bucket key mod size.
      live.forEach((chain, b) => chain.forEach((k) => expect(k % size, `key ${k}`).toBe(b)));
      // The keys equal the model, each once.
      const all = live.flat();
      expect(new Set(all).size).toBe(all.length);
      expect([...all].sort((a, b) => a - b)).toEqual([...model].sort((a, b) => a - b));
      // Load factor = count / buckets.
      expect(state.count).toBe(model.size);
      expect(state.count / state.buckets.length).toBeCloseTo(model.size / size, 10);
    }
    // Every key is in its right bucket on every step, during a resize too (the new table only holds placed keys).
    for (const step of steps) {
      step.state.buckets.forEach((chain, b) => chain.forEach((node) => expect(node.key % step.state.buckets.length).toBe(b)));
    }
  });

  it("the result is the generator's own final table", () => {
    const ops = opsOf(chaining.defaultOps, chaining);
    const steps = runChaining(ops);
    const trace = chainingTrace(ops, steps);
    const last = steps.at(-1)!.state;
    expect(trace.steps.at(-1)!.change).toBe(last);
    // Default: 12, 7, 22, 15, 3 then 9 grows the table to 11; 7 is deleted. 12, 22, 15, 3, 9 remain.
    expect(last.buckets.length).toBe(11);
    expect(trace.result.summary).toContain(`${last.count} keys in 11 buckets, load factor ${(last.count / 11).toFixed(2)}`);
    for (const key of [12, 22, 15, 3, 9]) expect(trace.result.summary).toContain(`bucket ${key % 11}:`);
    expect(trace.result.stats.resizes).toBe(1);
    expect(trace.result.stats.operations).toBe(ops.length);
  });

  it('names the link that changed when a node is put in front or unlinked', () => {
    const ops = opsOf('insert 4, insert 9, delete 4', chaining);
    const trace = chainingTrace(ops, runChaining(ops));
    const text = trace.steps.map((step) => step.a11y).join('\n');
    expect(text).toContain('Links: bucket 4 now links to 4, which links to nothing; before, bucket 4 linked to nothing.');
    expect(text).toContain('Links: bucket 4 now links to 9, which links to 4; before, bucket 4 linked to 4.');
    expect(text).toContain('Links: 9 now links to nothing instead of 4.');
    expect(linkChange([[{ text: '1', state: 'idle' }]])).toBeUndefined();
  });
});

// ---------------------------------------------------------------- Hash table: linear probing

/** Every key is reachable from its home slot along the probe sequence without passing an empty slot. */
function unreachable(state: ProbeState): number[] {
  const m = state.slots.length;
  const lost: number[] = [];
  state.slots.forEach((slot, at) => {
    // A key drawn once more after erase threw it away has no id: it is not in the table.
    if (slot.kind !== 'key' || slot.id === undefined) return;
    let i = slot.key! % m;
    for (let p = 0; p < m && i !== at; p++, i = (i + 1) % m) {
      const there = state.slots[i];
      if (there.kind === 'empty' || (there.kind === 'key' && there.id === undefined)) {
        lost.push(slot.key!);
        return;
      }
    }
  });
  return lost;
}

describe('hash-table-probing trace (Hash table: linear probing)', () => {
  it.each([
    ['default', probing.defaultOps],
    ['full table', 'insert 0, insert 11, insert 22, insert 33, insert 44, insert 55, insert 66, insert 77, insert 88, insert 99, insert 7, delete 44, insert 7'],
  ])('keeps the contract: %s', (_, text) => {
    const ops = opsOf(text, probing);
    const steps = runProbing(ops);
    expectTraceContract(probingTrace(ops, steps), 'hash-table-probing', steps.map((step) => step.state));
  });

  it('the generic structure trace the page renders also keeps the contract', () => {
    const ops = opsOf(probing.defaultOps, probing);
    const steps = probing.run(ops);
    expectTraceContract(structureTrace(probing, ops, steps), 'hash-table-probing', steps.map((step) => step.state));
  });

  // Every preset that deletes properly (with tombstones). "Without tombstones" breaks reachability on purpose.
  const proper = [
    ...probing.presets.filter((preset) => !/\berase\b/.test(preset.ops)).map((preset) => [preset.label, preset.ops] as const),
    // Extra inputs: a key found past a tombstone is not stored twice; deletes down to empty; a table of keys and
    // tombstones with no empty slot, then a full table that refuses a key.
    ['found past a tombstone, then deleted to empty', 'insert 9, insert 19, insert 29, delete 19, insert 29, search 29, delete 9, delete 29, search 29, insert 39, insert 19'],
    ['tombstones in a full table', 'insert 0, insert 10, insert 20, insert 30, insert 40, insert 50, insert 60, insert 70, insert 80, insert 90, delete 50, delete 0, insert 5, insert 50, insert 77, search 90, delete 77'],
    ['delete twice', 'insert 5, delete 5, delete 5, search 5, insert 5, delete 5'],
  ] as const;

  it.each(proper)('invariants hold after every operation: %s', (_, text) => {
    const ops = opsOf(text, probing);
    const steps = runProbing(ops);
    const model = new Set<number>();
    for (const { op, step } of afterEachOp(steps)) {
      const { name, value } = ops[op];
      const key = value!;
      if (name === 'insert' && !model.has(key) && model.size < 10) model.add(key);
      if (name === 'delete') model.delete(key);
      const state = step.state;
      expect(unreachable(state), `after ${op}`).toEqual([]);
      const keys = state.slots.filter((slot) => slot.kind === 'key').map((slot) => slot.key!);
      expect(new Set(keys).size).toBe(keys.length);
      expect([...keys].sort((a, b) => a - b)).toEqual([...model].sort((a, b) => a - b));
      expect(state.count).toBe(model.size);
      expect(state.tombs).toBe(state.slots.filter((slot) => slot.kind === 'tomb').length);
      // Load factor as the page shows it: keys (not tombstones) / slots.
      expect(state.count / state.slots.length).toBeCloseTo(model.size / 10, 10);
    }
  });

  it('the independent check catches what erase breaks, as the page means it to', () => {
    const ops = opsOf('insert 89, insert 18, insert 49, insert 58, insert 69, erase 49', probing);
    const steps = runProbing(ops);
    // 49 sat in slot 0 and 58 and 69 probed past it; emptying slot 0 cuts them off.
    expect(unreachable(steps.at(-1)!.state).sort()).toEqual([58, 69]);
  });

  it("the result is the generator's own final table", () => {
    const ops = opsOf(probing.defaultOps, probing);
    const steps = runProbing(ops);
    const trace = probingTrace(ops, steps);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
    // Textbook (Weiss): 89 -> 9, 18 -> 8, 49 -> 0, 58 -> 1, 69 -> 2; delete 49 leaves a tombstone in 0; 9 reuses it.
    expect(trace.result.summary).toContain('slot 0: 9; slot 1: 58; slot 2: 69; slot 8: 18; slot 9: 89.');
    expect(trace.result.summary).toContain('5 keys in 10 slots, load factor 0.50');
    expect(trace.steps.some((step) => step.a11y.includes('Slots probed so far: 9, 0, 1, 2.'))).toBe(true);
  });
});

// ---------------------------------------------------------------- Union-find

/** Root of x by following parent pointers, failing on a cycle. */
function rootIn(parent: number[], x: number): number {
  for (let hops = 0; hops <= parent.length; hops++) {
    if (parent[x] === x) return x;
    x = parent[x];
  }
  throw new Error('parent pointers form a cycle');
}

/** The groups from the union list alone, by breadth-first search over the union edges. */
function components(n: number, edges: [number, number][]): number[] {
  const near: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    near[a].push(b);
    near[b].push(a);
  }
  const label = Array(n).fill(-1);
  for (let s = 0; s < n; s++) {
    if (label[s] >= 0) continue;
    label[s] = s;
    const queue = [s];
    while (queue.length) for (const v of near[queue.shift()!]) if (label[v] < 0) queue.push(v), (label[v] = s);
  }
  return label;
}

describe('union-find trace (Union-find)', () => {
  it.each([
    ['default', unionFind.defaultOps],
    ['path compression', 'union 0 1, union 2 3, union 0 2, union 4 5, union 6 7, union 4 6, union 0 4, find 7, find 7'],
  ])('keeps the contract: %s', (_, text) => {
    const ops = opsOf(text, unionFind);
    const steps = runUnionFind(ops);
    expectTraceContract(unionFindTrace(ops, steps), 'union-find', steps.map((step) => step.state));
  });

  it('the generic structure trace the page renders also keeps the contract', () => {
    const ops = opsOf(unionFind.defaultOps, unionFind);
    const steps = unionFind.run(ops);
    expectTraceContract(structureTrace(unionFind, ops, steps), 'union-find', steps.map((step) => step.state));
  });

  it.each([
    ...unionFind.presets.map((preset) => [preset.label, preset.ops] as const),
    // Extra inputs: a chain of unions over all ten elements; a union of an element with itself; equal ranks.
    ['a chain over all ten', 'union 0 1, union 1 2, union 2 3, union 3 4, union 4 5, union 5 6, union 6 7, union 7 8, union 8 9, find 9, find 0, connected 9 0'],
    ['self-union and rank 2', 'union 3 3, find 3, connected 3 3, union 9 8, union 7 6, union 6 8, find 6, union 0 9, connected 0 7'],
    ['three levels, then finds', 'union 1 0, union 3 2, union 3 1, union 5 4, union 7 6, union 7 5, union 7 3, find 0, find 2, find 4, find 6'],
  ] as [string, string][])('invariants hold after every operation: %s', (_, text) => {
    const ops = opsOf(text, unionFind);
    const steps = runUnionFind(ops);
    const edges: [number, number][] = [];
    for (const { op, step } of afterEachOp(steps)) {
      const { name, value, value2 } = ops[op];
      if (name === 'union') edges.push([value!, value2!]);
      const state: UfState = step.state;
      const { parent, rank } = state;
      // A forest: every element reaches a root, with no cycle.
      const roots = parent.map((_, x) => rootIn(parent, x));
      // Rank: a parent's rank is above its child's, and a root of rank r has at least 2^r elements.
      parent.forEach((p, x) => p !== x && expect(rank[p], `rank of ${p} over ${x}`).toBeGreaterThan(rank[x]));
      parent.forEach((p, r) => p === r && expect(roots.filter((root) => root === r).length).toBeGreaterThanOrEqual(2 ** rank[r]));
      // Connectivity equals the reference built from the union list.
      const label = components(parent.length, edges);
      for (let a = 0; a < parent.length; a++) for (let b = 0; b < parent.length; b++) expect(roots[a] === roots[b]).toBe(label[a] === label[b]);
      // What the operation answered.
      if (name === 'find') expect(step.result).toBe(`find ${value} returns ${roots[value!]}`);
      if (name === 'connected') expect(step.result).toBe(`connected ${value} ${value2}: ${label[value!] === label[value2!] ? 'yes' : 'no'}`);
    }
  });

  it("the result is the generator's own final forest", () => {
    const ops = opsOf(unionFind.defaultOps, unionFind);
    const steps = runUnionFind(ops);
    const trace = unionFindTrace(ops, steps);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
    expect(trace.result.summary).toContain('4 sets at the end: {0, 1, 2, 3, 4, 5, 6}, {7}, {8}, {9}.');
    // Every pointer change the steps make is named in the explanation of the step that makes it.
    const why = trace.steps.map((step) => step.explain.why ?? '').join(' ');
    expect(why).toContain('Pointer change: parent[1]: 1 -> 0.');
    expect(pointerChanges([0, 1, 2], [0, 0, 2])).toEqual(['parent[1]: 1 -> 0']);
  });
});

// ---------------------------------------------------------------- Bloom filter

// The page's hash, written again from its description: FNV-1a over the bytes, then MurmurHash3's finaliser
// applied to (FNV-1a xor i) for the i-th function, and the remainder after dividing by m.
function independentBits(item: string, k: number, m: number): number[] {
  let h = 2166136261;
  for (const ch of item) h = Math.imul((h ^ ch.charCodeAt(0)) >>> 0, 0x01000193) >>> 0;
  const out: number[] = [];
  for (let i = 1; i <= k; i++) {
    let x = (h ^ i) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    out.push(x % m);
  }
  return out;
}

const bloomOps = (text: string): BloomOp[] => {
  const { ops, error } = parseBloomOps(text);
  if (!ops) throw new Error(error);
  return ops;
};

const BLOOM_PRESETS: [string, string, number, number][] = [
  ['a false positive', 'add cat, add dog, add owl, add fox, add emu, check dog, check bee, check ant', 24, 3],
  ['never a false negative', 'add 7, add 42, add owl, add 19, add kiwi, check 7, check 42, check owl, check 19, check kiwi', 24, 3],
  ['too full', 'add cat, add dog, add owl, add fox, add emu, add bee, add elk, add yak, check ant, check cow, check pig, check hen, check ram, check gnu', 16, 3],
  ['same items, 32 bits', 'add cat, add dog, add owl, add fox, add emu, check dog, check bee, check ant', 32, 3],
  ['one hash function', 'add cat, add dog, add owl, add fox, add emu, check dog, check bee, check ant', 24, 1],
  ['one hash, 32 bits', 'add cat, add cat, check cat, check dog, add dog, check dog', 32, 1],
  ['repeats, four hashes, 16 bits', 'add a, add a, add a, check a, check b, add b, check b, check c, check d, check e', 16, 4],
  ['checks before anything is added', 'check x, check y, add x, check x', 16, 2],
];

describe('bloom-filter trace (Bloom filter)', () => {
  it.each([BLOOM_PRESETS[0], BLOOM_PRESETS[2]])('keeps the contract: %s', (_, text, m, k) => {
    const ops = bloomOps(text);
    const run = runBloom(ops, m, k);
    expectTraceContract(bloomTrace(ops, run), 'bloom-filter', run.steps);
  });

  it.each(BLOOM_PRESETS)('invariants hold after every operation: %s', (_, text, m, k) => {
    const ops = bloomOps(text);
    const { steps } = runBloom(ops, m, k);
    const added = new Set<string>();
    const byOp = steps.flatMap((step, i) => (steps[i + 1]?.op === step.op ? [] : [step]));
    expect(byOp.length).toBe(ops.length);
    byOp.forEach((step, op) => {
      const { name, item } = ops[op];
      if (name === 'add') added.add(item);
      // The bits that are 1 are exactly the union of the added items' positions.
      const expected = Array(m).fill(0);
      for (const a of added) for (const bit of independentBits(a, k, m)) expected[bit] = 1;
      expect(step.bits).toEqual(expected);
      // No false negatives: every added item finds all its bits set.
      for (const a of added) for (const bit of independentBits(a, k, m)) expect(step.bits[bit]).toBe(1);
      if (name === 'check') {
        const all = independentBits(item, k, m).every((bit) => expected[bit] === 1);
        expect(step.verdict).toBe(!all ? 'definitely-not' : added.has(item) ? 'right' : 'false-positive');
      }
    });
  });

  it("the result is the generator's own answer", () => {
    const [, text, m, k] = BLOOM_PRESETS[0];
    const ops = bloomOps(text);
    const run = runBloom(ops, m, k);
    const trace = bloomTrace(ops, run);
    const last = run.steps.at(-1)!;
    expect(trace.steps.at(-1)!.change).toBe(last);
    expect(trace.result.stats.falsePositives).toBe(last.falsePositives);
    expect(trace.result.stats.checks).toBe(3);
    const ones = last.bits.flatMap((bit, i) => (bit ? [i] : []));
    expect(trace.result.summary).toContain(`${ones.length} of 24 bits are 1 (${ones.join(', ')})`);
    expect(trace.result.summary).toContain(`${last.falsePositives} false positive`);
  });
});

// ---------------------------------------------------------------- Hash set

/** The page's hash, written again: a number is itself, a word is the sum of its letters (a = 1 ... z = 26), mod 7. */
const setBucket = (value: string) => (/^\d+$/.test(value) ? Number(value) : [...value].reduce((sum, ch) => sum + ch.charCodeAt(0) - 96, 0)) % 7;

const itemsOf = (text: string) => {
  const { items, error } = parseItems(text);
  if (!items) throw new Error(error);
  return items;
};

const SET_PRESETS = [
  ['words with repeats', 'cat, dog, cat, emu, dog, owl, act, cat'],
  ['numbers', '4, 8, 15, 16, 23, 42, 8, 15, 4'],
  ['anagrams share a bucket', 'cat, act, tac, god, dog, cat'],
  ['no repeats', 'owl, bee, ant, elk, yak'],
  ['all the same', 'dog, dog, dog, dog'],
  ['one value', '7'],
  ['one long chain, 007 is 7', '7, 14, 21, 28, 35, 7, 007, 14'],
] as const;

describe('hash-set trace (Hash set)', () => {
  it.each([SET_PRESETS[0], SET_PRESETS[1]])('keeps the contract: %s', (_, text) => {
    const run = runDedupe(itemsOf(text));
    expectTraceContract(hashSetTrace(run), 'hash-set', run.steps);
  });

  it.each(SET_PRESETS)('invariants hold after every value: %s', (_, text) => {
    const items = itemsOf(text);
    const { steps } = runDedupe(items);
    const model = new Set<string>();
    // The last step for each value is where it is either added or found to be a repeat.
    items.forEach((item, i) => {
      const last = steps.filter((step) => step.at === i).at(-1)!;
      model.add(item);
      const values = last.buckets.flat().map((node) => node.text);
      expect(new Set(values).size).toBe(values.length);
      expect([...values].sort()).toEqual([...model].sort());
      last.buckets.forEach((chain, b) => chain.forEach((node) => expect(setBucket(node.text), node.text).toBe(b)));
      expect(last.marks[i]).toBe(items.indexOf(item) === i ? 'kept' : 'repeat');
    });
  });

  it("the result is the generator's own output", () => {
    const items = itemsOf(SET_PRESETS[0][1]);
    const run = runDedupe(items);
    const trace = hashSetTrace(run);
    expect(run.output).toEqual([...new Set(items)]);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.summary).toBe('8 values in, 5 out: cat, dog, emu, owl, act. 3 repeats skipped.');
    expect(trace.result.stats.repeats).toBe(3);
    expect(trace.result.stats.comparisons).toBe(run.steps.at(-1)!.comparisons);
    expect(trace.steps.map((step) => step.a11y).join('\n')).toContain('Links: bucket 3 now links to cat, which links to nothing; before, bucket 3 linked to nothing.');
  });
});
