// A doubly linked list: every node points at the node after it (next) and
// the node before it (prev), and the list remembers both ends (head and
// tail). This file works out the steps, one pointer change at a time; the
// picture is drawn by ../doublyLinkedList.tsx.

import type { CellState, Op, Step } from '../../../structures/types';
import type { ArrowTone } from '../parts';

/** The picture has room for this many nodes side by side. */
export const MAX_NODES = 7;

export interface DllNode {
  id: number;
  value: number;
  state: CellState;
  /** The ids its two pointers hold, or null. */
  next: number | null;
  prev: number | null;
  nextTone: ArrowTone;
  prevTone: ArrowTone;
  /** Nothing in the list points at it: it was just made, or just unlinked. */
  loose: boolean;
}

export interface DllState {
  /** The nodes in the order they are drawn, left to right. */
  nodes: DllNode[];
  head: number | null;
  tail: number | null;
  /** The node the walking pointer `cur` is on. */
  cur?: number;
  /** How many nodes the picture needs room for over the whole run, so it keeps one size. */
  columns: number;
}

export const emptyList: DllState = { nodes: [], head: null, tail: null, columns: 0 };

interface Raw {
  id: number;
  value: number;
  next: Raw | null;
  prev: Raw | null;
}

interface Extra {
  marks?: Record<number, CellState>;
  /** Pointers to colour, named "3.next" or "3.prev" after the node that owns them. */
  tones?: Record<string, ArrowTone>;
  loose?: number[];
  cur?: number;
  result?: string;
  error?: boolean;
}

const named = (node: Raw | null) => (node ? String(node.value) : 'null');

export function runDll(ops: Op[]): Step<DllState>[] {
  const steps: Step<DllState>[] = [];
  let head: Raw | null = null;
  let tail: Raw | null = null;
  let nextId = 0;

  /** The nodes reachable from head, in order. */
  const live = () => {
    const nodes: Raw[] = [];
    for (let node = head; node; node = node.next) nodes.push(node);
    return nodes;
  };

  ops.forEach((op, index) => {
    const x = op.value!;
    // The nodes to draw during this operation. A node being added or removed
    // is not always reachable from head, so the list is kept by hand.
    let shown = live();

    const snap = (line: number, note: string, extra: Extra = {}) => {
      steps.push({
        op: index,
        line,
        note,
        result: extra.result,
        error: extra.error,
        state: {
          nodes: shown.map((node) => ({
            id: node.id,
            value: node.value,
            state: extra.marks?.[node.id] ?? 'idle',
            next: node.next?.id ?? null,
            prev: node.prev?.id ?? null,
            nextTone: extra.tones?.[`${node.id}.next`] ?? 'idle',
            prevTone: extra.tones?.[`${node.id}.prev`] ?? 'idle',
            loose: extra.loose?.includes(node.id) ?? false,
          })),
          head: head?.id ?? null,
          tail: tail?.id ?? null,
          cur: extra.cur,
          columns: 0,
        },
      });
    };

    /** Walks from head to the first node holding x, one step per node. Returns it, or null. */
    const walk = (): Raw | null => {
      if (!head) return null;
      let cur: Raw | null = head;
      snap(13, `cur starts at head, which holds ${head.value}.`, { marks: { [head.id]: 'active' }, cur: head.id });
      while (cur && cur.value !== x) {
        const from: Raw = cur;
        cur = cur.next;
        if (cur) {
          snap(14, `${from.value} is not ${x}, so cur follows its next pointer to ${cur.value}.`, {
            marks: { [cur.id]: 'active' },
            tones: { [`${from.id}.next`]: 'walked' },
            cur: cur.id,
          });
        }
      }
      return cur;
    };

    /** Takes a node out by changing the two pointers that lead to it. */
    const unlink = (node: Raw, result: string) => {
      const { prev, next } = node;
      if (prev) {
        prev.next = next;
        snap(
          26,
          next
            ? `${prev.value}'s next pointer now skips ${node.value} and points at ${next.value}.`
            : `${prev.value}'s next pointer becomes null: nothing comes after it now.`,
          { marks: { [node.id]: 'active' }, tones: { [`${prev.id}.next`]: 'written' }, cur: node.id },
        );
      } else {
        head = next;
        snap(27, `${node.value} has no node before it, so it was the head. head now points at ${named(next)}.`, {
          marks: { [node.id]: 'active' },
          cur: node.id,
        });
      }
      const gone = { marks: { [node.id]: 'removed' as CellState }, loose: [node.id], result };
      const fading = { [`${node.id}.next`]: 'removed' as ArrowTone, [`${node.id}.prev`]: 'removed' as ArrowTone };
      if (next) {
        next.prev = prev;
        snap(28, `${next.value}'s prev pointer now points back at ${named(prev)}. Nothing points at ${node.value} any more, so it is out of the list.`, {
          ...gone,
          tones: { ...fading, [`${next.id}.prev`]: 'written' },
        });
      } else {
        tail = prev;
        snap(29, `${node.value} has no node after it, so it was the tail. tail now points at ${named(prev)}, and ${node.value} is out of the list.`, {
          ...gone,
          tones: fading,
        });
      }
    };

    if (op.name === 'addFirst' || op.name === 'addLast') {
      const first = op.name === 'addFirst';
      // The two halves of the pseudocode have the same shape, 6 lines apart.
      const base = first ? 0 : 6;
      if (shown.length === MAX_NODES) {
        snap(base + 1, `This page has room for ${MAX_NODES} nodes, so ${x} is not added. A real list keeps growing until memory runs out.`, { error: true });
        return;
      }
      const node: Raw = { id: nextId++, value: x, next: null, prev: null };
      const old = first ? head : tail;
      shown = first ? [node, ...shown] : [...shown, node];
      const pending = { marks: { [node.id]: 'new' as CellState }, loose: [node.id] };
      snap(base + 1, `A new node holding ${x} is made. Both of its pointers are null, and nothing points at it yet.`, pending);

      if (first) node.next = old;
      else node.prev = old;
      const mine = first ? 'next' : 'prev';
      snap(
        base + 2,
        old
          ? `Its ${mine} pointer is set to the ${first ? 'head' : 'tail'}, ${old.value}.`
          : `The list is empty, so its ${mine} pointer stays null.`,
        { ...pending, tones: { [`${node.id}.${mine}`]: 'written' } },
      );

      if (old) {
        const theirs = first ? 'prev' : 'next';
        if (first) old.prev = node;
        else old.next = node;
        snap(base + 3, `${old.value}'s ${theirs} pointer, which was null, now points at ${x}. The two nodes point at each other.`, {
          ...pending,
          tones: { [`${old.id}.${theirs}`]: 'written' },
        });
      } else {
        if (first) tail = node;
        else head = node;
        snap(base + 4, `There was no other node, so ${x} is also the ${first ? 'last' : 'first'} one: ${first ? 'tail' : 'head'} points at it.`, pending);
      }

      if (first) head = node;
      else tail = node;
      snap(base + 5, `${first ? 'head' : 'tail'} moves to ${x}. The node is now part of the list, and no other node had to be visited.`, {
        marks: { [node.id]: 'new' },
      });
    } else if (op.name === 'search') {
      if (!head) {
        snap(15, `The list is empty, so ${x} is not in it.`, { result: `search ${x}: not found` });
        return;
      }
      const node = walk();
      if (node) {
        snap(15, `This node holds ${x}. It is found.`, { marks: { [node.id]: 'found' }, cur: node.id, result: `search ${x}: found` });
      } else {
        snap(15, `cur followed the last next pointer to null. Every node was checked and ${x} is not in the list.`, {
          result: `search ${x}: not found`,
        });
      }
    } else if (op.name === 'removeFirst' || op.name === 'removeLast') {
      const first = op.name === 'removeFirst';
      const node = first ? head : tail;
      if (!node) {
        snap(first ? 17 : 20, 'The list is empty, so there is nothing to remove.', { error: true });
        return;
      }
      snap(first ? 18 : 21, `${first ? 'head' : 'tail'} points at ${node.value}, so that is the node to unlink. No walk is needed to find it.`, {
        marks: { [node.id]: 'active' },
        cur: node.id,
      });
      unlink(node, `${op.name} returns ${node.value}`);
    } else {
      // remove x
      if (!head) {
        snap(24, `The list is empty, so ${x} is not in it. Nothing is removed.`, { result: `remove ${x}: not found` });
        return;
      }
      const node = walk();
      if (!node) {
        snap(24, `cur reached null without finding ${x}. Nothing is removed.`, { result: `remove ${x}: not found` });
        return;
      }
      snap(23, `This node holds ${x}. It knows both of its neighbours, so it can be unlinked on the spot.`, {
        marks: { [node.id]: 'active' },
        cur: node.id,
      });
      unlink(node, `remove ${x}: removed`);
    }
  });

  // The picture keeps one size for the whole run: room for the most nodes it ever shows.
  const columns = Math.max(0, ...steps.map((step) => step.state.nodes.length));
  for (const step of steps) step.state.columns = columns;
  return steps;
}

/** The values of a state read forwards from head and backwards from tail. Used to check the pointers. */
export function readBothWays(state: DllState): { forwards: number[]; backwards: number[] } {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const forwards: number[] = [];
  for (let id = state.head; id !== null; id = byId.get(id)!.next) forwards.push(byId.get(id)!.value);
  const backwards: number[] = [];
  for (let id = state.tail; id !== null; id = byId.get(id)!.prev) backwards.push(byId.get(id)!.value);
  return { forwards, backwards };
}
