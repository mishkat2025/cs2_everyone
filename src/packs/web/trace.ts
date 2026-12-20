// Wraps the web attack pages' steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own run function stays the only place where its steps are made. The picture of a step is the step
// itself, which is all the page reads to draw it. The sentences are the steps' own notes, and the results are
// built from the outcome each run function already worked out.

import type { Trace, TraceStep } from '../../engine/trace';
import { COOKIE, EVIL, SITE, type Defence, type XssStep, type XssTrace } from './xss';
import { BANK, START_BALANCES, type CsrfStep, type CsrfTrace, type Method, type SameSite } from './csrf';
import { frameLayout, hex, RETURN_TO, type CopyMode, type OverflowStep, type OverflowTrace } from './overflow';
import type { QueryMode, SqlStep, SqlTrace } from './sqlInjection';

/** Wraps a list of steps: the step's note as the sentence, and a short "next" from the next step's kind. */
function wrap<S extends { note: string }, K extends string, E>(
  steps: S[],
  kindOf: (step: S) => K,
  upNext: Record<K, string> | ((following: S) => string),
  event: (step: S) => E,
  counters: (step: S, i: number) => Record<string, number>,
  why?: (step: S) => string | undefined,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const following = steps[i + 1];
    const reason = why?.(step);
    return {
      index: i + 1,
      event: event(step),
      change: step,
      counters: counters(step, i),
      explain: {
        what: step.note,
        ...(reason ? { why: reason } : {}),
        ...(following ? { next: `Next, ${typeof upNext === 'function' ? upNext(following) : upNext[kindOf(following)]}.` } : {}),
      },
      a11y: `Step ${i + 1} of ${total}: ${step.note}`,
      phase: kindOf(step),
    };
  });
}

/** Running count of the steps so far for which `test` holds. */
function tally<S>(steps: S[], test: (step: S) => boolean): number[] {
  let count = 0;
  return steps.map((step) => (test(step) ? ++count : count));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`;

// ---------------------------------------------------------------- SQL injection

export type SqlEvent = { type: SqlStep['phase']; row?: number; node?: number };
export type SqlLoginTrace = Trace<{ username: string; password: string; mode: QueryMode }, SqlStep, SqlEvent>;

const sqlNext: Record<SqlStep['phase'], string> = {
  build: 'the server builds the query',
  read: 'the database reads the query',
  bind: 'a value goes into its slot',
  compare: 'one part of the condition is checked against a row',
  verdict: 'the whole condition is put together for the row',
  result: 'the server answers the visitor',
};

/** The picture before the first step, as the page draws it. */
export const SQL_START: SqlStep = { phase: 'build', line: -1, note: '', filled: 0, parsed: false, values: {}, verdicts: [] };

export function sqlTrace(run: SqlTrace): SqlLoginTrace {
  const compared = tally(run.steps, (step) => step.phase === 'compare');
  const steps = wrap(
    run.steps,
    (step) => step.phase,
    sqlNext,
    (step) => ({
      type: step.phase,
      ...(step.row === undefined ? {} : { row: step.row }),
      ...(step.focus === undefined ? {} : { node: step.focus }),
    }),
    (step, i) => ({ comparisons: compared[i], rowsChecked: step.verdicts.length, rowsKept: step.verdicts.filter(Boolean).length }),
  );
  const outcome = run.outcome;
  const how = run.mode === 'param' ? 'With a parameterised query' : 'With the input glued in';
  const summary =
    outcome.kind === 'error'
      ? `${how}, the database cannot read the query: ${outcome.message}. No one is logged in, and the server shows an error page.`
      : outcome.kind === 'refused'
        ? `${how}, no row matches, so the server answers "Wrong username or password".`
        : outcome.breach
          ? `${how}, the query returns ${plural(outcome.rows, 'row')} and the visitor is logged in as ${outcome.user.username}, although ${outcome.user.username}'s password was never typed.`
          : `${how}, the query returns ${plural(outcome.rows, 'row')}: the username and the password both belong to ${outcome.user.username}, so the visitor is logged in as ${outcome.user.username}.`;
  return {
    id: 'sql-injection',
    version: 1,
    input: { username: run.inputs[0], password: run.inputs[1], mode: run.mode },
    initial: SQL_START,
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Cross-site scripting

export type XssEvent = { type: XssStep['phase']; token?: number };
export type XssPageTrace = Trace<{ comment: string; defence: Defence }, XssStep, XssEvent>;

const xssNext: Record<XssStep['phase'], string> = {
  store: 'the comment is stored',
  escape: 'the server escapes the comment',
  build: 'the server builds the page',
  policy: 'the server adds its policy header',
  parse: "Alice's browser reads one more token of the page",
  run: 'the injected code does its work',
  blocked: 'the browser checks the policy',
  safe: 'the browser finishes the page',
};

/** The picture before the first step, as the page draws it. */
export const XSS_START: XssStep = { phase: 'store', line: -1, note: '', built: false, tokensRead: 0, theft: 0, blocked: false };

export function xssTrace(run: XssTrace): XssPageTrace {
  const steps = wrap(
    run.steps,
    (step) => step.phase,
    (following) => (following.phase === 'blocked' && following.final ? xssNext.safe : xssNext[following.phase]),
    (step) => (step.token === undefined ? { type: step.phase } : { type: step.phase, token: step.token }),
    (step) => ({ tokensRead: step.tokensRead }),
  );
  const summary = {
    stolen: `The comment put code into the page, Alice's browser ran it, and Mallory now holds Alice's session cookie, ${COOKIE}, sent to ${EVIL}.`,
    blocked: `The comment put code into the page, but the policy made Alice's browser refuse to run it, so the cookie never left. Mallory's markup is still in the page.`,
    escaped: `The escaped comment became one text node. Alice sees it exactly as Mallory typed it, nothing in the tree can run, and her session cookie stays where it is.`,
    markup: `The comment added markup to the page that ${SITE} never wrote, but nothing in it ran this time, and the cookie stayed where it is.`,
    text: 'The comment became one text node and nothing ran, but the page pastes comments in as typed, so it would accept a script just as readily.',
  }[run.outcome];
  return {
    id: 'xss',
    version: 1,
    input: { comment: run.comment, defence: run.defence },
    initial: XSS_START,
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Cross-site request forgery

export type CsrfEvent =
  | { type: 'message'; kind: NonNullable<CsrfStep['message']>['kind']; from: string; to: string }
  | { type: 'check'; at: string; tone: NonNullable<CsrfStep['check']>['tone'] };
export type CsrfPageTrace = Trace<{ token: boolean; sameSite: SameSite; method: Method; amount: number }, CsrfStep, CsrfEvent>;

type CsrfKind = 'own' | 'trap' | 'forged' | 'refused' | 'obeyed' | 'check';
const csrfKind = (step: CsrfStep): CsrfKind => step.message?.kind ?? 'check';

const csrfNext: Record<CsrfKind, string> = {
  own: 'the next ordinary message goes across',
  trap: `${EVIL} sends back its page`,
  forged: `the forged request goes to ${BANK}`,
  refused: 'the bank answers',
  obeyed: 'the bank answers',
  check: 'a check is made',
};

/** The picture before the first step: an empty cookie jar and the opening balances. */
export const CSRF_START: CsrfStep = { line: -1, note: '', jar: false, balances: START_BALANCES };

export function csrfTrace(run: CsrfTrace): CsrfPageTrace {
  const messages = tally(run.steps, (step) => step.message !== undefined);
  const checks = tally(run.steps, (step) => step.check !== undefined);
  const steps = wrap(
    run.steps,
    csrfKind,
    csrfNext,
    (step): CsrfEvent =>
      step.message
        ? { type: 'message', kind: step.message.kind, from: step.message.from, to: step.message.to }
        : { type: 'check', at: step.check?.at ?? 'bank', tone: step.check?.tone ?? 'plain' },
    (step, i) => ({ messages: messages[i], checks: checks[i], malloryPounds: step.balances.mallory }),
    (step) => step.check?.verdict,
  );
  const last = run.steps.at(-1)!;
  const summary = {
    robbed: `The forged request carried Alice's cookie and the bank checked nothing else, so it moved ${pounds(run.amount)} from Alice to Mallory. Alice now has ${pounds(last.balances.alice)}.`,
    'no-cookie': `The browser kept the cookie off the forged request, so the bank answered 401 and moved nothing. Alice keeps ${pounds(last.balances.alice)}.`,
    'bad-token': `The forged request carried the cookie but not the token, so the bank answered 403 Forbidden and moved nothing. Alice keeps ${pounds(last.balances.alice)}.`,
  }[run.outcome];
  return {
    id: 'csrf',
    version: 1,
    input: { token: run.options.token, sameSite: run.options.sameSite, method: run.options.method, amount: run.amount },
    initial: CSRF_START,
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}

// ---------------------------------------------------------------- Buffer overflow

export type OverflowEvent = { type: OverflowStep['phase']; at?: number };
export type OverflowPageTrace = Trace<{ input: string; mode: CopyMode; canary: boolean }, OverflowStep, OverflowEvent>;

const overflowNext: Record<OverflowStep['phase'], string> = {
  frame: 'the stack frame is set up',
  write: 'the copy writes one more byte',
  compare: 'check_password compares buf with the password',
  canary: 'the canary is checked',
  restore: "main's frame pointer is put back",
  return: 'the function returns',
};

/** The picture before the first step, as the page draws it. */
export function overflowStart(canary: boolean): OverflowStep {
  const layout = frameLayout(canary);
  return { phase: 'frame', line: -1, note: '', memory: layout.original, written: layout.original.map(() => false) };
}

export function overflowTrace(run: OverflowTrace): OverflowPageTrace {
  const steps = wrap(
    run.steps,
    (step) => step.phase,
    overflowNext,
    (step) => (step.at === undefined ? { type: step.phase } : { type: step.phase, at: step.at }),
    (step) => ({
      bytesWritten: step.written.filter(Boolean).length,
      pastBuf: step.written.filter((was, i) => was && run.layout.cells[i] !== 'buffer').length,
    }),
  );
  const outcome = run.outcome;
  const summary =
    outcome.kind === 'detected'
      ? `The copy wrote ${plural(run.past, 'byte')} past buf and damaged the canary, so the program stopped with "${run.output}" before the return address could be used.`
      : outcome.kind === 'hijacked'
        ? `The copy wrote ${plural(run.past, 'byte')} past buf and changed the return address to that of open_vault, so the vault opened although the password was wrong.`
        : outcome.kind === 'crashed'
          ? `The copy wrote ${plural(run.past, 'byte')} past buf and changed the return address to ${outcome.target}, so the program ended with "${run.output}".`
          : `The return address still reads ${hex(RETURN_TO)}, so the program went back into main, which printed: ${run.output} ${
              outcome.frameDamaged
                ? `The copy wrote ${plural(run.past, 'byte')} past buf and changed main's saved frame pointer.`
                : run.past > 0
                  ? `The copy wrote ${plural(run.past, 'byte')} past buf, but nothing that mattered changed.`
                  : 'Everything the copy wrote stayed inside buf.'
            }`;
  return {
    id: 'buffer-overflow',
    version: 1,
    input: { input: run.input, mode: run.mode, canary: run.canary },
    initial: overflowStart(run.canary),
    steps,
    result: { summary, stats: steps.at(-1)!.counters },
  };
}
