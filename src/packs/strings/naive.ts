// Naive string search: put the pattern under every position of the text in
// turn and compare it letter by letter from the left. The first difference
// ends that try, and the pattern slides one place to the right.

import { paint, plural, type SearchStep } from './search';

export interface NaiveTrace {
  text: string;
  pattern: string;
  found: number[];
  comparisons: number;
  steps: SearchStep[];
}

export const naivePseudocode = [
  'for s from 0 to n − m:',
  '  j = 0',
  '  while j < m and T[s + j] == P[j]:',
  '    j = j + 1',
  '  if j == m:',
  '    report a match at s',
  'return the matches',
];

export function runNaive(text: string, pattern: string): NaiveTrace {
  const n = text.length;
  const m = pattern.length;
  const steps: SearchStep[] = [];
  const found: number[] = [];
  let comparisons = 0;

  for (let s = 0; s + m <= n; s++) {
    steps.push({
      line: 0,
      shift: s,
      from: s > 0 ? s - 1 : undefined,
      note:
        s === 0
          ? `Put the pattern under the start of the text (s = 0) and compare from its first letter.`
          : `Slide the pattern one place right, to s = ${s}, and start again from its first letter, j = 0.`,
      text: {},
      pattern: {},
      tags: { [s]: 's' },
      patternTags: { 0: 'j' },
      found: [...found],
      comparisons,
    });

    let j = 0;
    while (j < m) {
      comparisons++;
      const equal = text[s + j] === pattern[j];
      const tone = equal ? 'match' : 'mismatch';
      steps.push({
        line: 2,
        shift: s,
        note: equal
          ? `T[${s + j}] = ${text[s + j]} and P[${j}] = ${pattern[j]} are the same, so move on to the next letter.`
          : `T[${s + j}] = ${text[s + j]} but P[${j}] = ${pattern[j]}: they differ, so the pattern cannot start at ${s}.`,
        text: { ...paint({}, s, j, 'known'), [s + j]: tone },
        pattern: { ...paint({}, 0, j, 'known'), [j]: tone },
        tags: { [s + j]: 's+j' },
        patternTags: { [j]: 'j' },
        found: [...found],
        comparisons,
      });
      if (!equal) break;
      j++;
    }

    if (j === m) {
      found.push(s);
      steps.push({
        line: 5,
        shift: s,
        note: `All ${m} letters match, so the pattern appears at position ${s}.`,
        text: paint({}, s, m, 'match'),
        pattern: paint({}, 0, m, 'match'),
        tags: { [s]: 's' },
        patternTags: {},
        found: [...found],
        comparisons,
      });
    }
  }

  const tries = n - m + 1;
  steps.push({
    line: 6,
    shift: n - m,
    note:
      `Done. The pattern was tried at all ${plural(tries, 'position')} and ` +
      (found.length === 0 ? 'never matched' : `matched ${found.length === 1 ? 'once' : `${found.length} times`}`) +
      `, after ${plural(comparisons, 'letter comparison')}.`,
    text: {},
    pattern: {},
    tags: {},
    patternTags: {},
    found: [...found],
    comparisons,
  });

  return { text, pattern, found, comparisons, steps };
}
