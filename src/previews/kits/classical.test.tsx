// Tests for the classical cipher previews: each one is a short run that draws, and what it shows is the
// answer the topic's own code gives.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { enigma, runEnigma } from '../../packs/classical/enigma';
import { runHill } from '../../packs/classical/hill';
import { applyMirror, runMirror } from '../../packs/classical/mirror';
import { breakVigenere, vigenereDecrypt } from '../../packs/classical/vigenereAttack';
import { MAX_FRAMES } from '../index';
import {
  ATTACK_CIPHERTEXT,
  ATTACK_KEY,
  ENIGMA_KEYS,
  ENIGMA_SETTINGS,
  HILL_KEY,
  HILL_WORD,
  MIRROR_WORD,
  ids,
  kit,
  type AttackFrame,
  type EnigmaFrame,
  type HillFrame,
  type MirrorFrame,
} from './classical';

/** The characters a picture shows, with the SVG tags taken away. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the classical cipher previews', () => {
  it('draws the four topics of the pack', () => {
    expect(ids).toEqual(['atbash', 'hill-cipher', 'enigma', 'vigenere-attack']);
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

describe('the previews come from the topics\' own steps', () => {
  it('atbash: the word is mirrored one letter at a time, and the second pass gives it back', () => {
    const frames = kit.frames('atbash') as MirrorFrame[];
    const cipher = applyMirror('atbash', MIRROR_WORD).toUpperCase();
    const trace = runMirror(MIRROR_WORD, 'atbash').trace!;
    expect(cipher).toBe(trace.output);
    // Nothing written at first, everything at the end.
    expect([frames[0].done1, frames[0].done2]).toEqual([0, 0]);
    const last = frames[frames.length - 1];
    expect(last.finished).toBe(true);
    expect(last.out.slice(0, last.done1)).toBe(cipher);
    expect(last.back.slice(0, last.done2)).toBe(MIRROR_WORD);
    // One frame for the start and one for each of the page's steps.
    expect(frames).toHaveLength(trace.steps.length + 1);
    // The last picture shows the word, its mirror image and the word again.
    expect(textOf(renderToString(<kit.Picture frame={last} />))).toBe(MIRROR_WORD + cipher + MIRROR_WORD);
  });

  it('hill-cipher: the blocks come out as the cipher\'s own ciphertext', () => {
    const frames = kit.frames('hill-cipher') as HillFrame[];
    const trace = runHill(HILL_WORD, HILL_KEY, 2, 'encrypt').trace!;
    expect(trace.output).toHaveLength(HILL_WORD.length);
    expect(frames[0].input).toBe('');
    expect(frames[0].key).toEqual([
      [7, 8],
      [11, 11],
    ]);
    // The last frame holds the last block, complete.
    const last = frames[frames.length - 1];
    expect(last.finished).toBe(true);
    expect(last.input).toBe(HILL_WORD.slice(-2));
    expect(last.output).toBe(trace.output.slice(-2));
    // Each block's finished output, in order, is the whole ciphertext.
    const finished = frames.filter((frame) => frame.row === 1).map((frame) => frame.output);
    expect(finished.join('')).toBe(trace.output);
    // Encrypting and then decrypting with the same key gives the word back.
    expect(runHill(trace.output, HILL_KEY, 2, 'decrypt').trace!.output).toBe(HILL_WORD);
  });

  it('enigma: the lamps spell what the machine gives, and the rotors end where it leaves them', () => {
    const frames = kit.frames('enigma') as EnigmaFrame[];
    const answer = enigma(ENIGMA_KEYS, ENIGMA_SETTINGS);
    const trace = runEnigma(ENIGMA_KEYS, ENIGMA_SETTINGS).trace!;
    expect(frames).toHaveLength(trace.steps.length + 1);
    expect(frames[0].windows.join('')).toBe(ENIGMA_SETTINGS.start);
    expect(frames[0].key).toBe('');
    const lamps = frames.filter((frame) => frame.leg === 3).map((frame) => frame.lamp);
    expect(lamps.join('')).toBe(answer);
    const last = frames[frames.length - 1];
    expect(last.lamp).toBe(answer[answer.length - 1]);
    expect(last.key).toBe(ENIGMA_KEYS[ENIGMA_KEYS.length - 1]);
    // A key never lights its own lamp.
    expect(last.lamp).not.toBe(last.key);
    expect(last.windows).toEqual(trace.presses[trace.presses.length - 1].after.map((n) => String.fromCharCode(65 + n)));
    // The second press turns the middle rotor as well as the right one.
    const turns = frames.filter((frame) => frame.turned.some(Boolean)).map((frame) => frame.turned);
    expect(turns).toEqual([
      [false, false, true],
      [false, true, true],
    ]);
  });

  it('vigenere-attack: the bars pick the key length and the letters spell the key', () => {
    const frames = kit.frames('vigenere-attack') as AttackFrame[];
    const trace = breakVigenere(ATTACK_CIPHERTEXT).trace!;
    expect(trace.key).toBe(ATTACK_KEY);
    expect(trace.looksEnglish).toBe(true);
    const first = frames[0];
    // Only the first length is measured at first: no score is shown before the attack has worked it out.
    expect([first.bars.length, first.tried, first.length, first.found]).toEqual([1, trace.maxKey, 0, '']);
    const measured = frames.map((frame) => frame.bars.length);
    for (let i = 1; i < measured.length; i++) expect(measured[i]).toBeGreaterThanOrEqual(measured[i - 1]);
    const last = frames[frames.length - 1];
    expect(last.length).toBe(trace.length);
    expect(last.found).toBe(trace.key);
    expect(vigenereDecrypt(ATTACK_CIPHERTEXT, last.found)).toBe(trace.plaintext);
    expect(last.bars).toHaveLength(trace.maxKey);
    // The tallest bar is the best-scoring length, and the chosen length is nearly as tall.
    expect(last.bars.indexOf(Math.max(...last.bars)) + 1).toBe(trace.ic.indexOf(trace.best, 1));
    expect(last.bars[trace.length - 1]).toBeGreaterThan(0.85);
    // The bars keep the order of the cipher's own scores.
    for (let i = 1; i < trace.maxKey; i++) expect(last.bars[i] > last.bars[i - 1]).toBe(trace.ic[i + 1] > trace.ic[i]);
    // The key letters appear one at a time and are never taken back.
    const found = frames.map((frame) => frame.found);
    for (let i = 1; i < found.length; i++) expect(found[i].startsWith(found[i - 1])).toBe(true);
    expect(textOf(renderToString(<kit.Picture frame={last} />))).toBe(trace.key);
  });
});
