// Weighted graphs for the shortest-path, spanning-tree and ordering pages:
// reading the edge list a visitor types, laying the nodes out, and the marks
// a step puts on the picture. No React here.

/** One edge as typed. "A-B:4" goes both ways; "A>B:4" only from A to B. */
export interface Edge {
  /** Where it came in the list as typed. Also its key in the picture. */
  id: number;
  from: string;
  to: string;
  /** 1 on pages that do not use weights. */
  weight: number;
  directed: boolean;
}

export interface Graph {
  /** Node names, single capital letters, in alphabetical order. */
  nodes: string[];
  edges: Edge[];
  /** False on pages that ignore weights: the picture then leaves the numbers off. */
  weighted: boolean;
}

/** One direction of travel along an edge. An edge that goes both ways gives two arcs. */
export interface Arc {
  from: string;
  to: string;
  weight: number;
  /** The id of the edge this arc runs along. */
  edge: number;
}

/** What a page accepts. Each page keeps one of these as a constant. */
export interface Rules {
  kinds: 'undirected' | 'directed' | 'either';
  weighted: boolean;
  /** The smallest weight allowed: 0 or -MAX_WEIGHT. */
  minWeight: number;
  /** Said when a weight is below minWeight. */
  belowMin?: string;
  /** Refuse "A-B" with a negative weight: going there and back would already be a negative cycle. */
  refuseNegativeUndirected?: boolean;
  maxNodes?: number;
  maxEdges?: number;
}

export const MAX_NODES = 10;
export const MAX_EDGES = 20;
export const MAX_WEIGHT = 99;

/** Numbers as the pages print them: a real minus sign, and ∞ for "no path yet". */
export function num(value: number): string {
  if (value === Infinity) return '∞';
  if (value === -Infinity) return '−∞';
  return value < 0 ? `−${-value}` : `${value}`;
}

/** "4 + 3" or "4 − 3": a sum with a weight that may be negative, written the way a person would. */
export function plus(value: number, weight: number): string {
  return weight < 0 ? `${num(value)} − ${-weight}` : `${num(value)} + ${weight}`;
}

/** An edge written the way the visitor would type it, with a real minus sign. */
export function edgeName(edge: Edge, weighted = true): string {
  const join = edge.directed ? '→' : '–';
  return weighted ? `${edge.from}${join}${edge.to} ${num(edge.weight)}` : `${edge.from}${join}${edge.to}`;
}

/** An example edge in the form this page wants, for error messages. */
function example(rules: Rules): string {
  const join = rules.kinds === 'directed' ? '>' : '-';
  return rules.weighted ? `A${join}B:4` : `A${join}B`;
}

/**
 * Reads "A-B:4, B>C:2" into a graph, or explains what is wrong and what to
 * type instead. Commas, semicolons and new lines all separate edges.
 */
export function parseGraph(text: string, rules: Rules): { graph?: Graph; error?: string } {
  const maxNodes = rules.maxNodes ?? MAX_NODES;
  const maxEdges = rules.maxEdges ?? MAX_EDGES;
  const sample = example(rules);
  const parts = text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return { error: `Enter some edges, for example "${sample}, ${sample.replace('A', 'C')}".` };
  if (parts.length > maxEdges) return { error: `Use at most ${maxEdges} edges. This list has ${parts.length}.` };

  const edges: Edge[] = [];
  const names = new Set<string>();
  for (const part of parts) {
    // Two letters, a dash or an arrow between them, and an optional weight after a colon.
    // The unicode minus sign is accepted too, in case the text was copied from the page.
    const match = part.replace(/−/g, '-').match(/^([a-z])\s*(->|>|-|–)\s*([a-z])\s*(?::\s*(-?\s*\d+))?$/i);
    if (!match) return { error: `"${part}" is not an edge. Write two letters joined by ${joinWords(rules)}, for example "${sample}".` };
    const from = match[1].toUpperCase();
    const to = match[3].toUpperCase();
    const directed = match[2].includes('>');
    if (from === to) return { error: `"${part}" joins ${from} to itself. Use two different letters.` };
    if (directed && rules.kinds === 'undirected') {
      return { error: `"${part}" has an arrow, but this page uses edges that go both ways. Write it with a dash, for example "${from}-${to}${rules.weighted ? ':4' : ''}".` };
    }
    if (!directed && rules.kinds === 'directed') {
      return { error: `"${part}" has no direction. Write an arrow with ">", for example "${from}>${to}${rules.weighted ? ':4' : ''}".` };
    }

    let weight = 1;
    if (match[4] !== undefined) {
      if (!rules.weighted) return { error: `"${part}" has a weight, but this page does not use weights. Write just "${from}${directed ? '>' : '-'}${to}".` };
      weight = Number(match[4].replace(/\s/g, ''));
      if (Math.abs(weight) > MAX_WEIGHT) return { error: `"${part}": keep weights between ${num(rules.minWeight)} and ${MAX_WEIGHT}.` };
      if (weight < rules.minWeight) return { error: `"${part}": ${rules.belowMin ?? `weights must be ${rules.minWeight} or more.`}` };
      if (weight < 0 && !directed && rules.refuseNegativeUndirected) {
        return {
          error: `"${part}" goes both ways with a negative weight, so going ${from} to ${to} and straight back is already a negative cycle. Give it a direction, for example "${from}>${to}:${weight}".`,
        };
      }
    } else if (rules.weighted) {
      return { error: `"${part}" needs a weight. Add it after a colon, for example "${from}${directed ? '>' : '-'}${to}:4".` };
    }

    // Two edges on the same pair of nodes would be drawn on top of each other.
    // The only pair allowed is A>B with B>A: they are drawn as two curves.
    const clash = edges.find((edge) => {
      const same = edge.from === from && edge.to === to;
      const flipped = edge.from === to && edge.to === from;
      if (!same && !flipped) return false;
      // An edge that goes both ways clashes with anything on the pair; two arrows only when they point the same way.
      return !directed || !edge.directed || same;
    });
    if (clash) return { error: `"${part}" joins the same two nodes as an earlier edge. Keep one edge for each pair of nodes.` };

    edges.push({ id: edges.length, from, to, weight, directed });
    names.add(from);
    names.add(to);
  }
  if (names.size > maxNodes) return { error: `Use at most ${maxNodes} different nodes. This list has ${names.size}.` };

  return { graph: { nodes: [...names].sort(), edges, weighted: rules.weighted } };
}

function joinWords(rules: Rules): string {
  const join = rules.kinds === 'directed' ? 'an arrow ">"' : rules.kinds === 'undirected' ? 'a dash' : 'a dash or an arrow ">"';
  return rules.weighted ? `${join}, then a colon and a weight` : join;
}

/** Every arc, in the order the edges were typed. An edge that goes both ways gives its two arcs one after the other. */
export function arcsOf(graph: Graph): Arc[] {
  const arcs: Arc[] = [];
  for (const edge of graph.edges) {
    arcs.push({ from: edge.from, to: edge.to, weight: edge.weight, edge: edge.id });
    if (!edge.directed) arcs.push({ from: edge.to, to: edge.from, weight: edge.weight, edge: edge.id });
  }
  return arcs;
}

/** The arcs leaving each node, sorted by the node they lead to. */
export function outgoing(graph: Graph): Record<string, Arc[]> {
  const out: Record<string, Arc[]> = {};
  for (const node of graph.nodes) out[node] = [];
  for (const arc of arcsOf(graph)) out[arc.from].push(arc);
  for (const node of graph.nodes) out[node].sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : a.edge - b.edge));
  return out;
}

/** The arcs coming into each node, sorted by the node they come from. */
export function incoming(graph: Graph): Record<string, Arc[]> {
  const into: Record<string, Arc[]> = {};
  for (const node of graph.nodes) into[node] = [];
  for (const arc of arcsOf(graph)) into[arc.to].push(arc);
  for (const node of graph.nodes) into[node].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.edge - b.edge));
  return into;
}

/* ---------- what a step puts on the picture ---------- */

/**
 * How a node is filled. idle = not reached; wait = reached, waiting (in a
 * queue); current = being worked on; done = finished; danger = wrong or
 * stuck; k = the stop Floyd-Warshall is trying; group0 to group3 = which
 * group (set or component) a node belongs to.
 */
export type NodeFill = 'idle' | 'wait' | 'current' | 'done' | 'danger' | 'k' | 'group0' | 'group1' | 'group2' | 'group3';

/** A ring round a node: being looked at, or its value just changed. */
export type NodeRing = 'look' | 'changed';

/**
 * How an edge is drawn. look = being followed now; tree = part of the
 * answer; candidate = could still be used (best known way, or in the
 * queue); reject = turned down in this step; cycle = part of a cycle that
 * spoils the answer; faded = used up or no longer useful; via = a path
 * through the stop k; group0 to group3 = inside one group.
 */
export type EdgeMark = 'idle' | 'look' | 'tree' | 'candidate' | 'reject' | 'cycle' | 'faded' | 'via' | 'group0' | 'group1' | 'group2' | 'group3';

export interface GraphView {
  fill: Record<string, NodeFill>;
  ring?: Record<string, NodeRing>;
  /** A short word or number shown under the node: a distance, an in-degree ... */
  label?: Record<string, string>;
  /** One mark per edge, by edge id. */
  edge: EdgeMark[];
  /** The edge being followed and the node it is followed from, so an edge that goes both ways can show which way. */
  focus?: { edge: number; from: string };
  /** Draw every arrow pointing the other way (the reversed graph). */
  reversed?: boolean;
}

/** The four colours used for groups, in the order they are handed out. */
export const GROUPS = ['group0', 'group1', 'group2', 'group3'] as const;
export type GroupMark = (typeof GROUPS)[number];
export const groupMark = (index: number): GroupMark => GROUPS[index % GROUPS.length];

/** A picture where nothing has happened yet. */
export function blankView(graph: Graph): GraphView {
  const fill: Record<string, NodeFill> = {};
  for (const node of graph.nodes) fill[node] = 'idle';
  return { fill, edge: graph.edges.map(() => 'idle') };
}

/** Finds the edge that runs from one node to another (either way for an edge that goes both ways). */
export function edgeBetween(graph: Graph, from: string, to: string): Edge | undefined {
  return graph.edges.find((edge) => (edge.from === from && edge.to === to) || (!edge.directed && edge.from === to && edge.to === from));
}

/** Every node that can be reached from `start` by following arcs. */
export function reachableFrom(graph: Graph, start: string): Set<string> {
  const out = outgoing(graph);
  const seen = new Set([start]);
  const todo = [start];
  while (todo.length > 0) {
    const node = todo.pop()!;
    for (const arc of out[node]) {
      if (!seen.has(arc.to)) {
        seen.add(arc.to);
        todo.push(arc.to);
      }
    }
  }
  return seen;
}

/** "A", "A and B", "A, B and C". */
export function listWords(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/* ---------- layout ---------- */

/** Sizes in the drawing's own units. The picture is scaled to fill its box. */
export const WIDTH = 760;
export const HEIGHT = 430;

export type Point = [x: number, y: number];

/** A ready-made graph, with a hand-placed position for every node. */
export interface Preset {
  label: string;
  edges: string;
  /** The node to start from, on pages that have one. */
  start?: string;
  positions: Record<string, Point>;
}

/** Custom graphs have no hand-placed positions, so their nodes go round an oval. */
export function circleLayout(nodes: string[]): Record<string, Point> {
  const positions: Record<string, Point> = {};
  nodes.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    positions[node] = [WIDTH / 2 + 290 * Math.cos(angle), HEIGHT / 2 - 12 + 150 * Math.sin(angle)];
  });
  return positions;
}

/** Keeps the hand-placed positions while every node still has one, so editing a weight does not move anything. */
export function layoutFor(nodes: string[], positions: Record<string, Point> | undefined): Record<string, Point> {
  if (positions && nodes.every((node) => positions[node])) return positions;
  return circleLayout(nodes);
}
