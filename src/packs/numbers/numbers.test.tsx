// Tests for the numbers pack: each topic's logic against JavaScript's own
// arithmetic (BigInt where the numbers get large) on many random inputs and
// against textbook examples, and each page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { topics } from './index';
import { History, WholeLine, ZoomLine } from './BisectionPage';
import { pieces } from './EuclidPage';
import { Adder, Wheel, Working } from './TwosPage';
import { runBases, toBase } from './bases';
import { isqrt, runBisection, showDyadic, toNumber } from './bisection';
import { article, extendedGcd, gcd, runEuclid } from './euclid';
import { MAX_EXPONENT, modPowBig, runPower } from './fastPower';
import { attempt } from './parse';
import { primesUpTo, runSieve } from './sieve';
import { decode, encode, runTwos, type Width } from './twos';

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

  it('draws very long runs of squares as one strip, covering the same area', () => {
    for (const [a, b, most] of [[99999, 1, 1], [99999, 2, 3], [100, 7, 20], [1071, 462, 12]]) {
      const trace = runEuclid(String(a), String(b), 'gcd');
      const drawn = pieces(trace.squares, trace.squares.length);
      expect(drawn.length).toBeLessThanOrEqual(most);
      expect(drawn.reduce((sum, piece) => sum + piece.w * piece.h, 0)).toBe(a * b);
      expect(drawn.reduce((sum, piece) => sum + piece.count, 0)).toBe(trace.squares.length);
    }
  });

  it('says "an 8 by 8 square" but "a 7 by 7 square"', () => {
    expect([8, 11, 18, 80, 800, 11000, 18000, 7, 1, 110, 180, 1100].map(article)).toEqual(['an', 'an', 'an', 'an', 'an', 'an', 'an', 'a', 'a', 'a', 'a', 'a']);
    expect(runEuclid('17', '60', 'extended').steps.some((step) => step.note.includes('Cut an 8 by 8 square'))).toBe(true);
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

describe("two's complement", () => {
  it('stores −37 as 11011011 and 45 + (−37) as 8 with the carry dropped', () => {
    expect(encode(-37, 8).toString(2)).toBe('11011011');
    const trace = runTwos('45', '-37', 'add', 8);
    expect(trace.sumBits.slice().reverse().join('')).toBe('00001000');
    expect(trace.result).toBe(8);
    expect(trace.overflow).toBe(false);
    expect(trace.carries[8]).toBe(1);
  });

  it("matches JavaScript's own 8-bit wrap (Int8Array) for every pair of 4-bit numbers and random 8-bit pairs", () => {
    const wrap = (n: number, width: Width) => (width === 8 ? new Int8Array([n])[0] : ((((n + 8) % 16) + 16) % 16) - 8);
    const pairs: [number, number, Width][] = [];
    for (let a = -8; a <= 7; a++) for (let b = -8; b <= 7; b++) pairs.push([a, b, 4]);
    for (let i = 0; i < 400; i++) pairs.push([between(-128, 127), between(-128, 127), 8]);
    pairs.push([0, -128, 8], [-128, -128, 8], [127, 1, 8], [-128, 1, 8]);
    for (const [a, b, width] of pairs) {
      const low = -(2 ** (width - 1));
      const high = 2 ** (width - 1) - 1;
      expect(decode(encode(a, width), width)).toBe(a);
      expect(encode(a, width)).toBe(a & (2 ** width - 1));
      for (const op of ['add', 'sub'] as const) {
        const exact = op === 'add' ? a + b : a - b;
        const trace = runTwos(String(a), String(b), op, width);
        expect(trace.exact).toBe(exact);
        expect(trace.result).toBe(wrap(exact, width));
        expect(trace.overflow).toBe(exact < low || exact > high);
        // The carry rule gives the same verdict.
        expect(trace.carries[width - 1] !== trace.carries[width]).toBe(trace.overflow);
        const last = trace.steps.at(-1)!;
        expect(last.done).toBe(true);
        expect(last.sum).toEqual(trace.sumBits);
      }
    }
  });

  it('says what flipping gives, even for the most negative number', () => {
    const flipNote = (a: string, width: Width) => runTwos(a, '0', 'add', width).steps.find((step) => step.line === 3)!.note;
    expect(flipNote('-37', 8)).toContain('Flipping alone gives −38:');
    expect(flipNote('-128', 8)).toContain('Flipping alone gives 127, which is −129 wrapped round');
    expect(flipNote('-8', 4)).toContain('Flipping alone gives 7, which is −9 wrapped round');
  });

  it('writes a note for every step and keeps runs a sensible length', () => {
    const trace = runTwos('-100', '-50', 'add', 8);
    expect(trace.overflow).toBe(true);
    expect(trace.result).toBe(106);
    expect(trace.steps.length).toBeGreaterThan(12);
    expect(trace.steps.length).toBeLessThan(30);
    for (const step of trace.steps) expect(step.note.length).toBeGreaterThan(20);
    expect(runTwos('0', '-128', 'sub', 8).overflow).toBe(true);
  });

  it('turns bad numbers into messages', () => {
    for (const [a, b, width] of [['', '3', 8], ['128', '0', 8], ['8', '0', 4], ['1', '-9', 4], ['x', '1', 8], ['1.5', '1', 8]] as const) {
      expect(attempt(() => runTwos(a, b, 'add', width)).error).toBeTruthy();
    }
  });
});

const isqrtBig = (n: bigint): bigint => {
  // Newton's method, independent of the bisection being tested.
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
};

describe('square roots by bisection', () => {
  it('finds √1000 = 31.622… and √2 = 1.414213…', () => {
    expect(runBisection('1000', '3').answer).toBe('31.622');
    expect(runBisection('2', '6').answer).toBe('1.414213');
    expect(runBisection('2024', '4').answer).toBe('44.9888');
    expect(runBisection('144', '3').answer).toBe('12.000');
    expect(runBisection('99', '0').answer).toBe('9');
    expect(runBisection('0', '2').root).toBe(0);
  });

  it('agrees with Newton on BigInt and Math.sqrt for random n and every number of places', () => {
    for (let i = 0; i < 300; i++) {
      const n = i < 100 ? i : between(0, 1_000_000_000);
      const places = i % 7;
      const trace = runBisection(String(n), String(places));
      expect(trace.root).toBe(Math.floor(Math.sqrt(n)));
      expect(BigInt(trace.root)).toBe(isqrtBig(BigInt(n)));
      expect(isqrt(BigInt(n))).toBe(isqrtBig(BigInt(n)));
      // The digits of √n are the digits of isqrt(n × 100^places).
      const digits = isqrtBig(BigInt(n) * 10n ** BigInt(2 * places)).toString().padStart(places + 1, '0');
      const want = places === 0 ? digits : `${digits.slice(0, -places)}.${digits.slice(-places)}`;
      expect(trace.answer.replace(/ /g, '')).toBe(want);
      expect(trace.wholeProbes).toBeLessThanOrEqual(Math.ceil(Math.log2(n + 2)));
    }
  });

  it('keeps low² ≤ n < high² and halves the range at every try', () => {
    for (const [n, places] of [[1000, 3], [2, 6], [999_999_999, 6], [7, 5]]) {
      const trace = runBisection(String(n), String(places));
      for (const probe of trace.probes) {
        const low = toNumber(probe.low);
        const high = toNumber(probe.high);
        const mid = toNumber(probe.mid);
        expect(low * low).toBeLessThanOrEqual(n);
        expect(high * high).toBeGreaterThan(n);
        expect(mid).toBe(probe.phase === 'whole' ? Math.floor((low + high) / 2) : (low + high) / 2);
        expect(probe.fits).toBe(probe.midSquared.num <= BigInt(n) * (1n << BigInt(probe.midSquared.k)));
      }
      for (const step of trace.steps) {
        expect(step.note.length).toBeGreaterThan(20);
        expect(step.line).toBeGreaterThanOrEqual(0);
      }
      expect(trace.steps.at(-1)!.done).toBe(true);
    }
    const first = runBisection('1000', '3');
    expect(first.steps.length).toBeGreaterThan(15);
    expect(first.steps.length).toBeLessThan(40);
    expect(runBisection(String(1_000_000_000), '6').steps.length).toBeLessThan(80);
  });

  it('writes fractions exactly while they are short', () => {
    expect(showDyadic({ num: 63n, k: 1 })).toBe('31.5');
    expect(showDyadic({ num: 253n, k: 3 })).toBe('31.625');
    expect(showDyadic({ num: 1n, k: 10 }, 4)).toBe('0.0009…');
  });

  it('turns bad numbers into messages', () => {
    for (const [n, p] of [['', '2'], ['-4', '2'], ['1000000001', '2'], ['abc', '1'], ['10', '7'], ['10', ''], ['2.5', '1']]) {
      expect(attempt(() => runBisection(n, p)).error).toBeTruthy();
    }
  });
});

describe('every page draws', () => {
  for (const entry of topics) {
    it(entry.id, () => draws(entry.id));
  }

  it("draws every step of the two's complement and bisection pictures", () => {
    for (const [a, b, op, width] of [['45', '-37', 'add', 8], ['0', '-128', 'sub', 8], ['5', '6', 'add', 4], ['3', '5', 'sub', 4]] as const) {
      const trace = runTwos(a, b, op, width);
      for (const step of trace.steps) {
        const html = renderToString(
          <>
            <Adder trace={trace} step={step} />
            <Working trace={trace} step={step} />
            <Wheel trace={trace} step={step} />
          </>,
        );
        expect(html.length).toBeGreaterThan(500);
      }
    }
    for (const [n, places] of [['1000', '3'], ['144', '2'], ['0', '0'], ['1000000000', '6']]) {
      const trace = runBisection(n, places);
      for (const step of trace.steps) {
        const html = renderToString(
          <>
            <WholeLine trace={trace} step={step} />
            <ZoomLine trace={trace} step={step} />
            <History trace={trace} step={step} />
          </>,
        );
        expect(html).not.toContain('NaN');
      }
    }
  });
});
