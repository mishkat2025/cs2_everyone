// Wraps the steps of breadth-first and depth-first search in the shared trace shape (engine/trace.ts).
// Nothing is recomputed: the traversal's own `run` function stays the only place where its steps are made,
// and the picture of a step is the step itself (the node worked on, the visited order, the queue or stack,
// the edge looked along and the edges used), which is all the page reads to draw it. The sentences come from
// the steps' own notes, followed by what the picture shows: the queue or stack and the nodes visited so far.

import type { Trace, TraceStep } from '../engine/trace';
import type { Graph, GraphStep, Traversal } from './traversals';

export type GraphEvent =
  | { type: 'start'; node: string }
  | { type: 'visit'; node: string }
  | { type: 'pop'; node: string }
  | { type: 'skip-copy'; node: string }
  | { type: 'add'; node: string; neighbour: string }
  | { type: 'skip-neighbour'; node: string; neighbour: string }
  | { type: 'finish' };

export type GraphTrace = Trace<{ graph: Graph; start: string }, GraphStep, GraphEvent>;

/** The picture before the first step, the same one the page draws before play. */
export const emptyGraphStep: GraphStep = { line: -1, note: '', order: [], frontier: [], tree: [] };

const list = (nodes: string[]) => nodes.join(', ');

/** What the queue or stack holds, in words: the queue front first, the stack top first. */
function frontierText(step: GraphStep, isQueue: boolean) {
  if (step.frontier.length === 0) return isQueue ? 'The queue is empty.' : 'The stack is empty.';
  return isQueue ? `Queue, front first: ${list(step.frontier)}.` : `Stack, top first: ${list([...step.frontier].reverse())}.`;
}

/** What happened in a step, read from its pseudocode line and how the queue or stack changed. */
function eventOf(step: GraphStep, before: GraphStep, isQueue: boolean, last: boolean): GraphEvent {
  const node = step.current ?? '';
  const neighbour = step.edge?.[1] ?? '';
  if (last) return { type: 'finish' };
  if (step.line === 1) return { type: 'start', node: step.frontier[0] };
  if (isQueue) {
    if (step.line === 3) return { type: 'visit', node };
    if (step.line === 6) return { type: 'add', node, neighbour };
    return { type: 'skip-neighbour', node, neighbour };
  }
  if (step.line === 3) return { type: 'pop', node };
  if (step.line === 4) return { type: 'skip-copy', node };
  if (step.line === 5) return { type: 'visit', node };
  // Line 7: the neighbour was pushed when the stack grew in this step.
  return step.frontier.length > before.frontier.length ? { type: 'add', node, neighbour } : { type: 'skip-neighbour', node, neighbour };
}

/**
 * The trace of one walk. `steps` are the ones the page plays, made by `traversal.run(graph, start)`.
 * Counters: nodes visited, edges looked along from the node being worked on, and nodes added to the queue
 * or pushed on the stack (the start included). All three only ever go up.
 */
export function graphTrace(traversal: Traversal, graph: Graph, start: string, steps: GraphStep[]): GraphTrace {
  const isQueue = traversal.frontier === 'queue';
  let edgesChecked = 0;
  let added = 0;
  const total = steps.length;
  const traceSteps: TraceStep<GraphStep, GraphEvent>[] = steps.map((step, i) => {
    const event = eventOf(step, steps[i - 1] ?? emptyGraphStep, isQueue, i === total - 1);
    if (event.type === 'add' || event.type === 'skip-neighbour') edgesChecked++;
    if (event.type === 'add' || event.type === 'start') added++;
    const counters: Record<string, number> = isQueue
      ? { visited: step.order.length, edgesChecked, queued: added }
      : { visited: step.order.length, edgesChecked, pushed: added };
    const seen = step.order.length === 0 ? 'Nothing visited yet.' : `Visited so far: ${list(step.order)}.`;
    const state = i === total - 1 ? '' : ` ${frontierText(step, isQueue)} ${seen}`;
    return {
      index: i + 1,
      event,
      change: step,
      counters,
      explain: { what: step.note },
      a11y: `Step ${i + 1} of ${total}: ${step.note}${state}`,
    };
  });

  const order = steps.at(-1)?.order ?? [];
  const missed = Object.keys(graph).filter((node) => !order.includes(node));
  let summary = `${traversal.name} from ${start} visits ${order.length} of ${Object.keys(graph).length} nodes in the order ${list(order)}.`;
  if (isQueue) {
    // How many edges the walk used to reach each node, read off the edges it used (each joins a node to the one that found it).
    const depth: Record<string, number> = { [start]: 0 };
    for (const [from, to] of steps.at(-1)?.tree ?? []) depth[to] = depth[from] + 1;
    summary += ` Fewest edges from ${start}: ${order.map((node) => `${node} ${depth[node]}`).join(', ')}.`;
  }
  if (missed.length > 0) summary += ` ${list(missed)} cannot be reached from ${start}, so ${missed.length === 1 ? 'it is' : 'they are'} never visited.`;

  return {
    id: traversal.id,
    version: 1,
    input: { graph, start },
    initial: emptyGraphStep,
    steps: traceSteps,
    result: { summary, stats: traceSteps.at(-1)?.counters ?? {} },
  };
}
