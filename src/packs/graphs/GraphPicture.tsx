// The picture every page in this pack shares: nodes as circles, edges as
// lines with their weights, arrowheads on one-way edges, a short label under
// each node, and the colours a step gives each of them.

import { useMemo } from 'react';
import type { Edge, EdgeMark, Graph, GraphView, NodeFill, NodeRing, Point } from './graph';
import { HEIGHT, WIDTH, num } from './graph';

const RADIUS = 25;
const ARROW_LENGTH = 15;
const ARROW_HALF_WIDTH = 7.5;
/** How far apart A>B and B>A bend, so both can be seen. */
const BEND = 26;

const nodeFill: Record<NodeFill, string> = {
  idle: 'var(--raised)',
  wait: 'var(--plain)',
  current: 'var(--compare)',
  done: 'var(--done)',
  danger: 'var(--danger)',
  k: 'var(--violet)',
  group0: 'var(--violet)',
  group1: 'var(--cyan)',
  group2: 'var(--cipher)',
  group3: 'var(--plain)',
};

const ringStroke: Record<NodeRing, string> = {
  look: 'var(--compare)',
  changed: 'var(--swap)',
};

const edgeStroke: Record<EdgeMark, string> = {
  idle: 'var(--line-strong)',
  look: 'var(--compare)',
  tree: 'var(--done)',
  candidate: 'var(--plain)',
  reject: 'var(--swap)',
  cycle: 'var(--danger)',
  faded: 'var(--line-strong)',
  via: 'var(--cyan)',
  group0: 'var(--violet)',
  group1: 'var(--cyan)',
  group2: 'var(--cipher)',
  group3: 'var(--plain)',
};

const edgeWidth: Record<EdgeMark, number> = {
  idle: 2.5,
  look: 5.5,
  tree: 5.5,
  candidate: 4,
  reject: 4.5,
  cycle: 5.5,
  faded: 2,
  via: 5,
  group0: 4.5,
  group1: 4.5,
  group2: 4.5,
  group3: 4.5,
};

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const scale = (a: Point, k: number): Point => [a[0] * k, a[1] * k];
const unit = (a: Point): Point => {
  const length = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / length, a[1] / length];
};

/** Where an edge runs, and its arrowhead if it has one. */
interface Shape {
  path: string;
  arrow?: string;
}

/** The control point of an edge's curve. A straight edge has it half way, which makes the curve a straight line. */
function controlOf(a: Point, b: Point, bent: boolean): Point {
  const along = unit(sub(b, a));
  const right: Point = [-along[1], along[0]];
  return bent ? add(scale(add(a, b), 0.5), scale(right, BEND * 2)) : scale(add(a, b), 0.5);
}

/** The point a fraction t of the way along the curve from a to b. */
function pointAt(a: Point, control: Point, b: Point, t: number): Point {
  const s = 1 - t;
  return [s * s * a[0] + 2 * s * t * control[0] + t * t * b[0], s * s * a[1] + 2 * s * t * control[1] + t * t * b[1]];
}

/**
 * How far from a node's centre an arrow arriving along `direction` must
 * stop. Normally just outside the circle, but an arrow that comes up from
 * below would run under the label box, so it stops at the box instead.
 */
function stopDistance(centre: Point, direction: Point, labelWidth: number): number {
  let stop = RADIUS + 1;
  if (labelWidth === 0) return stop;
  for (let t = RADIUS + 1; t < RADIUS + 80; t++) {
    const [x, y] = sub(centre, scale(direction, t));
    const below = y - centre[1];
    if (Math.abs(x - centre[0]) <= labelWidth / 2 + 2 && below >= RADIUS + 7 && below <= RADIUS + 33) stop = t + 2;
  }
  return stop;
}

/**
 * Works out the line for one edge. `head` is the node the arrow points at,
 * or undefined for no arrow. A bent edge curves to its own right. The label
 * widths are those of the boxes under the two nodes, or 0 for none.
 */
function shapeOf(a: Point, b: Point, bent: boolean, head: 'a' | 'b' | undefined, labelA: number, labelB: number): Shape {
  const control = controlOf(a, b, bent);
  // The directions the line leaves a and arrives at b.
  const outOfA = unit(sub(control, a));
  const intoB = unit(sub(b, control));
  let start = add(a, scale(outOfA, head === 'a' ? stopDistance(a, scale(outOfA, -1), labelA) : RADIUS + 1));
  let end = sub(b, scale(intoB, head === 'b' ? stopDistance(b, intoB, labelB) : RADIUS + 1));
  let arrow: string | undefined;
  if (head === 'b') {
    const tip = end;
    end = sub(tip, scale(intoB, ARROW_LENGTH - 1));
    arrow = triangle(tip, intoB);
  } else if (head === 'a') {
    const tip = start;
    start = add(tip, scale(outOfA, ARROW_LENGTH - 1));
    arrow = triangle(tip, scale(outOfA, -1));
  }
  const path = bent
    ? `M ${start[0]} ${start[1]} Q ${control[0]} ${control[1]} ${end[0]} ${end[1]}`
    : `M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`;
  return { path, arrow };
}

/** An arrowhead with its tip at `tip`, pointing along `direction`. */
function triangle(tip: Point, direction: Point): string {
  const base = sub(tip, scale(direction, ARROW_LENGTH));
  const side: Point = [-direction[1] * ARROW_HALF_WIDTH, direction[0] * ARROW_HALF_WIDTH];
  const left = add(base, side);
  const right = sub(base, side);
  return `${tip[0]},${tip[1]} ${left[0]},${left[1]} ${right[0]},${right[1]}`;
}

/** Which end of an edge gets the arrowhead in this step, if any. */
function headOf(edge: Edge, view: GraphView | undefined): 'a' | 'b' | undefined {
  if (edge.directed) return view?.reversed ? 'a' : 'b';
  // An edge that goes both ways shows a direction only while it is being followed.
  if (view?.focus?.edge === edge.id) return view.focus.from === edge.from ? 'b' : 'a';
  return undefined;
}

/** A rough width for a short line of monospaced text. */
const textWidth = (text: string, size: number) => text.length * size * 0.62;
const weightWidth = (text: string) => Math.max(26, textWidth(text, 15) + 12);
const labelWidth = (text: string | undefined) => (text ? Math.max(30, textWidth(text, 14) + 12) : 0);

/** Is this pair of A>B and B>A, drawn as two curves? */
const isBent = (graph: Graph, edge: Edge) =>
  edge.directed && graph.edges.some((other) => other.directed && other.from === edge.to && other.to === edge.from);

/**
 * Where each weight goes. Half way along is best, but where edges cross
 * (the middle of a circle layout, say) two numbers would land on top of
 * each other, so a weight slides along its edge until it has room.
 */
function placeWeights(graph: Graph, positions: Record<string, Point>): Map<number, Point> {
  const places = new Map<number, Point>();
  const taken: { x: number; y: number; width: number }[] = [];
  for (const edge of graph.edges) {
    const a = positions[edge.from];
    const b = positions[edge.to];
    const control = controlOf(a, b, isBent(graph, edge));
    const width = weightWidth(num(edge.weight));
    let place = pointAt(a, control, b, 0.5);
    for (const t of [0.5, 0.4, 0.6, 0.32, 0.68, 0.26, 0.74]) {
      const [x, y] = pointAt(a, control, b, t);
      const onLabel = taken.some((other) => Math.abs(other.x - x) < (other.width + width) / 2 + 3 && Math.abs(other.y - y) < 27);
      // Keep clear of the circles and of the labels drawn under them.
      const onNode = graph.nodes.some((node) => {
        const [nx, ny] = positions[node];
        return Math.abs(nx - x) < width / 2 + RADIUS + 2 && y - ny > -RADIUS - 14 && y - ny < RADIUS + 44;
      });
      if (!onLabel && !onNode) {
        place = [x, y];
        break;
      }
    }
    taken.push({ x: place[0], y: place[1], width });
    places.set(edge.id, place);
  }
  return places;
}

export function GraphPicture({
  graph,
  positions,
  view,
  label,
}: {
  graph: Graph;
  positions: Record<string, Point>;
  /** What the current step shows. Left out before the first step: everything plain. */
  view?: GraphView;
  /** Read by screen readers: what the picture shows right now. */
  label: string;
}) {
  const markOf = (edge: Edge): EdgeMark => view?.edge[edge.id] ?? 'idle';
  // Plain edges first, so the coloured ones are drawn on top of them.
  const order = [...graph.edges].sort((x, y) => Number(markOf(x) !== 'idle') - Number(markOf(y) !== 'idle'));
  const shapes = new Map<number, Shape>();
  for (const edge of graph.edges) {
    const [labelA, labelB] = [labelWidth(view?.label?.[edge.from]), labelWidth(view?.label?.[edge.to])];
    shapes.set(edge.id, shapeOf(positions[edge.from], positions[edge.to], isBent(graph, edge), headOf(edge, view), labelA, labelB));
  }
  // The weights stay put from step to step, so they are placed once per graph.
  const weights = useMemo(() => placeWeights(graph, positions), [graph, positions]);

  return (
    <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line px-2 py-3 sm:px-3">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full max-w-5xl min-w-80" role="img" aria-label={label}>
        {order.map((edge) => {
          const mark = markOf(edge);
          const shape = shapes.get(edge.id)!;
          const colour = edgeStroke[mark];
          return (
            <g key={`edge-${edge.id}`} opacity={mark === 'faded' ? 0.55 : 1}>
              <path
                d={shape.path}
                fill="none"
                stroke={colour}
                strokeWidth={edgeWidth[mark]}
                strokeLinecap="round"
                strokeDasharray={mark === 'reject' ? '8 7' : mark === 'faded' ? '4 7' : undefined}
                style={{ transition: 'stroke 0.2s, stroke-width 0.2s' }}
              />
              {shape.arrow && <polygon points={shape.arrow} fill={colour} style={{ transition: 'fill 0.2s' }} />}
            </g>
          );
        })}

        {/* The weights go on top of every line, so no line runs through a number. */}
        {graph.weighted &&
          graph.edges.map((edge) => {
            const mark = markOf(edge);
            const [x, y] = weights.get(edge.id)!;
            const text = num(edge.weight);
            const width = weightWidth(text);
            return (
              <g key={`weight-${edge.id}`} opacity={mark === 'faded' ? 0.6 : 1}>
                <rect
                  x={x - width / 2}
                  y={y - 12}
                  width={width}
                  height={24}
                  rx={3}
                  fill="var(--surface)"
                  stroke={mark === 'idle' || mark === 'faded' ? 'var(--line-strong)' : edgeStroke[mark]}
                  strokeWidth={mark === 'idle' || mark === 'faded' ? 1 : 2}
                  style={{ transition: 'stroke 0.2s' }}
                />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={15} fontWeight={600} fill="var(--ink)">
                  {text}
                </text>
              </g>
            );
          })}

        {graph.nodes.map((node) => {
          const [x, y] = positions[node];
          const fill = view?.fill[node] ?? 'idle';
          const ring = view?.ring?.[node];
          const under = view?.label?.[node];
          const underWidth = labelWidth(under);
          return (
            <g key={`node-${node}`}>
              {ring && <circle cx={x} cy={y} r={RADIUS + 7} fill="none" stroke={ringStroke[ring]} strokeWidth={3.5} />}
              <circle cx={x} cy={y} r={RADIUS} fill={nodeFill[fill]} stroke="var(--line-strong)" strokeWidth={2} style={{ transition: 'fill 0.2s' }} />
              <text
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={22}
                fontWeight={700}
                fill={fill === 'idle' ? 'var(--ink)' : 'var(--on-signal)'}
              >
                {node}
              </text>
              {under && (
                <g>
                  <rect
                    x={x - underWidth / 2}
                    y={y + RADIUS + 9}
                    width={underWidth}
                    height={22}
                    rx={3}
                    fill="var(--sunken)"
                    stroke={ring ? ringStroke[ring] : 'var(--line)'}
                    strokeWidth={ring ? 2 : 1}
                  />
                  <text
                    x={x}
                    y={y + RADIUS + 20}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="var(--font-mono)"
                    fontSize={14}
                    fontWeight={600}
                    fill="var(--ink)"
                  >
                    {under}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
