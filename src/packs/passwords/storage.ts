// Storing passwords: a pretend user table kept four ways, and the dictionary
// attack somebody runs after stealing it. No React here.
//
// runAttack returns a trace: the table as the attacker sees it, the word list,
// and one step per guess, with running counts of guesses, hashes and cracked
// accounts.

import { fromHex, toHex, utf8, concat } from '../../lib/hash';
import { fastSha256, pbkdf2 } from './fastHash';

export type Scheme = 'plain' | 'hash' | 'salted' | 'slow';

export const SCHEMES: { id: Scheme; label: string; name: string; stores: string }[] = [
  { id: 'plain', label: 'Plain text', name: 'plain text', stores: 'the password itself' },
  { id: 'hash', label: 'Fast hash', name: 'a fast hash', stores: 'SHA-256(password)' },
  { id: 'salted', label: 'Salted hash', name: 'a salted hash', stores: 'salt, SHA-256(salt + password)' },
  { id: 'slow', label: 'Salted slow hash', name: 'a salted slow hash', stores: 'salt, PBKDF2(password, salt, rounds)' },
];

/** How many rounds the slow hash can be set to. Real sites use hundreds of thousands. */
export const ROUND_CHOICES = [10, 100, 1000];

/** The longest password the editable account accepts. */
export const MAX_PASSWORD = 24;

/**
 * The made-up accounts of the pretend site shop.example. Two people picked the
 * same password, most picked a common one, and the last one is editable on the
 * page. The salts are four random bytes each (a real salt is sixteen or more).
 */
export const USERS: { name: string; password: string; salt: string }[] = [
  { name: 'amira', password: 'sunshine', salt: '9f3a71c2' },
  { name: 'ben', password: '123456', salt: '1f4e08b7' },
  { name: 'chidi', password: 'sunshine', salt: 'c05d92e1' },
  { name: 'dana', password: 'letmein', salt: '47ab3c60' },
  { name: 'eli', password: 'iloveyou', salt: 'e218f5d9' },
  { name: 'farah', password: 'Vq7#tm2!Lz', salt: '6b90d4a3' },
];

/** The index of the account whose password the visitor can change. */
export const EDITABLE = USERS.length - 1;

/** The attacker's dictionary: passwords that top every list of leaked passwords. */
export const WORDS = [
  '123456',
  'password',
  'qwerty',
  'letmein',
  'dragon',
  'sunshine',
  'monkey',
  'football',
  'iloveyou',
  'admin',
  'welcome',
  'abc123',
];

/** The attack in plain words. Steps point at these lines by number. */
export const PSEUDOCODE = [
  'crack a table without salts:',
  '  for each word in the list:',
  '    h ← hash(word)',
  '    for each row: if row.stored = h, the password is word',
  'crack a table with salts:',
  '  for each row:',
  '    for each word in the list:',
  '      h ← hash(row.salt + word), repeated rounds times',
  '      if row.stored = h: the password is word, go to the next row',
];

/** One row of the leaked table, as the attacker reads it. */
export interface Row {
  name: string;
  /** Hex, or '' when this way of storing has no salt. */
  salt: string;
  /** The password itself (plain text) or a hash in hex. */
  stored: string;
}

export interface AttackStep {
  note: string;
  /** The line of PSEUDOCODE this step belongs to, or -1. */
  line: number;
  /** The word being tried, or null when no guessing is going on. */
  word: string | null;
  /** Its place in the word list, or -1. */
  wordIndex: number;
  /** The rows this guess is compared with. */
  rows: number[];
  /** The rows it matched. */
  hits: number[];
  /** For every row: the password recovered so far, or null. */
  cracked: (string | null)[];
  /** For every row: true once the attacker has run out of words for it. */
  gaveUp: boolean[];
  /** How many times the attacker has turned a guess into a stored value. */
  guesses: number;
  /** How many hash computations that took (a slow hash counts every round). */
  hashes: number;
}

export interface StorageTrace {
  scheme: Scheme;
  rounds: number;
  rows: Row[];
  words: string[];
  steps: AttackStep[];
}

const cache = new Map<string, string>();

/**
 * What the site would store for this password: the value the attacker has to
 * reproduce. `salt` is hex and is ignored by the two ways that have none.
 */
export function storedValue(scheme: Scheme, password: string, salt: string, rounds: number): string {
  if (scheme === 'plain') return password;
  const key = `${scheme}|${scheme === 'hash' ? '' : salt}|${scheme === 'slow' ? rounds : 0}|${password}`;
  let value = cache.get(key);
  if (value === undefined) {
    if (scheme === 'hash') value = toHex(fastSha256(utf8(password)));
    else if (scheme === 'salted') value = toHex(fastSha256(concat(fromHex(salt), utf8(password))));
    else value = toHex(pbkdf2(utf8(password), fromHex(salt), rounds));
    if (cache.size > 2000) cache.clear();
    cache.set(key, value);
  }
  return value;
}

/** How many hash computations one guess costs. */
export const hashesPerGuess = (scheme: Scheme, rounds: number) => (scheme === 'plain' ? 0 : scheme === 'slow' ? rounds : 1);

/** A hash cut down for showing: the first 12 hex digits. */
export const shortHex = (hex: string) => (hex.length > 12 ? `${hex.slice(0, 12)}…` : hex);

const list = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** Checks the editable password. Returns a message for the visitor, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length === 0) return 'Type a password for farah: 1 to 24 characters.';
  if ([...password].length > MAX_PASSWORD) return `That password is too long for this table. Use at most ${MAX_PASSWORD} characters.`;
  return null;
}

/**
 * Runs the dictionary attack on the leaked table.
 *
 * Whether a guess matches is decided by comparing the guess with the real
 * password, which is the same as comparing their hashes (the tests check every
 * step against the real hashes). That keeps a run quick even with a slow hash;
 * the page asks storedValue for the one hash it is showing.
 */
export function runAttack(scheme: Scheme, editablePassword: string, rounds = 1000): StorageTrace | { error: string } {
  const problem = passwordProblem(editablePassword);
  if (problem) return { error: problem };
  if (!ROUND_CHOICES.includes(rounds)) return { error: `Pick ${list(ROUND_CHOICES.map(String))} rounds.` };

  const users = USERS.map((user, i) => (i === EDITABLE ? { ...user, password: editablePassword } : user));
  const hasSalt = scheme === 'salted' || scheme === 'slow';
  const rows: Row[] = users.map((user) => ({
    name: user.name,
    salt: hasSalt ? user.salt : '',
    stored: storedValue(scheme, user.password, user.salt, rounds),
  }));

  const steps: AttackStep[] = [];
  const cracked: (string | null)[] = users.map(() => null);
  const gaveUp = users.map(() => false);
  const cost = hashesPerGuess(scheme, rounds);
  let guesses = 0;
  let hashes = 0;
  const push = (step: Pick<AttackStep, 'note' | 'line' | 'word' | 'wordIndex' | 'rows' | 'hits'>) =>
    steps.push({ ...step, cracked: [...cracked], gaveUp: [...gaveUp], guesses, hashes });
  const crackedCount = () => cracked.filter((password) => password !== null).length;

  if (scheme === 'plain') {
    // Nothing to attack: the passwords are simply there to be read.
    users.forEach((user, row) => {
      cracked[row] = user.password;
      push({
        note: `Row ${row + 1}: the table says ${user.name}'s password is "${user.password}". No guessing and no hashing is needed.`,
        line: -1,
        word: null,
        wordIndex: -1,
        rows: [row],
        hits: [row],
      });
    });
  } else if (scheme === 'hash') {
    // No salt: one hash of a word can be compared with every row at once.
    for (let w = 0; w < WORDS.length; w++) {
      const open = users.map((_, row) => row).filter((row) => cracked[row] === null);
      if (open.length === 0) break;
      const word = WORDS[w];
      guesses += 1;
      hashes += cost;
      const hits = open.filter((row) => users[row].password === word);
      for (const row of hits) cracked[row] = word;
      const digest = shortHex(storedValue(scheme, word, '', rounds));
      const last = w === WORDS.length - 1;
      if (last) open.forEach((row) => (gaveUp[row] = cracked[row] === null));
      const names = list(hits.map((row) => users[row].name));
      push({
        note:
          hits.length > 1
            ? `Hash "${word}" once: ${digest}. ${names} all store this value, so one hash gives ${hits.length} passwords.`
            : hits.length === 1
              ? `Hash "${word}" once: ${digest}. It equals the value stored for ${names}, so the password is "${word}".`
              : `Hash "${word}" once: ${digest}. No row holds this value.${last ? ' That was the last word.' : ''}`,
        line: hits.length > 0 ? 3 : 2,
        word,
        wordIndex: w,
        rows: open,
        hits,
      });
    }
  } else {
    // Salted: a word has to be hashed again with each user's own salt.
    const per = scheme === 'slow' ? `${rounds.toLocaleString('en-GB')} rounds of hashing` : 'one hash';
    users.forEach((user, row) => {
      for (let w = 0; w < WORDS.length && cracked[row] === null; w++) {
        const word = WORDS[w];
        guesses += 1;
        hashes += cost;
        const hit = user.password === word;
        if (hit) cracked[row] = word;
        const last = w === WORDS.length - 1;
        if (last && !hit) gaveUp[row] = true;
        const digest = shortHex(storedValue(scheme, word, user.salt, rounds));
        const start = `${user.name}, salt ${user.salt}: ${per} on the salt and "${word}" gives ${digest}.`;
        push({
          note: hit
            ? `${start} It equals the stored value, so ${user.name}'s password is "${word}".`
            : last
              ? `${start} No match, and that was the last word: ${user.name}'s password is not in the list and stays unknown.`
              : `${start} It is not the stored value.`,
          line: hit ? 8 : 7,
          word,
          wordIndex: w,
          rows: [row],
          hits: hit ? [row] : [],
        });
      }
    });
  }

  const found = crackedCount();
  const total = users.length;
  const work =
    scheme === 'plain'
      ? 'without a single hash'
      : `with ${guesses} ${guesses === 1 ? 'guess' : 'guesses'} and ${hashes.toLocaleString('en-GB')} hash computations`;
  push({
    note: `The attack is over: ${found} of ${total} passwords are known, ${work}.${
      found < total ? ' The rest were not in the word list.' : ''
    }`,
    line: -1,
    word: null,
    wordIndex: -1,
    rows: [],
    hits: [],
  });

  return { scheme, rounds, rows, words: WORDS, steps };
}

/* ---------- The same attack at real scale ---------- */

/** The made-up but realistic sizes used for the "at real scale" picture. */
export const SCALE = {
  users: 1_000_000,
  words: 100_000_000,
  /** SHA-256 hashes per second on a rack of graphics cards. */
  hashesPerSecond: 10_000_000_000,
  /** The PBKDF2-HMAC-SHA-256 work factor OWASP recommends. */
  slowRounds: 600_000,
};

/** The hashes needed to try the whole word list against every user, and how long that takes. */
export function scaleCost(scheme: Scheme): { hashes: number; seconds: number } {
  const perUser = scheme === 'salted' || scheme === 'slow' ? SCALE.users : 1;
  const hashes = scheme === 'plain' ? 0 : SCALE.words * perUser * hashesPerGuess(scheme, SCALE.slowRounds);
  return { hashes, seconds: hashes / SCALE.hashesPerSecond };
}
