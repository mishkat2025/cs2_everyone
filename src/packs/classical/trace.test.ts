// Trace tests for the classical cipher pack: each adapter against the shared contract (engine/contract.ts),
// the known answers from docs/spec/R8-oracles.md and the session brief, and the page wiring.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { enigma, permutationAt, runEnigma, type EnigmaSettings, type RotorName } from './enigma';
import { runHill } from './hill';
import { topics } from './index';
import { applyMirror, runMirror } from './mirror';
import { SAMPLE_CIPHER_HISTORY, SAMPLE_FERRY, SAMPLE_SHORT } from './samples';
import { attackPicture, attackTrace, enigmaPicture, enigmaTrace, hillPicture, hillTrace, mirrorPicture, mirrorTrace } from './trace';
import { breakVigenere, vigenereEncrypt } from './vigenereAttack';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
const letters = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
const render = (id: string) => renderToString(createElement(() => topics.find((topic) => topic.id === id)!.render()));

/* ---------- Atbash and ROT13 ---------- */

describe('Atbash trace', () => {
  it('meets the trace contract on the page default and on ROT13', () => {
    for (const [text, cipher] of [
      ['hello world', 'atbash'],
      ['green', 'rot13'],
    ] as const) {
      const run = runMirror(text, cipher).trace!;
      expectTraceContract(mirrorTrace('atbash', run), 'atbash', run.steps.map(mirrorPicture));
    }
  });

  it('maps A to Z and Z to A, and every letter to its mirror (checked by an independent formula)', () => {
    // An independent mirror: 'a' + 'z' = 97 + 122 = 219, so the mirror of code c is 219 − c.
    const mirror = ALPHABET.split('').map((ch) => String.fromCharCode(219 - ch.charCodeAt(0))).join('');
    expect(mirror).toBe('zyxwvutsrqponmlkjihgfedcba');
    expect(applyMirror('atbash', ALPHABET)).toBe(mirror);
    expect(applyMirror('atbash', 'a')).toBe('z');
    expect(applyMirror('atbash', 'z')).toBe('a');
  });

  it('is self-inverse: two passes give the message back, and the trace ends there', () => {
    expect(applyMirror('atbash', applyMirror('atbash', ALPHABET))).toBe(ALPHABET);
    expect(applyMirror('rot13', applyMirror('rot13', ALPHABET))).toBe(ALPHABET);
    const run = runMirror('hello world', 'atbash').trace!;
    const trace = mirrorTrace('atbash', run);
    expect(run.back).toBe(run.input);
    expect(run.output).toBe('SVOOLDLIOW');
    const last = trace.steps.at(-1)!;
    expect(last.change).toMatchObject({ kind: 'done', done1: 10, done2: 10 });
    expect(trace.result.stats).toEqual({ firstPass: 10, secondPass: 10 });
    expect(trace.result.summary).toBe('Atbash turns helloworld into SVOOLDLIOW, and running it again gives helloworld back.');
  });

  it('reuses each step note as the text of the step', () => {
    const run = runMirror('hold', 'atbash').trace!;
    mirrorTrace('atbash', run).steps.forEach((step, i) => {
      expect(step.explain.what).toBe(run.steps[i].note);
      expect(step.a11y).toContain(run.steps[i].note);
    });
  });
});

/* ---------- Hill cipher ---------- */

describe('Hill cipher trace', () => {
  const STALLINGS = '17 17 5 21 18 21 2 2 19';
  /** An independent Hill multiplication: each block times the key, modulo 26. */
  const hill = (text: string, key: number[][]) => {
    const n = key.length;
    const nums = letters(text).split('').map((ch) => ch.charCodeAt(0) - 97);
    let out = '';
    for (let b = 0; b < nums.length; b += n) {
      for (const row of key) out += ALPHABET[row.reduce((sum, k, c) => sum + k * nums[b + c], 0) % 26];
    }
    return out;
  };

  it('meets the trace contract on the page default, a decryption, a 2 by 2 key and a key with no inverse', () => {
    for (const [text, key, size, mode] of [
      ['pay more money', STALLINGS, 3, 'encrypt'],
      ['LNSHDLEWMTRW', STALLINGS, 3, 'decrypt'],
      ['help', '3 3 2 5', 2, 'encrypt'],
      ['help', '1 2 3 4', 2, 'encrypt'],
    ] as const) {
      const run = runHill(text, key, size, mode).trace!;
      expectTraceContract(hillTrace('hill-cipher', run), 'hill-cipher', run.steps.map(hillPicture));
    }
  });

  it('2 by 2 page key 3 3 2 5: one product by hand, and encrypt then decrypt gives the message back', () => {
    const enc = runHill('help', '3 3 2 5', 2, 'encrypt').trace!;
    // By hand: h = 7, e = 4. Row 1 is 3×7 + 3×4 = 33, and 33 mod 26 = 7, the letter h.
    expect(enc.blocks[0].sums[0]).toBe(33);
    expect(enc.blocks[0].output[0]).toBe(7);
    expect(enc.output).toBe(hill('help', [[3, 3], [2, 5]]).toUpperCase());
    expect(enc.output).toBe('HIAT');
    const dec = runHill(enc.output, '3 3 2 5', 2, 'decrypt').trace!;
    // By hand: det = 3×5 − 3×2 = 9, and 9 × 3 = 27 = 1 mod 26, so the inverse key is 3 × [5 −3; −2 3] mod 26 = [15 17; 20 9].
    expect(dec.detMod).toBe(9);
    expect(dec.detInverse).toBe(3);
    expect(dec.inverse).toEqual([[15, 17], [20, 9]]);
    expect(hill('HIAT', [[15, 17], [20, 9]])).toBe('help');
    expect(dec.output).toBe('help');
  });

  it('3 by 3 page default: matches an independent multiplication and decrypts back', () => {
    const key = [[17, 17, 5], [21, 18, 21], [2, 2, 19]];
    const enc = runHill('pay more money', STALLINGS, 3, 'encrypt').trace!;
    expect(enc.output).toBe(hill('paymoremoney', key).toUpperCase());
    // The textbook answer (Stallings' worked example, with the key times the block as a column).
    expect(enc.output).toBe('LNSHDLEWMTRW');
    expect(runHill(enc.output, STALLINGS, 3, 'decrypt').trace!.output).toBe('paymoremoney');
  });

  it('ends on the generator’s own answer', () => {
    const run = runHill('pay more money', STALLINGS, 3, 'encrypt').trace!;
    const trace = hillTrace('hill-cipher', run);
    expect(trace.steps.at(-1)!.change.kind).toBe('done');
    expect(trace.result.stats.letters).toBe(run.input.length);
    expect(trace.result.summary).toBe(`The ciphertext is ${run.output}.`);
    const stuck = hillTrace('hill-cipher', runHill('help', '1 2 3 4', 2, 'encrypt').trace!);
    expect(stuck.steps.at(-1)!.change.kind).toBe('stuck');
    expect(stuck.result.summary).toMatch(/no inverse/);
  });
});

/* ---------- Enigma ---------- */

describe('Enigma trace', () => {
  const settings = (rotors: RotorName[], rings: string, start: string, plugs = ''): EnigmaSettings => ({
    rotors: rotors as [RotorName, RotorName, RotorName],
    rings,
    start,
    plugs,
  });
  const DEFAULT = settings(['I', 'II', 'III'], 'AAA', 'ADU', 'AV BS CG DL');
  const ARMY = settings(['II', 'IV', 'V'], 'BUL', 'BLA', 'AV BS CG DL FU HZ IN KM OW RX');

  /**
   * An independent Enigma I written for this test: the historical rotor wirings and notches, reflector B,
   * the double step, and the inverse wire found with indexOf rather than a table.
   */
  function reference(text: string, s: EnigmaSettings) {
    const WIRING: Record<RotorName, [string, string]> = {
      I: ['EKMFLGDQVZNTOWYHXUSPAIBRCJ', 'Q'],
      II: ['AJDKSIRUXBLHWTMCQGZNPYFVOE', 'E'],
      III: ['BDFHJLCPRTXVZNYEIWGAKMUSQO', 'V'],
      IV: ['ESOVPZJAYQUIRHXLNFTGKDCMWB', 'J'],
      V: ['VZBRGITYUPSDNHLXAWMJQOFECK', 'Z'],
    };
    const B = 'YRUHQSLDPXNGOKMIEBFZCWVJAT';
    const n = (ch: string) => ch.charCodeAt(0) - 65;
    const m = (x: number) => ((x % 26) + 26) % 26;
    const pairs = s.plugs.toUpperCase().replace(/[^A-Z]/g, '');
    const plug = (c: number) => {
      for (let i = 0; i < pairs.length; i += 2) {
        if (n(pairs[i]) === c) return n(pairs[i + 1]);
        if (n(pairs[i + 1]) === c) return n(pairs[i]);
      }
      return c;
    };
    const wires = s.rotors.map((name) => WIRING[name][0]);
    const notches = s.rotors.map((name) => n(WIRING[name][1]));
    const rings = s.rings.split('').map(n);
    const pos = s.start.split('').map(n);
    let out = '';
    for (const ch of text.toUpperCase().replace(/[^A-Z]/g, '')) {
      if (pos[1] === notches[1]) {
        pos[0] = m(pos[0] + 1);
        pos[1] = m(pos[1] + 1);
      } else if (pos[2] === notches[2]) pos[1] = m(pos[1] + 1);
      pos[2] = m(pos[2] + 1);
      let c = plug(n(ch));
      for (const i of [2, 1, 0]) c = m(n(wires[i][m(c + pos[i] - rings[i])]) - pos[i] + rings[i]);
      c = n(B[c]);
      for (const i of [0, 1, 2]) c = m(wires[i].indexOf(String.fromCharCode(65 + m(c + pos[i] - rings[i]))) - pos[i] + rings[i]);
      out += String.fromCharCode(65 + plug(c));
    }
    return out;
  }

  it('meets the trace contract on the page default and on the 1941 army message', () => {
    for (const [text, s] of [
      ['HELLO WORLD', DEFAULT],
      ['EDPUD NRGYS ZRCXN UYTPO MRMBO FKTBZ', ARMY],
    ] as const) {
      const run = runEnigma(text, s).trace!;
      expectTraceContract(enigmaTrace('enigma', run), 'enigma', run.steps.map(enigmaPicture));
    }
  });

  it('gives the published Enigma I test vector AAAAA → BDZGO (rotors I II III, rings AAA, start AAA, reflector B)', () => {
    const s = settings(['I', 'II', 'III'], 'AAA', 'AAA');
    expect(reference('AAAAA', s)).toBe('BDZGO');
    expect(runEnigma('AAAAA', s).trace!.output).toBe('BDZGO');
  });

  it('gives the published ring-setting vector AAAAA → EWTYX (rotors I II III, rings BBB, start AAA)', () => {
    const s = settings(['I', 'II', 'III'], 'BBB', 'AAA');
    expect(reference('AAAAA', s)).toBe('EWTYX');
    expect(runEnigma('AAAAA', s).trace!.output).toBe('EWTYX');
  });

  it('decrypts the start of the published 1941 army message to AUFKLXABTEILUNGXVONXKURTINOWAX', () => {
    const text = 'EDPUD NRGYS ZRCXN UYTPO MRMBO FKTBZ';
    expect(reference(text, ARMY)).toBe('AUFKLXABTEILUNGXVONXKURTINOWAX');
    expect(runEnigma(text, ARMY).trace!.output).toBe('AUFKLXABTEILUNGXVONXKURTINOWAX');
  });

  it('agrees with the independent machine on the page default and the presets', () => {
    for (const [text, s] of [
      ['HELLO WORLD', DEFAULT],
      ['EDPUD NRGYS ZRCXN UYTPO MRMBO FKTBZ', ARMY],
      ['ATTACK AT DAWN', settings(['V', 'III', 'I'], 'CQX', 'ZEV', 'QW ER TY')],
      ['AAAAA', settings(['I', 'II', 'III'], 'BBB', 'AAA')],
    ] as const) {
      expect(runEnigma(text, s).trace!.output).toBe(reference(text, s));
    }
  });

  it('same settings decrypt what they encrypt, and no letter ever becomes itself', () => {
    const run = runEnigma('HELLO WORLD', DEFAULT).trace!;
    expect(enigma(run.output, DEFAULT)).toBe('HELLOWORLD');
    for (const press of run.presses) {
      expect(press.lamp).not.toBe(press.key);
      // At each rotor position, the whole machine has no fixed letter.
      permutationAt(run.machine, press.after).forEach((lamp, key) => expect(lamp).not.toBe(key));
    }
  });

  it('ends on the generator’s own answer', () => {
    const run = runEnigma('HELLO WORLD', DEFAULT).trace!;
    const trace = enigmaTrace('enigma', run);
    expect(trace.steps.length).toBe(4 * run.input.length);
    expect(trace.steps.at(-1)!.change).toEqual({ kind: 'out', press: 9, lit: 10 });
    expect(trace.result.stats.lamps).toBe(run.output.length);
    expect(trace.result.stats.middleTurns).toBe(run.presses.filter((press) => press.turned[1]).length);
    expect(trace.result.stats.leftTurns).toBe(run.presses.filter((press) => press.turned[0]).length);
    expect(trace.result.summary).toBe(`With these settings, HELLOWORLD becomes ${run.output}.`);
  });
});

/* ---------- Breaking Vigenère ---------- */

describe('Breaking Vigenère trace', () => {
  /** An independent Vigenère: letter p with key letter k becomes (p + k) mod 26; other characters are dropped. */
  const encrypt = (text: string, key: string) =>
    letters(text)
      .split('')
      .map((ch, i) => ALPHABET[(ch.charCodeAt(0) - 97 + key.toLowerCase().charCodeAt(i % key.length) - 97) % 26])
      .join('');

  it('meets the trace contract on the page preset and on another key', () => {
    for (const text of [vigenereEncrypt(SAMPLE_CIPHER_HISTORY, 'LEMON'), vigenereEncrypt(SAMPLE_FERRY, 'WALRUS')]) {
      const run = breakVigenere(text).trace!;
      expectTraceContract(attackTrace('vigenere-attack', run), 'vigenere-attack', run.steps.map(attackPicture));
    }
  });

  it('on the page preset, recovers the key that made the ciphertext', () => {
    const ciphertext = vigenereEncrypt(SAMPLE_CIPHER_HISTORY, 'LEMON');
    // The site's cipher made the same ciphertext as the independent one.
    expect(letters(ciphertext)).toBe(encrypt(SAMPLE_CIPHER_HISTORY, 'LEMON'));
    const run = breakVigenere(ciphertext).trace!;
    expect(run.key).toBe('LEMON');
    expect(run.length).toBe(5);
    expect(run.looksEnglish).toBe(true);
    expect(letters(run.plaintext)).toBe(letters(SAMPLE_CIPHER_HISTORY));
    expect(breakVigenere(vigenereEncrypt(SAMPLE_FERRY, 'WALRUS')).trace!.key).toBe('WALRUS');
  });

  it('ends on the generator’s own answer', () => {
    const run = breakVigenere(vigenereEncrypt(SAMPLE_CIPHER_HISTORY, 'LEMON')).trace!;
    const trace = attackTrace('vigenere-attack', run);
    expect(trace.steps.at(-1)!.change.kind).toBe('done');
    expect(trace.result.stats.columns).toBe(run.length);
    expect(trace.result.stats.lengthsTried).toBe(run.maxKey);
    expect(trace.result.summary).toContain(`key ${run.key}`);
  });

  it('says so honestly when the "too short" preset defeats it, and gives an error and no trace below 60 letters', () => {
    const run = breakVigenere(vigenereEncrypt(SAMPLE_SHORT, 'HARBOUR')).trace!;
    expect(run.looksEnglish).toBe(false);
    expect(attackTrace('vigenere-attack', run).result.summary).toMatch(/probably failed/);
    for (const text of ['', 'abc', vigenereEncrypt('meet me at noon', 'KEY')]) {
      const result = breakVigenere(text);
      expect(result.trace).toBeUndefined();
      expect(result.error).toMatch(/at least 60 letters/);
    }
  });
});

/* ---------- the pages ---------- */

describe('classical pages show the steps as text', () => {
  it.each([
    ['atbash', 'Atbash, step by step', false],
    ['hill-cipher', 'Hill cipher, step by step', true],
    ['enigma', 'Enigma machine, step by step', false],
    ['vigenere-attack', 'Breaking Vigenère, step by step', true],
  ])('%s has a labelled region, the step list and the right honest note', (id, label, simplified) => {
    const html = render(id);
    expect(html).toContain(`role="region" aria-label="${label}"`);
    // React writes <!-- --> between the pieces of text.
    expect(html).toMatch(/All (<!-- -->)?\d+(<!-- -->)? steps as text/);
    expect(html.includes('Simplified for learning.')).toBe(simplified);
  });
});
