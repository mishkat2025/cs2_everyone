// Bellman-Ford: shortest distances from one node, even with negative
// weights. It goes through every edge in a fixed order, n − 1 times over,
// then once more to check: if an edge can still lower a distance, a
// negative cycle can be reached and there is no shortest route.

import {
  type Arc,
  type EdgeMark,
  type Graph,
  type GraphView,
  type NodeFill,
  type NodeRing,
  type Rules,
  arcsOf,
  listWords,
  num,
  plus,
  reachableFrom,
} from './graph';

/** What the page accepts: negative weights only on one-way edges. */
export const bellmanFordRules: Rules = { kinds: 'either', weighted: true, minWeight: -99, refuseNegativeUndirected: true };

/** One row of the pass-by-pass table: the distances after that pass. */
export interface PassRow {
  label: string;
  dist: Record<string, number>;
  /** Nodes whose distance went down in this pass. */
  changed: string[];
}

/** What happened to each edge in the pass being shown. */
export type ArcState = 'waiting' | 'lowered' | 'kept' | 'blocked';

export interface BellmanFordStep {
  line: number;
  note: string;
  view: GraphView;
  dist: Record<string, number>;
  prev: Record<string, string | undefined>;
  /** 0 before the first pass, 1 to n − 1 for the passes, n for the checking pass. */
  pass: number;
  /** The position in the edge list being looked at, if any. */
  at?: number;
  arcStates: ArcState[];
  /** The table so far. During a pass its last row is filled in as the pass goes. */
  table: PassRow[];
  checked: number;
  lowered: number;
  /** Set once a negative cycle has been found. */
  cycle?: string[];
}

export interface BellmanFordTrace {
  steps: BellmanFordStep[];
  /** The order the edges are gone through. An edge that goes both ways is two arcs. */
  arcs: Arc[];
  dist: Record<string, number>;
  prev: Record<string, string | undefined>;
  /** The nodes of a negative cycle, in order, if one can be reached. */
  cycle?: string[];
  /** Nodes whose distance has no lowest value because a negative cycle leads to them. */
  unbounded: string[];
}

export const bellmanFordPseudocode = [
  'bellmanFord(graph, start):',
  '  set every distance to ∞, and the distance of start to 0',
  '  repeat n − 1 times:',
  '    for each edge u → v with weight w:',
  '      if distance[u] + w < distance[v]:',
  '        distance[v] ← distance[u] + w, and remember u as the way to v',
  '    if no distance changed in this pass: stop early',
  '  for each edge u → v with weight w:',
  '    if distance[u] + w < distance[v]: report a negative cycle',
  '  return the distances',
];

export function runBellmanFord(graph: Graph, start: string): BellmanFordTrace {
  const arcs = arcsOf(graph);
  const n = graph.nodes.length;
  const dist: Record<string, number> = {};
  const prev: Record<string, string | undefined> = {};
  const prevEdge: Record<string, number | undefined> = {};
  for (const node of graph.nodes) dist[node] = Infinity;
  dist[start] = 0;

  const steps: BellmanFordStep[] = [];
  const table: PassRow[] = [];
  let arcStates: ArcState[] = arcs.map(() => 'waiting');
  let pass = 0;
  let checked = 0;
  let lowered = 0;
  let finished = false;

  const snap = (
    line: number,
    note: string,
    show: { at?: number; changed?: boolean; cycle?: string[]; cycleEdges?: number[]; unbounded?: string[] } = {},
  ) => {
    const fill: Record<string, NodeFill> = {};
    const ring: Record<string, NodeRing> = {};
    const label: Record<string, string> = {};
    for (const node of graph.nodes) {
      label[node] = num(dist[node]);
      fill[node] = dist[node] === Infinity ? 'idle' : finished ? 'done' : 'wait';
    }
    const edge: EdgeMark[] = graph.edges.map(() => 'idle');
    for (const node of graph.nodes) {
      const id = prevEdge[node];
      if (id !== undefined) edge[id] = finished ? 'tree' : 'candidate';
    }
    let focus: GraphView['focus'];
    if (show.at !== undefined) {
      const arc = arcs[show.at];
      fill[arc.from] = 'current';
      ring[arc.to] = show.changed ? 'changed' : 'look';
      edge[arc.edge] = 'look';
      focus = { edge: arc.edge, from: arc.from };
    }
    if (show.unbounded) {
      for (const node of show.unbounded) {
        fill[node] = 'danger';
        label[node] = '−∞';
        // A node with no shortest distance has no shortest-path tree edge either.
        const id = prevEdge[node];
        if (id !== undefined) edge[id] = 'idle';
      }
      for (const id of show.cycleEdges ?? []) edge[id] = 'cycle';
    }
    steps.push({
      line,
      note,
      view: { fill, ring, label, edge, focus },
      dist: { ...dist },
      prev: { ...prev },
      pass,
      at: show.at,
      arcStates: [...arcStates],
      table: table.map((row) => ({ ...row, dist: { ...row.dist }, changed: [...row.changed] })),
      checked,
      lowered,
      cycle: show.cycle,
    });
  };

  const arcText = (arc: Arc) => `${arc.from}→${arc.to}`;

  table.push({ label: 'Start', dist: { ...dist }, changed: [start] });
  snap(1, `Every distance starts at ∞, meaning "no route found yet", and the start ${start} gets 0. The ${arcs.length} edges will always be gone through in the order of the list.`);

  for (pass = 1; pass < n; pass++) {
    arcStates = arcs.map(() => 'waiting');
    const row: PassRow = { label: `Pass ${pass}`, dist: { ...dist }, changed: [] };
    table.push(row);
    snap(
      2,
      pass === 1
        ? `Pass 1 of ${n - 1}. A shortest route never needs more than ${n - 1} edges with ${n} nodes, so ${n - 1} passes are always enough.`
        : `Pass ${pass} of ${n - 1}: go through all ${arcs.length} edges again, using the distances found so far.`,
    );

    for (let at = 0; at < arcs.length; at++) {
      const arc = arcs[at];
      const from = dist[arc.from];
      checked++;
      if (from === Infinity) {
        arcStates[at] = 'blocked';
        snap(4, `Edge ${arcText(arc)}: ${arc.from} has no distance yet (∞), so this edge cannot help in this pass.`, { at });
        continue;
      }
      const through = from + arc.weight;
      const sum = `${plus(from, arc.weight)} = ${num(through)}`;
      if (through < dist[arc.to]) {
        const old = dist[arc.to];
        dist[arc.to] = through;
        prev[arc.to] = arc.from;
        prevEdge[arc.to] = arc.edge;
        lowered++;
        arcStates[at] = 'lowered';
        if (!row.changed.includes(arc.to)) row.changed.push(arc.to);
        row.dist = { ...dist };
        snap(
          5,
          old === Infinity
            ? `Edge ${arcText(arc)}: ${sum}. ${arc.to} had no route yet, so it gets ${num(through)}.`
            : `Edge ${arcText(arc)}: ${sum}, less than the ${num(old)} ${arc.to} had. Lower it to ${num(through)}.`,
          { at, changed: true },
        );
      } else {
        arcStates[at] = 'kept';
        snap(4, `Edge ${arcText(arc)}: ${sum}, not less than the ${num(dist[arc.to])} ${arc.to} has. No change.`, { at });
      }
    }

    if (row.changed.length === 0) {
      finished = true;
      snap(
        6,
        `Nothing changed in pass ${pass}. The next pass would see exactly the same distances, so stop early. With nothing left to lower, no negative cycle can be reached from ${start} either: the distances are final.${unreachedText(graph, dist, start)}`,
      );
      return { steps, arcs, dist, prev, unbounded: [] };
    }
    snap(6, `Pass ${pass} is over. ${listWords(row.changed)} ${row.changed.length === 1 ? 'got a lower distance' : 'got lower distances'}, so carry on.`);
  }

  // The checking pass: after n − 1 passes, nothing should be able to go lower.
  pass = n;
  arcStates = arcs.map(() => 'waiting');
  snap(7, `${n - 1} passes are done, enough for any shortest route. Go through the edges once more only to check. If an edge can still lower a distance, some cycle has a negative total.`);
  for (let at = 0; at < arcs.length; at++) {
    const arc = arcs[at];
    const from = dist[arc.from];
    checked++;
    if (from === Infinity) {
      arcStates[at] = 'blocked';
      snap(8, `Check ${arcText(arc)}: ${arc.from} is still ∞, so this edge cannot lower anything.`, { at });
      continue;
    }
    const through = from + arc.weight;
    if (through < dist[arc.to]) {
      arcStates[at] = 'lowered';
      snap(8, `Check ${arcText(arc)}: ${plus(from, arc.weight)} = ${num(through)} is still less than ${num(dist[arc.to])}. After ${n - 1} passes that can only happen when a negative cycle can be reached.`, {
        at,
        changed: true,
      });
      finished = true;
      // The program stops here. The page goes on to say which distances the cycle spoils.
      // Every arc that could still lower a distance points at a node some negative
      // cycle reaches, and every negative cycle that can be reached has such an arc,
      // so the spoilt nodes are exactly those reachable from the ends of these arcs.
      const lowering = arcs.filter((other) => dist[other.from] < Infinity && dist[other.from] + other.weight < dist[other.to]);
      const spoilt = new Set<string>();
      for (const other of lowering) for (const node of reachableFrom(graph, other.to)) spoilt.add(node);
      const unbounded = graph.nodes.filter((node) => spoilt.has(node));
      const found = findCycle({ ...prev, [arc.to]: arc.from }, { ...prevEdge, [arc.to]: arc.edge }, [arc.to, ...graph.nodes]);
      if (!found) {
        // Not expected: the remembered links always hold the cycle. Say what is known rather than draw something wrong.
        snap(8, `A negative cycle can be reached from ${start}, so ${listWords(unbounded)} ${unbounded.length === 1 ? 'has' : 'have'} no shortest distance: call it −∞.`, {
          unbounded,
        });
        return { steps, arcs, dist, prev, unbounded };
      }
      const { cycle, edges: cycleEdges } = found;
      const total = cycleEdges.reduce((sum, id) => sum + graph.edges[id].weight, 0);
      // A second negative cycle elsewhere spoils more nodes. Find it the same way, so the picture can show it too.
      const others: string[][] = [];
      const allCycleEdges = [...cycleEdges];
      for (const other of lowering) {
        const covered = [cycle, ...others].some((loop) => loop.some((member) => reachableFrom(graph, member).has(other.to)));
        if (covered) continue;
        const more = findCycle({ ...prev, [other.to]: other.from }, { ...prevEdge, [other.to]: other.edge }, [other.to]);
        if (!more) continue;
        others.push(more.cycle);
        allCycleEdges.push(...more.edges);
      }
      const loopText = (loop: string[]) => [...loop, loop[0]].join(' → ');
      snap(
        8,
        `Following the remembered links back leads round the cycle ${loopText(cycle)}, whose weights add up to ${num(total)}. Each lap makes the distances smaller.${
          others.length === 0 ? '' : ` There ${others.length === 1 ? 'is also the negative cycle' : 'are also the negative cycles'} ${listWords(others.map(loopText))}.`
        } Every node a negative cycle can reach has no shortest distance, so ${listWords(unbounded)} ${unbounded.length === 1 ? 'gets' : 'get'} −∞.`,
        { cycle, cycleEdges: allCycleEdges, unbounded },
      );
      return { steps, arcs, dist, prev, cycle, unbounded };
    }
    arcStates[at] = 'kept';
    snap(8, `Check ${arcText(arc)}: ${plus(from, arc.weight)} = ${num(through)}, not less than ${num(dist[arc.to])}. Fine.`, { at });
  }

  finished = true;
  snap(9, `No edge can lower any distance, so no negative cycle can be reached from ${start} and the distances are final.${unreachedText(graph, dist, start)}`);
  return { steps, arcs, dist, prev, unbounded: [] };
}

/**
 * Finds a loop in the remembered links (each node points back to the node it
 * was reached from). Walking back from the node that could still be lowered
 * runs into the negative cycle. Returns the cycle in forward order and the
 * edge into each of its nodes.
 */
function findCycle(
  back: Record<string, string | undefined>,
  backEdge: Record<string, number | undefined>,
  from: string[],
): { cycle: string[]; edges: number[] } | undefined {
  for (const first of from) {
    const seen = new Set<string>();
    let node: string | undefined = first;
    while (node !== undefined && !seen.has(node)) {
      seen.add(node);
      node = back[node];
    }
    if (node === undefined) continue;
    // `node` is on a loop: walk round it once.
    const cycle = [node];
    const edges = [backEdge[node]!];
    for (let other = back[node]!; other !== node; other = back[other]!) {
      cycle.unshift(other);
      edges.push(backEdge[other]!);
    }
    return { cycle, edges };
  }
  return undefined;
}

function unreachedText(graph: Graph, dist: Record<string, number>, start: string): string {
  const missed = graph.nodes.filter((node) => dist[node] === Infinity);
  if (missed.length === 0) return ' The green edges form the shortest-path tree.';
  return ` The green edges form the shortest-path tree. ${listWords(missed)} cannot be reached from ${start}.`;
}
