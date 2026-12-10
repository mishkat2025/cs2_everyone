// Tests for the public-key pack: each topic's logic against published
// examples or values worked out independently, and each page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LabError } from '../../labs/numberTheory';
import { topics } from './index';
import {
  add,
  addPoints,
  checkCurve,
  curveExchange,
  curvePoints,
  multiply,
  negate,
  onCurve,
  orderOfPoint,
  runAdd,
  runMultiply,
  type Point,
} from './curve';
import { decrypt, encrypt, reuseAttack, runElGamal } from './elgamal';
import { isPrime, powTrace } from '../../labs/numberTheory';
import { gridColumns } from './CrtPage';
import { combine, drawCoefficients, evaluate, interpolateAll, runShamir, sharesFrom } from './shamir';
import { rsaWithCrt, runCrt, solveCrt } from './crt';
import { parseWitnesses, passesFermat, passesMillerRabin, runMillerRabin, split, surveyBases, testWitness } from './millerRabin';
import { digestOf, forgeWithoutHash, runSignature, sign, tamperMessage, tamperSignature, verify } from './signature';
import { seededRandom } from './util';

const topic = (id: string) => topics.find((entry) => entry.id === id)!;
const draws = (id: string) => {
  const html = renderToString(topic(id).render());
  expect(html.length).toBeGreaterThan(200);
};

describe('seeded random numbers', () => {
  it('gives the same numbers for the same seed', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(seededRandom(43)()).not.toBe(first[0]);
  });
});

describe('ElGamal', () => {
  // Stinson, Cryptography: Theory and Practice, example 6.1.
  it('matches the textbook example with p = 2579', () => {
    const trace = runElGamal(2579, 2, 765, 1299, 853);
    expect(trace.h).toBe(949);
    expect([trace.c1, trace.c2]).toEqual([435, 2396]);
    expect(trace.recovered).toBe(1299);
  });

  it('decrypts every message it encrypts', () => {
    const [p, g, x] = [467, 2, 127];
    const h = runElGamal(p, g, x, 1, 1).h;
    for (let m = 1; m < p; m += 7) {
      for (const k of [1, 2, 213, 465]) {
        const { c1, c2 } = encrypt(p, g, h, m, k);
        expect(decrypt(p, x, c1, c2)).toBe(m);
      }
    }
  });

  it('gives a different ciphertext for a different k', () => {
    const h = runElGamal(467, 2, 127, 331, 213).h;
    expect(encrypt(467, 2, h, 331, 213)).not.toEqual(encrypt(467, 2, h, 331, 214));
  });

  it('writes a note and a line for every step, and ends with the message', () => {
    const trace = runElGamal(467, 2, 127, 331, 213);
    expect(trace.steps.length).toBeGreaterThan(10);
    expect(trace.steps.length).toBeLessThan(120);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
    }
    expect(trace.steps.at(-1)!.known).toContain('recovered');
  });

  it('lets Eve read the second message when k is reused, and not otherwise', () => {
    const reused = reuseAttack(467, 2, 127, 331, 42, 213, 213);
    expect(reused.sameC1).toBe(true);
    expect(reused.guess).toBe(42);
    const fresh = reuseAttack(467, 2, 127, 331, 42, 213, 214);
    expect(fresh.sameC1).toBe(false);
    expect(fresh.correct).toBe(false);
  });

  it('rejects bad numbers with a message', () => {
    expect(() => runElGamal(466, 2, 127, 331, 213)).toThrow(LabError);
    expect(() => runElGamal(467, 2, 127, 467, 213)).toThrow(LabError);
    expect(() => runElGamal(467, 2, 0, 331, 213)).toThrow(LabError);
    expect(() => runElGamal(467, 2, 127, 331, NaN)).toThrow(LabError);
    expect(() => runElGamal(NaN, 2, 127, 331, 213)).toThrow(LabError);
    // 4 has order 233 modulo 467, so x = 233 makes h = 1 and c2 = m.
    expect(() => runElGamal(467, 4, 233, 331, 213)).toThrow(/is 1/);
  });

  it('draws its page', () => draws('elgamal'));
});

describe('elliptic curves', () => {
  const small = checkCurve(2, 2, 17);
  const G: Point = { x: 5, y: 1 };

  // The multiples of (5, 1) on y² = x³ + 2x + 2 over F17, a standard classroom example.
  // Checked with an independent Python script.
  const multiples = [
    [5, 1], [6, 3], [10, 6], [3, 1], [9, 16], [16, 13], [0, 6], [13, 7], [7, 6],
    [7, 11], [13, 10], [0, 11], [16, 4], [9, 1], [3, 16], [10, 11], [6, 14], [5, 16],
  ];

  it('finds every point of the curve', () => {
    expect(curvePoints(small)).toHaveLength(18);
    expect(curvePoints(checkCurve(1, 1, 23))).toHaveLength(27);
    expect(curvePoints(checkCurve(2, 3, 97))).toHaveLength(99);
    for (const point of curvePoints(small)) expect(onCurve(small, point)).toBe(true);
  });

  it('walks through the 19 multiples of the base point', () => {
    let R: Point = null;
    for (const [x, y] of multiples) {
      R = add(small, R, G);
      expect(R).toEqual({ x, y });
    }
    expect(add(small, R, G)).toBeNull();
    expect(orderOfPoint(small, G)).toBe(19);
    multiples.forEach(([x, y], index) => expect(multiply(small, index + 1, G)).toEqual({ x, y }));
    expect(multiply(small, 19, G)).toBeNull();
    expect(multiply(small, 20, G)).toEqual(G);
  });

  // Stallings, Cryptography and Network Security: the curve E23(1, 1).
  it('matches the textbook addition and doubling on E23(1, 1)', () => {
    const curve = checkCurve(1, 1, 23);
    expect(add(curve, { x: 3, y: 10 }, { x: 9, y: 7 })).toEqual({ x: 17, y: 20 });
    expect(add(curve, { x: 3, y: 10 }, { x: 3, y: 10 })).toEqual({ x: 7, y: 12 });
    expect(addPoints(curve, { x: 3, y: 10 }, { x: 9, y: 7 }).slope).toBe(11);
    expect(addPoints(curve, { x: 3, y: 10 }, { x: 3, y: 10 }).slope).toBe(6);
    expect(multiply(curve, 9999, { x: 3, y: 10 })).toEqual({ x: 19, y: 5 });
  });

  it('handles the point at infinity and mirror images', () => {
    expect(add(small, null, G)).toEqual(G);
    expect(add(small, G, null)).toEqual(G);
    expect(add(small, null, null)).toBeNull();
    expect(add(small, G, negate(small, G))).toBeNull();
    // (3, 6) has order 5 on y² = x³ + 2x + 3 over F97.
    const curve = checkCurve(2, 3, 97);
    expect(multiply(curve, 2, { x: 3, y: 6 })).toEqual({ x: 80, y: 10 });
    expect(multiply(curve, 5, { x: 3, y: 6 })).toBeNull();
    expect(multiply(curve, 77, { x: 0, y: 10 })).toEqual({ x: 49, y: 63 });
  });

  it('is associative and commutative on a whole small curve', () => {
    const points: Point[] = [null, ...curvePoints(small)];
    for (const P of points) {
      for (const Q of points) {
        expect(add(small, P, Q)).toEqual(add(small, Q, P));
        expect(onCurve(small, add(small, P, Q))).toBe(true);
        expect(add(small, add(small, P, Q), G)).toEqual(add(small, P, add(small, Q, G)));
      }
    }
  });

  it('rejects singular curves and bad primes', () => {
    expect(() => checkCurve(0, 0, 17)).toThrow(LabError);
    expect(() => checkCurve(-3, 2, 17)).toThrow(/singular/);
    expect(() => checkCurve(2, 2, 15)).toThrow(LabError);
    expect(() => checkCurve(2, 2, 101)).toThrow(LabError);
    expect(() => checkCurve(NaN, 2, 17)).toThrow(LabError);
    expect(() => runAdd(2, 2, 17, { x: 1, y: 1 }, G)).toThrow(/not on this curve/);
    expect(() => runMultiply(2, 2, 17, 0, G)).toThrow(LabError);
  });

  it('steps through an addition and ends on the sum', () => {
    const trace = runAdd(1, 1, 23, { x: 3, y: 10 }, { x: 9, y: 7 });
    expect(trace.result).toEqual({ x: 17, y: 20 });
    expect(trace.steps.at(-1)!.marks.at(-1)!.point).toEqual({ x: 17, y: 20 });
    expect(trace.steps.at(-1)!.reflect).toEqual({ x: 17, from: 3, to: 20 });
    for (const step of trace.steps) expect(step.note.length).toBeGreaterThan(20);
    expect(runAdd(2, 2, 17, G, { x: 5, y: 16 }).result).toBeNull();
    expect(runAdd(2, 2, 17, null, G).result).toEqual(G);
  });

  it('steps through double-and-add and agrees with repeated addition', () => {
    for (let k = 1; k <= 60; k++) {
      const trace = runMultiply(2, 2, 17, k, G);
      let R: Point = null;
      for (let i = 0; i < k; i++) R = add(small, R, G);
      expect(trace.result).toEqual(R);
      expect(trace.bits).toBe(k.toString(2));
    }
    const trace = runMultiply(2, 2, 17, 13, G);
    expect(trace.result).toEqual({ x: 16, y: 4 });
    expect(trace.steps).toHaveLength(9);
  });

  it('gives Alice and Bob the same point', () => {
    const exchange = curveExchange(small, G, 3, 7);
    expect(exchange.A).toEqual({ x: 10, y: 6 });
    expect(exchange.B).toEqual({ x: 0, y: 6 });
    expect(exchange.sharedAlice).toEqual({ x: 6, y: 3 });
    expect(exchange.sharedBob).toEqual(exchange.sharedAlice);
    expect(() => curveExchange(small, G, 19, 7)).toThrow(LabError);
    expect(() => curveExchange(small, null, 3, 7)).toThrow(LabError);
  });

  it('draws its page', () => draws('elliptic-curves'));
});

describe('digital signatures', () => {
  const MESSAGE = 'Pay Bob 10 pounds';

  // The digest reduced mod n, computed a second way with BigInt.
  const bigReduce = (message: string, n: number) => Number(BigInt('0x' + digestOf(message, n).hex) % BigInt(n));

  it('hashes with SHA-256 and folds the digest to the same remainder as dividing it', () => {
    // FIPS 180-2 test vector: SHA-256("abc").
    expect(digestOf('abc', 3233).hex).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    for (const n of [256, 3233, 980051, 999983]) {
      for (const message of [MESSAGE, 'abc', 'Pay Bob 90 pounds', 'ñ and ü']) {
        expect(digestOf(message, n).reduced).toBe(bigReduce(message, n));
      }
    }
  });

  // Values checked with Python's hashlib and pow().
  it('signs and verifies with the classic key p = 61, q = 53, e = 17', () => {
    const trace = runSignature(61, 53, 17, MESSAGE);
    expect([trace.n, trace.d]).toEqual([3233, 2753]);
    expect(trace.s).toBe(542);
    expect(sign(MESSAGE, 2753, 3233)).toBe(542);
    expect(trace.verdict).toBe('valid');
    expect(trace.v).toBe(trace.h);
    expect(verify(MESSAGE, 542, 17, 3233)).toBe(true);
    const big = runSignature(983, 997, 65537, MESSAGE);
    expect([big.n, big.d, big.s]).toEqual([980051, 602585, 476704]);
  });

  it('rejects a changed message or a changed signature', () => {
    const changed = runSignature(61, 53, 17, MESSAGE, { message: 'Pay Bob 90 pounds' });
    expect(changed.verdict).toBe('changed');
    expect(changed.changedBytes).toBeGreaterThan(25);
    const forged = runSignature(61, 53, 17, MESSAGE, { signature: 543 });
    expect(forged.verdict).toBe('forged');
    expect(verify('Pay Bob 90 pounds', 542, 17, 3233)).toBe(false);
    // The toy modulus has only 3233 possible digests, so collisions exist.
    expect(runSignature(61, 53, 17, MESSAGE, { message: 'Pay Bob 2731 pounds' }).verdict).toBe('collision');
    // Whoever has d can sign the new message: Bob cannot tell.
    expect(runSignature(61, 53, 17, MESSAGE, { message: 'Pay Bob 90 pounds', signature: sign('Pay Bob 90 pounds', 2753, 3233) }).verdict).toBe('resigned');
  });

  it('records a note and a line for every step', () => {
    const trace = runSignature(61, 53, 17, MESSAGE);
    expect(trace.steps.length).toBeGreaterThan(10);
    expect(trace.steps.length).toBeLessThan(120);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
    }
    expect(trace.steps.at(-1)!.known).toContain('verdict');
  });

  it('changes one character or one digit for the tamper buttons', () => {
    expect(tamperMessage(MESSAGE)).toBe('Pay Bob 90 pounds');
    expect(tamperMessage('hello')).toBe('iello');
    expect(tamperSignature(542, 3233)).toBe(543);
    expect(tamperSignature(3229, 3233)).toBe(3220);
    for (let s = 0; s < 3233; s += 97) {
      const t = tamperSignature(s, 3233);
      expect(t).not.toBe(s);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(3233);
    }
  });

  it('shows that textbook RSA without a hash can be forged from the public key', () => {
    const forgery = forgeWithoutHash(1000, 17, 3233);
    expect(powTrace(forgery.m, 2753, 3233).result).toBe(1000);
  });

  it('rejects bad keys and messages with a message', () => {
    expect(() => runSignature(60, 53, 17, MESSAGE)).toThrow(LabError);
    expect(() => runSignature(61, 53, 17, '')).toThrow(LabError);
    expect(() => runSignature(61, 53, 17, 'x'.repeat(61))).toThrow(LabError);
    expect(() => runSignature(61, 53, 17, MESSAGE, { signature: 3233 })).toThrow(LabError);
    expect(() => runSignature(61, 53, 17, MESSAGE, { signature: NaN })).toThrow(LabError);
    expect(() => runSignature(5, 7, 5, MESSAGE)).toThrow(LabError);
  });

  it('draws its page', () => draws('digital-signatures'));
});

describe('Miller-Rabin', () => {
  it('writes n − 1 as 2^s × d', () => {
    expect(split(561)).toMatchObject({ s: 4, d: 35, halves: [560, 280, 140, 70, 35] });
    expect(split(2047)).toMatchObject({ s: 1, d: 1023 });
    expect(split(97)).toMatchObject({ s: 5, d: 3 });
  });

  // Chains checked with an independent Python script.
  it('squares towards n − 1 for each witness', () => {
    expect(testWitness(561, 2)).toMatchObject({ chain: [263, 166, 67, 1], proves: true, reason: 'root' });
    expect(testWitness(561, 3)).toMatchObject({ chain: [78, 474, 276, 441], proves: true, reason: 'never' });
    expect(testWitness(561, 50)).toMatchObject({ chain: [560], proves: false, reason: 'minus-one' });
    expect(testWitness(97, 5)).toMatchObject({ chain: [28, 8, 64, 22, 96], proves: false });
    expect(testWitness(1373653, 2)).toMatchObject({ chain: [890592, 1373652], proves: false });
    expect(testWitness(25326001, 7)).toMatchObject({ chain: [19453141, 16857740, 11448587, 10127250], proves: true });
  });

  it('gives the known verdicts on primes, composites and strong pseudoprimes', () => {
    const cases: [number, number[], boolean][] = [
      [561, [2, 3, 5], false],
      [561, [50, 101], true],
      [2047, [2], true],
      [2047, [2, 3], false],
      [1373653, [2, 3], true],
      [1373653, [2, 3, 5], false],
      [25326001, [2, 3, 5], true],
      [25326001, [2, 3, 5, 7], false],
      [97, [2, 3, 5], true],
      [7919, [2, 3], true],
      [49999991, [2, 3, 5, 7], true],
    ];
    for (const [n, witnesses, prime] of cases) {
      expect(runMillerRabin(n, witnesses).result).toBe(prime ? 'probably prime' : 'composite');
    }
  });

  it('agrees with trial division for every odd n below 5000 with witnesses 2, 3, 5, 7', () => {
    for (let n = 11; n < 5000; n += 2) {
      const witnesses = [2, 3, 5, 7].filter((a) => a <= n - 2);
      expect(witnesses.every((a) => passesMillerRabin(n, a))).toBe(isPrime(n));
    }
  });

  it('counts the liars of the Fermat test and of Miller-Rabin', () => {
    // [n, strong liars, Fermat liars, bases sharing a factor] among 2 .. n − 2, from Python.
    const known = [
      [561, 8, 318, 240],
      [1105, 28, 766, 336],
      [341, 48, 98, 40],
      [2047, 240, 482, 110],
      [221, 4, 14, 28],
    ];
    for (const [n, strong, fermat, factor] of known) {
      const survey = surveyBases(n);
      expect(survey.kinds).toHaveLength(n - 3);
      expect(survey.counts['strong-liar']).toBe(strong);
      expect(survey.counts['strong-liar'] + survey.counts['fermat-liar']).toBe(fermat);
      expect(survey.counts.factor).toBe(factor);
    }
    expect(passesFermat(561, 2)).toBe(true);
    expect(passesMillerRabin(561, 2)).toBe(false);
  });

  it('stops at the first witness that proves n composite', () => {
    const trace = runMillerRabin(561, [50, 2, 3]);
    expect(trace.runs.map((run) => run.a)).toEqual([50, 2]);
    expect(trace.unused).toEqual([3]);
    expect(trace.steps.at(-1)!.phase).toBe('verdict');
    expect(trace.steps.length).toBeGreaterThan(10);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
    }
    expect(trace.steps.some((step) => step.note.includes('gcd(66, 561) = 33'))).toBe(true);
  });

  it('rejects bad input with a message', () => {
    expect(parseWitnesses('2, 3;5  7')).toEqual([2, 3, 5, 7]);
    expect(() => runMillerRabin(560, [2])).toThrow(LabError);
    expect(() => runMillerRabin(3, [2])).toThrow(LabError);
    expect(() => runMillerRabin(NaN, [2])).toThrow(LabError);
    expect(() => runMillerRabin(60_000_001, [2])).toThrow(LabError);
    expect(() => runMillerRabin(561, [])).toThrow(LabError);
    expect(() => runMillerRabin(561, [1])).toThrow(LabError);
    expect(() => runMillerRabin(561, [560])).toThrow(LabError);
    expect(() => runMillerRabin(561, [2, 2])).toThrow(LabError);
    expect(() => runMillerRabin(561, parseWitnesses('two'))).toThrow(LabError);
    expect(() => runMillerRabin(561, [2, 3, 5, 7, 11, 13, 17])).toThrow(LabError);
  });

  it('draws its page', () => draws('miller-rabin'));
});

describe('Chinese remainder theorem', () => {
  const system = (a: number[], m: number[]) => a.map((value, i) => ({ a: value, m: m[i] }));

  it('solves the classic examples', () => {
    // Sunzi Suanjing: remainders 2, 3, 2 modulo 3, 5, 7 give 23.
    const trace = runCrt(system([2, 3, 2], [3, 5, 7]));
    expect(trace.M).toBe(105);
    expect(trace.terms.map((t) => [t.Mi, t.y, t.term])).toEqual([
      [35, 2, 140],
      [21, 1, 63],
      [15, 1, 30],
    ]);
    expect(trace.total).toBe(233);
    expect(trace.x).toBe(23);
    expect(solveCrt(system([1, 1, 1, 0], [3, 4, 5, 7]))).toBe(301);
  });

  // Systems and answers made by an independent Python script (brute force).
  it('agrees with a brute-force search', () => {
    const cases: [number[], number[], number][] = [
      [[1, 2], [4, 9], 29],
      [[0, 0], [2, 3], 0],
      [[10, 4], [11, 59], 417],
      [[40, 3, 0], [41, 4, 15], 2295],
      [[9, 28], [10, 41], 69],
      [[22, 16], [54, 31], 1318],
      [[31, 22], [35, 31], 766],
    ];
    for (const [a, m, x] of cases) expect(solveCrt(system(a, m))).toBe(x);
    // Every system modulo 4, 5 and 9 gives the number with those remainders.
    for (let x = 0; x < 180; x++) expect(solveCrt(system([x % 4, x % 5, x % 9], [4, 5, 9]))).toBe(x);
  });

  it('records a note and a line for every step', () => {
    const trace = runCrt(system([2, 3, 2], [3, 5, 7]));
    expect(trace.steps.length).toBeGreaterThan(8);
    expect(trace.steps.length).toBeLessThan(120);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
    }
    expect(trace.steps.at(-1)!.phase).toBe('check');
    expect(trace.steps.at(-1)!.pointer).toBe(23);
  });

  it('lays the grid out so some congruences form columns', () => {
    expect(gridColumns([3, 5, 7], 105)).toBe(15);
    expect(gridColumns([4, 9], 36)).toBe(9);
    expect(gridColumns([41, 59], 2419)).toBe(59);
  });

  it('rejects systems it cannot solve, with a message', () => {
    expect(() => runCrt(system([1, 3], [4, 6]))).toThrow(/share the factor 2/);
    expect(() => runCrt(system([1], [4]))).toThrow(LabError);
    expect(() => runCrt(system([5, 1], [4, 9]))).toThrow(LabError);
    expect(() => runCrt(system([1, 1], [1, 9]))).toThrow(LabError);
    expect(() => runCrt(system([1, 1], [59, 53]))).toThrow(LabError);
    expect(() => runCrt(system([NaN, 1], [4, 9]))).toThrow(LabError);
    expect(() => runCrt(system([1, 1, 1, 1, 1], [2, 3, 5, 7, 11]))).toThrow(LabError);
  });

  // The RSA-CRT example from Wikipedia's RSA article: p = 61, q = 53, e = 17, c = 2790.
  it('decrypts RSA with p and q separately', () => {
    const r = rsaWithCrt(61, 53, 17, 2790);
    expect([r.d, r.dp, r.dq, r.qInverse]).toEqual([2753, 53, 49, 38]);
    expect([r.mp, r.mq, r.h, r.m]).toEqual([4, 12, 1, 65]);
    expect(r.direct).toBe(65);
    expect([r.multsDirect, r.multsCrt]).toEqual([17, 19]);
    expect([r.workDirect, r.workCrt]).toEqual([17 * 144, 19 * 36]);
    for (let c = 0; c < 3233; c += 37) {
      const each = rsaWithCrt(61, 53, 17, c);
      expect(each.m).toBe(each.direct);
    }
  });

  it('leaks a factor of n when one half is wrong', () => {
    const r = rsaWithCrt(61, 53, 17, 2790, 'fault');
    expect(r.m).not.toBe(65);
    expect(r.reEncrypted).not.toBe(2790);
    expect(r.leak).toBe(53);
    expect(() => rsaWithCrt(61, 53, 17, 3233)).toThrow(LabError);
    expect(() => rsaWithCrt(2, 53, 3, 10)).toThrow(LabError);
  });

  it('writes negative numbers with a real minus sign', () => {
    const notes = runCrt(system([2, 3, 2], [3, 5, 7])).steps.map((step) => step.note).join(' ');
    expect(notes).toContain('t = 1 − 2 × (−1) = 3');
    expect(notes).not.toMatch(/ -\d/);
  });

  it('draws its page', () => draws('chinese-remainder'));
});

describe('Shamir secret sharing', () => {
  // The worked example on Wikipedia's "Shamir's secret sharing" page:
  // f(x) = 1234 + 166x + 94x² mod 1613, six shares, any three rebuild 1234.
  const wiki = sharesFrom([1234, 166, 94], 6, 1613);

  it('makes the published shares', () => {
    expect(wiki.map((share) => share.y)).toEqual([1494, 329, 965, 176, 1188, 775]);
    expect(evaluate([1234, 166, 94], 0, 1613)).toBe(1234);
  });

  it('rebuilds the secret from any k shares, and from more than k', () => {
    for (let mask = 1; mask < 1 << 6; mask++) {
      const chosen = wiki.filter((_, i) => mask & (1 << i));
      if (chosen.length >= 3) expect(combine(1613, chosen).secret).toBe(1234);
    }
    const { terms } = combine(1613, [wiki[1], wiki[3], wiki[4]]);
    // The weights of shares 2, 4 and 5 at x = 0 are 10/3, -5 and 8/3 over the rationals.
    expect(terms.map((t) => t.weight)).toEqual([(10 * 538) % 1613, 1613 - 5, (8 * 538) % 1613]);
  });

  it('draws repeatable coefficients from the seed', () => {
    expect(drawCoefficients(19, 3, 31, 7)).toEqual(drawCoefficients(19, 3, 31, 7));
    expect(drawCoefficients(19, 3, 31, 7)).not.toEqual(drawCoefficients(19, 3, 31, 8));
    // Every coefficient, the top one included, takes all p values. A top coefficient that is
    // never 0 would let k − 1 shares rule out one secret.
    const seen = Array.from({ length: 3 }, () => new Set<number>());
    for (let seed = 0; seed < 400; seed++) {
      const c = drawCoefficients(5, 4, 11, seed);
      expect(c[0]).toBe(5);
      expect(c.every((value) => Number.isInteger(value) && value >= 0 && value < 11)).toBe(true);
      c.slice(1).forEach((value, i) => seen[i].add(value));
    }
    for (const values of seen) expect(values.size).toBe(11);
  });

  it('with k − 1 shares, lets the dealt secret be any value at all', () => {
    // Over F11 with k = 3 and shares 1 and 2: across all seeds, the secret Eve would
    // compute from her two shares must sometimes be the real one, or she could rule it out.
    let matches = 0;
    for (let seed = 0; seed < 400; seed++) {
      const trace = runShamir(11, 4, 3, 5, seed, [1, 2]);
      if (trace.recovered === 4) matches++;
    }
    expect(matches).toBeGreaterThan(0);
  });

  it('works for every threshold and every choice of k shares', () => {
    for (const [p, secret, k, n, seed] of [[31, 19, 3, 5, 7], [97, 42, 5, 8, 123], [11, 3, 2, 4, 1], [53, 0, 4, 6, 99]]) {
      for (let mask = 1; mask < 1 << n; mask++) {
        const xs = Array.from({ length: n }, (_, i) => i + 1).filter((x) => mask & (1 << (x - 1)));
        const trace = runShamir(p, secret, k, n, seed, xs);
        expect(trace.enough).toBe(xs.length >= k);
        if (xs.length >= k) {
          expect(trace.recovered).toBe(secret);
          expect(trace.rebuilt).toEqual(trace.curve);
        }
      }
    }
  });

  it('leaves every secret equally possible with k − 1 shares', () => {
    // Over F11 with k = 3: for each candidate secret, count the polynomials a0 + a1x + a2x²
    // through two fixed shares by brute force. There is exactly one for every candidate.
    const shares = sharesFrom([7, 3, 5], 2, 11);
    for (let s = 0; s < 11; s++) {
      let count = 0;
      for (let a1 = 0; a1 < 11; a1++) {
        for (let a2 = 0; a2 < 11; a2++) {
          if (shares.every(({ x, y }) => evaluate([s, a1, a2], x, 11) === y)) count++;
        }
      }
      expect(count).toBe(1);
      const fitted = interpolateAll([{ x: 0, y: s }, ...shares], 11);
      expect(fitted[0]).toBe(s);
      for (const { x, y } of shares) expect(fitted[x]).toBe(y);
    }
  });

  it('steps through dealing and combining', () => {
    const trace = runShamir(31, 19, 3, 5, 7, [1, 3, 5]);
    expect(trace.recovered).toBe(19);
    expect(trace.steps.length).toBe(2 + 5 + 3 * 4 + 1);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
    }
    expect(trace.steps.at(-1)!.phase).toBe('result');
    const few = runShamir(31, 19, 3, 5, 7, [2, 4]);
    expect(few.enough).toBe(false);
    expect(few.recovered).not.toBe(19);
    // With k − 2 or fewer shares the answer now and then lands on the secret by luck
    // (with exactly k − 1 it never can, as the top coefficient is never 0). The note must not call it wrong.
    let lucky: ReturnType<typeof runShamir> | undefined;
    for (let seed = 0; seed < 500 && !lucky; seed++) {
      const trace = runShamir(11, 4, 4, 5, seed, [1, 2]);
      if (trace.recovered === 4) lucky = trace;
    }
    expect(lucky).toBeDefined();
    expect(lucky!.steps.at(-1)!.note).toContain('by luck');
  });

  it('rejects bad input with a message', () => {
    expect(() => runShamir(30, 19, 3, 5, 7, [1, 2, 3])).toThrow(LabError);
    expect(() => runShamir(31, 31, 3, 5, 7, [1, 2, 3])).toThrow(LabError);
    expect(() => runShamir(31, 19, 6, 8, 7, [1, 2, 3])).toThrow(LabError);
    expect(() => runShamir(31, 19, 3, 2, 7, [1, 2])).toThrow(LabError);
    expect(() => runShamir(31, 19, 3, 9, 7, [1, 2, 3])).toThrow(LabError);
    expect(() => runShamir(31, 19, 3, 5, NaN, [1, 2, 3])).toThrow(LabError);
    expect(() => runShamir(31, 19, 3, 5, 7, [])).toThrow(LabError);
    expect(() => combine(31, [{ x: 1, y: 2 }, { x: 1, y: 3 }])).toThrow(LabError);
    expect(() => combine(31, [{ x: 0, y: 2 }])).toThrow(LabError);
  });

  it('draws its page', () => draws('secret-sharing'));
});

describe('the pack index', () => {
  it('lists all six topics with the assigned ids and groups', () => {
    expect(topics.map((t) => [t.id, t.group])).toEqual([
      ['elgamal', 'Public-key cryptography'],
      ['elliptic-curves', 'Public-key cryptography'],
      ['digital-signatures', 'Public-key cryptography'],
      ['miller-rabin', 'Number theory'],
      ['chinese-remainder', 'Number theory'],
      ['secret-sharing', 'Secret sharing'],
    ]);
    for (const t of topics) expect(t.summary.length).toBeLessThan(190);
  });

  it('never shows NaN or undefined on a freshly opened page', () => {
    for (const t of topics) {
      const html = renderToString(t.render());
      expect(html, t.id).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('draws every page quickly', () => {
    const start = performance.now();
    for (const t of topics) renderToString(t.render());
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
