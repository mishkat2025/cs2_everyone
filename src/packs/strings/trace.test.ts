// Trace adapters of the strings pack: each trace says the same as the page's own steps (the shared contract),
// its result is the generator's own answer, its counters never go down and agree with the steps' own events,
// and the answers are checked against reference code written here, not the pages' own helpers.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import type { Trace } from '../../engine/trace';
import { runHorspool } from './horspool';
import { topics } from './index';
import { runKmp } from './kmp';
import { runNaive } from './naive';
import { runPalindrome } from './palindrome';
import { parseHashSettings, runRabinKarp } from './rabinKarp';
import { parseCode, parsePlain, runDecode, runEncode } from './rle';
import { parseLetters, parseSearch } from './search';
import { horspoolTrace, kmpTrace, naiveTrace, palindromeTrace, rabinKarpTrace, rleTrace, type SearchEvent } from './trace';

// ---------------------------------------------------------------- Reference code, independent of the pages

/** Every i where the pattern starts, overlapping matches included. */
const bruteMatches = (text: string, pattern: string) => [...Array(text.length + 1).keys()].filter((i) => pattern.length > 0 && text.startsWith(pattern, i));

/** Longest proper prefix of P[0..i] that is also a suffix of it, by trying every length. */
const bruteBorders = (pattern: string) =>
  [...pattern].map((_, i) => {
    const word = pattern.slice(0, i + 1);
    for (let k = word.length - 1; k > 0; k--) if (word.slice(0, k) === word.slice(word.length - k)) return k;
    return 0;
  });

/** The page's hash written out as a sum: value(c) × b^(m − 1 − k), all mod q, with BigInt so nothing overflows. */
const value = (ch: string) => (/[0-9]/.test(ch) ? Number(ch) : ch.charCodeAt(0) - 'a'.charCodeAt(0) + 1);
function sumHash(word: string, base: number, modulus: number): number {
  const b = BigInt(base);
  const q = BigInt(modulus);
  let total = 0n;
  [...word].forEach((ch, k) => (total += BigInt(value(ch)) * b ** BigInt(word.length - 1 - k)));
  return Number(total % q);
}

/** Horspool's table: for each letter of P[0..m − 2], the distance from its rightmost copy there to the end. */
function horspoolShifts(pattern: string): Record<string, number> {
  const m = pattern.length;
  const table: Record<string, number> = {};
  for (const ch of new Set(pattern.slice(0, m - 1))) table[ch] = m - 1 - pattern.slice(0, m - 1).lastIndexOf(ch);
  return table;
}

/** Naive search, counting letter comparisons the textbook way (stop at the first difference). */
function naiveCount(text: string, pattern: string): number {
  let count = 0;
  for (let s = 0; s + pattern.length <= text.length; s++) {
    for (let j = 0; j < pattern.length; j++) {
      count++;
      if (text[s + j] !== pattern[j]) break;
    }
  }
  return count;
}

/** Horspool search, counting letter comparisons from the right. */
function horspoolCount(text: string, pattern: string): { count: number; tries: number } {
  const m = pattern.length;
  const table = horspoolShifts(pattern);
  let count = 0;
  let tries = 0;
  for (let s = 0; s + m <= text.length; s += table[text[s + m - 1]] ?? m) {
    tries++;
    for (let j = m - 1; j >= 0; j--) {
      count++;
      if (text[s + j] !== pattern[j]) break;
    }
  }
  return { count, tries };
}

const isPalindrome = (word: string) => word === [...word].reverse().join('');

/** The longest palindrome by checking every substring: its length and its leftmost start. */
function brutePalindrome(text: string): { start: number; length: number } {
  let best = { start: 0, length: 0 };
  for (let i = 0; i < text.length; i++) {
    for (let j = i + 1; j <= text.length; j++) if (j - i > best.length && isPalindrome(text.slice(i, j))) best = { start: i, length: j - i };
  }
  return best;
}

/** Run-length encoding with a regular expression: each run of one letter, then its count. */
const refEncode = (text: string) => (text.match(/(.)\1*/g) ?? []).map((run) => `${run.length}${run[0]}`).join('');
const refDecode = (code: string) => [...code.matchAll(/(\d+)(\D)/g)].map(([, count, letter]) => letter.repeat(Number(count))).join('');

/** A small random number generator with a seed, so a failure repeats. */
function seeded(seed: number) {
  let state = seed;
  return (low: number, high: number) => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return low + Math.floor((state / 4294967296) * (high - low + 1));
  };
}
function randomSearches(seed: number, count: number): [string, string][] {
  const random = seeded(seed);
  const word = (length: number, letters: string) => Array.from({ length }, () => letters[random(0, letters.length - 1)]).join('');
  return Array.from({ length: count }, (_, k) => {
    const letters = ['ab', 'abc', 'aab'][k % 3];
    const text = word(random(1, 30), letters);
    return [text, word(random(1, Math.min(10, text.length)), letters)];
  });
}

// ---------------------------------------------------------------- Shared checks

type AnyTrace = Trace<unknown, unknown, unknown>;

function expectCountersNeverDown(trace: AnyTrace) {
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    for (const [name, count] of Object.entries(step.counters)) expect(count, name).toBeGreaterThanOrEqual(before[name] ?? 0);
    before = step.counters;
  }
}

/** Every compare event names two letters, they agree exactly when it says so, and the count of them is the counter. */
function expectComparesAreReal(
  steps: { event: SearchEvent; counters: Record<string, number>; phase?: string }[],
  top: (phase?: string) => string,
  bottom: string,
  counter: (phase?: string) => string,
) {
  const seen: Record<string, number> = {};
  for (const step of steps) {
    const name = counter(step.phase);
    if (step.event.type === 'compare') {
      const { at, against, equal } = step.event;
      expect(at).toBeTypeOf('number');
      expect(against).toBeTypeOf('number');
      expect(top(step.phase)[at!] === bottom[against!]).toBe(equal);
      seen[name] = (seen[name] ?? 0) + 1;
    }
    expect(step.counters[name]).toBe(seen[name] ?? 0);
  }
}

/** Search inputs every search is tried on: named edge cases plus a seeded random batch. */
const SEARCH_CASES: [string, string][] = [
  ['abacaabaccabacabaabb', 'abacab'],
  ['bacbabababacaab', 'ababaca'],
  ['aaaa', 'aa'],
  ['aaaaaaaaaaaaaaaaaa', 'aaab'],
  ['abababababa', 'aba'],
  ['thequickbrownfox', 'cat'],
  ['hello', 'hello'],
  ['a', 'a'],
  ['ab', 'b'],
  ['31415926535897932384', '535'],
  ['aabaaabaaab', 'aabaaab'],
  ['abcabcab', 'cab'],
  ['9999', '99'],
  ['ba', 'ab'],
  ['aaaaaaaaaa', 'aaaaaaaaaa'],
  ...randomSearches(8, 150),
];

const must = <T,>(value: T | undefined): T => {
  expect(value).toBeDefined();
  return value!;
};

describe('string search input (naive-string-search, kmp, rabin-karp, boyer-moore-horspool)', () => {
  it('empty, invalid and too-long patterns give a message, so the pages draw no player', () => {
    expect(parseSearch('', 'a').error).toMatch(/Type the text/);
    expect(parseSearch('abc', '').error).toMatch(/Type the pattern/);
    expect(parseSearch('ab c', 'a').error).toMatch(/spaces/);
    expect(parseSearch('abc', 'a!').error).toMatch(/cannot go in/);
    expect(parseSearch('abc', 'abcd').error).toMatch(/longer than the text/);
    expect(parseHashSettings('', '13').error).toMatch(/base/);
    expect(parseHashSettings('10', '1').error).toMatch(/modulus/);
  });

  it('a pattern longer than the text finds nothing in every generator', () => {
    for (const run of [runNaive('ab', 'abc'), runKmp('ab', 'abc'), runHorspool('ab', 'abc'), runRabinKarp('ab', 'abc', 10, 13)]) expect(run.found).toEqual([]);
  });
});

// ---------------------------------------------------------------- Naive search

describe('naive-string-search trace', () => {
  it.each([
    ['default', 'abacaabaccabacabaabb', 'abacab'],
    ['worst case', 'aaaaaaaaaaaaaaaaaa', 'aaab'],
    ['not found', 'thequickbrownfox', 'cat'],
  ])('keeps the contract: %s', (_, text, pattern) => {
    const run = runNaive(text, pattern);
    expectTraceContract(naiveTrace(run), 'naive-string-search', run.steps);
  });

  it('finds exactly the brute-force matches, and the first is indexOf', () => {
    for (const [text, pattern] of SEARCH_CASES) {
      const run = runNaive(text, pattern);
      expect(run.found, `${pattern} in ${text}`).toEqual(bruteMatches(text, pattern));
      expect(run.found[0] ?? -1).toBe(text.indexOf(pattern));
    }
  });

  it('the comparisons counter is the count of letter-compare events, and the textbook count', () => {
    for (const [text, pattern] of SEARCH_CASES) {
      const trace = naiveTrace(runNaive(text, pattern));
      expectComparesAreReal(trace.steps, () => text, pattern, () => 'comparisons');
      expect(trace.result.stats.comparisons).toBe(naiveCount(text, pattern));
      expect(trace.result.stats.positionsTried).toBe(text.length - pattern.length + 1);
    }
  });

  it("the result is the generator's own answer, and counters never go down", () => {
    for (const [text, pattern] of SEARCH_CASES.slice(0, 10)) {
      const run = runNaive(text, pattern);
      const trace = naiveTrace(run);
      expect(trace.result.stats).toEqual({ comparisons: run.comparisons, positionsTried: text.length - pattern.length + 1, matches: run.found.length });
      expect(trace.steps.at(-1)!.change.found).toEqual(run.found);
      if (run.found.length > 0) expect(trace.result.summary).toContain(`position${run.found.length > 1 ? 's' : ''} ${run.found[0]}`);
      else expect(trace.result.summary).toContain('does not appear');
      expectCountersNeverDown(trace);
    }
  });
});

// ---------------------------------------------------------------- Knuth-Morris-Pratt

describe('kmp trace', () => {
  it.each([
    ['default', 'bacbabababacaab', 'ababaca'],
    ['long jumps', 'abcabcdababcdabcdabde', 'abcdabd'],
    ['one-letter pattern', 'banana', 'a'],
  ])('keeps the contract: %s', (_, text, pattern) => {
    const run = runKmp(text, pattern);
    expectTraceContract(kmpTrace(run), 'kmp', run.steps);
  });

  it('the failure table equals the brute-force longest proper prefix-suffix', () => {
    for (const pattern of ['ababaca', 'abcdabd', 'aabaab', 'aaaa', 'abcabcabc', 'a', 'aab', 'abacabab']) {
      const run = runKmp(pattern + 'x', pattern);
      expect(run.table, pattern).toEqual(bruteBorders(pattern));
      expect(kmpTrace(run).result.summary).toContain(`is ${bruteBorders(pattern).join(', ')}.`);
    }
    for (const [, pattern] of SEARCH_CASES) expect(runKmp(pattern, pattern).table).toEqual(bruteBorders(pattern));
  });

  it('finds exactly the brute-force matches, and the first is indexOf', () => {
    for (const [text, pattern] of SEARCH_CASES) {
      const run = runKmp(text, pattern);
      expect(run.found, `${pattern} in ${text}`).toEqual(bruteMatches(text, pattern));
      expect(run.found[0] ?? -1).toBe(text.indexOf(pattern));
    }
  });

  it('both comparison counters are the counts of their letter-compare events, within 2m and 2n', () => {
    for (const [text, pattern] of SEARCH_CASES) {
      const trace = kmpTrace(runKmp(text, pattern));
      expectComparesAreReal(trace.steps, (phase) => (phase === 'build' ? pattern : text), pattern, (phase) => (phase === 'build' ? 'tableComparisons' : 'searchComparisons'));
      expect(trace.result.stats.tableComparisons).toBeLessThanOrEqual(2 * pattern.length);
      expect(trace.result.stats.searchComparisons).toBeLessThanOrEqual(2 * text.length);
    }
  });

  it("the result is the generator's own answer, and counters never go down", () => {
    for (const [text, pattern] of SEARCH_CASES.slice(0, 10)) {
      const run = runKmp(text, pattern);
      const trace = kmpTrace(run);
      expect(trace.result.stats).toEqual({ tableComparisons: run.buildComparisons, searchComparisons: run.comparisons, matches: run.found.length });
      expect(trace.steps.at(-1)!.event.type).toBe('done');
      expect(trace.steps.at(-1)!.change.found).toEqual(run.found);
      expect(trace.steps[run.searchStart].phase).toBe('search');
      expectCountersNeverDown(trace);
    }
  });
});

// ---------------------------------------------------------------- Rabin-Karp

const RK_CASES: [string, string, number, number][] = [
  ['2359023141526739921', '31415', 10, 13],
  ['abracadabra', 'abra', 26, 101],
  ['helloworldhello', 'hello', 26, 13],
  ['abcabcabcabcabc', 'bca', 10, 3],
  ['aaaaaaaaaaaa', 'aaa', 10, 13],
  ['hello', 'hello', 64, 997],
  ['aaaa', 'aa', 2, 2],
  ...randomSearches(21, 60).map(([text, pattern], k): [string, string, number, number] => [text, pattern, [2, 10, 26, 64][k % 4], [2, 3, 7, 13, 101, 997][k % 6]]),
];

describe('rabin-karp trace', () => {
  it.each([
    ['default', ...RK_CASES[0]],
    ['tiny modulus', ...RK_CASES[3]],
  ] as [string, string, string, number, number][])('keeps the contract: %s', (_, text, pattern, base, modulus) => {
    const run = runRabinKarp(text, pattern, base, modulus);
    expectTraceContract(rabinKarpTrace(run), 'rabin-karp', run.steps);
  });

  it('finds exactly the brute-force matches, and the first is indexOf', () => {
    for (const [text, pattern, base, modulus] of RK_CASES) {
      const run = runRabinKarp(text, pattern, base, modulus);
      expect(run.found, `${pattern} in ${text}`).toEqual(bruteMatches(text, pattern));
      expect(run.found[0] ?? -1).toBe(text.indexOf(pattern));
    }
  });

  it('every hash shown equals the hash written out as a sum of powers', () => {
    for (const [text, pattern, base, modulus] of RK_CASES) {
      const m = pattern.length;
      const run = runRabinKarp(text, pattern, base, modulus);
      const windows = [...Array(text.length - m + 1).keys()].map((s) => sumHash(text.slice(s, s + m), base, modulus));
      expect(run.patternHash).toBe(sumHash(pattern, base, modulus));
      expect(run.windowHashes).toEqual(windows);
      expect(run.high).toBe(Number(BigInt(base) ** BigInt(m - 1) % BigInt(modulus)));
      // On every step from the first hashes on, t is the hash of the window the step is at.
      for (const step of run.steps.filter((s) => s.t !== null && s.line !== 9)) expect(step.t).toBe(windows[step.shift]);
    }
  });

  it('false alarms are exactly the equal-hash windows that are not the pattern, and the letter check rejects them', () => {
    for (const [text, pattern, base, modulus] of RK_CASES) {
      const m = pattern.length;
      const run = runRabinKarp(text, pattern, base, modulus);
      const p = sumHash(pattern, base, modulus);
      const equalHash = [...Array(text.length - m + 1).keys()].filter((s) => sumHash(text.slice(s, s + m), base, modulus) === p);
      expect(run.falseAlarms).toEqual(equalHash.filter((s) => text.slice(s, s + m) !== pattern));
      for (const s of run.falseAlarms) expect(run.found).not.toContain(s);
    }
    // The page's own example has one false alarm, at 12 (window 67399 has the hash 7, like 31415).
    expect(runRabinKarp(...RK_CASES[0]).falseAlarms).toEqual([12]);
  });

  it('the counters are the counts of their events', () => {
    for (const [text, pattern, base, modulus] of RK_CASES) {
      const trace = rabinKarpTrace(runRabinKarp(text, pattern, base, modulus));
      expectComparesAreReal(trace.steps, () => text, pattern, () => 'letterComparisons');
      let hashes = 0;
      let alarms = 0;
      for (const step of trace.steps) {
        if (step.event.type === 'hash-compare') hashes++;
        if (step.event.type === 'false-alarm') alarms++;
        expect(step.counters.hashComparisons).toBe(hashes);
        expect(step.counters.falseAlarms).toBe(alarms);
      }
      expect(hashes).toBe(text.length - pattern.length + 1);
    }
  });

  it("the result is the generator's own answer, and counters never go down", () => {
    for (const [text, pattern, base, modulus] of RK_CASES.slice(0, 7)) {
      const run = runRabinKarp(text, pattern, base, modulus);
      const trace = rabinKarpTrace(run);
      expect(trace.result.stats).toEqual({
        hashComparisons: run.hashChecks,
        letterComparisons: run.comparisons,
        falseAlarms: run.falseAlarms.length,
        matches: run.found.length,
      });
      expect(trace.result.summary).toContain(`hash is ${run.patternHash}`);
      expect(trace.steps.at(-1)!.change.found).toEqual(run.found);
      expectCountersNeverDown(trace);
    }
  });
});

// ---------------------------------------------------------------- Boyer-Moore-Horspool

describe('boyer-moore-horspool trace', () => {
  it.each([
    ['default', 'hereisasimpleexample', 'example'],
    ['worst case', 'aaaaaaaaaaaaaaaa', 'baaa'],
    ['one-letter pattern', 'banana', 'n'],
  ])('keeps the contract: %s', (_, text, pattern) => {
    const run = runHorspool(text, pattern);
    expectTraceContract(horspoolTrace(run), 'boyer-moore-horspool', run.steps);
  });

  it('the shift table equals an independent computation', () => {
    for (const pattern of ['example', 'needle', 'baaa', 'aba', '9793', 'a', 'abcab']) {
      const run = runHorspool(pattern, pattern);
      expect(run.shifts, pattern).toEqual(horspoolShifts(pattern));
      expect(run.keys.sort()).toEqual(Object.keys(horspoolShifts(pattern)).sort());
    }
    // A textbook check: example gives e 6 (the last e gets no entry of its own), x 5, a 4, m 3, p 2, l 1, others 7.
    expect(runHorspool('example', 'example').shifts).toEqual({ e: 6, x: 5, a: 4, m: 3, p: 2, l: 1 });
    // By hand: aabaaab has its rightmost a in P[0..5] at 5 and its b at 2, so a 1, b 4, others 7.
    expect(runHorspool('aabaaab', 'aabaaab').shifts).toEqual({ a: 1, b: 4 });
    expect(horspoolTrace(runHorspool('aabaaab', 'aabaaab')).result.summary).toContain('is a 1, b 4, any other letter 7.');
    expect(horspoolTrace(runHorspool('zzzz', 'z')).result.summary).toContain('The shift table of z is every letter 1.');
  });

  it('finds exactly the brute-force matches, and the first is indexOf', () => {
    for (const [text, pattern] of SEARCH_CASES) {
      const run = runHorspool(text, pattern);
      expect(run.found, `${pattern} in ${text}`).toEqual(bruteMatches(text, pattern));
      expect(run.found[0] ?? -1).toBe(text.indexOf(pattern));
    }
  });

  it('the comparisons counter is the count of letter-compare events, and matches an independent run', () => {
    for (const [text, pattern] of SEARCH_CASES) {
      const trace = horspoolTrace(runHorspool(text, pattern));
      expectComparesAreReal(trace.steps, () => text, pattern, () => 'comparisons');
      const ref = horspoolCount(text, pattern);
      expect(trace.result.stats.comparisons).toBe(ref.count);
      expect(trace.result.stats.positionsTried).toBe(ref.tries);
    }
  });

  it("the result is the generator's own answer, and counters never go down", () => {
    for (const [text, pattern] of SEARCH_CASES.slice(0, 10)) {
      const run = runHorspool(text, pattern);
      const trace = horspoolTrace(run);
      expect(trace.result.stats).toEqual({ comparisons: run.comparisons, positionsTried: run.tries, matches: run.found.length });
      expect(trace.steps.at(-1)!.event.type).toBe('done');
      expect(trace.steps.at(-1)!.change.found).toEqual(run.found);
      expectCountersNeverDown(trace);
    }
  });
});

// ---------------------------------------------------------------- Longest palindrome

const PAL_CASES = ['abaxyzzyxf', 'forgeeksskeegfor', 'banana', 'myracecarisfast', 'abcdefg', 'a', 'aa', 'ab', 'aaaa', 'abba', 'cbbd', 'racecar', 'abacdfgdcaba', 'aaaabaaa', 'baa', 'abccbaxabccba'];
const randomWords = (() => {
  const random = seeded(5);
  return Array.from({ length: 200 }, (_, k) => Array.from({ length: random(1, 24) }, () => (k % 2 ? 'ab' : 'abc')[random(0, k % 2 ? 1 : 2)]).join(''));
})();

describe('longest-palindrome trace', () => {
  it.each([
    ['default', 'abaxyzzyxf'],
    ['all one letter', 'aaaaaaa'],
    ['one letter', 'z'],
  ])('keeps the contract: %s', (_, text) => {
    const run = runPalindrome(text);
    expectTraceContract(palindromeTrace(run), 'longest-palindrome', run.steps);
  });

  it('the length equals a brute force over all substrings, and the answer is a palindrome in the text', () => {
    for (const text of [...PAL_CASES, ...randomWords]) {
      const run = runPalindrome(text);
      const ref = brutePalindrome(text);
      const found = text.slice(run.start, run.start + run.length);
      expect(run.length, text).toBe(ref.length);
      expect(isPalindrome(found)).toBe(true);
      expect(text.includes(found)).toBe(true);
      // Ties go to the earliest centre, which is also the leftmost start.
      expect(run.start, text).toBe(ref.start);
    }
  });

  it('the comparisons counter is the count of compare events, each one comparing its two ends', () => {
    for (const text of [...PAL_CASES, ...randomWords.slice(0, 50)]) {
      const trace = palindromeTrace(runPalindrome(text));
      let seen = 0;
      for (const step of trace.steps) {
        if (step.event.type === 'compare') {
          seen++;
          expect(text[step.event.lo!] === text[step.event.hi!]).toBe(step.event.equal);
        }
        expect(step.counters.comparisons).toBe(seen);
      }
      expect(trace.result.stats.centresTried).toBe(2 * text.length - 1);
    }
  });

  it("the result is the generator's own answer, and counters never go down", () => {
    for (const text of PAL_CASES) {
      const run = runPalindrome(text);
      const trace = palindromeTrace(run);
      expect(trace.result.stats).toEqual({ comparisons: run.comparisons, centresTried: 2 * text.length - 1, bestLength: run.length });
      expect(trace.steps.at(-1)!.change.best).toEqual({ start: run.start, length: run.length });
      expect(trace.result.summary).toContain(`is ${text.slice(run.start, run.start + run.length)},`);
      expectCountersNeverDown(trace);
    }
  });

  it('empty and invalid text gives a message, so the page draws no player', () => {
    expect(parseLetters('', 'the text', 24).error).toMatch(/Type the text/);
    expect(parseLetters('ab!', 'the text', 24).error).toMatch(/cannot go in/);
    expect(parseLetters('a'.repeat(25), 'the text', 24).error).toMatch(/at most 24/);
  });
});

// ---------------------------------------------------------------- Run-length encoding

const RLE_TEXTS = ['wwwwwwbbbwwwwbwwww', 'abcdef', 'aaaaaaaaaaaaaaaaaaaa', 'aabcccccaaa', 'a', 'aaaaaaaaaaaab', ...randomWords.map((w) => w.slice(0, 30))];

describe('run-length-encoding trace', () => {
  it.each([
    ['encode default', runEncode('wwwwwwbbbwwwwbwwww')],
    ['encode, no runs', runEncode('abcdef')],
    ['decode default', runDecode('6w3b4w1b4w')],
    ['decode, two-digit count', runDecode('3x2y10z')],
  ])('keeps the contract: %s', (_, run) => {
    expectTraceContract(rleTrace(run), 'run-length-encoding', run.steps);
  });

  it('encoding equals an independent encoder, and decoding gives the text back', () => {
    for (const text of RLE_TEXTS) {
      const encoded = runEncode(text);
      expect(encoded.output, text).toBe(refEncode(text));
      expect(runDecode(encoded.output).output).toBe(text);
    }
    for (const code of ['6w3b4w1b4w', '12a', '1a1b1c1d1e1f', '3x2y10z', '2a3a']) expect(runDecode(code).output).toBe(refDecode(code));
  });

  it('the counters are the runs written so far and the length of the output so far', () => {
    for (const text of RLE_TEXTS.slice(0, 20)) {
      const trace = rleTrace(runEncode(text));
      let writes = 0;
      for (const step of trace.steps) {
        if (step.event.type === 'write') writes++;
        expect(step.counters.runs).toBe(writes);
        expect(step.counters.codeLength).toBe(step.change.output.length);
      }
      expect(trace.result.stats).toEqual({ runs: (text.match(/(.)\1*/g) ?? []).length, codeLength: refEncode(text).length });
      const decoded = rleTrace(runDecode(refEncode(text)));
      expect(decoded.result.stats).toEqual({ pieces: (text.match(/(.)\1*/g) ?? []).length, lettersWritten: text.length });
    }
  });

  it("the result is the generator's own answer, and counters never go down", () => {
    for (const run of [runEncode('wwwwwwbbbwwwwbwwww'), runEncode('abcdef'), runDecode('6w3b4w1b4w'), runDecode('12a')]) {
      const trace = rleTrace(run);
      expect(trace.steps.at(-1)!.change.output).toBe(run.output);
      expect(trace.result.summary).toContain(`${run.mode === 'encode' ? 'encodes as' : 'decodes to'} ${run.output}:`);
      expectCountersNeverDown(trace);
    }
  });

  it('empty and invalid input gives a message, so the page draws no player', () => {
    expect(parsePlain('').error).toMatch(/Type some text/);
    expect(parsePlain('ab1').error).toMatch(/digits/);
    expect(parseCode('').error).toMatch(/Type a code/);
    expect(parseCode('a3').error).toMatch(/count followed by one letter/);
    expect(parseCode('0a').error).toMatch(/cannot be 0/);
    expect(must(parseCode('3a2b').value)).toBe('3a2b');
  });
});

// ---------------------------------------------------------------- Pages

describe('strings pages show the steps as text', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws a region with the text version', (_, topic) => {
    const html = renderToString(createElement(() => topic.render()));
    expect(html).toContain('role="region"');
    expect(html).toContain(`aria-label="${topic.name}, step by step"`);
    expect(html).toMatch(/All (<!-- -->)?\d+(<!-- -->)? steps as text/);
  });
});
