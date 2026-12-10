// Shamir secret sharing over a small prime field. The secret is the constant
// term of a random polynomial of degree k − 1; each share is one point on it.
// Any k shares rebuild the secret by Lagrange interpolation at x = 0, and
// fewer than k say nothing about it. No React here.

import { LabError, inverseTrace, isPrime } from '../../labs/numberTheory';
import { mod, randomBetween, seededRandom } from './util';

/** The primes the page offers: big enough for a few shares, small enough to plot every point. */
export const FIELD_PRIMES = [11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
export const MIN_K = 2;
export const MAX_K = 5;
export const MAX_SHARES = 8;
/** The combining step works with any prime up to this, so published examples can be checked. */
const MAX_PRIME = 100_000;

export interface Share {
  x: number;
  y: number;
}

/** f(x) mod p by Horner's rule. `coefficients[i]` is the coefficient of x^i. */
export function evaluate(coefficients: number[], x: number, p: number): number {
  let value = 0;
  for (let i = coefficients.length - 1; i >= 0; i--) value = mod(value * x + coefficients[i], p);
  return value;
}

/** The shares (1, f(1)) ... (n, f(n)). */
export function sharesFrom(coefficients: number[], n: number, p: number): Share[] {
  return Array.from({ length: n }, (_, i) => ({ x: i + 1, y: evaluate(coefficients, i + 1, p) }));
}

/**
 * The secret plus k − 1 random coefficients, each any number from 0 to p − 1.
 * The top one may be 0 too: if it were never 0, then k − 1 shares would rule
 * out one secret (the value their own line or curve gives at x = 0), and the
 * scheme would no longer reveal exactly nothing.
 */
export function drawCoefficients(secret: number, k: number, p: number, seed: number): number[] {
  const random = seededRandom(seed);
  const coefficients = [secret];
  for (let i = 1; i < k; i++) coefficients.push(randomBetween(random, 0, p - 1));
  return coefficients;
}

export interface LagrangeTerm {
  share: Share;
  /** The x of every other share being combined. */
  others: number[];
  /** Product of (0 − xm), reduced mod p. */
  num: number;
  /** Product of (xj − xm), reduced mod p. */
  den: number;
  denInverse: number;
  /** Lj(0) = num × den⁻¹ mod p: this share's weight. */
  weight: number;
  /** yj × Lj(0) mod p. */
  term: number;
}

function checkPrime(p: number) {
  if (!isPrime(p) || p > MAX_PRIME) throw new LabError(`The field size must be a prime up to ${MAX_PRIME}.`);
}

/** Lagrange interpolation at x = 0, one term per share. */
export function combine(p: number, shares: Share[]): { terms: LagrangeTerm[]; secret: number } {
  checkPrime(p);
  if (shares.length === 0) throw new LabError('Choose at least one share to combine.');
  const xs = shares.map((share) => share.x);
  if (new Set(xs.map((x) => mod(x, p))).size !== xs.length) throw new LabError('Two shares have the same x, so they are the same point. Each share needs its own x.');
  if (xs.some((x) => mod(x, p) === 0)) throw new LabError('A share at x = 0 would be the secret itself. Shares start at x = 1.');
  let secret = 0;
  const terms = shares.map((share) => {
    const others = xs.filter((x) => x !== share.x);
    const num = others.reduce((product, xm) => mod(product * -xm, p), 1);
    const den = others.reduce((product, xm) => mod(product * (share.x - xm), p), 1);
    const denInverse = inverseTrace(p, den).inverse!;
    const weight = mod(num * denInverse, p);
    const term = mod(share.y * weight, p);
    secret = mod(secret + term, p);
    return { share, others, num, den, denInverse, weight, term };
  });
  return { terms, secret };
}

/** The value at x of the lowest-degree polynomial through the given points, mod p. */
export function interpolateAt(points: Share[], x: number, p: number): number {
  let value = 0;
  for (const point of points) {
    let num = 1;
    let den = 1;
    for (const other of points) {
      if (other === point) continue;
      num = mod(num * (x - other.x), p);
      den = mod(den * (point.x - other.x), p);
    }
    value = mod(value + point.y * num * inverseTrace(p, den).inverse!, p);
  }
  return value;
}

/** That polynomial's value at every x from 0 to p − 1, for drawing. */
export const interpolateAll = (points: Share[], p: number) => Array.from({ length: p }, (_, x) => interpolateAt(points, x, p));

export interface ShamirStep {
  note: string;
  /** The pseudocode line this step belongs to. */
  line: number;
  phase: 'secret' | 'coefficients' | 'share' | 'combine' | 'result';
  /** How many shares have been handed out. */
  dealt: number;
  /** The share being combined, as an index into the chosen shares, or -1. */
  combining: number;
  /** Which part of that share's term has just been worked out. */
  part?: 'num' | 'den' | 'weight' | 'term';
  /** The sum of the finished terms. */
  sum: number;
}

export interface ShamirTrace {
  p: number;
  secret: number;
  k: number;
  n: number;
  coefficients: number[];
  /** f(x) for every x from 0 to p − 1. */
  curve: number[];
  shares: Share[];
  chosen: Share[];
  terms: LagrangeTerm[];
  recovered: number;
  enough: boolean;
  /** The polynomial through the chosen shares, at every x: what the combiners effectively rebuild. */
  rebuilt: number[];
  steps: ShamirStep[];
}

/** f(x) written out, for example "19 + 4x + 7x²". */
export function polynomialText(coefficients: number[]): string {
  const powers = ['', 'x', 'x²', 'x³', 'x⁴', 'x⁵'];
  return coefficients.map((c, i) => (i === 0 ? String(c) : `${c}${powers[i]}`)).join(' + ');
}

/** Checks the dealer's numbers. Throws a LabError that says what to type instead. */
export function checkSetup(p: number, secret: number, k: number, n: number, seed: number) {
  if (!FIELD_PRIMES.includes(p)) throw new LabError(`Choose a prime from ${FIELD_PRIMES[0]} to ${FIELD_PRIMES.at(-1)} for the field.`);
  if (!Number.isInteger(secret) || secret < 0 || secret >= p) throw new LabError(`The secret must be a whole number from 0 to ${p - 1}, because all arithmetic is modulo p = ${p}.`);
  if (!Number.isInteger(k) || k < MIN_K || k > MAX_K) throw new LabError(`The threshold k must be from ${MIN_K} to ${MAX_K}.`);
  if (!Number.isInteger(n) || n < k || n > MAX_SHARES) throw new LabError(`The number of shares must be from k = ${k} to ${MAX_SHARES}: there must be at least k shares for anyone to rebuild the secret.`);
  if (!Number.isInteger(seed) || seed < 0 || seed > 1_000_000_000) throw new LabError('The seed must be a whole number from 0 to 1 000 000 000.');
}

/** Dealing and combining as steps. `chosenXs` are the x values of the shares brought together. */
export function runShamir(p: number, secret: number, k: number, n: number, seed: number, chosenXs: number[]): ShamirTrace {
  checkSetup(p, secret, k, n, seed);
  const coefficients = drawCoefficients(secret, k, p, seed);
  const shares = sharesFrom(coefficients, n, p);
  const chosen = shares.filter((share) => chosenXs.includes(share.x));
  if (chosen.length === 0) throw new LabError('Tick at least one share to combine.');
  const { terms, secret: recovered } = combine(p, chosen);
  const curve = Array.from({ length: p }, (_, x) => evaluate(coefficients, x, p));
  const enough = chosen.length >= k;

  const steps: ShamirStep[] = [];
  let dealt = 0;
  let sum = 0;
  const push = (step: Omit<ShamirStep, 'dealt' | 'sum'>) => steps.push({ ...step, dealt, sum });

  push({
    phase: 'secret',
    line: 1,
    combining: -1,
    note: `The dealer puts the secret ${secret} at x = 0: it will be the constant term a0 of a polynomial. All arithmetic is modulo the prime p = ${p}, so every value stays from 0 to ${p - 1}.`,
  });
  const random = coefficients.slice(1).map((c, i) => `a${i + 1} = ${c}`).join(', ');
  push({
    phase: 'coefficients',
    line: 1,
    combining: -1,
    note: `The dealer draws ${k - 1} random coefficient${k > 2 ? 's' : ''} (seed ${seed}): ${random}. So f(x) = ${polynomialText(coefficients)} mod ${p}, a polynomial of degree ${k - 1} at most. Its points are drawn grey.`,
  });
  for (const share of shares) {
    dealt++;
    const parts = coefficients.map((c, i) => (i === 0 ? `${c}` : `${c} × ${share.x}${i > 1 ? `^${i}` : ''}`)).join(' + ');
    const raw = coefficients.reduce((total, c, i) => total + c * share.x ** i, 0);
    push({
      phase: 'share',
      line: 3,
      combining: -1,
      note: `Share ${share.x}: f(${share.x}) = ${parts} = ${raw}, and ${raw} mod ${p} = ${share.y}. Person ${share.x} gets the point (${share.x}, ${share.y}) and nothing else.`,
    });
  }

  const xsText = chosen.map((share) => share.x).join(', ');
  terms.forEach((term, j) => {
    const { x, y } = term.share;
    const othersText = term.others.length > 0 ? term.others.join(', ') : 'none';
    push({
      phase: 'combine',
      line: 7,
      combining: j,
      part: 'num',
      note:
        (j === 0 ? `Shares ${xsText} come together. ` : '') +
        (term.others.length === 0
          ? `Share (${x}, ${y}) is alone, so there are no other shares to multiply: num = 1.`
          : `Share (${x}, ${y}): multiply (0 − xm) over the other shares (x = ${othersText}): num = ${term.others.map((xm) => `(0 − ${xm})`).join(' × ')} mod ${p} = ${term.num}.`),
    });
    push({
      phase: 'combine',
      line: 8,
      combining: j,
      part: 'den',
      note:
        term.others.length === 0
          ? 'With no other shares, den = 1 as well.'
          : `Then multiply (${x} − xm) over the same shares: den = ${term.others.map((xm) => `(${x} − ${xm})`).join(' × ')} mod ${p} = ${term.den}.`,
    });
    push({
      phase: 'combine',
      line: 9,
      combining: j,
      part: 'weight',
      note: `Dividing modulo p means multiplying by an inverse: ${term.den}⁻¹ mod ${p} = ${term.denInverse}, since ${term.den} × ${term.denInverse} leaves 1. The weight of this share is L = ${term.num} × ${term.denInverse} mod ${p} = ${term.weight}.`,
    });
    sum = mod(sum + term.term, p);
    push({
      phase: 'combine',
      line: 10,
      combining: j,
      part: 'term',
      note: `Its contribution is y × L = ${y} × ${term.weight} mod ${p} = ${term.term}. Running total: ${sum}.`,
    });
  });

  push({
    phase: 'result',
    line: 11,
    combining: -1,
    note: enough
      ? `The total is ${recovered}, the secret. ${chosen.length} shares fix a polynomial of degree ${k - 1} or less completely, so it is the dealer's polynomial again (cyan) and its value at x = 0 is the secret.`
      : recovered === secret
        ? `The total is ${recovered}, which happens to be the secret, but only by luck: about 1 time in ${p}. ${chosen.length} share${chosen.length > 1 ? 's' : ''} cannot pin down a polynomial of degree ${k - 1}, so the combiners cannot tell this answer from any other.`
        : `The total is ${recovered}, but the secret is ${secret}. ${chosen.length} share${chosen.length > 1 ? 's' : ''} cannot pin down a polynomial of degree ${k - 1}: the combiners rebuilt a different, lower one (cyan). With fewer than k = ${k} shares every secret is still possible.`,
  });

  return { p, secret, k, n, coefficients, curve, shares, chosen, terms, recovered, enough, rebuilt: interpolateAll(chosen, p), steps };
}
