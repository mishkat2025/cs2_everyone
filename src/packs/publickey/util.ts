// Small helpers shared by the public-key pages. No React here.

import { LabError, type PowTrace } from '../../labs/numberTheory';

/** Modulo that never returns a negative number. */
export const mod = (n: number, m: number) => ((n % m) + m) % m;

/** A number for a note, with a real minus sign: −7 rather than -7. */
export const signed = (n: number) => (n < 0 ? `−${-n}` : String(n));

/** The same, in brackets when negative, for use after × or −: 2 × (−1). */
export const operand = (n: number) => (n < 0 ? `(−${-n})` : String(n));

/** Reads a whole number from a text box. Empty text, decimals and words all give NaN. */
export const readInt = (text: string) => (/^\s*-?\d+\s*$/.test(text) ? Number(text) : NaN);

/**
 * Runs a calculation that may reject its input. A LabError becomes a message
 * for the page to show; anything else is a real bug and is thrown on.
 */
export function attempt<T>(run: () => T): { result?: T; error?: string } {
  try {
    return { result: run() };
  } catch (caught) {
    if (caught instanceof LabError) return { error: caught.message };
    throw caught;
  }
}

/**
 * A small random number generator that always gives the same numbers for the
 * same seed (mulberry32). The pages use it so that a run can be repeated and
 * tested. It is nowhere near good enough for real keys.
 */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number from low to high (both included) drawn from a seeded generator. */
export const randomBetween = (random: () => number, low: number, high: number) =>
  low + Math.floor(random() * (high - low + 1));

/**
 * One sentence for each row of a square-and-multiply table, with the real
 * numbers in it. `name` is what is being computed, for example "h".
 */
export function powNotes(trace: PowTrace, name: string): string[] {
  const { modulus, exponent } = trace;
  return trace.rows.map((row, index) => {
    const before = index === 0 ? 1 % modulus : trace.rows[index - 1].y;
    const last = index === trace.rows.length - 1;
    const start = `${name}: bit ${row.i} of the exponent ${exponent} is ${row.bit}. `;
    const multiply =
      row.bit === 1
        ? `Multiply the result by a: ${before} × ${row.a} mod ${modulus} = ${row.y}. `
        : `The result stays ${row.y}. `;
    const square = last
      ? `That was the last bit, so ${name} = ${trace.result}.`
      : `Then square a for the next bit: ${row.a}² mod ${modulus} = ${row.aNext}.`;
    return start + multiply + square;
  });
}
