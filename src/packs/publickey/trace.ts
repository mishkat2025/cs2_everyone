// Wraps the public-key pages' steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// runElGamal, runAdd, runMultiply, runSignature, runMillerRabin, runCrt and runShamir stay the only places where
// the steps are made. Every step's `what` is the step's own note; the picture (`change`) is the part of the step
// the page draws from, without the note and the pseudocode line.

import type { Trace, TraceStep } from '../../engine/trace';
import { isPrime } from '../../labs/numberTheory';
import { showPoint, type Chord, type CurveExchange, type CurveStep, type CurveTrace, type Mark } from './curve';
import type { CrtStep, CrtTrace } from './crt';
import type { ElGamalStep, ElGamalTrace, ValueName } from './elgamal';
import type { MrStep, MrTrace } from './millerRabin';
import type { ShamirStep, ShamirTrace } from './shamir';
import type { SigStep, SigTrace, SigValue } from './signature';

/** Ends a sentence with a full stop if it has no closing mark yet. */
const sentence = (text: string) => (/[.!?)]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

/* ---------- ElGamal ---------- */

/** What the board shows after an ElGamal step: which value is being worked on, which are known, and the table rows. */
export type ElGamalPicture = {
  focus: ValueName | null;
  known: ValueName[];
  pow?: { name: string; rows: number };
  inverseRows?: number;
};
export type ElGamalEvent = { type: ElGamalStep['phase']; focus: ValueName };

export const elgamalPicture = (step: ElGamalStep): ElGamalPicture => ({
  focus: step.focus,
  known: step.known,
  pow: step.pow && { name: step.pow.name, rows: step.pow.rows },
  inverseRows: step.inverse?.rows,
});

const elgamalPhase: Record<ElGamalStep['phase'], string> = {
  keys: 'Bob makes his keys',
  encrypt: 'Alice encrypts',
  decrypt: 'Bob decrypts',
};

const elgamalWhy: Record<ValueName, string> = {
  h: 'Bob publishes h and keeps x to himself, so anyone can encrypt to him.',
  k: 'A fresh k for every message makes two encryptions of the same message look different.',
  c1: 'c1 is sent along so that Bob can rebuild the shared secret s later.',
  sAlice: 's is the mask that hides the message.',
  c2: 'Multiplying by s hides the message, and only someone who can rebuild s can undo it.',
  sBob: 'Because (g^k)^x = (g^x)^k, Bob gets the same s as Alice.',
  sInverse: 'Dividing modulo p means multiplying by an inverse.',
  recovered: 'Multiplying by the inverse of s removes the mask.',
};

const elgamalNext: Record<ValueName, string> = {
  h: "Next: Bob's public key h = g^x mod p.",
  k: "Next: Alice's random number k.",
  c1: 'Next: c1 = g^k mod p.',
  sAlice: 'Next: the shared secret s = h^k mod p.',
  c2: 'Next: c2 = m × s mod p.',
  sBob: 'Next: Bob works out s = c1^x mod p.',
  sInverse: 'Next: the inverse of s modulo p.',
  recovered: 'Next: Bob multiplies c2 by the inverse of s.',
};

export function elgamalTrace(trace: ElGamalTrace): Trace<{ p: number; g: number; x: number; m: number; k: number }, ElGamalPicture, ElGamalEvent> {
  const steps = trace.steps.map((step, i): TraceStep<ElGamalPicture, ElGamalEvent> => {
    const after = trace.steps[i + 1];
    return {
      index: i + 1,
      event: { type: step.phase, focus: step.focus },
      change: elgamalPicture(step),
      counters: { valuesKnown: step.known.length },
      explain: {
        what: step.note,
        why: elgamalWhy[step.focus],
        next: after && after.focus !== step.focus ? elgamalNext[after.focus] : undefined,
      },
      a11y: sentence(`${elgamalPhase[step.phase]}. ${step.note}`),
      phase: step.phase,
    };
  });
  return {
    id: 'elgamal',
    version: 1,
    input: { p: trace.p, g: trace.g, x: trace.x, m: trace.m, k: trace.k },
    initial: { focus: null, known: [] },
    steps,
    result: {
      summary: `Alice sends the ciphertext (${trace.c1}, ${trace.c2}), and Bob decrypts it back to the message m = ${trace.recovered}.`,
      stats: { ...steps.at(-1)!.counters },
    },
  };
}

/* ---------- Elliptic curves: adding and multiplying ---------- */

/** What the plot and the working panel show after a curve step. */
export type CurvePicture = {
  marks: Mark[];
  chord?: Chord;
  reflect?: CurveStep['reflect'];
  working: CurveStep['working'];
  bit?: number;
};
export type CurveEvent = { type: 'start' | 'double' | 'add' | 'finish' | 'line'; line: number };

export const curvePicture = (step: CurveStep): CurvePicture => ({
  marks: step.marks,
  chord: step.chord,
  reflect: step.reflect,
  working: step.working,
  bit: step.bit,
});

/** The pseudocode lines of double-and-add (curveCode.ts): 9 start, 11 double, 12 add, 13 finish. */
const multiplyKind: Record<number, CurveEvent['type']> = { 9: 'start', 11: 'double', 12: 'add', 13: 'finish' };

const addWhy: Record<number, string> = {
  1: 'The point at infinity O plays the part of zero.',
  2: 'Whether the points are the same, mirror images or different decides which line to draw.',
  3: 'The slope of the tangent fixes where the line meets the curve again.',
  4: 'The slope of the line fixes where it meets the curve again.',
  5: 'A line through two points of the curve, or a tangent to it, meets the curve at exactly one more point.',
  6: 'The sum is defined as the mirror image of that third point.',
};

const multiplyWhy: Record<number, string> = {
  9: 'Reading k in binary needs about two point operations per bit instead of k − 1 additions.',
  11: 'Doubling R doubles the multiple of P that R stands for.',
  12: 'A 1 bit adds one more P.',
};

const multiplyNext: Record<number, string> = {
  11: 'Next: double R.',
  12: 'Next: the bit is 1, so add P.',
  13: 'Next: every bit is used, so R is the answer.',
};

export function curveTrace(trace: CurveTrace): Trace<{ mode: 'add' | 'multiply'; k?: number }, CurvePicture, CurveEvent> {
  const multiplying = trace.bits.length > 0;
  let doublings = 0;
  let additions = 0;
  const steps = trace.steps.map((step, i): TraceStep<CurvePicture, CurveEvent> => {
    const after = trace.steps[i + 1];
    const type = multiplying ? multiplyKind[step.line] ?? 'line' : 'line';
    if (type === 'double') doublings++;
    if (type === 'add') additions++;
    return {
      index: i + 1,
      event: { type, line: step.line },
      change: curvePicture(step),
      counters: { doublings, additions },
      explain: {
        what: step.note,
        why: multiplying ? multiplyWhy[step.line] : addWhy[step.line],
        next: multiplying && after ? multiplyNext[after.line] : undefined,
      },
      a11y: sentence(step.note),
    };
  });
  const k = multiplying ? parseInt(trace.bits, 2) : undefined;
  return {
    id: 'elliptic-curves',
    version: 1,
    input: multiplying ? { mode: 'multiply', k } : { mode: 'add' },
    initial: { marks: [], working: [] },
    steps,
    result: {
      summary: multiplying ? `${k} × P = ${showPoint(trace.result)}.` : `P + Q = ${showPoint(trace.result)}.`,
      stats: { doublings, additions },
    },
  };
}

/* ---------- Elliptic curves: the key exchange card ---------- */

export type ExchangeValue = 'G' | 'A' | 'B' | 'aB' | 'bA';
export type ExchangePicture = { known: ExchangeValue[] };
export type ExchangeEvent = { type: ExchangeValue };

const EXCHANGE_ORDER: ExchangeValue[] = ['G', 'A', 'B', 'aB', 'bA'];

/**
 * The exchange card plays five fixed steps, one per value that becomes known. `notes` are the card's own five
 * sentences, passed in so they are written in one place only.
 */
export function exchangeTrace(exchange: CurveExchange, notes: string[]): Trace<{ a: number; b: number }, ExchangePicture, ExchangeEvent> {
  const steps = EXCHANGE_ORDER.map((value, i): TraceStep<ExchangePicture, ExchangeEvent> => ({
    index: i + 1,
    event: { type: value },
    change: { known: EXCHANGE_ORDER.slice(0, i + 1) },
    counters: { valuesKnown: i + 1 },
    explain: { what: notes[i] },
    a11y: sentence(notes[i]),
  }));
  return {
    id: 'elliptic-curves',
    version: 1,
    input: { a: exchange.a, b: exchange.b },
    initial: { known: [] },
    steps,
    result: {
      summary: `Alice and Bob both reach the shared point ${showPoint(exchange.sharedAlice)}, while Eve only sees G, A and B.`,
      stats: { valuesKnown: EXCHANGE_ORDER.length },
    },
  };
}

/* ---------- Digital signatures ---------- */

export type SignaturePicture = {
  focus: SigValue | null;
  known: SigValue[];
  fold?: SigStep['fold'];
  pow?: { name: string; rows: number };
};
export type SignatureEvent = { type: SigStep['phase']; focus: SigValue };

export const signaturePicture = (step: SigStep): SignaturePicture => ({
  focus: step.focus,
  known: step.known,
  fold: step.fold,
  pow: step.pow && { name: step.pow.name, rows: step.pow.rows },
});

const signaturePhase: Record<SigStep['phase'], string> = {
  keys: 'Alice makes her keys',
  sign: 'Alice signs',
  verify: 'Bob checks',
};

const signatureWhy: Record<SigValue, string> = {
  n: 'n and e are public, so anyone can check a signature.',
  d: 'Only the holder of d can make a signature.',
  digest: 'Signing the fingerprint means any change to the message changes what is checked.',
  h: 'RSA works with numbers below n, so the digest is replaced by its remainder after dividing by n.',
  s: 'Raising h to the private d is the step only Alice can do.',
  sent: 'A signature is not secret. It shows that the message is unchanged and that whoever made it had the private key d.',
  digest2: 'Bob needs his own fingerprint of what arrived, to compare with what Alice signed.',
  h2: 'Bob shrinks his digest below n in exactly the same way.',
  v: 'Raising a genuine signature to e undoes d and gives back the number Alice signed.',
  verdict: 'Bob accepts only when the two numbers are equal.',
};

export function signatureTrace(trace: SigTrace): Trace<{ p: number; q: number; e: number; message: string }, SignaturePicture, SignatureEvent> {
  const steps = trace.steps.map((step, i): TraceStep<SignaturePicture, SignatureEvent> => ({
    index: i + 1,
    event: { type: step.phase, focus: step.focus },
    change: signaturePicture(step),
    counters: { valuesKnown: step.known.length },
    explain: { what: step.note, why: signatureWhy[step.focus] },
    a11y: sentence(`${signaturePhase[step.phase]}. ${step.note}`),
    phase: step.phase,
  }));
  const accepted = trace.v === trace.h2;
  const summary =
    trace.verdict === 'valid'
      ? `Bob accepts: the signature ${trace.receivedSignature} fits the message "${trace.receivedMessage}".`
      : accepted
        ? `Bob accepts, although something was changed on the way: v = h′ = ${trace.v}.`
        : `Bob rejects: v = ${trace.v} does not match h′ = ${trace.h2}.`;
  return {
    id: 'digital-signatures',
    version: 1,
    input: { p: trace.p, q: trace.q, e: trace.e, message: trace.message },
    initial: { focus: null, known: [] },
    steps,
    result: { summary, stats: { ...steps.at(-1)!.counters } },
  };
}

/* ---------- Miller-Rabin ---------- */

export type MillerRabinPicture = Omit<MrStep, 'note' | 'line' | 'phase'> & { phase: MrStep['phase'] | 'start' };
export type MillerRabinEvent = { type: MrStep['phase']; witness: number | null };

export const millerRabinPicture = (step: MrStep): MillerRabinPicture => ({
  phase: step.phase,
  halvings: step.halvings,
  witness: step.witness,
  shown: step.shown,
  decided: step.decided,
});

const millerRabinWhy: Record<MrStep['phase'], string> = {
  split: 'Writing n − 1 as 2^s × d tells the test how many squarings to look at.',
  witness: 'For a prime, the chain is 1 from the start, or reaches n − 1 before it becomes 1.',
  verdict: 'One witness that catches n proves it composite. Witnesses that pass only make a mistake less likely.',
};

export function millerRabinTrace(trace: MrTrace): Trace<{ n: number; witnesses: number[] }, MillerRabinPicture, MillerRabinEvent> {
  const steps = trace.steps.map((step, i): TraceStep<MillerRabinPicture, MillerRabinEvent> => ({
    index: i + 1,
    event: { type: step.phase, witness: step.witness >= 0 ? trace.runs[step.witness].a : null },
    change: millerRabinPicture(step),
    counters: { halvings: step.halvings, witnessesTried: step.witness + 1 },
    explain: { what: step.note, why: millerRabinWhy[step.phase] },
    a11y: sentence(step.note),
    phase: step.phase,
  }));
  const last = trace.runs.at(-1)!;
  const summary =
    trace.result === 'composite'
      ? `${trace.n} is composite: witness ${last.a} proves it.`
      : isPrime(trace.n)
        ? `${trace.n} passes every witness, so the test says it is probably prime, and it is.`
        : `${trace.n} passes every witness, so the test says probably prime, but ${trace.n} is composite: each witness was a strong liar.`;
  return {
    id: 'miller-rabin',
    version: 1,
    input: { n: trace.n, witnesses: [...trace.runs.map((run) => run.a), ...trace.unused] },
    initial: { phase: 'start', halvings: 0, witness: -1, shown: 0, decided: false },
    steps,
    result: { summary, stats: { ...steps.at(-1)!.counters } },
  };
}

/* ---------- Chinese remainder theorem ---------- */

export type CrtPicture = Omit<CrtStep, 'note' | 'line' | 'phase'> & { phase: CrtStep['phase'] | 'start' };
export type CrtEvent = { type: CrtStep['phase']; index: number };

export const crtPicture = (step: CrtStep): CrtPicture => ({
  phase: step.phase,
  index: step.index,
  rows: step.rows,
  terms: step.terms,
  pointer: step.pointer,
  sum: step.sum,
});

const crtWhy: Record<CrtStep['phase'], string> = {
  product: 'When the moduli share no factor, exactly one answer lies from 0 to M − 1.',
  partial: 'A multiple of the other moduli leaves 0 for each of them, so it only changes this remainder.',
  inverse: 'Multiplied by y, the partial product leaves remainder 1 for this modulus, so the term can then carry exactly a.',
  term: 'Each term fixes its own remainder and leaves 0 for every other modulus.',
  sum: 'Adding the terms keeps every remainder, and reducing modulo M gives the smallest answer.',
  check: 'Checking every remainder confirms the answer.',
};

export function crtTrace(trace: CrtTrace): Trace<{ congruences: CrtTrace['congruences'] }, CrtPicture, CrtEvent> {
  const steps = trace.steps.map((step, i): TraceStep<CrtPicture, CrtEvent> => ({
    index: i + 1,
    event: { type: step.phase, index: step.index },
    change: crtPicture(step),
    counters: { termsDone: step.terms },
    explain: { what: step.note, why: crtWhy[step.phase] },
    a11y: sentence(step.note),
    phase: step.phase,
  }));
  return {
    id: 'chinese-remainder',
    version: 1,
    input: { congruences: trace.congruences },
    initial: { phase: 'start', index: -1, terms: 0, sum: 0 },
    steps,
    result: {
      summary: `x = ${trace.x} is the one number from 0 to ${trace.M - 1} with ${trace.congruences.map(({ a, m }) => `x mod ${m} = ${a}`).join(', ')}.`,
      stats: { ...steps.at(-1)!.counters },
    },
  };
}

/* ---------- Shamir secret sharing ---------- */

export type ShamirPicture = Omit<ShamirStep, 'note' | 'line' | 'phase'> & { phase: ShamirStep['phase'] | 'start' };
export type ShamirEvent = { type: ShamirStep['phase']; part?: ShamirStep['part'] };

export const shamirPicture = (step: ShamirStep): ShamirPicture => ({
  phase: step.phase,
  dealt: step.dealt,
  combining: step.combining,
  part: step.part,
  sum: step.sum,
});

const shamirWhy: Record<ShamirStep['phase'], string> = {
  secret: 'The secret sits where no share is: at x = 0.',
  coefficients: 'Random coefficients mean that fewer than k points say nothing about the value at x = 0.',
  share: 'Each share is one point on the polynomial.',
  combine: "Lagrange's formula gives each share a weight, so that the weighted sum is the polynomial's value at x = 0.",
  result: 'k points fix a polynomial of degree k − 1 or less. Fewer points do not.',
};

export function shamirTrace(trace: ShamirTrace): Trace<{ p: number; k: number; n: number; chosen: number[] }, ShamirPicture, ShamirEvent> {
  let termsAdded = 0;
  const steps = trace.steps.map((step, i): TraceStep<ShamirPicture, ShamirEvent> => {
    if (step.part === 'term') termsAdded++;
    return {
      index: i + 1,
      event: { type: step.phase, part: step.part },
      change: shamirPicture(step),
      counters: { sharesDealt: step.dealt, termsAdded },
      explain: { what: step.note, why: shamirWhy[step.phase] },
      a11y: sentence(step.note),
      phase: step.phase,
    };
  });
  const xs = trace.chosen.map((share) => share.x).join(', ');
  const plural = trace.chosen.length === 1 ? 'Share' : 'Shares';
  return {
    id: 'secret-sharing',
    version: 1,
    input: { p: trace.p, k: trace.k, n: trace.n, chosen: trace.chosen.map((share) => share.x) },
    initial: { phase: 'start', dealt: 0, combining: -1, sum: 0 },
    steps,
    result: {
      summary: trace.enough
        ? `${plural} ${xs} rebuild the secret ${trace.recovered}.`
        : `${plural} ${xs} give ${trace.recovered}, but that is fewer than k = ${trace.k} shares, so the number says nothing about the secret.`,
      stats: { ...steps.at(-1)!.counters },
    },
  };
}
