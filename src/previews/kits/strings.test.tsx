import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runHorspool } from '../../packs/strings/horspool';
import { runKmp } from '../../packs/strings/kmp';
import { runNaive } from '../../packs/strings/naive';
import { runPalindrome } from '../../packs/strings/palindrome';
import { hashOf, runRabinKarp } from '../../packs/strings/rabinKarp';
import { rleEncode, runEncode } from '../../packs/strings/rle';
import { MAX_FRAMES } from '../index';
import {
  PALINDROME_TEXT,
  PATTERN,
  RK_BASE,
  RK_MODULUS,
  RK_PATTERN,
  RK_TEXT,
  RLE_TEXT,
  TEXT,
  ids,
  kit,
  type HashFrame,
  type MirrorFrame,
  type RunsFrame,
  type SearchFrame,
} from './strings';

const framesOf = <T,>(id: string) => kit.frames(id) as T[];
const lastOf = <T,>(id: string) => framesOf<T>(id).at(-1)!;
/** What a picture says in characters, with the tags taken out. */
const textIn = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the strings previews', () => {
  it('covers the six strings topics', () => {
    expect(ids).toEqual(['naive-string-search', 'kmp', 'rabin-karp', 'boyer-moore-horspool', 'longest-palindrome', 'run-length-encoding']);
  });

  it.each(ids)('%s: a short run that draws without an error and with few characters', (id) => {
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

  it('only answers for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });
});

describe('the strings previews come from the topics\' own steps', () => {
  const searches = [
    { id: 'naive-string-search', trace: runNaive(TEXT, PATTERN), from: 0 },
    { id: 'kmp', trace: runKmp(TEXT, PATTERN), from: runKmp(TEXT, PATTERN).searchStart },
    { id: 'boyer-moore-horspool', trace: runHorspool(TEXT, PATTERN), from: runHorspool(TEXT, PATTERN).searchStart },
  ];

  it.each(searches)('$id ends with the match the search itself reports', ({ id, trace, from }) => {
    const frames = framesOf<SearchFrame>(id);
    expect(trace.found).toEqual([TEXT.indexOf(PATTERN)]);
    expect(frames.at(-1)!.found).toEqual(trace.found);
    // The first frame is the stage: nothing found, nothing coloured, the pattern under the start of the text.
    expect(frames[0].found).toEqual([]);
    expect(frames[0].shift).toBe(0);
    expect(frames[0].textMarks.every((mark) => mark === 'idle')).toBe(true);
    // Every frame puts the pattern where some step of the search put it, in the same order.
    const shifts = trace.steps.slice(from).map((step) => step.shift);
    let at = 0;
    for (const frame of frames) {
      at = shifts.indexOf(frame.shift, at);
      expect(at).toBeGreaterThanOrEqual(0);
    }
  });

  it('the naive search tries every place, and the other two skip place 1', () => {
    expect(runNaive(TEXT, PATTERN).steps.some((step) => step.shift === 1)).toBe(true);
    for (const id of ['kmp', 'boyer-moore-horspool']) {
      expect(framesOf<SearchFrame>(id).every((frame) => frame.shift !== 1)).toBe(true);
    }
  });

  it('the last frame of a search draws the match in green', () => {
    const html = renderToString(<kit.Picture frame={lastOf<SearchFrame>('kmp')} />);
    expect(html.split('fill-done').length - 1).toBeGreaterThanOrEqual(PATTERN.length);
  });

  it('rabin-karp shows the search\'s own hashes and ends with its match', () => {
    const trace = runRabinKarp(RK_TEXT, RK_PATTERN, RK_BASE, RK_MODULUS);
    const frames = framesOf<HashFrame>('rabin-karp');
    const last = frames.at(-1)!;
    expect(last.found).toEqual(trace.found);
    expect(trace.found).toEqual([RK_TEXT.indexOf(RK_PATTERN)]);
    expect(last.p).toBe(hashOf(RK_PATTERN, RK_BASE, RK_MODULUS));
    expect(last.t).toBe(trace.windowHashes.at(-1));
    // The input was chosen for its one false alarm.
    expect(trace.falseAlarms).toEqual([1]);
    // Whenever a hash shows, it is the hash of the window it sits under.
    for (const frame of frames) {
      if (frame.t !== null) expect(frame.t).toBe(hashOf(RK_TEXT.slice(frame.shift, frame.shift + frame.width), RK_BASE, RK_MODULUS));
    }
    expect(frames[0].t).toBeNull();
    // The cheap skip (hashes differ, no letters read), the false alarm and the match all show, in that order.
    const verdicts = frames.map((frame) => frame.verdict);
    expect(verdicts).toContain('differ');
    expect(verdicts.indexOf('differ')).toBeLessThan(verdicts.indexOf('false-alarm'));
    expect(verdicts.indexOf('false-alarm')).toBeLessThan(verdicts.indexOf('match'));
    // Every frame's verdict is one the search itself gave at that place.
    for (const frame of frames) {
      if (frame.verdict) expect(trace.steps.some((step) => step.shift === frame.shift && step.verdict === frame.verdict)).toBe(true);
    }
  });

  it('longest-palindrome ends with the answer underlined', () => {
    const trace = runPalindrome(PALINDROME_TEXT);
    const frames = framesOf<MirrorFrame>('longest-palindrome');
    const last = frames.at(-1)!;
    expect(last.best).toEqual({ start: trace.start, length: trace.length });
    expect(PALINDROME_TEXT.slice(last.best.start, last.best.start + last.best.length)).toBe('anana');
    expect(frames[0].best).toEqual({ start: 0, length: 1 });
    // The best only ever grows.
    for (let i = 1; i < frames.length; i++) expect(frames[i].best.length).toBeGreaterThanOrEqual(frames[i - 1].best.length);
  });

  it('run-length-encoding ends with the encoder\'s own code under the runs', () => {
    const trace = runEncode(RLE_TEXT);
    const frames = framesOf<RunsFrame>('run-length-encoding');
    const last = frames.at(-1)!;
    expect(last.runs.map((run) => run.text).join('')).toBe(trace.output);
    expect(trace.output).toBe(rleEncode(RLE_TEXT));
    expect(last.runs.every((run) => run.done)).toBe(true);
    expect(last.runs.reduce((sum, run) => sum + run.length, 0)).toBe(RLE_TEXT.length);
    expect(frames[0].runs).toEqual([]);
    expect(textIn(renderToString(<kit.Picture frame={last} />))).toBe(RLE_TEXT + trace.output);
  });
});
