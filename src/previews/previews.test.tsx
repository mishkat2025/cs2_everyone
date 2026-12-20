import { afterEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { findCipher, defaultKey } from '../ciphers';
import { HomePage } from '../components/HomePage';
import { FRAME, HOLD } from '../components/TopicPreview';
import { topics } from '../topics';
import { VALUES, TARGET, type BarsFrame } from './kits/bars';
import { WORD, type LettersFrame } from './kits/letters';
import { type TreeFrame } from './kits/tree';
import { MAX_FRAMES, MAX_PLAYING, endTurn, kinds, kitNames, loadPreviewKit, playingNow, previewKind, sample, takeTurn, whenFree } from './index';

const kitIds = import.meta.glob<string[]>(['./kits/*.tsx', '!./kits/*.test.tsx'], { import: 'ids', eager: true });

const ids = Object.keys(previewKind);
const framesOf = async (id: string) => (await loadPreviewKit(previewKind[id])).frames(id)!;

describe('which topics have a preview', () => {
  it('lists only topics that exist', () => {
    for (const id of ids) expect(topics.some((topic) => topic.id === id), id).toBe(true);
  });

  it('gives every topic a preview, each from one kit', () => {
    expect(topics.filter((topic) => !previewKind[topic.id]).map((topic) => topic.id)).toEqual([]);
    expect(Object.values(kinds).flat().length).toBe(ids.length);
  });

  it('has a file for every kind, and lists the same topics the kit says it draws', () => {
    expect([...kitNames].sort()).toEqual(Object.keys(kinds).sort());
    for (const [path, own] of Object.entries(kitIds)) {
      const name = path.slice('./kits/'.length, -'.tsx'.length);
      expect(own, `${name} exports its ids`).toBeDefined();
      expect(kinds[name], name).toEqual(own);
    }
  });

  it.each(ids)('%s: a short run that draws without an error', async (id) => {
    const kit = await loadPreviewKit(previewKind[id]);
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThan(2);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      // One unit is one pixel, so no text smaller than 7 pixels.
      for (const [, size] of html.matchAll(/font-size="([\d.]+)"/g)) expect(Number(size)).toBeGreaterThanOrEqual(7);
    }
    // One loop lasts between 2 and 4 seconds.
    const loop = (frames.length - 1) * FRAME + HOLD;
    expect(loop).toBeGreaterThanOrEqual(2000);
    expect(loop).toBeLessThanOrEqual(4000);
    // A kit only answers for its own topics.
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });
});

describe('the previews come from the topics\' own steps', () => {
  const sorts = ids.filter((id) => previewKind[id] === 'bars' && !id.endsWith('-search'));

  it.each(sorts)('%s ends with the five bars in order, all marked done', async (id) => {
    const frames = (await framesOf(id)) as BarsFrame[];
    const first = [...frames[0]].sort((a, b) => a.place - b.place);
    expect(first.map((bar) => bar.value)).toEqual(VALUES);
    expect(first.every((bar) => bar.state === 'idle')).toBe(true);
    const last = [...frames[frames.length - 1]].sort((a, b) => a.place - b.place);
    expect(last.map((bar) => bar.value)).toEqual([...VALUES].sort((x, y) => x - y));
    expect(last.every((bar) => bar.state === 'sorted')).toBe(true);
    // Every frame holds the same five bars, each in a place of its own.
    for (const frame of frames) {
      expect(frame.map((bar) => bar.id)).toEqual([0, 1, 2, 3, 4]);
      expect([...frame.map((bar) => bar.place)].sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it.each(['linear-search', 'binary-search'])('%s ends on the target', async (id) => {
    const frames = (await framesOf(id)) as BarsFrame[];
    const found = frames[frames.length - 1].filter((bar) => bar.state === 'found');
    expect(found.map((bar) => bar.value)).toEqual([TARGET]);
  });

  it.each(ids.filter((id) => previewKind[id] === 'letters'))('%s writes the cipher\'s own answer one letter at a time', async (id) => {
    const frames = (await framesOf(id)) as LettersFrame[];
    const cipher = findCipher(id)!;
    const answer = cipher.run(WORD, defaultKey(cipher), 'encrypt').output;
    expect(frames).toHaveLength(WORD.length + 1);
    frames.forEach((frame, i) => {
      expect(frame.out).toBe(answer.slice(0, i));
      expect(frame.at).toBe(i - 1);
    });
  });

  it('the tree grows to six nodes, each child on the correct side of its parent', async () => {
    const frames = (await framesOf('binary-search-tree')) as TreeFrame[];
    expect(frames[0]).toEqual([]);
    const last = frames[frames.length - 1];
    expect(last.map((dot) => dot.value).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (const dot of last) {
      const parent = last.find((other) => other.id === dot.parent);
      if (!parent) continue;
      expect(dot.y).toBeGreaterThan(parent.y);
      expect(dot.x < parent.x).toBe(dot.value < parent.value);
    }
    // A node never moves once it has appeared.
    for (const frame of frames) for (const dot of frame) expect([dot.x, dot.y]).toEqual([last.find((one) => one.id === dot.id)!.x, last.find((one) => one.id === dot.id)!.y]);
    for (let i = 1; i < frames.length; i++) expect(frames[i].length).toBeGreaterThanOrEqual(frames[i - 1].length);
  });

  it('sample keeps the first and the last and never repeats', () => {
    const many = Array.from({ length: 40 }, (_, i) => i);
    const picked = sample(many);
    expect(picked).toHaveLength(MAX_FRAMES);
    expect(picked[0]).toBe(0);
    expect(picked[picked.length - 1]).toBe(39);
    expect(new Set(picked).size).toBe(picked.length);
    expect(sample([1, 2, 3])).toEqual([1, 2, 3]);
    for (let n = MAX_FRAMES; n < 60; n++) {
      const some = sample(Array.from({ length: n }, (_, i) => i));
      expect(new Set(some).size).toBe(MAX_FRAMES);
      expect([...some].sort((x, y) => x - y)).toEqual(some);
    }
  });
});

describe('at most four previews play at once', () => {
  const keys: object[] = [];
  const stopped: number[] = [];
  const ask = (asked: boolean) => {
    const key = {};
    const n = keys.push(key) - 1;
    return takeTurn(key, asked, () => stopped.push(n));
  };
  afterEach(() => {
    for (const key of keys.splice(0)) endTurn(key);
    stopped.length = 0;
  });

  it('a fifth that only scrolled into view waits', () => {
    for (let i = 0; i < MAX_PLAYING; i++) expect(ask(false)).toBe(true);
    expect(ask(false)).toBe(false);
    expect(playingNow()).toBe(MAX_PLAYING);
    expect(stopped).toEqual([]);
  });

  it('one the visitor asked for takes the place of the oldest that only scrolled in', () => {
    expect(ask(true)).toBe(true);
    for (let i = 1; i < MAX_PLAYING; i++) ask(false);
    expect(ask(true)).toBe(true);
    expect(stopped).toEqual([1]);
    expect(playingNow()).toBe(MAX_PLAYING);
  });

  it('when all four were asked for, the oldest gives way', () => {
    for (let i = 0; i < MAX_PLAYING; i++) ask(true);
    expect(ask(true)).toBe(true);
    expect(stopped).toEqual([0]);
    expect(playingNow()).toBe(MAX_PLAYING);
  });

  it('asking twice does not take two places, and a finished one frees its place and says so', () => {
    const key = {};
    keys.push(key);
    expect(takeTurn(key, false, () => {})).toBe(true);
    expect(takeTurn(key, true, () => {})).toBe(true);
    expect(playingNow()).toBe(1);
    let told = 0;
    const stop = whenFree(() => told++);
    endTurn(key);
    endTurn(key);
    expect(playingNow()).toBe(0);
    expect(told).toBe(1);
    stop();
    takeTurn(key, false, () => {});
    endTurn(key);
    expect(told).toBe(1);
  });

  it('the count never passes four, whatever is asked', () => {
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 500; i++) {
      if (random() < 0.6) ask(random() < 0.4);
      else if (keys.length) endTurn(keys[Math.floor(random() * keys.length)]);
      expect(playingNow()).toBeLessThanOrEqual(MAX_PLAYING);
    }
  });
});

describe('on the home page', () => {
  const html = renderToString(<HomePage />);

  it('a topic with a preview has a hidden picture box in its row, and others do not', () => {
    const boxes = html.split('aria-hidden="true" class="mt-0.5 block h-14 w-20').length - 1;
    expect(boxes).toBe(ids.length);
  });

  it('no preview is drawn before its row has been seen', () => {
    // The drawing code is not part of the page: the boxes are empty until a row scrolls into view.
    expect(html).not.toContain('viewBox="0 0 80 56"');
  });
});
