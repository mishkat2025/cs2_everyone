// The closest pair of points, as two traces: the brute force that measures
// every pair, and divide and conquer. Divide and conquer sorts the points by
// x, splits them at the middle point, solves each half, and then checks only
// the narrow strip around the dividing line, where a pair that crosses the
// line could still be closer than the best of either half.
//
// Distances are compared as squares of whole numbers, so every comparison is
// exact. A note shows the square root only to make the number readable.

export const CLOSEST_BOARD = 100;
export const CLOSEST_MAX = 15;

export type Method = 'divide' | 'brute';

export const dividePseudocode = [
  'sort the points by x',
  'closest(points):',
  '    if 3 points or fewer: measure every pair',
  '    split at the middle point: the line x = middle.x',
  '    d = the smaller of closest(left half) and closest(right half)',
  '    strip = the points closer than d to the line, sorted by y',
  '    for each strip point, measure the next ones while their y gap is under d',
  '        if a pair is closer than d, it becomes the best: d = its distance',
  '    return d and its pair',
];

export const brutePseudocode = [
  'best = infinity',
  'for each point i',
  '    for each later point j',
  '        if dist(i, j) < best',
  '            best = dist(i, j), remember the pair',
  'return best',
];

export interface CPoint {
  x: number;
  y: number;
}

export type ClosestKind = 'sort' | 'split' | 'base' | 'merge' | 'strip' | 'compare' | 'stop' | 'return' | 'done';

export interface ClosestStep {
  kind: ClosestKind;
  line: number;
  note: string;
  /** The calls in progress, outermost first, each as the points it holds in x order. */
  calls: number[][];
  /** The dividing line of the current call. */
  lineX?: number;
  /** The square of d, the half-width of the strip. */
  delta2?: number;
  strip?: number[];
  /** The pair being measured, or the pair whose y gap stopped the search. */
  pair?: [number, number];
  pairD2?: number;
  /** True when the measured pair beat the best so far. */
  better?: boolean;
  /** The closest pair the current call knows about. */
  best?: [number, number];
  bestD2?: number;
  /** Distances measured so far. */
  checks: number;
}

export interface ClosestTrace {
  points: CPoint[];
  pair: [number, number];
  d2: number;
  checks: number;
  steps: ClosestStep[];
}

export const closestName = (i: number) => String.fromCharCode(65 + i);

export const dist2 = (p: CPoint, q: CPoint) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2;

/** A distance from its square: the whole number when it is one, otherwise two decimals. */
export function root(d2: number): string {
  const r = Math.sqrt(d2);
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

/** The distance worked out with its numbers, for a note: √(3² + 4²) = 5. */
function distText(p: CPoint, q: CPoint): string {
  const dx = Math.abs(p.x - q.x);
  const dy = Math.abs(p.y - q.y);
  return `√(${dx}² + ${dy}²) = ${root(dx * dx + dy * dy)}`;
}

const names = (list: number[]) => list.map(closestName).join(' ');

/** Checks the points: at least two, none in the same place. */
export function checkClosest(points: CPoint[]): string | undefined {
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[i].x === points[j].x && points[i].y === points[j].y) {
        return `Points ${closestName(i)} and ${closestName(j)} are both at (${points[i].x}, ${points[i].y}). Move one of them, or delete it from the list.`;
      }
    }
  }
  if (points.length < 2) return 'A pair needs at least two points. Click on the board to add more.';
  return undefined;
}

/** Measures every pair: n(n-1)/2 distances. */
export function runBrute(points: CPoint[]): ClosestTrace {
  const steps: ClosestStep[] = [];
  const all = points.map((_, i) => i);
  let best: [number, number] = [0, 1];
  let bestD2 = Infinity;
  let checks = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d2 = dist2(points[i], points[j]);
      checks++;
      const better = d2 < bestD2;
      const was = bestD2;
      if (better) {
        best = [i, j];
        bestD2 = d2;
      }
      steps.push({
        kind: 'compare',
        line: better ? 4 : 3,
        note: better
          ? `${closestName(i)} to ${closestName(j)}: ${distText(points[i], points[j])}. ${was === Infinity ? 'It is the first pair measured' : `That beats the best so far, ${root(was)}`}, so ${closestName(i)}${closestName(j)} becomes the best pair.`
          : `${closestName(i)} to ${closestName(j)}: ${distText(points[i], points[j])}. That is not closer than the best so far, ${root(bestD2)}, so nothing changes.`,
        calls: [all],
        pair: [i, j],
        pairD2: d2,
        better,
        best,
        bestD2,
        checks,
      });
    }
  }
  steps.push({
    kind: 'done',
    line: 5,
    note: `Every pair has been measured: ${checks} distances for ${points.length} points. The closest pair is ${closestName(best[0])} and ${closestName(best[1])}, ${root(bestD2)} apart.`,
    calls: [],
    best,
    bestD2,
    checks,
  });
  return { points, pair: best, d2: bestD2, checks, steps };
}

/** Divide and conquer, recording each split, measurement and strip check. */
export function runDivide(points: CPoint[]): ClosestTrace {
  const steps: ClosestStep[] = [];
  const P = points;
  let checks = 0;
  const calls: number[][] = [];
  const push = (step: Omit<ClosestStep, 'calls' | 'checks'>) => steps.push({ ...step, calls: calls.map((c) => [...c]), checks });

  const order = P.map((_, i) => i).sort((a, b) => P[a].x - P[b].x || P[a].y - P[b].y);
  push({ kind: 'sort', line: 0, note: `Sort the points by x, left to right: ${names(order)}. Each half of a split is then just the first or second part of the list.` });

  type Result = { d2: number; pair: [number, number] };

  function solve(idx: number[]): Result {
    calls.push(idx);
    const n = idx.length;
    let best: Result = { d2: Infinity, pair: [idx[0], idx[1]] };

    if (n <= 3) {
      push({ kind: 'base', line: 2, note: `Solve ${names(idx)}. With only ${n} points, measuring every pair is quickest.` });
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          const [i, j] = [idx[a], idx[b]];
          const d2 = dist2(P[i], P[j]);
          checks++;
          const better = d2 < best.d2;
          if (better) best = { d2, pair: [i, j] };
          push({
            kind: 'compare',
            line: 2,
            note: better
              ? `${closestName(i)} to ${closestName(j)}: ${distText(P[i], P[j])}. The closest pair in this part so far.`
              : `${closestName(i)} to ${closestName(j)}: ${distText(P[i], P[j])}. Not closer than ${root(best.d2)}.`,
            pair: [i, j],
            pairD2: d2,
            better,
            best: best.pair,
            bestD2: best.d2,
          });
        }
      }
      push({
        kind: 'return',
        line: 8,
        note: `The closest pair among ${names(idx)} is ${closestName(best.pair[0])}${closestName(best.pair[1])}, ${root(best.d2)} apart.${calls.length > 1 ? ' Hand it back to the call above.' : ''}`,
        best: best.pair,
        bestD2: best.d2,
      });
      calls.pop();
      return best;
    }

    const mid = Math.floor(n / 2);
    const lineX = P[idx[mid]].x;
    const left = idx.slice(0, mid);
    const right = idx.slice(mid);
    push({
      kind: 'split',
      line: 3,
      note: `Solve ${names(idx)}: ${n} points is too many to measure every pair, so split at the middle point, ${closestName(idx[mid])}. The line x = ${lineX} has ${names(left)} on the left and ${names(right)} on the right.`,
      lineX,
    });

    const l = solve(left);
    const r = solve(right);
    best = l.d2 <= r.d2 ? l : r;
    push({
      kind: 'merge',
      line: 4,
      note: `Back in ${names(idx)}. The left half's closest pair is ${root(l.d2)} apart and the right half's ${root(r.d2)}, so d = ${root(best.d2)}. A pair that crosses the line could still be closer.`,
      lineX,
      best: best.pair,
      bestD2: best.d2,
    });

    const delta2 = best.d2;
    const strip = idx.filter((i) => (P[i].x - lineX) ** 2 < delta2).sort((a, b) => P[a].y - P[b].y || P[a].x - P[b].x);
    push({
      kind: 'strip',
      line: 5,
      note:
        strip.length < 2
          ? `${strip.length === 0 ? 'No point lies' : `Only ${names(strip)} lies`} within d = ${root(delta2)} of the line, so no crossing pair can beat d.`
          : `A crossing pair closer than d must have both points within d = ${root(delta2)} of the line. That leaves the strip ${names(strip)}, sorted by y.`,
      lineX,
      delta2,
      strip,
      best: best.pair,
      bestD2: best.d2,
    });

    for (let a = 0; a < strip.length; a++) {
      for (let b = a + 1; b < strip.length; b++) {
        const [i, j] = [strip[a], strip[b]];
        const gap = P[j].y - P[i].y;
        if (gap * gap >= best.d2) {
          push({
            kind: 'stop',
            line: 6,
            note: `${closestName(j)} is ${gap} above ${closestName(i)}, not less than d = ${root(best.d2)}. Every later strip point is higher still, so stop looking above ${closestName(i)}.`,
            lineX,
            delta2,
            strip,
            pair: [i, j],
            best: best.pair,
            bestD2: best.d2,
          });
          break;
        }
        const d2 = dist2(P[i], P[j]);
        checks++;
        const better = d2 < best.d2;
        const was = best.d2;
        if (better) best = { d2, pair: [i, j] };
        push({
          kind: 'compare',
          line: better ? 7 : 6,
          note: better
            ? `${closestName(i)} to ${closestName(j)}: ${distText(P[i], P[j])}, closer than d = ${root(was)}. This crossing pair becomes the best, and d shrinks to ${root(d2)}.`
            : `${closestName(i)} to ${closestName(j)}: ${distText(P[i], P[j])}, not closer than d = ${root(best.d2)}.`,
          lineX,
          delta2,
          strip,
          pair: [i, j],
          pairD2: d2,
          better,
          best: best.pair,
          bestD2: best.d2,
        });
      }
    }

    push({
      kind: 'return',
      line: 8,
      note: `The closest pair among ${names(idx)} is ${closestName(best.pair[0])}${closestName(best.pair[1])}, ${root(best.d2)} apart.${calls.length > 1 ? ' Hand it back to the call above.' : ''}`,
      lineX,
      best: best.pair,
      bestD2: best.d2,
    });
    calls.pop();
    return best;
  }

  const result = solve(order);
  const all = (P.length * (P.length - 1)) / 2;
  push({
    kind: 'done',
    line: 8,
    note: `The closest pair is ${closestName(result.pair[0])} and ${closestName(result.pair[1])}, ${root(result.d2)} apart. Divide and conquer measured ${checks} distances, where the brute force measures all ${all}.`,
    best: result.pair,
    bestD2: result.d2,
  });
  return { points, pair: result.pair, d2: result.d2, checks, steps };
}

export const runClosest = (points: CPoint[], method: Method) => (method === 'brute' ? runBrute(points) : runDivide(points));
