// Dijkstra's algorithm: the shortest distance from one node to every other,
// when no edge has a negative weight. A priority queue always hands back the
// closest node not yet finished. Old entries are left in the queue and
// skipped when they come out, as most real programs do.

import { type EdgeMark, type Graph, type GraphView, type NodeFill, type NodeRing, type Rules, listWords, num, outgoing, plus } from './graph';

/** What the page accepts: edges either way, weights of 0 or more. */
export const dijkstraRules: Rules = {
  kinds: 'either',
  weighted: true,
  minWeight: 0,
  belowMin: "Dijkstra's algorithm needs weights of 0 or more: a negative edge could make a finished distance wrong. Use Bellman-Ford for negative weights.",
};

export interface QueueEntry {
  dist: number;
  node: string;
  /** Out of date: the node has since been given a shorter distance, or is already finished. */
  stale: boolean;
}

export interface DijkstraStep {
  line: number;
  note: string;
  view: GraphView;
  dist: Record<string, number>;
  /** The priority queue, smallest entry first. */
  queue: QueueEntry[];
  /** The entry taken out of the queue in this step. */
  taken?: QueueEntry;
  /** Finished nodes, in the order they were finished. */
  finished: string[];
  /** The best way into each node found so far. */
  prev: Record<string, string | undefined>;
  /** Edges looked at so far, and how many of them lowered a distance. */
  relaxed: number;
  lowered: number;
}

export interface DijkstraTrace {
  steps: DijkstraStep[];
  dist: Record<string, number>;
  /** The node before each node on its shortest route, if it was reached. */
  prev: Record<string, string | undefined>;
  order: string[];
}

export const dijkstraPseudocode = [
  'dijkstra(graph, start):',
  '  set every distance to ∞, and the distance of start to 0',
  '  put (0, start) in the priority queue',
  '  while the queue is not empty:',
  '    (d, u) ← take the entry with the smallest distance',
  '    if u is already finished: skip this old entry',
  '    mark u as finished',
  '    for each edge u → v with weight w:',
  '      if d + w < distance[v]:',
  '        distance[v] ← d + w, and remember u as the way to v',
  '        put (distance[v], v) in the queue',
];

/** Smallest distance first; on a tie, the earlier letter. */
const byDistance = (a: { dist: number; node: string }, b: { dist: number; node: string }) =>
  a.dist - b.dist || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0);

/** The route to a node, found by following the remembered links back to the start. */
export function routeTo(prev: Record<string, string | undefined>, start: string, node: string): string[] {
  const route = [node];
  while (route[0] !== start) {
    const before = prev[route[0]];
    if (before === undefined || route.length > 26) return [];
    route.unshift(before);
  }
  return route;
}

export function runDijkstra(graph: Graph, start: string): DijkstraTrace {
  const out = outgoing(graph);
  const dist: Record<string, number> = {};
  const prev: Record<string, string | undefined> = {};
  const prevEdge: Record<string, number | undefined> = {};
  for (const node of graph.nodes) dist[node] = Infinity;
  dist[start] = 0;
  const done = new Set<string>();
  const order: string[] = [];
  const queue: { dist: number; node: string }[] = [{ dist: 0, node: start }];
  const steps: DijkstraStep[] = [];
  let relaxed = 0;
  let lowered = 0;

  const isStale = (entry: { dist: number; node: string }) => done.has(entry.node) || entry.dist > dist[entry.node];

  const snap = (
    line: number,
    note: string,
    show: { current?: string; look?: string; changed?: boolean; focus?: { edge: number; from: string }; taken?: QueueEntry } = {},
  ) => {
    const fill: Record<string, NodeFill> = {};
    const ring: Record<string, NodeRing> = {};
    const label: Record<string, string> = {};
    for (const node of graph.nodes) {
      label[node] = num(dist[node]);
      fill[node] = done.has(node) ? 'done' : dist[node] < Infinity ? 'wait' : 'idle';
    }
    if (show.current) fill[show.current] = 'current';
    if (show.look) ring[show.look] = show.changed ? 'changed' : 'look';
    // The remembered way into each node: green once the node is finished, blue while it may still change.
    const edge: EdgeMark[] = graph.edges.map(() => 'idle');
    for (const node of graph.nodes) {
      const id = prevEdge[node];
      if (id !== undefined) edge[id] = done.has(node) ? 'tree' : 'candidate';
    }
    if (show.focus) edge[show.focus.edge] = 'look';
    steps.push({
      line,
      note,
      view: { fill, ring, label, edge, focus: show.focus },
      dist: { ...dist },
      queue: [...queue].sort(byDistance).map((entry) => ({ ...entry, stale: isStale(entry) })),
      taken: show.taken,
      finished: [...order],
      prev: { ...prev },
      relaxed,
      lowered,
    });
  };

  snap(1, `Every distance starts at ∞, which means "no route found yet". The start ${start} is 0 away from itself.`);
  snap(2, `Put (0, ${start}) in the priority queue. The queue always gives back the entry with the smallest distance first.`);

  while (queue.length > 0) {
    queue.sort(byDistance);
    const { dist: d, node: u } = queue.shift()!;
    if (done.has(u)) {
      snap(5, `Take (${num(d)}, ${u}) from the queue. ${u} is already finished at ${num(dist[u])}, so this entry is out of date. Skip it.`, {
        taken: { dist: d, node: u, stale: true },
      });
      continue;
    }
    done.add(u);
    order.push(u);
    snap(
      6,
      order.length === 1
        ? `Take (${num(d)}, ${u}), the only entry. ${u} is finished: its distance ${num(d)} is final.`
        : `Take (${num(d)}, ${u}), the smallest entry. Every node still waiting is already ${num(d)} or more away, so no route through them can reach ${u} for less. ${u} is finished at ${num(d)}.`,
      { current: u, taken: { dist: d, node: u, stale: false } },
    );

    for (const arc of out[u]) {
      const v = arc.to;
      const through = d + arc.weight;
      const focus = { edge: arc.edge, from: u };
      relaxed++;
      const sum = `${plus(d, arc.weight)} = ${num(through)}`;
      if (through < dist[v]) {
        const old = dist[v];
        dist[v] = through;
        prev[v] = u;
        prevEdge[v] = arc.edge;
        lowered++;
        queue.push({ dist: through, node: v });
        snap(
          9,
          old === Infinity
            ? `Edge ${u}→${v}: going through ${u} reaches ${v} for ${sum}. ${v} had no route yet, so it gets ${num(through)} and (${num(through)}, ${v}) joins the queue.`
            : `Edge ${u}→${v}: going through ${u} costs ${sum}, less than the ${num(old)} ${v} had. Lower it to ${num(through)} and add (${num(through)}, ${v}) to the queue.`,
          { current: u, look: v, changed: true, focus },
        );
      } else {
        snap(
          8,
          done.has(v)
            ? `Edge ${u}→${v}: ${v} is already finished at ${num(dist[v])}. ${sum} is not shorter, so nothing changes.`
            : `Edge ${u}→${v}: going through ${u} costs ${sum}, which is not less than the ${num(dist[v])} ${v} already has. Keep ${num(dist[v])}.`,
          { current: u, look: v, focus },
        );
      }
    }
  }

  const missed = graph.nodes.filter((node) => dist[node] === Infinity);
  const reached = graph.nodes.filter((node) => node !== start && dist[node] < Infinity);
  snap(
    3,
    `The queue is empty, so the search is finished. ${
      reached.length > 0 ? `Shortest distances from ${start}: ${reached.map((node) => `${node} ${num(dist[node])}`).join(', ')}.` : `Nothing can be reached from ${start}.`
    } The green edges form the shortest-path tree.${
      missed.length > 0 ? ` ${listWords(missed)} cannot be reached from ${start}, so ${missed.length === 1 ? 'it stays' : 'they stay'} at ∞.` : ''
    }`,
  );

  return { steps, dist, prev, order };
}
