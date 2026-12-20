// Wraps the password pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own run function stays the only place where its steps are made. The picture of a step is the step
// itself, which is all the page reads to draw it. Every sentence is the step's own note, or is built from
// fields the step already holds.

import type { Trace, TraceStep } from '../../engine/trace';
import type { BruteStep, BruteTrace, Defences, Order, Reply } from './bruteForce';
import { hashText, pinText, type RainbowStep, type RainbowTrace } from './rainbow';
import { SCHEMES, type AttackStep, type Scheme, type StorageTrace } from './storage';
import { SPEEDS, formatBits, type StrengthStep, type StrengthTrace } from './strength';
import { formatDuration } from './units';

const n = (value: number) => value.toLocaleString('en-GB');

/** Wraps a list of steps: the note is the sentence, and `next` says in a few words what the following step does. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S) => E,
  counters: (step: S) => Record<string, number>,
  upNext: (following: S, step: S) => string,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const following = steps[i + 1];
    return {
      index: i + 1,
      event: event(step),
      change: step,
      counters: counters(step),
      explain: { what: step.note, next: following ? `Next, ${upNext(following, step)}.` : undefined },
      a11y: `Step ${i + 1} of ${total}: ${step.note}`,
    };
  });
}

// ---------------------------------------------------------------- Storing passwords

export type StorageEvent = { type: 'read' | 'guess' | 'end'; word: string | null; hits: number[] };
export type StorageTraceShape = Trace<{ scheme: Scheme; rounds: number }, AttackStep, StorageEvent>;

export function storageTrace(run: StorageTrace): StorageTraceShape {
  const crackedCount = (step: AttackStep) => step.cracked.filter((password) => password !== null).length;
  const steps = wrap(
    run.steps,
    (step): StorageEvent => ({ type: step.word !== null ? 'guess' : step.rows.length > 0 ? 'read' : 'end', word: step.word, hits: step.hits }),
    (step) => ({ guesses: step.guesses, hashes: step.hashes, cracked: crackedCount(step) }),
    (following) => {
      if (following.word === null) {
        return following.rows.length > 0 ? `row ${following.rows[0] + 1} of the table is read` : 'the attack ends and the results are counted';
      }
      const against = following.rows.length === 1 ? ` against ${run.rows[following.rows[0]].name}'s row` : '';
      return `the attacker tries the word "${following.word}"${against}`;
    },
  );
  const last = run.steps[run.steps.length - 1];
  const found = crackedCount(last);
  const names = run.rows.filter((_, i) => last.cracked[i] !== null).map((row) => row.name);
  const scheme = SCHEMES.find((entry) => entry.id === run.scheme)!;
  const work =
    run.scheme === 'plain' ? 'without a single hash' : `with ${n(last.guesses)} guesses and ${n(last.hashes)} hash computations`;
  return {
    id: 'password-storage',
    version: 1,
    input: { scheme: run.scheme, rounds: run.rounds },
    initial: {
      note: '',
      line: -1,
      word: null,
      wordIndex: -1,
      rows: [],
      hits: [],
      cracked: run.rows.map(() => null),
      gaveUp: run.rows.map(() => false),
      guesses: 0,
      hashes: 0,
    },
    steps,
    result: {
      summary: `With the table stored as ${scheme.name}, the attacker knows ${found} of ${run.rows.length} passwords ${work}${
        found > 0 ? `: those of ${names.join(', ')}` : ''
      }.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Rainbow tables

export type RainbowEvent = { type: RainbowStep['phase']; line: number; rebuilt?: 'found' | 'false' };
export type RainbowTraceShape = Trace<{ pin: number; salted: boolean }, RainbowStep, RainbowEvent>;

function rainbowNext(following: RainbowStep, step: RainbowStep): string {
  if (following.phase === 'build') {
    if (following.forgotten) return 'only the first and last PIN of each chain are kept';
    if (following.focus.length === 2) return `chain ${following.focus[0][0] + 1} is built from start to end`;
    const column = following.focus[0]?.[1] ?? 0;
    return column === 0 ? 'a chain starts' : column % 2 === 1 ? 'the PIN is hashed' : 'the hash is reduced to a PIN';
  }
  if (step.phase === 'build') return 'the thief steals a hash and looks it up';
  if (following.rebuilt) {
    // A hash in the first column needs no rebuilding: the start of the chain itself is hashed and checked.
    return following.rebuilt.upTo === 1
      ? `the start of chain ${following.rebuilt.chain + 1} is hashed and checked`
      : `chain ${following.rebuilt.chain + 1} is rebuilt from its start and checked`;
  }
  if (following.walks.length > step.walks.length) {
    const walk = following.walks[following.walks.length - 1];
    return `the thief supposes the hash sits in hash column ${walk.k + 1} and walks to the end of a chain`;
  }
  return 'the search ends';
}

export function rainbowTrace(run: RainbowTrace): RainbowTraceShape {
  const steps = wrap(
    run.steps,
    (step) => (step.rebuilt ? { type: step.phase, line: step.line, rebuilt: step.rebuilt.verdict } : { type: step.phase, line: step.line }),
    (step) => ({ buildHashes: step.buildHashes, lookupHashes: step.lookupHashes, falseAlarms: step.falseAlarms }),
    rainbowNext,
  );
  const last = run.steps[run.steps.length - 1];
  const target = hashText(run.target);
  const alarms = `${last.falseAlarms} false ${last.falseAlarms === 1 ? 'alarm' : 'alarms'}`;
  let summary: string;
  if (last.found === null) {
    summary = run.salted
      ? `No chain holds the stolen hash ${target}: the table holds hashes of bare PINs, and this one was salted.`
      : `No chain holds the stolen hash ${target}, after ${n(last.lookupHashes)} lookup hashes and ${alarms}.`;
  } else {
    const found = pinText(last.found);
    summary = run.salted
      ? `The lookup reaches ${found}, whose bare hash happens to be ${target}. That is chance: the site salted the PIN, so ${found} would not open the account.`
      : last.found === run.pin
        ? `The stolen hash ${target} belongs to the PIN ${found}, found with ${n(last.lookupHashes)} lookup hashes and ${alarms}.`
        : `The lookup reaches ${found}, which shares the three-byte hash ${target} with the PIN ${pinText(run.pin)}, so it opens the account just as well. Found with ${n(last.lookupHashes)} lookup hashes and ${alarms}.`;
  }
  return {
    id: 'rainbow-tables',
    version: 1,
    input: { pin: run.pin, salted: run.salted },
    initial: {
      note: '',
      line: -1,
      phase: 'build',
      shown: run.chains.map(() => 0),
      forgotten: false,
      focus: [],
      rebuilt: null,
      walks: [],
      buildHashes: 0,
      lookupHashes: 0,
      falseAlarms: 0,
      found: null,
    },
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Password strength

export type StrengthEvent = { type: 'length' | 'alphabet' | 'naive' | 'pattern' | 'best' | 'estimate' | 'time'; line: number };
export type StrengthTraceShape = Trace<{ length: number }, StrengthStep, StrengthEvent>;

const STRENGTH_TYPES: Record<number, StrengthEvent['type']> = { 1: 'length', 2: 'alphabet', 3: 'naive', 4: 'pattern', 5: 'best', 7: 'best', 8: 'best', 9: 'estimate', 10: 'time' };

function strengthNext(following: StrengthStep): string {
  switch (following.line) {
    case 2:
      return 'another set of characters is counted';
    case 3:
      return 'the naive count is worked out';
    case 4:
      return following.currentPattern === null ? 'the password is searched for patterns' : 'another pattern is costed';
    case 5:
      return 'the cheapest split starts from best[0]';
    case 7:
    case 8:
      return `character ${following.at} is costed`;
    case 9:
      return 'the estimate is read off';
    default: {
      const speed = SPEEDS[following.timesShown - 1];
      return `the time to try every possibility is worked out for ${speed ? speed.label.toLowerCase() : 'another guessing speed'}`;
    }
  }
}

export function strengthTrace(run: StrengthTrace): StrengthTraceShape {
  const filled = (step: StrengthStep) => step.best.filter((value) => value !== null).length;
  const steps = wrap(
    run.steps,
    (step) => ({ type: STRENGTH_TYPES[step.line] ?? 'pattern', line: step.line }),
    (step) => ({ patterns: step.patternsShown, bestFilled: filled(step), speedsShown: step.timesShown }),
    strengthNext,
  );
  const times = SPEEDS.map((speed, k) => `${formatDuration(run.seconds[k])} for ${speed.label.toLowerCase()}`).join(', ');
  return {
    id: 'password-strength',
    version: 1,
    input: { length: run.chars.length },
    initial: {
      note: '',
      line: -1,
      focus: [],
      classes: [],
      alphabet: 0,
      naive: null,
      patternsShown: 0,
      currentPattern: null,
      best: Array<number | null>(run.chars.length + 1).fill(null),
      at: null,
      segments: null,
      bits: null,
      timesShown: 0,
    },
    steps,
    result: {
      summary: `The estimate is ${formatBits(run.bits)} bits, against a naive ${formatBits(run.naive)} bits for ${run.chars.length} characters from an alphabet of ${run.alphabet}. Trying every possibility takes ${times}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Brute force and lockouts

export type BruteEvent = { type: 'guess' | 'end'; batch: number; reply: Reply | null };
export type BruteTraceShape = Trace<{ digits: number; order: Order; defences: Defences }, BruteStep, BruteEvent>;

export function bruteTrace(run: BruteTrace, order: Order, defences: Defences): BruteTraceShape {
  const lastIndex = run.steps.length - 1;
  const steps = wrap(
    run.steps,
    (step): BruteEvent => ({ type: step.batch === 0 ? 'end' : 'guess', batch: step.batch, reply: step.reply?.kind ?? null }),
    (step) => ({ guesses: step.tried, clockSeconds: step.clock, waitedSeconds: step.waited }),
    (following) =>
      following === run.steps[lastIndex]
        ? 'the attack is summed up'
        : `the attacker sends ${following.batch === 1 ? 'one more guess' : `${following.batch} more guesses`}`,
  );
  const last = run.steps[lastIndex];
  const waiting = last.waited > 0 ? `, ${formatDuration(last.waited)} of it spent waiting` : '';
  return {
    id: 'brute-force',
    version: 1,
    input: { digits: run.digits, order, defences },
    initial: { note: '', line: -1, tried: 0, batch: 0, clock: 0, waited: 0, reply: null, found: false, locked: false },
    steps,
    result: {
      summary: last.found
        ? `The PIN ${run.secret} is found after ${n(last.tried)} of ${n(run.space)} possible PINs in ${formatDuration(last.clock)}${waiting}.`
        : `The account locks after ${n(last.tried)} of ${n(run.space)} possible PINs, so the PIN is not found, and the real owner is locked out too.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
