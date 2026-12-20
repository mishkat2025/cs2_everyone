// The public-key traces: each one must say exactly what the page's own steps say (the shared contract), and
// the answers they report are checked against small independent calculations written here (BigInt arithmetic,
// trial division, brute force, Node's SHA-256), not against this pack's own code.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { LabError } from '../../labs/numberTheory';
import { runCrt, type Congruence } from './crt';
import { curveExchange, checkCurve, runAdd, runMultiply, type Point } from './curve';
import { decrypt, encrypt, runElGamal } from './elgamal';
import { EXCHANGE_NOTES } from './EllipticCurvePage';
import { parseWitnesses, runMillerRabin } from './millerRabin';
import { runShamir } from './shamir';
import { runSignature, sign, verify } from './signature';
import {
  crtPicture,
  crtTrace,
  curvePicture,
  curveTrace,
  elgamalPicture,
  elgamalTrace,
  exchangeTrace,
  millerRabinPicture,
  millerRabinTrace,
  shamirPicture,
  shamirTrace,
  signaturePicture,
  signatureTrace,
} from './trace';

/* ---------- independent helpers ---------- */

/** Node's own SHA-256 as hex, loaded at run time (the project has no Node type definitions). */
async function nodeSha256(text: string): Promise<string> {
  const crypto = (await import('node:crypto' as string)) as {
    createHash: (name: string) => { update: (data: string, encoding: string) => { digest: (encoding: string) => string } };
  };
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

const B = BigInt;
const modB = (a: bigint, m: bigint) => ((a % m) + m) % m;
function powB(base: bigint, exp: bigint, m: bigint): bigint {
  let result = 1n;
  let b = modB(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return result;
}
/** Inverse modulo a prime, by Fermat's little theorem. */
const invPrime = (a: bigint, p: bigint) => powB(a, p - 2n, p);
const trialDivisionPrime = (n: number) => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};

/* ---------- ElGamal ---------- */

describe('ElGamal trace', () => {
  it('keeps the contract on the page default and on the tiny preset', () => {
    for (const run of [runElGamal(467, 2, 127, 331, 213), runElGamal(23, 5, 6, 10, 3)]) {
      expectTraceContract(elgamalTrace(run), 'elgamal', run.steps.map(elgamalPicture));
    }
  });

  it('decrypts the page default back to the message', () => {
    const run = runElGamal(467, 2, 127, 331, 213);
    expect(decrypt(467, 127, run.c1, run.c2)).toBe(331);
    expect(encrypt(467, 2, run.h, 331, 213)).toEqual({ c1: run.c1, c2: run.c2 });
    // Independent: h = g^x, c1 = g^k, c2 = m·h^k, all mod p.
    expect(B(run.h)).toBe(powB(2n, 127n, 467n));
    expect(B(run.c1)).toBe(powB(2n, 213n, 467n));
    expect(B(run.c2)).toBe((331n * powB(B(run.h), 213n, 467n)) % 467n);
    // The same numbers, worked out once outside the project with BigInt.
    expect([run.h, run.c1, run.c2]).toEqual([132, 29, 424]);
  });

  it('matches a small example worked by hand: p = 23, g = 5, x = 6, m = 10, k = 3', () => {
    // h = 5^6 = 15625 = 679·23 + 8. c1 = 5^3 = 125 = 5·23 + 10. s = 8^3 = 512 = 22·23 + 6.
    // c2 = 10·6 = 60 = 2·23 + 14. Bob: 10^6 mod 23 = 6, 6·4 = 24 ≡ 1, so s⁻¹ = 4, and 14·4 = 56 ≡ 10.
    const run = runElGamal(23, 5, 6, 10, 3);
    expect([run.h, run.c1, run.s, run.c2, run.sInverse, run.recovered]).toEqual([8, 10, 6, 14, 4, 10]);
  });

  it('ends on the message the generator recovers', () => {
    const run = runElGamal(467, 2, 127, 331, 213);
    const trace = elgamalTrace(run);
    expect(trace.steps.at(-1)!.change.focus).toBe('recovered');
    expect(trace.result.summary).toContain(`m = ${run.recovered}`);
    expect(trace.result.summary).toContain(`(${run.c1}, ${run.c2})`);
  });

  it('rejects empty and invalid input with a readable message', () => {
    expect(() => runElGamal(NaN, 2, 127, 331, 213)).toThrow(LabError);
    expect(() => runElGamal(468, 2, 127, 331, 213)).toThrow(/not prime/);
    expect(() => runElGamal(467, 2, 127, NaN, 213)).toThrow(/message/);
  });
});

/* ---------- Elliptic curves ---------- */

/** Independent point addition on y² = x³ + ax + b mod p, from the textbook chord-and-tangent formulas. */
function addIndependent(a: number, p: number, P: Point, Q: Point): Point {
  if (!P) return Q;
  if (!Q) return P;
  const [P1, P2, Q1, Q2, A, M] = [B(P.x), B(P.y), B(Q.x), B(Q.y), B(a), B(p)];
  if (P1 === Q1 && modB(P2 + Q2, M) === 0n) return null;
  const lambda =
    P1 === Q1 && P2 === Q2
      ? modB((3n * P1 * P1 + A) * invPrime(modB(2n * P2, M), M), M)
      : modB((Q2 - P2) * invPrime(modB(Q1 - P1, M), M), M);
  const x = modB(lambda * lambda - P1 - Q1, M);
  const y = modB(lambda * (P1 - x) - P2, M);
  return { x: Number(x), y: Number(y) };
}
const onCurveIndependent = (a: number, b: number, p: number, point: Point) =>
  point === null || modB(B(point.y) ** 2n - (B(point.x) ** 3n + B(a) * B(point.x) + B(b)), B(p)) === 0n;

describe('Elliptic curve traces', () => {
  it('keeps the contract when adding, doubling, meeting a mirror image and multiplying', () => {
    const runs = [
      runAdd(2, 2, 17, { x: 5, y: 1 }, { x: 6, y: 3 }),
      runAdd(1, 1, 23, { x: 3, y: 10 }, { x: 3, y: 10 }),
      runAdd(2, 2, 17, { x: 5, y: 1 }, { x: 5, y: 16 }),
      runMultiply(2, 2, 17, 13, { x: 5, y: 1 }),
      runMultiply(2, 3, 97, 77, { x: 0, y: 10 }),
    ];
    for (const run of runs) expectTraceContract(curveTrace(run), 'elliptic-curves', run.steps.map(curvePicture));
  });

  it('keeps every marked point on the curve in every step', () => {
    const cases: [number, number, number, ReturnType<typeof runAdd>][] = [
      [2, 2, 17, runAdd(2, 2, 17, { x: 5, y: 1 }, { x: 6, y: 3 })],
      [1, 1, 23, runAdd(1, 1, 23, { x: 3, y: 10 }, { x: 3, y: 10 })],
      [2, 2, 17, runMultiply(2, 2, 17, 13, { x: 5, y: 1 })],
      [2, 3, 97, runMultiply(2, 3, 97, 77, { x: 0, y: 10 })],
    ];
    for (const [a, b, p, run] of cases) {
      for (const step of curveTrace(run).steps) {
        for (const mark of step.change.marks) expect(onCurveIndependent(a, b, p, mark.point), `${mark.label}`).toBe(true);
      }
    }
  });

  it('adds points exactly as the independent formula does, for every pair on y² = x³ + 2x + 2 mod 17', () => {
    const points: Point[] = [null];
    for (let x = 0; x < 17; x++) for (let y = 0; y < 17; y++) if (onCurveIndependent(2, 2, 17, { x, y })) points.push({ x, y });
    // Independent count: 18 affine points plus O.
    expect(points.length).toBe(19);
    for (const P of points) {
      for (const Q of points) {
        const run = runAdd(2, 2, 17, P, Q);
        expect(run.result).toEqual(addIndependent(2, 17, P, Q));
        expect(curveTrace(run).result.summary).toContain(run.result ? `(${run.result.x}, ${run.result.y})` : 'O');
      }
    }
  });

  it('multiplies by double-and-add to the same point as repeated independent addition', () => {
    const G = { x: 5, y: 1 };
    let R: Point = null;
    for (let k = 1; k <= 40; k++) {
      R = addIndependent(2, 17, R, G);
      expect(runMultiply(2, 2, 17, k, G).result).toEqual(R);
    }
  });

  it('gives the point at infinity for (order of G) × G', () => {
    // The order of G = (5, 1) by independent repeated addition: the first n with nG = O.
    const G = { x: 5, y: 1 };
    let R: Point = G;
    let order = 1;
    while (R) {
      R = addIndependent(2, 17, R, G);
      order++;
    }
    expect(order).toBe(19);
    const run = runMultiply(2, 2, 17, order, G);
    expect(run.result).toBeNull();
    expect(curveTrace(run).result.summary).toBe('19 × P = O.');
    expect(curveExchange(checkCurve(2, 2, 17), G, 3, 7).order).toBe(19);
  });

  it('ends on the generator’s own answer', () => {
    const run = runMultiply(2, 2, 17, 13, { x: 5, y: 1 });
    const trace = curveTrace(run);
    const last = trace.steps.at(-1)!.change.marks.find((mark) => mark.label === '13P')!;
    expect(last.point).toEqual(run.result);
    expect(trace.result.stats.doublings).toBe('1101'.length);
    expect(trace.result.stats.additions).toBe(3);
  });

  it('wraps the key exchange card in five steps that end on the shared point', () => {
    const exchange = curveExchange(checkCurve(2, 2, 17), { x: 5, y: 1 }, 3, 7);
    const notes = EXCHANGE_NOTES(exchange.order, exchange.G, exchange.a, exchange.b, exchange.A, exchange.B, exchange.sharedAlice);
    const trace = exchangeTrace(exchange, notes);
    expectTraceContract(trace, 'elliptic-curves', [['G'], ['G', 'A'], ['G', 'A', 'B'], ['G', 'A', 'B', 'aB'], ['G', 'A', 'B', 'aB', 'bA']].map((known) => ({ known })));
    expect(exchange.sharedAlice).toEqual(exchange.sharedBob);
    // Independent: 21·G by repeated addition.
    let S: Point = null;
    for (let i = 0; i < 21; i++) S = addIndependent(2, 17, S, { x: 5, y: 1 });
    expect(exchange.sharedAlice).toEqual(S);
    expect(trace.result.summary).toContain(`(${S!.x}, ${S!.y})`);
  });

  it('rejects empty and invalid input with a readable message', () => {
    expect(() => runAdd(NaN, 2, 17, null, null)).toThrow(LabError);
    expect(() => runAdd(-3, 2, 17, { x: 5, y: 1 }, { x: 6, y: 3 })).toThrow(/singular/);
    expect(() => runMultiply(2, 2, 17, NaN, { x: 5, y: 1 })).toThrow(/multiplier/);
  });
});

/* ---------- Digital signatures ---------- */

describe('Digital signature trace', () => {
  const [p, q, e] = [61, 53, 17];
  const message = 'Pay Bob 10 pounds';

  it('keeps the contract when delivered unchanged and when the message is changed', () => {
    for (const run of [runSignature(p, q, e, message), runSignature(p, q, e, message, { message: 'Pay Bob 90 pounds' })]) {
      expectTraceContract(signatureTrace(run), 'digital-signatures', run.steps.map(signaturePicture));
    }
  });

  it('uses the textbook key p = 61, q = 53, e = 17, d = 2753 and signs the real SHA-256 digest', async () => {
    const run = runSignature(p, q, e, message);
    expect([run.n, run.d]).toEqual([3233, 2753]);
    const digest = await nodeSha256(message);
    expect(run.digest.hex).toBe(digest);
    const h = B(`0x${digest}`) % 3233n;
    expect(B(run.h)).toBe(h);
    expect(B(run.s)).toBe(powB(h, 2753n, 3233n));
    // The same numbers, worked out once outside the project with Node's crypto module and BigInt.
    expect([run.h, run.s]).toEqual([193, 542]);
  });

  it('verifies the signed message and rejects it when one digit changes', async () => {
    const run = runSignature(p, q, e, message);
    expect(run.verdict).toBe('valid');
    expect(verify(message, run.s, e, 3233)).toBe(true);
    // Independent: s^e mod n equals the digest mod n.
    expect(powB(B(run.s), 17n, 3233n)).toBe(B(`0x${await nodeSha256(message)}`) % 3233n);

    const changed = runSignature(p, q, e, message, { message: 'Pay Bob 90 pounds' });
    expect(changed.verdict).toBe('changed');
    expect(verify('Pay Bob 90 pounds', run.s, e, 3233)).toBe(false);
    expect(signatureTrace(changed).result.summary).toMatch(/^Bob rejects/);

    const badDigit = run.s % 10 === 9 ? run.s - 1 : run.s + 1;
    const forged = runSignature(p, q, e, message, { signature: badDigit });
    expect(forged.verdict).toBe('forged');
    expect(verify(message, badDigit, e, 3233)).toBe(false);
  });

  it('ends on the generator’s own verdict', () => {
    const run = runSignature(p, q, e, message);
    const trace = signatureTrace(run);
    expect(trace.steps.at(-1)!.change.focus).toBe('verdict');
    expect(trace.result.summary).toBe(`Bob accepts: the signature ${run.s} fits the message "${message}".`);
    expect(sign(message, run.d, run.n)).toBe(run.s);
  });

  it('rejects empty and invalid input with a readable message', () => {
    expect(() => runSignature(p, q, e, '')).toThrow(/empty/);
    expect(() => runSignature(NaN, q, e, message)).toThrow(LabError);
    expect(() => runSignature(p, q, e, message, { signature: NaN })).toThrow(/signature/);
  });
});

/* ---------- Miller-Rabin ---------- */

describe('Miller-Rabin trace', () => {
  it('keeps the contract on the page default and on a prime', () => {
    for (const run of [runMillerRabin(561, [50, 2, 3]), runMillerRabin(97, [2, 3, 5])]) {
      expectTraceContract(millerRabinTrace(run), 'miller-rabin', run.steps.map(millerRabinPicture));
    }
  });

  it('finds the Carmichael number 561 composite and 97 prime', () => {
    // 561 = 3 × 11 × 17 passes Fermat for every base coprime to it, but not Miller-Rabin.
    expect(561 % 3 === 0 && 561 % 11 === 0 && 561 % 17 === 0).toBe(true);
    for (const a of [2, 5, 7, 50]) expect(B(a) ** 560n % 561n).toBe(1n);
    expect(runMillerRabin(561, [2]).result).toBe('composite');
    expect(runMillerRabin(561, [50, 2, 3]).result).toBe('composite');
    expect(runMillerRabin(97, [2, 3, 5]).result).toBe('probably prime');
    expect(millerRabinTrace(runMillerRabin(97, [2, 3, 5])).result.summary).toContain('probably prime, and it is');
  });

  it('agrees with trial division for every n from 2 to 2000', () => {
    for (let n = 2; n <= 2000; n++) {
      if (n < 5 || n % 2 === 0) {
        // The page only tests odd n from 5; it explains why for anything else.
        expect(() => runMillerRabin(n, [2])).toThrow(LabError);
        expect(trialDivisionPrime(n)).toBe(n === 2 || n === 3);
        continue;
      }
      const witnesses = [2, 3, 5, 7].filter((a) => a <= n - 2);
      const verdict = runMillerRabin(n, witnesses).result;
      expect(verdict === 'probably prime', `n = ${n}`).toBe(trialDivisionPrime(n));
    }
  });

  it('ends on the generator’s own verdict', () => {
    const run = runMillerRabin(561, [50, 2, 3]);
    const trace = millerRabinTrace(run);
    expect(trace.steps.at(-1)!.change.phase).toBe('verdict');
    expect(trace.result.summary).toBe(`561 is composite: witness ${run.runs.at(-1)!.a} proves it.`);
    // A strong liar: 2047 = 23 × 89 passes base 2.
    expect(millerRabinTrace(runMillerRabin(2047, [2])).result.summary).toContain('strong liar');
  });

  it('rejects empty and invalid input with a readable message', () => {
    expect(() => runMillerRabin(NaN, [2])).toThrow(LabError);
    expect(() => runMillerRabin(561, parseWitnesses(''))).toThrow(/at least one witness/);
    expect(() => runMillerRabin(561, parseWitnesses('2, x'))).toThrow(/whole numbers/);
  });
});

/* ---------- Chinese remainder theorem ---------- */

const sunzi: Congruence[] = [
  { a: 2, m: 3 },
  { a: 3, m: 5 },
  { a: 2, m: 7 },
];

describe('Chinese remainder trace', () => {
  it('keeps the contract on the page default and on four congruences', () => {
    const eggs: Congruence[] = [
      { a: 1, m: 3 },
      { a: 1, m: 4 },
      { a: 1, m: 5 },
      { a: 0, m: 7 },
    ];
    for (const run of [runCrt(sunzi), runCrt(eggs)]) expectTraceContract(crtTrace(run), 'chinese-remainder', run.steps.map(crtPicture));
  });

  it('gives a solution that satisfies every congruence and is the only one below the product', () => {
    const systems: Congruence[][] = [
      sunzi,
      [
        { a: 1, m: 4 },
        { a: 2, m: 9 },
      ],
      [
        { a: 10, m: 41 },
        { a: 4, m: 59 },
      ],
      [
        { a: 1, m: 3 },
        { a: 1, m: 4 },
        { a: 1, m: 5 },
        { a: 0, m: 7 },
      ],
    ];
    for (const system of systems) {
      const run = runCrt(system);
      const M = system.reduce((product, { m }) => product * m, 1);
      expect(run.M).toBe(M);
      for (const { a, m } of system) expect(run.x % m).toBe(a);
      // Independent: search every number below M.
      const fits = Array.from({ length: M }, (_, x) => x).filter((x) => system.every(({ a, m }) => x % m === a));
      expect(fits).toEqual([run.x]);
    }
    expect(runCrt(sunzi).x).toBe(23);
  });

  it('ends on the generator’s own answer', () => {
    const run = runCrt(sunzi);
    const trace = crtTrace(run);
    expect(trace.steps.at(-1)!.change.pointer).toBe(run.x);
    expect(trace.result.summary).toBe('x = 23 is the one number from 0 to 104 with x mod 3 = 2, x mod 5 = 3, x mod 7 = 2.');
    expect(trace.result.stats.termsDone).toBe(3);
  });

  it('rejects empty and invalid input with a readable message', () => {
    expect(() => runCrt([{ a: NaN, m: 3 }, { a: 1, m: 5 }])).toThrow(/remainder/);
    expect(() => runCrt([{ a: 1, m: 4 }, { a: 3, m: 6 }])).toThrow(/coprime/);
  });
});

/* ---------- Shamir secret sharing ---------- */

/** Independent Lagrange interpolation at x = 0 modulo a prime. */
function lagrangeAtZero(points: { x: number; y: number }[], p: number): number {
  const P = B(p);
  let total = 0n;
  for (const point of points) {
    let num = 1n;
    let den = 1n;
    for (const other of points) {
      if (other === point) continue;
      num = modB(num * -B(other.x), P);
      den = modB(den * (B(point.x) - B(other.x)), P);
    }
    total = modB(total + B(point.y) * num * invPrime(den, P), P);
  }
  return Number(total);
}

/** Every subset of `size` items. */
function subsets<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  if (items.length < size) return [];
  const [first, ...rest] = items;
  return [...subsets(rest, size - 1).map((s) => [first, ...s]), ...subsets(rest, size)];
}

describe('Shamir secret sharing trace', () => {
  it('keeps the contract on the page default and when too few shares come together', () => {
    for (const run of [runShamir(31, 19, 3, 5, 5, [1, 3, 5]), runShamir(31, 19, 3, 5, 5, [2, 4])]) {
      expectTraceContract(shamirTrace(run), 'secret-sharing', run.steps.map(shamirPicture));
    }
  });

  it('rebuilds the secret from any k shares by independent Lagrange interpolation', () => {
    for (const [p, secret, k, n, seed] of [
      [31, 19, 3, 5, 5],
      [17, 11, 2, 4, 3],
      [97, 42, 5, 8, 123],
    ]) {
      const shares = runShamir(p, secret, k, n, seed, [1]).shares;
      for (const group of subsets(shares, k)) {
        expect(lagrangeAtZero(group, p)).toBe(secret);
        expect(runShamir(p, secret, k, n, seed, group.map((share) => share.x)).recovered).toBe(secret);
      }
    }
  });

  it('does not let k − 1 shares fix the secret', () => {
    const [p, secret, k, n, seed] = [31, 19, 3, 5, 5];
    const shares = runShamir(p, secret, k, n, seed, [1]).shares;
    // Different groups of k − 1 shares give different candidates.
    const candidates = new Set(subsets(shares, k - 1).map((group) => lagrangeAtZero(group, p)));
    expect(candidates.size).toBeGreaterThan(1);
    expect(runShamir(p, secret, k, n, seed, [2, 4]).recovered).not.toBe(secret);
    // Every possible secret fits two stolen shares: with (0, guess) added, each guess gives its own polynomial,
    // and those polynomials all differ at x = 6, so the shares rule out no guess.
    const stolen = shares.slice(0, k - 1);
    const at6 = new Set(
      Array.from({ length: p }, (_, guess) => {
        const points = [{ x: 0, y: guess }, ...stolen];
        const shifted = points.map((point) => ({ x: point.x - 6, y: point.y }));
        return lagrangeAtZero(shifted.map((point) => ({ x: ((point.x % p) + p) % p, y: point.y })), p);
      }),
    );
    expect(at6.size).toBe(p);
  });

  it('ends on the generator’s own answer', () => {
    const run = runShamir(31, 19, 3, 5, 5, [1, 3, 5]);
    const trace = shamirTrace(run);
    expect(trace.steps.at(-1)!.change.phase).toBe('result');
    expect(trace.result.summary).toBe('Shares 1, 3, 5 rebuild the secret 19.');
    expect(trace.result.stats).toEqual({ sharesDealt: 5, termsAdded: 3 });
    expect(shamirTrace(runShamir(31, 19, 3, 5, 5, [2, 4])).result.summary).toContain('says nothing about the secret');
  });

  it('rejects empty and invalid input with a readable message', () => {
    expect(() => runShamir(31, NaN, 3, 5, 5, [1, 2, 3])).toThrow(/secret/);
    expect(() => runShamir(31, 19, 3, 5, 5, [])).toThrow(/at least one share/);
    expect(() => runShamir(30, 19, 3, 5, 5, [1, 2, 3])).toThrow(LabError);
  });
});
