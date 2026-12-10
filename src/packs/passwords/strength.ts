// Password strength: how many guesses a password is worth, counted naively
// from its length and alphabet, then counted again the way an attacker
// would, who tries words, keyboard runs, sequences, repeats and years before
// random strings. No React here, and nothing typed is sent or kept.
//
// runStrength returns a trace: one step per thing worked out, ending with the
// estimate in bits and the time to try every possibility at three speeds.

import { formatDuration } from './units';
import { COMMON_PASSWORDS, WORDS, WORD_LIST_SIZE } from './words';

/** The longest password the page measures. */
export const MAX_LENGTH = 40;

export type ClassId = 'lower' | 'upper' | 'digit' | 'symbol' | 'other';

/** The sets of characters a password can draw from. 33 symbols: every printable ASCII character that is not a letter or digit, space included. */
export const CLASSES: { id: ClassId; name: string; one: string; size: number; glyph: string }[] = [
  { id: 'lower', name: 'lowercase letters', one: 'a lowercase letter', size: 26, glyph: 'a' },
  { id: 'upper', name: 'capital letters', one: 'a capital letter', size: 26, glyph: 'A' },
  { id: 'digit', name: 'digits', one: 'a digit', size: 10, glyph: '1' },
  { id: 'symbol', name: 'symbols or spaces', one: 'a symbol or space', size: 33, glyph: '#' },
  { id: 'other', name: 'other characters, such as accented letters or emoji', one: 'another kind of character, such as an accented letter or emoji', size: 100, glyph: '?' },
];

const classSize = (id: ClassId) => CLASSES.find((entry) => entry.id === id)!.size;

/** Which set one character (one code point) belongs to. */
export function classOf(ch: string): ClassId {
  if (ch >= 'a' && ch <= 'z') return 'lower';
  if (ch >= 'A' && ch <= 'Z') return 'upper';
  if (ch >= '0' && ch <= '9') return 'digit';
  if (ch.length === 1 && ch >= ' ' && ch <= '~') return 'symbol';
  return 'other';
}

/** Three guessing speeds: an attacker at a login page, and two who stole the hashes. */
export const SPEEDS: { id: string; label: string; sub: string; perSecond: number }[] = [
  { id: 'online', label: 'A throttled website', sub: '10 guesses a second', perSecond: 10 },
  { id: 'fast', label: 'A stolen fast hash', sub: '10 billion a second: SHA-256 on graphics cards', perSecond: 1e10 },
  { id: 'slow', label: 'A stolen slow hash', sub: '10,000 a second: PBKDF2 with 600,000 rounds', perSecond: 1e4 },
];

export type PatternKind = 'common' | 'word' | 'keyboard' | 'sequence' | 'repeat' | 'year';

export const KIND_NAMES: Record<PatternKind, string> = {
  common: 'leaked password',
  word: 'word',
  keyboard: 'keyboard run',
  sequence: 'sequence',
  repeat: 'repeat',
  year: 'year',
};

/** A pattern found in the password: characters start to end − 1. */
export interface Match {
  kind: PatternKind;
  start: number;
  end: number;
  text: string;
  /** How many guesses an attacker who knows this kind of pattern needs, at most. */
  guesses: number;
  bits: number;
  /** One sentence for the step note, saying what was found and why it is cheap. */
  why: string;
}

/** The steps in plain words. Steps point at these lines by number. */
export const PSEUDOCODE = [
  'estimate(password):',
  '  n ← the number of characters',
  '  A ← the sizes of the character sets used, added up',
  '  naive ← n × log2(A) bits',
  '  find the patterns: words, keyboard runs, sequences, repeats, years',
  '  best[0] ← 0',
  '  for i from 1 to n:',
  '    best[i] ← best[i − 1] + log2(A)        (character i at random)',
  '    for each pattern from s to i: best[i] ← min(best[i], best[s] + log2(guesses))',
  '  bits ← best[n]',
  '  time ← 2^bits ÷ guesses per second',
];

/* ---------- Finding patterns ---------- */

const COMMON_RANK = new Map(COMMON_PASSWORDS.map((word, i) => [word, i + 1]));
const WORD_SET = new Set(WORDS);
const LONGEST_WORD = Math.max(...COMMON_PASSWORDS.map((w) => w.length), ...WORDS.map((w) => w.length));
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

// Symbols people put in place of the letters they look like. The digit 1 can stand for i or l, or for itself, so all three are tried.
const LOOK_ALIKES: Record<string, string> = { '0': 'o', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };
const unswap = (text: string, one: string) => [...text].map((ch) => (ch === '1' ? one : (LOOK_ALIKES[ch] ?? ch))).join('');

/** How many ways of using capitals an attacker tries for a word: 1, 2 or 4. */
function capitalFactor(chars: string[]): number {
  const letters = chars.filter((ch) => /[a-zA-Z]/.test(ch));
  const capitals = letters.filter((ch) => ch >= 'A' && ch <= 'Z').length;
  if (capitals === 0) return 1;
  const firstOnly = capitals === 1 && chars[0] >= 'A' && chars[0] <= 'Z';
  return firstOnly || capitals === letters.length ? 2 : 4;
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export const formatBits = (bits: number) => bits.toFixed(1);
const count = (value: number) => Math.round(value).toLocaleString('en-GB');

/** Words and leaked passwords, with capitals and look-alike symbols undone. */
function dictionaryMatches(chars: string[]): Match[] {
  const found: Match[] = [];
  for (let i = 0; i < chars.length; i++) {
    for (let j = i + 3; j <= Math.min(chars.length, i + LONGEST_WORD); j++) {
      const piece = chars.slice(i, j);
      if (piece.some((ch) => classOf(ch) === 'other')) break;
      const text = piece.join('');
      const lower = text.toLowerCase();
      let best: Match | null = null;
      for (const plain of new Set([lower, unswap(lower, '1'), unswap(lower, 'i'), unswap(lower, 'l')])) {
        const rank = COMMON_RANK.get(plain);
        if (rank === undefined && !WORD_SET.has(plain)) continue;
        const swaps = [...plain].filter((ch, k) => ch !== lower[k]).length;
        const caps = capitalFactor(piece);
        const base = rank ?? WORD_LIST_SIZE;
        const guesses = base * caps * 2 ** swaps;
        if (best && best.guesses <= guesses) continue;
        const extras = [
          caps > 1 ? 'capitals' : '',
          swaps > 0 ? `${plural(swaps, 'letter')} swapped for look-alike symbols` : '',
        ].filter(Boolean);
        const dressed = extras.length > 0 ? ` (with ${extras.join(' and ')})` : '';
        const named = plain === lower ? `"${text}"` : `"${text}" is "${plain}"${dressed} and`;
        const why =
          rank !== undefined
            ? `${plain === lower ? `"${text}"${dressed} is` : `${named} is`} number ${rank} on the lists of most leaked passwords.`
            : `${plain === lower ? `"${text}"${dressed} is` : `${named} is`} an ordinary English word, on any list of the ${count(WORD_LIST_SIZE)} most common words.`;
        best = { kind: rank !== undefined ? 'common' : 'word', start: i, end: j, text, guesses, bits: Math.log2(guesses), why };
      }
      if (best) found.push(best);
    }
  }
  return found;
}

/** Runs of neighbouring keys along one row of a keyboard, like "asdf" or "poiuy". */
function keyboardMatches(chars: string[]): Match[] {
  const found: Match[] = [];
  for (let i = 0; i < chars.length; i++) {
    for (let j = i + 4; j <= chars.length; j++) {
      const piece = chars.slice(i, j);
      const lower = piece.join('').toLowerCase();
      const onRow = KEYBOARD_ROWS.some((row) => row.includes(lower) || [...row].reverse().join('').includes(lower));
      if (!onRow) continue;
      // Any of 26 keys to start from, two directions, and the length.
      const guesses = 26 * 2 * piece.length * capitalFactor(piece);
      found.push({
        kind: 'keyboard',
        start: i,
        end: j,
        text: piece.join(''),
        guesses,
        bits: Math.log2(guesses),
        why: `"${piece.join('')}" is a run of neighbouring keys on a keyboard. Pick a starting key, a direction and a length: about ${count(guesses)} choices.`,
      });
    }
  }
  return found;
}

/** Letters or digits that count up or down by one, like "abc" or "4321". Only the longest run is kept. */
function sequenceMatches(chars: string[]): Match[] {
  const found: Match[] = [];
  let i = 0;
  while (i < chars.length - 1) {
    const kind = classOf(chars[i]);
    const step = chars[i + 1].codePointAt(0)! - chars[i].codePointAt(0)!;
    let j = i + 1;
    if ((step === 1 || step === -1) && (kind === 'lower' || kind === 'upper' || kind === 'digit')) {
      while (j < chars.length && classOf(chars[j]) === kind && chars[j].codePointAt(0)! - chars[j - 1].codePointAt(0)! === step) j++;
    }
    if (j - i >= 3) {
      const text = chars.slice(i, j).join('');
      const guesses = classSize(kind) * 2 * (j - i);
      found.push({
        kind: 'sequence',
        start: i,
        end: j,
        text,
        guesses,
        bits: Math.log2(guesses),
        why: `"${text}" counts ${step === 1 ? 'up' : 'down'} one at a time. Pick a start, a direction and a length: about ${count(guesses)} choices.`,
      });
      i = j - 1;
    } else i += 1;
  }
  return found;
}

/** One character typed three or more times in a row. */
function repeatMatches(chars: string[]): Match[] {
  const found: Match[] = [];
  let i = 0;
  while (i < chars.length) {
    let j = i + 1;
    while (j < chars.length && chars[j] === chars[i]) j++;
    if (j - i >= 3) {
      const text = chars.slice(i, j).join('');
      const guesses = classSize(classOf(chars[i])) * (j - i);
      found.push({
        kind: 'repeat',
        start: i,
        end: j,
        text,
        guesses,
        bits: Math.log2(guesses),
        why: `"${text}" is one character typed ${j - i} times. Pick the character and how often: about ${count(guesses)} choices.`,
      });
    }
    i = j;
  }
  return found;
}

/** Four digits from 1900 to 2099: birthdays, anniversaries, the current year. */
function yearMatches(chars: string[]): Match[] {
  const found: Match[] = [];
  for (let i = 0; i + 4 <= chars.length; i++) {
    const text = chars.slice(i, i + 4).join('');
    if (!/^(19|20)\d\d$/.test(text)) continue;
    found.push({
      kind: 'year',
      start: i,
      end: i + 4,
      text,
      guesses: 200,
      bits: Math.log2(200),
      why: `"${text}" looks like a year. An attacker tries the 200 years from 1900 to 2099, not all 10,000 four-digit numbers.`,
    });
  }
  return found;
}

/** The most patterns one password reports. Forty characters never come close. */
const MAX_MATCHES = 16;

/**
 * Every pattern in the password, left to right. A pattern that sits wholly
 * inside a bigger one is left out ("bat" inside "battery"), and so is the
 * dearer of two patterns over the same characters.
 */
export function findPatterns(chars: string[]): Match[] {
  const all = [
    ...dictionaryMatches(chars),
    ...keyboardMatches(chars),
    ...sequenceMatches(chars),
    ...repeatMatches(chars),
    ...yearMatches(chars),
  ];
  const kept = all.filter(
    (m) =>
      !all.some(
        (o) =>
          o !== m &&
          o.start <= m.start &&
          o.end >= m.end &&
          (o.end - o.start > m.end - m.start || o.guesses < m.guesses || (o.guesses === m.guesses && all.indexOf(o) < all.indexOf(m))),
      ),
  );
  kept.sort((a, b) => a.start - b.start || a.end - b.end);
  return kept.slice(0, MAX_MATCHES);
}

/* ---------- The trace ---------- */

export interface Segment {
  start: number;
  end: number;
  /** The pattern used for these characters, or null for one character taken at random. */
  match: Match | null;
  bits: number;
}

export interface StrengthStep {
  note: string;
  line: number;
  /** Characters to light up. */
  focus: number[];
  /** The character sets counted so far. */
  classes: ClassId[];
  alphabet: number;
  naive: number | null;
  /** How many of the patterns have been found so far, and which one this step is about. */
  patternsShown: number;
  currentPattern: number | null;
  /** best[0..n], filled from the left; null where not worked out yet. */
  best: (number | null)[];
  /** The i of the best[i] worked out in this step. */
  at: number | null;
  /** The cheapest split of the password, once known. */
  segments: Segment[] | null;
  bits: number | null;
  /** How many of the three guessing speeds have been shown. */
  timesShown: number;
}

export interface StrengthResult {
  chars: string[];
  classes: ClassId[];
  alphabet: number;
  naive: number;
  matches: Match[];
  best: number[];
  segments: Segment[];
  bits: number;
  /** Seconds to try every possibility, for each of SPEEDS. */
  seconds: number[];
}

export interface StrengthTrace extends StrengthResult {
  steps: StrengthStep[];
}

/** Checks the password. Returns a message for the visitor, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length === 0) return `Type a password to measure: 1 to ${MAX_LENGTH} characters. Try "Summer2024!".`;
  if ([...password].length > MAX_LENGTH) return `That is longer than this page measures. Use at most ${MAX_LENGTH} characters.`;
  return null;
}

/** The whole estimate without the steps: what the comparison card needs. */
export function measure(password: string): StrengthResult | { error: string } {
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  const chars = [...password];
  const n = chars.length;
  const classes = CLASSES.map((entry) => entry.id).filter((id) => chars.some((ch) => classOf(ch) === id));
  const alphabet = classes.reduce((sum, id) => sum + classSize(id), 0);
  const perChar = Math.log2(alphabet);
  const naive = n * perChar;
  const matches = findPatterns(chars);

  // best[i]: the fewest bits that describe the first i characters.
  const best = [0];
  const choice: (Match | null)[] = [null];
  for (let i = 1; i <= n; i++) {
    best[i] = best[i - 1] + perChar;
    choice[i] = null;
    for (const m of matches) {
      if (m.end === i && best[m.start] + m.bits < best[i]) {
        best[i] = best[m.start] + m.bits;
        choice[i] = m;
      }
    }
  }
  const segments: Segment[] = [];
  for (let i = n; i > 0; ) {
    const m = choice[i];
    if (m) {
      segments.unshift({ start: m.start, end: m.end, match: m, bits: m.bits });
      i = m.start;
    } else {
      segments.unshift({ start: i - 1, end: i, match: null, bits: perChar });
      i -= 1;
    }
  }
  const bits = best[n];
  return { chars, classes, alphabet, naive, matches, best, segments, bits, seconds: SPEEDS.map((speed) => 2 ** bits / speed.perSecond) };
}

/** Shows a character so that a space can be seen. */
export const showChar = (ch: string) => (ch === ' ' ? '␣' : ch);

/** Measures the password and tells how, step by step. */
export function runStrength(password: string): StrengthTrace | { error: string } {
  const result = measure(password);
  if ('error' in result) return result;
  const { chars, classes, alphabet, naive, matches, best, segments, bits } = result;
  const n = chars.length;
  const all = chars.map((_, i) => i);
  const perChar = Math.log2(alphabet);

  const steps: StrengthStep[] = [];
  let state: Omit<StrengthStep, 'note' | 'line' | 'focus'> = {
    classes: [],
    alphabet: 0,
    naive: null,
    patternsShown: 0,
    currentPattern: null,
    best: Array<number | null>(n + 1).fill(null),
    at: null,
    segments: null,
    bits: null,
    timesShown: 0,
  };
  const push = (note: string, line: number, focus: number[], change: Partial<typeof state> = {}) => {
    state = { ...state, currentPattern: null, at: null, ...change };
    steps.push({ note, line, focus, ...state, best: [...state.best] });
  };

  push(`The password has ${plural(n, 'character')}. Length matters most: every extra character multiplies the number of possible passwords.`, 1, all);

  let sum = 0;
  for (const id of classes) {
    const entry = CLASSES.find((c) => c.id === id)!;
    const these = all.filter((i) => classOf(chars[i]) === id);
    sum += entry.size;
    const before = state.classes.length === 0 ? '' : ` The alphabet grows to ${sum}.`;
    const what = these.length === 1 ? `1 character is ${entry.one}` : `${these.length} characters are ${entry.name}`;
    push(
      `${what}: a set of ${entry.size}.${before || ` So far the alphabet has ${sum} characters.`}`,
      2,
      these,
      { classes: [...state.classes, id], alphabet: sum },
    );
  }

  push(
    `If each character were picked at random from all ${alphabet}, there would be ${alphabet}^${n} passwords. That is ${n} × log2(${alphabet}) = ${formatBits(naive)} bits, where each bit doubles the number of guesses.`,
    3,
    all,
    { naive },
  );

  if (matches.length === 0) {
    push(
      'No patterns found: no listed word or leaked password, no keyboard run, sequence, repeat or year. The attacker has nothing better to do than try strings at random.',
      4,
      [],
    );
  }
  matches.forEach((m, k) => {
    const random = (m.end - m.start) * perChar;
    push(
      `${m.why} It costs ${count(m.guesses)} guesses, which is ${formatBits(m.bits)} bits instead of ${formatBits(random)} for ${plural(m.end - m.start, 'random character')}.`,
      4,
      range(m.start, m.end),
      { patternsShown: k + 1, currentPattern: k },
    );
  });

  const bestSoFar: (number | null)[] = Array<number | null>(n + 1).fill(null);
  bestSoFar[0] = 0;
  push(
    'Now find the cheapest way to build the password out of patterns and random characters. best[i] will hold the fewest bits for the first i characters. An empty start costs nothing: best[0] = 0.',
    5,
    [],
    { best: [...bestSoFar], at: 0 },
  );
  for (let i = 1; i <= n; i++) {
    bestSoFar[i] = best[i];
    const asRandom = best[i - 1] + perChar;
    const ending = matches.filter((m) => m.end === i);
    const ch = showChar(chars[i - 1]);
    let note = `Character ${i}, "${ch}". At random it costs best[${i - 1}] + ${formatBits(perChar)} = ${formatBits(asRandom)} bits.`;
    for (const m of ending) {
      note += ` The ${KIND_NAMES[m.kind]} "${m.text}" ends here: best[${m.start}] + ${formatBits(m.bits)} = ${formatBits(best[m.start] + m.bits)}.`;
    }
    if (ending.length > 0) note += ` Keep the smaller: best[${i}] = ${formatBits(best[i])}.`;
    push(note, ending.length > 0 ? 8 : 7, [i - 1], { best: [...bestSoFar], at: i });
  }

  const described = segments
    .filter((s) => s.match)
    .map((s) => `the ${KIND_NAMES[s.match!.kind]} "${s.match!.text}"`);
  const randomCount = segments.filter((s) => !s.match).length;
  const parts = [...described, ...(randomCount > 0 ? [plural(randomCount, 'random character')] : [])];
  push(
    naive - bits < 0.05
      ? `The estimate is ${formatBits(bits)} bits: no pattern made the password cheaper to guess, so it keeps the full naive count.`
      : `The estimate is ${formatBits(bits)} bits, ${formatBits(naive - bits)} fewer than the naive count. The cheapest way to guess it: ${joinList(parts)}.`,
    9,
    all,
    { segments, bits },
  );

  SPEEDS.forEach((speed, k) => {
    const seconds = result.seconds[k];
    push(
      `${speed.label} at ${speed.sub.split(':')[0]}: trying all 2^${formatBits(bits)} possibilities takes ${formatDuration(seconds)}. On average the right one turns up halfway.`,
      10,
      [],
      { timesShown: k + 1 },
    );
  });

  return { ...result, steps };
}

const range = (start: number, end: number) => Array.from({ length: end - start }, (_, k) => start + k);
const joinList = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
