import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { LOCK_AFTER, runBruteForce, type BruteTrace } from '../../packs/passwords/bruteForce';
import { COLUMNS, LENGTH, STARTS, chainCells, lookup, pinHash, pinText } from '../../packs/passwords/rainbow';
import { USERS, WORDS, runAttack, type StorageTrace } from '../../packs/passwords/storage';
import { measure, type StrengthResult } from '../../packs/passwords/strength';
import { MAX_FRAMES } from '../index';
import {
  BRUTE_DEFENCES,
  BRUTE_DIGITS,
  BRUTE_PIN,
  RAINBOW_PIN,
  STORAGE_PASSWORD,
  STORAGE_SCHEME,
  STRENGTH_PASSWORD,
  ids,
  kit,
  type BruteFrame,
  type RainbowFrame,
  type StorageFrame,
  type StrengthFrame,
} from './passwords';

const framesOf = <T,>(id: string) => kit.frames(id) as T[];
/** What a drawn frame says in characters: the tags taken away. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the password previews draw', () => {
  it('covers the four password topics', () => {
    expect(ids).toEqual(['password-storage', 'rainbow-tables', 'password-strength', 'brute-force']);
  });

  it.each(ids)('%s: a short run that draws without an error', (id) => {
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

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
    expect(kit.frames('toString')).toBeUndefined();
  });

  it('gives the same frames every time', () => {
    for (const id of ids) expect(kit.frames(id)).toEqual(kit.frames(id));
  });
});

describe('the password previews come from the topics\' own steps', () => {
  it('password-storage ends with the accounts the dictionary attack cracked, and the one it gave up on', () => {
    const frames = framesOf<StorageFrame>('password-storage');
    const trace = runAttack(STORAGE_SCHEME, STORAGE_PASSWORD) as StorageTrace;
    const end = trace.steps[trace.steps.length - 1];
    const first = frames[0];
    const last = frames[frames.length - 1];
    expect(first.names).toEqual(USERS.map((user) => user.name[0]));
    expect(first.tried).toBe(0);
    expect(first.cracked.some(Boolean)).toBe(false);
    expect(last.cracked).toEqual(end.cracked.map((password) => password !== null));
    expect(last.gaveUp).toEqual(end.gaveUp);
    // An account is cracked exactly when its password is in the attacker's word list.
    expect(last.cracked).toEqual(USERS.map((user) => WORDS.includes(user.password)));
    expect(last.words).toBe(WORDS.length);
    expect(last.tried).toBe(WORDS.length);
    // Nothing is un-cracked on the way, and the word list is only read forwards.
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i].tried).toBeGreaterThanOrEqual(frames[i - 1].tried);
      frames[i - 1].cracked.forEach((was, row) => was && expect(frames[i].cracked[row]).toBe(true));
    }
    // The two people who share a password fall in the same frame.
    const both = frames.find((frame) => frame.hits.length === 2)!;
    expect(both.hits.map((row) => USERS[row].password)).toEqual(['sunshine', 'sunshine']);
  });

  it('rainbow-tables builds all eight chains, keeps their ends, and finds the PIN the lookup finds', () => {
    const frames = framesOf<RainbowFrame>('rainbow-tables');
    const chains = STARTS.map((start) => chainCells(start, LENGTH, pinHash));
    const ends = chains.map((cells) => cells[COLUMNS - 1]);
    const answer = lookup(pinHash(RAINBOW_PIN), STARTS, ends, LENGTH, pinHash);
    const first = frames[0];
    const last = frames[frames.length - 1];
    expect(first.shown).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(first.stolen).toBe(false);
    expect(last.shown).toEqual(STARTS.map(() => COLUMNS));
    expect(last.forgotten).toBe(true);
    expect(answer.found).not.toBeNull();
    expect(last.found).toBe(answer.found);
    expect(pinText(last.found!)).toBe(RAINBOW_PIN);
    // The cell marked as found is the place in the table where that PIN really sits.
    expect(last.rebuilt!.found).toBe(true);
    const [chain, at] = last.focus[0];
    expect(chain).toBe(last.rebuilt!.chain);
    expect(chains[chain][at]).toBe(answer.found);
    expect(chains[chain][last.rebuilt!.upTo]).toBe(pinHash(RAINBOW_PIN));
    // The walk that led there started in the column after that PIN and met the end of a chain.
    expect(last.walk).toEqual({ from: at + 1, met: true });
    // The table is built before anything is looked up.
    const lookups = frames.filter((frame) => frame.stolen);
    expect(lookups.length).toBeGreaterThan(1);
    expect(lookups.every((frame) => frame.forgotten)).toBe(true);
  });

  it('password-strength ends on the estimate, with the word and the year marked as guessable', () => {
    const frames = framesOf<StrengthFrame>('password-strength');
    const result = measure(STRENGTH_PASSWORD) as StrengthResult;
    const first = frames[0];
    const last = frames[frames.length - 1];
    expect(first.chars.join('')).toBe(STRENGTH_PASSWORD);
    expect(first.naive).toBeNull();
    expect(first.real).toBeNull();
    expect(last.naive).toBe(1);
    expect(last.real! * result.naive).toBeCloseTo(result.bits, 9);
    expect(last.real!).toBeLessThan(1);
    expect(last.settled).toBe(true);
    const weak = result.segments.filter((segment) => segment.match).flatMap((segment) => result.chars.map((_, i) => i).filter((i) => segment.start <= i && i < segment.end));
    expect(last.weak).toEqual(weak);
    expect(last.weak.map((i) => last.chars[i]).join('')).toBe('Summer2024');
    // Every length on the way is one of the generator's own best[i] values.
    for (const frame of frames.slice(0, -1)) {
      if (frame.real === null) continue;
      expect(result.best.some((bits) => Math.abs(bits - frame.real! * result.naive) < 1e-9)).toBe(true);
    }
  });

  it('brute-force stops where the lockout stops the attack, with the PIN never reached', () => {
    const frames = framesOf<BruteFrame>('brute-force');
    const trace = runBruteForce(BRUTE_DIGITS, BRUTE_PIN, 'counting', BRUTE_DEFENCES) as BruteTrace;
    const end = trace.steps[trace.steps.length - 1];
    const first = frames[0];
    const last = frames[frames.length - 1];
    expect(first.tried).toBe(0);
    expect(first.locked).toBe(false);
    expect(last.tried).toBe(end.tried);
    expect(last.tried).toBe(LOCK_AFTER);
    expect(last.locked).toBe(end.locked);
    expect(last.locked).toBe(true);
    expect(last.found).toBe(end.found);
    expect(last.found).toBe(false);
    expect(last.space).toBe(trace.space);
    expect(trace.order[last.secret]).toBe(BRUTE_PIN);
    expect(last.secret).toBeGreaterThanOrEqual(last.tried);
    // One more guess in every frame.
    expect(frames.map((frame) => frame.tried)).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
