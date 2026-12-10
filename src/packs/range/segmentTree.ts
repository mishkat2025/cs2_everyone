// A segment tree for range sums. Node 1 covers the whole array; a node that
// covers [l, r] has children covering [l, m] and [m + 1, r], down to single
// positions. A range-sum query adds up a few whole nodes, and changing one
// value only touches the nodes on one path. No React here.

import { show, type Command } from './input';
import type { LabStep, LabTrace } from './LabPage';
import type { Tone } from './parts';

export interface SegNode {
  /** Heap-style number: node k has children 2k and 2k + 1. */
  id: number;
  l: number;
  r: number;
  depth: number;
  /** The stored sum, or undefined before the build has reached it. */
  sum?: number;
  tone: Tone;
  /** What this node gave back to the query, once it has answered. */
  gave?: number;
}

export interface SegState {
  values: number[];
  cells: Tone[];
  nodes: SegNode[];
  /** The range being asked about, drawn as a bracket over the array. */
  query?: { l: number; r: number };
  /** The changed position during an update. */
  changing?: number;
  /** The sum of the whole nodes used so far in the query. */
  total?: number;
  /** How many nodes the current operation has looked at. */
  visited: number;
}

export const segPseudocode = [
  'build(node, l, r):',
  '  if l = r: tree[node] ← a[l]; return',
  '  m ← (l + r) / 2; build(left child, l, m); build(right child, m + 1, r)',
  '  tree[node] ← tree[left child] + tree[right child]',
  'query(node, l, r, ql, qr):',
  '  if [l, r] and [ql, qr] do not overlap: return 0',
  '  if [l, r] lies inside [ql, qr]: return tree[node]',
  '  m ← (l + r) / 2',
  '  return query(left child, l, m, ql, qr) + query(right child, m + 1, r, ql, qr)',
  'update(node, l, r, i, v):',
  '  if l = r: tree[node] ← v; return',
  '  m ← (l + r) / 2; update the child whose half holds i',
  '  tree[node] ← tree[left child] + tree[right child]',
];

export const MAX_SEG_VALUES = 8;

const range = (l: number, r: number) => (l === r ? `[${l}]` : `[${l}, ${r}]`);

/** Builds a segment tree over the values and carries out the commands, recording every step. */
export function runSegmentTree(input: number[], commands: Command[]): LabTrace<SegState> {
  const a = [...input];
  const n = a.length;
  const tree = new Map<number, { l: number; r: number; depth: number; sum?: number }>();
  const lay = (id: number, l: number, r: number, depth: number) => {
    tree.set(id, { l, r, depth });
    if (l === r) return;
    const m = Math.floor((l + r) / 2);
    lay(2 * id, l, m, depth + 1);
    lay(2 * id + 1, m + 1, r, depth + 1);
  };
  lay(1, 0, n - 1, 0);

  const steps: LabStep<SegState>[] = [];
  let op = -1;
  let tones = new Map<number, Tone>();
  let gave = new Map<number, number>();
  let cells: Tone[] = a.map(() => 'waiting');
  let query: { l: number; r: number } | undefined;
  let changing: number | undefined;
  let total: number | undefined;
  let visited = 0;

  const picture = (): SegState => ({
    values: [...a],
    cells: [...cells],
    nodes: [...tree.entries()].map(([id, node]) => ({ id, ...node, tone: tones.get(id) ?? 'idle', gave: gave.get(id) })),
    query,
    changing,
    total,
    visited,
  });
  const snap = (line: number, note: string, extra: { result?: string } = {}) => steps.push({ op, line, note, ...extra, state: picture() });
  const start = picture();

  // Build, children before parents.
  const build = (id: number) => {
    const node = tree.get(id)!;
    if (node.l === node.r) {
      node.sum = a[node.l];
      tones.set(id, 'changed');
      cells = a.map((_, i) => (i === node.l ? 'look' : 'waiting'));
      snap(1, `Node ${range(node.l, node.r)} covers one position, so it copies a[${node.l}] = ${show(a[node.l])}.`);
      tones.set(id, 'idle');
      return;
    }
    build(2 * id);
    build(2 * id + 1);
    const left = tree.get(2 * id)!.sum!;
    const right = tree.get(2 * id + 1)!.sum!;
    node.sum = left + right;
    tones = new Map([
      [id, 'changed'],
      [2 * id, 'look'],
      [2 * id + 1, 'look'],
    ]);
    cells = a.map((_, i) => (i >= node.l && i <= node.r ? 'look' : 'waiting'));
    snap(
      3,
      `Both halves of ${range(node.l, node.r)} are done, so it stores their sum: ${show(left)} + ${show(right)} = ${show(node.sum)}.${
        id === 1 ? ' That is the root: the sum of the whole array.' : ''
      }`,
    );
    tones = new Map();
  };
  build(1);
  cells = a.map(() => 'waiting');
  snap(0, `The tree is built: ${tree.size} nodes for ${n} values. Each one stores the sum of the stretch drawn under it.`);

  commands.forEach((command, index) => {
    op = index;
    tones = new Map();
    gave = new Map();
    visited = 0;
    query = undefined;
    changing = undefined;
    total = undefined;
    cells = a.map(() => 'waiting');

    if (command.name === 'query') {
      const [ql, qr] = command.args;
      query = { l: ql, r: qr };
      total = 0;
      snap(4, `Find the sum of a[${ql}] to a[${qr}]. Start at the root and keep only the nodes that lie wholly inside the range.`);
      const ask = (id: number): number => {
        const node = tree.get(id)!;
        visited++;
        if (node.r < ql || qr < node.l) {
          tones.set(id, 'skip');
          gave.set(id, 0);
          snap(5, `${range(node.l, node.r)} does not overlap ${range(ql, qr)}, so it adds nothing. Skip it and everything below it.`);
          return 0;
        }
        if (ql <= node.l && node.r <= qr) {
          tones.set(id, 'done');
          gave.set(id, node.sum!);
          total! += node.sum!;
          for (let i = node.l; i <= node.r; i++) cells[i] = 'done';
          snap(
            6,
            `${range(node.l, node.r)} lies wholly inside ${range(ql, qr)}, so its stored sum ${show(node.sum!)} is used as it is, without going further down. Total so far: ${show(total!)}.`,
          );
          return node.sum!;
        }
        tones.set(id, 'look');
        snap(7, `${range(node.l, node.r)} only partly overlaps ${range(ql, qr)}, so its sum cannot be used. Split it and ask both halves.`);
        tones.set(id, 'path');
        const left = ask(2 * id);
        const right = ask(2 * id + 1);
        const sum = left + right;
        tones.set(id, 'look');
        gave.set(id, sum);
        snap(8, `Back at ${range(node.l, node.r)}: its halves gave ${show(left)} and ${show(right)}, so it returns ${show(sum)}.`);
        tones.set(id, 'path');
        return sum;
      };
      const answer = ask(1);
      const used = [...tones.entries()].filter(([, tone]) => tone === 'done').length;
      snap(8, `The sum of a[${ql}] to a[${qr}] is ${show(answer)}, made from ${used} stored node${used === 1 ? '' : 's'}. ${visited} of the ${tree.size} nodes were looked at.`, {
        result: `query ${ql} ${qr} returns ${show(answer)}`,
      });
    } else {
      const [i, v] = command.args;
      changing = i;
      const old = a[i];
      cells[i] = 'look';
      snap(9, `Set a[${i}] from ${show(old)} to ${show(v)}. Only the nodes whose stretch holds position ${i} store a sum that changes.`);
      const path: number[] = [];
      let id = 1;
      for (;;) {
        const node = tree.get(id)!;
        path.push(id);
        visited++;
        if (node.l === node.r) break;
        const m = Math.floor((node.l + node.r) / 2);
        tones.set(id, 'look');
        snap(11, `${range(node.l, node.r)} holds position ${i}. Its halves are ${range(node.l, m)} and ${range(m + 1, node.r)}; position ${i} is in the ${i <= m ? 'left' : 'right'} one, so go there.`);
        tones.set(id, 'path');
        id = i <= m ? 2 * id : 2 * id + 1;
      }
      a[i] = v;
      const leaf = tree.get(id)!;
      leaf.sum = v;
      tones.set(id, 'changed');
      cells[i] = 'changed';
      snap(10, `The leaf ${range(i, i)} now stores ${show(v)}.`);
      for (let k = path.length - 2; k >= 0; k--) {
        const pid = path[k];
        const node = tree.get(pid)!;
        const before = node.sum!;
        node.sum = tree.get(2 * pid)!.sum! + tree.get(2 * pid + 1)!.sum!;
        tones.set(pid, 'changed');
        snap(
          12,
          `On the way back up, ${range(node.l, node.r)} adds its children again: ${show(tree.get(2 * pid)!.sum!)} + ${show(tree.get(2 * pid + 1)!.sum!)} = ${show(node.sum)} (it was ${show(before)}).`,
        );
      }
      snap(12, `Done: ${path.length} nodes changed, one per level. Every other node still stores the right sum.`, {
        result: `update ${i} ${show(v)}: done`,
      });
    }
  });

  return { start, steps };
}
