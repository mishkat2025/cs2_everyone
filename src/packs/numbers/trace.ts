// Wraps the numbers pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own `run` function stays the only place where its steps are made. The picture of a step is the step
// itself, which is all the page reads to draw it. The counters are the running totals the steps already hold,
// or a count of the steps' own events in order. The sentences come from the steps' own notes; the few notes
// that point at the drawing ("on the wheel", "the ladder") are said in words for the text version.

import type { Trace, TraceStep } from '../../engine/trace';
import type { BaseFrom, BaseStep, BaseTrace } from './bases';
import type { BisectStep, BisectTrace, Phase } from './bisection';
import type { EuclidMode, EuclidStep, EuclidTrace } from './euclid';
import type { PowerOp, PowerStep, PowerTrace } from './fastPower';
import { fmt, operand, signed } from './parse';
import type { SieveStep, SieveTrace } from './sieve';
import type { TwosOp, TwosStep, TwosTrace, Width } from './twos';

/** Notes that point at the drawing, said in words for the text version. */
const IN_WORDS: [RegExp, string][] = [
  [/Read the remainders from the bottom of the ladder up:/g, 'Read the remainders from the last division back to the first:'],
  [/ wrapped round the wheel/g, ' wrapped round'],
];
const inWords = (note: string) => IN_WORDS.reduce((text, [pattern, words]) => text.replace(pattern, words), note);

/** One trace step per page step: the step is the picture, and its note is the sentence. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S, i: number) => E,
  counters: (step: S, i: number) => Record<string, number>,
  say: (note: string) => string = inWords,
): TraceStep<S, E>[] {
  return steps.map((step, i) => {
    const said = say(step.note);
    return { index: i + 1, event: event(step, i), change: step, counters: counters(step, i), explain: { what: said }, a11y: said };
  });
}

/** Running count of the steps so far for which `hit` is true. */
function tally<S>(steps: S[], hit: (step: S) => boolean): number[] {
  let count = 0;
  return steps.map((step) => (hit(step) ? ++count : count));
}

const plural = (count: number | bigint, one: string, many = `${one}s`) => `${fmt(count)} ${count === 1 || count === 1n ? one : many}`;

// ---------------------------------------------------------------- Sieve of Eratosthenes

export type SieveEvent = { type: 'start' | 'skip' | 'prime' | 'cross' | 'again' | 'cross-all' | 'stop' | 'rest'; p: number; hit: number; crossed: number[] };
export type SieveTraceShape = Trace<{ n: number; grouped: boolean }, SieveStep, SieveEvent>;

/** What a sieve step did, read off its pseudocode line and its own fields. */
function sieveEvent(step: SieveStep, i: number, last: number): SieveEvent {
  const base = { p: step.p, hit: step.hit, crossed: step.crossedNow };
  if (i === 0) return { type: 'start', ...base };
  if (i === last) return { type: 'rest', ...base };
  if (step.line === 3) return { type: 'skip', ...base };
  if (step.line === 4) return { type: 'prime', ...base };
  if (step.line === 2) return { type: 'stop', ...base };
  if (step.hit === 0) return { type: 'cross-all', ...base };
  return { type: step.repeat ? 'again' : 'cross', ...base };
}

export function sieveTrace(run: SieveTrace, grouped: boolean): SieveTraceShape {
  const last = run.steps.length - 1;
  const steps = wrap(
    run.steps,
    (step, i) => sieveEvent(step, i, last),
    (step) => ({ primesFound: step.primesFound, crossedOff: step.crossedCount, moves: step.moves }),
  );
  const final = run.steps[last];
  return {
    id: 'sieve-of-eratosthenes',
    version: 1,
    input: { n: run.n, grouped },
    initial: { note: '', line: -1, cells: Array.from({ length: run.n + 1 }, (_, k) => (k < 2 ? 'none' : 'open')), p: 0, hit: 0, repeat: false, crossedNow: [], primesFound: 0, crossedCount: 0, moves: 0 },
    steps,
    result: {
      summary: `There are ${plural(run.primes.length, 'prime')} up to ${run.n}: ${run.primes.join(', ')}. The sieve crossed off ${plural(final.crossedCount, 'number')} with ${plural(final.moves, 'crossing-off move')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Euclid's algorithm

export type EuclidEvent = { type: 'start' | 'swap' | 'square' | 'squares' | 'divide' | 'row-r' | 'row-s' | 'row-t' | 'answer'; division: number };
export type EuclidTraceShape = Trace<{ a: number; b: number; mode: EuclidMode }, EuclidStep, EuclidEvent>;

function euclidEvent(step: EuclidStep, run: EuclidTrace): EuclidEvent['type'] {
  if (step.done) return 'answer';
  if (step.division < 0) return 'start';
  const squareLine = run.mode === 'gcd' ? 2 : 3;
  if (step.line === squareLine) {
    if (run.divisions[step.division].q === 0) return 'swap';
    return step.squaresShown - step.freshFrom > 1 ? 'squares' : 'square';
  }
  if (run.mode === 'gcd') return 'divide';
  return step.line === 4 ? 'row-r' : step.line === 5 ? 'row-s' : 'row-t';
}

export function euclidTrace(run: EuclidTrace): EuclidTraceShape {
  // The table starts with two rows in the extended mode; every division adds one, as the page counts them.
  const startRows = run.mode === 'gcd' ? 0 : 2;
  const steps = wrap(
    run.steps,
    (step) => ({ type: euclidEvent(step, run), division: step.division }),
    (step) => ({ divisions: step.rows - startRows, squaresCut: step.squaresShown }),
  );
  const { a, b, gcd: g, x, y } = run;
  const divisions = plural(run.divisions.length, 'division');
  return {
    id: 'euclid-gcd',
    version: 1,
    input: { a, b, mode: run.mode },
    initial: { note: '', line: -1, squaresShown: 0, freshFrom: 0, rest: { x: 0, y: 0, w: a, h: b }, rows: startRows, filled: 3, division: -1, done: false },
    steps,
    result: {
      summary:
        run.mode === 'gcd'
          ? `gcd(${a}, ${b}) = ${g}, found with ${divisions}.`
          : `gcd(${a}, ${b}) = ${g}, with x = ${signed(x)} and y = ${signed(y)}: ${a} × ${operand(x)} + ${b} × ${operand(y)} = ${g}. It took ${divisions}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Fast exponentiation

export type PowerEvent = { type: PowerOp; bit: number };
export type PowerTraceShape = Trace<{ base: bigint; exponent: bigint; modulus: bigint }, PowerStep, PowerEvent>;

export function powerTrace(run: PowerTrace): PowerTraceShape {
  const squarings = tally(run.steps, (step) => step.op === 'square');
  const multiplies = tally(run.steps, (step) => step.op === 'multiply');
  const steps = wrap(
    run.steps,
    (step) => ({ type: step.op, bit: step.bit }),
    (step, i) => ({ squarings: squarings[i], multiplies: multiplies[i], multiplications: step.mults }),
  );
  const { base, exponent, modulus, result } = run;
  const s = squarings.at(-1)!;
  const m = multiplies.at(-1)!;
  return {
    id: 'fast-exponentiation',
    version: 1,
    input: { base, exponent, modulus },
    initial: { note: '', line: -1, op: 'start', bit: -1, result: 1n, reached: 0n, mults: 0 },
    steps,
    result: {
      summary: `${base}^${fmt(exponent)} mod ${fmt(modulus)} = ${fmt(result)}. The exponent has ${plural(run.bits.length, 'bit')} (${run.bits}), so that took ${plural(s, 'squaring')} and ${plural(m, 'multiply', 'multiplies')} by the base: ${plural(s + m, 'multiplication')} in all, against ${fmt(run.naiveCount)} one at a time.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Binary and hexadecimal

export type BasesEvent = { type: 'start' | 'divide' | 'read' | 'place' | 'group' | 'done'; bit: number; group: number };
export type BasesTraceShape = Trace<{ from: BaseFrom; value: number }, BaseStep, BasesEvent>;

function basesEvent(step: BaseStep, i: number): BasesEvent['type'] {
  if (step.done) return 'done';
  if (i === 0) return 'start';
  if (step.line === 3) return 'divide';
  if (step.line === 5) return 'read';
  if (step.line === 9) return 'place';
  if (step.line === 7) return 'start';
  // The rest are about one group of four: a hex digit made from its bits, or (from hex) bits from a hex digit.
  return 'group';
}

export function basesTrace(run: BaseTrace): BasesTraceShape {
  const known = <T>(list: (T | null)[]) => list.filter((item) => item !== null).length;
  const steps = wrap(
    run.steps,
    (step, i) => ({ type: basesEvent(step, i), bit: step.focusBit, group: step.focusGroup }),
    (step) => ({ divisions: step.divisions, placeValuesAdded: step.places, bitsKnown: known(step.bits), hexDigitsKnown: known(step.hex) }),
  );
  const groups = run.width / 4;
  return {
    id: 'number-bases',
    version: 1,
    input: { from: run.from, value: run.value },
    initial: { note: '', line: -1, bits: new Array(run.width).fill(null), hex: new Array(groups).fill(null), divisions: 0, places: 0, focusBit: -1, focusGroup: -1, decimal: null, done: false },
    steps,
    result: {
      summary: `${fmt(run.value)} in decimal is ${run.binary} in binary and ${run.hex} in hexadecimal.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Two's complement

export type TwosEvent = { type: 'start' | 'write' | 'flip-b' | 'add-bit' | 'overflow-check' | 'answer'; bit: number };
export type TwosTraceShape = Trace<{ a: number; b: number; op: TwosOp; width: Width }, TwosStep, TwosEvent>;

function twosEvent(step: TwosStep, i: number): TwosEvent['type'] {
  if (step.done) return 'answer';
  if (i === 0) return 'start';
  if (step.focus >= 0) return 'add-bit';
  if (step.line === 9) return 'overflow-check';
  if (step.line === 12) return 'flip-b';
  return 'write';
}

export function twosTrace(run: TwosTrace): TwosTraceShape {
  const known = <T>(list: (T | null)[]) => list.filter((item) => item !== null).length;
  const { a, b, op, width, result, exact, overflow } = run;
  // The page's last note says the sum went past the edge of the wheel between the largest and the smallest
  // number. In words that edge has a direction: a true answer above the range wraps round to the smallest
  // number, and one below the range wraps round to the largest.
  const wheelEdge = /On the wheel, (.+) went past the edge between (\S+) and (\S+) and wrapped round\./g;
  const say = (note: string) =>
    inWords(
      note.replace(wheelEdge, (_, sum: string, largest: string, smallest: string) =>
        exact > 0 ? `${sum} went past ${largest}, the largest number that fits, and wrapped round to ${smallest}.` : `${sum} went below ${smallest}, the smallest number that fits, and wrapped round to ${largest}.`,
      ),
    );
  const steps = wrap(
    run.steps,
    (step, i) => ({ type: twosEvent(step, i), bit: step.focus }),
    (step) => ({ bitsAdded: known(step.sum) }),
    say,
  );
  const text = (bits: number[]) => [...bits].reverse().join('');
  const sum = `${signed(a)} ${op === 'add' ? '+' : '−'} ${b < 0 ? `(${signed(b)})` : b}`;
  return {
    id: 'twos-complement',
    version: 1,
    input: { a, b, op, width },
    initial: { note: '', line: -1, work: null, a: null, addend: null, carries: new Array(width + 1).fill(null), sum: new Array(width).fill(null), focus: -1, overflow: null, showA: false, showB: false, showResult: false, done: false },
    steps,
    result: {
      summary: `In ${width} bits, a = ${signed(a)} is ${text(run.aBits)} and b = ${signed(b)} is ${text(run.bBits)}. ${sum}: the stored answer ${text(run.sumBits)} stands for ${signed(result)}, ${overflow ? `not the true answer ${signed(exact)}: overflow.` : 'which is right: no overflow.'}`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Square roots by bisection

export type BisectEvent = { type: 'start' | 'low-up' | 'high-down' | 'decimals' | 'answer'; phase: Phase };
export type BisectTraceShape = Trace<{ n: number; places: number }, BisectStep, BisectEvent>;

export function bisectionTrace(run: BisectTrace): BisectTraceShape {
  const steps = wrap(
    run.steps,
    (step, i): BisectEvent => ({
      type: step.done ? 'answer' : step.probe ? (step.probe.fits ? 'low-up' : 'high-down') : i === 0 ? 'start' : 'decimals',
      phase: step.phase,
    }),
    (step) => ({ tries: step.probes }),
  );
  const tries = plural(run.probes.length, 'try', 'tries');
  return {
    id: 'binary-search-answer',
    version: 1,
    input: { n: run.n, places: run.places },
    initial: { note: '', line: -1, phase: 'whole', low: { num: 0n, k: 0 }, high: { num: BigInt(run.n) + 1n, k: 0 }, probe: null, probes: 0, done: false },
    steps,
    result: {
      summary:
        run.places === 0
          ? `The integer square root of ${fmt(run.n)} is ${fmt(run.root)}${run.perfect ? `, and ${fmt(run.root)}² = ${fmt(run.n)} exactly` : ''}. Found with ${tries}.`
          : run.perfect
            ? `√${fmt(run.n)} = ${fmt(run.root)} exactly, so to ${run.places} places it is ${run.answer}. Found with ${tries}.`
            : `√${fmt(run.n)} = ${run.answer}… to ${run.places} decimal place${run.places > 1 ? 's' : ''} (cut off, not rounded). Found with ${tries}: ${run.wholeProbes} for the whole part and ${run.probes.length - run.wholeProbes} for the decimals.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
