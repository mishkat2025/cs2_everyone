// The previews for the graph pack: a small graph (or, for Floyd-Warshall, a small table) coloured by the
// topic's own steps.
//
// Six of the seven pictures are a handful of nodes joined by lines. The shortest-path and spanning-tree
// topics share one stage, four nodes at the corners of a box with one diagonal, so they can be told apart
// by what happens on it and not by its shape:
//   - Dijkstra and Bellman-Ford write the distance found so far inside each node, and the edges of the
//     shortest-path tree turn green;
//   - Prim and Kruskal leave the nodes empty and turn the edges they take green, the one they refuse pink.
// Topological sort and strongly connected components have arrows and a letter in each node.
// Floyd-Warshall is a four by four table of distances that fills in and shrinks.

import { runBellmanFord, bellmanFordRules } from '../../packs/graphs/bellmanFord';
import { dijkstraRules, runDijkstra } from '../../packs/graphs/dijkstra';
import { floydRules, runFloydWarshall, type FloydStep } from '../../packs/graphs/floydWarshall';
import { num, parseGraph, type EdgeMark, type Graph, type GraphView, type NodeFill, type Rules } from '../../packs/graphs/graph';
import { runKruskal } from '../../packs/graphs/kruskal';
import { runPrim, spanningRules } from '../../packs/graphs/prim';
import { runKosaraju } from '../../packs/graphs/scc';
import { directedRules, runTopoSort } from '../../packs/graphs/topoSort';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, Label, Line, PAD, fill, slots, type Tone } from '../parts';

export const ids = ['topological-sort', 'strongly-connected-components', 'dijkstra', 'bellman-ford', 'floyd-warshall', 'prim', 'kruskal'];

type Place = [x: number, y: number];

/** The fixed input of one topic: the edges as a visitor would type them, and where the nodes go in the picture. */
interface Stage {
  edges: string;
  rules: Rules;
  start?: string;
  places: Record<string, Place>;
  /** The size of a node. */
  r: number;
  /** What is written inside a node: its letter, the number the step puts under it, or nothing. */
  inside: 'letter' | 'label' | 'none';
}

// The four corners of a box. The only edges used are the four sides and the diagonal from A to C.
const BOX: Record<string, Place> = { A: [12, 15], B: [68, 15], C: [68, 41], D: [12, 41] };

/** Where the weight of each edge of the box is written, by the two letters it joins. */
const WEIGHT_AT: Record<string, { x: number; y: number; anchor: 'start' | 'middle' | 'end' }> = {
  AB: { x: 40, y: 12, anchor: 'middle' },
  CD: { x: 40, y: 50, anchor: 'middle' },
  AD: { x: 16, y: 31, anchor: 'start' },
  BC: { x: 64, y: 31, anchor: 'end' },
  AC: { x: 34, y: 36, anchor: 'middle' },
};

export const STAGES: Record<string, Stage> = {
  // A diamond with a tail: B and C both have to wait for A, and D for both of them. D sits well clear of E so
  // the last arrow has a visible shaft and not just a head.
  'topological-sort': {
    edges: 'A>B, A>C, B>D, C>D, D>E',
    rules: directedRules,
    places: { A: [12, 28], B: [29, 12], C: [29, 44], D: [47, 28], E: [68, 28] },
    r: 6,
    inside: 'letter',
  },
  // A loop of three and a loop of two, joined by one arrow that only goes one way: two components.
  'strongly-connected-components': {
    edges: 'A>B, B>C, C>A, C>D, D>E, E>D',
    rules: directedRules,
    places: { A: [12, 28], B: [30, 13], C: [30, 43], D: [50, 43], E: [68, 18] },
    r: 6,
    inside: 'letter',
  },
  // The direct edges to B and C are not the shortest way: both distances are lowered once.
  dijkstra: { edges: 'A-B:5, A-D:1, D-C:2, A-C:4, C-B:1', rules: dijkstraRules, start: 'A', places: BOX, r: 6, inside: 'label' },
  // One negative edge, listed first so that it cannot help until the second pass.
  'bellman-ford': { edges: 'C>B:-2, A>B:5, A>C:3, A>D:2, C>D:1', rules: bellmanFordRules, start: 'A', places: BOX, r: 6, inside: 'label' },
  // The three cheapest edges close a loop, so both algorithms have to turn one edge down.
  prim: { edges: 'A-B:1, A-C:2, B-C:3, C-D:4, D-A:5', rules: spanningRules, start: 'A', places: BOX, r: 5, inside: 'none' },
  kruskal: { edges: 'A-B:1, A-C:2, B-C:3, C-D:4, D-A:5', rules: spanningRules, places: BOX, r: 5, inside: 'none' },
};

/** A ring of four with one shortcut. Every distance stays a single digit, so the table can show them. */
export const FLOYD_EDGES = 'A>B:3, B>C:2, C>D:1, A>C:6, D>A:3';

interface NodeDot {
  id: string;
  x: number;
  y: number;
  r: number;
  tone: Tone;
  text?: string;
}

interface Link {
  id: number;
  from: string;
  to: string;
  tone: Tone;
  /** Drawn with an arrowhead. */
  directed: boolean;
  /** There is an arrow the other way on the same two nodes: the two are drawn side by side. */
  paired: boolean;
  /** Turned down in this step. */
  dashed: boolean;
  /** Used up: drawn dim. */
  faded: boolean;
  weight?: { x: number; y: number; anchor: 'start' | 'middle' | 'end'; text: string };
}

interface GraphFrame {
  kind: 'graph';
  nodes: NodeDot[];
  links: Link[];
  /** Every arrow points the other way (the second pass of the components search). */
  reversed: boolean;
}

interface Cell {
  row: number;
  col: number;
  tone: Tone;
  /** The distance, or nothing while there is no route yet. */
  text?: string;
}

interface TableFrame {
  kind: 'table';
  size: number;
  cells: Cell[];
}

export type GraphsFrame = GraphFrame | TableFrame;

// The colours of the full pages, in the words the previews share.
const nodeTone: Record<NodeFill, Tone> = {
  idle: 'idle',
  wait: 'plain',
  current: 'look',
  done: 'done',
  danger: 'danger',
  k: 'accent',
  group0: 'accent',
  group1: 'cipher',
  group2: 'plain',
  group3: 'move',
};
const edgeTone: Record<EdgeMark, Tone> = {
  idle: 'idle',
  look: 'look',
  tree: 'done',
  candidate: 'plain',
  reject: 'move',
  cycle: 'danger',
  faded: 'faint',
  via: 'accent',
  group0: 'accent',
  group1: 'cipher',
  group2: 'plain',
  group3: 'move',
};

/** One step's marks, put on the stage. */
function graphFrame(stage: Stage, graph: Graph, view: GraphView): GraphFrame {
  const nodes = graph.nodes.map((id): NodeDot => {
    const ring = view.ring?.[id];
    return {
      id,
      x: stage.places[id][0],
      y: stage.places[id][1],
      r: stage.r,
      // A node whose value just changed is pink, one being looked at is yellow, as the rings on the page say.
      tone: ring === 'changed' ? 'move' : ring === 'look' ? 'look' : nodeTone[view.fill[id]],
      text: stage.inside === 'letter' ? id : stage.inside === 'label' ? view.label?.[id] : undefined,
    };
  });
  const links = graph.edges.map((edge): Link => {
    const mark = view.edge[edge.id];
    const at = WEIGHT_AT[[edge.from, edge.to].sort().join('')];
    return {
      id: edge.id,
      from: edge.from,
      to: edge.to,
      tone: edgeTone[mark],
      directed: edge.directed,
      paired: graph.edges.some((other) => other.from === edge.to && other.to === edge.from),
      dashed: mark === 'reject',
      faded: mark === 'faded',
      weight: graph.weighted && at ? { ...at, text: num(edge.weight) } : undefined,
    };
  });
  return { kind: 'graph', nodes, links, reversed: view.reversed === true };
}

/** The table after one step: the pair being compared, the two cells it is compared with, and what is known. */
function tableFrame(step: FloydStep, last: boolean): TableFrame {
  const size = step.dist.length;
  const cells: Cell[] = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const value = step.dist[row][col];
      const known = value < Infinity;
      let tone: Tone = known ? 'idle' : 'faint';
      // A node is always 0 away from itself: the diagonal is left blank so the eye goes to the rest.
      if (row === col) tone = 'faint';
      else if (last && known) tone = 'done';
      else if (row === step.i && col === step.j) tone = step.improved ? 'move' : 'look';
      else if (step.k !== undefined && step.i !== undefined && ((row === step.i && col === step.k) || (row === step.k && col === step.j))) tone = 'accent';
      cells.push({ row, col, tone, text: row !== col && known ? num(value) : undefined });
    }
  }
  return { kind: 'table', size, cells };
}

/** Drops a frame that looks exactly like the one before it (a step that only explains), so each frame shows a change. */
function changesOnly<T>(items: T[]): T[] {
  return items.filter((item, at) => at === 0 || JSON.stringify(item) !== JSON.stringify(items[at - 1]));
}

/** The marks of every step of a topic's own run on its fixed input. */
function viewsOf(id: string, graph: Graph, start: string | undefined): GraphView[] {
  switch (id) {
    case 'topological-sort':
      return runTopoSort(graph).steps.map((step) => step.view);
    case 'strongly-connected-components':
      return runKosaraju(graph).steps.map((step) => step.view);
    case 'dijkstra':
      return runDijkstra(graph, start!).steps.map((step) => step.view);
    case 'bellman-ford':
      return runBellmanFord(graph, start!).steps.map((step) => step.view);
    case 'prim':
      return runPrim(graph, start!).steps.map((step) => step.view);
    default:
      return runKruskal(graph).steps.map((step) => step.view);
  }
}

function frames(id: string): GraphsFrame[] | undefined {
  if (id === 'floyd-warshall') {
    const { steps } = runFloydWarshall(parseGraph(FLOYD_EDGES, floydRules).graph!);
    return sample(changesOnly(steps.map((step, at) => tableFrame(step, at === steps.length - 1))));
  }
  const stage = STAGES[id];
  if (!stage) return undefined;
  const graph = parseGraph(stage.edges, stage.rules).graph!;
  return sample(changesOnly(viewsOf(id, graph, stage.start).map((view) => graphFrame(stage, graph, view))));
}

const tidy = (value: number) => Math.round(value * 10) / 10;

/** One edge: a line from the rim of one node to the rim of the other, with an arrowhead if it has a direction. */
function LinkLine({ link, from, to }: { link: Link; from: NodeDot; to: NodeDot }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  // Two arrows on the same pair of nodes each move a little to their own right, so both can be seen.
  const aside = link.paired ? 2.5 : 0;
  const sx = -uy * aside;
  const sy = ux * aside;
  const start: Place = [tidy(from.x + ux * from.r + sx), tidy(from.y + uy * from.r + sy)];
  const gap = to.r + (link.directed ? 1 : 0);
  const tip: Place = [to.x - ux * gap + sx, to.y - uy * gap + sy];
  const base: Place = [tip[0] - ux * 4, tip[1] - uy * 4];
  const opacity = link.faded ? 0.5 : 1;
  // Two units wide for every edge, so even a grey one reads at 80 by 56 pixels; a used-up edge is dimmed instead.
  const width = 2;
  if (!link.directed) return <Line from={start} to={[tidy(tip[0]), tidy(tip[1])]} tone={link.tone} width={width} dashed={link.dashed} opacity={opacity} />;
  const head = [tip, [base[0] - uy * 2.2, base[1] + ux * 2.2], [base[0] + uy * 2.2, base[1] - ux * 2.2]].map(([x, y]) => `${tidy(x)},${tidy(y)}`).join(' ');
  return (
    <>
      <Line from={start} to={[tidy(base[0]), tidy(base[1])]} tone={link.tone} width={width} dashed={link.dashed} opacity={opacity} />
      <polygon points={head} className={`preview-colour ${fill[link.tone]}`} style={{ opacity }} />
    </>
  );
}

function GraphDrawing({ frame }: { frame: GraphFrame }) {
  const byId = new Map(frame.nodes.map((node) => [node.id, node]));
  return (
    <>
      {frame.links.map((link) => {
        const from = byId.get(frame.reversed ? link.to : link.from)!;
        const to = byId.get(frame.reversed ? link.from : link.to)!;
        return <LinkLine key={link.id} link={link} from={from} to={to} />;
      })}
      {frame.links.map(
        (link) =>
          link.weight && (
            <Label key={link.id} x={link.weight.x} y={link.weight.y} anchor={link.weight.anchor} text={link.weight.text} tone={link.tone} size={7} opacity={link.faded ? 0.5 : 1} />
          ),
      )}
      {frame.nodes.map((node) => (
        <Dot key={node.id} x={node.x} y={node.y} r={node.r} tone={node.tone} text={node.text} />
      ))}
    </>
  );
}

function TableDrawing({ frame }: { frame: TableFrame }) {
  const gap = 2;
  const columns = slots(frame.size, gap);
  const height = (56 - 2 * PAD - gap * (frame.size - 1)) / frame.size;
  return (
    <>
      {frame.cells.map((cell) => (
        <Box key={`${cell.row}-${cell.col}`} x={columns.x(cell.col)} y={PAD + cell.row * (height + gap)} w={columns.width} h={height} tone={cell.tone} text={cell.text} size={7} />
      ))}
    </>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as GraphsFrame;
  return <Canvas>{one.kind === 'table' ? <TableDrawing frame={one} /> : <GraphDrawing frame={one} />}</Canvas>;
}

// At rest the answer shows (the tree, the groups, the finished table): it says more than a half-done search.
export const kit: PreviewKit = { frames, Picture, rest: 'last' };
