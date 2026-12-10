// Tests for the strings pack. Every search must find exactly the matches a
// plain indexOf loop finds, on fixed examples and on many random texts over a
// small alphabet (where matches overlap a lot). Tables and answers are checked
// against textbook examples, and every page must draw.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseCode as parseSample, type Sources } from '../../dsa/code';
import { horspoolSources } from './horspoolCode';
import { topics } from './index';
import { kmpSources } from './kmpCode';
import { naivePseudocode } from './naive';
import { naiveSources } from './naiveCode';
import { palindromePseudocode } from './palindrome';
import { palindromeSources } from './palindromeCode';
import { rabinKarpSources } from './rabinKarpCode';
import { rlePseudocode } from './rle';
import { rleSources } from './rleCode';
import { horspoolPseudocode, runHorspool, shiftTable } from './horspool';
import { failureTable, kmpPseudocode, runKmp } from './kmp';
import { runNaive } from './naive';
import { runPalindrome } from './palindrome';
import { hashOf, parseHashSettings, rkPseudocode, runRabinKarp } from './rabinKarp';
import { parseCode, parsePlain, rleDecode, rleEncode, runDecode, runEncode } from './rle';
import { columnsFor } from './parts';
import { parseSearch } from './search';

/** A small random number generator with a seed, so a failing test fails the same way every time. */
function seeded(seed: number) {
  let state = seed;
  return (low: number, high: number) => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return low + Math.floor((state / 4294967296) * (high - low + 1));
  };
}

/** Every position where the pattern starts, overlapping ones included, found with indexOf. */
function allIndexOf(text: string, pattern: string): number[] {
  const found: number[] = [];
  for (let at = text.indexOf(pattern); at !== -1; at = text.indexOf(pattern, at + 1)) found.push(at);
  return found;
}

/** Random texts and patterns over a small alphabet, so there are many partial and overlapping matches. */
function randomCases(seed: number, count = 400): [string, string][] {
  const random = seeded(seed);
  const word = (length: number, letters: string) => Array.from({ length }, () => letters[random(0, letters.length - 1)]).join('');
  const cases: [string, string][] = [];
  for (let k = 0; k < count; k++) {
    const letters = k % 3 === 0 ? 'ab' : k % 3 === 1 ? 'abc' : 'aab';
    const text = word(random(1, 30), letters);
    cases.push([text, word(random(1, Math.min(10, text.length)), letters)]);
  }
  return cases;
}

const last = <T,>(list: T[]) => list[list.length - 1];

describe('reading the input', () => {
  it('accepts lowercase letters and digits and lowercases capitals', () => {
    expect(parseSearch(' Hello ', 'LL')).toEqual({ text: 'hello', pattern: 'll' });
  });
  it('explains what is wrong instead of throwing', () => {
    expect(parseSearch('', 'a').error).toMatch(/Type the text/);
    expect(parseSearch('ab cd', 'a').error).toMatch(/spaces/);
    expect(parseSearch('ab!', 'a').error).toMatch(/"!"/);
    expect(parseSearch('ab', 'abc').error).toMatch(/longer than the text/);
    expect(parseSearch('a'.repeat(31), 'a').error).toMatch(/at most 30/);
  });
});

describe('naive string search', () => {
  it('finds the same matches as indexOf', () => {
    for (const [text, pattern] of randomCases(1)) expect(runNaive(text, pattern).found, `${text} / ${pattern}`).toEqual(allIndexOf(text, pattern));
  });
  it('counts (n - m + 1) x m comparisons in the worst case', () => {
    // Every try fails only at the last letter.
    expect(runNaive('a'.repeat(18), 'aaab').comparisons).toBe(15 * 4);
  });
  it('counts one comparison per try when the first letter never matches', () => {
    expect(runNaive('bbbbbb', 'ab').comparisons).toBe(5);
  });
  it('keeps the counters in the steps in step with the answer', () => {
    const trace = runNaive('abacaabaccabacabaabb', 'abacab');
    expect(last(trace.steps).comparisons).toBe(trace.comparisons);
    expect(last(trace.steps).found).toEqual([10]);
    expect(trace.steps.every((step) => step.note.length > 0)).toBe(true);
  });
});

describe('Knuth-Morris-Pratt', () => {
  it('builds the textbook failure tables', () => {
    // CLRS figure 32.10, and the Wikipedia example.
    expect(failureTable('ababaca')).toEqual([0, 0, 1, 2, 3, 0, 1]);
    expect(failureTable('abcdabd')).toEqual([0, 0, 0, 0, 1, 2, 0]);
    expect(failureTable('aabaaab')).toEqual([0, 1, 0, 1, 2, 2, 3]);
    expect(failureTable('aaaa')).toEqual([0, 1, 2, 3]);
    expect(failureTable('a')).toEqual([0]);
  });
  it('fills the table step by step to the same answer, and matches a brute-force table', () => {
    const border = (word: string) => {
      for (let k = word.length - 1; k > 0; k--) if (word.slice(0, k) === word.slice(word.length - k)) return k;
      return 0;
    };
    for (const [text, pattern] of randomCases(2, 200)) {
      const trace = runKmp(text, pattern);
      expect(trace.table).toEqual([...pattern].map((_, i) => border(pattern.slice(0, i + 1))));
      expect(trace.steps[trace.searchStart - 1].table).toEqual(trace.table);
    }
  });
  it('finds the same matches as indexOf', () => {
    for (const [text, pattern] of randomCases(3)) expect(runKmp(text, pattern).found, `${text} / ${pattern}`).toEqual(allIndexOf(text, pattern));
  });
  it('never makes more than 2n comparisons in the search', () => {
    for (const [text, pattern] of randomCases(4)) expect(runKmp(text, pattern).comparisons).toBeLessThanOrEqual(2 * text.length);
  });
  it('never moves the text pointer back', () => {
    for (const [text, pattern] of randomCases(5, 100)) {
      const trace = runKmp(text, pattern);
      const pointers = trace.steps.slice(trace.searchStart).flatMap((step) => Object.entries(step.tags).filter(([, name]) => name === 'i').map(([at]) => Number(at)));
      expect(pointers).toEqual([...pointers].sort((a, b) => a - b));
    }
  });
  it('finds the textbook match and beats naive search on aaab', () => {
    expect(runKmp('bacbabababacaab', 'ababaca').found).toEqual([6]);
    expect(runKmp('a'.repeat(18), 'aaab').comparisons).toBeLessThan(runNaive('a'.repeat(18), 'aaab').comparisons);
  });
});

describe('Rabin-Karp', () => {
  it('matches the textbook example, false alarm included', () => {
    // CLRS figure 32.5: P = 31415, q = 13, and the window 67399 is a spurious hit.
    const trace = runRabinKarp('2359023141526739921', '31415', 10, 13);
    expect(trace.patternHash).toBe(7);
    expect(trace.windowHashes).toEqual([8, 9, 3, 11, 0, 1, 7, 8, 4, 5, 10, 11, 7, 9, 11]);
    expect(trace.found).toEqual([6]);
    expect(trace.falseAlarms).toEqual([12]);
    expect(trace.comparisons).toBe(5 + 1);
  });
  it('rolls each window hash to the same value as hashing the window from scratch', () => {
    const random = seeded(6);
    for (const [text, pattern] of randomCases(7, 200)) {
      const base = random(2, 64);
      const modulus = random(2, 997);
      const trace = runRabinKarp(text, pattern, base, modulus);
      const direct = Array.from({ length: text.length - pattern.length + 1 }, (_, s) => hashOf(text.slice(s, s + pattern.length), base, modulus));
      expect(trace.windowHashes).toEqual(direct);
    }
  });
  it('hashes a word as a base-b number mod q', () => {
    // 31415 mod 13 = 7, and with letters a = 1: "ba" in base 26 is 2 x 26 + 1 = 53.
    expect(hashOf('31415', 10, 13)).toBe(31415 % 13);
    expect(hashOf('ba', 26, 997)).toBe(53);
  });
  it('finds the same matches as indexOf, and every equal hash is a match or a false alarm', () => {
    const random = seeded(8);
    for (const [text, pattern] of randomCases(9)) {
      const trace = runRabinKarp(text, pattern, random(2, 64), [2, 3, 13, 101, 997][random(0, 4)]);
      expect(trace.found, `${text} / ${pattern}`).toEqual(allIndexOf(text, pattern));
      const equal = trace.windowHashes.flatMap((hash, s) => (hash === trace.patternHash ? [s] : []));
      expect([...trace.found, ...trace.falseAlarms].sort((a, b) => a - b)).toEqual(equal);
      for (const s of trace.falseAlarms) expect(text.slice(s, s + pattern.length)).not.toBe(pattern);
    }
  });
  it('rejects a base or modulus out of range', () => {
    expect(parseHashSettings('10', '13')).toEqual({ base: 10, modulus: 13 });
    expect(parseHashSettings('1', '13').error).toMatch(/base/);
    expect(parseHashSettings('10', '').error).toMatch(/modulus/);
    expect(parseHashSettings('10', '1.5').error).toMatch(/modulus/);
    expect(parseHashSettings('x', '13').error).toMatch(/base/);
  });
});

describe('Boyer-Moore-Horspool', () => {
  it('builds the textbook shift table', () => {
    // The last letter of the pattern is left out, and the rightmost copy of a letter wins.
    expect(shiftTable('example')).toEqual({ e: 6, x: 5, a: 4, m: 3, p: 2, l: 1 });
    expect(shiftTable('abcab')).toEqual({ a: 1, b: 3, c: 2 });
    expect(shiftTable('a')).toEqual({});
  });
  it('fills the table step by step to the same answer', () => {
    for (const pattern of ['example', 'abcab', 'aaaa', 'a', 'needle']) {
      const trace = runHorspool(pattern + 'zz', pattern);
      expect(trace.shifts).toEqual(shiftTable(pattern));
      expect(trace.steps[trace.searchStart - 1].shifts).toEqual(shiftTable(pattern));
    }
  });
  it('finds the same matches as indexOf', () => {
    for (const [text, pattern] of randomCases(10)) expect(runHorspool(text, pattern).found, `${text} / ${pattern}`).toEqual(allIndexOf(text, pattern));
  });
  it('skips most of the text on the classic example', () => {
    const trace = runHorspool('hereisasimpleexample', 'example');
    expect(trace.found).toEqual([13]);
    expect(trace.tries).toBe(5);
    expect(trace.comparisons).toBe(15);
    expect(trace.comparisons).toBeLessThan(runNaive('hereisasimpleexample', 'example').comparisons);
  });
  it('still costs about n x m on its worst case', () => {
    // Every try matches aaa from the right, fails on b, and moves one place.
    expect(runHorspool('a'.repeat(16), 'baaa').comparisons).toBe(13 * 4);
  });
});

describe('longest palindrome', () => {
  const longest = (text: string) => {
    const trace = runPalindrome(text);
    return text.slice(trace.start, trace.start + trace.length);
  };
  /** The leftmost of the longest palindromes, by trying every stretch, longest first. */
  const bruteForce = (text: string) => {
    for (let length = text.length; length > 0; length--) {
      for (let start = 0; start + length <= text.length; start++) {
        const part = text.slice(start, start + length);
        if (part === [...part].reverse().join('')) return part;
      }
    }
    return '';
  };

  it('finds the textbook answers', () => {
    expect(longest('forgeeksskeegfor')).toBe('geeksskeeg');
    expect(longest('abaxyzzyxf')).toBe('xyzzyx');
    expect(longest('banana')).toBe('anana');
    expect(longest('racecar')).toBe('racecar');
    expect(longest('abcde')).toBe('a');
    expect(longest('z')).toBe('z');
  });
  it('agrees with trying every stretch of the text', () => {
    const random = seeded(11);
    for (let k = 0; k < 400; k++) {
      const letters = k % 2 === 0 ? 'ab' : 'abc';
      const text = Array.from({ length: random(1, 24) }, () => letters[random(0, letters.length - 1)]).join('');
      expect(longest(text), text).toBe(bruteForce(text));
    }
  });
  it('tries all 2n - 1 centres and counts n x (n + 1) / 2 comparisons on a run of one letter', () => {
    const trace = runPalindrome('aaaaaa');
    expect(trace.length).toBe(6);
    expect(trace.comparisons).toBe(21);
    expect(new Set(trace.steps.filter((step) => step.centre).map((step) => `${step.centre!.from}-${step.centre!.length}`)).size).toBe(11);
  });
});

describe('run-length encoding', () => {
  it('encodes and decodes the worked examples', () => {
    expect(runEncode('wwwwwwbbbwwwwbwwww').output).toBe('6w3b4w1b4w');
    expect(runEncode('a'.repeat(20)).output).toBe('20a');
    expect(runDecode('12a').output).toBe('a'.repeat(12));
    expect(runDecode('3x2y10z').output).toBe('xxxyy' + 'z'.repeat(10));
  });
  it('makes text without runs twice as long', () => {
    expect(runEncode('abcdef').output).toBe('1a1b1c1d1e1f');
  });
  it('gives back exactly the text that was encoded', () => {
    const random = seeded(12);
    for (let k = 0; k < 400; k++) {
      const letters = ['ab', 'abc', 'xyz'][k % 3];
      const text = Array.from({ length: random(1, 30) }, () => letters[random(0, letters.length - 1)]).join('');
      const code = runEncode(text).output;
      expect(code).toBe(rleEncode(text));
      if (code.length <= 30) expect(parseCode(code).error, code).toBeUndefined();
      expect(runDecode(code).output).toBe(text);
      expect(rleDecode(code)).toBe(text);
    }
  });
  it('shows the output growing to the final answer, one piece per run', () => {
    const trace = runEncode('aabcccccaaa');
    expect(trace.runs).toBe(4);
    const written = trace.steps.filter((step) => step.line === 6).map((step) => step.output);
    expect(written).toEqual(['2a', '2a1b', '2a1b5c', '2a1b5c3a']);
  });
  it('explains bad input instead of throwing', () => {
    expect(parsePlain('').error).toMatch(/Type some text/);
    expect(parsePlain('ab3').error).toMatch(/digits/);
    expect(parsePlain('a b').error).toMatch(/a space/);
    expect(parseCode('3').error).toMatch(/count followed by one letter/);
    expect(parseCode('a3').error).toMatch(/count followed by one letter/);
    expect(parseCode('0a').error).toMatch(/cannot be 0/);
    expect(parseCode('2a05b').error).toMatch(/cannot be 0/);
    expect(parseCode('99a').error).toMatch(/decodes to 99 letters/);
    expect(parseCode('10a2b')).toEqual({ value: '10a2b' });
  });
});

describe('the steps', () => {
  /** The position named `name` in a set of pointer tags, or undefined. */
  const where = (tags: Record<number, string>, name: string) => {
    const entry = Object.entries(tags).find(([, value]) => value === name);
    return entry === undefined ? undefined : Number(entry[0]);
  };

  it('every step has a note, a real pseudocode line and counters that never go down', () => {
    const traces: { steps: { note: string; line: number; comparisons?: number }[]; lines: number }[] = [];
    for (const [text, pattern] of randomCases(13, 60)) {
      traces.push({ steps: runNaive(text, pattern).steps, lines: naivePseudocode.length });
      traces.push({ steps: runKmp(text, pattern).steps, lines: kmpPseudocode.length });
      traces.push({ steps: runRabinKarp(text, pattern, 10, 13).steps, lines: rkPseudocode.length });
      traces.push({ steps: runHorspool(text, pattern).steps, lines: horspoolPseudocode.length });
      traces.push({ steps: runPalindrome(text).steps, lines: palindromePseudocode.length });
      traces.push({ steps: runEncode(text).steps, lines: rlePseudocode.length });
      traces.push({ steps: runDecode(rleEncode(text)).steps, lines: rlePseudocode.length });
    }
    for (const { steps, lines } of traces) {
      let comparisons = 0;
      for (const step of steps) {
        expect(step.note.length).toBeGreaterThan(10);
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(lines);
        if (step.comparisons !== undefined) {
          expect(step.comparisons).toBeGreaterThanOrEqual(comparisons);
          comparisons = step.comparisons;
        }
      }
    }
  });

  it('KMP draws the pattern letter j (or k) under the text letter i on every step', () => {
    for (const [text, pattern] of randomCases(14, 150)) {
      for (const step of runKmp(text, pattern).steps) {
        const i = where(step.tags, 'i');
        const j = where(step.patternTags, step.phase === 'build' ? 'k' : 'j');
        if (i === undefined || j === undefined) continue;
        // After fail[i] is written, the copy moves on so that P[k] waits under P[i + 1].
        const lookingAt = step.phase === 'build' && step.line === 5 ? i + 1 : i;
        expect(step.shift + j, `${text} / ${pattern}: ${step.note}`).toBe(lookingAt);
        if (step.phase === 'build') expect(step.prefix).toBe(j + 1);
      }
    }
  });

  it('Horspool lines up the rightmost copy of the letter it jumped on, and counts tries as they start', () => {
    for (const [text, pattern] of randomCases(15, 150)) {
      const trace = runHorspool(text, pattern);
      let tried = 0;
      for (const step of trace.steps.slice(trace.searchStart)) {
        if (step.line === 6 && step.comparisons > 0 && Object.keys(step.pattern).length === 1) tried++;
        if (step.line === 6) expect(step.tries).toBe(tried);
        if (step.line !== 9) continue;
        const letter = Number(Object.keys(step.text)[0]);
        const copy = Object.keys(step.pattern).map(Number);
        for (const k of copy) {
          expect(step.shift + k).toBe(letter);
          expect(pattern[k]).toBe(text[letter]);
        }
      }
      expect(last(trace.steps).tries).toBe(trace.tries);
    }
  });

  it('reserves room for a pattern that ends up past the end of the text', () => {
    const kmp = runKmp('bacbabababacaab', 'ababaca');
    expect(columnsFor(kmp.steps.slice(kmp.searchStart), kmp.text, kmp.pattern)).toBeGreaterThan(kmp.text.length);
    const horspool = runHorspool('hereisasimpleexample', 'example');
    expect(columnsFor(horspool.steps, horspool.text, horspool.pattern)).toBe(19 + 7);
    const naive = runNaive('abacaabaccabacabaabb', 'abacab');
    expect(columnsFor(naive.steps, naive.text, naive.pattern)).toBe(naive.text.length);
  });

  it('checks a huge count without building the decoded text', () => {
    expect(parseCode('9999999999999999a').error).toMatch(/decodes to/);
    expect(parseCode('1a1a')).toEqual({ value: '1a1a' });
  });
});

describe('code samples', () => {
  const samples: [string, Sources, string[]][] = [
    ['naive', naiveSources, naivePseudocode],
    ['kmp', kmpSources, kmpPseudocode],
    ['rabin-karp', rabinKarpSources, rkPseudocode],
    ['horspool', horspoolSources, horspoolPseudocode],
    ['palindrome', palindromeSources, palindromePseudocode],
    ['rle', rleSources, rlePseudocode],
  ];
  it.each(samples)('%s: every language marks the same pseudocode lines, and only lines that exist', (_name, sources, pseudocode) => {
    const marked = Object.values(sources).map((source) => [...new Set(parseSample(source).flatMap((line) => (line.step === undefined ? [] : [line.step])))].sort((a, b) => a - b));
    for (const lines of marked) {
      expect(lines).toEqual(marked[0]);
      for (const line of lines) expect(line).toBeLessThan(pseudocode.length);
    }
  });
});

describe('every page', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws', (_id, topic) => {
    const html = renderToString(<>{topic.render()}</>);
    expect(html.length).toBeGreaterThan(200);
  });
});
