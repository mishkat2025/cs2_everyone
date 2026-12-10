// SHA-256 opened up one level, for the pages that need more than "bytes in,
// hash out": the padding on its own, the function that mixes one 64-byte block
// into the eight state words, and a way to carry on from a state part-way
// through. The length extension attack is built from exactly these pieces.
//
// The constants come from the SHA-256 page (labs/sha256.ts), which is checked
// against the official test vectors.

import { INITIAL_HASH, ROUND_CONSTANTS } from '../../labs/sha256';

const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;

/** The eight words every SHA-256 run starts from. */
export const START_STATE: readonly number[] = INITIAL_HASH;

/** Mixes one 64-byte block into the state and returns the new state. The 64 rounds of SHA-256. */
export function compress(state: readonly number[], block: Uint8Array): number[] {
  const view = new DataView(block.buffer, block.byteOffset, 64);
  const w: number[] = [];
  for (let t = 0; t < 16; t++) w.push(view.getUint32(4 * t));
  for (let t = 16; t < 64; t++) {
    const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
    const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
    w.push((w[t - 16] + s0 + w[t - 7] + s1) >>> 0);
  }
  let [a, b, c, d, e, f, g, h] = state;
  for (let t = 0; t < 64; t++) {
    const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + ROUND_CONSTANTS[t] + w[t]) >>> 0;
    const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
    [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) >>> 0, c, b, a, (t1 + t2) >>> 0];
  }
  return [a, b, c, d, e, f, g, h].map((value, i) => (state[i] + value) >>> 0);
}

/**
 * The bytes SHA-256 adds after an input of `length` bytes: one byte 80, as
 * many zero bytes as it takes to end 8 short of a full block, then the length
 * in bits as an 8-byte number. They depend on the length and nothing else.
 */
export function padding(length: number): Uint8Array {
  const total = Math.ceil((length + 9) / 64) * 64;
  const pad = new Uint8Array(total - length);
  pad[0] = 0x80;
  const view = new DataView(pad.buffer);
  view.setUint32(pad.length - 8, Math.floor((length * 8) / 2 ** 32));
  view.setUint32(pad.length - 4, (length * 8) >>> 0);
  return pad;
}

/**
 * Mixes whole blocks into a state, one after the other. Returns the state
 * after each block, so the last entry is the result. `data` must be a
 * multiple of 64 bytes long.
 */
export function absorb(state: readonly number[], data: Uint8Array): number[][] {
  const states: number[][] = [];
  let current = [...state];
  for (let offset = 0; offset + 64 <= data.length; offset += 64) {
    current = compress(current, data.subarray(offset, offset + 64));
    states.push(current);
  }
  return states;
}

/** Eight state words written out as 32 bytes. This is all "the hash" is. */
export function wordsToBytes(words: readonly number[]): Uint8Array {
  const out = new Uint8Array(words.length * 4);
  const view = new DataView(out.buffer);
  words.forEach((word, i) => view.setUint32(4 * i, word));
  return out;
}

/** The other way round: 32 bytes of hash read back as eight state words. */
export function bytesToWords(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const words: number[] = [];
  for (let i = 0; i + 4 <= bytes.length; i += 4) words.push(view.getUint32(i));
  return words;
}

/** A word as eight hex digits. */
export const wordHex = (word: number) => word.toString(16).padStart(8, '0');

/** A byte as two hex digits. */
export const byteHex = (byte: number) => byte.toString(16).padStart(2, '0');

/** How many bytes, with the right word: "1 byte", "12 bytes". */
export const bytesWord = (count: number) => `${count} ${count === 1 ? 'byte' : 'bytes'}`;
