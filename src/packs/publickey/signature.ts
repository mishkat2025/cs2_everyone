// RSA signatures with small numbers. Alice hashes the message with SHA-256,
// folds the 32-byte digest down below n, and raises it to her private
// exponent. Bob hashes what arrived, raises the signature to the public
// exponent, and compares. No React here.

import { LabError, powTrace, rsaKeys, type PowTrace } from '../../labs/numberTheory';
import { sha256, toHex, utf8 } from '../../lib/hash';
import { powNotes } from './util';

/** The longest message the page accepts, in characters. */
export const MAX_MESSAGE = 60;
/** The digest is folded in this many bytes per step. */
export const FOLD_CHUNK = 8;

export interface Digest {
  bytes: Uint8Array;
  hex: string;
  /** The remainder after each byte has been folded in: folds[i] covers bytes 0 to i. */
  folds: number[];
  /** The digest as one big number, modulo n. */
  reduced: number;
}

/**
 * SHA-256 of a message, and the digest reduced modulo n. The 256-bit number
 * is far too big for ordinary arithmetic, so it is folded in a byte at a time:
 * r ← (r × 256 + byte) mod n. That gives the same remainder as dividing the
 * whole number by n, and r × 256 stays far below 2^53.
 */
export function digestOf(message: string, n: number): Digest {
  const bytes = sha256(utf8(message));
  const folds: number[] = [];
  let r = 0;
  for (const byte of bytes) {
    r = (r * 256 + byte) % n;
    folds.push(r);
  }
  return { bytes, hex: toHex(bytes), folds, reduced: r };
}

/** Bob's verdict, and why. */
export type Verdict = 'valid' | 'changed' | 'forged' | 'collision' | 'resigned';

export type SigValue = 'n' | 'd' | 'digest' | 'h' | 's' | 'sent' | 'digest2' | 'h2' | 'v' | 'verdict';

export interface SigStep {
  phase: 'keys' | 'sign' | 'verify';
  note: string;
  /** The pseudocode line this step belongs to. */
  line: number;
  /** The value this step works on, and every value known once it is done. */
  focus: SigValue;
  known: SigValue[];
  /** While a digest is being folded: which one, and how many of its bytes are in. */
  fold?: { side: 'sent' | 'received'; bytes: number };
  /** While a power is being worked out: the ladder and how many of its rows are done. */
  pow?: { name: string; trace: PowTrace; rows: number };
}

export interface SigTrace {
  p: number;
  q: number;
  n: number;
  phi: number;
  e: number;
  d: number;
  message: string;
  digest: Digest;
  /** The reduced digest Alice signs, and her signature. */
  h: number;
  s: number;
  /** What reached Bob. */
  receivedMessage: string;
  receivedSignature: number;
  digest2: Digest;
  h2: number;
  /** The received signature raised to e. Bob accepts when it equals h2. */
  v: number;
  /** How many of the 32 digest bytes differ between the two messages. */
  changedBytes: number;
  verdict: Verdict;
  steps: SigStep[];
}

function checkMessage(text: string, name: string) {
  if (text.length === 0) throw new LabError(`${name} is empty. Type a short sentence, for example "Pay Bob 10 pounds".`);
  if (text.length > MAX_MESSAGE) throw new LabError(`${name} is too long. Keep it to ${MAX_MESSAGE} characters so the steps stay readable.`);
}

/** Signs a message without recording steps. */
export function sign(message: string, d: number, n: number): number {
  return powTrace(digestOf(message, n).reduced, d, n).result;
}

/** Checks a signature without recording steps. */
export function verify(message: string, signature: number, e: number, n: number): boolean {
  return powTrace(signature, e, n).result === digestOf(message, n).reduced;
}

/**
 * The whole story as steps: Alice's keys, the hash and fold, the signature,
 * what arrives at Bob (perhaps changed on the way), and Bob's check.
 * `received` left out means the message and signature arrive unchanged.
 */
export function runSignature(
  p: number,
  q: number,
  e: number,
  message: string,
  received?: { message?: string; signature?: number },
): SigTrace {
  const keys = rsaKeys(p, q, e);
  const { n, phi, d } = keys;
  if (n < 256) throw new LabError(`n = ${n} is too small to hold a byte of the digest. Choose primes whose product is at least 256.`);
  checkMessage(message, 'The message');

  const digest = digestOf(message, n);
  const h = digest.reduced;
  const signing = powTrace(h, d, n);
  const s = signing.result;

  const receivedMessage = received?.message ?? message;
  checkMessage(receivedMessage, 'The message that arrives');
  const receivedSignature = received?.signature ?? s;
  if (!Number.isInteger(receivedSignature) || receivedSignature < 0 || receivedSignature >= n) {
    throw new LabError(`The signature that arrives must be a whole number from 0 to ${n - 1}, because everything is modulo n = ${n}.`);
  }
  const digest2 = digestOf(receivedMessage, n);
  const h2 = digest2.reduced;
  const checking = powTrace(receivedSignature, e, n);
  const v = checking.result;
  const changedBytes = digest.bytes.reduce((count, byte, i) => count + (byte === digest2.bytes[i] ? 0 : 1), 0);

  const messageChanged = receivedMessage !== message;
  const signatureChanged = receivedSignature !== s;
  const verdict: Verdict =
    v === h2
      ? messageChanged
        ? signatureChanged
          ? 'resigned'
          : 'collision'
        : 'valid'
      : signatureChanged
        ? 'forged'
        : 'changed';

  const steps: SigStep[] = [];
  const known: SigValue[] = [];
  const push = (step: Omit<SigStep, 'known'>, adds?: SigValue) => {
    if (adds) known.push(adds);
    steps.push({ ...step, known: [...known] });
  };

  /* Alice's keys. */
  push(
    {
      phase: 'keys',
      line: 1,
      focus: 'n',
      note: `Alice makes an RSA key pair. n = ${p} × ${q} = ${n} and φ = ${p - 1} × ${q - 1} = ${phi}. She publishes n and e = ${e}.`,
    },
    'n',
  );
  push(
    {
      phase: 'keys',
      line: 2,
      focus: 'd',
      note: `Her private exponent d undoes e: d = ${e}⁻¹ mod ${phi} = ${d}, because ${e} × ${d} = ${e * d}, which is 1 more than a multiple of ${phi}. Only Alice knows d.`,
    },
    'd',
  );

  /** One step that hashes, then one step per chunk of the fold. */
  const addDigest = (side: 'sent' | 'received', text: string, dig: Digest, line: number) => {
    const isSent = side === 'sent';
    const who = isSent ? 'Alice' : 'Bob';
    const length = utf8(text).length;
    push(
      {
        phase: isSent ? 'sign' : 'verify',
        line,
        focus: isSent ? 'digest' : 'digest2',
        note: isSent
          ? `Alice does not sign the message itself but its fingerprint. SHA-256 turns the ${length} bytes of "${text}" into 32 bytes, starting ${dig.hex.slice(0, 8)}. Any change to the message gives a completely different digest.`
          : messageChanged
            ? `Bob hashes the message that arrived, "${text}". It is not what Alice signed, and ${changedBytes} of the 32 digest bytes differ from hers (marked in red).`
            : `Bob hashes the message that arrived, "${text}", exactly as Alice did. He gets the same 32 bytes, starting ${dig.hex.slice(0, 8)}.`,
      },
      isSent ? 'digest' : 'digest2',
    );
    for (let end = FOLD_CHUNK; end <= 32; end += FOLD_CHUNK) {
      const last = end === 32;
      const value = dig.folds[end - 1];
      const note =
        end === FOLD_CHUNK
          ? `The digest is a 256-bit number, far bigger than n = ${n}. ${who} folds it in a byte at a time, r ← (r × 256 + byte) mod ${n}, which keeps the same remainder. After the first ${end} bytes r = ${value}.`
          : last
            ? `After all 32 bytes r = ${value}. That is the digest's remainder after dividing by n, so ${isSent ? 'h' : "h'"} = ${value}.`
            : `Bytes ${end - FOLD_CHUNK + 1} to ${end} go in the same way. Now r = ${value}.`;
      push(
        { phase: isSent ? 'sign' : 'verify', line, focus: isSent ? 'h' : 'h2', fold: { side, bytes: end }, note },
        last ? (isSent ? 'h' : 'h2') : undefined,
      );
    }
  };

  /** One step per row of a square-and-multiply ladder. */
  const addPower = (phase: 'sign' | 'verify', line: number, focus: SigValue, name: string, trace: PowTrace, noteName: string) => {
    powNotes(trace, noteName).forEach((note, index) => {
      const last = index === trace.rows.length - 1;
      push({ phase, line, focus, note, pow: { name, trace, rows: index + 1 } }, last ? focus : undefined);
    });
  };

  /* Alice signs. */
  addDigest('sent', message, digest, 4);
  addPower('sign', 5, 's', `s = ${h}^${d} mod ${n}`, signing, 's');
  push(
    {
      phase: 'sign',
      line: 6,
      focus: 'sent',
      note:
        messageChanged || signatureChanged
          ? `Alice sends the message with s = ${s}. On the way, someone changes ${messageChanged && signatureChanged ? 'both the message and the signature' : messageChanged ? `the message to "${receivedMessage}"` : `the signature to ${receivedSignature}`}.`
          : `Alice sends the message together with s = ${s}. A signature is not secret: anyone can read both, and anyone can check them.`,
    },
    'sent',
  );

  /* Bob checks. */
  addDigest('received', receivedMessage, digest2, 8);
  addPower('verify', 9, 'v', `v = ${receivedSignature}^${e} mod ${n}`, checking, 'v');

  const verdictNote: Record<Verdict, string> = {
    valid: `v = ${v} and h' = ${h2} are equal, so the signature is valid. Raising to e undid Alice's d, so whoever made s knew d, and the message is exactly the one that was signed.`,
    changed: `v = ${v} but h' = ${h2}. They differ, so Bob rejects the message. The signature still unlocks Alice's digest, ${v}, but the message no longer hashes to it.`,
    forged: `v = ${v} but h' = ${h2}. They differ, so Bob rejects it. Without d nobody can make a number whose e-th power lands on the digest.`,
    resigned: `v = ${v} and h' = ${h2} are equal. The new signature fits the new message, which only someone holding d could arrange. To Bob it looks exactly as if Alice signed this message.`,
    collision: `v = ${v} and h' = ${h2} are equal, although the message changed. With n = ${n} there are only ${n} possible values of h, so two messages collide about once in ${n} tries. Real keys use a 2048-bit n and sign the whole digest, so this never happens in practice.`,
  };
  push({ phase: 'verify', line: 10, focus: 'verdict', note: verdictNote[verdict] }, 'verdict');

  return {
    p,
    q,
    n,
    phi,
    e,
    d,
    message,
    digest,
    h,
    s,
    receivedMessage,
    receivedSignature,
    digest2,
    h2,
    v,
    changedBytes,
    verdict,
    steps,
  };
}

/**
 * Changes one character of a message the way a tamperer might: the first
 * digit if there is one (10 becomes 90), otherwise the first letter.
 */
export function tamperMessage(message: string): string {
  const chars = [...message];
  const digit = chars.findIndex((c) => /[0-9]/.test(c));
  if (digit >= 0) {
    chars[digit] = String((Number(chars[digit]) + 8) % 10);
    return chars.join('');
  }
  const letter = chars.findIndex((c) => /[a-zA-Z]/.test(c));
  if (letter >= 0) {
    const c = chars[letter];
    chars[letter] = c === 'z' ? 'a' : c === 'Z' ? 'A' : String.fromCharCode(c.charCodeAt(0) + 1);
    return chars.join('');
  }
  return message.length > 0 ? `${message.slice(0, -1)}!` : 'x';
}

/** Changes the last digit of a signature, keeping it below n. */
export function tamperSignature(signature: number, n: number): number {
  const up = signature - (signature % 10) + ((signature % 10) + 1) % 10;
  if (up < n && up !== signature) return up;
  const down = signature - (signature % 10) + ((signature % 10) + 9) % 10;
  return down < n ? down : (signature + 1) % n;
}

/* ---------- forging without the hash ---------- */

export interface Forgery {
  /** The signature Eve made up. */
  s: number;
  /** s^e mod n: the number her signature is valid for. */
  m: number;
}

/**
 * Textbook RSA without a hash: Eve picks any s and computes m = s^e mod n
 * with the public key. Then s is a valid signature on the number m, and she
 * never needed d. She cannot choose m, but she has a valid pair.
 */
export function forgeWithoutHash(s: number, e: number, n: number): Forgery {
  if (!Number.isInteger(s) || s < 2 || s >= n) throw new LabError(`Eve's signature must be a whole number from 2 to ${n - 1}.`);
  return { s, m: powTrace(s, e, n).result };
}
