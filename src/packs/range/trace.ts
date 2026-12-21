// Wraps the range pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// topic's own `run` function stays the only place where its steps are made, and the picture of a step is the
// step's own state, which is all the page reads to draw it. The sentences come from the steps' own notes.
//
// Two small additions for the text version (docs/spec/SESSIONS.md, S7), read straight off the pictures the
// steps already hold: the trie names the path of letters walked so far, and the tree traversals page names
// the comparison path of the current insert. A few notes refer to the drawing ("the green ring", "drawn as a
// tree"); the text version says the same thing without pointing at the picture.

import type { Trace, TraceStep } from '../../engine/trace';
import { opText, type Op, type Step } from '../../structures/types';
import type { FenState } from './fenwick';
import { commandText, show, type Command } from './input';
import type { LabStep, LabTrace } from './LabPage';
import type { HeapState } from './maxHeap';
import type { SegState } from './segmentTree';
import type { SparseState } from './sparseTable';
import { emptyTraversal, type TravState } from './traversal';
import { emptyTrie, type TrieState } from './trie';

/** Notes that point at the drawing, said in words for the text version. */
const IN_WORDS: [RegExp, string][] = [
  [/ \(the green ring\)/g, ''],
  [/, drawn as a tree\./g, '.'],
  [/Each one stores the sum of the stretch drawn under it\./g, 'Each one stores the sum of its own stretch of the array.'],
  [/Each bar shows the stretch of the array its cell adds up\./g, 'Each tree[i] adds up the stretch of the array that ends at position i.'],
];
const inWords = (note: string) => IN_WORDS.reduce((text, [pattern, words]) => text.replace(pattern, words), note);

/** What each operation gave back, the newest result of each, as the page's "Results so far" panel lists them. */
function resultsOf(steps: { op: number; result?: string }[]): string[] {
  const latest = new Map<number, string>();
  for (const step of steps) if (step.result) latest.set(step.op, step.result);
  return [...latest.values()];
}

// ---------------------------------------------------------------- Pages with an operation list (trie, traversals)

export type OpListEvent = { type: string; operation: string; line: number; failed: boolean };

function opListSteps<S>(ops: Op[], steps: Step<S>[], extra: (step: Step<S>, i: number) => string): TraceStep<S, OpListEvent>[] {
  let failures = 0;
  return steps.map((step, i) => {
    if (step.error) failures++;
    const operation = opText(ops[step.op]);
    // A result such as "search car: true" already starts with the operation, which the sentence has said.
    const result = step.result?.startsWith(operation + ': ') ? step.result.slice(operation.length + 2) : step.result;
    return {
      index: i + 1,
      event: { type: ops[step.op].name, operation, line: step.line, failed: !!step.error },
      change: step.state,
      // An operation counts once its first step has been shown.
      counters: { operations: step.op + 1, failures },
      explain: { what: step.note },
      a11y: `${operation}: ${inWords(step.note)}${extra(step, i)}` + (result ? ` Result: ${result}.` : ''),
      phase: operation,
    };
  });
}

export type TrieTrace = Trace<{ ops: Op[] }, TrieState, OpListEvent>;

/** The letters on the lit path from the root, in order: the walk of the current operation so far. */
function trieLitPath(state: TrieState): string {
  return state.nodes
    .filter((node) => node.lit)
    .sort((a, b) => a.level - b.level)
    .map((node) => node.letter)
    .join('');
}

export function trieTrace(ops: Op[], steps: Step<TrieState>[]): TrieTrace {
  const traceSteps = opListSteps(ops, steps, (step) => {
    const path = trieLitPath(step.state);
    // The walk's own notes already say what the path spells.
    return path && !step.note.includes('spells') ? ` Path from the root so far: "${path}".` : '';
  });
  const words = steps.at(-1)?.state.words ?? [];
  const results = resultsOf(steps);
  return {
    id: 'trie',
    version: 1,
    input: { ops },
    initial: emptyTrie,
    steps: traceSteps,
    result: {
      summary:
        (results.length ? `Results: ${results.join('; ')}. ` : '') +
        (words.length ? `The trie holds ${words.length} word${words.length === 1 ? '' : 's'}: ${words.join(', ')}.` : 'The trie holds no words.'),
      stats: traceSteps.at(-1)?.counters ?? { operations: 0, failures: 0 },
    },
  };
}

export type TraversalTrace = Trace<{ ops: Op[] }, TravState, OpListEvent>;

/** The values on the lit path from the root, in order: the comparison path of the current insert. */
function travLitPath(state: TravState): number[] {
  return state.nodes
    .filter((node) => node.lit)
    .sort((a, b) => a.level - b.level)
    .map((node) => node.value);
}

export function traversalTrace(ops: Op[], steps: Step<TravState>[]): TraversalTrace {
  const traceSteps = opListSteps(ops, steps, (step) => {
    if (ops[step.op].name !== 'insert') return '';
    const path = travLitPath(step.state);
    return path.length > 1 ? ` Comparison path so far: ${path.join(', ')}.` : '';
  });
  const results = resultsOf(steps);
  const values = steps.at(-1)?.state.nodes.length ?? 0;
  return {
    id: 'tree-traversals',
    version: 1,
    input: { ops },
    initial: emptyTraversal,
    steps: traceSteps,
    result: {
      summary:
        (results.length ? `Results: ${results.join('; ')}. ` : '') + `The tree holds ${values} value${values === 1 ? '' : 's'}.`,
      stats: traceSteps.at(-1)?.counters ?? { operations: 0, failures: 0 },
    },
  };
}

// ---------------------------------------------------------------- Pages built from an array (LabPage)

export type LabEvent = { type: string; operation: string; line: number; failed: boolean };
export type LabTopicTrace<S> = Trace<{ values: number[]; commands: Command[] }, S, LabEvent>;

function labTrace<S>(
  id: string,
  values: number[],
  commands: Command[],
  run: LabTrace<S>,
  counters: (step: LabStep<S>, i: number) => Record<string, number>,
  finalWords: (last: S) => string,
): LabTopicTrace<S> {
  const steps = run.steps.map((step, i): TraceStep<S, LabEvent> => {
    const command = step.op >= 0 ? commands[step.op] : undefined;
    const operation = command ? commandText(command) : 'build';
    return {
      index: i + 1,
      event: { type: command ? command.name : 'build', operation, line: step.line, failed: !!step.error },
      change: step.state,
      counters: counters(step, i),
      explain: { what: step.note },
      a11y: `${operation}: ${inWords(step.note)}`,
      phase: operation,
    };
  });
  const results = resultsOf(run.steps);
  const last = run.steps.at(-1)?.state ?? run.start;
  return {
    id,
    version: 1,
    input: { values, commands },
    initial: run.start,
    steps,
    result: {
      summary: (results.length ? `Results: ${results.join('; ')}. ` : '') + finalWords(last),
      stats: steps.at(-1)?.counters ?? {},
    },
  };
}

/**
 * A running total over the whole run of a count that a page resets at each operation and that only grows
 * within one (nodes looked at, hops, lookups): what the earlier operations ended on, plus the current count.
 */
function acrossOperations<S>(steps: LabStep<S>[], count: (state: S) => number): number[] {
  let done = 0;
  let current = 0;
  return steps.map((step, i) => {
    if (i > 0 && step.op !== steps[i - 1].op) {
      done += current;
      current = 0;
    }
    current = count(step.state);
    return done + current;
  });
}

export function heapTrace(values: number[], commands: Command[], run: LabTrace<HeapState>): LabTopicTrace<HeapState> {
  return labTrace(
    'max-heap',
    values,
    commands,
    run,
    (step) => ({ comparisons: step.state.comparisons, swaps: step.state.swaps }),
    (last) =>
      last.items.length === 0
        ? 'The heap is empty.'
        : `The heap holds ${last.items.length} value${last.items.length === 1 ? '' : 's'}, in array order ${last.items.map((item) => item.value).join(', ')}, with ${last.items[0].value} at the root.`,
  );
}

export function segmentTrace(values: number[], commands: Command[], run: LabTrace<SegState>): LabTopicTrace<SegState> {
  const visited = acrossOperations(run.steps, (state) => state.visited);
  return labTrace(
    'segment-tree',
    values,
    commands,
    run,
    (step, i) => ({ operations: step.op + 1, nodesLookedAt: visited[i] }),
    (last) => {
      const root = last.nodes.find((node) => node.id === 1)?.sum;
      return `The array is ${last.values.map(show).join(', ')}${root === undefined ? '' : `, and the root stores its sum, ${show(root)}`}.`;
    },
  );
}

export function fenwickTrace(values: number[], commands: Command[], run: LabTrace<FenState>): LabTopicTrace<FenState> {
  const hops = acrossOperations(run.steps, (state) => state.hops);
  return labTrace(
    'fenwick-tree',
    values,
    commands,
    run,
    (step, i) => ({ operations: step.op + 1, hops: hops[i] }),
    (last) => `The array is ${last.values.map(show).join(', ')}, and the tree cells hold ${last.tree.slice(1).map((v) => (v === undefined ? '?' : show(v))).join(', ')}.`,
  );
}

export function sparseTrace(values: number[], commands: Command[], run: LabTrace<SparseState>): LabTopicTrace<SparseState> {
  const lookups = acrossOperations(run.steps, (state) => state.looked);
  return labTrace(
    'sparse-table',
    values,
    commands,
    run,
    (step, i) => ({ operations: step.op + 1, lookups: lookups[i] }),
    (last) => {
      const cells = last.rows.reduce((total, row) => total + row.length, 0);
      return `The table over ${last.values.length} values has ${last.rows.length} rows and ${cells} cells.`;
    },
  );
}
