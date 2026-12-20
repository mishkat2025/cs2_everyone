import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runFenwick } from '../../packs/range/fenwick';
import { isMaxHeap, runHeap } from '../../packs/range/maxHeap';
import { runSegmentTree } from '../../packs/range/segmentTree';
import { runSparseTable } from '../../packs/range/sparseTable';
import { runTraversals } from '../../packs/range/traversal';
import { runTrie, trieWords } from '../../packs/range/trie';
import { MAX_FRAMES } from '../index';
import {
  FENWICK_PREFIX,
  FENWICK_VALUES,
  HEAP_VALUES,
  SEGMENT_QUERY,
  SEGMENT_VALUES,
  SPARSE_QUERY,
  SPARSE_VALUES,
  TRIE_WORDS,
  WALK_ORDER,
  WALK_VALUES,
  ids,
  kit,
  type RangeFrame,
} from './range';

const framesOf = <K extends RangeFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as RangeFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<RangeFrame, { kind: K }>[];
};
/** The number at the end of a result such as "query 1 3 returns 7". */
const number = (result: string | undefined) => Number(result!.match(/-?\d+$/)![0]);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe('the range kit', () => {
  it('draws the six trees and range structures and nothing else', () => {
    expect(ids).toEqual(['trie', 'tree-traversals', 'max-heap', 'segment-tree', 'fenwick-tree', 'sparse-table']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
    expect(kit.frames('constructor')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      const text = html.replace(/<[^>]*>/g, '');
      expect(text.length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: every shape stays inside the picture', (id) => {
    for (const frame of kit.frames(id)!) {
      const html = renderToString(<kit.Picture frame={frame} />);
      for (const [, name, value] of html.matchAll(/ (x|y|cx|cy|x1|y1|x2|y2)="([^"]+)"/g)) {
        const limit = name.startsWith('x') || name === 'cx' ? 80 : 56;
        expect(Number(value), `${name} in ${id}`).toBeGreaterThanOrEqual(0);
        expect(Number(value), `${name} in ${id}`).toBeLessThanOrEqual(limit);
      }
    }
  });
});

describe('the pictures come from the topics\' own steps', () => {
  it('trie: starts with the root alone and ends holding the words the trie itself holds', () => {
    const frames = framesOf('trie', 'trie');
    expect(frames[0].nodes.map((node) => node.letter)).toEqual(['']);
    const last = frames[frames.length - 1];
    // Spell every path from the root down to an end mark.
    const spell = (id: number): string => {
      const node = last.nodes.find((one) => one.id === id)!;
      return node.parent === undefined ? '' : spell(node.parent) + node.letter;
    };
    const words = last.nodes.filter((node) => node.end).map((node) => spell(node.id)).sort();
    const own = runTrie(TRIE_WORDS.map((text) => ({ name: 'insert', text })));
    expect(words).toEqual(trieWords(own));
    expect(words).toEqual([...TRIE_WORDS].sort());
    // The shared first letter is stored once: fewer nodes than letters.
    expect(last.nodes).toHaveLength(own[own.length - 1].state.nodes.length);
    expect(last.nodes.length - 1).toBeLessThan(TRIE_WORDS.join('').length);
    // A node never moves once it is there, and a child is below its parent.
    for (const frame of frames) {
      for (const node of frame.nodes) {
        const end = last.nodes.find((one) => one.id === node.id)!;
        expect([node.x, node.y]).toEqual([end.x, end.y]);
        const parent = frame.nodes.find((one) => one.id === node.parent);
        if (parent) expect(node.y).toBeGreaterThan(parent.y);
      }
    }
  });

  it('tree-traversals: the visiting order grows by one node a frame and ends as the walk\'s own answer', () => {
    const frames = framesOf('tree-traversals', 'walk');
    const own = runTraversals([...WALK_VALUES.map((value) => ({ name: 'insert', value })), { name: WALK_ORDER }]);
    const answer = own[own.length - 1].result!.replace(`${WALK_ORDER}: `, '').split(' ').map(Number);
    expect(frames[0].output).toEqual([]);
    const last = frames[frames.length - 1];
    expect(last.output).toEqual(answer);
    // Inorder on a search tree is sorted order.
    expect(last.output).toEqual([...WALK_VALUES].sort((a, b) => a - b));
    expect(last.nodes.every((node) => node.tone === 'done')).toBe(true);
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i].output.length - frames[i - 1].output.length).toBeLessThanOrEqual(1);
      expect(frames[i].output.slice(0, frames[i - 1].output.length)).toEqual(frames[i - 1].output);
    }
    // A smaller value is to the left of its parent, a larger one to the right.
    for (const node of last.nodes) {
      const parent = last.nodes.find((one) => one.value === node.parent);
      if (!parent) continue;
      expect(node.y).toBeGreaterThan(parent.y);
      expect(node.x < parent.x).toBe(node.value < parent.value);
    }
  });

  it('max-heap: starts as the unsorted array and ends as the heap the build itself makes', () => {
    const frames = framesOf('max-heap', 'heap');
    const inOrder = (frame: (typeof frames)[number]) => [...frame.items].sort((a, b) => a.place - b.place).map((item) => item.value);
    expect(inOrder(frames[0])).toEqual(HEAP_VALUES);
    expect(isMaxHeap(HEAP_VALUES)).toBe(false);
    const last = inOrder(frames[frames.length - 1]);
    const own = runHeap(HEAP_VALUES, []).steps;
    expect(last).toEqual(own[own.length - 1].state.items.map((item) => item.value));
    expect(isMaxHeap(last)).toBe(true);
    expect(last[0]).toBe(Math.max(...HEAP_VALUES));
    // Every frame holds the same values, each in a place of its own, listed in the same order.
    for (const frame of frames) {
      expect(frame.items.map((item) => item.id)).toEqual(HEAP_VALUES.map((_, i) => i));
      expect(frame.items.map((item) => item.place).sort()).toEqual(HEAP_VALUES.map((_, i) => i));
      expect(frame.items.map((item) => item.value)).toEqual(HEAP_VALUES);
    }
  });

  it('segment-tree: starts from the built tree and ends with green nodes that add up to the query\'s own answer', () => {
    const frames = framesOf('segment-tree', 'segment');
    const [l, r] = SEGMENT_QUERY.args;
    const own = runSegmentTree(SEGMENT_VALUES, [SEGMENT_QUERY]).steps;
    const answer = number(own[own.length - 1].result);
    expect(answer).toBe(sum(SEGMENT_VALUES.slice(l, r + 1)));
    // The first frame is the whole tree, every sum written, nothing coloured yet.
    expect(frames[0].nodes.every((node) => node.tone === 'idle' && node.sum === sum(SEGMENT_VALUES.slice(node.l, node.r + 1)))).toBe(true);
    expect(frames[0].nodes.find((node) => node.id === 1)!.sum).toBe(sum(SEGMENT_VALUES));
    const last = frames[frames.length - 1];
    expect(last.query).toEqual({ l, r });
    const used = last.nodes.filter((node) => node.tone === 'done');
    expect(sum(used.map((node) => node.sum!))).toBe(answer);
    // The green nodes cover the range exactly, once each.
    expect(used.flatMap((node) => Array.from({ length: node.r - node.l + 1 }, (_, i) => node.l + i)).sort()).toEqual(
      Array.from({ length: r - l + 1 }, (_, i) => l + i),
    );
    expect(used.length).toBeLessThan(r - l + 1);
  });

  it('fenwick-tree: the running sum ends as the prefix sum the tree itself returns, from fewer cells than values', () => {
    const frames = framesOf('fenwick-tree', 'fenwick');
    const [i] = FENWICK_PREFIX.args;
    const own = runFenwick(FENWICK_VALUES, [FENWICK_PREFIX]).steps;
    const answer = number(own[own.length - 1].result);
    expect(answer).toBe(sum(FENWICK_VALUES.slice(0, i)));
    expect(frames[0].sum).toBeUndefined();
    expect(frames[0].bars.every((tone) => tone === 'idle')).toBe(true);
    const last = frames[frames.length - 1];
    expect(last.sum).toBe(answer);
    // 7 = 111 in binary: tree[7], tree[6] and tree[4], which cover a[7], a[5..6] and a[1..4].
    const lit = last.bars.flatMap((tone, at) => (tone === 'done' ? [at + 1] : []));
    expect(lit).toEqual([4, 6, 7]);
    expect(last.cells.map((tone) => tone === 'done')).toEqual(FENWICK_VALUES.map((_, at) => at < i));
    // The sum only ever grows by one cell at a time, and no two frames in a row are the same.
    for (let k = 1; k < frames.length; k++) {
      expect(frames[k]).not.toEqual(frames[k - 1]);
      const before = frames[k - 1].bars.filter((tone) => tone === 'done').length;
      expect(frames[k].bars.filter((tone) => tone === 'done').length - before).toBeLessThanOrEqual(1);
    }
  });

  it('sparse-table: starts empty, fills in, and ends with the minimum the table itself returns marked green', () => {
    const frames = framesOf('sparse-table', 'sparse');
    const [l, r] = SPARSE_QUERY.args;
    const own = runSparseTable(SPARSE_VALUES, [SPARSE_QUERY]).steps;
    const answer = number(own[own.length - 1].result);
    expect(answer).toBe(Math.min(...SPARSE_VALUES.slice(l, r + 1)));
    expect(frames[0].rows.flat().every((value) => value === undefined)).toBe(true);
    const last = frames[frames.length - 1];
    // Every cell is the minimum of its stretch of 2^k values.
    last.rows.forEach((row, k) => row.forEach((value, i) => expect(value).toBe(Math.min(...SPARSE_VALUES.slice(i, i + 2 ** k)))));
    expect(last.rows[0]).toEqual(SPARSE_VALUES);
    const green = last.rows.flatMap((row, k) => row.filter((_, i) => last.tones[k][i] === 'done'));
    expect(green).toEqual([answer]);
    // The two cells read are in the same row, and their stretches overlap.
    const read = last.tones.flatMap((row, k) => row.flatMap((tone, i) => (tone === 'idle' ? [] : [{ k, i }])));
    expect(read).toHaveLength(2);
    expect(read[0].k).toBe(read[1].k);
    expect(read[1].i - read[0].i).toBeLessThan(2 ** read[0].k);
    // Cells are only ever written, never taken back.
    for (let f = 1; f < frames.length; f++) {
      const written = (frame: (typeof frames)[number]) => frame.rows.flat().filter((value) => value !== undefined).length;
      expect(written(frames[f])).toBeGreaterThanOrEqual(written(frames[f - 1]));
    }
  });
});
