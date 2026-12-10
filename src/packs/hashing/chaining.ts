// A hash table with separate chaining: an array of buckets, each a short
// linked list. key mod m picks the bucket. When the table holds more keys
// than buckets (load factor above 1) it grows to 2m + 1 buckets and every
// key is placed again. No React here: run() returns the steps.

import type { CellState, Op, Step } from '../../structures/types';

/** One node of a chain. The id stays the same while the key is in the table, so the picture can animate it. */
export interface ChainNode {
  id: number;
  key: number;
  state: CellState;
}

export interface ChainState {
  /** Each bucket's chain, front first. */
  buckets: ChainNode[][];
  /** Keys in the table. */
  count: number;
  /** The bucket the current step works on, if any. */
  bucket?: number;
  /** The sum that picked the bucket: key mod size = bucket. */
  hash?: { key: number; size: number; bucket: number };
  /** The node the walk is on. */
  cur?: number;
  /** Comparisons made by the current operation so far. */
  comparisons: number;
  /** While the table grows: the keys still waiting to be placed in the new buckets, and the old size. */
  moving?: { keys: ChainNode[]; from: number };
}

export interface ChainOptions {
  /** Buckets to start with. */
  size: number;
  /** The table grows once the load factor goes above this. */
  maxLoad: number;
  /** The table never grows past this many buckets, so the picture always fits. */
  maxSize: number;
}

export const CHAIN_DEFAULTS: ChainOptions = { size: 5, maxLoad: 1, maxSize: 23 };

/** The load factor to two decimal places: keys per bucket. */
export const loadText = (count: number, size: number) => (count / size).toFixed(2);

/** "27 = 5 × 5 + 2": the division behind key mod size. */
export const divisionText = (key: number, size: number) => `${key} = ${Math.floor(key / size)} × ${size} + ${key % size}`;

export const emptyChain = (size = CHAIN_DEFAULTS.size): ChainState => ({
  buckets: Array.from({ length: size }, () => []),
  count: 0,
  comparisons: 0,
});

export function runChaining(ops: Op[], options: ChainOptions = CHAIN_DEFAULTS): Step<ChainState>[] {
  const steps: Step<ChainState>[] = [];
  let buckets: { id: number; key: number }[][] = Array.from({ length: options.size }, () => []);
  let count = 0;
  let nextId = 0;

  ops.forEach((op, index) => {
    const key = op.value ?? 0;
    let comparisons = 0;

    /** Records the table as it is now. `marks` colours nodes by id; `extra` adds what the step is working on. */
    const snap = (
      line: number,
      note: string,
      marks: Record<number, CellState> = {},
      extra: Partial<Pick<ChainState, 'bucket' | 'hash' | 'cur' | 'moving'>> & { result?: string; error?: boolean; ghost?: { at: number; node: { id: number; key: number }; bucket: number } } = {},
    ) => {
      const drawn: ChainNode[][] = buckets.map((chain) => chain.map((node) => ({ ...node, state: marks[node.id] ?? 'idle' })));
      // A node that was just unlinked is drawn once more, dashed, where it used to be.
      if (extra.ghost) drawn[extra.ghost.bucket].splice(extra.ghost.at, 0, { ...extra.ghost.node, state: 'removed' });
      steps.push({
        op: index,
        line,
        note,
        result: extra.result,
        error: extra.error,
        state: {
          buckets: drawn,
          count,
          bucket: extra.bucket,
          hash: extra.hash,
          cur: extra.cur,
          comparisons,
          moving: extra.moving,
        },
      });
    };

    const size = buckets.length;
    const b = key % size;
    const hash = { key, size, bucket: b };
    const chain = buckets[b];
    const hashLine = op.name === 'insert' ? 1 : op.name === 'search' ? 10 : 15;
    snap(
      hashLine,
      `${key} mod ${size} = ${b}, because ${divisionText(key, size)}. So ${key} belongs in bucket ${b}${chain.length === 0 ? ', which is empty' : `, whose chain has ${chain.length} node${chain.length === 1 ? '' : 's'}`}.`,
      {},
      { bucket: b, hash },
    );

    // Walk the chain, comparing each key with the one asked for.
    const compareLine = op.name === 'insert' ? 3 : op.name === 'search' ? 12 : 17;
    let at = -1;
    for (let i = 0; i < chain.length; i++) {
      const node = chain[i];
      comparisons++;
      if (node.key === key) {
        at = i;
        break;
      }
      const after = i + 1 < chain.length ? `Move on to the next node, ${chain[i + 1].key}.` : 'That was the last node in the chain.';
      const why = op.name === 'insert' && i === 0 ? `First make sure ${key} is not already in the chain. ` : '';
      snap(compareLine, `${why}Is ${node.key} equal to ${key}? No. ${after}`, { [node.id]: 'active' }, { bucket: b, hash, cur: node.id });
    }

    if (op.name === 'insert') {
      if (at >= 0) {
        const node = chain[at];
        snap(3, `${key} is already in bucket ${b}. A table holds each key once, so nothing changes.`, { [node.id]: 'found' }, {
          bucket: b,
          hash,
          cur: node.id,
          result: `insert ${key}: already there`,
        });
        return;
      }
      const node = { id: nextId++, key };
      chain.unshift(node);
      count++;
      const load = count / size;
      snap(
        4,
        `${chain.length === 1 ? `${key} becomes the only node in bucket ${b}` : `${key} is not in the chain, so it goes at the front of bucket ${b}: the new node links to the old first node`}. ${count} key${count === 1 ? '' : 's'} in ${size} buckets: load factor ${count} ÷ ${size} = ${loadText(count, size)}.`,
        { [node.id]: 'new' },
        { bucket: b, hash, result: `insert ${key}: added to bucket ${b}` },
      );

      if (load > options.maxLoad) {
        if (size >= options.maxSize) {
          snap(5, `The load factor is above ${options.maxLoad}, but this page stops at ${options.maxSize} buckets so the picture fits. The chains simply get longer.`, {}, {});
          return;
        }
        // Grow: new empty buckets, then every key is placed again, bucket by bucket, front to back.
        const newSize = 2 * size + 1;
        const waiting = buckets.flat();
        buckets = Array.from({ length: newSize }, () => []);
        const moving = (left: { id: number; key: number }[], active?: number) => ({
          keys: left.map((n) => ({ ...n, state: (n.id === active ? 'active' : 'idle') as CellState })),
          from: size,
        });
        snap(
          5,
          `The load factor ${loadText(count, size)} is above ${options.maxLoad}, so chains are getting long. The table grows to 2 × ${size} + 1 = ${newSize} buckets. A key's bucket depends on the table size, so all ${count} keys must be placed again.`,
          {},
          { moving: moving(waiting) },
        );
        waiting.forEach((moved, i) => {
          const nb = moved.key % newSize;
          buckets[nb].unshift(moved);
          snap(
            8,
            `${moved.key} mod ${newSize} = ${nb}, so ${moved.key} moves to the front of bucket ${nb}. With ${size} buckets it was in bucket ${moved.key % size}.`,
            { [moved.id]: 'new' },
            { bucket: nb, hash: { key: moved.key, size: newSize, bucket: nb }, moving: moving(waiting.slice(i + 1)) },
          );
        });
        snap(
          7,
          `All ${count} keys are in the new table. The load factor is now ${count} ÷ ${newSize} = ${loadText(count, newSize)}, so chains are short again.`,
          {},
          {},
        );
      }
      return;
    }

    if (op.name === 'search') {
      if (at >= 0) {
        const node = chain[at];
        snap(12, `Is ${node.key} equal to ${key}? Yes. ${key} is in bucket ${b}, found after ${comparisons} comparison${comparisons === 1 ? '' : 's'}.`, { [node.id]: 'found' }, {
          bucket: b,
          hash,
          cur: node.id,
          result: `search ${key}: found`,
        });
      } else {
        snap(
          13,
          chain.length === 0
            ? `Bucket ${b} is empty, so ${key} is not in the table. No comparisons were needed.`
            : `The end of bucket ${b}'s chain is reached without finding ${key}, so it is not in the table. Only this one bucket had to be checked.`,
          {},
          { bucket: b, hash, result: `search ${key}: not found` },
        );
      }
      return;
    }

    // delete
    if (at >= 0) {
      const node = chain[at];
      const before =
        at > 0 ? `the node before it, ${chain[at - 1].key}, now links past it` : chain[1] ? `bucket ${b} now links straight to the next node, which holds ${chain[1].key}` : `bucket ${b} goes back to linking to nothing`;
      chain.splice(at, 1);
      count--;
      snap(17, `Is ${node.key} equal to ${key}? Yes. To unlink it, ${before}. ${count} key${count === 1 ? '' : 's'} left: load factor ${loadText(count, size)}.`, {}, {
        bucket: b,
        hash,
        ghost: { at, node, bucket: b },
        result: `delete ${key}: removed`,
      });
    } else {
      snap(
        18,
        chain.length === 0 ? `Bucket ${b} is empty, so there is no ${key} to delete.` : `The end of bucket ${b}'s chain is reached without finding ${key}, so there is nothing to delete.`,
        {},
        { bucket: b, hash, result: `delete ${key}: not found` },
      );
    }
  });

  return steps;
}

/** The keys of each bucket, front first, ignoring a node drawn only because it was just removed. For the tests. */
export const chainKeys = (state: ChainState) => state.buckets.map((chain) => chain.filter((node) => node.state !== 'removed').map((node) => node.key));
