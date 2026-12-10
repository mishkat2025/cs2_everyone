// Small helpers shared by the stream cipher pages: turning text into bytes,
// bytes into bits and hex, and checking what the visitor typed.

/** Two hex digits for one byte: 10 -> "0a". */
export const hex2 = (byte: number) => byte.toString(16).padStart(2, '0');

/** Eight hex digits for one 32-bit word. */
export const hex8 = (word: number) => (word >>> 0).toString(16).padStart(8, '0');

/** The eight bits of a byte, leftmost (most significant) first. */
export const bitsOf = (byte: number): number[] => Array.from({ length: 8 }, (_, i) => (byte >> (7 - i)) & 1);

/** A byte written as eight binary digits. */
export const bin8 = (byte: number) => byte.toString(2).padStart(8, '0');

/** The character codes of a piece of plain ASCII text. */
export const codesOf = (text: string): number[] => [...text].map((ch) => ch.charCodeAt(0));

/** True for the characters a keyboard prints: space to tilde. */
export const isPrintable = (code: number) => code >= 32 && code <= 126;

/** A byte as something that can be shown in a box: the character, a mark for a space, or a dot. */
export function glyph(code: number): string {
  if (code === 32) return '␣';
  return isPrintable(code) ? String.fromCharCode(code) : '·';
}

/** Bytes as text, with a dot for anything that does not print. */
export const asText = (bytes: number[]) => bytes.map((byte) => (isPrintable(byte) ? String.fromCharCode(byte) : '·')).join('');

/** Bytes as spaced hex: "bb f3 16". */
export const asHex = (bytes: number[]) => bytes.map(hex2).join(' ');

export const xorBytes = (a: number[], b: number[]): number[] =>
  Array.from({ length: Math.min(a.length, b.length) }, (_, i) => a[i] ^ b[i]);

/**
 * Checks a short piece of text: not empty, not too long, and only characters
 * that fit in one byte each. Returns what is wrong, or undefined if it is fine.
 */
export function textProblem(text: string, name: string, max: number): string | undefined {
  if (text.length === 0) return `Type ${name}: 1 to ${max} characters.`;
  if (text.length > max) return `Keep ${name} to ${max} characters or fewer so the picture fits. It has ${text.length}.`;
  const bad = [...text].find((ch) => ch.length > 1 || !isPrintable(ch.charCodeAt(0)));
  if (bad !== undefined) return `"${bad}" is not a plain keyboard character. Use letters, digits, spaces and punctuation only.`;
  return undefined;
}

/** Reads hex digits (spaces allowed) into bytes, or says what is wrong with them. */
export function parseHex(text: string, name: string): { bytes?: number[]; error?: string } {
  const clean = text.replace(/\s+/g, '');
  if (clean.length === 0) return { error: `Type ${name} as hex digits, two for each byte, for example "a7 3c".` };
  const bad = clean.match(/[^0-9a-fA-F]/);
  if (bad) return { error: `"${bad[0]}" is not a hex digit. ${name[0].toUpperCase()}${name.slice(1)} may use 0 to 9 and a to f only.` };
  if (clean.length % 2 === 1) return { error: `${name[0].toUpperCase()}${name.slice(1)} has an odd number of hex digits. Each byte needs two.` };
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 2) bytes.push(parseInt(clean.slice(i, i + 2), 16));
  return { bytes };
}

/**
 * A small repeatable source of made-up bytes (xorshift). The pages use it for
 * example pads and keys so that every visit shows the same picture. It is not
 * a secure random generator.
 */
export function exampleBytes(count: number, seed: number): number[] {
  let x = seed >>> 0 || 1;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    out.push((x >>> 8) & 0xff);
  }
  return out;
}

/** Fresh random bytes for the "new random pad" buttons. Only called from a click, never while drawing. */
export function randomBytes(count: number): number[] {
  const out = new Uint8Array(count);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(out);
  else for (let i = 0; i < count; i++) out[i] = Math.floor(Math.random() * 256);
  return [...out];
}
