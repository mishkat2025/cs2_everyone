// The Chinese remainder theorem: the one number below M = m1 × m2 × ... that
// leaves the chosen remainder for every modulus, built from partial products
// and their inverses. Also RSA decryption with the two primes separately and
// the answers joined back together. No React here.

import { LabError, inverseTrace, powTrace, rsaKeys, type InverseTrace } from '../../labs/numberTheory';
import { gcd } from '../../ciphers/util';
import { mod, operand, signed } from './util';

export const MIN_CONGRUENCES = 2;
export const MAX_CONGRUENCES = 4;
/** The largest modulus, so each wheel stays readable. */
export const MAX_MODULUS = 60;
/** The largest product M, so every number below it fits on the grid. */
export const MAX_PRODUCT = 2500;

export interface Congruence {
  /** The remainder. */
  a: number;
  /** The modulus. */
  m: number;
}

export interface CrtTerm {
  a: number;
  m: number;
  /** M / m: the product of the other moduli. */
  Mi: number;
  /** The inverse of Mi modulo m, with the extended Euclidean algorithm's table. */
  inverse: InverseTrace;
  y: number;
  /** a × Mi × y: leaves a modulo m and 0 modulo every other modulus. */
  term: number;
}

export interface CrtStep {
  note: string;
  /** The pseudocode line this step belongs to. */
  line: number;
  phase: 'product' | 'partial' | 'inverse' | 'term' | 'sum' | 'check';
  /** The congruence being worked on, or -1. */
  index: number;
  /** While an inverse is being found: how many rows of its table are done. */
  rows?: number;
  /** How many terms are finished. Also how many congruences the grid has applied. */
  terms: number;
  /** The number the wheels point at in this step, if any. */
  pointer?: number;
  /** The running sum of the finished terms. */
  sum: number;
}

export interface CrtTrace {
  congruences: Congruence[];
  M: number;
  terms: CrtTerm[];
  /** The sum of all the terms, before reducing. */
  total: number;
  x: number;
  steps: CrtStep[];
}

/** Checks the system and says what to type instead when it cannot be solved here. */
export function checkSystem(congruences: Congruence[]) {
  if (congruences.length < MIN_CONGRUENCES || congruences.length > MAX_CONGRUENCES) {
    throw new LabError(`Use from ${MIN_CONGRUENCES} to ${MAX_CONGRUENCES} congruences.`);
  }
  congruences.forEach(({ a, m }, i) => {
    const name = `Congruence ${i + 1}`;
    if (!Number.isInteger(m)) throw new LabError(`${name}: type a whole number as the modulus, for example 7.`);
    if (m < 2 || m > MAX_MODULUS) throw new LabError(`${name}: keep the modulus from 2 to ${MAX_MODULUS}.`);
    if (!Number.isInteger(a)) throw new LabError(`${name}: type a whole number as the remainder, for example 2.`);
    if (a < 0 || a >= m) throw new LabError(`${name}: a remainder modulo ${m} must be from 0 to ${m - 1}. ${a} is not.`);
  });
  for (let i = 0; i < congruences.length; i++) {
    for (let j = i + 1; j < congruences.length; j++) {
      const [mi, mj] = [congruences[i].m, congruences[j].m];
      const g = gcd(mi, mj);
      if (g > 1) {
        throw new LabError(
          `The moduli ${mi} and ${mj} share the factor ${g}, so they are not coprime and the theorem does not apply. Change one of them, for example to a prime that divides neither.`,
        );
      }
    }
  }
  const M = congruences.reduce((product, { m }) => product * m, 1);
  if (M > MAX_PRODUCT) throw new LabError(`The moduli multiply to ${M}. Keep the product at or below ${MAX_PRODUCT} so every number fits on the grid.`);
  return M;
}

/** Solves the system, without recording steps. */
export function solveCrt(congruences: Congruence[]): number {
  return runCrt(congruences).x;
}

/** The whole construction as steps. */
export function runCrt(congruences: Congruence[]): CrtTrace {
  const M = checkSystem(congruences);
  const steps: CrtStep[] = [];
  const terms: CrtTerm[] = [];
  let sum = 0;
  const push = (step: Omit<CrtStep, 'terms' | 'sum'>) => steps.push({ ...step, terms: terms.length, sum });
  const moduli = congruences.map(({ m }) => m);

  push({
    phase: 'product',
    line: 1,
    index: -1,
    note: `Multiply the moduli: M = ${moduli.join(' × ')} = ${M}. The answer will be the one number from 0 to ${M - 1} that fits every congruence.`,
  });

  congruences.forEach(({ a, m }, i) => {
    const Mi = M / m;
    const others = moduli.filter((_, j) => j !== i);
    push({
      phase: 'partial',
      line: 4,
      index: i,
      note: `Congruence ${i + 1}: x ≡ ${a} (mod ${m}). Take M${sub(i + 1)} = ${M} ÷ ${m} = ${Mi}, the product of the other moduli. Every multiple of ${Mi} leaves remainder 0 when divided by ${others.join(' or ')}.`,
    });

    const inverse = inverseTrace(m, Mi % m);
    const y = inverse.inverse!;
    inverse.rows.forEach((row, r) => {
      const last = r === inverse.rows.length - 1;
      push({
        phase: 'inverse',
        line: 5,
        index: i,
        rows: r + 1,
        note:
          (r === 0
            ? `Now find y with ${Mi} × y ≡ 1 (mod ${m}). ${Mi} mod ${m} = ${Mi % m}, so run the extended Euclidean algorithm on ${m} and ${Mi % m}. `
            : '') +
          `${row.r1} = ${row.q} × ${row.r2} + ${row.r}, and t = ${signed(row.t1)} − ${row.q} × ${operand(row.t2)} = ${signed(row.t)}.` +
          (last ? ` The remainder is 0, so y = ${signed(inverse.rawT)} mod ${m} = ${y}. Check: ${Mi} × ${y} = ${Mi * y}, which leaves 1 when divided by ${m}.` : ''),
      });
    });

    const term = a * Mi * y;
    terms.push({ a, m, Mi, inverse, y, term });
    sum += term;
    push({
      phase: 'term',
      line: 6,
      index: i,
      pointer: term,
      note: `Term ${i + 1} = a × M${sub(i + 1)} × y = ${a} × ${Mi} × ${y} = ${term}. It leaves ${a} modulo ${m}, because ${Mi} × ${y} leaves 1, and 0 modulo ${others.join(' and ')}. Running sum: ${sum}.`,
    });
  });

  const x = sum % M;
  push({
    phase: 'sum',
    line: 7,
    index: -1,
    pointer: x,
    note: `Add the terms: ${terms.map((t) => t.term).join(' + ')} = ${sum}. Each term fixes its own remainder and leaves the others alone. Reduce modulo ${M}: x = ${sum} mod ${M} = ${x}.`,
  });
  push({
    phase: 'check',
    line: 7,
    index: -1,
    pointer: x,
    note: `Check: ${congruences.map(({ a, m }) => `${x} mod ${m} = ${a}`).join(', ')}. Every remainder is right, and no other number from 0 to ${M - 1} does that. Adding ${M} gives the next one.`,
  });

  return { congruences, M, terms, total: sum, x, steps };
}

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
/** 12 as ₁₂, for names like M₁. */
export const sub = (n: number) => [...String(n)].map((digit) => SUBSCRIPTS[Number(digit)]).join('');

/* ---------- RSA with the Chinese remainder theorem ---------- */

export type Fault = 'none' | 'fault' | 'checked';

export interface RsaCrt {
  p: number;
  q: number;
  n: number;
  e: number;
  d: number;
  c: number;
  /** The message by the slow route: c^d mod n. */
  direct: number;
  dp: number;
  dq: number;
  /** c^dp mod p and c^dq mod q. With a fault, mp is one more than it should be. */
  mp: number;
  mq: number;
  /** q⁻¹ mod p. */
  qInverse: number;
  /** (mp − mq) × qInverse mod p. */
  h: number;
  /** mq + h × q: the joined answer. */
  m: number;
  /** Multiplications each route needs: one square per bit, plus one per 1 bit. */
  multsDirect: number;
  multsCrt: number;
  /**
   * Rough work for each route: multiplications × (bits of the modulus)², since
   * multiplying two k-bit numbers the school way takes about k² small steps.
   */
  workDirect: number;
  workCrt: number;
  /** m^e mod n, which is c again when m is right. */
  reEncrypted: number;
  /** gcd(m^e − c, n): a factor of n when one half was wrong. */
  leak: number;
}

const bits = (n: number) => n.toString(2).length;
const multiplications = (exponent: number) => {
  const binary = exponent.toString(2);
  return binary.length + [...binary].filter((bit) => bit === '1').length;
};

/**
 * Decrypts c both ways. `fault` 'fault' or 'checked' adds 1 to the half
 * worked out modulo p, as a hardware glitch might.
 */
export function rsaWithCrt(p: number, q: number, e: number, c: number, fault: Fault = 'none'): RsaCrt {
  const keys = rsaKeys(p, q, e);
  const { n, d } = keys;
  if (!Number.isInteger(c) || c < 0 || c >= n) throw new LabError(`The ciphertext must be a whole number from 0 to ${n - 1}.`);
  if (p === 2 || q === 2) throw new LabError('Use two odd primes. With 2, the half modulo 2 has nothing to work with.');
  const direct = powTrace(c, d, n).result;
  const dp = d % (p - 1);
  const dq = d % (q - 1);
  const rightMp = powTrace(c % p, dp, p).result;
  const mp = fault === 'none' ? rightMp : (rightMp + 1) % p;
  const mq = powTrace(c % q, dq, q).result;
  const qInverse = inverseTrace(p, q % p).inverse!;
  const h = mod((mp - mq) * qInverse, p);
  const m = mq + h * q;
  const reEncrypted = powTrace(m, e, n).result;
  return {
    p,
    q,
    n,
    e,
    d,
    c,
    direct,
    dp,
    dq,
    mp,
    mq,
    qInverse,
    h,
    m,
    multsDirect: multiplications(d),
    multsCrt: multiplications(dp) + multiplications(dq),
    workDirect: multiplications(d) * bits(n) ** 2,
    workCrt: multiplications(dp) * bits(p) ** 2 + multiplications(dq) * bits(q) ** 2,
    reEncrypted,
    leak: gcd(mod(reEncrypted - c, n), n),
  };
}
