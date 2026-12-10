// Rabin-Karp: turn the pattern and every window of the text into a number (a
// hash) and compare the numbers. Sliding the window one place right updates
// its hash in a few sums, without reading the whole window again. Equal
// hashes only mean "maybe", so the letters are then checked one by one.

import { markJumps, paint, plural, type SearchStep } from './search';

export interface RkStep extends SearchStep {
  /** The window's hash, once it is known. */
  t: number | null;
  /** The pattern's hash, once it is known. */
  p: number | null;
  /** The arithmetic of this step, one line each. */
  working: string[];
  /** A second column of arithmetic, shown beside the first: the first window's hash, next to the pattern's. */
  working2?: string[];
  /** How the hash comparison came out, on the steps that make one or follow from one. */
  verdict?: 'equal' | 'differ' | 'match' | 'false-alarm';
  falseAlarms: number[];
  hashChecks: number;
}

export interface RkTrace {
  text: string;
  pattern: string;
  base: number;
  modulus: number;
  /** base^(m - 1) mod modulus: what the letter leaving the window is worth. */
  high: number;
  patternHash: number;
  /** The hash of every window, in order. */
  windowHashes: number[];
  found: number[];
  falseAlarms: number[];
  comparisons: number;
  hashChecks: number;
  steps: RkStep[];
}

export const rkPseudocode = [
  'h = b^(m − 1) mod q',
  'p = hash(P);  t = hash(T[0 .. m − 1])',
  'for s from 0 to n − m:',
  '  if p == t:',
  '    if T[s .. s + m − 1] == P, letter by letter:',
  '      report a match at s',
  '    else: a false alarm',
  '  if s < n − m:',
  '    t = (b × (t − v(T[s]) × h) + v(T[s + m])) mod q',
  'return the matches',
];

/** What a character is worth in the hash: digits count as themselves, letters a to z as 1 to 26. */
export function letterValue(ch: string): number {
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48;
  return ch.charCodeAt(0) - 96;
}

/** A number with a real minus sign, as in the notes. */
const signed = (x: number) => (x < 0 ? `−${-x}` : `${x}`);

/** Proper remainder: always between 0 and q - 1, even for negative numbers. */
const mod = (x: number, q: number) => ((x % q) + q) % q;

/** The hash of a word: its values read as the digits of a number in base b, reduced mod q (Horner's rule). */
export function hashOf(word: string, base: number, modulus: number): number {
  let h = 0;
  for (const ch of word) h = mod(h * base + letterValue(ch), modulus);
  return h;
}

export const BASE_RANGE = [2, 64] as const;
export const MODULUS_RANGE = [2, 997] as const;

/** Reads the base and modulus typed by the visitor. */
export function parseHashSettings(baseRaw: string, modulusRaw: string): { base?: number; modulus?: number; error?: string } {
  const base = Number(baseRaw.trim());
  const modulus = Number(modulusRaw.trim());
  if (baseRaw.trim() === '' || !Number.isInteger(base) || base < BASE_RANGE[0] || base > BASE_RANGE[1]) {
    return { error: `Make the base b a whole number from ${BASE_RANGE[0]} to ${BASE_RANGE[1]}, for example 10.` };
  }
  if (modulusRaw.trim() === '' || !Number.isInteger(modulus) || modulus < MODULUS_RANGE[0] || modulus > MODULUS_RANGE[1]) {
    return { error: `Make the modulus q a whole number from ${MODULUS_RANGE[0]} to ${MODULUS_RANGE[1]}, for example 13. A prime works best.` };
  }
  return { base, modulus };
}

export function runRabinKarp(text: string, pattern: string, base: number, modulus: number): RkTrace {
  const n = text.length;
  const m = pattern.length;
  const b = base;
  const q = modulus;
  const steps: RkStep[] = [];
  const found: number[] = [];
  const falseAlarms: number[] = [];
  const windowHashes: number[] = [];
  let comparisons = 0;
  let hashChecks = 0;
  let p: number | null = null;
  let t: number | null = null;

  const push = (step: Omit<RkStep, 'found' | 'falseAlarms' | 'comparisons' | 'hashChecks' | 'p' | 't'>) =>
    steps.push({ ...step, p, t, found: [...found], falseAlarms: [...falseAlarms], comparisons, hashChecks });

  // h: what the first letter of a window is worth, so it can be taken away again.
  let high = 1;
  for (let k = 1; k < m; k++) high = (high * b) % q;
  push({
    line: 0,
    shift: 0,
    note:
      `In a window of ${m}, the first letter is multiplied by b a total of ${m - 1} times. ` +
      `So h = ${b}^${m - 1} mod ${q} = ${high} is what it is worth, and what must be taken away when it leaves the window.`,
    working: [`h = ${b}^${m - 1} mod ${q} = ${high}`],
    text: {},
    pattern: {},
    tags: {},
    patternTags: {},
  });

  // The pattern's hash and the first window's hash, by Horner's rule.
  const horner = (word: string, name: string) => {
    const lines: string[] = [];
    let h = 0;
    for (const ch of word) {
      const next = mod(h * b + letterValue(ch), q);
      lines.push(`${name} = (${h} × ${b} + ${letterValue(ch)}) mod ${q} = ${next}`);
      h = next;
    }
    return { h, lines };
  };
  const ph = horner(pattern, 'p');
  const th = horner(text.slice(0, m), 't');
  p = ph.h;
  t = th.h;
  windowHashes.push(t);
  push({
    line: 1,
    shift: 0,
    note:
      `Read each word as a number in base ${b} and keep only the remainder mod ${q}: multiply by ${b}, add the next value, take the remainder. ` +
      `The pattern gives p = ${p} and the first window gives t = ${t}.`,
    working: ph.lines,
    working2: th.lines,
    text: paint({}, 0, m, 'look'),
    pattern: paint({}, 0, m, 'look'),
    tags: { 0: 's' },
    patternTags: {},
  });

  for (let s = 0; s + m <= n; s++) {
    hashChecks++;
    const equal = p === t;
    push({
      line: 3,
      shift: s,
      note: equal
        ? `p = ${p} and t = ${t} are equal, so the window ${text.slice(s, s + m)} might be the pattern. Hashes can collide, so check the letters.`
        : `p = ${p} but t = ${t}, so the window ${text.slice(s, s + m)} cannot be the pattern. No letters need to be compared.`,
      working: [`p = ${p},  t = ${t}:  ${equal ? 'equal' : 'different'}`],
      verdict: equal ? 'equal' : 'differ',
      text: {},
      pattern: {},
      tags: { [s]: 's' },
      patternTags: {},
    });

    if (equal) {
      let j = 0;
      while (j < m) {
        comparisons++;
        const same = text[s + j] === pattern[j];
        const tone = same ? 'match' : 'mismatch';
        push({
          line: 4,
          shift: s,
          note: same
            ? `T[${s + j}] = ${text[s + j]} and P[${j}] = ${pattern[j]} are the same.`
            : `T[${s + j}] = ${text[s + j]} but P[${j}] = ${pattern[j]}: the letters differ even though the hashes are equal.`,
          working: [`T[${s + j}] = ${text[s + j]},  P[${j}] = ${pattern[j]}`],
          verdict: 'equal',
          text: { ...paint({}, s, j, 'known'), [s + j]: tone },
          pattern: { ...paint({}, 0, j, 'known'), [j]: tone },
          tags: { [s + j]: 's+j' },
          patternTags: { [j]: 'j' },
        });
        if (!same) break;
        j++;
      }
      if (j === m) {
        found.push(s);
        push({
          line: 5,
          shift: s,
          note: `All ${m} letters match, so the pattern appears at position ${s}.`,
          working: [`match at ${s}`],
          verdict: 'match',
          text: paint({}, s, m, 'match'),
          pattern: paint({}, 0, m, 'match'),
          tags: { [s]: 's' },
          patternTags: {},
        });
      } else {
        falseAlarms.push(s);
        push({
          line: 6,
          shift: s,
          note:
            `A false alarm: ${text.slice(s, s + m)} and ${pattern} are different words with the same hash, ${t}. ` +
            `Only ${q} hash values exist, so different words must sometimes share one. Checking the letters keeps the answer right.`,
          working: [`false alarm at ${s}`],
          verdict: 'false-alarm',
          text: paint({}, s, m, 'mismatch'),
          pattern: paint({}, 0, m, 'mismatch'),
          tags: { [s]: 's' },
          patternTags: {},
        });
      }
    }

    if (s + m < n) {
      const out = letterValue(text[s]);
      const incoming = letterValue(text[s + m]);
      const before: number = t;
      const raw = b * (before - out * high) + incoming;
      t = mod(raw, q);
      windowHashes.push(t);
      push({
        line: 8,
        shift: s + 1,
        note:
          `Slide the window one place. Take away the leaving ${text[s]} (worth ${out} × h = ${out * high}), ` +
          `shift what is left by multiplying by ${b}, and add the arriving ${text[s + m]} (worth ${incoming}). The new t is ${t}.`,
        working: [
          `t = (${b} × (${before} − ${out} × ${high}) + ${incoming}) mod ${q}`,
          `  = ${signed(raw)} mod ${q} = ${t}`,
        ],
        text: { [s]: 'faded', ...paint({}, s + 1, m - 1, 'idle'), [s + m]: 'look' },
        pattern: {},
        tags: { [s + 1]: 's' },
        patternTags: {},
      });
    }
  }

  push({
    line: 9,
    shift: n - m,
    note:
      `Done after ${plural(hashChecks, 'hash comparison')} and ${plural(comparisons, 'letter comparison')}. ` +
      (found.length === 0 ? 'The pattern was not found' : `The pattern was found ${found.length === 1 ? 'once' : `${found.length} times`}`) +
      (falseAlarms.length === 0 ? ', with no false alarms.' : `, and there ${falseAlarms.length === 1 ? 'was 1 false alarm' : `were ${falseAlarms.length} false alarms`}.`),
    working: [],
    text: {},
    pattern: {},
    tags: {},
    patternTags: {},
  });

  markJumps(steps);
  return { text, pattern, base, modulus, high, patternHash: p, windowHashes, found, falseAlarms, comparisons, hashChecks, steps };
}
