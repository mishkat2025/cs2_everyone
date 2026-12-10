// Knuth-Morris-Pratt. First build the failure table: fail[i] is the length of
// the longest proper prefix of P[0..i] that is also a suffix of it. Then
// search: after a mismatch the letters just matched are a prefix of the
// pattern, and the table says how much of that prefix still lines up, so the
// pattern jumps ahead and the text pointer never moves back.

import { markJumps, paint, plural, type SearchStep, type Tones } from './search';

export interface KmpStep extends SearchStep {
  phase: 'build' | 'search';
  /** The failure table so far, null where it is not filled in yet. */
  table: (number | null)[];
  tableTones: Tones;
  /** While building: how many letters of the pattern's copy (its prefix) to show. */
  prefix: number;
  /** Comparisons made while building the table. */
  buildComparisons: number;
}

export interface KmpTrace {
  text: string;
  pattern: string;
  table: number[];
  found: number[];
  comparisons: number;
  buildComparisons: number;
  steps: KmpStep[];
  /** Where the search phase starts in the list of steps. */
  searchStart: number;
}

export const kmpPseudocode = [
  'fail[0] = 0;  k = 0',
  'for i from 1 to m − 1:',
  '  while k > 0 and P[i] ≠ P[k]:',
  '    k = fail[k − 1]',
  '  if P[i] == P[k]: k = k + 1',
  '  fail[i] = k',
  'j = 0',
  'for i from 0 to n − 1:',
  '  while j > 0 and T[i] ≠ P[j]:',
  '    j = fail[j − 1]',
  '  if T[i] == P[j]: j = j + 1',
  '  if j == m:',
  '    report a match at i − m + 1',
  '    j = fail[j − 1]',
  'return the matches',
];

/** The failure table on its own, without steps. */
export function failureTable(pattern: string): number[] {
  const fail = new Array<number>(pattern.length).fill(0);
  let k = 0;
  for (let i = 1; i < pattern.length; i++) {
    while (k > 0 && pattern[i] !== pattern[k]) k = fail[k - 1];
    if (pattern[i] === pattern[k]) k++;
    fail[i] = k;
  }
  return fail;
}

/** "its first 2 letters are also its last 2", for a border of length k. */
const firstLast = (k: number) => (k === 1 ? 'its first letter is also its last' : `its first ${k} letters are also its last ${k}`);

export function runKmp(text: string, pattern: string): KmpTrace {
  const n = text.length;
  const m = pattern.length;
  const steps: KmpStep[] = [];
  const table: (number | null)[] = new Array(m).fill(null);
  const found: number[] = [];
  let comparisons = 0;
  let buildComparisons = 0;

  const push = (step: Omit<KmpStep, 'table' | 'found' | 'comparisons' | 'buildComparisons' | 'tableTones' | 'prefix'> & Partial<KmpStep>) =>
    steps.push({ tableTones: {}, prefix: 0, ...step, table: [...table], found: [...found], comparisons, buildComparisons });

  // ---- Phase 1: the failure table. The pattern is compared with a copy of itself.
  table[0] = 0;
  let k = 0;
  push({
    phase: 'build',
    line: 0,
    shift: 1,
    note:
      m === 1
        ? 'fail[0] = 0: a single letter has no shorter prefix that is also its suffix. The pattern has only one letter, so the table is done.'
        : `First build the table. fail[0] = 0, because one letter has no shorter prefix that is also its suffix. Start with i = 1 and k = 0: k counts how many letters of the prefix line up so far.`,
    text: {},
    pattern: {},
    tags: m > 1 ? { 1: 'i' } : { 0: 'i' },
    patternTags: m > 1 ? { 0: 'k' } : {},
    tableTones: { 0: 'look' },
    prefix: m > 1 ? 1 : 0,
  });

  for (let i = 1; i < m; i++) {
    for (;;) {
      buildComparisons++;
      const equal = pattern[i] === pattern[k];
      const tone = equal ? 'match' : 'mismatch';
      push({
        phase: 'build',
        line: equal || k === 0 ? 4 : 2,
        shift: i - k,
        note: equal
          ? `P[${i}] = ${pattern[i]} and P[${k}] = ${pattern[k]} are the same, so the prefix that lines up grows to ${k + 1} ${k + 1 === 1 ? 'letter' : 'letters'}.`
          : `P[${i}] = ${pattern[i]} but P[${k}] = ${pattern[k]}: they differ.` +
            (k > 0 ? ` ${k === 1 ? 'The letter before them still matches' : `The ${k} letters before them still match`}, so ask the table how much of that is worth keeping.` : ' k is already 0, so no prefix lines up here.'),
        text: { ...paint({}, i - k, k, 'known'), [i]: tone },
        pattern: { ...paint({}, 0, k, 'known'), [k]: tone },
        tags: { [i]: 'i' },
        patternTags: { [k]: 'k' },
        prefix: k + 1,
      });
      if (equal || k === 0) break;
      const before = k;
      k = table[k - 1]!;
      push({
        phase: 'build',
        line: 3,
        shift: i - k,
        note:
          `k = fail[${before - 1}] = ${k}. The last ${plural(before, 'letter')} matched the prefix ${pattern.slice(0, before)}, ` +
          (k === 0 ? 'and no shorter prefix of it is also its suffix, so start the prefix again from P[0].' : `and ${firstLast(k)}, so slide the copy along and keep them.`),
        text: paint({}, i - k, k, 'known'),
        pattern: paint({}, 0, k, 'known'),
        tags: { [i]: 'i' },
        patternTags: { [k]: 'k' },
        tableTones: { [before - 1]: 'look' },
        prefix: k + 1,
      });
    }
    if (pattern[i] === pattern[k]) k++;
    table[i] = k;
    // The copy moves to where the next comparison will be, with P[k] under P[i + 1].
    // After the last letter there is none, so only the border that lines up is shown.
    const last = i === m - 1;
    push({
      phase: 'build',
      line: 5,
      shift: i + 1 - k,
      note:
        (k === 0
          ? `fail[${i}] = 0: no prefix of ${pattern.slice(0, i + 1)} is also a suffix of it.`
          : k === 1
            ? `fail[${i}] = 1: the first letter of ${pattern.slice(0, i + 1)}, ${pattern[0]}, is also its last.`
            : `fail[${i}] = ${k}: the first ${k} letters of ${pattern.slice(0, i + 1)}, ${pattern.slice(0, k)}, are also its last ${k}.`) +
        (last ? '' : ` Next compare P[${i + 1}] with P[${k}].`),
      text: paint({}, i + 1 - k, k, 'known'),
      pattern: paint({}, 0, k, 'known'),
      tags: { [i]: 'i' },
      patternTags: last ? {} : { [k]: 'k' },
      tableTones: { [i]: 'look' },
      prefix: last ? k : k + 1,
    });
  }

  const searchStart = steps.length;

  // ---- Phase 2: the search. i only ever moves forward through the text.
  let j = 0;
  push({
    phase: 'search',
    line: 6,
    shift: 0,
    note: `The table is ready: ${table.join(', ')}. Now search. Put the pattern under the start of the text with j = 0: j counts the pattern letters matched so far.`,
    text: {},
    pattern: {},
    tags: { 0: 'i' },
    patternTags: { 0: 'j' },
  });

  for (let i = 0; i < n; i++) {
    for (;;) {
      comparisons++;
      const equal = text[i] === pattern[j];
      const tone = equal ? 'match' : 'mismatch';
      push({
        phase: 'search',
        line: equal || j === 0 ? 10 : 8,
        shift: i - j,
        note: equal
          ? `T[${i}] = ${text[i]} and P[${j}] = ${pattern[j]} are the same, so j becomes ${j + 1}.`
          : `T[${i}] = ${text[i]} but P[${j}] = ${pattern[j]}: they differ.` +
            (j > 0
              ? ` Do not go back in the text: ${j === 1 ? 'the letter just matched is' : `the ${j} letters just matched spell`} ${pattern.slice(0, j)}, and the table says how much of that can stay.`
              : ' j is 0, so nothing can be kept: move on to the next letter of the text.'),
        text: { ...paint({}, i - j, j, 'known'), [i]: tone },
        pattern: { ...paint({}, 0, j, 'known'), [j]: tone },
        tags: { [i]: 'i' },
        patternTags: { [j]: 'j' },
      });
      if (equal || j === 0) break;
      const before = j;
      j = table[j - 1]!;
      push({
        phase: 'search',
        line: 9,
        shift: i - j,
        note:
          `j = fail[${before - 1}] = ${j}, so the pattern jumps ${plural(before - j, 'place')} right. ` +
          (j === 0
            ? `No prefix of ${pattern.slice(0, before)} is also its suffix, so P[0] now sits under T[${i}].`
            : `${j === 1 ? 'The last text letter already matches P[0]' : `The last ${j} text letters already match P[0..${j - 1}]`} = ${pattern.slice(0, j)}, so ${j === 1 ? 'it is' : 'they are'} not compared again.`),
        text: paint({}, i - j, j, 'known'),
        pattern: paint({}, 0, j, 'known'),
        tags: { [i]: 'i' },
        patternTags: { [j]: 'j' },
        tableTones: { [before - 1]: 'look' },
      });
    }
    if (text[i] === pattern[j]) j++;
    if (j === m) {
      const start = i - m + 1;
      found.push(start);
      push({
        phase: 'search',
        line: 12,
        shift: start,
        note: `All ${m} letters match, so the pattern appears at position ${start}.`,
        text: paint({}, start, m, 'match'),
        pattern: paint({}, 0, m, 'match'),
        tags: { [i]: 'i' },
        patternTags: {},
      });
      j = table[m - 1]!;
      if (i + 1 < n) {
        push({
          phase: 'search',
          line: 13,
          shift: i + 1 - j,
          note:
            `To look for the next match, j = fail[${m - 1}] = ${j}` +
            (j === 0 ? ', so the pattern starts again just after this match.' : `: ${j === 1 ? 'the last letter of this match can start the next one, so it stays' : `the last ${j} letters of this match can start the next one, so they stay`} matched.`),
          text: paint({}, i + 1 - j, j, 'known'),
          pattern: paint({}, 0, j, 'known'),
          tags: { [i + 1]: 'i' },
          patternTags: { [j]: 'j' },
          tableTones: { [m - 1]: 'look' },
        });
      }
    }
  }

  push({
    phase: 'search',
    line: 14,
    shift: steps[steps.length - 1].shift,
    note:
      `Done. The search read each of the ${n} text letters without ever stepping back, and made ${plural(comparisons, 'comparison')} ` +
      `(${buildComparisons} more went into the table). ` +
      (found.length === 0 ? 'The pattern was not found.' : `The pattern was found ${found.length === 1 ? 'once' : `${found.length} times`}.`),
    text: {},
    pattern: {},
    tags: {},
    patternTags: {},
  });

  markJumps(steps.slice(0, searchStart));
  markJumps(steps.slice(searchStart));
  return { text, pattern, table: table as number[], found, comparisons, buildComparisons, steps, searchStart };
}
