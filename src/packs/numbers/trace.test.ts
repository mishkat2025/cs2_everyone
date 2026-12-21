// Trace adapters of the numbers pack: each trace says the same as the page's own steps (the shared contract),
// its result is the generator's own answer, its counters never go down, and the answers are checked against
// independent reference code written here (trial division, BigInt arithmetic, parseInt and toString, brute
// force), never against the pack's own helpers.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import type { Trace } from '../../engine/trace';
import { runBases, type BaseFrom } from './bases';
import { runBisection } from './bisection';
import { runEuclid, type EuclidMode } from './euclid';
import { runPower } from './fastPower';
import { topics } from './index';
import { attempt } from './parse';
import { runSieve } from './sieve';
import { basesTrace, bisectionTrace, euclidTrace, powerTrace, sieveTrace, twosTrace } from './trace';
import { runTwos, type TwosOp, type Width } from './twos';

/** A small random number generator that gives the same numbers every run (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = seeded(8008);
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));

/** Every counter of every step is at least what it was on the step before. */
function expectCountersNeverGoDown(trace: Trace<unknown, unknown, unknown>) {
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    expect(Object.keys(step.counters).length).toBeGreaterThan(0);
    for (const [name, value] of Object.entries(step.counters)) expect(value, `${name} at step ${step.index}`).toBeGreaterThanOrEqual(before[name] ?? 0);
    before = step.counters;
  }
  expect(trace.result.stats).toEqual(trace.steps.at(-1)!.counters);
}

/** The text version never points at the picture. */
function expectNoPointing(trace: Trace<unknown, unknown, unknown>) {
  for (const step of trace.steps) expect(step.a11y).not.toMatch(/\b(wheel|ladder|arrow|green|red|pink|shown above|on the left of the picture)\b/i);
}

// ---------------------------------------------------------------- sieve-of-eratosthenes

const isPrimeByTrial = (k: number) => {
  if (k < 2) return false;
  for (let d = 2; d * d <= k; d++) if (k % d === 0) return false;
  return true;
};

describe('sieve-of-eratosthenes trace', () => {
  it.each([
    ['default: up to 100, one number at a time', '100', false],
    ['up to 48, one number at a time', '48', false],
    ['up to 150, all multiples at once', '150', true],
    ['up to 10, the smallest limit, all multiples at once', '10', true],
  ])('keeps the contract: %s', (_, n, grouped) => {
    const run = runSieve(n, grouped);
    const trace = sieveTrace(run, grouped);
    expectTraceContract(trace, 'sieve-of-eratosthenes', run.steps);
    expectCountersNeverGoDown(trace);
    expectNoPointing(trace);
  });

  it('the primes equal independent trial division, for every limit from 10 to 150', () => {
    for (let n = 10; n <= 150; n++) {
      for (const grouped of [false, true]) {
        const run = runSieve(String(n), grouped);
        const byTrial = Array.from({ length: n + 1 }, (_, k) => k).filter(isPrimeByTrial);
        expect(run.primes, `n = ${n}`).toEqual(byTrial);
        // The last picture marks exactly those numbers as prime and every other number from 2 up as crossed.
        const cells = run.steps.at(-1)!.cells;
        for (let k = 2; k <= n; k++) expect(cells[k], `n = ${n}, k = ${k}`).toBe(isPrimeByTrial(k) ? 'prime' : 'crossed');
      }
    }
  });

  it('each crossed number is composite and is crossed by a prime factor of it', () => {
    for (const n of [30, 100, 150]) {
      for (const grouped of [false, true]) {
        const trace = sieveTrace(runSieve(String(n), grouped), grouped);
        for (const step of trace.steps) {
          const hits = step.event.type === 'again' ? [step.event.hit] : step.event.crossed;
          for (const m of hits) {
            expect(isPrimeByTrial(m), `${m} is composite`).toBe(false);
            expect(isPrimeByTrial(step.event.p), `${step.event.p} is prime`).toBe(true);
            expect(m % step.event.p, `${step.event.p} divides ${m}`).toBe(0);
            expect(m, `crossing starts at ${step.event.p}²`).toBeGreaterThanOrEqual(step.event.p * step.event.p);
          }
        }
      }
    }
  });

  it('the counters equal the crossing-off events counted from the steps, and the moves equal an independent count', () => {
    for (const n of [10, 48, 100, 150]) {
      for (const grouped of [false, true]) {
        const trace = sieveTrace(runSieve(String(n), grouped), grouped);
        let crossed = 0;
        let moves = 0;
        let primes = 0;
        for (const step of trace.steps) {
          const { type, crossed: now, p } = step.event;
          crossed += now.length;
          if (type === 'cross' || type === 'again') moves += 1;
          if (type === 'cross-all') moves += Math.floor((n - p * p) / p) + 1;
          if (type === 'prime') primes += 1;
          expect(step.counters.crossedOff, `n = ${n}, step ${step.index}`).toBe(crossed);
          expect(step.counters.moves, `n = ${n}, step ${step.index}`).toBe(moves);
          if (type !== 'rest') expect(step.counters.primesFound).toBe(primes);
        }
        // Every prime p with p² ≤ n crosses off p², p² + p, ... up to n, one move each.
        let expected = 0;
        for (let p = 2; p * p <= n; p++) if (isPrimeByTrial(p)) expected += Math.floor((n - p * p) / p) + 1;
        expect(trace.result.stats.moves, `n = ${n}`).toBe(expected);
        expect(trace.result.stats.crossedOff).toBe(n - 1 - trace.result.stats.primesFound);
      }
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runSieve('100', false);
    const trace = sieveTrace(run, false);
    const last = run.steps.at(-1)!;
    expect(trace.result.summary).toContain(`There are ${run.primes.length} primes up to 100`);
    expect(trace.result.summary).toContain(run.primes.join(', '));
    expect(trace.result.stats).toEqual({ primesFound: last.primesFound, crossedOff: last.crossedCount, moves: last.moves });
    expect(trace.result.stats.primesFound).toBe(25);
    expect(trace.result.stats.crossedOff).toBe(100 - 1 - 25);
  });

  it('empty and invalid limits give a message and no steps', () => {
    for (const bad of ['', 'ten', '9', '151', '12.5']) {
      const { result, error } = attempt(() => runSieve(bad, false));
      expect(result).toBeUndefined();
      expect(error).toMatch(/limit n/);
    }
  });
});

// ---------------------------------------------------------------- euclid-gcd

const bigGcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : bigGcd(b, a % b));

describe('euclid-gcd trace', () => {
  it.each([
    ['default: 1071 and 462', '1071', '462', 'gcd'],
    ['1071 and 462, extended', '1071', '462', 'extended'],
    ['36 and 60: they swap', '36', '60', 'gcd'],
    ['100 and 7: many squares at once', '100', '7', 'extended'],
    ['7 and 7: one division', '7', '7', 'extended'],
    ['1 and 99 999: a swap, then 99 999 squares at once', '1', '99999', 'gcd'],
  ])('keeps the contract: %s', (_, a, b, mode) => {
    const run = runEuclid(a, b, mode as EuclidMode);
    const trace = euclidTrace(run);
    expectTraceContract(trace, 'euclid-gcd', run.steps);
    expectCountersNeverGoDown(trace);
    expectNoPointing(trace);
  });

  it('the gcd equals an independent BigInt gcd, and a × x + b × y = gcd, on 300 random pairs', () => {
    for (let i = 0; i < 300; i++) {
      const a = between(1, 99_999);
      const b = between(1, 99_999);
      for (const mode of ['gcd', 'extended'] as const) {
        const run = runEuclid(String(a), String(b), mode);
        const g = bigGcd(BigInt(a), BigInt(b));
        expect(BigInt(run.gcd), `gcd(${a}, ${b})`).toBe(g);
        expect(BigInt(a) * BigInt(run.x) + BigInt(b) * BigInt(run.y), `${a}x + ${b}y`).toBe(g);
        expect(euclidTrace(run).result.summary).toContain(`gcd(${a}, ${b}) = ${g}`);
      }
    }
  });

  it('the number of divisions counted matches the remainders an independent loop makes', () => {
    for (const [a, b] of [[1071, 462], [89, 55], [36, 60], [17, 60], [99_999, 1]]) {
      let count = 0;
      for (let [x, y] = [a, b]; y !== 0; [x, y] = [y, x % y]) count++;
      for (const mode of ['gcd', 'extended'] as const) expect(euclidTrace(runEuclid(String(a), String(b), mode)).result.stats.divisions).toBe(count);
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runEuclid('17', '60', 'extended');
    const trace = euclidTrace(run);
    expect(trace.steps.at(-1)!.change.done).toBe(true);
    expect(trace.result.summary).toContain('gcd(17, 60) = 1');
    expect(trace.result.summary).toContain(`x = ${run.x < 0 ? '−' + -run.x : run.x}`);
    expect(trace.result.stats).toEqual({ divisions: run.divisions.length, squaresCut: run.squares.length });
  });

  it('empty and invalid numbers give a message and no steps', () => {
    for (const [a, b] of [['', '5'], ['5', ''], ['0', '5'], ['abc', '5'], ['100000', '5']]) {
      const { result, error } = attempt(() => runEuclid(a, b, 'gcd'));
      expect(result).toBeUndefined();
      expect(error).toMatch(/\b[ab]\b/);
    }
  });
});

// ---------------------------------------------------------------- fast-exponentiation

/** Square and multiply written independently, right to left, for exponents too big for BigInt's own **. */
function referenceModPow(base: bigint, exponent: bigint, m: bigint): bigint {
  let result = 1n;
  let square = base % m;
  for (let e = exponent; e > 0n; e /= 2n) {
    if (e % 2n === 1n) result = (result * square) % m;
    square = (square * square) % m;
  }
  return result % m;
}

describe('fast-exponentiation trace', () => {
  it.each([
    ['default: 2790^413 mod 3233', '2790', '413', '3233'],
    ['2^1024 mod 1000', '2', '1024', '1000'],
    ['exponent 0', '7', '0', '13'],
    ['0^0 mod 2', '0', '0', '2'],
    ['a base that reduces to 0: 999 999 999 999^5 mod 7', '999999999999', '5', '7'],
  ])('keeps the contract: %s', (_, base, exponent, modulus) => {
    const run = runPower(base, exponent, modulus);
    const trace = powerTrace(run);
    expectTraceContract(trace, 'fast-exponentiation', run.steps);
    expectCountersNeverGoDown(trace);
    expectNoPointing(trace);
  });

  it('the result equals BigInt(a) ** BigInt(b) % BigInt(m) for exponents up to 3000', () => {
    for (let i = 0; i < 150; i++) {
      const a = between(0, 1_000_000);
      const b = between(0, 3000);
      const m = between(2, 1_000_000_007);
      const run = runPower(String(a), String(b), String(m));
      expect(run.result, `${a}^${b} mod ${m}`).toBe(BigInt(a) ** BigInt(b) % BigInt(m));
    }
  });

  it('the result matches independent square and multiply for exponents up to 40 bits', () => {
    for (let i = 0; i < 100; i++) {
      const a = BigInt(between(0, 2 ** 31)) * BigInt(between(1, 400));
      const e = BigInt(between(0, 2 ** 20)) * BigInt(between(0, 2 ** 20));
      const m = BigInt(between(2, 2 ** 30)) * BigInt(between(1, 900));
      expect(runPower(String(a), String(e), String(m)).result, `${a}^${e} mod ${m}`).toBe(referenceModPow(a, e, m));
    }
  });

  it('squarings equal the binary digits of the exponent and multiplies equal its 1 digits', () => {
    for (const e of [0, 1, 2, 13, 17, 413, 1024, 1_000_000, 2 ** 40 - 1]) {
      const binary = e.toString(2);
      const trace = powerTrace(runPower('3', String(e), '1000000007'));
      expect(trace.result.stats.squarings, `e = ${e}`).toBe(binary.length);
      expect(trace.result.stats.multiplies, `e = ${e}`).toBe([...binary].filter((d) => d === '1').length);
      expect(trace.result.stats.multiplications).toBe(trace.result.stats.squarings + trace.result.stats.multiplies);
    }
  });

  it('edge cases equal BigInt **: base 0, exponent 0, a base that is a multiple of m, m = 2', () => {
    for (const [a, e, m] of [[0n, 0n, 2n], [0n, 5n, 7n], [5n, 0n, 2n], [14n, 3n, 7n], [999_999_999_999n, 5n, 7n], [10n ** 12n, 1n, 10n ** 12n - 1n]]) {
      const trace = powerTrace(runPower(String(a), String(e), String(m)));
      expect(trace.steps.at(-1)!.change.result, `${a}^${e} mod ${m}`).toBe(a ** e % m);
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runPower('2790', '413', '3233');
    const trace = powerTrace(run);
    expect(run.result).toBe(65n);
    expect(trace.steps.at(-1)!.change.op).toBe('done');
    expect(trace.steps.at(-1)!.change.result).toBe(run.result);
    expect(trace.result.summary).toContain('2790^413 mod 3233 = 65');
    expect(trace.result.stats.multiplications).toBe(run.fastCount);
  });

  it('empty and invalid numbers give a message and no steps', () => {
    for (const [a, e, m] of [['', '5', '7'], ['2', '', '7'], ['2', '5', ''], ['2', '5', '1'], ['-2', '5', '7'], ['2', String(2 ** 40), '7']]) {
      const { result, error } = attempt(() => runPower(a, e, m));
      expect(result).toBeUndefined();
      expect(error).toMatch(/base|exponent|modulus/);
    }
  });
});

// ---------------------------------------------------------------- number-bases

const RADIX: Record<BaseFrom, number> = { dec: 10, bin: 2, hex: 16 };

describe('number-bases trace', () => {
  it.each([
    ['default: 2024 from decimal', '2024', 'dec'],
    ['0 from decimal', '0', 'dec'],
    ['10101100 from binary', '10101100', 'bin'],
    ['BEEF from hex', 'BEEF', 'hex'],
    ['0 from binary', '0', 'bin'],
    ['0x00ff from hex, with leading zeros', '0x00ff', 'hex'],
    ['65 535, the largest, from decimal', '65535', 'dec'],
  ])('keeps the contract: %s', (_, text, from) => {
    const run = runBases(text, from as BaseFrom);
    const trace = basesTrace(run);
    expectTraceContract(trace, 'number-bases', run.steps);
    expectCountersNeverGoDown(trace);
    expectNoPointing(trace);
  });

  it('conversions equal parseInt(x, from).toString(to), and round trip, on 300 random values', () => {
    for (let i = 0; i < 300; i++) {
      const value = between(0, 65_535);
      for (const from of ['dec', 'bin', 'hex'] as const) {
        const written = value.toString(RADIX[from]);
        const run = runBases(written, from);
        const parsed = parseInt(written, RADIX[from]);
        expect(run.value).toBe(parsed);
        expect(run.binary).toBe(parsed.toString(2));
        expect(run.hex).toBe(parsed.toString(16).toUpperCase());
        // Round trip: the answer, read back in its own base, is the same number.
        expect(parseInt(run.binary, 2)).toBe(value);
        expect(parseInt(run.hex, 16)).toBe(value);
        expect(runBases(run.hex, 'hex').binary).toBe(run.binary);
      }
    }
  });

  it("the result is the generator's own answer, with one division per binary digit", () => {
    const run = runBases('2024', 'dec');
    const trace = basesTrace(run);
    expect(trace.steps.at(-1)!.change.done).toBe(true);
    expect(trace.result.summary).toBe('2024 in decimal is 11111101000 in binary and 7E8 in hexadecimal.');
    expect(trace.result.stats.divisions).toBe((2024).toString(2).length);
    expect(trace.result.stats.bitsKnown).toBe(run.width);
    expect(basesTrace(runBases('BEEF', 'hex')).result.stats.placeValuesAdded).toBe(4);
  });

  it('leading zeros, prefixes and lower case read as the same number as parseInt', () => {
    for (const [text, from, radix, digits] of [['0x00ff', 'hex', 16, '00ff'], ['0b0001', 'bin', 2, '0001'], ['beef', 'hex', 16, 'beef'], ['0000', 'bin', 2, '0000']] as const) {
      const run = runBases(text, from);
      expect(run.value, text).toBe(parseInt(digits, radix));
      expect(run.binary).toBe(parseInt(digits, radix).toString(2));
      expect(basesTrace(run).result.summary).toContain(`is ${run.binary} in binary`);
    }
  });

  it('empty and invalid numbers give a message and no steps', () => {
    for (const [text, from] of [['', 'dec'], ['65536', 'dec'], ['', 'bin'], ['102', 'bin'], ['1'.repeat(17), 'bin'], ['', 'hex'], ['XYZ', 'hex'], ['12345', 'hex']] as const) {
      const { result, error } = attempt(() => runBases(text, from));
      expect(result).toBeUndefined();
      expect(error!.length).toBeGreaterThan(10);
    }
  });
});

// ---------------------------------------------------------------- twos-complement

/** ((value + 2^bits) % 2^bits) in binary, padded to the width. */
const pattern = (value: number, bits: number) => ((value + 2 ** bits) % 2 ** bits).toString(2).padStart(bits, '0');
/** The signed value of a bit pattern, read independently: the top bit is worth −2^(bits − 1). */
const signedValue = (text: string) => [...text].reduce((sum, d, i) => sum + Number(d) * (i === 0 ? -(2 ** (text.length - 1)) : 2 ** (text.length - 1 - i)), 0);
const topFirst = (bits: number[]) => [...bits].reverse().join('');

describe('twos-complement trace', () => {
  it.each([
    ['default: 45 + (−37) in 8 bits', '45', '-37', 'add', 8],
    ['100 + 50: overflow', '100', '50', 'add', 8],
    ['0 − (−128): no room for 128', '0', '-128', 'sub', 8],
    ['4 bits: 3 − 5', '3', '5', 'sub', 4],
    ['−100 + (−50): overflow below', '-100', '-50', 'add', 8],
    ['4 bits: −8 − 1, overflow below', '-8', '1', 'sub', 4],
  ])('keeps the contract: %s', (_, a, b, op, width) => {
    const run = runTwos(a, b, op as TwosOp, width as Width);
    const trace = twosTrace(run);
    expectTraceContract(trace, 'twos-complement', run.steps);
    expectCountersNeverGoDown(trace);
    expectNoPointing(trace);
  });

  it('every pair in 4 bits and 300 random pairs in 8 bits: patterns, decoding, answer and overflow', () => {
    const pairs: [number, number, Width][] = [];
    for (let a = -8; a <= 7; a++) for (let b = -8; b <= 7; b++) pairs.push([a, b, 4]);
    for (let i = 0; i < 300; i++) pairs.push([between(-128, 127), between(-128, 127), 8]);
    for (const [a, b, width] of pairs) {
      for (const op of ['add', 'sub'] as const) {
        const run = runTwos(String(a), String(b), op, width);
        expect(topFirst(run.aBits)).toBe(pattern(a, width));
        expect(topFirst(run.bBits)).toBe(pattern(b, width));
        // Decoding round-trips: the pattern read back is the number typed.
        expect(signedValue(topFirst(run.aBits))).toBe(a);
        expect(signedValue(topFirst(run.bBits))).toBe(b);
        const exact = op === 'add' ? a + b : a - b;
        expect(run.exact).toBe(exact);
        expect(topFirst(run.sumBits), `${a} ${op} ${b}`).toBe(pattern(exact, width));
        expect(run.result).toBe(signedValue(pattern(exact, width)));
        const fits = exact >= -(2 ** (width - 1)) && exact <= 2 ** (width - 1) - 1;
        expect(run.overflow, `${a} ${op} ${b} overflow`).toBe(!fits);
        const trace = twosTrace(run);
        expect(trace.result.summary).toContain(fits ? 'no overflow' : 'overflow');
        // The text version says which way the answer wrapped: past the largest number, or below the smallest.
        const last = trace.steps.at(-1)!.a11y;
        if (exact > 2 ** (width - 1) - 1) expect(last, `${a} ${op} ${b}`).toContain(`went past ${2 ** (width - 1) - 1}, the largest number that fits`);
        else if (exact < -(2 ** (width - 1))) expect(last, `${a} ${op} ${b}`).toContain(`, the smallest number that fits, and wrapped round to ${2 ** (width - 1) - 1}.`);
        else expect(last).not.toMatch(/wrapped round/);
      }
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runTwos('100', '50', 'add', 8);
    const trace = twosTrace(run);
    expect(trace.steps.at(-1)!.change.done).toBe(true);
    expect(trace.steps.at(-1)!.change.overflow).toBe(true);
    expect(trace.result.summary).toContain('stands for −106, not the true answer 150: overflow.');
    expect(trace.result.stats).toEqual({ bitsAdded: 8 });
  });

  it('an overflow below the range is said as wrapping round to the largest number', () => {
    const last = twosTrace(runTwos('-100', '-50', 'add', 8)).steps.at(-1)!.a11y;
    expect(last).toContain('−100 + (−50) went below −128, the smallest number that fits, and wrapped round to 127.');
    const above = twosTrace(runTwos('100', '50', 'add', 8)).steps.at(-1)!.a11y;
    expect(above).toContain('100 + 50 went past 127, the largest number that fits, and wrapped round to −128.');
  });

  it('out-of-range, empty and invalid numbers give a message and no steps', () => {
    for (const [a, b, width] of [['', '1', 8], ['1', '', 8], ['128', '1', 8], ['-129', '1', 8], ['8', '1', 4], ['x', '1', 4]] as const) {
      const { result, error } = attempt(() => runTwos(a, b, 'add', width));
      expect(result).toBeUndefined();
      expect(error).toMatch(/number [ab]/);
    }
  });
});

// ---------------------------------------------------------------- binary-search-answer

/**
 * Brute force over the whole range: the largest k from 0 to `top` with k² ≤ target. It checks every k, so it
 * does not rely on the predicate being monotone. The page's bisection does rely on it: k² ≤ n is true up to the
 * root and false after it, which is what makes halving the range safe.
 */
function largestFitting(target: bigint, top: bigint): bigint {
  let best = -1n;
  for (let k = 0n; k <= top; k++) if (k * k <= target) best = k;
  return best;
}

describe('binary-search-answer (square roots by bisection) trace', () => {
  it.each([
    ['default: √1000 to 3 places', '1000', '3'],
    ['√2 to 6 places', '2', '6'],
    ['√144, a perfect square', '144', '2'],
    ['√0, whole part only', '0', '0'],
    ['√0 to 3 places', '0', '3'],
    ['√1, whole part only', '1', '0'],
    ['√1 000 000 000 to 6 places, the largest', '1000000000', '6'],
  ])('keeps the contract: %s', (_, n, places) => {
    const run = runBisection(n, places);
    const trace = bisectionTrace(run);
    expectTraceContract(trace, 'binary-search-answer', run.steps);
    expectCountersNeverGoDown(trace);
    expectNoPointing(trace);
  });

  it('the whole part equals a brute-force scan of the predicate k × k ≤ n over 0 to n', () => {
    for (let n = 0; n <= 400; n++) {
      const run = runBisection(String(n), '0');
      expect(BigInt(run.root), `n = ${n}`).toBe(largestFitting(BigInt(n), BigInt(n)));
      expect(run.answer).toBe(String(run.root));
    }
  });

  it('the decimals equal a brute-force scan over the range at 10^-p steps', () => {
    for (let i = 0; i < 40; i++) {
      const n = between(0, 50_000);
      const places = between(1, 3);
      const run = runBisection(String(n), String(places));
      const scale = 10n ** BigInt(places);
      const root = largestFitting(BigInt(n), 224n);
      // Scan k / 10^p from root to root + 1: the largest with (k / 10^p)² ≤ n.
      let best = root * scale;
      for (let k = root * scale; k <= (root + 1n) * scale; k++) if (k * k <= BigInt(n) * scale * scale) best = k;
      const expected = `${best / scale}.${(best % scale).toString().padStart(places, '0')}`;
      expect(run.answer.replace(/\s/g, ''), `√${n} to ${places} places`).toBe(expected);
    }
  });

  it('the largest n to 6 places equals an independent BigInt integer root of n × 10^12', () => {
    // floor(√n × 10^6) = floor(√(n × 10^12)), found here by Newton's method on BigInt, not by bisection.
    const bigRoot = (x: bigint) => {
      if (x < 2n) return x;
      let r = x;
      let next = (r + x / r) / 2n;
      while (next < r) [r, next] = [next, (next + x / next) / 2n];
      return r;
    };
    for (const n of [1_000_000_000, 999_999_999, 2, 3, 99]) {
      const scaled = bigRoot(BigInt(n) * 10n ** 12n);
      const expected = `${scaled / 10n ** 6n}.${(scaled % 10n ** 6n).toString().padStart(6, '0')}`;
      expect(runBisection(String(n), '6').answer.replace(/\s/g, ''), `√${n}`).toBe(expected);
    }
  });

  it("the result is the generator's own answer, and tries count every probe", () => {
    const run = runBisection('1000', '3');
    const trace = bisectionTrace(run);
    expect(run.answer).toBe('31.622');
    expect(trace.steps.at(-1)!.change.done).toBe(true);
    expect(trace.result.summary).toContain('√1000 = 31.622…');
    expect(trace.result.stats.tries).toBe(run.probes.length);
    expect(trace.steps.filter((step) => step.event.type === 'low-up' || step.event.type === 'high-down').length).toBe(run.probes.length);
  });

  it('empty and invalid input give a message and no steps', () => {
    for (const [n, places] of [['', '3'], ['abc', '3'], ['-4', '3'], ['1000000001', '3'], ['10', ''], ['10', '7']]) {
      const { result, error } = attempt(() => runBisection(n, places));
      expect(result).toBeUndefined();
      expect(error).toMatch(/number n|decimal places/);
    }
  });
});

// ---------------------------------------------------------------- the pages

describe('numbers pages show the steps as text', () => {
  it.each([
    ['sieve-of-eratosthenes', 'Sieve of Eratosthenes, step by step'],
    ['euclid-gcd', "Euclid's algorithm, step by step"],
    ['fast-exponentiation', 'Fast exponentiation, step by step'],
    ['number-bases', 'Binary and hexadecimal, step by step'],
    ['twos-complement', 'Two&#x27;s complement, step by step'],
    ['binary-search-answer', 'Square roots by bisection, step by step'],
  ])('%s draws a region with the text version', (id, label) => {
    const topic = topics.find((entry) => entry.id === id)!;
    const html = renderToString(createElement(() => topic.render()));
    expect(html).toContain('role="region"');
    expect(html.replace(/&#x27;|&#39;/g, "'")).toContain(`aria-label="${label.replace('&#x27;', "'")}"`);
    expect(html.replace(/<!-- -->/g, '')).toMatch(/All \d+ steps as text/);
  });
});
