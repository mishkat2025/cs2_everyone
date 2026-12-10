// A 2-3-4 tree: a B-tree of order 4, where every node holds one, two or three
// keys and a node with k keys has k + 1 children. Insert walks down from the
// root and splits every full node it meets on the way (its middle key moves
// up into the parent), so the leaf it reaches always has room. This is the
// insert of Cormen et al., Introduction to Algorithms, chapter 18, with t = 2.
// This file works out the steps; ../bTree.tsx draws them.

import type { Op, Step } from '../../../structures/types';
import type { Mark } from './tree';

/** Most keys a node can hold. */
export const MAX_KEYS = 3;

export interface BPicNode {
  /** Stays the same while the node exists. A split keeps it for the left half. */
  id: number;
  keys: number[];
  /** Ids of the children, left to right. A leaf has none. */
  children: number[];
  /** What the step is doing to the node as a whole. */
  frame?: Mark;
  /** What the step is doing to single keys, by key value. */
  keyMarks?: Record<number, Mark>;
  /** A name beside the node: node, full ... */
  tag?: string;
  /** The child edge the walk takes next, picked out in the drawing. */
  branch?: number;
}

export interface BState {
  nodes: BPicNode[];
  root: number;
  /** Splits so far in the whole run. */
  splits: number;
  /**
   * Room the drawing keeps: the most leaves and levels any step of the run
   * shows, so the picture keeps one size while the tree grows.
   */
  leaves: number;
  levels: number;
}

export const emptyBTree: BState = { nodes: [{ id: 0, keys: [], children: [] }], root: 0, splits: 0, leaves: 1, levels: 1 };

// Pseudocode lines (see ../code/bTree.ts).
const L = {
  rootFull: 1,
  duplicate: 5,
  leaf: 6,
  childFull: 7,
  split: 8,
  down: 9,
  searchFound: 14,
  searchMissing: 15,
  searchDown: 16,
} as const;

interface BNode {
  id: number;
  keys: number[];
  children: number[];
}

/** How many keys are smaller than x: x's place among the keys, and the branch to follow down. */
export const placeOf = (keys: number[], x: number) => {
  let i = 0;
  while (i < keys.length && keys[i] < x) i++;
  return i;
};

const list = (keys: number[]) =>
  keys.length === 1 ? `${keys[0]}` : `${keys.slice(0, -1).join(', ')} and ${keys[keys.length - 1]}`;

/** "larger than 20 and smaller than 40", for x at place i among the keys (x is not one of them). */
function comparison(keys: number[], x: number, i: number): string {
  if (keys.length === 0) return '';
  if (i === 0) return `${x} is smaller than ${keys[0]}`;
  if (i === keys.length) return `${x} is larger than ${keys[keys.length - 1]}`;
  return `${x} is larger than ${keys[i - 1]} and smaller than ${keys[i]}`;
}

/** Where place i is, in words: "left of 20", "between 20 and 40", "right of 40". */
function where(keys: number[], i: number): string {
  if (i === 0) return `left of ${keys[0]}`;
  if (i === keys.length) return `right of ${keys[keys.length - 1]}`;
  return `between ${keys[i - 1]} and ${keys[i]}`;
}

/** Every key the walk compared x with at this node: the ones smaller than x, and the first one that is not. */
function compared(keys: number[], i: number): Record<number, Mark> {
  const out: Record<number, Mark> = {};
  keys.slice(0, Math.min(i + 1, keys.length)).forEach((key) => (out[key] = 'active'));
  return out;
}

export function runBTree(ops: Op[]): Step<BState>[] {
  const steps: Step<BState>[] = [];
  const nodes = new Map<number, BNode>([[0, { id: 0, keys: [], children: [] }]]);
  let root = 0;
  let nextId = 1;
  let splits = 0;

  const get = (id: number) => nodes.get(id)!;
  const isLeaf = (id: number) => get(id).children.length === 0;
  const keysOf = (id: number) => get(id).keys;

  /** The full child at place i of parent gives its middle key to the parent and splits in two. Returns the new right half. */
  const split = (parent: number, i: number) => {
    const p = get(parent);
    const child = get(p.children[i]);
    const right: BNode = { id: nextId++, keys: child.keys.slice(2), children: child.children.slice(2) };
    nodes.set(right.id, right);
    p.keys.splice(i, 0, child.keys[1]);
    p.children.splice(i + 1, 0, right.id);
    child.keys = child.keys.slice(0, 1);
    child.children = child.children.slice(0, 2);
    splits++;
    return right.id;
  };

  ops.forEach((op, index) => {
    const x = op.value!;
    const snap = (
      line: number,
      note: string,
      extra: { frames?: Record<number, Mark>; keys?: Record<number, Mark>; tags?: Record<number, string>; branch?: [number, number]; result?: string } = {},
    ) => {
      const pic: BPicNode[] = [...nodes.values()].map((node) => ({
        id: node.id,
        keys: [...node.keys],
        children: [...node.children],
        frame: extra.frames?.[node.id],
        // Key marks are given by value; only the node holding the key shows it.
        keyMarks: extra.keys ? Object.fromEntries(node.keys.filter((key) => extra.keys![key]).map((key) => [key, extra.keys![key]])) : undefined,
        tag: extra.tags?.[node.id],
        branch: extra.branch && extra.branch[0] === node.id ? extra.branch[1] : undefined,
      }));
      steps.push({ op: index, line, note, result: extra.result, state: { nodes: pic, root, splits, leaves: 0, levels: 0 } });
    };

    if (op.name === 'search') {
      let cur = root;
      let looked = 0;
      if (keysOf(cur).length === 0) {
        snap(L.searchMissing, `The tree is empty, so ${x} is not in it.`, { result: `search ${x}: not found` });
        return;
      }
      for (;;) {
        const keys = keysOf(cur);
        const i = placeOf(keys, x);
        looked++;
        if (i < keys.length && keys[i] === x) {
          snap(
            L.searchFound,
            `Compare ${x} with this node's keys from the left: ${x} is one of them. Found after visiting ${looked} ${looked === 1 ? 'node' : 'nodes'}.`,
            { frames: { [cur]: 'active' }, keys: { ...compared(keys, i), [x]: 'found' }, tags: { [cur]: 'node' }, result: `search ${x}: found` },
          );
          return;
        }
        if (isLeaf(cur)) {
          snap(
            L.searchMissing,
            `${comparison(keys, x, i)}, so it would sit ${where(keys, i)}. This node is a leaf, so there is nowhere further down to look: ${x} is not in the tree.`,
            { frames: { [cur]: 'active' }, keys: compared(keys, i), tags: { [cur]: 'node' }, result: `search ${x}: not found` },
          );
          return;
        }
        const child = get(cur).children[i];
        snap(L.searchDown, `${comparison(keys, x, i)}, so go down the branch ${where(keys, i)}, to the node holding ${list(keysOf(child))}.`, {
          frames: { [cur]: 'active' },
          keys: compared(keys, i),
          tags: { [cur]: 'node' },
          branch: [cur, i],
        });
        cur = child;
      }
    }

    // Insert. A full root is split first: the only way the tree grows taller.
    const splitsBefore = splits;
    if (keysOf(root).length === MAX_KEYS) {
      const old = root;
      const full = keysOf(old);
      snap(
        L.rootFull,
        `The root is full: it holds three keys, ${list(full)}. Split it before going down, so that there is always room above a node that has to split.`,
        { frames: { [old]: 'active' }, tags: { [old]: 'full' } },
      );
      const top: BNode = { id: nextId++, keys: [], children: [old] };
      nodes.set(top.id, top);
      root = top.id;
      const right = split(top.id, 0);
      snap(
        L.rootFull,
        `The middle key ${full[1]} moves up into a new root. ${full[0]} and ${full[2]} become two nodes under it. The tree is one level taller, and every leaf is still at the same depth.`,
        { frames: { [old]: 'active', [right]: 'active' }, keys: { [full[1]]: 'new' }, tags: { [top.id]: 'new root' } },
      );
    }

    let cur = root;
    for (;;) {
      const keys = keysOf(cur);
      const i = placeOf(keys, x);
      if (i < keys.length && keys[i] === x) {
        // Splits made on the way down are not undone: the tree they leave keeps every rule.
        const madeSplits = splits - splitsBefore;
        snap(
          L.duplicate,
          `${x} is already in this node. Each key is kept once, so ${x} is not added again.` +
            (madeSplits === 0
              ? ' Nothing changes.'
              : ` The ${madeSplits === 1 ? 'split' : `${madeSplits} splits`} made on the way down ${madeSplits === 1 ? 'stays' : 'stay'}: the tree still keeps every rule, it just has more nodes.`),
          {
            frames: { [cur]: 'active' },
            keys: { ...compared(keys, i), [x]: 'found' },
            tags: { [cur]: 'node' },
          },
        );
        return;
      }
      if (isLeaf(cur)) {
        const before = keys.length === 0 ? '' : `${comparison(keys, x, i)}. `;
        keys.splice(i, 0, x);
        snap(
          L.leaf,
          keys.length === 1
            ? `The tree is empty, so ${x} goes into the root, which is a leaf with room for three keys.`
            : `${before}This node is a leaf and has room, so ${x} goes in ${where(keys.filter((key) => key !== x), i)}. It now holds ${list(keys)}.`,
          { frames: { [cur]: 'active' }, keys: { [x]: 'new' }, tags: { [cur]: 'node' } },
        );
        return;
      }
      const child = get(cur).children[i];
      const childKeys = keysOf(child);
      if (childKeys.length < MAX_KEYS) {
        snap(L.down, `${comparison(keys, x, i)}, so go down the branch ${where(keys, i)}, to the node holding ${list(childKeys)}. It has room, so no split is needed.`, {
          frames: { [cur]: 'active' },
          keys: compared(keys, i),
          tags: { [cur]: 'node' },
          branch: [cur, i],
        });
        cur = child;
        continue;
      }
      const full = [...childKeys];
      snap(
        L.childFull,
        `${comparison(keys, x, i)}, so the way down is the branch ${where(keys, i)}. The node there is full (${list(full)}), so split it first: then this node is sure to have room if a key ever has to move up from below.`,
        { frames: { [cur]: 'active' }, keys: compared(keys, i), tags: { [cur]: 'node', [child]: 'full' }, branch: [cur, i] },
      );
      const right = split(cur, i);
      snap(
        L.split,
        `Split: the middle key ${full[1]} moves up into this node, which now holds ${list(keysOf(cur))}. ${full[0]} stays in the left node and ${full[2]} moves to a new node on the right` +
          (isLeaf(child) ? '.' : ', each taking two of the old children with it.') +
          ` Now look at this node again.`,
        { frames: { [child]: 'active', [right]: 'active' }, keys: { [full[1]]: 'new' }, tags: { [cur]: 'node' } },
      );
    }
  });

  return fitRoom(steps);
}

/** The leaves left to right, and how many levels the tree has. */
export function shape(state: Pick<BState, 'nodes' | 'root'>): { leaves: BPicNode[]; levels: number } {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const leaves: BPicNode[] = [];
  let levels = 0;
  const walk = (id: number, depth: number) => {
    const node = byId.get(id)!;
    levels = Math.max(levels, depth + 1);
    if (node.children.length === 0) leaves.push(node);
    for (const child of node.children) walk(child, depth + 1);
  };
  walk(state.root, 0);
  return { leaves, levels };
}

/** Gives every step of a run the same room: the most leaves and levels that any step shows. */
function fitRoom(steps: Step<BState>[]): Step<BState>[] {
  let leaves = 1;
  let levels = 1;
  for (const step of steps) {
    const s = shape(step.state);
    leaves = Math.max(leaves, s.leaves.length);
    levels = Math.max(levels, s.levels);
  }
  for (const step of steps) {
    step.state.leaves = leaves;
    step.state.levels = levels;
  }
  return steps;
}

/** All the keys in sorted order (an in-order walk). */
export function bTreeKeys(state: Pick<BState, 'nodes' | 'root'>): number[] {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const out: number[] = [];
  const walk = (id: number) => {
    const node = byId.get(id)!;
    node.keys.forEach((key, i) => {
      if (node.children.length > 0) walk(node.children[i]);
      out.push(key);
    });
    if (node.children.length > 0) walk(node.children[node.keys.length]);
  };
  walk(state.root);
  return out;
}

/** The tree written out the way the code samples print it: "20(10)(30,40)". */
export function bTreeText(state: Pick<BState, 'nodes' | 'root'>): string {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const write = (id: number): string => {
    const node = byId.get(id)!;
    return node.keys.join(',') + node.children.map((child) => `(${write(child)})`).join('');
  };
  return write(state.root);
}
