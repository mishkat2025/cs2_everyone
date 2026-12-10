// RC4: an array S holding every value 0 to N-1 once, shuffled by the key
// (the key-scheduling pass) and then shuffled a little more for every byte of
// keystream (the generator). Real RC4 has N = 256. The page also offers N = 8
// and N = 16, the same algorithm on 3-bit and 4-bit values, so every box fits.
//
// This file records every swap, and runs the experiment that shows RC4's
// best-known flaw: its second output byte is 0 twice as often as it should be.

import { asHex, codesOf, exampleBytes, glyph, hex2, textProblem } from './bytes';

export type Rc4Size = 8 | 16 | 256;

export const RC4_SIZES: Rc4Size[] = [8, 16, 256];

/** Longest key and message for the small sizes (numbers) and the real size (characters). */
export const RC4_SMALL_KEY_MAX = 8;
export const RC4_SMALL_MESSAGE_MAX = 12;
export const RC4_KEY_MAX = 16;
export const RC4_MESSAGE_MAX = 16;

export interface Rc4Step {
  /**
   * ksa: one pass of the key schedule. reset: the schedule is over.
   * move: the generator moves i and j and swaps. output: it picks a keystream value. done: the end.
   */
  phase: 'ksa' | 'reset' | 'move' | 'output' | 'done';
  /** The pointers after the step. */
  i: number;
  j: number;
  /** The whole array after the step. */
  s: number[];
  /** The two places swapped in this step, if any. */
  swap?: [number, number];
  /** Key schedule: which key value was added in. */
  keyAt?: number;
  /** Output: the place (S[i] + S[j]) mod N whose value becomes the keystream. */
  t?: number;
  /** How many keystream values exist after this step. */
  outputs: number;
  line: number;
  note: string;
}

export interface Rc4Trace {
  size: Rc4Size;
  /** True for the real size, where the key and the message are text. */
  text: boolean;
  key: number[];
  message: number[];
  keystream: number[];
  cipher: number[];
  /** The array once the key schedule is over. */
  scheduled: number[];
  steps: Rc4Step[];
}

export type Rc4Result = { trace: Rc4Trace; error?: undefined } | { trace?: undefined; error: string };

/** Reads numbers 0 to size-1 separated by spaces or commas, or says what is wrong. */
export function parseValues(text: string, name: string, size: number, max: number): { values?: number[]; error?: string } {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { error: `Type ${name} as numbers from 0 to ${size - 1}, separated by spaces, for example "1 2 3 6".` };
  if (parts.length > max) return { error: `Keep ${name} to ${max} numbers or fewer so the picture fits. It has ${parts.length}.` };
  const values: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return { error: `"${part}" is not a whole number. ${name[0].toUpperCase()}${name.slice(1)} uses numbers from 0 to ${size - 1}.` };
    const value = Number(part);
    if (value >= size) return { error: `${value} is too big. With ${size} entries every value is between 0 and ${size - 1}.` };
    values.push(value);
  }
  return { values };
}

/** A value as the page writes it: a character and its hex for text, a plain number otherwise. */
const describe = (value: number, text: boolean) => (text ? `${value} ("${glyph(value)}")` : String(value));

/**
 * Runs RC4 with an array of `size` entries. For the small sizes the key and
 * the message are numbers from 0 to size-1. For 256 they are text.
 */
export function runRc4(size: Rc4Size, keyText: string, messageText: string): Rc4Result {
  const text = size === 256;
  let key: number[];
  let message: number[];
  if (text) {
    const problem = textProblem(keyText, 'a key', RC4_KEY_MAX) ?? textProblem(messageText, 'a message', RC4_MESSAGE_MAX);
    if (problem) return { error: problem };
    key = codesOf(keyText);
    message = codesOf(messageText);
  } else {
    const k = parseValues(keyText, 'the key', size, RC4_SMALL_KEY_MAX);
    if (!k.values) return { error: k.error! };
    const m = parseValues(messageText, 'the message', size, RC4_SMALL_MESSAGE_MAX);
    if (!m.values) return { error: m.error! };
    key = k.values;
    message = m.values;
  }

  const n = size;
  const L = key.length;
  const s = Array.from({ length: n }, (_, v) => v);
  const steps: Rc4Step[] = [];

  // The key schedule: one pass over S, mixing in the key values in turn.
  let j = 0;
  for (let i = 0; i < n; i++) {
    const before = j;
    const si = s[i];
    const k = key[i % L];
    j = (j + si + k) % n;
    [s[i], s[j]] = [s[j], s[i]];
    const swapText =
      i === j
        ? `i and j are the same place, so the swap changes nothing.`
        : `Swap S[${i}] and S[${j}]: S[${i}] is now ${s[i]} and S[${j}] is now ${s[j]}.`;
    steps.push({
      phase: 'ksa',
      i,
      j,
      s: [...s],
      swap: [i, j],
      keyAt: i % L,
      outputs: 0,
      line: 3,
      note: `Key schedule, i = ${i}. j = (j + S[i] + key[${i % L}]) mod ${n} = (${before} + ${si} + ${describe(k, text)}) mod ${n} = ${j}. ${swapText}`,
    });
  }
  const scheduled = [...s];
  steps.push({
    phase: 'reset',
    i: 0,
    j: 0,
    s: [...s],
    outputs: 0,
    line: 4,
    note: `The key schedule is over after ${n} swaps. S still holds every value from 0 to ${n - 1} exactly once, now in an order that depends on the key. i and j go back to 0 and the generator starts.`,
  });

  // The generator: for every message value, move i and j, swap, then read one keystream value.
  let i = 0;
  j = 0;
  const keystream: number[] = [];
  const cipher: number[] = [];
  message.forEach((m, at) => {
    const iBefore = i;
    const jBefore = j;
    i = (i + 1) % n;
    const si = s[i];
    j = (j + si) % n;
    [s[i], s[j]] = [s[j], s[i]];
    steps.push({
      phase: 'move',
      i,
      j,
      s: [...s],
      swap: [i, j],
      outputs: at,
      line: 6,
      note: `Value ${at + 1} of the keystream. i = (${iBefore} + 1) mod ${n} = ${i}. j = (${jBefore} + S[${i}]) mod ${n} = (${jBefore} + ${si}) mod ${n} = ${j}. ${
        i === j ? 'i and j are the same place, so the swap changes nothing.' : `Swap S[${i}] and S[${j}], so S keeps changing as it is used.`
      }`,
    });
    const t = (s[i] + s[j]) % n;
    const k = s[t];
    const c = m ^ k;
    keystream.push(k);
    cipher.push(c);
    const xor = text
      ? `"${glyph(m)}" is ${hex2(m)} in hex, and ${hex2(m)} XOR ${hex2(k)} = ${hex2(c)}.`
      : `Message value ${m} XOR ${k} = ${c}.`;
    steps.push({
      phase: 'output',
      i,
      j,
      s: [...s],
      t,
      outputs: at + 1,
      line: 7,
      note: `t = (S[${i}] + S[${j}]) mod ${n} = (${s[i]} + ${s[j]}) mod ${n} = ${t}. The keystream value is S[${t}] = ${k}${text ? `, which is ${hex2(k)} in hex` : ''}. ${xor}`,
    });
  });

  steps.push({
    phase: 'done',
    i,
    j,
    s: [...s],
    outputs: message.length,
    line: 5,
    note: `The ciphertext is ${text ? asHex(cipher) : cipher.join(' ')}. The receiver runs exactly the same steps with the same key, gets the same keystream and XORs it away.`,
  });

  return { trace: { size, text, key, message, keystream, cipher, scheduled, steps } };
}

/** The first `count` keystream bytes of real RC4, without recording anything. Used by the bias experiment. */
export function rc4Keystream(key: number[], count: number): number[] {
  const s = new Uint8Array(256);
  for (let v = 0; v < 256; v++) s[v] = v;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
  }
  let i = 0;
  j = 0;
  const out: number[] = [];
  for (let n = 0; n < count; n++) {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
    out.push(s[(s[i] + s[j]) & 255]);
  }
  return out;
}

export interface Bias {
  keys: number;
  /** For each keystream position 1 to `positions`: how many keys gave a 0 there. */
  zeros: number[];
  /** How many zeros pure chance would give at each position: keys / 256. */
  expected: number;
}

/**
 * Encrypts with `keys` different made-up 32-byte keys and counts, for each of
 * the first `positions` keystream bytes, how often it came out as 0.
 * A fair stream would give about keys / 256 everywhere. Mantin and Shamir
 * showed in 2001 that RC4's second byte is 0 about twice that often.
 */
export function zeroBias(keys: number, positions: number, source: (key: number[], count: number) => number[] = rc4Keystream): Bias {
  const zeros = Array<number>(positions).fill(0);
  for (let k = 0; k < keys; k++) {
    const key = exampleBytes(32, 0x9e3779b9 ^ (k * 2654435761));
    source(key, positions).forEach((byte, at) => {
      if (byte === 0) zeros[at]++;
    });
  }
  return { keys, zeros, expected: keys / 256 };
}
