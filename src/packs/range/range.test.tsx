// Tests for the trees and range-query pack. Each structure is checked against
// a plain model (a set of words, a sorted list, sums and minimums worked out
// the slow way) on many random inputs, against small worked examples, and
// against the answers its code samples gave when they were compiled and run
// in Python, Java, C++ and C outside the repository. Every page is also drawn.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, parseCode, type Language, type Sources } from '../../dsa/code';
import { parseOps, type Op, type Step, type Structure } from '../../structures/types';
import { topics } from './index';
import { seeded, show } from './input';
import { runTrie, trieWords, triePseudocode, type TrieState } from './trie';
import { trieSources } from './trieCode';
import { trie } from './triePage';
import { MAX_LEVEL, runTraversals, traversalPseudocode } from './traversal';
import { traversalSources } from './traversalCode';
import { treeTraversals } from './traversalPage';
import type { Command } from './input';
import type { LabTrace } from './LabPage';
import { MAX_HEAP_VALUES, heapPseudocode, isMaxHeap, runHeap, type HeapState } from './maxHeap';
import { heapSources } from './maxHeapCode';
import { HeapView as HeapViewForTest } from './maxHeapPage';
import { MAX_SEG_VALUES, runSegmentTree, segPseudocode } from './segmentTree';
import { segSources } from './segmentTreeCode';
import { SegmentView } from './segmentTreePage';
import { MAX_FENWICK_VALUES, fenwickPseudocode, lowbit, runFenwick } from './fenwick';
import { fenwickSources } from './fenwickCode';
import { FenwickView } from './fenwickPage';
import { MAX_SPARSE_VALUES, runSparseTable, sparsePseudocode } from './sparseTable';
import { sparseSources } from './sparseTableCode';
import { SparseView } from './sparseTablePage';

const EXPECTED = [
  ['trie', 'Trees'],
  ['tree-traversals', 'Trees'],
  ['max-heap', 'Trees'],
  ['segment-tree', 'Range queries'],
  ['fenwick-tree', 'Range queries'],
  ['sparse-table', 'Range queries'],
];

/** Reads an operation list with the page's own parser. */
function opsOf(structure: Structure, text: string): Op[] {
  const { ops, error } = parseOps(text, structure.operations);
  if (!ops) throw new Error(error);
  return ops;
}

/** What the operations gave back, the newest result of each. */
function results<S>(steps: { op: number; result?: string; state: S }[]): string[] {
  const latest = new Map<number, string>();
  for (const step of steps) if (step.result) latest.set(step.op, step.result);
  return [...latest.values()];
}

/** Checks a set of code samples: every marker points at a real pseudocode line, and the samples stay short. */
function checkSources(sources: Sources, pseudocode: string[], used: number[]) {
  for (const language of LANGUAGES.filter((l) => l.id !== 'pseudocode')) {
    const lines = parseCode(sources[language.id as Exclude<Language, 'pseudocode'>]);
    const marked = new Set(lines.flatMap((line) => (line.step === undefined ? [] : [line.step])));
    for (const step of marked) expect(step, language.label).toBeLessThan(pseudocode.length);
    for (const line of used) expect(marked.has(line), `${language.label} marks pseudocode line ${line}`).toBe(true);
    expect(lines.some((line) => line.text.includes('@@'))).toBe(false);
    expect(lines.length, language.label).toBeLessThanOrEqual(70);
  }
}

describe('the pack', () => {
  it('lists every topic with the right id and group', () => {
    expect(topics.map((topic) => [topic.id, topic.group])).toEqual(EXPECTED);
    for (const topic of topics) expect(topic.summary.length).toBeLessThan(200);
  });

  it.each(EXPECTED.map(([id]) => id))('draws the %s page', (id) => {
    const topic = topics.find((t) => t.id === id)!;
    const started = performance.now();
    const html = renderToString(topic.render());
    expect(html.length).toBeGreaterThan(200);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

/* ---------- Trie ---------- */

const WORDS = ['a', 'an', 'and', 'ant', 'at', 'car', 'cart', 'cat', 'do', 'dog', 'dot', 'tea', 'ten', 'to'];

describe('trie', () => {
  it('stores, finds and deletes the default words', () => {
    const steps = runTrie(opsOf(trie, trie.defaultOps));
    expect(results(steps)).toEqual(['search car: true', 'search ca: false', 'startsWith ca: true', 'delete cart: done']);
    expect(trieWords(steps)).toEqual(['car', 'cat', 'do', 'dog']);
    // "cart" shared c, a, r with "car", so deleting it removes only the t.
    const last = steps[steps.length - 1].state;
    expect(last.nodes.length).toBe(1 + 4 + 3);
    expect(steps.length).toBeGreaterThan(10);
    expect(steps.length).toBeLessThan(120);
  });

  it('agrees with a plain set of words on random operations', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const ops: Op[] = Array.from({ length: 20 }, () => {
        const roll = next();
        const name = roll < 0.4 ? 'insert' : roll < 0.6 ? 'search' : roll < 0.8 ? 'startsWith' : 'delete';
        return { name, text: WORDS[Math.floor(next() * WORDS.length)] };
      });
      const set = new Set<string>();
      const expected: string[] = [];
      for (const op of ops) {
        const word = op.text!;
        if (op.name === 'insert') set.add(word);
        else if (op.name === 'search') expected.push(`search ${word}: ${set.has(word)}`);
        else if (op.name === 'startsWith') expected.push(`startsWith ${word}: ${[...set].some((w) => w.startsWith(word))}`);
        else expected.push(`delete ${word}: ${set.delete(word) ? 'done' : 'not found'}`);
      }
      const steps = runTrie(ops);
      expect(results(steps)).toEqual(expected);
      expect(trieWords(steps)).toEqual([...set].sort());
      // No node is left over: the trie has exactly one node per distinct prefix of the stored words.
      const prefixes = new Set<string>();
      for (const word of set) for (let i = 1; i <= word.length; i++) prefixes.add(word.slice(0, i));
      expect(steps[steps.length - 1].state.nodes.length).toBe(1 + prefixes.size);
    }
  });

  it('keeps the picture one size for the whole run and puts parents over their children', () => {
    const steps = runTrie(opsOf(trie, 'insert in, insert inn, insert ink, insert into, insert tin, delete into'));
    const sizes = new Set(steps.map((step) => `${step.state.columns}x${step.state.levels}`));
    expect(sizes.size).toBe(1);
    for (const step of steps) {
      const byId = new Map(step.state.nodes.map((node) => [node.id, node]));
      for (const node of step.state.nodes) {
        if (node.parent === undefined) continue;
        expect(byId.get(node.parent)!.level).toBe(node.level - 1);
      }
    }
  });

  it('matches the code samples run on the same operations', () => {
    // From the Python, Java, C++ and C harnesses: the same list gave these answers in all four.
    const steps = runTrie(opsOf(trie, 'insert tea, insert team, insert ten, search te, startsWith te, search tea, delete tea, search team, search tea'));
    expect(results(steps)).toEqual([
      'search te: false',
      'startsWith te: true',
      'search tea: true',
      'delete tea: done',
      'search team: true',
      'search tea: false',
    ]);
    const used = new Set(steps.map((step) => step.line));
    checkSources(trieSources, triePseudocode, [...used]);
  });

  it('draws every step of every example', () => {
    for (const preset of trie.presets) {
      for (const step of runTrie(opsOf(trie, preset.ops)) as Step<TrieState>[]) {
        expect(renderToString(trie.render(step.state)).length).toBeGreaterThan(200);
      }
    }
    expect(renderToString(trie.render(undefined)).length).toBeGreaterThan(200);
  });
});

/* ---------- Tree traversals ---------- */

describe('tree traversals', () => {
  const BUILD = 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80';

  it('gives the textbook orders for a full tree of seven', () => {
    const steps = runTraversals(opsOf(treeTraversals, `${BUILD}, inorder, preorder, postorder, levelorder`));
    expect(results(steps)).toEqual([
      'inorder: 20 30 40 50 60 70 80',
      'preorder: 50 30 20 40 70 60 80',
      'postorder: 20 40 30 60 80 70 50',
      'levelorder: 50 30 70 20 40 60 80',
    ]);
  });

  it('agrees with a plain recursive walk on random trees', () => {
    type N = { v: number; l?: N; r?: N };
    const add = (node: N | undefined, v: number, depth: number): N | undefined => {
      if (!node) return depth <= MAX_LEVEL ? { v } : undefined;
      if (v < node.v) node.l = add(node.l, v, depth + 1);
      else if (v > node.v) node.r = add(node.r, v, depth + 1);
      return node;
    };
    const walk = (node: N | undefined, order: string, out: number[]) => {
      if (!node) return out;
      if (order === 'preorder') out.push(node.v);
      walk(node.l, order, out);
      if (order === 'inorder') out.push(node.v);
      walk(node.r, order, out);
      if (order === 'postorder') out.push(node.v);
      return out;
    };
    const levels = (root: N | undefined) => {
      const out: number[] = [];
      const queue = root ? [root] : [];
      while (queue.length) {
        const node = queue.shift()!;
        out.push(node.v);
        if (node.l) queue.push(node.l);
        if (node.r) queue.push(node.r);
      }
      return out;
    };
    for (let seed = 1; seed <= 300; seed++) {
      const next = seeded(seed);
      const ops: Op[] = Array.from({ length: 1 + Math.floor(next() * 15) }, () => ({ name: 'insert', value: 1 + Math.floor(next() * 99) }));
      let root: N | undefined;
      for (const op of ops) root = add(root, op.value!, 0) ?? root;
      const orders = ['inorder', 'preorder', 'postorder', 'levelorder'];
      const steps = runTraversals([...ops, ...orders.map((name) => ({ name }))]);
      const want = orders.map((order) => `${order}: ${(order === 'levelorder' ? levels(root) : walk(root, order, [])).join(' ')}`);
      expect(results(steps).slice(-4)).toEqual(want);
      // The call stack is never deeper than the tree, and it is empty when a traversal ends.
      for (const step of steps) expect(step.state.frames.length).toBeLessThanOrEqual(MAX_LEVEL + 1);
      expect(steps[steps.length - 1].state.frames).toEqual([]);
      // Inorder of a search tree is sorted.
      const sorted = results(steps).find((r) => r.startsWith('inorder'))!.split(': ')[1].split(' ').map(Number);
      expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    }
  });

  it('refuses a node that would be too deep to draw', () => {
    const steps = runTraversals(opsOf(treeTraversals, 'insert 1, insert 2, insert 3, insert 4, insert 5, insert 6, insert 7, insert 8, insert 9'));
    expect(steps.some((step) => step.error)).toBe(true);
    expect(steps[steps.length - 1].state.nodes.length).toBe(MAX_LEVEL + 1);
  });

  it('lights the edge into the node an insert has just reached', () => {
    const steps = runTraversals(opsOf(treeTraversals, 'insert 50, insert 30, insert 20'));
    // "20 is smaller than 30": the walk has come down 50 to 30, so that edge is lit, and nothing below it yet.
    const atThirty = steps.find((step) => step.op === 2 && step.line === 1 && step.note.includes('than 30'))!;
    const lit = atThirty.state.nodes.filter((node) => node.lit).map((node) => node.value);
    expect(lit).toContain(30);
    expect(lit).not.toContain(20);
  });

  it('handles an empty tree', () => {
    expect(results(runTraversals(opsOf(treeTraversals, 'inorder, levelorder')))).toEqual(['inorder: (empty)', 'levelorder: (empty)']);
  });

  it('has code that marks every line the steps use', () => {
    const steps = runTraversals(opsOf(treeTraversals, `${BUILD}, insert 40, inorder, preorder, postorder, levelorder`));
    checkSources(traversalSources, traversalPseudocode, [...new Set(steps.map((step) => step.line))]);
    expect(steps.filter((s) => s.op === 7).length).toBeGreaterThan(0);
  });

  it('draws every step of every example', () => {
    for (const preset of treeTraversals.presets) {
      const steps = runTraversals(opsOf(treeTraversals, preset.ops));
      expect(steps.length).toBeLessThan(120);
      for (const step of steps) expect(renderToString(treeTraversals.render(step.state)).length).toBeGreaterThan(200);
    }
    expect(renderToString(treeTraversals.render(undefined)).length).toBeGreaterThan(200);
  });
});

/* ---------- Max-heap ---------- */

const heapArray = (trace: LabTrace<HeapState>) => trace.steps[trace.steps.length - 1].state.items.map((item) => item.value);
const cmd = (text: string): Command[] =>
  text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, ...args] = part.split(/\s+/);
      return { name, args: args.map(Number) };
    });

describe('max-heap', () => {
  it('builds the textbook heap (CLRS, BUILD-MAX-HEAP)', () => {
    const trace = runHeap([4, 1, 3, 2, 16, 9, 10, 14, 8, 7], []);
    expect(heapArray(trace)).toEqual([16, 14, 10, 8, 7, 9, 3, 2, 4, 1]);
    expect(trace.start.items.map((item) => item.value)).toEqual([4, 1, 3, 2, 16, 9, 10, 14, 8, 7]);
  });

  it('agrees with a plain heap on random arrays and operations', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const next = seeded(seed);
      const values = Array.from({ length: 1 + Math.floor(next() * MAX_HEAP_VALUES) }, () => 1 + Math.floor(next() * 99));
      const commands: Command[] = Array.from({ length: Math.floor(next() * 12) }, () =>
        next() < 0.5 ? { name: 'insert', args: [1 + Math.floor(next() * 99)] } : { name: 'extractMax', args: [] },
      );
      // An independent Floyd build and heap operations.
      const a = [...values];
      const down = (start: number) => {
        let i = start;
        while (2 * i + 1 < a.length) {
          let c = 2 * i + 1;
          if (c + 1 < a.length && a[c + 1] > a[c]) c++;
          if (a[i] >= a[c]) break;
          [a[i], a[c]] = [a[c], a[i]];
          i = c;
        }
      };
      for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) down(i);
      const built = [...a];
      const want: string[] = [];
      for (const command of commands) {
        if (command.name === 'insert') {
          a.push(command.args[0]);
          let i = a.length - 1;
          while (i > 0 && a[i] > a[Math.floor((i - 1) / 2)]) {
            const p = Math.floor((i - 1) / 2);
            [a[i], a[p]] = [a[p], a[i]];
            i = p;
          }
        } else if (a.length === 0) want.push('extractMax: heap is empty');
        else {
          const top = a[0];
          const last = a.pop()!;
          if (a.length) {
            a[0] = last;
            down(0);
          }
          want.push(`extractMax returns ${top}`);
        }
      }
      const trace = runHeap(values, commands);
      const buildEnd = trace.steps.filter((step) => step.op === -1).at(-1)!;
      expect(buildEnd.state.items.map((item) => item.value)).toEqual(built);
      expect(isMaxHeap(built)).toBe(true);
      expect(buildEnd.state.buildSwaps).toBeLessThanOrEqual(Math.max(0, values.length - 1));
      expect(results(trace.steps)).toEqual(want);
      if (trace.steps.length) expect(heapArray(trace)).toEqual(a);
    }
  });

  it('needs no swaps for an array that is already a heap', () => {
    const trace = runHeap([90, 70, 80, 30, 60, 50, 40, 10, 20], []);
    expect(trace.steps.at(-1)!.state.buildSwaps).toBe(0);
  });

  it('matches the code samples run on the same input', () => {
    // The Python, Java, C++ and C harnesses printed the same heap and the same extracted values.
    const trace = runHeap([30, 15, 52, 8, 41, 27, 66, 12, 90, 47], cmd('insert 70, extractMax, extractMax'));
    expect(trace.steps.filter((step) => step.op === -1).at(-1)!.state.items.map((item) => item.value)).toEqual([90, 47, 66, 15, 41, 27, 52, 12, 8, 30]);
    expect(results(trace.steps)).toEqual(['extractMax returns 90', 'extractMax returns 70']);
    checkSources(heapSources, heapPseudocode, [...new Set(trace.steps.map((step) => step.line))]);
  });

  it('keeps the default run a sensible length and draws every step', () => {
    const page = topics.find((t) => t.id === 'max-heap')!;
    expect(renderToString(page.render()).length).toBeGreaterThan(200);
    const trace = runHeap([30, 15, 52, 8, 41, 27, 66, 12, 90, 47], cmd('insert 70, extractMax'));
    expect(trace.steps.length).toBeGreaterThan(10);
    expect(trace.steps.length).toBeLessThan(120);
    for (const step of trace.steps) expect(renderToString(<HeapViewForTest state={step.state} />).length).toBeGreaterThan(200);
  });
});

/* ---------- Segment tree ---------- */

/** A random array and a random list of commands of the given kinds. */
function randomRun(seed: number, minN: number, maxN: number, kinds: ((next: () => number, n: number) => Command)[], lo = -99, hi = 99) {
  const next = seeded(seed);
  const n = minN + Math.floor(next() * (maxN - minN + 1));
  const values = Array.from({ length: n }, () => lo + Math.floor(next() * (hi - lo + 1)));
  const commands = Array.from({ length: 1 + Math.floor(next() * 11) }, () => kinds[Math.floor(next() * kinds.length)](next, n));
  return { values, commands };
}
const pick = (next: () => number, low: number, high: number) => low + Math.floor(next() * (high - low + 1));
const rangeArgs = (next: () => number, n: number) => {
  const l = pick(next, 0, n - 1);
  return [l, pick(next, l, n - 1)];
};
const sum = (a: number[], l: number, r: number) => a.slice(l, r + 1).reduce((t, v) => t + v, 0);

describe('segment tree', () => {
  it('answers the default example', () => {
    const trace = runSegmentTree([5, 8, 6, 3, 2, 7, 2, 6], cmd('query 2 6, update 3 10, query 2 6'));
    expect(results(trace.steps)).toEqual(['query 2 6 returns 20', 'update 3 10: done', 'query 2 6 returns 27']);
    expect(trace.steps.length).toBeGreaterThan(10);
    expect(trace.steps.length).toBeLessThan(120);
  });

  it('agrees with adding up the array on random inputs', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { values, commands } = randomRun(seed, 2, MAX_SEG_VALUES, [
        (next, n) => ({ name: 'query', args: rangeArgs(next, n) }),
        (next, n) => ({ name: 'update', args: [pick(next, 0, n - 1), pick(next, -99, 99)] }),
      ]);
      const a = [...values];
      const want: string[] = [];
      for (const c of commands) {
        if (c.name === 'query') want.push(`query ${c.args[0]} ${c.args[1]} returns ${show(sum(a, c.args[0], c.args[1]))}`);
        else {
          a[c.args[0]] = c.args[1];
          want.push(`update ${c.args[0]} ${show(c.args[1])}: done`);
        }
      }
      const trace = runSegmentTree(values, commands);
      expect(results(trace.steps)).toEqual(want);
      // Every node stores the sum of its stretch at the end, and no query looks at more than 4 nodes a level.
      const last = trace.steps.at(-1)!.state;
      for (const node of last.nodes) expect(node.sum).toBe(sum(a, node.l, node.r));
      const levels = Math.ceil(Math.log2(values.length)) + 1;
      for (const step of trace.steps) expect(step.state.visited).toBeLessThanOrEqual(4 * levels);
    }
  });

  it('matches the code samples run on the same input', () => {
    // The four harnesses printed these answers for the same commands.
    const trace = runSegmentTree([4, -2, 7, 1, -5, 3], cmd('query 1 4, update 2 -7, query 0 2, query 0 5, query 5 5'));
    expect(results(trace.steps)).toEqual(['query 1 4 returns 1', 'update 2 −7: done', 'query 0 2 returns −5', 'query 0 5 returns −6', 'query 5 5 returns 3']);
    checkSources(segSources, segPseudocode, [...new Set(trace.steps.map((step) => step.line))]);
  });

  it('draws every step', () => {
    const trace = runSegmentTree([5, 8, 6, 3, 2, 7, 2, 6], cmd('query 2 6, update 3 10'));
    expect(renderToString(<SegmentView state={trace.start} />).length).toBeGreaterThan(200);
    for (const step of trace.steps) expect(renderToString(<SegmentView state={step.state} />).length).toBeGreaterThan(200);
  });
});

/* ---------- Fenwick tree ---------- */

describe('fenwick tree', () => {
  it('answers the default example', () => {
    const values = [3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3, 1];
    const trace = runFenwick(values, cmd('prefix 11, add 5 3, range 3 9'));
    // 3+2−1+6+5+4−3+3+7+2+3 = 31; then a[5] = 8, and a[3..9] = −1+6+8+4−3+3+7 = 24.
    expect(results(trace.steps)).toEqual(['prefix 11 returns 31', 'add 5 3: done', 'range 3 9 returns 24']);
    expect(trace.steps.length).toBeGreaterThan(10);
    expect(trace.steps.length).toBeLessThan(120);
  });

  it('builds the cells each covering the last (i & −i) values', () => {
    const values = [3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3, 1];
    const tree = runFenwick(values, []).steps.at(-1)!.state.tree;
    for (let i = 1; i <= values.length; i++) expect(tree[i]).toBe(sum(values, i - lowbit(i), i - 1));
    // The usual worked example: tree = 3, 5, −1, 10, 5, 9, −3, 19, 7, 9, 3, 13.
    expect(tree.slice(1)).toEqual([3, 5, -1, 10, 5, 9, -3, 19, 7, 9, 3, 13]);
  });

  it('agrees with adding up the array on random inputs', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { values, commands } = randomRun(seed, 2, MAX_FENWICK_VALUES, [
        (next, n) => ({ name: 'prefix', args: [pick(next, 1, n)] }),
        (next, n) => {
          const [l, r] = rangeArgs(next, n);
          return { name: 'range', args: [l + 1, r + 1] };
        },
        (next, n) => ({ name: 'add', args: [pick(next, 1, n), pick(next, -99, 99)] }),
      ]);
      const a = [...values];
      const want: string[] = [];
      for (const c of commands) {
        if (c.name === 'prefix') want.push(`prefix ${c.args[0]} returns ${show(sum(a, 0, c.args[0] - 1))}`);
        else if (c.name === 'range') want.push(`range ${c.args[0]} ${c.args[1]} returns ${show(sum(a, c.args[0] - 1, c.args[1] - 1))}`);
        else {
          a[c.args[0] - 1] += c.args[1];
          want.push(`add ${c.args[0]} ${show(c.args[1])}: done`);
        }
      }
      const trace = runFenwick(values, commands);
      expect(results(trace.steps)).toEqual(want);
      const last = trace.steps.at(-1)!.state;
      expect(last.values).toEqual(a);
      for (let i = 1; i <= a.length; i++) expect(last.tree[i]).toBe(sum(a, i - lowbit(i), i - 1));
      // No operation needs more than about 2 log n jumps (a range is two prefix loops).
      for (const step of trace.steps) expect(step.state.hops).toBeLessThanOrEqual(2 * (Math.floor(Math.log2(a.length)) + 1));
    }
  });

  it('matches the code samples run on the same input', () => {
    // The four harnesses printed these answers for the same commands.
    const trace = runFenwick([5, -2, 9, 1, -7, 3, 8], cmd('range 1 6, range 4 4, add 4 -10, range 3 5, prefix 7'));
    expect(results(trace.steps)).toEqual(['range 1 6 returns 9', 'range 4 4 returns 1', 'add 4 −10: done', 'range 3 5 returns −7', 'prefix 7 returns 7']);
    checkSources(fenwickSources, fenwickPseudocode, [...new Set(trace.steps.map((step) => step.line))]);
  });

  it('draws every step', () => {
    const trace = runFenwick([3, 2, -1, 6, 5, 4, -3, 3, 7, 2, 3, 1], cmd('prefix 11, add 5 3, range 3 9'));
    expect(renderToString(<FenwickView state={trace.start} />).length).toBeGreaterThan(200);
    for (const step of trace.steps) expect(renderToString(<FenwickView state={step.state} />).length).toBeGreaterThan(200);
  });
});

/* ---------- Sparse table ---------- */

describe('sparse table', () => {
  const least = (a: number[], l: number, r: number) => Math.min(...a.slice(l, r + 1));

  it('answers the default example', () => {
    const trace = runSparseTable([7, 2, 9, 4, 8, 1, 6, 5, 3, 10, 12, 0], cmd('min 2 7, min 0 3, min 6 11'));
    expect(results(trace.steps)).toEqual(['min 2 7 returns 1', 'min 0 3 returns 2', 'min 6 11 returns 0']);
    expect(trace.steps.length).toBeGreaterThan(10);
    expect(trace.steps.length).toBeLessThan(120);
  });

  it('agrees with the slow minimum on random inputs, and every cell holds its stretch minimum', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { values, commands } = randomRun(seed, 2, MAX_SPARSE_VALUES, [(next, n) => ({ name: 'min', args: rangeArgs(next, n) })]);
      const trace = runSparseTable(values, commands);
      expect(results(trace.steps)).toEqual(commands.map((c) => `min ${c.args[0]} ${c.args[1]} returns ${show(least(values, c.args[0], c.args[1]))}`));
      const rows = trace.steps.at(-1)!.state.rows;
      expect(rows.length).toBe(Math.floor(Math.log2(values.length)) + 1);
      rows.forEach((row, k) => {
        expect(row.length).toBe(values.length - 2 ** k + 1);
        row.forEach((value, i) => expect(value).toBe(least(values, i, i + 2 ** k - 1)));
      });
      // The two stretches of every query lie inside the range and cover all of it.
      for (const step of trace.steps) {
        const q = step.state.query;
        if (!q || step.state.stretches.length !== 2) continue;
        const [s1, s2] = step.state.stretches;
        expect(s1.from).toBe(q.l);
        expect(s2.to).toBe(q.r);
        expect(s2.from).toBeLessThanOrEqual(s1.to + 1);
      }
    }
  });

  it('matches the code samples run on the same input', () => {
    // The four harnesses printed these answers for the same queries.
    const trace = runSparseTable([4, -6, 3, -2, 8, -9, 5, 0, 1], cmd('min 0 4, min 2 8, min 6 8, min 3 3, min 0 8'));
    expect(results(trace.steps)).toEqual(['min 0 4 returns −6', 'min 2 8 returns −9', 'min 6 8 returns 0', 'min 3 3 returns −2', 'min 0 8 returns −9']);
    checkSources(sparseSources, sparsePseudocode, [...new Set(trace.steps.map((step) => step.line))]);
  });

  it('draws every step', () => {
    const trace = runSparseTable([7, 2, 9, 4, 8, 1, 6, 5, 3, 10, 12, 0], cmd('min 2 7, min 3 3'));
    expect(renderToString(<SparseView state={trace.start} />).length).toBeGreaterThan(200);
    for (const step of trace.steps) expect(renderToString(<SparseView state={step.state} />).length).toBeGreaterThan(200);
  });
});
