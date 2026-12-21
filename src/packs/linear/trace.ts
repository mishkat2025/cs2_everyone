// Wraps the linear pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// structure's own `run` stays the only place where its steps are made, and the picture of a step is the step's
// own state. The sentences are the steps' own notes, plus two things read straight from the step's state: the
// pointers that changed since the step before (old → new), and what the structure holds once an operation is
// done, so the text version says what the picture shows.

import type { Trace, TraceStep } from '../../engine/trace';
import { opText, type Op, type Step } from '../../structures/types';
import { dequeValues, emptyDeque, type DequeState } from './logic/deque';
import { emptyList, type DllState } from './logic/dll';
import { emptyArray, type ArrayState } from './logic/dynamicArray';
import { emptyLru, type LruState } from './logic/lru';
import { emptyRing, ringValues, type RingState } from './logic/circularQueue';
import { emptySkip, levelValues, SKIP_LEVELS, type SkipRef, type SkipState } from './logic/skipList';

export type LinearEvent = { type: 'operation'; operation: string; line: number; failed: boolean };
export type LinearTrace<S> = Trace<{ ops: Op[] }, S, LinearEvent>;

const list = (values: (number | string)[]) => values.join(', ');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface Wrap<S> {
  id: string;
  initial: S;
  /** The running totals after step i. */
  counters: (step: Step<S>, i: number) => Record<string, number>;
  /** What the structure holds, said once an operation's last step is shown. */
  holds: (state: S) => string;
  /** The pointers that changed from one picture to the next, as "5's next: 8 → 3". */
  pointers?: (before: S, after: S) => string[];
}

function wrap<S>(ops: Op[], steps: Step<S>[], how: Wrap<S>): LinearTrace<S> {
  const traceSteps = steps.map((step, i): TraceStep<S, LinearEvent> => {
    const operation = opText(ops[step.op]);
    // A result such as "search 8: found" already starts with the operation, which the sentence has said.
    const result = step.result?.startsWith(operation + ': ') ? step.result.slice(operation.length + 2) : step.result;
    const before = i === 0 ? how.initial : steps[i - 1].state;
    const changed = how.pointers ? how.pointers(before, step.state) : [];
    const moved = changed.length > 0 ? `Pointer ${changed.length === 1 ? 'change' : 'changes'}: ${changed.join('; ')}.` : undefined;
    const done = steps[i + 1]?.op !== step.op;
    return {
      index: i + 1,
      event: { type: 'operation', operation, line: step.line, failed: !!step.error },
      change: step.state,
      counters: how.counters(step, i),
      explain: { what: step.note, why: moved },
      a11y: [`${operation}: ${step.note}`, result ? `Result: ${result}.` : '', moved ?? '', done ? how.holds(step.state) : '']
        .filter(Boolean)
        .join(' '),
      phase: operation,
    };
  });
  const last = traceSteps[traceSteps.length - 1];
  return {
    id: how.id,
    version: 1,
    input: { ops },
    initial: how.initial,
    steps: traceSteps,
    result: {
      summary: `${plural(ops.length, 'operation')} carried out in ${plural(steps.length, 'step')}. ${how.holds(steps[steps.length - 1].state)}`,
      stats: last.counters,
    },
  };
}

/** Running count of the steps so far for which `pick` is true. */
function tally<S>(steps: Step<S>[], pick: (step: Step<S>) => boolean): number[] {
  let count = 0;
  return steps.map((step) => (pick(step) ? ++count : count));
}

/** The refused operations so far: the steps the structure marked as an error. */
const refusals = <S>(steps: Step<S>[]) => tally(steps, (step) => !!step.error);

// ---------------------------------------------------------------- dynamic array

export function dynamicArrayTrace(ops: Op[], steps: Step<ArrayState>[]): LinearTrace<ArrayState> {
  const refused = refusals(steps);
  return wrap(ops, steps, {
    id: 'dynamic-array',
    initial: emptyArray,
    counters: (step, i) => ({ operations: step.op + 1, copies: step.state.copies, shifts: step.state.shifts, refused: refused[i] }),
    holds: (state) => {
      const values = state.slots.slice(0, state.size).map((slot) => slot!.value);
      return values.length === 0
        ? `The array is empty, with capacity ${state.slots.length}.`
        : `The array holds ${list(values)}: size ${state.size}, capacity ${state.slots.length}.`;
    },
  });
}

// ---------------------------------------------------------------- doubly linked list

function dllPointers(before: DllState, after: DllState): string[] {
  const name = (state: DllState, id: number | null) => (id === null ? 'null' : String(state.nodes.find((node) => node.id === id)?.value ?? '?'));
  // A list may hold the same value twice: a pointer moving between two nodes that both hold 5 is said as such,
  // not as "5 → 5", which would read as no change at all.
  const change = (label: string, from: string, to: string) => (from === to ? `${label} from one ${from} to another ${to}` : `${label} ${from} → ${to}`);
  const out: string[] = [];
  if (before.head !== after.head) out.push(change('head', name(before, before.head), name(after, after.head)));
  if (before.tail !== after.tail) out.push(change('tail', name(before, before.tail), name(after, after.tail)));
  for (const node of after.nodes) {
    const old = before.nodes.find((other) => other.id === node.id);
    if (!old) continue;
    if (old.next !== node.next) out.push(change(`${node.value}'s next`, name(before, old.next), name(after, node.next)));
    if (old.prev !== node.prev) out.push(change(`${node.value}'s prev`, name(before, old.prev), name(after, node.prev)));
  }
  return out;
}

/** The values read from head along the next pointers. */
function dllForwards(state: DllState): number[] {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const out: number[] = [];
  for (let id = state.head; id !== null && out.length <= state.nodes.length; id = byId.get(id)?.next ?? null) out.push(byId.get(id)!.value);
  return out;
}

export function dllTrace(ops: Op[], steps: Step<DllState>[]): LinearTrace<DllState> {
  const refused = refusals(steps);
  // Lines 13 and 14 are the walk: cur starts at head, then follows a next pointer.
  const visited = tally(steps, (step) => step.line === 13 || step.line === 14);
  return wrap(ops, steps, {
    id: 'doubly-linked-list',
    initial: emptyList,
    counters: (step, i) => ({ operations: step.op + 1, visited: visited[i], refused: refused[i] }),
    holds: (state) => {
      const values = dllForwards(state);
      return values.length === 0 ? 'The list is empty: head and tail are null.' : `From head to tail the list reads ${list(values)}.`;
    },
    pointers: dllPointers,
  });
}

// ---------------------------------------------------------------- deque

export function dequeTrace(ops: Op[], steps: Step<DequeState>[]): LinearTrace<DequeState> {
  const refused = refusals(steps);
  const wraps = tally(steps, (step) => !!step.state.moved?.wrapped);
  return wrap(ops, steps, {
    id: 'deque',
    initial: emptyDeque,
    counters: (step, i) => ({ operations: step.op + 1, wraps: wraps[i], refused: refused[i] }),
    holds: (state) => {
      const values = dequeValues(state).map((cell) => cell.value);
      const where = `front is slot ${state.front} and back is slot ${state.back}`;
      return values.length === 0 ? `The deque is empty: ${where}.` : `From front to back the deque holds ${list(values)}: ${where}.`;
    },
  });
}

// ---------------------------------------------------------------- circular queue

export function circularQueueTrace(ops: Op[], steps: Step<RingState>[]): LinearTrace<RingState> {
  const refused = refusals(steps);
  return wrap(ops, steps, {
    id: 'circular-queue',
    initial: emptyRing,
    counters: (step, i) => ({
      operations: step.op + 1,
      enqueued: step.state.rearMoves,
      dequeued: step.state.frontMoves,
      refused: refused[i],
    }),
    holds: (state) => {
      const values = ringValues(state);
      const where = `front is slot ${state.front} and rear is slot ${state.rear}`;
      return values.length === 0 ? `The queue is empty: ${where}.` : `From front to rear the queue holds ${list(values)}: ${where}.`;
    },
  });
}

// ---------------------------------------------------------------- LRU cache

export function lruTrace(ops: Op[], steps: Step<LruState>[]): LinearTrace<LruState> {
  return wrap(ops, steps, {
    id: 'lru-cache',
    initial: emptyLru,
    counters: (step) => ({ operations: step.op + 1, hits: step.state.hits, misses: step.state.misses, evictions: step.state.evictions }),
    holds: (state) =>
      state.order.length === 0
        ? `The cache is empty, with room for ${state.capacity}.`
        : `From most to least recently used the cache holds ${list(state.order.map((node) => `${node.key}: ${node.value}`))}, ${state.order.length} of ${state.capacity}.`,
  });
}

// ---------------------------------------------------------------- skip list

function skipPointers(before: SkipState, after: SkipState): string[] {
  const name = (state: SkipState, ref: SkipRef | null) =>
    ref === null ? 'null' : ref === 'head' ? 'head' : String(state.towers.find((tower) => tower.id === ref)?.value ?? '?');
  const out: string[] = [];
  for (const link of after.links) {
    const old = before.links.find((other) => other.from === link.from && other.level === link.level);
    const from = name(after, link.from);
    if (!old) out.push(`${from}'s level-${link.level} pointer not set → ${name(after, link.to)}`);
    else if (old.to !== link.to) out.push(`${from}'s level-${link.level} pointer ${name(before, old.to)} → ${name(after, link.to)}`);
  }
  return out;
}

export function skipListTrace(ops: Op[], steps: Step<SkipState>[]): LinearTrace<SkipState> {
  const refused = refusals(steps);
  // `checks` and `flips` count within one operation, so the totals add the earlier operations' last counts.
  let checksBefore = 0;
  let flipsBefore = 0;
  const totals = steps.map((step, i) => {
    const previous = steps[i - 1];
    if (previous && previous.op !== step.op) {
      checksBefore += previous.state.checks;
      flipsBefore += previous.state.flips?.length ?? 0;
    }
    return { checks: checksBefore + step.state.checks, flips: flipsBefore + (step.state.flips?.length ?? 0) };
  });
  return wrap(ops, steps, {
    id: 'skip-list',
    initial: emptySkip,
    counters: (step, i) => ({ operations: step.op + 1, pointersChecked: totals[i].checks, coinFlips: totals[i].flips, refused: refused[i] }),
    holds: (state) => {
      const levels = Array.from({ length: SKIP_LEVELS }, (_, level) => levelValues(state, level));
      if (levels[0].length === 0) return 'The list is empty: every pointer of head is null.';
      const said = levels.map((values, level) => `level ${level} ${values.length === 0 ? 'is empty' : `holds ${list(values)}`}`).join('; ');
      return said.charAt(0).toUpperCase() + said.slice(1) + '.';
    },
    pointers: skipPointers,
  });
}

/** The adapter of each topic in this pack, by topic id, for a page that wants the text version of its steps. */
export const linearTraces: Record<string, (ops: Op[], steps: Step<unknown>[]) => LinearTrace<unknown>> = {
  'dynamic-array': dynamicArrayTrace as never,
  'doubly-linked-list': dllTrace as never,
  deque: dequeTrace as never,
  'circular-queue': circularQueueTrace as never,
  'lru-cache': lruTrace as never,
  'skip-list': skipListTrace as never,
};
