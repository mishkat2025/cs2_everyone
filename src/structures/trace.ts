// Wraps a data structure's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// the structure's own `run` stays the only place where its steps are made.
//
// Two structures get one extra sentence per step in the text version, read straight off the pictures the steps
// already hold (docs/spec/SESSIONS.md, S7):
// - linked list: which links changed at this step, old and new, compared with the picture one step before;
// - binary search tree: the comparison path so far of the current insert or search.

import type { Trace, TraceStep } from '../engine/trace';
import { opText, type Op, type Step, type Structure } from './types';

export type OpEvent = { type: 'operation'; operation: string; line: number; failed: boolean };

/** The picture is whatever the structure draws. Before the first step there is none: the page draws the empty structure. */
export type StructureTrace = Trace<{ ops: Op[] }, unknown, OpEvent>;

/** The parts of a linked list's or a tree's picture this file reads. Each structure file owns the full shape. */
interface MarkedNode {
  id: number;
  value: number;
  state: string;
}
interface ListPicture {
  nodes: MarkedNode[];
}
interface TreePicture {
  nodes: (MarkedNode & { left?: number; right?: number })[];
  root?: number;
}

/**
 * The links of a linked list's picture, as "head" or a node id, each to a node id or null. The nodes are drawn
 * in link order, head first; a node marked 'removed' has just been unlinked and is no longer followed.
 */
function listLinks(picture: ListPicture | undefined) {
  const live = (picture?.nodes ?? []).filter((node) => node.state !== 'removed');
  const links = new Map<'head' | number, number | null>();
  links.set('head', live[0]?.id ?? null);
  live.forEach((node, i) => links.set(node.id, live[i + 1]?.id ?? null));
  const values = new Map((picture?.nodes ?? []).map((node) => [node.id, node.value]));
  const places = new Map(live.map((node, i) => [node.id, i + 1]));
  return { links, values, places };
}

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st. */
const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));

/**
 * "Links changed: head from 12 to 5; 5.next set to 12." or '' when no link changed at this step.
 * A node is named by its value. When two nodes hold the same value, the name also says which one: its place in
 * the list as it stood before this step ("5 (2nd node)"), or "5 (new node)" for the node this step added.
 */
function linkChanges(before: ListPicture | undefined, after: ListPicture): string {
  const old = listLinks(before);
  const now = listLinks(after);
  const allValues = new Map([...old.values, ...now.values]);
  const counts = new Map<number, number>();
  // Nodes still in the list before this step, and every node of this step's picture.
  for (const [id, value] of allValues) if (old.places.has(id) || now.values.has(id)) counts.set(value, (counts.get(value) ?? 0) + 1);
  const name = (id: number | null) => {
    if (id === null) return 'null';
    const value = allValues.get(id)!;
    if (counts.get(value)! < 2) return String(value);
    const place = old.places.get(id);
    if (place === undefined) return `${value} (new node)`;
    return `${value} (${ordinal(place)} node)`;
  };
  const parts: string[] = [];
  for (const [from, to] of now.links) {
    const label = from === 'head' ? 'head' : `${name(from)}.next`;
    if (!old.links.has(from)) parts.push(`${label} set to ${name(to)}`);
    else if (old.links.get(from) !== to) parts.push(`${label} from ${name(old.links.get(from)!)} to ${name(to)}`);
  }
  return parts.length ? ` Links changed: ${parts.join('; ')}.` : '';
}

/**
 * The comparison path of the current insert or search so far: the nodes its steps have marked as looked at
 * ('active') or found, in order. An in-order walk is not a comparison path, so it gets none.
 */
function comparisonPath(steps: Step<unknown>[], upTo: number, operation: Op): string {
  if (operation.name !== 'insert' && operation.name !== 'search') return '';
  const path: number[] = [];
  for (let i = upTo; i >= 0 && steps[i].op === steps[upTo].op; i--) {
    const picture = steps[i].state as TreePicture;
    const looked = picture.nodes.filter((node) => node.state === 'active' || node.state === 'found');
    for (const node of looked) path.unshift(node.value);
  }
  return path.length ? ` Comparison path so far: ${path.join(', ')}.` : '';
}

export function structureTrace(structure: Structure, ops: Op[], steps: Step<unknown>[]): StructureTrace {
  let failures = 0;
  const traceSteps = steps.map((step, i): TraceStep<unknown, OpEvent> => {
    if (step.error) failures++;
    const operation = opText(ops[step.op]);
    // A result such as "search 60: found" already starts with the operation, which the sentence has said.
    const result = step.result?.startsWith(operation + ': ') ? step.result.slice(operation.length + 2) : step.result;
    const extra =
      structure.id === 'linked-list'
        ? linkChanges(steps[i - 1]?.state as ListPicture | undefined, step.state as ListPicture)
        : structure.id === 'binary-search-tree'
          ? comparisonPath(steps, i, ops[step.op])
          : '';
    return {
      index: i + 1,
      event: { type: 'operation', operation, line: step.line, failed: !!step.error },
      change: step.state,
      // An operation counts once its first step has been shown.
      counters: { operations: step.op + 1, failures },
      explain: { what: step.note },
      a11y: `${operation}: ${step.note}` + extra + (result ? ` Result: ${result}.` : ''),
      phase: operation,
    };
  });
  const last = traceSteps[traceSteps.length - 1];
  // What the operations gave back, the newest result of each, as the page's "Results so far" panel lists them.
  const latest = new Map<number, string>();
  for (const step of steps) if (step.result) latest.set(step.op, step.result);
  const results = [...latest.values()];
  return {
    id: structure.id,
    version: 1,
    input: { ops },
    initial: undefined,
    steps: traceSteps,
    result: {
      summary:
        `${ops.length} ${ops.length === 1 ? 'operation' : 'operations'} carried out in ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}.` +
        (results.length ? ` Results: ${results.join('; ')}.` : ''),
      stats: { operations: last?.counters.operations ?? 0, failures },
    },
  };
}
