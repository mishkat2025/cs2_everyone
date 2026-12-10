// Boyer-Moore-Horspool: compare the pattern with the text from its right end.
// After each try, look at the text letter under the pattern's last place and
// slide the pattern until the rightmost copy of that letter in the pattern
// lines up with it. A letter the pattern does not contain lets it jump its
// whole length.

import { markJumps, paint, plural, type SearchStep } from './search';

export interface HorspoolStep extends SearchStep {
  phase: 'build' | 'search';
  /** The shift table so far: letter to shift. Letters not listed shift by m. */
  shifts: Record<string, number>;
  /** The table entry being written or read, if any. */
  key?: string;
  /** Positions the pattern has been tried at so far, the current one included. */
  tries: number;
}

export interface HorspoolTrace {
  text: string;
  pattern: string;
  /** The letters that get their own entry: those in P[0..m - 2], in order of first appearance. */
  keys: string[];
  shifts: Record<string, number>;
  found: number[];
  comparisons: number;
  /** How many positions the pattern was tried at. */
  tries: number;
  steps: HorspoolStep[];
  searchStart: number;
}

/** The key the table uses for every letter that is not listed. */
export const OTHER = 'other';

export const horspoolPseudocode = [
  'for each letter c: shift[c] = m',
  'for k from 0 to m − 2:',
  '  shift[P[k]] = m − 1 − k',
  's = 0',
  'while s ≤ n − m:',
  '  j = m − 1',
  '  while j ≥ 0 and T[s + j] == P[j]:',
  '    j = j − 1',
  '  if j < 0: report a match at s',
  '  s = s + shift[T[s + m − 1]]',
  'return the matches',
];

/** The shift table on its own: letters of P[0..m - 2] mapped to how far the pattern may slide. */
export function shiftTable(pattern: string): Record<string, number> {
  const m = pattern.length;
  const shifts: Record<string, number> = {};
  for (let k = 0; k < m - 1; k++) shifts[pattern[k]] = m - 1 - k;
  return shifts;
}

export function runHorspool(text: string, pattern: string): HorspoolTrace {
  const n = text.length;
  const m = pattern.length;
  const steps: HorspoolStep[] = [];
  const shifts: Record<string, number> = {};
  const keys = [...new Set(pattern.slice(0, m - 1))];
  const found: number[] = [];
  let comparisons = 0;
  let tries = 0;

  const push = (step: Omit<HorspoolStep, 'shifts' | 'found' | 'comparisons' | 'tries'>) =>
    steps.push({ ...step, shifts: { ...shifts }, found: [...found], comparisons, tries });
  const shiftOf = (letter: string) => shifts[letter] ?? m;

  // ---- Phase 1: the shift table.
  push({
    phase: 'build',
    line: 0,
    shift: 0,
    note:
      `First build the table. Start by giving every letter a shift of m = ${m}: ` +
      `a letter that is not in the pattern lets the pattern jump right past it.` +
      (m === 1 ? ' The pattern has only one letter, so that is the whole table.' : ''),
    text: {},
    pattern: {},
    tags: {},
    patternTags: {},
    key: OTHER,
  });
  for (let k = 0; k < m - 1; k++) {
    const letter = pattern[k];
    const replaced = shifts[letter];
    shifts[letter] = m - 1 - k;
    push({
      phase: 'build',
      line: 2,
      shift: 0,
      note:
        `P[${k}] = ${letter} is ${plural(m - 1 - k, 'place')} before the pattern's last letter, so shift[${letter}] = ${m - 1 - k}.` +
        (replaced !== undefined ? ` This replaces ${replaced}: the rightmost ${letter} gives the smaller, safe jump.` : ''),
      text: {},
      // The last letter is only tagged: it gets no entry of its own.
      pattern: { [k]: 'look' },
      tags: {},
      patternTags: { [k]: 'k', [m - 1]: 'last' },
      key: letter,
    });
  }

  const searchStart = steps.length;

  // ---- Phase 2: the search, comparing from the right.
  push({
    phase: 'search',
    line: 3,
    shift: 0,
    note: `The table is ready. Put the pattern under the start of the text and compare from its last letter, P[${m - 1}], leftwards.`,
    text: {},
    pattern: {},
    tags: { 0: 's' },
    patternTags: { [m - 1]: 'j' },
  });

  let s = 0;
  while (s <= n - m) {
    tries++;
    let j = m - 1;
    while (j >= 0) {
      comparisons++;
      const equal = text[s + j] === pattern[j];
      const tone = equal ? 'match' : 'mismatch';
      push({
        phase: 'search',
        line: 6,
        shift: s,
        note: equal
          ? `T[${s + j}] = ${text[s + j]} and P[${j}] = ${pattern[j]} are the same, so move one place left.`
          : `T[${s + j}] = ${text[s + j]} but P[${j}] = ${pattern[j]}: they differ, so the pattern is not at ${s}.`,
        text: { ...paint({}, s + j + 1, m - 1 - j, 'known'), [s + j]: tone },
        pattern: { ...paint({}, j + 1, m - 1 - j, 'known'), [j]: tone },
        tags: { [s + j]: 's+j' },
        patternTags: { [j]: 'j' },
      });
      if (!equal) break;
      j--;
    }
    if (j < 0) {
      found.push(s);
      push({
        phase: 'search',
        line: 8,
        shift: s,
        note: `All ${m} letters match, so the pattern appears at position ${s}.`,
        text: paint({}, s, m, 'match'),
        pattern: paint({}, 0, m, 'match'),
        tags: { [s]: 's' },
        patternTags: {},
      });
    }

    const last = text[s + m - 1];
    const jump = shiftOf(last);
    const next = s + jump;
    const listed = shifts[last] !== undefined;
    push({
      phase: 'search',
      line: 9,
      shift: next,
      from: s,
      note:
        `The text letter under the pattern's last place is T[${s + m - 1}] = ${last}, and shift[${last}] = ${jump}. ` +
        (listed
          ? `Sliding ${plural(jump, 'place')} puts the rightmost ${last} of P[0..${m - 2}] under it.`
          : m === 1
            ? 'A one-letter pattern has no letters before its last, so it always moves on by 1.'
            : `There is no ${last} in P[0..${m - 2}], so the pattern jumps its whole length, right past it.`) +
        (next > n - m ? ' The pattern now hangs off the end of the text, so the search stops.' : ''),
      text: { [s + m - 1]: 'look' },
      pattern: listed ? { [m - 1 - jump]: 'look' } : {},
      tags: { [s + m - 1]: 'last' },
      patternTags: {},
      key: listed ? last : OTHER,
    });
    s = next;
  }

  push({
    phase: 'search',
    line: 10,
    shift: s,
    note:
      `Done. The pattern was tried at ${plural(tries, 'position')} out of ${n - m + 1}, with ${plural(comparisons, 'letter comparison')}. ` +
      (found.length === 0 ? 'It was not found.' : `It was found ${found.length === 1 ? 'once' : `${found.length} times`}.`),
    text: {},
    pattern: {},
    tags: {},
    patternTags: {},
  });

  markJumps(steps.slice(searchStart));
  return { text, pattern, keys, shifts: { ...shifts }, found, comparisons, tries, steps, searchStart };
}
