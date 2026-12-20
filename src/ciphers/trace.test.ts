// The trace adapters for every cipher except additive (which is a pilot, in engine/pilots.test.ts).
//
// Three kinds of test:
//   - the trace contract (engine/contract.ts): the shared trace says the same as the cipher's own steps;
//   - known-answer vectors, checked against the cipher AND against a small independent version written here;
//   - the trace's last step and result agree with the cipher's own final answer.

import { describe, expect, it } from 'vitest';
import { expectTraceContract, fingerprint } from '../engine/contract';
import { findCipher } from './index';
import { cipherTrace, gridTrace, letterTrace, permutationTrace, playfairTrace, stripTrace } from './trace';
import type { Cipher, GridTrace, KeyValues, Mode, PermutationTrace, PlayfairTrace, StripTrace, Trace } from './types';

const IDS = ['multiplicative', 'affine', 'substitution', 'autokey', 'vigenere', 'playfair', 'rail-fence', 'columnar', 'keyed-transposition'];

const cipherOf = (id: string) => findCipher(id)!;
const run = (id: string, text: string, key: KeyValues, mode: Mode) => cipherOf(id).run(text, key, mode);

/** What each of the cipher's own steps shows, in the shape the adapter uses for `change`. */
const pictures = (trace: Trace): unknown[] => (trace.view === 'strip' ? trace.steps.map((step) => ({ out: step.out })) : trace.steps);

/** The page's default input, and the same message sent back the other way. */
function inputs(cipher: Cipher): { text: string; key: KeyValues; mode: Mode }[] {
  const first = cipher.examples[0];
  const back = cipher.run(first.text, first.key, first.mode).output;
  return [first, { text: back, key: first.key, mode: first.mode === 'encrypt' ? 'decrypt' : 'encrypt' }];
}

/* ---------- independent versions, written without the site's cipher code ---------- */

const A = 'A'.charCodeAt(0);
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '');
const fromNum = (n: number) => String.fromCharCode((((n % 26) + 26) % 26) + A);

function vigenereByHand(text: string, keyword: string, sign: 1 | -1) {
  const key = clean(keyword);
  return [...clean(text)].map((ch, i) => fromNum(ch.charCodeAt(0) - A + sign * (key.charCodeAt(i % key.length) - A))).join('');
}

function affineByHand(text: string, a: number, b: number) {
  return [...clean(text)].map((ch) => fromNum(a * (ch.charCodeAt(0) - A) + b)).join('');
}

function railFenceByHand(text: string, rails: number) {
  const rows: string[] = Array(rails).fill('');
  let row = 0;
  let step = 1;
  for (const ch of clean(text)) {
    rows[row] += ch;
    if (row === 0) step = 1;
    else if (row === rails - 1) step = -1;
    row += step;
  }
  return rows.join('');
}

function playfairByHand(text: string, keyword: string) {
  const square: string[] = [];
  for (const ch of clean(keyword).replace(/J/g, 'I') + 'ABCDEFGHIKLMNOPQRSTUVWXYZ') if (!square.includes(ch)) square.push(ch);
  const letters = clean(text).replace(/J/g, 'I');
  const pairs: string[] = [];
  for (let i = 0; i < letters.length; ) {
    const a = letters[i];
    const b = letters[i + 1];
    if (!b) {
      pairs.push(a + 'X');
      i += 1;
    } else if (a === b) {
      pairs.push(a + 'X');
      i += 1;
    } else {
      pairs.push(a + b);
      i += 2;
    }
  }
  return pairs
    .map(([a, b]) => {
      const ia = square.indexOf(a);
      const ib = square.indexOf(b);
      const [ra, ca, rb, cb] = [Math.floor(ia / 5), ia % 5, Math.floor(ib / 5), ib % 5];
      if (ra === rb) return square[ra * 5 + ((ca + 1) % 5)] + square[rb * 5 + ((cb + 1) % 5)];
      if (ca === cb) return square[((ra + 1) % 5) * 5 + ca] + square[((rb + 1) % 5) * 5 + cb];
      return square[ra * 5 + cb] + square[rb * 5 + ca];
    })
    .join('');
}

function multiplicativeByHand(text: string, k: number) {
  return [...clean(text)].map((ch) => fromNum(k * (ch.charCodeAt(0) - A))).join('');
}

/** The lecture's autokey: the first key is a number, then each plaintext letter is the key for the next one. */
function autokeyByHand(text: string, k1: number) {
  let key = k1;
  return [...clean(text)]
    .map((ch) => {
      const p = ch.charCodeAt(0) - A;
      const c = fromNum(p + key);
      key = p;
      return c;
    })
    .join('');
}

function columnarByHand(text: string, cols: number) {
  const letters = clean(text);
  let out = '';
  for (let c = 0; c < cols; c++) for (let i = c; i < letters.length; i += cols) out += letters[i];
  return out;
}

/** Block permutation: output position j of each block takes input position key[j]; a short last block gets z. */
function keyedTranspositionByHand(text: string, key: number[]) {
  let letters = clean(text);
  while (letters.length % key.length !== 0) letters += 'Z';
  let out = '';
  for (let start = 0; start < letters.length; start += key.length) for (const from of key) out += letters[start + from - 1];
  return out;
}

/* ---------- the tests ---------- */

describe('the trace contract, for every cipher', () => {
  for (const id of IDS) {
    const cipher = cipherOf(id);
    for (const [n, input] of inputs(cipher).entries()) {
      it(`${id}: ${n === 0 ? 'the page\'s default input' : 'the answer sent back the other way'} (${input.mode})`, () => {
        const steps = cipher.run(input.text, input.key, input.mode);
        const before = fingerprint(steps);
        const trace = cipherTrace(id, steps, input.mode);
        expectTraceContract(trace, id, pictures(steps));
        // The adapter changed nothing in the cipher's own steps, and the steps are the same as a fresh run.
        expect(fingerprint(steps)).toBe(before);
        expect(fingerprint(cipher.run(input.text, input.key, input.mode))).toBe(before);
        // Making the trace twice gives the same trace.
        expect(cipherTrace(id, cipher.run(input.text, input.key, input.mode), input.mode)).toEqual(trace);
      });
    }
  }

  it('the strip view keeps the pilot letterTrace pictures, counters and result', () => {
    const steps = run('vigenere', 'She is listening', { keyword: 'PASCAL' }, 'encrypt') as StripTrace;
    const trace = stripTrace('vigenere', steps, 'encrypt');
    expect(trace.result).toEqual({ summary: 'The ciphertext is HHWKSWXSLGNTCG.', stats: { letters: 14 } });
    const pilot = letterTrace('vigenere', steps, 'encrypt');
    trace.steps.forEach((step, i) => {
      expect(step.change).toEqual(pilot.steps[i].change);
      expect(step.counters).toEqual(pilot.steps[i].counters);
    });
  });

  it('additive (the pilot) reads the same on the page, which now uses cipherTrace, as in letterTrace', () => {
    for (const mode of ['encrypt', 'decrypt'] as Mode[]) {
      const steps = run('additive', mode === 'encrypt' ? 'hello' : 'WTAAD', { k: '15' }, mode) as StripTrace;
      const page = cipherTrace('additive', steps, mode);
      const pilot = letterTrace('additive', steps, mode);
      expectTraceContract(page, 'additive', steps.steps.map((step) => ({ out: step.out })));
      expect(page.steps.map((step) => step.a11y)).toEqual(pilot.steps.map((step) => step.a11y));
      expect(page.result).toEqual(pilot.result);
    }
  });
});

describe('the last step and the result agree with the cipher\'s own answer', () => {
  for (const id of IDS) {
    it(id, () => {
      const cipher = cipherOf(id);
      for (const input of [...inputs(cipher), ...cipher.examples]) {
        const steps = cipher.run(input.text, input.key, input.mode);
        const trace = cipherTrace(id, steps, input.mode);
        const last = trace.steps.at(-1)!.change as { out: string };
        expect(last.out).toBe(steps.output);
        expect(trace.result.summary).toContain(`The ${input.mode === 'encrypt' ? 'ciphertext' : 'plaintext'} is ${steps.output}.`);
        expect(trace.steps.at(-1)!.a11y).toContain(`so far is ${steps.output}.`);
      }
    });
  }
});

describe('known-answer vectors', () => {
  it('Vigenère, keyword LEMON: ATTACKATDAWN gives LXFOPVEFRNHR', () => {
    expect(vigenereByHand('ATTACKATDAWN', 'LEMON', 1)).toBe('LXFOPVEFRNHR');
    expect(run('vigenere', 'ATTACKATDAWN', { keyword: 'LEMON' }, 'encrypt').output).toBe('LXFOPVEFRNHR');
    expect(vigenereByHand('LXFOPVEFRNHR', 'LEMON', -1)).toBe('ATTACKATDAWN');
    // The site writes plaintext in lowercase.
    expect(run('vigenere', 'LXFOPVEFRNHR', { keyword: 'LEMON' }, 'decrypt').output).toBe('attackatdawn');
  });

  it('affine, a = 5 and b = 8: AFFINECIPHER gives IHHWVCSWFRCP', () => {
    expect(affineByHand('AFFINECIPHER', 5, 8)).toBe('IHHWVCSWFRCP');
    expect(run('affine', 'AFFINECIPHER', { k1: '5', k2: '8' }, 'encrypt').output).toBe('IHHWVCSWFRCP');
    // 5 × 21 = 105 = 4 × 26 + 1, so the inverse of 5 is 21.
    expect(affineByHand('IHHWVCSWFRCP', 21, -8 * 21)).toBe('AFFINECIPHER');
    expect(run('affine', 'IHHWVCSWFRCP', { k1: '5', k2: '8' }, 'decrypt').output).toBe('affinecipher');
  });

  it('rail fence, 3 rails: WEAREDISCOVEREDFLEEATONCE gives WECRLTEERDSOEEFEAOCAIVDEN', () => {
    expect(railFenceByHand('WEAREDISCOVEREDFLEEATONCE', 3)).toBe('WECRLTEERDSOEEFEAOCAIVDEN');
    expect(run('rail-fence', 'WEAREDISCOVEREDFLEEATONCE', { rails: '3' }, 'encrypt').output).toBe('WECRLTEERDSOEEFEAOCAIVDEN');
    expect(run('rail-fence', 'WECRLTEERDSOEEFEAOCAIVDEN', { rails: '3' }, 'decrypt').output).toBe('wearediscoveredfleeatonce');
  });

  it('Playfair, key PLAYFAIREXAMPLE: HIDETHEGOLDINTHETREESTUMP gives BMODZBXDNABEKUDMUIXMMOUVIF', () => {
    expect(playfairByHand('HIDETHEGOLDINTHETREESTUMP', 'PLAYFAIREXAMPLE')).toBe('BMODZBXDNABEKUDMUIXMMOUVIF');
    expect(run('playfair', 'HIDETHEGOLDINTHETREESTUMP', { keyword: 'PLAYFAIREXAMPLE' }, 'encrypt').output).toBe(
      'BMODZBXDNABEKUDMUIXMMOUVIF',
    );
    // Decrypting keeps the bogus x that split the double e of "trees".
    expect(run('playfair', 'BMODZBXDNABEKUDMUIXMMOUVIF', { keyword: 'PLAYFAIREXAMPLE' }, 'decrypt').output).toBe(
      'hidethegoldinthetrexestump',
    );
  });

  it('the lecture examples on the other pages match an independent version', () => {
    expect(multiplicativeByHand('hello', 7)).toBe('XCZZU');
    expect(run('multiplicative', 'hello', { k: '7' }, 'encrypt').output).toBe('XCZZU');
    expect(autokeyByHand('Attack is today', 12)).toBe('MTMTCMSALHRDY');
    expect(run('autokey', 'Attack is today', { k1: '12' }, 'encrypt').output).toBe('MTMTCMSALHRDY');
    expect(vigenereByHand('She is listening', 'PASCAL', 1)).toBe('HHWKSWXSLGNTCG');
    expect(railFenceByHand('Meet me at the park', 2)).toBe('MEMATEAKETETHPR');
    expect(run('rail-fence', 'Meet me at the park', { rails: '2' }, 'encrypt').output).toBe('MEMATEAKETETHPR');
    expect(columnarByHand('Meet me at the park', 4)).toBe('MMTAEEHREAEKTTP');
    expect(run('columnar', 'Meet me at the park', { cols: '4' }, 'encrypt').output).toBe('MMTAEEHREAEKTTP');
    expect(keyedTranspositionByHand('Enemy attacks tonight', [3, 1, 4, 5, 2])).toBe('EEMYNTAACTTKONSHITZG');
    expect(run('keyed-transposition', 'Enemy attacks tonight', { key: '3 1 4 5 2' }, 'encrypt').output).toBe('EEMYNTAACTTKONSHITZG');
    // A table cipher has no formula: the independent answer is the table read letter by letter.
    const table = 'NOATRBECFUXDQGYLKHVIJMPZSW';
    const byTable = [...clean('hello')].map((ch) => table[ch.charCodeAt(0) - A]).join('');
    expect(run('substitution', 'hello', { table }, 'encrypt').output).toBe(byTable);
  });

  it('Playfair on an odd-length message: the site adds a bogus z at the end, where many books add x', () => {
    // "instruments" has 11 letters. The site's own rule (How it works) pads with z, so the last pair is "sz".
    expect(run('playfair', 'instruments', { keyword: 'monarchy' }, 'encrypt').output).toBe('GATLMZCLRQTX');
    // The independent version pads with x, as many textbooks do, and differs only in the last pair.
    expect(playfairByHand('instruments', 'monarchy')).toBe('GATLMZCLRQXA');
    expect(playfairByHand('instrumentsz', 'monarchy')).toBe('GATLMZCLRQTX');
  });

  it('the independent versions agree with the site on longer messages too', () => {
    const message = 'the quick brown fox jumps over the lazy dog';
    expect(run('vigenere', message, { keyword: 'PASCAL' }, 'encrypt').output).toBe(vigenereByHand(message, 'PASCAL', 1));
    for (const a of [1, 3, 5, 7, 25]) {
      expect(run('affine', message, { k1: String(a), k2: '11' }, 'encrypt').output).toBe(affineByHand(message, a, 11));
    }
    for (const rails of [2, 3, 4, 5]) {
      expect(run('rail-fence', message, { rails: String(rails) }, 'encrypt').output).toBe(railFenceByHand(message, rails));
    }
  });
});

describe('what the traces say', () => {
  it('Vigenère and autokey name the key for every letter', () => {
    const vigenere = stripTrace('vigenere', run('vigenere', 'ATTACKATDAWN', { keyword: 'LEMON' }, 'encrypt') as StripTrace, 'encrypt');
    expect(vigenere.steps[0].a11y).toBe(
      'Letter 1 of 12: a becomes L. (00 + 11) mod 26 = 11. The key for this letter is L, which is 11. The ciphertext so far is L.',
    );
    expect(vigenere.steps[0].explain.next).toBe('Next comes the letter t, with the key E.');
    expect(vigenere.steps.at(-1)!.explain.next).toBe('That was the last letter.');

    const autokey = stripTrace('autokey', run('autokey', 'Attack is today', { k1: '12' }, 'encrypt') as StripTrace, 'encrypt');
    expect(autokey.steps[0].a11y).toContain('The key for this letter is 12.');
    // From the second letter on, the key is the plaintext letter before it.
    expect(autokey.steps[1].a11y).toContain('The key for this letter is a, which is 0.');
    // The sum and the key are two sentences in the explanation too.
    expect(vigenere.steps[0].explain.why).toBe('(00 + 11) mod 26 = 11. The key for this letter is L, which is 11.');
    expect(autokey.steps[0].explain.why).toBe('(00 + 12) mod 26 = 12. The key for this letter is 12.');
  });

  it('the table cipher reads out the lookup, and one-key ciphers do not repeat the key', () => {
    const table = stripTrace('substitution', run('substitution', 'hi', { table: 'NOATRBECFUXDQGYLKHVIJMPZSW' }, 'encrypt') as StripTrace, 'encrypt');
    expect(table.steps[0].a11y).toBe('Letter 1 of 2: h becomes C. Find h in the top row, read the letter below. The ciphertext so far is C.');
    const affine = stripTrace('affine', run('affine', 'hello', { k1: '7', k2: '2' }, 'encrypt') as StripTrace, 'encrypt');
    expect(affine.steps[0].a11y).not.toContain('key for this letter');
  });

  it('Playfair names the rule for each pair and counts the rules', () => {
    const steps = run('playfair', 'instruments', { keyword: 'monarchy' }, 'encrypt') as PlayfairTrace;
    const trace = playfairTrace('playfair', steps, 'encrypt');
    trace.steps.forEach((step, i) => expect(step.event.rule).toBe(steps.steps[i].rule));
    const stats = trace.result.stats;
    expect(stats.sameRow + stats.sameColumn + stats.rectangle).toBe(stats.pairs);
    expect(stats.pairs).toBe(6);
    expect(trace.steps[0].a11y).toMatch(/^Pair 1 of 6: in becomes GA\. The letters are in different rows and columns/);
    const back = playfairTrace('playfair', run('playfair', 'GATLMZCLRQTX', { keyword: 'monarchy' }, 'decrypt') as PlayfairTrace, 'decrypt');
    expect(back.result.summary).toBe('The plaintext is instrumentsz. Any bogus letters added during encryption are still in it.');
  });

  it('the grid view writes every letter, then reads every letter', () => {
    const steps = run('rail-fence', 'Meet me at the park', { rails: '2' }, 'encrypt') as GridTrace;
    const trace = gridTrace('rail-fence', steps, 'encrypt');
    expect(trace.result.stats).toEqual({ written: 15, read: 15 });
    expect(trace.steps[0].a11y).toBe('Step 1 of 30: write m at rail 1, column 1.');
    expect(trace.steps[14].explain.next).toMatch(/^Every letter is in\. Next, start reading: read the rails/);
    expect(trace.steps[15].a11y).toBe('Step 16 of 30: read M from rail 1, column 1. The ciphertext so far is M.');
    const table = gridTrace('columnar', run('columnar', 'Meet me at the park', { cols: '4' }, 'encrypt') as GridTrace, 'encrypt');
    expect(table.steps[0].a11y).toBe('Step 1 of 30: write m at row 1, column 1.');
  });

  it('the permutation view says which key number moves each letter, and points out the bogus z', () => {
    const steps = run('keyed-transposition', 'Enemy attacks tonight', { key: '3 1 4 5 2' }, 'encrypt') as PermutationTrace;
    const trace = permutationTrace('keyed-transposition', steps, 'encrypt');
    expect(trace.steps[0].a11y).toBe(
      'Letter 1 of 20: position 1 of block 1 takes E, the letter from position 3. Number 1 of the encryption key is 3. The ciphertext so far is E.',
    );
    expect(trace.result.stats).toEqual({ letters: 20, blocks: 4 });
    expect(trace.result.summary).toBe('The ciphertext is EEMYNTAACTTKONSHITZG. It ends with 1 bogus z.');
    // "tonight" fills the last block with one z, at input position 5, which key number 4 takes.
    expect(trace.steps.filter((step) => step.explain.why?.includes('bogus z')).map((step) => step.change!.ch)).toEqual(['Z']);
    const back = permutationTrace('keyed-transposition', run('keyed-transposition', 'EEMYNTAACTTKONSHITZG', { key: '3 1 4 5 2' }, 'decrypt') as PermutationTrace, 'decrypt');
    expect(back.steps[0].a11y).toContain('decryption key');
  });
});
