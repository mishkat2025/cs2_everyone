import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { columnar } from '../../ciphers/columnar';
import { keyedTransposition } from '../../ciphers/keyedTransposition';
import { buildSquare, playfair } from '../../ciphers/playfair';
import { railFence } from '../../ciphers/railFence';
import { MAX_FRAMES } from '../index';
import { COLUMNAR, KEYED, PLAYFAIR, RAIL_FENCE, ids, kit, type GridFrame, type PermFrame, type SquareFrame } from './ciphers2';

/** The characters a picture shows, with the tags taken out. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the previews for Playfair and the transposition ciphers', () => {
  it('draws the four topics it says it does', () => {
    expect(ids).toEqual(['playfair', 'rail-fence', 'columnar', 'keyed-transposition']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with few characters', (id) => {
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

  it('playfair: the pairs spell the cipher\'s own answer, and the orange cells hold those letters', () => {
    const frames = kit.frames('playfair') as SquareFrame[];
    const answer = playfair.run(PLAYFAIR.text, PLAYFAIR.key, 'encrypt').output;
    const square = buildSquare(PLAYFAIR.key.keyword);
    expect(frames[0].inPos).toEqual([]);
    expect(frames.map((frame) => frame.result).join('')).toBe(answer);
    expect(frames.map((frame) => frame.input).join('')).toBe(PLAYFAIR.text);
    for (const frame of frames.slice(1)) {
      expect(frame.inPos.map(([r, c]) => square[r * 5 + c]).join('')).toBe(frame.input.toLowerCase());
      expect(frame.outPos.map(([r, c]) => square[r * 5 + c]).join('')).toBe(frame.result.toLowerCase());
    }
    // The last picture shows the last pair and what it turned into.
    expect(textOf(renderToString(<kit.Picture frame={frames[frames.length - 1]} />))).toBe(PLAYFAIR.text.slice(-2) + answer.slice(-2));
  });

  it.each([
    ['rail-fence', railFence, RAIL_FENCE],
    ['columnar', columnar, COLUMNAR],
  ] as const)('%s: the bottom row ends as the cipher\'s own answer', (id, cipher, input) => {
    const frames = kit.frames(id) as GridFrame[];
    const answer = cipher.run(input.text, input.key, 'encrypt').output;
    // Nothing is written at the start.
    expect(frames[0].letters.every((letter) => !letter.written && letter.place < 0)).toBe(true);
    expect(frames[0].letters).toHaveLength(input.text.length);
    const last = frames[frames.length - 1];
    const read = [...last.letters].sort((a, b) => a.place - b.place);
    expect(read.map((letter) => letter.place)).toEqual(read.map((_, i) => i));
    expect(read.map((letter) => letter.ch).join('')).toBe(answer);
    expect(textOf(renderToString(<kit.Picture frame={last} />)).split('').sort().join('')).toBe(answer.split('').sort().join(''));
    // A letter is written before it is read, and once read it stays in its place.
    frames.forEach((frame, f) => {
      frame.letters.forEach((letter, i) => {
        if (letter.place >= 0) expect(letter.written).toBe(true);
        if (f > 0 && frames[f - 1].letters[i].place >= 0) expect(letter.place).toBe(frames[f - 1].letters[i].place);
      });
    });
  });

  it('every shape stays inside the picture, in every frame', () => {
    for (const id of ids) {
      for (const frame of kit.frames(id)!) {
        const html = renderToString(<kit.Picture frame={frame} />);
        // A box is a group that may be moved, with a rectangle inside it.
        for (const [, dx = '0', dy = '0', x, y, w, h] of html.matchAll(
          /<g class="preview-move" style="(?:transform:translate\(([\d.]+)px, ?([\d.]+)px\);)?opacity:[\d.]+"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g,
        )) {
          expect(Number(w)).toBeGreaterThanOrEqual(2);
          expect(Number(h)).toBeGreaterThanOrEqual(2);
          expect(Number(dx) + Number(x)).toBeGreaterThanOrEqual(6);
          expect(Number(dy) + Number(y)).toBeGreaterThanOrEqual(6);
          expect(Number(dx) + Number(x) + Number(w)).toBeLessThanOrEqual(74.001);
          expect(Number(dy) + Number(y) + Number(h)).toBeLessThanOrEqual(50.001);
        }
        expect(html).toMatch(/<rect x=/);
      }
    }
  });

  it('the answers are the ones worked out by hand', () => {
    expect(playfair.run(PLAYFAIR.text, PLAYFAIR.key, 'encrypt').output).toBe('BMTLUL');
    expect(railFence.run(RAIL_FENCE.text, RAIL_FENCE.key, 'encrypt').output).toBe('CEIHRP');
    expect(columnar.run(COLUMNAR.text, COLUMNAR.key, 'encrypt').output).toBe('CHIEPR');
    expect(keyedTransposition.run(KEYED.text, KEYED.key, 'encrypt').output).toBe('DCESO');
  });

  it.each([
    ['rail-fence', railFence, RAIL_FENCE],
    ['columnar', columnar, COLUMNAR],
    ['keyed-transposition', keyedTransposition, KEYED],
  ] as const)('%s: the drawn bottom row, read left to right, is the cipher\'s own answer', (id, cipher, input) => {
    const frames = kit.frames(id)!;
    const html = renderToString(<kit.Picture frame={frames[frames.length - 1]} />);
    const drawn = [...html.matchAll(/translate\(([\d.]+)px, ?([\d.]+)px\).*?<text[^>]*>([^<]*)<\/text>/g)].map(([, x, y, ch]) => ({ x: Number(x), y: Number(y), ch }));
    expect(drawn).toHaveLength(input.text.length);
    // All in one row, below the grid.
    expect(new Set(drawn.map((one) => one.y)).size).toBe(1);
    expect(drawn[0].y).toBeGreaterThan(35);
    expect(drawn.sort((a, b) => a.x - b.x).map((one) => one.ch).join('')).toBe(cipher.run(input.text, input.key, 'encrypt').output);
  });

  it('playfair: the drawn square colours exactly the cells the cipher names', () => {
    const frames = kit.frames('playfair') as SquareFrame[];
    const steps = playfair.run(PLAYFAIR.text, PLAYFAIR.key, 'encrypt').steps as { inPos: number[][]; outPos: number[][]; rule: string }[];
    expect(steps.map((step) => step.rule)).toEqual(['rectangle', 'row', 'column']);
    frames.slice(1).forEach((frame, i) => {
      const html = renderToString(<kit.Picture frame={frame} />);
      // The 25 outer cells come first, in row order, each followed by its inner cell.
      const cells = [...html.matchAll(/<rect [^>]*width="8" height="8"[^>]*class="preview-colour (fill-[a-z]+)"/g)].map((m) => m[1]);
      expect(cells).toHaveLength(25);
      const blue = cells.flatMap((tone, at) => (tone === 'fill-plain' ? [at] : []));
      expect(blue).toEqual(steps[i].inPos.map(([r, c]) => r * 5 + c).sort((a, b) => a - b));
      const inner = [...html.matchAll(/opacity:([01])"><rect [^>]*width="4" height="4"/g)].map((m) => m[1]);
      const orange = cells.flatMap((tone, at) => (tone === 'fill-cipher' || inner[at] === '1' ? [at] : []));
      expect(orange).toEqual(steps[i].outPos.map(([r, c]) => r * 5 + c).sort((a, b) => a - b));
    });
  });

  it('rail-fence: the letters sit on a zigzag', () => {
    const frames = kit.frames('rail-fence') as GridFrame[];
    expect(frames[0].rows).toBe(3);
    expect(frames[0].letters.map((letter) => letter.r)).toEqual([0, 1, 2, 1, 0, 1]);
  });

  it('keyed-transposition: the bottom row ends as the cipher\'s own answer', () => {
    const frames = kit.frames('keyed-transposition') as PermFrame[];
    const trace = keyedTransposition.run(KEYED.text, KEYED.key, 'encrypt');
    expect(frames[0].letters.map((letter) => letter.ch).join('')).toBe(KEYED.text);
    expect(frames[0].letters.every((letter) => letter.to < 0)).toBe(true);
    const last = frames[frames.length - 1];
    const moved = last.letters.map((letter, from) => ({ ...letter, from })).sort((a, b) => a.to - b.to);
    expect(moved.map((letter) => letter.ch).join('')).toBe(trace.output);
    // Each output position takes the input position the key names.
    expect(moved.map((letter) => letter.from + 1)).toEqual(KEYED.key.key.split(' ').map(Number));
  });
});
