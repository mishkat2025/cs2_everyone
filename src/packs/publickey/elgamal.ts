// ElGamal encryption with small numbers: Bob's key pair, Alice's encryption
// with a fresh random k, and Bob's decryption, as a list of steps. Also the
// attack that works when the same k is used twice.

import {
  LabError,
  inverseTrace,
  isPrime,
  modPow,
  powTrace,
  type InverseTrace,
  type PowTrace,
} from '../../labs/numberTheory';
import { powNotes } from './util';

/** The largest prime the page accepts. Products stay far below 2^53, so the arithmetic is exact. */
export const MAX_PRIME = 99_991;

export type Phase = 'keys' | 'encrypt' | 'decrypt';

/** The values that appear on the board, in the order they become known. */
export type ValueName = 'h' | 'k' | 'c1' | 'sAlice' | 'c2' | 'sBob' | 'sInverse' | 'recovered';

export interface ElGamalStep {
  phase: Phase;
  note: string;
  /** The pseudocode line this step belongs to. */
  line: number;
  /** The value this step works on, and every value known once it is done. */
  focus: ValueName;
  known: ValueName[];
  /** The power being worked out, and how many of its rows are done. */
  pow?: { name: string; trace: PowTrace; rows: number };
  /** The inverse being worked out, and how many rows of Euclid's table are done. */
  inverse?: { trace: InverseTrace; rows: number };
}

export interface ElGamalTrace {
  p: number;
  g: number;
  x: number;
  m: number;
  k: number;
  /** Bob's public key h = g^x mod p. */
  h: number;
  c1: number;
  /** The shared secret s = h^k = c1^x mod p. */
  s: number;
  c2: number;
  sInverse: number;
  /** What Bob gets back. Always equal to m. */
  recovered: number;
  steps: ElGamalStep[];
}

/** Checks the public numbers and Bob's private key. Throws a LabError that says what to type instead. */
export function checkGroup(p: number, g: number, x: number) {
  if (!Number.isInteger(p)) throw new LabError('The prime p must be a whole number, for example 467.');
  if (!isPrime(p)) throw new LabError(`p must be a prime number. ${p} is not prime. Try 467 or 2579.`);
  if (p < 11) throw new LabError('Choose a prime of at least 11, so there is room for a message.');
  if (p > MAX_PRIME) throw new LabError(`Keep p at or below ${MAX_PRIME} so every step fits on the page.`);
  if (!Number.isInteger(g) || g < 2 || g > p - 2) throw new LabError(`The generator g must be a whole number from 2 to ${p - 2}.`);
  if (!Number.isInteger(x) || x < 1 || x > p - 2) throw new LabError(`Bob's private key x must be a whole number from 1 to ${p - 2}.`);
  // When the order of g divides x, h is 1, s is always 1 and c2 is the message itself.
  if (modPow(g, x, p) === 1) {
    throw new LabError(`With g = ${g} and x = ${x} the public key h = g^x mod ${p} is 1, so every ciphertext would show the message as it is. Choose a different x.`);
  }
}

function checkMessage(m: number, p: number, name = 'The message m') {
  if (!Number.isInteger(m) || m < 1 || m > p - 1) throw new LabError(`${name} must be a whole number from 1 to ${p - 1} (smaller than p).`);
}

function checkRandom(k: number, p: number, name = 'The random number k') {
  if (!Number.isInteger(k) || k < 1 || k > p - 2) throw new LabError(`${name} must be a whole number from 1 to ${p - 2}.`);
}

/** Encrypts without recording steps: the pair (c1, c2). */
export function encrypt(p: number, g: number, h: number, m: number, k: number): { c1: number; c2: number } {
  return { c1: modPow(g, k, p), c2: (m * modPow(h, k, p)) % p };
}

/** Decrypts without recording steps. */
export function decrypt(p: number, x: number, c1: number, c2: number): number {
  const s = modPow(c1, x, p);
  return (c2 * inverseTrace(p, s).inverse!) % p;
}

/** Key generation, encryption and decryption, with every row of every power as its own step. */
export function runElGamal(p: number, g: number, x: number, m: number, k: number): ElGamalTrace {
  checkGroup(p, g, x);
  checkMessage(m, p);
  checkRandom(k, p);

  const steps: ElGamalStep[] = [];
  const known: ValueName[] = [];

  /** Adds one step per row of a power. The value counts as known after the last row. */
  const addPower = (phase: Phase, line: number, focus: ValueName, name: string, trace: PowTrace) => {
    powNotes(trace, name).forEach((note, index) => {
      if (index === trace.rows.length - 1) known.push(focus);
      steps.push({ phase, line, focus, note, known: [...known], pow: { name, trace, rows: index + 1 } });
    });
  };

  // Bob makes his key pair.
  const publicKey = powTrace(g, x, p);
  const h = publicKey.result;
  addPower('keys', 1, 'h', `h = ${g}^${x} mod ${p}`, publicKey);

  // Alice encrypts.
  known.push('k');
  steps.push({
    phase: 'encrypt',
    line: 3,
    focus: 'k',
    known: [...known],
    note: `Alice wants to send m = ${m}. She first picks a random number k = ${k}. It is used for this one message and then thrown away.`,
  });
  const first = powTrace(g, k, p);
  const c1 = first.result;
  addPower('encrypt', 4, 'c1', `c1 = ${g}^${k} mod ${p}`, first);
  const secretAlice = powTrace(h, k, p);
  const s = secretAlice.result;
  addPower('encrypt', 5, 'sAlice', `s = ${h}^${k} mod ${p}`, secretAlice);
  const c2 = (m * s) % p;
  known.push('c2');
  steps.push({
    phase: 'encrypt',
    line: 6,
    focus: 'c2',
    known: [...known],
    note: `Alice hides the message by multiplying it by s: c2 = ${m} × ${s} mod ${p} = ${c2}. She sends the pair (${c1}, ${c2}). Eve sees both, but not k and not s.`,
  });

  // Bob decrypts.
  const secretBob = powTrace(c1, x, p);
  addPower('decrypt', 8, 'sBob', `s = ${c1}^${x} mod ${p}`, secretBob);
  const inverse = inverseTrace(p, s);
  const sInverse = inverse.inverse!;
  inverse.rows.forEach((row, index) => {
    const last = index === inverse.rows.length - 1;
    if (last) known.push('sInverse');
    steps.push({
      phase: 'decrypt',
      line: 9,
      focus: 'sInverse',
      known: [...known],
      inverse: { trace: inverse, rows: index + 1 },
      note: last
        ? `The remainder is 0, so the table is finished. The inverse of ${s} is ${sInverse}: ${s} × ${sInverse} = ${s * sInverse}, which is 1 more than a multiple of ${p}.`
        : `To undo the multiplication Bob needs the inverse of s = ${s} modulo ${p}. Euclid's table: ${row.r1} = ${row.q} × ${row.r2} + ${row.r}.`,
    });
  });
  const recovered = (c2 * sInverse) % p;
  known.push('recovered');
  steps.push({
    phase: 'decrypt',
    line: 9,
    focus: 'recovered',
    known: [...known],
    note: `Bob multiplies c2 by the inverse: ${c2} × ${sInverse} mod ${p} = ${recovered}. That is the message Alice sent.`,
  });

  return { p, g, x, m, k, h, c1, s, c2, sInverse, recovered, steps };
}

/* ---------- the same k used twice ---------- */

export interface ReuseAttack {
  h: number;
  first: { c1: number; c2: number };
  second: { c1: number; c2: number };
  /** Eve can see this for herself: the two c1 values match. */
  sameC1: boolean;
  /** The inverse of the first c2, which Eve needs for the division. */
  c2Inverse: number;
  /** Eve's guess at the second message: c2' × c2⁻¹ × m1 mod p. */
  guess: number;
  /** Whether the guess is the real second message. */
  correct: boolean;
}

/**
 * Alice sends two messages. Eve knows the first one (a greeting, say) and has
 * both ciphertexts. If k was the same for both, the shared secret s cancels:
 * c2' / c2 = m2 / m1, so m2 = c2' × c2⁻¹ × m1. With two different k it does not.
 */
export function reuseAttack(p: number, g: number, x: number, m1: number, m2: number, k1: number, k2: number): ReuseAttack {
  checkGroup(p, g, x);
  checkMessage(m1, p, 'The first message');
  checkMessage(m2, p, 'The second message');
  checkRandom(k1, p, 'The first random number');
  checkRandom(k2, p, 'The second random number');
  const h = modPow(g, x, p);
  const first = encrypt(p, g, h, m1, k1);
  const second = encrypt(p, g, h, m2, k2);
  const c2Inverse = inverseTrace(p, first.c2).inverse!;
  const guess = (((second.c2 * c2Inverse) % p) * m1) % p;
  return { h, first, second, sameC1: first.c1 === second.c1, c2Inverse, guess, correct: guess === m2 };
}
