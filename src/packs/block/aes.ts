// AES-128 from scratch: the arithmetic in GF(2^8), the S-box built from it,
// the key expansion, and the four round operations. run() encrypts one
// 16-byte block and records every stage; encryptBlock() and decryptBlock()
// are the plain versions the block modes page builds on.
// No React here.
//
// The state is 16 bytes kept column by column, as in FIPS 197: s[r + 4c] is
// row r, column c. Input byte i goes to row i mod 4, column i div 4.

import { hex2, hexOf, xorBytes, type Bytes } from './bytes';

/* ---------- GF(2^8) ---------- */

/**
 * Multiplies by 2 in GF(2^8): shift left, and if a bit fell off the top,
 * XOR with 1b (the low byte of the AES polynomial x^8 + x^4 + x^3 + x + 1).
 */
export const xtime = (a: number) => ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff;

/** Multiplies two bytes in GF(2^8), by adding up doublings of a (shift and add). */
export function gmul(a: number, b: number): number {
  let product = 0;
  while (b) {
    if (b & 1) product ^= a;
    a = xtime(a);
    b >>= 1;
  }
  return product;
}

const rotl8 = (x: number, n: number) => ((x << n) | (x >> (8 - n))) & 0xff;

/** The affine step of the S-box: b XOR its rotations by 1, 2, 3 and 4 places, XOR 63. */
export const affine = (b: number) => b ^ rotl8(b, 1) ^ rotl8(b, 2) ^ rotl8(b, 3) ^ rotl8(b, 4) ^ 0x63;

// Inverses found by trying every byte once. 0 has no inverse and stands for itself.
const INVERSE: number[] = Array(256).fill(0);
for (let x = 1; x < 256; x++) {
  for (let y = 1; y < 256; y++) {
    if (gmul(x, y) === 1) {
      INVERSE[x] = y;
      break;
    }
  }
}

export const gfInverse = (x: number) => INVERSE[x];
export const SBOX: number[] = INVERSE.map(affine);
export const INV_SBOX: number[] = Array(256).fill(0);
SBOX.forEach((value, index) => (INV_SBOX[value] = index));

/** One S-box lookup with its working: where it is in the table and where the value comes from. */
export interface SboxWorking {
  input: number;
  /** The high hex digit picks the row, the low digit the column. */
  row: number;
  column: number;
  inverse: number;
  output: number;
}

export const sboxWorking = (input: number): SboxWorking => ({
  input,
  row: input >> 4,
  column: input & 15,
  inverse: INVERSE[input],
  output: SBOX[input],
});

/* ---------- The round operations ---------- */

export const subBytes = (s: Bytes) => s.map((b) => SBOX[b]);
export const invSubBytes = (s: Bytes) => s.map((b) => INV_SBOX[b]);
/** Row r turns left by r places: the byte at column c comes from column c + r. */
export const shiftRows = (s: Bytes) => s.map((_, i) => s[(i % 4) + 4 * ((Math.floor(i / 4) + (i % 4)) % 4)]);
export const invShiftRows = (s: Bytes) => s.map((_, i) => s[(i % 4) + 4 * ((Math.floor(i / 4) - (i % 4) + 4) % 4)]);

/** The fixed matrix MixColumns multiplies every column by, and the one that undoes it. */
export const MIX = [
  [2, 3, 1, 1],
  [1, 2, 3, 1],
  [1, 1, 2, 3],
  [3, 1, 1, 2],
];
const INV_MIX = [
  [14, 11, 13, 9],
  [9, 14, 11, 13],
  [13, 9, 14, 11],
  [11, 13, 9, 14],
];

function mixWith(matrix: number[][], s: Bytes): Bytes {
  const out = [...s];
  for (let c = 0; c < 4; c++) {
    const column = s.slice(4 * c, 4 * c + 4);
    for (let r = 0; r < 4; r++) {
      out[4 * c + r] = matrix[r].reduce((sum, coef, k) => sum ^ gmul(coef, column[k]), 0);
    }
  }
  return out;
}

export const mixColumns = (s: Bytes) => mixWith(MIX, s);
export const invMixColumns = (s: Bytes) => mixWith(INV_MIX, s);

/** One column of MixColumns worked out in full: every output byte as four products XORed together. */
export interface MixWorking {
  column: Bytes;
  out: Bytes;
  /** terms[r][k] = MIX[r][k] times column[k]. */
  terms: { coef: number; byte: number; doubled: number; product: number }[][];
}

export function mixWorking(column: Bytes): MixWorking {
  const terms = MIX.map((row) =>
    row.map((coef, k) => {
      const byte = column[k];
      const doubled = xtime(byte);
      return { coef, byte, doubled, product: gmul(coef, byte) };
    }),
  );
  return { column, out: terms.map((row) => row.reduce((sum, term) => sum ^ term.product, 0)), terms };
}

/* ---------- Key expansion ---------- */

export const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

/** The working for one word that starts a round key: RotWord, SubWord, Rcon and the XOR with the word four back. */
export interface FirstWordWorking {
  index: number;
  previous: Bytes;
  rotated: Bytes;
  substituted: Bytes;
  rcon: Bytes;
  withRcon: Bytes;
  back: Bytes;
  result: Bytes;
}

export function firstWordWorking(words: Bytes[], index: number): FirstWordWorking {
  const previous = words[index - 1];
  const rotated = [...previous.slice(1), previous[0]];
  const substituted = rotated.map((b) => SBOX[b]);
  const rcon = [RCON[index / 4 - 1], 0, 0, 0];
  const withRcon = xorBytes(substituted, rcon);
  const back = words[index - 4];
  return { index, previous, rotated, substituted, rcon, withRcon, back, result: xorBytes(withRcon, back) };
}

/** The 16-byte key becomes 44 words of 4 bytes: round keys 0 to 10, four words each. */
export function expandKey(key: Bytes): Bytes[] {
  const words: Bytes[] = [0, 1, 2, 3].map((i) => key.slice(4 * i, 4 * i + 4));
  for (let i = 4; i < 44; i++) {
    let t = words[i - 1];
    if (i % 4 === 0) t = xorBytes([...t.slice(1), t[0]].map((b) => SBOX[b]), [RCON[i / 4 - 1], 0, 0, 0]);
    words.push(xorBytes(words[i - 4], t));
  }
  return words;
}

/** Round key r as 16 bytes, in the same column order as the state. */
export const roundKey = (words: Bytes[], r: number): Bytes => words.slice(4 * r, 4 * r + 4).flat();

/* ---------- Encrypting and decrypting one block ---------- */

/** Encrypts one block with an already expanded key, step by readable step. */
export function encryptSlow(words: Bytes[], block: Bytes): Bytes {
  let s = xorBytes(block, roundKey(words, 0));
  for (let round = 1; round <= 10; round++) {
    s = shiftRows(subBytes(s));
    if (round < 10) s = mixColumns(s);
    s = xorBytes(s, roundKey(words, round));
  }
  return s;
}

/** The inverse cipher: the inverse steps in the opposite order. */
export function decryptSlow(words: Bytes[], block: Bytes): Bytes {
  let s = xorBytes(block, roundKey(words, 10));
  for (let round = 9; round >= 0; round--) {
    s = invSubBytes(invShiftRows(s));
    s = xorBytes(s, roundKey(words, round));
    if (round > 0) s = invMixColumns(s);
  }
  return s;
}

// The same two functions written for speed, for the picture in the block
// modes page, which encrypts hundreds of blocks at once. The tests check
// that both versions agree.
const S8 = Uint8Array.from(SBOX);
const INV_S8 = Uint8Array.from(INV_SBOX);
const MUL2 = Uint8Array.from({ length: 256 }, (_, a) => xtime(a));

export interface BlockCipher {
  encrypt: (block: Bytes) => Bytes;
  decrypt: (block: Bytes) => Bytes;
}

/** Expands the key once and returns quick encrypt and decrypt functions for 16-byte blocks. */
export function aesCipher(key: Bytes): BlockCipher {
  const rk = Uint8Array.from(expandKey(key).flat());
  const s = new Uint8Array(16);
  const t = new Uint8Array(16);

  const encrypt = (block: Bytes): Bytes => {
    for (let i = 0; i < 16; i++) s[i] = block[i] ^ rk[i];
    for (let round = 1; round <= 10; round++) {
      // SubBytes and ShiftRows together.
      for (let i = 0; i < 16; i++) t[i] = S8[s[(i & 3) + 4 * (((i >> 2) + (i & 3)) & 3)]];
      if (round < 10) {
        for (let c = 0; c < 16; c += 4) {
          const a0 = t[c], a1 = t[c + 1], a2 = t[c + 2], a3 = t[c + 3];
          const all = a0 ^ a1 ^ a2 ^ a3;
          s[c] = a0 ^ all ^ MUL2[a0 ^ a1];
          s[c + 1] = a1 ^ all ^ MUL2[a1 ^ a2];
          s[c + 2] = a2 ^ all ^ MUL2[a2 ^ a3];
          s[c + 3] = a3 ^ all ^ MUL2[a3 ^ a0];
        }
      } else s.set(t);
      for (let i = 0; i < 16; i++) s[i] ^= rk[16 * round + i];
    }
    return Array.from(s);
  };

  const decrypt = (block: Bytes): Bytes => {
    for (let i = 0; i < 16; i++) s[i] = block[i] ^ rk[160 + i];
    for (let round = 9; round >= 0; round--) {
      // InvShiftRows and InvSubBytes together, then the round key.
      for (let i = 0; i < 16; i++) t[i] = INV_S8[s[(i & 3) + 4 * (((i >> 2) - (i & 3) + 4) & 3)]] ^ rk[16 * round + i];
      if (round > 0) {
        for (let c = 0; c < 16; c += 4) {
          const a0 = t[c], a1 = t[c + 1], a2 = t[c + 2], a3 = t[c + 3];
          // InvMixColumns is a small fix-up followed by MixColumns (The Design of Rijndael, 4.1.3).
          const u = MUL2[MUL2[a0 ^ a2]];
          const v = MUL2[MUL2[a1 ^ a3]];
          const b0 = a0 ^ u, b1 = a1 ^ v, b2 = a2 ^ u, b3 = a3 ^ v;
          const all = b0 ^ b1 ^ b2 ^ b3;
          s[c] = b0 ^ all ^ MUL2[b0 ^ b1];
          s[c + 1] = b1 ^ all ^ MUL2[b1 ^ b2];
          s[c + 2] = b2 ^ all ^ MUL2[b2 ^ b3];
          s[c + 3] = b3 ^ all ^ MUL2[b3 ^ b0];
        }
      } else s.set(t);
    }
    return Array.from(s);
  };

  return { encrypt, decrypt };
}

export const encryptBlock = (key: Bytes, block: Bytes) => aesCipher(key).encrypt(block);
export const decryptBlock = (key: Bytes, block: Bytes) => aesCipher(key).decrypt(block);

/* ---------- The trace for the page ---------- */

export type AesStepKind =
  | 'key-start'
  | 'rot-word'
  | 'sub-word'
  | 'rcon'
  | 'word-xor'
  | 'key-rest'
  | 'round-key'
  | 'load'
  | 'sub'
  | 'shift'
  | 'mix'
  | 'add'
  | 'output';

export interface AesStep {
  kind: AesStepKind;
  /** The round this step belongs to: 0 for the key expansion and the first AddRoundKey. */
  round: number;
  title: string;
  note: string;
  line: number;
  /** How many words of the key expansion are known after this step (0 to 44). */
  words: number;
  /** The state before and after this step. Equal for the key expansion steps. */
  before: Bytes;
  after: Bytes;
}

export interface AesTrace {
  key: Bytes;
  input: Bytes;
  output: Bytes;
  words: Bytes[];
  /** The working for word 4, the first word made with RotWord, SubWord and Rcon. */
  firstWord: FirstWordWorking;
  steps: AesStep[];
}

const wordHex = (w: Bytes) => hexOf(w);

/** Encrypts one 16-byte block with a 16-byte key and records every stage. */
export function run(key: Bytes, input: Bytes): AesTrace {
  const words = expandKey(key);
  const steps: AesStep[] = [];
  const empty: Bytes = Array(16).fill(0);
  const keyStep = (step: Omit<AesStep, 'round' | 'before' | 'after'>) => steps.push({ ...step, round: 0, before: empty, after: empty });

  /* The key expansion. */
  keyStep({
    kind: 'key-start',
    title: 'Round key 0 is the key itself',
    note: `The 16 key bytes fill the first four words, w0 to w3, one column each: ${[0, 1, 2, 3].map((i) => wordHex(words[i])).join(' ')}. Every later word is built from the ones before it.`,
    line: 0,
    words: 4,
  });
  const w = firstWordWorking(words, 4);
  keyStep({
    kind: 'rot-word',
    title: 'Word 4: RotWord',
    note: `A word that starts a new round key is built from the word just before it, w3 = ${wordHex(w.previous)}. RotWord moves its first byte to the end: ${wordHex(w.rotated)}.`,
    line: 1,
    words: 4,
  });
  keyStep({
    kind: 'sub-word',
    title: 'Word 4: SubWord',
    note: `SubWord puts each of the four bytes through the S-box, the same table SubBytes uses: ${w.rotated.map(hex2).join(' ')} becomes ${w.substituted.map(hex2).join(' ')}.`,
    line: 1,
    words: 4,
  });
  keyStep({
    kind: 'rcon',
    title: 'Word 4: XOR the round constant',
    note: `The first byte is XORed with the round constant Rcon[1] = 01, so that no two rounds get the same key pattern: ${wordHex(w.substituted)} XOR ${wordHex(w.rcon)} = ${wordHex(w.withRcon)}.`,
    line: 1,
    words: 4,
  });
  keyStep({
    kind: 'word-xor',
    title: 'Word 4: XOR the word four back',
    note: `Finally it is XORed with w0 = ${wordHex(w.back)}, the word four places back: w4 = ${wordHex(w.result)}.`,
    line: 1,
    words: 5,
  });
  keyStep({
    kind: 'key-rest',
    title: 'Words 5 to 7: round key 1',
    note: `The other three words of a round key are simpler: each is the word before it XOR the word four back. w5 = w4 XOR w1 = ${wordHex(words[5])}, w6 = ${wordHex(words[6])}, w7 = ${wordHex(words[7])}.`,
    line: 0,
    words: 8,
  });
  for (let r = 2; r <= 10; r++) {
    keyStep({
      kind: 'round-key',
      title: `Round key ${r}`,
      note: `Words ${4 * r} to ${4 * r + 3} are made the same way, with Rcon[${r}] = ${hex2(RCON[r - 1])}: round key ${r} is ${hexOf(roundKey(words, r))}.`,
      line: 1,
      words: 4 * r + 4,
    });
  }

  /* The rounds. */
  let s = [...input];
  const push = (step: Omit<AesStep, 'words' | 'before' | 'after'>, after: Bytes) => {
    steps.push({ ...step, words: 44, before: s, after });
    s = after;
  };
  push(
    {
      kind: 'load',
      round: 0,
      title: 'Fill the state',
      note: `The 16 input bytes fill the 4 by 4 state column by column: bytes 0 to 3 go down the first column, bytes 4 to 7 down the second, and so on.`,
      line: 2,
    },
    [...input],
  );
  push(
    {
      kind: 'add',
      round: 0,
      title: 'AddRoundKey with round key 0',
      note: `Before the first round, every byte is XORed with the matching byte of the key itself. For example ${hex2(s[0])} XOR ${hex2(words[0][0])} = ${hex2(s[0] ^ words[0][0])}.`,
      line: 3,
    },
    xorBytes(s, roundKey(words, 0)),
  );
  // Row 1 of the state, the bytes at 1, 5, 9 and 13, as hex.
  const row1 = (state: Bytes) => [1, 5, 9, 13].map((i) => hex2(state[i])).join(' ');
  for (let round = 1; round <= 10; round++) {
    const sub = subBytes(s);
    push(
      {
        kind: 'sub',
        round,
        title: `Round ${round}: SubBytes`,
        note:
          round === 1
            ? `Every byte is replaced by its entry in the S-box: the first hex digit picks the row, the second the column. ${hex2(s[0])} becomes ${hex2(sub[0])}. This is the only step that is not linear, and it is what stops the cipher being solved like a set of equations.`
            : `Every byte goes through the S-box again: ${hex2(s[0])} becomes ${hex2(sub[0])}, ${hex2(s[1])} becomes ${hex2(sub[1])}, and so on for all 16.`,
        line: 5,
      },
      sub,
    );
    const shifted = shiftRows(s);
    push(
      {
        kind: 'shift',
        round,
        title: `Round ${round}: ShiftRows`,
        note: `Row 0 stays, row 1 turns left by one place, row 2 by two and row 3 by three: row 1 goes from ${row1(s)} to ${row1(shifted)}. ${
          round < 10
            ? 'Now each column holds one byte from each of the four old columns, so the next MixColumns spreads them across the whole block.'
            : 'The last round has no MixColumns, so the state goes straight to the last AddRoundKey.'
        }`,
        line: 6,
      },
      shifted,
    );
    if (round < 10) {
      const mixed = mixColumns(s);
      push(
        {
          kind: 'mix',
          round,
          title: `Round ${round}: MixColumns`,
          note: `Each column is multiplied by a fixed 4 by 4 matrix in GF(2^8), so every output byte depends on all four bytes of its column. The first column ${hexOf(s.slice(0, 4), ' ')} becomes ${hexOf(mixed.slice(0, 4), ' ')}.`,
          line: 7,
        },
        mixed,
      );
    }
    const rk = roundKey(words, round);
    const added = xorBytes(s, rk);
    const example = `${hex2(s[0])} XOR ${hex2(rk[0])} = ${hex2(added[0])}`;
    push(
      {
        kind: 'add',
        round,
        title: `Round ${round}: AddRoundKey`,
        note:
          round < 10
            ? `The state is XORed with round key ${round}, byte by byte: the first byte is ${example}. Round keys are the only way the key enters the cipher.`
            : `The last round leaves out MixColumns and ends with round key 10: the first byte is ${example}. The state is now the ciphertext.`,
        line: 8,
      },
      added,
    );
  }
  push(
    {
      kind: 'output',
      round: 10,
      title: 'Read out the ciphertext',
      note: `Reading the state column by column gives the ciphertext ${hexOf(s)}.`,
      line: 9,
    },
    [...s],
  );

  return { key, input, output: s, words, firstWord: w, steps };
}
