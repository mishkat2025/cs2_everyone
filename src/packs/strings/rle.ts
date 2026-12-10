// Run-length encoding: a run of the same letter becomes its length and the
// letter, so wwwwbb becomes 4w2b. Decoding reads a number, then a letter, and
// writes the letter that many times. Text without runs gets longer, because
// every single letter still costs a count.

import { paint, plural, type Tones } from './search';

export type RleMode = 'encode' | 'decode';

/** A stretch of the input that has been read as one run (encode) or one count and letter (decode). */
export interface RunBand {
  from: number;
  length: number;
  text: string;
  /** False while it is still being read. */
  done: boolean;
}

export interface RleStep {
  note: string;
  line: number;
  input: Tones;
  tags: Record<number, string>;
  bands: RunBand[];
  output: string;
  outputTones: Tones;
}

export interface RleTrace {
  mode: RleMode;
  input: string;
  output: string;
  runs: number;
  steps: RleStep[];
}

export const MAX_RLE_TEXT = 30;

export const rlePseudocode = [
  'encode(s):',
  '  out = "";  i = 0',
  '  while i < length of s:',
  '    count = 1',
  '    while i + count < length of s and s[i + count] == s[i]:',
  '      count = count + 1',
  '    out = out + count + s[i]',
  '    i = i + count',
  '  return out',
  'decode(code):',
  '  out = "";  i = 0',
  '  while i < length of code:',
  '    count = 0',
  '    while code[i] is a digit:',
  '      count = count × 10 + code[i];  i = i + 1',
  '    out = out + code[i] repeated count times',
  '    i = i + 1',
  '  return out',
];

/** Plain encoding without steps. */
export function rleEncode(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; ) {
    let count = 1;
    while (i + count < text.length && text[i + count] === text[i]) count++;
    out += `${count}${text[i]}`;
    i += count;
  }
  return out;
}

/** Plain decoding without steps. Assumes the code is valid (see parseCode). */
export function rleDecode(code: string): string {
  let out = '';
  for (const [, count, letter] of code.matchAll(/(\d+)([a-z])/g)) out += letter.repeat(Number(count));
  return out;
}

/** Reads text to encode: letters only, because the code uses digits for the counts. */
export function parsePlain(raw: string): { value?: string; error?: string } {
  const value = raw.trim().toLowerCase();
  if (value === '') return { error: 'Type some text to encode, using letters a to z.' };
  if (/[0-9]/.test(value)) return { error: 'Leave digits out of the text: the code uses digits for the counts, so they would be ambiguous. Use letters a to z.' };
  const bad = [...value].find((ch) => !/[a-z]/.test(ch));
  if (bad !== undefined) return { error: `"${bad === ' ' ? 'a space' : bad}" cannot be encoded here: use letters a to z only.` };
  if (value.length > MAX_RLE_TEXT) return { error: `Make the text at most ${MAX_RLE_TEXT} letters long so every box fits.` };
  return { value };
}

/** Reads a code to decode: one or more pairs of a count and a letter, like 3a2b. */
export function parseCode(raw: string): { value?: string; error?: string } {
  const value = raw.trim().toLowerCase();
  if (value === '') return { error: 'Type a code to decode: a count and a letter for each run, like 3a2b.' };
  if (value.length > MAX_RLE_TEXT) return { error: `Make the code at most ${MAX_RLE_TEXT} characters long so every box fits.` };
  if (!/^(\d+[a-z])+$/.test(value)) {
    return { error: 'Write each run as a count followed by one letter, like 3a2b1c. Every letter needs a count before it, and the code must end with a letter.' };
  }
  if (/(^|[a-z])0/.test(value)) return { error: 'A count cannot be 0 or start with 0: every run has at least one letter.' };
  // Add up the counts instead of decoding: a code like 999999999a would build a huge string.
  let length = 0;
  for (const [, count] of value.matchAll(/(\d+)[a-z]/g)) length += Number(count);
  if (length > MAX_RLE_TEXT) return { error: `That code decodes to ${length} letters. Keep it to ${MAX_RLE_TEXT} or fewer so every box fits.` };
  return { value };
}

export function runEncode(text: string): RleTrace {
  const n = text.length;
  const steps: RleStep[] = [];
  const bands: RunBand[] = [];
  let out = '';

  const push = (step: Omit<RleStep, 'bands' | 'output'>, current?: RunBand) =>
    steps.push({ ...step, bands: current ? [...bands, current] : [...bands], output: out });

  push({ line: 1, note: `Start with an empty code and i = 0, the first letter of ${text}.`, input: {}, tags: { 0: 'i' }, outputTones: {} });

  let i = 0;
  while (i < n) {
    let count = 1;
    const letter = text[i];
    push(
      { line: 3, note: `A new run starts at ${i} with the letter ${letter}. So far it is ${plural(1, 'letter')} long.`, input: { [i]: 'look' }, tags: { [i]: 'i' }, outputTones: {} },
      { from: i, length: 1, text: `1${letter}`, done: false },
    );
    for (;;) {
      const next = i + count;
      if (next >= n) {
        push(
          { line: 4, note: `The text ends here, so the run of ${letter} is ${plural(count, 'letter')} long.`, input: paint({}, i, count, 'known'), tags: { [i]: 'i' }, outputTones: {} },
          { from: i, length: count, text: `${count}${letter}`, done: false },
        );
        break;
      }
      const same = text[next] === letter;
      if (same) count++;
      push(
        {
          line: same ? 5 : 4,
          note: same
            ? `s[${next}] = ${letter} is the same letter, so the run grows to ${count}.`
            : `s[${next}] = ${text[next]} is a different letter, so the run of ${letter} ends at ${plural(count, 'letter')}.`,
          input: { ...paint({}, i, same ? count - 1 : count, 'known'), [next]: same ? 'match' : 'mismatch' },
          tags: { [i]: 'i', [next]: 'i+count' },
          outputTones: {},
        },
        { from: i, length: count, text: `${count}${letter}`, done: false },
      );
      if (!same) break;
    }
    const piece = `${count}${letter}`;
    const before = out.length;
    out += piece;
    bands.push({ from: i, length: count, text: piece, done: true });
    push({
      line: 6,
      note:
        `Write ${piece}: the count ${count}, then the letter ${letter}. ` +
        (count === 1
          ? `A run of one letter costs two characters, so this part of the code is longer than the text.`
          : count === 2
            ? 'Two letters become two characters, so nothing is saved here.'
            : `${count} letters become ${piece.length} characters.`) +
        (i + count < n ? ` Then move i on by ${count}, to ${i + count}.` : ''),
      input: paint({}, i, count, 'output'),
      tags: {},
      outputTones: paint({}, before, piece.length, 'output'),
    });
    i += count;
  }

  push({
    line: 8,
    note:
      `Done. ${plural(n, 'letter')} became ${plural(out.length, 'character')} in ${plural(bands.length, 'run')}. ` +
      (out.length < n ? `The code is ${n - out.length} shorter.` : out.length === n ? 'The code is exactly as long as the text: nothing saved.' : `The code is ${out.length - n} longer than the text: without long runs, RLE makes things worse.`),
    input: {},
    tags: {},
    outputTones: {},
  });

  return { mode: 'encode', input: text, output: out, runs: bands.length, steps };
}

export function runDecode(code: string): RleTrace {
  const n = code.length;
  const steps: RleStep[] = [];
  const bands: RunBand[] = [];
  let out = '';

  const push = (step: Omit<RleStep, 'bands' | 'output'>, current?: RunBand) =>
    steps.push({ ...step, bands: current ? [...bands, current] : [...bands], output: out });

  push({ line: 10, note: `Start with empty output and i = 0, the first character of the code ${code}.`, input: {}, tags: { 0: 'i' }, outputTones: {} });

  let i = 0;
  while (i < n) {
    const start = i;
    let count = 0;
    while (/[0-9]/.test(code[i])) {
      const digit = Number(code[i]);
      const before = count;
      count = count * 10 + digit;
      push(
        {
          line: 14,
          note:
            i === start
              ? `code[${i}] = ${digit} is a digit, so a count begins: count = 0 × 10 + ${digit} = ${count}.`
              : `code[${i}] = ${digit} is another digit of the same count: count = ${before} × 10 + ${digit} = ${count}.`,
          input: { ...paint({}, start, i - start, 'known'), [i]: 'look' },
          tags: { [i]: 'i' },
          outputTones: {},
        },
        { from: start, length: i - start + 1, text: String(count), done: false },
      );
      i++;
    }
    const letter = code[i];
    const before = out.length;
    out += letter.repeat(count);
    const piece = code.slice(start, i + 1);
    bands.push({ from: start, length: i - start + 1, text: piece, done: true });
    push({
      line: 15,
      note: `code[${i}] = ${letter} is a letter, so write ${letter} ${count === 1 ? 'once' : `${count} times`}. The output is now ${out.length} long.`,
      input: { ...paint({}, start, i - start, 'known'), [i]: 'output' },
      tags: { [i]: 'i' },
      outputTones: paint({}, before, count, 'output'),
    });
    i++;
  }

  push({
    line: 17,
    note: `Done. ${plural(n, 'character')} of code gave back ${plural(out.length, 'letter')}: ${out}. Decoding always gives back exactly the text that was encoded.`,
    input: {},
    tags: {},
    outputTones: {},
  });

  return { mode: 'decode', input: code, output: out, runs: bands.length, steps };
}
