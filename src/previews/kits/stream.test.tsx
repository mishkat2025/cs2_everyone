import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { parseHex } from '../../packs/stream/bytes';
import { chachaBlock, initialState, wordBytes } from '../../packs/stream/chacha';
import { BEST_TAPS, clock, runLfsr } from '../../packs/stream/lfsr';
import { runOtp } from '../../packs/stream/otp';
import { runRc4 } from '../../packs/stream/rc4';
import { MAX_FRAMES } from '../index';
import {
  CHACHA_COUNTER,
  CHACHA_KEY,
  CHACHA_NONCE,
  LFSR_MESSAGE,
  LFSR_SEED,
  LFSR_SIZE,
  OTP_MESSAGE,
  OTP_PAD,
  RC4_KEY,
  RC4_MESSAGE,
  RC4_SIZE,
  ids,
  kit,
  type ChachaFrame,
  type LfsrFrame,
  type OtpFrame,
  type Rc4Frame,
} from './stream';

const byteOf = (bits: number[]) => bits.reduce((value, bit) => value * 2 + bit, 0);

describe('the stream cipher previews', () => {
  it('draws the four stream cipher topics', () => {
    expect(ids).toEqual(['one-time-pad', 'lfsr', 'rc4', 'chacha20']);
  });

  it.each(ids)('%s: a short run that draws without an error, with only a few characters', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(html.replace(/<[^>]*>/g, '').length).toBeLessThanOrEqual(16);
    }
  });

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it('one-time-pad: the ciphertext bits appear one at a time and end as the pad\'s own answer', () => {
    const frames = kit.frames('one-time-pad') as OtpFrame[];
    const trace = runOtp(OTP_MESSAGE, OTP_PAD).trace!;
    expect(frames).toHaveLength(9);
    frames.forEach((frame, i) => {
      expect(frame.shown).toBe(i);
      expect(frame.at).toBe(i - 1);
    });
    const last = frames[frames.length - 1];
    expect(byteOf(last.cipher)).toBe(trace.cipher[0]);
    // Worked out separately: the letter's code XOR the pad byte.
    expect(byteOf(last.cipher)).toBe(OTP_MESSAGE.charCodeAt(0) ^ parseInt(OTP_PAD, 16));
    expect(byteOf(last.message)).toBe(OTP_MESSAGE.charCodeAt(0));
    expect(byteOf(last.pad)).toBe(parseInt(OTP_PAD, 16));
  });

  it('lfsr: every frame is one clock on, and the last has the whole keystream and the seed back', () => {
    const frames = kit.frames('lfsr') as LfsrFrame[];
    const trace = runLfsr(LFSR_SIZE, BEST_TAPS[LFSR_SIZE], LFSR_SEED, LFSR_MESSAGE).trace!;
    expect(trace.period).toBe(7);
    expect(frames).toHaveLength(trace.period + 2);
    expect(frames[0].register.join('')).toBe(LFSR_SEED);
    expect(frames[0].stream).toEqual([]);
    for (let t = 1; t <= trace.period; t++) {
      expect(frames[t].register).toEqual(clock(frames[t - 1].register, trace.taps));
      expect(frames[t].stream).toEqual(trace.stream.slice(0, t));
      expect(frames[t].clocks).toBe(t);
    }
    const last = frames[frames.length - 1];
    expect(last.back).toBe(true);
    expect(last.register.join('')).toBe(LFSR_SEED);
    expect(last.stream).toEqual(trace.stream);
  });

  it('rc4: the list stays a shuffle of 0 to 7, reaches the scheduled order, and picks the first keystream value', () => {
    const frames = kit.frames('rc4') as Rc4Frame[];
    const trace = runRc4(RC4_SIZE, RC4_KEY, RC4_MESSAGE).trace!;
    const inOrder = Array.from({ length: RC4_SIZE }, (_, v) => v);
    expect(frames[0].s).toEqual(inOrder);
    for (const frame of frames) expect([...frame.s].sort((a, b) => a - b)).toEqual(inOrder);
    // The last frame of the key schedule is the third from the end: after it come the generator's two steps.
    expect(frames[frames.length - 3].s).toEqual(trace.scheduled);
    const last = frames[frames.length - 1];
    expect(last.t).toBeDefined();
    expect(last.s[last.t!]).toBe(trace.keystream[0]);
    expect(last.s[last.t!] ^ Number(RC4_MESSAGE)).toBe(trace.cipher[0]);
  });

  it('chacha20: starts from the RFC 8439 state and ends on the block function\'s own keystream', () => {
    const frames = kit.frames('chacha20') as ChachaFrame[];
    const key = parseHex(CHACHA_KEY, 'the key').bytes!;
    const nonce = parseHex(CHACHA_NONCE, 'the nonce').bytes!;
    expect(frames[0].words).toEqual(initialState(key, Number(CHACHA_COUNTER), nonce));
    expect(frames[0].cells.filter((cell) => cell === 'key')).toHaveLength(8);
    const last = frames[frames.length - 1];
    expect(last.words.flatMap(wordBytes)).toEqual(chachaBlock(key, Number(CHACHA_COUNTER), nonce));
    // RFC 8439 section 2.3.2: the first word of the block is e4e7f110.
    expect(last.words[0]).toBe(0xe4e7f110);
    expect(last.cells.every((cell) => cell === 'stream')).toBe(true);
    // Each column of round 1 changes exactly its own four words.
    for (let column = 0; column < 4; column++) {
      const changed = frames[1 + column].cells.flatMap((cell, k) => (cell === 'changed' ? [k] : []));
      expect(changed).toEqual([column, column + 4, column + 8, column + 12]);
    }
    expect(frames[5].cells.flatMap((cell, k) => (cell === 'changed' ? [k] : []))).toEqual([0, 5, 10, 15]);
  });
});
