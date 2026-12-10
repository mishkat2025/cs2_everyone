// Longest palindrome by expanding around every centre. A palindrome reads the
// same both ways, so it is symmetric about its middle: a letter (odd length)
// or the gap between two letters (even length). From each of the 2n - 1
// middles, grow outwards while the two ends agree, and keep the longest.

import { paint, plural, type Tones } from './search';

export interface PalStep {
  note: string;
  line: number;
  tones: Tones;
  tags: Record<number, string>;
  /** The centre being grown from: one letter or two. */
  centre?: { from: number; length: number };
  best: { start: number; length: number };
  comparisons: number;
}

export interface PalTrace {
  text: string;
  start: number;
  length: number;
  comparisons: number;
  steps: PalStep[];
}

export const MAX_PALINDROME_TEXT = 24;

export const palindromePseudocode = [
  'best = s[0 .. 0]',
  'for c from 0 to 2n − 2:',
  '  lo = c div 2;  hi = lo + c mod 2',
  '  while lo ≥ 0 and hi < n and s[lo] == s[hi]:',
  '    lo = lo − 1;  hi = hi + 1',
  '  if hi − lo − 1 > length of best:',
  '    best = s[lo + 1 .. hi − 1]',
  'return best',
];

/** Pointer names, joined when both pointers sit on the same letter. */
function pointers(lo: number, hi: number): Record<number, string> {
  return lo === hi ? { [lo]: 'lo = hi' } : { [lo]: 'lo', [hi]: 'hi' };
}

export function runPalindrome(text: string): PalTrace {
  const n = text.length;
  const steps: PalStep[] = [];
  let best = { start: 0, length: 1 };
  let comparisons = 0;

  steps.push({
    line: 0,
    note: `Any single letter reads the same both ways, so start with best = ${text[0]}, length 1. Now try every centre, ${plural(2 * n - 1, 'centre')} in all.`,
    tones: { 0: 'match' },
    tags: {},
    best: { ...best },
    comparisons,
  });

  for (let c = 0; c <= 2 * n - 2; c++) {
    let lo = Math.floor(c / 2);
    let hi = lo + (c % 2);
    const centre = { from: lo, length: hi - lo + 1 };
    const where = lo === hi ? `the letter ${text[lo]} at ${lo}` : `the gap between ${lo} and ${hi}`;
    let first = true;

    while (lo >= 0 && hi < n) {
      comparisons++;
      const equal = text[lo] === text[hi];
      const inner = paint({}, lo + 1, hi - lo - 1, 'known');
      const tone = equal ? 'match' : 'mismatch';
      const intro = first ? `Centre ${c}: grow from ${where}. ` : '';
      const atEdge = lo - 1 < 0 || hi + 1 >= n;
      let note: string;
      if (lo === hi) {
        note = `${intro}One letter always reads the same both ways` + (atEdge ? ', but it sits at the end of the text, so it cannot grow.' : ', so step out one place on each side.');
      } else if (equal) {
        note =
          `${intro}s[${lo}] = ${text[lo]} and s[${hi}] = ${text[hi]} are the same, so ${text.slice(lo, hi + 1)} (length ${hi - lo + 1}) is a palindrome. ` +
          (atEdge ? 'That reaches the end of the text, so it can grow no further.' : 'Step out one more place.');
      } else {
        const length = hi - lo - 1;
        note =
          `${intro}s[${lo}] = ${text[lo]} but s[${hi}] = ${text[hi]}: the ends differ, so this centre stops growing` +
          (length > 0 ? ` at ${text.slice(lo + 1, hi)}, length ${length}.` : '. No even palindrome is centred here.');
      }
      steps.push({
        line: 3,
        note,
        tones: { ...inner, [lo]: tone, [hi]: tone },
        tags: pointers(lo, hi),
        centre,
        best: { ...best },
        comparisons,
      });
      first = false;
      if (!equal) break;
      lo--;
      hi++;
    }

    const length = hi - lo - 1;
    if (length > best.length) {
      best = { start: lo + 1, length };
      steps.push({
        line: 6,
        note: `${text.slice(lo + 1, hi)} is longer than the best so far, so it becomes the new best: length ${length}, starting at ${lo + 1}.`,
        tones: paint({}, lo + 1, length, 'match'),
        tags: {},
        centre,
        best: { ...best },
        comparisons,
      });
    }
  }

  steps.push({
    line: 7,
    note:
      `Done. Every centre was tried with ${plural(comparisons, 'comparison')}. ` +
      `The longest palindrome is ${text.slice(best.start, best.start + best.length)}, ${plural(best.length, 'letter')} long, starting at ${best.start}.`,
    tones: paint({}, best.start, best.length, 'match'),
    tags: {},
    best: { ...best },
    comparisons,
  });

  return { text, start: best.start, length: best.length, comparisons, steps };
}
