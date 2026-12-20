// The plain data behind the RSA and Diffie-Hellman steps: titles, notes, and who holds which number after
// each step. It used to be built inside the two page components next to the JSX of each step's working.
// It moved here unchanged so the text version of the steps (labs/trace.ts) can be made from data rather
// than from rendered JSX. The pages add their working (tables and formulas) to these same steps, so what
// they show is exactly what they showed before.

import type { Tone } from '../components/ui';
import { LabError, powTrace, rsaKeys, type DiffieHellman } from './numberTheory';

/* ---------- RSA ---------- */

/** Runs the whole of RSA for the given inputs. */
export function runRsa(p: number, q: number, e: number, m: number) {
  const keys = rsaKeys(p, q, e);
  if (!Number.isInteger(m) || m < 0 || m >= keys.n) {
    throw new LabError(`The message must be a whole number from 0 to ${keys.n - 1} (smaller than n).`);
  }
  const encryption = powTrace(m, keys.e, keys.n);
  const decryption = powTrace(encryption.result, keys.d, keys.n);
  return { keys, m, encryption, decryption };
}

export type RsaResult = ReturnType<typeof runRsa>;

/** The three stages of RSA and who carries each one out. */
export const STAGES = [
  { name: 'Key generation', who: 'Bob' },
  { name: 'Encryption', who: 'Alice' },
  { name: 'Decryption', who: 'Bob' },
];

/** One RSA step without its working: the page adds the working as JSX. */
export interface RsaStepData {
  /** Index into STAGES. */
  stage: number;
  title: string;
  /** Whether the values in this step are kept secret or published. */
  visibility?: 'private' | 'public';
  /** One or two sentences for the note under the picture. */
  note: string;
  /** Give the working the full width, for a step with a table in it. */
  wide?: boolean;
}

export function rsaStepData({ keys, m, encryption, decryption }: RsaResult): RsaStepData[] {
  const { p, q, n, phi, e, d } = keys;
  const c = encryption.result;
  return [
    {
      stage: 0,
      title: 'Pick two prime numbers',
      visibility: 'private',
      note: `Bob picks two different primes, p = ${p} and q = ${q}, and tells nobody.`,
    },
    {
      stage: 0,
      title: 'Multiply them to get the modulus n',
      visibility: 'public',
      note: `Bob multiplies the primes to get n = ${n}, which he will publish. Multiplying is easy, but splitting a large n back into its two primes is not.`,
    },
    {
      stage: 0,
      title: 'Compute φ(n)',
      visibility: 'private',
      note: `Bob computes φ(n) = ${phi} from the two primes, and keeps it secret as well.`,
    },
    {
      stage: 0,
      title: 'Choose the public exponent e',
      visibility: 'public',
      note: `Bob chooses the public exponent e = ${e}. It must share no factor with φ(n), or no private exponent would exist.`,
    },
    {
      stage: 0,
      title: 'Find the private exponent d',
      visibility: 'private',
      wide: true,
      note: `Bob finds the private exponent d = ${d}: the number that makes e × d leave a remainder of 1 when divided by φ(n).`,
    },
    {
      stage: 0,
      title: 'Publish the public key, keep the private key',
      wide: true,
      note: `Bob publishes the pair (e, n) = (${e}, ${n}) and keeps d = ${d} to himself. Alice can now see the public key, and so can Eve.`,
    },
    {
      stage: 1,
      title: "Encrypt with Bob's public key",
      wide: true,
      note: `Alice raises her message M = ${m} to the power e and keeps the remainder mod n. She sends the result, C = ${c}, over the public line.`,
    },
    {
      stage: 2,
      title: 'Decrypt with the private key',
      wide: true,
      note: `Bob raises C = ${c} to his private power d and keeps the remainder mod n. He gets ${decryption.result}, the message Alice started with.`,
    },
  ];
}

/** One number in the picture: who holds it is decided by the box it sits in. */
export interface Slot {
  name: string;
  value: number;
  tone: Tone;
  /** The step that produces it. 0 means it is there from the start. */
  from: number;
  /** For a number that came over the public line: how far to the side it slides in from, in pixels. */
  arrivesFrom?: number;
}

export type Group = { title: string; slots: Slot[] };

/** The step at which Bob publishes (e, n), and the step at which Alice sends C. */
export const PUBLISH_STEP = 6;
export const SEND_STEP = 7;

export function buildRsaBoard({ keys, m, encryption, decryption }: RsaResult): { alice: Group[]; bob: Group[]; eve: Slot[] } {
  const { p, q, n, phi, e, d } = keys;
  const c = encryption.result;
  return {
    alice: [
      { title: 'Her message', slots: [{ name: 'M', value: m, tone: 'plain', from: 0 }] },
      {
        title: "Bob's public key",
        slots: [
          { name: 'e', value: e, tone: 'key', from: PUBLISH_STEP, arrivesFrom: 28 },
          { name: 'n', value: n, tone: 'key', from: PUBLISH_STEP, arrivesFrom: 28 },
        ],
      },
      { title: 'What she sends', slots: [{ name: 'C', value: c, tone: 'cipher', from: SEND_STEP }] },
    ],
    bob: [
      {
        title: 'Kept secret',
        slots: [
          { name: 'p', value: p, tone: 'key', from: 1 },
          { name: 'q', value: q, tone: 'key', from: 1 },
          { name: 'φ(n)', value: phi, tone: 'key', from: 3 },
          { name: 'd', value: d, tone: 'key', from: 5 },
        ],
      },
      {
        title: 'To publish',
        slots: [
          { name: 'n', value: n, tone: 'key', from: 2 },
          { name: 'e', value: e, tone: 'key', from: 4 },
        ],
      },
      { title: 'Received', slots: [{ name: 'C', value: c, tone: 'cipher', from: SEND_STEP, arrivesFrom: -28 }] },
      { title: 'Message he reads', slots: [{ name: 'M', value: decryption.result, tone: 'plain', from: 8 }] },
    ],
    // Eve reads the public line, so she has what crossed it and nothing else.
    eve: [
      { name: 'e', value: e, tone: 'key', from: PUBLISH_STEP },
      { name: 'n', value: n, tone: 'key', from: PUBLISH_STEP },
      { name: 'C', value: c, tone: 'cipher', from: SEND_STEP },
    ],
  };
}

/* ---------- Diffie-Hellman ---------- */

/** Who holds a value. Everything on the public line is also what Eve sees. */
export type Side = 'alice' | 'public' | 'bob';

/** One value in the picture: who knows it, and from which step on. */
export interface Known {
  party: Side;
  label: string;
  value: number;
  tone: Tone;
  fromStep: number;
  /** For a value that came in over the line: how far to the side it slides in from, in pixels. */
  arrivesFrom?: number;
}

/** One Diffie-Hellman step without its working: the page adds the working as JSX. */
export interface DhStepData {
  title: string;
  /** A sentence or two for the note under the picture. */
  note?: string;
}

export function dhBoardData(x: DiffieHellman): { known: Known[]; steps: DhStepData[] } {
  const A = x.publicA.result;
  const B = x.publicB.result;
  const K = x.keyAlice.result;

  const known: Known[] = [
    ...(['alice', 'public', 'bob'] as const).flatMap((party) => [
      { party, label: 'Prime p', value: x.p, tone: 'plain' as const, fromStep: 1 },
      { party, label: 'Generator g', value: x.g, tone: 'plain' as const, fromStep: 1 },
    ]),
    { party: 'alice', label: 'Private a', value: x.a, tone: 'key', fromStep: 2 },
    { party: 'bob', label: 'Private b', value: x.b, tone: 'key', fromStep: 3 },
    { party: 'alice', label: 'A = gᵃ mod p', value: A, tone: 'plain', fromStep: 4 },
    { party: 'public', label: 'A, sent by Alice', value: A, tone: 'plain', fromStep: 4 },
    { party: 'bob', label: 'A, received', value: A, tone: 'plain', fromStep: 4, arrivesFrom: -28 },
    { party: 'bob', label: 'B = gᵇ mod p', value: B, tone: 'plain', fromStep: 5 },
    { party: 'public', label: 'B, sent by Bob', value: B, tone: 'plain', fromStep: 5 },
    { party: 'alice', label: 'B, received', value: B, tone: 'plain', fromStep: 5, arrivesFrom: 28 },
    { party: 'alice', label: 'Key K = Bᵃ mod p', value: K, tone: 'cipher', fromStep: 6 },
    { party: 'bob', label: 'Key K = Aᵇ mod p', value: K, tone: 'cipher', fromStep: 7 },
  ];

  const steps: DhStepData[] = [
    {
      title: 'Agree on a prime p and a generator g, in the open',
      note: 'These two numbers are not secret. Alice and Bob can send them over the same channel Eve is listening to.',
    },
    {
      title: 'Alice picks a private number a',
      note: 'She never sends it to anyone, not even Bob.',
    },
    {
      title: 'Bob picks a private number b',
      note: 'He keeps it to himself in the same way.',
    },
    {
      title: 'Alice computes A and sends it to Bob',
      note: `She raises g to her private a and gets A = ${A}. A crosses the public line, so Eve sees it too, but a stays with Alice.`,
    },
    {
      title: 'Bob computes B and sends it to Alice',
      note: `He raises g to his private b and gets B = ${B}. Eve sees B on the line as well, but not b.`,
    },
    {
      title: "Alice combines Bob's B with her own private a",
      note: `She raises the B she received to her private a and gets K = ${K}.`,
    },
    {
      title: "Bob combines Alice's A with his own private b",
      note: `He raises the A he received to his private b and gets K = ${x.keyBob.result}, the same number as Alice.`,
    },
    {
      title: 'Both hold the same key, and Eve does not',
      note: 'Eve saw p, g, A and B. To get K she needs a or b, which were never sent. Recovering a from A = gᵃ mod p is the discrete logarithm problem.',
    },
  ];

  return { known, steps };
}
