// An AVL tree: a binary search tree that keeps itself balanced. Every node
// remembers its height; after an insert or delete the heights are updated on
// the way back up, and a node whose two sides differ by 2 is fixed with one
// or two rotations. This file works out the steps; ../avl.tsx draws them.
//
// The code follows the usual recursive version (see ../code/avl.ts). The walk
// down is done with an explicit path here, so that every change can be
// pictured the moment it happens.

import type { Op, Step } from '../../../structures/types';
import { emptyPicture, fitRoom, signed, type Mark, type PicNode, type TreePicture } from './tree';

export interface AvlState extends TreePicture {
  /** Rotations carried out so far in the whole run. A double rotation counts as two. */
  rotations: number;
}

export const emptyAvl: AvlState = { ...emptyPicture, rotations: 0 };

interface AvlNode {
  id: number;
  value: number;
  left?: number;
  right?: number;
  /** A leaf has height 1; an empty subtree counts as 0. */
  height: number;
  /** Height of the left subtree minus height of the right, as last worked out. */
  balance: number;
}

type Side = 'left' | 'right';
const other = (side: Side): Side => (side === 'left' ? 'right' : 'left');

// Pseudocode lines (see ../code/avl.ts).
const L = {
  newLeaf: 1,
  goLeft: 2,
  goRight: 3,
  duplicate: 4,
  missing: 7,
  delLeft: 8,
  delRight: 9,
  oneChild: 10,
  twoChildren: 11,
  update: 14,
  leftRight: 15,
  leftLeft: 16,
  rightLeft: 17,
  rightRight: 18,
  rotateRight: 21,
  rotateLeft: 24,
  searchFound: 29,
  searchStep: 30,
  searchMissing: 31,
} as const;

export function runAvl(ops: Op[]): Step<AvlState>[] {
  const steps: Step<AvlState>[] = [];
  const nodes = new Map<number, AvlNode>();
  let root: number | undefined;
  let nextId = 0;
  let rotations = 0;

  const get = (id: number) => nodes.get(id)!;
  const height = (id: number | undefined) => (id === undefined ? 0 : get(id).height);
  const liveBalance = (id: number) => height(get(id).left) - height(get(id).right);
  const update = (id: number) => {
    const node = get(id);
    node.height = 1 + Math.max(height(node.left), height(node.right));
    node.balance = height(node.left) - height(node.right);
  };
  /** Puts `child` where the walk came from: under `parent` on `side`, or at the root. */
  const attach = (parent: number | undefined, side: Side, child: number | undefined) => {
    if (parent === undefined) root = child;
    else get(parent)[side] = child;
  };

  /** Turns the tree once to the right around z and returns the new top of that subtree. */
  const rotateRight = (z: number) => {
    const y = get(z).left!;
    get(z).left = get(y).right;
    get(y).right = z;
    update(z);
    update(y);
    return y;
  };
  const rotateLeft = (z: number) => {
    const y = get(z).right!;
    get(z).right = get(y).left;
    get(y).left = z;
    update(z);
    update(y);
    return y;
  };

  ops.forEach((op, index) => {
    const x = op.value!;
    const snap = (
      line: number,
      note: string,
      extra: { marks?: Record<number, Mark>; tags?: Record<number, string>; alert?: number; result?: string } = {},
    ) => {
      const pic: PicNode[] = [...nodes.values()].map((node) => ({
        id: node.id,
        value: node.value,
        left: node.left,
        right: node.right,
        sub: `h${node.height} b${signed(node.balance)}`,
        mark: extra.marks?.[node.id],
        tag: extra.tags?.[node.id],
        alert: extra.alert === node.id,
      }));
      steps.push({ op: index, line, note, result: extra.result, state: { nodes: pic, root, columns: 0, levels: 0, rotations } });
    };

    /** One rotation, pictured after it has happened. `top` is the node that moves up. */
    const rotate = (z: number, direction: 'right' | 'left', parent: number | undefined, side: Side, tags: Record<number, string>, extraNote = '') => {
      const zNode = get(z);
      const up = direction === 'right' ? zNode.left! : zNode.right!;
      const inner = direction === 'right' ? get(up).right : get(up).left;
      const top = direction === 'right' ? rotateRight(z) : rotateLeft(z);
      attach(parent, side, top);
      rotations++;
      const topNode = get(top);
      const moved =
        inner === undefined
          ? `${topNode.value} had no ${direction} subtree, so nothing moves across.`
          : `${topNode.value}'s old ${direction} subtree, starting at ${get(inner).value}, moves across to be ${zNode.value}'s ${other(direction)} subtree.`;
      snap(
        direction === 'right' ? L.rotateRight : L.rotateLeft,
        `Rotate ${direction} at ${zNode.value}: ${topNode.value} moves up into its place and ${zNode.value} becomes its ${direction} child. ${moved} ` +
          `New heights: ${zNode.value} is ${zNode.height}, ${topNode.value} is ${topNode.height}.${extraNote}`,
        { marks: Object.fromEntries(Object.keys(tags).map((id) => [id, 'active' as Mark])), tags },
      );
      return top;
    };

    /** Updates a node's height on the way back up and rotates it if it is out of balance. */
    const rebalance = (id: number, parent: number | undefined, side: Side) => {
      const node = get(id);
      update(id);
      const hl = height(node.left);
      const hr = height(node.right);
      const calc = `its height is 1 + max(${hl}, ${hr}) = ${node.height} and its balance factor is ${hl} − ${hr} = ${signed(node.balance)}`;
      if (Math.abs(node.balance) <= 1) {
        snap(L.update, `Back up at ${node.value}: ${calc}. That is between −1 and +1, so ${node.value} is still balanced.`, { marks: { [id]: 'active' } });
        return;
      }
      const heavy: Side = node.balance > 0 ? 'left' : 'right';
      snap(
        L.update,
        `Back up at ${node.value}: ${calc}. Its ${heavy} side is two levels taller than its ${other(heavy)} side, so ${node.value} is out of balance and must be rotated.`,
        { marks: { [id]: 'active' }, alert: id, tags: { [id]: 'z' } },
      );

      const y = node[heavy]!;
      const yNode = get(y);
      const yBalance = liveBalance(y);
      // The child leans the other way (left child leaning right, or right child leaning left): two rotations.
      const zigzag = heavy === 'left' ? yBalance < 0 : yBalance > 0;
      const lean = yBalance === 0 ? 'is level (balance 0)' : `leans ${yBalance > 0 ? 'left' : 'right'} (balance ${signed(yBalance)})`;

      if (!zigzag) {
        const name = heavy === 'left' ? 'left-left' : 'right-right';
        const turn = heavy === 'left' ? 'right' : 'left';
        snap(
          heavy === 'left' ? L.leftLeft : L.rightRight,
          `${node.value}'s ${heavy} child ${yNode.value} ${lean}, so this is the ${name} case. One ${turn} rotation at ${node.value} fixes it.`,
          { marks: { [id]: 'active', [y]: 'active' }, alert: id, tags: { [id]: 'z', [y]: 'y' } },
        );
        rotate(id, turn, parent, side, { [id]: 'z', [y]: 'y' });
        return;
      }

      const w = yNode[other(heavy)]!;
      const wNode = get(w);
      const name = heavy === 'left' ? 'left-right' : 'right-left';
      const first = heavy === 'left' ? 'left' : 'right';
      const second = other(first);
      const tags = { [id]: 'z', [y]: 'y', [w]: 'x' };
      snap(
        heavy === 'left' ? L.leftRight : L.rightLeft,
        `${node.value}'s ${heavy} child ${yNode.value} ${lean}: the opposite way. This is the ${name} case, which takes two rotations: ` +
          `first ${first} at ${yNode.value}, then ${second} at ${node.value}. ${wNode.value} ends up on top.`,
        { marks: { [id]: 'active', [y]: 'active', [w]: 'active' }, alert: id, tags },
      );
      rotate(y, first, id, heavy, tags, ` Now ${node.value}'s ${heavy} side leans the same way as ${node.value} itself.`);
      rotate(id, second, parent, side, tags);
    };

    /** Walks back up a path from the bottom, rebalancing each node. */
    const climb = (path: { id: number; side: Side }[]) => {
      for (let i = path.length - 1; i >= 0; i--) {
        const above = i > 0 ? path[i - 1] : undefined;
        rebalance(path[i].id, above?.id, above?.side ?? 'left');
      }
    };

    if (op.name === 'insert') {
      if (root === undefined) {
        const id = nextId++;
        nodes.set(id, { id, value: x, height: 1, balance: 0 });
        root = id;
        snap(L.newLeaf, `The tree is empty, so ${x} becomes the root: a leaf with height 1 and balance factor 0.`, { marks: { [id]: 'new' } });
        return;
      }
      const path: { id: number; side: Side }[] = [];
      let cur = root;
      for (;;) {
        const node = get(cur);
        if (x === node.value) {
          snap(L.duplicate, `${x} is already in the tree. Each value is kept once, so nothing changes and no heights need updating.`, {
            marks: { [cur]: 'found' },
            tags: { [cur]: 'cur' },
          });
          return;
        }
        const side: Side = x < node.value ? 'left' : 'right';
        path.push({ id: cur, side });
        const compare = `${x} is ${side === 'left' ? 'smaller' : 'larger'} than ${node.value}`;
        const child = node[side];
        if (child === undefined) {
          const id = nextId++;
          nodes.set(id, { id, value: x, height: 1, balance: 0 });
          node[side] = id;
          snap(L.newLeaf, `${compare}, and ${node.value} has no ${side} child. ${x} goes there as a new leaf with height 1. Now walk back up, updating heights.`, {
            marks: { [id]: 'new' },
          });
          break;
        }
        snap(side === 'left' ? L.goLeft : L.goRight, `${compare}, so go ${side}.`, { marks: { [cur]: 'active' }, tags: { [cur]: 'cur' } });
        cur = child;
      }
      climb(path);
    } else if (op.name === 'delete') {
      const path: { id: number; side: Side }[] = [];
      let cur = root;
      let target = x;
      for (;;) {
        if (cur === undefined) {
          snap(
            L.missing,
            root === undefined ? `The tree is empty, so there is nothing to delete.` : `The path ran off the tree, so ${x} is not in it. Nothing changes.`,
            { result: `delete ${x}: not in the tree` },
          );
          return;
        }
        const node = get(cur);
        if (target !== node.value) {
          const side: Side = target < node.value ? 'left' : 'right';
          path.push({ id: cur, side });
          snap(side === 'left' ? L.delLeft : L.delRight, `${target} is ${side === 'left' ? 'smaller' : 'larger'} than ${node.value}, so go ${side}.`, {
            marks: { [cur]: 'active' },
            tags: { [cur]: 'cur' },
          });
          cur = node[side];
          continue;
        }

        if (node.left === undefined || node.right === undefined) {
          const child = node.left ?? node.right;
          const above = path.at(-1);
          snap(
            L.oneChild,
            child === undefined
              ? `Found ${target}. It has no children, so it can simply be removed.`
              : `Found ${target}. It has one child, ${get(child).value}, which takes its place.`,
            { marks: { [cur]: 'removed' }, tags: { [cur]: 'cur' } },
          );
          nodes.delete(cur);
          attach(above?.id, above?.side ?? 'left', child);
          snap(
            L.oneChild,
            root === undefined
              ? `${target} is gone and the tree is empty.`
              : `${target} is gone.` + (path.length > 0 ? ' Now walk back up, updating heights.' : ` ${get(root).value} is the root now.`),
            child === undefined ? {} : { marks: { [child]: 'active' } },
          );
          break;
        }

        // Two children: copy in the smallest value of the right subtree, then delete that value from there.
        let successor = node.right;
        while (get(successor).left !== undefined) successor = get(successor).left!;
        const s = get(successor).value;
        snap(
          L.twoChildren,
          `Found ${target}. It has two children, so swap in its in-order successor: the smallest value in its right subtree, ${s}. ` +
            `(Go right once, then left as far as possible.)`,
          { marks: { [cur]: 'removed', [successor]: 'active' }, tags: { [cur]: 'cur', [successor]: 's' } },
        );
        node.value = s;
        snap(L.twoChildren, `Copy ${s} into the node that held ${target}. The old ${s} lower down is now a copy, so delete ${s} from the right subtree.`, {
          marks: { [cur]: 'new', [successor]: 'removed' },
          tags: { [successor]: 's' },
        });
        path.push({ id: cur, side: 'right' });
        target = s;
        cur = node.right;
      }
      climb(path);
    } else {
      let cur = root;
      let looked = 0;
      while (cur !== undefined) {
        const node = get(cur);
        looked++;
        if (x === node.value) {
          snap(L.searchFound, `${x} is here. Found after ${looked} ${looked === 1 ? 'comparison' : 'comparisons'}.`, {
            marks: { [cur]: 'found' },
            tags: { [cur]: 'cur' },
            result: `search ${x}: found`,
          });
          return;
        }
        const side: Side = x < node.value ? 'left' : 'right';
        const next = node[side];
        snap(
          L.searchStep,
          `${x} is ${side === 'left' ? 'smaller' : 'larger'} than ${node.value}, so go ${side}.` + (next === undefined ? ' There is nothing there.' : ''),
          { marks: { [cur]: 'active' }, tags: { [cur]: 'cur' } },
        );
        cur = next;
      }
      snap(L.searchMissing, root === undefined ? `The tree is empty, so ${x} is not in it.` : `The path ran off the tree, so ${x} is not in it.`, {
        result: `search ${x}: not found`,
      });
    }
  });

  return fitRoom(steps);
}
