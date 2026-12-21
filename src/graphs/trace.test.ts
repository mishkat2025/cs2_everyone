// Trace adapter of breadth-first and depth-first search: each trace says the same as the page's own steps (the
// shared contract), its result is the generator's own final answer, its counters only go up, and the walk is
// checked against reference searches written here (a plain BFS for distances, a recursive DFS for the order),
// not the page's own helpers. The graphs are built here too, with sorted neighbour lists as the page builds them.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../engine/contract';
import { graphTrace } from './trace';
import { bfs, dfs, parseGraph, type Graph, type GraphStep, type Traversal } from './traversals';

/** "A-B, B-C" into sorted neighbour lists in both directions, written independently of parseGraph. */
function build(text: string, extra: string[] = []): Graph {
  const graph: Record<string, Set<string>> = {};
  for (const node of extra) graph[node] ??= new Set();
  for (const part of text.split(',').map((p) => p.trim()).filter(Boolean)) {
    const [a, b] = part.split('-').map((p) => p.trim().toUpperCase());
    (graph[a] ??= new Set()).add(b);
    (graph[b] ??= new Set()).add(a);
  }
  const out: Graph = {};
  for (const node of Object.keys(graph).sort()) out[node] = [...graph[node]].sort();
  return out;
}

/** Unweighted shortest distances from start by a plain BFS with an index pointer. */
function refDistances(graph: Graph, start: string): Map<string, number> {
  const dist = new Map([[start, 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of graph[u]) if (!dist.has(v)) (dist.set(v, dist.get(u)! + 1), queue.push(v));
  }
  return dist;
}

/** BFS order for the same neighbour order. */
function refBfsOrder(graph: Graph, start: string): string[] {
  const seen = new Set([start]);
  const order = [start];
  for (let head = 0; head < order.length; head++) for (const v of graph[order[head]]) if (!seen.has(v)) (seen.add(v), order.push(v));
  return order;
}

/** Recursive DFS preorder, neighbours in list order, with the node each one was reached from. */
function refDfs(graph: Graph, start: string) {
  const order: string[] = [];
  const parent = new Map<string, string>();
  const go = (u: string) => {
    order.push(u);
    for (const v of graph[u]) if (!order.includes(v)) (parent.set(v, u), go(v));
  };
  go(start);
  return { order, parent };
}

const PRESETS = {
  branching: 'A-B, A-C, B-D, B-E, C-F, E-F, F-G',
  grid: 'A-B, B-C, A-D, B-E, C-F, D-E, E-F, D-G, E-H, G-H',
  separate: 'A-B, B-C, A-C, C-D, E-F, F-G',
};

/** Seeded random graphs, within the page's limits (10 nodes, 20 edges), some of them in several parts. */
function randomGraphs(seed: number, count: number): Graph[] {
  let s = seed;
  const random = (n: number) => ((s = (s * 1103515245 + 12345) % 2147483648), s % n);
  return Array.from({ length: count }, () => {
    const letters = 'ABCDEFGHIJ'.slice(0, 2 + random(9));
    const edges: string[] = [];
    for (let k = 0, m = 1 + random(20); k < m; k++) {
      const a = letters[random(letters.length)];
      const b = letters[random(letters.length)];
      if (a !== b) edges.push(`${a}-${b}`);
    }
    return build(edges.join(', ') || 'A-B');
  });
}

const cases = (): [string, Graph, string][] => [
  ['branching from A', build(PRESETS.branching), 'A'],
  ['branching from F', build(PRESETS.branching), 'F'],
  ['grid from E', build(PRESETS.grid), 'E'],
  ['separate parts from A', build(PRESETS.separate), 'A'],
  ['separate parts from F', build(PRESETS.separate), 'F'],
  ['isolated start', build('B-C, C-D', ['A']), 'A'],
  ['complete graph on five nodes from E', build('A-B, A-C, A-D, A-E, B-C, B-D, B-E, C-D, C-E, D-E'), 'E'],
  ['path of ten nodes from the far end J', build('A-B, B-C, C-D, D-E, E-F, F-G, G-H, H-I, I-J'), 'J'],
  ['star from the hub J', build('J-A, J-B, J-C, J-D'), 'J'],
  ['star from a leaf A', build('J-A, J-B, J-C, J-D'), 'A'],
  ...randomGraphs(7, 40).map((graph, i): [string, Graph, string] => [`random ${i}`, graph, Object.keys(graph)[i % Object.keys(graph).length]]),
];

const lastOf = (steps: GraphStep[]) => steps.at(-1)!;

function sharedChecks(name: string, traversal: Traversal) {
  describe(`${name} (${traversal.id}) trace`, () => {
    it.each([
      ['default: branching from A', build(PRESETS.branching), 'A'],
      ['grid with cycles from D', build(PRESETS.grid), 'D'],
      ['two separate parts from E', build(PRESETS.separate), 'E'],
      ['isolated start', build('B-C', ['A']), 'A'],
    ])('keeps the contract: %s', (_, graph, start) => {
      const steps = traversal.run(graph, start);
      expectTraceContract(graphTrace(traversal, graph, start, steps), traversal.id, steps);
    });

    it.each(cases())('result is the generator\'s own final answer: %s', (_, graph, start) => {
      const steps = traversal.run(graph, start);
      const trace = graphTrace(traversal, graph, start, steps);
      const final = lastOf(steps);
      expect(trace.steps.at(-1)!.change).toBe(final);
      expect(trace.result.summary).toContain(`in the order ${final.order.join(', ')}.`);
      expect(final.note).toContain(`Order: ${final.order.join(' ')}.`);
      expect(trace.result.stats.visited).toBe(final.order.length);
    });

    it.each(cases())('counters are running totals that never go down: %s', (_, graph, start) => {
      const trace = graphTrace(traversal, graph, start, traversal.run(graph, start));
      let before: Record<string, number> = {};
      for (const step of trace.steps) {
        for (const [key, value] of Object.entries(step.counters)) expect(value, key).toBeGreaterThanOrEqual(before[key] ?? 0);
        expect(step.counters.visited).toBe(step.change.order.length);
        before = step.counters;
      }
      // Each reachable node's neighbour list is read once, so every edge of the start's part is looked along twice.
      const reach = [...refDistances(graph, start).keys()];
      const ends = reach.reduce((sum, node) => sum + graph[node].length, 0);
      expect(trace.result.stats.edgesChecked).toBe(ends);
    });

    it.each(cases())('visits every reachable node exactly once and nothing else: %s', (_, graph, start) => {
      const final = lastOf(traversal.run(graph, start));
      const reach = new Set(refDistances(graph, start).keys());
      expect(new Set(final.order).size).toBe(final.order.length);
      expect([...final.order].sort()).toEqual([...reach].sort());
      expect(final.frontier).toEqual([]);
      expect(final.tree).toHaveLength(reach.size - 1);
      const trace = graphTrace(traversal, graph, start, traversal.run(graph, start));
      const missed = Object.keys(graph).filter((node) => !reach.has(node));
      if (missed.length) expect(trace.result.summary).toContain(`${missed.join(', ')} cannot be reached from ${start}`);
      else expect(trace.result.summary).not.toContain('cannot be reached');
    });

    it('describes the queue or stack in words, not by pointing at the picture', () => {
      const graph = build(PRESETS.branching);
      const trace = graphTrace(traversal, graph, 'A', traversal.run(graph, 'A'));
      const word = traversal.frontier === 'queue' ? 'Queue, front first: A.' : 'Stack, top first: A.';
      expect(trace.steps[0].a11y).toBe(`Step 1 of ${trace.steps.length}: ${trace.steps[0].change.note} ${word} Nothing visited yet.`);
      for (const step of trace.steps) expect(step.a11y).not.toMatch(/arrow|colour|color|green|picture|drawn/i);
    });
  });
}

sharedChecks('Breadth-first search', bfs);
sharedChecks('Depth-first search', dfs);

describe('Breadth-first search (bfs) oracle', () => {
  it.each(cases())('levels match unweighted shortest distances: %s', (_, graph, start) => {
    const final = lastOf(bfs.run(graph, start));
    const dist = refDistances(graph, start);
    const parent = new Map(final.tree.map(([from, to]) => [to, from]));
    const level = new Map<string, number>([[start, 0]]);
    expect(final.order[0]).toBe(start);
    for (const node of final.order.slice(1)) {
      const from = parent.get(node)!;
      // Reached from a node visited earlier, one level up, joined to it by a real edge.
      expect(final.order.indexOf(from)).toBeLessThan(final.order.indexOf(node));
      expect(graph[from]).toContain(node);
      level.set(node, level.get(from)! + 1);
    }
    const levels = final.order.map((node) => level.get(node)!);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    for (const node of final.order) expect(level.get(node), node).toBe(dist.get(node));
    expect(final.order).toEqual(refBfsOrder(graph, start));
  });

  it.each(cases())('the summary\'s fewest-edges list matches a reference BFS: %s', (_, graph, start) => {
    const trace = graphTrace(bfs, graph, start, bfs.run(graph, start));
    const dist = refDistances(graph, start);
    const listed = `Fewest edges from ${start}: ${[...dist.entries()].map(([node, d]) => `${node} ${d}`).join(', ')}.`;
    expect(trace.result.summary).toContain(listed);
  });

  it('counts each reachable node into the queue exactly once', () => {
    for (const [, graph, start] of cases()) {
      const trace = graphTrace(bfs, graph, start, bfs.run(graph, start));
      expect(trace.result.stats.queued).toBe(refDistances(graph, start).size);
    }
  });
});

describe('Depth-first search (dfs) oracle', () => {
  it.each(cases())('order and tree edges match a recursive DFS with the same neighbour order: %s', (_, graph, start) => {
    const final = lastOf(dfs.run(graph, start));
    const ref = refDfs(graph, start);
    expect(final.order).toEqual(ref.order);
    expect(new Map(final.tree.map(([from, to]) => [to, from]))).toEqual(ref.parent);
  });

  it('pushes at least every reachable node and at most one entry per edge end plus the start', () => {
    for (const [, graph, start] of cases()) {
      const trace = graphTrace(dfs, graph, start, dfs.run(graph, start));
      const reach = [...refDistances(graph, start).keys()];
      expect(trace.result.stats.pushed).toBeGreaterThanOrEqual(reach.length);
      expect(trace.result.stats.pushed).toBeLessThanOrEqual(1 + reach.reduce((sum, node) => sum + graph[node].length, 0));
    }
  });
});


describe('Breadth-first and depth-first search (bfs, dfs) typed input', () => {
  it.each([bfs, dfs])('an edge written twice, either way round, gives the same steps as writing it once: %s', (traversal) => {
    const twice = parseGraph('A-B, B-A, a - b, B-C, C-B');
    const once = build('A-B, B-C');
    expect(twice.graph).toEqual(once);
    const steps = traversal.run(twice.graph!, 'A');
    expect(steps).toEqual(traversal.run(once, 'A'));
    expectTraceContract(graphTrace(traversal, twice.graph!, 'A', steps), traversal.id, steps);
  });

  it.each(['', ' , ,', 'A-A', 'A-B-3', 'AB-C', 'A-B, C-D, E-F, G-H, I-J, K-L'])('%j gives a readable message and no graph to walk', (text) => {
    const parsed = parseGraph(text);
    expect(parsed.graph).toBeUndefined();
    expect(parsed.error).toMatch(/^[A-Z"].{10,}\.$/);
  });
});
