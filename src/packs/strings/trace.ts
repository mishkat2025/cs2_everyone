// Wraps the strings pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own `run` function stays the only place where its steps are made. The picture of a step is the step
// itself (the colours, pointers, tables and counts it holds), which is all the page reads to draw it. The
// sentences come from the steps' own notes, and the counters are the running counts the steps already hold.
//
// The kind of each step (its event) is read from the pseudocode line the step belongs to. For a letter
// comparison, the two positions compared are read off the step's own colours: the one box marked "match" or
// "mismatch" in each row.

import type { Trace, TraceStep } from '../../engine/trace';
import type { HorspoolStep, HorspoolTrace } from './horspool';
import type { KmpStep, KmpTrace } from './kmp';
import type { NaiveTrace } from './naive';
import type { PalStep, PalTrace } from './palindrome';
import type { RkStep, RkTrace } from './rabinKarp';
import type { RleStep, RleTrace } from './rle';
import { plural, type SearchStep, type Tones } from './search';

/** What happened in one step of a search. `at` and `against` are the two positions compared, when letters were. */
export type SearchEvent = { type: string; shift: number; at?: number; against?: number; equal?: boolean };

/** The one position of a row coloured as just compared, if there is one. */
function comparedIn(tones: Tones): { position: number; equal: boolean } | undefined {
  const hits = Object.entries(tones).filter(([, tone]) => tone === 'match' || tone === 'mismatch');
  if (hits.length !== 1) return undefined;
  return { position: Number(hits[0][0]), equal: hits[0][1] === 'match' };
}

/** The event of a search step: its kind from the line, and for a comparison the two positions from the colours. */
function searchEvent(step: SearchStep, kinds: Record<number, string>): SearchEvent {
  const type = kinds[step.line] ?? 'step';
  if (type !== 'compare') return { type, shift: step.shift };
  const top = comparedIn(step.text);
  const bottom = comparedIn(step.pattern);
  return { type, shift: step.shift, at: top?.position, against: bottom?.position, equal: top?.equal };
}

/** Wraps a list of steps: one sentence per step from its note. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S, i: number) => E,
  counters: (step: S, i: number) => Record<string, number>,
  phase?: (step: S) => string,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => ({
    index: i + 1,
    event: event(step, i),
    change: step,
    counters: counters(step, i),
    explain: { what: step.note },
    a11y: `Step ${i + 1} of ${total}: ${step.note}`,
    ...(phase ? { phase: phase(step) } : {}),
  }));
}

/** Running count of the steps so far for which `test` holds. */
function tally<S>(steps: S[], test: (step: S, i: number) => boolean): number[] {
  let count = 0;
  return steps.map((step, i) => (test(step, i) ? ++count : count));
}

/** "at position 4", "at positions 0, 2 and 4". */
function positions(found: number[]): string {
  if (found.length === 1) return `at position ${found[0]}`;
  return `at positions ${found.slice(0, -1).join(', ')} and ${found[found.length - 1]}`;
}

/** The answer of a search in one sentence. */
function searchAnswer(text: string, pattern: string, found: number[]): string {
  return found.length === 0
    ? `The pattern ${pattern} does not appear in ${text}.`
    : `The pattern ${pattern} appears ${found.length === 1 ? 'once' : `${found.length} times`} in ${text}, ${positions(found)}.`;
}

const emptySearch = (): SearchStep => ({ note: '', line: -1, shift: 0, text: {}, pattern: {}, tags: {}, patternTags: {}, found: [], comparisons: 0 });

// ---------------------------------------------------------------- Naive search

export type NaiveSearchTrace = Trace<{ text: string; pattern: string }, SearchStep, SearchEvent>;

const naiveKinds: Record<number, string> = { 0: 'place', 2: 'compare', 5: 'match', 6: 'done' };

export function naiveTrace(run: NaiveTrace): NaiveSearchTrace {
  const tried = tally(run.steps, (step) => step.line === 0);
  const steps = wrap(
    run.steps,
    (step) => searchEvent(step, naiveKinds),
    (step, i) => ({ comparisons: step.comparisons, positionsTried: tried[i], matches: step.found.length }),
  );
  return {
    id: 'naive-string-search',
    version: 1,
    input: { text: run.text, pattern: run.pattern },
    initial: emptySearch(),
    steps,
    result: {
      summary: `${searchAnswer(run.text, run.pattern, run.found)} The search made ${plural(run.comparisons, 'letter comparison')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Knuth-Morris-Pratt

export type KmpSearchTrace = Trace<{ text: string; pattern: string }, KmpStep, SearchEvent>;

const kmpKinds: Record<number, string> = {
  0: 'table-start',
  2: 'compare',
  3: 'fall-back',
  4: 'compare',
  5: 'fill',
  6: 'search-start',
  8: 'compare',
  9: 'fall-back',
  10: 'compare',
  12: 'match',
  13: 'continue',
  14: 'done',
};

export function kmpTrace(run: KmpTrace): KmpSearchTrace {
  const steps = wrap(
    run.steps,
    (step) => searchEvent(step, kmpKinds),
    (step) => ({ tableComparisons: step.buildComparisons, searchComparisons: step.comparisons, matches: step.found.length }),
    (step) => step.phase,
  );
  return {
    id: 'kmp',
    version: 1,
    input: { text: run.text, pattern: run.pattern },
    initial: { ...emptySearch(), phase: 'build', table: new Array<number | null>(run.pattern.length).fill(null), tableTones: {}, prefix: 0, buildComparisons: 0 },
    steps,
    result: {
      summary:
        `The failure table of ${run.pattern} is ${run.table.join(', ')}. ${searchAnswer(run.text, run.pattern, run.found)} ` +
        `The search made ${plural(run.comparisons, 'comparison')} and the table ${run.buildComparisons} more.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Rabin-Karp

export type RabinKarpTrace = Trace<{ text: string; pattern: string; base: number; modulus: number }, RkStep, SearchEvent>;

const rkKinds: Record<number, string> = {
  0: 'power',
  1: 'first-hashes',
  3: 'hash-compare',
  4: 'compare',
  5: 'match',
  6: 'false-alarm',
  8: 'roll',
  9: 'done',
};

export function rabinKarpTrace(run: RkTrace): RabinKarpTrace {
  const steps = wrap(
    run.steps,
    (step) => searchEvent(step, rkKinds),
    (step) => ({
      hashComparisons: step.hashChecks,
      letterComparisons: step.comparisons,
      falseAlarms: step.falseAlarms.length,
      matches: step.found.length,
    }),
  );
  const alarms = run.falseAlarms.length;
  return {
    id: 'rabin-karp',
    version: 1,
    input: { text: run.text, pattern: run.pattern, base: run.base, modulus: run.modulus },
    initial: { ...emptySearch(), t: null, p: null, working: [], falseAlarms: [], hashChecks: 0 },
    steps,
    result: {
      summary:
        `With b = ${run.base} and q = ${run.modulus} the pattern's hash is ${run.patternHash}. ${searchAnswer(run.text, run.pattern, run.found)} ` +
        `The search made ${plural(run.hashChecks, 'hash comparison')} and ${plural(run.comparisons, 'letter comparison')}, ` +
        (alarms === 0 ? 'with no false alarms.' : `and the letter check rejected ${plural(alarms, 'false alarm')} ${positions(run.falseAlarms)}.`),
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Boyer-Moore-Horspool

export type HorspoolSearchTrace = Trace<{ text: string; pattern: string }, HorspoolStep, SearchEvent>;

const horspoolKinds: Record<number, string> = {
  0: 'table-start',
  2: 'table-entry',
  3: 'search-start',
  6: 'compare',
  8: 'match',
  9: 'shift',
  10: 'done',
};

export function horspoolTrace(run: HorspoolTrace): HorspoolSearchTrace {
  const steps = wrap(
    run.steps,
    (step) => searchEvent(step, horspoolKinds),
    (step) => ({ comparisons: step.comparisons, positionsTried: step.tries, matches: step.found.length }),
    (step) => step.phase,
  );
  const m = run.pattern.length;
  const table = run.keys.map((key) => `${key} ${run.shifts[key]}`).concat(`${run.keys.length === 0 ? 'every letter' : 'any other letter'} ${m}`).join(', ');
  return {
    id: 'boyer-moore-horspool',
    version: 1,
    input: { text: run.text, pattern: run.pattern },
    initial: { ...emptySearch(), phase: 'build', shifts: {}, tries: 0 },
    steps,
    result: {
      summary:
        `The shift table of ${run.pattern} is ${table}. ${searchAnswer(run.text, run.pattern, run.found)} ` +
        `The pattern was tried at ${plural(run.tries, 'position')} out of ${run.text.length - m + 1}, with ${plural(run.comparisons, 'letter comparison')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Longest palindrome

export type PalEvent = { type: string; lo?: number; hi?: number; equal?: boolean };
export type PalindromeTrace = Trace<{ text: string }, PalStep, PalEvent>;

const palKinds: Record<number, string> = { 0: 'start', 3: 'compare', 6: 'new-best', 7: 'done' };

export function palindromeTrace(run: PalTrace): PalindromeTrace {
  // A centre counts as tried from its first step on. Each centre has its own place and width.
  let before: PalStep['centre'];
  const centres = tally(run.steps, (step) => {
    if (!step.centre) return false;
    const fresh = !before || before.from !== step.centre.from || before.length !== step.centre.length;
    before = step.centre;
    return fresh;
  });
  const steps = wrap(
    run.steps,
    (step): PalEvent => {
      const type = palKinds[step.line] ?? 'step';
      if (type !== 'compare') return { type };
      const ends = Object.entries(step.tones).filter(([, tone]) => tone === 'match' || tone === 'mismatch');
      const lo = Number(ends[0][0]);
      const hi = Number(ends[ends.length - 1][0]);
      return { type, lo, hi, equal: ends[0][1] === 'match' };
    },
    (step, i) => ({ comparisons: step.comparisons, centresTried: centres[i], bestLength: step.best.length }),
  );
  const best = run.text.slice(run.start, run.start + run.length);
  return {
    id: 'longest-palindrome',
    version: 1,
    input: { text: run.text },
    initial: { note: '', line: -1, tones: {}, tags: {}, best: { start: 0, length: 0 }, comparisons: 0 },
    steps,
    result: {
      summary:
        `The longest palindrome in ${run.text} is ${best}, ${plural(run.length, 'letter')} long, starting at position ${run.start}. ` +
        `Trying all ${2 * run.text.length - 1} centres took ${plural(run.comparisons, 'comparison')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Run-length encoding

export type RleEvent = { type: string };
export type RunLengthTrace = Trace<{ mode: RleTrace['mode']; input: string }, RleStep, RleEvent>;

const rleKinds: Record<number, string> = {
  1: 'start',
  3: 'run-start',
  4: 'run-end',
  5: 'run-grows',
  6: 'write',
  8: 'done',
  10: 'start',
  14: 'digit',
  15: 'write',
  17: 'done',
};

export function rleTrace(run: RleTrace): RunLengthTrace {
  const encoding = run.mode === 'encode';
  const steps = wrap(
    run.steps,
    (step): RleEvent => ({ type: rleKinds[step.line] ?? 'step' }),
    (step): Record<string, number> => {
      const done = step.bands.filter((band) => band.done).length;
      return encoding ? { runs: done, codeLength: step.output.length } : { pieces: done, lettersWritten: step.output.length };
    },
    () => run.mode,
  );
  return {
    id: 'run-length-encoding',
    version: 1,
    input: { mode: run.mode, input: run.input },
    initial: { note: '', line: -1, input: {}, tags: {}, bands: [], output: '', outputTones: {} },
    steps,
    result: {
      summary: encoding
        ? `${run.input} encodes as ${run.output}: ${plural(run.input.length, 'letter')} became ${plural(run.output.length, 'character')} in ${plural(run.runs, 'run')}.`
        : `${run.input} decodes to ${run.output}: ${plural(run.input.length, 'character')} of code in ${plural(run.runs, 'piece')} gave back ${plural(run.output.length, 'letter')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
