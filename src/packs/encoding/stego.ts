// Steganography: hiding a short message in the lowest bit of an image's
// colour values. The pictures are made here in code, so nothing is loaded.
// No React here.

/** The pictures are SIZE by SIZE pixels. Each pixel has three colour values: red, green, blue. */
export const SIZE = 16;
export const VALUES = SIZE * SIZE * 3;
/** The longest message the page will step through. */
export const MAX_MESSAGE = 10;

export type PictureId = 'sunset' | 'noisy' | 'checker';

export const PICTURES: { id: PictureId; label: string }[] = [
  { id: 'sunset', label: 'Sunset, flat colours' },
  { id: 'noisy', label: 'Sunset with camera noise' },
  { id: 'checker', label: 'Checkerboard' },
];

export const CHANNELS = ['red', 'green', 'blue'] as const;

type Rgb = [number, number, number];

// The sky, two rows to a band, from the top of the picture down.
const SKY: Rgb[] = [
  [40, 44, 92],
  [85, 56, 121],
  [160, 73, 110],
  [233, 110, 85],
  [250, 165, 80],
];
const SUN: Rgb = [255, 226, 131];
const SEA: Rgb = [30, 85, 134];
const FAR_HILL: Rgb = [41, 96, 78];
const NEAR_HILL: Rgb = [24, 61, 52];

function sunsetPixel(x: number, y: number): Rgb {
  // Two rows of hills in front, the nearer one lower and darker.
  const near = 13 - Math.round(1.6 * Math.sin((x + 1) * 0.55));
  const far = 11 - Math.round(1.4 * Math.sin((x + 9) * 0.45));
  if (y >= near) return NEAR_HILL;
  if (y >= far) return FAR_HILL;
  if (y >= 10) return SEA;
  const dx = x - 10.5;
  const dy = y - 6.5;
  if (dx * dx + dy * dy <= 6.6) return SUN;
  return SKY[Math.floor(y / 2)];
}

/** A small repeatable random number maker, so the noisy picture is the same every time. */
function randomMaker(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The colour values of a picture: red, green, blue for each pixel, row by row. */
export function makePicture(id: PictureId): number[] {
  const values: number[] = [];
  const random = randomMaker(2024);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let pixel: Rgb;
      if (id === 'checker') {
        pixel = (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0 ? [108, 92, 231] : [236, 236, 244];
      } else {
        pixel = sunsetPixel(x, y);
      }
      for (const value of pixel) {
        // Camera noise: every value is off by a few steps, as in a real photograph.
        const noise = id === 'noisy' ? Math.floor(random() * 9) - 4 : 0;
        values.push(Math.max(0, Math.min(255, value + noise)));
      }
    }
  }
  return values;
}

export type StegoStepKind = 'prepare' | 'write' | 'written' | 'length' | 'read' | 'done';

export interface StegoStep {
  kind: StegoStepKind;
  /** How many message bits sit in the picture once this step is done. */
  written: number;
  /** How many bytes have been read back once this step is done, the length byte included. */
  read: number;
  /** The colour value being written (write), or the first of the eight being read (length, read). -1 for the other steps. */
  at: number;
  /** Pseudocode line, or -1. */
  line: number;
  note: string;
}

export interface StegoTrace {
  message: string;
  /** What is hidden: one byte holding the length, then the message bytes. */
  bytes: number[];
  /** The same as bits, most significant bit of each byte first. */
  bits: number[];
  cover: number[];
  /** The picture with the message inside. */
  stego: number[];
  /** How many colour values ended up different. */
  changed: number;
  /** What the reader gets back. */
  recovered: string;
  steps: StegoStep[];
}

export type StegoResult = { ok: true; trace: StegoTrace } | { ok: false; error: string };

const bits8 = (value: number) => value.toString(2).padStart(8, '0');

/** Where colour value number `index` lives: "row 1, column 3" and which colour. */
export function placeOf(index: number) {
  const pixel = Math.floor(index / 3);
  return { pixel, row: Math.floor(pixel / SIZE) + 1, column: (pixel % SIZE) + 1, channel: CHANNELS[index % 3] };
}

const letterName = (byte: number) => (byte === 32 ? 'a space' : `"${String.fromCharCode(byte)}"`);

/** Writes the bytes into the lowest bits of a copy of the values. */
export function hide(values: number[], message: string): number[] {
  const bytes = [message.length, ...[...message].map((ch) => ch.charCodeAt(0))];
  const out = [...values];
  for (let i = 0; i < 8 * bytes.length; i++) {
    const bit = (bytes[i >> 3] >> (7 - (i % 8))) & 1;
    out[i] = (out[i] & 0xfe) | bit;
  }
  return out;
}

/** Joins the lowest bits of eight values, starting at `start`, into one byte. */
export function readByte(values: number[], start: number): number {
  let byte = 0;
  for (let i = start; i < start + 8; i++) byte = (byte << 1) | (values[i] & 1);
  return byte;
}

/** Reads a hidden message back out: the length first, then that many letters. */
export function reveal(values: number[]): string {
  const length = readByte(values, 0);
  let message = '';
  for (let k = 0; k < length && 8 * (k + 2) <= values.length; k++) message += String.fromCharCode(readByte(values, 8 * (k + 1)));
  return message;
}

/** Hides the message in the picture, reads it back, and records every step. */
export function runStego(message: string, picture: PictureId): StegoResult {
  if (message.length === 0) return { ok: false, error: 'Type a short message to hide, for example Hi Bob.' };
  if ([...message].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126)) {
    return { ok: false, error: 'Use plain letters, digits, spaces and punctuation only, so that each character is exactly one byte.' };
  }
  if (message.length > MAX_MESSAGE) {
    return { ok: false, error: `That is ${message.length} characters. Keep it to ${MAX_MESSAGE} or fewer so every bit can be shown.` };
  }

  const cover = makePicture(picture);
  const bytes = [message.length, ...[...message].map((ch) => ch.charCodeAt(0))];
  const bits = bytes.flatMap((byte) => [...bits8(byte)].map(Number));
  const stego = hide(cover, message);
  const steps: StegoStep[] = [];

  steps.push({
    kind: 'prepare',
    written: 0,
    read: 0,
    at: -1,
    line: 0,
    note: `The message is ${message.length} ${message.length === 1 ? 'character' : 'characters'}, one byte each. Put the length, ${message.length}, in front so the reader knows where to stop. That makes ${bytes.length} bytes, or ${bits.length} bits to hide.`,
  });

  let changed = 0;
  bits.forEach((bit, i) => {
    const before = cover[i];
    const after = stego[i];
    const where = placeOf(i);
    const byte = bytes[i >> 3];
    const from = i < 8 ? `the length ${byte}` : letterName(byte);
    const start = `Bit ${(i % 8) + 1} of ${from} is ${bit}. The ${where.channel} value of the pixel in row ${where.row}, column ${where.column} is ${before} (${bits8(before)}).`;
    if (after !== before) changed++;
    steps.push({
      kind: 'write',
      written: i + 1,
      read: 0,
      at: i,
      line: 1,
      note:
        after === before
          ? `${start} Its lowest bit is already ${bit}, so nothing changes.`
          : `${start} Its lowest bit is ${before & 1}, so the value becomes ${after} (${bits8(after)}): a change of 1 on a scale from 0 to 255, far too small to see.`,
    });
  });

  steps.push({
    kind: 'written',
    written: bits.length,
    read: 0,
    at: -1,
    line: -1,
    note: `All ${bits.length} bits are in. ${changed} of the ${bits.length} colour values changed, each by 1. The rest already ended in the right bit. Now read the message back, using only the new picture.`,
  });

  steps.push({
    kind: 'length',
    written: bits.length,
    read: 1,
    at: 0,
    line: 2,
    note: `Take the lowest bit of the first eight colour values: ${bits8(readByte(stego, 0))}. That is the number ${readByte(stego, 0)}, so ${readByte(stego, 0)} ${readByte(stego, 0) === 1 ? 'character follows' : 'characters follow'}.`,
  });

  const recovered = reveal(stego);
  for (let k = 0; k < message.length; k++) {
    const byte = readByte(stego, 8 * (k + 1));
    steps.push({
      kind: 'read',
      written: bits.length,
      read: k + 2,
      at: 8 * (k + 1),
      line: 3,
      note: `The lowest bits of colour values ${8 * (k + 1) + 1} to ${8 * (k + 2)} are ${bits8(byte)}. That is ${byte}, the code for ${letterName(byte)}.`,
    });
  }

  steps.push({
    kind: 'done',
    written: bits.length,
    read: bytes.length,
    at: -1,
    line: -1,
    note: `The reader has "${recovered}" back. No key was needed, only knowing where to look. Anyone who suspects the picture and knows the trick can read it too.`,
  });

  return { ok: true, trace: { message, bytes, bits, cover, stego, changed, recovered, steps } };
}

/** How many of the first `count` values end in 1. A hidden message pulls this towards half. */
export function onesIn(values: number[], count: number): number {
  let ones = 0;
  for (let i = 0; i < count && i < values.length; i++) ones += values[i] & 1;
  return ones;
}
