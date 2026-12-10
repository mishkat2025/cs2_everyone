// Fast exponentiation: base^exponent mod m by square and multiply. The
// exponent is read in binary from the left; every bit squares the result,
// which doubles the exponent reached so far, and a 1 bit also multiplies by
// the base, which adds one. BigInt throughout, so nothing overflows.
// No React here.

import { fmt, reject } from './parse';

export const MAX_BASE = 10n ** 12n;
export const MAX_MODULUS = 10n ** 12n;
/** At most 40 bits, so the row of bit boxes always fits. */
export const MAX_EXPONENT = 2n ** 40n - 1n;

export type PowerOp = 'start' | 'square' | 'multiply' | 'done';

export interface PowerStep {
  note: string;
  line: number;
  op: PowerOp;
  /** The bit being worked on, counted from the left (0 = the top bit); -1 before the first and at the end. */
  bit: number;
  /** The result so far: base^reached mod m. */
  result: bigint;
  /** The exponent reached so far, from the bits read. */
  reached: bigint;
  /** Multiplications done so far (squares count as multiplications). */
  mults: number;
}

/** One line of the ladder: what was done and what came out. */
export interface LadderRow {
  op: 'square' | 'multiply';
  before: bigint;
  result: bigint;
  reached: bigint;
}

export interface PowerTrace {
  base: bigint;
  /** base mod m: what is actually multiplied in. */
  reduced: bigint;
  exponent: bigint;
  modulus: bigint;
  /** The exponent in binary, top bit first. */
  bits: string;
  result: bigint;
  ladder: LadderRow[];
  /** Square and multiply's count, and the one-at-a-time count (exponent multiplications). */
  fastCount: number;
  naiveCount: bigint;
  steps: PowerStep[];
}

/** Reads a whole number that may be too large for a plain number. */
export function readBig(text: string, name: string, low: bigint, high: bigint): bigint {
  const clean = text.trim().replace(/[\s_]/g, '');
  const range = `a whole number from ${fmt(low)} to ${fmt(high)}`;
  if (clean === '') reject(`Type ${name}: ${range}.`);
  if (!/^\d+$/.test(clean) || clean.length > 20) reject(`${name.charAt(0).toUpperCase() + name.slice(1)} must be ${range}.`);
  const value = BigInt(clean);
  if (value < low || value > high) reject(`${name.charAt(0).toUpperCase() + name.slice(1)} must be ${range}; ${fmt(value)} is out of range.`);
  return value;
}

/** base^exponent mod m, right to left, without steps: an independent check for the tests. */
export function modPowBig(base: bigint, exponent: bigint, m: bigint): bigint {
  let result = 1n % m;
  let b = base % m;
  for (let e = exponent; e > 0n; e >>= 1n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
  }
  return result;
}

export function runPower(baseText: string, exponentText: string, modulusText: string): PowerTrace {
  const base = readBig(baseText, 'the base', 0n, MAX_BASE);
  const exponent = readBig(exponentText, 'the exponent', 0n, MAX_EXPONENT);
  const modulus = readBig(modulusText, 'the modulus m', 2n, MAX_MODULUS);
  const reduced = base % modulus;
  const bits = exponent.toString(2);
  const steps: PowerStep[] = [];
  const ladder: LadderRow[] = [];
  let result = 1n;
  let reached = 0n;
  let mults = 0;

  const push = (note: string, line: number, op: PowerOp, bit: number) => steps.push({ note, line, op, bit, result, reached, mults });

  push(
    `Start with result = 1, which is ${base}^0. The exponent ${fmt(exponent)} in binary is ${bits}: ${bits.length} bit${bits.length === 1 ? '' : 's'} to read from the left.${reduced !== base ? ` The base is first reduced: ${fmt(base)} mod ${fmt(modulus)} = ${fmt(reduced)}.` : ''}`,
    1,
    'start',
    -1,
  );

  for (let i = 0; i < bits.length; i++) {
    const bit = bits[i];
    const before = result;
    result = (result * result) % modulus;
    reached *= 2n;
    mults++;
    ladder.push({ op: 'square', before, result, reached });
    const squareSum = `${fmt(before)} × ${fmt(before)} mod ${fmt(modulus)} = ${fmt(result)}`;
    push(
      `Bit ${i + 1} is ${bit}. Square: ${squareSum}. Squaring doubles the exponent reached, so the result is now ${base}^${fmt(reached)}.${bit === '0' ? ' The bit is 0, so there is no multiply.' : ''}`,
      3,
      'square',
      i,
    );
    if (bit === '1') {
      const was = result;
      result = (result * reduced) % modulus;
      reached += 1n;
      mults++;
      ladder.push({ op: 'multiply', before: was, result, reached });
      push(
        `The bit is 1, so multiply by the base: ${fmt(was)} × ${fmt(reduced)} mod ${fmt(modulus)} = ${fmt(result)}. That adds one to the exponent: ${base}^${fmt(reached)}.`,
        5,
        'multiply',
        i,
      );
    }
  }

  push(
    `All the bits are read and the exponent reached is ${fmt(exponent)}, so ${base}^${fmt(exponent)} mod ${fmt(modulus)} = ${fmt(result)}. That took ${mults} multiplication${mults === 1 ? '' : 's'}; multiplying by ${base} one at a time takes ${fmt(exponent)}.`,
    6,
    'done',
    -1,
  );

  return { base, reduced, exponent, modulus, bits, result, ladder, fastCount: mults, naiveCount: exponent, steps };
}
