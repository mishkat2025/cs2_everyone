// A skip list: a sorted linked list with express lanes. Every node has a
// height from 1 to 4, decided by flipping a coin, and one forward pointer
// per level. A search starts on the top level, runs right while the next
// value is smaller, and drops a level when it is not. This file works out
// the steps; the picture is drawn by ../skipList.tsx.

import type { CellState, Op, Step } from '../../../structures/types';
import type { ArrowTone } from '../parts';

export const SKIP_LEVELS = 4;
export const MAX_SKIP_NODES = 12;
/** The coin starts from this seed on every run, so the same operations always build the same towers. */
export const COIN_SEED = 7;

/** One coin flip: a tiny random number generator (the ZX81's), heads when the number is odd. */
export function nextCoin(seed: number): { seed: number; heads: boolean } {
  const next = (seed * 75 + 74) % 65537;
  return { seed: next, heads: next % 2 === 1 };
}

/** A node (or head) of the list: 'head' or a node id. */
export type SkipRef = 'head' | number;

export interface Tower {
  id: number;
  value: number;
  height: number;
  state: CellState;
}

export interface SkipState {
  /** The nodes in value order, including one being added or taken out. */
  towers: Tower[];
  /** Every pointer that has been set, with its colour. `to` null is a null pointer. */
  links: { from: SkipRef; level: number; to: SkipRef | null; tone: ArrowTone }[];
  /** Where the walking pointer `node` is, and on which level. */
  cur?: { at: SkipRef; level: number };
  /** The pointer cells the walk has passed through so far in this operation. */
  trail: { at: SkipRef; level: number }[];
  /** The coin flips of the insert in progress: true is heads. */
  flips?: boolean[];
  /** How many next pointers this operation has looked at. */
  checks: number;
  /** How many node columns the picture needs for the whole run, so it keeps one size. */
  columns: number;
}

/** Before any operation: head on its own, with every one of its pointers null. */
export const emptySkip: SkipState = {
  towers: [],
  links: Array.from({ length: SKIP_LEVELS }, (_, level) => ({ from: 'head' as const, level, to: null, tone: 'idle' as const })),
  trail: [],
  checks: 0,
  columns: 0,
};

interface Raw {
  id: number;
  value: number;
  /** One pointer per level. undefined means not set yet (a node being built). */
  next: (Raw | null | undefined)[];
}

const key = (at: SkipRef, level: number) => `${at}:${level}`;

export function runSkipList(ops: Op[]): Step<SkipState>[] {
  const steps: Step<SkipState>[] = [];
  const head: Raw = { id: -1, value: -Infinity, next: Array(SKIP_LEVELS).fill(null) };
  let seed = COIN_SEED;
  let nextId = 0;
  const refOf = (node: Raw): SkipRef => (node === head ? 'head' : node.id);
  const nameOf = (node: Raw) => (node === head ? 'head' : String(node.value));

  const live = () => {
    const nodes: Raw[] = [];
    for (let node = head.next[0]; node; node = node.next[0]) nodes.push(node);
    return nodes;
  };

  ops.forEach((op, index) => {
    const x = op.value!;
    let cur: { at: SkipRef; level: number } | undefined;
    const trail: { at: SkipRef; level: number }[] = [];
    const walked = new Set<string>();
    let checks = 0;
    let flips: boolean[] | undefined;
    // A node being built or taken out, drawn even though it is not (or no longer) linked in.
    let extra: Raw | undefined;

    const snap = (
      line: number,
      note: string,
      opts: { marks?: Record<number, CellState>; tones?: Record<string, ArrowTone>; result?: string; error?: boolean } = {},
    ) => {
      const nodes = live();
      if (extra && !nodes.includes(extra)) {
        const at = nodes.findIndex((node) => node.value > extra!.value);
        nodes.splice(at === -1 ? nodes.length : at, 0, extra);
      }
      const links: SkipState['links'] = [];
      for (const node of [head, ...nodes]) {
        node.next.forEach((to, level) => {
          if (to === undefined) return;
          const name = key(refOf(node), level);
          links.push({ from: refOf(node), level, to: to && refOf(to), tone: opts.tones?.[name] ?? (walked.has(name) ? 'walked' : 'idle') });
        });
      }
      steps.push({
        op: index,
        line,
        note,
        result: opts.result,
        error: opts.error,
        state: {
          towers: nodes.map((node) => ({ id: node.id, value: node.value, height: node.next.length, state: opts.marks?.[node.id] ?? 'idle' })),
          links,
          cur,
          trail: [...trail],
          flips: flips && [...flips],
          checks,
          columns: 0,
        },
      });
    };

    /** Walks from the top of head down to level 0, one step per pointer looked at. Returns path[level]. */
    const findPath = (): Raw[] => {
      const path: Raw[] = Array(SKIP_LEVELS);
      let node = head;
      cur = { at: 'head', level: SKIP_LEVELS - 1 };
      trail.push(cur);
      snap(1, `node starts at head, on the top level, ${SKIP_LEVELS - 1}. The walk looks for the last node on each level whose value is less than ${x}.`);
      for (let level = SKIP_LEVELS - 1; level >= 0; level--) {
        for (;;) {
          const next = node.next[level]!;
          checks++;
          if (next && next.value < x) {
            walked.add(key(refOf(node), level));
            node = next;
            cur = { at: next.id, level };
            trail.push(cur);
            snap(4, `On level ${level}, the next value is ${next.value}, which is less than ${x}, so node moves right to ${next.value}.`, {
              marks: { [next.id]: 'active' },
            });
            continue;
          }
          path[level] = node;
          const why = next ? `the next value is ${next.value}, which is not less than ${x}` : 'the next pointer is null';
          if (level > 0) {
            cur = { at: refOf(node), level: level - 1 };
            trail.push(cur);
            snap(5, `On level ${level}, ${why}, so ${x} cannot be further along this level. path[${level}] is ${nameOf(node)}; node drops to level ${level - 1}.`, {
              marks: node === head ? {} : { [node.id]: 'active' },
            });
          } else {
            snap(5, `On level 0, ${why}. path[0] is ${nameOf(node)}: if ${x} is in the list, it is the very next node.`, {
              marks: node === head ? {} : { [node.id]: 'active' },
            });
          }
          break;
        }
      }
      return path;
    };

    if (op.name === 'search') {
      const path = findPath();
      const found = path[0].next[0];
      if (found && found.value === x) {
        cur = { at: found.id, level: 0 };
        snap(10, `The node after ${nameOf(path[0])} holds ${x}: found, after looking at ${checks} pointers.`, {
          marks: { [found.id]: 'found' },
          result: `search ${x}: found`,
        });
      } else {
        snap(10, found ? `The node after ${nameOf(path[0])} holds ${found.value}, not ${x}. ${x} is not in the list.` : `The node after ${nameOf(path[0])} is null. ${x} is not in the list.`, {
          result: `search ${x}: not found`,
        });
      }
    } else if (op.name === 'insert') {
      // The page's own limit. A value that is already there is still walked to, and reported.
      const nodes = live();
      if (nodes.length === MAX_SKIP_NODES && !nodes.some((node) => node.value === x)) {
        snap(11, `This page has room for ${MAX_SKIP_NODES} values, so ${x} is not added. Delete one first.`, { error: true });
        return;
      }
      const path = findPath();
      const there = path[0].next[0];
      if (there && there.value === x) {
        snap(13, `The node after ${nameOf(path[0])} already holds ${x}. A skip list keeps each value once, so nothing changes.`, {
          marks: { [there.id]: 'found' },
          result: `insert ${x}: already there`,
        });
        return;
      }
      // Flip a coin: every heads adds one more level, up to the top.
      let height = 1;
      flips = [];
      cur = undefined;
      for (;;) {
        if (height === SKIP_LEVELS) {
          snap(15, `The node already has all ${SKIP_LEVELS} levels, so no more coins are flipped. Its height is ${height}.`);
          break;
        }
        const coin = nextCoin(seed);
        seed = coin.seed;
        flips.push(coin.heads);
        if (coin.heads) {
          height++;
          snap(15, `The coin comes up heads, so the new node gets one more level: its height is now ${height}.`);
        } else {
          snap(15, `The coin comes up tails, so the new node stops at height ${height}.`);
          break;
        }
      }
      const node: Raw = { id: nextId++, value: x, next: Array(height).fill(undefined) };
      extra = node;
      snap(16, `A node holding ${x} is made with ${height} ${height === 1 ? 'level' : 'levels'}. None of its pointers is set yet, and nothing points at it.`, {
        marks: { [node.id]: 'new' },
      });
      for (let level = 0; level < height; level++) {
        const before = path[level];
        const after = before.next[level]!;
        node.next[level] = after;
        snap(18, `On level ${level}, the new node's pointer is set to what follows ${nameOf(before)}: ${after ? after.value : 'null'}.`, {
          marks: { [node.id]: 'new' },
          tones: { [key(node.id, level)]: 'written' },
        });
        before.next[level] = node;
        snap(19, `${nameOf(before)}'s level-${level} pointer now leads to ${x}, so ${x} is in the level-${level} list.`, {
          marks: { [node.id]: 'new' },
          tones: { [key(refOf(before), level)]: 'written' },
          result: level === height - 1 ? `insert ${x}: height ${height}` : undefined,
        });
      }
    } else {
      const path = findPath();
      const node = path[0].next[0];
      if (!node || node.value !== x) {
        snap(23, node ? `The node after ${nameOf(path[0])} holds ${node.value}, not ${x}. ${x} is not in the list, so nothing is deleted.` : `The node after ${nameOf(path[0])} is null. ${x} is not in the list, so nothing is deleted.`, {
          result: `delete ${x}: not found`,
        });
        return;
      }
      extra = node;
      cur = { at: node.id, level: 0 };
      snap(22, `The node after ${nameOf(path[0])} holds ${x}. It has ${node.next.length} ${node.next.length === 1 ? 'level' : 'levels'}, and each one is unlinked.`, {
        marks: { [node.id]: 'active' },
      });
      const fading: Record<string, ArrowTone> = {};
      node.next.forEach((_, level) => (fading[key(node.id, level)] = 'removed'));
      for (let level = 0; level < node.next.length; level++) {
        const before = path[level];
        const after = node.next[level]!;
        before.next[level] = after;
        snap(25, `${nameOf(before)}'s level-${level} pointer now skips over ${x} to ${after ? after.value : 'null'}.`, {
          marks: { [node.id]: 'removed' },
          tones: { ...fading, [key(refOf(before), level)]: 'written' },
          result: level === node.next.length - 1 ? `delete ${x}: deleted` : undefined,
        });
      }
    }
  });

  // The picture keeps one size for the whole run: room for the most nodes it ever shows.
  const columns = Math.max(0, ...steps.map((step) => step.state.towers.length));
  for (const step of steps) step.state.columns = columns;
  return steps;
}

/** The values on one level of a state, read by following that level's pointers from head. */
export function levelValues(state: SkipState, level: number): number[] {
  const byId = new Map(state.towers.map((tower) => [tower.id, tower]));
  const out: number[] = [];
  let at: SkipRef | null = 'head';
  for (;;) {
    const link = state.links.find((l) => l.from === at && l.level === level);
    if (!link || link.to === null || link.to === 'head') break;
    out.push(byId.get(link.to)!.value);
    at = link.to;
  }
  return out;
}
