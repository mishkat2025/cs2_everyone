// The previews for the greedy and geometry topics. Each one is a miniature run of the topic's own trace:
//
//   Huffman coding       a code tree growing from its leaves, the two lightest trees joined each time
//   Activity selection   bars on a timeline, taken or passed over as the "room is free" line moves right
//   Fractional knapsack  items lined up best first, dropped into a bag, the last one cut to fit
//   Job scheduling       jobs dropping into the latest free time slot before their deadline
//   Convex hull          a path walking round a handful of points, giving up the corner that turns right
//   Closest pair         points split by a line, each half solved, then the narrow strip across the line

import { runActivity, makeActivities, type ActivityState } from '../../packs/greedy/activity';
import { runDivide, type CPoint } from '../../packs/greedy/closest';
import { nameItems, runFractional } from '../../packs/greedy/fractional';
import { depthOf, layoutForest, runHuffman, show } from '../../packs/greedy/huffman';
import { runHull, type Pt } from '../../packs/greedy/hull';
import { nameJobs, runJobs, type JobState } from '../../packs/greedy/jobs';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, HEIGHT, Line, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['huffman-coding', 'activity-selection', 'fractional-knapsack', 'job-scheduling', 'convex-hull', 'closest-pair'];

// ---------- The fixed inputs ----------

/** Four letters with four different counts, so the tree has a clear shape: the rare letters end up deepest. */
export const MESSAGE = 'aaaabbbccd';

/** Five activities, typed out of order, that overlap in a chain: the rule takes every other one. */
export const ACTIVITIES: [number, number][] = [
  [4, 7],
  [1, 4],
  [8, 10],
  [3, 5],
  [6, 9],
];

/** Three items whose best-first order differs from the typed order, and a bag that forces the last one to be cut. */
export const ITEMS = { weights: [4, 2, 3], values: [8, 10, 9] };
export const CAPACITY = 7;

/** Four jobs for three slots: two go straight in, one looks through two taken slots and is skipped, one fits at the end. */
export const JOBS = { deadlines: [2, 1, 2, 3], profits: [60, 50, 40, 20] };

/** Six points: five corners and one point inside, which the scan puts on the stack and then takes off again. */
export const HULL_POINTS: Pt[] = [
  { x: 40, y: 8 },
  { x: 70, y: 45 },
  { x: 8, y: 45 },
  { x: 90, y: 30 },
  { x: 80, y: 85 },
  { x: 25, y: 90 },
];

/** Six points, three on each side of the line, with the closest pair reaching across it: only the strip finds it. */
export const CLOSEST_POINTS: CPoint[] = [
  { x: 54, y: 46 },
  { x: 8, y: 75 },
  { x: 90, y: 38 },
  { x: 44, y: 40 },
  { x: 30, y: 25 },
  { x: 80, y: 20 },
];

// ---------- The frames ----------

export interface HuffmanFrame {
  kind: 'huffman';
  /** The nodes made so far, each at its place in the finished tree. */
  nodes: { id: number; text: string; column: number; depth: number; parent?: number; tone: Tone }[];
  /** How many leaves and levels the finished tree has. */
  leaves: number;
  levels: number;
}

export interface ActivityFrame {
  kind: 'activity';
  /** The latest finish time: the right edge of the timeline. */
  end: number;
  /** The activities top to bottom, in order of finish time. */
  rows: { id: number; start: number; finish: number; state: ActivityState; current: boolean }[];
  /** When the room becomes free. */
  last?: number;
}

export interface KnapsackFrame {
  kind: 'knapsack';
  capacity: number;
  /** The items left to right. `taken` is how much of the item's weight is in the bag. */
  items: { id: number; name: string; weight: number; taken: number; current: boolean }[];
  value: number;
}

export interface JobsFrame {
  kind: 'jobs';
  /** The jobs left to right, most profitable first. `slot` is set once the job is placed. */
  jobs: { id: number; name: string; state: JobState; current: boolean; slot?: number }[];
  /** How many time slots there are, and whether they have been made yet. */
  room: number;
  open: boolean;
  /** The slot being looked at. */
  looking?: number;
  profit: number;
}

export interface HullFrame {
  kind: 'hull';
  dots: { id: number; x: number; y: number; tone: Tone }[];
  lines: { a: number; b: number; tone: Tone; dashed: boolean }[];
  stack: number[];
  /** Whether the last point is joined back to the first. */
  closed: boolean;
}

export interface ClosestFrame {
  kind: 'closest';
  dots: { id: number; x: number; y: number; tone: Tone; dim: boolean }[];
  /** The dividing line, and half the width of the strip around it. */
  lineX?: number;
  reach?: number;
  /** The pair being measured, and the closest pair known. */
  pair?: [number, number];
  best?: [number, number];
  bestD2?: number;
}

export type GreedyFrame = HuffmanFrame | ActivityFrame | KnapsackFrame | JobsFrame | HullFrame | ClosestFrame;

function huffmanFrames(): HuffmanFrame[] {
  const trace = runHuffman(MESSAGE);
  // Every node appears where it will stay in the finished tree.
  const place = layoutForest(trace.nodes, [trace.root]);
  const parent = new Map<number, number>();
  for (const node of trace.nodes) {
    if (node.left !== undefined) parent.set(node.left, node.id);
    if (node.right !== undefined) parent.set(node.right, node.id);
  }
  const levels = depthOf(trace.nodes, trace.root);
  // The building of the tree: the queue of single letters, then each pick of two trees and their join.
  const building = trace.steps.filter((step) => step.kind === 'queue' || step.kind === 'pick' || step.kind === 'join');
  return sample(
    building.map((step) => ({
      kind: 'huffman' as const,
      leaves: trace.symbols.length,
      levels,
      nodes: trace.nodes.slice(0, step.made).map((node) => ({
        id: node.id,
        text: node.symbol !== undefined ? show(node.symbol) : String(node.weight),
        ...place.get(node.id)!,
        parent: parent.get(node.id),
        tone: step.picked.includes(node.id) ? 'look' : step.fresh === node.id ? 'done' : node.symbol !== undefined ? 'plain' : 'idle',
      })),
    })),
  );
}

function activityFrames(): ActivityFrame[] {
  const trace = runActivity(makeActivities(ACTIVITIES).activities!);
  const end = Math.max(...trace.activities.map((activity) => activity.finish));
  // The trace's closing "done" step changes nothing that the picture shows (the last decision already left
  // every bar green or faint), so the run ends on that last decision.
  const shown = trace.steps.filter((step) => step.line !== 6);
  return sample(
    shown.map((step) => ({
      kind: 'activity' as const,
      end,
      rows: step.order.map((id) => ({ id, start: trace.activities[id].start, finish: trace.activities[id].finish, state: step.state[id], current: step.current === id })),
      last: step.last,
    })),
  );
}

function knapsackFrames(): KnapsackFrame[] {
  const trace = runFractional(nameItems(ITEMS.weights, ITEMS.values), CAPACITY);
  // The first step shows the items as typed. The other rating steps look the same in a picture this small,
  // so the run goes on from the sort. The step that sets "room = capacity" is left out too: the empty bag is
  // drawn from the start, so it would repeat the sort frame.
  const shown = trace.steps.filter((step, i) => i === 0 || (step.line > 0 && step.line !== 2));
  return sample(
    shown.map((step) => ({
      kind: 'knapsack' as const,
      capacity: trace.capacity,
      items: step.order.map((id) => ({ id, name: trace.items[id].name, weight: trace.items[id].weight, taken: step.taken[id], current: step.current === id })),
      value: step.value,
    })),
  );
}

function jobsFrames(): JobsFrame[] {
  const trace = runJobs(nameJobs(JOBS.deadlines, JOBS.profits));
  return sample(
    trace.steps.map((step) => ({
      kind: 'jobs' as const,
      jobs: step.order.map((id) => ({ id, name: trace.jobs[id].name, state: step.state[id], current: step.current === id, slot: step.slots.indexOf(id) > 0 ? step.slots.indexOf(id) : undefined })),
      room: trace.slots.length - 1,
      open: step.slots.length > 0,
      looking: step.looking,
      profit: step.profit,
    })),
  );
}

function hullFrames(): HullFrame[] {
  const trace = runHull(HULL_POINTS);
  return sample(
    trace.steps.map((step) => {
      const closed = step.kind === 'done' && step.stack.length > 2;
      const lines: HullFrame['lines'] = [];
      // While sorting: the rays from the pivot that the angles are measured along.
      if (step.kind === 'sort') for (const id of step.order) lines.push({ a: step.pivot!, b: id, tone: 'idle', dashed: true });
      // The path so far. The newest edge is the one whose turn was just tested.
      step.stack.forEach((id, i) => {
        if (i > 0) lines.push({ a: step.stack[i - 1], b: id, tone: step.kind === 'push' && i === step.stack.length - 1 ? 'look' : 'done', dashed: false });
      });
      if (closed) lines.push({ a: step.stack[step.stack.length - 1], b: step.stack[0], tone: 'done', dashed: false });
      // A corner that turned right: the two edges that are given up.
      if (step.kind === 'pop' && step.turn) {
        const [a, b, c] = step.turn;
        lines.push({ a, b, tone: 'move', dashed: true }, { a: b, b: c, tone: 'move', dashed: true });
      }
      return {
        kind: 'hull' as const,
        stack: step.stack,
        closed,
        lines,
        dots: trace.points.map((point, id) => ({
          id,
          ...point,
          tone: step.popped === id ? 'move' : step.stack.includes(id) ? 'done' : id === step.pivot || (step.kind === 'pop' && step.turn?.[2] === id) ? 'look' : 'idle',
        })),
      };
    }),
  );
}

function closestFrames(): ClosestFrame[] {
  const trace = runDivide(CLOSEST_POINTS);
  // The outline of the method: sort, split, what each half hands back, then the work in the strip, then the
  // answer. The measuring inside each half of three points is left out so the run fits in a few frames.
  const outline = trace.steps.filter(
    (step) =>
      step.kind === 'sort' ||
      step.kind === 'split' ||
      step.kind === 'merge' ||
      step.kind === 'strip' ||
      step.kind === 'done' ||
      (step.kind === 'return' && step.calls.length > 1) ||
      ((step.kind === 'compare' || step.kind === 'stop') && step.strip !== undefined),
  );
  // A half of three points has no dividing line of its own, so while a half hands back its answer the line of
  // the call that split it (the last one drawn) stays on screen: the two halves stay easy to tell apart.
  let split: number | undefined;
  return sample(
    outline.map((step) => {
      const active = step.calls[step.calls.length - 1];
      if (step.lineX !== undefined) split = step.lineX;
      return {
        kind: 'closest' as const,
        lineX: step.lineX ?? (step.kind === 'return' && step.calls.length > 1 ? split : undefined),
        reach: step.delta2 === undefined ? undefined : Math.sqrt(step.delta2),
        pair: step.pair,
        best: step.best,
        bestD2: step.bestD2,
        dots: trace.points.map((point, id) => ({
          id,
          ...point,
          tone: step.best?.includes(id) ? 'done' : step.pair?.includes(id) ? 'look' : 'plain',
          dim: active !== undefined && !active.includes(id),
        })),
      };
    }),
  );
}

const runs: Record<string, () => GreedyFrame[]> = {
  'huffman-coding': huffmanFrames,
  'activity-selection': activityFrames,
  'fractional-knapsack': knapsackFrames,
  'job-scheduling': jobsFrames,
  'convex-hull': hullFrames,
  'closest-pair': closestFrames,
};

function frames(id: string): GreedyFrame[] | undefined {
  return Object.hasOwn(runs, id) ? runs[id]() : undefined;
}

// ---------- The pictures ----------

const INNER_WIDTH = WIDTH - 2 * PAD;
const INNER_HEIGHT = HEIGHT - 2 * PAD;

/** The code tree. Letters are blue leaves, the two trees being joined are yellow, the new node is green. */
function Huffman({ frame }: { frame: HuffmanFrame }) {
  // A radius of 5.6 makes the labels inside the nodes 7 units high (Dot draws them at 1.25 times the radius).
  const r = 5.6;
  const x = (column: number) => PAD + r + (column * (INNER_WIDTH - 2 * r)) / Math.max(frame.leaves - 1, 1);
  const y = (depth: number) => PAD + r + (depth * (INNER_HEIGHT - 2 * r)) / Math.max(frame.levels, 1);
  const byId = new Map(frame.nodes.map((node) => [node.id, node]));
  return (
    <Canvas>
      {frame.nodes.map((node) => {
        const parent = node.parent === undefined ? undefined : byId.get(node.parent);
        return parent && <Line key={node.id} from={[x(parent.column), y(parent.depth)]} to={[x(node.column), y(node.depth)]} />;
      })}
      {frame.nodes.map((node) => (
        <Dot key={node.id} x={x(node.column)} y={y(node.depth)} r={r} tone={node.tone} text={node.text} />
      ))}
    </Canvas>
  );
}

/** The timeline. Green bars are taken, a pink bar has just been passed over, the thin line is when the room is free. */
function Activity({ frame }: { frame: ActivityFrame }) {
  const unit = INNER_WIDTH / frame.end;
  const gap = 1.5;
  const height = (INNER_HEIGHT - gap * (frame.rows.length - 1)) / frame.rows.length;
  const tone = (row: ActivityFrame['rows'][number]): Tone => (row.state === 'chosen' ? 'done' : row.state === 'skipped' ? (row.current ? 'move' : 'faint') : 'plain');
  const marker = 2;
  return (
    <Canvas>
      {frame.rows.map((row, i) => (
        <Box key={row.id} w={(row.finish - row.start) * unit} h={height} tone={tone(row)} slide={{ x: PAD + row.start * unit, y: PAD + i * (height + gap) }} />
      ))}
      <Box
        key="last"
        w={marker}
        h={INNER_HEIGHT}
        tone="accent"
        slide={{ x: Math.min(PAD + (frame.last ?? 0) * unit, WIDTH - PAD - marker), y: PAD }}
        opacity={frame.last === undefined ? 0 : 1}
      />
    </Canvas>
  );
}

/** The items on top, as wide as they are heavy, and the bag below. What is in the bag is green; a piece just cut is pink. */
function Knapsack({ frame }: { frame: KnapsackFrame }) {
  const gap = 2;
  const total = frame.items.reduce((sum, item) => sum + item.weight, 0);
  // One unit of weight is the same width on the shelf and in the bag.
  const unit = Math.min((INNER_WIDTH - gap * (frame.items.length - 1)) / total, INNER_WIDTH / frame.capacity);
  let shelf = PAD;
  let filled = 0;
  const placed = frame.items.map((item) => {
    const at = { ...item, shelf, filled };
    shelf += item.weight * unit + gap;
    filled += item.taken;
    return at;
  });
  return (
    <Canvas>
      <Box x={PAD} y={30} w={frame.capacity * unit} h={20} tone="faint" />
      {placed.map((item) => (
        <Box key={item.id} w={item.weight * unit} h={14} tone={item.current ? 'look' : item.taken > 0 ? 'faint' : 'plain'} text={item.name} slide={{ x: item.shelf, y: PAD }} />
      ))}
      {placed.map(
        (item) =>
          item.taken > 0 && (
            <Box key={`in-${item.id}`} x={PAD + item.filled * unit + 1} y={33} w={item.taken * unit - 2} h={14} tone={item.current && item.taken < item.weight ? 'move' : 'done'} text={item.name} />
          ),
      )}
    </Canvas>
  );
}

/** The jobs on top, most profitable first, and the time slots below. A job slides down into its slot or turns pink when none is free. */
function Jobs({ frame }: { frame: JobsFrame }) {
  const shelf = slots(frame.jobs.length);
  const slot = slots(frame.room);
  const tone = (job: JobsFrame['jobs'][number]): Tone =>
    job.state === 'placed' ? 'done' : job.state === 'skipped' ? (job.current ? 'move' : 'faint') : job.current ? 'look' : 'plain';
  return (
    <Canvas>
      {Array.from({ length: frame.room }, (_, i) => (
        <Box key={`slot-${i}`} x={slot.x(i)} y={30} w={slot.width} h={20} tone={frame.looking === i + 1 ? 'look' : 'faint'} opacity={frame.open ? 1 : 0} />
      ))}
      {frame.jobs.map((job, i) => (
        <Box
          key={job.id}
          w={shelf.width}
          h={14}
          tone={tone(job)}
          text={job.name}
          slide={job.slot === undefined ? { x: shelf.x(i), y: PAD } : { x: slot.x(job.slot - 1) + (slot.width - shelf.width) / 2, y: 33 }}
        />
      ))}
    </Canvas>
  );
}

// The two geometry topics draw on a board 100 units square, with y going up.
const DOT = 3;
const boardX = (x: number) => PAD + DOT + (x / 100) * (INNER_WIDTH - 2 * DOT);
const boardY = (y: number) => HEIGHT - PAD - DOT - (y / 100) * (INNER_HEIGHT - 2 * DOT);

/** The points and the path round them. Green is on the hull so far, yellow is the edge being tested, pink is a corner given up. */
function Hull({ frame }: { frame: HullFrame }) {
  const at = (id: number): [number, number] => [boardX(frame.dots[id].x), boardY(frame.dots[id].y)];
  return (
    <Canvas>
      {frame.lines.map((line) => (
        <Line key={`${Math.min(line.a, line.b)}-${Math.max(line.a, line.b)}`} from={at(line.a)} to={at(line.b)} tone={line.tone} dashed={line.dashed} />
      ))}
      {frame.dots.map((dot) => (
        <Dot key={dot.id} x={boardX(dot.x)} y={boardY(dot.y)} r={DOT} tone={dot.tone} />
      ))}
    </Canvas>
  );
}

/** The points, the dividing line and the strip around it. Green joins the closest pair known, yellow the pair being measured. */
function Closest({ frame }: { frame: ClosestFrame }) {
  const at = (id: number): [number, number] => [boardX(frame.dots[id].x), boardY(frame.dots[id].y)];
  const line = frame.lineX === undefined ? undefined : boardX(frame.lineX);
  const reach = frame.reach === undefined ? undefined : (frame.reach / 100) * (INNER_WIDTH - 2 * DOT);
  const left = line === undefined || reach === undefined ? undefined : Math.max(PAD, line - reach);
  const right = line === undefined || reach === undefined ? undefined : Math.min(WIDTH - PAD, line + reach);
  const same = frame.pair && frame.best && frame.pair[0] === frame.best[0] && frame.pair[1] === frame.best[1];
  return (
    <Canvas>
      {left !== undefined && right !== undefined && <Box key="strip" x={left} y={PAD} w={right - left} h={INNER_HEIGHT} tone="look" opacity={0.22} />}
      {line !== undefined && <Line key="line" from={[line, PAD]} to={[line, HEIGHT - PAD]} dashed />}
      {frame.pair && !same && <Line key="pair" from={at(frame.pair[0])} to={at(frame.pair[1])} tone="look" width={1.6} />}
      {frame.best && <Line key="best" from={at(frame.best[0])} to={at(frame.best[1])} tone="done" width={1.6} />}
      {frame.dots.map((dot) => (
        <Dot key={dot.id} x={boardX(dot.x)} y={boardY(dot.y)} r={DOT} tone={dot.tone} opacity={dot.dim ? 0.3 : 1} />
      ))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as GreedyFrame;
  switch (one.kind) {
    case 'huffman':
      return <Huffman frame={one} />;
    case 'activity':
      return <Activity frame={one} />;
    case 'knapsack':
      return <Knapsack frame={one} />;
    case 'jobs':
      return <Jobs frame={one} />;
    case 'hull':
      return <Hull frame={one} />;
    case 'closest':
      return <Closest frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
