// Topological sort with Kahn's algorithm: put the nodes of a directed graph
// in an order where every arrow points forward. A node can go next once
// nothing still waiting points at it, so the algorithm counts the arrows
// coming into each node (its in-degree) and keeps the nodes at zero in a
// queue. If the queue empties early, the rest of the nodes lie on or behind
// a cycle and no order exists.

import { type EdgeMark, type Graph, type GraphView, type NodeFill, type NodeRing, type Rules, incoming, listWords, outgoing } from './graph';

/** What the ordering pages accept: arrows only, no weights. */
export const directedRules: Rules = { kinds: 'directed', weighted: false, minWeight: 0 };

export interface TopoStep {
  line: number;
  note: string;
  view: GraphView;
  indegree: Record<string, number>;
  /** The queue, front first. */
  queue: string[];
  /** The order so far. */
  order: string[];
  /** Arrows already removed, by edge id. */
  removed: number[];
  /** Set at the end when no order exists: the nodes left over, and one cycle among them. */
  stuck?: string[];
  cycle?: string[];
}

export interface TopoTrace {
  steps: TopoStep[];
  order: string[];
  /** A cycle that stops any order from existing, in arrow order, if there is one. */
  cycle?: string[];
}

export const topoPseudocode = [
  'topologicalSort(graph):',
  '  count the arrows into each node: its in-degree',
  '  put every node with in-degree 0 in a queue',
  '  while the queue is not empty:',
  '    u ← take the node at the front of the queue',
  '    add u to the order',
  '    for each arrow u → v:',
  '      remove the arrow: the in-degree of v goes down by 1',
  '      if the in-degree of v is now 0: add v to the back of the queue',
  '  if the order is missing a node: the graph has a cycle',
];

export function runTopoSort(graph: Graph): TopoTrace {
  const out = outgoing(graph);
  const into = incoming(graph);
  const indegree: Record<string, number> = {};
  for (const node of graph.nodes) indegree[node] = into[node].length;
  const queue: string[] = [];
  const order: string[] = [];
  const removed: number[] = [];
  const steps: TopoStep[] = [];

  const snap = (
    line: number,
    note: string,
    show: { current?: string; look?: string; edge?: number; counted?: boolean; stuck?: string[]; cycle?: string[]; cycleEdges?: number[] } = {},
  ) => {
    const fill: Record<string, NodeFill> = {};
    const ring: Record<string, NodeRing> = {};
    const label: Record<string, string> = {};
    for (const node of graph.nodes) {
      const at = order.indexOf(node);
      fill[node] = at >= 0 ? 'done' : queue.includes(node) ? 'wait' : 'idle';
      if (at >= 0) label[node] = `#${at + 1}`;
      else if (show.counted !== false) label[node] = `in ${indegree[node]}`;
    }
    const edge: EdgeMark[] = graph.edges.map(() => 'idle');
    for (const id of removed) edge[id] = 'faded';
    if (show.current) fill[show.current] = 'current';
    if (show.look) ring[show.look] = 'changed';
    if (show.edge !== undefined) edge[show.edge] = 'look';
    for (const node of show.stuck ?? []) fill[node] = 'danger';
    for (const id of show.cycleEdges ?? []) edge[id] = 'cycle';
    steps.push({
      line,
      note,
      view: { fill, ring, label, edge },
      indegree: { ...indegree },
      queue: [...queue],
      order: [...order],
      removed: [...removed],
      stuck: show.stuck,
      cycle: show.cycle,
    });
  };

  snap(
    1,
    `Count the arrows coming into each node: ${graph.nodes.map((node) => `${node} ${indegree[node]}`).join(', ')}. A node can only be placed once everything pointing at it has been placed.`,
  );

  for (const node of graph.nodes) if (indegree[node] === 0) queue.push(node);
  snap(
    2,
    queue.length === 0
      ? 'Every node has an arrow coming in, so no node can go first. The queue stays empty.'
      : `${listWords(queue)} ${queue.length === 1 ? 'has' : 'have'} no arrows coming in, so nothing has to come before ${queue.length === 1 ? 'it' : 'them'}. Put ${queue.length === 1 ? 'it' : 'them'} in the queue.`,
  );

  while (queue.length > 0) {
    const u = queue.shift()!;
    order.push(u);
    snap(5, `Take ${u} from the front of the queue and put it next in the order, at place ${order.length}.`, { current: u });
    for (const arc of out[u]) {
      const v = arc.to;
      indegree[v]--;
      removed.push(arc.edge);
      if (indegree[v] === 0) {
        queue.push(v);
        snap(8, `Remove the arrow ${u} → ${v}. ${v} has no arrows left coming in: everything before it is placed. Add ${v} to the back of the queue.`, {
          current: u,
          look: v,
          edge: arc.edge,
        });
      } else {
        snap(7, `Remove the arrow ${u} → ${v}. ${v} still has ${indegree[v]} ${indegree[v] === 1 ? 'arrow' : 'arrows'} coming in, so it has to wait.`, {
          current: u,
          look: v,
          edge: arc.edge,
        });
      }
    }
  }

  if (order.length === graph.nodes.length) {
    snap(9, `The queue is empty and all ${order.length} nodes are placed: ${order.join(' ')}. Every arrow points from a node earlier in this order to one later.`);
    return { steps, order };
  }

  // Every node left still has an arrow coming in from another node left. Walking
  // backwards along those arrows must come round to a node already seen: a cycle.
  const stuck = graph.nodes.filter((node) => !order.includes(node));
  const walk = [stuck[0]];
  const walkEdges: number[] = [];
  while (true) {
    const back = into[walk[walk.length - 1]].find((arc) => stuck.includes(arc.from))!;
    const seen = walk.indexOf(back.from);
    walkEdges.push(back.edge);
    if (seen >= 0) {
      const cycle = walk.slice(seen).reverse();
      const cycleEdges = walkEdges.slice(seen);
      snap(
        9,
        `The queue is empty, but ${listWords(stuck)} ${stuck.length === 1 ? 'is' : 'are'} not placed: each still has an arrow coming in. The arrows ${[...cycle, cycle[0]].join(' → ')} go round in a cycle, so none of those nodes can come first. No order exists.`,
        { stuck, cycle, cycleEdges },
      );
      return { steps, order, cycle };
    }
    walk.push(back.from);
  }
}
