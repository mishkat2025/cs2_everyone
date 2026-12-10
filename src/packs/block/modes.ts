// Block cipher modes: how a cipher that scrambles one 16-byte block is used
// on a whole message. ECB encrypts every block on its own, CBC chains each
// block into the next, CTR turns the cipher into a keystream. All three use
// the AES from this pack. No React here.

import { aesCipher, type BlockCipher } from './aes';
import { blocksOf, hexOf, xorBytes, type Bytes } from './bytes';

export type ModeId = 'ecb' | 'cbc' | 'ctr';

export const MODE_NAMES: Record<ModeId, string> = {
  ecb: 'ECB (electronic codebook)',
  cbc: 'CBC (cipher block chaining)',
  ctr: 'CTR (counter)',
};

/** The longest message the chain picture takes: with its padding it always fits in four blocks. */
export const MESSAGE_MAX = 63;

/* ---------- Padding ---------- */

/** PKCS#7: add n bytes of value n, where n (1 to 16) makes the length a multiple of 16. */
export function pkcs7Pad(bytes: Bytes): Bytes {
  const n = 16 - (bytes.length % 16);
  return [...bytes, ...Array<number>(n).fill(n)];
}

/** Takes the padding off again, or returns undefined if the last bytes are not valid padding. */
export function pkcs7Unpad(bytes: Bytes): Bytes | undefined {
  const n = bytes[bytes.length - 1];
  if (bytes.length === 0 || bytes.length % 16 !== 0 || n < 1 || n > 16) return undefined;
  for (let i = bytes.length - n; i < bytes.length; i++) if (bytes[i] !== n) return undefined;
  return bytes.slice(0, bytes.length - n);
}

/* ---------- The three modes ---------- */

/** The counter block for block i (counting from 0): the 8-byte nonce, then i + 1 as an 8-byte number. */
export function counterBlock(nonce: Bytes, i: number): Bytes {
  const counter = Array<number>(8).fill(0);
  let n = i + 1;
  for (let j = 7; j >= 0 && n > 0; j--) {
    counter[j] = n & 0xff;
    n = Math.floor(n / 256);
  }
  return [...nonce.slice(0, 8), ...counter];
}

/**
 * Encrypts data that is already cut into whole blocks (ECB and CBC) or not
 * (CTR, where the last block may be short). `iv` is the IV for CBC and the
 * 8-byte nonce for CTR.
 */
export function encryptMode(mode: ModeId, cipher: BlockCipher, data: Bytes, iv: Bytes): Bytes {
  const out: Bytes = [];
  let previous = iv;
  blocksOf(data).forEach((block, i) => {
    if (mode === 'ecb') out.push(...cipher.encrypt(block));
    else if (mode === 'cbc') {
      previous = cipher.encrypt(xorBytes(block, previous));
      out.push(...previous);
    } else {
      const stream = cipher.encrypt(counterBlock(iv, i));
      out.push(...block.map((byte, j) => byte ^ stream[j]));
    }
  });
  return out;
}

export function decryptMode(mode: ModeId, cipher: BlockCipher, data: Bytes, iv: Bytes): Bytes {
  if (mode === 'ctr') return encryptMode('ctr', cipher, data, iv);
  const out: Bytes = [];
  let previous = iv;
  for (const block of blocksOf(data)) {
    const plain = cipher.decrypt(block);
    out.push(...(mode === 'ecb' ? plain : xorBytes(plain, previous)));
    previous = block;
  }
  return out;
}

/* ---------- The trace for the chain picture ---------- */

export type ChainStepKind = 'pad' | 'xor' | 'encrypt' | 'keystream' | 'done';

export interface ChainStep {
  kind: ChainStepKind;
  /** The block this step works on, counting from 0. -1 for the first and last steps. */
  block: number;
  title: string;
  note: string;
  line: number;
}

export interface ChainTrace {
  mode: ModeId;
  message: Bytes;
  /** The blocks that go in: padded for ECB and CBC, the bare message for CTR. */
  plain: Bytes[];
  /** What goes into AES for each block: P for ECB, P XOR previous for CBC, the counter block for CTR. */
  aesIn: Bytes[];
  /** What comes out of AES for each block. For CTR this is the keystream. */
  aesOut: Bytes[];
  cipher: Bytes[];
  iv: Bytes;
  padding: number;
  steps: ChainStep[];
}

const short = (bytes: Bytes) => `${hexOf(bytes.slice(0, 4))}…`;

/** Encrypts the message in the given mode and records each block's steps. */
export function runChain(mode: ModeId, key: Bytes, iv: Bytes, message: Bytes): ChainTrace {
  const cipher = aesCipher(key);
  const padded = mode === 'ctr' ? message : pkcs7Pad(message);
  const padding = padded.length - message.length;
  const plain = blocksOf(padded);
  const aesIn: Bytes[] = [];
  const aesOut: Bytes[] = [];
  const out: Bytes[] = [];
  const steps: ChainStep[] = [];

  if (mode === 'ctr') {
    steps.push({
      kind: 'pad',
      block: -1,
      title: 'Cut the message into blocks',
      note: `The message is ${message.length} bytes, so it makes ${plain.length} ${plain.length === 1 ? 'block' : 'blocks'}${message.length % 16 ? `, the last one ${message.length % 16} bytes long` : ''}. CTR needs no padding: a short last block just uses part of its keystream.`,
      line: 0,
    });
  } else {
    steps.push({
      kind: 'pad',
      block: -1,
      title: 'Pad the message',
      note: `The message is ${message.length} bytes. PKCS#7 padding adds ${padding} ${padding === 1 ? 'byte' : 'bytes'} of value ${padding.toString(16).padStart(2, '0')}, making ${plain.length} whole blocks of 16. ${padding === 16 ? 'The message already filled its last block, so a whole block of padding is added: the receiver must always find padding to remove.' : 'The receiver reads the last byte to know how much to remove.'}`,
      line: 0,
    });
  }

  let previous = iv;
  const seen = new Map<string, number>();
  plain.forEach((block, i) => {
    const n = i + 1;
    if (mode === 'ecb') {
      const c = cipher.encrypt(block);
      aesIn.push(block);
      aesOut.push(c);
      out.push(c);
      const twin = seen.get(hexOf(block));
      steps.push({
        kind: 'encrypt',
        block: i,
        title: `Block ${n}: encrypt it on its own`,
        note:
          twin !== undefined
            ? `P${n} is the same as P${twin + 1}, so AES gives the same ciphertext ${short(c)} again. Anyone watching can see that the two blocks match, without the key.`
            : `C${n} = AES(K, P${n}) = ${short(c)}. Each block is encrypted with the same key and nothing else, like looking it up in a giant codebook.`,
        line: 2,
      });
      if (twin === undefined) seen.set(hexOf(block), i);
    } else if (mode === 'cbc') {
      const x = xorBytes(block, previous);
      const c = cipher.encrypt(x);
      aesIn.push(x);
      aesOut.push(c);
      out.push(c);
      const twin = seen.get(hexOf(block));
      steps.push({
        kind: 'xor',
        block: i,
        title: `Block ${n}: XOR with ${i === 0 ? 'the IV' : `C${i}`}`,
        note: `${i === 0 ? 'The first block has no ciphertext before it, so it is XORed with the IV, a random block sent along with the message' : `P${n} is XORed with the ciphertext of the block before, C${i}`}: ${short(block)} XOR ${short(previous)} = ${short(x)}.${twin !== undefined ? ` P${n} is the same as P${twin + 1}, but what goes into AES is now different.` : ''}`,
        line: 3,
      });
      steps.push({
        kind: 'encrypt',
        block: i,
        title: `Block ${n}: encrypt`,
        note: `C${n} = AES(K, ${short(x)}) = ${short(c)}. ${
          i < plain.length - 1
            ? `It is passed on to block ${n + 1}, so every ciphertext block depends on all the plaintext before it.`
            : `Through the chain, this last block depends on every plaintext block of the message.`
        }`,
        line: 4,
      });
      if (twin === undefined) seen.set(hexOf(block), i);
      previous = c;
    } else {
      const counter = counterBlock(iv, i);
      const stream = cipher.encrypt(counter);
      const c = block.map((byte, j) => byte ^ stream[j]);
      aesIn.push(counter);
      aesOut.push(stream);
      out.push(c);
      steps.push({
        kind: 'keystream',
        block: i,
        title: `Block ${n}: encrypt the counter`,
        note: `AES encrypts the nonce followed by the counter ${n}, not the message: ${hexOf(counter.slice(0, 2))}…${hexOf(counter.slice(13))} becomes the keystream ${short(stream)}. The counter is different for every block, so no keystream block repeats within the message.`,
        line: 2,
      });
      steps.push({
        kind: 'xor',
        block: i,
        title: `Block ${n}: XOR with the keystream`,
        note: `C${n} = P${n} XOR keystream = ${short(c)}${block.length < 16 ? `, using only the first ${block.length} bytes of the keystream` : ''}. Decrypting does exactly the same XOR, so AES only ever runs forwards.`,
        line: 3,
      });
    }
  });

  const repeats = plain.length - new Set(plain.map((b) => hexOf(b))).size;
  const cipherRepeats = out.length - new Set(out.map((b) => hexOf(b))).size;
  steps.push({
    kind: 'done',
    block: -1,
    title: 'Done',
    note:
      repeats > 0
        ? `The plaintext has ${repeats} repeated ${repeats === 1 ? 'block' : 'blocks'}, and the ciphertext has ${cipherRepeats}. ${mode === 'ecb' ? 'ECB gives the pattern away.' : 'The repeats are hidden.'}`
        : `The ciphertext is ${out.flat().length} bytes${mode === 'ctr' ? ', exactly as long as the message' : ''}. Try a message with two identical 16-byte blocks to compare the modes.`,
    line: -1,
  });

  return { mode, message, plain, aesIn, aesOut, cipher: out, iv, padding, steps };
}

/* ---------- One flipped ciphertext bit ---------- */

export interface FlipResult {
  mode: ModeId;
  /** The plaintext blocks before and after the flip, as the receiver decrypts them. */
  before: Bytes[];
  after: Bytes[];
  /** How many bits differ in each block. */
  changedBits: number[];
  /** Whether the padding at the end is still valid (ECB and CBC). */
  paddingOk: boolean;
}

const bitsDiffer = (a: Bytes, b: Bytes) =>
  a.reduce((sum, byte, i) => {
    let x = byte ^ b[i];
    let n = 0;
    for (; x; x &= x - 1) n++;
    return sum + n;
  }, 0);

/** Flips one bit of the ciphertext (block, byte, bit counted from the left of the byte) and decrypts. */
export function flipBit(mode: ModeId, key: Bytes, iv: Bytes, message: Bytes, block: number, byte: number, bit: number): FlipResult {
  const cipher = aesCipher(key);
  const data = mode === 'ctr' ? message : pkcs7Pad(message);
  const encrypted = encryptMode(mode, cipher, data, iv);
  const at = 16 * block + byte;
  const tampered = encrypted.map((b, i) => (i === at ? b ^ (0x80 >> bit) : b));
  const before = blocksOf(decryptMode(mode, cipher, encrypted, iv));
  const afterFlat = decryptMode(mode, cipher, tampered, iv);
  const after = blocksOf(afterFlat);
  return {
    mode,
    before,
    after,
    changedBits: before.map((b, i) => bitsDiffer(b, after[i])),
    paddingOk: mode === 'ctr' || pkcs7Unpad(afterFlat) !== undefined,
  };
}

/* ---------- The picture test ---------- */

export const IMAGE_WIDTH = 128;
export const IMAGE_HEIGHT = 64;

/**
 * A padlock on a plain background, one byte per pixel (0 dark to 255 bright).
 * The large flat areas are what give ECB away: every block of 16 identical
 * background pixels encrypts to the same 16 bytes.
 */
export function padlockImage(): Bytes {
  const pixels: Bytes = [];
  for (let y = 0; y < IMAGE_HEIGHT; y++) {
    for (let x = 0; x < IMAGE_WIDTH; x++) {
      const dx = x - 64;
      const dy = y - 26;
      const r = Math.sqrt(dx * dx + dy * dy);
      let value = 0x20; // background
      if (y < 30 && r >= 13 && r <= 22) value = 0x90; // the shackle
      if (x >= 32 && x < 96 && y >= 28 && y < 60) value = 0xe0; // the body, lined up with the blocks
      const kx = x - 64;
      const ky = y - 40;
      if ((kx * kx + ky * ky <= 25 || (Math.abs(kx) <= 2 && ky >= 0 && ky <= 11)) && y < 60) value = 0x20; // the keyhole
      pixels.push(value);
    }
  }
  return pixels;
}

/** The image encrypted in each mode with the same key. No padding: 8,192 bytes is exactly 512 blocks. */
export function encryptImage(key: Bytes, iv: Bytes): Record<ModeId | 'plain', Bytes> {
  const cipher = aesCipher(key);
  const plain = padlockImage();
  return {
    plain,
    ecb: encryptMode('ecb', cipher, plain, iv),
    cbc: encryptMode('cbc', cipher, plain, iv),
    ctr: encryptMode('ctr', cipher, plain, iv.slice(0, 8)),
  };
}

/** How many distinct 16-byte blocks there are: a measure of how much pattern is left. */
export const distinctBlocks = (bytes: Bytes) => new Set(blocksOf(bytes).map((b) => hexOf(b))).size;
