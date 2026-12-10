// Toy building blocks shared by the four secure-channel pages: a small hash,
// a textbook RSA signature over it, and a keystream cipher.
//
// None of this is secure. The numbers are kept small on purpose so that every
// value fits in a box on the page and can be checked by hand. The real
// counterparts are SHA-256, RSA or ECDSA with 2048-bit keys, and AES-GCM.

import { modPow } from '../../labs/numberTheory';

/** The largest hash value plus one when no modulus is given: a prime just below 2^16. */
export const HASH_MODULUS = 65521;

/**
 * A toy hash: start at 7, and for every character multiply by 31, add the
 * character code and keep the remainder. Changing any character changes the
 * result (almost always), which is all the pages need from it.
 */
export function toyHash(text: string, modulus = HASH_MODULUS): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % modulus;
  return h;
}

/** A textbook RSA signature: hash the text, then raise the hash to the private exponent d. */
export const sign = (text: string, d: number, n: number) => modPow(toyHash(text, n), d, n);

export interface SignatureCheck {
  /** The hash of the text as the checker computes it. */
  hash: number;
  /** The signature raised to the public exponent: what the signer says the hash was. */
  opened: number;
  ok: boolean;
}

/** Checks a signature with the public key (e, n): sig^e mod n must equal the hash of the text. */
export function checkSignature(text: string, signature: number, e: number, n: number): SignatureCheck {
  const hash = toyHash(text, n);
  const opened = modPow(signature, e, n);
  return { hash, opened, ok: hash === opened };
}

/**
 * The keystream of the toy cipher: a small generator (multiply by 75, add 74,
 * mod 65537) started from the key, giving one byte per step. `counter` makes
 * every record under the same key use a different stream.
 */
export function keystream(key: number, length: number, counter = 0): number[] {
  // Starting below 65536 keeps the generator away from its one stuck value (65536 maps to itself).
  let state = (key + 7919 * counter) % 65536;
  const out: number[] = [];
  for (let i = 0; i < length; i++) {
    state = (state * 75 + 74) % 65537;
    out.push(state % 256);
  }
  return out;
}

/** Encrypts or decrypts: XOR every byte with the keystream. Doing it twice gives the bytes back. */
export function xorCipher(bytes: number[], key: number, counter = 0): number[] {
  const stream = keystream(key, bytes.length, counter);
  return bytes.map((byte, i) => byte ^ stream[i]);
}

export const textBytes = (text: string) => [...text].map((ch) => ch.charCodeAt(0));

/** Bytes back to text. Anything that is not a printable character is shown as a dot. */
export const bytesText = (bytes: number[]) => bytes.map((byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : '.')).join('');

export const hex2 = (byte: number) => byte.toString(16).padStart(2, '0');

/** True when the text is plain keyboard characters only, so one character is one byte. */
export const isPrintable = (text: string) => /^[\x20-\x7e]*$/.test(text);

/** What the visitor may type as a message on these pages. Returns an error sentence, or null when it is fine. */
export function messageProblem(text: string, name: string, max: number): string | null {
  if (text.length === 0) return `${name} is empty. Type a few words, for example "hello bob".`;
  if (text.length > max) return `${name} is ${text.length} characters long. Keep it to ${max} or fewer so every byte fits in the picture.`;
  if (!isPrintable(text)) return `${name} may only use plain keyboard characters (letters, digits, spaces and punctuation).`;
  return null;
}
