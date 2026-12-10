// The birthday attack on a hash cut down to n bits: hash one new message
// after another and keep every result, until two different messages give the
// same value. With 2^n possible values a match turns up after about
// 1.18 x 2^(n/2) tries, far sooner than the 2^n it takes to match one given
// value. No React here.
//
// The messages come from xorshift32, a tiny generator that gives the same
// sequence for the same seed, so a run can be repeated exactly. Its outputs
// never repeat within four billion steps, so the messages are all different.

import { sha256, toHex, utf8 } from '../../lib/hash';

export const MIN_BITS = 8;
export const MAX_BITS = 24;
export const MAX_SEED = 999_999;

export const birthdayPseudocode = [
  'seen = an empty table from hash to message',
  'repeat:',
  '    m = a new message, different from every one before',
  '    h = the first n bits of SHA-256(m)',
  '    if h is already in seen: return seen[h] and m',
  '    seen[h] = m',
];

/** One step of xorshift32: a repeatable stream of 32-bit numbers. */
export function nextState(x: number): number {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

/** The first n bits of SHA-256 of a message, as a number. */
export function shortHash(message: string, bits: number): number {
  const digest = sha256(utf8(message));
  const first = ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
  return first >>> (32 - bits);
}

/** An n-bit value in hex, padded to the same width for every value. */
export const valueHex = (value: number, bits: number) => value.toString(16).padStart(Math.ceil(bits / 4), '0');

/** The chance that k tries at random among n values give at least one match: 1 - (1 - 1/N)(1 - 2/N)...(1 - (k-1)/N). */
export function collisionChance(tries: number, space: number): number {
  let logNone = 0;
  for (let i = 1; i < tries; i++) {
    if (i >= space) return 1;
    logNone += Math.log1p(-i / space);
  }
  return 1 - Math.exp(logNone);
}

/** The smallest number of tries that gives a match at least half the time. */
export function halfwayTries(space: number): number {
  let logNone = 0;
  for (let k = 1; ; k++) {
    // After k tries, logNone covers the factors for i = 1 .. k-1.
    if (1 - Math.exp(logNone) >= 0.5) return k;
    logNone += Math.log1p(-k / space);
  }
}

export interface Try {
  message: string;
  value: number;
}

export type BirthdayStepKind = 'start' | 'try' | 'batch' | 'found' | 'check';

export interface BirthdayStep {
  kind: BirthdayStepKind;
  line: number;
  note: string;
  /** How many tries have been made once this step is done. */
  tries: number;
  /** The first try made in this step (0-based); tries from here to `tries` are new. */
  from: number;
}

export interface BirthdayRun {
  bits: number;
  seed: number;
  space: number;
  tries: Try[];
  /** The two tries with the same value: the earlier one and the last one. */
  first: number;
  second: number;
  /** Full SHA-256 of the two colliding messages. */
  fullFirst: string;
  fullSecond: string;
  halfway: number;
  steps: BirthdayStep[];
}

/** The tries shown one by one before the rest are grouped into batches. */
const SINGLES = 6;
/** About how many batch steps a run has, whatever its length. */
const BATCH_STEPS = 32;

const percent = (p: number) => (p < 0.01 ? 'under 1%' : p > 0.99 ? 'over 99%' : `about ${Math.round(p * 100)}%`);

/** Hunts for a collision and writes down the steps. Bad input comes back as an error message. */
export function runBirthday(bits: number, seed: number): { run: BirthdayRun; error?: undefined } | { run?: undefined; error: string } {
  if (!Number.isInteger(bits) || bits < MIN_BITS || bits > MAX_BITS) {
    return { error: `Choose a hash size from ${MIN_BITS} to ${MAX_BITS} bits, as a whole number.` };
  }
  if (!Number.isInteger(seed) || seed < 1 || seed > MAX_SEED) {
    return { error: `Choose a seed from 1 to ${MAX_SEED}, as a whole number. The same seed always gives the same run.` };
  }

  const space = 2 ** bits;
  const seen = new Map<number, number>();
  const tries: Try[] = [];
  let x = seed;
  let first = -1;
  // At most space + 1 tries: by then two must share a value, so the loop always ends.
  while (first < 0) {
    x = nextState(x);
    const message = `m-${x.toString(16).padStart(8, '0')}`;
    const value = shortHash(message, bits);
    tries.push({ message, value });
    const earlier = seen.get(value);
    if (earlier !== undefined) first = earlier;
    else seen.set(value, tries.length - 1);
  }
  const second = tries.length - 1;
  const total = tries.length;
  const halfway = halfwayTries(space);
  const hex = (value: number) => valueHex(value, bits);

  const steps: BirthdayStep[] = [];
  steps.push({
    kind: 'start',
    line: 0,
    tries: 0,
    from: 0,
    note: `The hash is cut down to its first ${bits} bits, so there are 2^${bits} = ${space.toLocaleString('en-GB')} possible values. The table of values seen so far starts empty.`,
  });

  const singles = Math.min(SINGLES, total - 1);
  for (let i = 0; i < singles; i++) {
    const t = tries[i];
    steps.push({
      kind: 'try',
      line: 3,
      tries: i + 1,
      from: i,
      note:
        i === 0
          ? `Try 1: the message "${t.message}" hashes to ${hex(t.value)}. The table is empty, so it cannot match. It is stored.`
          : i === 1
            ? `Try 2: "${t.message}" hashes to ${hex(t.value)}. That is not the one value in the table, so it is stored too.`
            : `Try ${i + 1}: "${t.message}" hashes to ${hex(t.value)}. None of the ${i} values in the table is the same, so it is stored too.`,
    });
  }

  // The tries between the singles and the collision, in batches of equal size.
  const rest = total - 1 - singles;
  const size = Math.max(1, Math.ceil(rest / BATCH_STEPS));
  for (let from = singles; from < total - 1; from += size) {
    const to = Math.min(from + size, total - 1);
    const count = to - from;
    steps.push({
      kind: 'batch',
      line: 1,
      tries: to,
      from,
      note:
        (count === 1
          ? `Try ${to}: "${tries[from].message}" hashes to ${hex(tries[from].value)}. Still no match.`
          : `Tries ${from + 1} to ${to}: ${count} more messages hashed. Still no two values the same.`) +
        ` Up to now the chance of a match was ${percent(collisionChance(to, space))}.`,
    });
  }

  const a = tries[first];
  const b = tries[second];
  steps.push({
    kind: 'found',
    line: 4,
    tries: total,
    from: total - 1,
    note: `Try ${total}: "${b.message}" hashes to ${hex(b.value)}, which is already in the table from try ${first + 1}, "${a.message}". A collision after ${total} tries. Half of all runs of ${bits} bits find one within ${halfway} tries.`,
  });

  const fullFirst = toHex(sha256(utf8(a.message)));
  const fullSecond = toHex(sha256(utf8(b.message)));
  steps.push({
    kind: 'check',
    line: 4,
    tries: total,
    from: total,
    note: `The two full SHA-256 hashes agree in their first ${bits} bits but not in the rest. For the cut-down ${bits}-bit hash these two different messages are a collision.`,
  });

  return { run: { bits, seed, space, tries, first, second, fullFirst, fullSecond, halfway, steps } };
}
