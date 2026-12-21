// Wraps the balanced trees' steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// structure's own `run` (logic/avl.ts, logic/redBlack.ts, logic/bTree.ts) stays the only place where its steps
// are made. The picture of a step is the step's own state, the running totals are the ones the state already
// carries (rotations, recolourings, splits), and the sentence is the step's own note.
//
// One thing is added for the text version (docs/spec/SESSIONS.md, S7): the comparison path of the current insert,
// delete or search so far, read straight off the pointer tags the steps already hold ("cur" on the AVL and
// red-black trees, "node" on the B-tree). It names the nodes in the order the walk met them.

import type { Trace, TraceStep } from '../../engine/trace';
import { opText, type Op, type Step } from '../../structures/types';
import { emptyAvl, type AvlState } from './logic/avl';
import { bTreeText, emptyBTree, type BState } from './logic/bTree';
import { emptyRb, type RbState } from './logic/redBlack';
import { inOrderValues, type TreePicture } from './logic/tree';

export type BalancedEvent = {
  type: 'operation';
  operation: string;
  /** The pseudocode line the step belongs to. */
  line: number;
  /** This is the last step of its operation: the picture once the operation has finished. */
  endsOperation: boolean;
};

export type AvlTrace = Trace<{ ops: Op[] }, AvlState, BalancedEvent>;
export type RbTrace = Trace<{ ops: Op[] }, RbState, BalancedEvent>;
export type BTreeTrace = Trace<{ ops: Op[] }, BState, BalancedEvent>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The shared wrapper. `walked` names the node a step's walk is at (from the step's own pointer tag), or undefined;
 * `place` writes a node's name for the path sentence; `exists` says whether a node is in a step's picture.
 */
function wrap<S>(
  ops: Op[],
  steps: Step<S>[],
  walked: (state: S) => number | undefined,
  place: (state: S, id: number) => string,
  exists: (state: S, id: number) => boolean,
  counters: (step: Step<S>) => Record<string, number>,
): TraceStep<S, BalancedEvent>[] {
  let path: number[] = [];
  // Each node on the path is written as it was the last time the walk stood on it: a node that later changes
  // (an AVL node that takes its successor's value) is still named by the value it was compared with.
  let names = new Map<number, string>();
  return steps.map((step, i) => {
    if (i === 0 || steps[i - 1].op !== step.op) {
      path = [];
      names = new Map();
    }
    const at = walked(step.state);
    if (at !== undefined) {
      if (path.at(-1) !== at) path.push(at);
      names.set(at, place(step.state, at));
    }
    const operation = opText(ops[step.op]);
    const endsOperation = steps[i + 1]?.op !== step.op;
    // A result such as "search 22: found" already starts with the operation, which the sentence has said.
    const result = step.result?.startsWith(operation + ': ') ? step.result.slice(operation.length + 2) : step.result;
    // The path is only told while the walk is on it, and once it has more than the root.
    const pathText = at !== undefined && path.length > 1 ? ` Path so far: ${path.map((id) => names.get(id)).join(' → ')}.` : '';
    // The node the walk looks at next, when the next step of the same operation is still walking. It is named
    // as it is at this step (before the next step changes it), or as the next step shows it if it is new.
    const following = steps[i + 1];
    const nextAt = following && following.op === step.op ? walked(following.state) : undefined;
    const nextName = nextAt === undefined ? '' : (exists(step.state, nextAt) ? place(step.state, nextAt) : place(following.state, nextAt));
    return {
      index: i + 1,
      event: { type: 'operation', operation, line: step.line, endsOperation },
      change: step.state,
      counters: counters(step),
      explain: {
        what: step.note,
        next: nextAt !== undefined && nextAt !== at ? `Next: ${nextName}.` : undefined,
      },
      a11y: `${operation}: ${step.note}${pathText}` + (result ? ` Result: ${result}.` : ''),
      phase: operation,
    };
  });
}

/** The node a binary tree's walk is at: the one tagged "cur". */
const curOf = (state: TreePicture) => state.nodes.find((node) => node.tag === 'cur')?.id;
const valueOf = (state: TreePicture, id: number) => String(state.nodes.find((node) => node.id === id)?.value ?? '?');
const hasNode = (state: { nodes: { id: number }[] }, id: number) => state.nodes.some((node) => node.id === id);

/** What the operations gave back, the newest result of each, as the page's "Results so far" panel lists them. */
function results(steps: Step<unknown>[]): string {
  const latest = new Map<number, string>();
  for (const step of steps) if (step.result) latest.set(step.op, step.result);
  return latest.size ? ` Results: ${[...latest.values()].join('; ')}.` : '';
}

function treeSummary(ops: Op[], steps: Step<TreePicture>[], extra: string): string {
  const last = steps.at(-1)!.state;
  const values = inOrderValues(last);
  const root = last.nodes.find((node) => node.id === last.root);
  const ends = root
    ? ` The tree ends with ${plural(values.length, 'node')}, root ${root.value}, in order: ${values.join(', ')}.`
    : ' The tree ends empty.';
  return `${plural(ops.length, 'operation')} carried out in ${plural(steps.length, 'step')}.${ends}${extra}${results(steps)}`;
}

// ---------------------------------------------------------------- AVL tree

export function avlTrace(ops: Op[], steps: Step<AvlState>[]): AvlTrace {
  const traceSteps = wrap(ops, steps, curOf, valueOf, hasNode, (step) => ({ operations: step.op + 1, rotations: step.state.rotations }));
  const rotations = steps.at(-1)!.state.rotations;
  return {
    id: 'avl-tree',
    version: 1,
    input: { ops },
    initial: emptyAvl,
    steps: traceSteps,
    result: {
      summary: treeSummary(ops, steps, ` ${plural(rotations, 'rotation')} in all.`),
      stats: traceSteps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Red-black tree

export function redBlackTrace(ops: Op[], steps: Step<RbState>[]): RbTrace {
  const traceSteps = wrap(ops, steps, curOf, valueOf, hasNode, (step) => ({
    operations: step.op + 1,
    rotations: step.state.rotations,
    recolours: step.state.recolours,
  }));
  const last = steps.at(-1)!.state;
  return {
    id: 'red-black-tree',
    version: 1,
    input: { ops },
    initial: emptyRb,
    steps: traceSteps,
    result: {
      summary: treeSummary(ops, steps, ` ${plural(last.rotations, 'rotation')} and ${plural(last.recolours, 'recolouring')} in all.`),
      stats: traceSteps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- B-tree

/** The node a B-tree's walk is at: the one tagged "node". */
const bNodeOf = (state: BState) => state.nodes.find((node) => node.tag === 'node')?.id;
/** A node written by its keys at that step, for example "(30, 40)". */
const bKeysOf = (state: BState, id: number) => `(${state.nodes.find((node) => node.id === id)?.keys.join(', ') ?? '?'})`;

export function bTreeTrace(ops: Op[], steps: Step<BState>[]): BTreeTrace {
  const traceSteps = wrap(ops, steps, bNodeOf, bKeysOf, hasNode, (step) => ({ operations: step.op + 1, splits: step.state.splits }));
  const last = steps.at(-1)!.state;
  const empty = last.nodes.length === 1 && last.nodes[0].keys.length === 0;
  const ends = empty
    ? ' The tree ends empty.'
    : ` The tree ends as ${bTreeText(last)}, each node's keys followed by its children in brackets.`;
  return {
    id: 'b-tree',
    version: 1,
    input: { ops },
    initial: emptyBTree,
    steps: traceSteps,
    result: {
      summary:
        `${plural(ops.length, 'operation')} carried out in ${plural(steps.length, 'step')}.${ends} ${plural(last.splits, 'split')} in all.` +
        results(steps),
      stats: traceSteps.at(-1)!.counters,
    },
  };
}

/**
 * Each topic's adapter by id, for the shared structure page to use instead of the plain operation-by-operation
 * trace once it accepts one (src/structures/StructurePage.tsx is shared by several packs).
 */
export const balancedTraces = {
  'avl-tree': (ops: Op[], steps: Step<unknown>[]) => avlTrace(ops, steps as Step<AvlState>[]),
  'red-black-tree': (ops: Op[], steps: Step<unknown>[]) => redBlackTrace(ops, steps as Step<RbState>[]),
  'b-tree': (ops: Op[], steps: Step<unknown>[]) => bTreeTrace(ops, steps as Step<BState>[]),
} as const;
