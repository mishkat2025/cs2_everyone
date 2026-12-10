// An LRU (least recently used) cache: a hash map from key to node, and a
// doubly linked list of the nodes, most recently used first. Two sentinel
// nodes, head and tail, sit at the ends so that every real node always has a
// node on each side. This file works out the steps; the picture is drawn by
// ../lruCache.tsx.

import type { CellState, Op, Step } from '../../../structures/types';
import type { ArrowTone } from '../parts';

export const LRU_CAPACITY = 4;

export interface LruNode {
  id: number;
  key: number;
  value: number;
  state: CellState;
}

export interface LruState {
  capacity: number;
  /**
   * The nodes in the list, most recently used first (head and tail are not
   * included). `slot` is where each is drawn: head is slot 0. While a node is
   * outside the list its old slot stays empty, so the others do not move twice.
   */
  order: (LruNode & { slot: number })[];
  /** Where the tail sentinel is drawn. */
  tailSlot: number;
  /**
   * A node outside the list: just made, taken out to be moved, or thrown out.
   * It is drawn under the list at `slot` (0 is head, 1 the first node ...).
   * `links` draws its own two pointers, to head and to the node after head.
   */
  out?: LruNode & { slot: number; links?: boolean };
  /** Pointers to colour, named "3.next" or "head.next" after the node that owns them. */
  tones: Record<string, ArrowTone>;
  /** The map's entries in key order. `node` is the id of the node the entry points at. */
  entries: { key: number; node?: number; state: CellState }[];
  hits: number;
  misses: number;
  evictions: number;
}

export const emptyLru: LruState = { capacity: LRU_CAPACITY, order: [], tailSlot: 1, tones: {}, entries: [], hits: 0, misses: 0, evictions: 0 };

interface Raw {
  id: number;
  key: number;
  value: number;
}

interface Extra {
  marks?: Record<number, CellState>;
  entryMarks?: Record<number, CellState>;
  out?: { node: Raw; slot: number; links?: boolean };
  tones?: Record<string, ArrowTone>;
  /** A key just deleted from the map, drawn for one more step as removed. */
  gone?: number;
  result?: string;
}

export function runLru(ops: Op[], capacity = LRU_CAPACITY): Step<LruState>[] {
  const steps: Step<LruState>[] = [];
  let order: Raw[] = [];
  const map = new Map<number, Raw>();
  let hits = 0;
  let misses = 0;
  let evictions = 0;
  let nextId = 0;
  /** The slot a node was taken out of, kept empty until a node goes back in at the front. */
  let hole: number | undefined;

  /** How a node is named in the notes: "3: 30", or head and tail for the sentinels. */
  const name = (node: Raw | undefined, end: 'head' | 'tail') => (node ? `${node.key}: ${node.value}` : end);
  /** The pointer name of a node or sentinel, for the colours. */
  const ref = (node: Raw | undefined, end: 'head' | 'tail') => (node ? String(node.id) : end);

  ops.forEach((op, index) => {
    const snap = (line: number, note: string, extra: Extra = {}) => {
      const keys = [...map.keys()];
      if (extra.gone !== undefined) keys.push(extra.gone);
      const paint = (node: Raw): LruNode => ({ ...node, state: extra.marks?.[node.id] ?? 'idle' });
      // Nodes at or after the empty slot are drawn one place further on.
      const slotOf = (i: number) => i + 1 + (hole !== undefined && i + 1 >= hole ? 1 : 0);
      steps.push({
        op: index,
        line,
        note,
        result: extra.result,
        state: {
          capacity,
          order: order.map((node, i) => ({ ...paint(node), slot: slotOf(i) })),
          tailSlot: slotOf(order.length),
          out: extra.out && { ...paint(extra.out.node), slot: extra.out.slot, links: extra.out.links },
          tones: extra.tones ?? {},
          entries: keys
            .sort((a, b) => a - b)
            .map((key) => ({ key, node: map.get(key)?.id, state: key === extra.gone ? 'removed' : (extra.entryMarks?.[key] ?? 'idle') })),
          hits,
          misses,
          evictions,
        },
      });
    };

    /**
     * Takes a node that is in the list out of it and puts it back in at the
     * front, in three steps. `finish` is the note and result of the last step.
     */
    const moveToFront = (node: Raw, mark: CellState, finish: { note: string; result: string }) => {
      const at = order.indexOf(node);
      const before = order[at - 1];
      const after = order[at + 1];
      order = order.filter((other) => other !== node);
      hole = at + 1;
      snap(17, `The node is taken out: ${name(before, 'head')}'s next pointer now skips to ${name(after, 'tail')}, and ${name(after, 'tail')}'s prev pointer points back to ${name(before, 'head')}.`, {
        marks: { [node.id]: mark },
        entryMarks: { [node.key]: 'active' },
        out: { node, slot: at + 1 },
        tones: { [`${ref(before, 'head')}.next`]: 'written', [`${ref(after, 'tail')}.prev`]: 'written' },
      });
      addFront(node, mark, finish);
    };

    /** Puts a node that is outside the list in at the front, in two steps. */
    const addFront = (node: Raw, mark: CellState, finish: { note: string; result?: string; entry?: CellState }) => {
      const first = order[0];
      snap(19, `Its prev pointer is set to head, and its next pointer to the node after head, ${name(first, 'tail')}.`, {
        marks: { [node.id]: mark },
        entryMarks: { [node.key]: finish.entry ? 'idle' : 'active' },
        out: { node, slot: 0.5, links: true },
      });
      order = [node, ...order];
      hole = undefined;
      snap(20, finish.note, {
        marks: { [node.id]: mark },
        entryMarks: { [node.key]: finish.entry ?? 'active' },
        tones: { 'head.next': 'written', [`${ref(first, 'tail')}.prev`]: 'written' },
        result: finish.result,
      });
    };

    if (op.name === 'get') {
      const key = op.value!;
      const node = map.get(key);
      if (!node) {
        misses++;
        snap(1, `${key} is not in the map, so it is not in the cache. This is a miss: get returns −1.`, { result: `get ${key} returns −1` });
        return;
      }
      hits++;
      snap(2, `map[${key}] leads straight to its node, ${name(node, 'head')}, with no walk along the list. This is a hit.`, {
        marks: { [node.id]: 'active' },
        entryMarks: { [key]: 'active' },
      });
      const result = `get ${key} returns ${node.value}`;
      if (order[0] === node) {
        snap(3, `${key} is already at the front, the most recently used end, so moving it there changes nothing. get returns ${node.value}.`, {
          marks: { [node.id]: 'found' },
          entryMarks: { [key]: 'active' },
          result,
        });
        return;
      }
      moveToFront(node, 'found', {
        note: `head's next pointer and ${name(order[0], 'tail')}'s prev pointer now lead to it, so ${key} is first: the most recently used. get returns ${node.value}.`,
        result,
      });
    } else {
      const key = op.value!;
      const value = op.value2!;
      const existing = map.get(key);
      if (existing) {
        const old = existing.value;
        existing.value = value;
        const result = `put ${key} ${value}: updated`;
        const first = order[0] === existing;
        snap(
          7,
          first
            ? `${key} is already in the cache. Its value changes from ${old} to ${value}, and it is already at the front, so nothing moves.`
            : `${key} is already in the cache. Its value changes from ${old} to ${value}, and it moves to the front because it has just been used.`,
          { marks: { [existing.id]: 'new' }, entryMarks: { [key]: 'active' }, result: first ? result : undefined },
        );
        if (!first) {
          moveToFront(existing, 'new', {
            note: `head's next pointer and ${name(order[0], 'tail')}'s prev pointer now lead to it, so ${key} is the most recently used.`,
            result,
          });
        }
        return;
      }

      let evicted: Raw | undefined;
      if (order.length === capacity) {
        evicted = order[order.length - 1];
        snap(10, `The cache is full, ${capacity} of ${capacity}, and ${key} is new, so one entry has to go. The least recently used is tail.prev: ${name(evicted, 'head')}.`, {
          marks: { [evicted.id]: 'active' },
          entryMarks: { [evicted.key]: 'active' },
        });
        const before = order[order.length - 2];
        order = order.slice(0, -1);
        hole = capacity;
        map.delete(evicted.key);
        evictions++;
        snap(11, `${name(evicted, 'head')} is unlinked from the list and its key is deleted from the map. It is out of the cache.`, {
          marks: { [evicted.id]: 'removed' },
          out: { node: evicted, slot: capacity },
          tones: { [`${ref(before, 'head')}.next`]: 'written', 'tail.prev': 'written' },
          gone: evicted.key,
        });
      }

      const node: Raw = { id: nextId++, key, value };
      snap(12, `A new node is made for key ${key} with value ${value}. Nothing points at it yet.`, {
        marks: { [node.id]: 'new' },
        out: { node, slot: 0.5 },
      });
      addFront(node, 'new', { note: `head's next pointer and ${name(order[0], 'tail')}'s prev pointer now lead to it, so ${key} is the most recently used.`, entry: 'idle' });
      map.set(key, node);
      snap(13, `map[${key}] is set to point at the new node, so the next lookup of ${key} finds it in one step.`, {
        marks: { [node.id]: 'new' },
        entryMarks: { [key]: 'new' },
        result: evicted ? `put ${key} ${value}: added, ${evicted.key} thrown out` : `put ${key} ${value}: added`,
      });
    }
  });
  return steps;
}

/** The keys from most to least recently used, as the final state holds them. */
export const lruKeys = (state: LruState) => state.order.map((node) => node.key);
