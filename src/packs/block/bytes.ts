// Small helpers for the AES-based pages: bytes as hex, text as bytes, and the
// checks that turn a visitor's typing into a key or a block (or a helpful
// message saying what to type instead).

import { utf8 } from '../../lib/hash';

export type Bytes = number[];

export const hex2 = (byte: number) => byte.toString(16).padStart(2, '0');
/** Bytes as hex. With a separator, for example ' ', the pairs are spaced out. */
export const hexOf = (bytes: Bytes, separator = '') => bytes.map(hex2).join(separator);
export const xorBytes = (a: Bytes, b: Bytes): Bytes => a.map((byte, i) => byte ^ b[i]);
export const bytesOfText = (text: string): Bytes => [...utf8(text)];

/** How a byte looks as a character: printable ASCII as itself, anything else as a dot. */
export const glyph = (byte: number) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : '·');

/** Reads bytes back as text, showing anything that is not printable ASCII as a dot. */
export const textOf = (bytes: Bytes) => bytes.map(glyph).join('');

export type Format = 'hex' | 'text';

export interface Parsed {
  bytes?: Bytes;
  error?: string;
  /** Set when text shorter than 16 bytes was filled up with zero bytes. */
  padded?: number;
}

/** Reads hex, allowing spaces between the pairs. */
export function parseHex(value: string, name: string, length?: number): Parsed {
  const clean = value.replace(/\s+/g, '').replace(/^0x/i, '');
  if (clean.length === 0) return { error: `Type the ${name} as hex digits (0 to 9 and a to f).` };
  if (/[^0-9a-f]/i.test(clean)) return { error: `The ${name} may only use the hex digits 0 to 9 and a to f.` };
  if (clean.length % 2 === 1) return { error: `The ${name} has an odd number of hex digits. Every byte is two digits.` };
  const bytes: Bytes = [];
  for (let i = 0; i < clean.length; i += 2) bytes.push(parseInt(clean.slice(i, i + 2), 16));
  if (length !== undefined && bytes.length !== length) {
    return { error: `The ${name} must be exactly ${length} bytes (${length * 2} hex digits). It has ${bytes.length}.` };
  }
  return { bytes };
}

/**
 * Reads a 16-byte AES key or block, typed as hex or as text. Text shorter
 * than 16 bytes is filled up with zero bytes; longer text is refused.
 */
export function parseBlock(value: string, format: Format, name: string): Parsed {
  if (format === 'hex') return parseHex(value, name, 16);
  if (value.length === 0) return { error: `Type the ${name}: up to 16 characters.` };
  const bytes = bytesOfText(value);
  if (bytes.length > 16) {
    return { error: `The ${name} is ${bytes.length} bytes long, but AES works on exactly 16 bytes. Shorten it to 16 characters.` };
  }
  const padded = 16 - bytes.length;
  return { bytes: [...bytes, ...Array<number>(padded).fill(0)], padded: padded || undefined };
}

/** Cuts bytes into blocks of 16. */
export const blocksOf = (bytes: Bytes): Bytes[] =>
  Array.from({ length: Math.ceil(bytes.length / 16) }, (_, i) => bytes.slice(16 * i, 16 * i + 16));
