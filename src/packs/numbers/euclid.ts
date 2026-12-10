// Euclid's algorithm for the greatest common divisor, and the extended
// version that also finds x and y with a × x + b × y = gcd. Each division
// a = q × b + r is pictured as cutting q squares of side b off an a by b
// rectangle; the leftover r by b rectangle is cut the same way, until no
// rectangle is left. No React here.

import { fmt, intIn, operand, signed } from './parse';

export const MAX_EUCLID = 99_999;
/** A division with more squares than this places them all in one step. */
export const SQUARES_ONE_BY_ONE = 8;

export type EuclidMode = 'gcd' | 'extended';

/** One division a = q × b + r. */
export interface Division {
  a: number;
  b: number;
  q: number;
  r: number;
}

/** A square cut from the rectangle, in the rectangle's own units (x to the right, y down). */
export interface Square {
  x: number;
  y: number;
  side: number;
  /** Which division cut it. */
  division: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One row of the extended table: r = a × s + b × t. */
export interface ExtRow {
  /** The quotient that made this row from the two above; undefined for the first two rows. */
  q?: number;
  r: number;
  s: number;
  t: number;
}

export interface EuclidStep {
  note: string;
  line: number;
  /** How many squares (from the start of `squares`) are drawn. */
  squaresShown: number;
  /** The squares placed in this step: squares[freshFrom] up to squaresShown. */
  freshFrom: number;
  /** The part of the rectangle not cut into squares yet. */
  rest: Rect;
  /** How many rows of the table are shown. */
  rows: number;
  /** In the extended table: how many of r, s, t are filled in on the last row (3 = all). */
  filled: number;
  /** The division the step is working on, or -1. */
  division: number;
  done: boolean;
}

export interface EuclidTrace {
  a: number;
  b: number;
  mode: EuclidMode;
  gcd: number;
  /** For the extended mode: a × x + b × y = gcd. */
  x: number;
  y: number;
  divisions: Division[];
  squares: Square[];
  ext: ExtRow[];
  steps: EuclidStep[];
}

/** "a" or "an" before a number said aloud: an 8, an 11, an 18 000, but a 7 and a 110. */
export function article(n: number): string {
  const digits = String(n);
  const eleven = digits.length % 3 === 2 && (digits.startsWith('11') || digits.startsWith('18'));
  return digits.startsWith('8') || eleven ? 'an' : 'a';
}

/** Plain gcd, without steps. */
export function gcd(a: number, b: number): number {
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

/** Extended Euclid without steps: [g, x, y] with a × x + b × y = g. */
export function extendedGcd(a: number, b: number): [number, number, number] {
  let [r0, r1, s0, s1, t0, t1] = [a, b, 1, 0, 0, 1];
  while (r1 !== 0) {
    const q = Math.floor(r0 / r1);
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
    [t0, t1] = [t1, t0 - q * t1];
  }
  return [r0, s0, t0];
}

export function runEuclid(aText: string, bText: string, mode: EuclidMode): EuclidTrace {
  const a = intIn(aText, 'a', 1, MAX_EUCLID);
  const b = intIn(bText, 'b', 1, MAX_EUCLID);

  // The divisions, and the squares each one cuts.
  const divisions: Division[] = [];
  const squares: Square[] = [];
  const rests: Rect[] = [];
  let rest: Rect = { x: 0, y: 0, w: a, h: b };
  rests.push(rest);
  for (let [x, y] = [a, b]; y !== 0; [x, y] = [y, x % y]) {
    const q = Math.floor(x / y);
    const index = divisions.length;
    divisions.push({ a: x, b: y, q, r: x % y });
    // q squares of side y, laid along the long side of what is left.
    const across = rest.w >= rest.h;
    for (let k = 0; k < q; k++) {
      squares.push(across ? { x: rest.x + k * y, y: rest.y, side: y, division: index } : { x: rest.x, y: rest.y + k * y, side: y, division: index });
    }
    rest = across ? { ...rest, x: rest.x + q * y, w: rest.w - q * y } : { ...rest, y: rest.y + q * y, h: rest.h - q * y };
    rests.push(rest);
  }

  // The rows of the extended table.
  const ext: ExtRow[] = [
    { r: a, s: 1, t: 0 },
    { r: b, s: 0, t: 1 },
  ];
  for (const division of divisions) {
    const [prev, last] = [ext[ext.length - 2], ext[ext.length - 1]];
    const q = division.q;
    ext.push({ q, r: prev.r - q * last.r, s: prev.s - q * last.s, t: prev.t - q * last.t });
  }

  const g = gcd(a, b);
  const [, x, y] = extendedGcd(a, b);
  const steps: EuclidStep[] = [];
  let shown = 0;
  let rows = mode === 'gcd' ? 0 : 2;
  const push = (note: string, line: number, division: number, freshFrom: number, restNow: Rect, filled = 3, done = false) =>
    steps.push({ note, line, squaresShown: shown, freshFrom, rest: restNow, rows, filled, division, done });

  if (mode === 'extended') {
    push(
      `Start the table with two rows that are true for any a and b: ${a} = ${a} × 1 + ${b} × 0, and ${b} = ${a} × 0 + ${b} × 1. Every new row will keep the rule r = a × s + b × t.`,
      1,
      -1,
      0,
      rests[0],
    );
  }

  divisions.forEach((division, index) => {
    const { a: big, b: small, q, r } = division;
    const squareLine = mode === 'gcd' ? 2 : 3;
    const restBefore = rests[index];
    if (q === 0) {
      push(`${big} is smaller than ${small}, so no ${small} by ${small} square fits: q = 0 and the remainder is ${big} itself. The two numbers just swap places.`, squareLine, index, shown, restBefore);
    } else if (q <= SQUARES_ONE_BY_ONE) {
      for (let k = 1; k <= q; k++) {
        const from = shown;
        shown++;
        const left = k === q ? r : big - k * small;
        const partial: Rect = restBefore.w >= restBefore.h ? { ...restBefore, x: restBefore.x + k * small, w: restBefore.w - k * small } : { ...restBefore, y: restBefore.y + k * small, h: restBefore.h - k * small };
        const more = k < q ? `${left} is still at least ${small}, so another fits.` : left === 0 ? 'Nothing is left over.' : `${left} is less than ${small}, so no more fit: q = ${q}.`;
        push(`Cut ${article(small)} ${small} by ${small} square off the ${big} by ${small} rectangle: square ${k} of ${q}. ${more}`, squareLine, index, from, partial);
      }
    } else {
      const from = shown;
      shown += q;
      push(`${small} by ${small} squares fit ${q} times along the side of ${big}, since ${q} × ${small} = ${fmt(q * small)} and ${big} − ${fmt(q * small)} = ${r} is less than ${small}. Cut all ${q} at once.`, squareLine, index, from, rests[index + 1]);
    }

    if (mode === 'gcd') {
      rows++;
      push(
        r === 0
          ? `${big} = ${q} × ${small} + 0. The squares fill the rectangle exactly, so the remainder is 0. Now a = ${small} and b = 0.`
          : `${big} = ${q} × ${small} + ${r}. What is left is ${article(r)} ${r} by ${small} rectangle, so now a = ${small} and b = ${r}. Any square that tiles the old rectangle also tiles this one.`,
        3,
        index,
        shown,
        rests[index + 1],
      );
    } else {
      const row = ext[index + 2];
      const [prev, last] = [ext[index], ext[index + 1]];
      rows++;
      push(`New r = ${prev.r} − ${q} × ${last.r} = ${row.r}: the remainder of ${prev.r} ÷ ${last.r}${row.r === 0 ? '. It is 0, so this is the last row' : ''}.`, 4, index, shown, rests[index + 1], 1);
      push(`New s = ${signed(prev.s)} − ${q} × ${operand(last.s)} = ${signed(row.s)}. The same sum as for r, done on the s column.`, 5, index, shown, rests[index + 1], 2);
      push(
        `New t = ${signed(prev.t)} − ${q} × ${operand(last.t)} = ${signed(row.t)}. Check the rule: ${a} × ${operand(row.s)} + ${b} × ${operand(row.t)} = ${signed(row.r)}.`,
        6,
        index,
        shown,
        rests[index + 1],
        3,
      );
    }
  });

  if (mode === 'gcd') {
    push(
      `b is 0, so the answer is a = ${g}. The last squares, ${g} by ${g}, tile every piece and so the whole ${a} by ${b} rectangle: gcd(${a}, ${b}) = ${g}.${g === 1 ? ' A gcd of 1 means the two numbers share no factor: they are coprime.' : ''}`,
      4,
      -1,
      shown,
      rests[rests.length - 1],
      3,
      true,
    );
  } else {
    push(
      `r reached 0, so the row above holds the answer: gcd = ${g}, x = ${signed(x)}, y = ${signed(y)}, and indeed ${a} × ${operand(x)} + ${b} × ${operand(y)} = ${g}.${g === 1 && b > 1 ? ` Since the gcd is 1, x mod ${b} = ${(((x % b) + b) % b)} is the inverse of ${a} modulo ${b}: RSA finds its private key this way.` : ''}`,
      7,
      -1,
      shown,
      rests[rests.length - 1],
      3,
      true,
    );
  }

  return { a, b, mode, gcd: g, x, y, divisions, squares, ext, steps };
}
