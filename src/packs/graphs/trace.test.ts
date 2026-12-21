// Trace adapters of the graph pack: each trace says the same as the topic's own steps (the shared contract),
// its result is the generator's own answer, its counters never go down, and the answer itself is checked
// against independent reference code written here (Bellman-Ford, Floyd-Warshall, Kruskal with its own
// union-find, a brute-force minimum spanning tree, a depth-first cycle check and Tarjan's algorithm), never
// against the pack's own helpers. Only the edge-list parser is shared: it is the input, not the answer.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { PRESETS as BELLMAN_PRESETS } from './BellmanFordPage';
import { bellmanFordRules, runBellmanFord } from './bellmanFord';
import { PRESETS as DIJKSTRA_PRESETS } from './DijkstraPage';
import { dijkstraRules, runDijkstra } from './dijkstra';
import { PRESETS as FLOYD_PRESETS } from './FloydWarshallPage';
import { floydRules, runFloydWarshall } from './floydWarshall';
import { num, parseGraph, type Graph, type Rules } from './graph';
import { topics } from './index';
import { runKruskal } from './kruskal';
import { StepCard } from './parts';
import { runPrim, spanningRules } from './prim';
import { PRESETS as SCC_PRESETS } from './SccPage';
import { runKosaraju } from './scc';
import { SPANNING_PRESETS } from './spanningPresets';
import { PRESETS as TOPO_PRESETS } from './TopoSortPage';
import { directedRules, runTopoSort } from './topoSort';
import { bellmanFordTrace, dijkstraTrace, floydTrace, kruskalTrace, primTrace, sccTrace, topoTrace } from './trace';

// ---------------------------------------------------------------- input and random graphs

const graphOf = (text: string, rules: Rules): Graph => {
  const parsed = parseGraph(text, rules);
  if (!parsed.graph) throw new Error(`${text}: ${parsed.error}`);
  return parsed.graph;
};

/** mulberry32, so a failing case can be repeated from its seed. */
function rng(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const LETTERS = 'ABCDEFGHIJ';

/**
 * A random edge list the parser accepts. Negative weights only go on one-way edges, as the pages that allow
 * them require. `connected` first lays a random path through every node (undirected pages only).
 */
function randomText(seed: number, opts: { nodes: number; edges: number; kind: 'undirected' | 'directed' | 'either'; low: number; high: number; weighted?: boolean; connected?: boolean }) {
  const random = rng(seed);
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const weighted = opts.weighted ?? true;
  const parts: string[] = [];
  const pairs = new Set<string>();
  const add = (a: string, b: string, directed: boolean) => {
    if (a === b) return;
    if (pairs.has(`${a}-${b}`) || pairs.has(`${b}-${a}`) || pairs.has(`${a}>${b}`) || (!directed && pairs.has(`${b}>${a}`))) return;
    let weight = between(opts.low, opts.high);
    if (!directed && weight < 0) weight = -weight;
    const key = directed ? `${a}>${b}` : `${a}-${b}`;
    pairs.add(key);
    parts.push(weighted ? `${key}:${weight}` : key);
  };
  if (opts.connected) for (let i = 1; i < opts.nodes; i++) add(LETTERS[between(0, i - 1)], LETTERS[i], false);
  for (let tries = 0; parts.length < opts.edges && tries < 400; tries++) {
    const directed = opts.kind === 'directed' || (opts.kind === 'either' && random() < 0.5);
    add(LETTERS[between(0, opts.nodes - 1)], LETTERS[between(0, opts.nodes - 1)], directed);
  }
  return parts.join(', ');
}

/** Every direction of travel, written out here from the edges as typed. */
const arcs = (graph: Graph) =>
  graph.edges.flatMap((edge) =>
    edge.directed ? [{ from: edge.from, to: edge.to, w: edge.weight }] : [{ from: edge.from, to: edge.to, w: edge.weight }, { from: edge.to, to: edge.from, w: edge.weight }],
  );

// ---------------------------------------------------------------- reference code

/** Plain Bellman-Ford: n − 1 rounds of relaxing every arc, then one more to see whether anything still drops. */
function refBellmanFord(graph: Graph, start: string) {
  const dist: Record<string, number> = {};
  for (const node of graph.nodes) dist[node] = Infinity;
  dist[start] = 0;
  const all = arcs(graph);
  for (let round = 1; round < graph.nodes.length; round++) {
    for (const { from, to, w } of all) if (dist[from] + w < dist[to]) dist[to] = dist[from] + w;
  }
  const negative = all.some(({ from, to, w }) => dist[from] < Infinity && dist[from] + w < dist[to]);
  return { dist, negative };
}

/** Plain Floyd-Warshall on a matrix, by node position. */
function refFloyd(graph: Graph) {
  const n = graph.nodes.length;
  const at = (node: string) => graph.nodes.indexOf(node);
  const d = graph.nodes.map((_, i) => graph.nodes.map((__, j) => (i === j ? 0 : Infinity)));
  for (const { from, to, w } of arcs(graph)) d[at(from)][at(to)] = Math.min(d[at(from)][at(to)], w);
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
  return d;
}

/** Whether the graph has any negative cycle at all: Bellman-Ford from a pretend node with a 0 arc to every node. */
function anyNegativeCycle(graph: Graph): boolean {
  const dist: Record<string, number> = {};
  for (const node of graph.nodes) dist[node] = 0;
  const all = arcs(graph);
  for (let round = 0; round < graph.nodes.length; round++) for (const { from, to, w } of all) if (dist[from] + w < dist[to]) dist[to] = dist[from] + w;
  return all.some(({ from, to, w }) => dist[from] + w < dist[to]);
}

/** A tiny union-find of its own: no ranks, just parents. */
function unionFind(nodes: string[]) {
  const parent = new Map(nodes.map((node) => [node, node]));
  const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
  return {
    find,
    join: (a: string, b: string) => {
      const [ra, rb] = [find(a), find(b)];
      if (ra === rb) return false;
      parent.set(ra, rb);
      return true;
    },
  };
}

/** Kruskal written again: the weight of a minimum spanning forest, and its edge count. */
function refForest(graph: Graph) {
  const sets = unionFind(graph.nodes);
  let weight = 0;
  let count = 0;
  for (const edge of [...graph.edges].sort((a, b) => a.weight - b.weight)) {
    if (sets.join(edge.from, edge.to)) {
      weight += edge.weight;
      count++;
    }
  }
  return { weight, count };
}

/** The lightest spanning tree found by trying every set of n − 1 edges (graphs of at most 8 edges). */
function bruteMinimum(graph: Graph): number {
  const m = graph.edges.length;
  let best = Infinity;
  for (let mask = 0; mask < 1 << m; mask++) {
    const chosen = graph.edges.filter((_, i) => mask & (1 << i));
    if (chosen.length !== graph.nodes.length - 1) continue;
    const sets = unionFind(graph.nodes);
    if (chosen.every((edge) => sets.join(edge.from, edge.to))) best = Math.min(best, chosen.reduce((t, edge) => t + edge.weight, 0));
  }
  return best;
}

/** n − 1 edges, no loop, every node joined. */
function expectSpanningTree(graph: Graph, ids: number[], nodes = graph.nodes) {
  expect(ids.length).toBe(nodes.length - 1);
  const sets = unionFind(nodes);
  for (const id of ids) expect(sets.join(graph.edges[id].from, graph.edges[id].to), 'no loop').toBe(true);
  const root = sets.find(nodes[0]);
  for (const node of nodes) expect(sets.find(node)).toBe(root);
}

/** The pieces of an undirected graph, by breadth-first search. */
function pieces(graph: Graph): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const first of graph.nodes) {
    if (seen.has(first)) continue;
    const piece = [first];
    seen.add(first);
    for (let i = 0; i < piece.length; i++) {
      for (const { from, to } of arcs(graph)) {
        if (from === piece[i] && !seen.has(to)) {
          seen.add(to);
          piece.push(to);
        }
      }
    }
    out.push(piece.sort());
  }
  return out;
}

/** Whether a directed graph has a cycle: depth-first search with three colours. */
function hasCycle(graph: Graph): boolean {
  const colour: Record<string, 0 | 1 | 2> = {};
  for (const node of graph.nodes) colour[node] = 0;
  const visit = (u: string): boolean => {
    colour[u] = 1;
    for (const { from, to } of arcs(graph)) {
      if (from !== u) continue;
      if (colour[to] === 1) return true;
      if (colour[to] === 0 && visit(to)) return true;
    }
    colour[u] = 2;
    return false;
  };
  return graph.nodes.some((node) => colour[node] === 0 && visit(node));
}

/** Tarjan's algorithm, as a set of sorted, joined groups so two answers can be compared as sets of sets. */
function tarjan(graph: Graph): string[] {
  let counter = 0;
  const index: Record<string, number> = {};
  const low: Record<string, number> = {};
  const onStack = new Set<string>();
  const stack: string[] = [];
  const groups: string[] = [];
  const connect = (v: string) => {
    index[v] = low[v] = counter++;
    stack.push(v);
    onStack.add(v);
    for (const { from, to } of arcs(graph)) {
      if (from !== v) continue;
      if (index[to] === undefined) {
        connect(to);
        low[v] = Math.min(low[v], low[to]);
      } else if (onStack.has(to)) low[v] = Math.min(low[v], index[to]);
    }
    if (low[v] === index[v]) {
      const group: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        group.push(w);
      } while (w !== v);
      groups.push(group.sort().join(''));
    }
  };
  for (const node of graph.nodes) if (index[node] === undefined) connect(node);
  return groups.sort();
}

/** Counters never go down from one step to the next. */
function expectCountersRise(trace: { steps: { counters: Record<string, number> }[] }) {
  for (let i = 1; i < trace.steps.length; i++) {
    for (const [name, value] of Object.entries(trace.steps[i].counters)) expect(value, name).toBeGreaterThanOrEqual(trace.steps[i - 1].counters[name]);
  }
}

// ---------------------------------------------------------------- Dijkstra

describe('dijkstra trace', () => {
  const run = (text: string, start: string) => {
    const graph = graphOf(text, dijkstraRules);
    return { graph, run: runDijkstra(graph, start) };
  };

  it('keeps the contract on the default graph and on the one-way streets', () => {
    for (const preset of [DIJKSTRA_PRESETS[0], DIJKSTRA_PRESETS[1]]) {
      const { graph, run: r } = run(preset.edges, preset.start!);
      expectTraceContract(dijkstraTrace(graph, preset.start!, r), 'dijkstra', r.steps);
    }
  });

  it('ends with the generator\'s own distances, and its counters as the result', () => {
    const preset = DIJKSTRA_PRESETS[0];
    const { graph, run: r } = run(preset.edges, preset.start!);
    const trace = dijkstraTrace(graph, preset.start!, r);
    expect(trace.steps.at(-1)!.change).toBe(r.steps.at(-1));
    expect(trace.steps.at(-1)!.change.dist).toEqual(r.dist);
    for (const node of graph.nodes.filter((node) => node !== preset.start)) expect(trace.result.summary).toContain(`${node} ${num(r.dist[node])}`);
    const last = r.steps.at(-1)!;
    expect(trace.result.stats).toEqual({ edgesLookedAt: last.relaxed, distancesLowered: last.lowered, finished: last.finished.length });
    expectCountersRise(trace);
  });

  it('says in words what the green edges are', () => {
    const preset = DIJKSTRA_PRESETS[0];
    const { graph, run: r } = run(preset.edges, preset.start!);
    const trace = dijkstraTrace(graph, preset.start!, r);
    for (const step of trace.steps) expect(step.a11y).not.toMatch(/green/);
    expect(trace.steps.at(-1)!.a11y).toContain('The shortest-path tree uses the edges C→B, A→C, B→D, D→E, E→F and F→G.');
  });

  it('agrees with an independent Bellman-Ford on every preset and 300 seeded random graphs, with consistent routes', () => {
    const cases = DIJKSTRA_PRESETS.map((preset) => ({ text: preset.edges, start: preset.start! }));
    for (let seed = 1; seed <= 300; seed++) {
      const nodes = 2 + (seed % 8);
      cases.push({ text: randomText(seed, { nodes, edges: 1 + (seed % 12), kind: 'either', low: 0, high: 9 }), start: 'A' });
    }
    for (const { text, start } of cases) {
      const graph = graphOf(text, dijkstraRules);
      const from = graph.nodes.includes(start) ? start : graph.nodes[0];
      const r = runDijkstra(graph, from);
      const ref = refBellmanFord(graph, from);
      expect(r.dist, text).toEqual(ref.dist);
      for (const node of graph.nodes) {
        if (node === from || r.dist[node] === Infinity) continue;
        // The remembered way in is a real arc that gives exactly this distance, and the links lead back to the start.
        const before = r.prev[node]!;
        expect(arcs(graph).some((arc) => arc.from === before && arc.to === node && r.dist[before] + arc.w === r.dist[node]), `${text}: ${before}→${node}`).toBe(true);
        let at = node;
        for (let hops = 0; at !== from && hops <= graph.nodes.length; hops++) at = r.prev[at]!;
        expect(at).toBe(from);
      }
      const trace = dijkstraTrace(graph, from, r);
      const missed = graph.nodes.filter((node) => ref.dist[node] === Infinity);
      if (missed.length > 0) expect(trace.result.summary).toMatch(/cannot be reached/);
    }
  });

  it('leaves an unreachable node at ∞ and says so', () => {
    const preset = DIJKSTRA_PRESETS[1]; // F has arrows out but none in.
    const { graph, run: r } = run(preset.edges, 'A');
    expect(r.dist.F).toBe(Infinity);
    expect(dijkstraTrace(graph, 'A', r).result.summary).toContain('F cannot be reached from A');
  });

  it('refuses a negative weight with a readable message', () => {
    const parsed = parseGraph('A>B:-2, B>C:1', dijkstraRules);
    expect(parsed.graph).toBeUndefined();
    expect(parsed.error).toMatch(/0 or more.*Bellman-Ford/);
  });

  it('counts edges looked at, distances lowered and nodes finished from the steps themselves', () => {
    for (const preset of DIJKSTRA_PRESETS) {
      const { graph, run: r } = run(preset.edges, preset.start!);
      const trace = dijkstraTrace(graph, preset.start!, r);
      let looked = 0;
      let lowered = 0;
      let finished = 0;
      trace.steps.forEach((step) => {
        // Line 8 keeps a distance, line 9 lowers one, line 6 finishes a node.
        if (step.change.line === 8 || step.change.line === 9) looked++;
        if (step.change.line === 9) lowered++;
        if (step.change.line === 6) finished++;
        expect(step.counters).toEqual({ edgesLookedAt: looked, distancesLowered: lowered, finished });
      });
      // Every arc out of a finished node is looked at exactly once.
      const arcCount = graph.edges.reduce((total, edge) => total + (edge.directed ? 1 : 2), 0);
      if (finished === graph.nodes.length) expect(looked).toBe(arcCount);
    }
  });

  it('handles zero weights, ties and a start with no way out', () => {
    let graph = graphOf('A-B:0, B-C:0, A-C:0', dijkstraRules);
    let r = runDijkstra(graph, 'A');
    expect(r.dist).toEqual(refBellmanFord(graph, 'A').dist);
    expectTraceContract(dijkstraTrace(graph, 'A', r), 'dijkstra', r.steps);
    graph = graphOf('A>B:3', dijkstraRules);
    r = runDijkstra(graph, 'B');
    expect(r.dist).toEqual({ A: Infinity, B: 0 });
    const trace = dijkstraTrace(graph, 'B', r);
    expectTraceContract(trace, 'dijkstra', r.steps);
    expect(trace.result.summary).toContain('A cannot be reached from B');
  });
});

// ---------------------------------------------------------------- Bellman-Ford

describe('bellman-ford trace', () => {
  it('keeps the contract on the default graph and on the negative cycle', () => {
    for (const preset of [BELLMAN_PRESETS[0], BELLMAN_PRESETS[1]]) {
      const graph = graphOf(preset.edges, bellmanFordRules);
      const r = runBellmanFord(graph, preset.start!);
      expectTraceContract(bellmanFordTrace(graph, preset.start!, r), 'bellman-ford', r.steps);
    }
  });

  it('ends with the generator\'s own answer, and its counters as the result', () => {
    for (const preset of BELLMAN_PRESETS) {
      const graph = graphOf(preset.edges, bellmanFordRules);
      const r = runBellmanFord(graph, preset.start!);
      const trace = bellmanFordTrace(graph, preset.start!, r);
      expect(trace.steps.at(-1)!.change).toBe(r.steps.at(-1));
      const last = r.steps.at(-1)!;
      expect(trace.result.stats).toEqual({ edgesTried: last.checked, distancesLowered: last.lowered });
      if (r.cycle) {
        expect(trace.result.summary).toContain([...r.cycle, r.cycle[0]].join(' → '));
        expect(trace.steps.at(-1)!.event.type).toBe('negative-cycle');
      } else for (const node of graph.nodes.filter((node) => node !== preset.start && r.dist[node] < Infinity)) expect(trace.result.summary).toContain(`${node} ${num(r.dist[node])}`);
      expectCountersRise(trace);
    }
  });

  it('agrees with an independent Floyd-Warshall when no negative cycle can be reached, and finds a real one when it can (400 seeded graphs)', () => {
    let withCycle = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const text = randomText(seed * 7, { nodes: 2 + (seed % 7), edges: 2 + (seed % 10), kind: 'either', low: -6, high: 9 });
      const graph = graphOf(text, bellmanFordRules);
      const start = graph.nodes[0];
      const r = runBellmanFord(graph, start);
      const ref = refBellmanFord(graph, start);
      expect(Boolean(r.cycle), text).toBe(ref.negative);
      if (!ref.negative) {
        const matrix = refFloyd(graph);
        const row = Object.fromEntries(graph.nodes.map((node, j) => [node, matrix[0][j]]));
        expect(r.dist, text).toEqual(row);
        expect(r.unbounded).toEqual([]);
      } else {
        withCycle++;
        // The cycle it reports is made of real arcs and adds up to less than 0.
        const loop = r.cycle!;
        let total = 0;
        loop.forEach((node, i) => {
          const next = loop[(i + 1) % loop.length];
          const arc = arcs(graph).find((a) => a.from === node && a.to === next);
          expect(arc, `${text}: ${node}→${next}`).toBeDefined();
          total += arc!.w;
        });
        expect(total, text).toBeLessThan(0);
        expect(bellmanFordTrace(graph, start, r).result.summary).toMatch(/negative cycle/);
      }
    }
    expect(withCycle).toBeGreaterThan(10);
  });

  it('is not thrown by a negative cycle that cannot be reached', () => {
    const graph = graphOf('A>B:2, B>C:3, D>E:-5, E>D:1, E>C:1', bellmanFordRules);
    const r = runBellmanFord(graph, 'A');
    expect(r.cycle).toBeUndefined();
    expect(r.dist).toEqual({ A: 0, B: 2, C: 5, D: Infinity, E: Infinity });
    expect(r.dist).toEqual(refBellmanFord(graph, 'A').dist);
    expect(bellmanFordTrace(graph, 'A', r).result.summary).toContain('D and E cannot be reached from A');
  });

  it('refuses a negative edge that goes both ways, with a readable message', () => {
    expect(parseGraph('A-B:-2', bellmanFordRules).error).toMatch(/negative cycle/);
  });

  it('marks −∞ exactly the nodes an independent check says a reachable negative cycle spoils (400 seeded graphs)', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const text = randomText(seed * 11, { nodes: 2 + (seed % 8), edges: 2 + (seed % 12), kind: 'either', low: -6, high: 9 });
      const graph = graphOf(text, bellmanFordRules);
      const start = graph.nodes[0];
      // n − 1 rounds, then n more in which anything that still drops becomes −∞ and passes it on.
      const dist: Record<string, number> = {};
      for (const node of graph.nodes) dist[node] = node === start ? 0 : Infinity;
      const all = arcs(graph);
      for (let round = 1; round < graph.nodes.length; round++) for (const { from, to, w } of all) if (dist[from] + w < dist[to]) dist[to] = dist[from] + w;
      for (let round = 0; round < graph.nodes.length; round++) {
        for (const { from, to, w } of all) if (dist[from] < Infinity && (dist[from] === -Infinity || dist[from] + w < dist[to])) dist[to] = -Infinity;
      }
      const spoilt = graph.nodes.filter((node) => dist[node] === -Infinity);
      expect(runBellmanFord(graph, start).unbounded, text).toEqual(spoilt);
    }
  });

  it('counts edges tried and distances lowered from the steps themselves', () => {
    for (const preset of BELLMAN_PRESETS) {
      const graph = graphOf(preset.edges, bellmanFordRules);
      const r = runBellmanFord(graph, preset.start!);
      let tried = 0;
      let lowered = 0;
      bellmanFordTrace(graph, preset.start!, r).steps.forEach((step) => {
        // A step that looks at one edge of the list names its place in the list; line 5 lowers a distance.
        if (step.change.at !== undefined) tried++;
        if (step.change.line === 5) lowered++;
        expect(step.counters).toEqual({ edgesTried: tried, distancesLowered: lowered });
      });
    }
  });

  it('handles a single edge and two reachable negative cycles', () => {
    let graph = graphOf('A>B:-3', bellmanFordRules);
    let r = runBellmanFord(graph, 'B');
    expect(r.dist).toEqual({ A: Infinity, B: 0 });
    expectTraceContract(bellmanFordTrace(graph, 'B', r), 'bellman-ford', r.steps);
    graph = graphOf('A>B:1, B>C:-3, C>B:1, A>D:1, D>E:-5, E>D:1', bellmanFordRules);
    r = runBellmanFord(graph, 'A');
    expect(r.unbounded).toEqual(['B', 'C', 'D', 'E']);
    const trace = bellmanFordTrace(graph, 'A', r);
    expectTraceContract(trace, 'bellman-ford', r.steps);
    expect(trace.steps.at(-1)!.a11y).toContain('D → E → D');
  });
});

// ---------------------------------------------------------------- Floyd-Warshall

describe('floyd-warshall trace', () => {
  it('keeps the contract on the default graph and on the negative cycle', () => {
    for (const preset of [FLOYD_PRESETS[0], FLOYD_PRESETS[3]]) {
      const graph = graphOf(preset.edges, floydRules);
      const r = runFloydWarshall(graph);
      expectTraceContract(floydTrace(graph, r), 'floyd-warshall', r.steps);
    }
  });

  it('ends with the generator\'s own table, and its counters as the result', () => {
    for (const preset of FLOYD_PRESETS) {
      const graph = graphOf(preset.edges, floydRules);
      const r = runFloydWarshall(graph);
      const trace = floydTrace(graph, r);
      expect(trace.steps.at(-1)!.change.dist).toEqual(r.dist);
      const last = r.steps.at(-1)!;
      expect(trace.result.stats).toEqual({ pairsChecked: last.compared, shorterRoutesWritten: last.improvements });
      expect(trace.result.summary).toMatch(r.negative.length > 0 ? /negative cycle/ : /^No negative cycle/);
      expectCountersRise(trace);
    }
  });

  it('equals an independent Bellman-Ford from every node, and flags a negative cycle exactly when there is one (300 seeded graphs)', () => {
    let negatives = 0;
    const texts = [...FLOYD_PRESETS.map((preset) => preset.edges)];
    for (let seed = 1; seed <= 300; seed++) texts.push(randomText(seed * 13, { nodes: 2 + (seed % 6), edges: 2 + (seed % 10), kind: 'either', low: -5, high: 9 }));
    for (const text of texts) {
      const graph = graphOf(text, floydRules);
      const r = runFloydWarshall(graph);
      const negative = anyNegativeCycle(graph);
      expect(r.negative.length > 0, text).toBe(negative);
      if (negative) {
        negatives++;
        for (const i of r.negative) expect(r.dist[i][i]).toBeLessThan(0);
        continue;
      }
      graph.nodes.forEach((from, i) => {
        const ref = refBellmanFord(graph, from).dist;
        graph.nodes.forEach((to, j) => expect(r.dist[i][j], `${text}: ${from} to ${to}`).toBe(ref[to]));
      });
    }
    expect(negatives).toBeGreaterThan(5);
  });

  it('names as negative exactly the nodes an independent Floyd-Warshall finds below 0 on the diagonal', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const text = randomText(seed * 29, { nodes: 2 + (seed % 6), edges: 2 + (seed % 10), kind: 'either', low: -5, high: 9 });
      const graph = graphOf(text, floydRules);
      const ref = refFloyd(graph);
      expect(runFloydWarshall(graph).negative, text).toEqual(graph.nodes.map((_, i) => i).filter((i) => ref[i][i] < 0));
    }
  });

  it('counts pairs checked and shorter routes written from the steps themselves', () => {
    for (const preset of FLOYD_PRESETS) {
      const graph = graphOf(preset.edges, floydRules);
      let checked = 0;
      let written = 0;
      floydTrace(graph, runFloydWarshall(graph)).steps.forEach((step) => {
        // Line 5 keeps a cell, line 6 writes a shorter one.
        if (step.change.line === 5 || step.change.line === 6) checked++;
        if (step.change.line === 6) written++;
        expect(step.counters).toEqual({ pairsChecked: checked, shorterRoutesWritten: written });
      });
    }
  });

  it('handles a single edge and refuses an eighth node with a readable message', () => {
    const graph = graphOf('A>B:1', floydRules);
    const r = runFloydWarshall(graph);
    const trace = floydTrace(graph, r);
    expectTraceContract(trace, 'floyd-warshall', r.steps);
    expect(trace.result.summary).toBe('No negative cycle. Shortest distances from A: B 1; from B: nothing.');
    expect(parseGraph('A>B:1, B>C:1, C>D:1, D>E:1, E>F:1, F>G:1, G>H:1', floydRules).error).toMatch(/at most 7 different nodes/);
  });
});

// ---------------------------------------------------------------- Prim and Kruskal

describe('prim trace', () => {
  it('keeps the contract on the default graph and on two islands', () => {
    for (const preset of [SPANNING_PRESETS[0], SPANNING_PRESETS[2]]) {
      const graph = graphOf(preset.edges, spanningRules);
      const r = runPrim(graph, preset.start!);
      expectTraceContract(primTrace(graph, preset.start!, r), 'prim', r.steps);
    }
  });

  it('ends with the generator\'s own tree, and its counters as the result', () => {
    const preset = SPANNING_PRESETS[0];
    const graph = graphOf(preset.edges, spanningRules);
    const r = runPrim(graph, 'A');
    const trace = primTrace(graph, 'A', r);
    expect(trace.steps.at(-1)!.change.treeEdges).toEqual(r.treeEdges);
    expect(trace.result.summary).toContain('weighs 37');
    expect(trace.result.stats).toEqual({ takenFromQueue: r.steps.at(-1)!.taken, treeEdges: r.treeEdges.length });
    expectCountersRise(trace);
    for (const step of trace.steps) expect(step.a11y).not.toMatch(/number under each node/);
  });

  it('spans only the part it starts in on a disconnected graph, as a minimum tree of that part', () => {
    const preset = SPANNING_PRESETS[2];
    const graph = graphOf(preset.edges, spanningRules);
    const r = runPrim(graph, 'A');
    const part = pieces(graph).find((piece) => piece.includes('A'))!;
    expect([...r.inTree].sort()).toEqual(part);
    expectSpanningTree(graph, r.treeEdges, part);
    const sub = graphOf(graph.edges.filter((edge) => part.includes(edge.from)).map((edge) => `${edge.from}-${edge.to}:${edge.weight}`).join(', '), spanningRules);
    expect(r.total).toBe(refForest(sub).weight);
    expect(primTrace(graph, 'A', r).result.summary).toContain('G, H and I cannot be reached from A');
  });

  it('counts edges taken from the queue and tree edges from the steps themselves', () => {
    for (const preset of SPANNING_PRESETS) {
      const graph = graphOf(preset.edges, spanningRules);
      let taken = 0;
      let tree = 0;
      primTrace(graph, preset.start!, runPrim(graph, preset.start!)).steps.forEach((step) => {
        // Line 5 takes an edge out and skips it, line 6 takes one out and adds it.
        if (step.change.line === 5 || step.change.line === 6) taken++;
        if (step.change.line === 6) tree++;
        expect(step.counters).toEqual({ takenFromQueue: taken, treeEdges: tree });
      });
    }
  });

  it('handles ties, a single negative edge and three islands, and words its result for one edge', () => {
    let graph = graphOf('A-B:1, B-C:1, A-C:1', spanningRules);
    let r = runPrim(graph, 'A');
    expect(r.total).toBe(2);
    expectSpanningTree(graph, r.treeEdges);
    expectTraceContract(primTrace(graph, 'A', r), 'prim', r.steps);
    graph = graphOf('A-B:-5', spanningRules);
    r = runPrim(graph, 'B');
    expect(primTrace(graph, 'B', r).result.summary).toBe('The minimum spanning tree has 1 edge (A–B −5) and weighs −5.');
    graph = graphOf('A-B:1, C-D:2, E-F:3', spanningRules);
    r = runPrim(graph, 'C');
    expect(r.total).toBe(2);
    expect(primTrace(graph, 'C', r).result.summary).toBe('A, B, E and F cannot be reached from C, so the tree spans only C and D: 1 edge (C–D 2) weighing 2.');
  });
});

describe('kruskal trace', () => {
  it('keeps the contract on the default graph and on two islands', () => {
    for (const preset of [SPANNING_PRESETS[0], SPANNING_PRESETS[2]]) {
      const graph = graphOf(preset.edges, spanningRules);
      const r = runKruskal(graph);
      expectTraceContract(kruskalTrace(graph, r), 'kruskal', r.steps);
    }
  });

  it('ends with the generator\'s own tree, and its counters as the result', () => {
    const graph = graphOf(SPANNING_PRESETS[0].edges, spanningRules);
    const r = runKruskal(graph);
    const trace = kruskalTrace(graph, r);
    expect(trace.steps.at(-1)!.change).toBe(r.steps.at(-1));
    expect(trace.result.summary).toContain('weighs 37');
    expect(trace.result.stats.treeEdges).toBe(r.treeEdges.length);
    expectCountersRise(trace);
  });

  it('builds a minimum spanning forest, one tree per part, on a disconnected graph', () => {
    const graph = graphOf(SPANNING_PRESETS[2].edges, spanningRules);
    const r = runKruskal(graph);
    const parts = pieces(graph);
    expect(r.parts).toBe(parts.length);
    expect(r.treeEdges.length).toBe(graph.nodes.length - parts.length);
    expect(r.total).toBe(refForest(graph).weight);
    expect(kruskalTrace(graph, r).result.summary).toContain(`${parts.length} parts`);
  });

  it('counts edges looked at and tree edges from the steps themselves', () => {
    for (const preset of SPANNING_PRESETS) {
      const graph = graphOf(preset.edges, spanningRules);
      let looked = 0;
      let tree = 0;
      kruskalTrace(graph, runKruskal(graph)).steps.forEach((step) => {
        // Line 4 skips an edge, line 5 takes it.
        if (step.change.line === 4 || step.change.line === 5) looked++;
        if (step.change.line === 5) tree++;
        expect(step.counters).toEqual({ edgesLookedAt: looked, treeEdges: tree });
      });
    }
  });

  it('handles ties, a single negative edge and three islands', () => {
    let graph = graphOf('A-B:1, B-C:1, A-C:1', spanningRules);
    let r = runKruskal(graph);
    expect(r.total).toBe(2);
    expectSpanningTree(graph, r.treeEdges);
    expectTraceContract(kruskalTrace(graph, r), 'kruskal', r.steps);
    graph = graphOf('A-B:-5', spanningRules);
    expect(kruskalTrace(graph, runKruskal(graph)).result.summary).toBe('The minimum spanning tree has 1 edge (A–B −5) and weighs −5.');
    graph = graphOf('A-B:1, C-D:2, E-F:3', spanningRules);
    r = runKruskal(graph);
    expect(r.parts).toBe(3);
    expect(kruskalTrace(graph, r).result.summary).toBe('The graph is in 3 parts, so the result is a minimum spanning forest of 3 edges (A–B 1, C–D 2, E–F 3) weighing 6.');
  });
});

describe('prim and kruskal against references', () => {
  it('agree with each other and with a brute-force minimum, as spanning trees, on 250 seeded graphs of at most 8 edges', () => {
    for (let seed = 1; seed <= 250; seed++) {
      const nodes = 2 + (seed % 5);
      const text = randomText(seed * 31, { nodes, edges: Math.min(8, nodes - 1 + (seed % 5)), kind: 'undirected', low: -9, high: 9, connected: true });
      const graph = graphOf(text, spanningRules);
      if (graph.edges.length > 8) continue;
      const best = bruteMinimum(graph);
      const prim = runPrim(graph, 'A');
      const kruskal = runKruskal(graph);
      expect(prim.total, text).toBe(best);
      expect(kruskal.total, text).toBe(best);
      expectSpanningTree(graph, prim.treeEdges);
      expectSpanningTree(graph, kruskal.treeEdges);
    }
  });

  it('agree with an independent Kruskal on every preset and 150 larger seeded graphs', () => {
    const texts = SPANNING_PRESETS.map((preset) => preset.edges);
    for (let seed = 1; seed <= 150; seed++) texts.push(randomText(seed * 17, { nodes: 4 + (seed % 7), edges: 6 + (seed % 15), kind: 'undirected', low: -20, high: 40, connected: seed % 3 !== 0 }));
    for (const text of texts) {
      const graph = graphOf(text, spanningRules);
      const ref = refForest(graph);
      const kruskal = runKruskal(graph);
      expect(kruskal.total, text).toBe(ref.weight);
      expect(kruskal.treeEdges.length).toBe(ref.count);
      if (pieces(graph).length === 1) {
        const prim = runPrim(graph, graph.nodes[0]);
        expect(prim.total, text).toBe(ref.weight);
        expectSpanningTree(graph, prim.treeEdges);
      }
    }
  });
});

// ---------------------------------------------------------------- Topological sort

describe('topological-sort trace', () => {
  it('keeps the contract on the default graph and on the cycle', () => {
    for (const preset of [TOPO_PRESETS[0], TOPO_PRESETS[1]]) {
      const graph = graphOf(preset.edges, directedRules);
      const r = runTopoSort(graph);
      expectTraceContract(topoTrace(graph, r), 'topological-sort', r.steps);
    }
  });

  it('ends with the generator\'s own order or cycle, and its counters as the result', () => {
    for (const preset of TOPO_PRESETS) {
      const graph = graphOf(preset.edges, directedRules);
      const r = runTopoSort(graph);
      const trace = topoTrace(graph, r);
      expect(trace.steps.at(-1)!.change.order).toEqual(r.order);
      expect(trace.result.stats).toEqual({ placed: r.order.length, arrowsRemoved: r.steps.at(-1)!.removed.length });
      expect(trace.result.summary).toContain(r.cycle ? [...r.cycle, r.cycle[0]].join(' → ') : r.order.join(', '));
      expectCountersRise(trace);
    }
  });

  it('puts every arrow forward, or reports a real cycle, matching a depth-first cycle check (400 seeded graphs)', () => {
    let cycles = 0;
    const texts = TOPO_PRESETS.map((preset) => preset.edges);
    for (let seed = 1; seed <= 400; seed++) texts.push(randomText(seed * 19, { nodes: 2 + (seed % 9), edges: 1 + (seed % 14), kind: 'directed', low: 1, high: 1, weighted: false }));
    for (const text of texts) {
      const graph = graphOf(text, directedRules);
      const r = runTopoSort(graph);
      if (!hasCycle(graph)) {
        expect(r.cycle, text).toBeUndefined();
        expect(r.order.length).toBe(graph.nodes.length);
        expect(new Set(r.order).size).toBe(graph.nodes.length);
        for (const edge of graph.edges) expect(r.order.indexOf(edge.from), `${text}: ${edge.from}>${edge.to}`).toBeLessThan(r.order.indexOf(edge.to));
      } else {
        cycles++;
        expect(r.cycle, text).toBeDefined();
        expect(r.order.length).toBeLessThan(graph.nodes.length);
        r.cycle!.forEach((node, i) => {
          const next = r.cycle![(i + 1) % r.cycle!.length];
          expect(graph.edges.some((edge) => edge.from === node && edge.to === next), `${text}: ${node}>${next}`).toBe(true);
        });
      }
    }
    expect(cycles).toBeGreaterThan(20);
  });

  it('counts nodes placed and arrows removed from the steps themselves', () => {
    for (const preset of TOPO_PRESETS) {
      const graph = graphOf(preset.edges, directedRules);
      let placed = 0;
      let removed = 0;
      topoTrace(graph, runTopoSort(graph)).steps.forEach((step) => {
        // Line 5 places a node, lines 7 and 8 remove an arrow.
        if (step.change.line === 5) placed++;
        if (step.change.line === 7 || step.change.line === 8) removed++;
        expect(step.counters).toEqual({ placed, arrowsRemoved: removed });
      });
    }
  });

  it('handles a single arrow, and a two-node cycle beside a free part', () => {
    let graph = graphOf('A>B', directedRules);
    let r = runTopoSort(graph);
    expect(r.order).toEqual(['A', 'B']);
    expectTraceContract(topoTrace(graph, r), 'topological-sort', r.steps);
    graph = graphOf('A>B, B>A, C>D', directedRules);
    r = runTopoSort(graph);
    expect(r.order).toEqual(['C', 'D']);
    const trace = topoTrace(graph, r);
    expectTraceContract(trace, 'topological-sort', r.steps);
    expect(trace.result.summary).toBe('No order exists: the arrows B → A → B go round a cycle. 2 of 4 nodes were placed (C, D).');
  });
});

// ---------------------------------------------------------------- Strongly connected components

describe('strongly-connected-components trace', () => {
  it('keeps the contract on the default graph and on the two-way streets', () => {
    for (const preset of [SCC_PRESETS[0], SCC_PRESETS[1]]) {
      const graph = graphOf(preset.edges, directedRules);
      const r = runKosaraju(graph);
      expectTraceContract(sccTrace(graph, r), 'strongly-connected-components', r.steps);
    }
  });

  it('ends with the generator\'s own components, and its counters as the result', () => {
    for (const preset of SCC_PRESETS) {
      const graph = graphOf(preset.edges, directedRules);
      const r = runKosaraju(graph);
      const trace = sccTrace(graph, r);
      expect(trace.steps.at(-1)!.change.groups).toEqual(r.groups);
      expect(trace.result.stats.components).toBe(r.groups.length);
      expect(trace.result.stats.finishedInPassOne).toBe(graph.nodes.length);
      for (const group of r.groups) expect(trace.result.summary).toContain(`{${[...group].sort().join(' ')}}`);
      expectCountersRise(trace);
    }
  });

  it('finds the same components as an independent Tarjan, compared as sets of sets (every preset and 400 seeded graphs)', () => {
    const texts = SCC_PRESETS.map((preset) => preset.edges);
    for (let seed = 1; seed <= 400; seed++) texts.push(randomText(seed * 23, { nodes: 2 + (seed % 9), edges: 1 + (seed % 16), kind: 'directed', low: 1, high: 1, weighted: false }));
    for (const text of texts) {
      const graph = graphOf(text, directedRules);
      const r = runKosaraju(graph);
      expect(r.groups.map((group) => [...group].sort().join('')).sort(), text).toEqual(tarjan(graph));
    }
  });

  it('follows every arrow once in each pass, and counts components as the groups are started', () => {
    for (const preset of SCC_PRESETS) {
      const graph = graphOf(preset.edges, directedRules);
      const trace = sccTrace(graph, runKosaraju(graph));
      let started = 0;
      for (const step of trace.steps) {
        if (step.change.line === 6 && /start group/.test(step.change.note)) started++;
        expect(step.counters.components).toBe(started);
      }
      expect(trace.result.stats.arrowsFollowed).toBe(2 * graph.edges.length);
    }
  });

  it('handles a single arrow and a two-node loop beside a chain', () => {
    let graph = graphOf('A>B', directedRules);
    let r = runKosaraju(graph);
    expect(r.groups.map((group) => [...group].sort().join('')).sort()).toEqual(['A', 'B']);
    expectTraceContract(sccTrace(graph, r), 'strongly-connected-components', r.steps);
    graph = graphOf('A>B, B>A, C>D', directedRules);
    r = runKosaraju(graph);
    expect(r.groups.map((group) => [...group].sort().join('')).sort()).toEqual(tarjan(graph));
    expect(sccTrace(graph, r).result.stats).toEqual({ arrowsFollowed: 6, finishedInPassOne: 4, components: 3 });
  });
});

// ---------------------------------------------------------------- pages

describe('graph pages show the steps as text', () => {
  for (const topic of topics) {
    it(`${topic.id} has a labelled region with the text version of its steps`, () => {
      const html = renderToString(topic.render());
      expect(html).toMatch(/role="region" aria-label="[^"]+, step by step"/);
      expect(html).toMatch(/All (<!-- -->)?\d+(<!-- -->)? steps as text/);
    });
  }

  it('shows a readable message and no player when the edges are wrong or empty', () => {
    for (const rules of [dijkstraRules, bellmanFordRules, floydRules, spanningRules, directedRules]) {
      expect(parseGraph('', rules).error).toMatch(/Enter some edges/);
      expect(parseGraph('A-', rules).error).toMatch(/is not an edge/);
    }
    const nothing = () => {};
    const player = { step: 0, total: 0, playing: false, speed: 1, status: 'idle', setSpeed: nothing, goTo: nothing, next: nothing, previous: nothing, toggle: nothing, reset: nothing, changeSpeed: nothing };
    const html = renderToString(createElement(StepCard, { ready: false, name: 'Test', player: player as never, legend: null, children: null }));
    expect(html).toContain('Fix the edges above to see the steps.');
    expect(html).not.toContain('role="region"');
  });
});
