// Breaking the Vigenère cipher with nothing but the ciphertext, in three
// stages: the Kasiski examination (repeated sequences and the distances
// between them), the index of coincidence for each possible key length, and
// a letter-frequency attack on each column.
//
// No React here. `breakVigenere` returns a trace: the key and the message,
// plus the evidence each stage produced and the steps that walk through it.

import { ENGLISH_FREQUENCY, englishScore, letterCounts } from '../../attacks/attacks';
import { letter, lettersOnly, mod } from '../../ciphers/util';
import { vigenere } from '../../ciphers/vigenere';

/** The attack counts letters, so it needs a fair number of them. */
export const ATTACK_MIN_LETTERS = 60;
/** Longer texts are cut to this many letters so the page stays readable. */
export const ATTACK_MAX_LETTERS = 600;
/** The longest key the attack considers. */
export const ATTACK_MAX_KEY = 12;
/** How many repeated sequences are walked through one by one. */
const REPEATS_SHOWN = 6;

/** The chance that two letters picked from English text are the same, and from random letters. */
export const IC_ENGLISH = 0.0667;
export const IC_RANDOM = 0.0385;
/** The chosen length must score at least this share of the best score. */
export const IC_SHARE = 0.9;
/** Below this, even the best length does not look like English, so the attack warns. */
export const IC_THRESHOLD = 0.055;
/** English text has about 0.4 of its neighbouring letter pairs among COMMON_PAIRS. A wrong key gives far fewer. */
export const PAIR_THRESHOLD = 0.3;

/** Forty of the most common pairs of letters in English. */
const COMMON_PAIRS = new Set(
  'th he in er an re on at en nd ti es or te of ed is it al ar st to nt ng se ha as ou io le ve co me de hi ri ro ic ne ea ra ce'.split(' '),
);

export const ATTACK_PSEUDOCODE = [
  'find sequences that appear twice, and the distance between the copies',
  'for each key length L: count the distances that L divides',
  'for each key length L: cut the text into L columns, average their index of coincidence',
  'choose the shortest L that scores at least 90% of the best score',
  'for each column: try all 26 shifts, keep the one closest to English',
  'join the shifts into the key and decrypt',
];

/** Encrypts with the site's own Vigenère cipher: used to make ciphertexts to attack. */
export const vigenereEncrypt = (text: string, keyword: string) => vigenere.run(text, { keyword }, 'encrypt').output;
export const vigenereDecrypt = (text: string, keyword: string) => vigenere.run(text, { keyword }, 'decrypt').output;

/**
 * The index of coincidence: the chance that two letters picked at random
 * from the text are the same letter. About 0.067 for English, 0.038 for
 * letters with no pattern.
 */
export function indexOfCoincidence(text: string): number {
  const counts = letterCounts(text);
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total < 2) return 0;
  return counts.reduce((sum, count) => sum + count * (count - 1), 0) / (total * (total - 1));
}

/**
 * The share of neighbouring letter pairs that are common English pairs (th,
 * he, in ...). Each column is matched to English on its own, so a wrong key
 * can still give English letter counts. Neighbouring letters come from
 * different columns, though, so only the right key gives English pairs.
 */
export function commonPairShare(text: string): number {
  const letters = lettersOnly(text);
  if (letters.length < 2) return 0;
  let common = 0;
  for (let i = 0; i + 1 < letters.length; i++) if (COMMON_PAIRS.has(letters.slice(i, i + 2))) common++;
  return common / (letters.length - 1);
}

/** Every L-th letter, starting at `offset`: the letters that met the same key letter. */
export function column(text: string, length: number, offset: number): string {
  let out = '';
  for (let i = offset; i < text.length; i += length) out += text[i];
  return out;
}

/** The average index of coincidence of the L columns. */
export function averageIc(text: string, length: number): number {
  let sum = 0;
  for (let offset = 0; offset < length; offset++) sum += indexOfCoincidence(column(text, length, offset));
  return sum / length;
}

export interface Repeat {
  sequence: string;
  /** Where the two copies start (0 is the first letter). */
  first: number;
  second: number;
  distance: number;
  /** The key lengths from 2 to the maximum that divide the distance. */
  factors: number[];
}

/**
 * Kasiski's search: every pair of places where the same three or more
 * letters appear. Each match is stretched as far as it goes in both
 * directions, so a repeated word is reported once, at its full length.
 */
export function findRepeats(text: string, maxKey = ATTACK_MAX_KEY): Repeat[] {
  const repeats: Repeat[] = [];
  for (let i = 0; i <= text.length - 3; i++) {
    for (let j = i + 1; j <= text.length - 3; j++) {
      if (text[i] !== text[j]) continue;
      // Skip matches that are the tail of a longer one already found.
      if (i > 0 && text[i - 1] === text[j - 1]) continue;
      let size = 0;
      while (j + size < text.length && text[i + size] === text[j + size] && size < 24) size++;
      if (size < 3) continue;
      const distance = j - i;
      const factors: number[] = [];
      for (let f = 2; f <= maxKey; f++) if (distance % f === 0) factors.push(f);
      repeats.push({ sequence: text.slice(i, i + size), first: i, second: j, distance, factors });
    }
  }
  // Long repeats are the least likely to be accidents, so they come first.
  return repeats.sort((a, b) => b.sequence.length - a.sequence.length || a.first - b.first || a.second - b.second);
}

/** The frequency attack on one column. */
export interface ColumnAttack {
  /** The column's letters, still encrypted. */
  letters: string;
  /** How often each ciphertext letter A to Z appears in it. */
  counts: number[];
  /** chi[s]: how far the column is from English if it was shifted by s. Lower is closer. */
  chi: number[];
  /** The shift with the lowest score: the key letter for this column. */
  shift: number;
}

export function attackColumn(letters: string): ColumnAttack {
  const counts = letterCounts(letters);
  const total = letters.length;
  const chi = Array.from({ length: 26 }, (_, shift) => {
    let score = 0;
    for (let p = 0; p < 26; p++) {
      const expected = (ENGLISH_FREQUENCY[p] / 100) * total;
      // Plaintext letter p was sent to ciphertext letter p + shift.
      score += (counts[mod(p + shift, 26)] - expected) ** 2 / expected;
    }
    return score;
  });
  return { letters, counts, chi, shift: chi.indexOf(Math.min(...chi)) };
}

/** A key such as LEMONLEMON is really the key LEMON. */
function shortestPeriod(key: string): string {
  for (let size = 1; size <= key.length / 2; size++) {
    if (key.length % size === 0 && key.slice(0, size).repeat(key.length / size) === key) return key.slice(0, size);
  }
  return key;
}

export interface AttackStep {
  kind: 'repeat' | 'no-repeats' | 'votes' | 'ic' | 'length' | 'column' | 'done';
  /** Line of ATTACK_PSEUDOCODE. */
  line: number;
  note: string;
  /** For 'repeat': which of the shown repeats this step is about. */
  repeat?: number;
  /** For 'ic': the key length just measured. For 'column': the column just solved. */
  at?: number;
  /** What is on the board after this step. */
  repeatsShown: number;
  votesShown: boolean;
  icShown: number;
  lengthKnown: boolean;
  columnsSolved: number;
  error?: boolean;
}

export interface AttackTrace {
  /** The ciphertext: capital letters only. */
  text: string;
  /** True when the pasted text was longer than the page uses. */
  truncated: boolean;
  /** Every repeat found, longest first. */
  repeats: Repeat[];
  /** The repeats that get a step of their own. */
  shown: Repeat[];
  /** votes[L]: how many of the distances the length L divides. */
  votes: number[];
  /** The length Kasiski's test points to, or null when there were no repeats. */
  kasiski: number | null;
  /** The longest key length that was tried. */
  maxKey: number;
  /** ic[L]: the average index of coincidence when the text is cut into L columns. ic[0] is unused. */
  ic: number[];
  /** The highest average score, and the share of it a length must reach to be chosen. */
  best: number;
  cutoff: number;
  /** The key length the attack settles on. */
  length: number;
  /** False when even the best length scored too low to look like English. */
  confident: boolean;
  columns: ColumnAttack[];
  key: string;
  plaintext: string;
  /** The share of the recovered text's neighbouring letter pairs that are common in English. */
  pairShare: number;
  /** Whether the recovered text has the letter frequencies and the letter pairs of English. */
  looksEnglish: boolean;
  steps: AttackStep[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function breakVigenere(ciphertext: string): { trace?: AttackTrace; error?: string } {
  const all = lettersOnly(ciphertext).toUpperCase();
  if (all.length < ATTACK_MIN_LETTERS) {
    return {
      error: `Paste at least ${ATTACK_MIN_LETTERS} letters of ciphertext (this has ${all.length}). The attack works by counting letters, and a short text does not have enough to count.`,
    };
  }
  const text = all.slice(0, ATTACK_MAX_LETTERS);
  const maxKey = Math.min(ATTACK_MAX_KEY, Math.floor(text.length / 10));

  /* ---------- stage 1: Kasiski ---------- */
  const repeats = findRepeats(text, maxKey);
  // One step per different sequence, longest first.
  const shown: Repeat[] = [];
  for (const repeat of repeats) {
    if (shown.length === REPEATS_SHOWN) break;
    if (!shown.some((other) => other.sequence === repeat.sequence)) shown.push(repeat);
  }
  const votes = new Array<number>(maxKey + 1).fill(0);
  for (const repeat of repeats) for (const f of repeat.factors) votes[f]++;
  // Small numbers divide many distances by chance, so among the lengths that
  // divide nearly as many distances as the winner, the largest is the guess.
  const top = Math.max(...votes);
  let kasiski: number | null = null;
  if (top > 0) for (let f = 2; f <= maxKey; f++) if (votes[f] >= 0.75 * top) kasiski = f;

  /* ---------- stage 2: index of coincidence ---------- */
  // A multiple of the key length scores as well as the key length itself, so
  // the shortest length that comes close to the best score is the one to take.
  const ic = [0, ...Array.from({ length: maxKey }, (_, i) => averageIc(text, i + 1))];
  const best = Math.max(...ic.slice(1));
  const cutoff = IC_SHARE * best;
  const length = ic.findIndex((value, size) => size >= 1 && value >= cutoff);
  const confident = best >= IC_THRESHOLD;

  /* ---------- stage 3: one frequency attack per column ---------- */
  const columns = Array.from({ length }, (_, offset) => attackColumn(column(text, length, offset)));
  const key = shortestPeriod(columns.map((col) => letter(col.shift).toUpperCase()).join(''));
  const plaintext = vigenereDecrypt(text, key);
  // English has lumpy letter counts (a high index of coincidence) that sit close to the usual frequencies,
  // and its neighbouring letters form the usual pairs.
  const pairShare = commonPairShare(plaintext);
  const looksEnglish =
    indexOfCoincidence(plaintext) >= IC_THRESHOLD && englishScore(plaintext) / plaintext.length < 0.5 && pairShare >= PAIR_THRESHOLD;

  /* ---------- the steps ---------- */
  const steps: AttackStep[] = [];
  const board = { repeatsShown: 0, votesShown: false, icShown: 0, lengthKnown: false, columnsSolved: 0 };
  const add = (kind: AttackStep['kind'], line: number, note: string, extra: Partial<AttackStep> = {}) =>
    steps.push({ kind, line, note, ...board, ...extra });

  if (shown.length === 0) {
    add('no-repeats', 0, 'No sequence of three or more letters appears twice, so Kasiski has nothing to measure. The next test does not need repeats.');
  }
  shown.forEach((repeat, i) => {
    board.repeatsShown = i + 1;
    add(
      'repeat',
      0,
      `${repeat.sequence} appears at letter ${repeat.first + 1} and again at letter ${repeat.second + 1}, ${repeat.distance} letters later. ` +
        (repeat.factors.length > 0
          ? `If the same word met the same part of the key both times, the key length divides ${repeat.distance}: it could be ${repeat.factors.join(', ')}.`
          : `No key length from 2 to ${maxKey} divides ${repeat.distance}, so this repeat is probably an accident.`),
      { repeat: i },
    );
  });
  if (shown.length > 0) {
    board.votesShown = true;
    add(
      'votes',
      1,
      `${plural(repeats.length, 'repeat was', 'repeats were')} found in all. ` +
        (kasiski === null
          ? `None of the distances has a factor from 2 to ${maxKey}, so Kasiski gives no hint.`
          : `A length of ${kasiski} divides ${votes[kasiski]} of their distances` +
            (votes[kasiski] < top
              ? `, close to the top count of ${top}. `
              : votes.filter((count) => count === top).length > 1
                ? ', as many as any other length. '
                : ', more than any other length. ') +
            `Small lengths such as 2 and 3 divide many distances by chance, so Kasiski's guess is the longest length with close to the top count: ${kasiski}. It is a hint, not a proof.`),
    );
  }

  for (let size = 1; size <= maxKey; size++) {
    board.icShown = size;
    const value = ic[size].toFixed(4);
    add(
      'ic',
      2,
      size === 1
        ? `As one column, the text scores ${value}. English scores about 0.067 and random letters 0.038, ` +
          (ic[1] >= IC_THRESHOLD
            ? 'so the counts are still lumpy: perhaps every letter met the same key letter, as in a Caesar cipher.'
            : 'so the letter counts have been flattened by mixing several shifts.') +
          (maxKey < ATTACK_MAX_KEY
            ? ` With ${text.length} letters only lengths up to ${maxKey} are tried: a longer key would leave fewer than 10 letters in each column, too few to count.`
            : '')
        : `Cut into ${size} columns, the columns average ${value}. ` +
          (ic[size] >= IC_THRESHOLD
            ? 'That is close to English, a sign that each column met just one key letter.'
            : 'Still flat: each column mixes letters shifted by different key letters.'),
      { at: size },
    );
  }

  board.lengthKnown = true;
  const bestAt = ic.indexOf(best, 1);
  add(
    'length',
    3,
    confident
      ? `The best score is ${best.toFixed(4)}, at length ${bestAt}. Multiples of the key length score just as well, so the attack takes the shortest length that reaches 90% of the best (${cutoff.toFixed(4)}): ${length}. ` +
          (kasiski === null
            ? `The key has ${plural(length, 'letter', 'letters')}.`
            : kasiski === length
              ? `Kasiski pointed to ${kasiski} as well.`
              : kasiski % length === 0
                ? `Kasiski pointed to ${kasiski}, a multiple of ${length}, which fits.`
                : `Kasiski pointed to ${kasiski}, which does not agree, so treat the result with care.`)
      : `Even the best length scores only ${best.toFixed(4)}, not much above random letters. The attack goes on with length ${length}, but it may fail: the text may be too short, or not a Vigenère ciphertext of English.`,
    { error: !confident },
  );

  columns.forEach((col, i) => {
    board.columnsSolved = i + 1;
    const sorted = [...col.chi].sort((a, b) => a - b);
    add(
      'column',
      4,
      `Column ${i + 1} holds ${plural(col.letters.length, 'letter', 'letters')} that all met the same key letter. Undoing a shift of ${col.shift} gives the closest match to English (a distance of ${sorted[0].toFixed(0)}, against ${sorted[1].toFixed(0)} for the next best shift), so key letter ${i + 1} is ${letter(col.shift).toUpperCase()}.`,
      { at: i },
    );
  });

  add(
    'done',
    5,
    (key.length < length
      ? `The ${length} letters repeat, so the key ${looksEnglish ? 'is' : 'would be'} really ${key}. `
      : looksEnglish
        ? `The key is ${key}. `
        : `The best guess for the key is ${key}. `) +
      (looksEnglish
        ? `Decrypting with it gives text with the letter counts and the common letter pairs of English (${Math.round(pairShare * 100)}% of its neighbouring letters are pairs such as th, he and in), starting "${plaintext.slice(0, 28)}". Read it to be sure.`
        : `Decrypting with it does not give text that looks like English: ${
            pairShare < PAIR_THRESHOLD
              ? `only ${Math.round(pairShare * 100)}% of its neighbouring letters are common pairs such as th, he and in, against about 40% in English`
              : 'its letter counts are too far from those of English'
          }. The attack has probably failed on this input. Longer texts give the counts more to work with.`),
    { error: !looksEnglish },
  );

  return {
    trace: {
      text,
      truncated: all.length > text.length,
      repeats,
      shown,
      votes,
      kasiski,
      maxKey,
      ic,
      best,
      cutoff,
      length,
      confident,
      columns,
      key,
      plaintext,
      pairShare,
      looksEnglish,
      steps,
    },
  };
}
