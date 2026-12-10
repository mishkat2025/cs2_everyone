// The convex hull by Graham scan, as a trace. Find the lowest point, sort
// the rest by their angle around it, then walk round with a stack: while the
// last two points on the stack and the next point fail to turn left, pop.
//
// Coordinates are whole numbers with y going up, as in maths. Points that
// lie exactly on an edge of the hull are left out: only the corners count.

export const BOARD = 100;
export const MAX_POINTS = 20;

export const hullPseudocode = [
  'pivot = the lowest point (the leftmost, if tied)',
  'sort the other points by angle around the pivot (nearer first if tied)',
  'stack = [pivot, first point in that order]',
  'for each remaining point p in that order',
  '    while the top two points and p do not turn left (cross <= 0)',
  '        pop the top point: it is inside the hull',
  '    push p',
  'the stack holds the hull, counter-clockwise',
];

export interface Pt {
  x: number;
  y: number;
}

export type HullKind = 'pivot' | 'sort' | 'start' | 'pop' | 'push' | 'done';

export interface HullStep {
  kind: HullKind;
  line: number;
  note: string;
  pivot?: number;
  /** The points in angle order, once sorted. */
  order: number[];
  stack: number[];
  /** The turn being tested: the two top points of the stack and the new point. */
  turn?: [number, number, number];
  cross?: number;
  popped?: number;
}

export interface HullTrace {
  points: Pt[];
  hull: number[];
  steps: HullStep[];
}

export const pointName = (i: number) => String.fromCharCode(65 + i);
const at = (p: Pt) => `(${p.x}, ${p.y})`;

/** Positive when o, a, b turn left (counter-clockwise), negative for a right turn, 0 when they lie on one line. */
export const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** The cross product written out with its numbers, for a note. */
function crossText(o: Pt, a: Pt, b: Pt): string {
  const ax = a.x - o.x;
  const ay = a.y - o.y;
  const bx = b.x - o.x;
  const by = b.y - o.y;
  const n = (v: number) => (v < 0 ? `(${v})` : String(v));
  return `${n(ax)} × ${n(by)} − ${n(ay)} × ${n(bx)} = ${cross(o, a, b)}`;
}

/** Checks the points can make a hull: at least three, none in the same place. */
export function checkPoints(points: Pt[]): string | undefined {
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[i].x === points[j].x && points[i].y === points[j].y) {
        return `Points ${pointName(i)} and ${pointName(j)} are both at ${at(points[i])}. Move one of them, or delete it from the list.`;
      }
    }
  }
  if (points.length < 3) return 'A hull needs at least three points. Click on the board to add more.';
  return undefined;
}

/** The lowest point, the leftmost if several are equally low. */
export const lowest = (points: Pt[]) => points.reduce((best, p, i) => (p.y < points[best].y || (p.y === points[best].y && p.x < points[best].x) ? i : best), 0);

/** The other points sorted by angle around the pivot, nearer first when two lie on the same ray. */
export function byAngle(points: Pt[], pivot: number): number[] {
  const o = points[pivot];
  const d = (p: Pt) => (p.x - o.x) ** 2 + (p.y - o.y) ** 2;
  return points
    .map((_, i) => i)
    .filter((i) => i !== pivot)
    .sort((a, b) => -cross(o, points[a], points[b]) || d(points[a]) - d(points[b]));
}

export function runHull(points: Pt[]): HullTrace {
  const steps: HullStep[] = [];
  const name = (i: number) => pointName(i);
  const pivot = lowest(points);
  steps.push({
    kind: 'pivot',
    line: 0,
    note: `The lowest point is ${name(pivot)} at ${at(points[pivot])}. It must be a corner of the hull, because nothing lies below it. Call it the pivot.`,
    pivot,
    order: [],
    stack: [],
  });

  const order = byAngle(points, pivot);
  steps.push({
    kind: 'sort',
    line: 1,
    note: `Sort the other points by the angle of the line from the pivot to each, sweeping from the right round to the left: ${order.map(name).join(', ')}. Walking them in this order goes once round the outside.`,
    pivot,
    order,
    stack: [],
  });

  const stack = [pivot, order[0]];
  steps.push({
    kind: 'start',
    line: 2,
    note: `Start the stack with the pivot ${name(pivot)} and the first point, ${name(order[0])}. The stack always holds the hull of the points seen so far.`,
    pivot,
    order,
    stack: [...stack],
  });

  for (const p of order.slice(1)) {
    for (;;) {
      if (stack.length < 2) break;
      const a = stack[stack.length - 2];
      const b = stack[stack.length - 1];
      const c = cross(points[a], points[b], points[p]);
      if (c > 0) {
        stack.push(p);
        steps.push({
          kind: 'push',
          line: 6,
          note: `Test ${name(a)}, ${name(b)}, ${name(p)}: the cross product is ${crossText(points[a], points[b], points[p])}, which is positive, so the path turns left at ${name(b)}. Push ${name(p)}.`,
          pivot,
          order,
          stack: [...stack],
          turn: [a, b, p],
          cross: c,
        });
        break;
      }
      stack.pop();
      steps.push({
        kind: 'pop',
        line: 5,
        note:
          c === 0
            ? `Test ${name(a)}, ${name(b)}, ${name(p)}: the cross product is ${crossText(points[a], points[b], points[p])}, so the three lie on one straight line. ${name(b)} sits on the edge from ${name(a)} to ${name(p)}, not at a corner: pop it.`
            : `Test ${name(a)}, ${name(b)}, ${name(p)}: the cross product is ${crossText(points[a], points[b], points[p])}, which is negative, so the path turns right at ${name(b)}. ${name(b)} is inside the hull: pop it.`,
        pivot,
        order,
        stack: [...stack],
        turn: [a, b, p],
        cross: c,
        popped: b,
      });
    }
    // Only reached when every point so far was popped back to the pivot (all on one line).
    if (stack.length < 2) {
      stack.push(p);
      steps.push({
        kind: 'push',
        line: 6,
        note: `Only the pivot is left on the stack, so there is no turn to test. Push ${name(p)}.`,
        pivot,
        order,
        stack: [...stack],
      });
    }
  }

  steps.push({
    kind: 'done',
    line: 7,
    note:
      stack.length < 3
        ? `Every point lies on one straight line, so the "hull" is just the segment from ${name(stack[0])} to ${name(stack[stack.length - 1])}.`
        : `Every point has been seen. Joining the last point back to the pivot closes the hull: ${stack.map(name).join(', ')}. That is ${stack.length} corners out of ${points.length} points.`,
    pivot,
    order,
    stack: [...stack],
  });

  return { points, hull: stack, steps };
}
