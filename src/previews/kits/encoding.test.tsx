import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { encodeBytes } from '../../packs/encoding/base64';
import { GENERATORS, crcOf, remainderOf } from '../../packs/encoding/crc';
import { encode } from '../../packs/encoding/hamming';
import { hide, makePicture, reveal } from '../../packs/encoding/stego';
import { MAX_FRAMES } from '../index';
import {
  B64_TEXT,
  CRC_FLIPS,
  CRC_MESSAGE,
  HAMMING_DATA,
  HAMMING_FLIPS,
  PARITY_BYTE,
  PARITY_FLIPS,
  STEGO_MESSAGE,
  STEGO_PICTURE,
  ids,
  kit,
  type Base64Frame,
  type CrcFrame,
  type HammingFrame,
  type ParityFrame,
  type StegoFrame,
} from './encoding';

const framesOf = <T,>(id: string) => kit.frames(id) as T[];
const lastOf = <T,>(id: string) => {
  const frames = framesOf<T>(id);
  return frames[frames.length - 1];
};
/** The characters a picture shows, with the tags taken out. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the encoding previews', () => {
  it('draws the five topics of the pack', () => {
    expect(ids).toEqual(['base64', 'steganography', 'check-digits', 'crc', 'hamming-code']);
  });

  it.each(ids)('%s: a short run that draws without an error and with few characters', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textOf(html).length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: every box is at least 2 units wide and inside the picture', (id) => {
    for (const frame of kit.frames(id)!) {
      const html = renderToString(<kit.Picture frame={frame} />);
      const boxes = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)];
      expect(boxes.length).toBeGreaterThan(3);
      for (const [, x, y, w, h] of boxes.map((box) => box.map(Number))) {
        expect(w).toBeGreaterThanOrEqual(2);
        expect(h).toBeGreaterThanOrEqual(2);
        expect(x + w).toBeLessThanOrEqual(80);
        expect(y + h).toBeLessThanOrEqual(56);
      }
    }
  });

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });
});

describe('the encoding previews come from the topics\' own steps', () => {
  it('base64 starts with nothing written and ends with the encoder\'s four characters', () => {
    const frames = framesOf<Base64Frame>('base64');
    const answer = encodeBytes(new TextEncoder().encode(B64_TEXT));
    expect(frames[0].shown).toBe(0);
    expect(frames[0].taken).toBe(false);
    const last = frames[frames.length - 1];
    expect(last.bytes.join('')).toBe(B64_TEXT);
    expect(last.shown).toBe(answer.length);
    expect(last.chars.join('')).toBe(answer);
    // The 24 bits are the three bytes written out.
    expect(last.bits.join('')).toBe([...B64_TEXT].map((ch) => ch.charCodeAt(0).toString(2).padStart(8, '0')).join(''));
    // The characters appear one at a time, in order.
    for (let i = 1; i < frames.length; i++) expect(frames[i].shown).toBeGreaterThanOrEqual(frames[i - 1].shown);
    expect(renderToString(<kit.Picture frame={last} />)).toContain(`>${answer[0]}<`);
  });

  it('steganography ends with the message read back out of the changed picture', () => {
    const frames = framesOf<StegoFrame>('steganography');
    const cover = makePicture(STEGO_PICTURE);
    const stego = hide(cover, STEGO_MESSAGE);
    const last = frames[frames.length - 1];
    expect(frames[0].cells.every((cell) => cell.state === 'cover')).toBe(true);
    expect(frames[0].cells.map((cell) => cell.bit)).toEqual(cover.slice(0, 24).map((value) => value & 1));
    expect(frames[0].out).toEqual([]);
    expect(last.out.slice(1).join('')).toBe(reveal(stego));
    expect(last.out[0]).toBe(String(STEGO_MESSAGE.length));
    expect(last.out).toEqual(last.hidden);
    expect(last.cells.map((cell) => cell.bit)).toEqual(stego.slice(0, 24).map((value) => value & 1));
    expect(last.cells.filter((cell) => cell.state === 'changed').length).toBe(stego.filter((value, i) => value !== cover[i]).length);
  });

  it('check-digits ends with the damaged nine bits and the receiver refusing them', () => {
    const frames = framesOf<ParityFrame>('check-digits');
    const data = [...PARITY_BYTE.charCodeAt(0).toString(2).padStart(8, '0')].map(Number);
    const parity = data.reduce((a, b) => a + b, 0) % 2;
    const received = [...data, parity].map((bit, i) => (PARITY_FLIPS.includes(i) ? 1 - bit : bit));
    expect(frames[0].bits.slice(0, 8)).toEqual(data);
    expect(frames[0].hasParity).toBe(false);
    const appended = frames.find((frame) => frame.hasParity)!;
    expect(appended.bits).toEqual([...data, parity]);
    const last = frames[frames.length - 1];
    expect(last.bits).toEqual(received);
    expect(last.flips).toEqual(PARITY_FLIPS);
    // An odd number of 1s arrives, so even parity notices.
    expect(received.reduce((a, b) => a + b, 0) % 2).toBe(1);
    expect(last.verdict).toBe('refused');
  });

  it('crc shows the sender\'s check value, and ends on the receiver\'s remainder', () => {
    const frames = framesOf<CrcFrame>('crc');
    const generator = GENERATORS.find((one) => one.id === 'crc3')!.bits;
    const message = [...CRC_MESSAGE].map(Number);
    const check = crcOf(message, generator);
    const codeword = [...message, ...check];
    const received = codeword.map((bit, i) => (CRC_FLIPS.includes(i) ? 1 - bit : bit));
    const remainder = remainderOf(received, generator);
    expect(frames[0].bits).toEqual([...message, ...check.map(() => 0)]);
    expect(frames.some((frame) => frame.bits.join('') === codeword.join(''))).toBe(true);
    expect(frames.some((frame) => frame.bits.join('') === received.join('') && frame.tones[CRC_FLIPS[0]] === 'danger')).toBe(true);
    const last = frames[frames.length - 1];
    expect(last.bits.slice(message.length)).toEqual(remainder);
    expect(last.generator).toEqual(generator);
    // The flip leaves something over, so the last three boxes are red.
    expect(remainder.some((bit) => bit === 1)).toBe(true);
    expect(last.tones.slice(message.length)).toEqual(['danger', 'danger', 'danger']);
  });

  it('hamming-code ends with the sent code word restored and the flipped position marked', () => {
    const frames = framesOf<HammingFrame>('hamming-code');
    const word = encode([...HAMMING_DATA].map(Number)).slice(1);
    const flipped = HAMMING_FLIPS[0];
    // First only the four data bits are in.
    expect(frames[0].bits).toEqual([-1, -1, word[2], -1, word[4], word[5], word[6]]);
    const damaged = word.map((bit, i) => (i === flipped - 1 ? 1 - bit : bit));
    expect(frames.some((frame) => frame.bits.join('') === damaged.join('') && frame.tones[flipped - 1] === 'danger')).toBe(true);
    // The failing groups are exactly the ones that add up to the flipped position: 5 = 1 + 4.
    const checked = frames.filter((frame) => frame.bits.join('') === damaged.join('')).pop()!;
    expect(checked.groups).toEqual(['danger', 'done', 'danger']);
    const last = lastOf<HammingFrame>('hamming-code');
    expect(last.bits).toEqual(word);
    expect(last.tones[flipped - 1]).toBe('done');
    expect(last.groups).toEqual(['done', 'done', 'done']);
  });
});
