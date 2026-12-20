import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runKadane } from '../../packs/arrays/kadane';
import { runPrefixSums } from '../../packs/arrays/prefixSums';
import { exponentialSearch, interpolationSearch, jumpSearch, ternarySearch } from '../../packs/arrays/searches';
import { slidingWindow, twoPointers } from '../../packs/arrays/windows';
import { MAX_FRAMES } from '../index';
import { INPUTS, KADANE_VALUES, PREFIX_RANGE, PREFIX_VALUES, ids, kit, type BarsFrame, type KadaneFrame, type PrefixFrame } from './arrays';

const searches = [jumpSearch, interpolationSearch, exponentialSearch, ternarySearch];
const lastOf = <T,>(items: T[]) => items[items.length - 1];
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** The places of the bars with this colour. */
const placesOf = (frame: BarsFrame | KadaneFrame, tone: string) => frame.bars.flatMap((bar, place) => (bar.tone === tone ? [place] : []));

describe('the previews of the array pack', () => {
  it('draws the eight topics it was given', () => {
    expect(ids).toEqual(['jump-search', 'interpolation-search', 'exponential-search', 'ternary-search', 'two-pointers', 'sliding-window', 'kadane', 'prefix-sums']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    let before = '';
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      // Every frame changes the picture.
      expect(html).not.toBe(before);
      before = html;
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      // Room for a few characters only.
      expect(html.replace(/<[^>]*>/g, '').length).toBeLessThanOrEqual(16);
    }
  });

  it.each(searches.map((search) => search.id))('%s: starts on the whole sorted array and ends on the target', (id) => {
    const { values, second } = INPUTS[id];
    const frames = kit.frames(id) as BarsFrame[];
    expect(values).toEqual([...values].sort((x, y) => x - y));
    expect(frames[0].bars.map((bar) => bar.value)).toEqual(values);
    // The search's own answer, and where the target really is.
    const answer = lastOf(searches.find((search) => search.id === id)!.run(values, second)).found;
    expect(answer).toBe(values.indexOf(second));
    const last = lastOf(frames);
    expect(last.found).toBe(answer);
    expect(placesOf(last, 'done')).toEqual([answer]);
    expect(last.bars[answer!].value).toBe(second);
    // Nothing is found before the end, and the array never changes.
    for (const frame of frames.slice(0, -1)) expect(placesOf(frame, 'done')).toEqual([]);
    for (const frame of frames) expect(frame.bars.map((bar) => bar.value)).toEqual(values);
    // Somewhere on the way a value is being looked at.
    expect(frames.some((frame) => placesOf(frame, 'look').length > 0)).toBe(true);
  });

  it('two pointers ends on the pair that adds up to the target', () => {
    const { values, second } = INPUTS['two-pointers'];
    const frames = kit.frames('two-pointers') as BarsFrame[];
    const answer = lastOf(twoPointers.run(values, second)).sorted;
    const last = lastOf(frames);
    expect(placesOf(last, 'done')).toEqual([...answer].sort((x, y) => x - y));
    expect(placesOf(last, 'done')).toHaveLength(2);
    expect(sum(placesOf(last, 'done').map((place) => values[place]))).toBe(second);
    // Before that, the two values being added are the ends of the part still in play.
    for (const frame of frames.slice(1, -1)) {
      const inPlay = frame.bars.flatMap((bar, place) => (bar.dim ? [] : [place]));
      expect(placesOf(frame, 'look')).toEqual([inPlay[0], lastOf(inPlay)]);
    }
  });

  it('the sliding window ends on the window with the largest sum', () => {
    const { values, second: k } = INPUTS['sliding-window'];
    const frames = kit.frames('sliding-window') as BarsFrame[];
    const steps = slidingWindow.run(values, k);
    // Every window's sum, worked out the slow way. The first of the largest wins.
    const sums = values.slice(0, values.length - k + 1).map((_, start) => sum(values.slice(start, start + k)));
    const start = sums.indexOf(Math.max(...sums));
    const best = Array.from({ length: k }, (_, i) => start + i);
    const last = lastOf(frames);
    expect(placesOf(last, 'done')).toEqual(best);
    expect(placesOf(last, 'done')).toEqual([...lastOf(steps).sorted].sort((x, y) => x - y));
    expect(last.window).toEqual([start, start + k - 1]);
    // The window is always k wide, only moves right until the answer, and reaches the end of the array.
    for (const frame of frames) expect(frame.window![1] - frame.window![0]).toBe(k - 1);
    const starts = frames.slice(0, -1).map((frame) => frame.window![0]);
    expect(starts).toEqual([...starts].sort((x, y) => x - y));
    expect(starts[0]).toBe(0);
    expect(lastOf(starts)).toBe(values.length - k);
  });

  it('Kadane ends on the run with the largest sum, and shows that sum', () => {
    const trace = runKadane(KADANE_VALUES);
    const frames = kit.frames('kadane') as KadaneFrame[];
    // Every run's sum, worked out the slow way.
    let largest = -Infinity;
    for (let from = 0; from < KADANE_VALUES.length; from++)
      for (let to = from; to < KADANE_VALUES.length; to++) largest = Math.max(largest, sum(KADANE_VALUES.slice(from, to + 1)));
    const last = lastOf(frames);
    expect(last.best).toBe(trace.best);
    expect(last.best).toBe(largest);
    expect(placesOf(last, 'done')).toEqual(Array.from({ length: trace.bestEnd - trace.bestStart + 1 }, (_, i) => trace.bestStart + i));
    expect(sum(placesOf(last, 'done').map((place) => KADANE_VALUES[place]))).toBe(largest);
    expect(renderToString(<kit.Picture frame={last} />).replace(/<[^>]*>/g, '')).toBe(String(largest));
    // It starts on the first value alone, the best never gets smaller, and a run is dropped on the way.
    expect(frames[0].bars.map((bar) => bar.value)).toEqual(KADANE_VALUES);
    expect(frames[0].best).toBe(KADANE_VALUES[0]);
    for (let i = 1; i < frames.length; i++) expect(frames[i].best).toBeGreaterThanOrEqual(frames[i - 1].best);
    expect(frames.some((frame) => placesOf(frame, 'move').length > 0)).toBe(true);
  });

  it('prefix sums fills in the table of running totals, then answers the question with one subtraction', () => {
    const trace = runPrefixSums(PREFIX_VALUES, [PREFIX_RANGE]);
    const frames = kit.frames('prefix-sums') as PrefixFrame[];
    const filled = (frame: PrefixFrame) => frame.table.filter((cell) => cell.value !== undefined).length;
    // The table starts with only the 0 in it and never loses a cell.
    expect(frames[0].table.map((cell) => cell.value)).toEqual([0, ...PREFIX_VALUES.map(() => undefined)]);
    for (let i = 1; i < frames.length; i++) expect(filled(frames[i])).toBeGreaterThanOrEqual(filled(frames[i - 1]));
    for (const frame of frames) expect(frame.values.map((cell) => cell.value)).toEqual(PREFIX_VALUES);
    const last = lastOf(frames);
    expect(last.table.map((cell) => cell.value)).toEqual(trace.prefix);
    expect(trace.prefix).toEqual([0, ...PREFIX_VALUES.map((_, i) => sum(PREFIX_VALUES.slice(0, i + 1)))]);
    // The answer is the generator's, and it is the sum of the values asked about.
    expect(last.answer).toBe(trace.answers[0].sum);
    expect(last.answer).toBe(sum(PREFIX_VALUES.slice(PREFIX_RANGE.low, PREFIX_RANGE.high + 1)));
    // It is read from two cells: the one that is kept, minus the one that is taken away.
    const kept = last.table.findIndex((cell) => cell.tone === 'done');
    const taken = last.table.findIndex((cell) => cell.tone === 'move');
    expect([kept, taken]).toEqual([trace.answers[0].upper, trace.answers[0].lower]);
    expect(last.table[kept].value! - last.table[taken].value!).toBe(last.answer);
    // No answer is shown before the last step.
    for (const frame of frames.slice(0, -1)) expect(frame.answer).toBeUndefined();
  });

  it('nothing is drawn outside the padding', () => {
    for (const id of ids)
      for (const frame of kit.frames(id)!) {
        const html = renderToString(<kit.Picture frame={frame} />);
        for (const match of html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
          const [x, y, w, h] = match.slice(1).map(Number);
          expect(x).toBeGreaterThanOrEqual(6);
          expect(x + w).toBeLessThanOrEqual(74.001);
          expect(y).toBeGreaterThanOrEqual(5.999);
          expect(y + h).toBeLessThanOrEqual(50.001);
        }
      }
  });

  it('the sliding window frame stays inside the padding wherever it is', () => {
    for (const frame of kit.frames('sliding-window')!) {
      const html = renderToString(<kit.Picture frame={frame} />);
      const match = html.match(/<rect y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*stroke-width="([\d.]+)"[^>]*translateX\(([\d.]+)px\)/);
      expect(match).not.toBeNull();
      const [y, w, h, line, x] = match!.slice(1).map(Number);
      // The outline is drawn centred on the edge, so half its width sticks out.
      expect(x - line / 2).toBeGreaterThanOrEqual(5.999);
      expect(x + w + line / 2).toBeLessThanOrEqual(74.001);
      expect(y - line / 2).toBeGreaterThanOrEqual(5.999);
      expect(y + h + line / 2).toBeLessThanOrEqual(50.001);
    }
  });
});
