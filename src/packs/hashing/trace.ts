// Wraps the hashing pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// topic's own run function stays the only place where its steps are made, and the picture of a step is the
// step's own state. The sentences come from the steps' own notes. Where the note does not name a link that
// changed, the sentence adds it ("bucket 2 now links to 22 instead of 7"), read off the step's own picture.

import type { Trace, TraceStep } from '../../engine/trace';
import { opText, type Op, type Step } from '../../structures/types';
import type { BloomOp, BloomStep, BloomTrace as BloomRun } from './bloom';
import { emptyChain, loadText, type ChainState } from './chaining';
import type { DedupeStep, DedupeTrace, SetNode } from './hashSet';
import { emptyProbe, type ProbeState } from './probing';
import { emptyUf, type UfState } from './unionFind';

/** A running total over all operations of a count that the steps keep for the current operation only. */
function runningTotal<S extends { op: number }>(steps: S[], count: (step: S) => number): number[] {
  let base = 0;
  let op = -1;
  let last = 0;
  return steps.map((step) => {
    if (step.op !== op) {
      base += last;
      op = step.op;
    }
    last = count(step);
    return base + last;
  });
}

/** A running count of the steps so far that pass a test. */
function tally<S>(steps: S[], test: (step: S, i: number) => boolean): number[] {
  let count = 0;
  return steps.map((step, i) => (test(step, i) ? ++count : count));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const withStop = (text: string) => (/[.!?)]$/.test(text) ? text : `${text}.`);

/**
 * The link that changed in a step that drew a chain of nodes: a node put at the front of a bucket (state
 * "new" at the front), or a node just unlinked (state "removed", still drawn where it was).
 */
export function linkChange(buckets: { text: string; state: string }[][]): string | undefined {
  for (let b = 0; b < buckets.length; b++) {
    const chain = buckets[b];
    if (chain[0]?.state === 'new') {
      const after = chain[1]?.text;
      return after === undefined
        ? `Links: bucket ${b} now links to ${chain[0].text}, which links to nothing; before, bucket ${b} linked to nothing.`
        : `Links: bucket ${b} now links to ${chain[0].text}, which links to ${after}; before, bucket ${b} linked to ${after}.`;
    }
    const gone = chain.findIndex((node) => node.state === 'removed');
    if (gone >= 0) {
      const from = gone > 0 ? `${chain[gone - 1].text} now links` : `bucket ${b} now links`;
      const to = chain[gone + 1]?.text ?? 'nothing';
      return `Links: ${from} to ${to} instead of ${chain[gone].text}.`;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------- Shared: structure steps

export type HashOpEvent = { type: string; operation: string; line: number; failed: boolean };

/** One trace step per structure step: the operation and its note, the result once the operation gives one. */
function wrapOps<S>(
  ops: Op[],
  steps: Step<S>[],
  counters: (step: Step<S>, i: number) => Record<string, number>,
  extra: (step: Step<S>, i: number) => { why?: string; tail?: string } = () => ({}),
): TraceStep<S, HashOpEvent>[] {
  return steps.map((step, i) => {
    const op = ops[step.op];
    const operation = opText(op);
    // A result such as "search 12: found" starts with the operation, which the sentence has already said.
    const result = step.result?.startsWith(operation + ': ') ? step.result.slice(operation.length + 2) : step.result;
    const { why, tail } = extra(step, i);
    return {
      index: i + 1,
      event: { type: op.name, operation, line: step.line, failed: !!step.error },
      change: step.state,
      counters: counters(step, i),
      explain: { what: step.note, why },
      a11y: `${operation}: ${withStop(step.note)}` + (tail ? ` ${tail}` : '') + (result ? ` Result: ${result}.` : ''),
      phase: operation,
    };
  });
}

// ---------------------------------------------------------------- Hash table: chaining

export type ChainingTrace = Trace<{ ops: Op[] }, ChainState, HashOpEvent>;

export function chainingTrace(ops: Op[], steps: Step<ChainState>[]): ChainingTrace {
  const comparisons = runningTotal(steps, (step) => step.state.comparisons);
  // A resize starts on the first step that has keys waiting to be moved.
  const resizes = tally(steps, (step, i) => !!step.state.moving && !steps[i - 1]?.state.moving);
  const traceSteps = wrapOps(
    ops,
    steps,
    (step, i) => ({ operations: step.op + 1, comparisons: comparisons[i], resizes: resizes[i] }),
    (step) => {
      const links = linkChange(step.state.buckets.map((chain) => chain.map((node) => ({ text: String(node.key), state: node.state }))));
      return { why: links, tail: links };
    },
  );
  const last = steps[steps.length - 1].state;
  const size = last.buckets.length;
  const filled = last.buckets
    .map((chain, b) => {
      const keys = chain.filter((node) => node.state !== 'removed').map((node) => node.key);
      return keys.length ? `bucket ${b}: ${keys.join(', ')}` : '';
    })
    .filter(Boolean);
  return {
    id: 'hash-table-chaining',
    version: 1,
    input: { ops },
    initial: emptyChain(),
    steps: traceSteps,
    result: {
      summary:
        `${plural(ops.length, 'operation')} in ${plural(steps.length, 'step')}. The table ends with ${plural(last.count, 'key')} in ${size} buckets, load factor ${loadText(last.count, size)}` +
        (filled.length ? `: ${filled.join('; ')}.` : '.'),
      stats: traceSteps[traceSteps.length - 1].counters,
    },
  };
}

// ---------------------------------------------------------------- Hash table: linear probing

export type ProbingTrace = Trace<{ ops: Op[] }, ProbeState, HashOpEvent>;

export function probingTrace(ops: Op[], steps: Step<ProbeState>[]): ProbingTrace {
  const probes = runningTotal(steps, (step) => step.state.probes);
  const failures = tally(steps, (step) => !!step.error);
  const traceSteps = wrapOps(
    ops,
    steps,
    (step, i) => ({ operations: step.op + 1, probes: probes[i], failures: failures[i] }),
    (step) => {
      const path = step.state.path;
      const text = path.length > 1 ? `Slots probed so far: ${path.join(', ')}.` : undefined;
      return { why: text, tail: text };
    },
  );
  const last = steps[steps.length - 1].state;
  const size = last.slots.length;
  const held = last.slots
    .map((slot, i) => (slot.kind === 'key' && slot.id !== undefined ? `slot ${i}: ${slot.key}` : slot.kind === 'tomb' ? `slot ${i}: tombstone` : ''))
    .filter(Boolean);
  return {
    id: 'hash-table-probing',
    version: 1,
    input: { ops },
    initial: emptyProbe(),
    steps: traceSteps,
    result: {
      summary:
        `${plural(ops.length, 'operation')} in ${plural(steps.length, 'step')}. The table ends with ${plural(last.count, 'key')} in ${size} slots, load factor ${(last.count / size).toFixed(2)}` +
        (held.length ? `: ${held.join('; ')}.` : '.'),
      stats: traceSteps[traceSteps.length - 1].counters,
    },
  };
}

// ---------------------------------------------------------------- Union-find

export type UnionFindTrace = Trace<{ ops: Op[] }, UfState, HashOpEvent>;

/** The parent pointers that differ between two pictures, as "parent[3]: 2 -> 0". */
export function pointerChanges(before: number[], after: number[]): string[] {
  return after.flatMap((p, i) => (p === before[i] ? [] : [`parent[${i}]: ${before[i]} -> ${p}`]));
}

export function unionFindTrace(ops: Op[], steps: Step<UfState>[]): UnionFindTrace {
  const initial = emptyUf();
  const hops = runningTotal(steps, (step) => step.state.hops);
  const traceSteps = wrapOps(
    ops,
    steps,
    (step, i) => ({ operations: step.op + 1, hops: hops[i] }),
    (step, i) => {
      // The notes already name the old and the new parent; the change is kept as data for the explanation.
      const changed = pointerChanges((steps[i - 1]?.state ?? initial).parent, step.state.parent);
      return { why: changed.length ? `Pointer change: ${changed.join(', ')}.` : undefined };
    },
  );
  const parent = steps[steps.length - 1].state.parent;
  // The sets, read off the final parent array: each element listed under the root its pointers lead to.
  const rootOf = (x: number) => {
    while (parent[x] !== x) x = parent[x];
    return x;
  };
  const sets = new Map<number, number[]>();
  parent.forEach((_, i) => sets.set(rootOf(i), [...(sets.get(rootOf(i)) ?? []), i]));
  const groups = [...sets.values()].map((members) => `{${members.join(', ')}}`);
  return {
    id: 'union-find',
    version: 1,
    input: { ops },
    initial,
    steps: traceSteps,
    result: {
      summary: `${plural(ops.length, 'operation')} in ${plural(steps.length, 'step')}. ${plural(sets.size, 'set')} at the end: ${groups.join(', ')}.`,
      stats: traceSteps[traceSteps.length - 1].counters,
    },
  };
}

// ---------------------------------------------------------------- Bloom filter

export type BloomEvent = { type: BloomOp['name']; item: string; bit?: number; verdict?: BloomStep['verdict'] };
export type BloomFilterTrace = Trace<{ ops: BloomOp[]; m: number; k: number }, BloomStep, BloomEvent>;

export function bloomTrace(ops: BloomOp[], run: BloomRun): BloomFilterTrace {
  const { steps, m, k } = run;
  const hashes = runningTotal(steps, (step) => step.hashes.length);
  const traceSteps = steps.map((step, i): TraceStep<BloomStep, BloomEvent> => {
    const op = ops[step.op];
    const operation = `${op.name} ${op.item}`;
    const result = step.result?.startsWith(operation + ': ') ? step.result.slice(operation.length + 2) : undefined;
    return {
      index: i + 1,
      event: { type: op.name, item: op.item, bit: step.hashes.at(-1)?.bit, verdict: step.verdict },
      change: step,
      counters: { operations: step.op + 1, hashes: hashes[i], checks: step.checks, falsePositives: step.falsePositives },
      explain: { what: step.note },
      a11y: `${operation}: ${withStop(step.note)}` + (result ? ` Result: ${result}.` : ''),
      phase: operation,
    };
  });
  const last = steps[steps.length - 1];
  const ones = last.bits.flatMap((bit, i) => (bit ? [i] : []));
  return {
    id: 'bloom-filter',
    version: 1,
    input: { ops, m, k },
    initial: {
      op: -1,
      line: -1,
      note: '',
      bits: Array(m).fill(0),
      owners: Array.from({ length: m }, () => []),
      hashes: [],
      added: [],
      checks: 0,
      falsePositives: 0,
    },
    steps: traceSteps,
    result: {
      summary:
        `${plural(last.added.length, 'different item')} added to ${m} bits with ${plural(k, 'hash function')}. ` +
        `${ones.length} of ${m} bits are 1${ones.length ? ` (${ones.join(', ')})` : ''}. ` +
        `${plural(last.checks, 'check')}, ${plural(last.falsePositives, 'false positive')}, no false negatives.`,
      stats: traceSteps[traceSteps.length - 1].counters,
    },
  };
}

// ---------------------------------------------------------------- Hash set

export type HashSetEvent = { type: 'look' | 'compare' | 'repeat' | 'add' | 'done'; item?: string; bucket?: number };
export type HashSetTrace = Trace<{ items: string[] }, DedupeStep, HashSetEvent>;

/** What a step did, read off its own picture: the line of pseudocode and the node marks. */
function setEventType(step: DedupeStep): HashSetEvent['type'] {
  if (step.at < 0) return 'done';
  if (step.line === 4) return 'add';
  const marks = step.buckets.flat().map((node: SetNode) => node.state);
  if (marks.includes('found')) return 'repeat';
  if (marks.includes('active')) return 'compare';
  return 'look';
}

export function hashSetTrace(run: DedupeTrace): HashSetTrace {
  const { items, steps } = run;
  const traceSteps = steps.map((step, i): TraceStep<DedupeStep, HashSetEvent> => {
    const links = linkChange(step.buckets);
    const lead = step.at >= 0 ? `Value ${step.at + 1} of ${items.length}, ${items[step.at]}: ` : '';
    return {
      index: i + 1,
      event: { type: setEventType(step), item: step.at >= 0 ? items[step.at] : undefined, bucket: step.bucket },
      change: step,
      counters: {
        read: step.marks.filter((mark) => mark !== 'waiting').length,
        repeats: step.marks.filter((mark) => mark === 'repeat').length,
        comparisons: step.comparisons,
      },
      explain: { what: step.note, why: links },
      a11y: `${lead}${withStop(step.note)}` + (links ? ` ${links}` : ''),
    };
  });
  return {
    id: 'hash-set',
    version: 1,
    input: { items },
    initial: { line: -1, note: '', at: -1, marks: items.map(() => 'waiting'), buckets: steps[0].buckets.map(() => []), output: [], comparisons: 0 },
    steps: traceSteps,
    result: {
      summary: `${plural(items.length, 'value')} in, ${run.output.length} out: ${run.output.join(', ')}. ${plural(items.length - run.output.length, 'repeat')} skipped.`,
      stats: traceSteps[traceSteps.length - 1].counters,
    },
  };
}
