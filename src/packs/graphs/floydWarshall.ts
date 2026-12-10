// Floyd-Warshall: the shortest distance between every pair of nodes at once.
// A table holds the best distance found so far for each pair. Each node k
// in turn is allowed as a stop: for every pair i, j the table asks whether
// going i to k and then k to j beats what it has.

import { type EdgeMark, type Graph, type GraphView, type NodeFill, type Rules, edgeBetween, listWords, num, plus } from './graph';

/** What the page accepts: up to 7 nodes, so the table fits and the run stays short. */
export const floydRules: Rules = { kinds: 'either', weighted: true, minWeight: -99, refuseNegativeUndirected: true, maxNodes: 7 };

export interface FloydStep {
  line: number;
  note: string;
  view: GraphView;
  /** dist[i][j], by node position in graph.nodes. */
  dist: number[][];
  /** The stop being tried, and the pair being compared, by position. */
  k?: number;
  i?: number;
  j?: number;
  /** True when this comparison wrote a shorter distance. */
  improved?: boolean;
  /** Cells that got shorter earlier in this round. */
  changed: [number, number][];
  compared: number;
  improvements: number;
  /** Nodes that can get back to themselves for less than 0, by going round a negative cycle. */
  negative?: number[];
}

export interface FloydTrace {
  steps: FloydStep[];
  dist: number[][];
  /** next[i][j]: the first node after i on the best route to j, or -1. */
  next: number[][];
  negative: number[];
}

export const floydPseudocode = [
  'floydWarshall(graph):',
  '  dist[i][j] ← weight of the edge i → j, 0 when i = j, ∞ when there is no edge',
  '  for each node k:',
  '    for each node i:',
  '      for each node j:',
  '        if dist[i][k] + dist[k][j] < dist[i][j]:',
  '          dist[i][j] ← dist[i][k] + dist[k][j]',
  '  if some dist[i][i] < 0: there is a negative cycle',
];

/** The route from i to j read from the `next` table, or [] if there is none (or it loops). */
export function routeOf(next: number[][], i: number, j: number): number[] {
  if (i !== j && next[i][j] === -1) return [];
  const route = [i];
  let at = i;
  while (at !== j) {
    at = next[at][j];
    if (at === -1 || route.length > next.length) return [];
    route.push(at);
  }
  return route;
}

export function runFloydWarshall(graph: Graph): FloydTrace {
  const nodes = graph.nodes;
  const n = nodes.length;
  const index = new Map(nodes.map((node, i) => [node, i]));
  const dist = nodes.map((_, i) => nodes.map((__, j) => (i === j ? 0 : Infinity)));
  const next = nodes.map((_, i) => nodes.map((__, j) => (i === j ? i : -1)));
  for (const edge of graph.edges) {
    const a = index.get(edge.from)!;
    const b = index.get(edge.to)!;
    dist[a][b] = edge.weight;
    next[a][b] = b;
    if (!edge.directed) {
      dist[b][a] = edge.weight;
      next[b][a] = a;
    }
  }

  const steps: FloydStep[] = [];
  let changed: [number, number][] = [];
  let compared = 0;
  let improvements = 0;

  /** The edges along the current best route from a to b, drawn as a path through k. */
  const routeEdges = (a: number, b: number): number[] => {
    const route = routeOf(next, a, b);
    const ids: number[] = [];
    for (let r = 0; r + 1 < route.length; r++) {
      const edge = edgeBetween(graph, nodes[route[r]], nodes[route[r + 1]]);
      if (edge) ids.push(edge.id);
    }
    return ids;
  };

  const snap = (line: number, note: string, show: { k?: number; i?: number; j?: number; improved?: boolean; negative?: number[]; end?: boolean } = {}) => {
    const fill: Record<string, NodeFill> = {};
    for (const node of nodes) fill[node] = show.end ? 'done' : 'idle';
    const edge: EdgeMark[] = graph.edges.map(() => 'idle');
    if (show.k !== undefined) {
      if (show.i !== undefined && show.j !== undefined) {
        // The two halves of the route through k: before this step's update, so they show what is being added.
        for (const id of [...routeEdges(show.i, show.k), ...routeEdges(show.k, show.j)]) edge[id] = 'via';
        fill[nodes[show.i]] = 'current';
        fill[nodes[show.j]] = 'current';
      }
      fill[nodes[show.k]] = 'k';
    }
    for (const at of show.negative ?? []) fill[nodes[at]] = 'danger';
    steps.push({
      line,
      note,
      view: { fill, edge },
      dist: dist.map((row) => [...row]),
      k: show.k,
      i: show.i,
      j: show.j,
      improved: show.improved,
      changed: changed.map((cell) => [...cell] as [number, number]),
      compared,
      improvements,
      negative: show.negative,
    });
  };

  const edgeCount = dist.flat().filter((value, at) => value < Infinity && Math.floor(at / n) !== at % n).length;
  snap(
    1,
    `Fill the table with what the edges say: ${edgeCount} cells get an edge weight, the diagonal gets 0 (a node is 0 away from itself), and every other cell gets ∞ for "no route yet".`,
  );

  for (let k = 0; k < n; k++) {
    changed = [];
    const K = nodes[k];
    const into = nodes.map((_, i) => i).filter((i) => i !== k && dist[i][k] < Infinity);
    const outOf = nodes.map((_, j) => j).filter((j) => j !== k && dist[k][j] < Infinity);
    const pairs = into.reduce((count, i) => count + outOf.filter((j) => j !== i).length, 0);
    snap(
      2,
      into.length === 0 || outOf.length === 0
        ? `Round ${k + 1}: let routes pass through ${K}. But ${into.length === 0 ? `no route leads into ${K}` : `no route leads out of ${K}`} yet, so ${K} cannot help any pair this round.`
        : `Round ${k + 1}: let routes pass through ${K}. Column ${K} holds the routes into ${K} and row ${K} the routes out of it. Joining one to the other gives ${pairs} ${pairs === 1 ? 'pair' : 'pairs'} to check.`,
      { k },
    );
    const roundStep = steps.length - 1;
    const comparedBefore = compared;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        // Every pair is compared, exactly as the three loops do. Only the
        // comparisons that could matter become steps: the pair must have
        // a route into k and a route out of it, and k must not be one end.
        const left = dist[i][k];
        const right = dist[k][j];
        const via = left + right;
        const better = via < dist[i][j];
        const interesting = left < Infinity && right < Infinity && i !== k && j !== k && (i !== j || better);
        if (!interesting && !better) continue;
        compared++;
        const before = dist[i][j];
        const pair = `${nodes[i]} to ${nodes[j]}`;
        const sum = `${plus(left, right)} = ${num(via)}`;
        if (better) {
          dist[i][j] = via;
          next[i][j] = next[i][k];
          improvements++;
          changed.push([i, j]);
          snap(6, improvedNote(pair, K, sum, before, via, i === j, i === k || j === k), { k, i, j, improved: true });
        } else {
          snap(5, `${pair} through ${K}: ${sum}, not less than the ${num(before)} already there. Keep ${num(before)}.`, { k, i, j });
        }
      }
    }
    // A negative cycle through k also shrinks cells the count above leaves out (a node
    // back to itself, or row k and column k). Say so, so the count matches the steps.
    const extra = compared - comparedBefore - pairs;
    if (extra > 0) {
      steps[roundStep].note += ` A negative cycle through ${K} also lets ${extra} more ${extra === 1 ? 'cell' : 'cells'} shrink this round.`;
    }
  }

  changed = [];
  const negative = nodes.map((_, i) => i).filter((i) => dist[i][i] < 0);
  if (negative.length > 0) {
    snap(
      7,
      `Some cells on the diagonal are below 0: ${listWords(negative.map((i) => `${nodes[i]} can get back to itself for ${num(dist[i][i])}`))}. That means a negative cycle, and every distance that can use it has no lowest value.`,
      { negative },
    );
  } else {
    snap(
      7,
      `Every node has had its turn as a stop, and no cell on the diagonal is below 0. Each cell now holds the shortest distance from its row's node to its column's node.`,
      { end: true },
    );
  }

  return { steps, dist, next, negative };
}

function improvedNote(pair: string, k: string, sum: string, before: number, via: number, loop: boolean, endsAtK: boolean): string {
  if (endsAtK) return `${pair} through ${k}: ${sum}, less than ${num(before)}, because ${k} can already get back to itself for less than 0. Write ${num(via)}.`;
  if (loop) return `${pair} through ${k}: ${sum}. A route from a node back to itself that costs less than 0 is a negative cycle. Write ${num(via)}.`;
  if (before === Infinity) return `${pair} through ${k}: ${sum}. There was no route yet (∞), so write ${num(via)}.`;
  return `${pair} through ${k}: ${sum}, less than the ${num(before)} there. Write ${num(via)}.`;
}
