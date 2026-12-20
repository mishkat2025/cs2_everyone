// The preview for the two graph walks: six nodes, coloured by the walk's own steps. Breadth-first search
// spreads out from A one ring at a time; depth-first search runs along one path to the far end and comes back
// along the other. The colours are the ones the full page uses: yellow for the node being worked on, blue for
// nodes waiting in the queue or on the stack, green for visited nodes and for the edges the walk used.

import { parseGraph, traversals, type GraphStep } from '../../graphs/traversals';
import type { PreviewKit } from '../index';
import { Canvas, Dot, Line, type Tone } from '../parts';

export const ids = ['bfs', 'dfs'];

/**
 * A start node, two branches of two nodes each, and one node that joins them again. Small enough to read, and
 * the two walks visit it in clearly different orders: by rings (A B C D E F) or round the loop (A B D F E C).
 */
export const EDGES = 'A-B, A-C, B-D, C-E, D-F, E-F';
export const START = 'A';

/** Where each node sits: the start on the left, then one column for every step further away from it. */
const PLACES: Record<string, [number, number]> = {
  A: [13, 28],
  B: [31, 14],
  C: [31, 42],
  D: [49, 14],
  E: [49, 42],
  F: [67, 28],
};

export interface TraversalsFrame {
  kind: 'walk';
  nodes: { name: string; tone: Tone }[];
  edges: { a: string; b: string; tone: Tone }[];
  /** The nodes visited so far, in order. */
  order: string[];
  /** The nodes waiting in the queue or on the stack. */
  waiting: string[];
}

const sameEdge = (a: [string, string], b: [string, string]) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);

function frames(id: string): TraversalsFrame[] | undefined {
  const traversal = traversals.find((one) => one.id === id);
  if (!traversal || !ids.includes(id)) return undefined;
  const { graph, edges } = parseGraph(EDGES);
  if (!graph || !edges) return undefined;
  const steps = traversal.run(graph, START);
  const names = Object.keys(graph);

  const frameOf = (step: GraphStep): TraversalsFrame => ({
    kind: 'walk',
    nodes: names.map((name) => ({
      name,
      tone: step.current === name ? 'look' : step.order.includes(name) ? 'done' : step.frontier.includes(name) ? 'plain' : 'idle',
    })),
    edges: edges.map((edge) => ({
      a: edge[0],
      b: edge[1],
      tone: step.edge && sameEdge(step.edge, edge) ? 'look' : step.tree.some((used) => sameEdge(used, edge)) ? 'done' : 'idle',
    })),
    order: step.order,
    waiting: step.frontier,
  });

  // One frame for each node visited: the last step before the next node is taken, so the picture shows the
  // node and the neighbours it put in the queue or on the stack. The run's first step opens (nothing visited
  // yet) and its last step closes (everything visited, nothing waiting).
  const picked: GraphStep[] = [];
  for (let visited = 0; visited <= names.length; visited++) {
    // (A step that has already taken the next node from the stack, but not yet visited it, belongs to that node.)
    const last = steps.filter((step) => step.order.length === visited && (step.current === undefined || step.current === step.order[visited - 1])).pop();
    if (last) picked.push(last);
  }
  return picked.map(frameOf);
}

function Walk({ frame }: { frame: TraversalsFrame }) {
  return (
    <Canvas>
      {frame.edges.map((edge) => (
        <Line key={`${edge.a}-${edge.b}`} from={PLACES[edge.a]} to={PLACES[edge.b]} tone={edge.tone} width={edge.tone === 'idle' ? 2 : 2.5} />
      ))}
      {frame.nodes.map((node) => (
        <Dot key={node.name} x={PLACES[node.name][0]} y={PLACES[node.name][1]} r={6.5} tone={node.tone} text={node.name} />
      ))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as TraversalsFrame;
  switch (one.kind) {
    case 'walk':
      return <Walk frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
