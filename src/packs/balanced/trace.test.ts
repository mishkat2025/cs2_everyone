// Trace adapters of the balanced trees pack (avl-tree, red-black-tree, b-tree). Each trace says the same as the
// structure's own steps (the shared contract), its result is the generator's own final answer, and the tree's
// rules are checked at every operation boundary (the last step of each operation, which the trace marks with
// endsOperation) by checkers written here, independent of the pack's own helpers. Pictures in the middle of an
// operation (a node out of balance before its rotation, a red node under a red parent before the fix-up) are
// allowed to break the rules, so they are not checked.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { parseOps, type Op } from '../../structures/types';
import { avl } from './avl';
import { bTree } from './bTree';
import { runAvl, type AvlState } from './logic/avl';
import { runBTree, type BState } from './logic/bTree';
import { runRedBlack, type RbState } from './logic/redBlack';
import type { TreePicture } from './logic/tree';
import { redBlack } from './redBlack';
import { avlTrace, bTreeTrace, redBlackTrace, type BalancedEvent } from './trace';
import type { Trace } from '../../engine/trace';

// ---------------------------------------------------------------- helpers

/** The operations as the page reads them, so the tests use exactly what a visitor can type. */
const read = (text: string, operations = avl.operations): Op[] => {
  const parsed = parseOps(text, operations);
  expect(parsed.error).toBeUndefined();
  return parsed.ops!;
};

/** A seeded pseudo-random generator (a different one from the pack's own tests). */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2 ** 32;
  };
}

function randomOps(seed: number, count: number, names: string[], top: number): Op[] {
  const next = seeded(seed);
  return Array.from({ length: count }, () => {
    const roll = next();
    const name = names[Math.min(names.length - 1, Math.floor(roll * roll * names.length * 1.2))];
    return { name, value: 1 + Math.floor(next() * top) };
  });
}

/** "insert 1, insert 2, ..." for a run of values, for the edge-case inputs below. */
const inserts = (values: number[]) => values.map((v) => `insert ${v}`).join(', ');
const upTo = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => (from <= to ? from + i : from - i));

/** The trace steps that end an operation, paired with that operation. */
function boundaries<S>(trace: Trace<{ ops: Op[] }, S, BalancedEvent>) {
  const ends = trace.steps.filter((step) => step.event.endsOperation);
  expect(ends).toHaveLength(trace.input.ops.length);
  return ends.map((step, i) => ({ op: trace.input.ops[i], state: step.change, a11y: step.a11y }));
}

/** A plain set of keys that follows the operations: the reference contents, and each search's answer. */
class Reference {
  keys = new Set<number>();
  apply(op: Op): string | undefined {
    const v = op.value!;
    if (op.name === 'insert') this.keys.add(v);
    else if (op.name === 'delete') this.keys.delete(v);
    else return this.keys.has(v) ? 'found' : 'not found';
    return undefined;
  }
  sorted = () => [...this.keys].sort((a, b) => a - b);
}

// ---------------------------------------------------------------- independent binary-tree checks

interface Checked {
  keys: number[];
  /** Recomputed height of every node, by id. */
  heights: Map<number, number>;
}

/** Walks a binary tree with strict lower and upper bounds, so every node is checked against all its ancestors. */
function checkBst(picture: TreePicture): Checked {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  const keys: number[] = [];
  const heights = new Map<number, number>();
  const seen = new Set<number>();
  const walk = (id: number | undefined, low: number, high: number): number => {
    if (id === undefined) return 0;
    const node = byId.get(id);
    expect(node, `node ${id} exists`).toBeDefined();
    expect(seen.has(id), `node ${id} is reached once`).toBe(false);
    seen.add(id);
    expect(node!.value).toBeGreaterThan(low);
    expect(node!.value).toBeLessThan(high);
    const left = walk(node!.left, low, node!.value);
    keys.push(node!.value);
    const right = walk(node!.right, node!.value, high);
    const height = 1 + Math.max(left, right);
    heights.set(id, height);
    return height;
  };
  walk(picture.root, -Infinity, Infinity);
  // No node is left hanging outside the tree.
  expect(seen.size).toBe(picture.nodes.length);
  return { keys, heights };
}

function expectAvlRules(state: AvlState) {
  const { keys, heights } = checkBst(state);
  const height = (id: number | undefined) => (id === undefined ? 0 : heights.get(id)!);
  for (const node of state.nodes) {
    const balance = height(node.left) - height(node.right);
    expect(Math.abs(balance), `balance of ${node.value}`).toBeLessThanOrEqual(1);
    // The stored height and balance factor the page shows under the node ("h2 b+1") match the recomputed ones.
    const shown = node.sub!.match(/^h(\d+) b([+−]?)(\d+)$/);
    expect(shown, `sub of ${node.value}: ${node.sub}`).not.toBeNull();
    expect(Number(shown![1]), `stored height of ${node.value}`).toBe(heights.get(node.id));
    const storedBalance = (shown![2] === '−' ? -1 : 1) * Number(shown![3]);
    expect(storedBalance, `stored balance of ${node.value}`).toBe(balance);
    expect(node.alert).toBeFalsy();
  }
  return keys;
}

function expectRedBlackRules(state: RbState) {
  const { keys } = checkBst(state);
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  if (state.root !== undefined) expect(byId.get(state.root)!.colour).toBe('black');
  const blackHeights = new Set<number>();
  const walk = (id: number | undefined, parentRed: boolean, blacks: number) => {
    if (id === undefined) {
      blackHeights.add(blacks);
      return;
    }
    const node = byId.get(id)!;
    expect(['red', 'black']).toContain(node.colour);
    const red = node.colour === 'red';
    expect(red && parentRed, `red ${node.value} under a red parent`).toBe(false);
    // The R or B under the node says the same as its colour.
    expect(node.sub).toBe(red ? 'R' : 'B');
    walk(node.left, red, blacks + (red ? 0 : 1));
    walk(node.right, red, blacks + (red ? 0 : 1));
  };
  walk(state.root, false, 0);
  expect(blackHeights.size, 'every root-to-null path has the same number of black nodes').toBeLessThanOrEqual(1);
  return keys;
}

// ---------------------------------------------------------------- independent B-tree check

/** Minimum degree of the page's 2-3-4 tree: every node but the root holds t - 1 = 1 to 2t - 1 = 3 keys. */
const T = 2;

function expectBTreeRules(state: BState) {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const keys: number[] = [];
  const leafDepths = new Set<number>();
  const seen = new Set<number>();
  const walk = (id: number, low: number, high: number, depth: number) => {
    const node = byId.get(id);
    expect(node, `node ${id} exists`).toBeDefined();
    expect(seen.has(id)).toBe(false);
    seen.add(id);
    const k = node!.keys.length;
    const isRoot = id === state.root;
    expect(k).toBeLessThanOrEqual(2 * T - 1);
    if (!isRoot) expect(k).toBeGreaterThanOrEqual(T - 1);
    // Sorted within the node, and inside the range the parent gives this child.
    node!.keys.forEach((key, i) => {
      if (i > 0) expect(key).toBeGreaterThan(node!.keys[i - 1]);
      expect(key).toBeGreaterThan(low);
      expect(key).toBeLessThan(high);
    });
    if (node!.children.length === 0) {
      leafDepths.add(depth);
      keys.push(...node!.keys);
      return;
    }
    expect(node!.children).toHaveLength(k + 1);
    node!.children.forEach((child, i) => {
      walk(child, i === 0 ? low : node!.keys[i - 1], i === k ? high : node!.keys[i], depth + 1);
      if (i < k) keys.push(node!.keys[i]);
    });
  };
  walk(state.root, -Infinity, Infinity, 0);
  expect(leafDepths.size, 'all leaves at the same depth').toBe(1);
  expect(seen.size).toBe(state.nodes.length);
  return keys;
}

// ---------------------------------------------------------------- AVL tree

describe('avl-tree trace (AVL tree)', () => {
  const pictures = (steps: { state: unknown }[]) => steps.map((step) => step.state);

  it.each([
    ['default', avl.defaultOps],
    ['delete with two children', avl.presets[2].ops],
    ['missing values', avl.presets[4].ops],
  ])('keeps the contract: %s', (_, text) => {
    const ops = read(text);
    const steps = runAvl(ops);
    expectTraceContract(avlTrace(ops, steps), 'avl-tree', pictures(steps));
  });

  // Edge cases: each kind of rotation on its own, deleting down to an empty tree (and past it), a delete that
  // rotates at more than one level, values in ascending order, and the same value inserted and deleted twice.
  const avlEdges = [
    'insert 30, insert 20, insert 10',
    'insert 10, insert 20, insert 30',
    'insert 30, insert 10, insert 20',
    'insert 10, insert 30, insert 20',
    'insert 5, insert 3, insert 8, delete 5, delete 3, delete 8, delete 8, search 5',
    'insert 50, insert 25, insert 75, insert 10, insert 30, insert 60, insert 80, insert 5, insert 15, insert 27, insert 55, insert 1, delete 80, delete 75, delete 60, delete 55',
    inserts(upTo(1, 24)),
    'insert 7, insert 7, delete 7, delete 7, insert 7, search 7',
  ];

  it('AVL rules, BST order and the key set hold at the end of every operation (operation boundaries only), on every preset, the edge cases and 40 random runs', { timeout: 60_000 }, () => {
    const runs = [...avl.presets.map((preset) => read(preset.ops)), ...avlEdges.map((text) => read(text)), ...Array.from({ length: 40 }, (_, i) => randomOps(1000 + i, 24, ['insert', 'delete', 'search'], i % 2 ? 30 : 99))];
    for (const ops of runs) {
      const reference = new Reference();
      for (const { op, state, a11y } of boundaries(avlTrace(ops, runAvl(ops)))) {
        const answer = reference.apply(op);
        expect(expectAvlRules(state)).toEqual(reference.sorted());
        if (answer) expect(a11y).toMatch(new RegExp(`Result: ${answer}\\.$`));
      }
    }
  });

  it("the result is the generator's own final answer", () => {
    const ops = read(avl.defaultOps);
    const steps = runAvl(ops);
    const trace = avlTrace(ops, steps);
    const last = steps.at(-1)!.state;
    expect(trace.steps.at(-1)!.change).toBe(last);
    expect(trace.result.stats).toEqual({ operations: ops.length, rotations: last.rotations });
    // In order, read here from the final picture without the pack's own helper.
    const { keys } = checkBst(last);
    expect(trace.result.summary).toContain(`in order: ${keys.join(', ')}.`);
    expect(trace.result.summary).toContain('Results: search 22: found.');
    // The total as the generator counted it.
    expect(trace.result.summary).toContain(`${last.rotations} rotations in all.`);
  });

  it('tells the comparison path of a search, node by node', () => {
    const ops = read('insert 30, insert 20, insert 40, insert 10, insert 25, search 25');
    const trace = avlTrace(ops, runAvl(ops));
    const search = trace.steps.filter((step) => step.phase === 'search 25');
    expect(search.map((step) => step.a11y)).toEqual([
      'search 25: 25 is smaller than 30, so go left.',
      'search 25: 25 is larger than 20, so go right. Path so far: 30 → 20.',
      'search 25: 25 is here. Found after 3 comparisons. Path so far: 30 → 20 → 25. Result: found.',
    ]);
    expect(search[0].explain.next).toBe('Next: 20.');
  });

  it('names each node on the path by the value it was compared with, even after a delete copies a successor into it', () => {
    const ops = read('insert 30, insert 20, insert 40, insert 35, insert 50, delete 30');
    const trace = avlTrace(ops, runAvl(ops));
    const found = trace.steps.filter((step) => step.phase === 'delete 30' && step.a11y.includes('Found 35'));
    expect(found).toHaveLength(1);
    // The root held 30 when the walk looked at it; it holds the successor 35 by now.
    expect(found[0].a11y).toContain('Path so far: 30 → 40 → 35.');
  });
});

// ---------------------------------------------------------------- Red-black tree

describe('red-black-tree trace (red-black tree)', () => {
  const rb = (text: string) => read(text, redBlack.operations);

  it.each([
    ['default', redBlack.defaultOps],
    ['a bend: two rotations', redBlack.presets[1].ops],
    ['repeats and misses', redBlack.presets[4].ops],
  ])('keeps the contract: %s', (_, text) => {
    const ops = rb(text);
    const steps = runRedBlack(ops);
    expectTraceContract(redBlackTrace(ops, steps), 'red-black-tree', steps.map((step) => step.state));
  });

  // Edge cases: ascending and descending values (a rotation or recolouring at almost every insert), and a zigzag
  // with repeated values.
  const rbEdges = [
    inserts(upTo(1, 24)),
    inserts(upTo(99, 76)),
    'insert 50, insert 10, insert 30, insert 20, insert 25, insert 25, insert 50, insert 1, insert 99, insert 60, insert 55, insert 57',
  ];

  it('red-black rules, BST order and the key set hold at the end of every operation (operation boundaries only), on every preset, the edge cases and 40 random runs', { timeout: 60_000 }, () => {
    const runs = [...redBlack.presets.map((preset) => rb(preset.ops)), ...rbEdges.map(rb), ...Array.from({ length: 40 }, (_, i) => randomOps(2000 + i, 24, ['insert', 'search'], i % 2 ? 30 : 99))];
    for (const ops of runs) {
      const reference = new Reference();
      for (const { op, state, a11y } of boundaries(redBlackTrace(ops, runRedBlack(ops)))) {
        const answer = reference.apply(op);
        expect(expectRedBlackRules(state)).toEqual(reference.sorted());
        if (answer) expect(a11y).toMatch(new RegExp(`Result: ${answer}\\.$`));
      }
    }
  });

  it("the result is the generator's own final answer", () => {
    const ops = rb(redBlack.defaultOps);
    const steps = runRedBlack(ops);
    const trace = redBlackTrace(ops, steps);
    const last = steps.at(-1)!.state;
    expect(trace.steps.at(-1)!.change).toBe(last);
    expect(trace.result.stats).toEqual({ operations: ops.length, rotations: last.rotations, recolours: last.recolours });
    const { keys } = checkBst(last);
    expect(trace.result.summary).toContain(`in order: ${keys.join(', ')}.`);
    expect(trace.result.summary).toContain('Results: search 25: found; search 26: not found.');
  });

  it('tells the comparison path of an insert while it walks down', () => {
    const ops = rb('insert 10, insert 20, insert 30, insert 15');
    const trace = redBlackTrace(ops, runRedBlack(ops));
    const walk = trace.steps.filter((step) => step.phase === 'insert 15' && /so go/.test(step.a11y));
    expect(walk.map((step) => step.a11y.replace(/^.*?(Path so far: [^.]*\.)?$/, '$1'))).toEqual(['', 'Path so far: 20 → 10.']);
  });
});

// ---------------------------------------------------------------- B-tree

describe('b-tree trace (B-tree)', () => {
  const bt = (text: string) => read(text, bTree.operations);

  it.each([
    ['default', bTree.defaultOps],
    ['the root splits twice', bTree.presets[2].ops],
    ['repeated keys', bTree.presets[4].ops],
  ])('keeps the contract: %s', (_, text) => {
    const ops = bt(text);
    const steps = runBTree(ops);
    expectTraceContract(bTreeTrace(ops, steps), 'b-tree', steps.map((step) => step.state));
  });

  // Edge cases: ascending and descending values (a split at every few inserts, the root several times) and one
  // key inserted three times.
  const bEdges = [inserts(upTo(1, 24)), inserts(upTo(99, 76)), 'insert 5, insert 5, insert 5, insert 6, insert 6, insert 4, search 5, search 3'];

  it('B-tree rules (t = 2) and the key set hold at the end of every operation (operation boundaries only), on every preset, the edge cases and 40 random runs', { timeout: 60_000 }, () => {
    const runs = [...bTree.presets.map((preset) => bt(preset.ops)), ...bEdges.map(bt), ...Array.from({ length: 40 }, (_, i) => randomOps(3000 + i, 24, ['insert', 'search'], i % 2 ? 30 : 99))];
    for (const ops of runs) {
      const reference = new Reference();
      for (const { op, state, a11y } of boundaries(bTreeTrace(ops, runBTree(ops)))) {
        const answer = reference.apply(op);
        expect(expectBTreeRules(state)).toEqual(reference.sorted());
        if (answer) expect(a11y).toMatch(new RegExp(`Result: ${answer}\\.$`));
      }
    }
  });

  it("the result is the generator's own final answer", () => {
    const ops = bt(bTree.defaultOps);
    const steps = runBTree(ops);
    const trace = bTreeTrace(ops, steps);
    const last = steps.at(-1)!.state;
    expect(trace.steps.at(-1)!.change).toBe(last);
    expect(trace.result.stats).toEqual({ operations: ops.length, splits: last.splits });
    // The final tree written out here, independently of the pack's own text helper.
    const byId = new Map(last.nodes.map((node) => [node.id, node]));
    const write = (id: number): string => byId.get(id)!.keys.join(',') + byId.get(id)!.children.map((c) => `(${write(c)})`).join('');
    expect(trace.result.summary).toContain(`The tree ends as ${write(last.root)},`);
    expect(trace.result.summary).toContain('Results: search 35: found; search 45: not found.');
  });

  it('tells the path of nodes a search visits, by their keys', () => {
    const ops = bt(bTree.defaultOps);
    const trace = bTreeTrace(ops, runBTree(ops));
    const found = trace.steps.filter((step) => step.phase === 'search 35').at(-1)!;
    expect(found.a11y).toMatch(/Path so far: \([\d, ]+\)( → \([\d, ]+\))+\. Result: found\.$/);
  });

  it('names the next node by its keys before the step that changes it', () => {
    const ops = bt('insert 10, insert 20, insert 30, insert 40');
    const trace = bTreeTrace(ops, runBTree(ops));
    const down = trace.steps.find((step) => step.explain.what.startsWith('40 is larger than 20, so go down'))!;
    // The note says the node holds 30; 40 only goes in at the next step.
    expect(down.explain.next).toBe('Next: (30).');
  });

  it('an empty tree ends empty', () => {
    const ops = bt('search 5');
    const trace = bTreeTrace(ops, runBTree(ops));
    expect(trace.result.summary).toBe('1 operation carried out in 1 step. The tree ends empty. 0 splits in all. Results: search 5: not found.');
  });
});

// ---------------------------------------------------------------- input

describe('balanced trees: empty and invalid input give a message, not steps', () => {
  it.each([avl, redBlack, bTree].map((structure) => [structure.id, structure] as const))('%s', (_, structure) => {
    for (const text of ['', '   ', 'insert', 'insert 0', 'insert 100', 'insert x', 'push 5', 'insert 5 6']) {
      const parsed = parseOps(text, structure.operations);
      expect(parsed.ops, text).toBeUndefined();
      expect(parsed.error!.length).toBeGreaterThan(10);
    }
    expect(parseOps('delete 5', structure.operations).error === undefined).toBe(structure.id === 'avl-tree');
  });
});
