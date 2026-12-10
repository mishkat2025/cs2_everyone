// Prim's algorithm: grow a minimum spanning tree from one node, always by
// the cheapest edge that leaves the tree. The edges leaving the tree wait
// in a priority queue. An edge whose far end has joined the tree since it
// was queued is left there and skipped when it comes out.

import { type EdgeMark, type Graph, type GraphView, type NodeFill, type NodeRing, type Rules, listWords, num, outgoing } from './graph';

/** What the spanning-tree pages accept: edges that go both ways, any weight. */
export const spanningRules: Rules = { kinds: 'undirected', weighted: true, minWeight: -99 };

export interface PrimEntry {
  weight: number;
  /** The end already in the tree when the edge was queued. */
  from: string;
  to: string;
  edge: number;
  /** Both ends are in the tree now: taking it would close a loop. */
  stale: boolean;
}

export interface PrimStep {
  line: number;
  note: string;
  view: GraphView;
  /** Nodes in the tree, in the order they joined. */
  inTree: string[];
  treeEdges: number[];
  /** The tree's edges in the order they were added, each written from the end that was already in the tree. */
  links: { from: string; to: string; weight: number }[];
  /** The priority queue, cheapest first. */
  queue: PrimEntry[];
  total: number;
  /** Edges taken out of the queue so far. */
  taken: number;
}

export interface PrimTrace {
  steps: PrimStep[];
  treeEdges: number[];
  total: number;
  inTree: string[];
}

export const primPseudocode = [
  'prim(graph, start):',
  '  add start to the tree',
  '  put every edge of start in the priority queue',
  '  while the tree is missing a node and the queue is not empty:',
  '    take the cheapest edge u–v out of the queue (u is in the tree)',
  '    if v is already in the tree: skip it, it would close a loop',
  '    add v and the edge u–v to the tree',
  '    put every edge v–x with x outside the tree in the queue',
];

const letters = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Cheapest first; on a tie, by the letters of the two ends, as the programs compare (weight, u, v). */
const byWeight = (a: { weight: number; from: string; to: string }, b: { weight: number; from: string; to: string }) =>
  a.weight - b.weight || letters(a.from, b.from) || letters(a.to, b.to);

export function runPrim(graph: Graph, start: string): PrimTrace {
  const out = outgoing(graph);
  const n = graph.nodes.length;
  const inTree = new Set<string>();
  const order: string[] = [];
  const treeEdges: number[] = [];
  const links: { from: string; to: string; weight: number }[] = [];
  const queue: Omit<PrimEntry, 'stale'>[] = [];
  const steps: PrimStep[] = [];
  let total = 0;
  let taken = 0;

  const snap = (line: number, note: string, show: { current?: string; look?: number; reject?: number; ends?: string[] } = {}) => {
    const fill: Record<string, NodeFill> = {};
    const ring: Record<string, NodeRing> = {};
    const label: Record<string, string> = {};
    const edge: EdgeMark[] = graph.edges.map(() => 'idle');
    // The cheapest queued link from the tree to each node outside it.
    const best: Record<string, number> = {};
    for (const entry of queue) {
      if (inTree.has(entry.to)) {
        if (!treeEdges.includes(entry.edge)) edge[entry.edge] = 'faded';
        continue;
      }
      edge[entry.edge] = 'candidate';
      best[entry.to] = Math.min(best[entry.to] ?? Infinity, entry.weight);
    }
    for (const id of treeEdges) edge[id] = 'tree';
    for (const node of graph.nodes) {
      fill[node] = inTree.has(node) ? 'done' : best[node] !== undefined ? 'wait' : 'idle';
      if (!inTree.has(node)) label[node] = best[node] !== undefined ? num(best[node]) : '∞';
    }
    if (show.current) fill[show.current] = 'current';
    if (show.look !== undefined) edge[show.look] = 'look';
    if (show.reject !== undefined) edge[show.reject] = 'reject';
    for (const node of show.ends ?? []) ring[node] = 'look';
    steps.push({
      line,
      note,
      view: { fill, ring, label, edge },
      inTree: [...order],
      treeEdges: [...treeEdges],
      links: [...links],
      queue: [...queue].sort(byWeight).map((entry) => ({ ...entry, stale: inTree.has(entry.to) })),
      total,
      taken,
    });
  };

  /** Queues every edge from `node` to a node outside the tree, and says which. */
  const queueEdgesOf = (node: string): string[] => {
    const added: string[] = [];
    for (const arc of out[node]) {
      if (inTree.has(arc.to)) continue;
      queue.push({ weight: arc.weight, from: node, to: arc.to, edge: arc.edge });
      added.push(`${node}–${arc.to} ${num(arc.weight)}`);
    }
    return added;
  };

  inTree.add(start);
  order.push(start);
  snap(1, `Start the tree at ${start}. It will grow one edge at a time, always by the cheapest edge with exactly one end in the tree.`, { current: start });
  const first = queueEdgesOf(start);
  snap(
    2,
    first.length > 0
      ? `Put ${start}'s edges in the priority queue: ${first.join(', ')}. The number under each node outside the tree is its cheapest link to the tree.`
      : `${start} has no edges, so the queue stays empty.`,
    { current: start },
  );

  while (order.length < n && queue.length > 0) {
    queue.sort(byWeight);
    const entry = queue.shift()!;
    taken++;
    const name = `${entry.from}–${entry.to} ${num(entry.weight)}`;
    if (inTree.has(entry.to)) {
      snap(5, `Take ${name}, the cheapest edge in the queue. But ${entry.to} joined the tree after this edge was queued, so it would close a loop. Skip it.`, {
        reject: entry.edge,
        ends: [entry.from, entry.to],
      });
      continue;
    }
    inTree.add(entry.to);
    order.push(entry.to);
    treeEdges.push(entry.edge);
    links.push({ from: entry.from, to: entry.to, weight: entry.weight });
    total += entry.weight;
    snap(
      6,
      `Take ${name}, the cheapest edge leaving the tree. Add ${entry.to} and the edge: the tree now has ${treeEdges.length} ${treeEdges.length === 1 ? 'edge' : 'edges'} weighing ${num(total)} in all.`,
      { current: entry.to, look: entry.edge },
    );
    if (order.length === n) break;
    const added = queueEdgesOf(entry.to);
    snap(
      7,
      added.length > 0
        ? `Put ${entry.to}'s edges to nodes outside the tree in the queue: ${added.join(', ')}.`
        : `${entry.to} has no edges to nodes outside the tree, so nothing new joins the queue.`,
      { current: entry.to },
    );
  }

  const missed = graph.nodes.filter((node) => !inTree.has(node));
  snap(
    3,
    missed.length === 0
      ? `Every node is in the tree, so stop. The minimum spanning tree has ${treeEdges.length} edges, one fewer than the ${n} nodes, and weighs ${num(total)}. No other tree joining all the nodes weighs less.`
      : `The queue is empty, but ${listWords(missed)} ${missed.length === 1 ? 'is' : 'are'} not in the tree: no edge leads there from ${start}'s part of the graph. The tree spans only that part and weighs ${num(total)}.`,
  );

  return { steps, treeEdges, total, inTree: order };
}
