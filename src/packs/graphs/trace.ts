// Wraps the graph pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each page's
// own `run` function stays the only place where its steps are made. The picture of a step is the step itself
// (the marks on the graph and the queues, tables and counts beside it), which is all the page reads to draw it.
// The sentences come from the steps' own notes. The few notes that point at the picture ("the green edges",
// "the number under each node") get the same fact written out in words, from the step's own data.

import type { Trace, TraceStep } from '../../engine/trace';
import type { BellmanFordStep, BellmanFordTrace as BellmanFordRun } from './bellmanFord';
import type { DijkstraStep, DijkstraTrace as DijkstraRun } from './dijkstra';
import type { FloydStep, FloydTrace as FloydRun } from './floydWarshall';
import { blankView, edgeName, listWords, num, type Graph } from './graph';
import type { KruskalStep, KruskalTrace as KruskalRun } from './kruskal';
import type { PrimStep, PrimTrace as PrimRun } from './prim';
import type { SccStep, SccTrace as SccRun } from './scc';
import type { TopoStep, TopoTrace as TopoRun } from './topoSort';

/** Every graph trace starts from the graph as typed, and the start node on pages that have one. */
export interface GraphInput {
  edges: string;
  start?: string;
}

/** The edges as the visitor would type them, for the trace's input. */
const typed = (graph: Graph) => graph.edges.map((edge) => edgeName(edge, graph.weighted)).join(', ');

/** Wraps a list of steps: one sentence per step from its (reworded) note, the event and the running totals. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S, i: number) => E,
  counters: (step: S, i: number) => Record<string, number>,
  words: (step: S) => string = (step) => step.note,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const what = words(step);
    return {
      index: i + 1,
      event: event(step, i),
      change: step,
      counters: counters(step, i),
      explain: { what },
      a11y: `Step ${i + 1} of ${total}: ${what}`,
    };
  });
}

/** "A→C, C→B": the remembered way into each node, the shortest-path tree once the distances are final. */
function treeWords(prev: Record<string, string | undefined>, nodes: string[]): string {
  const links = nodes.filter((node) => prev[node] !== undefined).map((node) => `${prev[node]}→${node}`);
  return links.length === 0 ? 'The shortest-path tree has no edges.' : `The shortest-path tree uses the edges ${listWords(links)}.`;
}

const GREEN_TREE = 'The green edges form the shortest-path tree.';

/** "B 5, C 2" for the nodes that have a distance; the others are listed as unreachable. */
function distanceWords(dist: Record<string, number>, nodes: string[], start: string): string {
  const reached = nodes.filter((node) => node !== start && dist[node] < Infinity);
  const missed = nodes.filter((node) => dist[node] === Infinity);
  const known = reached.length > 0 ? `Shortest distances from ${start}: ${reached.map((node) => `${node} ${num(dist[node])}`).join(', ')}.` : `Nothing can be reached from ${start}.`;
  return missed.length > 0 ? `${known} ${listWords(missed)} cannot be reached from ${start}.` : known;
}

// ---------------------------------------------------------------- Dijkstra

const dijkstraKind: Record<number, string> = { 1: 'start', 2: 'queue-start', 5: 'skip-old-entry', 6: 'finish', 8: 'keep', 9: 'lower', 3: 'done' };
export type DijkstraEvent = { type: string; line: number; node?: string; edge?: number };
export type DijkstraTrace = Trace<GraphInput, DijkstraStep, DijkstraEvent>;

export function dijkstraTrace(graph: Graph, start: string, run: DijkstraRun): DijkstraTrace {
  const steps = wrap(
    run.steps,
    (step) => ({ type: dijkstraKind[step.line] ?? 'step', line: step.line, node: step.taken?.node, edge: step.view.focus?.edge }),
    (step) => ({ edgesLookedAt: step.relaxed, distancesLowered: step.lowered, finished: step.finished.length }),
    (step) => step.note.replace(GREEN_TREE, treeWords(step.prev, graph.nodes)),
  );
  const dist: Record<string, number> = {};
  for (const node of graph.nodes) dist[node] = node === start ? 0 : Infinity;
  return {
    id: 'dijkstra',
    version: 1,
    input: { edges: typed(graph), start },
    initial: { line: -1, note: '', view: blankView(graph), dist, queue: [], finished: [], prev: {}, relaxed: 0, lowered: 0 },
    steps,
    result: {
      summary: `${distanceWords(run.dist, graph.nodes, start)} Nodes finished in the order ${run.order.join(', ')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Bellman-Ford

const bellmanKind: Record<number, string> = { 1: 'start', 2: 'pass', 4: 'keep', 5: 'lower', 6: 'pass-over', 7: 'check-pass', 8: 'check', 9: 'done' };
export type BellmanFordEvent = { type: string; line: number; pass: number; arc?: number };
export type BellmanFordTrace = Trace<GraphInput, BellmanFordStep, BellmanFordEvent>;

export function bellmanFordTrace(graph: Graph, start: string, run: BellmanFordRun): BellmanFordTrace {
  const steps = wrap(
    run.steps,
    (step) => {
      let type = bellmanKind[step.line] ?? 'step';
      if (step.at !== undefined && step.arcStates[step.at] === 'blocked') type = 'from-infinity';
      if (step.cycle) type = 'negative-cycle';
      return step.at === undefined ? { type, line: step.line, pass: step.pass } : { type, line: step.line, pass: step.pass, arc: step.at };
    },
    (step) => ({ edgesTried: step.checked, distancesLowered: step.lowered }),
    (step) => step.note.replace(GREEN_TREE, treeWords(step.prev, graph.nodes)),
  );
  const dist: Record<string, number> = {};
  for (const node of graph.nodes) dist[node] = node === start ? 0 : Infinity;
  const loop = run.cycle ? [...run.cycle, run.cycle[0]].join(' → ') : '';
  return {
    id: 'bellman-ford',
    version: 1,
    input: { edges: typed(graph), start },
    initial: { line: -1, note: '', view: blankView(graph), dist, prev: {}, pass: 0, arcStates: run.arcs.map(() => 'waiting'), table: [], checked: 0, lowered: 0 },
    steps,
    result: {
      summary:
        run.unbounded.length > 0
          ? `A negative cycle${loop ? `, ${loop},` : ''} can be reached from ${start}, so ${listWords(run.unbounded)} ${run.unbounded.length === 1 ? 'has' : 'have'} no shortest distance (−∞).`
          : `No negative cycle can be reached from ${start}. ${distanceWords(run.dist, graph.nodes, start)}`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Floyd-Warshall

const floydKind: Record<number, string> = { 1: 'fill', 2: 'round', 5: 'keep', 6: 'shorter', 7: 'done' };
export type FloydEvent = { type: string; line: number; k?: number; i?: number; j?: number };
export type FloydTrace = Trace<GraphInput, FloydStep, FloydEvent>;

export function floydTrace(graph: Graph, run: FloydRun): FloydTrace {
  const nodes = graph.nodes;
  const steps = wrap(
    run.steps,
    (step) => {
      const event: FloydEvent = { type: step.negative ? 'negative-cycle' : (floydKind[step.line] ?? 'step'), line: step.line };
      if (step.k !== undefined) event.k = step.k;
      if (step.i !== undefined) event.i = step.i;
      if (step.j !== undefined) event.j = step.j;
      return event;
    },
    (step) => ({ pairsChecked: step.compared, shorterRoutesWritten: step.improvements }),
  );
  const rows = nodes.map((from, i) => {
    const reach = nodes.map((to, j) => (i !== j && run.dist[i][j] < Infinity ? `${to} ${num(run.dist[i][j])}` : '')).filter(Boolean);
    return `from ${from}: ${reach.length > 0 ? reach.join(', ') : 'nothing'}`;
  });
  return {
    id: 'floyd-warshall',
    version: 1,
    input: { edges: typed(graph) },
    initial: { line: -1, note: '', view: blankView(graph), dist: nodes.map(() => nodes.map(() => Infinity)), changed: [], compared: 0, improvements: 0 },
    steps,
    result: {
      summary:
        run.negative.length > 0
          ? `There is a negative cycle: ${listWords(run.negative.map((i) => nodes[i]))} can get back to ${run.negative.length === 1 ? 'itself' : 'themselves'} for less than 0, so the distances that can use it have no lowest value.`
          : `No negative cycle. Shortest distances ${rows.join('; ')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Prim

/** "1 edge", "3 edges". */
const edgeCount = (count: number) => `${count} ${count === 1 ? 'edge' : 'edges'}`;

const primKind: Record<number, string> = { 1: 'start', 2: 'queue-start', 5: 'skip-loop', 6: 'add', 7: 'queue-edges', 3: 'done' };
export type PrimEvent = { type: string; line: number; treeEdges: number };
export type PrimTrace = Trace<GraphInput, PrimStep, PrimEvent>;

const UNDER_EACH = 'The number under each node outside the tree is its cheapest link to the tree.';

export function primTrace(graph: Graph, start: string, run: PrimRun): PrimTrace {
  const steps = wrap(
    run.steps,
    (step) => ({ type: primKind[step.line] ?? 'step', line: step.line, treeEdges: step.treeEdges.length }),
    (step) => ({ takenFromQueue: step.taken, treeEdges: step.treeEdges.length }),
    (step) => {
      if (!step.note.includes(UNDER_EACH)) return step.note;
      const links = graph.nodes.filter((node) => !step.inTree.includes(node) && step.view.label?.[node] !== undefined && step.view.label[node] !== '∞');
      return step.note.replace(UNDER_EACH, `Cheapest link to the tree so far: ${links.map((node) => `${node} ${step.view.label![node]}`).join(', ')}.`);
    },
  );
  const tree = run.treeEdges.map((id) => edgeName(graph.edges[id])).join(', ');
  const missed = graph.nodes.filter((node) => !run.inTree.includes(node));
  return {
    id: 'prim',
    version: 1,
    input: { edges: typed(graph), start },
    initial: { line: -1, note: '', view: blankView(graph), inTree: [], treeEdges: [], links: [], queue: [], total: 0, taken: 0 },
    steps,
    result: {
      summary:
        missed.length === 0
          ? `The minimum spanning tree has ${edgeCount(run.treeEdges.length)} (${tree || 'none'}) and weighs ${num(run.total)}.`
          : `${listWords(missed)} cannot be reached from ${start}, so the tree spans only ${listWords(run.inTree)}: ${edgeCount(run.treeEdges.length)}${tree ? ` (${tree})` : ''} weighing ${num(run.total)}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Kruskal

const kruskalKind: Record<number, string> = { 1: 'sort', 2: 'make-groups', 4: 'skip-loop', 5: 'take', 6: 'stop', 3: 'forest' };
export type KruskalEvent = { type: string; line: number; at?: number };
export type KruskalTrace = Trace<GraphInput, KruskalStep, KruskalEvent>;

export function kruskalTrace(graph: Graph, run: KruskalRun): KruskalTrace {
  const steps = wrap(
    run.steps,
    (step) => (step.at === undefined ? { type: kruskalKind[step.line] ?? 'step', line: step.line } : { type: kruskalKind[step.line] ?? 'step', line: step.line, at: step.at }),
    // As the page counts them: the edges of the sorted list that were taken or skipped so far.
    (step) => ({ edgesLookedAt: step.states.filter((state) => state === 'taken' || state === 'skipped').length, treeEdges: step.taken }),
  );
  const parent: Record<string, string> = {};
  for (const node of graph.nodes) parent[node] = node;
  const tree = run.treeEdges.map((id) => edgeName(graph.edges[id])).join(', ');
  return {
    id: 'kruskal',
    version: 1,
    input: { edges: typed(graph) },
    initial: { line: -1, note: '', view: blankView(graph), states: [], parent, groups: [], total: 0, taken: 0 },
    steps,
    result: {
      summary:
        run.parts === 1
          ? `The minimum spanning tree has ${edgeCount(run.treeEdges.length)} (${tree || 'none'}) and weighs ${num(run.total)}.`
          : `The graph is in ${run.parts} parts, so the result is a minimum spanning forest of ${edgeCount(run.treeEdges.length)}${tree ? ` (${tree})` : ''} weighing ${num(run.total)}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Topological sort

const topoKind: Record<number, string> = { 1: 'count', 2: 'queue-free', 5: 'place', 7: 'remove-arrow', 8: 'remove-arrow', 9: 'done' };
export type TopoEvent = { type: string; line: number };
export type TopoTrace = Trace<GraphInput, TopoStep, TopoEvent>;

export function topoTrace(graph: Graph, run: TopoRun): TopoTrace {
  const steps = wrap(
    run.steps,
    (step) => ({ type: step.cycle ? 'cycle' : (topoKind[step.line] ?? 'step'), line: step.line }),
    (step) => ({ placed: step.order.length, arrowsRemoved: step.removed.length }),
  );
  return {
    id: 'topological-sort',
    version: 1,
    input: { edges: typed(graph) },
    // The in-degrees are counted in the first step; the start shows the same numbers.
    initial: { line: -1, note: '', view: blankView(graph), indegree: { ...run.steps[0].indegree }, queue: [], order: [], removed: [] },
    steps,
    result: {
      summary: run.cycle
        ? `No order exists: the arrows ${[...run.cycle, run.cycle[0]].join(' → ')} go round a cycle. ${run.order.length} of ${graph.nodes.length} nodes were placed${run.order.length > 0 ? ` (${run.order.join(', ')})` : ''}.`
        : `A topological order of all ${graph.nodes.length} nodes: ${run.order.join(', ')}. Every arrow points from an earlier node to a later one.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Strongly connected components

const sccKind: Record<number, string> = { 2: 'start-search', 11: 'follow-arrow', 12: 'finish', 3: 'reverse', 6: 'pop', 17: 'follow-reversed-arrow', 4: 'done' };
export type SccEvent = { type: string; line: number; pass: 1 | 2 };
export type SccTrace = Trace<GraphInput, SccStep, SccEvent>;

export function sccTrace(graph: Graph, run: SccRun): SccTrace {
  const n = graph.nodes.length;
  // Arrows followed so far, in either search: one for every step on the "for each arrow" lines.
  let followed = 0;
  const arrows = run.steps.map((step) => (step.line === 11 || step.line === 17 ? ++followed : followed));
  const steps = wrap(
    run.steps,
    (step) => ({ type: sccKind[step.line] ?? 'step', line: step.line, pass: step.pass }),
    // "Finished in pass one" as the page counts it: the stack while pass one runs, then every node.
    (step, i) => ({ arrowsFollowed: arrows[i], finishedInPassOne: step.pass === 1 ? step.stack.length : n, components: step.groups.length }),
  );
  return {
    id: 'strongly-connected-components',
    version: 1,
    input: { edges: typed(graph) },
    initial: { line: -1, note: '', view: blankView(graph), pass: 1, stack: [], path: [], groups: [] },
    steps,
    result: {
      summary: `${run.groups.length} strongly connected ${run.groups.length === 1 ? 'component' : 'components'}: ${run.groups
        .map((group) => `{${[...group].sort().join(' ')}}`)
        .join(', ')}. Pass one finished the nodes in the order ${run.finishOrder.join(', ')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
