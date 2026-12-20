// Wraps the authentication pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// each page's own run function stays the only place where its steps are made. The picture of a step is the
// step itself, which is all the page reads to draw it, and the picture before the first step is null, as the
// page draws nothing yet. Every sentence is the step's own note, or is built from fields the step holds.

import type { Trace, TraceStep } from '../../engine/trace';
import type { JwtPhase, JwtRun, JwtStep } from './jwt';
import type { Defences, ReplayStep, ReplayTrace as ReplayRun, ScenarioId } from './replay';
import type { TimingKind, TimingStep, TimingTrace as TimingRun } from './timing';
import type { TotpStage, TotpStep, TotpTrace as TotpRun } from './totp';

const number = (value: number) => value.toLocaleString('en-GB');
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** A note as a sentence to read out: "Step 3 of 10: ..." with a full stop if the note has none. */
const spoken = (i: number, total: number, note: string) => `Step ${i + 1} of ${total}: ${/[.!?)]$/.test(note) ? note : `${note}.`}`;

/** Wraps a list of steps: one sentence per step from its note, and a short "next" from the following step. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  upNext: (following: S, step: S) => string | undefined,
  event: (step: S) => E,
  counters: (step: S, i: number) => Record<string, number>,
  phase?: (step: S) => string,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const following = steps[i + 1];
    const next = following ? upNext(following, step) : undefined;
    return {
      index: i + 1,
      event: event(step),
      change: step,
      counters: counters(step, i),
      explain: { what: step.note, next: next ? `Next, ${next}.` : undefined },
      a11y: spoken(i, total, step.note),
      phase: phase?.(step),
    };
  });
}

/** Running count of the steps so far for which `test` holds. */
function tally<S>(steps: S[], test: (step: S) => boolean): number[] {
  let count = 0;
  return steps.map((step) => (test(step) ? ++count : count));
}

// ---------------------------------------------------------------- One-time codes (TOTP)

export type TotpEvent = { type: TotpStage };
export type TotpTrace = Trace<{ secret: string; time: number; digits: number; period: number }, TotpStep | null, TotpEvent>;

const totpNext: Record<TotpStage, string> = {
  key: 'the secret is turned into key bytes',
  counter: 'the clock is turned into a counter',
  message: 'the counter is written as 8 bytes',
  inner: 'HMAC takes the inner hash',
  mac: 'HMAC takes the outer hash',
  offset: 'the offset is read from the last byte',
  four: 'four bytes are cut out at the offset',
  number: 'the four bytes are read as one number',
  code: 'the number is cut to the code',
  check: 'the server works out the code too and compares',
};

export function totpTrace(run: TotpRun): TotpTrace {
  // HMAC-SHA1 runs SHA-1 twice: once for the inner hash and once for the outer one.
  const hashes = tally(run.steps, (step) => step.stage === 'inner' || step.stage === 'mac');
  const steps = wrap(
    run.steps,
    (following) => totpNext[following.stage],
    (step) => ({ type: step.stage }),
    (_, i) => ({ sha1Runs: hashes[i] }),
    (step) => step.stage,
  );
  return {
    id: 'totp',
    version: 1,
    input: { secret: run.secret, time: run.time, digits: run.digits, period: run.period },
    initial: null,
    steps,
    result: {
      summary: `At ${number(run.time)} seconds the counter is ${number(run.counter)} and the ${run.digits}-digit code is ${run.code}. It stays the same for ${plural(run.left, 'more second')}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- JSON Web Tokens

export type JwtEvent = { type: JwtPhase; failed: boolean };
export type JwtTrace = Trace<{ genuine: boolean; changed: JwtRun['changed'] }, JwtStep | null, JwtEvent>;

const ISSUING: JwtPhase[] = ['encode', 'sign', 'return'];

const jwtNext: Record<JwtPhase, string> = {
  encode: 'the server writes the header and payload in Base64url',
  sign: 'the server signs the first two parts',
  return: 'the token goes to the user and comes back',
  split: 'the server cuts the token at its dots',
  header: 'the server decodes the header',
  algorithm: 'the server looks at the algorithm the header names',
  expected: 'the server works out the signature with its own key',
  compare: 'the two signatures are compared byte by byte',
  payload: 'the server decodes the payload',
  expiry: 'the server looks at the exp time',
  verdict: 'the server gives its verdict',
};

export function jwtTrace(run: JwtRun): JwtTrace {
  const issued = tally(run.steps, (step) => ISSUING.includes(step.phase));
  const checks = tally(run.steps, (step) => !ISSUING.includes(step.phase));
  const steps = wrap(
    run.steps,
    (following) => jwtNext[following.phase],
    (step) => ({ type: step.phase, failed: step.failed === true }),
    (_, i) => ({ issueSteps: issued[i], checkSteps: checks[i] }),
    (step) => (ISSUING.includes(step.phase) ? 'issue' : 'check'),
  );
  const { check } = run;
  // The same three outcomes the page's verdict box gives.
  const summary = check.accepted
    ? run.shouldAccept
      ? `The server accepts the token: ${check.reason}. That is right: the token is the one it issued and it is still in date.`
      : `The server accepts the token: ${check.reason}. A careful server would have turned this token away.`
    : `The server rejects the token: ${check.reason.toLowerCase()}.`;
  return {
    id: 'jwt',
    version: 1,
    input: { genuine: run.genuine, changed: run.changed },
    initial: null,
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Timing attack

export type TimingEvent = { type: TimingKind; position: number; candidate: string };
export type TimingTrace = Trace<{ length: number; constantTime: boolean }, TimingStep | null, TimingEvent>;

function timingNext(following: TimingStep): string {
  if (following.kind === 'try') return `the attacker times the guess ${following.guess}`;
  if (following.kind === 'pick') return `the attacker picks the slowest digit for byte ${following.position}`;
  if (following.kind === 'found') return 'the attacker has the whole token';
  return 'the attacker looks for one digit that took longer than the rest';
}

/**
 * The text version of a step's note. The pick and stuck notes speak of the bars of the chart, so their first
 * sentence is said again in words, with the same numbers; every other note is used as it is.
 */
function timingSentence(step: TimingStep): string {
  return step.note
    .replace(/^The bar for (\S+) is the tallest: (\d+) against (\d+) for the rest\./, 'The guess with $1 took the longest: $2 comparisons against $3 for every other digit.')
    .replace(/^All sixteen bars are (\d+) high\./, 'All sixteen guesses took $1 comparisons each.');
}

export function timingTrace(run: TimingRun): TimingTrace {
  const total = run.steps.length;
  const steps = wrap(
    run.steps,
    timingNext,
    (step) => ({ type: step.kind, position: step.position, candidate: step.candidate }),
    // The step already holds the running totals the page shows.
    (step) => ({ guesses: step.guesses, comparisons: step.comparisons, bytesKnown: step.known.length }),
    (step) => step.kind,
  ).map((traced, i) => {
    const sentence = timingSentence(run.steps[i]);
    return { ...traced, explain: { ...traced.explain, what: sentence }, a11y: spoken(i, total, sentence) };
  });
  const n = run.secret.length;
  return {
    id: 'timing-attack',
    version: 1,
    // The secret itself is left out of the input: the attacker is not meant to start with it.
    input: { length: n, constantTime: run.constantTime },
    initial: null,
    steps,
    result: {
      summary:
        run.recovered === null
          ? `The attack learns nothing. Every guess took ${n} comparisons, so the attacker is back to trying all ${number(run.bruteForce)} tokens.`
          : `The secret ${run.recovered} fell in ${run.guesses} guesses. Blind guessing could take ${number(run.bruteForce)} tries.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Replay attacks

export type ReplayEvent = { type: ReplayStep['phase']; row: string };
export type ReplayTrace = Trace<{ scenario: ScenarioId; defences: Defences }, ReplayStep | null, ReplayEvent>;

const replayNext: Record<ReplayStep['phase'], string> = {
  genuine: 'the real message is sent',
  replay: 'Eve sends her recording again',
  forgery: 'Eve edits her recording and tries once more',
};

/** How many messages Eve has sent so far: the attacker's arrows in the diagram. */
const eveSent = (step: ReplayStep) => step.rows.filter((row) => row.kind === 'message' && row.from === 'attacker').length;

export function replayTrace(run: ReplayRun): ReplayTrace {
  const steps = wrap(
    run.steps,
    // Only a change of part is worth announcing; inside one part the next sentence says enough.
    (following, step) => (following.phase !== step.phase ? replayNext[following.phase] : undefined),
    (step) => ({ type: step.phase, row: step.current }),
    (step) => ({ accepted: step.server.accepted, eveMessages: eveSent(step) }),
    (step) => step.phase,
  );
  const last = run.steps.at(-1)!;
  const { scenario } = run;
  return {
    id: 'replay-attack',
    version: 1,
    input: { scenario: scenario.id, defences: run.defences },
    initial: null,
    steps,
    result: {
      summary: run.replayAccepted
        ? `The replay worked: ${scenario.harm.charAt(0).toLowerCase()}${scenario.harm.slice(1)}. The ${scenario.serverNoun} accepted ${plural(last.server.accepted, 'message')} although only one was real.`
        : `The replay failed, and editing the recording broke the MAC. The ${scenario.serverNoun} accepted ${plural(last.server.accepted, 'message')}: the real one.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
