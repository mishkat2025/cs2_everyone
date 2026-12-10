// Kruskal's algorithm: sort the edges by weight and take each one unless it
// would close a loop. Union-find keeps track of which nodes are already
// joined: every node points to a parent, and following the parents leads to
// the root that names its group. The smaller group is hung under the bigger
// one, so the paths stay short. (Real programs also shorten the paths as
// they go; that is left out here so the parent table stays easy to follow.)

import { type Edge, type EdgeMark, type Graph, type GraphView, type NodeFill, type NodeRing, groupMark, listWords, num } from './graph';

export type SortedState = 'waiting' | 'taken' | 'skipped' | 'unused';

export interface KruskalStep {
  line: number;
  note: string;
  view: GraphView;
  /** The position in the sorted list being looked at, if any. */
  at?: number;
  /** What happened to each edge of the sorted list so far. */
  states: SortedState[];
  parent: Record<string, string>;
  /** Each group of two or more nodes, named by its root, with the colour it has in the picture. */
  groups: { root: string; members: string[]; colour: number }[];
  total: number;
  taken: number;
}

export interface KruskalTrace {
  steps: KruskalStep[];
  /** The edges, cheapest first. Each is written with its earlier letter first. */
  sorted: Edge[];
  treeEdges: number[];
  total: number;
  /** How many separate trees the result has: 1 when the graph is in one piece. */
  parts: number;
}

export const kruskalPseudocode = [
  'kruskal(graph):',
  '  sort the edges from cheapest to dearest',
  '  put every node in a group of its own',
  '  for each edge u–v, cheapest first:',
  '    if find(u) = find(v): skip it, u and v are already joined',
  '    add u–v to the tree and join the two groups',
  '    if the tree has n − 1 edges: stop',
  '',
  'find(x): follow parent links from x until a node is its own parent',
];

/** Cheapest first; on a tie, by the letters of the two ends, as the programs sort (w, u, v). */
export function sortEdges(graph: Graph): Edge[] {
  const normal = graph.edges.map((edge) => (edge.from < edge.to ? edge : { ...edge, from: edge.to, to: edge.from }));
  const letters = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return normal.sort((a, b) => a.weight - b.weight || letters(a.from, b.from) || letters(a.to, b.to));
}

export function runKruskal(graph: Graph): KruskalTrace {
  const n = graph.nodes.length;
  const sorted = sortEdges(graph);
  const parent: Record<string, string> = {};
  const size: Record<string, number> = {};
  // The colour of each group of two or more, kept by its root so a growing group keeps its colour.
  const colourOf: Record<string, number> = {};
  for (const node of graph.nodes) {
    parent[node] = node;
    size[node] = 1;
  }
  const states: SortedState[] = sorted.map(() => 'waiting');
  const treeEdges: number[] = [];
  const steps: KruskalStep[] = [];
  let total = 0;

  /** The parent links followed from x to its root, x first. */
  const pathOf = (x: string): string[] => {
    const path = [x];
    while (parent[path[path.length - 1]] !== path[path.length - 1]) path.push(parent[path[path.length - 1]]);
    return path;
  };
  const find = (x: string) => pathOf(x).at(-1)!;

  const snap = (line: number, note: string, show: { at?: number; joined?: boolean } = {}) => {
    const groups = new Map<string, string[]>();
    for (const node of graph.nodes) {
      const root = find(node);
      groups.set(root, [...(groups.get(root) ?? []), node]);
    }
    const fill: Record<string, NodeFill> = {};
    const ring: Record<string, NodeRing> = {};
    const label: Record<string, string> = {};
    for (const node of graph.nodes) {
      const root = find(node);
      if (size[root] > 1) {
        fill[node] = groupMark(colourOf[root]);
        label[node] = `in ${root}`;
      } else fill[node] = 'idle';
    }
    const edge: EdgeMark[] = graph.edges.map(() => 'idle');
    sorted.forEach((sortedEdge, i) => {
      if (states[i] === 'taken') edge[sortedEdge.id] = 'tree';
      if (states[i] === 'skipped') edge[sortedEdge.id] = 'faded';
    });
    if (show.at !== undefined) {
      // A taken edge is green straight away; a skipped one is struck out in this step.
      const looked = sorted[show.at];
      if (!show.joined) edge[looked.id] = 'reject';
      ring[looked.from] = 'look';
      ring[looked.to] = 'look';
    }
    steps.push({
      line,
      note,
      view: { fill, ring, label, edge },
      at: show.at,
      states: [...states],
      parent: { ...parent },
      groups: [...groups.entries()]
        .filter(([root]) => size[root] > 1)
        .map(([root, members]) => ({ root, members, colour: colourOf[root] }))
        .sort((a, b) => (a.root < b.root ? -1 : 1)),
      total,
      taken: treeEdges.length,
    });
  };

  const name = (edge: Edge) => `${edge.from}–${edge.to} ${num(edge.weight)}`;
  /** "find(I) = G (I → C → G)": the root, and the links followed to reach it. */
  const findText = (x: string) => {
    const path = pathOf(x);
    return `find(${x}) = ${path[path.length - 1]}${path.length > 1 ? ` (${path.join(' → ')})` : ''}`;
  };

  snap(
    1,
    `Sort the ${sorted.length} edges from cheapest to dearest: ${sorted.slice(0, 4).map(name).join(', ')}${sorted.length > 4 ? ' and so on' : ''}. Equal weights are put in order of their letters.`,
  );
  snap(2, `Put every node in a group of its own: each is its own parent, or root. A group will be a set of nodes already joined by tree edges.`);

  for (let at = 0; at < sorted.length; at++) {
    const edge = sorted[at];
    const ru = find(edge.from);
    const rv = find(edge.to);
    const how = `${findText(edge.from)} and ${findText(edge.to)}.`;
    if (ru === rv) {
      states[at] = 'skipped';
      snap(4, `Edge ${name(edge)}. ${how} Same root, so ${edge.from} and ${edge.to} are already joined and this edge would close a loop. Skip it.`, { at });
      continue;
    }
    // Hang the smaller group under the bigger one. On a tie, under u's root.
    const [big, small] = size[ru] < size[rv] ? [rv, ru] : [ru, rv];
    const bigColour = size[big] > 1 ? colourOf[big] : undefined;
    const smallColour = size[small] > 1 ? colourOf[small] : undefined;
    parent[small] = big;
    size[big] += size[small];
    delete colourOf[small];
    if (bigColour !== undefined) colourOf[big] = bigColour;
    else if (smallColour !== undefined) colourOf[big] = smallColour;
    else {
      // A new group of two: the first colour no other group is using.
      const used = new Set(Object.values(colourOf));
      let colour = 0;
      while (used.has(colour) && colour < 4) colour++;
      colourOf[big] = colour < 4 ? colour : used.size;
    }
    states[at] = 'taken';
    treeEdges.push(edge.id);
    total += edge.weight;
    snap(
      5,
      `Edge ${name(edge)}. ${how} Different roots, so no loop: take the edge, making the total ${num(total)}. Join the groups by pointing ${small} at ${big}${size[big] - size[small] === size[small] ? '' : ', the root of the bigger group'}.`,
      { at, joined: true },
    );
    if (treeEdges.length === n - 1) {
      for (let rest = at + 1; rest < sorted.length; rest++) states[rest] = 'unused';
      snap(
        6,
        `The tree has ${n - 1} edges, one fewer than the ${n} nodes, so every node is joined. Stop: ${sorted.length - at - 1 === 0 ? 'there are no edges left anyway' : `the other ${sorted.length - at - 1} ${sorted.length - at - 1 === 1 ? 'edge is' : 'edges are'} not needed`}. The minimum spanning tree weighs ${num(total)}.`,
      );
      return { steps, sorted, treeEdges, total, parts: 1 };
    }
  }

  const roots = graph.nodes.filter((node) => parent[node] === node);
  snap(
    3,
    `Every edge has been looked at, but there are still ${roots.length} separate groups: the graph is in ${roots.length} parts that no edge joins. The result is a minimum spanning forest, one tree per part (with roots ${listWords(roots)}), weighing ${num(total)}.`,
  );
  return { steps, sorted, treeEdges, total, parts: roots.length };
}
