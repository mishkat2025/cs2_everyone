// Elliptic curves over a small prime field: the points of y² = x³ + ax + b
// (mod p), adding and doubling them, multiplying a point by a number with
// double-and-add, and a Diffie-Hellman exchange on the curve. No React here.

import { LabError, inverseTrace, isPrime } from '../../labs/numberTheory';
import { mod, signed } from './util';

/** The field sizes the page accepts. The plot is p squares wide and p squares tall. */
export const MIN_P = 5;
export const MAX_P = 97;
/** The largest number a point can be multiplied by on the page. */
export const MAX_K = 9999;

export interface Curve {
  a: number;
  b: number;
  p: number;
}

/** A point of the curve. null is the point at infinity, written O. */
export type Point = { x: number; y: number } | null;

export const showPoint = (point: Point) => (point ? `(${point.x}, ${point.y})` : 'O');
export const samePoint = (P: Point, Q: Point) => (P && Q ? P.x === Q.x && P.y === Q.y : P === Q);

/** Checks the three numbers and returns the curve with a and b reduced modulo p. Throws a LabError otherwise. */
export function checkCurve(a: number, b: number, p: number): Curve {
  if (!Number.isInteger(p)) throw new LabError('The prime p must be a whole number, for example 17.');
  if (!isPrime(p)) throw new LabError(`p must be a prime number. ${p} is not prime. Try 17, 23 or 97.`);
  if (p < MIN_P || p > MAX_P) throw new LabError(`Choose a prime from ${MIN_P} to ${MAX_P}, so that every point fits on the plot.`);
  if (!Number.isInteger(a) || !Number.isInteger(b)) throw new LabError('a and b must be whole numbers, for example a = 2 and b = 2.');
  if (Math.abs(a) > 9999 || Math.abs(b) > 9999) throw new LabError(`Keep a and b small. Only their remainders modulo ${p} matter.`);
  const curve = { a: mod(a, p), b: mod(b, p), p };
  const discriminant = mod(4 * curve.a ** 3 + 27 * curve.b ** 2, p);
  if (discriminant === 0) {
    throw new LabError(
      `This curve is singular: 4a³ + 27b² is 0 modulo ${p}. A singular curve has a sharp corner or crosses itself, and point addition breaks there. Change a or b.`,
    );
  }
  return curve;
}

export function onCurve(curve: Curve, point: Point): boolean {
  if (!point) return true;
  const { a, b, p } = curve;
  const { x, y } = point;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= p || y >= p) return false;
  return (y * y) % p === mod(x * x * x + a * x + b, p);
}

/** Every point of the curve except O, ordered by x and then y. */
export function curvePoints(curve: Curve): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (let x = 0; x < curve.p; x++) {
    for (let y = 0; y < curve.p; y++) {
      if (onCurve(curve, { x, y })) points.push({ x, y });
    }
  }
  return points;
}

/** The mirror image of a point: the same x, and y replaced by p − y. */
export const negate = (curve: Curve, point: Point): Point => (point ? { x: point.x, y: mod(-point.y, curve.p) } : null);

/**
 * How two points were added.
 * identity: one of them is O.  inverse: they are mirror images, so the answer is O.
 * double: they are the same point (tangent).  chord: two different points.
 */
export type AddKind = 'identity' | 'inverse' | 'double' | 'chord';

export interface Addition {
  kind: AddKind;
  P: Point;
  Q: Point;
  result: Point;
  /** The slope is top / bottom. These are only set for a chord or a tangent. */
  top?: number;
  bottom?: number;
  bottomInverse?: number;
  slope?: number;
  /** The line is y = slope·x + intercept (mod p). */
  intercept?: number;
  /** The third point where the line meets the curve. The answer is its mirror image. */
  third?: { x: number; y: number };
}

/** Adds two points and keeps the working. */
export function addPoints(curve: Curve, P: Point, Q: Point): Addition {
  const { a, p } = curve;
  if (!P) return { kind: 'identity', P, Q, result: Q };
  if (!Q) return { kind: 'identity', P, Q, result: P };
  if (P.x === Q.x && (P.y + Q.y) % p === 0) return { kind: 'inverse', P, Q, result: null };
  // Same x and not mirror images means the very same point: the line is the tangent.
  const double = P.x === Q.x && P.y === Q.y;
  const top = double ? mod(3 * P.x * P.x + a, p) : mod(Q.y - P.y, p);
  const bottom = double ? mod(2 * P.y, p) : mod(Q.x - P.x, p);
  const bottomInverse = inverseTrace(p, bottom).inverse!;
  const slope = (top * bottomInverse) % p;
  const x = mod(slope * slope - P.x - Q.x, p);
  const y = mod(slope * (P.x - x) - P.y, p);
  return {
    kind: double ? 'double' : 'chord',
    P,
    Q,
    result: { x, y },
    top,
    bottom,
    bottomInverse,
    slope,
    intercept: mod(P.y - slope * P.x, p),
    third: { x, y: mod(-y, p) },
  };
}

export const add = (curve: Curve, P: Point, Q: Point): Point => addPoints(curve, P, Q).result;

/** k times P by double-and-add, without recording steps. */
export function multiply(curve: Curve, k: number, P: Point): Point {
  let R: Point = null;
  for (const bit of k.toString(2)) {
    R = add(curve, R, R);
    if (bit === '1') R = add(curve, R, P);
  }
  return R;
}

/** The smallest n ≥ 1 with nP = O. */
export function orderOfPoint(curve: Curve, P: Point): number {
  // A curve over F_p has at most p + 1 + 2√p points (Hasse), so the loop is
  // bounded. The cap is only a guard against a bug turning into a frozen page.
  const limit = 2 * curve.p + 2;
  let R = P;
  let n = 1;
  while (R) {
    R = add(curve, R, P);
    n++;
    if (n > limit) throw new Error(`orderOfPoint: no return to O after ${limit} additions`);
  }
  return n;
}

/* ---------- steps for the page ---------- */

export type MarkTone = 'plain' | 'compare' | 'done' | 'violet' | 'cyan' | 'key' | 'bar';

/** A labelled point on the plot. */
export interface Mark {
  point: Point;
  label: string;
  tone: MarkTone;
}

/** The line drawn on the plot: every grid point on y = slope·x + intercept, or one whole column. */
export type Chord = { slope: number; intercept: number } | { column: number };

export interface CurveStep {
  note: string;
  /** The pseudocode line this step belongs to. */
  line: number;
  marks: Mark[];
  chord?: Chord;
  /** The dashed line from the third point to its mirror image. */
  reflect?: { x: number; from: number; to: number };
  /** The numbers worked out so far in the current addition. `fresh` marks the ones this step produced. */
  working: { label: string; value: string; fresh: boolean }[];
  /** Which bit of k is being used (0 = the highest), when multiplying. */
  bit?: number;
}

export interface CurveTrace {
  curve: Curve;
  result: Point;
  steps: CurveStep[];
  /** The bits of k, highest first. Empty when adding. */
  bits: string;
}

function checkPoint(curve: Curve, point: Point, name: string) {
  if (!onCurve(curve, point)) throw new LabError(`${name} = ${showPoint(point)} is not on this curve. Pick one of the plotted points.`);
}

const pair = (first: Point, second: Point, firstLabel: string, secondLabel: string, tone: MarkTone = 'plain'): Mark[] =>
  samePoint(first, second)
    ? [{ point: first, label: `${firstLabel} = ${secondLabel}`, tone }]
    : [
        { point: first, label: firstLabel, tone },
        { point: second, label: secondLabel, tone },
      ];

/** P + Q, one small step at a time. */
export function runAdd(a: number, b: number, p: number, P: Point, Q: Point): CurveTrace {
  const curve = checkCurve(a, b, p);
  checkPoint(curve, P, 'P');
  checkPoint(curve, Q, 'Q');
  const sum = addPoints(curve, P, Q);
  const inputs = pair(P, Q, 'P', 'Q');
  const steps: CurveStep[] = [];

  if (sum.kind === 'identity') {
    steps.push({
      line: 1,
      marks: [...inputs, { point: sum.result, label: 'P + Q', tone: 'done' }],
      working: [],
      note: `${!P ? 'P' : 'Q'} is the point at infinity O. It plays the part of zero: adding it changes nothing. So P + Q = ${showPoint(sum.result)}.`,
    });
  } else if (sum.kind === 'inverse') {
    const [x, y1, y2] = [P!.x, P!.y, Q!.y];
    steps.push({
      line: 2,
      marks: inputs,
      chord: { column: x },
      working: [],
      note:
        y1 === 0
          ? `P and Q are the same point, and its y is 0, so it is its own mirror image. The tangent there is vertical: the column x = ${x}.`
          : `P and Q have the same x = ${x}, and their y values add up to p: ${y1} + ${y2} = ${p}. They are mirror images, and the line through them is the column x = ${x}.`,
    });
    steps.push({
      line: 2,
      marks: [...inputs, { point: null, label: 'P + Q', tone: 'done' }],
      chord: { column: x },
      working: [],
      note: 'A vertical line never meets the curve a third time. The answer is defined to be the point at infinity: P + Q = O. This is what makes Q the negative of P.',
    });
  } else {
    const { top, bottom, bottomInverse, slope, intercept, third, result } = sum as Required<Addition>;
    const double = sum.kind === 'double';
    const [x1, y1, x2, y2] = [P!.x, P!.y, Q!.x, Q!.y];
    const names = double ? ['3·x1² + a', '2·y1'] : ['y2 − y1', 'x2 − x1'];
    const values = [
      { label: names[0], value: String(top) },
      { label: names[1], value: String(bottom) },
      { label: `1 / ${bottom}`, value: String(bottomInverse) },
      { label: 'slope λ', value: String(slope) },
      { label: 'x3', value: String(third.x) },
      { label: 'y3', value: String(result!.y) },
    ];
    /** The first `count` values, with the last `fresh` of them marked as new. */
    const working = (count: number, fresh: number) => values.slice(0, count).map((value, index) => ({ ...value, fresh: index >= count - fresh }));
    const chord = { slope, intercept };
    const line = double ? 3 : 4;

    steps.push({
      line: 2,
      marks: inputs,
      working: [],
      note: double
        ? `P and Q are the same point ${showPoint(P)}, and it is not its own mirror image. Adding a point to itself is called doubling.`
        : `Neither point is O, and P = ${showPoint(P)} and Q = ${showPoint(Q)} are not mirror images of each other. So there is a line to draw and a third point to find.`,
    });
    steps.push({
      line,
      marks: inputs,
      working: working(2, 2),
      note: double
        ? `P and Q are the same point, so the line is the tangent at P. Its slope is the fraction (3·x1² + a) / (2·y1). Top: 3 × ${x1}² + ${curve.a} = ${3 * x1 * x1 + curve.a}, which is ${top} modulo ${p}. Bottom: 2 × ${y1} = ${2 * y1}, which is ${bottom}.`
        : `P and Q are different points, so draw the line through them. Its slope is the fraction (y2 − y1) / (x2 − x1). Top: ${y2} − ${y1} = ${signed(y2 - y1)}, which is ${top} modulo ${p}. Bottom: ${x2} − ${x1} = ${signed(x2 - x1)}, which is ${bottom}.`,
    });
    steps.push({
      line,
      marks: inputs,
      working: working(3, 1),
      note: `There are no fractions modulo ${p}. To divide by ${bottom}, multiply by its inverse, the number that gives 1 when multiplied by ${bottom}. That is ${bottomInverse}: ${bottom} × ${bottomInverse} = ${bottom * bottomInverse} = 1 (mod ${p}).`,
    });
    steps.push({
      line,
      marks: inputs,
      chord,
      working: working(4, 1),
      note: `The slope is λ = ${top} × ${bottomInverse} mod ${p} = ${slope}. The small dots are all ${p} grid points on the line y = ${slope}x + ${intercept} (mod ${p}). It wraps round the edges of the board.`,
    });
    steps.push({
      line: 5,
      marks: [...inputs, { point: third, label: 'third point', tone: 'violet' }],
      chord,
      working: working(5, 1),
      note: `The line meets the curve at exactly one more point. Its x is λ² − x1 − x2 = ${slope * slope} − ${x1} − ${x2} = ${signed(slope * slope - x1 - x2)}, which is ${third.x} modulo ${p}. On the line, that x has y = ${third.y}.`,
    });
    steps.push({
      line: 6,
      marks: [...inputs, { point: third, label: 'third point', tone: 'violet' }, { point: result, label: double ? '2P' : 'P + Q', tone: 'done' }],
      chord,
      reflect: { x: third.x, from: third.y, to: result!.y },
      working: working(6, 1),
      note: `The answer is the mirror image of the third point. y3 = λ·(x1 − x3) − y1 = ${slope} × (${x1} − ${third.x}) − ${y1}, which is ${result!.y} modulo ${p}. So ${double ? '2P' : 'P + Q'} = ${showPoint(result)}.`,
    });
  }
  return { curve, result: sum.result, steps, bits: '' };
}

/** A short account of one addition, for the notes of double-and-add. */
function describe(sum: Addition, p: number): string {
  if (sum.kind === 'identity') return 'Adding the point at infinity changes nothing.';
  if (sum.kind === 'inverse') return 'The two points are mirror images, so the line is vertical and the answer is the point at infinity.';
  return `The ${sum.kind === 'double' ? 'tangent' : 'line through the two points'} has slope ${sum.top} / ${sum.bottom} = ${sum.top} × ${sum.bottomInverse} = ${sum.slope} (mod ${p}).`;
}

function workingOf(sum: Addition): CurveStep['working'] {
  if (sum.slope === undefined) return [];
  return [
    { label: 'top', value: String(sum.top), fresh: false },
    { label: 'bottom', value: String(sum.bottom), fresh: false },
    { label: 'slope λ', value: String(sum.slope), fresh: false },
    { label: 'x3', value: String(sum.result!.x), fresh: true },
    { label: 'y3', value: String(sum.result!.y), fresh: true },
  ];
}

const chordOf = (sum: Addition): Chord | undefined =>
  sum.slope !== undefined ? { slope: sum.slope, intercept: sum.intercept! } : sum.kind === 'inverse' ? { column: sum.P!.x } : undefined;

const reflectOf = (sum: Addition) => (sum.third ? { x: sum.third.x, from: sum.third.y, to: sum.result!.y } : undefined);

/** k × P by double-and-add: one step for every doubling and every addition. */
export function runMultiply(a: number, b: number, p: number, k: number, P: Point): CurveTrace {
  const curve = checkCurve(a, b, p);
  checkPoint(curve, P, 'P');
  if (!Number.isInteger(k) || k < 1 || k > MAX_K) throw new LabError(`The multiplier k must be a whole number from 1 to ${MAX_K}.`);

  const bits = k.toString(2);
  const steps: CurveStep[] = [];
  const name = (n: number) => (n === 0 ? 'O' : n === 1 ? 'P' : `${n}P`);
  const base: Mark = { point: P, label: 'P', tone: 'plain' };

  steps.push({
    line: 9,
    marks: [base, { point: null, label: 'R', tone: 'compare' }],
    working: [],
    note: `Write k = ${k} in binary: ${bits}. Start with R = O, the point at infinity, and use the bits from the left. Each bit doubles R. A 1 bit also adds P.`,
  });

  let R: Point = null;
  let n = 0;
  [...bits].forEach((bit, index) => {
    const doubling = addPoints(curve, R, R);
    steps.push({
      line: 11,
      bit: index,
      marks: [base, { point: R, label: name(n), tone: 'compare' }, { point: doubling.result, label: `R = ${name(2 * n)}`, tone: 'done' }],
      chord: chordOf(doubling),
      reflect: reflectOf(doubling),
      working: workingOf(doubling),
      note: `Bit ${index + 1} of ${bits.length} is ${bit}. Double R first: 2 × ${showPoint(R)} = ${showPoint(doubling.result)}. ${
        R ? describe(doubling, p) : 'Doubling the point at infinity gives the point at infinity.'
      } R is now ${name(2 * n)}.`,
    });
    R = doubling.result;
    n *= 2;
    if (bit === '1') {
      const sum = addPoints(curve, R, P);
      steps.push({
        line: 12,
        bit: index,
        marks: [base, { point: R, label: name(n), tone: 'compare' }, { point: sum.result, label: `R = ${name(n + 1)}`, tone: 'done' }],
        chord: chordOf(sum),
        reflect: reflectOf(sum),
        working: workingOf(sum),
        note: `The bit is 1, so add P: ${showPoint(R)} + ${showPoint(P)} = ${showPoint(sum.result)}. ${describe(sum, p)} R is now ${name(n + 1)}.`,
      });
      R = sum.result;
      n += 1;
    }
  });

  const additions = steps.length - 1;
  steps.push({
    line: 13,
    marks: [base, { point: R, label: `${k}P`, tone: 'done' }],
    working: [],
    note: `Every bit is used. ${k}P = ${showPoint(R)}, reached with ${additions} doublings and additions instead of ${k - 1} additions one after another.`,
  });
  return { curve, result: R, steps, bits };
}

/* ---------- Diffie-Hellman on the curve ---------- */

export interface CurveExchange {
  curve: Curve;
  G: Point;
  /** How many times G must be added to itself to reach O. */
  order: number;
  a: number;
  b: number;
  /** Alice's public point aG and Bob's public point bG. */
  A: Point;
  B: Point;
  /** The shared point as each side works it out. They are always equal. */
  sharedAlice: Point;
  sharedBob: Point;
}

export function curveExchange(curve: Curve, G: Point, a: number, b: number): CurveExchange {
  if (!G) throw new LabError('The base point G cannot be the point at infinity. Pick one of the plotted points.');
  checkPoint(curve, G, 'G');
  const order = orderOfPoint(curve, G);
  if (order < 5) throw new LabError(`G = ${showPoint(G)} only has ${order} multiples before it returns to O. Pick a base point with more.`);
  for (const [name, value] of [['Alice', a], ['Bob', b]] as const) {
    if (!Number.isInteger(value) || value < 1 || value > order - 1) {
      throw new LabError(`${name}'s secret number must be a whole number from 1 to ${order - 1} (below the order of G).`);
    }
  }
  const A = multiply(curve, a, G);
  const B = multiply(curve, b, G);
  return { curve, G, order, a, b, A, B, sharedAlice: multiply(curve, a, B), sharedBob: multiply(curve, b, A) };
}
