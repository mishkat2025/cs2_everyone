import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runBellmanFord } from '../../packs/graphs/bellmanFord';
import { runDijkstra } from '../../packs/graphs/dijkstra';
import { floydRules, runFloydWarshall } from '../../packs/graphs/floydWarshall';
import { num, parseGraph } from '../../packs/graphs/graph';
import { runKruskal } from '../../packs/graphs/kruskal';
import { runPrim } from '../../packs/graphs/prim';
import { runKosaraju } from '../../packs/graphs/scc';
import { runTopoSort } from '../../packs/graphs/topoSort';
import { MAX_FRAMES } from '../index';
import { FLOYD_EDGES, STAGES, ids, kit, type GraphsFrame } from './graphs';

/** The topic's fixed input, read again here, apart from the kit. */
const graphOf = (id: string) => parseGraph(STAGES[id].edges, STAGES[id].rules).graph!;
const startOf = (id: string) => STAGES[id].start!;

const framesOf = <K extends GraphsFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as GraphsFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<GraphsFrame, { kind: K }>[];
};
const lastOf = <T,>(items: T[]) => items[items.length - 1];

describe('the graphs kit', () => {
  it('draws the seven graph topics and nothing else', () => {
    expect(ids).toEqual(['topological-sort', 'strongly-connected-components', 'dijkstra', 'bellman-ford', 'floyd-warshall', 'prim', 'kruskal']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      const text = html.replace(/<[^>]*>/g, '');
      expect(text.length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: every frame differs from the one before, and every shape stays inside the padding', (id) => {
    const frames = kit.frames(id)!;
    for (let at = 1; at < frames.length; at++) expect(JSON.stringify(frames[at]), `frame ${at}`).not.toBe(JSON.stringify(frames[at - 1]));
    const attr = (tag: string, name: string) => Number(new RegExp(`\\s${name}="([^"]+)"`).exec(tag)![1]);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      for (const [tag] of html.matchAll(/<circle[^>]*>/g)) {
        const [x, y, r] = [attr(tag, 'cx'), attr(tag, 'cy'), attr(tag, 'r')];
        expect(x - r).toBeGreaterThanOrEqual(6);
        expect(x + r).toBeLessThanOrEqual(74);
        expect(y - r).toBeGreaterThanOrEqual(6);
        expect(y + r).toBeLessThanOrEqual(50);
      }
      for (const [tag] of html.matchAll(/<rect[^>]*>/g)) {
        expect(attr(tag, 'x')).toBeGreaterThanOrEqual(6);
        expect(attr(tag, 'x') + attr(tag, 'width')).toBeLessThanOrEqual(74.01);
        expect(attr(tag, 'y')).toBeGreaterThanOrEqual(6);
        expect(attr(tag, 'y') + attr(tag, 'height')).toBeLessThanOrEqual(50.01);
      }
      for (const [tag] of html.matchAll(/<line[^>]*>/g)) {
        for (const name of ['x1', 'x2']) expect(attr(tag, name)).toSatisfy((x: number) => x >= 6 && x <= 74);
        for (const name of ['y1', 'y2']) expect(attr(tag, name)).toSatisfy((y: number) => y >= 6 && y <= 50);
      }
      for (const [tag] of html.matchAll(/<text[^>]*>/g)) {
        expect(attr(tag, 'font-size')).toBeGreaterThanOrEqual(7);
        expect(attr(tag, 'y')).toBeLessThanOrEqual(50);
        expect(attr(tag, 'y')).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('every fixed input is one its page would accept', () => {
    for (const id of Object.keys(STAGES)) expect(parseGraph(STAGES[id].edges, STAGES[id].rules).error, id).toBeUndefined();
    expect(parseGraph(FLOYD_EDGES, floydRules).error).toBeUndefined();
  });
});

describe('the pictures come from the topics\' own steps', () => {
  it('topological sort: the nodes turn green in the order the sort itself gives, and all end green', () => {
    const frames = framesOf('topological-sort', 'graph');
    const { order, cycle } = runTopoSort(graphOf('topological-sort'));
    expect(cycle).toBeUndefined();
    expect(order).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(frames[0].nodes.every((node) => node.tone === 'idle')).toBe(true);
    const last = lastOf(frames);
    expect(last.nodes.filter((node) => node.tone === 'done').map((node) => node.id).sort()).toEqual([...order].sort());
    // A node placed earlier never turns green later than one placed after it.
    const firstGreen = order.map((id) => frames.findIndex((frame) => frame.nodes.find((node) => node.id === id)!.tone === 'done'));
    expect(firstGreen).toEqual([...firstGreen].sort((x, y) => x - y));
    // Every arrow has been removed by the end.
    expect(last.links.every((link) => link.faded)).toBe(true);
  });

  it('strongly connected components: two nodes end the same colour exactly when the search put them in one group', () => {
    const frames = framesOf('strongly-connected-components', 'graph');
    const graph = graphOf('strongly-connected-components');
    const { groups } = runKosaraju(graph);
    expect(groups.map((group) => [...group].sort())).toEqual([['A', 'B', 'C'], ['D', 'E']]);
    const groupOf = (id: string) => groups.findIndex((group) => group.includes(id));
    const last = lastOf(frames);
    for (const one of last.nodes) for (const other of last.nodes) expect(one.tone === other.tone, `${one.id} ${other.id}`).toBe(groupOf(one.id) === groupOf(other.id));
    // An arrow inside a group has its group's colour; the one between the groups stays grey.
    for (const link of last.links) {
      const inside = groupOf(link.from) === groupOf(link.to);
      expect(link.tone, `${link.from}>${link.to}`).toBe(inside ? last.nodes.find((node) => node.id === link.from)!.tone : 'idle');
    }
    // The arrows are back the right way round at the end, and were turned round on the way.
    expect(last.reversed).toBe(false);
    expect(frames.some((frame) => frame.reversed)).toBe(true);
  });

  it.each([
    ['dijkstra', (id: string) => runDijkstra(graphOf(id), startOf(id))],
    ['bellman-ford', (id: string) => runBellmanFord(graphOf(id), startOf(id))],
  ] as const)('%s: each node ends with its shortest distance written in it, and the tree edges green', (id, run) => {
    const frames = framesOf(id, 'graph');
    const graph = graphOf(id);
    const { dist, prev } = run(id);
    expect(frames[0].nodes.map((node) => node.text)).toEqual(['0', '∞', '∞', '∞']);
    const last = lastOf(frames);
    for (const node of last.nodes) {
      expect(node.text, node.id).toBe(num(dist[node.id]));
      expect(node.tone).toBe('done');
    }
    // The green edges are the remembered way into each node.
    const tree = graph.nodes.filter((node) => prev[node] !== undefined).map((node) => [prev[node]!, node].sort().join(''));
    expect(last.links.filter((link) => link.tone === 'done').map((link) => [link.from, link.to].sort().join('')).sort()).toEqual(tree.sort());
    expect(tree).toHaveLength(3);
    // The weight written by each edge is the edge's own.
    for (const link of last.links) expect(link.weight!.text).toBe(num(graph.edges[link.id].weight));
  });

  it('dijkstra and bellman-ford agree with distances worked out by hand', () => {
    expect(runDijkstra(graphOf('dijkstra'), 'A').dist).toEqual({ A: 0, B: 4, C: 3, D: 1 });
    expect(runBellmanFord(graphOf('bellman-ford'), 'A').dist).toEqual({ A: 0, B: 1, C: 3, D: 2 });
  });

  it('floyd-warshall: the table starts with the edge weights and ends with the algorithm\'s own distances', () => {
    const frames = framesOf('floyd-warshall', 'table');
    const graph = parseGraph(FLOYD_EDGES, floydRules).graph!;
    const { dist, negative } = runFloydWarshall(graph);
    expect(negative).toEqual([]);
    const cell = (frame: (typeof frames)[number], row: number, col: number) => frame.cells.find((one) => one.row === row && one.col === col)!;
    // First frame: a number only where there is an edge.
    const index = (name: string) => graph.nodes.indexOf(name);
    const first = frames[0];
    expect(first.cells.filter((one) => one.text !== undefined)).toHaveLength(graph.edges.length);
    for (const edge of graph.edges) expect(cell(first, index(edge.from), index(edge.to)).text).toBe(num(edge.weight));
    // Last frame: every pair has its shortest distance, in green.
    const last = lastOf(frames);
    expect(last.cells).toHaveLength(16);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        if (row === col) expect(cell(last, row, col).text).toBeUndefined();
        else {
          expect(cell(last, row, col).text, `${row} ${col}`).toBe(num(dist[row][col]));
          expect(cell(last, row, col).tone).toBe('done');
        }
      }
    }
    // A distance in the table never goes up.
    for (let at = 1; at < frames.length; at++) {
      for (const one of frames[at - 1].cells) {
        if (one.text === undefined) continue;
        expect(Number(cell(frames[at], one.row, one.col).text)).toBeLessThanOrEqual(Number(one.text));
      }
    }
  });

  it.each([
    ['prim', (id: string) => runPrim(graphOf(id), startOf(id))],
    ['kruskal', (id: string) => runKruskal(graphOf(id))],
  ] as const)('%s: the green edges are the tree the algorithm built, and their weights add up to its total', (id, run) => {
    const frames = framesOf(id, 'graph');
    const { treeEdges, total } = run(id);
    expect(total).toBe(7);
    const green = (frame: (typeof frames)[number]) => frame.links.filter((link) => link.tone === 'done');
    expect(green(frames[0])).toEqual([]);
    const last = lastOf(frames);
    expect(green(last).map((link) => link.id).sort()).toEqual([...treeEdges].sort());
    expect(green(last).reduce((sum, link) => sum + Number(link.weight!.text), 0)).toBe(total);
    // The tree only grows, and one edge is turned down on the way because it would close a loop.
    for (let at = 1; at < frames.length; at++) expect(green(frames[at]).length).toBeGreaterThanOrEqual(green(frames[at - 1]).length);
    expect(frames.some((frame) => frame.links.some((link) => link.dashed))).toBe(true);
    // No node is left out of the tree.
    expect(last.nodes.every((node) => node.tone !== 'idle')).toBe(true);
  });
});
