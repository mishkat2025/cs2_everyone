import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MAX_FRAMES } from '../index';
import { bucketSort } from '../../packs/sorting/bucketSort';
import { countingSort } from '../../packs/sorting/countingSort';
import type { DistributionSort } from '../../packs/sorting/distribution';
import { radixSort } from '../../packs/sorting/radixSort';
import { RUNS, ids, kit, type CardAt, type SortingFrame } from './sorting';

/** The sorts the topic pages use, imported here apart from the kit. */
const SORTS: Record<string, DistributionSort> = { 'counting-sort': countingSort, 'radix-sort': radixSort, 'bucket-sort': bucketSort };

const framesOf = (id: string) => kit.frames(id) as SortingFrame[];
/** The sort's own steps, obtained apart from the kit. */
const stepsOf = (id: string) => SORTS[id].run(RUNS[id].input, RUNS[id].option);
const inOrder = (values: number[]) => [...values].sort((x, y) => x - y);
/** The values of the cards that are in the array, left to right. */
const arrayOf = (cards: CardAt[]) =>
  cards
    .filter((card) => card.where === 'array')
    .sort((a, b) => a.at - b.at)
    .map((card) => card.value);
/** The characters a picture shows, with the tags taken away. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the sorting kit', () => {
  it('draws the three sorts that do not compare, and nothing else', () => {
    expect(ids).toEqual(['counting-sort', 'radix-sort', 'bucket-sort']);
    expect(Object.keys(RUNS)).toEqual(ids);
    for (const id of ids) expect(RUNS[id].sort).toBe(SORTS[id]);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
    const frames = framesOf(id);
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textOf(html).length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: every card stays inside the picture\'s padding and no two cards overlap', (id) => {
    const frames = framesOf(id);
    const width = frames[0].kind === 'counting' ? 12 : 10;
    let moved = 0;
    let before = '';
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      const places = [...html.matchAll(/translate\(([\d.]+)px, ?([\d.]+)px\)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
      expect(places).toHaveLength(RUNS[id].input.length);
      for (const place of places) {
        expect(place.x).toBeGreaterThanOrEqual(6);
        expect(place.x + width).toBeLessThanOrEqual(74);
        expect(place.y).toBeGreaterThanOrEqual(6);
        expect(place.y + 10).toBeLessThanOrEqual(50);
      }
      places.forEach((a, i) =>
        places.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= 10).toBe(true)),
      );
      if (html !== before) moved++;
      before = html;
    }
    // The picture changes from every frame to the next.
    expect(moved).toBe(frames.length);
  });

  it.each(ids)('%s starts with the unsorted input and ends with the sort\'s own answer, all marked done', (id) => {
    const frames = framesOf(id);
    const { input } = RUNS[id];
    const steps = stepsOf(id);
    const answer = steps[steps.length - 1].values;
    expect(answer).toEqual(inOrder(input));

    const first = frames[0];
    expect(arrayOf(first.cards)).toEqual(input);
    expect(first.cards.every((card) => card.tone === 'idle')).toBe(true);

    const last = frames[frames.length - 1];
    expect(arrayOf(last.cards)).toEqual(answer);
    expect(last.cards.every((card) => card.tone === 'done')).toBe(true);

    // Every frame holds the same cards, each in a place of its own.
    for (const frame of frames) {
      expect(frame.cards.map((card) => card.id)).toEqual(input.map((_, i) => i));
      expect(frame.cards.map((card) => card.value)).toEqual(input);
      expect(new Set(frame.cards.map((card) => `${card.where} ${card.at} ${card.depth}`)).size).toBe(input.length);
    }
  });

  it.each(ids)('%s: every frame is one of the sort\'s own steps, in order', (id) => {
    const steps = stepsOf(id);
    let from = 0;
    for (const frame of framesOf(id)) {
      const at = steps.findIndex((step, i) => {
        if (i < from) return false;
        const cards = [
          ...step.array.map((card, slot) => card && `${card.id} array ${slot}`),
          ...(step.output ?? []).map((card, slot) => card && `${card.id} output ${slot}`),
          ...(step.buckets ?? []).flatMap((bucket, b) => bucket.cards.map((card, depth) => `${card.id} bucket ${b} ${depth}`)),
        ].filter(Boolean);
        const mine = frame.cards.map((card) => (card.where === 'bucket' ? `${card.id} bucket ${card.at} ${card.depth}` : `${card.id} ${card.where} ${card.at}`));
        const table = frame.kind === 'counting' ? frame.counts.map((cell) => cell.value) : [];
        return [...cards].sort().join() === [...mine].sort().join() && table.join() === (frame.kind === 'counting' ? step.counts!.cells.map((cell) => cell.value).join() : '');
      });
      expect(at).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
  });

  it('counting sort: the table starts empty, and ends with the sort\'s own final counts', () => {
    const frames = framesOf('counting-sort') as Extract<SortingFrame, { kind: 'counting' }>[];
    const { input } = RUNS['counting-sort'];
    const steps = stepsOf('counting-sort');
    expect(frames[0].counts.map((cell) => cell.value)).toEqual(new Array(Math.max(...input) + 1).fill(0));
    const last = frames[frames.length - 1];
    expect(last.counts.map((cell) => cell.value)).toEqual(steps[steps.length - 1].counts!.cells.map((cell) => cell.value));
    // After every value is placed, count[v] is how many values are smaller than v.
    expect(last.counts.map((cell) => cell.value)).toEqual(last.counts.map((_, v) => input.filter((x) => x < v).length));
    expect(last.scale).toBe(input.length);
    // Somewhere in the run a card is in the output row.
    expect(frames.some((frame) => frame.cards.some((card) => card.where === 'output'))).toBe(true);
  });

  it('radix sort: ten buckets, and a card in a bucket is in the bucket of one of its digits', () => {
    const frames = framesOf('radix-sort') as Extract<SortingFrame, { kind: 'radix' | 'bucket' }>[];
    const held = frames.flatMap((frame) => frame.cards.filter((card) => card.where === 'bucket'));
    expect(held.length).toBeGreaterThan(0);
    for (const frame of frames) expect(frame.buckets).toHaveLength(10);
    for (const card of held) expect([card.value % 10, Math.floor(card.value / 10) % 10]).toContain(card.at);
    // The picture has room for two cards on a shelf.
    expect(Math.max(...held.map((card) => card.depth))).toBe(1);
  });

  it('bucket sort: four buckets of 25, each card in the bucket for its range, and one bucket holds two', () => {
    const frames = framesOf('bucket-sort') as Extract<SortingFrame, { kind: 'radix' | 'bucket' }>[];
    const held = frames.flatMap((frame) => frame.cards.filter((card) => card.where === 'bucket'));
    expect(held.length).toBeGreaterThan(0);
    for (const frame of frames) expect(frame.buckets).toHaveLength(4);
    for (const card of held) expect(card.at).toBe(Math.floor(card.value / 25));
    expect(Math.max(...held.map((card) => card.depth))).toBe(1);
    // The sort inside the bucket is seen: the two cards that share a bucket change places.
    const order = frames.map((frame) => frame.cards.filter((card) => card.where === 'bucket' && card.at === 2).sort((a, b) => a.depth - b.depth).map((card) => card.value).join());
    expect(order).toContain('68,62');
    expect(order).toContain('62,68');
  });
});
