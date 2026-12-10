// Tests for the graph pack. Each algorithm is checked against a textbook
// example and against a simple brute-force answer on many random small
// graphs. Every page is also drawn, at the start, part way and at the end.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseCode } from '../../dsa/code';
import { bellmanFordPseudocode, bellmanFordRules, runBellmanFord } from './bellmanFord';
import { bellmanFordSources } from './bellmanFordCode';
import { dijkstraPseudocode, dijkstraRules, runDijkstra } from './dijkstra';
import { dijkstraSources } from './dijkstraCode';
import { floydPseudocode, floydRules, routeOf, runFloydWarshall } from './floydWarshall';
import { floydSources } from './floydWarshallCode';
import { kruskalPseudocode, runKruskal } from './kruskal';
import { kruskalSources } from './kruskalCode';
import { primPseudocode, runPrim, spanningRules } from './prim';
import { primSources } from './primCode';
import { SPANNING_PRESETS } from './spanningPresets';
import { runKosaraju, sccPseudocode } from './scc';
import { sccSources } from './sccCode';
import { directedRules, runTopoSort, topoPseudocode } from './topoSort';
import { topoSources } from './topoSortCode';
import { parseGraph, type Graph, type Rules } from './graph';
import { topics } from './index';

// The pages are drawn without a browser, so nothing can press "next". This
// stand-in for the step player lets a test choose the step to draw.
const stage = vi.hoisted(() => ({ step: 0 as number | 'end', total: 0 }));
vi.mock('../../hooks/usePlayer', () => ({
  usePlayer: (total: number) => {
    stage.total = total;
    const nothing = () => {};
    const step = stage.step === 'end' ? total : Math.min(stage.step, total);
    return { step, total, playing: false, speed: 1, setSpeed: nothing, goTo: nothing, next: nothing, previous: nothing, toggle: nothing };
  },
  usePlayerKeys: () => {},
}));

/** A small seeded random number generator (mulberry32), so a failing case can be repeated. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = seeded(2026);
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
const LETTERS = 'ABCDEFGHIJ';

/** A random edge list in the page's own syntax. `kind` decides dashes, arrows or a mix. */
function randomText(nodes: number, edges: number, kind: 'undirected' | 'directed' | 'either', low: number, high: number, weighted = true) {
  const parts: string[] = [];
  const pairs = new Set<string>();
  for (let tries = 0; parts.length < edges && tries < 400; tries++) {
    const a = LETTERS[between(0, nodes - 1)];
    const b = LETTERS[between(0, nodes - 1)];
    if (a === b) continue;
    const directed = kind === 'directed' || (kind === 'either' && random() < 0.5);
    const key = directed ? `${a}>${b}` : `${a}-${b}`;
    // Refuse anything the parser would call a clash.
    if (pairs.has(`${a}-${b}`) || pairs.has(`${b}-${a}`) || pairs.has(`${a}>${b}`) || (!directed && pairs.has(`${b}>${a}`))) continue;
    pairs.add(key);
    parts.push(weighted ? `${key}:${between(low, high)}` : key);
  }
  return parts.join(', ');
}

const graphOf = (text: string, rules: Rules): Graph => {
  const parsed = parseGraph(text, rules);
  if (!parsed.graph) throw new Error(`${text}: ${parsed.error}`);
  return parsed.graph;
};

/** Every arc of a graph, built straight from the edges (not with the pack's own helper). */
const arcsFrom = (graph: Graph) => graph.edges.flatMap((e) => (e.directed ? [[e.from, e.to, e.weight] as const] : [[e.from, e.to, e.weight] as const, [e.to, e.from, e.weight] as const]));

/** Shortest distances by relaxing every arc again and again until nothing changes. Only for graphs with no negative cycle. */
function relaxUntilStill(graph: Graph, start: string): Record<string, number> {
  const dist: Record<string, number> = Object.fromEntries(graph.nodes.map((node) => [node, Infinity]));
  dist[start] = 0;
  for (let changed = true, rounds = 0; changed && rounds < 100; rounds++) {
    changed = false;
    for (const [a, b, w] of arcsFrom(graph)) {
      if (dist[a] + w < dist[b]) {
        dist[b] = dist[a] + w;
        changed = true;
      }
    }
  }
  return dist;
}

/** Every step can be drawn: a real line of pseudocode and a readable note. */
function expectReadable(steps: { line: number; note: string }[], pseudocode: string[]) {
  expect(steps.length).toBeGreaterThan(0);
  for (const step of steps) {
    expect(pseudocode[step.line], `line ${step.line}`).toBeDefined();
    expect(step.note.length).toBeGreaterThan(10);
    expect(step.note).not.toMatch(/NaN|undefined|Infinity|\[object/);
  }
}

/** Every code sample marks only lines that exist in the pseudocode. */
function expectMarkersFit(sources: Record<string, string>, pseudocode: string[]) {
  for (const [language, source] of Object.entries(sources)) {
    const marked = parseCode(source).filter((line) => line.step !== undefined);
    expect(marked.length, language).toBeGreaterThan(0);
    for (const line of marked) expect(pseudocode[line.step!], `${language}: ${line.text}`).toBeDefined();
  }
}

/* ---------- reading a graph ---------- */

describe('reading an edge list', () => {
  const either: Rules = { kinds: 'either', weighted: true, minWeight: -99 };

  it('reads dashes, arrows, weights and a real minus sign', () => {
    const graph = graphOf('b-a:4, A>C:−3, c->d:0', either);
    expect(graph.nodes).toEqual(['A', 'B', 'C', 'D']);
    expect(graph.edges).toEqual([
      { id: 0, from: 'B', to: 'A', weight: 4, directed: false },
      { id: 1, from: 'A', to: 'C', weight: -3, directed: true },
      { id: 2, from: 'C', to: 'D', weight: 0, directed: true },
    ]);
  });

  it('allows A>B with B>A, but no other second edge on a pair', () => {
    expect(parseGraph('A>B:1, B>A:2', either).graph?.edges).toHaveLength(2);
    expect(parseGraph('A-B:1, B-A:2', either).error).toMatch(/same two nodes/);
    expect(parseGraph('A>B:1, A>B:2', either).error).toMatch(/same two nodes/);
    expect(parseGraph('A-B:1, B>A:2', either).error).toMatch(/same two nodes/);
  });

  it('explains what is wrong and what to type instead', () => {
    expect(parseGraph('', either).error).toMatch(/Enter some edges/);
    expect(parseGraph('A-B:4, C', either).error).toMatch(/not an edge/);
    expect(parseGraph('A-A:4', either).error).toMatch(/itself/);
    expect(parseGraph('A-B', either).error).toMatch(/needs a weight/);
    expect(parseGraph('A-B:400', either).error).toMatch(/between/);
    expect(parseGraph('A>B', { kinds: 'undirected', weighted: false, minWeight: 0 }).error).toMatch(/dash/);
    expect(parseGraph('A-B', { kinds: 'directed', weighted: false, minWeight: 0 }).error).toMatch(/arrow/);
    expect(parseGraph('A>B:3', { kinds: 'directed', weighted: false, minWeight: 0 }).error).toMatch(/does not use weights/);
    expect(parseGraph('A-B:-2', { ...either, refuseNegativeUndirected: true }).error).toMatch(/negative cycle/);
    expect(parseGraph('A-B:1, C-D:1, E-F:1, G-H:1, I-J:1, K-L:1', either).error).toMatch(/at most 10 different nodes/);
    expect(parseGraph(Array.from({ length: 21 }, (_, i) => `A-${LETTERS[1 + (i % 9)]}:${i}`).join(','), either).error).toMatch(/at most 20 edges/);
  });
});

/* ---------- Dijkstra ---------- */

describe("Dijkstra's algorithm", () => {
  const rules = dijkstraRules;

  it('matches the worked example in CLRS (figure 24.6)', () => {
    // s, t, x, y, z are A, B, C, D, E.
    const graph = graphOf('A>B:10, A>D:5, B>C:1, B>D:2, D>B:3, D>C:9, D>E:2, C>E:4, E>C:6, E>A:7', rules);
    const trace = runDijkstra(graph, 'A');
    expect(trace.dist).toEqual({ A: 0, B: 8, C: 9, D: 5, E: 7 });
    expect(trace.order).toEqual(['A', 'D', 'E', 'B', 'C']);
    expect(trace.prev).toEqual({ B: 'D', C: 'B', D: 'A', E: 'D' });
  });

  it('agrees with relaxing every edge until nothing changes, on 300 random graphs', () => {
    for (let round = 0; round < 300; round++) {
      const nodes = between(2, 10);
      const graph = graphOf(randomText(nodes, between(1, 20), 'either', 0, 20), rules);
      const start = graph.nodes[between(0, graph.nodes.length - 1)];
      const trace = runDijkstra(graph, start);
      expect(trace.dist).toEqual(relaxUntilStill(graph, start));
      expectReadable(trace.steps, dijkstraPseudocode);
      // A node is finished once, and its distance never changes afterwards.
      expect(new Set(trace.order).size).toBe(trace.order.length);
      for (const step of trace.steps) for (const node of step.finished) expect(step.dist[node]).toBe(trace.dist[node]);
    }
  });

  it('leaves unreachable nodes at ∞', () => {
    const trace = runDijkstra(graphOf('A>B:1, C>A:2', rules), 'A');
    expect(trace.dist.C).toBe(Infinity);
    expect(trace.steps.at(-1)!.note).toMatch(/C cannot be reached/);
  });

  it('refuses negative weights', () => {
    expect(parseGraph('A-B:-1', rules).error).toMatch(/Bellman-Ford/);
  });

  it('marks code lines that exist in the pseudocode', () => expectMarkersFit(dijkstraSources, dijkstraPseudocode));
});

/* ---------- Bellman-Ford ---------- */

/**
 * The slow, sure answer: walk every simple path from the start. The shortest
 * simple path is the answer when no negative cycle can be reached, and every
 * cycle that can be reached shows up as a path that runs back into itself.
 */
function simplePaths(graph: Graph, start: string) {
  const arcs = arcsFrom(graph);
  const best: Record<string, number> = Object.fromEntries(graph.nodes.map((node) => [node, Infinity]));
  const onNegativeCycle = new Set<string>();
  const walk = (path: string[], totals: number[]) => {
    const node = path[path.length - 1];
    const total = totals[totals.length - 1];
    best[node] = Math.min(best[node], total);
    for (const [a, b, w] of arcs) {
      if (a !== node) continue;
      const at = path.indexOf(b);
      if (at === -1) walk([...path, b], [...totals, total + w]);
      else if (total + w - totals[at] < 0) for (const member of path.slice(at)) onNegativeCycle.add(member);
    }
  };
  walk([start], [0]);
  // Everything a negative cycle can reach has no lowest distance.
  const unbounded = new Set<string>();
  const todo = [...onNegativeCycle];
  while (todo.length > 0) {
    const node = todo.pop()!;
    if (unbounded.has(node)) continue;
    unbounded.add(node);
    for (const [a, b] of arcs) if (a === node) todo.push(b);
  }
  return { best, onNegativeCycle, unbounded };
}

describe('Bellman-Ford', () => {
  const rules = bellmanFordRules;

  it('matches the worked example in CLRS (figure 24.4), edge order and all', () => {
    // s, t, x, y, z are A, B, C, D, E, and the edges are listed in the book's order.
    const graph = graphOf('B>C:5, B>D:8, B>E:-4, C>B:-2, D>C:-3, D>E:9, E>C:7, E>A:2, A>B:6, A>D:7', rules);
    const trace = runBellmanFord(graph, 'A');
    expect(trace.cycle).toBeUndefined();
    expect(trace.dist).toEqual({ A: 0, B: 2, C: 4, D: 7, E: -2 });
    expect(trace.prev).toEqual({ B: 'C', C: 'D', D: 'A', E: 'B' });
    // The book's table after each pass.
    const rows = trace.steps.at(-1)!.table.map((row) => graph.nodes.map((node) => row.dist[node]));
    expect(rows).toEqual([
      [0, Infinity, Infinity, Infinity, Infinity],
      [0, 6, Infinity, 7, Infinity],
      [0, 6, 4, 7, 2],
      [0, 2, 4, 7, 2],
      [0, 2, 4, 7, -2],
    ]);
  });

  it('finds the negative cycle in the preset and marks what it spoils', () => {
    const trace = runBellmanFord(graphOf('A>B:4, A>E:5, B>C:-2, C>D:3, D>B:-3, E>D:2, D>F:1', rules), 'A');
    expect([...trace.cycle!].sort()).toEqual(['B', 'C', 'D']);
    expect(trace.unbounded).toEqual(['B', 'C', 'D', 'F']);
  });

  it('marks everything behind a second negative cycle too, not just the one it finds first', () => {
    // B ⇄ C and D ⇄ E are two separate negative cycles, both reachable from A.
    const graph = graphOf('A>B:1, B>C:-2, C>B:1, A>D:1, D>E:-2, E>D:1, E>F:3', rules);
    const trace = runBellmanFord(graph, 'A');
    expect(trace.unbounded).toEqual(['B', 'C', 'D', 'E', 'F']);
    expect([...simplePaths(graph, 'A').unbounded].sort()).toEqual(trace.unbounded);
    const last = trace.steps.at(-1)!;
    for (const node of trace.unbounded) expect(last.view.label?.[node]).toBe('−∞');
    expect(last.view.label?.A).toBe('0');
    // Both cycles are drawn, and no edge into a −∞ node is shown as part of the shortest-path tree.
    for (const id of [1, 2, 4, 5]) expect(last.view.edge[id]).toBe('cycle');
    expect(last.view.edge.filter((mark) => mark === 'tree')).toEqual([]);
    expect(last.note).toMatch(/also the negative cycle/);
  });

  it('does not claim there is no negative cycle when one exists but cannot be reached', () => {
    const trace = runBellmanFord(graphOf('A>B:2, C>D:-3, D>C:1', rules), 'A');
    expect(trace.cycle).toBeUndefined();
    expect(trace.steps.at(-1)!.note).toMatch(/no negative cycle can be reached from A/);
  });

  it('needs one pass in the lucky order and every pass in the unlucky one', () => {
    const lucky = runBellmanFord(graphOf('A>B:3, B>C:-1, C>D:2, D>E:-2, E>F:4', rules), 'A');
    const unlucky = runBellmanFord(graphOf('E>F:4, D>E:-2, C>D:2, B>C:-1, A>B:3', rules), 'A');
    expect(lucky.dist).toEqual(unlucky.dist);
    expect(lucky.steps.at(-1)!.pass).toBe(2);
    expect(unlucky.steps.at(-1)!.pass).toBe(6);
  });

  it('agrees with walking every simple path, on 400 random graphs with negative weights', () => {
    let cycles = 0;
    for (let round = 0; round < 400; round++) {
      const nodes = between(2, 6);
      const text = round % 4 === 0 ? randomText(nodes, between(1, 9), 'either', 0, 12) : randomText(nodes, between(1, 10), 'directed', -6, 12);
      const graph = graphOf(text, rules);
      const start = graph.nodes[between(0, graph.nodes.length - 1)];
      const trace = runBellmanFord(graph, start);
      const sure = simplePaths(graph, start);
      expectReadable(trace.steps, bellmanFordPseudocode);
      if (sure.onNegativeCycle.size > 0) {
        cycles++;
        expect(trace.cycle, text).toBeDefined();
        // The cycle it reports is a real cycle, and its weights add up to less than zero.
        const cycle = trace.cycle!;
        let total = 0;
        cycle.forEach((node, i) => {
          const next = cycle[(i + 1) % cycle.length];
          const arc = arcsFrom(graph).find(([a, b]) => a === node && b === next);
          expect(arc, `${text}: ${node} to ${next}`).toBeDefined();
          total += arc![2];
        });
        expect(total).toBeLessThan(0);
        expect(new Set(trace.unbounded)).toEqual(sure.unbounded);
      } else {
        expect(trace.cycle, text).toBeUndefined();
        expect(trace.dist, text).toEqual(sure.best);
      }
    }
    // Make sure the random graphs really tried both cases.
    expect(cycles).toBeGreaterThan(20);
  });

  it('refuses a negative edge that goes both ways', () => {
    expect(parseGraph('A-B:-2', rules).error).toMatch(/negative cycle/);
  });

  it('marks code lines that exist in the pseudocode', () => expectMarkersFit(bellmanFordSources, bellmanFordPseudocode));
});

/* ---------- Floyd-Warshall ---------- */

describe('Floyd-Warshall', () => {
  const rules = floydRules;

  it('matches the worked example in CLRS (figure 25.4)', () => {
    const graph = graphOf('A>B:3, A>C:8, A>E:-4, B>D:1, B>E:7, C>B:4, D>A:2, D>C:-5, E>D:6', rules);
    const trace = runFloydWarshall(graph);
    expect(trace.negative).toEqual([]);
    expect(trace.dist).toEqual([
      [0, 1, -3, 2, -4],
      [3, 0, -4, 1, -1],
      [7, 4, 0, 5, 3],
      [2, -1, -5, 0, -2],
      [8, 5, 1, 6, 0],
    ]);
    // The book's route from 1 to 3 is 1, 5, 4, 3.
    expect(routeOf(trace.next, 0, 2)).toEqual([0, 4, 3, 2]);
  });

  it('agrees with a shortest-path search from every node, on 200 random graphs', () => {
    let negatives = 0;
    for (let round = 0; round < 200; round++) {
      const nodes = between(2, 6);
      const text = round % 3 === 0 ? randomText(nodes, between(1, 10), 'either', 0, 15) : randomText(nodes, between(1, 10), 'directed', -5, 15);
      const graph = graphOf(text, rules);
      const trace = runFloydWarshall(graph);
      expectReadable(trace.steps, floydPseudocode);
      const sure = graph.nodes.map((start) => simplePaths(graph, start));
      const anyNegative = sure.some((one) => one.onNegativeCycle.size > 0);
      if (anyNegative) {
        negatives++;
        // Every node on a negative cycle gets a diagonal below 0, and so may a node that can
        // walk to such a cycle and back. No other node can.
        const onCycle = new Set(sure.flatMap((one) => [...one.onNegativeCycle]));
        const flagged = trace.negative.map((i) => graph.nodes[i]);
        for (const node of onCycle) expect(flagged, text).toContain(node);
        for (const node of flagged) {
          const i = graph.nodes.indexOf(node);
          const roundTrip = [...onCycle].some((member) => sure[i].best[member] !== Infinity || sure[i].onNegativeCycle.has(member));
          const back = [...onCycle].some((member) => simplePaths(graph, member).best[node] !== Infinity);
          expect(roundTrip && back, `${text}: ${node}`).toBe(true);
        }
        continue;
      }
      expect(trace.negative).toEqual([]);
      graph.nodes.forEach((start, i) => {
        expect(trace.dist[i], `${text} from ${start}`).toEqual(graph.nodes.map((node) => sure[i].best[node]));
        // Every route read back from the table costs what the table says.
        graph.nodes.forEach((_, j) => {
          const route = routeOf(trace.next, i, j);
          if (trace.dist[i][j] === Infinity) expect(route).toEqual([]);
          else {
            let total = 0;
            for (let r = 0; r + 1 < route.length; r++) {
              total += arcsFrom(graph).find(([a, b]) => a === graph.nodes[route[r]] && b === graph.nodes[route[r + 1]])![2];
            }
            expect(total).toBe(trace.dist[i][j]);
          }
        });
      });
    }
    expect(negatives).toBeGreaterThan(15);
  });

  it('says how many comparisons each round will show, negative cycles included', () => {
    for (const text of ['A>B:1, B>C:-3, C>A:1, C>D:2, D>E:1', 'A>B:3, A>C:8, A>E:-4, B>D:1, B>E:7, C>B:4, D>A:2, D>C:-5, E>D:6']) {
      const steps = runFloydWarshall(graphOf(text, rules)).steps;
      steps.forEach((step, at) => {
        if (step.line !== 2) return;
        const next = steps.findIndex((other, later) => later > at && (other.line === 2 || other.line === 7));
        const shown = next - at - 1;
        const pairs = Number(step.note.match(/gives (\d+) pairs?/)?.[1] ?? 0);
        const more = Number(step.note.match(/lets (\d+) more/)?.[1] ?? 0);
        expect(pairs + more, step.note).toBe(shown);
      });
    }
  });

  it('keeps the table small', () => {
    expect(parseGraph('A-B:1, B-C:1, C-D:1, D-E:1, E-F:1, F-G:1, G-H:1', rules).error).toMatch(/at most 7/);
  });

  it('marks code lines that exist in the pseudocode', () => expectMarkersFit(floydSources, floydPseudocode));
});

/* ---------- spanning trees ---------- */

/** The nodes joined to `start` by edges (the graph's edges all go both ways here). */
function partOf(graph: Graph, start: string): string[] {
  const seen = new Set([start]);
  const todo = [start];
  while (todo.length > 0) {
    const node = todo.pop()!;
    for (const edge of graph.edges) {
      for (const [a, b] of [[edge.from, edge.to], [edge.to, edge.from]]) {
        if (a === node && !seen.has(b)) {
          seen.add(b);
          todo.push(b);
        }
      }
    }
  }
  return [...seen].sort();
}

/** The lightest spanning tree of one part of the graph, by trying every set of edges of the right size. */
function lightestTree(graph: Graph, nodes: string[]): number {
  const edges = graph.edges.filter((edge) => nodes.includes(edge.from));
  const need = nodes.length - 1;
  let best = Infinity;
  const choose = (from: number, picked: number[]) => {
    if (picked.length === need) {
      // A set of n - 1 edges with no loop joins all n nodes.
      const group = Object.fromEntries(nodes.map((node) => [node, node]));
      const root = (x: string): string => (group[x] === x ? x : root(group[x]));
      for (const id of picked) {
        const [a, b] = [root(edges[id].from), root(edges[id].to)];
        if (a === b) return;
        group[a] = b;
      }
      best = Math.min(best, picked.reduce((sum, id) => sum + edges[id].weight, 0));
      return;
    }
    for (let i = from; i < edges.length; i++) choose(i + 1, [...picked, i]);
  };
  choose(0, []);
  return need === 0 ? 0 : best;
}

describe("Prim's algorithm", () => {
  const rules = spanningRules;

  it('finds the tree of weight 37 in the CLRS example (figure 23.1)', () => {
    const graph = graphOf(SPANNING_PRESETS[0].edges, rules);
    const trace = runPrim(graph, 'A');
    expect(trace.total).toBe(37);
    expect(trace.treeEdges).toHaveLength(8);
    expect(trace.inTree).toEqual(['A', 'B', 'H', 'G', 'F', 'C', 'I', 'D', 'E']);
  });

  it('matches the lightest tree found by trying every set of edges, on 250 random graphs', () => {
    for (let round = 0; round < 250; round++) {
      const nodes = between(2, 7);
      const graph = graphOf(randomText(nodes, between(1, 11), 'undirected', -5, 12), rules);
      const start = graph.nodes[between(0, graph.nodes.length - 1)];
      const trace = runPrim(graph, start);
      const part = partOf(graph, start);
      expectReadable(trace.steps, primPseudocode);
      expect([...trace.inTree].sort()).toEqual(part);
      expect(trace.treeEdges).toHaveLength(part.length - 1);
      expect(trace.total).toBe(lightestTree(graph, part));
    }
  });

  it('spans only the part it starts in', () => {
    const trace = runPrim(graphOf(SPANNING_PRESETS[2].edges, rules), 'A');
    expect(trace.inTree).toHaveLength(6);
    expect(trace.steps.at(-1)!.note).toMatch(/G, H and I are not in the tree/);
  });

  it('refuses one-way edges', () => {
    expect(parseGraph('A>B:3', rules).error).toMatch(/dash/);
  });

  it('marks code lines that exist in the pseudocode', () => expectMarkersFit(primSources, primPseudocode));
});

describe("Kruskal's algorithm", () => {
  const rules = spanningRules;

  it('finds the tree of weight 37 in the CLRS example, taking the edges in the book\'s order', () => {
    const trace = runKruskal(graphOf(SPANNING_PRESETS[0].edges, rules));
    expect(trace.total).toBe(37);
    const name = (id: number) => trace.sorted.find((edge) => edge.id === id)!;
    expect(trace.treeEdges.map((id) => `${name(id).from}${name(id).to}`)).toEqual(['GH', 'CI', 'FG', 'AB', 'CF', 'CD', 'AH', 'DE']);
  });

  it('weighs the same as Prim and as the lightest tree, on 250 random graphs', () => {
    for (let round = 0; round < 250; round++) {
      const nodes = between(2, 7);
      const graph = graphOf(randomText(nodes, between(1, 11), 'undirected', -5, 12), rules);
      const trace = runKruskal(graph);
      expectReadable(trace.steps, kruskalPseudocode);
      // One tree for every separate part of the graph.
      const parts: string[][] = [];
      for (const node of graph.nodes) if (!parts.some((part) => part.includes(node))) parts.push(partOf(graph, node));
      expect(trace.parts).toBe(parts.length);
      expect(trace.treeEdges).toHaveLength(graph.nodes.length - parts.length);
      expect(trace.total).toBe(parts.reduce((sum, part) => sum + lightestTree(graph, part), 0));
      if (parts.length === 1) expect(trace.total).toBe(runPrim(graph, graph.nodes[0]).total);
      // The union-find groups at the end are exactly the parts of the graph.
      const last = trace.steps.at(-1)!;
      const root = (x: string): string => (last.parent[x] === x ? x : root(last.parent[x]));
      for (const part of parts) expect(new Set(part.map(root)).size).toBe(1);
      expect(new Set(graph.nodes.map(root)).size).toBe(parts.length);
    }
  });

  it('builds a forest when the graph is in pieces', () => {
    const trace = runKruskal(graphOf(SPANNING_PRESETS[2].edges, rules));
    expect(trace.parts).toBe(2);
    expect(trace.steps.at(-1)!.note).toMatch(/spanning forest/);
  });

  it('marks code lines that exist in the pseudocode', () => expectMarkersFit(kruskalSources, kruskalPseudocode));
});

/* ---------- topological sort ---------- */

/** Does the graph have a cycle? Checked by removing nodes with nothing pointing at them until none are left. */
function hasCycle(graph: Graph): boolean {
  let left = [...graph.nodes];
  for (let removedOne = true; removedOne; ) {
    removedOne = false;
    const free = left.find((node) => !graph.edges.some((edge) => edge.to === node && left.includes(edge.from)));
    if (free) {
      left = left.filter((node) => node !== free);
      removedOne = true;
    }
  }
  return left.length > 0;
}

describe('topological sort', () => {
  const rules = directedRules;

  it('orders the task plan with every arrow pointing forward', () => {
    const trace = runTopoSort(graphOf('D>A, D>F, B>F, A>C, F>C, F>E, C>G, E>G, B>H, H>E', rules));
    expect(trace.order.join('')).toBe('BDHAFCEG');
    expect(trace.cycle).toBeUndefined();
  });

  it('finds the cycle that stops any order', () => {
    const trace = runTopoSort(graphOf('A>B, A>C, B>D, C>D, D>E, E>F, F>D, F>G', rules));
    expect(trace.order.join('')).toBe('ABC');
    expect([...trace.cycle!].sort().join('')).toBe('DEF');
  });

  it('respects every arrow, or reports a real cycle, on 400 random graphs', () => {
    let cyclic = 0;
    for (let round = 0; round < 400; round++) {
      const nodes = between(2, 10);
      let text = randomText(nodes, between(1, 16), 'directed', 0, 0, false);
      // Half the graphs only have arrows from an earlier letter to a later one, so they have no cycle.
      if (round % 2 === 0) {
        const forward = text.split(', ').map((part) => [...part.split('>')].sort().join('>'));
        text = forward.filter((part, i) => forward.indexOf(part) === i).join(', ');
      }
      const graph = graphOf(text, rules);
      const trace = runTopoSort(graph);
      expectReadable(trace.steps, topoPseudocode);
      if (hasCycle(graph)) {
        cyclic++;
        const cycle = trace.cycle!;
        expect(cycle, text).toBeDefined();
        cycle.forEach((node, i) => {
          const next = cycle[(i + 1) % cycle.length];
          expect(graph.edges.some((edge) => edge.from === node && edge.to === next), `${text}: ${node} to ${next}`).toBe(true);
        });
      } else {
        expect(trace.cycle, text).toBeUndefined();
        expect([...trace.order].sort()).toEqual(graph.nodes);
        for (const edge of graph.edges) expect(trace.order.indexOf(edge.from)).toBeLessThan(trace.order.indexOf(edge.to));
      }
    }
    expect(cyclic).toBeGreaterThan(50);
  });

  it('refuses edges without a direction, and weights', () => {
    expect(parseGraph('A-B', rules).error).toMatch(/arrow/);
    expect(parseGraph('A>B:2', rules).error).toMatch(/does not use weights/);
  });

  it('marks code lines that exist in the pseudocode', () => expectMarkersFit(topoSources, topoPseudocode));
});

/* ---------- strongly connected components ---------- */

describe('strongly connected components', () => {
  const rules = directedRules;
  /** Every node each node can reach, by plain repeated search. */
  const reachSets = (graph: Graph) =>
    Object.fromEntries(
      graph.nodes.map((start) => {
        const seen = new Set([start]);
        for (let grew = true; grew; ) {
          grew = false;
          for (const edge of graph.edges) {
            if (seen.has(edge.from) && !seen.has(edge.to)) {
              seen.add(edge.to);
              grew = true;
            }
          }
        }
        return [start, seen];
      }),
    );

  it('finds the four components of the CLRS example (figure 22.9)', () => {
    const trace = runKosaraju(graphOf('A>B, B>C, B>E, B>F, C>D, C>G, D>C, D>H, E>A, E>F, F>G, G>F, G>H', rules));
    expect(trace.groups.map((group) => [...group].sort().join(''))).toEqual(['ABE', 'CD', 'FG', 'H']);
    expect(trace.finishOrder.join('')).toBe('HDFGCEBA');
  });

  it('agrees with a check of who can reach whom, on 400 random graphs', () => {
    for (let round = 0; round < 400; round++) {
      const graph = graphOf(randomText(between(2, 10), between(1, 18), 'directed', 0, 0, false), rules);
      const trace = runKosaraju(graph);
      expectReadable(trace.steps, sccPseudocode);
      const reach = reachSets(graph);
      // Every node is in exactly one group.
      expect(trace.groups.flat().sort()).toEqual(graph.nodes);
      const groupOf = (node: string) => trace.groups.findIndex((group) => group.includes(node));
      for (const a of graph.nodes) {
        for (const b of graph.nodes) {
          const both = reach[a].has(b) && reach[b].has(a);
          expect(groupOf(a) === groupOf(b), `${a} and ${b}`).toBe(both);
        }
      }
    }
  });

  it('gives a graph with no loops one component per node', () => {
    expect(runKosaraju(graphOf('A>B, A>C, B>D, C>D, D>E', rules)).groups).toHaveLength(5);
    expect(runKosaraju(graphOf('A>B, B>C, C>D, D>E, E>A, B>D', rules)).groups).toHaveLength(1);
  });

  it('marks code lines that exist in the pseudocode', () => expectMarkersFit(sccSources, sccPseudocode));
});

/* ---------- every page draws ---------- */

describe('every page draws', () => {
  it('lists every topic of the pack', () => {
    expect(topics.map((topic) => topic.id)).toEqual([
      'dijkstra',
      'bellman-ford',
      'floyd-warshall',
      'prim',
      'kruskal',
      'topological-sort',
      'strongly-connected-components',
    ]);
  });

  for (const topic of topics) {
    it(`${topic.id} draws at the start, part way and at the end`, () => {
      for (const step of [0, 3, 'end'] as const) {
        stage.step = step;
        const html = renderToString(topic.render());
        expect(html.length).toBeGreaterThan(200);
        expect(html).not.toMatch(/NaN|undefined/);
      }
      expect(stage.total).toBeGreaterThan(8);
      expect(stage.total).toBeLessThan(160);
    });
  }
});
