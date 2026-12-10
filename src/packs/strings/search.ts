// What the string pages share before any drawing happens: the colours a letter
// box can take, the shape of one step of a pattern search, and reading the
// text and pattern the visitor typed.

/**
 * The state of one letter box in the picture.
 * look = being looked at now (yellow), match = just compared and equal (green),
 * mismatch = just compared and different (pink-red), known = already known to
 * match (soft green), faded = never needed, output = written out (orange),
 * empty = a table cell not filled yet.
 */
export type Tone = 'idle' | 'look' | 'match' | 'mismatch' | 'known' | 'faded' | 'output' | 'empty';

/** Colours for some positions of a row. Positions that are not listed are idle. */
export type Tones = Record<number, Tone>;

/** One step of a search that slides a pattern along a text. */
export interface SearchStep {
  /** One or two plain sentences about what happened in this step. */
  note: string;
  /** The pseudocode line it belongs to, or -1. */
  line: number;
  /** Where the pattern's first letter sits under the text. */
  shift: number;
  /** When the pattern has just moved: where its first letter was before. */
  from?: number;
  text: Tones;
  pattern: Tones;
  /** Pointer names shown over text letters and under pattern letters. */
  tags: Record<number, string>;
  patternTags: Record<number, string>;
  /** Where each match found so far starts. */
  found: number[];
  /** Letter comparisons so far. */
  comparisons: number;
}

export const MAX_TEXT = 30;
export const MAX_PATTERN = 10;

/** Reads one word typed by the visitor: lowercase letters and digits only. */
export function parseLetters(raw: string, what: string, max: number): { value?: string; error?: string } {
  const value = raw.trim().toLowerCase();
  if (value === '') return { error: `Type ${what}: letters a to z or digits 0 to 9.` };
  if (/\s/.test(value)) return { error: `Leave the spaces out of ${what}: use letters a to z and digits 0 to 9 only.` };
  const bad = [...value].find((ch) => !/[a-z0-9]/.test(ch));
  if (bad !== undefined) return { error: `"${bad}" cannot go in ${what}: use letters a to z and digits 0 to 9 only.` };
  if (value.length > max) return { error: `Make ${what} at most ${max} characters long so every box fits.` };
  return { value };
}

/** Reads the text and the pattern together, and checks that the pattern fits in the text. */
export function parseSearch(
  textRaw: string,
  patternRaw: string,
  maxText = MAX_TEXT,
  maxPattern = MAX_PATTERN,
): { text?: string; pattern?: string; error?: string } {
  const text = parseLetters(textRaw, 'the text', maxText);
  if (text.error) return { error: text.error };
  const pattern = parseLetters(patternRaw, 'the pattern', maxPattern);
  if (pattern.error) return { error: pattern.error };
  if (pattern.value!.length > text.value!.length) {
    return { error: 'The pattern is longer than the text, so it cannot fit anywhere. Make the pattern shorter or the text longer.' };
  }
  return { text: text.value, pattern: pattern.value };
}

/** Colours a stretch of positions the same way, for building a step's tones. */
export function paint(tones: Tones, from: number, length: number, tone: Tone): Tones {
  for (let k = 0; k < length; k++) tones[from + k] = tone;
  return tones;
}

/** "abc" in quotes, or "nothing" for the empty string, for use inside a note. */
export const quote = (word: string) => (word === '' ? 'nothing' : `"${word}"`);

/** "1 comparison", "3 comparisons" ... */
export const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

/**
 * Fills in `from` on every step where the pattern has moved since the step
 * before, so the picture can draw an arrow for the jump. Steps that already
 * say where the pattern came from are left alone.
 */
export function markJumps<T extends { shift: number; from?: number }>(steps: T[]): T[] {
  for (let k = 1; k < steps.length; k++) {
    if (steps[k].from === undefined && steps[k].shift !== steps[k - 1].shift) steps[k].from = steps[k - 1].shift;
  }
  return steps;
}
