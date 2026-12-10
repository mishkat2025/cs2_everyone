// Tests for the numbers pack: each topic's logic against JavaScript's own
// arithmetic (BigInt where the numbers get large) on many random inputs and
// against textbook examples, and each page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { topics } from './index';
import { runBases, toBase } from './bases';
import { extendedGcd, gcd, runEuclid } from './euclid';
import { MAX_EXPONENT, modPowBig, runPower } from './fastPower';
import { attempt } from './parse';
import { primesUpTo, runSieve } from './sieve';

const topic = (id: string) => topics.find((entry) => entry.id === id)!;
const draws = (id: string) => {
  const html = renderToString(topic(id).render());
  expect(html.length).toBeGreaterThan(200);
};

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
const random = seeded(2026);
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));

const isPrimeByTrial = (k: number) => {
  if (k < 2) return false;
  for (let d = 2; d * d <= k; d++) if (k % d === 0) return false;
  return true;
};

describe('sieve of Eratosthenes', () => {
  it('finds the 25 primes up to 100', () => {
    expect(primesUpTo(100)).toEqual([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97]);
  });

  it('agrees with trial division for every limit it accepts, in both paces', () => {
    for (let n = 10; n <= 150; n++) {
      const want = Array.from({ length: n + 1 }, (_, k) => k).filter(isPrimeByTrial);
      for (const grouped of [false, true]) {
        const trace = runSieve(String(n), grouped);
        expect(trace.primes).toEqual(want);
        const last = trace.steps.at(-1)!;
        const marked = last.cells.flatMap((cell, k) => (cell === 'prime' ? [k] : []));
        expect(marked).toEqual(want);
        expect(last.primesFound).toBe(want.length);
        expect(last.crossedCount).toBe(n - 1 - want.length);
      }
    }
  });

  it('never crosses off a prime and crosses multiples from the square up', () => {
    const trace = runSieve('120', false);
    for (const step of trace.steps) {
      for (const k of step.crossedNow) expect(isPrimeByTrial(k)).toBe(false);
      if (step.hit) {
        expect(step.hit % step.p).toBe(0);
        expect(step.hit).toBeGreaterThanOrEqual(step.p * step.p);
      }
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
    }
  });

  it('gives a run of a good length by default and a short one when grouped', () => {
    expect(runSieve('100', false).steps.length).toBeLessThanOrEqual(120);
    expect(runSieve('120', true).steps.length).toBeLessThan(30);
  });

  it('turns bad limits into messages', () => {
    for (const text of ['', 'abc', '5', '151', '12.5', '-3']) expect(attempt(() => runSieve(text, false)).error).toBeTruthy();
  });
});

const gcdBig = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcdBig(b, a % b));

describe("Euclid's algorithm", () => {
  it('matches the classic example gcd(1071, 462) = 21 with three divisions', () => {
    const trace = runEuclid('1071', '462', 'gcd');
    expect(trace.gcd).toBe(21);
    expect(trace.divisions).toEqual([
      { a: 1071, b: 462, q: 2, r: 147 },
      { a: 462, b: 147, q: 3, r: 21 },
      { a: 147, b: 21, q: 7, r: 0 },
    ]);
    expect(trace.squares.length).toBe(12);
  });

  it('finds x and y for the textbook pair 240 and 46', () => {
    // gcd(240, 46) = 2 = 240 × (−9) + 46 × 47.
    expect(extendedGcd(240, 46)).toEqual([2, -9, 47]);
    const trace = runEuclid('240', '46', 'extended');
    expect([trace.gcd, trace.x, trace.y]).toEqual([2, -9, 47]);
  });

  it('agrees with a BigInt gcd and keeps r = a s + b t on random pairs', () => {
    for (let i = 0; i < 400; i++) {
      const a = between(1, 99999);
      const b = between(1, 99999);
      const want = Number(gcdBig(BigInt(a), BigInt(b)));
      expect(gcd(a, b)).toBe(want);
      const trace = runEuclid(String(a), String(b), i % 2 ? 'gcd' : 'extended');
      expect(trace.gcd).toBe(want);
      expect(a * trace.x + b * trace.y).toBe(want);
      for (const row of trace.ext) expect(a * row.s + b * row.t).toBe(row.r);
      for (const d of trace.divisions) expect(d.q * d.b + d.r).toBe(d.a);
    }
  });

  it('tiles the whole rectangle with its squares', () => {
    for (const [a, b] of [[1071, 462], [36, 60], [100, 7], [89, 55], [5, 5], [1, 99999]]) {
      const trace = runEuclid(String(a), String(b), 'gcd');
      const area = trace.squares.reduce((sum, square) => sum + square.side * square.side, 0);
      expect(area).toBe(a * b);
      for (const square of trace.squares) {
        expect(square.x + square.side).toBeLessThanOrEqual(a);
        expect(square.y + square.side).toBeLessThanOrEqual(b);
      }
      const last = trace.steps.at(-1)!;
      expect(last.done).toBe(true);
      expect(last.squaresShown).toBe(trace.squares.length);
    }
  });

  it('writes a note for every step and keeps runs a sensible length', () => {
    for (const mode of ['gcd', 'extended'] as const) {
      const trace = runEuclid('1071', '462', mode);
      expect(trace.steps.length).toBeGreaterThan(10);
      for (const step of trace.steps) expect(step.note.length).toBeGreaterThan(20);
    }
    expect(runEuclid('75025', '46368', 'extended').steps.length).toBeLessThan(150);
  });

  it('turns bad numbers into messages', () => {
    for (const [a, b] of [['', '4'], ['0', '4'], ['4', '100000'], ['x', '3'], ['2.5', '3']]) {
      expect(attempt(() => runEuclid(a, b, 'gcd')).error).toBeTruthy();
    }
  });
});

const randomBig = (bits: number) => {
  let value = 0n;
  for (let i = 0; i < bits; i++) value = (value << 1n) | (random() < 0.5 ? 1n : 0n);
  return value;
};

describe('fast exponentiation', () => {
  it('matches the RSA example key n = 3233, e = 17, d = 413', () => {
    expect(runPower('65', '17', '3233').result).toBe(2790n);
    expect(runPower('2790', '413', '3233').result).toBe(65n);
    expect(runPower('4', '13', '497').result).toBe(445n);
    expect(runPower('2', '560', '561').result).toBe(1n);
  });

  it("agrees with BigInt's own ** on small numbers", () => {
    for (let i = 0; i < 300; i++) {
      const base = BigInt(between(0, 60));
      const exponent = BigInt(between(0, 200));
      const m = BigInt(between(2, 5000));
      expect(runPower(String(base), String(exponent), String(m)).result).toBe(base ** exponent % m);
    }
  });

  it('agrees with right-to-left square and multiply on large random inputs', () => {
    for (let i = 0; i < 200; i++) {
      const base = randomBig(39);
      const exponent = randomBig(40);
      const m = randomBig(39) + 2n;
      const trace = runPower(String(base), String(exponent), String(m));
      expect(trace.result).toBe(modPowBig(base, exponent, m));
      // One square per bit and one multiply per 1 bit.
      const bits = exponent.toString(2);
      expect(trace.fastCount).toBe(bits.length + [...bits].filter((bit) => bit === '1').length);
    }
  });

  it('keeps result = base^reached mod m at every step', () => {
    const trace = runPower('2790', '413', '3233');
    for (const step of trace.steps) {
      expect(step.result).toBe(modPowBig(2790n, step.reached, 3233n));
      expect(step.note.length).toBeGreaterThan(20);
    }
    expect(trace.steps.at(-1)!.reached).toBe(413n);
    expect(trace.steps.length).toBe(17);
    expect(runPower('3', String(MAX_EXPONENT), '1000000007').steps.length).toBeLessThanOrEqual(82);
  });

  it('turns bad numbers into messages', () => {
    for (const [b, e, m] of [['', '3', '7'], ['2', '-1', '7'], ['2', '3', '1'], ['2', '3', '0'], ['2', String(MAX_EXPONENT + 1n), '7'], ['2', '3', '1e5'], ['10000000000000', '2', '7']]) {
      expect(attempt(() => runPower(b, e, m)).error).toBeTruthy();
    }
  });
});

describe('binary and hexadecimal', () => {
  it("agrees with JavaScript's own toString and parseInt for every 16-bit value", () => {
    for (let n = 0; n <= 65535; n++) {
      expect(toBase(n, 2)).toBe(n.toString(2));
      expect(toBase(n, 16)).toBe(n.toString(16).toUpperCase());
    }
  });

  it('converts random values from every base and ends with all bits known', () => {
    for (let i = 0; i < 300; i++) {
      const n = between(0, 65535);
      for (const [from, text] of [['dec', String(n)], ['bin', n.toString(2)], ['hex', n.toString(16)]] as const) {
        const trace = runBases(text, from);
        expect(trace.value).toBe(n);
        expect(trace.binary).toBe(n.toString(2));
        expect(trace.hex).toBe(n.toString(16).toUpperCase());
        const last = trace.steps.at(-1)!;
        expect(last.done).toBe(true);
        const bits = last.bits.map((bit, k) => (bit ?? 0) * 2 ** k).reduce((sum, part) => sum + part, 0);
        expect(bits).toBe(n);
        expect(last.hex.every((digit) => digit !== null)).toBe(true);
        if (from !== 'dec') expect(trace.placeRows.at(-1)!.total).toBe(n);
      }
    }
  });

  it('writes 2024 as 11111101000 and 7E8 by eleven divisions', () => {
    const trace = runBases('2024', 'dec');
    expect(trace.binary).toBe('11111101000');
    expect(trace.hex).toBe('7E8');
    expect(trace.divisionRows.length).toBe(11);
    expect(trace.divisionRows.map((row) => row.r).reverse().join('')).toBe('11111101000');
    expect(runBases('BEEF', 'hex').value).toBe(48879);
    expect(runBases('0b1010_1100', 'bin').value).toBe(172);
    expect(runBases('0', 'dec').binary).toBe('0');
    for (const step of trace.steps) expect(step.note.length).toBeGreaterThan(20);
  });

  it('turns bad numbers into messages', () => {
    for (const [text, from] of [['', 'dec'], ['65536', 'dec'], ['12a', 'dec'], ['102', 'bin'], ['11111111111111111', 'bin'], ['GG', 'hex'], ['12345', 'hex'], ['', 'hex']] as const) {
      expect(attempt(() => runBases(text, from)).error).toBeTruthy();
    }
  });
});

describe('every page draws', () => {
  for (const entry of topics) {
    it(entry.id, () => draws(entry.id));
  }
});
