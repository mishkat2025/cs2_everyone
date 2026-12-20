// Tests for the stream pack's trace adapters: each trace keeps its topic's steps unchanged and plays on the
// shared player (the contract), and the answers the steps reach agree with known answers worked out
// independently here: Node's own ChaCha20, an RC4 written again in this file, and an LFSR written again with
// whole numbers instead of arrays.

import { createCipheriv } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectTraceContract, fingerprint } from '../../engine/contract';
import { asHex, codesOf, xorBytes } from './bytes';
import { chachaBlock, runChacha } from './chacha';
import { BEST_TAPS, runLfsr } from './lfsr';
import { runOtp } from './otp';
import { rc4Keystream, runRc4 } from './rc4';
import { chachaPicture, chachaTrace, lfsrPicture, lfsrTrace, otpPicture, otpTrace, rc4Picture, rc4Trace } from './trace';

/** Spaced hex to bytes, written here rather than borrowed from the page. */
const bytes = (hex: string) => (hex.match(/[0-9a-f]{2}/gi) ?? []).map((pair) => parseInt(pair, 16));

/* ---------- One-time pad ---------- */

describe('one-time pad trace', () => {
  const inputs: [string, string][] = [
    ['HELLO', 'a7 3c f0 15 9e'], // the page's default
    ['Hi there', 'ff ff ff ff ff ff ff ff'],
  ];

  it('keeps the steps and plays on the player', () => {
    for (const [message, pad] of inputs) {
      const { trace } = runOtp(message, pad);
      const before = fingerprint(trace!.steps);
      expectTraceContract(otpTrace(trace!), 'one-time-pad', trace!.steps.map(otpPicture));
      expect(fingerprint(trace!.steps)).toBe(before);
    }
  });

  it('counts every bit and ends on the ciphertext the steps made', () => {
    const { trace } = runOtp('HELLO', 'a7 3c f0 15 9e');
    const log = otpTrace(trace!);
    expect(log.result.stats).toEqual({ bits: 40, bytes: 5 });
    expect(log.result.summary).toBe(`The ciphertext is ${asHex(trace!.cipher)}.`);
    expect(log.steps.at(-1)!.a11y).toBe(trace!.steps.at(-1)!.note);
  });

  it('XORing the ciphertext with the same pad twice gives the message back', () => {
    for (const [message, pad] of inputs) {
      const { trace } = runOtp(message, pad);
      // Worked out here with a plain loop rather than the page's own helper.
      // The pad is read from the hex here too, not taken from the trace.
      const padBytes = bytes(pad);
      const cipher = [...message].map((ch, i) => ch.charCodeAt(0) ^ padBytes[i]);
      expect(trace!.cipher).toEqual(cipher);
      const back = trace!.cipher.map((code, i) => code ^ padBytes[i]);
      expect(String.fromCharCode(...back)).toBe(message);
    }
  });

  it('shows a message and no steps for empty or bad input', () => {
    expect(runOtp('', 'a7').error).toMatch(/Type a message/);
    expect(runOtp('HELLO', '').error).toMatch(/hex digits/);
    expect(runOtp('HELLO', 'zz').error).toMatch(/not a hex digit/);
    expect(runOtp('HELLO', 'a7 3c').error).toMatch(/at least as long/);
    expect(runOtp('HELLO', 'a7 3c').trace).toBeUndefined();
  });
});

/* ---------- LFSR ---------- */

/** An LFSR written again with a whole number for the state: box 1 is the highest bit. Returns its period from `seed`. */
function independentPeriod(n: number, taps: number[], seed: number): number {
  const all = [...new Set([...taps, n])];
  let state = seed;
  for (let t = 1; t <= 2 ** n; t++) {
    let feedback = 0;
    for (const tap of all) feedback ^= (state >> (n - tap)) & 1;
    state = (state >> 1) | (feedback << (n - 1));
    if (state === seed) return t;
  }
  return -1;
}

describe('LFSR trace', () => {
  it('keeps the steps and plays on the player', () => {
    for (const [n, taps, seed, message] of [
      [4, BEST_TAPS[4], '1001', 'HI'], // the page's default
      [8, [4, 5, 6, 8], '10000001', 'Stream'],
      [4, [3, 4], '0000', 'HI'],
    ] as [number, number[], string, string][]) {
      const { trace } = runLfsr(n, taps, seed, message);
      const before = fingerprint(trace!.steps);
      expectTraceContract(lfsrTrace(trace!), 'lfsr', trace!.steps.map(lfsrPicture));
      expect(fingerprint(trace!.steps)).toBe(before);
    }
  });

  it('the period of the default taps is 2^4 - 1 = 15, as an independent register says', () => {
    const { trace } = runLfsr(4, BEST_TAPS[4], '1001', 'HI');
    expect(independentPeriod(4, BEST_TAPS[4], 0b1001)).toBe(15);
    expect(trace!.period).toBe(15);
    expect(lfsrTrace(trace!).result.stats.clocks).toBe(15);
  });

  it('every size of best taps reaches 2^n - 1, and other taps give what the independent register gives', () => {
    for (let n = 3; n <= 8; n++) {
      const seed = 1 | (1 << (n - 1));
      expect(independentPeriod(n, BEST_TAPS[n], seed)).toBe(2 ** n - 1);
      const seedText = seed.toString(2).padStart(n, '0');
      expect(runLfsr(n, BEST_TAPS[n], seedText, 'A').trace!.period).toBe(2 ** n - 1);
    }
    for (const taps of [[2, 4], [4], [1, 4]]) {
      expect(runLfsr(4, taps, '1001', 'HI').trace!.period).toBe(independentPeriod(4, taps, 0b1001));
    }
  });

  it('ends on the period and ciphertext the steps made', () => {
    const { trace } = runLfsr(4, BEST_TAPS[4], '1001', 'HI');
    const log = lfsrTrace(trace!);
    expect(log.result.summary).toBe(`The register repeats after 15 of a possible 15 clocks, and the ciphertext is ${asHex(trace!.cipher)}.`);
    expect(log.result.stats).toEqual({ clocks: 15, bytes: 2 });
    const stuck = lfsrTrace(runLfsr(4, [3, 4], '0000', 'HI').trace!);
    expect(stuck.result.summary).toMatch(/stays all zeros/);
  });

  it('shows a message and no steps for empty or bad input', () => {
    expect(runLfsr(4, [3, 4], '', 'HI').error).toMatch(/exactly 4 starting bits/);
    expect(runLfsr(4, [3, 4], '10a1', 'HI').error).toMatch(/only be 0s and 1s/);
    expect(runLfsr(4, [3, 4], '1001', '').error).toMatch(/Type a message/);
    expect(runLfsr(4, [3, 4], '1001', '').trace).toBeUndefined();
  });
});

/* ---------- RC4 ---------- */

/** RC4 written again from its description, for any size of S. */
function independentRc4(size: number, key: number[], count: number): number[] {
  const s = [...Array(size).keys()];
  for (let i = 0, j = 0; i < size; i++) {
    j = (j + s[i] + key[i % key.length]) % size;
    [s[i], s[j]] = [s[j], s[i]];
  }
  const out: number[] = [];
  for (let n = 0, i = 0, j = 0; n < count; n++) {
    i = (i + 1) % size;
    j = (j + s[i]) % size;
    [s[i], s[j]] = [s[j], s[i]];
    out.push(s[(s[i] + s[j]) % size]);
  }
  return out;
}

describe('RC4 trace', () => {
  it('keeps the steps and plays on the player', () => {
    for (const [size, key, message] of [
      [16, '1 2 3 6', '1 2 2 2 9 9 9 9'], // the page's default
      [256, 'Key', 'Plaintext'],
      [8, '1 2 3 6', '1 2 2 2'],
    ] as [8 | 16 | 256, string, string][]) {
      const { trace } = runRc4(size, key, message);
      const before = fingerprint(trace!.steps);
      expectTraceContract(rc4Trace(trace!), 'rc4', trace!.steps.map(rc4Picture));
      expect(fingerprint(trace!.steps)).toBe(before);
    }
  });

  it('matches RFC 6229: key 01 02 03 04 05 gives keystream b2 39 63 05 f0 3d c0 27', () => {
    const key = [1, 2, 3, 4, 5];
    const expected = bytes('b2 39 63 05 f0 3d c0 27');
    expect(independentRc4(256, key, 8)).toEqual(expected);
    // The stepped page only takes keyboard characters, which 01 to 05 are not, so the site's unrecorded RC4
    // (the same algorithm the bias chart uses) is checked against the vector instead, and the stepped run is
    // checked against the independent RC4 in the next test.
    expect(rc4Keystream(key, 8)).toEqual(expected);
  });

  it('agrees with the independent RC4 at every size', () => {
    const cases: [8 | 16 | 256, string, string, number[], number][] = [
      [16, '1 2 3 6', '1 2 2 2 9 9 9 9', [1, 2, 3, 6], 8],
      [8, '1 2 3 6', '1 2 2 2', [1, 2, 3, 6], 4],
      [256, 'Key', 'Plaintext', codesOf('Key'), 9],
    ];
    for (const [size, key, message, keyBytes, count] of cases) {
      const { trace } = runRc4(size, key, message);
      expect(trace!.keystream).toEqual(independentRc4(size, keyBytes, count));
    }
    // The page's published example: "Key" and "Plaintext" give bb f3 16 e8 d9 40 af 0a d3 (the widely published
    // RC4 example, also given by the independent RC4 above).
    expect(asHex(runRc4(256, 'Key', 'Plaintext').trace!.cipher)).toBe(asHex(bytes('bb f3 16 e8 d9 40 af 0a d3')));
    expect(asHex(runRc4(256, 'Key', 'Plaintext').trace!.cipher)).toBe(asHex(xorBytes(codesOf('Plaintext'), independentRc4(256, codesOf('Key'), 9))));
  });

  it('ends on the keystream and ciphertext the steps made', () => {
    const { trace } = runRc4(16, '1 2 3 6', '1 2 2 2 9 9 9 9');
    const log = rc4Trace(trace!);
    expect(log.result.summary).toBe(`The keystream is ${trace!.keystream.join(' ')}, and the ciphertext is ${trace!.cipher.join(' ')}.`);
    // 16 key-schedule swaps and one swap for each of the 8 keystream values.
    expect(log.result.stats).toEqual({ swaps: 24, keystream: 8 });
    expect(log.steps.at(-1)!.a11y).toContain(trace!.steps.at(-1)!.note);
  });

  it('shows a message and no steps for empty or bad input', () => {
    expect(runRc4(16, '', '1 2').error).toMatch(/Type the key/);
    expect(runRc4(16, '1 2', '').error).toMatch(/Type the message/);
    expect(runRc4(16, '1 99', '1').error).toMatch(/too big/);
    expect(runRc4(256, '', 'hi').error).toMatch(/Type a key/);
    expect(runRc4(256, '', 'hi').trace).toBeUndefined();
  });
});

/* ---------- ChaCha20 ---------- */

const RFC_KEY = Array.from({ length: 32 }, (_, i) => i);
const RFC_KEY_TEXT = asHex(RFC_KEY);
const SUNSCREEN = "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.";

/** Node's own ChaCha20: the 16-byte IV is the 4-byte little-endian counter followed by the 12-byte nonce. */
function nodeChacha(key: number[], counter: number, nonce: number[], message: number[]): number[] {
  const iv = new Uint8Array(16);
  new DataView(iv.buffer).setUint32(0, counter, true);
  iv.set(nonce, 4);
  const cipher = createCipheriv('chacha20', Uint8Array.from(key), iv);
  return [...cipher.update(Uint8Array.from(message)), ...cipher.final()];
}

describe('ChaCha20 trace', () => {
  it('keeps the steps and plays on the player', () => {
    for (const [nonce, counter, message] of [
      ['00 00 00 09 00 00 00 4a 00 00 00 00', '1', 'Attack at dawn'], // the page's default
      ['00 00 00 00 00 00 00 4a 00 00 00 00', '1', SUNSCREEN],
      ['00 00 00 09 00 00 00 4a 00 00 00 00', '1', ''],
    ]) {
      const { trace } = runChacha(RFC_KEY_TEXT, nonce, counter, message);
      const before = fingerprint(trace!.steps);
      expectTraceContract(chachaTrace(trace!), 'chacha20', trace!.steps.map(chachaPicture));
      expect(fingerprint(trace!.steps)).toBe(before);
    }
  });

  it('reproduces the RFC 8439 section 2.3.2 block, and Node agrees', () => {
    const nonce = bytes('00 00 00 09 00 00 00 4a 00 00 00 00');
    const expected = bytes(
      '10 f1 e7 e4 d1 3b 59 15 50 0f dd 1f a3 20 71 c4 c7 d1 f4 c7 33 c0 68 03 04 22 aa 9a c3 d4 6c 4e ' +
        'd2 82 64 46 07 9f aa 09 14 c2 d7 05 d9 8b 02 a2 b5 12 9c d1 de 16 4e b9 cb d0 83 e8 a2 50 3c 4e',
    );
    expect(nodeChacha(RFC_KEY, 1, nonce, Array(64).fill(0))).toEqual(expected);
    expect(chachaBlock(RFC_KEY, 1, nonce)).toEqual(expected);
    const { trace } = runChacha(RFC_KEY_TEXT, asHex(nonce), '1', '');
    expect(trace!.block).toEqual(expected);
    expect(chachaTrace(trace!).result.summary).toBe(`The 64 keystream bytes for counter 1 are ${asHex(expected)}.`);
  });

  it('reproduces the RFC 8439 section 2.4.2 sunscreen ciphertext, and Node agrees', () => {
    const nonce = bytes('00 00 00 00 00 00 00 4a 00 00 00 00');
    const expected = bytes(
      '6e 2e 35 9a 25 68 f9 80 41 ba 07 28 dd 0d 69 81 e9 7e 7a ec 1d 43 60 c2 0a 27 af cc fd 9f ae 0b ' +
        'f9 1b 65 c5 52 47 33 ab 8f 59 3d ab cd 62 b3 57 16 39 d6 24 e6 51 52 ab 8f 53 0c 35 9f 08 61 d8 ' +
        '07 ca 0d bf 50 0d 6a 61 56 a3 8e 08 8a 22 b6 5e 52 bc 51 4d 16 cc f8 06 81 8c e9 1a b7 79 37 36 ' +
        '5a f9 0b bf 74 a3 5b e6 b4 0b 8e ed f2 78 5e 42 87 4d',
    );
    expect(nodeChacha(RFC_KEY, 1, nonce, codesOf(SUNSCREEN))).toEqual(expected);
    const { trace } = runChacha(RFC_KEY_TEXT, asHex(nonce), '1', SUNSCREEN);
    expect(trace!.cipher).toEqual(expected);
    expect(chachaTrace(trace!).result.summary).toBe(`The ciphertext is ${asHex(expected)}.`);
  });

  it('agrees with Node for the default message and a random-looking key', () => {
    const nonce = bytes('00 00 00 09 00 00 00 4a 00 00 00 00');
    const { trace } = runChacha(RFC_KEY_TEXT, asHex(nonce), '1', 'Attack at dawn');
    expect(trace!.cipher).toEqual(nodeChacha(RFC_KEY, 1, nonce, codesOf('Attack at dawn')));
    const key = Array.from({ length: 32 }, (_, i) => (i * 73 + 41) & 255);
    const other = runChacha(asHex(key), asHex(nonce), '7', 'Hello, ChaCha').trace!;
    expect(other.cipher).toEqual(nodeChacha(key, 7, nonce, codesOf('Hello, ChaCha')));
  });

  it('counts all 80 quarter rounds and 20 rounds by the end', () => {
    const { trace } = runChacha(RFC_KEY_TEXT, '00 00 00 09 00 00 00 4a 00 00 00 00', '1', 'Attack at dawn');
    const log = chachaTrace(trace!);
    expect(log.result.stats).toEqual({ quarterRounds: 80, rounds: 20, keystreamBytes: 64 });
    // The last round step is round 20, and round 1's last line finishes the first round.
    expect(log.steps[15].counters).toMatchObject({ quarterRounds: 4, rounds: 1 });
    expect(log.steps.at(-1)!.a11y).toBe(trace!.steps.at(-1)!.note);
  });

  it('shows a message and no steps for empty or bad input', () => {
    expect(runChacha('', '00'.repeat(12), '1', 'hi').error).toMatch(/hex digits/);
    expect(runChacha('00'.repeat(31), '00'.repeat(12), '1', 'hi').error).toMatch(/exactly 32 bytes/);
    expect(runChacha(RFC_KEY_TEXT, '00'.repeat(11), '1', 'hi').error).toMatch(/exactly 12 bytes/);
    expect(runChacha(RFC_KEY_TEXT, '00'.repeat(12), 'x', 'hi').error).toMatch(/block counter/);
    expect(runChacha(RFC_KEY_TEXT, '00'.repeat(12), 'x', 'hi').trace).toBeUndefined();
  });
});
