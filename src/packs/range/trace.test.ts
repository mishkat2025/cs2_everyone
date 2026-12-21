// Trace adapters of the range pack: each trace says the same as the topic's own steps (the shared contract),
// its result is the generator's own answer, and the invariant of each structure is checked after every
// operation by an independent checker written here (a set of words, a recursive walk, sums and minimums
// worked out the slow way), never by the pack's own helpers.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { parseOps, type Op } from '../../structures/types';
import { runFenwick } from './fenwick';
import { topics } from './index';
import { parseCommands, parseValues, seeded, type Command } from './input';
import { runHeap } from './maxHeap';
import { runSegmentTree } from './segmentTree';
import { runSparseTable } from './sparseTable';
import { fenwickTrace, heapTrace, segmentTrace, sparseTrace, traversalTrace, trieTrace } from './trace';
import { MAX_LEVEL, runTraversals, type TravState } from './traversal';
import { treeTraversals } from './traversalPage';
import { runTrie, type TrieState } from './trie';
import { trie } from './triePage';

const opsOf = (text: string, operations: typeof trie.operations): Op[] => {
  const { ops, error } = parseOps(text, operations);
  if (!ops) throw new Error(error);
  return ops;
};
const cmd = (text: string): Command[] =>
  text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, ...args] = part.split(/\s+/);
      return { name, args: args.map(Number) };
    });

/** The last step of each operation, in order (the build is operation −1 on the array pages). */
function endsOfOperations<T extends { op: number }>(steps: T[]): T[] {
  return steps.filter((step, i) => i === steps.length - 1 || steps[i + 1].op !== step.op);
}
/** "query 2 6 returns −3" → −3. The pages write negatives with a real minus sign. */
const returned = (result: string) => Number(result.split(' returns ')[1].replace('−', '-'));
const sum = (a: number[], from: number, to: number) => a.slice(from, to + 1).reduce((t, v) => t + v, 0);
const minOf = (a: number[], from: number, to: number) => Math.min(...a.slice(from, to + 1));
const resultsOf = (steps: { op: number; result?: string }[]) => {
  const latest = new Map<number, string>();
  for (const step of steps) if (step.result) latest.set(step.op, step.result);
  return [...latest.values()];
};

// ---------------------------------------------------------------- Trie

const TRIE_DEFAULT = trie.defaultOps;

/** Prefix consistency: every node spells a prefix of a stored word, and the end marks are exactly the words. */
function checkTrie(state: TrieState, words: Set<string>) {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const spell = (id: number): string => {
    const node = byId.get(id)!;
    return node.parent === undefined ? '' : spell(node.parent) + node.letter;
  };
  const ends = new Set<string>();
  for (const node of state.nodes) {
    const path = spell(node.id);
    if (node.parent !== undefined) expect([...words].some((word) => word.startsWith(path)), `node "${path}"`).toBe(true);
    if (node.end) ends.add(path);
  }
  expect([...ends].sort()).toEqual([...words].sort());
  expect(state.words).toEqual([...words].sort());
}

describe('trie trace (trie)', () => {
  it.each([
    ['default', TRIE_DEFAULT],
    ['a word inside a word', trie.presets[1].ops],
    ['missing words', trie.presets[4].ops],
  ])('keeps the contract: %s', (_, text) => {
    const ops = opsOf(text, trie.operations);
    const steps = runTrie(ops);
    expectTraceContract(trieTrace(ops, steps), 'trie', steps.map((step) => step.state));
  });

  it('keeps prefix consistency after every operation, and search and startsWith agree with a plain set (random runs)', () => {
    const letters = 'abc';
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const word = () => Array.from({ length: 1 + Math.floor(next() * 3) }, () => letters[Math.floor(next() * letters.length)]).join('');
      const names = ['insert', 'insert', 'search', 'startsWith', 'delete'];
      const ops: Op[] = Array.from({ length: 1 + Math.floor(next() * 20) }, () => ({ name: names[Math.floor(next() * names.length)], text: word() }));
      const steps = runTrie(ops);
      const words = new Set<string>();
      const ends = endsOfOperations(steps);
      expect(ends.length).toBe(ops.length);
      ends.forEach((step, i) => {
        const op = ops[i];
        const text = op.text!;
        if (op.name === 'insert') words.add(text);
        if (op.name === 'delete') {
          expect(step.result).toBe(`delete ${text}: ${words.has(text) ? 'done' : 'not found'}`);
          words.delete(text);
        }
        if (op.name === 'search') expect(step.result).toBe(`search ${text}: ${words.has(text)}`);
        if (op.name === 'startsWith') expect(step.result).toBe(`startsWith ${text}: ${[...words].some((w) => w.startsWith(text))}`);
        checkTrie(step.state, words);
      });
    }
  });

  it('adversarial: duplicate inserts, deleting a word inside a word, deleting to empty and a ten-letter word keep prefix consistency', () => {
    const ops = opsOf(
      'startsWith a, insert abc, insert abc, insert ab, delete ab, search ab, startsWith ab, delete abc, delete abc, startsWith a, insert abcdefghij, insert a, delete abcdefghij, search a, delete a',
      trie.operations,
    );
    const steps = runTrie(ops);
    const words = new Set<string>();
    const ends = endsOfOperations(steps);
    expect(ends.length).toBe(ops.length);
    ends.forEach((step, i) => {
      const { name, text } = ops[i] as { name: string; text: string };
      if (name === 'insert') words.add(text);
      if (name === 'delete') {
        expect(step.result).toBe(`delete ${text}: ${words.has(text) ? 'done' : 'not found'}`);
        words.delete(text);
      }
      if (name === 'search') expect(step.result).toBe(`search ${text}: ${words.has(text)}`);
      if (name === 'startsWith') expect(step.result).toBe(`startsWith ${text}: ${[...words].some((w) => w.startsWith(text))}`);
      checkTrie(step.state, words);
    });
    expect(steps.at(-1)!.state.nodes).toHaveLength(1);
    expectTraceContract(trieTrace(ops, steps), 'trie', steps.map((step) => step.state));
  });

  it("the result is the generator's own answer", () => {
    const ops = opsOf(TRIE_DEFAULT, trie.operations);
    const steps = runTrie(ops);
    const trace = trieTrace(ops, steps);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
    expect(trace.result.summary).toContain('car, cat, do, dog');
    for (const result of resultsOf(steps)) expect(trace.result.summary).toContain(result);
    expect(trace.result.stats).toEqual({ operations: ops.length, failures: 0 });
  });

  it('names the path walked in the text version, without pointing at the drawing', () => {
    const ops = opsOf('insert car, insert cart', trie.operations);
    const trace = trieTrace(ops, runTrie(ops));
    expect(trace.steps.some((step) => step.a11y.includes('Path from the root so far: "car".'))).toBe(true);
    expect(trace.steps.every((step) => !step.a11y.includes('green ring'))).toBe(true);
  });

  it('empty or invalid operations give a message and no steps', () => {
    expect(parseOps('', trie.operations).error).toMatch(/Enter some operations/);
    expect(parseOps('insert 5', trie.operations).error).toMatch(/needs a word/);
    expect(parseOps('fly cat', trie.operations).error).toMatch(/not an operation/);
  });
});

// ---------------------------------------------------------------- Tree traversals

interface RefNode {
  value: number;
  left?: RefNode;
  right?: RefNode;
  parent?: RefNode;
  depth: number;
}
const pre = (n?: RefNode): number[] => (n ? [n.value, ...pre(n.left), ...pre(n.right)] : []);
const ino = (n?: RefNode): number[] => (n ? [...ino(n.left), n.value, ...ino(n.right)] : []);
const post = (n?: RefNode): number[] => (n ? [...post(n.left), ...post(n.right), n.value] : []);
const level = (root?: RefNode): number[] => {
  const out: number[] = [];
  const queue = root ? [root] : [];
  while (queue.length) {
    const node = queue.shift()!;
    out.push(node.value);
    if (node.left) queue.push(node.left);
    if (node.right) queue.push(node.right);
  }
  return out;
};
const ORDER_OF = { preorder: pre, inorder: ino, postorder: post, levelorder: level } as Record<string, (n?: RefNode) => number[]>;

/** The shape of the tree in the picture: each value with its parent. */
const shapeOf = (state: TravState) => state.nodes.map((node) => [node.value, node.parent ?? null]).sort((a, b) => a[0]! - b[0]!);
const refShape = (root?: RefNode) => {
  const out: (number | null)[][] = [];
  const walk = (n?: RefNode) => {
    if (!n) return;
    out.push([n.value, n.parent?.value ?? null]);
    walk(n.left);
    walk(n.right);
  };
  walk(root);
  return out.sort((a, b) => a[0]! - b[0]!);
};

describe('traversal trace (tree-traversals)', () => {
  it.each([
    ['default (inorder)', treeTraversals.defaultOps],
    ['level order', treeTraversals.presets[3].ops],
    ['lopsided tree', treeTraversals.presets[4].ops],
  ])('keeps the contract: %s', (_, text) => {
    const ops = opsOf(text, treeTraversals.operations);
    const steps = runTraversals(ops);
    expectTraceContract(traversalTrace(ops, steps), 'tree-traversals', steps.map((step) => step.state));
  });

  it('every order equals an independent recursive traversal, and the tree matches after every operation (random runs)', () => {
    const orders = ['inorder', 'preorder', 'postorder', 'levelorder'];
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const ops: Op[] = Array.from({ length: 1 + Math.floor(next() * 20) }, () =>
        next() < 0.6 ? { name: 'insert', value: 1 + Math.floor(next() * 99) } : { name: orders[Math.floor(next() * 4)] },
      );
      const steps = runTraversals(ops);
      let root: RefNode | undefined;
      endsOfOperations(steps).forEach((step, i) => {
        const op = ops[i];
        if (op.name === 'insert') {
          const x = op.value!;
          if (!root) root = { value: x, depth: 0 };
          else {
            let cur = root;
            for (;;) {
              if (x === cur.value) break;
              const side = x < cur.value ? 'left' : 'right';
              const kid = cur[side];
              if (kid) {
                cur = kid;
                continue;
              }
              // The page refuses a node it could not draw: one deeper than its deepest level.
              if (cur.depth + 1 > MAX_LEVEL) {
                expect(step.error).toBe(true);
                break;
              }
              cur[side] = { value: x, parent: cur, depth: cur.depth + 1 };
              break;
            }
          }
        } else {
          const expected = ORDER_OF[op.name](root);
          expect(step.result).toBe(`${op.name}: ${expected.length ? expected.join(' ') : '(empty)'}`);
          if (expected.length) expect(step.state.output).toEqual(expected);
        }
        expect(shapeOf(step.state)).toEqual(refShape(root));
      });
    }
  });

  it('adversarial: traversals of an empty tree, a duplicate value, and a chain too deep to draw', () => {
    // 50 to 59 in rising order make a chain to the right: 50 sits on level 0, so 57 would be one level too deep.
    const text = 'inorder, levelorder, insert 50, insert 50, ' + [51, 52, 53, 54, 55, 56, 57, 58, 59].map((v) => `insert ${v}`).join(', ') + ', preorder, postorder, levelorder, inorder';
    const ops = opsOf(text, treeTraversals.operations);
    const steps = runTraversals(ops);
    const ends = endsOfOperations(steps);
    expect(ends.length).toBe(ops.length);
    const kept: number[] = [];
    ends.forEach((step, i) => {
      const op = ops[i];
      if (op.name === 'insert') {
        if (!kept.includes(op.value!)) {
          if (kept.length <= MAX_LEVEL) kept.push(op.value!);
          else expect(step.error).toBe(true);
        }
      } else {
        const expected = op.name === 'postorder' ? [...kept].reverse() : kept;
        expect(step.result).toBe(`${op.name}: ${expected.length ? expected.join(' ') : '(empty)'}`);
      }
      expect(step.state.nodes.map((node) => node.value).sort((a, b) => a - b)).toEqual(kept);
    });
    expect(kept).toEqual([50, 51, 52, 53, 54, 55, 56]);
    expectTraceContract(traversalTrace(ops, steps), 'tree-traversals', steps.map((step) => step.state));
  });

  it("the result is the generator's own answer", () => {
    const ops = opsOf(treeTraversals.defaultOps, treeTraversals.operations);
    const steps = runTraversals(ops);
    const trace = traversalTrace(ops, steps);
    expect(trace.steps.at(-1)!.change).toBe(steps.at(-1)!.state);
    expect(trace.result.summary).toContain('inorder: 20 30 40 50 60 70 80');
    expect(trace.result.stats).toEqual({ operations: 8, failures: 0 });
  });

  it('names the comparison path of an insert in the text version', () => {
    const ops = opsOf(treeTraversals.defaultOps, treeTraversals.operations);
    const trace = traversalTrace(ops, runTraversals(ops));
    // insert 40 goes 50 → 30 → right of 30.
    expect(trace.steps.some((step) => step.phase === 'insert 40' && step.a11y.includes('Comparison path so far: 50, 30, 40.'))).toBe(true);
    expect(trace.steps.filter((step) => step.phase === 'inorder').every((step) => !step.a11y.includes('Comparison path'))).toBe(true);
  });

  it('empty or invalid operations give a message and no steps', () => {
    expect(parseOps('  ', treeTraversals.operations).error).toMatch(/Enter some operations/);
    expect(parseOps('insert 500', treeTraversals.operations).error).toMatch(/whole number from 1 to 99/);
    expect(parseOps('inorder 5', treeTraversals.operations).error).toMatch(/does not take a value/);
  });
});

// ---------------------------------------------------------------- Max-heap

const HEAP_VALUES = [30, 15, 52, 8, 41, 27, 66, 12, 90, 47];
const HEAP_COMMANDS = cmd('insert 70, extractMax');
const isHeap = (a: number[]) => a.every((v, i) => (2 * i + 1 >= a.length || v >= a[2 * i + 1]) && (2 * i + 2 >= a.length || v >= a[2 * i + 2]));
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe('heap trace (max-heap)', () => {
  it.each([
    ['default', HEAP_VALUES, HEAP_COMMANDS],
    ['sorted rising, the worst case', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], []],
    ['empty it and keep going', [5, 9], cmd('extractMax, extractMax, extractMax, insert 4')],
  ])('keeps the contract: %s', (_, values, commands) => {
    const run = runHeap(values, commands);
    expectTraceContract(heapTrace(values, commands, run), 'max-heap', run.steps.map((step) => step.state));
  });

  it('keeps parent >= children, the same multiset as a reference, and extracts the reference max after every operation (random runs)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const values = Array.from({ length: 1 + Math.floor(next() * 15) }, () => 1 + Math.floor(next() * 99));
      const commands: Command[] = Array.from({ length: Math.floor(next() * 13) }, () =>
        next() < 0.5 ? { name: 'insert', args: [1 + Math.floor(next() * 99)] } : { name: 'extractMax', args: [] },
      );
      const run = runHeap(values, commands);
      const reference = [...values];
      const ends = endsOfOperations(run.steps);
      expect(ends.map((step) => step.op)).toEqual([-1, ...commands.map((_, i) => i)]);
      for (const step of ends) {
        if (step.op >= 0) {
          const command = commands[step.op];
          if (command.name === 'insert') reference.push(command.args[0]);
          else if (reference.length === 0) expect(step.result).toBe('extractMax: heap is empty');
          else {
            const max = Math.max(...reference);
            reference.splice(reference.indexOf(max), 1);
            expect(step.result).toBe(`extractMax returns ${max}`);
          }
        }
        const heap = step.state.items.map((item) => item.value);
        expect(isHeap(heap), `seed ${seed}, op ${step.op}: ${heap}`).toBe(true);
        expect(sorted(heap)).toEqual(sorted(reference));
      }
    }
  });

  it.each([
    ['all values equal, drained and refilled', [7, 7, 7, 7, 7], 'insert 7, extractMax, extractMax, extractMax, extractMax, extractMax, extractMax, insert 3'],
    ['one value, drained past empty', [1], 'extractMax, extractMax, insert 99, insert 98'],
    ['the most values, then the most inserts', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], Array(12).fill('insert 99').join(', ')],
  ])('adversarial: %s', (_, values, text) => {
    const commands = cmd(text);
    const run = runHeap(values, commands);
    const reference = [...values];
    for (const step of endsOfOperations(run.steps)) {
      if (step.op >= 0) {
        const command = commands[step.op];
        if (command.name === 'insert') reference.push(command.args[0]);
        else if (reference.length === 0) expect(step.result).toBe('extractMax: heap is empty');
        else {
          const max = Math.max(...reference);
          reference.splice(reference.indexOf(max), 1);
          expect(step.result).toBe(`extractMax returns ${max}`);
        }
      }
      const heap = step.state.items.map((item) => item.value);
      expect(isHeap(heap)).toBe(true);
      expect(sorted(heap)).toEqual(sorted(reference));
    }
    expectTraceContract(heapTrace(values, commands, run), 'max-heap', run.steps.map((step) => step.state));
  });

  it("the result is the generator's own answer", () => {
    const run = runHeap(HEAP_VALUES, HEAP_COMMANDS);
    const trace = heapTrace(HEAP_VALUES, HEAP_COMMANDS, run);
    const last = run.steps.at(-1)!.state;
    expect(trace.steps.at(-1)!.change).toBe(last);
    expect(trace.result.summary).toContain('extractMax returns 90');
    expect(trace.result.summary).toContain(last.items.map((item) => item.value).join(', '));
    expect(trace.result.stats).toEqual({ comparisons: last.comparisons, swaps: last.swaps });
  });
});

// ---------------------------------------------------------------- Segment tree

const SEG_VALUES = [5, 8, 6, 3, 2, 7, 2, 6];
const SEG_COMMANDS = cmd('query 2 6, update 3 10, query 2 6');

describe('segment trace (segment-tree)', () => {
  it.each([
    ['default', SEG_VALUES, SEG_COMMANDS],
    ['six values, uneven halves', [4, -2, 7, 1, -5, 3], cmd('query 1 4, update 2 -7, query 0 2')],
  ])('keeps the contract: %s', (_, values, commands) => {
    const run = runSegmentTree(values, commands);
    expectTraceContract(segmentTrace(values, commands, run), 'segment-tree', run.steps.map((step) => step.state));
  });

  it('every node holds the brute-force sum of its range, and every query matches brute force, after every operation (random runs)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const n = 2 + Math.floor(next() * 7);
      const values = Array.from({ length: n }, () => Math.floor(next() * 199) - 99);
      const commands: Command[] = Array.from({ length: Math.floor(next() * 13) }, () => {
        const a = Math.floor(next() * n);
        const b = Math.floor(next() * n);
        return next() < 0.5 ? { name: 'query', args: [Math.min(a, b), Math.max(a, b)] } : { name: 'update', args: [a, Math.floor(next() * 199) - 99] };
      });
      const run = runSegmentTree(values, commands);
      const reference = [...values];
      for (const step of endsOfOperations(run.steps)) {
        const command = step.op >= 0 ? commands[step.op] : undefined;
        if (command?.name === 'update') reference[command.args[0]] = command.args[1];
        expect(step.state.values).toEqual(reference);
        for (const node of step.state.nodes) expect(node.sum, `node ${node.id}`).toBe(sum(reference, node.l, node.r));
        if (command?.name === 'query') expect(returned(step.result!)).toBe(sum(reference, command.args[0], command.args[1]));
      }
    }
  });

  it.each([
    ['two values at the limits', [-99, 99], 'query 0 1, update 0 99, query 0 0, query 1 1, update 1 -99, query 0 1'],
    ['seven values, last position', [1, 2, 3, 4, 5, 6, 7], 'query 0 6, update 6 0, query 3 6, query 6 6, update 3 3, query 0 3'],
    ['all zeros', [0, 0, 0, 0, 0], 'query 0 4, update 2 5, query 1 3, query 3 4'],
  ])('adversarial: %s', (_, values, text) => {
    const commands = cmd(text);
    const run = runSegmentTree(values, commands);
    const reference = [...values];
    for (const step of endsOfOperations(run.steps)) {
      const command = step.op >= 0 ? commands[step.op] : undefined;
      if (command?.name === 'update') reference[command.args[0]] = command.args[1];
      for (const node of step.state.nodes) expect(node.sum).toBe(sum(reference, node.l, node.r));
      if (command?.name === 'query') expect(returned(step.result!)).toBe(sum(reference, command.args[0], command.args[1]));
    }
    expectTraceContract(segmentTrace(values, commands, run), 'segment-tree', run.steps.map((step) => step.state));
  });

  it("the result is the generator's own answer", () => {
    const run = runSegmentTree(SEG_VALUES, SEG_COMMANDS);
    const trace = segmentTrace(SEG_VALUES, SEG_COMMANDS, run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1)!.state);
    for (const result of resultsOf(run.steps)) expect(trace.result.summary).toContain(result);
    expect(trace.result.summary).toContain('query 2 6 returns 20');
    expect(trace.result.summary).toContain('query 2 6 returns 27');
  });
});

// ---------------------------------------------------------------- Fenwick tree

const FEN_VALUES = [3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3, 1];
const FEN_COMMANDS = cmd('prefix 11, add 5 3, range 3 9');

describe('fenwick trace (fenwick-tree)', () => {
  it.each([
    ['default', FEN_VALUES, FEN_COMMANDS],
    ['a range from 1', [5, -2, 9, 1, -7, 3, 8], cmd('range 1 6, range 4 4, add 4 -10, range 3 5')],
  ])('keeps the contract: %s', (_, values, commands) => {
    const run = runFenwick(values, commands);
    expectTraceContract(fenwickTrace(values, commands, run), 'fenwick-tree', run.steps.map((step) => step.state));
  });

  it('each tree[i] is the sum of (i − lowbit(i), i], and every prefix sum and range query matches brute force, after every operation (random runs)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const n = 2 + Math.floor(next() * 15);
      const values = Array.from({ length: n }, () => Math.floor(next() * 199) - 99);
      const position = () => 1 + Math.floor(next() * n);
      const commands: Command[] = Array.from({ length: Math.floor(next() * 13) }, () => {
        const pick = next();
        if (pick < 0.33) return { name: 'prefix', args: [position()] };
        if (pick < 0.66) {
          const a = position();
          const b = position();
          return { name: 'range', args: [Math.min(a, b), Math.max(a, b)] };
        }
        return { name: 'add', args: [position(), Math.floor(next() * 199) - 99] };
      });
      const run = runFenwick(values, commands);
      const a = [...values];
      for (const step of endsOfOperations(run.steps)) {
        const command = step.op >= 0 ? commands[step.op] : undefined;
        if (command?.name === 'add') a[command.args[0] - 1] += command.args[1];
        const tree = step.state.tree;
        expect(step.state.values).toEqual(a);
        // Positions are 1-based: tree[i] covers a[i − (i & −i) + 1] to a[i].
        for (let i = 1; i <= n; i++) expect(tree[i], `tree[${i}]`).toBe(sum(a, i - (i & -i), i - 1));
        // An independent prefix read of the stored cells, for every position and every range.
        const readPrefix = (i: number) => {
          let total = 0;
          for (let j = i; j > 0; j -= j & -j) total += tree[j]!;
          return total;
        };
        for (let r = 1; r <= n; r++) {
          expect(readPrefix(r)).toBe(sum(a, 0, r - 1));
          for (let l = 1; l <= r; l++) expect(readPrefix(r) - readPrefix(l - 1)).toBe(sum(a, l - 1, r - 1));
        }
        if (command?.name === 'prefix') expect(returned(step.result!)).toBe(sum(a, 0, command.args[0] - 1));
        if (command?.name === 'range') expect(returned(step.result!)).toBe(sum(a, command.args[0] - 1, command.args[1] - 1));
      }
    }
  });

  it.each([
    ['two values that cancel', [5, -5], 'prefix 2, add 1 -5, range 1 1, range 2 2, prefix 1'],
    ['sixteen values, the last position', Array.from({ length: 16 }, (_, i) => i - 8), 'prefix 16, add 16 50, range 1 16, range 9 16, add 1 -1, prefix 8, range 8 9'],
  ])('adversarial: %s', (_, values, text) => {
    const commands = cmd(text);
    const run = runFenwick(values, commands);
    const a = [...values];
    for (const step of endsOfOperations(run.steps)) {
      const command = step.op >= 0 ? commands[step.op] : undefined;
      if (command?.name === 'add') a[command.args[0] - 1] += command.args[1];
      for (let i = 1; i <= a.length; i++) expect(step.state.tree[i]).toBe(sum(a, i - (i & -i), i - 1));
      if (command?.name === 'prefix') expect(returned(step.result!)).toBe(sum(a, 0, command.args[0] - 1));
      if (command?.name === 'range') expect(returned(step.result!)).toBe(sum(a, command.args[0] - 1, command.args[1] - 1));
    }
    expectTraceContract(fenwickTrace(values, commands, run), 'fenwick-tree', run.steps.map((step) => step.state));
  });

  it("the result is the generator's own answer", () => {
    const run = runFenwick(FEN_VALUES, FEN_COMMANDS);
    const trace = fenwickTrace(FEN_VALUES, FEN_COMMANDS, run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1)!.state);
    for (const result of resultsOf(run.steps)) expect(trace.result.summary).toContain(result);
    expect(trace.result.summary).toContain(`prefix 11 returns ${sum(FEN_VALUES, 0, 10)}`);
  });
});

// ---------------------------------------------------------------- Sparse table

const SPARSE_VALUES = [7, 2, 9, 4, 8, 1, 6, 5, 3, 10, 12, 0];
const SPARSE_COMMANDS = cmd('min 2 7, min 0 3, min 6 11');

describe('sparse trace (sparse-table)', () => {
  it.each([
    ['default', SPARSE_VALUES, SPARSE_COMMANDS],
    ['negative numbers', [4, -6, 3, -2, 8, -9, 5, 0, 1], cmd('min 0 4, min 2 8, min 6 8')],
  ])('keeps the contract: %s', (_, values, commands) => {
    const run = runSparseTable(values, commands);
    expectTraceContract(sparseTrace(values, commands, run), 'sparse-table', run.steps.map((step) => step.state));
  });

  it('every table[k][i] is the brute-force minimum of [i, i + 2^k), and every query matches brute force (random runs)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const n = 2 + Math.floor(next() * 15);
      const a = Array.from({ length: n }, () => Math.floor(next() * 199) - 99);
      const commands: Command[] = Array.from({ length: Math.floor(next() * 13) }, () => {
        const x = Math.floor(next() * n);
        const y = Math.floor(next() * n);
        return { name: 'min', args: [Math.min(x, y), Math.max(x, y)] };
      });
      const run = runSparseTable(a, commands);
      for (const step of endsOfOperations(run.steps)) {
        const rows = step.state.rows;
        let k = 0;
        while (2 ** k <= n) k++;
        expect(rows.length).toBe(k);
        rows.forEach((row, r) => {
          expect(row.length).toBe(n - 2 ** r + 1);
          row.forEach((cell, i) => expect(cell, `st[${r}][${i}]`).toBe(minOf(a, i, i + 2 ** r - 1)));
        });
        // Every query read from the table the textbook way matches the slow minimum.
        for (let l = 0; l < n; l++) {
          for (let r = l; r < n; r++) {
            let p = 0;
            while (2 ** (p + 1) <= r - l + 1) p++;
            expect(Math.min(rows[p][l]!, rows[p][r - 2 ** p + 1]!)).toBe(minOf(a, l, r));
          }
        }
        if (step.op >= 0) expect(returned(step.result!)).toBe(minOf(a, commands[step.op].args[0], commands[step.op].args[1]));
      }
    }
  });

  it.each([
    ['two equal values', [3, 3], 'min 0 1, min 0 0, min 1 1'],
    ['sixteen values, power-of-two ranges', Array.from({ length: 16 }, (_, i) => ((i * 7) % 16) - 8), 'min 0 15, min 0 7, min 8 15, min 5 5, min 1 14, min 3 10'],
    ['a repeated minimum', [-1, 5, -1, 5, -1, 5, -1, 5], 'min 1 1, min 1 3, min 0 7'],
  ])('adversarial: %s', (_, values, text) => {
    const commands = cmd(text);
    const run = runSparseTable(values, commands);
    for (const step of endsOfOperations(run.steps)) {
      step.state.rows.forEach((row, k) => row.forEach((cell, i) => expect(cell).toBe(minOf(values, i, i + 2 ** k - 1))));
      if (step.op >= 0) expect(returned(step.result!)).toBe(minOf(values, commands[step.op].args[0], commands[step.op].args[1]));
    }
    expectTraceContract(sparseTrace(values, commands, run), 'sparse-table', run.steps.map((step) => step.state));
  });

  it("the result is the generator's own answer", () => {
    const run = runSparseTable(SPARSE_VALUES, SPARSE_COMMANDS);
    const trace = sparseTrace(SPARSE_VALUES, SPARSE_COMMANDS, run);
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1)!.state);
    expect(trace.result.summary).toContain('min 2 7 returns 1; min 0 3 returns 2; min 6 11 returns 0');
    expect(trace.result.stats).toEqual({ operations: 3, lookups: 6 });
  });
});

// ---------------------------------------------------------------- The array pages (LabPage)

describe('range pack pages: steps as text and input checks (max-heap, segment-tree, fenwick-tree, sparse-table)', () => {
  it.each(['max-heap', 'segment-tree', 'fenwick-tree', 'sparse-table'])('the %s page shows its steps as text inside the step-by-step region', (id) => {
    const html = renderToString(createElement(() => topics.find((t) => t.id === id)!.render()));
    expect(html).toMatch(/role="region" aria-label="[^"]+, step by step"/);
    expect(html).toMatch(/All (<!-- -->)?\d+(<!-- -->)? steps as text/);
  });

  it('empty and invalid input give a readable message (the page then shows no player)', () => {
    const rule = { min: -99, max: 99, minCount: 2, maxCount: 8 };
    expect(parseValues('', rule).error).toMatch(/Enter between 2 and 8/);
    expect(parseValues('5', rule).error).toMatch(/at least 2/);
    expect(parseValues('5, x', rule).error).toMatch(/"x" is not a whole number/);
    expect(parseValues('5, 500', rule).error).toMatch(/from -99 to 99/);
    const defs = [{ name: 'query', args: [{ name: 'l', min: () => 0, max: (n: number) => n - 1 }, { name: 'r', min: () => 0, max: (n: number) => n - 1 }] }];
    expect(parseCommands('query 1', defs, 4).error).toMatch(/needs 2 numbers/);
    expect(parseCommands('query 1 9', defs, 4).error).toMatch(/from 0 to 3/);
    expect(parseCommands('fly', defs, 4).error).toMatch(/not an operation/);
    // An empty operations list is allowed: the page then only builds the structure.
    expect(parseCommands('', defs, 4)).toEqual({ commands: [] });
  });
});

/** Every step of every array page's run has a sentence that does not point at the drawing. */
describe('range pack text version wording', () => {
  it('no sentence points at the picture', () => {
    const steps: { a11y: string }[] = [
      ...heapTrace(HEAP_VALUES, HEAP_COMMANDS, runHeap(HEAP_VALUES, HEAP_COMMANDS)).steps,
      ...segmentTrace(SEG_VALUES, SEG_COMMANDS, runSegmentTree(SEG_VALUES, SEG_COMMANDS)).steps,
      ...fenwickTrace(FEN_VALUES, FEN_COMMANDS, runFenwick(FEN_VALUES, FEN_COMMANDS)).steps,
    ];
    for (const step of steps) expect(step.a11y).not.toMatch(/drawn|green ring|Each bar shows/);
  });
});

