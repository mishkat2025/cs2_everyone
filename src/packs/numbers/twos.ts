// Two's complement: how a computer stores negative whole numbers in a fixed
// number of bits, and why plain binary addition then works for them too.
// A negative number is made by writing its size in binary, flipping every
// bit and adding one. Two numbers are added bit by bit from the right with a
// carry; subtracting is adding the flipped bits with a starting carry of 1.
// No React here.

import { intIn, signed } from './parse';

export type Width = 4 | 8;
export type TwosOp = 'add' | 'sub';
export type Bit = 0 | 1;

/** The smallest and largest number that fits in `width` bits. */
export const lowest = (width: Width) => -(2 ** (width - 1));
export const highest = (width: Width) => 2 ** (width - 1) - 1;

/** The bit pattern that stores n, as an unsigned number from 0 to 2^width − 1. */
export function encode(n: number, width: Width): number {
  if (n >= 0) return n;
  const flipped = encode(-n, width) ^ (2 ** width - 1);
  return flipped + 1;
}

/** The signed number a bit pattern stands for: the top bit is worth −2^(width − 1). */
export const decode = (pattern: number, width: Width) => (pattern >= 2 ** (width - 1) ? pattern - 2 ** width : pattern);

/** The bits of a pattern, rightmost (bit 0) first. */
export const bitsOf = (pattern: number, width: Width): Bit[] => Array.from({ length: width }, (_, k) => ((pattern >> k) & 1) as Bit);

/** Bits written the usual way round, top bit first: 00101101. */
export const bitText = (bits: (Bit | null)[]) => [...bits].reverse().map((bit) => (bit === null ? '?' : bit)).join('');

/** The place value of bit k: the top bit counts negative. */
export const weight = (k: number, width: Width) => (k === width - 1 ? -(2 ** k) : 2 ** k);

/** One row of the working for writing a number in bits. */
export interface WorkRow {
  label: string;
  bits: Bit[];
}

/** The working for one of the two numbers while it is being written in bits. */
export interface Work {
  name: 'a' | 'b';
  value: number;
  rows: WorkRow[];
}

export interface TwosStep {
  note: string;
  line: number;
  /** The rows of working for the number being written in bits, or null when nothing is being written. */
  work: Work | null;
  /** The adder's rows, or null while not known yet. */
  a: Bit[] | null;
  /** The row that is added to a: b itself, or b with every bit flipped when subtracting. */
  addend: Bit[] | null;
  /** carries[k] is the carry into bit k; carries[width] is the carry out of the top bit. */
  carries: (Bit | null)[];
  sum: (Bit | null)[];
  /** The bit being added now, or -1. */
  focus: number;
  /** Known only at the end. */
  overflow: boolean | null;
  /** Which numbers are marked on the wheel. */
  showA: boolean;
  showB: boolean;
  showResult: boolean;
  done: boolean;
}

export interface TwosTrace {
  width: Width;
  op: TwosOp;
  a: number;
  b: number;
  aBits: Bit[];
  bBits: Bit[];
  addend: Bit[];
  carryIn: Bit;
  sumBits: Bit[];
  /** The number the stored answer stands for. */
  result: number;
  /** The true answer, which may not fit. */
  exact: number;
  overflow: boolean;
  carries: Bit[];
  steps: TwosStep[];
}

/** "−128 + 64 + 16 + 8 + 2 + 1 = −37": the place values of the 1 bits added up. */
export function weightSum(bits: Bit[], width: Width): string {
  const parts = bits.flatMap((bit, k) => (bit ? [weight(k, width)] : [])).reverse();
  const total = parts.reduce((sum, part) => sum + part, 0);
  if (parts.length === 0) return 'every bit is 0, so it is 0';
  if (parts.length === 1) return `only the bit worth ${signed(parts[0])} is set, so it is ${signed(total)}`;
  const sum = parts.map((part, i) => (i === 0 ? signed(part) : part < 0 ? `− ${-part}` : `+ ${part}`)).join(' ');
  return `${sum} = ${signed(total)}`;
}

export function runTwos(aText: string, bText: string, op: TwosOp, width: Width): TwosTrace {
  const low = lowest(width);
  const high = highest(width);
  const a = intIn(aText, 'the number a', low, high);
  const b = intIn(bText, 'the number b', low, high);
  const mask = 2 ** width - 1;
  const top = width - 1;

  const aBits = bitsOf(encode(a, width), width);
  const bBits = bitsOf(encode(b, width), width);
  const addend = op === 'add' ? bBits : bitsOf(encode(b, width) ^ mask, width);
  const carryIn: Bit = op === 'add' ? 0 : 1;

  // The addition itself, done once here so the steps can show it a bit at a time.
  const carries: Bit[] = [carryIn];
  const sumBits: Bit[] = [];
  for (let k = 0; k < width; k++) {
    const s = aBits[k] + addend[k] + carries[k];
    sumBits.push((s % 2) as Bit);
    carries.push((s >> 1) as Bit);
  }
  const overflow = aBits[top] === addend[top] && sumBits[top] !== aBits[top];
  const result = decode(sumBits.reduce<number>((sum, bit, k) => sum + bit * 2 ** k, 0), width);
  const exact = op === 'add' ? a + b : a - b;

  const steps: TwosStep[] = [];
  let work: Work | null = null;
  let shownA: Bit[] | null = null;
  let shownAddend: Bit[] | null = null;
  const shownCarries: (Bit | null)[] = new Array(width + 1).fill(null);
  const shownSum: (Bit | null)[] = new Array(width).fill(null);
  let showA = false;
  let showB = false;

  const push = (note: string, line: number, focus = -1, extra: Partial<TwosStep> = {}) =>
    steps.push({
      note,
      line,
      work: work && { ...work, rows: [...work.rows] },
      a: shownA,
      addend: shownAddend,
      carries: [...shownCarries],
      sum: [...shownSum],
      focus,
      overflow: null,
      showA,
      showB,
      showResult: false,
      done: false,
      ...extra,
    });

  /** The steps that write one number in bits. */
  const write = (name: 'a' | 'b', n: number, bits: Bit[]) => {
    if (n >= 0) {
      work = { name, value: n, rows: [{ label: `${n} in binary`, bits }] };
      if (name === 'a') showA = true;
      else showB = true;
      push(
        `${name} = ${n} is not negative, so it is stored as plain binary: ${bitText(bits)}. The top bit is 0, which marks a number that is not negative.`,
        1,
      );
      return;
    }
    const size = -n;
    const sizeBits = bitsOf(size, width);
    work = { name, value: n, rows: [{ label: `${size} in binary`, bits: sizeBits }] };
    const tooBig = size > high ? ` (${size} itself is too big for ${width} signed bits, but its pattern still fits)` : '';
    push(`${name} = ${signed(n)} is negative. Start with its size, ${size}, in binary: ${bitText(sizeBits)}${tooBig}.`, 2);
    const flipped = bitsOf(size ^ mask, width);
    work.rows.push({ label: 'flip every bit', bits: flipped });
    // Flipping gives n − 1. For the most negative number that does not fit either, and the pattern wraps round to the top.
    const flippedMeans = n - 1 < low ? `${high}, which is ${signed(n - 1)} wrapped round the wheel` : signed(n - 1);
    push(
      `Flip every bit, 0 to 1 and 1 to 0: ${bitText(flipped)}. Flipping alone gives ${flippedMeans}: one less than we want, so there is one more step.`,
      3,
    );
    work.rows.push({ label: 'add one', bits });
    if (name === 'a') showA = true;
    else showB = true;
    const run = flipped.findIndex((bit) => bit === 0);
    const ripple = run > 0 ? ` The 1 carries through the ${run} trailing 1${run > 1 ? 's' : ''} on the right, turning them to 0s.` : '';
    push(
      `Add one: ${bitText(bits)}.${ripple} Check it with the top bit worth ${signed(-(2 ** top))}: ${weightSum(bits, width)}.`,
      4,
    );
  };

  push(
    `Each number is first written in ${width} bits, then the two rows are added bit by bit from the right. The top bit is worth ${signed(-(2 ** top))} instead of ${2 ** top}.`,
    0,
  );
  write('a', a, aBits);
  shownA = aBits;
  write('b', b, bBits);
  work = null;

  if (op === 'sub') {
    shownAddend = addend;
    shownCarries[0] = 1;
    push(
      `To subtract b, add −b instead. Flip every bit of b (${bitText(bBits)} becomes ${bitText(addend)}) and start the carry at 1 instead of 0: flipping and adding one is exactly how −b is made.`,
      12,
    );
  } else {
    shownAddend = bBits;
    shownCarries[0] = 0;
  }

  for (let k = 0; k < width; k++) {
    const s = aBits[k] + addend[k] + carries[k];
    shownSum[k] = sumBits[k];
    shownCarries[k + 1] = carries[k + 1];
    const where = k === top ? `Bit ${k}, the top (sign) bit` : `Bit ${k}`;
    const next = k === top ? (carries[k + 1] ? ' The carry out of the top bit has nowhere to go: it is thrown away.' : '') : '';
    push(
      `${where}: ${aBits[k]} + ${addend[k]} + carry ${carries[k]} = ${s}, so write ${sumBits[k]} and carry ${carries[k + 1]}.${next}`,
      8,
      k,
    );
  }

  const intoTop = carries[top];
  const outOfTop = carries[width];
  const carryRule = `The carry into the top bit is ${intoTop} and the carry out is ${outOfTop}; they ${intoTop === outOfTop ? 'match' : 'differ'}, another sign of ${intoTop === outOfTop ? 'no overflow' : 'overflow'}.`;
  const addName = op === 'add' ? 'b' : 'the flipped b';
  if (overflow) {
    const kind = aBits[top] === 0 ? 'Two non-negative rows gave a negative-looking answer' : 'Two negative rows gave a non-negative answer';
    push(
      `Overflow. a and ${addName} both have top bit ${aBits[top]}, but the answer has top bit ${sumBits[top]}. ${kind}: the true answer ${signed(exact)} does not fit between ${signed(low)} and ${high}. ${carryRule}`,
      9,
      -1,
      { overflow: true },
    );
  } else {
    const why =
      aBits[top] !== addend[top]
        ? `a and ${addName} have different top bits, so the answer is always in range: no overflow.`
        : `a and ${addName} both have top bit ${aBits[top]} and so does the answer: no overflow.`;
    push(`${why} ${carryRule}`, 9, -1, { overflow: false });
  }

  const sumText = bitText(sumBits);
  const sentence = `${signed(a)} ${op === 'add' ? '+' : '−'} ${b < 0 ? `(${signed(b)})` : b}`;
  push(
    overflow
      ? `The stored answer ${sumText} stands for ${signed(result)}, not ${signed(exact)}: ${weightSum(sumBits, width)}. On the wheel, ${sentence} went past the edge between ${high} and ${signed(low)} and wrapped round.`
      : `The answer ${sumText} stands for ${signed(result)}, which is ${sentence}: ${weightSum(sumBits, width)}. The same adder works for negative numbers with no extra rules.`,
    10,
    -1,
    { overflow, showResult: true, done: true },
  );

  return { width, op, a, b, aBits, bBits, addend, carryIn, sumBits, result, exact, overflow, carries, steps };
}
