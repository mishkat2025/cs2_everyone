// The one-time pad: every message bit is XORed with one pad bit. This file
// has the encryption, recorded bit by bit, and the attack that works when a
// pad is used twice.

import { asHex, bin8, bitsOf, codesOf, exampleBytes, glyph, hex2, parseHex, textProblem, xorBytes } from './bytes';

export const OTP_MAX = 10;

export interface OtpStep {
  /** bit: one bit was XORed. byte: a whole character is finished. done: the end. */
  kind: 'bit' | 'byte' | 'done';
  /** Which character of the message the step belongs to. */
  byte: number;
  /** Which bit of that character, 0 for the leftmost. For byte and done steps it is 7. */
  bit: number;
  /** How many whole bytes of ciphertext exist after this step. */
  bytesDone: number;
  line: number;
  note: string;
}

export interface OtpTrace {
  message: number[];
  /** The pad bytes that are used: one for each message byte. */
  pad: number[];
  cipher: number[];
  steps: OtpStep[];
}

export type OtpResult = { trace: OtpTrace; error?: undefined } | { trace?: undefined; error: string };

/** Encrypts `message` with the pad given as hex digits, recording every bit. */
export function runOtp(message: string, padHex: string): OtpResult {
  const problem = textProblem(message, 'a message', OTP_MAX);
  if (problem) return { error: problem };
  const parsed = parseHex(padHex, 'the pad');
  if (!parsed.bytes) return { error: parsed.error! };

  const m = codesOf(message);
  if (parsed.bytes.length < m.length) {
    return {
      error: `The pad has ${parsed.bytes.length} ${parsed.bytes.length === 1 ? 'byte' : 'bytes'} but the message has ${m.length}. A one-time pad must be at least as long as the message: add more hex digits or press "New random pad".`,
    };
  }
  const pad = parsed.bytes.slice(0, m.length);
  const cipher = xorBytes(m, pad);

  const steps: OtpStep[] = [];
  m.forEach((byte, i) => {
    const mBits = bitsOf(byte);
    const kBits = bitsOf(pad[i]);
    for (let b = 0; b < 8; b++) {
      const same = mBits[b] === kBits[b];
      steps.push({
        kind: 'bit',
        byte: i,
        bit: b,
        bytesDone: i,
        line: 2,
        note: `Bit ${b + 1} of "${glyph(byte)}": message bit ${mBits[b]} XOR pad bit ${kBits[b]} = ${mBits[b] ^ kBits[b]}. ${
          same ? 'The two bits are the same, so the result is 0.' : 'The two bits differ, so the result is 1.'
        }`,
      });
    }
    steps.push({
      kind: 'byte',
      byte: i,
      bit: 7,
      bytesDone: i + 1,
      line: 1,
      note: `"${glyph(byte)}" is finished: ${bin8(byte)} XOR ${bin8(pad[i])} = ${bin8(cipher[i])}, which is ${hex2(cipher[i])} in hex. ${
        i + 1 < m.length ? 'The next character uses the next pad byte.' : 'That was the last character.'
      }`,
    });
  });
  steps.push({
    kind: 'done',
    byte: m.length - 1,
    bit: 7,
    bytesDone: m.length,
    line: 3,
    note: `The ciphertext is ${asHex(cipher)}. XOR it with the same pad and every bit flips back, giving "${message}" again.`,
  });

  return { trace: { message: m, pad, cipher, steps } };
}

/** The pad that would turn `message` into exactly these ciphertext bytes. */
export const padFor = (message: string, cipher: number[]): number[] => xorBytes(codesOf(message), cipher);

/* ---------- Using a pad twice ---------- */

export const REUSE_MAX = 20;

/** One place the guessed word was tried, and what it would make the other message say there. */
export interface CribTry {
  at: number;
  /** The bytes the guess uncovers: guess XOR (c1 XOR c2). */
  bytes: number[];
  /**
   * True when every uncovered byte is a letter or a space. This is the
   * attacker's first filter: it could be text, but gibberish such as "pfpllk"
   * passes it too, so the attacker still has to judge it by eye.
   */
  readable: boolean;
  /**
   * Which message the uncovered bytes really are a piece of, if any. The
   * attacker cannot know this; the page shows it so the visitor can check a
   * candidate. 2 when the guess matched message 1 there, 1 when it matched message 2.
   */
  reveals?: 1 | 2;
}

export interface Reuse {
  m1: number[];
  m2: number[];
  pad1: number[];
  pad2: number[];
  c1: number[];
  c2: number[];
  /** c1 XOR c2. With one pad for both messages this equals m1 XOR m2. */
  mixed: number[];
  crib: number[];
  tries: CribTry[];
}

export type ReuseResult = { reuse: Reuse; error?: undefined } | { reuse?: undefined; error: string };

const isLetterOrSpace = (code: number) => code === 32 || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);

/**
 * Encrypts two messages and lets an attacker XOR the two ciphertexts.
 * With `fresh` off both messages use the same pad (the mistake). With it on
 * the second message gets its own pad (the rule being followed).
 */
export function padReuse(message1: string, message2: string, guess: string, fresh: boolean): ReuseResult {
  const problem =
    textProblem(message1, 'a first message', REUSE_MAX) ??
    textProblem(message2, 'a second message', REUSE_MAX) ??
    textProblem(guess, 'a guessed word', REUSE_MAX);
  if (problem) return { error: problem };

  // The attacker can only line up as many bytes as the shorter message has.
  const length = Math.min(message1.length, message2.length);
  if (guess.length > length) {
    return { error: `The guess has ${guess.length} characters but the shorter message has only ${length}. Guess a shorter word.` };
  }
  const m1 = codesOf(message1).slice(0, length);
  const m2 = codesOf(message2).slice(0, length);
  const pad1 = exampleBytes(length, 0x5eed1);
  const pad2 = fresh ? exampleBytes(length, 0xfe5c2) : pad1;
  const c1 = xorBytes(m1, pad1);
  const c2 = xorBytes(m2, pad2);
  const mixed = xorBytes(c1, c2);
  const crib = codesOf(guess);

  const tries: CribTry[] = [];
  const sameAs = (bytes: number[], message: number[], at: number) => bytes.every((byte, i) => byte === message[at + i]);
  for (let at = 0; at + crib.length <= length; at++) {
    const bytes = crib.map((code, i) => code ^ mixed[at + i]);
    // With a fresh pad the uncovered bytes are noise, so they match neither message.
    const reveals = sameAs(bytes, m2, at) ? 2 : sameAs(bytes, m1, at) ? 1 : undefined;
    tries.push({ at, bytes, readable: bytes.every(isLetterOrSpace), reveals });
  }
  return { reuse: { m1, m2, pad1, pad2, c1, c2, mixed, crib, tries } };
}
