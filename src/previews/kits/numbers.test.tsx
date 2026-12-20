import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { toBase } from '../../packs/numbers/bases';
import { isqrt } from '../../packs/numbers/bisection';
import { gcd } from '../../packs/numbers/euclid';
import { modPowBig } from '../../packs/numbers/fastPower';
import { primesUpTo } from '../../packs/numbers/sieve';
import { bitsOf, decode, encode } from '../../packs/numbers/twos';
import { MAX_FRAMES } from '../index';
import { BASES_VALUE, BISECT_N, EUCLID, POWER, SIEVE_LIMIT, TWOS, ids, kit, type NumbersFrame } from './numbers';

const framesOf = <K extends NumbersFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as NumbersFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<NumbersFrame, { kind: K }>[];
};
const draw = (frame: unknown) => renderToString(<kit.Picture frame={frame} />);

describe('the numbers kit', () => {
  it('draws the six numbers topics and nothing else', () => {
    expect(ids).toEqual(['sieve-of-eratosthenes', 'euclid-gcd', 'fast-exponentiation', 'number-bases', 'twos-complement', 'binary-search-answer']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
    expect(kit.frames('toString')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = draw(frame);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      const text = html.replace(/<[^>]*>/g, '');
      expect(text.length).toBeLessThanOrEqual(16);
    }
    // The run is the same every time.
    expect(kit.frames(id)).toEqual(frames);
  });

  it('keeps every step of each run: none is lost to sampling', () => {
    expect(ids.map((id) => kit.frames(id)!.length)).toEqual([8, 7, 9, 8, 9, 7]);
  });

  it.each(ids)('%s: every shape is inside the picture and big enough to see, and the picture changes', (id) => {
    const drawn = kit.frames(id)!.map(draw);
    const number = (tag: string, name: string) => Number(new RegExp(` ${name}="([^"]*)"`).exec(tag)![1]);
    for (const html of drawn) {
      const rects = html.match(/<rect [^>]*>/g) ?? [];
      const circles = html.match(/<circle [^>]*>/g) ?? [];
      expect(rects.length).toBeGreaterThanOrEqual(1);
      for (const rect of rects) {
        const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((name) => number(rect, name));
        expect(w).toBeGreaterThanOrEqual(2);
        expect(h).toBeGreaterThanOrEqual(2);
        expect(x).toBeGreaterThanOrEqual(6);
        expect(y).toBeGreaterThanOrEqual(6);
        expect(x + w).toBeLessThanOrEqual(74 + 1e-9);
        expect(y + h).toBeLessThanOrEqual(50 + 1e-9);
      }
      for (const circle of circles) {
        const [cx, cy, r] = ['cx', 'cy', 'r'].map((name) => number(circle, name));
        expect(cx - r).toBeGreaterThanOrEqual(6);
        expect(cx + r).toBeLessThanOrEqual(74);
        expect(cy - r).toBeGreaterThanOrEqual(6);
        expect(cy + r).toBeLessThanOrEqual(50);
      }
      for (const text of html.match(/<text [^>]*>/g) ?? []) expect(number(text, 'font-size')).toBeGreaterThanOrEqual(7);
    }
    // No two frames next to each other draw the same picture.
    for (let i = 1; i < drawn.length; i++) expect(drawn[i]).not.toBe(drawn[i - 1]);
  });
});

describe('the pictures come from the topics\' own steps', () => {
  it('sieve: starts with nothing crossed off and ends with exactly the primes in green', () => {
    const frames = framesOf('sieve-of-eratosthenes', 'sieve');
    expect(frames[0].cells).toHaveLength(SIEVE_LIMIT + 1);
    expect(frames[0].cells.slice(2).every((cell) => cell === 'open')).toBe(true);
    const last = frames[frames.length - 1];
    const primes = last.cells.flatMap((cell, n) => (cell === 'prime' ? [n] : []));
    expect(primes).toEqual(primesUpTo(SIEVE_LIMIT));
    expect(last.cells.filter((cell) => cell === 'open')).toEqual([]);
    // A number that has been crossed off stays crossed off.
    for (let i = 1; i < frames.length; i++) frames[i - 1].cells.forEach((cell, n) => cell === 'crossed' && expect(frames[i].cells[n]).toBe('crossed'));
    // Whatever is crossed off in a frame is a multiple of the number the loop is on.
    for (const frame of frames) for (const n of frame.crossedNow) expect(n % frame.p).toBe(0);
  });

  it('euclid: the squares tile the whole rectangle, and the last ones have the gcd as their side', () => {
    const frames = framesOf('euclid-gcd', 'euclid');
    expect(frames[0].squares).toEqual([]);
    expect(frames[0].rest).toEqual({ x: 0, y: 0, w: EUCLID.a, h: EUCLID.b });
    const last = frames[frames.length - 1];
    expect(last.done).toBe(true);
    const answer = gcd(EUCLID.a, EUCLID.b);
    const smallest = last.squares.filter((square) => square.division === last.lastDivision);
    expect(smallest.length).toBeGreaterThan(0);
    for (const square of smallest) expect(square.side).toBe(answer);
    expect(last.squares.reduce((area, square) => area + square.side ** 2, 0)).toBe(EUCLID.a * EUCLID.b);
    expect(last.rest.w * last.rest.h).toBe(0);
    // In every frame the squares and what is left make up the rectangle, and one more square is cut each time.
    frames.forEach((frame, i) => {
      expect(frame.squares.reduce((area, square) => area + square.side ** 2, 0) + frame.rest.w * frame.rest.h).toBe(EUCLID.a * EUCLID.b);
      if (i > 0 && !frame.done) expect(frame.squares.length).toBe(frames[i - 1].squares.length + 1);
    });
  });

  it('fast exponentiation: every frame holds base^reached mod m, and the last one the full power', () => {
    const frames = framesOf('fast-exponentiation', 'power');
    const [base, modulus] = [BigInt(POWER.base), BigInt(POWER.modulus)];
    expect(frames[0]).toMatchObject({ op: 'start', result: 1, reached: 0, bits: POWER.exponent.toString(2) });
    for (const frame of frames) expect(frame.result).toBe(Number(modPowBig(base, BigInt(frame.reached), modulus)));
    const last = frames[frames.length - 1];
    expect(last.op).toBe('done');
    expect(last.reached).toBe(POWER.exponent);
    expect(last.result).toBe(Number(modPowBig(base, BigInt(POWER.exponent), modulus)));
    expect(draw(last)).toContain(`>${last.result}<`);
  });

  it('number bases: the bits fill from the right and end as the number in binary, with its hex digit', () => {
    const frames = framesOf('number-bases', 'bases');
    expect(frames[0].shown).toBe(BASES_VALUE);
    expect(frames[0].bits.every((bit) => bit === null)).toBe(true);
    expect(frames[0].hex).toEqual([null]);
    const last = frames[frames.length - 1];
    expect(last.done).toBe(true);
    expect(last.shown).toBe(BASES_VALUE);
    expect([...last.bits].reverse().join('')).toBe(toBase(BASES_VALUE, 2).padStart(last.bits.length, '0'));
    expect([...last.hex].reverse().join('')).toBe(toBase(BASES_VALUE, 16));
    // While dividing, the number shown and the bits found so far always add back up to the value.
    for (const frame of frames) {
      if (frame.focusBit < 0) continue;
      const found = frame.bits.reduce<number>((sum, bit, k) => sum + (bit ?? 0) * 2 ** k, 0);
      expect(frame.shown * 2 ** (frame.focusBit + 1) + found).toBe(BASES_VALUE);
    }
  });

  it('twos complement: b is stored as the pattern for -3, and the sum row ends as the pattern for 5 + (-3)', () => {
    const frames = framesOf('twos-complement', 'twos');
    const last = frames[frames.length - 1];
    expect(last.done).toBe(true);
    expect(last.overflow).toBe(false);
    expect(last.a).toEqual(bitsOf(encode(TWOS.a, TWOS.width), TWOS.width));
    expect(last.b).toEqual(bitsOf(encode(TWOS.b, TWOS.width), TWOS.width));
    const pattern = last.sum.reduce<number>((sum, bit, k) => sum + bit! * 2 ** k, 0);
    expect(decode(pattern, TWOS.width)).toBe(TWOS.a + TWOS.b);
    // The working for the negative number is all there: its size, every bit flipped, then one added.
    const working = frames.filter((frame) => frame.writing === 'b').map((frame) => [...frame.b].reverse().join(''));
    expect(working).toEqual(['0011', '1100', '1101']);
    // The sum is written one bit at a time, from the right.
    const adding = frames.filter((frame) => frame.focus >= 0);
    expect(adding.map((frame) => frame.focus)).toEqual([0, 1, 2, 3]);
    for (const frame of adding) expect(frame.sum.map((bit) => bit !== null)).toEqual(frame.sum.map((_, k) => k <= frame.focus));
  });

  it('bisection: the range always holds the root and ends one wide, at the integer square root', () => {
    const frames = framesOf('binary-search-answer', 'bisect');
    expect(frames[0]).toMatchObject({ low: 0, high: BISECT_N + 1, mid: null });
    for (const frame of frames) {
      expect(frame.low ** 2).toBeLessThanOrEqual(BISECT_N);
      expect(frame.high ** 2).toBeGreaterThan(BISECT_N);
      if (frame.mid !== null) {
        expect(frame.mid).toBe(Math.floor((frame.low + frame.high) / 2));
        expect(frame.fits).toBe(frame.mid ** 2 <= BISECT_N);
      }
    }
    const last = frames[frames.length - 1];
    expect(last.done).toBe(true);
    expect(last.low).toBe(Number(isqrt(BigInt(BISECT_N))));
    expect(last.high).toBe(last.low + 1);
    expect(draw(last)).toContain(`>${last.low}<`);
  });
});
