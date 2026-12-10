// Base64: three bytes become four characters. Both directions return a
// trace, one small step at a time, for the page to draw. No React here.

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The most the page will step through, so the picture always fits. */
export const MAX_BYTES = 18;
export const MAX_CHARS = 24;

/** One group: up to three bytes on one side, four characters on the other. */
export interface B64Group {
  /** The real bytes: three, or one or two in a short last group. */
  bytes: number[];
  /** The four characters, with = for the ones that carry no bits. */
  chars: string[];
  /** All 24 bits of the row. The ones after `usedBits` are filler. */
  bits: number[];
  /** How many bits come from real bytes: 8, 16 or 24. */
  dataBits: number;
  /** How many bits the characters carry: 12, 18 or 24. */
  usedBits: number;
}

export type B64StepKind = 'take' | 'fill' | 'lookup' | 'equals' | 'value' | 'drop' | 'byte' | 'done';

export interface B64Step {
  kind: B64StepKind;
  /** Which group the picture shows. */
  group: number;
  /** Which 6-bit group (lookup, value) or which byte (byte) is being worked on. */
  slot: number;
  /** How many pieces of output exist once this step is done: characters when encoding, bytes when decoding. */
  produced: number;
  /** Pseudocode line, or -1. */
  line: number;
  note: string;
}

export interface B64Trace {
  mode: 'encode' | 'decode';
  bytes: number[];
  /** The Base64 text. */
  text: string;
  groups: B64Group[];
  steps: B64Step[];
}

export type B64Result = { ok: true; trace: B64Trace } | { ok: false; error: string };

const bitsOf = (value: number, width: number) => value.toString(2).padStart(width, '0');

/** A byte as a reader would name it: the character if it is printable, else its hex value. */
export function byteName(byte: number): string {
  return byte >= 33 && byte <= 126 ? `"${String.fromCharCode(byte)}"` : byte === 32 ? 'a space' : `0x${bitsOfHex(byte)}`;
}
const bitsOfHex = (byte: number) => byte.toString(16).padStart(2, '0').toUpperCase();

const list = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** Builds the group for up to three bytes. */
function groupOf(bytes: number[]): B64Group {
  const row = bytes.map((byte) => bitsOf(byte, 8)).join('').padEnd(24, '0');
  const bits = [...row].map(Number);
  const chars = [0, 1, 2, 3].map((k) => (k <= bytes.length ? ALPHABET[parseInt(row.slice(6 * k, 6 * k + 6), 2)] : '='));
  return { bytes, chars, bits, dataBits: 8 * bytes.length, usedBits: 6 * (bytes.length + 1) };
}

/** Plain Base64 of some bytes, with no trace. */
export function encodeBytes(bytes: number[] | Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) out += groupOf([...bytes.slice(i, i + 3)]).chars.join('');
  return out;
}

/** Encodes text (as UTF-8) and records every step. */
export function encodeTrace(input: string): B64Result {
  if (input.length === 0) return { ok: false, error: 'Type some text to encode, for example Man.' };
  const bytes = [...new TextEncoder().encode(input)];
  if (bytes.length > MAX_BYTES) {
    return {
      ok: false,
      error: `That is ${bytes.length} bytes. The picture has room for ${MAX_BYTES}, so shorten the text. Letters with accents and symbols such as € take two or three bytes each.`,
    };
  }

  const groups: B64Group[] = [];
  const steps: B64Step[] = [];
  let produced = 0;

  for (let i = 0; i < bytes.length; i += 3) {
    const group = groupOf(bytes.slice(i, i + 3));
    const g = groups.push(group) - 1;
    const row = group.bits.join('');
    const have = group.bytes.length;
    const names = list(group.bytes.map(byteName));
    const numbers = group.bytes.join(', ');
    const asBits = group.bytes.map((byte) => bitsOf(byte, 8)).join(' ');

    if (have === 3) {
      steps.push({
        kind: 'take',
        group: g,
        slot: 0,
        produced,
        line: 0,
        note: `Take the next three bytes: ${names} (${numbers}). Written as bits they are ${asBits}, one row of 24 bits.`,
      });
    } else {
      steps.push({
        kind: 'take',
        group: g,
        slot: 0,
        produced,
        line: 0,
        note: `Only ${have === 1 ? 'one byte is' : 'two bytes are'} left: ${names} (${numbers}), which is ${asBits}. That is ${8 * have} bits, and ${8 * have} does not divide by 6.`,
      });
      const filler = group.usedBits - group.dataBits;
      steps.push({
        kind: 'fill',
        group: g,
        slot: 0,
        produced,
        line: 1,
        note: `Add ${filler} zero bits to the end so the ${8 * have} bits fill ${have + 1} whole groups of six.`,
      });
    }

    for (let k = 0; k <= have; k++) {
      const six = row.slice(6 * k, 6 * k + 6);
      const value = parseInt(six, 2);
      produced++;
      steps.push({
        kind: 'lookup',
        group: g,
        slot: k,
        produced,
        line: 2,
        note: `Bits ${6 * k + 1} to ${6 * k + 6} are ${six}, which is the number ${value}. Character number ${value} in the alphabet is "${ALPHABET[value]}".`,
      });
    }

    if (have < 3) {
      const missing = 3 - have;
      produced += missing;
      steps.push({
        kind: 'equals',
        group: g,
        slot: have + 1,
        produced,
        line: 3,
        note: `Every group must be four characters long, so write ${'='.repeat(missing)} to fill it. The decoder reads that as "${missing === 1 ? 'one byte is' : 'two bytes are'} missing from this group".`,
      });
    }
  }

  const text = groups.map((group) => group.chars.join('')).join('');
  steps.push({
    kind: 'done',
    group: groups.length - 1,
    slot: 4,
    produced,
    line: -1,
    note: `Done: ${bytes.length} ${bytes.length === 1 ? 'byte' : 'bytes'} became ${text.length} characters, ${text}. No key was used, so anyone with the same table can turn it straight back.`,
  });

  return { ok: true, trace: { mode: 'encode', bytes, text, groups, steps } };
}

/** Checks that some text is well-formed Base64. Returns the cleaned text or what is wrong with it. */
function checkBase64(input: string): { text: string } | { error: string } {
  const text = input.replace(/\s+/g, '');
  if (text.length === 0) return { error: 'Type some Base64 to decode, for example TWFu.' };
  for (const ch of text) {
    if (ch === '-' || ch === '_') {
      return { error: `"${ch}" belongs to the web-safe alphabet. Replace every - with + and every _ with / to decode it here.` };
    }
    if (ch !== '=' && !ALPHABET.includes(ch)) {
      return { error: `"${ch}" is not a Base64 character. Use only A to Z, a to z, 0 to 9, + and /, with = at the end.` };
    }
  }
  const firstPad = text.indexOf('=');
  const body = firstPad < 0 ? text : text.slice(0, firstPad);
  const pad = text.length - body.length;
  if (firstPad >= 0 && /[^=]/.test(text.slice(firstPad))) return { error: 'The = sign may only appear at the very end.' };
  if (pad > 2) return { error: 'There can be at most two = signs at the end.' };
  if (text.length % 4 !== 0) {
    return {
      error: `Base64 comes in groups of four characters, and this has ${text.length}. A character is missing, or the = signs at the end were cut off.`,
    };
  }
  if (text.length > MAX_CHARS) {
    return { error: `That is ${text.length} characters. The picture has room for ${MAX_CHARS}, so shorten it.` };
  }
  return { text };
}

/** Decodes Base64 and records every step. */
export function decodeTrace(input: string): B64Result {
  const checked = checkBase64(input);
  if ('error' in checked) return { ok: false, error: checked.error };
  const { text } = checked;

  const groups: B64Group[] = [];
  const steps: B64Step[] = [];
  const bytes: number[] = [];

  for (let i = 0; i < text.length; i += 4) {
    const chars = [...text.slice(i, i + 4)];
    const real = chars.filter((ch) => ch !== '=');
    const count = real.length - 1; // bytes this group gives: 3, 2 or 1
    const row = real.map((ch) => bitsOf(ALPHABET.indexOf(ch), 6)).join('').padEnd(24, '0');
    const group: B64Group = {
      bytes: Array.from({ length: count }, (_, j) => parseInt(row.slice(8 * j, 8 * j + 8), 2)),
      chars,
      bits: [...row].map(Number),
      dataBits: 8 * count,
      usedBits: 6 * real.length,
    };
    const g = groups.push(group) - 1;

    steps.push({
      kind: 'take',
      group: g,
      slot: 0,
      produced: bytes.length,
      line: 0,
      note:
        real.length === 4
          ? `Take the next four characters: ${chars.join(' ')}. Each one stands for 6 bits.`
          : `Take the last four characters: ${chars.join(' ')}. The ${real.length === 3 ? '= sign carries' : 'two = signs carry'} no bits, so only ${real.length} characters count.`,
    });

    real.forEach((ch, k) => {
      const value = ALPHABET.indexOf(ch);
      steps.push({
        kind: 'value',
        group: g,
        slot: k,
        produced: bytes.length,
        line: 1,
        note: `"${ch}" is character number ${value} in the alphabet. Written as 6 bits, ${value} is ${bitsOf(value, 6)}.`,
      });
    });

    if (real.length < 4) {
      const extra = group.usedBits - group.dataBits;
      const dropped = row.slice(group.dataBits, group.usedBits);
      steps.push({
        kind: 'drop',
        group: g,
        slot: 0,
        produced: bytes.length,
        line: 2,
        note:
          `${real.length} characters give ${group.usedBits} bits, but only ${group.dataBits} of them make whole bytes. Throw away the last ${extra} bits (${dropped}): they were filler.` +
          // RFC 4648, section 3.5: an encoder always writes zeros here.
          (dropped.includes('1') ? ' An encoder always writes zeros there, so a strict decoder would refuse this text.' : ''),
      });
    }

    group.bytes.forEach((byte, j) => {
      bytes.push(byte);
      steps.push({
        kind: 'byte',
        group: g,
        slot: j,
        produced: bytes.length,
        line: 3,
        note: `Bits ${8 * j + 1} to ${8 * j + 8} are ${bitsOf(byte, 8)}, which is the byte ${byte}: ${byteName(byte)}.`,
      });
    });
  }

  const asText = bytesToText(bytes);
  steps.push({
    kind: 'done',
    group: groups.length - 1,
    slot: 4,
    produced: bytes.length,
    line: -1,
    note:
      asText === undefined
        ? `Done: ${text.length} characters became ${bytes.length} ${bytes.length === 1 ? 'byte' : 'bytes'}. They are not readable text, so they are shown as numbers.`
        : `Done: ${text.length} characters became ${bytes.length} ${bytes.length === 1 ? 'byte' : 'bytes'}, which read "${asText}". No key or password was needed.`,
  });

  return { ok: true, trace: { mode: 'decode', bytes, text, groups, steps } };
}

/** The bytes as text if they are valid, printable UTF-8. Otherwise undefined. */
export function bytesToText(bytes: number[]): string | undefined {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    // Control characters would not show, so such bytes are better shown as numbers.
    return /[\u0000-\u001f\u007f]/.test(text) ? undefined : text;
  } catch {
    return undefined;
  }
}
