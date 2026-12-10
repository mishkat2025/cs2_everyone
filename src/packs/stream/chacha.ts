// ChaCha20 (RFC 8439): a 4 by 4 grid of 32-bit words made from four
// constants, the key, a block counter and a nonce, stirred by 20 rounds of
// add, XOR and rotate, then added back to its starting value. The 16 words
// become 64 bytes of keystream. This file has the cipher itself, a recorded
// run of one block for the page, and the bit-difference count for the
// "why 20 rounds" card.

import { asHex, hex8, hex2, parseHex, textProblem, codesOf } from './bytes';

/** "expand 32-byte k" read as four little-endian words. */
export const CONSTANTS = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574];

export type Origin = 'constant' | 'key' | 'counter' | 'nonce';

/** Where each of the 16 words of the starting state comes from. */
export const ORIGIN: Origin[] = [
  'constant', 'constant', 'constant', 'constant',
  'key', 'key', 'key', 'key',
  'key', 'key', 'key', 'key',
  'counter', 'nonce', 'nonce', 'nonce',
];

/** The four quarter rounds of a column round and of a diagonal round, as word numbers (a, b, c, d). */
export const COLUMNS = [
  [0, 4, 8, 12],
  [1, 5, 9, 13],
  [2, 6, 10, 14],
  [3, 7, 11, 15],
];
export const DIAGONALS = [
  [0, 5, 10, 15],
  [1, 6, 11, 12],
  [2, 7, 8, 13],
  [3, 4, 9, 14],
];

/** Rotates a 32-bit word left by r places: the bits that fall off the top come back at the bottom. */
export const rotl = (x: number, r: number) => ((x << r) | (x >>> (32 - r))) >>> 0;
/** Adds two 32-bit words and drops the carry out of the top bit. */
export const add32 = (a: number, b: number) => (a + b) >>> 0;

/**
 * The four lines of a quarter round. Each one is: x = x + y, z = z XOR x,
 * z = z rotated left by r. The numbers are positions in [a, b, c, d].
 */
export const QUARTER_LINES: { x: number; y: number; z: number; r: number }[] = [
  { x: 0, y: 1, z: 3, r: 16 },
  { x: 2, y: 3, z: 1, r: 12 },
  { x: 0, y: 1, z: 3, r: 8 },
  { x: 2, y: 3, z: 1, r: 7 },
];
const NAMES = ['a', 'b', 'c', 'd'];

/** The quarter round on four loose words, as RFC 8439 section 2.1 writes it. */
export function quarterRound(a: number, b: number, c: number, d: number): [number, number, number, number] {
  const v = [a >>> 0, b >>> 0, c >>> 0, d >>> 0];
  for (const { x, y, z, r } of QUARTER_LINES) {
    v[x] = add32(v[x], v[y]);
    v[z] = rotl(v[z] ^ v[x], r);
  }
  return [v[0], v[1], v[2], v[3]];
}

/** Runs the quarter round in place on four words of a state. */
function quarterOn(state: number[], places: number[]) {
  const [a, b, c, d] = quarterRound(state[places[0]], state[places[1]], state[places[2]], state[places[3]]);
  state[places[0]] = a;
  state[places[1]] = b;
  state[places[2]] = c;
  state[places[3]] = d;
}

/** Four bytes, lowest first, as one word. */
const wordAt = (bytes: number[], at: number) => (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;

/** One word as four bytes, lowest first. */
export const wordBytes = (word: number) => [word & 255, (word >>> 8) & 255, (word >>> 16) & 255, (word >>> 24) & 255];

/** The starting state: constants, the 32-byte key, the counter and the 12-byte nonce. */
export function initialState(key: number[], counter: number, nonce: number[]): number[] {
  return [
    ...CONSTANTS,
    ...Array.from({ length: 8 }, (_, k) => wordAt(key, 4 * k)),
    counter >>> 0,
    ...Array.from({ length: 3 }, (_, k) => wordAt(nonce, 4 * k)),
  ];
}

/** Applies `rounds` rounds (column, diagonal, column ...) and returns the state after each one, round 0 first. */
export function roundStates(start: number[], rounds = 20): number[][] {
  const states = [[...start]];
  const w = [...start];
  for (let r = 0; r < rounds; r++) {
    for (const places of r % 2 === 0 ? COLUMNS : DIAGONALS) quarterOn(w, places);
    states.push([...w]);
  }
  return states;
}

/** One quarter round in place on a typed array, which wraps every sum to 32 bits by itself. */
function qr(s: Uint32Array, a: number, b: number, c: number, d: number) {
  s[a] += s[b];
  s[d] = rotl(s[d] ^ s[a], 16);
  s[c] += s[d];
  s[b] = rotl(s[b] ^ s[c], 12);
  s[a] += s[b];
  s[d] = rotl(s[d] ^ s[a], 8);
  s[c] += s[d];
  s[b] = rotl(s[b] ^ s[c], 7);
}

/** The 20 rounds in place: ten times a column round and then a diagonal round. */
function twentyRounds(w: Uint32Array) {
  for (let r = 0; r < 10; r++) {
    qr(w, 0, 4, 8, 12);
    qr(w, 1, 5, 9, 13);
    qr(w, 2, 6, 10, 14);
    qr(w, 3, 7, 11, 15);
    qr(w, 0, 5, 10, 15);
    qr(w, 1, 6, 11, 12);
    qr(w, 2, 7, 8, 13);
    qr(w, 3, 4, 9, 14);
  }
}

/** The block function: 64 keystream bytes for one value of the counter. */
export function chachaBlock(key: number[], counter: number, nonce: number[]): number[] {
  const start = initialState(key, counter, nonce);
  const w = Uint32Array.from(start);
  twentyRounds(w);
  const out: number[] = [];
  for (let k = 0; k < 16; k++) out.push(...wordBytes(add32(w[k], start[k])));
  return out;
}

/** Encrypts (or decrypts) any number of bytes: block `counter` for the first 64, then counter + 1 and so on. */
export function chachaEncrypt(key: number[], counter: number, nonce: number[], message: number[]): number[] {
  const out: number[] = [];
  for (let at = 0; at < message.length; at += 64) {
    const stream = chachaBlock(key, (counter + at / 64) >>> 0, nonce);
    for (let i = at; i < Math.min(at + 64, message.length); i++) out.push(message[i] ^ stream[i - at]);
  }
  return out;
}

/**
 * The first `count` keystream bytes for a key, with nonce and counter 0.
 * Used thousands of times by the RC4 bias chart, so it skips the copying the
 * functions above do.
 */
export function chachaKeystream(key: number[], count: number): number[] {
  const start = new Uint32Array(16);
  start.set(CONSTANTS);
  for (let k = 0; k < 8; k++) start[4 + k] = wordAt(key, 4 * k);
  const out: number[] = [];
  for (let block = 0; out.length < count; block++) {
    start[12] = block;
    const w = start.slice();
    twentyRounds(w);
    for (let k = 0; k < 16 && out.length < count; k++) {
      const word = (w[k] + start[k]) >>> 0;
      for (let b = 0; b < 4 && out.length < count; b++) out.push((word >>> (8 * b)) & 255);
    }
  }
  return out;
}

/* ---------- A recorded block for the page ---------- */

export const CHACHA_MESSAGE_MAX = 128;

/** The arithmetic of one line of a quarter round. */
export interface LineDetail {
  /** Word numbers in the state of the three words the line uses. */
  x: number;
  y: number;
  z: number;
  /** Their names in the quarter round: a, b, c or d. */
  xName: string;
  yName: string;
  zName: string;
  r: number;
  xBefore: number;
  y0: number;
  xAfter: number;
  zBefore: number;
  zXor: number;
  zAfter: number;
}

export interface ChachaStep {
  /**
   * line: one line of a quarter round. quarter: a whole quarter round. round: a whole round.
   * add: the starting state added back. bytes: the words written out as bytes. xor: the message encrypted.
   */
  kind: 'line' | 'quarter' | 'round' | 'add' | 'bytes' | 'xor';
  /** The round, 1 to 20, for line, quarter and round steps. */
  round: number;
  /** Which quarter round of the round, 0 to 3, for line and quarter steps. */
  quarter?: number;
  /** The words the step works on: four for a quarter round, all 16 for a round. */
  places: number[];
  /** Words whose value changed in this step. */
  changed: number[];
  /** The 16 words after the step. */
  state: number[];
  detail?: LineDetail;
  line: number;
  note: string;
}

export interface ChachaTrace {
  key: number[];
  nonce: number[];
  counter: number;
  start: number[];
  /** The state after all 20 rounds, before the start is added back. */
  scrambled: number[];
  /** The state after the addition: the block's output words. */
  final: number[];
  /** The 64 keystream bytes of this block. */
  block: number[];
  message: number[];
  /** Keystream for the whole message, which may run into later blocks. */
  keystream: number[];
  cipher: number[];
  steps: ChachaStep[];
}

export type ChachaResult = { trace: ChachaTrace; error?: undefined } | { trace?: undefined; error: string };

const roundName = (round: number) => (round % 2 === 1 ? 'column' : 'diagonal');
const listWords = (places: number[]) => `${places.slice(0, -1).join(', ')} and ${places[places.length - 1]}`;

/** Reads the visitor's key, nonce, counter and message, or says what is wrong. */
export function readChachaInput(
  keyText: string,
  nonceText: string,
  counterText: string,
  messageText: string,
): { key: number[]; nonce: number[]; counter: number; message: number[] } | { error: string } {
  const key = parseHex(keyText.replace(/:/g, ''), 'the key');
  if (!key.bytes) return { error: key.error! };
  if (key.bytes.length !== 32) return { error: `The key must be exactly 32 bytes, which is 64 hex digits. It has ${key.bytes.length} bytes.` };
  const nonce = parseHex(nonceText.replace(/:/g, ''), 'the nonce');
  if (!nonce.bytes) return { error: nonce.error! };
  if (nonce.bytes.length !== 12) return { error: `The nonce must be exactly 12 bytes, which is 24 hex digits. It has ${nonce.bytes.length} bytes.` };
  const clean = counterText.trim();
  if (!/^\d+$/.test(clean) || Number(clean) > 0xffffffff) {
    return { error: 'The block counter must be a whole number from 0 to 4294967295, the largest number 32 bits can hold.' };
  }
  const counter = Number(clean);
  if (messageText.length > 0) {
    const problem = textProblem(messageText, 'the message', CHACHA_MESSAGE_MAX);
    if (problem) return { error: problem };
  }
  const blocks = Math.ceil(messageText.length / 64);
  if (blocks > 1 && counter + blocks - 1 > 0xffffffff) {
    return { error: 'The block counter would pass 4294967295 partway through this message. Use a smaller counter.' };
  }
  return { key: key.bytes, nonce: nonce.bytes, counter, message: codesOf(messageText) };
}

/**
 * Runs one block with every step recorded. Round 1 is shown line by line,
 * round 2 one quarter round at a time, and rounds 3 to 20 one round at a
 * time. Then the addition, the bytes, and the message XORed with them.
 */
export function runChacha(keyText: string, nonceText: string, counterText: string, messageText: string): ChachaResult {
  const input = readChachaInput(keyText, nonceText, counterText, messageText);
  if ('error' in input) return { error: input.error };
  const { key, nonce, counter, message } = input;

  const start = initialState(key, counter, nonce);
  const w = [...start];
  const steps: ChachaStep[] = [];

  for (let round = 1; round <= 20; round++) {
    const groups = round % 2 === 1 ? COLUMNS : DIAGONALS;
    if (round === 1) {
      groups.forEach((places, quarter) => {
        QUARTER_LINES.forEach((spec, lineNo) => {
          const x = places[spec.x];
          const y = places[spec.y];
          const z = places[spec.z];
          const xBefore = w[x];
          const zBefore = w[z];
          w[x] = add32(w[x], w[y]);
          const zXor = (zBefore ^ w[x]) >>> 0;
          w[z] = rotl(zXor, spec.r);
          const detail: LineDetail = {
            x,
            y,
            z,
            xName: NAMES[spec.x],
            yName: NAMES[spec.y],
            zName: NAMES[spec.z],
            r: spec.r,
            xBefore,
            y0: w[y],
            xAfter: w[x],
            zBefore,
            zXor,
            zAfter: w[z],
          };
          const { xName: xn, yName: yn, zName: zn } = detail;
          steps.push({
            kind: 'line',
            round,
            quarter,
            places,
            changed: [x, z],
            state: [...w],
            detail,
            line: 2 + lineNo,
            note: `Round 1, quarter round ${quarter + 1} on words ${listWords(places)}, line ${lineNo + 1} of 4. ${xn} = ${xn} + ${yn} = ${hex8(xBefore)} + ${hex8(w[y])} = ${hex8(w[x])}${
              xBefore + w[y] > 0xffffffff ? ', dropping the carry out of the top bit' : ''
            }. ${zn} = ${zn} XOR ${xn} = ${hex8(zBefore)} XOR ${hex8(w[x])} = ${hex8(zXor)}. Rotating ${zn} left by ${spec.r} bits gives ${hex8(w[z])}.`,
          });
        });
      });
    } else if (round === 2) {
      groups.forEach((places, quarter) => {
        const before = places.map((p) => w[p]);
        quarterOn(w, places);
        steps.push({
          kind: 'quarter',
          round,
          quarter,
          places,
          changed: places.filter((p, k) => w[p] !== before[k]),
          state: [...w],
          line: 8,
          note: `Round 2 is a diagonal round. Quarter round ${quarter + 1} runs all four lines on words ${listWords(places)}, which sit on a diagonal of the grid, so they mix words from all four columns. They become ${places
            .map((p) => hex8(w[p]))
            .join(', ')}.`,
        });
      });
    } else {
      const before = [...w];
      for (const places of groups) quarterOn(w, places);
      steps.push({
        kind: 'round',
        round,
        places: Array.from({ length: 16 }, (_, k) => k),
        changed: w.map((_, k) => k).filter((k) => w[k] !== before[k]),
        state: [...w],
        line: round % 2 === 1 ? 7 : 8,
        note:
          round === 3
            ? 'Round 3 is a column round again: the same four quarter rounds as round 1, one down each column. From here each step is a whole round, with all 16 words changing.'
            : `Round ${round} is a ${roundName(round)} round: four quarter rounds ${
                round % 2 === 1 ? 'down the columns' : 'along the diagonals'
              }. Word 0 is now ${hex8(w[0])}.${round === 20 ? ' That is the last of the 20 rounds.' : ''}`,
      });
    }
  }

  const scrambled = [...w];
  const final = scrambled.map((word, k) => add32(word, start[k]));
  steps.push({
    kind: 'add',
    round: 20,
    places: Array.from({ length: 16 }, (_, k) => k),
    changed: Array.from({ length: 16 }, (_, k) => k),
    state: final,
    line: 9,
    note: `Each word now gets its starting value added back: word 0 becomes ${hex8(scrambled[0])} + ${hex8(start[0])} = ${hex8(final[0])}. The rounds alone could be run backwards to find the key; the addition makes that impossible.`,
  });

  const block = final.flatMap(wordBytes);
  steps.push({
    kind: 'bytes',
    round: 20,
    places: Array.from({ length: 16 }, (_, k) => k),
    changed: [],
    state: final,
    line: 10,
    note: `Each word is written out as 4 bytes, lowest byte first: word 0, ${hex8(final[0])}, becomes ${asHex(wordBytes(final[0]))}. The 16 words give these 64 keystream bytes.`,
  });

  const keystream = message.length > 0 ? chachaEncrypt(key, counter, nonce, Array<number>(message.length).fill(0)) : [];
  const cipher = message.map((byte, i) => byte ^ keystream[i]);
  if (message.length > 0) {
    const more = Math.ceil(message.length / 64) - 1;
    steps.push({
      kind: 'xor',
      round: 20,
      places: [],
      changed: [],
      state: final,
      line: 11,
      note: `Each message byte is XORed with a keystream byte: "${String.fromCharCode(message[0])}" is ${hex2(message[0])} in hex, and ${hex2(message[0])} XOR ${hex2(keystream[0])} = ${hex2(cipher[0])}.${
        more > 0
          ? ` The message is ${message.length} bytes, longer than one block, so bytes 65 onwards use the block made with counter ${counter + 1}${more > 1 ? ' and after' : ''}.`
          : ''
      } Decrypting is the same XOR.`,
    });
  }

  return { trace: { key, nonce, counter, start, scrambled, final, block, message, keystream, cipher, steps } };
}

/* ---------- Why 20 rounds ---------- */

/** Number of 1 bits in a 32-bit word. */
const popcount = (x: number) => {
  let n = 0;
  for (let v = x >>> 0; v; v &= v - 1) n++;
  return n;
};

export interface Avalanche {
  /** The states after each round, round 0 first, for the real key and for the key with one bit flipped. */
  real: number[][];
  flipped: number[][];
  /** How many of the 512 state bits differ after each round. */
  counts: number[];
}

/**
 * Starts two states that differ in one bit of the key (bit 0 is the lowest
 * bit of the first key byte) and follows both through the 20 rounds.
 */
export function avalanche(key: number[], counter: number, nonce: number[], bit: number): Avalanche {
  const changed = [...key];
  changed[bit >> 3] ^= 1 << (bit & 7);
  const real = roundStates(initialState(key, counter, nonce));
  const flipped = roundStates(initialState(changed, counter, nonce));
  const counts = real.map((state, r) => state.reduce((sum, word, k) => sum + popcount(word ^ flipped[r][k]), 0));
  return { real, flipped, counts };
}
