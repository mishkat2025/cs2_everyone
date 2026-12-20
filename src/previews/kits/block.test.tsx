import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { aesCipher, encryptBlock } from '../../packs/block/aes';
import { blocksOf, bytesOfText, hexOf, parseHex } from '../../packs/block/bytes';
import { encryptMode, pkcs7Pad } from '../../packs/block/modes';
import { bitsOf, encrypt as sdesEncrypt, quick, roundKeys, text } from '../../packs/block/sdes';
import { MAX_FRAMES } from '../index';
import {
  AES_BLOCK,
  AES_KEY,
  MODES_IV,
  MODES_KEY,
  MODES_MESSAGE,
  SDES_BLOCK,
  SDES_KEY,
  drawn,
  ids,
  kit,
  type AesFrame,
  type ModesFrame,
  type SdesFrame,
} from './block';

const bytes = (hex: string) => parseHex(hex, 'value').bytes!;
/** What a picture says in words: its markup with the tags taken out. */
const textIn = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the block cipher previews', () => {
  it('draws the three block cipher topics', () => {
    expect(ids).toEqual(['s-des', 'aes', 'block-modes']);
  });

  it.each(ids)('%s: a short run that draws without an error', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textIn(html).length).toBeLessThanOrEqual(16);
    }
  });

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it('s-des starts on the plaintext, makes both round keys and ends on the cipher\'s own ciphertext', () => {
    const frames = kit.frames('s-des') as SdesFrame[];
    const last = frames[frames.length - 1];
    expect(text(frames[0].bits)).toBe(SDES_BLOCK);
    expect(frames[0].k1).toBeUndefined();
    expect(last.final).toBe(true);
    expect(text(last.bits)).toBe(sdesEncrypt(SDES_KEY, SDES_BLOCK));
    // The second, shorter version of the cipher agrees.
    expect(last.bits).toEqual(quick(bitsOf(SDES_KEY), bitsOf(SDES_BLOCK)));
    const keys = roundKeys(bitsOf(SDES_KEY));
    expect(last.k1).toEqual(keys.k1);
    expect(last.k2).toEqual(keys.k2);
    // The eight bits of the last picture are the ciphertext, read left to right.
    expect(textIn(renderToString(<kit.Picture frame={last} />))).toBe(sdesEncrypt(SDES_KEY, SDES_BLOCK));
  });

  it('s-des: a round changes only the left half, and the swap only moves the halves', () => {
    const frames = kit.frames('s-des') as SdesFrame[];
    const rounds = frames.flatMap((frame, i) => (frame.mark === 'left' ? [i] : []));
    expect(rounds).toHaveLength(2);
    expect(frames[rounds[0]].using).toBe('K1');
    expect(frames[rounds[1]].using).toBe('K2');
    for (const i of rounds) expect(frames[i].bits.slice(4)).toEqual(frames[i - 1].bits.slice(4));
    const swap = frames.findIndex((frame) => frame.swapped);
    expect(swap).toBeGreaterThan(rounds[0]);
    expect(swap).toBeLessThan(rounds[1]);
    expect(frames[swap].bits).toEqual([...frames[swap - 1].bits.slice(4), ...frames[swap - 1].bits.slice(0, 4)]);
  });

  it('aes starts empty, loads the block and ends on the ciphertext of FIPS 197, appendix B', () => {
    const frames = kit.frames('aes') as AesFrame[];
    const last = frames[frames.length - 1];
    expect(frames[0].cells).toBeUndefined();
    expect(frames[1].op).toBe('load');
    expect(frames[1].cells).toEqual(bytes(AES_BLOCK));
    expect(last.op).toBe('output');
    expect(last.cells).toEqual(encryptBlock(bytes(AES_KEY), bytes(AES_BLOCK)));
    expect(hexOf(last.cells!)).toBe('3925841d02dc09fbdc118597196a0b32');
    // The run passes through the four operations of round 1, in order.
    expect(frames.map((frame) => frame.op)).toEqual(['start', 'load', 'add', 'sub', 'shift', 'mix', 'add', 'add', 'output']);
  });

  it('aes: ShiftRows leaves the top row of the state alone', () => {
    const frames = kit.frames('aes') as AesFrame[];
    const shift = frames.find((frame) => frame.op === 'shift')!;
    for (const i of [0, 4, 8, 12]) expect(shift.changed[i]).toBe(false);
    expect(shift.changed.some(Boolean)).toBe(true);
  });

  it('block-modes: ECB repeats a ciphertext block, CBC does not, and both match the modes\' own output', () => {
    const frames = kit.frames('block-modes') as ModesFrame[];
    const cipher = aesCipher(bytes(MODES_KEY));
    const padded = pkcs7Pad(bytesOfText(MODES_MESSAGE));
    const iv = bytes(MODES_IV);

    expect(frames[0]).toMatchObject({ mode: 'ecb', known: 0 });
    expect(frames[0].plain).toEqual(blocksOf(padded).map(drawn));

    const ecb = frames.filter((frame) => frame.mode === 'ecb').pop()!;
    expect(ecb.finished).toBe(true);
    expect(ecb.cipher).toEqual(blocksOf(encryptMode('ecb', cipher, padded, iv)).map(drawn));
    expect(ecb.leak).toEqual([true, true, false]);

    const last = frames[frames.length - 1];
    expect(last).toMatchObject({ mode: 'cbc', finished: true, known: 3 });
    expect(last.cipher).toEqual(blocksOf(encryptMode('cbc', cipher, padded, iv)).map(drawn));
    expect(last.leak).toEqual([false, false, false]);

    // Blocks appear one at a time, and the picture at rest (the middle frame) is ECB giving the repeat away.
    const ecbFrames = frames.filter((frame) => frame.mode === 'ecb');
    expect(ecbFrames.map((frame) => frame.known)).toEqual([0, 1, 2, 3, 3]);
    expect(frames[Math.floor(frames.length / 2)]).toBe(ecb);
  });
});
